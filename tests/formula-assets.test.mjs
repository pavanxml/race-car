import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import * as THREE from 'three';
import ts from 'typescript';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {compactRacingModel,addRacingDistanceLOD,updateRacingDistanceLOD} from '../app/game/racing-model.ts';

test('licensed Formula assets retain real scale, independent moving parts and owned resources',async()=>{
 globalThis.self={URL};globalThis.ProgressEvent=class{constructor(type,properties){Object.assign(this,properties);}};
 const load=GLTFLoader.prototype.loadAsync,textureLoad=THREE.TextureLoader.prototype.load;
 THREE.TextureLoader.prototype.load=function(url,onLoad){const texture=new THREE.Texture();queueMicrotask(()=>onLoad(texture));return texture;};
 GLTFLoader.prototype.loadAsync=async function(url){const bytes=await fs.readFile('public'+url);return this.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');};
 try{
  const code=ts.transpileModule(await fs.readFile('app/game/formula-model.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText.replace("'./loading'", "'../app/game/loading.ts'");
  await fs.mkdir('.sites-runtime',{recursive:true});await fs.writeFile('.sites-runtime/formula-test.mjs',code);
  const {prepareFormulaAssets,formulaAssetsReady,buildFormulaModel}=await import('../.sites-runtime/formula-test.mjs');
  assert.equal(buildFormulaModel({id:'vortex'},'#d91c30','full'),null);
  const ready=prepareFormulaAssets();assert.equal(formulaAssetsReady(),ready);assert.equal(prepareFormulaAssets(),ready);await ready;
  const car=buildFormulaModel({id:'vortex'},'#d91c30','full'),other=buildFormulaModel({id:'phantom'},'#314e7a','full'),race=buildFormulaModel({id:'vortex'},'#d91c30','race');
  assert.ok(car.userData.assetReady&&race.userData.assetReady);
  const bounds=new THREE.Box3().setFromObject(car),size=bounds.getSize(new THREE.Vector3());
  assert.ok(size.x>2&&size.x<2.03&&size.z>5.49&&size.z<5.52,'dequantizing preserves the original full-size body');
  const opponent=buildFormulaModel({id:'inferno'},'#f07819','remote'),opponentSize=new THREE.Box3().setFromObject(opponent).getSize(new THREE.Vector3());
  assert.ok(opponentSize.distanceTo(size)<.02,'online opponents keep the full-size Formula silhouette');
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
  const count=root=>{let draws=0,triangles=0;root.traverse(o=>{if(o.isMesh){draws++;triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;}});return {draws,triangles};};
  for(const opponent of [race,buildFormulaModel({id:'inferno'},'#f07819','remote')]){
   const before=count(opponent),bounds=new THREE.Box3().setFromObject(opponent);compactRacingModel(opponent);const after=count(opponent);
   assert.ok(after.draws<=20&&after.draws<before.draws*.45,`opponent draw budget: ${before.draws} -> ${after.draws}`);
   assert.equal(after.triangles,before.triangles,'batching retains the complete car shape');
   assert.ok(new THREE.Box3().setFromObject(opponent).min.distanceTo(bounds.min)<.001);assert.ok(new THREE.Box3().setFromObject(opponent).max.distanceTo(bounds.max)<.001);
   const wheel=opponent.children.find(c=>c.name==='front-wheel');assert.ok(wheel.getObjectByName('tire-rubber'));assert.ok(wheel.getObjectByName('wheel-spin'));
   wheel.rotation.y=.3;wheel.getObjectByName('wheel-spin').rotation.x=1;opponent.updateMatrixWorld(true);assert.ok(opponent.getObjectByName('asset-steering'));assert.ok(opponent.getObjectByName('drs-wing'));
   opponent.traverse(o=>{if(o.isMesh)assert.equal(o.castShadow,false,'async opponents must not silently re-enable expensive shadows');});
   // Online models finish loading after the root has already moved onto the circuit.
   opponent.position.set(780,.025,-550);opponent.rotation.y=1.2;
   addRacingDistanceLOD(opponent);
   for(const yaw of [0,1.2,-2.8]){
    opponent.position.x+=25;opponent.rotation.y=yaw;opponent.updateMatrixWorld(true);
    const lod=opponent.userData.distanceLOD,nearBounds=new THREE.Box3();
    for(const part of lod.near)nearBounds.union(new THREE.Box3().setFromObject(part,true));
    const farBounds=new THREE.Box3().setFromObject(lod.far,true);
    assert.ok(farBounds.min.distanceTo(nearBounds.min)<.01&&farBounds.max.distanceTo(nearBounds.max)<.01,'distant and nearby bodies follow the same world position without disappearing at a detail transition');
   }
   updateRacingDistanceLOD(opponent,60**2);assert.equal(opponent.userData.distanceLOD.far.visible,true);assert.ok(opponent.userData.distanceLOD.near.every(p=>!p.visible));updateRacingDistanceLOD(opponent,50**2);assert.equal(opponent.userData.distanceLOD.far.visible,true,'hysteresis prevents flickering between car details');updateRacingDistanceLOD(opponent,40**2);assert.equal(opponent.userData.distanceLOD.far.visible,false);assert.ok(opponent.userData.distanceLOD.near.every(p=>p.visible));
   const colors=opponent.getObjectByName('racing-surface').geometry.getAttribute('color');assert.ok(colors.count>100);assert.ok(colors.getX(0)!==colors.getX(colors.count-1)||colors.getY(0)!==colors.getY(colors.count-1),'team colors survive combining surfaces');
  }
  for(const category of ['materials','textures','geometries'])for(const item of owned[category])assert.ok(!otherOwned[category].has(item),`cars own independent ${category}`);
  assert.ok(owned.textures.size>0,'AO and surface maps survive cloning');
  for(const geometry of owned.geometries){assert.ok(geometry.attributes.position.array instanceof Float32Array);assert.ok([...geometry.attributes.position.array].every(Number.isFinite));geometry.dispose();}
  owned.materials.forEach(m=>m.dispose());owned.textures.forEach(t=>t.dispose());
  const third=buildFormulaModel({id:'inferno'},'#f07819','full');assert.ok(new THREE.Box3().setFromObject(third).getSize(new THREE.Vector3()).z>5.49,'disposing one instance leaves the template intact');
 }finally{GLTFLoader.prototype.loadAsync=load;THREE.TextureLoader.prototype.load=textureLoad;}
});
