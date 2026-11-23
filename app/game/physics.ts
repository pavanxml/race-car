export type Input={throttle:boolean;brake:boolean;left:boolean;right:boolean;drift:boolean;nitro:boolean};
export type VehicleState={x:number;z:number;yaw:number;vx:number;vz:number;steer:number;nitro:number;speed:number;slip:number;boosting:boolean;reverseHold?:number;reversing?:boolean};
export type VehicleSpec={steering?:number;allowReverse?:boolean;maxSpeed:number;acceleration:number;grip:number;nitroCapacity:number};
// Match the rendered road, curbs, runoff and safety rail (metres from centre).
export const TRACK_EDGE={paint:8.7,road:9,curb:9.8,runoff:10.7,barrier:10.9,carHalfWidth:.9};
export function applyTrackBoundary(s:VehicleState,offset:number,nx:number,nz:number,dt:number){
 const distance=Math.abs(offset);
 // Start slowing when the outside of the car reaches the paint. Ramp up
 // smoothly over the curb and runoff so riding the edge cannot sustain speed.
 const contactDistance=distance+TRACK_EDGE.carHalfWidth;
 if(contactDistance<=TRACK_EDGE.paint)return;
 const edge=Math.min(1,(contactDistance-TRACK_EDGE.paint)/(TRACK_EDGE.curb-TRACK_EDGE.paint));
 const runoff=Math.max(0,Math.min(1,(contactDistance-TRACK_EDGE.curb)/(TRACK_EDGE.runoff-TRACK_EDGE.curb)));
 const drag=Math.exp(-(.65*edge*edge+1.35*runoff*runoff)*dt);s.vx*=drag;s.vz*=drag;
 const limit=TRACK_EDGE.barrier-TRACK_EDGE.carHalfWidth;
 if(distance>limit){
  s.x-=nx*Math.sign(offset)*(distance-limit);s.z-=nz*Math.sign(offset)*(distance-limit);
  const outward=s.vx*nx+s.vz*nz;
  // Remove outward motion while allowing the slowed car to slide along the wall.
  if(outward*offset>0){s.vx-=nx*outward;s.vz-=nz*outward;}
 }
 s.speed=Math.hypot(s.vx,s.vz);
}
export function steeringAssist(yawError:number,speed:number){return Math.max(-1,Math.min(1,Math.atan2(5.5*Math.sin(yawError),10+speed*.32)/(.48/(1+speed*.042))));}
export function stepVehicle(s:VehicleState,input:Input,spec:VehicleSpec,dt:number){
 const forwardX=-Math.sin(s.yaw),forwardZ=-Math.cos(s.yaw),rightX=Math.cos(s.yaw),rightZ=-Math.sin(s.yaw);
 let longitudinal=s.vx*forwardX+s.vz*forwardZ,lateral=s.vx*rightX+s.vz*rightZ;
 const steerTarget=(spec.steering??(Number(input.left)-Number(input.right)))*(0.48/(1+Math.abs(longitudinal)*0.042));
 // Follow short steering taps promptly, including release and direction changes.
 s.steer+=(steerTarget-s.steer)*(1-Math.exp(-dt*16));
 const boost=input.nitro&&input.throttle&&s.nitro>0.5&&longitudinal>3;
 const max=spec.maxSpeed*(boost?1.19:1);
 let force=input.throttle?spec.acceleration*(1-Math.max(0,longitudinal)/max*.65)*(boost?1.65:1):0;
 force-=Math.sign(longitudinal)*(0.4+longitudinal*longitudinal*.0009);
 s.reverseHold=spec.allowReverse!==false&&input.brake&&!input.throttle&&longitudinal<.5?(s.reverseHold??0)+dt:0;
 const reversing=input.brake&&!input.throttle&&(s.reverseHold??0)>.4;
 if(input.brake)force+=reversing?-spec.acceleration*.55:-Math.sign(longitudinal)*25;
 if(input.drift)force-=Math.sign(longitudinal)*1.1;
 const before=longitudinal;longitudinal+=force*dt;if(!input.throttle&&!reversing&&before*longitudinal<0)longitudinal=0;
 longitudinal=Math.max(-8,Math.min(max,longitudinal));s.reversing=longitudinal<-.15;
 // Tire load and downforce limit cornering while leaving the controls responsive.
 const yawDemand=Math.tan(s.steer)*longitudinal/2.75*(input.drift?1.15:1);
 const lateralCapacity=(18+Math.min(28,longitudinal*longitudinal*.009))*Math.min(1.15,spec.grip/13);
 const yawLimit=lateralCapacity/Math.max(5,Math.abs(longitudinal));
 s.yaw+=Math.max(-yawLimit,Math.min(yawLimit,yawDemand))*dt;
 const grip=spec.grip*(1+Math.min(.8,longitudinal*longitudinal*.00015))*(input.drift?.19:1);
 lateral*=Math.exp(-grip*dt);
 // Preserve momentum while the chassis turns: finite tire grip creates lateral slip.
 const newFx=-Math.sin(s.yaw),newFz=-Math.cos(s.yaw),newRx=Math.cos(s.yaw),newRz=-Math.sin(s.yaw);
 const worldVx=forwardX*longitudinal+rightX*lateral,worldVz=forwardZ*longitudinal+rightZ*lateral;
 const lat=worldVx*newRx+worldVz*newRz;
 const forward=worldVx*newFx+worldVz*newFz;
 s.vx=newFx*forward+newRx*lat;s.vz=newFz*forward+newRz*lat;
 s.x+=s.vx*dt;s.z+=s.vz*dt;s.speed=Math.hypot(s.vx,s.vz);s.slip=Math.abs(lat);
 s.nitro=Math.max(0,Math.min(100,s.nitro+(boost?-24/spec.nitroCapacity:input.brake?16:!input.throttle?7:2.5)*dt));s.boosting=boost;
}
export class LapTracker {
 progress=0;last=0;sector=0;lap=0;
 update(t:number){let delta=t-this.last;if(delta<-.5)delta+=1;if(delta>.5)delta-=1;this.last=t;if(Math.abs(delta)>.06)return false;
  if(t>.2&&t<.4&&this.sector===0)this.sector=1;
  if(t>.45&&t<.65&&this.sector===1)this.sector=2;
  if(t>.7&&t<.9&&this.sector===2)this.sector=3;
  const crossed=t<.12&&this.sector===3&&delta>0;
  if(crossed){this.lap++;this.sector=0;}
  this.progress=this.lap+t;return crossed;
 }
}
