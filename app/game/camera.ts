import * as THREE from 'three';
import type {VehicleState} from './physics';

export const CAMERA_VIEWS=['Chase','Cockpit','TV pod','Nose'] as const;
const clamp=THREE.MathUtils.clamp;
const angle=(value:number)=>Math.atan2(Math.sin(value),Math.cos(value));

/** Car-relative mounts never cross through the chassis as speed changes. */
export class RaceCamera {
 readonly position=new THREE.Vector3();
 readonly target=new THREE.Vector3();
 fov=54;roll=0;private heading=0;private view=-1;
 reset(){this.view=-1;}
 update(s:VehicleState,mode:number,aspect:number,dt:number,service=false,pitch=0,roll=0){
  const view=service?4:mode,changed=view!==this.view;
  const blend=1-Math.exp(-Math.max(0,dt)*10);
  if(changed)this.heading=s.yaw;
  else this.heading+=angle(s.yaw-this.heading)*blend;
  // A little yaw lag gives weight without swinging the camera off the road.
  const yaw=mode===0&&!service?s.yaw-clamp(angle(s.yaw-this.heading),-.14,.14):s.yaw;
  const speed=clamp(s.speed/95,0,1),portrait=aspect<1;
  let x=0,y=1.9,z=5.8+speed*.45,lookY=.65,lookZ=-6,lookX=0,fov=48+speed*3;
  if(mode===1){y=.83;z=-.15;lookY=-1.9;lookZ=-45;fov=64;}
  if(mode===2){y=1.6;z=1.3;lookY=-2.2;lookZ=-18;fov=62;}
  if(mode===3){y=.45;z=-2.86;lookY=.56;lookZ=-45;fov=60;}
  if(service){x=6.3;y=3.1;z=5.8;lookY=.7;lookZ=0;fov=51;}
  if(portrait&&mode===0&&!service){z*=1.28;y+=.45;}
  if(mode!==0&&!service){y+=pitch*z;lookY+=pitch*lookZ;lookX=clamp(s.steer*s.speed*.012,-.14,.14);}
  const sin=Math.sin(yaw),cos=Math.cos(yaw);
  this.position.set(s.x+cos*x+sin*z,y,s.z-sin*x+cos*z);
  this.target.set(s.x+cos*lookX+sin*lookZ,lookY,s.z-sin*lookX+cos*lookZ);
  // Preserve horizontal visibility in narrow windows without a fisheye effect.
  const targetFov=THREE.MathUtils.radToDeg(2*Math.atan(Math.tan(THREE.MathUtils.degToRad(fov)/2)*Math.max(1,1.35/Math.max(.5,aspect))));
  this.fov=changed?targetFov:THREE.MathUtils.lerp(this.fov,targetFov,blend);
  this.roll=service||mode===0?0:clamp(roll*.3,-.008,.008);
  this.view=view;
 }
}
