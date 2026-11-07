import fs from 'node:fs/promises';
import path from 'node:path';
import * as THREE from 'three';
import {FBXLoader} from 'three/examples/jsm/loaders/FBXLoader.js';
import {TGALoader} from 'three/examples/jsm/loaders/TGALoader.js';
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js';
import sharp from 'sharp';
const root='.sites-runtime/crew-source',out='public/models/crew';await fs.mkdir(out,{recursive:true});
// Build-time FBX conversion only. Runtime loads a compact glTF with WebP textures.
THREE.TextureLoader.prototype.load=function(url){const t=new THREE.Texture();t.userData.source=url;return t;};
globalThis.window={URL:{createObjectURL:()=>''}};
globalThis.FileReader=class{readAsArrayBuffer(blob){blob.arrayBuffer().then(b=>{this.result=b;this.onloadend?.();});}readAsDataURL(blob){blob.arrayBuffer().then(b=>{this.result='data:application/octet-stream;base64,'+Buffer.from(b).toString('base64');this.onloadend?.();});}};
const manager=new THREE.LoadingManager();manager.addHandler(/\.tga$/i,new THREE.TextureLoader());
const bytes=await fs.readFile(path.join(root,'Construction_Male_06.fbx'));
const model=new FBXLoader(manager).parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
const maps={};let triangles=0;const meshes=[],bones=[];
model.traverse(o=>{if(o.isBone)bones.push({name:o.name,p:o.position.toArray(),r:o.rotation.toArray()});if(o.isMesh){triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;meshes.push({name:o.name,materials:(Array.isArray(o.material)?o.material:[o.material]).map(m=>m.name)});for(const m of Array.isArray(o.material)?o.material:[o.material]){maps[m.name]={color:m.map?.userData.source,normal:m.normalMap?.userData.source};for(const k of ['map','normalMap','specularMap','emissiveMap','alphaMap','bumpMap'])m[k]=null;}for(const attr of Object.keys(o.geometry.attributes))if(!['position','normal','uv','skinIndex','skinWeight'].includes(attr))o.geometry.deleteAttribute(attr);}});
console.log(JSON.stringify({meshes,triangles,textures:Object.keys(maps).length}));
model.traverse(o=>{if(o.isLight)o.visible=false;});
const materialMap=new Map();model.traverse(o=>{if(!o.isMesh)return;const replace=m=>{if(!materialMap.has(m)){materialMap.set(m,new THREE.MeshStandardMaterial({name:m.name,color:0xffffff,roughness:.83,metalness:0}));}return materialMap.get(m);};o.material=Array.isArray(o.material)?o.material.map(replace):replace(o.material);});
const gltf=await new GLTFExporter().parseAsync(model,{binary:false,onlyVisible:true});
gltf.images=[];gltf.textures=[];gltf.samplers=[{magFilter:9729,minFilter:9987,wrapS:10497,wrapT:10497}];
const converted=new Map();
for(const mat of gltf.materials){const src=maps[mat.name];if(!src)continue;for(const kind of ['color','normal']){if(!src[kind])continue;const name=src[kind].split(/[\\/]/).pop();if(!converted.has(name)){const file=await fs.readFile(path.join(root,name));const tga=new TGALoader().parse(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength));const uri=name.replace('.tga','.webp');await sharp(Buffer.from(tga.data),{raw:{width:tga.width,height:tga.height,channels:4}}).resize({width:kind==='color'?1024:512,withoutEnlargement:true}).webp({quality:kind==='normal'?90:88}).toFile(path.join(out,uri));const index=gltf.images.length;gltf.images.push({uri});gltf.textures.push({source:index,sampler:0});converted.set(name,index);}const tex={index:converted.get(name)};if(kind==='color')mat.pbrMetallicRoughness.baseColorTexture=tex;else mat.normalTexture={...tex,scale:.65};}}
for(let i=0;i<gltf.buffers.length;i++){const buffer=gltf.buffers[i];await fs.writeFile(path.join(out,`crew-${i}.bin`),Buffer.from(buffer.uri.split(',')[1],'base64'));buffer.uri=`crew-${i}.bin`;}
gltf.asset.copyright='Microsoft Rocketbox Avatar Library — MIT license. Adapted for APEX Formula.';
await fs.writeFile(path.join(out,'crew.gltf'),JSON.stringify(gltf));
