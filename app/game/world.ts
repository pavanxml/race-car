import {pitOpening} from './race-systems';
import * as THREE from 'three';
import {enrichCircuit} from './circuit';
import {batchCircuit} from './optimize';
import {surfaceTexture,terrainHeight} from './rendering';
import type {Track} from './data';

function box(w:number,h:number,d:number,m:THREE.Material,x=0,y=0,z=0){const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;return mesh;}
export function ribbon(curve:THREE.CatmullRomCurve3,inner:number,outer:number,y:number,material:THREE.Material,segments=900){
 const vertices:number[]=[],uv:number[]=[],indices:number[]=[],length=curve.getLength();
 for(let i=0;i<=segments;i++){const t=i/segments,p=curve.getPointAt(t),d=curve.getTangentAt(t);for(const off of [inner,outer]){vertices.push(p.x-d.z*off,y,p.z+d.x*off);uv.push((off-inner)/6,t*length/6);}}
 for(let i=0;i<segments;i++){const a=i*2;indices.push(a,a+1,a+2,a+1,a+3,a+2);}
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setIndex(indices);geometry.computeVertexNormals();const mesh=new THREE.Mesh(geometry,material);mesh.receiveShadow=true;return mesh;
}

function canopy(){
 const c=document.createElement('canvas');c.width=c.height=256;const ctx=c.getContext('2d')!;let seed=17;const rand=()=>{seed=seed*16807%2147483647;return seed/2147483647;};
 ctx.strokeStyle='#4e4935';ctx.lineWidth=8;ctx.beginPath();ctx.moveTo(128,250);ctx.bezierCurveTo(116,207,138,141,117,72);ctx.stroke();
 const clusters=[[108,67,45],[159,80,48],[61,126,37],[115,118,61],[188,121,40],[154,171,44],[87,171,40]];
 for(let i=0;i<1600;i++){const cluster=clusters[i%clusters.length],a=rand()*Math.PI*2,r=Math.sqrt(rand()),x=cluster[0]+Math.cos(a)*r*cluster[2],y=cluster[1]+Math.sin(a)*r*cluster[2]*.8;const value=22+Math.floor(rand()*37)+(1-y/256)*20;ctx.fillStyle=`rgb(${value*.82},${value+15},${value*.55})`;ctx.beginPath();ctx.ellipse(x,y,2+rand()*7,1.5+rand()*4,rand()*3,0,Math.PI*2);ctx.fill();}
 const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;return texture;
}

function cityWindows(){const c=document.createElement('canvas');c.width=128;c.height=256;const ctx=c.getContext('2d')!;ctx.fillStyle='#111a25';ctx.fillRect(0,0,128,256);for(let y=0;y<32;y++)for(let x=0;x<12;x++){ctx.fillStyle=(x*19+y*37)%7<3?'#b2b7ab':(x+y)%4?'#263643':'#65797d';ctx.fillRect(x*10+4,y*8+3,5,4);}const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;tex.wrapS=tex.wrapT=THREE.RepeatWrapping;return tex;}

