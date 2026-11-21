export type RemoteSample={x:number;z:number;yaw:number;speed:number;vx?:number;vz?:number;steer?:number;punctures?:number;finished?:boolean};
type TimedSample=RemoteSample&{time:number};
const clamp=(x:number,min:number,max:number)=>Math.max(min,Math.min(max,x));
/** Interpolate behind the latest packet, with bounded prediction during jitter. */
export class RemoteCar {
 private samples:TimedSample[]=[];
 push(sample:RemoteSample,time:number){
  const last=this.samples.at(-1);
  if(last&&time<=last.time)return;
  if(last&&Math.hypot(sample.x-last.x,sample.z-last.z)>50)this.samples=[];
  this.samples.push({...sample,time});if(this.samples.length>8)this.samples.shift();
 }
 sample(now:number):RemoteSample|null{
  if(!this.samples.length)return null;
  const time=now-180;
  while(this.samples.length>2&&this.samples[1].time<=time)this.samples.shift();
  const a=this.samples[0],b=this.samples[1];
  if(b&&time<b.time){const t=clamp((time-a.time)/(b.time-a.time),0,1),yaw=Math.atan2(Math.sin(b.yaw-a.yaw),Math.cos(b.yaw-a.yaw));return {punctures:b.punctures??0,x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,yaw:a.yaw+yaw*t,speed:a.speed+(b.speed-a.speed)*t,steer:(a.steer??0)+((b.steer??0)-(a.steer??0))*t};}
  const last=this.samples.at(-1)!,dt=last.finished?0:clamp((time-last.time)/1000,0,.16);
  return {...last,x:last.x+(last.vx??0)*dt,z:last.z+(last.vz??0)*dt};
 }
}
