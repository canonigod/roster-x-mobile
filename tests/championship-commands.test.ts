import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {championshipDb,identity} from './championship-db.ts';
const organizer='11111111-1111-1111-1111-111111111111';
const other='22222222-2222-2222-2222-222222222222';
async function command(db:any,id:string,action:string,payload:any={},request=randomUUID()) {
 return (await db.query('select public.championship_command($1,$2,$3::jsonb,$4) state',[id,action,JSON.stringify(payload),request])).rows[0].state;
}
async function setup(db:any,privacy='private') {
 await identity(db);const payload={name:'Acceptance Cup',format:'single_final',privacy,request_id:randomUUID(),teams:[{name:'Red',players:[]},{name:'Blue',players:[]}]};
 return (await db.query('select public.championship_create($1::jsonb) state',[JSON.stringify(payload)])).rows[0].state;
}
test('authoritative lifecycle: preview, retry, clock, final, correction and official statistics',async()=>{
 const db=await championshipDb();try {
 let s=await setup(db);const id=s.championship.id;
 s=await command(db,id,'generate_schedule');assert.equal(s.championship.status,'draft');assert.equal(s.matches.length,1);
 s=await command(db,id,'publish');let m=s.matches[0];assert.equal(s.championship.status,'active');
 s=await command(db,id,'start_match',{match_id:m.id});m=s.matches[0];assert.equal(m.status,'first_half');assert.ok(m.clock_started_at);
 await db.query("update public.championship_matches set clock_started_at=now()-interval '90 seconds' where id=$1",[m.id]);
 s=await command(db,id,'pause_match',{match_id:m.id});m=s.matches[0];assert.ok(m.clock_elapsed_seconds>=90);assert.equal(m.clock_started_at,null);
 s=await command(db,id,'resume_match',{match_id:m.id});assert.equal(s.matches[0].status,'first_half');
 const rid=randomUUID(),payload={match_id:m.id,team_id:m.home_team_id,kind:'goal'};
 s=await command(db,id,'record_event',payload,rid);s=await command(db,id,'record_event',payload,rid);m=s.matches[0];assert.equal(m.home_score,1);assert.equal(s.events.filter((e:any)=>e.kind==='goal').length,1);
 await assert.rejects(command(db,id,'record_event',{...payload,team_id:m.away_team_id},rid),/different data/);
 await assert.rejects(command(db,id,'end_match',{match_id:m.id,expected_version:m.version-1,confirm:true}),/changed/);
 s=await command(db,id,'end_match',{match_id:m.id,expected_version:m.version,confirm:true});m=s.matches[0];assert.equal(m.status,'completed');assert.equal(s.championship.status,'completed');assert.equal(s.championship.winner_team_id,m.home_team_id);
 s=await command(db,id,'correct_result',{match_id:m.id,expected_version:m.version,home_score:1,away_score:2,reason:'Score sheet correction'});assert.equal(s.championship.winner_team_id,m.away_team_id);assert.ok(s.activity.some((x:any)=>x.action==='correct_result'));
 }finally{await db.close();}
});
test('private state, direct writes, internal RPCs and captain match scope are enforced',async()=>{
 const db=await championshipDb();try{
 let s=await setup(db);const id=s.championship.id;s=await command(db,id,'publish');const m=s.matches[0];
 await identity(db,other,'player@example.test');await db.exec('set role authenticated');
 await assert.rejects(db.query('select public.championship_state($1)',[id]),/private/);
 await assert.rejects(db.query("update public.championships set privacy='public' where id=$1",[id]),/permission denied/);
 await assert.rejects(db.query('select public.championship_refresh_competition($1)',[id]),/permission denied/);
 await db.exec('reset role');await identity(db);
 await command(db,id,'grant_role',{user_id:other,role:'spectator'});await identity(db,other,'player@example.test');await db.exec('set role authenticated');
 await assert.rejects(command(db,id,'start_match',{match_id:m.id}),/not authorized/);await db.exec('reset role');await identity(db);
 await command(db,id,'grant_role',{user_id:other,role:'captain',team_id:m.home_team_id,can_score:true});await identity(db,other,'player@example.test');await db.exec('set role authenticated');
 s=await command(db,id,'start_match',{match_id:m.id});assert.equal(s.matches[0].status,'first_half');
 await assert.rejects(command(db,id,'correct_result',{match_id:m.id,expected_version:s.matches[0].version,home_score:5,away_score:0,reason:'cheat'}),/Only the organizer/);
 }finally{await db.close();}
});
test('published public state allows anonymous spectators but hides membership and invitations',async()=>{
 const db=await championshipDb();try{
 let s=await setup(db,'public');const id=s.championship.id;s=await command(db,id,'publish');
 await identity(db,'','');await db.exec('set role anon');
 const state:any=(await db.query('select public.championship_state($1) state',[id])).rows[0].state;
 assert.equal(state.championship.name,'Acceptance Cup');assert.deepEqual(state.members,[]);assert.deepEqual(state.invitations,[]);assert.deepEqual(state.activity,[]);assert.equal(state.permissions.organizer,false);
 await assert.rejects(db.query('select public.championship_command($1,$2,$3,$4)',[id,'cancel_championship','{}',randomUUID()]),/permission denied/);
 }finally{await db.close();}
});
test('captains use verified email, roster registration prevents competing duplicates, corrections rebuild statistics',async()=>{
 const db=await championshipDb();try{
 await identity(db);
 const member:any=(await db.query("insert into public.members(name,owner_id,role,rating) values('Lucas',$1,'player',3) returning id",[organizer])).rows[0];
 const payload={name:'Roster cup',format:'single_final',teams:[{name:'Red',captain_email:'player@example.test',players:[{member_id:member.id}]},{name:'Blue',players:[]}]};
 let s:any=(await db.query('select public.championship_create($1::jsonb) state',[JSON.stringify(payload)])).rows[0].state;const id=s.championship.id;assert.equal(s.teams[0].captain_id,other);
 await assert.rejects(command(db,id,'set_teams',{teams:[{...payload.teams[0],id:s.teams[0].id},{...payload.teams[1],id:s.teams[1].id,players:[{member_id:member.id}]}]}),/two competing/);
 s=await command(db,id,'publish');let m=s.matches[0];s=await command(db,id,'start_match',{match_id:m.id});s=await command(db,id,'record_event',{match_id:m.id,team_id:m.home_team_id,kind:'goal',player_id:s.players[0].id});m=s.matches[0];s=await command(db,id,'end_match',{match_id:m.id,expected_version:m.version,confirm:true});assert.equal(s.statistics[0].goals,1);
 const e=s.events.find((x:any)=>x.kind==='goal');s=await command(db,id,'edit_event',{event_id:e.id,expected_version:e.version,player_id:null});assert.equal(s.matches[0].home_score,1);assert.equal(s.statistics[0].goals,0);
 }finally{await db.close();}
});
test('manual schedule rejects field/team conflicts and anonymous execute grants remain restricted',async()=>{
 const db=await championshipDb();try{
 await identity(db);let s:any=(await db.query('select public.championship_create($1::jsonb) state',[JSON.stringify({name:'Manual Cup',format:'custom',teams:[{name:'Red',players:[]},{name:'Blue',players:[]}]})])).rows[0].state;const id=s.championship.id;
 const fixture={home_team_id:s.teams[0].id,away_team_id:s.teams[1].id,kickoff_at:'2027-01-05T12:00:00Z',field:'Main field'};s=await command(db,id,'add_fixture',fixture);await assert.rejects(command(db,id,'add_fixture',fixture),/Schedule conflict/);
 const acl:any=(await db.query("select has_function_privilege('anon','public.championship_command(uuid,text,jsonb,uuid)','execute') access")).rows[0];assert.equal(acl.access,false);
 }finally{await db.close();}
});
test('best-of series games must start in order and one team cannot play concurrent matches',async()=>{
 const db=await championshipDb();try{
 await identity(db);let s:any=(await db.query('select public.championship_create($1::jsonb) state',[JSON.stringify({name:'Ordered series',format:'best_of',settings:{best_of:3},teams:[{name:'Red',players:[]},{name:'Blue',players:[]}]})])).rows[0].state;const id=s.championship.id;s=await command(db,id,'publish');
 await assert.rejects(command(db,id,'start_match',{match_id:s.matches[1].id}),/earlier series game/);
 s=await command(db,id,'start_match',{match_id:s.matches[0].id});await assert.rejects(command(db,id,'start_match',{match_id:s.matches[1].id}),/earlier series game/);
 s=await command(db,id,'record_event',{match_id:s.matches[0].id,team_id:s.matches[0].home_team_id,kind:'goal'});let m=s.matches[0];s=await command(db,id,'end_match',{match_id:m.id,expected_version:m.version,confirm:true});s=await command(db,id,'start_match',{match_id:s.matches[1].id});assert.equal(s.matches[1].status,'first_half');
 }finally{await db.close();}
});
test('the same saved roster can supply both championship sides without duplicate player registration',async()=>{
 const db=await championshipDb();try{
 await identity(db);const roster:any=(await db.query("insert into public.teams(name,owner_id,owner_emails) values('CPF',$1,array['organizer@example.test']) returning id",[organizer])).rows[0];
 const members:any[]=[];for(let i=0;i<12;i++)members.push((await db.query("insert into public.members(name,rating,role,team_id,owner_id) values($1,5,'player',$2,$3) returning id",[`Player ${i}`,roster.id,organizer])).rows[0]);
 const teams=['Red','Blue'].map((name,i)=>({name,roster_id:roster.id,confirmed:true,players:members.slice(i*6,i*6+6).map(p=>({member_id:p.id}))}));
 let s:any=(await db.query('select public.championship_create($1::jsonb) state',[JSON.stringify({name:'CPF Championship',format:'single_final',settings:{team_size:6},teams})])).rows[0].state;
 assert.equal(s.teams.length,2);assert.equal(s.players.length,12);assert.equal(new Set(s.players.map((p:any)=>p.member_id)).size,12);s=await command(db,s.championship.id,'publish');assert.equal(s.matches.length,1);assert.notEqual(s.matches[0].home_team_id,s.matches[0].away_team_id);await command(db,s.championship.id,'delete_championship',{confirm:true});assert.equal((await db.query('select count(*)::int n from public.members where team_id=$1',[roster.id])).rows[0].n,12);assert.equal((await db.query('select count(*)::int n from public.teams where id=$1',[roster.id])).rows[0].n,1);
 }finally{await db.close();}
});
test('only organizer can permanently delete a championship, preserving base rosters and players and allowing safe retries',async()=>{
 const db=await championshipDb();try{
 await identity(db);let s=await setup(db);const id=s.championship.id;s=await command(db,id,'publish');s=await command(db,id,'start_match',{match_id:s.matches[0].id});s=await command(db,id,'record_event',{match_id:s.matches[0].id,kind:'goal',team_id:s.matches[0].home_team_id});
 const base=(await db.query('select (select count(*) from public.teams) teams,(select count(*) from public.members) players')).rows[0];
 await command(db,id,'grant_role',{user_id:other,role:'spectator'});await identity(db,other,'player@example.test');await assert.rejects(command(db,id,'delete_championship',{confirm:true}),/Only the organizer/);await identity(db);
 await assert.rejects(command(db,id,'delete_championship',{}),/Confirm permanent/);await command(db,id,'cancel_championship');
 const request=randomUUID();assert.deepEqual(await command(db,id,'delete_championship',{confirm:true},request),{deleted:true});assert.deepEqual(await command(db,id,'delete_championship',{confirm:true},request),{deleted:true});
 for(const table of ['championships','championship_teams','championship_players','championship_matches','championship_events','championship_members','championship_requests'])assert.equal((await db.query(`select count(*)::int n from public.${table}`)).rows[0].n,0);
 assert.deepEqual((await db.query('select (select count(*) from public.teams) teams,(select count(*) from public.members) players')).rows[0],base);
 s=await setup(db);const completedId=s.championship.id;s=await command(db,completedId,'publish');s=await command(db,completedId,'start_match',{match_id:s.matches[0].id});s=await command(db,completedId,'record_event',{match_id:s.matches[0].id,kind:'goal',team_id:s.matches[0].home_team_id});s=await command(db,completedId,'end_match',{match_id:s.matches[0].id,expected_version:s.matches[0].version,confirm:true});assert.equal(s.championship.status,'completed');assert.deepEqual(await command(db,completedId,'delete_championship',{confirm:true}),{deleted:true});
 }finally{await db.close();}
});
test('unnamed drafts get a dynamic name and organizer edits can move a player without duplicating snapshots',async()=>{
 const db=await championshipDb();try{await identity(db);const p:any=(await db.query("insert into public.members(name,owner_id,rating,role) values('Player',$1,5,'player') returning id",[organizer])).rows[0];const payload={name:' ',teams:[{name:'Amber',players:[{member_id:p.id}]},{name:'Green',players:[]}],format:'single_final',request_id:randomUUID()};let s:any=(await db.query('select public.championship_create($1::jsonb) state',[JSON.stringify(payload)])).rows[0].state;assert.equal(s.championship.name,'Amber vs Green Championship');const pid=s.players[0].id;const teams=s.teams.map((t:any,i:number)=>({...t,players:i===1?[{member_id:p.id}]:[]}));s=await command(db,s.championship.id,'set_teams',{teams});assert.equal(s.players[0].id,pid);assert.equal(s.players[0].team_id,s.teams[1].id);assert.equal(s.players.length,1);s=await command(db,s.championship.id,'update_settings',{name:''});assert.equal(s.championship.name,'Amber vs Green Championship');}finally{await db.close();}
});

