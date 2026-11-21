export const DEFAULT_SENSITIVITY=1;
export const clampSensitivity=(value:number)=>Number.isFinite(value)?Math.max(.35,Math.min(1,value)):DEFAULT_SENSITIVITY;

/** Faster turn-in with full low-speed lock and speed-limited cornering. */
export class DriverSteering {
 axis=0;
 reset(){this.axis=0;}
 update(raw:number,speed:number,sensitivity:number,dt:number){
  const value=Math.max(-1,Math.min(1,Number.isFinite(raw)?raw:0));
  const setting=clampSensitivity(sensitivity);
  const amount=Math.max(0,(Math.abs(value)-.015)/.985);
  // Smaller tilt inputs reach useful steering angles sooner at every setting.
  const target=Math.sign(value)*Math.min(1,amount*(1+setting*1.5));
  const releasing=target===0||target*this.axis<0;
  const rate=releasing?38:16+setting*22;
  this.axis+=(target-this.axis)*(1-Math.exp(-Math.max(0,dt)*rate));
  const highSpeed=Math.max(0,Math.min(1,(speed-12)/43));
  // Limit high-speed cornering demand instead of allowing instant, extreme yaw.
  const velocity=Math.max(0,speed),baseAngle=.48/(1+velocity*.042);
  const lateralLimit=32+48*Math.min(1,velocity*velocity/2500);
  const safeRange=Math.min(1,Math.atan(lateralLimit*2.75/Math.max(1,velocity*velocity))/baseAngle);
  return this.axis*(1-(1-setting)*highSpeed*.7)*safeRange;
 }
}
