import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

async function database(){
 const db=new PGlite();
 await db.exec(`create role anon;create role authenticated;create schema auth;
 create table auth.users(id uuid primary key);create table teams(id uuid primary key);create table members(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$select null::uuid$$;
 create function auth.jwt() returns jsonb language sql stable as $$select '{}'::jsonb$$;
 insert into auth.users values('11111111-1111-1111-1111-111111111111');`);
 for(const path of ['championship_foundation.sql','championship_competition.sql']) await db.exec(await readFile(new URL(`../supabase/${path}`,import.meta.url),'utf8'));
 return db;
}
async function create(db:PGlite,format:string,n=2,settings:Record<string,unknown>={}){
 const id=(await db.query<{id:string}>(`insert into championships(organizer_id,name,format,status,start_at,settings) values('11111111-1111-1111-1111-111111111111','Cup',$1,'upcoming','2026-12-06 09:00Z',$2) returning id`,[format,JSON.stringify(settings)])).rows[0].id;
 for(let i=1;i<=n;i++) await db.query('insert into championship_teams(championship_id,name,seed) values($1,$2,$3)',[id,`Team ${i}`,i]);
 await db.query('select championship_generate_fixtures($1)',[id]);return id;
}
type Match={id:string;home_team_id:string;away_team_id:string;status:string;round:number;plan_key:string;home_score:number;away_score:number;winner_team_id:string};
async function matches(db:PGlite,id:string){return (await db.query<Match>('select * from championship_matches where championship_id=$1 order by round,sequence,plan_key',[id])).rows;}
async function finish(db:PGlite,m:Match,home=2,away=0,penalties:Record<string,number>={}){
 await db.query('update championship_matches set home_score=$2,away_score=$3 where id=$1',[m.id,home,away]);
 await db.query('select championship_validate_finish($1,$2)',[m.id,JSON.stringify(penalties)]);
 await db.query("update championship_matches set status='completed',completed_at=now() where id=$1",[m.id]);
 await db.query('select championship_refresh_competition(championship_id) from championship_matches where id=$1',[m.id]);
}
async function state(db:PGlite,id:string){return (await db.query<{status:string;winner_team_id:string}>('select status,winner_team_id from championships where id=$1',[id])).rows[0];}

test('single final rejects unresolved tie and persists penalty winner, title and runner-up',async()=>{
 const db=await database();try{
 const id=await create(db,'single_final');const [m]=await matches(db,id);
 await assert.rejects(()=>db.query('select championship_validate_finish($1)',[m.id]),/winner is required/);
 await finish(db,m,1,1,{home_penalties:5,away_penalties:4});
 assert.deepEqual(await state(db,id),{status:'completed',winner_team_id:m.home_team_id});
 assert.equal((await db.query('select * from championship_awards where championship_id=$1',[id])).rows.length,2);
 }finally{await db.close();}
});

test('best of five ends after third win, marks unneeded games and reopens after correction',async()=>{
 const db=await database();try{
 const id=await create(db,'best_of',2,{best_of:5});const list=await matches(db,id);const champion=list[0].home_team_id;
 for(const m of list.slice(0,3)) await finish(db,m,m.home_team_id===champion?2:0,m.home_team_id===champion?0:2);
 assert.equal((await state(db,id)).winner_team_id,champion);
 assert.deepEqual((await matches(db,id)).map(m=>m.status),['completed','completed','completed','not_needed','not_needed']);
 await finish(db,list[2],0,2);assert.equal((await state(db,id)).status,'active');
 assert.equal((await matches(db,id))[3].status,'scheduled');
 }finally{await db.close();}
});

test('two legs uses aggregate, alternates hosts, and resolves only the aggregate tie',async()=>{
 const db=await database();try{
 const id=await create(db,'two_leg');const [first,second]=await matches(db,id);
 assert.equal(first.home_team_id,second.away_team_id);await finish(db,first,4,1);
 await finish(db,second,2,0);assert.equal((await state(db,id)).winner_team_id,first.home_team_id);
 const tie=await create(db,'two_leg');const [a,b]=await matches(db,tie);await finish(db,a,1,0);
 await db.query('update championship_matches set home_score=1 where id=$1',[b.id]);
 await assert.rejects(()=>db.query('select championship_validate_finish($1)',[b.id]),/winner is required/);
 await finish(db,b,1,0,{home_penalties:2,away_penalties:4});assert.equal((await state(db,tie)).winner_team_id,a.home_team_id);
 }finally{await db.close();}
});

