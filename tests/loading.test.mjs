import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import sharp from 'sharp';
import {prepareRace,waitForLoad} from '../app/game/loading.ts';

test('race loading reports completed work and waits for shader warmup',async()=>{
 let carsReady,warmReady,warmed=false;
 const updates=[],cars=new Promise(resolve=>carsReady=resolve),shaders=new Promise(resolve=>warmReady=resolve);
 const ready=prepareRace([{label:'Cars',ready:cars},{label:'Track',ready:Promise.resolve()}],()=>{warmed=true;return shaders;},p=>updates.push(p),new AbortController().signal);
 await Promise.resolve();assert.equal(warmed,false);carsReady();
 await new Promise(resolve=>setImmediate(resolve));assert.equal(warmed,true);
 assert.equal(updates.at(-1).label,'Preparing graphics');assert.equal(updates.at(-1).completed,2);
 warmReady();await ready;assert.deepEqual(updates.at(-1),{label:'Ready to race',completed:3,total:3});
});

test('stalled assets stop at a deadline and cannot later start the race',async()=>{
 let finish;const updates=[];
 await assert.rejects(prepareRace([{label:'Cars',ready:new Promise(resolve=>finish=resolve)}],()=>assert.fail('must not warm after timeout'),p=>updates.push(p),new AbortController().signal,15),/took too long/);
 const count=updates.length;finish();await new Promise(resolve=>setImmediate(resolve));assert.equal(updates.length,count);
});

test('leaving the loading screen cancels immediately and consumes late rejection',async()=>{
 const controller=new AbortController();let fail;
 const pending=waitForLoad(new Promise((_,reject)=>fail=reject),'Cars',15000,controller.signal);
 controller.abort();await assert.rejects(pending,{name:'AbortError'});fail(new Error('late response'));
 await assert.rejects(waitForLoad(Promise.reject(new Error('late failure')),'Cars',15000,controller.signal),{name:'AbortError'});
});

test('loading failure never silently starts a broken race',async()=>{
 await assert.rejects(prepareRace([{label:'Cars',ready:Promise.reject(new Error('missing model'))}],()=>assert.fail('must not start'),()=>{},new AbortController().signal),/missing model/);
 await assert.rejects(prepareRace([],()=>new Promise(()=>{}),()=>{},new AbortController().signal,15),/Graphics preparation took too long/);
});

test('both shipped Formula models contain complete browser-native lossless textures',async()=>{
 for(const level of [0,1]){
  const bytes=await fs.readFile(`public/models/formula/formula-lod${level}.glb`),jsonLength=bytes.readUInt32LE(12),gltf=JSON.parse(bytes.toString('utf8',20,20+jsonLength)),bin=bytes.subarray(28+jsonLength);
  assert.equal(bytes.readUInt32LE(8),bytes.length);assert.ok(!gltf.extensionsUsed.includes('KHR_texture_basisu'));assert.ok(!gltf.extensionsRequired.includes('KHR_texture_basisu'));
  assert.equal(gltf.images.length,4);
  for(const texture of gltf.textures)assert.ok(Number.isInteger(texture.source),'no texture needs a Basis worker');
  for(const image of gltf.images){
   assert.equal(image.mimeType,'image/png');const view=gltf.bufferViews[image.bufferView];assert.equal(view.buffer,0);assert.ok(view.byteOffset+view.byteLength<=bin.length);
   const png=bin.subarray(view.byteOffset,view.byteOffset+view.byteLength),metadata=await sharp(png).metadata(),decoded=await sharp(png).raw().toBuffer();
   assert.ok(metadata.width>=256&&metadata.height>=256);assert.equal(decoded.length,metadata.width*metadata.height*metadata.channels);
  }
 }
});
