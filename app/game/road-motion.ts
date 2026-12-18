import {CAR_HALF_WIDTH} from './car-contact.ts';
import {TRACK_EDGE} from './physics.ts';

// Keep the outside wheels on the asphalt after contact. Free driving still
// uses the wider curb and runoff limits from the physics model.
export const CONTACT_LANE=TRACK_EDGE.road-CAR_HALF_WIDTH;
export const WALL_LANE=TRACK_EDGE.barrier-TRACK_EDGE.carHalfWidth;
type Point = {x:number;z:number};
export type RoadPosition = {at:number;lane:number;heading:number};
const wrapAngle = (v:number) => Math.atan2(Math.sin(v), Math.cos(v));
const bound = (value:number, limit:number) => Math.max(-limit,Math.min(limit,value));

/** A closed, arc-length sampled centre line. Shared by all cars on one grid. */
export class CircuitPath {
 private points:Point[];
 private step:number;
 private segments:{x:number;z:number;length:number;heading:number}[];
 readonly length:number;
 constructor(points:Point[],length:number) {
  this.points=points;
  this.length=length;
  this.step=length/(points.length-1);
  this.segments=points.slice(1).map((p,i)=>{
   const dx=p.x-points[i].x,dz=p.z-points[i].z,len=Math.hypot(dx,dz)||1;
   return {x:dx/len,z:dz/len,length:len,heading:Math.atan2(-dx,-dz)};
  });
 }
 private heading(i:number,t:number) {
  const seg=this.segments,n=seg.length,base=seg[i].heading;
  const next=seg[(i+(t<.5?n-1:1))%n].heading;
  return base+wrapAngle(next-base)*Math.abs(t-.5);
 }
 project(p:Point):RoadPosition {
  let best=Infinity,index=0,fraction=0,lane=0;
  for(let i=0;i<this.segments.length;i++){
   const a=this.points[i],d=this.segments[i],x=p.x-a.x,z=p.z-a.z;
   const along=Math.min(d.length,Math.max(0,x*d.x+z*d.z));
   const distance=(x-d.x*along)**2+(z-d.z*along)**2;
   if(distance<best){
    best=distance;index=i;fraction=along/d.length;lane=z*d.x-x*d.z;
   }
  }
  return {at:(index+fraction)*this.step,lane,heading:this.heading(index,fraction)};
 }
 /** The caller owns this point. Never mutate a received network packet. */
 confine(p:Point,limit=CONTACT_LANE,road=this.project(p)){
  if(Math.abs(road.lane)<=limit)return road;
  const lane=Math.sign(road.lane)*limit,q=this.point(road.at,lane);
  p.x=q.x;p.z=q.z;
  return {...road,lane,heading:q.heading};
 }
 afterContact(car:Point&{vx:number;vz:number;speed:number}){
  const road=this.confine(car);
  if(Math.abs(road.lane)<CONTACT_LANE)return;
  const nx=Math.cos(road.heading),nz=-Math.sin(road.heading);
  const outward=car.vx*nx+car.vz*nz;
  if(outward*road.lane>0){
   car.vx-=nx*outward;car.vz-=nz*outward;
   car.speed=Math.hypot(car.vx,car.vz);
  }
 }
 delta(from:number,to:number) {
  const distance=to-from;
  return distance-Math.round(distance/this.length)*this.length;
 }
 point(at:number,lane:number) {
  const u=((at%this.length+this.length)%this.length)/this.step;
  const i=Math.min(this.segments.length-1,Math.floor(u)),t=u-i;
  const a=this.points[i],d=this.segments[i],heading=this.heading(i,t);
  return {x:a.x+d.x*d.length*t+Math.cos(heading)*lane,
   z:a.z+d.z*d.length*t-Math.sin(heading)*lane,heading};
 }
 predict(p:RoadPosition,vx:number,vz:number,yaw:number,dt:number) {
  const sin=Math.sin(p.heading),cos=Math.cos(p.heading);
  const travel=(-sin*vx-cos*vz)*dt;
  // Carry only a short steering impulse. A stale steering angle on a long
  // straight must not send the car through a wall or cut across a hairpin.
  const side=bound((cos*vx-sin*vz)*Math.min(.12,dt),1);
  const lane=bound(p.lane+side,Math.max(CONTACT_LANE,Math.abs(p.lane)));
  const q=this.point(p.at+travel,lane);
  return {x:q.x,z:q.z,yaw:q.heading+wrapAngle(yaw-p.heading)*Math.exp(-Math.abs(travel)*.045)};
 }
 interpolate(a:RoadPosition,b:RoadPosition,ya:number,yb:number,t:number) {
  const p=this.point(a.at+this.delta(a.at,b.at)*t,a.lane+(b.lane-a.lane)*t);
  const slip=wrapAngle(ya-a.heading);
  return {x:p.x,z:p.z,yaw:p.heading+slip+wrapAngle(yb-b.heading-slip)*t};
 }
}
