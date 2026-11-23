import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as THREE from 'three';
import {HDRLoader} from 'three/examples/jsm/loaders/HDRLoader.js';
import type {Track} from './data';
import {FrameBudget,pixelRatioLimit,type DeviceProfile} from './performance';
export function deviceProfile():DeviceProfile{return {mobile:matchMedia('(pointer: coarse)').matches,memory:(navigator as Navigator & {deviceMemory?:number}).deviceMemory,cores:navigator.hardwareConcurrency};}

/** Each scene owns its GPU textures. Three's image cache shares only decoded source data. */
THREE.Cache.enabled=true;
const pendingTextures=new Set<Promise<void>>();
export function texturesReady(){return Promise.all([...pendingTextures]);}
/** Dense sealed circuit asphalt rather than oversized public-road cracks. */
export function circuitAsphalt(){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=1024;
 const context=canvas.getContext('2d')!,pixels=context.createImageData(1024,1024);let seed=83;
 for(let i=0;i<pixels.data.length;i+=4){seed=seed*16807%2147483647;const grain=seed/2147483647;const v=grain>.97?110:68+grain*24;pixels.data[i]=v;pixels.data[i+1]=v+2;pixels.data[i+2]=v+3;pixels.data[i+3]=255;}
 context.putImageData(pixels,0,0);
 const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.anisotropy=8;return texture;
}
export function surfaceTexture(file:string,repeatX=1,repeatY=1,color=false){
 let complete!:()=>void;const pending=new Promise<void>(resolve=>{complete=resolve;});pendingTextures.add(pending);
 const finish=()=>{pendingTextures.delete(pending);complete();};
 const texture=new THREE.TextureLoader().load(`/materials/${file}`,finish,undefined,finish);
 texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
 texture.repeat.set(repeatX,repeatY);texture.anisotropy=8;
 if(color)texture.colorSpace=THREE.SRGBColorSpace;
 return texture;
}

export function terrainHeight(track:Track,x:number,z:number,distance:number){
 if(track.theme==='neon')return -.12;
 if(track.setting==='coast'&&x<-190)return -1.2;
 const blend=THREE.MathUtils.smoothstep(distance,35,230);
 const relief=track.setting==='park'?.16:track.setting==='city'?.08:track.setting==='forest'?.55:1;
 return Math.max(-.12,(Math.sin(x*.009+Math.cos(z*.007))*35+Math.cos(z*.012)*26+Math.sin(x*.025+z*.017)*12+(track.theme==='canyon'?35:22))*blend*relief)-.12;
}

/** Real outdoor radiance, prefiltered for painted bodywork and wet-road reflections. */
export class OutdoorLight {
 readonly ready:Promise<void>;
 private disposed=false;
 private target?:THREE.WebGLRenderTarget;
 private sky?:THREE.DataTexture;
 constructor(renderer:THREE.WebGLRenderer,scene:THREE.Scene,track:Track,quality:string){
  const night=track.theme==='neon';
  this.ready=new Promise(resolve=>{
  new HDRLoader().load(`/materials/${night?'dusk':quality!=='high'||matchMedia('(pointer: coarse)').matches?'daylight-low':'daylight'}.hdr`,texture=>{
   if(this.disposed){texture.dispose();resolve();return;}
   let pmrem:THREE.PMREMGenerator|undefined;
   try{
   texture.mapping=THREE.EquirectangularReflectionMapping;
   pmrem=new THREE.PMREMGenerator(renderer);
   this.target=pmrem.fromEquirectangular(texture);this.sky=texture;
   scene.environment=this.target.texture;scene.environmentIntensity=night?.65:.45;
   scene.background=texture;scene.backgroundIntensity=night?.16:.9;
   scene.backgroundBlurriness=.025;scene.backgroundRotation.y=night?1.3:2.65;
   scene.environmentRotation.copy(scene.backgroundRotation);
   }catch(error){texture.dispose();console.warn('Using circuit lighting fallback',error);}finally{pmrem?.dispose();resolve();}
  },undefined,()=>{resolve();/* Solid atmospheric sky remains available offline. */});
  });
 }
 dispose(){this.disposed=true;this.target?.dispose();this.sky?.dispose();}
}

