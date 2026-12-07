import test from 'node:test';
import assert from 'node:assert/strict';
import {championshipDb,identity} from './championship-db.ts';
import type {PGlite} from '@electric-sql/pglite';
const owner='11111111-1111-1111-1111-111111111111',player='22222222-2222-2222-2222-222222222222',other='33333333-3333-3333-3333-333333333333';
async function setup(db:PGlite){await identity(db);const id=(await db.query<{id:string}>("insert into championships(organizer_id,name,status) values($1,'Private Cup','upcoming') returning id",[owner])).rows[0].id;await db.query("insert into championship_members(championship_id,user_id,role,can_score) values($1,$2,'organizer',true)",[id,owner]);return id;}
async function asUser(db:PGlite,id=player,email='player@example.test'){await identity(db,id,email);await db.exec('set role authenticated');}

test('email-bound invitation atomically joins private championship and retries without consuming a use',async()=>{
 const db=await championshipDb();try{
 const id=await setup(db);await db.query("insert into championship_invitations(championship_id,code,email,role) values($1,'private-code','player@example.test','player')",[id]);
 await asUser(db,other,'outsider@example.test');await assert.rejects(()=>db.query("select championship_join('private-code')"),/email address/);
 await asUser(db);const joined=(await db.query<{s:{championship:{id:string}}}>("select championship_join('private-code') s")).rows[0].s;assert.equal(joined.championship.id,id);
 await db.query("select championship_join('private-code')");await db.exec('reset role');
 assert.equal((await db.query<{use_count:number}>("select use_count from championship_invitations where code='private-code'")).rows[0].use_count,1);
 assert.equal((await db.query("select * from championship_activity where championship_id=$1 and action='invitation_joined'",[id])).rows.length,1);
 await asUser(db,other,'outsider@example.test');await assert.rejects(()=>db.query('select championship_state($1)',[id]),/private/);
 }finally{await db.close();}
});

test('expired/revoked/exhausted invitations reject; captain confirms team without scoring and scorekeeper invite grants scoring',async()=>{
 const db=await championshipDb();try{
 const id=await setup(db);const team=(await db.query<{id:string}>("insert into championship_teams(championship_id,name) values($1,'Rovers') returning id",[id])).rows[0].id;
 await db.query("insert into championship_invitations(championship_id,code,role,team_id) values($1,'captain-code','captain',$2),($1,'score-code','scorekeeper',null)",[id,team]);
 for(const [code,sql] of [['expired',"expires_at=now()-interval '1 day'"],['revoked',"status='revoked'"],['exhausted','use_count=1']] as const){await db.query('insert into championship_invitations(championship_id,code) values($1,$2)',[id,code]);await db.exec(`update championship_invitations set ${sql} where code='${code}'`);}
 await asUser(db);for(const code of ['expired','revoked','exhausted'])await assert.rejects(()=>db.query('select championship_join($1)',[code]),/expired|revoked|remaining/);
 await db.query("select championship_join('captain-code')");await db.exec('reset role');
 const member=(await db.query<{role:string;can_score:boolean}>('select role,can_score from championship_members where championship_id=$1 and user_id=$2',[id,player])).rows[0];assert.deepEqual(member,{role:'captain',can_score:false});assert.equal((await db.query<{confirmed:boolean}>('select confirmed from championship_teams where id=$1',[team])).rows[0].confirmed,true);
 await asUser(db,other,'outsider@example.test');await db.query("select championship_join('score-code')");await db.exec('reset role');assert.equal((await db.query<{can_score:boolean}>('select can_score from championship_members where championship_id=$1 and user_id=$2',[id,other])).rows[0].can_score,true);
 }finally{await db.close();}
});