test('six-team league schedules every pair, excludes live results and crowns official leader',async()=>{
 const db=await database();try{
 const id=await create(db,'league',6);const list=await matches(db,id);assert.equal(list.length,15);
 assert.equal(new Set(list.map(m=>[m.home_team_id,m.away_team_id].sort().join(':'))).size,15);
 await db.query("update championship_matches set status='first_half',home_score=9 where id=$1",[list[0].id]);
 let rows=(await db.query<{s:{played:number}[]}>('select championship_official_standings($1) s',[id])).rows[0].s;assert.ok(rows.every(r=>r.played===0));
 const teams=(await db.query<{id:string}>('select id from championship_teams where championship_id=$1 order by seed',[id])).rows.map(t=>t.id);
 for(const m of list) await finish(db,m,teams.indexOf(m.home_team_id)<teams.indexOf(m.away_team_id)?2:0,teams.indexOf(m.home_team_id)<teams.indexOf(m.away_team_id)?0:2);
 const s=(await db.query<{s:{team_id:string;points:number;played:number}[]}>('select championship_official_standings($1) s',[id])).rows[0].s;
 assert.equal(s[0].points,15);assert.ok(s.every(r=>r.played===5));assert.equal((await state(db,id)).winner_team_id,teams[0]);
 }finally{await db.close();}
});

test('odd double league produces complete pair counts and safe recurring schedule with rest',async()=>{
 const db=await database();try{
 const id=await create(db,'league',5,{meetings:2,schedule:{weekdays:[0],fields:['North','South'],daily_start:'09:00',daily_end:'20:00',rest_minutes:60}});
 const list=await matches(db,id);assert.equal(list.length,20);
 const violations=await db.query(`select a.id from championship_matches a join championship_matches b on a.id<b.id and a.championship_id=b.championship_id where a.championship_id=$1 and (extract(dow from a.kickoff_at)<>0 or ((a.home_team_id in (b.home_team_id,b.away_team_id) or a.away_team_id in (b.home_team_id,b.away_team_id)) and abs(extract(epoch from(a.kickoff_at-b.kickoff_at)))<105*60))`,[id]);assert.equal(violations.rows.length,0);
 }finally{await db.close();}
});

test('eight-team knockout advances quarterfinals through final and blocks unsafe winner correction',async()=>{
 const db=await database();try{
 const id=await create(db,'knockout',8);let list=await matches(db,id);assert.equal(list.length,7);
 for(const m of list.filter(m=>m.round===1)) await finish(db,m);
 list=await matches(db,id);const semi=list.find(m=>m.round===2)!;assert.ok(semi.home_team_id&&semi.away_team_id);
 await finish(db,semi);const first=list[0];
 await db.query('update championship_matches set home_score=0,away_score=3 where id=$1',[first.id]);
 await assert.rejects(()=>db.query('select championship_validate_finish($1)',[first.id]),/dependent knockout match has already begun/);
 await finish(db,list.find(m=>m.round===2&&m.id!==semi.id)!);
 list=await matches(db,id);await finish(db,list.find(m=>m.round===3)!);
 assert.equal((await state(db,id)).status,'completed');
 }finally{await db.close();}
});

test('five-team bracket advances byes without played credit and supports third place',async()=>{
 const db=await database();try{
 const id=await create(db,'knockout',5,{third_place:true});let list=await matches(db,id);
 assert.equal(list.filter(m=>m.status==='not_needed').length,3);
 for(let round=1;round<=3;round++){
 list=await matches(db,id);for(const m of list.filter(m=>m.round===round&&m.status==='scheduled')){assert.ok(m.home_team_id&&m.away_team_id);await finish(db,m);}
 }
 assert.equal((await state(db,id)).status,'completed');assert.equal((await db.query("select * from championship_awards where championship_id=$1 and kind='third_place'",[id])).rows.length,1);
 }finally{await db.close();}
});

