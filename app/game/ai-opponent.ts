import {AIDriver} from './ai-driver.ts';
import {RaceFinish} from './race-finish.ts';
import {TireSet,PitStop,COMPOUNDS} from './race-systems.ts';
import {advanceAILane,passingLane,laneClear,TRAFFIC_LANE_GAP,type AITraffic,type aiSpeedPlan} from './ai-racing.ts';
import {trafficSpeed} from './car-contact.ts';

type Point={x:number;z:number};
type Circuit={getPointAt(t:number):Point;getTangentAt(t:number):Point};
type PitPath={length:number;point(u:number):Point;heading(u:number):number;trackT(u:number):number};
export type AIOpponent={t:number;speed:number;lane:number;targetLane:number;lineCooldown:number;maximumSpeed:number;skill:number;tires:TireSet;pit:PitStop;driver:AIDriver;finish:RaceFinish;pushSpeed?:number;pushBack?:number;recoveryTime?:number;lateralSpeed?:number;parkingDistance?:number;parkingLane?:number};
export type AIPose={x:number;z:number;yaw:number;steer:number;lift:number;braking:boolean;slip:number};
const clamp=(n:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,n));
const wrap=(t:number)=>(t%1+1)%1;

/** Contact momentum survives the next driving decision, including a backwards
 * shove into a stopped car. The driver regains steering gradually afterward.
 */
export function applyAIContact(a:AIOpponent,forward:number,forwardImpulse:number,sideImpulse:number){
 if(Math.abs(forward)<.000001)forward=0;
 a.speed=Math.max(0,forward);a.pushBack=Math.min(0,forward);
 a.pushSpeed=(a.pushSpeed??0)+sideImpulse;
 if(Math.hypot(forwardImpulse,sideImpulse)>.1){
  a.recoveryTime=.7;
  if(a.finish.finishedAt===null){a.targetLane=clamp(a.lane+a.pushSpeed*.4,-5.5,5.5);a.lineCooldown=.7;}
 }
}

/** Shared by the rendered race and simulation tests. Pit service and tyre rules
 * are the same PitStop/TireSet used by the player, with no AI time shortcut.
 */
