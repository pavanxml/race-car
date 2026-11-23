import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {clone} from 'three/examples/jsm/utils/SkeletonUtils.js';
import type {PitLane} from './pit-lane';
import type {PitStop} from './race-systems';

const smooth=(x:number)=>{x=THREE.MathUtils.clamp(x,0,1);return x*x*(3-2*x);};
export function crewApproach(pit:PitStop){return pit.phase==='service'?smooth(pit.service/.55)*(1-smooth((pit.service-2.85)/.65)):0;}
class Mechanic {
 group=new THREE.Group();model:THREE.Object3D;bones=new Map<string,THREE.Object3D>();rest=new Map<string,THREE.Quaternion>();hipY=0;
 private feet=new Map<string,{height:number;rotation:THREE.Quaternion}>();
 helmet:THREE.Group;gun:THREE.Group;spare:THREE.Group;private a=new THREE.Vector3();private b=new THREE.Vector3();private c=new THREE.Vector3();private q=new THREE.Quaternion();private parentQ=new THREE.Quaternion();
 constructor(template:THREE.Object3D,public side:number,public wheelZ:number,public role:number){
  this.model=clone(template);this.model.scale.setScalar(.01);this.group.add(this.model);
  this.model.traverse(o=>{if(o.name.startsWith('Bip01')){this.bones.set(o.name,o);this.rest.set(o.name,o.quaternion.clone());}if(o instanceof THREE.Mesh){o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false;const m=o.material as THREE.MeshStandardMaterial;if(m.name.includes('tools')||m.name.includes('helmet'))o.visible=false;}});
  this.hipY=this.bones.get('Bip01')!.position.y;
  const shell=new THREE.MeshPhysicalMaterial({color:role===2?0xeaece6:0xbe2635,roughness:.3,metalness:.18,clearcoat:1});const rubber=new THREE.MeshStandardMaterial({color:0x181b20,roughness:.83});const metal=new THREE.MeshStandardMaterial({color:0x7e8994,roughness:.3,metalness:.8});
  this.helmet=new THREE.Group();const cap=new THREE.Mesh(new THREE.SphereGeometry(.165,24,16,0,Math.PI*2,0,Math.PI*.64),shell);cap.scale.set(1,1.16,1.1);this.helmet.add(cap);
  const chin=new THREE.Mesh(new THREE.TorusGeometry(.133,.034,8,26,Math.PI),shell);chin.rotation.x=Math.PI/2;chin.rotation.z=Math.PI;chin.position.set(0,-.11,.035);this.helmet.add(chin);
  const visor=new THREE.Mesh(new THREE.SphereGeometry(.169,24,12,-Math.PI*.36,Math.PI*.72,Math.PI*.35,Math.PI*.26),new THREE.MeshPhysicalMaterial({color:0x98bdcc,transparent:true,opacity:.35,roughness:.12,metalness:.2,depthWrite:false}));visor.rotation.y=Math.PI;visor.scale.z=1.12;this.helmet.add(visor);this.group.add(this.helmet);
  this.gun=new THREE.Group();const motor=new THREE.Mesh(new THREE.CylinderGeometry(.065,.065,.22,12),metal);motor.rotation.x=Math.PI/2;this.gun.add(motor);const handle=new THREE.Mesh(new THREE.BoxGeometry(.07,.16,.07),rubber);handle.position.y=-.08;this.gun.add(handle);const socket=new THREE.Mesh(new THREE.CylinderGeometry(.026,.026,.12,10),metal);socket.rotation.x=Math.PI/2;socket.position.z=.16;this.gun.add(socket);this.group.add(this.gun);
  this.spare=new THREE.Group();const tire=new THREE.Mesh(new THREE.TorusGeometry(.34,.105,10,28),rubber);tire.scale.z=1.65;const rim=new THREE.Mesh(new THREE.CylinderGeometry(.245,.245,.29,20),metal);rim.rotation.x=Math.PI/2;this.spare.add(tire,rim);this.group.add(this.spare);
  this.group.updateMatrixWorld(true);for(const side of ['L','R']){const foot=this.bones.get(`Bip01_${side}_Foot`)!;this.feet.set(side,{height:foot.getWorldPosition(new THREE.Vector3()).y,rotation:foot.getWorldQuaternion(new THREE.Quaternion())});}
  this.freezePose();
 }
 private freezePose(){this.group.updateMatrixWorld(true);this.group.traverse(o=>{o.matrixAutoUpdate=false;o.matrixWorldAutoUpdate=false;});}
 private aim(name:string,childName:string,target:THREE.Vector3){const bone=this.bones.get(name)!,child=this.bones.get(childName)!;bone.getWorldPosition(this.a);child.getWorldPosition(this.b);this.c.copy(target);this.group.localToWorld(this.c);this.q.setFromUnitVectors(this.b.sub(this.a).normalize(),this.c.sub(this.a).normalize());bone.getWorldQuaternion(this.parentQ);this.q.multiply(this.parentQ);bone.parent!.getWorldQuaternion(this.parentQ).invert();bone.quaternion.copy(this.parentQ.multiply(this.q));bone.updateMatrixWorld(true);}
 private position(bone:string){return this.group.worldToLocal(this.bones.get(bone)!.getWorldPosition(new THREE.Vector3()));}
 private reach(rootName:string,jointName:string,endName:string,target:THREE.Vector3,pole:THREE.Vector3){
  const root=this.position(rootName),joint=this.position(jointName),end=this.position(endName),upper=root.distanceTo(joint),lower=joint.distanceTo(end),direction=target.clone().sub(root);
  const distance=THREE.MathUtils.clamp(direction.length(),Math.abs(upper-lower)+.001,upper+lower-.001);direction.normalize();
  const along=(upper*upper-lower*lower+distance*distance)/(2*distance),height=Math.sqrt(Math.max(0,upper*upper-along*along));
  const bend=pole.clone().sub(root);bend.addScaledVector(direction,-bend.dot(direction)).normalize();
  this.aim(rootName,jointName,root.clone().addScaledVector(direction,along).addScaledVector(bend,height));this.aim(jointName,endName,target);
 }
 pose(time:number,pit:PitStop,lane:PitLane){
  this.group.traverse(o=>{o.matrixAutoUpdate=true;o.matrixWorldAutoUpdate=true;});
  const approach=crewApproach(pit),working=approach;const x=this.side*(this.role===2?3.25-approach*2.9:this.role===1?3.8-approach*1.4:3.3-approach*1.5),z=this.wheelZ+(this.role===1?.82:0);
  const yaw=lane.yaw,point=lane.box;this.group.position.set(point.x+Math.cos(yaw)*x+Math.sin(yaw)*z,.095,point.z-Math.sin(yaw)*x+Math.cos(yaw)*z);this.group.rotation.y=yaw+(this.role===2?(z<0?0:Math.PI):-this.side*Math.PI/2);
  for(const [name,bone] of this.bones)bone.quaternion.copy(this.rest.get(name)!);
  const crouch=working*(this.role===1?.6:.9),hipHeight=THREE.MathUtils.lerp(this.hipY*.01-.01,this.role===0?.44:this.role===1?.58:.48,working);
  this.bones.get('Bip01')!.position.y=hipHeight*100;
  this.group.updateMatrixWorld(true);
  const lean=working*(this.role===1?.5:.6),spine=this.bones.get('Bip01_Spine')!;
  const leanWorld=this.group.getWorldQuaternion(new THREE.Quaternion()).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),lean)).multiply(this.group.getWorldQuaternion(new THREE.Quaternion()).invert()).multiply(spine.getWorldQuaternion(new THREE.Quaternion()));
  spine.quaternion.copy(spine.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(leanWorld));spine.updateMatrixWorld(true);
  for(const [side,sign] of [['L',1],['R',-1]] as const){
   const stride=Math.sin(time*12+sign)*.045*Math.sin(working*Math.PI),footPose=this.feet.get(side)!,kneeling=this.role===0;
   const footZ=THREE.MathUtils.lerp(-.015,kneeling?(side==='L'?.36:-.32):.12,working)+stride,footX=sign*THREE.MathUtils.lerp(.14,kneeling?.15:.20,working);
   const kneePole=new THREE.Vector3(sign*.20,kneeling&&side==='R'?.08:.48,.42);
   this.reach(`Bip01_${side}_Thigh`,`Bip01_${side}_Calf`,`Bip01_${side}_Foot`,new THREE.Vector3(footX,footPose.height,footZ),kneePole);
   const foot=this.bones.get(`Bip01_${side}_Foot`)!;foot.quaternion.copy(foot.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(this.group.getWorldQuaternion(new THREE.Quaternion()).multiply(footPose.rotation)));foot.updateMatrixWorld(true);
   const shoulder=1.4-crouch*.34+Math.sin(time*1.8+this.wheelZ+this.side)*.006;
   const handY=THREE.MathUtils.lerp(shoulder-.51,this.role===1?.62:.43,working),handZ=.18+working*.4;
   this.reach(`Bip01_${side}_UpperArm`,`Bip01_${side}_Forearm`,`Bip01_${side}_Hand`,new THREE.Vector3(sign*.16,handY,handZ),new THREE.Vector3(sign*.34,handY+.12,.2));
  }
  this.bones.get('Bip01_Head')!.getWorldPosition(this.a);this.group.worldToLocal(this.a);this.helmet.position.copy(this.a).add(new THREE.Vector3(0,.105,.01).applyAxisAngle(new THREE.Vector3(1,0,0),lean));this.helmet.rotation.x=lean;this.helmet.rotation.y=(1-working)*Math.sin(time*.7+this.wheelZ)*.08;
  this.bones.get('Bip01_R_Hand')!.getWorldPosition(this.a);this.group.worldToLocal(this.a);this.gun.position.copy(this.a);this.gun.visible=this.role===0;this.gun.rotation.x=working*.15;
  this.spare.visible=this.role===1;this.spare.position.set(.05,.46,.5);this.spare.rotation.y=Math.PI/2;
  // Feet remain on their ground targets; never translate the whole body to repair IK.
  this.freezePose();
 }
}

