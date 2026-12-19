import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { TRACKS } from '../app/game/data.ts';
import { CircuitPath } from '../app/game/road-motion.ts';
import { finishBays } from '../app/game/finish-garage.ts';
import { RemoteCar } from '../app/game/remote-car.ts';

const curveFor = track => new THREE.CatmullRomCurve3(track.points.map(([x,z])=>new THREE.Vector3(x,0,z)),true,'centripetal');
function packet(path,at,lane,speed,sequence){
 const {x,z,heading:yaw}=path.point(at,lane);
 return {x,z,yaw,speed,sequence,vx:-Math.sin(yaw)*speed,vz:-Math.cos(yaw)*speed};
}

test('all circuits have 20 separate garage spaces clear of the racing line and pit centre',()=>{
 for(const track of TRACKS){
  const curve=curveFor(track),road=new CircuitPath(curve.getSpacedPoints(700),curve.getLength());
  const bays=finishBays(curve);
  assert.equal(bays.length,20);
  for(const [i,bay] of bays.entries()){
   assert.ok(road.project(bay).lane<-27,track.id);
   for(const other of bays.slice(i+1))assert.ok(Math.hypot(other.x-bay.x,other.z-bay.z)>3,track.id);
  }
 }
});

test('a stalled live grid cannot extrapolate through the pack or revive a frozen heartbeat',()=>{
 const curve=curveFor(TRACKS[0]),road=new CircuitPath(curve.getSpacedPoints(700),curve.getLength());
 for(const speed of [12,21,65])for(const lane of [-7.94,7.94]){
  const remote=new RemoteCar(road);
  for(let i=0;i<5;i++)remote.push(packet(road,70+(i-4)*speed*.05,lane,speed,i),i*50,i*50+10,15,true);
  const stuck=remote.sample(2650);
  assert.ok(stuck.stale);assert.equal(stuck.speed,0);
  assert.ok(Math.abs(road.delta(70,road.project(stuck).at))<speed*.16,'bounded coast');
  assert.ok(Math.abs(road.project(stuck).lane)<8);
  const held={...packet(road,70,lane,speed,6),held:true};
  remote.push(held,200,2700,15,true);
  assert.equal(remote.sample(2750).speed,0);
  assert.ok(remote.sample(2750).stale);
  assert.ok(Math.abs(road.delta(70,road.project(remote.sample(2750)).at))<.1);
  remote.push(packet(road,71,lane,speed,7),2750,2760,15,true);
  assert.equal(remote.sample(2770).stale,false);
  assert.ok(Math.abs(road.delta(71,road.project(remote.sample(2770)).at))<.6);
 }
});

test('a late poll cannot replace an active live feed, and the relay takes over if it drops',()=>{
 const curve=curveFor(TRACKS[0]),road=new CircuitPath(curve.getSpacedPoints(700),curve.getLength());
 const remote=new RemoteCar(road);
 remote.push(packet(road,70,4,20,1),1000,1010,15,true);
 assert.equal(remote.push(packet(road,68,-4,20,2),800,1100),false);
 assert.ok(road.project(remote.sample(1100)).lane>3);
 assert.ok(remote.push(packet(road,76,4,20,3),1300,1310));
 assert.ok(remote.push(packet(road,77,4,20,4),1350,1360,15,true));
 assert.ok(remote.push({...packet(road,0,0,0,5),finished:true},1350,1360));
 assert.ok(remote.sample(1360).finished);
});

test('12 independent drivers on each track stay in their lanes through delayed bends and the lap seam',()=>{
 for(const track of TRACKS){
  const curve=curveFor(track),road=new CircuitPath(curve.getSpacedPoints(700),curve.getLength());
  for(let i=0;i<12;i++){
   const car=new RemoteCar(road),lane=i-5.5,at=road.length*i/12-20;
   car.push(packet(road,at,lane,50,1),0,0,0);
   for(const ms of [50,300,550,700]){
    const pose=car.sample(ms),expected=road.point(at+ms*.05,lane);
    assert.ok(Math.hypot(expected.x-pose.x,expected.z-pose.z)<1.4,track.id);
    assert.ok(Math.abs(road.project(pose).lane)<7,track.id);
   }
   car.push(packet(road,at+50,lane,50,2),1000,1000,0);
   assert.ok(Math.abs(road.project(car.sample(1750)).lane)<7);
  }
 }
});

test('stale corrections cannot sweep across the infield, leave the pit or resurrect a finisher',()=>{
 const curve=curveFor(TRACKS[0]),road=new CircuitPath(curve.getSpacedPoints(700),curve.getLength());
 const car=new RemoteCar(road);
 car.push(packet(road,40,6,60,1),0);
 const latest=packet(road,50,-6,60,2);
 car.push(latest,2000,2000,0);
 assert.ok(Math.hypot(car.sample(2000).x-latest.x,car.sample(2000).z-latest.z)<.7);
 const pit={...packet(road,120,-22,0,3),inPit:true,resetId:1};
 car.push(pit,3000,3000,0);
 assert.ok(Math.abs(road.project(car.sample(3500)).lane)>19);
 const parking=finishBays(curve)[0];
 car.push({...parking,speed:0,finished:true,sequence:4},3600);
 assert.equal(car.sample(3600).x,parking.x);
 assert.equal(car.sample(3600).z,parking.z);
 assert.equal(car.push({...latest,sequence:5},3610),false);
 assert.equal(car.sample(9000).finished,true);
});

test('a delayed off-track contact stays on the circuit and cannot override a newer recovery',()=>{
 for(const track of TRACKS){
  const curve=curveFor(track),road=new CircuitPath(curve.getSpacedPoints(700),curve.getLength());
  for(const side of [-1,1]){
   const car=new RemoteCar(road),at=road.length*.42;
   const hit=packet(road,at,side*11.75,42,1);
   hit.vx+=Math.cos(hit.yaw)*side*16;
   hit.vz-=Math.sin(hit.yaw)*side*16;
   car.push(hit,1000,1600);
   for(const now of [1600,1700,1900]){
    const lane=road.project(car.sample(now)).lane;
    assert.ok(Math.abs(lane)<8.1,track.id+' predicted lane '+lane);
   }
   const back=packet(road,at+39,side*4,28,3);
   assert.ok(car.push(back,1930,1940,0));
   assert.equal(car.push({...hit,sequence:2},1500,1950),false);
   assert.equal(car.push({...hit,sequence:undefined},1960,1960),false);
   const recovered=car.sample(1980);
   assert.ok(Math.abs(road.project(recovered).lane)<5);
   assert.equal(recovered.stale,false);
   assert.equal(car.sample(2600).stale,true);
  }
 }
});

test('a delayed contact does not pull a car out of a protected pit lane or finish bay',()=>{
 const curve=curveFor(TRACKS[0]),road=new CircuitPath(curve.getSpacedPoints(700),curve.getLength());
 const car=new RemoteCar(road);
 const pit={...packet(road,120,-22,0,1),inPit:true};
 car.push(pit,1000,1650);
 const service=car.sample(2100);
 assert.equal(service.x,pit.x);assert.equal(service.z,pit.z);
 const bay=finishBays(curve)[1];
 car.push({...bay,speed:0,finished:true,sequence:2},2200,2800);
 const parked=car.sample(3400);
 assert.equal(parked.x,bay.x);assert.equal(parked.z,bay.z);
});
