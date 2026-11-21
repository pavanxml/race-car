import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {clone} from 'three/examples/jsm/utils/SkeletonUtils.js';

// Microsoft Rocketbox human, already distributed with this game's MIT asset credits.
let template:Promise<THREE.Group>|undefined;
function driverTemplate(){return template??=new GLTFLoader().loadAsync('/models/crew/crew.gltf').then(gltf=>gltf.scene).catch(error=>{template=undefined;throw error;});}

/** A real skinned human seated inside the monocoque, with two-bone arm/leg IK. */
export class SeatedDriver {
 readonly group=new THREE.Group();
 readonly model:THREE.Object3D;
 readonly bones=new Map<string,THREE.Object3D>();
 readonly headMeshes:THREE.SkinnedMesh[]=[];
 private bodyViews:{mesh:THREE.SkinnedMesh;full:THREE.BufferGeometry;onboard:THREE.BufferGeometry}[]=[];
 private rest=new Map<string,THREE.Quaternion>();
 private hipY=0;private lastTime=-Infinity;private lastSteer=Infinity;
 private geometries=new Set<THREE.BufferGeometry>();
 private materials=new Set<THREE.Material>();
 private textures=new Set<THREE.Texture>();
 private skeletons=new Set<THREE.Skeleton>();
 constructor(source:THREE.Object3D,private helmet:THREE.Object3D){
  this.group.name='seated-driver';this.model=clone(source);this.model.scale.setScalar(.0085);this.model.rotation.y=Math.PI;this.model.position.z=-.05;this.group.add(this.model);
  const buckets=new Map<THREE.Material,THREE.SkinnedMesh[]>();
  this.model.traverse(object=>{
   if(object.name.startsWith('Bip01')){this.bones.set(object.name,object);this.rest.set(object.name,object.quaternion.clone());}
   if(object instanceof THREE.SkinnedMesh){
    const material=object.material as THREE.MeshStandardMaterial;
    if(material.name==='m105_body'||material.name==='m105_head'){
     const bucket=buckets.get(material)??[];bucket.push(object);buckets.set(material,bucket);
    }
   }
  });
  this.hipY=this.bones.get('Bip01')!.position.y;
  // The source has a dozen mesh sections. Two shared-skeleton draws are enough.
  const oldMeshes:THREE.SkinnedMesh[]=[];this.model.traverse(o=>{if(o instanceof THREE.SkinnedMesh)oldMeshes.push(o);});
  for(const [sourceMaterial,meshes] of buckets){
   const first=meshes[0],geometry=first.geometry.clone();
   geometry.setIndex(meshes.flatMap(mesh=>Array.from(mesh.geometry.index!.array)));
   const material=(sourceMaterial as THREE.MeshStandardMaterial).clone();material.roughness=material.name==='m105_head'?.76:.91;material.metalness=0;
   for(const key of ['map','normalMap','roughnessMap'] as const){const original=material[key];if(original){material[key]=original.clone();this.textures.add(material[key]!);}}
   const skeleton=new THREE.Skeleton(first.skeleton.bones,first.skeleton.boneInverses.map(matrix=>matrix.clone()));
   const body=new THREE.SkinnedMesh(geometry,material);body.name=material.name==='m105_head'?'driver-face':'driver-suit';body.position.copy(first.position);body.quaternion.copy(first.quaternion);body.scale.copy(first.scale);body.bind(skeleton,first.bindMatrix);body.castShadow=true;body.receiveShadow=true;body.frustumCulled=false;
   first.parent!.add(body);if(material.name==='m105_head')this.headMeshes.push(body);
   if(material.name==='m105_body'){
    // An eye camera must not see the inside of its own neck and shoulders.
    // Retain the actual animated arm skin onboard; restore the complete suit outside.
    const armBones=new Set(skeleton.bones.flatMap((bone,index)=>/^Bip01_[LR]_(UpperArm|Forearm|Hand|Finger)/.test(bone.name)?[index]:[]));
    const skinIndex=geometry.getAttribute('skinIndex'),skinWeight=geometry.getAttribute('skinWeight');
    const armVertex=(index:number)=>{let weight=0;for(let c=0;c<4;c++)if(armBones.has(skinIndex.getComponent(index,c)))weight+=skinWeight.getComponent(index,c);return weight>.55;};
    const onboard=geometry.clone(),indices=geometry.index!.array,arms:number[]=[];
    for(let i=0;i<indices.length;i+=3)if(armVertex(indices[i])&&armVertex(indices[i+1])&&armVertex(indices[i+2]))arms.push(indices[i],indices[i+1],indices[i+2]);
    onboard.setIndex(arms);this.bodyViews.push({mesh:body,full:geometry,onboard});this.geometries.add(onboard);
   }
   this.geometries.add(geometry);this.materials.add(material);this.skeletons.add(skeleton);
  }
  for(const mesh of oldMeshes){mesh.removeFromParent();mesh.skeleton.dispose();}
  this.pose(0,0);
 }
 private localPosition(object:THREE.Object3D){return this.group.worldToLocal(object.getWorldPosition(new THREE.Vector3()));}
 private localRotation(object:THREE.Object3D){
  // Remove the complete car matrix before extracting rotation: the car may be
  // narrower on X, and world quaternions cannot undo that nonuniform scale.
  const matrix=new THREE.Matrix4().copy(this.group.matrixWorld).invert().multiply(object.matrixWorld);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(matrix));
 }
 private orient(object:THREE.Object3D,rotation:THREE.Quaternion){object.quaternion.copy(this.localRotation(object.parent!).invert().multiply(rotation));object.updateMatrixWorld(true);}
 private aim(name:string,childName:string,target:THREE.Vector3){
  const bone=this.bones.get(name)!,child=this.bones.get(childName)!,start=this.localPosition(bone),end=this.localPosition(child);
  const turn=new THREE.Quaternion().setFromUnitVectors(end.sub(start).normalize(),target.clone().sub(start).normalize());
  this.orient(bone,turn.multiply(this.localRotation(bone)));
 }
 private reach(rootName:string,jointName:string,endName:string,target:THREE.Vector3,pole:THREE.Vector3){
  const root=this.localPosition(this.bones.get(rootName)!),joint=this.localPosition(this.bones.get(jointName)!),end=this.localPosition(this.bones.get(endName)!);
  const upper=root.distanceTo(joint),lower=joint.distanceTo(end),direction=target.clone().sub(root),distance=THREE.MathUtils.clamp(direction.length(),Math.abs(upper-lower)+.001,upper+lower-.001);direction.normalize();
  const along=(upper*upper-lower*lower+distance*distance)/(2*distance),height=Math.sqrt(Math.max(0,upper*upper-along*along));
  const bend=pole.clone().sub(root);bend.addScaledVector(direction,-bend.dot(direction)).normalize();
  const elbow=root.clone().addScaledVector(direction,along).addScaledVector(bend,height);
  this.aim(rootName,jointName,elbow);this.aim(jointName,endName,target);
 }
 private pose(time:number,steer:number){
  for(const [name,bone] of this.bones)bone.quaternion.copy(this.rest.get(name)!);
  this.bones.get('Bip01')!.position.y=this.hipY-57+Math.sin(time*1.8)*.18;
  this.group.updateWorldMatrix(true,false);this.group.updateMatrixWorld(true);
  const wheelAngle=-steer*3;
  for(const [side,sign] of [['L',-1],['R',1]] as const){
   this.reach(`Bip01_${side}_Thigh`,`Bip01_${side}_Calf`,`Bip01_${side}_Foot`,new THREE.Vector3(sign*.105,.27,-.62),new THREE.Vector3(sign*.13,.49,-.28));
   // Wrist is behind the grip: the palm and fingers extend forward around it.
   const hand=new THREE.Vector3(sign*.19*Math.cos(wheelAngle),.77+sign*.19*Math.sin(wheelAngle),-.335);
   this.reach(`Bip01_${side}_UpperArm`,`Bip01_${side}_Forearm`,`Bip01_${side}_Hand`,hand,new THREE.Vector3(sign*.27,.59,-.19));
   const wrist=this.bones.get(`Bip01_${side}_Hand`)!,forearm=this.bones.get(`Bip01_${side}_Forearm`)!;
   const forward=new THREE.Vector3(0,0,-1),across=new THREE.Vector3(0,sign,0),palm=across.clone().cross(forward);
   const grip=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),wheelAngle).multiply(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(forward,palm,across)));
   // Spread wrist rotation through the forearm so the sleeve does not corkscrew.
   const reference=grip.clone().multiply(this.rest.get(wrist.name)!.clone().invert()),axis=hand.clone().sub(this.localPosition(forearm)).normalize();
   const up=new THREE.Vector3(0,1,0).applyQuaternion(reference);up.addScaledVector(axis,-up.dot(axis)).normalize();const sideAxis=axis.clone().cross(up).normalize();up.copy(sideAxis).cross(axis);
   this.orient(forearm,new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(axis,up,sideAxis)));this.orient(wrist,grip);
   // Both hands use positive local-Z flexion; the source mirrors the hand frame.
   for(let finger=1;finger<=4;finger++)for(const [joint,curl] of [['',.45],['1',.9],['2',.7]] as const)this.bones.get(`Bip01_${side}_Finger${finger}${joint}`)?.rotateZ(curl);
   this.bones.get(`Bip01_${side}_Finger0`)?.rotateZ(.12);this.bones.get(`Bip01_${side}_Finger01`)?.rotateZ(.35);this.bones.get(`Bip01_${side}_Finger02`)?.rotateZ(.35);
  }
  const head=this.bones.get('Bip01_Head')!,turn=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),steer*.9);
  this.orient(head,turn.multiply(this.localRotation(head)));
  this.group.updateWorldMatrix(true,false);this.group.updateMatrixWorld(true);
  this.helmet.position.copy(this.localPosition(head)).add(new THREE.Vector3(0,.085,0));this.helmet.rotation.y=steer*.9;
  for(const skeleton of this.skeletons)skeleton.update();
 }
 update(time:number,steer:number,cockpit:boolean){
  this.headMeshes.forEach(mesh=>{mesh.visible=!cockpit;});this.helmet.visible=!cockpit;
  this.bodyViews.forEach(({mesh,full,onboard})=>{mesh.geometry=cockpit?onboard:full;});
  if(time-this.lastTime<1/30&&Math.abs(steer-this.lastSteer)<.002&&time>=this.lastTime)return;
  this.lastTime=time;this.lastSteer=steer;this.pose(time,steer);
 }
 dispose(){this.group.removeFromParent();this.skeletons.forEach(x=>x.dispose());this.geometries.forEach(x=>x.dispose());this.materials.forEach(x=>x.dispose());this.textures.forEach(x=>x.dispose());}
}

export class RaceDriver {
 readonly ready:Promise<void>;private disposed=false;private character?:SeatedDriver;
 constructor(private car:THREE.Group,private helmet:THREE.Object3D){
  this.ready=driverTemplate().then(source=>{
   if(this.disposed)return;
   this.character=new SeatedDriver(source,helmet);car.add(this.character.group);
   car.traverse(object=>{if(object.name.startsWith('fallback-driver-'))object.visible=false;});
  }).catch(()=>{/* Keep the lightweight driver if the optional character asset is unavailable. */});
 }
 update(time:number,steer:number,cockpit:boolean){this.character?.update(time,steer,cockpit);}
 dispose(){this.disposed=true;this.character?.dispose();this.character=undefined;}
}
