export type MapDriver={id:string;name:string;x:number;z:number;yaw:number;color:string;number:number;you:boolean};

/** Driver-relative coordinates also cover the blind area behind the camera. */
export function nearbyDrivers(drivers:MapDriver[],range=45){
 const you=drivers.find(driver=>driver.you);if(!you)return [];
 const c=Math.cos(you.yaw),s=Math.sin(you.yaw);
 return drivers.filter(driver=>!driver.you).map(driver=>{
  const dx=driver.x-you.x,dz=driver.z-you.z,right=dx*c-dz*s,ahead=-dx*s-dz*c;
  return {...driver,right,ahead,distance:Math.hypot(dx,dz),relativeYaw:driver.yaw-you.yaw,
   side:Math.abs(ahead)<6?(right<0?'LEFT':'RIGHT'):ahead>0?'AHEAD':'BEHIND'};
 }).filter(driver=>driver.distance<=range).sort((a,b)=>a.distance-b.distance||a.id.localeCompare(b.id));
}

/** Separate badges in map units, keeping a leader line at the actual position. */
export function mapMarkers(drivers:MapDriver[],bounds:{x:number;z:number;width:number;height:number}){
 const scale=Math.max(bounds.width,bounds.height)/200,radius=8*scale;
 const placed:{driver:MapDriver;x:number;z:number;radius:number}[]=[];
 const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));
 for(const driver of [...drivers].sort((a,b)=>Number(b.you)-Number(a.you)||a.id.localeCompare(b.id))){
  let x=driver.x,z=driver.z;
  for(let attempt=0;attempt<400;attempt++){
   const ring=Math.ceil(attempt/12),angle=(attempt%12)*Math.PI/6;
   x=clamp(driver.x+Math.cos(angle)*ring*radius*2.2,bounds.x+radius,bounds.x+bounds.width-radius);
   z=clamp(driver.z+Math.sin(angle)*ring*radius*2.2,bounds.z+radius,bounds.z+bounds.height-radius);
   if(placed.every(p=>Math.hypot(p.x-x,p.z-z)>=radius*2.1))break;
  }
  placed.push({driver,x,z,radius});
 }
 return placed;
}
