import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import ts from 'typescript';
import * as THREE from 'three';
import {DriverSteering,DEFAULT_SENSITIVITY} from '../app/game/driver-controls.ts';
import {FrameBudget,FixedStepClock,graphicsPreset,pixelRatioLimit} from '../app/game/performance.ts';
import {freezeScenery} from '../app/game/optimize.ts';
import {stepVehicle} from '../app/game/physics.ts';

test('a short steering tap responds promptly, stays symmetric, and releases quickly',()=>{
 // Include previously saved settings so returning drivers feel the improvement.
 for(const sensitivity of [.6,.8,DEFAULT_SENSITIVITY]){
  const left=new DriverSteering(),right=new DriverSteering();let a=0,b=0;
  for(let i=0;i<12;i++){a=left.update(1,55,sensitivity,1/120);b=right.update(-1,55,sensitivity,1/120);}
  assert.ok(a>.32&&a<.52,`responsive tap at sensitivity ${sensitivity}: ${a}`);assert.ok(Math.abs(a+b)<1e-12);
  for(let i=0;i<36;i++)a=left.update(0,55,sensitivity,1/120);
  assert.ok(a<.003,'release must not leave the car turning');
 }
});

test('network velocity follows capped simulation time and recovers on faster devices',()=>{
 const clock=new FixedStepClock();
 for(let i=0;i<30;i++)clock.advance(1/30,()=>{});
 assert.equal(clock.motionRate,1);
 for(let i=0;i<20;i++)clock.advance(.1,()=>{});
 assert.ok(Math.abs(clock.motionRate-2/3)<.001);
 for(let i=0;i<100;i++)clock.advance(1/60,()=>{});
 assert.ok(clock.motionRate>.999);
 clock.advance(1,()=>{});
 clock.reset();
 assert.equal(clock.motionRate,1);
});
test('high-speed steering stays controlled while hairpins keep full low-speed lock',()=>{
 const slow=new DriverSteering(),fast=new DriverSteering();let a,b;
 for(let i=0;i<240;i++){a=slow.update(1,8,DEFAULT_SENSITIVITY,1/120);b=fast.update(1,55,DEFAULT_SENSITIVITY,1/120);}
 assert.ok(a>.99);assert.ok(b>.47&&b<.55);
 const s={x:0,z:0,yaw:0,vx:0,vz:-55,steer:0,nitro:100,speed:55,slip:0,boosting:false};
 for(let i=0;i<120;i++)stepVehicle(s,{throttle:true,brake:false,left:true,right:false,drift:false,nitro:false},{steering:b,maxSpeed:55,acceleration:11,grip:13,nitroCapacity:1},1/120);
 assert.ok(s.yaw>.65&&s.yaw<.95,`grip-limited turn at 198 km/h: ${s.yaw}`);
});
test('sensitivity slider changes response and steering remains consistent across frame rates',()=>{
 const soft=new DriverSteering(),sharp=new DriverSteering();let a,b;
 for(let i=0;i<120;i++){a=soft.update(.5,40,.35,1/120);b=sharp.update(.5,40,1,1/120);}
 assert.ok(b>a*1.4);
 const x=new DriverSteering(),y=new DriverSteering();let v,w;
 for(let i=0;i<60;i++)v=x.update(.7,30,.6,1/60);
 for(let i=0;i<120;i++)w=y.update(.7,30,.6,1/120);
 assert.ok(Math.abs(v-w)<1e-10);x.reset();assert.equal(x.axis,0);
});
test('auto chooses lighter device settings and caps total rendered pixels',()=>{
 assert.equal(graphicsPreset('auto',{mobile:true}),'low');
 assert.equal(graphicsPreset('auto',{mobile:false,cores:4}),'low');
 assert.equal(graphicsPreset('auto',{mobile:false,cores:8,memory:8}),'balanced');
 assert.equal(graphicsPreset('high',{mobile:true}),'high');
 for(const [width,height] of [[844,390],[1920,1080],[3840,2160],[7680,4320]]){
  const ratio=pixelRatioLimit('auto',{mobile:false},3,width,height);
  assert.ok(ratio<=1.25);assert.ok(width*height*ratio*ratio<=1800001,'large screens must stay within the pixel budget');
 }
});
test('sustained slow frames lower rendering cost within one second',()=>{
 const budget=new FrameBudget(1.25);
 for(let i=0;i<30;i++)budget.sample(1/30);
 assert.ok(budget.scale<1);assert.ok(budget.constrained);assert.ok(budget.fps<=31);
 for(let i=0;i<300;i++)budget.sample(1/20);
 assert.equal(budget.scale,budget.min);
 const floor=budget.scale;for(let i=0;i<60;i++)budget.sample(1/60);
 assert.equal(budget.scale,floor,'a brief recovery must not bounce resolution back up');
 for(let i=0;i<600;i++)budget.sample(1/60);
 assert.ok(budget.scale>floor);assert.equal(budget.constrained,false);
});
test('long frame stalls are measured, and resize respects the pixel budget',()=>{
 const budget=new FrameBudget(1.25);for(let i=0;i<4;i++)budget.sample(1);
 assert.ok(budget.scale<1.25);assert.equal(budget.fps,1,'the counter reports genuine slow frames instead of a four-FPS floor');budget.resize(.55);assert.equal(budget.scale,.55);assert.equal(budget.min,.55);
 budget.sample(NaN);budget.sample(0);assert.ok(Number.isFinite(budget.scale));
});
test('physics remains at 120 Hz across normal render rates',()=>{
 for(const fps of [30,60,120,144]){const clock=new FixedStepClock();let steps=0;
  for(let i=0;i<fps;i++)clock.advance(1/fps,()=>{steps++;});
  assert.equal(steps,120,`${fps} FPS`);
 }
});
test('a stalled frame cannot create runaway catch-up work or a delayed backlog',()=>{
 const clock=new FixedStepClock();assert.equal(clock.advance(2,()=>{}),8);
 assert.equal(clock.advance(1/60,()=>{}),2);
 clock.advance(1/240,()=>{});clock.reset();assert.equal(clock.advance(1/240,()=>{}),0);
 assert.equal(clock.advance(1,()=>false),1);assert.equal(clock.advance(0,()=>{}),0);
});
test('static scenery skips transform work while cars and lights remain movable',()=>{
 const scene=new THREE.Scene(),group=new THREE.Group(),mesh=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial());
 group.position.set(10,0,2);mesh.position.set(3,2,4);group.add(mesh);scene.add(group);
 const sun=new THREE.DirectionalLight();scene.add(sun,sun.target);freezeScenery(scene);
 const original=mesh.matrixWorld.clone();let updates=0;mesh.updateMatrix=()=>{updates++;};
 const car=new THREE.Group();scene.add(car);car.position.x=5;sun.position.x=20;sun.target.position.z=7;
 for(let i=0;i<60;i++)scene.updateMatrixWorld(true);
 assert.equal(updates,0);assert.deepEqual(mesh.matrixWorld.elements,original.elements);
 assert.equal(car.matrixWorld.elements[12],5);assert.equal(sun.matrixWorld.elements[12],20);assert.equal(sun.target.matrixWorld.elements[14],7);
 mesh.geometry.dispose();mesh.material.dispose();
});
test('old Ultra defaults migrate once while new user settings persist',async()=>{
 const source=await fs.readFile(new URL('../app/game/preferences.ts',import.meta.url),'utf8');
 const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText.replace("'./driver-controls'",JSON.stringify(new URL('../app/game/driver-controls.ts',import.meta.url).href));
 const {readPreferences}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
 assert.equal(readPreferences({quality:'high',volume:.8}).quality,'auto');
 const chosen={version:2,quality:'high',volume:.8,stats:true,sensitivity:.45};
 assert.deepEqual(readPreferences(JSON.parse(JSON.stringify(chosen))),chosen);
 assert.equal(readPreferences({quality:'low',sensitivity:0}).quality,'low');
 assert.equal(readPreferences(null).sensitivity,1);assert.equal(readPreferences({volume:NaN}).volume,.6);
});
