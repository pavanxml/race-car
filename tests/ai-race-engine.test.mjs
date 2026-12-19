import {CircuitPath} from '../app/game/road-motion.ts';
import {FixedStepClock} from '../app/game/performance.ts';
import {RemoteCar} from '../app/game/remote-car.ts';
import {finishBays} from '../app/game/finish-garage.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import * as THREE from 'three';
import {CARS,TRACKS} from '../app/game/data.ts';
import {aiSpeedPlan} from '../app/game/ai-racing.ts';
import {AIDriver,aiDriverSeed} from '../app/game/ai-driver.ts';
import {ImpactBounce} from '../app/game/impact-bounce.ts';
import {RaceFinish} from '../app/game/race-finish.ts';
import {TireSet,PitStop,SERVICE_SECONDS} from '../app/game/race-systems.ts';
import {LapTracker} from '../app/game/physics.ts';
import {DriverSteering,DEFAULT_SENSITIVITY} from '../app/game/driver-controls.ts';
import {DriveInput} from '../app/game/drive-input.ts';

// Load the actual engine through Vite, then supply simple scene objects. The
// production fixed-step method runs unchanged, without needing a GPU or DOM.
const server=await createServer({configFile:false,cacheDir:'.sites-runtime/ai-test-vite',server:{middlewareMode:true},optimizeDeps:{noDiscovery:true,include:[]},appType:'custom'});
let RaceEngine,PitLane,trackCurve;
try{({RaceEngine,trackCurve}=await server.ssrLoadModule('/app/game/scene.ts'));({PitLane}=await server.ssrLoadModule('/app/game/pit-lane.ts'));}finally{await server.close();}

function race(trackId='melbourne',laps=3,count=19){
 const e=Object.create(RaceEngine.prototype),track=TRACKS.find(t=>t.id===trackId),curve=trackCurve(track),controls=new DriveInput();
 e.clock=new FixedStepClock();
 Object.assign(e,{path:new CircuitPath(curve.getSpacedPoints(700),curve.getLength()),bays:finishBays(curve),config:{id:'engine-test',mode:'quick',track:trackId,laps,difficulty:1},curve,length:curve.getLength(),points:curve.getSpacedPoints(700),controls,input:controls.state,steering:new DriverSteering(),sensitivity:DEFAULT_SENSITIVITY,finish:new RaceFinish(),impact:new ImpactBounce(),model:CARS[0],owned:{engine:0,handling:0,nitro:0},tracker:new LapTracker(),state:{x:7,z:0,yaw:0,vx:0,vz:0,steer:0,nitro:100,speed:0,slip:0,boosting:false},tires:new TireSet(),pit:new PitStop(),pitLane:new PitLane(curve),car:new THREE.Group(),ai:[],remote:new Map(),time:0,done:false,drift:0,lastLap:0,bestLap:Infinity,topSpeed:0,smokeData:[],smokeIndex:0,onFinish:()=>{}});
 e.aiPlan=aiSpeedPlan(e.points.slice(0,-1),1);
 for(let i=0;i<count;i++){
  const t=.005+i*.0028,lane=i%2?3:-3,p=curve.getPointAt(t),d=curve.getTangentAt(t),car=new THREE.Group(),driver=new AIDriver(aiDriverSeed('engine-test',i),1),tires=new TireSet();tires.fit(driver.compound);
  car.position.set(p.x-d.z*lane,0,p.z+d.x*lane);car.rotation.y=Math.atan2(-d.x,-d.z);
  e.ai.push({parkingDistance:40+Math.floor(i/2)*9,parkingLane:i%2?8:-8,car,name:`Driver ${i}`,t,lane,targetLane:lane,lineCooldown:0,speed:0,maximumSpeed:90,skill:.96+(i%7)*.012,driver,tires,pit:new PitStop(.18+i*.035),finish:new RaceFinish()});
 }
 return e;
}

for(const hz of [60,120])test(`all 19 AI bays remain stationary for the player's full service time at ${hz} Hz`,()=>{
 const e=race();e.done=true;e.finish.finishedAt=1;
 for(const a of e.ai){a.pit.requested=true;a.pit.enter(.02,20);a.pit.u=a.pit.servicePoint;a.pit.phase='service';a.tires.impact(0,1);}
 const held=e.ai.map(()=>({time:0,position:null}));
 for(let frame=0;frame<Math.ceil((SERVICE_SECONDS+.3)*hz);frame++){
  const phases=e.ai.map(a=>a.pit.phase);e.fixed(1/hz);
  e.ai.forEach((a,i)=>{if(phases[i]==='service'){
   held[i].time+=1/hz;assert.equal(a.speed,0);const p=a.car.position;
   if(held[i].position)assert.ok(Math.hypot(p.x-held[i].position.x,p.z-held[i].position.z)<1e-8,'no contact or animation can move a servicing car along the lane');else held[i].position=p.clone();
   if(held[i].time<2.6-1/hz)assert.equal(a.tires.punctures,1,'puncture persists until the fitting phase');
  }});
 }
 for(const [i,a] of e.ai.entries()){assert.ok(Math.abs(held[i].time-SERVICE_SECONDS)<=1/hz+.00001);assert.equal(a.pit.stops,1);assert.equal(a.tires.punctures,0);}
 for(let i=0;i<held.length;i++)for(let j=i+1;j<held.length;j++)assert.ok(held[i].position.distanceTo(held[j].position)>6,'AI cars have separate physical service bays');
});

