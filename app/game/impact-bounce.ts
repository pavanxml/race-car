/** Short visual suspension hop on hard contact; it never changes tyre health. */
export class ImpactBounce {
 lift=0;private velocity=0;private cooldown=0;
 hit(closingSpeed:number){if(closingSpeed<12||this.cooldown>0)return;this.velocity=Math.min(2,(closingSpeed-8)*.09);this.cooldown=.4;}
 step(dt:number){this.cooldown=Math.max(0,this.cooldown-dt);this.velocity-=18*dt;this.lift=Math.max(0,this.lift+this.velocity*dt);if(this.lift===0)this.velocity=0;}
}