test('feed, read markers and preferences isolate users and validate supported boolean toggles',async()=>{
 const db=await championshipDb();try{
 const id=await setup(db);const own=(await db.query<{id:string}>("insert into championship_notifications(user_id,championship_id,kind,title) values($1,$2,'match_started','Mine') returning id",[player,id])).rows[0].id;
 const theirs=(await db.query<{id:string}>("insert into championship_notifications(user_id,championship_id,kind,title) values($1,$2,'match_started','Theirs') returning id",[other,id])).rows[0].id;
 await asUser(db);let feed=(await db.query<{s:{notifications:{id:string;read_at:string|null}[];preferences:object}}>('select championship_notification_feed() s')).rows[0].s;assert.deepEqual(feed.notifications.map(n=>n.id),[own]);
 await assert.rejects(()=>db.query("select championship_notification_command('mark_read',$1)",[JSON.stringify({id:theirs})]),/not found/);
 await db.query("select championship_notification_command('mark_read','{\"all\":true}')");feed=(await db.query<{s:typeof feed}>('select championship_notification_feed() s')).rows[0].s;assert.ok(feed.notifications[0].read_at);
 await assert.rejects(()=>db.query("select championship_notification_command('preferences','{\"match_started\":\"yes\"}')"),/true\/false/);
 await assert.rejects(()=>db.query("select championship_notification_command('preferences','{\"admin\":true}')"),/supported/);
 await db.query("select championship_notification_command('preferences','{\"match_started\":false,\"upcoming_match_reminder\":false}')");await db.exec('reset role');await db.query("select championship_notify($1,'match_started','Kickoff')",[id]);
 await asUser(db,other,'outsider@example.test');assert.deepEqual((await db.query<{s:{preferences:object}}>('select championship_notification_feed() s')).rows[0].s.preferences,{});
 await db.exec('reset role');assert.equal((await db.query<{read_at:null}>('select read_at from championship_notifications where id=$1',[theirs])).rows[0].read_at,null);
 }finally{await db.close();}
});

test('reminders respect preference, deduplicate retries, and allow a new reminder after rescheduling',async()=>{
 const db=await championshipDb();try{
 const id=await setup(db);await db.query("insert into championship_members(championship_id,user_id,role) values($1,$2,'player'),($1,$3,'spectator')",[id,player,other]);await db.query("insert into championship_preferences(user_id,preferences) values($1,'{\"upcoming_match_reminder\":false}')",[other]);
 const m=(await db.query<{id:string}>("insert into championship_matches(championship_id,plan_key,kickoff_at) values($1,'reminder',now()+interval '30 minutes') returning id",[id])).rows[0].id;
 assert.equal((await db.query<{n:number}>('select championship_send_reminders() n')).rows[0].n,2);assert.equal((await db.query<{n:number}>('select championship_send_reminders() n')).rows[0].n,0);
 await db.query("update championship_matches set kickoff_at=kickoff_at+interval '5 minutes' where id=$1",[m]);assert.equal((await db.query<{n:number}>('select championship_send_reminders() n')).rows[0].n,2);
 await db.exec('set role authenticated');await assert.rejects(()=>db.query('select championship_send_reminders()'),/permission denied/);await db.exec('reset role');
 const denied=(await db.query<{allowed:boolean}>("select has_function_privilege('anon','championship_join(text)','execute') allowed")).rows[0].allowed;assert.equal(denied,false);
 }finally{await db.close();}
});

test('rivalry aggregates same source roster pair across snapshots while excluding private inaccessible history',async()=>{
 const db=await championshipDb();try{
 await identity(db);const rosters=(await db.query<{id:string}>("insert into teams(owner_id,name,owner_emails) values($1,'A',array['organizer@example.test']),($1,'B',array['organizer@example.test']) returning id",[owner])).rows;
 const ids:string[]=[];
 for(let i=0;i<3;i++){
 const id=(await db.query<{id:string}>("insert into championships(organizer_id,name,status,privacy,format) values($1,$2,'completed',$3,'single_final') returning id",[i===2?other:owner,`Cup ${i}`,i===2?'private':'public'])).rows[0].id;ids.push(id);
 const teams=[];for(const [j,r] of rosters.entries())teams.push((await db.query<{id:string}>('insert into championship_teams(championship_id,roster_id,name,seed) values($1,$2,$3,$4) returning id',[id,r.id,j?'B':'A',j])).rows[0].id);
 await db.query("insert into championship_matches(championship_id,plan_key,home_team_id,away_team_id,home_score,away_score,winner_team_id,status) values($1,'final',$2,$3,2,0,$2,'completed')",[id,...teams]);await db.query('update championships set winner_team_id=$2 where id=$1',[id,teams[0]]);
 }
 const data=(await db.query<{s:{teams:{name:string;total_matches:number;wins:number;championships_won:number;goals_for:number}[];championships:{winner_name:string}[]}}>('select championship_rivalry($1) s',[ids[0]])).rows[0].s;
 assert.equal(data.championships.length,2);assert.ok(data.championships.every(c=>c.winner_name==='A'));assert.deepEqual(data.teams.find(t=>t.name==='A'),{roster_id:rosters[0].id,name:'A',total_matches:2,wins:2,draws:0,losses:0,championships_won:2,goals_for:4,goals_against:0,titles:2,matches:2,goals:4});
 }finally{await db.close();}
});