test('groups qualify official ranked teams then complete knockout',async()=>{
 const db=await database();try{
 const id=await create(db,'groups',8,{group_count:2,qualifiers:2});const group=await matches(db,id);assert.equal(group.length,12);
 const ids=(await db.query<{id:string}>('select id from championship_teams where championship_id=$1 order by seed',[id])).rows.map(t=>t.id);
 for(const m of group) await finish(db,m,ids.indexOf(m.home_team_id)<ids.indexOf(m.away_team_id)?2:0,ids.indexOf(m.home_team_id)<ids.indexOf(m.away_team_id)?0:2);
 let ko=(await matches(db,id)).filter(m=>m.plan_key.startsWith('gko'));assert.equal(ko.length,3);
 for(const m of ko.filter(m=>m.home_team_id&&m.away_team_id)) await finish(db,m);
 ko=(await matches(db,id)).filter(m=>m.plan_key.startsWith('gko'));await finish(db,ko.at(-1)!);assert.equal((await state(db,id)).status,'completed');
 }finally{await db.close();}
});

test('official event statistics correct after deletion; own goals and shootouts do not count as player goals',async()=>{
 const db=await database();try{
 const id=await create(db,'single_final');const [m]=await matches(db,id);
 const p=(await db.query<{id:string}>("insert into championship_players(championship_id,team_id,name,role) values($1,$2,'Keeper','goalkeeper') returning id",[id,m.home_team_id])).rows[0].id;
 for(const kind of ['goal','own_goal','penalty_scored','match_started']) await db.query(`insert into championship_events(championship_id,match_id,request_id,kind,player_id,data) values($1,$2,gen_random_uuid(),$3,$4,$5)`,[id,m.id,kind,p,JSON.stringify(kind==='penalty_scored'?{shootout:true}:kind==='match_started'?{lineup_player_ids:[p]}:{})]);
 assert.equal((await db.query<{s:{goals:number}[]}>('select championship_statistics($1) s',[id])).rows[0].s[0].goals,0);
 await finish(db,m,2,0);let s=(await db.query<{s:{goals:number;matches_played:number;clean_sheets:number}[]}>('select championship_statistics($1) s',[id])).rows[0].s[0];assert.equal(s.goals,1);assert.equal(s.matches_played,1);assert.equal(s.clean_sheets,1);
 await db.query("update championship_events set deleted_at=now() where match_id=$1 and kind='goal'",[m.id]);await db.query('select championship_refresh_competition($1)',[id]);
 s=(await db.query<{s:typeof s[]}>('select championship_statistics($1) s',[id])).rows[0].s[0];assert.equal(s.goals,0);
 assert.equal((await db.query("select * from championship_awards where championship_id=$1 and kind='golden_boot'",[id])).rows.length,0);
 }finally{await db.close();}
});

