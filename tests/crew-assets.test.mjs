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
   for(const service of [0,.3,.7,1.5,2.7,3.5]){pit.phase='service';pit.service=service;person.pose(2,pit,lane);person.group.updateMatrixWorld(true);let meshes=0;person.group.traverse(o=>{if(o.isMesh&&o.visible){meshes++;assert.ok(o.matrixWorld.elements.every(Number.isFinite));if(o.isSkinnedMesh){o.skeleton.update();assert.ok([...o.skeleton.boneMatrices].every(Number.isFinite));}}});assert.ok(meshes>=4);assert.ok(person.group.position.y>-.5&&person.group.position.y<.6);}
   assert.equal(crewApproach(pit),0,'crew steps back before release');
  }
 }finally{THREE.TextureLoader.prototype.load=original;}
});
