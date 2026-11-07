import test from 'node:test';
import assert from 'node:assert/strict';
import {TRACKS,EVENTS,circuitUnlocked,advanceCareer} from '../app/game/data.ts';
test('24 rounds have unique playable layouts and only the first starts unlocked',()=>{
 assert.equal(TRACKS.length,24);assert.equal(EVENTS.length,24);assert.equal(new Set(TRACKS.map(t=>t.id)).size,24);assert.equal(new Set(TRACKS.map(t=>JSON.stringify(t.points))).size,24);
 assert.deepEqual(TRACKS.filter(t=>circuitUnlocked(t.id,0)).map(t=>t.id),['melbourne']);
 assert.equal(EVENTS[23].track,'yasmarina');
});
test('every podium unlocks exactly one next circuit; fourth and worse unlock nothing',()=>{
 for(let round=0;round<24;round++){
  for(const position of [1,2,3])assert.equal(advanceCareer(round,round,position),round+1);
  for(const position of [0,4,5,6,1.5,NaN])assert.equal(advanceCareer(round,round,position),round);
  const next=advanceCareer(round,round,3);assert.equal(TRACKS.filter(t=>circuitUnlocked(t.id,next)).length,Math.min(24,round+2));
 }
});
test('replays, locked rounds and forged indexes cannot skip the championship',()=>{
 assert.equal(advanceCareer(5,1,1),5);assert.equal(advanceCareer(0,23,1),0);assert.equal(advanceCareer(0,-1,1),0);assert.equal(advanceCareer(0,.5,1),0);assert.equal(advanceCareer(23,24,1),23);assert.equal(circuitUnlocked('missing',24),false);
});