test('the Melbourne pit crew is drawn during loading and grid visibility is restored',async()=>{
 const e=race('melbourne',3,0),rect=new THREE.Vector4(1,2,400,300);
 e.camera=new THREE.PerspectiveCamera();e.scene=new THREE.Scene();
 const start=e.curve.getPointAt(0);Object.assign(e.state,{x:start.x,z:start.z});
 assert.ok(start.distanceTo(e.pitLane.box)>75);
 let near=false,scissor=false,draws=0;
 e.people={prewarm:(_,p)=>{near=p.distanceTo(e.pitLane.box)<75;}};
 e.renderer={shadowMap:{},getScissor:out=>out.copy(rect),getScissorTest:()=>scissor,
  setScissorTest:value=>{scissor=value;},setScissor:(...args)=>args.length===1?rect.copy(args[0]):rect.set(...args),
  async compileAsync(){assert.ok(near);},render(){assert.ok(near&&scissor);draws++;}};
 await e.prepareGraphics();
 assert.equal(draws,1);assert.ok(!near&&!scissor);assert.deepEqual(rect.toArray(),[1,2,400,300]);
 assert.ok(e.renderer.shadowMap.needsUpdate);
});

test('four online views rank by visible track position rather than four different receipt times',()=>{
 for(let local=0;local<4;local++){
  const e=race('melbourne',3,0);
  e.localId='d'+local;e.config.mode='multi';
  const point=i=>e.path.point(100+i*.8,2*i-3);
  Object.assign(e.state,point(local));e.tracker.progress=102/e.length;
  for(let i=0;i<4;i++){
   if(i===local)continue;
   e.remote.set('d'+i,{car:{position:point(i)},progress:98/e.length,framePose:point(i)});
  }
  assert.equal(e.position(),4-local);
 }
});

test('a suspended renderer sends stationary heartbeats instead of reissuing old velocity',()=>{
 const e=race('melbourne',3,0);e.paused=true;
 Object.assign(e.state,{speed:42,vx:0,vz:-42});
 const held=e.networkState;
 assert.equal(held.held,true);assert.equal(held.speed,0);assert.equal(held.vz,0);
 assert.equal(e.state.speed,42);
});

test('finishing the player stops velocity and reports once while the unfinished grid continues',()=>{
 const e=race('melbourne',1,1),p=e.curve.getPointAt(0),d=e.curve.getTangentAt(0);let results=0;
 Object.assign(e.state,{x:p.x,z:p.z,yaw:Math.atan2(-d.x,-d.z),speed:40,vx:d.x*40,vz:d.z*40,boosting:true});
 Object.assign(e.tracker,{last:.999,progress:.999,sector:3});e.onFinish=()=>{results++;};e.fixed(1/120);
 assert.equal(e.done,true);assert.equal(e.state.x,e.bays[0].x);assert.equal(e.state.z,e.bays[0].z);assert.equal(e.networkState.finished,true);assert.equal(e.networkState.progress,1);assert.equal(results,1);assert.equal(e.state.speed,0);assert.equal(e.state.vx,0);assert.equal(e.state.vz,0);assert.equal(e.state.boosting,false);assert.equal(e.simulating,true);
 const progress=e.ai[0].t,finishedTime=e.finish.finishedAt;
 for(let i=0;i<120;i++)e.fixed(1/120);
 assert.ok(e.ai[0].t>progress);assert.equal(results,1);assert.equal(e.finish.finishedAt,finishedTime);assert.equal(e.standings().find(d=>!d.you).finished,false);
});

