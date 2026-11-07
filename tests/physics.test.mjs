import test from 'node:test';
import assert from 'node:assert/strict';
import {stepVehicle,LapTracker} from '../app/game/physics.ts';
const spec={maxSpeed:90,acceleration:11,grip:8,nitroCapacity:1};
const state=()=>({x:0,z:0,yaw:0,vx:0,vz:0,steer:0,nitro:100,speed:0,slip:0,boosting:false});
const controls=(overrides={})=>({throttle:false,brake:false,left:false,right:false,drift:false,nitro:false,...overrides});
function run(s,input,seconds,dt=1/120){for(let i=0;i<seconds/dt;i++)stepVehicle(s,input,spec,dt);return s;}
test('accelerates forward and braking stops without reversing',()=>{const s=run(state(),controls({throttle:true}),8);assert(s.speed>35&&s.z<0);run(s,controls({brake:true}),5);assert(s.speed<.1);assert(s.vz<=.01);});
test('nitro trades reservoir for higher acceleration and refills',()=>{const normal=run(state(),controls({throttle:true}),4);const boosted=run(state(),controls({throttle:true,nitro:true}),4);assert(boosted.speed>normal.speed);assert(boosted.nitro<20);const before=boosted.nitro;run(boosted,controls(),3);assert(boosted.nitro>before);assert(boosted.nitro<=100);});
test('drifting preserves more lateral slip than normal cornering',()=>{const a=run(state(),controls({throttle:true}),6),b={...a};run(a,controls({throttle:true,left:true}),1);run(b,controls({throttle:true,left:true,drift:true}),1);assert(b.slip>a.slip*1.5);assert(b.x<0);});
test('integration remains consistent across frame steps',()=>{const a=run(state(),controls({throttle:true,right:true}),5,1/120),b=run(state(),controls({throttle:true,right:true}),5,1/240);assert(Math.hypot(a.x-b.x,a.z-b.z)<1);assert(Math.abs(a.speed-b.speed)<.3);});
test('lap requires every sector and forward finish crossing',()=>{const tracker=new LapTracker();for(let i=0;i<=100;i++)tracker.update((i%100)/100);assert.equal(tracker.lap,1);assert.equal(tracker.sector,0);const cheat=new LapTracker();cheat.update(.8);cheat.update(.01);assert.equal(cheat.lap,0);const backwards=new LapTracker();for(let i=100;i>=0;i--)backwards.update(i/100);assert.equal(backwards.lap,0);});
