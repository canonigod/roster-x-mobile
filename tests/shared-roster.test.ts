import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { championshipDb, identity } from './championship-db.ts';

test('verified invitees can use private ratings for matching but only admins can read and edit them', async () => {
 const db = await championshipDb();
 try {
  await db.exec(await readFile(new URL('../supabase/migrations/20261208184013_shared_roster_roles.sql', import.meta.url), 'utf8'));
  const owner = '11111111-1111-1111-1111-111111111111';
  const organizer = '22222222-2222-2222-2222-222222222222';
  const outsider = '33333333-3333-3333-3333-333333333333';
  await identity(db,owner);
  const team = (await db.query<{id:string}>("insert into public.teams(owner_id,name,owner_emails) values ($1,'Test roster',array['organizer@example.test']) returning id",[owner])).rows[0].id;
  const playerIds = (await db.query<{id:string}>("insert into public.members(owner_id,team_id,name,rating) select $1,$2,'Player '||n,10-n from generate_series(1,4) n returning id",[owner,team])).rows.map(x=>x.id);
  await db.exec('set role authenticated');
  const call = (action:string,email:string|null=null,role:string|null=null) => db.query<{result:any}>('select public.roster_sharing($1,$2,$3,$4) result',[action,team,email,role]);
  const balance = () => db.query<{result:string[][]}>('select public.balance_roster_players($1,$2) result',[JSON.stringify(playerIds.map(id=>({id}))),2]);
  await call('invite','player@example.test','organizer');
  await identity(db,outsider,'outsider@example.test');
  await assert.rejects(call('accept'), /no longer available/);
  await assert.rejects(balance(), /cannot use/);
  await identity(db,organizer,'player@example.test');
  assert.equal((await call('inbox')).rows[0].result.length,1);
  await call('accept');
  assert.equal((await db.query('select rating from public.members where team_id=$1',[team])).rows.length,0);
  assert.equal((await db.query('update public.members set rating=1 where team_id=$1 returning rating',[team])).rows.length,0);
  await assert.rejects(call('invite','outsider@example.test','admin'), /Only the roster owner/);
  const visible = await db.query('select * from public.roster_match_players()');
  assert.equal(visible.rows.length,4);
  assert.deepEqual(Object.keys(visible.rows[0]).sort(),['id','name','role','team_id']);
  const groups=(await balance()).rows[0].result;
  assert.deepEqual(groups.map(x=>x.length),[2,2]);
  assert.deepEqual(groups.flat().sort(),playerIds.sort());
  const created=await db.query<{result:any}>('select public.championship_create($1) result',[JSON.stringify({name:'Shared cup',format:'single_final',teams:groups.map((side,i)=>({name:'Side '+i,roster_id:team,players:side.map(member_id=>({member_id}))}))})]);
  assert.equal(created.rows[0].result.players.length,4);
  await identity(db,owner);
  await call('invite','player@example.test','admin');
  await identity(db,organizer,'player@example.test');
  assert.equal((await db.query('select rating from public.members where team_id=$1',[team])).rows.length,4);
  assert.equal((await db.query('update public.members set rating=1 where team_id=$1 returning rating',[team])).rows.length,4);
  await identity(db,owner);
  await call('revoke','player@example.test');
  await identity(db,organizer,'player@example.test');
  assert.equal((await db.query('select * from public.roster_match_players()')).rows.length,0);
  await assert.rejects(balance(), /cannot use/);
 } finally { await db.close(); }
});
