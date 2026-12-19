import {CONTACT_LANE,WALL_LANE,type CircuitPath,type RoadPosition} from './road-motion.ts';
export type RemoteSample={x:number;z:number;yaw:number;speed:number;vx?:number;vz?:number;steer?:number;punctures?:number;held?:boolean;inPit?:boolean;finished?:boolean;sequence?:number;sampledAt?:number;resetId?:number;reversing?:boolean;boosting?:boolean;compound?:'soft'|'medium'|'hard';lift?:number};
export type RemotePose=RemoteSample&{stale?:boolean};
type TimedSample=RemoteSample&{sourceTime:number;road?:RoadPosition;time:number;receivedAt:number;predictionWindow:number;coastTime:number;displayDelay:number};
const clamp=(x:number,min:number,max:number)=>Math.max(min,Math.min(max,x));
const angle=(x:number)=>Math.atan2(Math.sin(x),Math.cos(x));
// A missed burst may be predicted visually, but cannot keep pushing another player.
const CONTACT_MAX_AGE=350;
const DISPLAY_DELAY=60,FULL_PREDICTION=.75,BRAKE_TIME=1;
const DIRECT_GRACE=240, DIRECT_FALLBACK=1000;


/** Source timestamps keep a passing car near its current position on both screens. */
export class RemoteCar {
 private path?:CircuitPath;
 constructor(path?:CircuitPath){this.path=path;}
 private samples:TimedSample[]=[];
 private correction={x:0,z:0,yaw:0};
 private lastRender=0;
 private intervals:number[]=[];
 private lastPeer=-Infinity;
 push(sample:RemoteSample,time:number,receivedAt=time,displayDelay=DISPLAY_DELAY,direct=false){
  if(![sample.x,sample.z,sample.yaw,sample.speed,time,receivedAt].every(Number.isFinite))return false;
  time=Math.min(time,receivedAt);
  const sourceTime=time;
  const last=this.samples.at(-1);
  if(last?.finished&&!sample.finished)return false;
  if(last){
   if(last.sequence!==undefined){
    if(sample.sequence===undefined||sample.sequence<=last.sequence)return false;
   }else if(time<=last.time)return false;
   // A poll can have a newer sequence but describe the same rendered frame.
   // Do not let a lagging room clock displace the active data channel.
   if(!direct&&receivedAt-this.lastPeer<DIRECT_GRACE&&!sample.finished&&
      sample.resetId===last.resetId&&!!sample.inPit===!!last.inPit)return false;
   // Never move a sample into the future when the two clocks disagree.
   if(time<=last.time)time=Math.min(receivedAt,last.time+1);
  }
  // Older builds could send a post-impact centre beyond the wall. Project it
  // back before interpolation, even for the very first packet on a connection.
  let road:RoadPosition|undefined;
  if(this.path&&!sample.inPit&&!sample.finished){
   road=this.path.project(sample);
   if(Math.abs(road.lane)>WALL_LANE){
    sample={...sample};
    road=this.path.confine(sample,CONTACT_LANE,road);
   }
  }
  if(direct)this.lastPeer=receivedAt;
  const elapsed=last?(time-last.time)/1000:0;
  if(elapsed>0&&elapsed<3){this.intervals.push(elapsed);if(this.intervals.length>6)this.intervals.shift();}
  // A 20 Hz stream that stops is very different from a steady slow HTTP feed.
  // Budget a missed packet and a short coast, including during handover.
  const fast=sourceTime-this.lastPeer<DIRECT_FALLBACK;
  const transit=clamp((receivedAt-sourceTime)/1000,0,2);
  const cadence=this.intervals.length?Math.min(...this.intervals):0;
  const predictionWindow=fast
   ?Math.min(.12,transit)+clamp(1.6/Math.max(1,sample.speed),.065,.1)
   :transit+Math.max(FULL_PREDICTION,Math.min(2,cadence*1.25));
  const coastTime=fast ? .08 : BRAKE_TIME;
  // A long network gap at racing speed is not itself a reset.
  const hasResetIds=sample.resetId!==undefined&&last?.resetId!==undefined;
  const reset=sample.finished||!!last?.inPit!==!!sample.inPit||last&&(hasResetIds?sample.resetId!==last.resetId:Math.hypot(sample.x-last.x,sample.z-last.z)>Math.max(35,Math.max(last.speed,sample.speed)*elapsed*1.8+8));
  const correction=last&&Math.hypot(sample.x-last.x,sample.z-last.z)>Math.max(2,(Math.max(last.speed,sample.speed)+12)*elapsed);
  const before=reset||sample.held?null:this.sample(receivedAt);
  // Don't interpolate an implausibly fast segment. Rebase the prediction and
  // let the bounded visual correction converge without sweeping across lanes.
  const recovered=road&&before?.stale&&!sample.held&&receivedAt-sourceTime<=CONTACT_MAX_AGE;
  if(reset||correction||recovered||sample.held)this.samples=[];
  if(reset||recovered||sample.held)this.correction={x:0,z:0,yaw:0};
  this.samples.push({...sample,road,sourceTime,time,receivedAt,predictionWindow,coastTime,displayDelay:clamp(displayDelay,0,100)});if(this.samples.length>12)this.samples.shift();
  const after=this.pose(receivedAt);
  if(!recovered&&before&&after)this.correction={x:before.x-after.x,z:before.z-after.z,yaw:angle(before.yaw-after.yaw)};
  if(road){
   const length=Math.hypot(this.correction.x,this.correction.z);
   // Never drag an old estimate across the infield to meet a fresh packet.
   const limit=Math.max(0,Math.min(.65,8.7-Math.abs(road.lane)));
   if(length>limit){this.correction.x*=limit/length;this.correction.z*=limit/length;}
   this.correction.yaw=clamp(this.correction.yaw,-.16,.16);
  }
  this.lastRender=receivedAt;return true;
 }
 private pose(now:number):RemoteSample|null{
  if(!this.samples.length)return null;
  const time=now-this.samples.at(-1)!.displayDelay;
  while(this.samples.length>2&&this.samples[1].time<=time)this.samples.shift();
  const a=this.samples[0],b=this.samples[1];
  if(b&&time<b.time){
   const t=clamp((time-a.time)/(b.time-a.time),0,1),state=t<1?a:b;
   const position=this.path&&a.road&&b.road&&t>0&&t<1
    ?this.path.interpolate(a.road,b.road,a.yaw,b.yaw,t)
    :{x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,yaw:a.yaw+angle(b.yaw-a.yaw)*t};
   return {...state,...position,speed:a.speed+(b.speed-a.speed)*t,steer:(a.steer??0)+((b.steer??0)-(a.steer??0))*t,lift:(a.lift??0)+((b.lift??0)-(a.lift??0))*t};
  }
  const last=this.samples.at(-1)!,previous=this.samples.at(-2),age=Math.max(0,(time-last.time)/1000);
  const braking=clamp((age-last.predictionWindow)/last.coastTime,0,1);
  const stopped=last.finished||last.held;
  const velocityScale=stopped?0:1-braking*braking*(3-2*braking);
  const dt=stopped?0:Math.min(age,last.predictionWindow)+last.coastTime*(braking-braking**3+.5*braking**4);
  const gap=previous?(last.time-previous.time)/1000:0;
  const turn=gap>.03&&gap<3?clamp(angle(last.yaw-previous!.yaw)/gap,-1.8,1.8):0;
  const direction=last.reversing?-1:1,vx=last.vx??-Math.sin(last.yaw)*last.speed*direction,vz=last.vz??-Math.cos(last.yaw)*last.speed*direction;
  if(this.path&&last.road&&dt>0&&(vx||vz)){
   return {...last,...this.path.predict(last.road,vx,vz,last.yaw,dt),speed:last.speed*velocityScale};
  }
  const theta=turn*dt,sinc=Math.abs(turn)>.001?Math.sin(theta)/turn:dt,cosc=Math.abs(turn)>.001?(1-Math.cos(theta))/turn:0;
  return {...last,x:last.x+vx*sinc+vz*cosc,z:last.z+vz*sinc-vx*cosc,yaw:last.yaw+theta,speed:last.speed*velocityScale};
 }
 sample(now:number):RemotePose|null{
  const pose=this.pose(now);if(!pose)return null;
  const dt=clamp((now-this.lastRender)/1000,0,.25),amount=1-Math.exp(-dt*12);
  const length=Math.hypot(this.correction.x,this.correction.z);
  const blend=length?Math.min(amount,(12+pose.speed*.15)*dt/length):amount;
  this.correction.x*=1-blend;this.correction.z*=1-blend;
  this.correction.yaw-=clamp(this.correction.yaw*amount,-1.5*dt,1.5*dt);this.lastRender=now;
  const latest=this.samples.at(-1)!;
  const stale=!!latest.held||now-latest.sourceTime>Math.min(CONTACT_MAX_AGE,(latest.predictionWindow+latest.coastTime)*1000);
  // A parked prediction stays still even if no frames ran while the tab slept.
  if(stale&&pose.speed===0)this.correction={x:0,z:0,yaw:0};
  const visible={...pose,x:pose.x+this.correction.x,z:pose.z+this.correction.z,yaw:pose.yaw+this.correction.yaw,stale};
  // Corrections are in world space. Recheck the composed pose on bends.
  // Preserve a fresh owner's legitimate curb position, never an old shove.
  if(this.path&&!pose.inPit&&!pose.finished){
   const lane=this.path.project(visible);
   if(stale||Math.abs(lane.lane)>WALL_LANE)this.path.confine(visible,CONTACT_LANE,lane);
  }
  return visible;
 }
}
