export type DeviceProfile={mobile:boolean;memory?:number;cores?:number};
export function graphicsPreset(quality:string,device:DeviceProfile){
 if(quality!=='auto')return quality;
 return device.mobile||(device.memory!==undefined&&device.memory<=4)||(device.cores!==undefined&&device.cores<=4)?'low':'balanced';
}
export function pixelRatioLimit(quality:string,device:DeviceProfile,dpr:number,width:number,height:number){
 const ceiling=quality==='high'?(device.mobile?1.25:1.5):1;
 const pixels=quality==='high'?2800000:quality==='low'||device.mobile?1000000:1800000;
 return Math.min(Math.max(.5,dpr),ceiling,Math.sqrt(pixels/Math.max(1,width*height)));
}
/** Drop pixel cost quickly under load; require sustained headroom to raise it. */
export class FrameBudget {
 fps=60;scale:number;min:number;max:number;constrained=false;
 private sum=0;private count=0;private recovery=0;
 constructor(max:number){this.max=max;this.min=Math.min(max,.6);this.scale=max;}
 resize(max:number){this.max=max;this.min=Math.min(max,.6);this.scale=Math.max(this.min,Math.min(this.scale,max));}
 sample(delta:number){
  if(!Number.isFinite(delta)||delta<=0)return;
  this.sum+=Math.min(1,delta);this.count++;
  if(this.sum<.6)return;
  const elapsed=this.sum,frame=this.sum/this.count;this.fps=Math.round(1/frame);this.sum=0;this.count=0;
  if(frame>1/50){
   this.scale=Math.max(this.min,this.scale*Math.max(.7,Math.min(.9,Math.sqrt((1/60)/frame))));
   this.recovery=0;if(frame>1/42)this.constrained=true;
  }else if(frame<1/57){
   this.recovery+=elapsed;
   // Recover slowly: repeatedly reallocating a larger render buffer was causing
   // another drop every few seconds while a crowded grid remained in view.
   if(this.recovery>=8){this.scale=Math.min(this.max,this.scale+.05);this.constrained=false;this.recovery=0;}
  }else this.recovery=0;
 }
 reset(){this.sum=0;this.count=0;this.recovery=0;}
}
/** Never let one stalled frame create an unbounded simulation backlog. */
export class FixedStepClock {
 static readonly step=1/120;static readonly maxSteps=8;
 private remainder=0;
 // Share velocity in real seconds. Below 15 fps the step cap deliberately
 // drops simulation time. A remote driver must not predict those lost metres.
 private rate=1;
 get motionRate(){return this.rate;}
 reset(){this.remainder=0;this.rate=1;}
 advance(delta:number,step:()=>boolean|void){
  const dt=Number.isFinite(delta)?Math.max(0,delta):0;
  const budget=FixedStepClock.step*FixedStepClock.maxSteps;
  if(dt>0){
   const simulated=Math.min(dt,budget);
   // A short moving average avoids changing the forecast on a single late frame.
   this.rate+=(simulated/dt-this.rate)*(1-Math.exp(-Math.min(.12,dt)/.24));
  }
  this.remainder=Math.min(this.remainder+dt,budget);
  let count=0;
  while(this.remainder+1e-10>=FixedStepClock.step&&count<FixedStepClock.maxSteps){
   this.remainder=Math.max(0,this.remainder-FixedStepClock.step);count++;
   if(step()===false){this.reset();break;}
  }
  return count;
 }
}
