import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {RaceCamera,CAMERA_VIEWS} from '../app/game/camera.ts';
import {RemoteCar} from '../app/game/remote-car.ts';
import {powertrain} from '../app/game/powertrain.ts';
const car=(speed=0)=>({x:20,z:30,yaw:0,vx:0,vz:-speed,speed,steer:0,nitro:100,slip:0,boosting:false});

test('chase camera stays behind the car at every speed and heading',()=>{
 for(const speed of [0,20,55,95,120])for(const yaw of [0,1.2,-3.13,3.13]){
  const s={...car(speed),yaw},rig=new RaceCamera();
  for(let i=0;i<120;i++){s.x-=Math.sin(yaw)*speed/60;s.z-=Math.cos(yaw)*speed/60;rig.update(s,0,16/9,1/60);}
  const behind=(rig.position.x-s.x)*Math.sin(yaw)+(rig.position.z-s.z)*Math.cos(yaw);
  assert.ok(behind>5.7&&behind<6.5,'mount must never overtake or drift away from the car');
  const camera=new THREE.PerspectiveCamera(rig.fov,16/9,.035,1800);camera.position.copy(rig.position);camera.lookAt(rig.target);camera.updateMatrixWorld();
  const projected=new THREE.Vector3(s.x,.7,s.z).project(camera);
  assert.ok(Math.abs(projected.x)<.1&&projected.y>-.9&&projected.y<.6,'car stays visible in chase framing');
 }
});
test('four distinct camera mounts switch and reset immediately without sweeping through the car',()=>{
 const rig=new RaceCamera(),s=car(55),positions=[];
 for(let mode=0;mode<CAMERA_VIEWS.length;mode++){rig.update(s,mode,16/9,0);positions.push(rig.position.clone());assert.ok(rig.fov>=45&&rig.fov<=65);}
 assert.ok(positions[1].y>=.8&&positions[1].z<s.z+.4,'cockpit eyes sit behind the wheel');
 assert.ok(positions[2].y>1.5,'TV pod clears the roll hoop');
 assert.ok(positions[3].z<s.z-2.8,'nose camera clears the front wing');
 for(let i=1;i<positions.length;i++)assert.ok(positions[i].distanceTo(positions[i-1])>.5);
 rig.update(s,0,16/9,0,true);assert.ok(rig.position.x>s.x+5,'pit service gets a clear side view');
 rig.reset();s.x=500;rig.update(s,0,16/9,0);assert.equal(rig.position.x,500);
});
test('network motion interpolates turning and limits extrapolation after packet loss',()=>{
 const remote=new RemoteCar();remote.push({x:0,z:0,yaw:3.1,speed:30,vx:10,vz:0},1000);remote.push({x:2,z:0,yaw:-3.1,speed:30,vx:10,vz:0},1200);
 const mid=remote.sample(1280);assert.ok(mid.x>2&&mid.x<2.5,'a passing car is predicted near the latest position');assert.ok(Math.abs(Math.atan2(Math.sin(mid.yaw-3.1),Math.cos(mid.yaw-3.1)))<.2,'rotation crosses the short arc');
 assert.ok(remote.sample(10000).x<=14.51,'a stalled connection cannot drive indefinitely');
 remote.push({x:100,z:100,yaw:0,speed:0,finished:true},1300);assert.equal(remote.sample(1400).x,100,'reset teleports discard old interpolation');
});
test('onboard framing keeps the wheel visible and the TV camera includes the helmet',()=>{
 for(const aspect of [16/9,844/390,4/3])for(const mode of [1,2]){
  const rig=new RaceCamera();rig.update(car(),mode,aspect,0);
  const camera=new THREE.PerspectiveCamera(rig.fov,aspect,.035,1800);camera.position.copy(rig.position);camera.lookAt(rig.target);camera.updateMatrixWorld();
  const wheel=new THREE.Vector3(20,.639,30-.665).project(camera);
  assert.ok(wheel.y>-.8&&wheel.y<-.2,'steering display stays inside the lower part of the image');
  if(mode===2){const helmet=new THREE.Vector3(20,.79,30-.35).project(camera);assert.ok(helmet.y>-.7&&helmet.y<0&&helmet.z<1,'helmet is visible in TV pod view');}
 }
});
test('gearbox telemetry drops revs after upshifts and reports reverse',()=>{
 const before=powertrain(72/3.6,true),after=powertrain(74/3.6,true);
 assert.equal(before.gear,1);assert.equal(after.gear,2);assert.ok(after.rpm<before.rpm);
 assert.equal(powertrain(4,false,true).gear,-1);
});
