import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import * as THREE from 'three';
import ts from 'typescript';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';

test('the seated human fits the cockpit, holds the turning wheel, and hides the face onboard',async()=>{
 globalThis.self={URL};globalThis.ProgressEvent=class{constructor(type,properties){Object.assign(this,properties);}};
 const original=THREE.TextureLoader.prototype.load;
 THREE.TextureLoader.prototype.load=function(url,onLoad){const texture=new THREE.Texture();queueMicrotask(()=>onLoad?.(texture));return texture;};
 try{
  const json=JSON.parse(await fs.readFile('public/models/crew/crew.gltf','utf8'));
  for(const buffer of json.buffers)buffer.uri='data:application/octet-stream;base64,'+(await fs.readFile('public/models/crew/'+buffer.uri)).toString('base64');
  const {scene}=await new GLTFLoader().parseAsync(JSON.stringify(json),'');
  const code=ts.transpileModule(await fs.readFile('app/game/driver.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText;
  await fs.mkdir('.sites-runtime',{recursive:true});await fs.writeFile('.sites-runtime/driver-test.mjs',code);
  const {SeatedDriver}=await import('../.sites-runtime/driver-test.mjs');
  const car=new THREE.Group(),helmet=new THREE.Group(),driver=new SeatedDriver(scene,helmet);car.add(driver.group,helmet);car.position.set(70,.025,-150);car.rotation.y=1.2;car.scale.x=.9;
  for(const steer of [-.48,-.35,-.18,0,.18,.35,.48]){
   driver.update(1+steer,steer,false);car.updateMatrixWorld(true);
   assert.ok(helmet.position.y>.9&&helmet.position.y<1.02,'helmet stays beneath the halo');
   for(const [side,sign] of [['L',-1],['R',1]]){
    const position=car.worldToLocal(driver.bones.get(`Bip01_${side}_Hand`).getWorldPosition(new THREE.Vector3()));
    const target=new THREE.Vector3(sign*.19*Math.cos(-steer*3),.77+sign*.19*Math.sin(-steer*3),-.335);
    assert.ok(position.distanceTo(target)<.005,`${side} hand follows steering wheel at ${steer}`);
    const wrist=driver.bones.get(`Bip01_${side}_Hand`),frame=new THREE.Matrix4().copy(car.matrixWorld).invert().multiply(wrist.matrixWorld);
    assert.ok(new THREE.Vector3(1,0,0).transformDirection(frame).distanceTo(new THREE.Vector3(0,0,-1))<.001,`${side} palm extends forward toward the grip`);
    const knuckle=car.worldToLocal(driver.bones.get(`Bip01_${side}_Finger2`).getWorldPosition(new THREE.Vector3())),tip=car.worldToLocal(driver.bones.get(`Bip01_${side}_Finger22`).getWorldPosition(new THREE.Vector3()));
    const inward=new THREE.Vector3(-sign*Math.cos(-steer*3),-sign*Math.sin(-steer*3),0);
    assert.ok(tip.clone().sub(knuckle).dot(inward)>.02,`${side} fingers curl inward around the wheel`);
   }
   let drawCalls=0;driver.model.traverse(mesh=>{if(mesh.isSkinnedMesh){drawCalls++;mesh.skeleton.update();assert.ok([...mesh.skeleton.boneMatrices].every(Number.isFinite));const bounds=new THREE.Box3();for(const index of new Set(mesh.geometry.index.array)){const vertex=new THREE.Vector3().fromBufferAttribute(mesh.geometry.attributes.position,index);mesh.applyBoneTransform(index,vertex);vertex.applyMatrix4(mesh.matrixWorld);car.worldToLocal(vertex);bounds.expandByPoint(vertex);}assert.ok(bounds.min.y>.15&&bounds.max.y<1.15,'the posed person stays inside the cockpit envelope');assert.ok(bounds.max.x-bounds.min.x>.12,'the skinned person retains human scale');}});
   assert.equal(drawCalls,2,'full driver uses only suit and face draw calls');
  }
  const suit=driver.model.getObjectByName('driver-suit'),fullSuit=suit.geometry;
  driver.update(4,0,true);assert.equal(helmet.visible,false);assert.ok(driver.headMeshes.every(mesh=>!mesh.visible));assert.notEqual(suit.geometry,fullSuit,'onboard view removes the open torso and collar');assert.ok(suit.geometry.index.count>1000&&suit.geometry.index.count<fullSuit.index.count*.7,'onboard view retains the actual skinned arms');
  driver.update(4.1,0,false);assert.equal(helmet.visible,true);assert.ok(driver.headMeshes.every(mesh=>mesh.visible));assert.equal(suit.geometry,fullSuit,'external cameras restore the complete human');
  driver.dispose();assert.equal(driver.group.parent,null);
 }finally{THREE.TextureLoader.prototype.load=original;}
});
