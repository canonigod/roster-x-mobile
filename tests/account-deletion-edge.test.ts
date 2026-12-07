import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import { runInNewContext } from 'node:vm';
async function fixture(matching = false) {
 let handler: (request: Request) => Promise<Response>;
 let deletions=0;
 const admin={auth:{getUser:async()=>({data:{user:{id:'owner',identities:[{provider:'apple'}]}},error:null}),admin:{deleteUser:async()=>{deletions++;return {error:null};}}}};
 const verifier={auth:{signInWithIdToken:async()=>({data:{user:{id:matching?'owner':'someone-else'}},error:null})}};
 const source=await readFile(new URL('../supabase/functions/delete-account/index.ts',import.meta.url),'utf8');
 runInNewContext(stripTypeScriptTypes(source.replace(/^import .*;\n/gm,'')),{Deno:{env:{get:(name:string)=>name.endsWith('_KEYS')?undefined:name},serve:(fn:typeof handler)=>{handler=fn;}},createClient:(_url:string,key:string)=>key==='SUPABASE_SERVICE_ROLE_KEY'?admin:verifier,importPKCS8:async()=>({}),SignJWT:class{setProtectedHeader(){return this;}setIssuer(){return this;}setSubject(){return this;}setAudience(){return this;}setIssuedAt(){return this;}setExpirationTime(){return this;}async sign(){return 'secret';}},Response,console,atob,URLSearchParams,fetch:async(url:string)=> url.endsWith('/token') ? new Response(JSON.stringify({refresh_token:'refresh',id_token:'header.'+btoa(JSON.stringify({aud:'APPLE_CLIENT_ID'}))+'.signature'}),{status:200}) : new Response('{}',{status:502})});
 return {request:(body:object)=>handler(new Request('https://example.test',{method:'POST',headers:{Authorization:'Bearer header.'+btoa(JSON.stringify({iat:Math.floor(Date.now()/1000)}))+'.signature'},body:JSON.stringify(body)})),deletions:()=>deletions};
}
test('Apple deletion requires fresh Apple authorization before any deletion',async()=>{const f=await fixture();assert.equal((await f.request({confirm:'DELETE'})).status,400);assert.equal(f.deletions(),0);});
test('Apple authorization for another user is rejected before any deletion',async()=>{const f=await fixture();assert.equal((await f.request({confirm:'DELETE',apple:{identityToken:'header.'+btoa(JSON.stringify({aud:'APPLE_CLIENT_ID'}))+'.signature',authorizationCode:'code',nonce:'nonce'}})).status,403);assert.equal(f.deletions(),0);});

test('Apple revocation failure preserves the account',async()=>{const f=await fixture(true);assert.equal((await f.request({confirm:'DELETE',apple:{identityToken:'header.'+btoa(JSON.stringify({aud:'APPLE_CLIENT_ID'}))+'.signature',authorizationCode:'code',nonce:'nonce'}})).status,502);assert.equal(f.deletions(),0);});

test('storage cleanup descends virtual folders and removes only owner files', async () => {
 const source=await readFile(new URL('../supabase/functions/delete-account/index.ts',import.meta.url),'utf8');
 const context:any={Deno:{serve:()=>{}},Response};
 runInNewContext(stripTypeScriptTypes(source.replace(/^import .*;\n/gm,'')),context);
 const objects=new Map([['owner/a.jpg','a'],['owner/nested/b.jpg','b'],['other/keep.jpg','c']]);
 const removed:string[]=[];
 const bucket={list:async(folder:string)=>{
  const entries=new Map();
  for(const [path,id] of objects) if(path.startsWith(folder+'/')) {
   const relative=path.slice(folder.length+1), name=relative.split('/')[0];
   entries.set(name,{name,id:relative.includes('/')?null:id});
  }
  return {data:[...entries.values()],error:null};
 },remove:async(paths:string[])=>{for(const path of paths){removed.push(path);objects.delete(path);}return {error:null};}};
 await context.removeAccountPhotos(bucket,'owner');
 assert.deepEqual(removed.sort(),['owner/a.jpg','owner/nested/b.jpg']);
 assert.deepEqual([...objects.keys()],['other/keep.jpg']);
});
test('storage cleanup rejects traversal and a stuck folder without looping', async () => {
 const source=await readFile(new URL('../supabase/functions/delete-account/index.ts',import.meta.url),'utf8');
 const context:any={Deno:{serve:()=>{}},Response};
 runInNewContext(stripTypeScriptTypes(source.replace(/^import .*;\n/gm,'')),context);
 let removals=0;
 await assert.rejects(context.removeAccountPhotos({list:async()=>({data:[{name:'../other',id:'file'}]}),remove:async()=>{removals++;}},'owner'),/Invalid account storage path/);
 assert.equal(removals,0);
 await assert.rejects(context.removeAccountPhotos({list:async(folder:string)=>({data:folder==='owner'?[{name:'empty',id:null}]:[]}),remove:async()=>{removals++;}},'owner'),/no progress/);
 assert.equal(removals,0);
});
test('API key selection uses current key maps and legacy fallbacks', async () => {
 const source=await readFile(new URL('../supabase/functions/delete-account/index.ts',import.meta.url),'utf8');
 const values:any={SUPABASE_SECRET_KEYS:JSON.stringify({default:'sb_secret_current'}),SUPABASE_PUBLISHABLE_KEYS:JSON.stringify({primary:'sb_publishable_current'}),SUPABASE_SERVICE_ROLE_KEY:'legacy-secret',SUPABASE_ANON_KEY:'legacy-public'};
 const context:any={Deno:{serve:()=>{},env:{get:(name:string)=>values[name]}},Response};
 runInNewContext(stripTypeScriptTypes(source.replace(/^import .*;\n/gm,'')),context);
 assert.equal(context.apiKey('SUPABASE_SECRET_KEYS','SUPABASE_SERVICE_ROLE_KEY'),'sb_secret_current');
 assert.equal(context.apiKey('SUPABASE_PUBLISHABLE_KEYS','SUPABASE_ANON_KEY'),'sb_publishable_current');
 delete values.SUPABASE_SECRET_KEYS;
 assert.equal(context.apiKey('SUPABASE_SECRET_KEYS','SUPABASE_SERVICE_ROLE_KEY'),'legacy-secret');
});