test('server finishes expired matches once and lets only the organizer add missed events', async () => {
 const db = await championshipDb();
 try {
  const { readFile } = await import('node:fs/promises');
  await db.exec("create schema app_private; create schema cron; create function cron.schedule(text,text,text) returns bigint language sql as 'select 1::bigint'");
  await db.exec(await readFile(new URL('../supabase/migrations/20261208024817_finish_championship_matches_on_timeout.sql', import.meta.url), 'utf8'));
  const created = await setup(db);
  const id = created.championship.id;
  const published = await command(db,id,'publish');
  const match = published.matches[0];
  await command(db,id,'start_match',{match_id:match.id});
  const sweep = () => db.query<{ count: number }>('select app_private.finish_expired_championship_matches() as count');
  assert.equal((await sweep()).rows[0].count,0);
  await db.query("update public.championship_matches set clock_started_at=now()-interval '41 minutes' where id=$1",[match.id]);
  assert.equal((await sweep()).rows[0].count,0);
  const paused = (await db.query<{ status: string }>('select status from public.championship_matches where id=$1',[match.id])).rows[0];
  assert.equal(paused.status,'paused');
  await command(db,id,'record_event',{match_id:match.id,team_id:match.home_team_id,kind:'goal'});
  await command(db,id,'resume_match',{match_id:match.id});
  assert.equal((await sweep()).rows[0].count,1);
  assert.equal((await sweep()).rows[0].count,0);
  const event = {match_id:match.id,team_id:match.home_team_id,kind:'goal'};
  await command(db,id,'grant_role',{user_id:other,role:'scorekeeper',can_score:true});
  await identity(db,other,'player@example.test');
  await assert.rejects(command(db,id,'record_event',event),/organizer/);
  await identity(db);
  const corrected = await command(db,id,'record_event',event);
  assert.equal(corrected.matches[0].home_score,2);
  assert.equal(corrected.matches[0].clock_elapsed_seconds,2400);
  assert.equal(corrected.events.filter((event: {kind: string}) => event.kind === 'match_completed').length,1);
 } finally { await db.close(); }
});
