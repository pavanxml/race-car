export const AI_LEVELS=[
 {name:'Rookie',topSpeed:62,acceleration:7,braking:17,cornering:19,laneRate:1.5},
 {name:'Challenger',topSpeed:79,acceleration:9,braking:22,cornering:26,laneRate:2},
 {name:'Expert',topSpeed:93,acceleration:10.5,braking:25,cornering:32,laneRate:2.4},
 {name:'Legend',topSpeed:101,acceleration:11.5,braking:28,cornering:37,laneRate:2.7},
] as const;
export type AITraffic={ahead:number;lane:number;speed:number};
export const TRAFFIC_LANE_GAP=2.7;
type Point={x:number;z:number};
const clamp=(n:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,n));
export function aiLevel(difficulty:number){return AI_LEVELS[clamp(Math.round(difficulty)||0,0,AI_LEVELS.length-1)];}

/** A closed-loop braking envelope: a tight corner slows the approach, not the
 * whole straight. Build once per circuit, rather than sampling bends every frame.
 */
export function aiSpeedPlan(points:Point[],difficulty:number){
 const level=aiLevel(difficulty),count=points.length,distances=points.map((p,i)=>Math.hypot(p.x-points[(i+1)%count].x,p.z-points[(i+1)%count].z));
 const speeds=points.map((p,i)=>{
  const before=points[(i+count-1)%count],after=points[(i+1)%count],ax=p.x-before.x,az=p.z-before.z,bx=after.x-p.x,bz=after.z-p.z;
  const bend=Math.abs(Math.atan2(ax*bz-az*bx,ax*bx+az*bz)),distance=(distances[(i+count-1)%count]+distances[i])/2;
  return Math.min(level.topSpeed,Math.sqrt(level.cornering/Math.max(.00001,bend/Math.max(.01,distance))));
 });
 // Two laps propagate the braking requirement across the start/finish seam.
 for(let pass=0;pass<2;pass++)for(let i=count-1;i>=0;i--)speeds[i]=Math.min(speeds[i],Math.sqrt(speeds[(i+1)%count]**2+2*level.braking*distances[i]));
 return {level,speeds,at(progress:number){const index=((progress%1+1)%1)*count,i=Math.floor(index),f=index-i;return speeds[i]+(speeds[(i+1)%count]-speeds[i])*f;}};
}

export function laneClear(from:number,to:number,speed:number,traffic:AITraffic[]){
 const low=Math.min(from,to)-2.2,high=Math.max(from,to)+2.2;
 return traffic.every(car=>car.lane<low||car.lane>high||(to-from)*(car.lane-from)<0||car.ahead>5.7||car.ahead<-Math.max(5.7,(car.speed-speed)*2+5.7)||(speed<2&&car.speed<2&&Math.abs(car.ahead)>4.6));
}

/** Pick a clear passing lane and keep it; do not swerve back in front of a rival. */
export function passingLane(lane:number,speed:number,target:number,traffic:AITraffic[]){
 const gapAt=(line:number)=>traffic.filter(car=>car.ahead>0&&Math.abs(car.lane-line)<TRAFFIC_LANE_GAP).reduce((gap,car)=>Math.min(gap,car.ahead),Infinity);
 const gap=gapAt(lane),leader=traffic.find(car=>car.ahead===gap&&Math.abs(car.lane-lane)<TRAFFIC_LANE_GAP);
 if(!leader||gap>Math.max(35,speed*1.6)||leader.speed>=target-2)return lane;
 let best=lane,bestGap=gap;
 for(const candidate of [-4,0,4].sort((a,b)=>Math.abs(a-lane)-Math.abs(b-lane))){
  if(Math.abs(candidate-lane)<TRAFFIC_LANE_GAP||!laneClear(lane,candidate,speed,traffic))continue;
  const next=gapAt(candidate);if(next>bestGap+10){best=candidate;bestGap=next;}
 }
 return best;
}

export function advanceAILane(lane:number,target:number,rate:number,dt:number,traffic:AITraffic[],speed:number,maxLane=5.5){
 if(!laneClear(lane,target,speed,traffic))return lane;
 return clamp(lane+clamp(target-lane,-rate*dt,rate*dt),-maxLane,maxLane);
}
