import test from 'node:test';
import assert from 'node:assert/strict';
import {RemoteCar} from '../app/game/remote-car.ts';
import {stepVehicle} from '../app/game/physics.ts';

test('live samples follow hard braking and direction changes while stale HTTP snapshots arrive',t=>{
 const history=[],state={x:3,z:0,yaw:0,speed:45,vx:0,vz:-45,steer:0,nitro:100,boosting:false,slip:0};
 for(let frame=0;frame<1800;frame++){
  const t=frame/120;
  stepVehicle(state,{throttle:t<6||t>8,brake:t>=6&&t<=8,left:false,right:false,drift:false,nitro:false},{maxSpeed:75,acceleration:10,grip:13,nitroCapacity:1,steering:t>3&&t<5?.5:t>=5&&t<6?-.5:0},1/120);
  history.push({...state,sequence:frame+1,resetId:0});
 }
 const run=live=>{
  const remote=new RemoteCar(),packets=[],errors=[];let previous;
  for(let frame=0;frame<history.length;frame++){
   const time=frame*1000/120;
   if(frame%96===0)packets.push({time,at:time+800,state:history[frame]});
   if(live&&frame%6===0)packets.push({time,at:time+[25,45,35,80][frame/6%4],state:history[frame],live:true});
  }
  packets.sort((a,b)=>a.at-b.at);
  for(let frame=0;frame<history.length;frame+=2){
   const now=frame*1000/120;while(packets[0]?.at<=now){const p=packets.shift();remote.push(p.state,p.time,p.at,p.live?15:60);}
   const pose=remote.sample(now);if(!pose||now<1500)continue;
   errors.push(Math.hypot(pose.x-history[frame].x,pose.z-history[frame].z));
   if(live&&previous)assert.ok(Math.hypot(pose.x-previous.x,pose.z-previous.z)<1.6,'no packet-arrival jump during a normal render frame');previous=pose;
  }
  return errors.sort((a,b)=>a-b)[Math.floor(errors.length*.95)];
 };
 const fallbackError=run(false),liveError=run(true);
 t.diagnostic(`95th-percentile position error: ${fallbackError.toFixed(2)} m with slow HTTP, ${liveError.toFixed(2)} m with live updates`);
 assert.ok(liveError<2,`live lane error: ${liveError}`);assert.ok(liveError<fallbackError*.4,`live ${liveError} m versus delayed HTTP ${fallbackError} m`);
});

const sample=(time,sequence)=>({x:3.3,z:24-60*time/1000,yaw:0,speed:60,vx:0,vz:-60,sequence,resetId:0});
test('delayed HTTP room updates keep a passing car within one car length',()=>{
 for(const [latency,cadence] of [[400,400],[800,800],[1200,1200]]){
  const car=new RemoteCar(),packets=[];let previous=null,maxError=0;
  for(let time=0;time<20000;time+=cadence)packets.push({time,at:time+latency,state:sample(time,time+1)});
  for(let now=0;now<20000;now+=1000/60){
   while(packets[0]?.at<=now){const p=packets.shift();car.push(p.state,p.time,now);}
   const pose=car.sample(now);if(!pose||now<4000)continue;
   maxError=Math.max(maxError,Math.abs(pose.z-sample(now,0).z));
   if(previous)assert.ok(previous.z-pose.z>.8&&previous.z-pose.z<1.5,'the passing car keeps moving between replies');
   previous=pose;
  }
  assert.ok(maxError<5,`${latency} ms transit / ${cadence} ms cadence: ${maxError} m behind`);
 }
});

test('fresh sequences survive clock corrections but repeated packets cannot extend a disconnect',()=>{
 const car=new RemoteCar();car.push(sample(1000,1),1000,1100);
 car.push({...sample(1200,2),compound:'hard'},950,1300);
 assert.equal(car.sample(1300).compound,'hard','new movement is accepted when the sender clock moves backwards');
 for(let now=1400;now<8000;now+=100)car.push(sample(1000,1),1000,now);
 const stopped=car.sample(8000);assert.equal(stopped.speed,0);assert.deepEqual(car.sample(9000),stopped);
});