/** Recycled tire trails: two instanced stamps per event, with no new allocations per frame. */
export class TireTrails {
 readonly mesh:THREE.InstancedMesh;private index=0;private time=0;private dummy=new THREE.Object3D();
 constructor(scene:THREE.Scene){
  this.mesh=new THREE.InstancedMesh(new THREE.PlaneGeometry(.23,1.15),new THREE.MeshStandardMaterial({color:0x101214,transparent:true,opacity:.35,roughness:1,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}),320);
  this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.mesh.frustumCulled=false;
  const hidden=new THREE.Matrix4().makeScale(0,0,0);for(let i=0;i<320;i++)this.mesh.setMatrixAt(i,hidden);scene.add(this.mesh);
 }
 update(x:number,z:number,yaw:number,speed:number,active:boolean,dt:number){
  this.time+=dt;if(!active||speed<12||this.time<.035)return;this.time=0;
  for(const side of [-1,1]){this.dummy.position.set(x+Math.cos(yaw)*side*1.03+Math.sin(yaw)*1.73,.045,z-Math.sin(yaw)*side*1.03+Math.cos(yaw)*1.73);this.dummy.rotation.set(-Math.PI/2,0,yaw);this.dummy.scale.set(1,Math.max(1,speed*.045),1);this.dummy.updateMatrix();this.mesh.setMatrixAt(this.index++%320,this.dummy.matrix);}
  this.mesh.instanceMatrix.needsUpdate=true;
 }
}

/** Resolution and shadows adapt to measured frame times, including long frames. */
export class AdaptiveResolution {
 private budget:FrameBudget;private device=deviceProfile();
 constructor(private renderer:THREE.WebGLRenderer,private quality:string){this.budget=new FrameBudget(this.limit());renderer.setPixelRatio(this.scale);}
 private limit(){const size=this.renderer.getSize(new THREE.Vector2());return pixelRatioLimit(this.quality,this.device,devicePixelRatio,size.x,size.y);}
 get fps(){return this.budget.fps;}get scale(){return this.budget.scale;}get constrained(){return this.budget.constrained;}
 resize(){const before=this.scale;this.budget.resize(this.limit());if(before!==this.scale)this.renderer.setPixelRatio(this.scale);}
 sample(delta:number){if(document.hidden)return;const before=this.scale;this.budget.sample(delta);if(Math.abs(before-this.scale)>.001)this.renderer.setPixelRatio(this.scale);}
 reset(){this.budget.reset();}
}

/** Contact AO stays grounded even when dynamic shadows are disabled. */
export function contactShadow(){
 const c=document.createElement('canvas');c.width=c.height=128;
 const ctx=c.getContext('2d')!,gradient=ctx.createRadialGradient(64,64,14,64,64,62);
 gradient.addColorStop(0,'rgba(0,0,0,.8)');gradient.addColorStop(.55,'rgba(0,0,0,.35)');gradient.addColorStop(1,'rgba(0,0,0,0)');
 ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);
 const material=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c),transparent:true,depthWrite:false,opacity:.85,polygonOffset:true,polygonOffsetFactor:-2});
 const group=new THREE.Group();group.name='contact-shadow';
 const parts=[[0,0,2.3,5],[-1.03,-1.72,.8,1],[1.03,-1.72,.8,1],[-1.03,1.73,.85,1],[1.03,1.73,.85,1]].map(([x,z,w,h])=>new THREE.PlaneGeometry(w,h).rotateX(-Math.PI/2).translate(x,.025,z));
 const geometry=mergeGeometries(parts,false)!;parts.forEach(part=>part.dispose());
 const shadow=new THREE.Mesh(geometry,material);shadow.renderOrder=1;group.add(shadow);
 return group;
}
