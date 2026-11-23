export type RemoteSample={x:number;z:number;yaw:number;speed:number;vx?:number;vz?:number;steer?:number;punctures?:number;finished?:boolean;sequence?:number;sampledAt?:number;resetId?:number;reversing?:boolean;boosting?:boolean;compound?:'soft'|'medium'|'hard';lift?:number};
type TimedSample=RemoteSample&{time:number};
const clamp=(x:number,min:number,max:number)=>Math.max(min,Math.min(max,x));
const angle=(x:number)=>Math.atan2(Math.sin(x),Math.cos(x));
const DISPLAY_DELAY=60,MAX_PREDICTION=.5;

/** Source timestamps keep a passing car near its current position on both screens. */
export class RemoteCar {
 private samples:TimedSample[]=[];
 private correction={x:0,z:0,yaw:0};
 private lastRender=0;
 push(sample:RemoteSample,time:number,receivedAt=time){
  if(![sample.x,sample.z,sample.yaw,sample.speed,time].every(Number.isFinite))return;
  const last=this.samples.at(-1);
  if(last&&(time<=last.time||(sample.sequence!==undefined&&last.sequence!==undefined&&sample.sequence<=last.sequence)))return;
  const elapsed=last?(time-last.time)/1000:0;
  // A long network gap at racing speed is not itself a reset.
  const reset=last&&(sample.resetId!==undefined&&last.resetId!==undefined&&sample.resetId!==last.resetId||Math.hypot(sample.x-last.x,sample.z-last.z)>Math.max(35,Math.max(last.speed,sample.speed)*elapsed*1.8+8));
  const before=reset?null:this.sample(receivedAt);
  if(reset){this.samples=[];this.correction={x:0,z:0,yaw:0};}
  this.samples.push({...sample,time});if(this.samples.length>12)this.samples.shift();
  const after=this.pose(receivedAt);
  if(before&&after)this.correction={x:before.x-after.x,z:before.z-after.z,yaw:angle(before.yaw-after.yaw)};
  this.lastRender=receivedAt;
 }
 private pose(now:number):RemoteSample|null{
  if(!this.samples.length)return null;
  const time=now-DISPLAY_DELAY;
  while(this.samples.length>2&&this.samples[1].time<=time)this.samples.shift();
  const a=this.samples[0],b=this.samples[1];
  if(b&&time<b.time){
   const t=clamp((time-a.time)/(b.time-a.time),0,1),state=t<1?a:b;
   return {...state,x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,yaw:a.yaw+angle(b.yaw-a.yaw)*t,speed:a.speed+(b.speed-a.speed)*t,steer:(a.steer??0)+((b.steer??0)-(a.steer??0))*t,lift:(a.lift??0)+((b.lift??0)-(a.lift??0))*t};
  }
  const last=this.samples.at(-1)!,previous=this.samples.at(-2),age=Math.max(0,(time-last.time)/1000),dt=last.finished?0:clamp(age,0,MAX_PREDICTION);
  const gap=previous?(last.time-previous.time)/1000:0;
  const turn=gap>.03&&gap<1.2?clamp(angle(last.yaw-previous!.yaw)/gap,-1.8,1.8):0;
  const direction=last.reversing?-1:1,vx=last.vx??-Math.sin(last.yaw)*last.speed*direction,vz=last.vz??-Math.cos(last.yaw)*last.speed*direction;
  const theta=turn*dt,sinc=Math.abs(turn)>.001?Math.sin(theta)/turn:dt,cosc=Math.abs(turn)>.001?(1-Math.cos(theta))/turn:0;
  return {...last,x:last.x+vx*sinc+vz*cosc,z:last.z+vz*sinc-vx*cosc,yaw:last.yaw+theta,speed:last.finished||age>MAX_PREDICTION?0:last.speed};
 }
 sample(now:number):RemoteSample|null{
  const pose=this.pose(now);if(!pose)return null;
  const decay=Math.exp(-Math.max(0,now-this.lastRender)/1000*24);
  this.correction.x*=decay;this.correction.z*=decay;this.correction.yaw*=decay;this.lastRender=now;
  return {...pose,x:pose.x+this.correction.x,z:pose.z+this.correction.z,yaw:pose.yaw+this.correction.yaw};
 }
}
