export type DriverLabel={id:string;x:number;y:number;z:number;distance:number;width:number};
const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value));
/** Keep the whole name inside the view and separate names on a crowded grid. */
export function layoutDriverLabels(labels:DriverLabel[],width:number,height:number){
 const placed:{id:string;x:number;y:number;width:number;opacity:number}[]=[];
 for(const label of [...labels].sort((a,b)=>a.distance-b.distance||a.id.localeCompare(b.id))){
  if(label.distance>=160||label.z<=-1||label.z>=1||Math.abs(label.x)>1.15||Math.abs(label.y)>1.12)continue;
  const w=Math.min(label.width,width-16),x=clamp((label.x+1)*width/2,w/2+8,width-w/2-8);
  let y=clamp((1-label.y)*height/2,60,height-80);
  for(let i=0;i<placed.length+1;i++){
   const overlap=placed.find(p=>Math.abs(p.x-x)<(p.width+w)/2+6&&Math.abs(p.y-y)<29);
   if(!overlap)break;
   y=overlap.y-29;
  }
  if(y<36){y=60;while(placed.some(p=>Math.abs(p.x-x)<(p.width+w)/2+6&&Math.abs(p.y-y)<29))y+=29;}
  placed.push({id:label.id,x,y,width:w,opacity:Math.min(1,(170-label.distance)/30)});
 }
 return placed;
}
