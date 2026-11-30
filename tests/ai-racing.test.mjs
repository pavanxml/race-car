import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {AI_LEVELS,aiSpeedPlan,passingLane,advanceAILane,laneClear} from '../app/game/ai-racing.ts';
import {trafficSpeed,carContact} from '../app/game/car-contact.ts';
import {TRACKS} from '../app/game/data.ts';

test('every circuit has a faster expert lap and a braking envelope before corners',t=>{
 const laps=[];
 for(const track of TRACKS){
  const curve=new THREE.CatmullRomCurve3(track.points.map(([x,z])=>new THREE.Vector3(x,0,z)),true,'centripetal'),points=curve.getSpacedPoints(700).slice(0,-1);
  const plans=AI_LEVELS.map((_,i)=>aiSpeedPlan(points,i)),times=plans.map(plan=>points.reduce((time,p,i)=>time+p.distanceTo(points[(i+1)%points.length])/plan.speeds[i],0));
  assert.ok(times.every(Number.isFinite));for(let level=1;level<times.length;level++)assert.ok(times[level]<times[level-1]*.96,`${track.id}: difficulty must make a meaningful difference`);
  for(const plan of plans)for(let i=0;i<points.length;i++){
   const next=(i+1)%points.length,metres=points[i].distanceTo(points[next]);
   assert.ok(plan.speeds[i]>5&&plan.speeds[i]<=plan.level.topSpeed);
   assert.ok(plan.speeds[i]**2<=plan.speeds[next]**2+2*plan.level.braking*metres+.001,'the approach leaves enough room to brake');
  }
  laps.push(`${track.id}: ${times[1].toFixed(0)}s Challenger / ${times[2].toFixed(0)}s Expert`);
 }
 t.diagnostic(laps.join('; '));
});

test('challenger and expert use race-car straight-line pace instead of the old 160 km/h ceiling',()=>{
 for(const difficulty of [1,2,3]){
  const level=AI_LEVELS[difficulty];let speed=0;
  for(let frame=0;frame<120*30;frame++)speed=trafficSpeed(speed,level.topSpeed,Infinity,0,1/120,level.acceleration*(1-.6*speed/level.topSpeed),level.braking);
  assert.ok(speed*3.6>(difficulty===1?265:310));
 }
});

test('a faster opponent changes lane and completes a clean pass instead of joining a slow queue',()=>{
 let lane=-3,targetLane=lane,speed=45,ahead=28;const leadSpeed=25;let passed=false;
 for(let frame=0;frame<120*10;frame++){
  const traffic=[{ahead,lane:-3,speed:leadSpeed}];
  if(Math.abs(lane-targetLane)<.1)targetLane=passingLane(lane,speed,75,traffic);
  const next=advanceAILane(lane,targetLane,2.4,1/120,traffic,speed);assert.ok(Math.abs(next-lane)<=2.4/120+.00001);lane=next;
  speed=trafficSpeed(speed,75,ahead>0&&Math.abs(lane+3)<2.7?ahead:Infinity,leadSpeed,1/120,9,25);ahead+=(leadSpeed-speed)/120;
  assert.equal(carContact({x:lane,z:0,yaw:0},{x:-3,z:-ahead,yaw:0}),null,'overtaking must not drive through the leading car');
  if(ahead<-8)passed=true;
 }
 assert.ok(passed);assert.ok(Math.abs(lane+3)>2.7);
});

test('AI leaves space for cars alongside and faster cars approaching from behind',()=>{
 assert.equal(laneClear(-3,0,50,[{ahead:0,lane:0,speed:50}]),false);
 assert.equal(laneClear(-3,0,50,[{ahead:-20,lane:0,speed:75}]),false);
 assert.equal(advanceAILane(-3,0,2.4,1/120,[{ahead:0,lane:0,speed:50}],50),-3);
 const traffic=[{ahead:30,lane:-3,speed:25},{ahead:0,lane:0,speed:50},{ahead:0,lane:4,speed:50}];
 assert.equal(passingLane(-3,50,80,traffic),-3,'wait for a safe gap rather than forcing a pass');
});

test('a stopped car at the edge of the following corridor still triggers an overtake',()=>{
 const traffic=[{ahead:6.2,lane:5.62,speed:0}];
 assert.equal(passingLane(3,0,18,traffic),0,'passing and following must use the same lateral clearance');
});
