import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import * as THREE from 'three';
import ts from 'typescript';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {PitStop} from '../app/game/race-systems.ts';

test('production crew asset can be cloned and posed without missing joints or invalid geometry',async()=>{
 globalThis.self={URL};globalThis.ProgressEvent=class{constructor(type,properties){Object.assign(this,properties);}};
 const original=THREE.TextureLoader.prototype.load;
 THREE.TextureLoader.prototype.load=function(url,onLoad){const t=new THREE.Texture();queueMicrotask(()=>onLoad?.(t));return t;};
 try{
  const json=JSON.parse(await fs.readFile('public/models/crew/crew.gltf','utf8'));
  for(const image of json.images)assert.ok((await fs.stat('public/models/crew/'+image.uri)).size>100);
  for(const b of json.buffers)b.uri='data:application/octet-stream;base64,'+(await fs.readFile('public/models/crew/'+b.uri)).toString('base64');
  const asset=await new GLTFLoader().parseAsync(JSON.stringify(json),'');
  const source=(await fs.readFile('app/game/crew.ts','utf8')).replace('class Mechanic {','export class Mechanic {');
  const code=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText;
  await fs.mkdir('.sites-runtime',{recursive:true});await fs.writeFile('.sites-runtime/crew-test.mjs',code);
  const {Mechanic,crewApproach}=await import('../.sites-runtime/crew-test.mjs');
  const lane={box:new THREE.Vector3(),yaw:0},pit=new PitStop();
  for(const side of [-1,1])for(const role of [0,1,2]){
   const person=new Mechanic(asset.scene,side,-1.72,role);
   pit.phase='entry';person.pose(1,pit,lane);assert.ok(Math.abs(person.group.position.x)>3,'arrival path stays clear');assert.equal(crewApproach(pit),0);
   let suit;person.model.traverse(mesh=>{if(!suit&&mesh.isSkinnedMesh&&mesh.material.name==='m105_body')suit=mesh;});
   const footBones=new Set(suit.skeleton.bones.flatMap((bone,index)=>/_(Foot|Toe)/.test(bone.name)?[index]:[])),bootVertices=[];
   const indices=suit.geometry.attributes.skinIndex,weights=suit.geometry.attributes.skinWeight;
   for(let i=0;i<indices.count;i++){let weight=0;for(let c=0;c<4;c++)if(footBones.has(indices.getComponent(i,c)))weight+=weights.getComponent(i,c);if(weight>.8)bootVertices.push(i);}
   assert.ok(bootVertices.length>100,'check the real boot skin, not only joint positions');
   for(const service of [0,.3,.7,1.5,2.7,3.5]){
    pit.phase='service';pit.service=service;person.pose(2,pit,lane);person.group.updateMatrixWorld(true);let meshes=0;person.group.traverse(o=>{if(o.isMesh&&o.visible){meshes++;assert.ok(o.matrixWorld.elements.every(Number.isFinite));if(o.isSkinnedMesh){o.skeleton.update();assert.ok([...o.skeleton.boneMatrices].every(Number.isFinite));}}});assert.ok(meshes>=4);
    assert.ok(Math.abs(person.group.position.y-.095)<.001,'ground height never compensates for a broken leg pose');
    for(const foot of ['L','R']){const ankle=person.bones.get(`Bip01_${foot}_Foot`).getWorldPosition(new THREE.Vector3());assert.ok(ankle.y>.19&&ankle.y<.205,'both ankles stay at their grounded height');}
    let sole=Infinity;for(const index of bootVertices){const vertex=new THREE.Vector3().fromBufferAttribute(suit.geometry.attributes.position,index);suit.applyBoneTransform(index,vertex);vertex.applyMatrix4(suit.matrixWorld);sole=Math.min(sole,vertex.y);}assert.ok(sole>.075&&sole<.115,`boot soles contact the apron at service ${service}: ${sole}`);
    if(role===0&&crewApproach(pit)>.99){const knee=person.bones.get('Bip01_R_Calf').getWorldPosition(new THREE.Vector3());assert.ok(knee.y>.16&&knee.y<.23,`wheel-gun mechanic kneels instead of sitting in midair: ${knee.y}`);}
   }
   assert.equal(crewApproach(pit),0,'crew steps back before release');
  }
 }finally{THREE.TextureLoader.prototype.load=original;}
});
