const radians=Math.PI/180;
const wrap=(angle:number)=>Math.atan2(Math.sin(angle*radians),Math.cos(angle*radians))/radians;

// Project gravity into screen coordinates: supports both landscape directions
// and reclined holding positions without depending on the compass heading.
export function screenRoll(beta:number|null,gamma:number|null,screenAngle:number):number|null{
 if(beta===null||gamma===null||!Number.isFinite(beta)||!Number.isFinite(gamma)||!Number.isFinite(screenAngle))return null;
 const b=beta*radians,g=gamma*radians,a=screenAngle*radians;
 const x=-Math.cos(b)*Math.sin(g),y=Math.sin(b);
 if(Math.hypot(x,y)<.15)return null; // A flat phone has no reliable wheel angle.
 return Math.atan2(x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a))/radians;
}
export function tiltAxis(angle:number,neutral:number){
 const delta=wrap(angle-neutral),amount=Math.max(0,Math.abs(delta)-2)/23;
 return Math.sign(delta)*Math.min(1,amount);
}
export class TiltSteering{
 neutral:number|null=null;orientation:number|null=null;axis=0;lastTime=0;
 recenter(){this.neutral=null;this.axis=0;this.lastTime=0;}
 sample(beta:number|null,gamma:number|null,orientation:number,now:number):number|null{
  const roll=screenRoll(beta,gamma,orientation);if(roll===null)return null;
  if(this.orientation!==orientation){this.orientation=orientation;this.recenter();}
  if(this.neutral===null){this.neutral=roll;this.lastTime=now;return this.axis=0;}
  const dt=Math.max(0,Math.min(.1,(now-this.lastTime)/1000));this.lastTime=now;
  this.axis+=(tiltAxis(roll,this.neutral)-this.axis)*(1-Math.exp(-dt*18));
  return this.axis;
 }
}
