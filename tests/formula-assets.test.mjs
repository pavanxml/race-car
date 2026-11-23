import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import * as THREE from 'three';
import ts from 'typescript';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {KTX2Loader} from 'three/examples/jsm/loaders/KTX2Loader.js';

test('licensed Formula assets retain real scale, independent moving parts and owned resources',async()=>{
 globalThis.self={URL};globalThis.ProgressEvent=class{constructor(type,properties){Object.assign(this,properties);}};
 const load=GLTFLoader.prototype.loadAsync,support=KTX2Loader.prototype.detectSupport,textureLoad=KTX2Loader.prototype.load;
 KTX2Loader.prototype.detectSupport=function(){return this;};
 KTX2Loader.prototype.load=function(url,onLoad){const texture=new THREE.CompressedTexture([],4,4,THREE.RGBAFormat);queueMicrotask(()=>onLoad(texture));return texture;};
 GLTFLoader.prototype.loadAsync=async function(url){const bytes=await fs.readFile('public'+url);return this.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');};
 try{
  const code=ts.transpileModule(await fs.readFile('app/game/formula-model.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText;
  await fs.mkdir('.sites-runtime',{recursive:true});await fs.writeFile('.sites-runtime/formula-test.mjs',code);
  const {prepareFormulaAssets,formulaAssetsReady,buildFormulaModel}=await import('../.sites-runtime/formula-test.mjs');
  assert.equal(buildFormulaModel({id:'vortex'},'#d91c30','full'),null);
  const ready=prepareFormulaAssets({});assert.equal(formulaAssetsReady(),ready);assert.equal(prepareFormulaAssets({}),ready);await ready;
  const car=buildFormulaModel({id:'vortex'},'#d91c30','full'),other=buildFormulaModel({id:'phantom'},'#314e7a','full'),race=buildFormulaModel({id:'vortex'},'#d91c30','race');
  assert.ok(car.userData.assetReady&&race.userData.assetReady);
  const bounds=new THREE.Box3().setFromObject(car),size=bounds.getSize(new THREE.Vector3());
  assert.ok(size.x>2&&size.x<2.03&&size.z>5.49&&size.z<5.52,'dequantizing preserves the original full-size body');
  const opponent=buildFormulaModel({id:'inferno'},'#f07819','remote'),opponentSize=new THREE.Box3().setFromObject(opponent).getSize(new THREE.Vector3());
  assert.ok(opponentSize.distanceTo(size)<.02,'online opponents use the same full-size high-detail body as the local car');
  assert.ok(opponent.getObjectByName('asset-steering'),'opponent steering remains animated');
  const wheels=car.children.filter(node=>node.name.endsWith('-wheel'));
  assert.equal(wheels.length,4);assert.deepEqual(wheels.map(w=>w.userData.tireIndex).sort(),[0,1,2,3]);
  for(const wheel of wheels){
   const front=wheel.name==='front-wheel';assert.ok(Math.abs(wheel.position.y-.36)<.001);assert.ok(Math.abs(wheel.position.z-(front?-1.8:1.8))<.001);assert.ok(wheel.quaternion.angleTo(new THREE.Quaternion())<.001);
   assert.equal(wheel.userData.wheelRadius,.36);assert.ok(wheel.getObjectByName('wheel-spin'));
   const tire=wheel.getObjectByName('tire-rubber');assert.equal(tire.parent,wheel);assert.equal(tire.userData.deflateAxis,'y');assert.equal(tire.position.length(),0);assert.ok(tire.quaternion.angleTo(new THREE.Quaternion())<.001);
   const before=new THREE.Box3().setFromObject(tire).getSize(new THREE.Vector3());tire.scale.y=.65;car.updateMatrixWorld(true);const after=new THREE.Box3().setFromObject(tire).getSize(new THREE.Vector3());assert.ok(Math.abs(after.y/before.y-.65)<.001,'puncture squashes world vertical');tire.scale.y=1;
  }
  assert.ok(car.getObjectByName('asset-steering').position.distanceTo(new THREE.Vector3(0,.6,-.665))<.001);
  const drs=car.getObjectByName('drs-wing');assert.ok(drs.position.distanceTo(new THREE.Vector3(0,.807752,2.502080))<.001);assert.equal(drs.rotation.x,0);assert.equal(drs.userData.openAngle,.3);
  const collect=root=>{const materials=new Set(),textures=new Set(),geometries=new Set();root.traverse(node=>{if(node.isMesh){geometries.add(node.geometry);materials.add(node.material);for(const value of Object.values(node.material))if(value instanceof THREE.Texture)textures.add(value);}});return{materials,textures,geometries};};
  const owned=collect(car),otherOwned=collect(other),raceOwned=collect(race);
  assert.ok([...owned.materials].some(m=>m.name==='car-paint'));assert.ok([...owned.materials].every(m=>!['helmet_body','visor_body','suit_body','glove'].includes(m.name)));
  assert.ok([...raceOwned.materials].some(m=>m.name==='helmet_body'),'AI keeps its lightweight driver');
  for(const category of ['materials','textures','geometries'])for(const item of owned[category])assert.ok(!otherOwned[category].has(item),`cars own independent ${category}`);
  assert.ok(owned.textures.size>0,'AO and surface maps survive cloning');
  for(const geometry of owned.geometries){assert.ok(geometry.attributes.position.array instanceof Float32Array);assert.ok([...geometry.attributes.position.array].every(Number.isFinite));geometry.dispose();}
  owned.materials.forEach(m=>m.dispose());owned.textures.forEach(t=>t.dispose());
  const third=buildFormulaModel({id:'inferno'},'#f07819','full');assert.ok(new THREE.Box3().setFromObject(third).getSize(new THREE.Vector3()).z>5.49,'disposing one instance leaves the template intact');
 }finally{GLTFLoader.prototype.loadAsync=load;KTX2Loader.prototype.detectSupport=support;KTX2Loader.prototype.load=textureLoad;}
});
