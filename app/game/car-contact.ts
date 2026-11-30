export type CarBody={x:number;z:number;yaw:number};
export type MovingCar=CarBody&{vx:number;vz:number;speed:number};
// Includes the front/rear wings and the outside edges of all four tyres.
export const CAR_HALF_WIDTH=1.06,CAR_HALF_LENGTH=2.80;

/** Separating-axis test for two full-size, independently rotated cars. */
export function carContact(a:CarBody,b:CarBody,tie=1){
 const dx=a.x-b.x,dz=a.z-b.z;if(dx*dx+dz*dz>36)return null;
 const ac=Math.cos(a.yaw),as=Math.sin(a.yaw),bc=Math.cos(b.yaw),bs=Math.sin(b.yaw);
 const axes=[[ac,-as],[-as,-ac],[bc,-bs],[-bs,-bc]];
 let depth=Infinity,nx=0,nz=0;
 for(const [x,z] of axes){
  const ra=CAR_HALF_WIDTH*Math.abs(x*ac-z*as)+CAR_HALF_LENGTH*Math.abs(-x*as-z*ac);
  const rb=CAR_HALF_WIDTH*Math.abs(x*bc-z*bs)+CAR_HALF_LENGTH*Math.abs(-x*bs-z*bc);
  const separation=dx*x+dz*z,overlap=ra+rb-Math.abs(separation);
  if(overlap<=0)return null;
  if(overlap<depth){depth=overlap;const sign=Math.abs(separation)>1e-8?Math.sign(separation):tie;nx=x*sign;nz=z*sign;}
 }
 return {depth,nx,nz};
}

/** The locally simulated car reacts to a physical opponent, including braking. */
export function resolveCarContact(car:MovingCar,other:CarBody&{vx?:number;vz?:number},tie=1,onImpact?:(closingSpeed:number)=>void){
 const contact=carContact(car,other,tie);if(!contact)return false;
 car.x+=contact.nx*(contact.depth+.002);car.z+=contact.nz*(contact.depth+.002);
 const closing=(car.vx-(other.vx??0))*contact.nx+(car.vz-(other.vz??0))*contact.nz;
 if(closing<0){
  onImpact?.(-closing);car.vx-=closing*contact.nx;car.vz-=closing*contact.nz;
  const rx=Math.cos(car.yaw),rz=-Math.sin(car.yaw);
  if(closing<-1.5&&Math.abs(contact.nx*rx+contact.nz*rz)<.65){
   const lateral=(car.x-other.x)*rx+(car.z-other.z)*rz,forward=-(car.x-other.x)*Math.sin(car.yaw)-(car.z-other.z)*Math.cos(car.yaw);
   const shove=Math.min(6,-closing*.16)*(Math.sign(lateral)||Math.sign(forward)||tie);car.vx+=rx*shove;car.vz+=rz*shove;
  }
 }
 car.speed=Math.hypot(car.vx,car.vz);return true;
}

/** Equal-mass contact. A rear/wing hit also deflects the cars sideways instead
 * of leaving both glued nose-to-tail. The nudge uses energy lost in the impact.
 */
export function resolveCarPair(a:MovingCar,b:MovingCar,onImpact?:(closingSpeed:number)=>void){
 const contact=carContact(a,b);if(!contact)return false;
 const d=(contact.depth+.002)*.5;
 a.x+=contact.nx*d;a.z+=contact.nz*d;b.x-=contact.nx*d;b.z-=contact.nz*d;
 const closing=(a.vx-b.vx)*contact.nx+(a.vz-b.vz)*contact.nz;
 if(closing<0){
  onImpact?.(-closing);const impulse=-closing*.5;a.vx+=contact.nx*impulse;a.vz+=contact.nz*impulse;b.vx-=contact.nx*impulse;b.vz-=contact.nz*impulse;
  const rx=Math.cos(b.yaw),rz=-Math.sin(b.yaw);
  if(closing<-1.5&&Math.abs(contact.nx*rx+contact.nz*rz)<.65){
   const side=Math.sign((b.x-a.x)*rx+(b.z-a.z)*rz)||1,shove=Math.min(6,-closing*.16)*side;
   a.vx-=rx*shove;a.vz-=rz*shove;b.vx+=rx*shove;b.vz+=rz*shove;
  }
 }
 a.speed=Math.hypot(a.vx,a.vz);b.speed=Math.hypot(b.vx,b.vz);return true;
}

/** Brake early, then limit travel to the actual bumper gap at low speed. */
export function trafficSpeed(speed:number,target:number,gap:number,leaderSpeed:number,dt:number,acceleration=5,braking=18){
 const clearance=Math.max(0,gap-6.2);
 const safe=Number.isFinite(gap)?Math.min(Math.sqrt(leaderSpeed*leaderSpeed+2*(braking*.55)*clearance),leaderSpeed+clearance/Math.max(dt,.001)):target;
 const desired=Math.min(target,safe);
 const next=speed+Math.max(-braking*dt,Math.min(acceleration*dt,desired-speed));
 return Math.max(0,Math.min(next,Number.isFinite(gap)?leaderSpeed+clearance/Math.max(dt,.001):next));
}

/** Resolve small prediction overlaps on screen while the owning client catches up. */
export function separateVisibleCars(cars:(CarBody&{fixed?:boolean})[]){
 for(let pass=0;pass<8;pass++){
  let contacts=0;
  for(let i=0;i<cars.length;i++)for(let j=i+1;j<cars.length;j++){
   const a=cars[i],b=cars[j];if(a.fixed&&b.fixed)continue;
   const contact=carContact(a,b);if(!contact)continue;contacts++;
   const share=a.fixed?0:b.fixed?1:.5,d=contact.depth+.002;
   a.x+=contact.nx*d*share;a.z+=contact.nz*d*share;
   b.x-=contact.nx*d*(1-share);b.z-=contact.nz*d*(1-share);
  }
  if(!contacts)break;
 }
}
