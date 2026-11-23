import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {KTX2Loader} from 'three/examples/jsm/loaders/KTX2Loader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type {Car} from './data';

type Detail='full'|'race'|'remote';
let templates:Record<'full'|'race',THREE.Group>|undefined;
let preparation:Promise<void>|undefined;

/** Decode immutable templates once. All decoder files are served locally. */
export function prepareFormulaAssets(renderer:THREE.WebGLRenderer):Promise<void>{
 if(preparation)return preparation;
 const ktx=new KTX2Loader().setTranscoderPath('/decoders/basis/').setWorkerLimit(2).detectSupport(renderer);
 const loader=new GLTFLoader().setKTX2Loader(ktx).setMeshoptDecoder(MeshoptDecoder);
 preparation=Promise.all([
  loader.loadAsync('/models/formula/formula-lod0.glb'),
  loader.loadAsync('/models/formula/formula-lod1.glb'),
 ]).then(([full,race])=>{
  full.scene.updateMatrixWorld(true);race.scene.updateMatrixWorld(true);
  templates={full:full.scene,race:race.scene};
 }).catch(error=>{preparation=undefined;throw error;}).finally(()=>ktx.dispose());
 return preparation;
}

export function formulaAssetsReady():Promise<void>{return preparation??Promise.reject(new Error('Prepare Formula assets with a renderer before awaiting them.'));}

const palettes:Record<string,[number,number]>={
 vortex:[0xeceee9,0x171b20],phantom:[0xeceee9,0x32b9d2],strada:[0x15191e,0xc79c43],
 spectre:[0x15191e,0xe4db48],comet:[0x15191e,0xd8323e],inferno:[0x15191e,0xeceee9],
};
const wheelIndices:Record<string,number>={wheel_FL:0,wheel_RL:1,wheel_FR:2,wheel_RR:3};
const faceMaterials=new Set(['helmet_body','visor_body','suit_body','glove']);
const reverse=new THREE.Matrix4().makeRotationY(Math.PI);

function ancestor(object:THREE.Object3D,test:(name:string)=>boolean):THREE.Object3D|undefined{
 for(let node:THREE.Object3D|null=object;node;node=node.parent)if(test(node.name))return node;
}

/** Quantized glTF positions must become floats before a metre-scale transform. */
function floatingGeometry(source:THREE.BufferGeometry){
 const geometry=new THREE.BufferGeometry();
 for(const [name,attribute] of Object.entries(source.attributes)){
  const values=new Float32Array(attribute.count*attribute.itemSize);
  for(let i=0;i<attribute.count;i++)for(let c=0;c<attribute.itemSize;c++)values[i*attribute.itemSize+c]=attribute.getComponent(i,c);
  geometry.setAttribute(name,new THREE.BufferAttribute(values,attribute.itemSize));
 }
 if(source.index)geometry.setIndex(source.index.clone());
 return geometry;
}