test('multiteam head-to-head mini table follows configured rules and unresolved cycle needs organizer tie rank',async()=>{
 const db=await database();try{
 const id=await create(db,'league',5);await db.query(`update championships set rules=jsonb_set(rules,'{tiebreakers}','["points","head_to_head"]') where id=$1`,[id]);
 const ids=(await db.query<{id:string}>('select id from championship_teams where championship_id=$1 order by seed',[id])).rows.map(t=>t.id);
 // A beats B/C; B beats C/D; C beats D/E; D beats A; E beats A/B; D draws E.
 const beat=new Set(['0:1','0:2','1:2','1:3','2:3','2:4','3:0','4:0','4:1']);
 for(const m of await matches(db,id)){const a=ids.indexOf(m.home_team_id),b=ids.indexOf(m.away_team_id);await finish(db,m,beat.has(`${a}:${b}`)?1:0,beat.has(`${b}:${a}`)?1:0);}
 const rows=(await db.query<{s:{team_id:string;points:number;rank:number}[]}>('select championship_official_standings($1) s',[id])).rows[0].s;
 assert.deepEqual(rows.filter(r=>r.points===6).map(r=>r.team_id),ids.slice(0,3));
 const cycle=await create(db,'league',3);const games=await matches(db,cycle);const teams=(await db.query<{id:string}>('select id from championship_teams where championship_id=$1 order by seed',[cycle])).rows.map(t=>t.id);
 for(const m of games){const h=teams.indexOf(m.home_team_id),a=teams.indexOf(m.away_team_id);const homeWins=(h+1)%3===a;await finish(db,m,homeWins?1:0,homeWins?0:1);}
 assert.equal((await state(db,cycle)).status,'upcoming');
 const tied=(await db.query<{s:{tied:boolean}[]}>('select championship_official_standings($1) s',[cycle])).rows[0].s;assert.ok(tied.every(r=>r.tied));
 await db.query('update championship_teams set tie_break_rank=seed where championship_id=$1',[cycle]);await db.query('select championship_refresh_competition($1)',[cycle]);assert.equal((await state(db,cycle)).winner_team_id,teams[0]);
 }finally{await db.close();}
});

test('three-team third place resolves the bye without inventing a played match',async()=>{
 const db=await database();try{
 const id=await create(db,'knockout',3,{third_place:true});for(let round=1;round<=2;round++)for(const m of (await matches(db,id)).filter(m=>m.round===round&&m.status==='scheduled'&&m.home_team_id&&m.away_team_id))await finish(db,m);
 assert.equal((await state(db,id)).status,'completed');assert.equal((await matches(db,id)).find(m=>m.plan_key.endsWith(':third'))?.status,'not_needed');
 assert.equal((await db.query("select * from championship_awards where championship_id=$1 and kind='third_place'",[id])).rows.length,1);
 }finally{await db.close();}
});

test('two-leg first-leg correction recalculates aggregate champion',async()=>{
 const db=await database();try{
 const id=await create(db,'two_leg');const [a,b]=await matches(db,id);await finish(db,a,3,0);await finish(db,b,1,0);assert.equal((await state(db,id)).winner_team_id,a.home_team_id);
 await finish(db,a,0,2);assert.equal((await state(db,id)).winner_team_id,b.home_team_id);
 }finally{await db.close();}
});

test('recurrence preserves local kickoff across daylight saving and persists UTC instants',async()=>{
 const db=await database();try{
 const id=await create(db,'rivalry',2,{games:2,schedule:{recurrence_days:7,daily_start:'09:00',daily_end:'21:00'}});
 await db.query("update championships set timezone='America/New_York',start_at='2027-03-07T14:00:00Z' where id=$1",[id]);await db.query('select championship_generate_fixtures($1)',[id]);
 const times=(await db.query<{local:string;utc:string}>("select (kickoff_at at time zone 'America/New_York')::text local,(kickoff_at at time zone 'UTC')::text utc from championship_matches where championship_id=$1 order by sequence",[id])).rows;
 assert.equal(times[0].local,'2027-03-07 09:00:00');assert.equal(times[1].local,'2027-03-14 09:00:00');assert.equal(times[1].utc,'2027-03-14 13:00:00');
 }finally{await db.close();}
});

test('custom fixtures remain organizer-defined and official forfeits award configured points',async()=>{
 const db=await database();try{
 const id=await create(db,'custom');assert.equal((await matches(db,id)).length,0);
 const access=(await db.query<{allowed:boolean}>("select has_function_privilege('authenticated','championship_generate_fixtures(uuid,jsonb)','execute') allowed")).rows[0].allowed;assert.equal(access,false);
 const teams=(await db.query<{id:string}>('select id from championship_teams where championship_id=$1 order by seed',[id])).rows;
 const m=(await db.query<Match>("insert into championship_matches(championship_id,plan_key,stage,home_team_id,away_team_id,forfeit_team_id,home_score,away_score,status) values($1,'manual:1','custom',$2,$3,$3,3,0,'forfeit') returning *",[id,teams[0].id,teams[1].id])).rows[0];
 await db.query('select championship_validate_finish($1)',[m.id]);await db.query('select championship_refresh_competition($1)',[id]);
 assert.equal((await state(db,id)).winner_team_id,teams[0].id);
 const s=(await db.query<{s:{team_id:string;points:number}[]}>('select championship_official_standings($1) s',[id])).rows[0].s;assert.equal(s[0].points,3);
 }finally{await db.close();}
});

