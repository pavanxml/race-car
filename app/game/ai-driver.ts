type DrivingContext={dt:number;speed:number;desired:number;corner:number;turn:number;wear:number;pressure:number};
export type AIDriving={target:number;slip:number;braking:boolean;laneOffset:number;mistake:'lockup'|'wide'|null};

/** Reproducible individual habits, with bounded errors and a recovery phase. */
export class AIDriver {
 readonly aggression:number;readonly pitWear:number;readonly reaction:number;readonly compound:'soft'|'medium'|'hard';
 private seed:number;private level:number;private phase:number;private elapsed=0;private cooldown:number;private decision=0;private target=0;
 private error:'lockup'|'wide'|null=null;private errorAge=0;private errorDuration=0;private errorSide=1;
 constructor(seed:number,difficulty:number){
  this.seed=seed>>>0||1;this.level=Math.max(0,Math.min(3,difficulty));
  this.aggression=this.random();this.pitWear=.56+this.aggression*.22;this.reaction=.14+this.random()*.16-this.level*.015;
  const compound=this.random();this.compound=compound<.5?'soft':compound<.85?'medium':'hard';
  this.phase=this.random()*Math.PI*2;this.cooldown=12+this.random()*28+this.level*5;
 }
 private random(){this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;return this.seed/4294967296;}
 step(c:DrivingContext):AIDriving{
  this.elapsed+=c.dt;this.cooldown-=c.dt;this.decision-=c.dt;
  if(!this.error&&this.cooldown<=0&&c.corner>.16&&c.speed>18){
   this.error=this.random()<.55?'lockup':'wide';this.errorAge=0;
   this.errorDuration=this.error==='lockup'?.7+this.random()*.7:1.7+this.random()*.9;
   this.errorSide=c.turn?-Math.sign(c.turn):(this.random()<.5?-1:1);
   this.cooldown=24+this.random()*30+this.level*7-c.wear*8-Math.min(1,c.pressure)*4;
  }
  let errorAmount=0;const mistake=this.error;
  if(this.error){this.errorAge+=c.dt;errorAmount=Math.sin(Math.PI*Math.min(1,this.errorAge/this.errorDuration));if(this.errorAge>=this.errorDuration)this.error=null;}
  // Small pace changes are smooth and independent of the player's race position.
  const rhythm=.985+.015*Math.sin(this.elapsed*.23+this.phase);
  if(this.decision<=0){this.target=c.desired*rhythm;this.decision=this.reaction;}
  const target=Math.min(this.target,c.desired*1.025)*(1-errorAmount*(mistake==='lockup'?.28:.17));
  const braking=c.speed>target+1.5;
  const slip=Math.min(7,c.corner*c.speed*.025*(.6+this.aggression)+errorAmount*(mistake==='lockup'?5:3));
  return {target,braking,slip,laneOffset:mistake==='wide'?this.errorSide*errorAmount*(2.5+this.aggression):0,mistake:this.error};
 }
}

export function aiDriverSeed(raceId:string,index:number){let hash=(index+1)*2654435761;for(const c of raceId)hash=Math.imul(hash^c.charCodeAt(0),16777619);return hash>>>0;}
