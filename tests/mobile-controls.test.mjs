import test from 'node:test';
import assert from 'node:assert/strict';
import {screenRoll,tiltAxis,TiltSteering} from '../app/game/tilt-steering.ts';
import {applyTrackBoundary,TRACK_EDGE,stepVehicle} from '../app/game/physics.ts';
const state=()=>({x:0,z:0,yaw:0,vx:0,vz:-55,steer:0,nitro:100,speed:55,slip:0,boosting:false});
test('the main racing surface has no edge penalty',()=>{
 const safeEdge=TRACK_EDGE.paint-TRACK_EDGE.carHalfWidth;
 for(const offset of [0,4,7.5,safeEdge,-4,-7.5,-safeEdge]){
  const car=state();car.x=offset;const before={...car};
  for(let n=0;n<240;n++)applyTrackBoundary(car,offset,1,0,1/120);
  assert.deepEqual(car,before,`road offset ${offset}`);
 }
});
const edgeSpeed=(offset,steps=120)=>{
 const car=state();car.x=offset;
 for(let n=0;n<steps;n++)applyTrackBoundary(car,offset,1,0,1/steps);
 assert.equal(car.x,offset,'paint and curbs must not push the car inward');
 return car.speed;
};
test('edge slowdown starts at outside-wheel contact and strengthens across the curb',()=>{
 let previous=55;
 for(const offset of [7.82,8,8.3,8.7,8.9,9.2,9.6,9.8]){
  const speed=edgeSpeed(offset);
  assert.ok(speed<previous,`gradual slowdown at ${offset}`);
  previous=speed;
 }
 assert.ok(edgeSpeed(7.82)>55*.99,'first contact must ease into the slowdown');
 assert.ok(edgeSpeed(8.7)<55*.7,'the painted edge must noticeably slow the car');
 assert.ok(edgeSpeed(8.9)<55*.55,'riding the curb must lose substantial speed');
 assert.ok(edgeSpeed(9.8)<55*.2,'runoff must slow the car more than the curb');
});
test('edge slowdown matches on both sides and at different frame rates',()=>{
 for(const offset of [7.9,8.5,8.9,9.4,9.8]){
  const expected=edgeSpeed(offset);
  for(const steps of [30,60,120])for(const side of [-1,1]){
   assert.ok(Math.abs(edgeSpeed(side*offset,steps)-expected)<1e-9);
  }
 }
});
test('crossing the paint or curb boundary has no sudden speed drop',()=>{
 for(const boundary of [TRACK_EDGE.paint,TRACK_EDGE.curb,TRACK_EDGE.runoff]){
  const offset=boundary-TRACK_EDGE.carHalfWidth;
  assert.ok(Math.abs(edgeSpeed(offset-.0001)-edgeSpeed(offset+.0001))<.01);
 }
});
test('barriers stop outward motion on both sides while allowing a slowed slide',()=>{
 for(const side of [-1,1]){
  const car=state();car.x=side*10.3;car.vx=side*5;
  applyTrackBoundary(car,car.x,1,0,1/120);
  assert.equal(car.x,side*(TRACK_EDGE.barrier-TRACK_EDGE.carHalfWidth));assert.equal(car.vx,0);
  assert.ok(Math.abs(car.vz)>53&&Math.abs(car.vz)<54.5);
  assert.equal(car.speed,Math.hypot(car.vx,car.vz));
 }
});

test('edge drag slows a throttling car, including boost, and normal acceleration returns on track',()=>{
 const spec={maxSpeed:100,acceleration:11,grip:13,nitroCapacity:1};
 for(const nitro of [false,true]){
  const car=state();car.x=9;
  const input={throttle:true,brake:false,left:false,right:false,drift:false,nitro};
  for(let n=0;n<240;n++){stepVehicle(car,input,spec,1/120);applyTrackBoundary(car,car.x,1,0,1/120);}
  assert.ok(car.speed<30,'holding throttle or boost must not cancel the edge slowdown');
  const edgeSpeed=car.speed;car.x=0;
  for(let n=0;n<120;n++){stepVehicle(car,input,spec,1/120);applyTrackBoundary(car,car.x,1,0,1/120);}
  assert.ok(car.speed>edgeSpeed+5,'returning to the racing surface restores acceleration');
 }
});
test('tilt right steers right in either landscape direction',()=>{
 const right=screenRoll(18,-60,90),flippedRight=screenRoll(-18,60,270);
 assert.ok(tiltAxis(right,screenRoll(0,-60,90))<-.5&&tiltAxis(right,screenRoll(0,-60,90))>-.7);
 assert.ok(tiltAxis(flippedRight,screenRoll(0,60,270))<-.5&&tiltAxis(flippedRight,screenRoll(0,60,270))>-.7);
 const car=state();stepVehicle(car,{throttle:true,brake:false,left:false,right:false,drift:false,nitro:false},{steering:-.8,maxSpeed:100,acceleration:10,grip:13,nitroCapacity:1},.1);assert.ok(car.yaw<0,'negative steering turns right');
});
test('tilt left, dead zone, clamping and angle wrap behave predictably',()=>{
 assert.ok(tiltAxis(screenRoll(-18,-60,90),screenRoll(0,-60,90))>.5);
 assert.equal(tiltAxis(2.9,0),0);assert.equal(tiltAxis(-32,0),-1);assert.equal(tiltAxis(32,0),1);assert.ok(Math.abs(tiltAxis(-179,179))<.001);
 assert.equal(screenRoll(null,10,90),null);assert.equal(screenRoll(NaN,10,90),null);assert.equal(screenRoll(0,0,90),null);
});
test('calibration and rotation changes reset steering without a sudden turn',()=>{
 const tilt=new TiltSteering();assert.equal(tilt.sample(9,-60,90,0),0);
 for(let i=1;i<=60;i++)tilt.sample(27,-60,90,i*16.667);
 assert.ok(tilt.axis<-.5&&tilt.axis>-.7);tilt.recenter();assert.equal(tilt.sample(27,-60,90,1100),0);
 assert.equal(tilt.sample(-20,60,270,1200),0);
});
test('tilt smoothing is consistent across sensor event rates',()=>{
 const samples=hz=>{const tilt=new TiltSteering();tilt.sample(0,-60,90,0);for(let i=1;i<=hz;i++)tilt.sample(18,-60,90,i*1000/hz);return tilt.axis;};
 assert.ok(Math.abs(samples(30)-samples(120))<.002);
});
