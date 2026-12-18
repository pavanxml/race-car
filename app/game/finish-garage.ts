import * as THREE from 'three';

export type FinishBay={x:number;z:number;yaw:number};
export const GARAGE_HEIGHT=.105;
const CAPACITY=20;

// Follow the garage frontage at constant spacing, even on a curved pit straight.
// The order is fixed by the starting grid, independent of local finishing order.
export function finishBays(curve:THREE.CatmullRomCurve3):FinishBay[]{
 const length=curve.getLength(),front:THREE.Vector3[]=[];
 for(let i=0;i<=120;i++){
  const t=.066+(i-60)*.9/length;
  const p=curve.getPointAt(t),d=curve.getTangentAt(t);
  front.push(p.add(new THREE.Vector3(d.z*28.5,0,-d.x*28.5)));
 }
 const edge=new THREE.CatmullRomCurve3(front);
 const width=edge.getLength();
 return Array.from({length:CAPACITY},(_,i)=>{
  const u=.5+(i-(CAPACITY-1)/2)*Math.min(3.45/width,.049);
  const p=edge.getPointAt(u),d=edge.getTangentAt(u);
  return {x:p.x,z:p.z,yaw:Math.atan2(d.z,-d.x)};
 });
}

export function buildFinishGarage(scene:THREE.Scene,bays:FinishBay[]){
 // One instanced batch for the roof, its trim, supports and numbered-grid paint.
 const parts=[
  [0,.083,0,3.55,.04,6.9,0x343e46],
  [0,3.25,0,3.6,.18,7,0x27343f],
  [0,3.17,-3.48,3.53,.22,.07,0xe33d40],
  [0,3.015,-3.45,3.42,.07,.06,0xfff2cb],
  [1.64,1.6,3,.13,3.2,.14,0x828d95],
  [1.64,1.6,-3,.11,3.2,.11,0xb4c0c7],
  [1.64,.11,0,.06,.012,6,0xf6cf62],
  [0,.11,-2.98,2.8,.012,.08,0xf6cf62],
 ];
 const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial({roughness:.8}),bays.length*parts.length);
 const root=new THREE.Matrix4(),local=new THREE.Matrix4();
 let n=0;
 for(const bay of bays){
  root.makeRotationY(bay.yaw).setPosition(bay.x,0,bay.z);
  for(const [x,y,z,w,h,d,color] of parts){
   local.makeScale(w,h,d).setPosition(x,y,z).premultiply(root);
   mesh.setMatrixAt(n,local);
   mesh.setColorAt(n++,new THREE.Color(color));
  }
 }
 mesh.name='Parc ferme';mesh.receiveShadow=true;scene.add(mesh);
}