test('withdrawn bye team automatically forfeits once later knockout opponent is assigned',async()=>{
 const db=await database();try{
 const id=await create(db,'knockout',3);let list=await matches(db,id);const bye=list.find(m=>m.status==='not_needed')!;await db.query('update championship_teams set withdrawn=true where id=$1',[bye.winner_team_id]);
 await finish(db,list.find(m=>m.round===1&&m.status==='scheduled')!);list=await matches(db,id);const final=list.find(m=>m.round===2)!;assert.equal(final.status,'forfeit');assert.notEqual((await state(db,id)).winner_team_id,bye.winner_team_id);assert.equal((await state(db,id)).status,'completed');
 }finally{await db.close();}
});

test('best-of withdrawal settles required wins and leaves later automatic forfeits not needed',async()=>{
 const db=await database();try{
 const id=await create(db,'best_of',2,{best_of:5});const list=await matches(db,id);const loser=list[0].home_team_id;await db.query('update championship_teams set withdrawn=true where id=$1',[loser]);await db.query('select championship_refresh_competition($1)',[id]);
 assert.equal((await state(db,id)).status,'completed');assert.deepEqual((await matches(db,id)).map(m=>m.status),['forfeit','forfeit','forfeit','not_needed','not_needed']);
 }finally{await db.close();}
});

test('same-winner group correction clears ambiguous unplayed qualifiers and rejects once knockout has begun',async()=>{
 const db=await database();try{
 const id=await create(db,'groups',3,{group_count:1,qualifiers:2});const ids=(await db.query<{id:string}>('select id from championship_teams where championship_id=$1 order by seed',[id])).rows.map(t=>t.id);
 const games=await matches(db,id);let corrected:Match|undefined;
 // A beats B 2-0, B beats C 1-0, C beats A 1-0: qualifiers are initially A and C.
 for(const m of games){const h=ids.indexOf(m.home_team_id),a=ids.indexOf(m.away_team_id);const homeWins=(h+1)%3===a;const isAB=[h,a].includes(0)&&[h,a].includes(1);if(isAB)corrected=m;await finish(db,m,homeWins?(isAB?2:1):0,homeWins?0:(isAB?2:1));}
 let final=(await matches(db,id)).find(m=>m.plan_key.startsWith('gko'))!;assert.ok(final.home_team_id&&final.away_team_id);
 const old=(await matches(db,id)).find(m=>m.id===corrected!.id)!;
 await finish(db,old,old.home_team_id===ids[0]?1:0,old.home_team_id===ids[0]?0:1);
 final=(await matches(db,id)).find(m=>m.plan_key.startsWith('gko'))!;assert.equal(final.home_team_id,null);assert.equal(final.away_team_id,null);assert.equal(final.winner_team_id,null);
 // Restore the resolved group table, then begin the final before repeating that correction.
 await finish(db,old,old.home_team_id===ids[0]?2:0,old.home_team_id===ids[0]?0:2);final=(await matches(db,id)).find(m=>m.plan_key.startsWith('gko'))!;
 await db.query("update championship_matches set status='first_half' where id=$1",[final.id]);
 await db.exec('begin');await db.query('update championship_matches set home_score=$2,away_score=$3 where id=$1',[old.id,old.home_team_id===ids[0]?1:0,old.home_team_id===ids[0]?0:1]);
 await db.query('select championship_validate_finish($1)',[old.id]);await assert.rejects(()=>db.query('select championship_refresh_competition($1)',[id]),/qualification tied after knockout play has begun/);await db.exec('rollback');
 assert.equal((await matches(db,id)).find(m=>m.id===final.id)?.status,'first_half');assert.equal((await matches(db,id)).find(m=>m.id===old.id)?.home_score,old.home_score);
 }finally{await db.close();}
});
