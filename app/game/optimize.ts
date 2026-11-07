import * as THREE from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
/** Call before adding cars/people. Static scenery never needs per-frame transforms. */
export function freezeScenery(scene:THREE.Scene){
 scene.updateMatrixWorld(true);
 scene.traverse(object=>{
  if(object instanceof THREE.Mesh||object instanceof THREE.Group){object.matrixAutoUpdate=false;object.matrixWorldAutoUpdate=false;}
 });
}
/** Spatial cells preserve camera and shadow culling while batching static objects. */
export function batchCircuit(scene:THREE.Scene){
 scene.updateMatrixWorld(true);const buckets=new Map<string,{material:THREE.MeshStandardMaterial;meshes:THREE.Mesh[];cast:boolean;receive:boolean}>(),position=new THREE.Vector3();
 scene.traverse(object=>{
  if(!(object instanceof THREE.Mesh)||object instanceof THREE.InstancedMesh||Array.isArray(object.material)||object.geometry.getAttribute('position').count>8000)return;
  const material=object.material as THREE.MeshStandardMaterial;if(!material.isMeshStandardMaterial||material.map||material.transparent||material.vertexColors)return;
  object.getWorldPosition(position);
  const key=[Math.floor(position.x/100),Math.floor(position.z/100),material.color.getHex(),material.metalness,material.roughness,material.emissive.getHex(),material.emissiveIntensity,material.side,object.castShadow,object.receiveShadow].join(':');
  const bucket=buckets.get(key)??{material,meshes:[],cast:object.castShadow,receive:object.receiveShadow};bucket.meshes.push(object);buckets.set(key,bucket);
 });
 const discardedGeometries=new Set<THREE.BufferGeometry>(),discardedMaterials=new Set<THREE.Material>();
 for(const {material,meshes,cast,receive} of buckets.values()){
  if(meshes.length<3)continue;
  const copies=meshes.map(mesh=>{let geometry=mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);if(geometry.index){const expanded=geometry.toNonIndexed();geometry.dispose();geometry=expanded;}for(const attribute of Object.keys(geometry.attributes))if(!['position','normal','uv'].includes(attribute))geometry.deleteAttribute(attribute);if(!geometry.hasAttribute('uv'))geometry.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(geometry.getAttribute('position').count*2),2));return geometry;});
  const geometry=mergeGeometries(copies,false);copies.forEach(copy=>copy.dispose());if(!geometry)continue;
  for(const mesh of meshes){mesh.parent?.remove(mesh);discardedGeometries.add(mesh.geometry);discardedMaterials.add(mesh.material as THREE.Material);}
  geometry.computeBoundingSphere();const combined=new THREE.Mesh(geometry,material);combined.castShadow=cast;combined.receiveShadow=receive;scene.add(combined);
 }
 scene.traverse(object=>{if(object instanceof THREE.Mesh){discardedGeometries.delete(object.geometry);for(const material of Array.isArray(object.material)?object.material:[object.material])discardedMaterials.delete(material);}});
 discardedGeometries.forEach(geometry=>geometry.dispose());discardedMaterials.forEach(material=>material.dispose());
}
