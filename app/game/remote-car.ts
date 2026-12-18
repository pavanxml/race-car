import type {CircuitPath,RoadPosition} from './road-motion.ts';
export type RemoteSample={x:number;z:number;yaw:number;speed:number;vx?:number;vz?:number;steer?:number;punctures?:number;inPit?:boolean;finished?:boolean;sequence?:number;sampledAt?:number;resetId?:number;reversing?:boolean;boosting?:boolean;compound?:'soft'|'medium'|'hard';lift?:number};
type TimedSample=RemoteSample&{road?:RoadPosition;time:number;receivedAt:number;predictionWindow:number;displayDelay:number};
const clamp=(x:number,min:number,max:number)=>Math.max(min,Math.min(max,x));
const angle=(x:number)=>Math.atan2(Math.sin(x),Math.cos(x));
const DISPLAY_DELAY=60,FULL_PREDICTION=.75,BRAKE_TIME=1;

/** Source timestamps keep a passing car near its current position on both screens. */
export class RemoteCar {
 private path?:CircuitPath;
 constructor(path?:CircuitPath){this.path=path;}
 private samples:TimedSample[]=[];
 private correction={x:0,z:0,yaw:0};
 private lastRender=0;
 private intervals:number[]=[];
 push(sample:RemoteSample,time:number,receivedAt=time,displayDelay=DISPLAY_DELAY){
  if(![sample.x,sample.z,sample.yaw,sample.speed,time,receivedAt].every(Number.isFinite))return false;
  const last=this.samples.at(-1);
  if(last?.finished&&!sample.finished)return false;
  if(last){
   if(sample.sequence!==undefined&&last.sequence!==undefined){
    if(sample.sequence<=last.sequence)return false;
   }else if(time<=last.time)return false;
   // Clock synchronization may move sampledAt backwards. Sequence numbers,
   // rather than wall clocks, determine whether an owner's movement is new.
   if(time<=last.time)time=last.time+Math.max(1,receivedAt-last.receivedAt);
  }
  const elapsed=last?(time-last.time)/1000:0;
  if(elapsed>0&&elapsed<3){this.intervals.push(elapsed);if(this.intervals.length>6)this.intervals.shift();}
  const predictionWindow=this.intervals.length?Math.max(FULL_PREDICTION,Math.min(2,Math.min(...this.intervals)*1.25)):FULL_PREDICTION;
  // A long network gap at racing speed is not itself a reset.
  const hasResetIds=sample.resetId!==undefined&&last?.resetId!==undefined;
  const reset=sample.finished||!!last?.inPit!==!!sample.inPit||last&&(hasResetIds?sample.resetId!==last.resetId:Math.hypot(sample.x-last.x,sample.z-last.z)>Math.max(35,Math.max(last.speed,sample.speed)*elapsed*1.8+8));
  const correction=last&&Math.hypot(sample.x-last.x,sample.z-last.z)>Math.max(2,(Math.max(last.speed,sample.speed)+12)*elapsed);
  const before=reset?null:this.sample(receivedAt);
  // Don't interpolate an implausibly fast segment. Rebase the prediction and
  // let the bounded visual correction converge without sweeping across lanes.
  if(reset||correction)this.samples=[];
  if(reset)this.correction={x:0,z:0,yaw:0};
  const projected=this.path&&!sample.inPit&&!sample.finished?this.path.project(sample):undefined;
  const road=projected&&Math.abs(projected.lane)<=10.75?projected:undefined;
  this.samples.push({...sample,road,time,receivedAt,predictionWindow,displayDelay:clamp(displayDelay,0,100)});if(this.samples.length>12)this.samples.shift();
  const after=this.pose(receivedAt);
  if(before&&after)this.correction={x:before.x-after.x,z:before.z-after.z,yaw:angle(before.yaw-after.yaw)};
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
  // Short stalls keep racing speed; a longer disconnect eases to rest instead
  // of stopping the car and its wheels in a single frame.
  // A delayed HTTP reply is already old on arrival. Predict through that
  // transit time, then allow the observed update cadence before braking.
  // Only fresh samples extend this window; duplicated snapshots do not.
  const transit=clamp((last.receivedAt-last.time)/1000,0,2);
  const fullPrediction=transit+last.predictionWindow;
  const braking=clamp((age-fullPrediction)/BRAKE_TIME,0,1);
  const velocityScale=last.finished?0:1-braking*braking*(3-2*braking);
  const dt=last.finished?0:Math.min(age,fullPrediction)+BRAKE_TIME*(braking-braking**3+.5*braking**4);
  const gap=previous?(last.time-previous.time)/1000:0;
  const turn=gap>.03&&gap<3?clamp(angle(last.yaw-previous!.yaw)/gap,-1.8,1.8):0;
  const direction=last.reversing?-1:1,vx=last.vx??-Math.sin(last.yaw)*last.speed*direction,vz=last.vz??-Math.cos(last.yaw)*last.speed*direction;
  if(this.path&&last.road&&dt>0&&(vx||vz)){
   return {...last,...this.path.predict(last.road,vx,vz,last.yaw,dt),speed:last.speed*velocityScale};
  }
  const theta=turn*dt,sinc=Math.abs(turn)>.001?Math.sin(theta)/turn:dt,cosc=Math.abs(turn)>.001?(1-Math.cos(theta))/turn:0;
  return {...last,x:last.x+vx*sinc+vz*cosc,z:last.z+vz*sinc-vx*cosc,yaw:last.yaw+theta,speed:last.speed*velocityScale};
 }
 sample(now:number):RemoteSample|null{
  const pose=this.pose(now);if(!pose)return null;
  const dt=clamp((now-this.lastRender)/1000,0,.25),amount=1-Math.exp(-dt*12);
  const length=Math.hypot(this.correction.x,this.correction.z);
  const blend=length?Math.min(amount,(12+pose.speed*.15)*dt/length):amount;
  this.correction.x*=1-blend;this.correction.z*=1-blend;
  this.correction.yaw-=clamp(this.correction.yaw*amount,-1.5*dt,1.5*dt);this.lastRender=now;
  return {...pose,x:pose.x+this.correction.x,z:pose.z+this.correction.z,yaw:pose.yaw+this.correction.yaw};
 }
}
