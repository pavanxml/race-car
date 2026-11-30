import test from 'node:test';
import assert from 'node:assert/strict';
import {carContact,resolveCarContact,resolveCarPair,separateVisibleCars,trafficSpeed} from '../app/game/car-contact.ts';

test('nose, side and angled contact use the full car body; a clear overtake remains free',()=>{
 const a={x:0,z:0,yaw:0};assert.ok(carContact(a,{x:0,z:-5.3,yaw:0}),'front wing contact');
 assert.ok(carContact(a,{x:2,z:0,yaw:0}),'wheel-to-wheel contact');
 assert.ok(carContact(a,{x:2.5,z:0,yaw:Math.PI/2}),'crossing car contact');
 assert.equal(carContact(a,{x:2.5,z:0,yaw:0}),null,'clean side-by-side pass');
 assert.equal(carContact(a,{x:0,z:-5.7,yaw:0}),null,'bumper clearance');
});

test('a faster following car stops at the leading bumper instead of driving through it',()=>{
 const lead={x:0,z:-15,yaw:0,vx:0,vz:-20,speed:20};const follower={x:0,z:0,yaw:0,vx:0,vz:-55,speed:55};let touched=false;
 for(let i=0;i<480;i++){
  lead.z+=lead.vz/120;follower.z+=follower.vz/120;
  touched=resolveCarContact(follower,lead)||touched;
  assert.equal(carContact(follower,lead),null);assert.ok(follower.z>lead.z);
 }
 assert.ok(touched);assert.ok(-follower.vz<=20.01,'contact removes the forward closing speed while allowing a sideways nudge');
});

test('prediction overlaps are separated without moving the local car',()=>{
 const own={x:0,z:0,yaw:0,fixed:true},cars=[own,{x:1.9,z:-2,yaw:0},{x:-1.9,z:-2,yaw:0},{x:0,z:-5.4,yaw:.12}];
 separateVisibleCars(cars);assert.equal(own.x,0);assert.equal(own.z,0);
 for(let i=0;i<cars.length;i++)for(let j=i+1;j<cars.length;j++)assert.equal(carContact(cars[i],cars[j]),null);
});

test('two independently controlled cars remain separated during a long side contact',()=>{
 const a={x:-1.3,z:0,yaw:0,vx:2,vz:-40,speed:40},b={x:1.3,z:0,yaw:0,vx:-2,vz:-40,speed:40};
 for(let i=0;i<600;i++){
  a.x+=a.vx/120;a.z+=a.vz/120;b.x+=b.vx/120;b.z+=b.vz/120;
  resolveCarContact(a,b,-1);resolveCarContact(b,a,1);assert.equal(carContact(a,b),null);
 }
 assert.ok(Math.abs(a.z-b.z)<.001);
});

test('a 20-car grid brakes for stopped traffic without overlapping',()=>{
 const cars=Array.from({length:20},(_,i)=>({x:i%2?3:-3,z:Math.floor(i/2)*8,yaw:0,speed:i<2?0:35}));
 for(let frame=0;frame<1800;frame++){
  for(let i=0;i<cars.length;i++){
   const a=cars[i],leader=i<2?null:cars[i-2];
   a.speed=trafficSpeed(a.speed,i<2?0:45,leader?a.z-leader.z:Infinity,leader?.speed??0,1/120);a.z-=a.speed/120;
  }
  for(let i=0;i<cars.length;i++)for(let j=i+1;j<cars.length;j++)assert.equal(carContact(cars[i],cars[j]),null);
 }
 assert.ok(cars.every(a=>a.speed<.1));
});

test('contact exchanges velocity without adding energy or blocking a reverse escape',()=>{
 const a={x:0,z:0,yaw:0,vx:0,vz:-30,speed:30},b={x:0,z:-5.4,yaw:0,vx:0,vz:-10,speed:10};
 assert.ok(resolveCarPair(a,b));assert.equal(carContact(a,b),null);
 assert.ok(a.speed*a.speed+b.speed*b.speed<=1000);assert.equal(a.vz+b.vz,-40);
 a.vz=5;a.z+=a.vz/120;assert.equal(resolveCarContact(a,b),false);
});