for(const track of ['melbourne','neon'])test(`19-car race on ${track} completes, services worn tyres, and stops without extra laps`,t=>{
 const e=race(track);e.ai.forEach(a=>{a.tires.wear=.85;});let stoppedAt=null;
 for(let frame=0;frame<60*500;frame++){
  e.fixed(1/60);
  if(e.ai.every(a=>a.finish.finishedAt!==null&&a.speed<.001)){stoppedAt=e.time;break;}
 }
 if(!stoppedAt)t.diagnostic(JSON.stringify({player:e.state,front:[...e.ai].sort((a,b)=>b.t%1-a.t%1).slice(0,4).map(a=>({t:a.t,lane:a.lane,target:a.targetLane,x:a.car.position.x,z:a.car.position.z,yaw:a.car.rotation.y,wear:a.tires.wear,pit:a.pit.stops}))}));
 assert.ok(stoppedAt,`unfinished: ${e.ai.map((a,i)=>`${i}: ${a.t.toFixed(2)} laps, ${a.speed.toFixed(1)} m/s, lane ${a.lane.toFixed(1)}, ${a.pit.phase}`).join('; ')}`);
 const order=e.standings().filter(d=>!d.you).map(d=>d.id),positions=e.ai.map(a=>a.t);
 for(let i=0;i<120;i++)e.fixed(1/60);
 e.ai.forEach((a,i)=>{assert.ok(a.pit.stops>=1);assert.ok(a.t>=3&&a.t<3.2);assert.ok(Math.abs(a.t-positions[i])<.0001);assert.equal(a.speed,0);assert.equal(a.car.position.x,e.bays[i+1].x);assert.equal(a.car.position.z,e.bays[i+1].z);});
 assert.deepEqual(e.standings().filter(d=>!d.you).map(d=>d.id),order);
 t.diagnostic(`All 19 finished and stopped by ${stoppedAt.toFixed(1)}s; ${e.ai.reduce((n,a)=>n+a.pit.stops,0)} completed pit services.`);
});

test('fresh AI tyres lead to different pit laps and service times across the grid',t=>{
 const e=race();e.done=true;e.state.x=10000;e.state.z=10000;e.finish.finishedAt=0;
 const first=new Map();
 for(let frame=0;frame<60*300;frame++){
  e.fixed(1/60);
  e.ai.forEach((a,i)=>{if(a.pit.phase==='service'&&!first.has(i))first.set(i,{lap:Math.floor(a.t)+1,time:e.time});});
  if(e.ai.every(a=>a.finish.finishedAt!==null&&a.speed===0))break;
 }
 assert.ok(first.size>=3);assert.ok(new Set([...first.values()].map(stop=>stop.lap)).size>=2,'not every driver pits on the same lap');
 const times=[...first.values()].map(stop=>stop.time);assert.ok(Math.max(...times)-Math.min(...times)>20);
 assert.ok(e.ai.every(a=>a.finish.finishedAt!==null));t.diagnostic(JSON.stringify([...first.values()]));
});

test('an AI with a puncture can pit on the last lap instead of being forced to continue',()=>{
 const e=race('melbourne',3,1),a=e.ai[0];a.t=2.021;a.speed=18;a.tires.impact(1,1);e.fixed(1/120);
 assert.equal(a.pit.active,true);assert.equal(a.tires.punctures,2,'requesting service does not repair tyres instantly');
 let serviced=0;
 for(let frame=0;frame<120*30;frame++){if(a.pit.phase==='service')serviced+=1/120;e.fixed(1/120);if(a.pit.stops)break;}
 assert.ok(serviced>=SERVICE_SECONDS-1/120);assert.equal(a.tires.punctures,0);
});

test('an actual engine collision shoves the AI sideways without damaging either tyre set',()=>{
 const e=race('melbourne',3,1),a=e.ai[0];a.t=.07;a.speed=20;a.lane=0;a.targetLane=0;
 const p=e.curve.getPointAt(a.t),d=e.curve.getTangentAt(a.t),yaw=Math.atan2(-d.x,-d.z);a.car.position.set(p.x,0,p.z);a.car.rotation.y=yaw;
 Object.assign(e.state,{x:p.x-d.x*5.4,z:p.z-d.z*5.4,yaw,speed:60,vx:d.x*60,vz:d.z*60});e.tracker.last=a.t-5.4/e.length;
 e.fixed(1/120);assert.ok(Math.abs(a.pushSpeed)>1,'AI retains the impact impulse instead of snapping back to its line');
 assert.deepEqual(a.tires.damage,[0,0,0,0]);assert.deepEqual(e.tires.damage,[0,0,0,0]);
});

