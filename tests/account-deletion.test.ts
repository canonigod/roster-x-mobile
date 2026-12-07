import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { championshipDb } from './championship-db.ts';
test('deletion isolates ownership, anonymizes historical players and safely retries', async () => {
 const db = await championshipDb();
 try {
  await db.exec(await readFile(new URL('../supabase/account_deletion.sql',import.meta.url),'utf8'));
  const owner='11111111-1111-1111-1111-111111111111', other='22222222-2222-2222-2222-222222222222';
  const team='44444444-4444-4444-4444-444444444444', champ='55555555-5555-5555-5555-555555555555', ct='66666666-6666-6666-6666-666666666666';
  await db.query(`insert into public.teams(id,owner_id,name,owner_emails) values($1,$2,'Owned team',array['organizer@example.test'])`,[team,owner]);
  await db.query(`insert into public.championships(id,organizer_id,name) values($1,$2,'Other championship')`,[champ,other]);
  await db.query(`insert into public.championships(organizer_id,name) values($1,'Owned championship')`,[owner]);
  await db.query(`insert into public.championship_teams(id,championship_id,roster_id,name) values($1,$2,$3,'Historical team')`,[ct,champ,team]);
  await db.query(`insert into public.championship_players(championship_id,team_id,account_id,name,avatar_path) values($1,$2,$3,'Personal name','private/photo.jpg')`,[champ,ct,owner]);
  await db.query(`insert into public.teams(owner_id,name,owner_emails) values($1,'Shared team',array['organizer@example.test','player@example.test']),($1,'Legacy team',array['ORGANIZER@example.test'])`,[other]);
  await db.query(`insert into public.championship_invitations(championship_id,created_by,email,code) values($1,$2,'recipient@example.test','outgoing'),($1,$3,'organizer@example.test','incoming')`,[champ,owner,other]);
  await db.query('delete from auth.users where id=$1',[owner]);
  await db.query('delete from auth.users where id=$1',[owner]);
  assert.equal((await db.query('select * from public.teams where owner_id=$1',[owner])).rows.length,0);
  const survivingTeams=await db.query('select owner_emails from public.teams where owner_id=$1 order by name',[other]);
  assert.deepEqual(survivingTeams.rows,[{owner_emails:['player@example.test']},{owner_emails:['player@example.test']}]);
  const invitations=await db.query('select code,email,status,created_by from public.championship_invitations order by code');
  assert.deepEqual(invitations.rows,[{code:'incoming',email:null,status:'revoked',created_by:other},{code:'outgoing',email:'recipient@example.test',status:'pending',created_by:null}]);
  assert.equal((await db.query('select * from public.championships')).rows.length,1);
  assert.deepEqual((await db.query('select name,account_id,avatar_path from public.championship_players')).rows,[{name:'Deleted player',account_id:null,avatar_path:null}]);
  assert.equal((await db.query('select roster_id from public.championship_teams')).rows[0].roster_id,null);
  assert.equal((await db.query('select * from auth.users where id=$1',[other])).rows.length,1);
 } finally { await db.close(); }
});