export class PitCrew {
 ready:Promise<void>;members:Mechanic[]=[];group=new THREE.Group();private disposed=false;private failed=false;private lastPose='';
 constructor(scene:THREE.Scene,private lane:PitLane){scene.add(this.group);this.ready=new GLTFLoader().loadAsync('/models/crew/crew.gltf').then(gltf=>{
  if(this.disposed){const materials=new Set<THREE.Material>();gltf.scene.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);}if(o instanceof THREE.SkinnedMesh)o.skeleton.dispose();});for(const m of materials){for(const value of Object.values(m))if(value instanceof THREE.Texture)value.dispose();m.dispose();}return;}
  for(const side of [-1,1])for(const z of [-1.72,1.73])for(let role=0;role<2;role++){const m=new Mechanic(gltf.scene,side,z,role);this.members.push(m);this.group.add(m.group);}
  for(const z of [-3.45,3.45]){const m=new Mechanic(gltf.scene,z<0?-1:1,z,2);this.members.push(m);this.group.add(m.group);}
 }).catch(error=>{this.failed=true;console.error('Pit crew could not load',error);});}
 dispose(){this.disposed=true;}
 get loaded(){return this.members.length>0;}
 get unavailable(){return this.failed;}
 update(time:number,pit:PitStop,car:THREE.Vector3){this.group.visible=car.distanceToSquared(this.lane.box)<75**2;if(!this.group.visible||!this.loaded)return;const key=pit.phase==='service'?pit.service.toFixed(2):'idle-'+Math.floor(time*8);if(key===this.lastPose)return;this.lastPose=key;for(const m of this.members)m.pose(time,pit,this.lane);}
}
