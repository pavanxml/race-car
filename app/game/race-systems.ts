export type Compound = 'soft' | 'medium' | 'hard';
export const COMPOUNDS = {
 soft: {name:'Soft',letter:'S',color:'#ff5058',grip:1.08,wear:.44},
 medium: {name:'Medium',letter:'M',color:'#ffd956',grip:1,wear:.30},
 hard: {name:'Hard',letter:'H',color:'#eff3f6',grip:.94,wear:.20},
} as const;
export const PIT_ENTRY=.02, PIT_EXIT=.12, PIT_SERVICE=.5, PIT_LIMIT=80/3.6, SERVICE_SECONDS=3.6;
export const pitTrackT=(u:number)=>PIT_ENTRY+(PIT_EXIT-PIT_ENTRY)*Math.max(0,Math.min(1,u));
export function pitOffset(u:number){const ramp=Math.min(1,u/.23,(1-u)/.23);return -22*Math.sin(Math.max(0,ramp)*Math.PI/2)**2;}
export function pitOpening(t:number){return t>.018&&t<.046||t>.094&&t<.124;}
export class TireSet {
 compound:Compound='soft';wear=0;temperature=80;damage=[0,0,0,0];private impactCooldown=0;
 fit(compound:Compound){this.compound=compound;this.wear=0;this.temperature=76;this.damage.fill(0);this.impactCooldown=0;}
 get punctures(){return this.damage.reduce((mask,damage,wheel)=>damage>=1?mask|(1<<wheel):mask,0);}
 impact(wheel:number,severity:number){if(this.impactCooldown>0||wheel<0||wheel>3||severity<=0)return;this.damage[wheel]=Math.min(1,this.damage[wheel]+severity);this.impactCooldown=.6;}
 step(distance:number,slip:number,braking:boolean,speed:number,dt:number,trackLength:number){
  this.impactCooldown=Math.max(0,this.impactCooldown-dt);
  this.wear=Math.min(1,this.wear+Math.max(0,distance)/trackLength*COMPOUNDS[this.compound].wear*(1+Math.min(2,slip*.12)+(braking?.12:0)));
  if(this.wear>=1&&speed>5&&!this.punctures)this.damage[1]=1;
  const target= Math.min(125,55+speed*.62+slip*2+(braking?9:0));
  this.temperature+=(target-this.temperature)*(1-Math.exp(-dt*.065));
 }
 get grip(){return COMPOUNDS[this.compound].grip*(1-this.wear*.38-Math.max(0,this.wear-.7)*.5)*(1-Math.max(0,Math.abs(this.temperature-87)-18)*.003)*(this.punctures?.48:1);}
}
/** Deterministic pit service; simulation time only, so pause cannot skip the stop. */
export class PitStop {
 servicePoint:number;
 constructor(servicePoint=PIT_SERVICE){this.servicePoint=servicePoint;}
 requested=false;next:Compound='medium';phase:'track'|'entry'|'service'|'exit'='track';
 u=0;speed=0;service=0;stops=0;private fitted=false;
 get active(){return this.phase!=='track';}
 request(){if(!this.active)this.requested=!this.requested;}
 enter(t:number,speed:number){if(!this.requested||this.active||t<PIT_ENTRY||t>PIT_ENTRY+.008)return false;this.phase='entry';this.u=0;this.speed=Math.min(PIT_LIMIT,Math.max(4,speed));this.service=0;this.fitted=false;return true;}
 step(dt:number,length:number,tires:TireSet){
  if(!this.active)return;
  if(this.phase==='service'){
   this.speed=0;this.service=Math.min(SERVICE_SECONDS,this.service+dt);
   if(this.service>=2.6&&!this.fitted){tires.fit(this.next);this.fitted=true;}
   if(this.service>=SERVICE_SECONDS){this.phase='exit';this.stops++;}
   return;
  }
  const distanceToBox=Math.max(0,(this.servicePoint-this.u)*length);
  const target=this.phase==='entry'?Math.min(PIT_LIMIT,Math.sqrt(2*12*distanceToBox)):PIT_LIMIT;
  this.speed=Math.max(0,Math.min(target,this.speed+8*dt));
  this.u+=Math.max(.3,this.speed)*dt/length;
  if(this.phase==='entry'&&this.u>=this.servicePoint-.0003){this.u=this.servicePoint;this.speed=0;this.phase='service';}
  if(this.u>=1){this.u=1;this.phase='track';this.requested=false;}
 }
}
