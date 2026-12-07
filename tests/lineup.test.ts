import test from 'node:test';
import assert from 'node:assert/strict';
import { assignPositions, getLineup } from '../src/lib/lineup.ts';
import { generateMatch, validateMatchDetails } from '../src/lib/match.ts';

const roster = (size: number) => Array.from({length:size}, (_, id) => ({id:String(id),name:`Player ${id}`,rating:5,role:'player'}));
test('preserves manual positions before role preference without changing roster', () => {
  const players = [{...roster(1)[0],role:'goalkeeper',matchPosition:'forwards'}, {...roster(1)[0],id:'second',role:'defenders'}];
  const before = JSON.stringify(players);
  assert.deepEqual(assignPositions(players).map(p => p.matchPosition), ['FWD','GK']);
  assert.equal(JSON.stringify(players),before);
  assert.notEqual(assignPositions(players)[0],players[0]);
});
test('all roster sizes have deterministic positions and distinct bounded coordinates', () => {
  for(let size=0;size<=50;size++) {
    const players = roster(size);
    const lineup=getLineup(players);
    assert.deepEqual(getLineup(players),lineup);
    assert.deepEqual(lineup.map(p=>p.player.id),players.map(p=>p.id));
    assert.equal(new Set(lineup.map(p=>`${p.x},${p.y}`)).size,size);
    assert.ok(lineup.every(p=>['GK','DEF','CDM','MID','FWD'].includes(p.position) && p.x>0 && p.x<100 && p.y>0 && p.y<100));
    if(size) assert.equal(lineup.filter(p=>p.position==='GK').length,1);
  }
});
test('crowded explicit positions stay distinct and generated teams each get a goalkeeper', () => {
  const crowded=getLineup(roster(50).map(p=>({...p,matchPosition:'MID'})));
  assert.equal(new Set(crowded.map(p=>`${p.x},${p.y}`)).size,50);
  assert.ok(generateMatch(roster(20),3,[]).every(team=>team.players.filter(p=>p.matchPosition==='GK').length===1));
});
test('validates real 24-hour times without rejecting past dates', () => {
  const details={gameDate:'2020-01-01',gameLocation:'Pitch',gameTime:'23:59',playerFee:'0'};
  assert.doesNotThrow(()=>validateMatchDetails(details));
  for(const gameTime of ['24:00','12:60','7:00 PM','7:00']) assert.throws(()=>validateMatchDetails({...details,gameTime}), /HH:mm/);
});

test('every nonempty team has a goalkeeper even when all positions are specified',()=>{
 for(let size=1;size<=50;size++) for(const role of ['midfielder','striker','defender','cdm']) {
  const players=roster(size).map(p=>({...p,role,matchPosition:role}));
  const before=JSON.stringify(players);
  assert.ok(assignPositions(players).some(p=>p.matchPosition==='GK'));
  assert.equal(JSON.stringify(players),before);
 }
 const teams=generateMatch(roster(20).map(p=>({...p,matchPosition:'FWD'})),3,[]);
 assert.ok(teams.every(team=>team.players.some(p=>p.matchPosition==='GK')));
});
test('explicit goalkeeper and CDM are preserved and crowded rows leave room for markers',()=>{
 const players=roster(14).map((p,i)=>({...p,matchPosition:i===0?'GK':'CDM'}));
 const lineup=getLineup(players,3);
 assert.equal(lineup[0].position,'GK');
 assert.ok(lineup.slice(1).every(p=>p.position==='CDM'));
 assert.equal(new Set(lineup.map(p=>`${p.x},${p.y}`)).size,14);
 assert.ok(lineup[0].rowCount>=7);
});
