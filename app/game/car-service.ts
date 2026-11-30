import * as THREE from 'three';
import {COMPOUNDS,type TireSet,type PitStop} from './race-systems.ts';

/** Player and AI use the same visible wheel removal/refit stages. */
export function updateServiceWheels(car:THREE.Group,tires:TireSet,pit:PitStop){
 if(car.userData.compound!==tires.compound){
  car.traverse(object=>{if(object instanceof THREE.Mesh)for(const material of Array.isArray(object.material)?object.material:[object.material])if(material.userData.compoundRing)(material as THREE.MeshStandardMaterial).color.set(COMPOUNDS[tires.compound].color);});
  car.userData.compound=tires.compound;
 }
 for(const wheel of car.children)if(wheel.name.endsWith('-wheel')){
  const servicing=pit.phase==='service',time=pit.service,home=wheel.userData.homeX??(wheel.userData.homeX=wheel.position.x);
  const slide=servicing?(time<1.05?THREE.MathUtils.clamp((time-.65)/.4,0,1):time>2.45?1-THREE.MathUtils.clamp((time-2.45)/.35,0,1):0):0;
  wheel.position.x=home+Math.sign(home)*slide*.55;wheel.visible=!(servicing&&time>1.05&&time<2.45);
 }
}
