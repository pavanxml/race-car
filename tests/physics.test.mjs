import test from 'node:test';
import assert from 'node:assert/strict';
import {stepVehicle,steeringAssist,LapTracker} from '../app/game/physics.ts';
const spec={maxSpeed:90,acceleration:11,grip:8,nitroCapacity:1};
const state=()=>({x:0,z:0,yaw:0,vx:0,vz:0,steer:0,nitro:100,speed:0,slip:0,boosting:false});
const controls=(overrides={})=>({throttle:false,brake:false,left:false,right:false,drift:false,nitro:false,...overrides});
function run(s,input,seconds,dt=1/120){for(let i=0;i<seconds/dt;i++)stepVehicle(s,input,spec,dt);return s;}
test('braking stops before held brake selects reverse; throttle pulls forward again',()=>{
 const s=run(state(),controls({throttle:true}),8);assert(s.speed>35&&s.z<0);
 for(let i=0;i<1200&&s.speed>.05;i++)stepVehicle(s,controls({brake:true}),spec,1/120);
 assert.ok(s.speed<.1);assert.ok(s.vz<=.01);
 run(s,controls({brake:true}),.2);assert.ok(s.speed<.1,'reverse has a deliberate standstill delay');
 const z=s.z;run(s,controls({brake:true}),3);assert.ok(s.reversing&&s.vz>0&&s.z>z);assert.ok(s.speed<=8.01);
 run(s,controls({throttle:true}),3);assert.ok(!s.reversing&&s.vz<0);
});

test('turning cannot create kinetic energy while coasting',()=>{
 const s={...state(),vz:-55,speed:55};let previous=s.speed;
 for(let i=0;i<240;i++){stepVehicle(s,controls({left:true}),spec,1/120);assert.ok(s.speed<=previous+1e-9);previous=s.speed;}
});

test('the online race menu holds the car stopped instead of selecting reverse',()=>{
 const s={...state(),reverseHold:1};
 for(let i=0;i<360;i++)stepVehicle(s,controls({brake:true}),{...spec,allowReverse:false},1/120);
 assert.equal(s.speed,0);assert.equal(s.z,0);assert.equal(s.reversing,false);
});
test('nitro trades reservoir for higher acceleration and refills',()=>{const normal=run(state(),controls({throttle:true}),4);const boosted=run(state(),controls({throttle:true,nitro:true}),4);assert(boosted.speed>normal.speed);assert(boosted.nitro<20);const before=boosted.nitro;run(boosted,controls(),3);assert(boosted.nitro>before);assert(boosted.nitro<=100);});
test('drifting preserves more lateral slip than normal cornering',()=>{const a=run(state(),controls({throttle:true}),6),b={...a};run(a,controls({throttle:true,left:true}),1);run(b,controls({throttle:true,left:true,drift:true}),1);assert(b.slip>a.slip*1.5);assert(b.x<0);});
test('integration remains consistent across frame steps',()=>{const a=run(state(),controls({throttle:true,right:true}),5,1/120),b=run(state(),controls({throttle:true,right:true}),5,1/240);assert(Math.hypot(a.x-b.x,a.z-b.z)<1);assert(Math.abs(a.speed-b.speed)<.3);});
test('lap requires every sector and forward finish crossing',()=>{const tracker=new LapTracker();for(let i=0;i<=100;i++)tracker.update((i%100)/100);assert.equal(tracker.lap,1);assert.equal(tracker.sector,0);const cheat=new LapTracker();cheat.update(.8);cheat.update(.01);assert.equal(cheat.lap,0);const backwards=new LapTracker();for(let i=100;i>=0;i--)backwards.update(i/100);assert.equal(backwards.lap,0);});

test('analog steering assist settles on a straight without left-right jitter',()=>{
 const s={x:.5,z:0,yaw:0,vx:0,vz:-30,steer:0,nitro:100,speed:30,slip:0,boosting:false};let tailSteer=0;
 for(let i=0;i<1440;i++){const distance=10+s.speed*.32,yaw=Math.atan2(s.x,distance),delta=yaw-s.yaw;stepVehicle(s,{throttle:s.speed<30,brake:s.speed>32,left:false,right:false,drift:false,nitro:false},{steering:steeringAssist(delta,s.speed),maxSpeed:96,acceleration:10.7,grip:13.3,nitroCapacity:1},1/120);if(i>1200)tailSteer=Math.max(tailSteer,Math.abs(s.steer));}
 assert.ok(Math.abs(s.x)<.05,`lateral error ${s.x}`);assert.ok(tailSteer<.002,`steering chatter ${tailSteer}`);
});