test('slow room replies predict a bend instead of sending the opponent off the road',()=>{
 const car=new RemoteCar(),speed=40,turn=.15,radius=speed/turn;
 const state=time=>{const yaw=turn*time/1000;return {x:radius*(Math.cos(yaw)-1),z:-radius*Math.sin(yaw),yaw,speed,vx:-Math.sin(yaw)*speed,vz:-Math.cos(yaw)*speed,sequence:time+1,resetId:0};};
 const packets=[];for(let time=0;time<30000;time+=1200)packets.push({time,at:time+800,state:state(time)});
 for(let now=0;now<30000;now+=1000/60){
  while(packets[0]?.at<=now){const p=packets.shift();car.push(p.state,p.time,now);}
  const pose=car.sample(now);if(!pose||now<5000)continue;
  const expected=state(now);assert.ok(Math.hypot(pose.x-expected.x,pose.z-expected.z)<4,'opponent stays near its real lane throughout the turn');
 }
});
test('large corrections in the same race segment cannot teleport an opponent',()=>{
 const car=new RemoteCar();car.push(sample(0,1),0,0);let previous=car.sample(1000);
 car.push({...sample(1000,2),x:90},1000,1000);
 const received=car.sample(1000);assert.ok(Math.hypot(received.x-previous.x,received.z-previous.z)<.001);
 for(let frame=1;frame<=600;frame++){
  const now=1000+frame*1000/60;if(frame%6===0)car.push({...sample(now,frame+2),x:90},now,now);
  const pose=car.sample(now);assert.ok(Math.hypot(pose.x-previous.x,pose.z-previous.z)<1.4,'correction is spread over frames');previous=pose;
 }
 assert.ok(Math.abs(previous.x-90)<.05,'the corrected car eventually reaches the authoritative lane');
});

test('twelve cars turn and overtake continuously through jitter and reordered packets',()=>{
 const cars=Array.from({length:12},()=>new RemoteCar()),previous=Array(12).fill(null),packets=[];
 for(let time=0;time<=8000;time+=100)for(let id=0;id<12;id++){
  const speed=48+id,turn=.12,heading=.2+turn*time/1000,radius=speed/turn;
  packets.push({id,time,at:time+[60,130,240,850,100,170][(time/100+id)%6],state:{x:id*3+radius*(Math.cos(heading)-Math.cos(.2)),z:id*4-radius*(Math.sin(heading)-Math.sin(.2)),yaw:heading,speed,vx:-Math.sin(heading)*speed,vz:-Math.cos(heading)*speed,sequence:time+1,resetId:0}});
 }
 packets.sort((a,b)=>a.at-b.at);let worst=0;
 for(let now=0;now<=8000;now+=1000/60){
  while(packets[0]?.at<=now){const p=packets.shift();cars[p.id].push(p.state,p.time,p.at);}
  for(let id=0;id<12;id++){
   const pose=cars[id].sample(now);if(!pose||now<1000)continue;
   if(previous[id]){const step=Math.hypot(pose.x-previous[id].x,pose.z-previous[id].z);worst=Math.max(worst,step);assert.ok(step>.35&&step<1.7,`driver ${id} movement ${step}`);}
   previous[id]=pose;
  }
 }
 assert.ok(worst<1.7);
});
test('a long update gap eases to rest and reconnects without a teleport',()=>{
 const car=new RemoteCar();let previous=null,largestStep=0,largestSpeedDrop=0,lastSpeed=60;
 for(let frame=0;frame<600;frame++){
  const now=frame*1000/60;
  if(frame%6===0&&(now<1500||now>=4000))car.push(sample(now,frame+1),now,now);
  const pose=car.sample(now);assert.ok(pose);
  if(previous){const step=previous.z-pose.z;assert.ok(step>=-.001);largestStep=Math.max(largestStep,step);}
  if(now<4000)largestSpeedDrop=Math.max(largestSpeedDrop,lastSpeed-pose.speed);
  if(now>3500&&now<4000)assert.equal(pose.speed,0,'a disconnected driver eventually stops');
  lastSpeed=pose.speed;previous=pose;
 }
 assert.ok(largestSpeedDrop<2,'packet loss must not stop spinning wheels in one frame');
 assert.ok(largestStep<1.4,`recovery stays below 1.4 m per frame: ${largestStep}`);
 assert.ok(Math.abs(previous.z-sample(9983.333,0).z)<5,'recovered driver catches up');
});

test('an 800 ms packet gap keeps a passing car moving',()=>{
 const car=new RemoteCar();let previous=null;
 for(let frame=0;frame<240;frame++){
  const now=frame*1000/60;
  if(frame%6===0&&(now<1500||now>=2200))car.push(sample(now,frame+1),now,now);
  const pose=car.sample(now);
  if(previous&&now>500)assert.ok(previous.z-pose.z>.9&&previous.z-pose.z<1.4);
  previous=pose;
 }
});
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