function stoppedCarContact(side,finished=false){
 const e=race('melbourne',3,1),a=e.ai[0];a.t=finished?3.07:.07;a.speed=0;a.lane=finished?8:0;a.targetLane=a.lane;
 const p=e.curve.getPointAt(.07),d=e.curve.getTangentAt(.07),n={x:-d.z,z:d.x},x=p.x+n.x*a.lane,z=p.z+n.z*a.lane;
 a.car.position.set(x,0,z);a.car.rotation.y=Math.atan2(-d.x,-d.z);
 if(finished){a.finish.finishedAt=80;a.parkingDistance=(a.t-3)*e.length;a.parkingLane=8;}
 const toward=side?{x:-n.x,z:-n.z}:{x:-d.x,z:-d.z},distance=side?2:5.4;
 Object.assign(e.state,{x:x-toward.x*distance,z:z-toward.z*distance,yaw:Math.atan2(-toward.x,-toward.z),speed:20,vx:toward.x*20,vz:toward.z*20});
 e.tracker.last=.07;e.fixed(1/120);
 // Let the struck car recover with the player clear of its path.
 e.done=true;e.state.x=10000;e.state.z=10000;Object.assign(e.state,{speed:0,vx:0,vz:0});
 return {e,a};
}

for(const hz of [60,120])test(`a stopped racer slides aside under a side hit and resumes driving at ${hz} Hz`,()=>{
 const {e,a}=stoppedCarContact(true),lane=a.lane;
 assert.ok(a.pushSpeed<-2);assert.ok(a.recoveryTime>0);
 for(let i=0;i<hz/3;i++)e.fixed(1/hz);
 assert.ok(a.lane<lane-.5,'steering must not immediately cancel the shove');
 const progress=a.t;for(let i=0;i<3*hz;i++)e.fixed(1/hz);
 assert.ok(a.t>progress+.005&&a.speed>5,'an unfinished driver resumes racing');
 assert.deepEqual(a.tires.damage,[0,0,0,0]);
});

test('a stopped racer can be pushed backwards by a frontal hit before recovering',()=>{
 const {e,a}=stoppedCarContact(false),progress=a.t;
 assert.ok(a.pushBack<-2,'backward momentum is retained rather than clamped to zero');
 for(let i=0;i<24;i++)e.fixed(1/120);
 assert.ok(a.t<progress-.0003);assert.deepEqual(a.tires.damage,[0,0,0,0]);
});

test('a finisher is excluded from contact even if its last pose overlaps the track',()=>{
 const {e,a}=stoppedCarContact(true,true),time=a.finish.finishedAt,lane=a.lane;
 for(let i=0;i<40;i++)e.fixed(1/120);
 assert.equal(a.lane,lane);assert.equal(a.pushBack??0,0);
 for(let i=0;i<120*15;i++)e.fixed(1/120);
 assert.equal(a.speed,0);assert.equal(a.finish.finishedAt,time);assert.equal(e.standings().find(d=>!d.you).progress,3);
 assert.deepEqual(a.tires.damage,[0,0,0,0]);
});

test('edge contact is resolved before the next owner snapshot on both sides of the track',()=>{
 for(const side of [-1,1]){
  const e=race('melbourne',3,0),at=e.length*.04,pose=e.path.point(at,side*9.7);
  const yaw=pose.heading,dx=Math.cos(yaw)*side,dz=-Math.sin(yaw)*side;
  e.config.mode='multi';e.localId='a';e.networkSequence=10;e.serverOffset=0;
  e.tracker.last=.04;
  Object.assign(e.state,{x:pose.x,z:pose.z,yaw,vx:dx*2,vz:dz*2,speed:2});
  const other={x:pose.x-dx*.6,z:pose.z-dz*.6,yaw,speed:0};
  e.remote.set('b',{framePose:other});
  e.fixed(1/120);
  const lane=e.path.project(e.state).lane;
  assert.ok(Math.abs(lane)<=8.01,'post-contact lane '+lane);
  assert.ok(dx*e.state.vx+dz*e.state.vz<.02,'no continuing outward shove');
  e.paused=true;
  const packet=e.networkState;
  const receiver=new RemoteCar(e.path);
  receiver.push(packet,1000,1600);
  assert.ok(Math.abs(e.path.project(receiver.sample(1700)).lane)<8.1);
 }
});

test('a delayed opponent cannot knock the owner sideways after the contact ended',()=>{
 const e=race('melbourne',3,0),at=.04*e.length,p=e.path.point(at,6),car=new RemoteCar(e.path);
 e.config.mode='multi';e.localId='a';e.tracker.last=.04;
 Object.assign(e.state,{x:p.x,z:p.z,yaw:p.heading});
 car.push({x:p.x-.5*Math.cos(p.heading),z:p.z+.5*Math.sin(p.heading),yaw:p.heading,speed:0,sequence:1},100,700);
 e.remote.set('b',{framePose:car.sample(730)});
 e.fixed(1/120);
 assert.ok(Math.hypot(e.state.x-p.x,e.state.z-p.z)<.01);
});