/** Each car owns its geometry/material/texture copies; templates stay immutable. */
export function buildFormulaModel(car:Car,color:string,detail:Detail):THREE.Group|null{
 const source=templates?.[detail==='full'?'full':'race'];if(!source)return null;
 const root=new THREE.Group();root.name='formula-asset';
 root.userData.assetReady=true;root.userData.assetModel='tevy-formula-car-v1';root.userData.formula=true;root.userData.modelId=car.id;root.userData.wheelRadius=.36;
 const materialCopies=new Map<THREE.Material,THREE.Material>(),textureCopies=new Map<THREE.Texture,THREE.Texture>(),geometryCopies=new Map<string,THREE.BufferGeometry>();
 const geometryUses=new Map<THREE.BufferGeometry,number>();
 const [secondary,accent]=palettes[car.id]??palettes.vortex;
 const copyMaterial=(original:THREE.Material)=>{
  let material=materialCopies.get(original);if(material)return material;
  material=original.clone();materialCopies.set(original,material);
  for(const [key,value] of Object.entries(material))if(value instanceof THREE.Texture){let texture=textureCopies.get(value);if(!texture){texture=value.clone();textureCopies.set(value,texture);}(material as any)[key]=texture;}
  const pbr=material as THREE.MeshPhysicalMaterial;
  if(original.name.startsWith('paint_')){
   if(original.name.startsWith('paint_primary')){pbr.name='car-paint';pbr.color.set(color).multiplyScalar(.72);}
   else pbr.color.setHex(original.name.startsWith('paint_secondary')?secondary:accent);
   pbr.roughness=.3;pbr.metalness=.12;pbr.clearcoat=.5;pbr.clearcoatRoughness=.24;
  }
  if(original.name.startsWith('rain_light'))pbr.emissiveIntensity=Math.min(1.5,pbr.emissiveIntensity);
  return material;
 };
 const bakedGeometry=(original:THREE.BufferGeometry,matrix:THREE.Matrix4)=>{
  const key=original.uuid+':'+matrix.elements.map(n=>n.toFixed(9)).join(',');let geometry=geometryCopies.get(key);
  if(!geometry){geometry=floatingGeometry(original).applyMatrix4(matrix);geometry.computeBoundingBox();geometry.computeBoundingSphere();geometryCopies.set(key,geometry);}
  geometryUses.set(geometry,(geometryUses.get(geometry)??0)+1);return geometry;
 };
 const pivots=new Map<THREE.Object3D,THREE.Group>(),wheels=new Map<THREE.Object3D,THREE.Group>();
 for(const nodeName of Object.keys(wheelIndices)){
  const sourceWheel=source.getObjectByName(nodeName);if(!sourceWheel)continue;
  const wheel=new THREE.Group();wheel.name=nodeName.includes('_F')?'front-wheel':'rear-wheel';
  wheel.position.setFromMatrixPosition(sourceWheel.matrixWorld).applyMatrix4(reverse);wheel.userData.tireIndex=wheelIndices[nodeName];wheel.userData.wheelRadius=.36;wheel.userData.homeX=wheel.position.x;
  const spin=new THREE.Group();spin.name='wheel-spin';wheel.add(spin);root.add(wheel);wheels.set(sourceWheel,wheel);
 }
 for(const [sourceName,name] of [['drs_flap','drs-wing'],['steering_wheel','asset-steering']] as const){
  const sourcePivot=source.getObjectByName(sourceName);if(!sourcePivot)continue;
  const pivot=new THREE.Group();pivot.name=name;pivot.position.setFromMatrixPosition(sourcePivot.matrixWorld).applyMatrix4(reverse);
  if(name==='drs-wing'){pivot.userData.closedAngle=0;pivot.userData.openAngle=.3;}
  root.add(pivot);pivots.set(sourcePivot,pivot);
 }
 const buckets=new Map<THREE.Object3D,Map<THREE.Material,THREE.Mesh[]>>();
 const addMesh=(parent:THREE.Object3D,geometry:THREE.BufferGeometry,material:THREE.Material,name:string,merge:boolean)=>{
  const mesh=new THREE.Mesh(geometry,material);mesh.name=name;mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);
  if(merge){let materials=buckets.get(parent);if(!materials){materials=new Map();buckets.set(parent,materials);}const meshes=materials.get(material)??[];meshes.push(mesh);materials.set(material,meshes);}
  return mesh;
 };
 source.traverse(object=>{
  if(!(object instanceof THREE.Mesh)||Array.isArray(object.material))return;
  const original=object.material;
  if(detail==='full'&&faceMaterials.has(original.name))return;
  const whole=new THREE.Matrix4().multiplyMatrices(reverse,object.matrixWorld);
  // The helmet stripe is a separate paint-accent primitive, not a body panel.
  if(detail==='full'&&original.name==='paint_accent_body'){
   object.geometry.computeBoundingBox();const bounds=object.geometry.boundingBox!.clone().applyMatrix4(whole);
   if(bounds.min.y>.8&&bounds.max.x<.16&&bounds.min.x>-.16&&bounds.max.z<-.2)return;
  }
  const sourceWheel=ancestor(object,name=>name in wheelIndices),sourcePivot=ancestor(object,name=>name==='drs_flap'||name==='steering_wheel');
  let destination:THREE.Object3D=root,transform=whole,name=original.name;
  if(sourceWheel){
   const wheel=wheels.get(sourceWheel)!;destination=original.name==='tire'||original.name==='brake_duct'?wheel:wheel.getObjectByName('wheel-spin')!;
   transform=new THREE.Matrix4().makeTranslation(-wheel.position.x,-wheel.position.y,-wheel.position.z).multiply(whole);
   if(original.name==='tire')name='tire-rubber';
  }else if(sourcePivot){
   destination=pivots.get(sourcePivot)!;const position=destination.position;
   transform=new THREE.Matrix4().makeTranslation(-position.x,-position.y,-position.z).multiply(whole);
   if(original.name==='display')name='asset-display';
  }
  const mesh=addMesh(destination,bakedGeometry(object.geometry,transform),copyMaterial(original),name,name!=='tire-rubber'&&name!=='asset-display');
  if(name==='tire-rubber')mesh.userData.deflateAxis='y';
 });
 // Preserve moving pivots while joining compatible static surfaces by material.
 for(const [parent,materials] of buckets)for(const [material,meshes] of materials){
  if(meshes.length<2)continue;
  const compatible=new Map<string,THREE.Mesh[]>();
  for(const mesh of meshes){const signature=Object.keys(mesh.geometry.attributes).sort().map(key=>key+':'+mesh.geometry.getAttribute(key).itemSize).join('|')+':'+Boolean(mesh.geometry.index);const group=compatible.get(signature)??[];group.push(mesh);compatible.set(signature,group);}
  for(const group of compatible.values()){
   if(group.length<2)continue;const geometry=mergeGeometries(group.map(mesh=>mesh.geometry),false);if(!geometry)continue;
   for(const mesh of group){mesh.removeFromParent();const uses=(geometryUses.get(mesh.geometry)??1)-1;geometryUses.set(mesh.geometry,uses);if(uses===0)mesh.geometry.dispose();}
   const merged=new THREE.Mesh(geometry,material);merged.name=material.name;merged.castShadow=true;merged.receiveShadow=true;parent.add(merged);
  }
 }
 root.updateMatrixWorld(true);return root;
}
