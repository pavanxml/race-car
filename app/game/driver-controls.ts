export const DEFAULT_SENSITIVITY=.8;
export const clampSensitivity=(value:number)=>Number.isFinite(value)?Math.max(.35,Math.min(1,value)):DEFAULT_SENSITIVITY;

/** Small inputs stay precise; slower corners retain the full steering range. */
export class DriverSteering {
 axis=0;
 reset(){this.axis=0;}
 update(raw:number,speed:number,sensitivity:number,dt:number){
  const value=Math.max(-1,Math.min(1,Number.isFinite(raw)?raw:0));
  const setting=clampSensitivity(sensitivity);
  const amount=Math.max(0,(Math.abs(value)-.025)/.975);
  const target=Math.sign(value)*Math.pow(amount,1.15);
  const releasing=target===0||target*this.axis<0;
  const rate=releasing?16:5+setting*7;
  this.axis+=(target-this.axis)*(1-Math.exp(-Math.max(0,dt)*rate));
  const highSpeed=Math.max(0,Math.min(1,(speed-12)/43));
  // Limit high-speed cornering demand instead of allowing instant, extreme yaw.
  const velocity=Math.max(0,speed),baseAngle=.48/(1+velocity*.042);
  const lateralLimit=16+20*Math.min(1,velocity*velocity/2500);
  const safeRange=Math.min(1,Math.atan(lateralLimit*2.75/Math.max(1,velocity*velocity))/baseAngle);
  return this.axis*(1-(1-setting)*highSpeed*.7)*safeRange;
 }
}
