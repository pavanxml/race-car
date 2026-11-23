import test from 'node:test';
import assert from 'node:assert/strict';
import {DriveInput} from '../app/game/drive-input.ts';
import {layoutDriverLabels} from '../app/game/driver-labels.ts';
import {stepVehicle} from '../app/game/physics.ts';

test('normal GAS keeps accelerating when another accelerator key or finger is released',()=>{
 const controls=new DriveInput(),state={x:0,z:0,yaw:0,vx:0,vz:0,steer:0,nitro:100,speed:0,slip:0,boosting:false};
 const step=()=>{for(let i=0;i<120;i++)stepVehicle(state,controls.state,{maxSpeed:90,acceleration:11,grip:8,nitroCapacity:1},1/120);};
 controls.set('throttle','pointer:1',true);controls.set('throttle','key:KeyW',true);step();const first=state.speed;
 controls.set('throttle','key:KeyW',false);step();assert.ok(state.speed>first);
 controls.set('throttle','pointer:2',true);controls.set('throttle','pointer:1',false);assert.equal(controls.state.throttle,true);
 controls.set('throttle','pointer:1',false);assert.equal(controls.state.throttle,true,'lost capture after pointerup is harmless');
 controls.set('throttle','pointer:2',false);const released=state.speed;step();assert.ok(state.speed<released,'releasing the last GAS input coasts');
 controls.set('brake','pointer:3',true);step();assert.ok(state.speed<released*.5,'brake still slows the car');
});

test('pause and lost focus clear all pedals without stale releases cancelling new input',()=>{
 const controls=new DriveInput();controls.set('throttle','pointer:1',true);controls.set('left','key:KeyA',true);controls.clear();
 assert.ok(Object.values(controls.state).every(v=>!v));controls.set('throttle','pointer:2',true);controls.set('throttle','pointer:1',false);assert.equal(controls.state.throttle,true);
});

test('driver names stay readable at either edge and do not overlap a crowded grid',()=>{
 for(const [width,height] of [[717,390],[1280,800]]){
  const labels=Array.from({length:8},(_,i)=>({id:String(i),x:i<4?-1.02:1.02,y:0,z:.8,distance:10+i,width:155}));
  const placed=layoutDriverLabels(labels,width,height);assert.equal(placed.length,8);
  for(const p of placed){assert.ok(p.x-p.width/2>=8&&p.x+p.width/2<=width-8);assert.ok(p.y>=28&&p.y<=height-8);
   for(const q of placed)if(p!==q)assert.ok(Math.abs(p.x-q.x)>=(p.width+q.width)/2||Math.abs(p.y-q.y)>=29);
  }
 }
 assert.equal(layoutDriverLabels([{id:'behind',x:0,y:0,z:2,distance:3,width:100}],717,390).length,0);
});
