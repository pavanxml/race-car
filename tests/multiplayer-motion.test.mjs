import test from 'node:test';
import assert from 'node:assert/strict';
import {RemoteCar} from '../app/game/remote-car.ts';

const sample=(time,sequence)=>({x:3.3,z:24-60*time/1000,yaw:0,speed:60,vx:0,vz:-60,sequence,resetId:0});
test('passing cars remain continuous through delayed and repeated room snapshots',()=>{
 const car=new RemoteCar(),packets=[];let sequence=0;
 for(let time=0;time<12000;time+=100){const state=sample(time,++sequence),delay=[80,150,110,260,95][sequence%5];packets.push({time,at:time+delay,state});if(sequence%4===0)packets.push({time,at:time+delay+170,state});}
 packets.sort((a,b)=>a.at-b.at);let previous=null,maxError=0,largestStep=0,freezes=0;
 for(let now=0;now<12000;now+=1000/60){while(packets[0]?.at<=now){const p=packets.shift();car.push(p.state,p.time,p.at);}const pose=car.sample(now);if(!pose||now<1000)continue;
  maxError=Math.max(maxError,Math.abs(pose.z-sample(now,0).z));
  if(previous){const advance=previous.z-pose.z;largestStep=Math.max(largestStep,advance);if(advance<.05)freezes++;assert.ok(advance>-.02,'a fresh packet cannot pull the passing car backwards');}
  if(now>6000)assert.ok(pose.z<-55*now/1000,'the faster car is visibly ahead of the 55 m/s local car');
  previous=pose;
 }
 assert.ok(maxError<5,`opponent must stay within one car length: ${maxError}`);
 assert.ok(largestStep<1.7,`packet arrival must not teleport the car: ${largestStep}`);assert.equal(freezes,0);
});

test('duplicate snapshots cannot restart prediction or animate a disconnected car forever',()=>{
 const car=new RemoteCar(),state=sample(1000,1);car.push(state,1000,1100);const a=car.sample(1400);car.push(state,1000,1450);const b=car.sample(1500);assert.ok(b.z<a.z);
 const stopped=car.sample(3000);assert.equal(stopped.speed,0);assert.deepEqual(car.sample(9000),stopped);
});

test('turn prediction follows the bend and reverse, reset and tyre state survive delivery',()=>{
 const car=new RemoteCar();car.push({x:0,z:0,yaw:0,speed:30,vx:0,vz:-30,sequence:1,resetId:0},1000,1100);
 car.push({x:-.6,z:-6,yaw:.2,speed:30,vx:-6,vz:-29.4,sequence:2,resetId:0,compound:'hard',punctures:4},1200,1300);
 const pose=car.sample(1500);assert.ok(pose.yaw>.35&&pose.x<-2,'car keeps turning during a short packet gap');assert.equal(pose.compound,'hard');assert.equal(pose.punctures,4);
 car.push({x:50,z:30,yaw:0,speed:0,sequence:3,resetId:1},1600,1700);assert.equal(car.sample(1700).x,50,'explicit reset does not sweep across the circuit');
 car.push({x:50,z:30,yaw:0,speed:4,vx:0,vz:4,reversing:true,sequence:4,resetId:1},1800,1900);const reverse=car.sample(2100);assert.ok(reverse.z>30);assert.equal(reverse.reversing,true);
});
