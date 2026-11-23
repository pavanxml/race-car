import type {Input} from './physics';

/** A pedal stays held until every keyboard key or touch holding it is released. */
export class DriveInput {
 readonly state:Input={throttle:false,brake:false,left:false,right:false,drift:false,nitro:false};
 private held=new Map<keyof Input,Set<string>>();
 set(control:keyof Input,source:string,pressed:boolean){
  let sources=this.held.get(control);
  if(!sources){sources=new Set();this.held.set(control,sources);}
  if(pressed)sources.add(source);else sources.delete(source);
  this.state[control]=sources.size>0;
 }
 clear(){this.held.clear();for(const key of Object.keys(this.state) as (keyof Input)[])this.state[key]=false;}
}
