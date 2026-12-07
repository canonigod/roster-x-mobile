import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import { importPKCS8, SignJWT } from 'npm:jose@6.1.3';

const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Content-Type': 'application/json' };
const respond = (status: number, body: object) => new Response(JSON.stringify(body), { status, headers });
const env = (name: string) => { const value = Deno.env.get(name); if (!value) throw new Error(`Account deletion is not configured (${name}).`); return value; };

function apiKey(mapName: string, legacyName: string) {
 const configured = Deno.env.get(mapName);
 if (configured) {
  const keys = JSON.parse(configured);
  const selected = keys.default ?? Object.values(keys)[0];
  if (typeof selected === 'string' && selected) return selected;
 }
 return env(legacyName);
}

async function removeAccountPhotos(bucket: { list: (prefix: string, options: object) => Promise<any>; remove: (paths: string[]) => Promise<any> }, owner: string) {
 const prefix = `${owner}/`;
 async function removeFolder(folder: string) {
  let previousPage = '';
  for (;;) {
   const { data: objects, error } = await bucket.list(folder, { limit: 100 });
   if (error) throw error;
   if (!objects?.length) return;
   const page = JSON.stringify(objects.map((object: { name: string }) => object.name));
   if (page === previousPage) throw new Error('Storage cleanup made no progress. Retry account deletion.');
   previousPage = page;
   const files: string[] = [];
   for (const object of objects) {
    if (!object.name || object.name.includes('/') || object.name === '.' || object.name === '..') throw new Error('Invalid account storage path.');
    const path = `${folder}/${object.name}`;
    if (!path.startsWith(prefix)) throw new Error('Invalid account storage owner.');
    if (object.id === null) await removeFolder(path);
    else files.push(path);
   }
   if (files.length) {
    const removed = await bucket.remove(files);
    if (removed.error) throw removed.error;
   }
  }
 }
 await removeFolder(owner);
}

Deno.serve(async (request) => {
 if (request.method === 'OPTIONS') return new Response('ok', { headers });
 if (request.method !== 'POST') return respond(405, { error: 'Use POST.' });
 try {
  const bearer = request.headers.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if (!bearer) return respond(401, { error: 'Sign in again before deleting your account.' });
  const admin = createClient(env('SUPABASE_URL'), apiKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: { user }, error: userError } = await admin.auth.getUser(bearer);
  if (userError || !user) return respond(401, { error: 'Sign in again before deleting your account.' });
  let issuedAt: number;
  try { issuedAt = JSON.parse(atob(bearer.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).iat; }
  catch { return respond(401, { error: 'Refresh your session before deleting your account.' }); }
  if (!Number.isFinite(issuedAt) || Math.abs(Date.now() / 1000 - issuedAt) > 300) return respond(401, { error: 'Refresh your session before deleting your account.' });
  const body = await request.json();
  if (body.confirm !== 'DELETE') return respond(400, { error: 'Confirm permanent account deletion.' });
  if (user.identities?.some(identity => identity.provider === 'apple')) {
   if (!body.apple?.identityToken || !body.apple?.authorizationCode || !body.apple?.nonce) return respond(400, { error: 'Authorize with Apple again to delete this account.' });
   // Only configured native and web audiences may receive a server client secret.
   let audience: string;
   try { audience = JSON.parse(atob(body.apple.identityToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).aud; }
   catch { return respond(400, { error: 'Invalid Apple authorization.' }); }
   const allowed = [env('APPLE_CLIENT_ID'), Deno.env.get('APPLE_WEB_CLIENT_ID')].filter(Boolean);
   if (!allowed.includes(audience)) return respond(403, { error: 'Apple authorization is for an unsupported application.' });
   const clientId = audience;
   const key = await importPKCS8(env('APPLE_PRIVATE_KEY').replace(/\\n/g, '\n'), 'ES256');
   const secret = await new SignJWT({}).setProtectedHeader({ alg: 'ES256', kid: env('APPLE_KEY_ID') }).setIssuer(env('APPLE_TEAM_ID')).setSubject(clientId).setAudience('https://appleid.apple.com').setIssuedAt().setExpirationTime('5m').sign(key);
   const verifier = createClient(env('SUPABASE_URL'), apiKey('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY'), { auth: { persistSession: false, autoRefreshToken: false } });
   const { data, error } = await verifier.auth.signInWithIdToken({ provider: 'apple', token: body.apple.identityToken, nonce: body.apple.nonce });
   if (error || data.user?.id !== user.id) return respond(403, { error: 'Apple authorization does not match this account.' });
   const tokensResponse = await fetch('https://appleid.apple.com/auth/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: clientId, client_secret: secret, code: body.apple.authorizationCode, grant_type: 'authorization_code' }) });
   const tokens = await tokensResponse.json();
   if (!tokensResponse.ok || !tokens.refresh_token) return respond(400, { error: 'Apple authorization expired. Authorize again to delete your account.' });
   // Bind the authorization code to the same fresh identity token validated above.
   if (tokens.id_token !== body.apple.identityToken) {
    const checked = await verifier.auth.signInWithIdToken({ provider: 'apple', token: tokens.id_token, nonce: body.apple.nonce });
    if (checked.error || checked.data.user?.id !== user.id) return respond(403, { error: 'Apple authorization code does not match this account.' });
   }
   const revoked = await fetch('https://appleid.apple.com/auth/revoke', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: clientId, client_secret: secret, token: tokens.refresh_token, token_type_hint: 'refresh_token' }) });
   if (!revoked.ok) return respond(502, { error: 'Could not revoke Apple access. Your account has not been deleted. Try again.' });
  }
  // Storage objects must be removed through the Storage API before deleting their owner.
  await removeAccountPhotos(admin.storage.from('avatars'), user.id);
  const signedOut = await admin.auth.admin.signOut(bearer, 'global');
  if (signedOut.error) throw signedOut.error;
  const deleted = await admin.auth.admin.deleteUser(user.id);
  if (deleted.error) throw deleted.error;
  return respond(200, { deleted: true });
 } catch (error) {
  console.error('Account deletion failed:', error instanceof Error ? error.message : 'unknown error');
  return respond(500, { error: error instanceof Error && error.message.startsWith('Account deletion is not configured') ? error.message : 'Account deletion failed. Please sign in again and retry.' });
 }
});