export function trackWorld(scene:THREE.Scene,track:Track,curve:THREE.CatmullRomCurve3,quality:string){
 const night=track.theme==='neon',desert=track.theme==='canyon',sky=night?0x162035:desert?0xd1b393:0xb7c8ce;
 scene.background=new THREE.Color(sky);scene.fog=new THREE.Fog(sky,night?150:260,night?1000:1700);
 scene.add(new THREE.HemisphereLight(night?0x9db8e0:0xdce9ff,desert?0xa08869:0x59614c,night?.55:.65));
 const sun=new THREE.DirectionalLight(night?0xd9e6ff:0xffe1b5,night?1.6:2.0);sun.position.set(-120,160,-100);sun.castShadow=quality!=='low';
 sun.shadow.mapSize.set(quality==='high'?2048:1024,quality==='high'?2048:1024);
 Object.assign(sun.shadow.camera,{left:-52,right:52,top:52,bottom:-52,near:20,far:420});sun.shadow.bias=-.00015;sun.shadow.normalBias=.035;sun.shadow.radius=2;scene.add(sun,sun.target);
 const ground=new THREE.Mesh(new THREE.PlaneGeometry(5000,5000),new THREE.MeshStandardMaterial({map:night?surfaceTexture('asphalt-color.webp',650,650,true):null,color:night?0x414951:desert?0xab9676:0x65735b,roughness:1}));ground.rotation.x=-Math.PI/2;ground.position.y=-1.4;ground.receiveShadow=true;scene.add(ground);
 const road=new THREE.MeshStandardMaterial({map:surfaceTexture('asphalt-color.webp',1,1,true),normalMap:quality==='low'?null:surfaceTexture('asphalt-normal.webp'),normalScale:new THREE.Vector2(.42,.42),roughnessMap:surfaceTexture('asphalt-rough.webp'),roughness:night?.42:.92,color:night?0xaab6c5:0x9a9c9e,metalness:night?.16:.02,side:THREE.DoubleSide});scene.add(ribbon(curve,-9,9,.015,road));
 // Rubber deposits follow the racing surface, without road-style centre markings.
 const c=document.createElement('canvas');c.width=256;c.height=512;const ctx=c.getContext('2d')!;const grad=ctx.createLinearGradient(0,0,256,0);grad.addColorStop(0,'#0000');grad.addColorStop(.35,'#0003');grad.addColorStop(.65,'#0004');grad.addColorStop(1,'#0000');ctx.fillStyle=grad;ctx.fillRect(0,0,256,512);for(let i=0;i<200;i++){ctx.fillStyle=`rgba(0,0,0,${(i%5+1)*.025})`;ctx.fillRect((i*53)%256,(i*79)%512,1+(i%3),15+(i%61));}
 const rubber=new THREE.CanvasTexture(c);rubber.wrapS=rubber.wrapT=THREE.RepeatWrapping;rubber.repeat.set(1.3,.12);scene.add(ribbon(curve,-3.2,3.2,.025,new THREE.MeshStandardMaterial({map:rubber,transparent:true,depthWrite:false,roughness:.92,side:THREE.DoubleSide})));
 const edge=new THREE.MeshStandardMaterial({color:0xe4e2da,roughness:.9,side:THREE.DoubleSide});scene.add(ribbon(curve,-8.9,-8.72,.04,edge),ribbon(curve,8.72,8.9,.04,edge));
 const curbCanvas=document.createElement('canvas');curbCanvas.width=64;curbCanvas.height=128;const cc=curbCanvas.getContext('2d')!;cc.fillStyle='#b72e31';cc.fillRect(0,0,64,64);cc.fillStyle='#d6d3cb';cc.fillRect(0,64,64,64);for(let i=0;i<8;i++){cc.fillStyle='#00000012';cc.fillRect(i*8,0,2,128);}const curbTex=new THREE.CanvasTexture(curbCanvas);curbTex.colorSpace=THREE.SRGBColorSpace;curbTex.wrapS=curbTex.wrapT=THREE.RepeatWrapping;curbTex.repeat.set(6,2);const curbmat=new THREE.MeshStandardMaterial({map:curbTex,bumpMap:curbTex,bumpScale:.015,side:THREE.DoubleSide,roughness:.86});scene.add(ribbon(curve,-9.8,-9,.055,curbmat),ribbon(curve,9,9.8,.055,curbmat));
 const runoff=new THREE.MeshStandardMaterial({color:desert?0xaf9b77:night?0x1d6572:0x487c70,roughness:.95,side:THREE.DoubleSide});scene.add(ribbon(curve,-10.7,-9.8,.013,runoff),ribbon(curve,9.8,10.7,.013,runoff));
 // Staggered grid slots, timing line and pit-lane separation.
 for(let i=0;i<20;i++){const t=(1-.0035*(i+1))%1,p=curve.getPointAt(t),d=curve.getTangentAt(t),slot=new THREE.Group();slot.position.set(p.x-d.z*(i%2?3:-3),.04,p.z+d.x*(i%2?3:-3));slot.rotation.y=Math.atan2(d.x,d.z);for(const x of [-1.25,1.25]){const mark=box(.085,.012,1.8,edge,x,0,0);mark.castShadow=false;slot.add(mark);}const mark=box(2.5,.012,.085,edge,0,0,-.9);mark.castShadow=false;slot.add(mark);scene.add(slot);}
 const steel=new THREE.MeshStandardMaterial({color:0xa0a7ab,metalness:.7,roughness:.45}),dummy=new THREE.Object3D(),railCount=720;
 const rails=new THREE.InstancedMesh(new THREE.BoxGeometry(.15,.18,curve.getLength()/360+.12),steel,railCount*2);let ri=0;
 for(let i=0;i<360;i++){const p=curve.getPointAt(i/360),d=curve.getTangentAt(i/360);for(const side of [-1,1])for(const y of [.38,.72]){if(side===-1&&pitOpening(i/360))continue;dummy.position.set(p.x-d.z*side*10.9,y,p.z+d.x*side*10.9);dummy.rotation.set(0,Math.atan2(d.x,d.z),0);dummy.updateMatrix();rails.setMatrixAt(ri++,dummy.matrix);}}rails.count=ri;rails.receiveShadow=true;scene.add(rails);
 let seed=1923;const rand=()=>{seed=seed*16807%2147483647;return seed/2147483647;};const samples=curve.getSpacedPoints(250);const nearest=(x:number,z:number)=>Math.sqrt(Math.min(...samples.map(p=>(p.x-x)**2+(p.z-z)**2)));
 if(night){
  const windows=cityWindows(),buildingMat=new THREE.MeshStandardMaterial({color:0x62748c,map:windows,emissiveMap:windows,emissive:0xd7e4ff,emissiveIntensity:.45,metalness:.65,roughness:.35});
  const buildings=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),buildingMat,110);
  for(let i=0;i<110;i++){let x,z;do{x=rand()*1200-400;z=rand()*1200-700;}while(nearest(x,z)<60);const h=18+rand()*100,w=12+rand()*24;dummy.position.set(x,h/2-.1,z);dummy.scale.set(w,h,w);dummy.rotation.set(0,0,0);dummy.updateMatrix();buildings.setMatrixAt(i,dummy.matrix);buildings.setColorAt(i,new THREE.Color().setHSL(.6,.1,.5+rand()*.35));}buildings.castShadow=true;scene.add(buildings);
 }else{
  // Alpha-tested, crossed foliage cards keep leafy silhouettes cheap on mobile.
  const treeCount=desert?45:220,foliageMat=new THREE.MeshStandardMaterial({map:canopy(),alphaTest:.45,side:THREE.DoubleSide,roughness:1,color:desert?0xb3a875:0xb2bd9a});
  const trunks=new THREE.InstancedMesh(new THREE.CylinderGeometry(.22,.40,1,7),new THREE.MeshStandardMaterial({color:0x655c4c,roughness:1}),treeCount);
  const foliage=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),foliageMat,treeCount*2);
  for(let i=0;i<treeCount;i++){let x,z,distance;do{x=rand()*1150-150;z=rand()*1100-650;distance=nearest(x,z);}while(distance<45);const base=terrainHeight(track,x,z,distance),h=desert?3+rand()*2:6+rand()*5;
   dummy.position.set(x,base+h*.25,z);dummy.scale.set(1,h*.5,1);dummy.rotation.set(0,0,0);dummy.updateMatrix();trunks.setMatrixAt(i,dummy.matrix);
   for(let j=0;j<2;j++){dummy.position.y=base+h*.65;dummy.scale.set(h*.9,h*.85,1);dummy.rotation.y=j*Math.PI/2+i;dummy.updateMatrix();foliage.setMatrixAt(i*2+j,dummy.matrix);}}
  foliage.castShadow=quality==='high';scene.add(trunks,foliage);
  if(track.setting==='coast'){const water=new THREE.Mesh(new THREE.PlaneGeometry(2200,3500),new THREE.MeshPhysicalMaterial({color:0x2a6473,normalMap:surfaceTexture('asphalt-normal.webp',160,220),normalScale:new THREE.Vector2(.08,.08),metalness:.65,roughness:.22,clearcoat:1}));water.rotation.x=-Math.PI/2;water.position.set(-1290,-.3,0);scene.add(water);scene.userData.water=water;}
  else if(desert){const tower=new THREE.Group(),p=curve.getPointAt(.18);tower.position.set(p.x+115,terrainHeight(track,p.x+115,p.z,nearest(p.x+115,p.z)),p.z);const glass=new THREE.MeshStandardMaterial({color:0x35454d,metalness:.85,roughness:.22});for(let i=0;i<8;i++){const level=new THREE.Mesh(new THREE.CylinderGeometry(14-i*.65,14.8-i*.65,4.3,48),glass);level.position.y=3+i*5;tower.add(level);const rim=new THREE.Mesh(new THREE.CylinderGeometry(15.2-i*.65,15.2-i*.65,.35,48),edge);rim.position.y=5.2+i*5;tower.add(rim);}scene.add(tower);}
 }
 const start=curve.getPointAt(0),tangent=curve.getTangentAt(0),gate=new THREE.Group(),dark=new THREE.MeshStandardMaterial({color:0x22272d,roughness:.55,metalness:.35});gate.position.copy(start);gate.rotation.y=Math.atan2(-tangent.x,-tangent.z);gate.add(box(.4,6,.4,steel,-10.6,3,0),box(.4,6,.4,steel,10.6,3,0),box(21.6,1.2,.45,dark,0,6,0));
 const bannerCanvas=document.createElement('canvas');bannerCanvas.width=1024;bannerCanvas.height=128;const bc=bannerCanvas.getContext('2d')!;bc.fillStyle='#171b20';bc.fillRect(0,0,1024,128);bc.fillStyle='#ef4135';bc.fillRect(0,0,18,128);bc.fillStyle='#f3f3f3';bc.font='700 68px Arial';bc.textAlign='center';bc.fillText('A P E X   /   F O R M U L A',512,88);const bannerTexture=new THREE.CanvasTexture(bannerCanvas);bannerTexture.colorSpace=THREE.SRGBColorSpace;const banner=new THREE.Mesh(new THREE.PlaneGeometry(20.5,1.12),new THREE.MeshBasicMaterial({map:bannerTexture,side:THREE.DoubleSide}));banner.position.set(0,6,-.24);gate.add(banner);
 for(let x=-9;x<9;x++)for(let z=0;z<2;z++){const tile=box(1,.012,1,new THREE.MeshStandardMaterial({color:(x+z)%2?0xe3e1d8:0x24272b}),x+.5,.04,z-.5);tile.castShadow=false;gate.add(tile);}scene.add(gate);
 enrichCircuit(scene,track,curve,quality);batchCircuit(scene);return sun;
}
