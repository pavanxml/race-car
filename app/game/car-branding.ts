import * as THREE from 'three';
import {DecalGeometry} from 'three/examples/jsm/geometries/DecalGeometry.js';
import type {Car} from './data';

/** Project original team wordmarks onto the painted sidepods and nose. */
export function addCarBranding(root:THREE.Group,car:Car){
 root.updateMatrixWorld(true);
 const panels:THREE.Mesh[]=[];
 root.traverse(o=>{if(o instanceof THREE.Mesh&&!Array.isArray(o.material)&&(o.material.name==='car-paint'||o.material.name.startsWith('paint_secondary')))panels.push(o);});
 const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=192;
 const ctx=canvas.getContext('2d')!;
 ctx.fillStyle='#10151c';ctx.fillRect(0,0,1024,192);ctx.fillStyle='#f5f7f8';ctx.font='800 100px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(car.brand,512,100,940);
 const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;
 const material=new THREE.MeshStandardMaterial({map:texture,roughness:.48,metalness:.04,polygonOffset:true,polygonOffsetFactor:-4,depthWrite:false});material.name='team-wordmark';
 const ray=new THREE.Raycaster();
 for(const side of [-1,1]){
  ray.set(new THREE.Vector3(side*2,.49,.45),new THREE.Vector3(-side,0,0));
  const hit=ray.intersectObjects(panels,false)[0];if(!hit)continue;
  const normal=hit.face!.normal.clone().transformDirection(hit.object.matrixWorld),rotation=new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1),normal));
  const decal=new THREE.Mesh(new DecalGeometry(hit.object as THREE.Mesh,hit.point,rotation,new THREE.Vector3(1.08,.2,.12)),material);decal.name='team-sidepod-branding';root.add(decal);
 }
 const noseCanvas=document.createElement('canvas');noseCanvas.width=256;noseCanvas.height=512;const nc=noseCanvas.getContext('2d')!;
 nc.fillStyle='#f6f7f2';nc.fillRect(0,0,256,512);nc.fillStyle='#131922';nc.textAlign='center';nc.font='900 155px Arial';nc.fillText(String([4,26,7,1,22,9][['vortex','phantom','strada','spectre','comet','inferno'].indexOf(car.id)]),128,235,220);nc.font='800 58px Arial';nc.fillText('APEX',128,330,220);
 const noseTexture=new THREE.CanvasTexture(noseCanvas);noseTexture.colorSpace=THREE.SRGBColorSpace;
 const noseMaterial=material.clone();noseMaterial.map=noseTexture;noseMaterial.name='race-number';
 ray.set(new THREE.Vector3(0,2,-1.45),new THREE.Vector3(0,-1,0));const hit=ray.intersectObjects(panels,false)[0];
 if(hit){const decal=new THREE.Mesh(new DecalGeometry(hit.object as THREE.Mesh,hit.point,new THREE.Euler(-Math.PI/2,0,0),new THREE.Vector3(.22,.48,.15)),noseMaterial);decal.name='nose-race-number';root.add(decal);}else{noseMaterial.dispose();noseTexture.dispose();}
 if(!root.getObjectByName('team-sidepod-branding')){material.dispose();texture.dispose();}
}
