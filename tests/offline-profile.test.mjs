import test from 'node:test';import assert from 'node:assert/strict';
import {OfflineProfile} from '../native/offline-profile.ts';
import {TRACKS} from '../app/game/data.ts';
const storage=()=>{const values=new Map();return {getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)}};
const result={time:120,bestLap:120,position:1,drift:0,topSpeed:220};
test('installed championship launches offline, saves rewards and unlocks the next circuit across restarts',()=>{
 const disk=storage(),p=new OfflineProfile(disk);const r=p.request({action:'begin',mode:'career',track:'melbourne',event:0});
 const saved=p.request({action:'finish',id:r.id,result});assert.equal(saved.profile.career,1);assert.equal(saved.profile.races,1);assert.equal(saved.reward,5000);
 const next=new OfflineProfile(disk);assert.equal(next.request().profile.credits,5000);assert.equal(next.request().history.length,1);
 const again=next.request({action:'finish',id:r.id,result});assert.equal(again.reward,0);assert.equal(again.profile.credits,5000);
});
test('garage paint, upgrades and driver name survive restart without internet',()=>{
 const disk=storage(),p=new OfflineProfile(disk),r=p.request({action:'begin',mode:'career',event:0});p.request({action:'finish',id:r.id,result});
 p.request({action:'name',name:'Alex'});p.request({action:'paint',car:'vortex',color:'#1765c4'});p.request({action:'upgrade',car:'vortex',part:'engine'});
 const d=new OfflineProfile(disk).request();assert.equal(d.profile.name,'Alex');assert.equal(d.cars[0].color,'#1765c4');assert.equal(d.cars[0].engine,1);assert.equal(d.profile.credits,2500);
 assert.throws(()=>p.request({action:'buy',car:'inferno'}));
});
test('multiplayer uses host track and lap count without trusting the local menu selection',()=>{
 const p=new OfflineProfile(storage());const r=p.request({action:'begin',mode:'multi',room:'ABC123',track:'melbourne',laps:5},{id:'ABC123',track:'shanghai',laps:2});
 assert.equal(r.track,'shanghai');assert.equal(r.laps,2);assert.equal(r.mode,'multi');
 assert.throws(()=>p.request({action:'begin',mode:'multi',room:'ABC123'}));
});
test('locked circuits and invalid results cannot overwrite the device save',()=>{
 const disk=storage(),p=new OfflineProfile(disk);assert.throws(()=>p.request({action:'begin',mode:'quick',track:'shanghai'}));
 const r=p.request({action:'begin',mode:'quick',track:'melbourne'});assert.throws(()=>p.request({action:'finish',id:r.id,result:{...result,bestLap:NaN}}));assert.equal(p.request().profile.races,0);
});

test('a new installed profile can join all online circuits without unlocking its solo calendar',()=>{
 const p=new OfflineProfile(storage());
 for(const track of TRACKS){const race=p.request({action:'begin',mode:'multi',room:'ABC123'},{id:'ABC123',track:track.id,laps:3});assert.equal(race.track,track.id);}
 assert.equal(p.request().profile.career,0);
 assert.throws(()=>p.request({action:'begin',mode:'quick',track:TRACKS.at(-1).id}));
});
