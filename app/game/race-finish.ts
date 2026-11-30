export type ClassifiedDriver={id:string;progress:number;finishedAt:number|null};

/** Interpolate a line crossing within a physics step; never use array iteration
 * order to decide two cars finishing in the same frame.
 */
export class RaceFinish {
 finishedAt:number|null=null;
 update(previous:number,current:number,laps:number,time:number,dt:number){
  if(this.finishedAt!==null||current<laps||current<=previous)return false;
  const fraction=Math.max(0,Math.min(1,(laps-previous)/(current-previous)));
  this.finishedAt=time-dt+dt*fraction;return true;
 }
}

export function compareRaceOrder(a:ClassifiedDriver,b:ClassifiedDriver){
 if(a.finishedAt!==null&&b.finishedAt!==null)return a.finishedAt-b.finishedAt||a.id.localeCompare(b.id);
 if(a.finishedAt!==null)return -1;if(b.finishedAt!==null)return 1;
 return b.progress-a.progress||a.id.localeCompare(b.id);
}
