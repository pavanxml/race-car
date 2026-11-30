import test from 'node:test';
import assert from 'node:assert/strict';
import {AIDriver,aiDriverSeed} from '../app/game/ai-driver.ts';
import {RaceFinish,compareRaceOrder} from '../app/game/race-finish.ts';
import {TireSet,PitStop,SERVICE_SECONDS} from '../app/game/race-systems.ts';
import {resolveCarPair} from '../app/game/car-contact.ts';
import {updateServiceWheels} from '../app/game/car-service.ts';
import {ImpactBounce} from '../app/game/impact-bounce.ts';
import * as THREE from 'three';

test('drivers have reproducible, different habits and recover from occasional mistakes',()=>{
 const drivers=Array.from({length:19},(_,i)=>new AIDriver(aiDriverSeed('human-drivers',i),1));
 assert.ok(new Set(drivers.map(d=>d.compound)).size>=2);
 assert.ok(Math.max(...drivers.map(d=>d.reaction))-Math.min(...drivers.map(d=>d.reaction))>.08);
 const first=new AIDriver(8172,1),repeat=new AIDriver(8172,1),tires=new TireSet(),perfect=new TireSet();
 let errors=0,normal=0,recovered=0,lastError=false,widest=0;
 for(let i=0;i<120*150;i++){
  const c={dt:1/120,speed:45,desired:40,corner:.4,turn:.4,wear:tires.wear,pressure:.5};
  const a=first.step(c);assert.deepEqual(a,repeat.step(c));
  assert.ok(a.target>=0&&a.target<=c.desired*1.025);assert.ok(Math.abs(a.laneOffset)<=3.5);
  if(a.mistake)errors++;else normal++;if(lastError&&!a.mistake)recovered++;lastError=!!a.mistake;widest=Math.max(widest,Math.abs(a.laneOffset));
  tires.step(45/120,a.slip,a.braking,45,1/120,10000);perfect.step(45/120,0,false,45,1/120,10000);
 }
 assert.ok(errors>0&&normal>errors*10,'mistakes are occasional, not constant swerving');
 assert.ok(recovered>=2&&widest>1);assert.ok(tires.wear>perfect.wear*1.1);
 assert.equal(tires.punctures,0,'the driver model must not invent random punctures');
});

for(const laps of [1,2,3,5])test(`${laps}-lap classification records the crossing once and ignores coast-down distance`,()=>{
 const a=new RaceFinish(),b=new RaceFinish();assert.equal(a.update(laps-.1,laps-.01,laps,10,.1),false);
 assert.equal(a.update(laps-.01,laps+.01,laps,20,.1),true);
 b.update(laps-.005,laps+.015,laps,20,.1);assert.ok(b.finishedAt<a.finishedAt);
 const stamp=a.finishedAt;assert.equal(a.update(laps+.01,laps+.2,laps,22,.1),false);assert.equal(a.finishedAt,stamp);
 const order=[{id:'a',progress:laps+.3,finishedAt:a.finishedAt},{id:'b',progress:laps+.01,finishedAt:b.finishedAt},{id:'c',progress:laps-.001,finishedAt:null}].sort(compareRaceOrder);
 assert.deepEqual(order.map(d=>d.id),['b','a','c']);
});

test('rear contact pushes cars aside without modifying tyre health',()=>{
 const a={x:0,z:0,yaw:0,vx:0,vz:-45,speed:45},b={x:0,z:-5.4,yaw:0,vx:0,vz:-10,speed:10};
 resolveCarPair(a,b);assert.ok(a.vx<0&&b.vx>0);assert.ok(Math.abs(b.vx)<=6);
});

test('a hard impact gives a brief, bounded hop and then settles',()=>{
 const bounce=new ImpactBounce();bounce.hit(50);let maximum=0;
 for(let i=0;i<120;i++){bounce.step(1/120);maximum=Math.max(maximum,bounce.lift);}
 assert.ok(maximum>.06&&maximum<=.12);assert.equal(bounce.lift,0);
});

test('AI and player wheel visuals use the same service stages and new compound',()=>{
 const car=new THREE.Group(),tires=new TireSet(),pit=new PitStop();
 for(const x of [-1,1]){const wheel=new THREE.Group();wheel.name='front-wheel';wheel.position.x=x;car.add(wheel);}
 const material=new THREE.MeshStandardMaterial();material.userData.compoundRing=true;car.add(new THREE.Mesh(new THREE.BoxGeometry(),material));
 pit.phase='service';pit.service=1.5;updateServiceWheels(car,tires,pit);assert.ok(car.children.slice(0,2).every(w=>!w.visible));
 tires.fit('hard');pit.service=2.9;updateServiceWheels(car,tires,pit);assert.ok(car.children.slice(0,2).every(w=>w.visible));assert.equal(car.userData.compound,'hard');
 pit.service=SERVICE_SECONDS;pit.phase='exit';updateServiceWheels(car,tires,pit);assert.deepEqual(car.children.slice(0,2).map(w=>w.position.x),[-1,1]);
});
