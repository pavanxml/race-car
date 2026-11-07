import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {TRACKS} from '../app/game/data.ts';
import {stepVehicle,steeringAssist,LapTracker} from '../app/game/physics.ts';
for(const track of TRACKS)test(`a physics-driven car can complete ${track.name}`,()=>{
 const curve=new THREE.CatmullRomCurve3(track.points.map(p=>new THREE.Vector3(p[0],0,p[1])),true,'centripetal'),length=curve.getLength(),points=curve.getSpacedPoints(700),start=curve.getPointAt(0),direction=curve.getTangentAt(0),laps=new LapTracker();
 const state={x:start.x,z:start.z,yaw:Math.atan2(-direction.x,-direction.z),vx:0,vz:0,steer:0,nitro:100,speed:0,slip:0,boosting:false};
 for(let frame=0;frame<120*180&&laps.lap<1;frame++){
  let best=0,distance=Infinity;for(let i=0;i<700;i++){const d=(points[i].x-state.x)**2+(points[i].z-state.z)**2;if(d<distance){distance=d;best=i;}}
  const t=best/700,look=curve.getPointAt((t+(10+state.speed*.32)/length)%1),yaw=Math.atan2(-(look.x-state.x),-(look.z-state.z)),delta=Math.atan2(Math.sin(yaw-state.yaw),Math.cos(yaw-state.yaw));
  const near=curve.getTangentAt(t),far=curve.getTangentAt((t+.03)%1),bend=Math.acos(THREE.MathUtils.clamp(near.dot(far),-1,1)),target=Math.max(12,37-bend*28);
  stepVehicle(state,{throttle:state.speed<target,brake:state.speed>target+2,left:delta>.025,right:delta<-.025,drift:false,nitro:false},{steering:steeringAssist(delta,state.speed),maxSpeed:96,acceleration:10.7,grip:13.3,nitroCapacity:1},1/120);
  const center=points[best],offset=(state.x-center.x)*-near.z+(state.z-center.z)*near.x;if(Math.abs(offset)>9.2){state.x-=-near.z*Math.sign(offset)*(Math.abs(offset)-9.2);state.z-=near.x*Math.sign(offset)*(Math.abs(offset)-9.2);state.vx*=.96;state.vz*=.96;}
  laps.update(t);
 }
 assert.equal(laps.lap,1,`Circuit must be completable; progress=${laps.progress.toFixed(3)}`);
});
