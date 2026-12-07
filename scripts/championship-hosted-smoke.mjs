// Opt-in hosted acceptance check. Credentials point to isolated accounts created by the operator.
import {createClient} from '@supabase/supabase-js';
import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const config=JSON.parse(await readFile(process.env.CHAMPIONSHIP_SMOKE_CONFIG,'utf8'));
const clients=config.users.map(()=>createClient(config.url,config.key,{auth:{persistSession:false,autoRefreshToken:false}}));
const anonymous=createClient(config.url,config.key,{auth:{persistSession:false}});
let id;const received=[];
async function rpc(client,name,args={}) {const {data,error}=await client.rpc(name,args);if(error)throw Error(`${name}: ${error.message}`);return data;}
async function subscribe(client,championship){
 const channel=client.channel(`acceptance-${randomUUID()}`).on('postgres_changes',{event:'UPDATE',schema:'public',table:'championship_matches',filter:`championship_id=eq.${championship}`},p=>received.push(p.new));
 await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Realtime database subscription timed out')),15000);channel.on('system',{},p=>{if(p.status==='ok'&&p.extension==='postgres_changes'){clearTimeout(timer);resolve();}});channel.subscribe(status=>{if(status==='CHANNEL_ERROR'){clearTimeout(timer);reject(Error('Realtime channel error'));}});});return channel;
}
try {
 for(let i=0;i<clients.length;i++){const {error}=await clients[i].auth.signInWithPassword(config.users[i]);if(error)throw Error(`Test login ${i}: ${error.message}`);}
 let state=await rpc(clients[0],'championship_create',{p_payload:{name:'Isolated Realtime acceptance',format:'single_final',privacy:'private',request_id:randomUUID(),teams:[{name:'Red',players:[]},{name:'Blue',players:[]}]}});
 id=state.championship.id;await writeFile(config.cleanupIdFile,id);
 const command=(action,payload={},request=randomUUID(),client=clients[0])=>rpc(client,'championship_command',{p_id:id,p_action:action,p_payload:payload,p_request_id:request});
 const hidden=await anonymous.rpc('championship_state',{p_id:id});assert.ok(hidden.error,'private state must reject anonymous spectator');
 await command('grant_role',{user_id:config.userIds[1],role:'scorekeeper',can_score:true});
 state=await command('publish');let match=state.matches[0];
 let channel=await subscribe(clients[1],id);
 state=await command('start_match',{match_id:match.id});match=state.matches[0];
 const first=randomUUID(),goal={match_id:match.id,team_id:match.home_team_id,kind:'goal'};
 await Promise.all([command('record_event',goal,first),command('record_event',goal,first),command('record_event',goal,randomUUID(),clients[1])]);
 await new Promise((resolve,reject)=>{const end=Date.now()+12000;const interval=setInterval(()=>{if(received.some(x=>x.home_score===2)){clearInterval(interval);resolve();}else if(Date.now()>end){clearInterval(interval);reject(Error('Viewer did not receive authoritative score; observed '+JSON.stringify(received.map(x=>({score:x.home_score,status:x.status})))) );}},100);});
 state=await rpc(clients[1],'championship_state',{p_id:id});assert.equal(state.matches[0].home_score,2);assert.equal(state.events.filter(e=>e.kind==='goal').length,2);
 await clients[1].removeChannel(channel);
 state=await command('pause_match',{match_id:match.id});assert.equal(state.matches[0].clock_started_at,null);
 state=await command('resume_match',{match_id:match.id});assert.ok(state.matches[0].clock_started_at);
 channel=await subscribe(clients[1],id);state=await rpc(clients[1],'championship_state',{p_id:id});assert.equal(state.matches[0].home_score,2);assert.equal(state.matches[0].status,'first_half');
 match=state.matches[0];state=await command('end_match',{match_id:match.id,expected_version:match.version,confirm:true});assert.equal(state.championship.status,'completed');
 console.log(JSON.stringify({passed:true,checks:['password sessions','private anonymous rejection','two authorized concurrent scorekeepers','same-request duplicate prevention','Realtime viewer score delivery','pause/resume server clock','reconnect authoritative reload','official winner finalization']}));
} finally {for(const c of [...clients,anonymous])await c.removeAllChannels();}
