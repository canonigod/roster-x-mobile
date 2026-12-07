import test from 'node:test';
import assert from 'node:assert/strict';
import {championshipDb,identity} from './championship-db.ts';

test('public withdrawal RPC atomically settles best-of series, records audit and leaves surplus games not needed',async()=>{
 const db=await championshipDb();try{
 await identity(db);await db.exec('set role authenticated');
 type Bundle={championship:{id:string;status:string;winner_team_id:string};teams:{id:string}[];matches:{status:string}[];activity:{action:string}[]};
 const payload={name:'Withdrawal series',format:'best_of',settings:{best_of:5},teams:[{name:'Rovers',confirmed:true},{name:'United',confirmed:true}]};
 let bundle=(await db.query<{s:Bundle}>('select championship_create($1) s',[JSON.stringify(payload)])).rows[0].s;
 bundle=(await db.query<{s:Bundle}>("select championship_command($1,'publish','{}',gen_random_uuid()) s",[bundle.championship.id])).rows[0].s;
 const withdrawn=bundle.teams[0].id;bundle=(await db.query<{s:Bundle}>("select championship_command($1,'withdraw_team',$2,gen_random_uuid()) s",[bundle.championship.id,JSON.stringify({team_id:withdrawn,reason:'Unable to continue'})])).rows[0].s;
 assert.equal(bundle.championship.status,'completed');assert.notEqual(bundle.championship.winner_team_id,withdrawn);
 assert.deepEqual(bundle.matches.map(m=>m.status),['forfeit','forfeit','forfeit','not_needed','not_needed']);assert.ok(bundle.activity.some(a=>a.action==='withdraw_team'));
 }finally{await db.close();}
});
