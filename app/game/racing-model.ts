import * as THREE from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Batch opponent surfaces without changing their silhouette or moving pivots. */
export function compactRacingModel(root:THREE.Group){
 const groups:THREE.Object3D[]=[];root.traverse(o=>{if(o.children.length)groups.push(o);});
 const oldGeometry=new Set<THREE.BufferGeometry>(),oldMaterial=new Set<THREE.Material>(),oldTexture=new Set<THREE.Texture>();
 for(const group of groups){
  const buckets=new Map<string,THREE.Mesh[]>();
  for(const child of group.children){
   if(!(child instanceof THREE.Mesh)||Array.isArray(child.material))continue;
   child.castShadow=false;
   const material=child.material as THREE.MeshStandardMaterial;
   // Tyres deflate independently; displays and projected branding keep their textures.
   if(['tire-rubber','asset-display','team-sidepod-branding','nose-race-number'].includes(child.name)||!material.isMeshStandardMaterial||material.transparent)continue;
   const key=material.aoMap?.uuid??'unmapped',bucket=buckets.get(key)??[];bucket.push(child);buckets.set(key,bucket);
  }
  for(const meshes of buckets.values()){
   if(meshes.length<2)continue;
   const source=meshes[0].material as THREE.MeshStandardMaterial;
   const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.43,metalness:.15,aoMap:source.aoMap});
   material.name='racing-surface';
   const copies=meshes.map(mesh=>{
    mesh.updateMatrix();const geometry=mesh.geometry.clone().applyMatrix4(mesh.matrix),paint=mesh.material as THREE.MeshStandardMaterial;
    // AO uses a dedicated atlas on carbon; normalize it before combining materials.
    const uv=geometry.getAttribute(paint.aoMap?.channel?'uv'+paint.aoMap.channel:'uv');
    for(const key of Object.keys(geometry.attributes))if(!['position','normal'].includes(key))geometry.deleteAttribute(key);
    const count=geometry.getAttribute('position').count;
    geometry.setAttribute('uv',uv?.clone()??new THREE.Float32BufferAttribute(new Float32Array(count*2),2));
    const colors=new Float32Array(count*3);for(let i=0;i<count;i++){colors[i*3]=paint.color.r;colors[i*3+1]=paint.color.g;colors[i*3+2]=paint.color.b;}
    geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
    if(geometry.index)return geometry;
    geometry.setIndex(Array.from({length:count},(_,i)=>i));return geometry;
   });
   const geometry=mergeGeometries(copies,false);copies.forEach(g=>g.dispose());
   if(!geometry){material.dispose();continue;}
   if(material.aoMap){material.aoMap=material.aoMap.clone();material.aoMap.channel=0;}
   for(const mesh of meshes){mesh.removeFromParent();oldGeometry.add(mesh.geometry);oldMaterial.add(mesh.material as THREE.Material);for(const value of Object.values(mesh.material))if(value instanceof THREE.Texture)oldTexture.add(value);}
   geometry.computeBoundingSphere();const combined=new THREE.Mesh(geometry,material);combined.name='racing-surface';combined.receiveShadow=true;group.add(combined);
  }
 }
 root.traverse(o=>{if(o instanceof THREE.Mesh){o.castShadow=false;oldGeometry.delete(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material]){oldMaterial.delete(m);for(const v of Object.values(m))if(v instanceof THREE.Texture)oldTexture.delete(v);}}});
 oldGeometry.forEach(g=>g.dispose());oldMaterial.forEach(m=>m.dispose());oldTexture.forEach(t=>t.dispose());root.userData.compact=true;
}

/** Distant cars retain the same silhouette in a single draw; no car is culled. */
export function addRacingDistanceLOD(car:THREE.Group){
 car.updateMatrixWorld(true);const inverse=car.matrixWorld.clone().invert(),copies:THREE.BufferGeometry[]=[];
 const near=car.children.filter(o=>o.name!=='contact-shadow');
 for(const part of near)part.traverse(o=>{
  if(!(o instanceof THREE.Mesh)||Array.isArray(o.material)||['team-sidepod-branding','nose-race-number'].includes(o.name))return;
  const material=o.material as THREE.MeshStandardMaterial;if(!material.color)return;
  const geometry=o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse,o.matrixWorld));
  for(const key of Object.keys(geometry.attributes))if(!['position','normal','color'].includes(key))geometry.deleteAttribute(key);
  const count=geometry.getAttribute('position').count;
  if(!geometry.hasAttribute('color')){const colors=new Float32Array(count*3);for(let i=0;i<count;i++){colors[i*3]=material.color.r;colors[i*3+1]=material.color.g;colors[i*3+2]=material.color.b;}geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));}
  if(!geometry.index)geometry.setIndex(Array.from({length:count},(_,i)=>i));copies.push(geometry);
 });
 const geometry=mergeGeometries(copies,false);copies.forEach(g=>g.dispose());if(!geometry)return;
 geometry.computeBoundingSphere();const far=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.48,metalness:.12}));far.name='distant-formula';far.visible=false;car.add(far);car.userData.distanceLOD={near,far,distant:false};
}

export function updateRacingDistanceLOD(car:THREE.Group,distanceSquared:number,detailDistance=55){
 const lod=car.userData.distanceLOD;if(!lod)return;
 const distant=distanceSquared>(lod.distant?detailDistance*.82:detailDistance)**2;if(distant===lod.distant)return;
 lod.distant=distant;lod.far.visible=distant;for(const part of lod.near)part.visible=!distant;
}