export function stepAIOpponent(a:AIOpponent,dt:number,laps:number,length:number,curve:Circuit,pitLane:PitPath,plan:ReturnType<typeof aiSpeedPlan>,traffic:AITraffic[]):AIPose{
 const at=wrap(a.t),d=curve.getTangentAt(at),ahead=curve.getTangentAt(wrap(at+.025));
 const turn=Math.atan2(d.z*ahead.x-d.x*ahead.z,d.x*ahead.x+d.z*ahead.z),corner=Math.abs(turn);
 const finished=a.finish.finishedAt!==null;
 if(finished)a.pit.requested=false;
 else if(!a.pit.active){
  const remaining=laps-a.t,lapWear=COMPOUNDS[a.tires.compound].wear*(1.12+.2*a.driver.aggression);
  const due=a.tires.wear>a.driver.pitWear||a.tires.wear+Math.min(1,remaining)*lapWear>.97;
  if(remaining>.25&&(due||a.tires.punctures)){a.pit.requested=true;a.pit.next=remaining>2.6?'hard':remaining>1.2?'medium':'soft';}
 }
 if(!finished)a.pit.enter(at,a.speed);
 if(a.pit.active){
  a.pushSpeed=0;a.pushBack=0;a.recoveryTime=0;a.lateralSpeed=0;
  a.pit.step(dt,pitLane.length,a.tires);const t=pitLane.trackT(a.pit.u),point=pitLane.point(a.pit.u),yaw=pitLane.heading(a.pit.u);
  // Through lane and individual service bays are separated by more than a car width.
  const edge=Math.sin(clamp(Math.min(a.pit.u/.16,(1-a.pit.u)/.16),0,1)*Math.PI/2)**2;
  const boxDistance=Math.abs(a.pit.u-a.pit.servicePoint)*pitLane.length;
  const bay=1-clamp(boxDistance/18,0,1),offset=(3.2-6.4*bay)*edge;
  const x=point.x+Math.cos(yaw)*offset,z=point.z-Math.sin(yaw)*offset;
  a.t=Math.floor(a.t)+t;a.speed=a.pit.speed;
  if(!a.pit.active){const center=curve.getPointAt(t),tan=curve.getTangentAt(t);a.lane=-(x-center.x)*tan.z+(z-center.z)*tan.x;a.targetLane=a.lane;}
  return {x,z,yaw,steer:0,lift:a.pit.phase==='service'?.12:0,braking:true,slip:0};
 }
 const desired=a.tires.punctures?18:Math.min(a.maximumSpeed,plan.at(at)*a.skill)*Math.sqrt(clamp(a.tires.grip,.3,1.08));
 const pressure=traffic.some(car=>car.ahead<0&&car.ahead>-25&&Math.abs(car.lane-a.lane)<3)?1:0;
 const parkingGap=(a.parkingDistance??60)-(a.t-laps)*length;
 const parkingSpeed=Math.min(22,Math.sqrt(2*18*Math.max(0,parkingGap)));
 const driving=finished?{target:Math.abs(a.lane)<7.8?Math.max(8,parkingSpeed):parkingSpeed,slip:0,braking:a.speed>0,laneOffset:0}:a.driver.step({dt,speed:a.speed,desired,corner,turn,wear:a.tires.wear,pressure});
 let gap=Infinity,leaderSpeed=0;
 for(const car of traffic)if(car.ahead>0&&car.ahead<gap&&Math.abs(car.lane-a.lane)<TRAFFIC_LANE_GAP){gap=car.ahead;leaderSpeed=car.speed;}
 a.lineCooldown-=dt;
 if(finished)a.targetLane=a.parkingLane??(a.lane<0?-8:8);
 else if(a.lineCooldown<=0&&(Math.abs(a.lane-a.targetLane)<.15||!laneClear(a.lane,a.targetLane,a.speed,traffic))){a.targetLane=passingLane(a.lane,a.speed,driving.target,traffic);a.lineCooldown=.65;}
 const previousLane=a.lane;
 const recovering=(a.recoveryTime??0)>0;
 a.recoveryTime=Math.max(0,(a.recoveryTime??0)-dt);
 a.pushSpeed=(a.pushSpeed??0)*Math.exp(-dt*3);
 a.pushBack=(a.pushBack??0)*Math.exp(-dt*2);
 if(Math.abs(a.pushSpeed)<.01)a.pushSpeed=0;
 if(Math.abs(a.pushBack)<.01)a.pushBack=0;
 a.lane=clamp(a.lane+a.pushSpeed*dt,-8.3,8.3);
 // Mistakes widen the chosen line temporarily; recovery returns to the committed lane.
 const maxLane=finished?8:7.8;
 if(!recovering)a.lane=advanceAILane(a.lane,clamp(a.targetLane+driving.laneOffset,-maxLane,maxLane),plan.level.laneRate*Math.min(1,Math.max(.2,a.speed/5)),dt,traffic,a.speed,maxLane);
 a.lateralSpeed=(a.lane-previousLane)/dt;
 const acceleration=plan.level.acceleration*(1-.6*Math.min(1,a.speed/plan.level.topSpeed));
 a.speed=trafficSpeed(a.speed,driving.target,gap,leaderSpeed,dt,recovering?acceleration*.3:acceleration,recovering?4:finished?18:plan.level.braking);
 if(finished&&a.speed<.1)a.speed=0;
 a.tires.step(a.speed*dt,driving.slip,driving.braking,a.speed,dt,length);
 a.t+=(a.speed+a.pushBack)/length*dt;
 const p=curve.getPointAt(wrap(a.t)),tan=curve.getTangentAt(wrap(a.t));
 return {x:p.x-tan.z*a.lane,z:p.z+tan.x*a.lane,yaw:Math.atan2(-tan.x,-tan.z)-Math.atan2((a.lane-previousLane)/dt,Math.max(5,a.speed)),steer:clamp(turn*.65,-.4,.4),lift:0,braking:driving.braking,slip:driving.slip};
}
