import {prepareRace,type LoadingProgress} from './loading';
import {aiSpeedPlan,type AITraffic} from './ai-racing';
import {AIDriver,aiDriverSeed} from './ai-driver';
import {stepAIOpponent,applyAIContact,type AIOpponent} from './ai-opponent';
import {RaceFinish,compareRaceOrder} from './race-finish';
import {updateServiceWheels} from './car-service';
import {ImpactBounce} from './impact-bounce';
import {updateRacingDistanceLOD} from './racing-model';
import {resolveCarContact,resolveCarPair,separateVisibleCars,type MovingCar} from './car-contact';
import {TireSet,PitStop,COMPOUNDS,SERVICE_SECONDS,type Compound} from './race-systems';
import {PitLane,RacePeople} from './pit-lane';
import * as THREE from 'three';
import {trackWorld} from './world';
import {OutdoorLight,AdaptiveResolution,texturesReady,TireTrails,deviceProfile} from './rendering';
import {graphicsPreset,pixelRatioLimit,FixedStepClock} from './performance';
import {DriverSteering,DEFAULT_SENSITIVITY} from './driver-controls';
import {RaceCamera,CAMERA_VIEWS} from './camera';
import {powertrain} from './powertrain';
import {CircuitPath} from './road-motion';
import {finishBays,buildFinishGarage,GARAGE_HEIGHT,type FinishBay} from './finish-garage';
import {RemoteCar,type RemotePose,type RemoteSample} from './remote-car';
import type {MapDriver} from './race-awareness';
import {DriveInput} from './drive-input';
import {layoutDriverLabels,type DriverLabel} from './driver-labels';
import {freezeScenery} from './optimize';
import {makeFormula as makeCar,showTireDamage} from './formula';
import {prepareFormulaAssets,formulaAssetsReady} from './formula-model';
import {Reflector} from 'three/examples/jsm/objects/Reflector.js';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import {CARS,TRACKS,type Car,type Track,type OwnedCar,type RaceConfig,type RaceResult} from './data';
import {stepVehicle,steeringAssist,applyTrackBoundary,LapTracker,type Input,type VehicleState} from './physics';

const box=(w:number,h:number,d:number,m:THREE.Material,x=0,y=0,z=0)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;return o;};
function rendererFor(host:HTMLElement,quality:string){const device=deviceProfile(),preset=graphicsPreset(quality,device),r=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});r.setPixelRatio(pixelRatioLimit(quality,device,devicePixelRatio,host.clientWidth,host.clientHeight));r.setSize(host.clientWidth,host.clientHeight);r.shadowMap.enabled=preset!=='low';r.shadowMap.type=THREE.PCFShadowMap;r.toneMapping=THREE.NeutralToneMapping;r.toneMappingExposure=1.15;host.appendChild(r.domElement);const gl=r.getContext(),debug=gl.getExtension('WEBGL_debug_renderer_info');if(debug)host.dataset.graphicsDevice=gl.getParameter(debug.UNMASKED_RENDERER_WEBGL);void prepareFormulaAssets().catch(()=>{});return r;}
function environment(r:THREE.WebGLRenderer,s:THREE.Scene){const pm=new THREE.PMREMGenerator(r),room=new RoomEnvironment(),texture=pm.fromScene(room,.04);s.environment=texture.texture;room.dispose();pm.dispose();return texture;}
function disposeScene(scene:THREE.Scene){const drivers:{dispose:()=>void}[]=[];scene.traverse(o=>{if(o.userData.formula)o.userData.modelDisposed=true;if(o.userData.driver)drivers.push(o.userData.driver);});drivers.forEach(driver=>driver.dispose());const skeletons=new Set<THREE.Skeleton>(),geometries=new Set<THREE.BufferGeometry>(),materials=new Set<THREE.Material>(),textures=new Set<THREE.Texture>();scene.traverse(o=>{if(o instanceof THREE.SkinnedMesh)skeletons.add(o.skeleton);if(o instanceof THREE.Mesh||o instanceof THREE.Line||o instanceof THREE.Sprite){if('geometry' in o)geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material]){materials.add(m);for(const v of Object.values(m))if(v instanceof THREE.Texture)textures.add(v);}}});skeletons.forEach(s=>s.dispose());geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());}
export class Showroom{
 renderer:THREE.WebGLRenderer;scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(34,1,.1,100);car:THREE.Group;frame=0;observer:ResizeObserver;env:THREE.WebGLRenderTarget;angle=-.56;drag=false;lastX=0;active=true;lastRender=0;visibilityObserver:IntersectionObserver;private obscured=false;private visibilityCheck=0;
 constructor(public host:HTMLElement,car:Car,color:string,quality='auto'){
 quality=graphicsPreset(quality,deviceProfile());
 this.renderer=rendererFor(host,quality);this.scene.background=new THREE.Color('#181c22');this.scene.fog=new THREE.Fog('#181c22',18,45);this.env=environment(this.renderer,this.scene);this.scene.environmentIntensity=.45;this.renderer.toneMappingExposure=.9;
 const hemi=new THREE.HemisphereLight(0xd9e8ff,0x11151c,.45);this.scene.add(hemi);const key=new THREE.DirectionalLight(0xf4f7ff,2);key.position.set(-3,8,-4);key.castShadow=true;key.shadow.mapSize.set(1024,1024);this.scene.add(key);
 const fill=new THREE.DirectionalLight(0xe9f0ff,.45);fill.position.set(4,4,-2);this.scene.add(fill);const rim=new THREE.PointLight(0xbad3ff,8,15);rim.position.set(4,2,2);this.scene.add(rim);
 const floor=new THREE.Mesh(new THREE.PlaneGeometry(100,100),new THREE.MeshStandardMaterial({color:0x10151b,metalness:.15,roughness:.75}));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;this.scene.add(floor);
 const platform=new THREE.Mesh(new THREE.CylinderGeometry(4,4.15,.13,96),new THREE.MeshStandardMaterial({color:0x292e34,metalness:.65,roughness:.4}));platform.position.y=-.06;platform.receiveShadow=true;this.scene.add(platform);
 const circle=new THREE.Mesh(new THREE.TorusGeometry(4,.012,6,100),new THREE.MeshBasicMaterial({color:0x515c6a}));circle.rotation.x=Math.PI/2;circle.position.y=.01;this.scene.add(circle);
 const wallmat=new THREE.MeshStandardMaterial({color:0x262c33,roughness:.7});for(let i=-8;i<=8;i++)this.scene.add(box(.035,5,.18,wallmat,i*.7,2.5,5.5));
 const strip=new THREE.MeshBasicMaterial({color:0xf24136});this.scene.add(box(20,.025,.025,strip,0,1.4,5.2));
 this.car=makeCar(car,color);this.scene.add(this.car);
 if(quality==='high'){const mirror=new Reflector(new THREE.CircleGeometry(4,96),{color:0x6e747b,textureWidth:768,textureHeight:768,clipBias:.003});(mirror.material as THREE.ShaderMaterial).fragmentShader=(mirror.material as THREE.ShaderMaterial).fragmentShader.replace('gl_FragColor = vec4( blendOverlay( base.rgb, color ), 1.0 );','gl_FragColor = vec4( mix( vec3(0.055,0.063,0.075), blendOverlay( base.rgb, color ), 0.20 ), 1.0 );');mirror.rotation.x=-Math.PI/2;mirror.position.y=.015;this.scene.add(mirror);this.scene.userData.mirror=mirror;}
 const lightMat=new THREE.MeshBasicMaterial({color:0xe4f4f9});for(const x of [-4,4]){const light=box(.04,4,.04,lightMat,x,2,3);light.rotation.z=x*.11;this.scene.add(light);}
 this.observer=new ResizeObserver(()=>{this.renderer.setSize(host.clientWidth,host.clientHeight);this.camera.aspect=host.clientWidth/host.clientHeight;this.camera.updateProjectionMatrix();});this.observer.observe(host);
 this.visibilityObserver=new IntersectionObserver(([entry])=>{this.active=entry.isIntersecting;});this.visibilityObserver.observe(host);
 host.addEventListener('pointerdown',this.down);host.addEventListener('pointermove',this.move);host.addEventListener('pointerup',this.up);host.addEventListener('pointercancel',this.up);
 const tick=()=>{this.frame=requestAnimationFrame(tick);const now=performance.now();if(now-this.visibilityCheck>200){this.visibilityCheck=now;const modal=document.querySelector('[role="dialog"]');this.obscured=!!modal&&!modal.contains(host);}if(!this.active||this.obscured||document.hidden||performance.now()-this.lastRender<33)return;this.lastRender=performance.now();if(!this.drag)this.angle+=.00015;const distance=this.camera.aspect<1.4?9.2:7.6;this.camera.position.set(Math.sin(this.angle)*distance,2.65*distance/9, -Math.cos(this.angle)*distance);this.camera.lookAt(0,.55,0);this.car.userData.driver?.update(performance.now()/1000,0,false);host.dataset.carModel=this.car.userData.assetStatus;this.renderer.render(this.scene,this.camera);};tick();
 }
 down=(e:PointerEvent)=>{this.drag=true;this.lastX=e.clientX;this.host.setPointerCapture(e.pointerId);};move=(e:PointerEvent)=>{if(this.drag){this.angle-=(e.clientX-this.lastX)*.008;this.lastX=e.clientX;}};up=()=>{this.drag=false;};
 setCar(car:Car,color:string){if(this.car.userData.modelId===car.id){this.car.userData.liveryColor=color;this.car.traverse(o=>{if(o instanceof THREE.Mesh){for(const m of Array.isArray(o.material)?o.material:[o.material])if(m.name==='car-paint')(m as THREE.MeshPhysicalMaterial).color.set(color).multiplyScalar(.72);}});return;}this.scene.remove(this.car);const temp=new THREE.Scene();temp.add(this.car);disposeScene(temp);this.car=makeCar(car,color);this.scene.add(this.car);}
 dispose(){cancelAnimationFrame(this.frame);this.visibilityObserver.disconnect();this.observer.disconnect();this.host.removeEventListener('pointerdown',this.down);this.host.removeEventListener('pointermove',this.move);this.host.removeEventListener('pointerup',this.up);this.host.removeEventListener('pointercancel',this.up);this.scene.userData.mirror?.dispose();disposeScene(this.scene);this.env.dispose();this.renderer.dispose();this.renderer.domElement.remove();}
}
export function trackCurve(track:Track){return new THREE.CatmullRomCurve3(track.points.map(p=>new THREE.Vector3(p[0],0,p[1])),true,'centripetal');}
class EngineAudio{
 ctx:AudioContext;osc:OscillatorNode;sub:OscillatorNode;gain:GainNode;filter:BiquadFilterNode;noise:AudioBufferSourceNode;noiseGain:GainNode;
 constructor(volume:number){this.ctx=new AudioContext();this.osc=this.ctx.createOscillator();this.sub=this.ctx.createOscillator();this.osc.type='sawtooth';this.sub.type='sawtooth';this.gain=this.ctx.createGain();this.filter=this.ctx.createBiquadFilter();this.filter.type='lowpass';this.osc.connect(this.filter);this.sub.connect(this.filter);this.filter.connect(this.gain);this.gain.connect(this.ctx.destination);this.gain.gain.value=volume*.06;this.osc.start();this.sub.start();const buffer=this.ctx.createBuffer(1,this.ctx.sampleRate*2,this.ctx.sampleRate);const data=buffer.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;this.noise=this.ctx.createBufferSource();this.noise.buffer=buffer;this.noise.loop=true;this.noiseGain=this.ctx.createGain();this.noiseGain.gain.value=0;this.noise.connect(this.noiseGain);this.noiseGain.connect(this.ctx.destination);this.noise.start();void this.ctx.resume();}
 update(speed:number,throttle:boolean,drift:number,boost:boolean,volume:number){const rpm=powertrain(speed,throttle).rpm/12500;this.osc.frequency.setTargetAtTime(65+rpm*250,this.ctx.currentTime,.08);this.sub.frequency.setTargetAtTime(32.5+rpm*125,this.ctx.currentTime,.08);this.filter.frequency.setTargetAtTime(throttle?1000+rpm*2200:350,this.ctx.currentTime,.08);this.gain.gain.setTargetAtTime(volume*(throttle?.08:.035),this.ctx.currentTime,.1);this.noiseGain.gain.setTargetAtTime(volume*(boost?.065:Math.min(.035,drift*.004)),this.ctx.currentTime,.1);}
 dispose(){this.osc.stop();this.sub.stop();this.noise.stop();void this.ctx.close();}
}
export type HUD={networkWaiting:boolean;cameraMode:number;rpm:number;throttle:boolean;brake:boolean;compound:Compound;tireWear:number;punctures:number;carModel:string;tireTemp:number;pitPhase:string;pitRequested:boolean;pitNext:Compound;pitService:number;pitStops:number;pitDistance:number;assist:boolean;loading:boolean;speed:number;gear:number;nitro:number;lap:number;time:number;bestLap:number;position:number;total:number;drift:number;drifting:boolean;boosting:boolean;countdown:number;progress:number;fps:number;renderScale:number;drawCalls:number;map:MapDriver[];standings:{id:string;name:string;progress:number;you:boolean;finished:boolean;pitService?:number}[]};
export class RaceEngine{
 private loadingAbort=new AbortController();private finish=new RaceFinish();private impact=new ImpactBounce();
 sensitivity=DEFAULT_SENSITIVITY;private steering=new DriverSteering();private clock=new FixedStepClock();private cameraRig=new RaceCamera();private lastSpeed=0;private bodyPitch=0;private bodyRoll=0;private shadowElapsed=0;private shadowsReduced=false;private viewportWidth=1;private viewportHeight=1;private aiPlan:ReturnType<typeof aiSpeedPlan>;
 tires=new TireSet();pit=new PitStop();pitLane:PitLane;people:RacePeople;assist=false;steeringAxis:number|undefined;inputBlocked=false;serverOffset=0;private clockSynced=false;onMotionFrame?:()=>void;private simulatedAt=0;private networkSequence=Date.now()*1000;private resetId=0;private localId='';
 renderer:THREE.WebGLRenderer;scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(54,1,.035,1800);env:OutdoorLight;ready=false;disposed=false;warming:Promise<void>;trails:TireTrails;adaptive:AdaptiveResolution;camTarget=new THREE.Vector3();lookTarget=new THREE.Vector3();cameraYaw=0;lastView=-1;particleDummy=new THREE.Object3D();car:THREE.Group;curve:THREE.CatmullRomCurve3;points:THREE.Vector3[];length:number;sun:THREE.DirectionalLight;audio?:EngineAudio;
 private path:CircuitPath;
 private bays:FinishBay[];
 private feed:HTMLDivElement|null=null;
 private watched:string|null=null;
 watch(driver:string|null,feed:HTMLDivElement|null){
  if(!this.done||this.disposed)return;
  if(this.watched!==driver)this.cameraRig.reset();
  this.watched=driver;
  if(this.feed===feed)return;
  this.feed=feed;
  // Reuse the race renderer, including its existing WebGL context and assets.
  this.observer.disconnect();
  const target=feed??this.host;
  target.appendChild(this.renderer.domElement);
  this.observer.observe(target);
 }
 private controls=new DriveInput();input=this.controls.state;state:VehicleState={x:0,z:0,yaw:0,vx:0,vz:0,steer:0,nitro:100,speed:0,slip:0,boosting:false};tracker=new LapTracker();frame=0;observer:ResizeObserver;time=0;lastLap=0;bestLap=Infinity;drift=0;topSpeed=0;paused=false;done=false;cameraMode=0;countdown=5;lastFrame=0;hudTick=0;volume=.6;lastCameraToggle=0;
 ai:(AIOpponent&{car:THREE.Group;name:string;impact?:ImpactBounce;label?:HTMLDivElement})[]=[];remote=new Map<string,{car:THREE.Group;motion:RemoteCar;framePose?:RemotePose;speed:number;yaw:number;progress:number;name:string;label:HTMLDivElement;labelPoint:THREE.Vector3;number:number;color:string;lastSeen:number}>();smoke:THREE.InstancedMesh;smokeData:{x:number;y:number;z:number;life:number}[]=[];smokeIndex=0;
 constructor(public host:HTMLElement,public config:RaceConfig,public model:Car,public owned:OwnedCar,public quality:string,public onHUD:(hud:HUD)=>void,public onFinish:(result:RaceResult)=>void,public onLoading:(progress:LoadingProgress)=>void=()=>{},public onLoadError:(message:string)=>void=()=>{}){
 const loadStarted=performance.now();
 this.renderer=rendererFor(host,quality);this.adaptive=new AdaptiveResolution(this.renderer,quality);quality=graphicsPreset(quality,deviceProfile());this.quality=quality;this.renderer.shadowMap.autoUpdate=false;this.renderer.shadowMap.needsUpdate=true;const track=TRACKS.find(t=>t.id===config.track)!;this.renderer.toneMappingExposure=track.theme==='neon'?1.02:.9;this.env=new OutdoorLight(this.renderer,this.scene,track,quality);this.curve=trackCurve(track);this.length=this.curve.getLength();this.points=this.curve.getSpacedPoints(700);this.path=new CircuitPath(this.points,this.length);this.bays=finishBays(this.curve);this.aiPlan=aiSpeedPlan(this.points.slice(0,-1),config.difficulty);this.sun=trackWorld(this.scene,track,this.curve,quality);this.pitLane=new PitLane(this.curve);this.pitLane.build(this.scene);buildFinishGarage(this.scene,this.bays);freezeScenery(this.scene);this.people=new RacePeople(this.scene,this.pitLane);this.car=makeCar(model,owned.color);this.scene.add(this.car);this.trails=new TireTrails(this.scene);
 const grid=config.mode==='multi'?(config.grid??0):0;const startT=grid*.0035;const p=this.curve.getPointAt(startT),d=this.curve.getTangentAt(startT);this.state.x=p.x;this.state.z=p.z;this.state.yaw=Math.atan2(-d.x,-d.z);if(config.mode==='multi'){this.state.x+=-d.z*(grid%2?3:-3);this.state.z+=d.x*(grid%2?3:-3);}this.cameraYaw=this.state.yaw;this.lookTarget.set(this.state.x,1,this.state.z);this.tracker.last=startT;this.people.update(0,this.pit,new THREE.Vector3(this.state.x,0,this.state.z));
 if(config.mode!=='time'&&config.mode!=='multi')for(let i=0;i<19;i++){const t=.005+i*.0028,car=makeCar(CARS[(i+1)%CARS.length],CARS[(i+1)%CARS.length].color,'race');car.traverse(o=>{if(o instanceof THREE.Mesh)o.castShadow=false;});this.scene.add(car);const start=this.curve.getPointAt(t),heading=this.curve.getTangentAt(t),lane=i%2?3:-3;car.position.set(start.x-heading.z*lane,0,start.z+heading.x*lane);car.rotation.y=Math.atan2(-heading.x,-heading.z);const driver=new AIDriver(aiDriverSeed(config.id,i),config.difficulty),tires=new TireSet();tires.fit(driver.compound);this.ai.push({parkingDistance:40+Math.floor(i/2)*9,parkingLane:i%2?8:-8,driver,finish:new RaceFinish(),car,t,speed:0,name:['K. Sato','M. Silva','A. Rossi','J. Carter','L. Chen','D. Weber','I. Laurent','S. Patel','T. Eriksen','L. Costa','R. Evans','A. Tanaka','N. Martin','C. Reyes','O. Park','H. Khan','E. Moretti','F. Fischer','V. Santos'][i],lane:i%2?3:-3,targetLane:i%2?3:-3,lineCooldown:(i%5)*.12,maximumSpeed:CARS[(i+1)%CARS.length].speed/3.6,skill:.94+(i%7)*.012,tires,pit:new PitStop(.18+i*.035)});}
 for(const a of this.ai){a.label=document.createElement('div');a.label.className='multiplayer-driver-label';a.label.style.setProperty('--driver-color','#ffd956');a.label.style.display='none';this.host.appendChild(a.label);}
 this.smoke=new THREE.InstancedMesh(new THREE.SphereGeometry(.38,5,4),new THREE.MeshBasicMaterial({color:0xaeb4b6,transparent:true,opacity:.22,depthWrite:false}),80);this.smoke.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.smoke.frustumCulled=false;const hidden=new THREE.Matrix4().makeScale(0,0,0);for(let i=0;i<80;i++){this.smoke.setMatrixAt(i,hidden);this.smokeData.push({x:0,y:0,z:0,life:0});}this.scene.add(this.smoke);
 this.observer=new ResizeObserver(()=>{const target=this.feed??host;this.viewportWidth=Math.max(1,target.clientWidth);this.viewportHeight=Math.max(1,target.clientHeight);this.renderer.setSize(this.viewportWidth,this.viewportHeight);this.camera.aspect=this.viewportWidth/this.viewportHeight;this.camera.updateProjectionMatrix();this.adaptive.resize();});this.observer.observe(host);
 window.addEventListener('keydown',this.keyDown);window.addEventListener('keyup',this.keyUp);window.addEventListener('blur',this.blur);
 this.camera.position.set(this.state.x+Math.sin(this.state.yaw)*10,4,this.state.z+Math.cos(this.state.yaw)*10);this.countdown=config.startsAt?Math.max(0,(config.startsAt-Date.now())/1000):5;
 this.warming=prepareRace([
  {label:'Loading car models',ready:formulaAssetsReady()},
  {label:'Preparing the starting grid',ready:Promise.all([this.car.userData.modelReady,...this.ai.map(a=>a.car.userData.modelReady)])},
  {label:'Loading circuit surfaces',ready:texturesReady()},
  {label:'Preparing circuit lighting',ready:this.env.ready},
  {label:'Preparing drivers and pit crew',ready:this.people.ready},
 ],()=>this.prepareGraphics(),this.onLoading,this.loadingAbort.signal,config.mode==='multi'?40000:15000)
 .then(()=>{if(!this.disposed){this.ready=true;this.host.dataset.loadMs=Math.round(performance.now()-loadStarted).toString();}})
 .catch(error=>{if(!this.disposed){console.error('Race loading failed',error);this.onLoadError(error instanceof Error&&error.name==='LoadingTimeoutError'?error.message:'A car or circuit file could not load. Please retry or reopen the app.');}});
 this.frame=requestAnimationFrame(this.animate);
 }
 private async prepareGraphics(){
  if(this.disposed)return;
  // The grid is often outside the crew's 75 m visibility radius. Draw their
  // skinned meshes once during loading to upload the textures and bone data.
  const renderer=this.renderer,box=this.pitLane.box,view=this.camera.clone();
  const start=new THREE.Vector3(this.state.x,0,this.state.z);
  view.position.copy(box).add(new THREE.Vector3(0,7,12));
  view.lookAt(box);
  this.people.prewarm(this.pit,box);
  try{
   await renderer.compileAsync(this.scene,view);
   if(this.disposed)return;
   // Use the race framebuffer and shaders, without flashing a pit-lane view.
   const rect=renderer.getScissor(new THREE.Vector4()),enabled=renderer.getScissorTest();
   try{
    renderer.setScissor(0,0,2,2);
    renderer.setScissorTest(true);
    renderer.render(this.scene,view);
   }finally{
    renderer.setScissor(rect);
    renderer.setScissorTest(enabled);
    renderer.shadowMap.needsUpdate=true;
   }
  }finally{
   if(!this.disposed)this.people.prewarm(this.pit,start);
  }
 }
 cycleCamera(){this.cameraMode=(this.cameraMode+1)%CAMERA_VIEWS.length;}
 unlockAudio(){if(!this.audio)try{this.audio=new EngineAudio(this.volume);}catch{}}
 keyDown=(e:KeyboardEvent)=>{if(this.paused||this.done||this.inputBlocked)return;if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','ShiftLeft','ShiftRight','KeyW','KeyA','KeyS','KeyD','KeyC','KeyR','KeyP'].includes(e.code)){e.preventDefault();this.unlockAudio();}this.setKey(e.code,true);if(e.code==='KeyC'&&!e.repeat)this.cycleCamera();if(e.code==='KeyR'&&!e.repeat)this.reset();if(e.code==='KeyP'&&!e.repeat)this.pit.request();};keyUp=(e:KeyboardEvent)=>this.setKey(e.code,false);
 setKey(code:string,value:boolean){const map:Record<string,keyof Input>={ArrowUp:'throttle',KeyW:'throttle',ArrowDown:'brake',KeyS:'brake',ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',Space:'drift',ShiftLeft:'nitro',ShiftRight:'nitro'};if(map[code])this.setControl(map[code],`key:${code}`,value);}
 setControl(control:keyof Input,source:string,value:boolean){if(!this.done||!value)this.controls.set(control,source,value);}
 blur=()=>{this.steering.reset();this.controls.clear();};
 reset(){if(this.pit.active||this.done)return;this.resetId++;this.steering.reset();this.state.steer=0;this.state.reverseHold=0;this.state.reversing=false;const t=this.tracker.last,p=this.curve.getPointAt(t),d=this.curve.getTangentAt(t);this.state.x=p.x;this.state.z=p.z;this.state.yaw=Math.atan2(-d.x,-d.z);this.state.vx=this.state.vz=this.state.speed=0;this.cameraYaw=this.state.yaw;this.lastView=-1;this.cameraRig.reset();this.lastSpeed=0;}
 syncStart(startsAt:number|null,serverNow:number,sentAt:number){if(Number.isFinite(serverNow)){const offset=serverNow-(sentAt+Date.now())/2;this.serverOffset=this.clockSynced?THREE.MathUtils.lerp(this.serverOffset,offset,.15):offset;this.clockSynced=true;}if(startsAt)this.config.startsAt=startsAt;}
 get networkState(){
  // Timers can keep polling while no animation frame is being simulated.
  // A heartbeat for a frozen frame must not keep the car racing at its old speed.
  const now=performance.now(),age=this.simulatedAt?Math.max(0,now-this.simulatedAt):0;
  const held=!this.done&&(this.paused||document.hidden||age>180),suspended=this.done||held;
  const movement=this.clock.motionRate;
  return {held,sequence:++this.networkSequence,frameTime:now-age,sampledAt:Date.now()+this.serverOffset-age,resetId:this.resetId,compound:this.tires.compound,inPit:this.pit.active,lift:this.done?0:this.pit.phase==='service'?.12:this.impact.lift,reversing:!!this.state.reversing,boosting:this.state.boosting,ready:this.ready&&!!this.simulatedAt&&!this.inputBlocked&&!held,punctures:this.tires.punctures,steer:this.state.steer,vx:suspended?0:this.state.vx*movement,vz:suspended?0:this.state.vz*movement,x:this.state.x,z:this.state.z,yaw:this.state.yaw,progress:this.done?this.config.laps:Math.max(0,this.tracker.progress),speed:suspended?0:this.state.speed,finished:this.done};}
 setPeers(peers:{id:string;online:boolean;car:string;color:string;name:string;updated:number;state:RemoteSample&{progress:number;left?:boolean}}[],me:string){
 this.localId=me;const received=performance.now(),serverNow=Date.now()+this.serverOffset;
 const present=new Map(peers.filter(p=>p.id!==me).map(p=>[p.id,p]));
 for(const [id,entry] of this.remote){
  const peer=present.get(id);
  if(peer?.online&&!peer.state.left)entry.lastSeen=received;
  // One missing snapshot must not destroy an overtaking car or its name.
  // Explicit departures still leave immediately; lost connections get a grace period.
  if(peer?.state.left||received-entry.lastSeen>5000){entry.label.remove();this.scene.remove(entry.car);const unused=new THREE.Scene();unused.add(entry.car);disposeScene(unused);this.remote.delete(id);}
 }
 for(const [index,p] of peers.entries()){
  if(p.id===me||!p.online||p.state.left||![p.state.x,p.state.z,p.state.yaw].every(Number.isFinite))continue;
  let entry=this.remote.get(p.id);
  if(!entry){
   const model=CARS.find(c=>c.id===p.car)??CARS[0],car=makeCar(model,p.color,'remote');
   car.position.set(p.state.x,.025,p.state.z);car.rotation.y=p.state.yaw;this.scene.add(car);
   const label=document.createElement('div');label.className='multiplayer-driver-label';label.textContent=`${index+1}. ${p.name}`;label.title=p.name;label.style.setProperty('--driver-color',/^#[0-9a-f]{6}$/i.test(p.color)?p.color:'#e9eef5');label.style.display='none';this.host.appendChild(label);
   entry={car,motion:new RemoteCar(this.path),speed:0,yaw:p.state.yaw,progress:0,name:p.name,label,labelPoint:new THREE.Vector3(),number:index+1,color:p.color,lastSeen:received};this.remote.set(p.id,entry);
  }
  const stamp=p.state.sampledAt??p.updated;
  if(Number.isFinite(stamp))this.receivePeer(p.id,p.state,received-(serverNow-stamp),received);
  if(entry.name!==p.name){entry.name=p.name;entry.label.textContent=`${entry.number}. ${p.name}`;entry.label.title=p.name;}
 }
 }

 receivePeer(id:string,state:RemoteSample&{progress:number},time:number,received=performance.now(),direct=false){
  const entry=this.remote.get(id);if(!entry)return;
  if(state.finished){
   // Also park older clients which still send a stopped car on the finish line.
   state={...state,...this.bays[entry.number-1],speed:0,vx:0,vz:0,lift:0,progress:this.config.laps};
  }
  if(!entry.motion.push(state,time,received,direct?15:60,direct))return;
  entry.lastSeen=received;entry.speed=state.finished?0:state.speed;entry.yaw=state.yaw;entry.progress=state.progress;
 }

 private fixed(dt:number){this.time+=dt;this.impact.step(dt);for(const a of this.ai)(a.impact??=new ImpactBounce()).step(dt);let justFinished=false;const previousAI=this.ai.map(a=>a.t);
 if(!this.done){const previousProgress=this.tracker.progress;const wasPitting=this.pit.active;const drive=this.inputBlocked?{throttle:false,brake:true,left:false,right:false,drift:false,nitro:false}:{...this.input};const manualAxis=drive.left||drive.right?Number(drive.left)-Number(drive.right):this.steeringAxis??0;let assistedAxis=this.steering.update(this.inputBlocked?0:manualAxis,this.state.speed,this.sensitivity,dt);if(this.assist&&this.steeringAxis===undefined&&!this.inputBlocked&&!this.pit.active){const t=this.tracker.last,look=this.curve.getPointAt((t+(10+this.state.speed*.32)/this.length)%1),yaw=Math.atan2(-(look.x-this.state.x),-(look.z-this.state.z)),delta=Math.atan2(Math.sin(yaw-this.state.yaw),Math.cos(yaw-this.state.yaw));if(!drive.left&&!drive.right){this.steering.reset();assistedAxis=steeringAssist(delta,this.state.speed);}const near=this.curve.getTangentAt(t),far=this.curve.getTangentAt((t+.03)%1),bend=Math.acos(THREE.MathUtils.clamp(near.dot(far),-1,1)),target=Math.max(15,42-bend*27);if(this.state.speed>target){drive.throttle=false;drive.brake=true;drive.nitro=false;}}if(!this.pit.active)stepVehicle(this.state,drive,{steering:assistedAxis,allowReverse:!this.inputBlocked,maxSpeed:this.model.speed/3.6*(1+this.owned.engine*.035),acceleration:(27.78/this.model.accel)*(1+this.owned.engine*.08),grip:(10+this.model.grip*.035+this.owned.handling*.8)*this.tires.grip,nitroCapacity:1+this.owned.nitro*.3},dt);if(this.tires.punctures&&!this.pit.active){const drag=Math.exp(-dt*(this.state.speed>22?1.3:.12));this.state.vx*=drag;this.state.vz*=drag;this.state.speed=Math.hypot(this.state.vx,this.state.vz);}this.topSpeed=Math.max(this.topSpeed,this.state.speed*3.6);
 let closest=0,min=Infinity;for(let i=0;i<this.points.length-1;i++){const p=this.points[i],d=(p.x-this.state.x)**2+(p.z-this.state.z)**2;if(d<min){closest=i;min=d;}}
 let t=closest/700;this.pit.enter(t,this.state.speed);if(this.pit.active){this.pit.step(dt,this.pitLane.length,this.tires);t=this.pitLane.trackT(this.pit.u);const p=this.pitLane.point(this.pit.u),yaw=this.pitLane.heading(this.pit.u);Object.assign(this.state,{x:p.x,z:p.z,yaw,speed:this.pit.speed,vx:-Math.sin(yaw)*this.pit.speed,vz:-Math.cos(yaw)*this.pit.speed,steer:0,slip:0,boosting:false});}else this.tires.step(this.state.speed*dt,this.state.slip,this.input.brake,this.state.speed,dt,this.length);const center=this.points[closest],tangent=this.curve.getTangentAt(t),nx=-tangent.z,nz=tangent.x;const offset=(this.state.x-center.x)*nx+(this.state.z-center.z)*nz;
 if(!this.pit.active&&!wasPitting){const impact=Math.abs(this.state.vx*nx+this.state.vz*nz);if(Math.abs(offset)>9.9&&impact>6)this.tires.impact(offset>0?2:0,(impact-6)/24);applyTrackBoundary(this.state,offset,nx,nz,dt);}
 if(this.tracker.update(t)){const lapTime=this.time-this.lastLap;this.bestLap=Math.min(this.bestLap,lapTime);this.lastLap=this.time;if(this.tracker.lap>=this.config.laps){this.finish.update(previousProgress,this.tracker.progress,this.config.laps,this.time,dt);this.done=true;justFinished=true;this.controls.clear();this.bodyRoll=this.bodyPitch=0;Object.assign(this.state,{...this.bays[this.config.grid??0],speed:0,vx:0,vz:0,steer:0,slip:0,boosting:false,reversing:false});}}
 const drifting=this.input.drift&&this.state.speed>10&&this.state.slip>1.1;if(drifting){this.drift+=dt*Math.min(90,this.state.slip*8);if(Math.random()<.5){const smoke=this.smokeData[this.smokeIndex++%80];smoke.x=this.state.x+Math.sin(this.state.yaw)*1.5;smoke.z=this.state.z+Math.cos(this.state.yaw)*1.5;smoke.y=.2;smoke.life=1;}}
 }
 for(const a of this.ai){
  if(a.finish.finishedAt!==null)continue;
  const traffic:AITraffic[]=[];
  // Signed circuit distance avoids two cars on a bend both treating the other
  // as their leader, which can deadlock a queue behind a stopped driver.
  const consider=(progress:number,lane:number,speed:number)=>{const ahead=((progress-a.t+.5)%1+1)%1-.5;if(Math.abs(ahead*this.length)<180)traffic.push({ahead:ahead*this.length,lane,speed});};
  if(!this.done&&!this.pit.active){const t=this.tracker.last,center=this.curve.getPointAt(t),tan=this.curve.getTangentAt(t);consider(t,-(this.state.x-center.x)*tan.z+(this.state.z-center.z)*tan.x,Math.max(0,this.state.vx*tan.x+this.state.vz*tan.z));}
  for(const b of this.ai)if(b!==a&&b.finish.finishedAt===null&&!b.pit.active)consider(b.t,b.lane,Math.max(0,b.speed+(b.pushBack??0)));
  const pose=stepAIOpponent(a,dt,this.config.laps,this.length,this.curve,this.pitLane,this.aiPlan,traffic);
  a.car.position.set(pose.x,.025+pose.lift+(a.impact?.lift??0),pose.z);a.car.rotation.y=pose.yaw;a.car.visible=a.car.position.distanceToSquared(this.car.position)<420**2;
  for(const wheel of a.car.children)if(wheel.name==='front-wheel')wheel.rotation.y=pose.steer;
 }
 // Resolve every locally simulated body, not just its centre point.
 const bodies=this.ai.filter(a=>a.finish.finishedAt===null).map(a=>{const tangent=this.curve.getTangentAt((a.t%1+1)%1),forward=a.speed+(a.pushBack??0),side=a.lateralSpeed??0,vx=tangent.x*forward-tangent.z*side,vz=tangent.z*forward+tangent.x*side;return {a,x:a.car.position.x,z:a.car.position.z,yaw:a.car.rotation.y,vx,vz,speed:Math.hypot(vx,vz),initialVx:vx,initialVz:vz};});
 // Cars being serviced are fixed at their own bay, so contacts cannot push
 // them along the lane during the shared service timer.
 const dynamic=bodies.filter(body=>!body.a.pit.active),simulated:MovingCar[]=this.done||this.pit.active?dynamic:[this.state,...dynamic];
 const impacts=this.done||this.pit.active?dynamic.map(body=>body.a.impact):[this.impact,...dynamic.map(body=>body.a.impact)];
 let ownerContact=false;
 for(let pass=0;pass<4;pass++){
  let contacts=0;
  for(let i=0;i<simulated.length;i++)for(let j=i+1;j<simulated.length;j++){
   const a=simulated[i],b=simulated[j];
   if(resolveCarPair(a,b,closing=>{impacts[i]?.hit(closing);impacts[j]?.hit(closing);}))contacts++;
  }
  if(!this.done&&this.pit.active)for(const body of dynamic)if(resolveCarContact(body,this.state))contacts++;
  for(const [id,e] of this.remote){const pose=e.framePose;if(!pose||pose.finished||pose.inPit||pose.stale||this.done||this.pit.active)continue;const direction=pose.reversing?-1:1;const signedSpeed=pose.speed*direction;
   if(resolveCarContact(this.state,{x:pose.x,z:pose.z,yaw:pose.yaw,vx:-Math.sin(pose.yaw)*signedSpeed,vz:-Math.cos(pose.yaw)*signedSpeed},this.localId<id?-1:1,closing=>this.impact.hit(closing))){contacts++;ownerContact=true;}
  }
  if(!contacts)break;
 }
 // The ordinary boundary pass precedes contacts. The final contact can push
 // an owner through the wall, so constrain it before rendering or publishing.
 if(ownerContact)this.path.afterContact(this.state);
 for(const body of bodies){const a=body.a,dx=body.x-a.car.position.x,dz=body.z-a.car.position.z;
  if(!a.pit.active){const tangent=this.curve.getTangentAt((a.t%1+1)%1),dvx=body.vx-body.initialVx,dvz=body.vz-body.initialVz;a.t+=(dx*tangent.x+dz*tangent.z)/this.length;a.lane+=-dx*tangent.z+dz*tangent.x;applyAIContact(a,body.vx*tangent.x+body.vz*tangent.z,dvx*tangent.x+dvz*tangent.z,-dvx*tangent.z+dvz*tangent.x);}
  a.car.position.x=body.x;a.car.position.z=body.z;
 }
 for(const [i,a] of this.ai.entries())if(a.finish.update(previousAI[i],a.t,this.config.laps,this.time,dt)){
  a.pit.requested=false;a.speed=0;a.pushBack=0;a.pushSpeed=0;
  const bay=this.bays[i+1];a.car.position.set(bay.x,GARAGE_HEIGHT,bay.z);a.car.rotation.y=bay.yaw;a.car.visible=true;
 }
 if(justFinished)this.onFinish({time:this.finish.finishedAt??this.time,bestLap:this.bestLap,position:this.position(),drift:Math.floor(this.drift),topSpeed:this.topSpeed,pitStops:this.pit.stops,compound:this.tires.compound,tireWear:this.tires.wear});
 }
 private get simulating(){return !this.done||this.ai.some(a=>a.finish.finishedAt===null||a.speed>.001||Math.abs(a.pushSpeed??0)>.01||Math.abs(a.pushBack??0)>.01||(a.impact?.lift??0)>0);}
 private standings(){
  const online=this.config.mode==='multi';
  // Compare car centres at the same render time. Keep the
  // lap counter authoritative when a projected position wraps through zero.
  const displayed=(progress:number,point:{x:number;z:number})=>{
   const at=this.path.project(point).at,lapOffset=(progress%1)*this.length;
   return Math.max(0,Math.min(this.config.laps,progress+this.path.delta(lapOffset,at)/this.length));
  };
  const own=online&&!this.done&&!this.pit.active?displayed(this.tracker.progress,this.state):this.tracker.progress;
  return [{id:'you',name:'YOU',progress:this.done?this.config.laps:own,you:true,finished:this.done,finishedAt:this.finish.finishedAt},...this.ai.map((a,i)=>({id:`ai-${i}`,name:a.name,progress:a.finish.finishedAt===null?a.t:this.config.laps,you:false,finished:a.finish.finishedAt!==null,finishedAt:a.finish.finishedAt,pitService:a.pit.phase==='service'?Math.max(0,SERVICE_SECONDS-a.pit.service):undefined})),...[...this.remote.entries()].map(([id,a])=>({id,name:a.name,progress:online&&a.framePose&&!a.framePose.inPit&&!a.framePose.finished?displayed(a.progress,a.car.position):a.progress,you:false,finished:!!a.framePose?.finished,finishedAt:null}))].sort(online?(a,b)=>Number(b.finished)-Number(a.finished)||b.progress-a.progress||
    (a.you?this.localId:a.id).localeCompare(b.you?this.localId:b.id):compareRaceOrder);
 }
 position(){return this.standings().findIndex(a=>a.you)+1;}
 animate=(now:number)=>{const frameBegan=performance.now();this.frame=requestAnimationFrame(this.animate);if(!this.ready||document.hidden){this.lastFrame=0;this.clock.reset();this.adaptive.reset();return;}if((this.paused||!this.simulating)&&this.lastFrame&&now-this.lastFrame<50)return;const rawDt=this.lastFrame?Math.max(0,(now-this.lastFrame)/1000):0,dt=Math.min(.1,rawDt);this.lastFrame=now;for(const e of this.remote.values())e.framePose=e.motion.sample(frameBegan)??undefined;if(!this.paused&&this.simulating){if(this.config.mode==='multi'&&!this.config.startsAt)this.countdown=5;else if(this.countdown>0)this.countdown=this.config.startsAt?Math.max(0,(this.config.startsAt-Date.now()-this.serverOffset)/1000):Math.max(0,this.countdown-dt);else this.clock.advance(rawDt,()=>{this.fixed(FixedStepClock.step);return this.simulating;});}else this.clock.reset();
 // Sample after physics, before WebGL uploads or shader compilation can block
 // the event loop. The RAF timestamp may already be several frames old.
 this.simulatedAt=performance.now();
 this.onMotionFrame?.();
 showTireDamage(this.car,this.tires.punctures);updateServiceWheels(this.car,this.tires,this.pit);for(const a of this.ai){showTireDamage(a.car,a.tires.punctures);updateServiceWheels(a.car,a.tires,a.pit);}const s=this.state;this.trails.update(s.x,s.z,s.yaw,s.speed,!this.paused&&(this.input.drift||this.input.brake),dt);const motionDt=this.paused||this.done?0:dt,acceleration=motionDt>0?THREE.MathUtils.clamp((s.speed-this.lastSpeed)/motionDt,-30,15):0;this.lastSpeed=s.speed;this.bodyPitch=THREE.MathUtils.lerp(this.bodyPitch,acceleration*.0007,1-Math.exp(-motionDt*9));this.bodyRoll=THREE.MathUtils.lerp(this.bodyRoll,THREE.MathUtils.clamp(-s.steer*s.speed*s.speed*.000045,-.028,.028),1-Math.exp(-motionDt*8));const heave=Math.sin(this.time*27)*Math.min(.003,s.speed*.00005);this.car.position.set(s.x,this.done?GARAGE_HEIGHT:.025+(this.pit.phase==='service'?.12:heave+this.impact.lift),s.z);this.people.update(this.time,this.pit,this.car.position);this.car.rotation.set(this.bodyPitch,s.yaw,this.bodyRoll);const head=this.car.getObjectByName('driver-head');if(head){head.visible=this.cameraMode!==1;head.rotation.y=s.steer*1.4;}this.car.userData.driver?.update(this.time,s.steer,this.cameraMode===1&&this.pit.phase!=='service');const wheel=this.car.getObjectByName('driver-wheel');if(wheel)wheel.rotation.z=-s.steer*3;const display=this.car.getObjectByName('wheel-display') as THREE.Mesh|undefined;if(display){const telemetry=powertrain(s.speed,this.input.throttle,s.reversing);display.userData.update?.(telemetry.gear,Math.round(s.speed*3.6),telemetry.shift);}this.car.children.forEach(o=>{if(o.name==='front-wheel')o.rotation.y=s.steer;const spin=o.getObjectByName('wheel-spin');if(spin&&!this.paused)spin.rotation.x-=(s.reversing?-s.speed:s.speed)*dt/(this.car.userData.wheelRadius??.445);if(o.name==='boost')o.visible=s.boosting&&!this.paused;if(o.name==='drs-wing')o.rotation.x=THREE.MathUtils.lerp(o.rotation.x,s.boosting?(o.userData.openAngle??-.02):(o.userData.closedAngle??-.34),Math.min(1,dt*6));});
 const followed=this.watched&&this.remote.get(this.watched)?.framePose;
 const computer=this.watched?.startsWith('ai-')?this.ai[Number(this.watched.slice(3))]:undefined;
 const focus=followed&&!followed.finished?followed:computer?.finish.finishedAt===null?
  {x:computer.car.position.x,z:computer.car.position.z,yaw:computer.car.rotation.y,speed:computer.speed}:null;
 const anchor=focus?new THREE.Vector3(focus.x,0,focus.z):this.car.position;
 const opponents=[...this.ai.filter(a=>a.finish.finishedAt===null).map(a=>a.car),...[...this.remote.values()].filter(e=>e.framePose&&!e.framePose.finished&&!e.framePose.inPit&&!e.framePose.stale).map(e=>e.car)],nearby=opponents.filter(car=>car.position.distanceToSquared(anchor)<55**2).length;const detailDistance=this.quality==='high'?55:nearby>6?32:55;
 for(const a of this.ai){a.car.visible=a.car.position.distanceToSquared(anchor)<420**2;updateRacingDistanceLOD(a.car,a.car.position.distanceToSquared(anchor),detailDistance);}
 for(const a of this.ai)for(const wheel of a.car.children){const spin=wheel.getObjectByName('wheel-spin');if(spin&&!this.paused)spin.rotation.x-=(a.speed+(a.pushBack??0))*dt/(a.car.userData.wheelRadius??.445);}
 for(const e of this.remote.values()){
  const pose=e.framePose;if(!pose)continue;e.car.position.set(pose.x,pose.finished?GARAGE_HEIGHT:.025+(pose.lift??0),pose.z);e.car.rotation.y=pose.yaw;e.car.visible=true;updateRacingDistanceLOD(e.car,e.car.position.distanceToSquared(anchor),detailDistance);showTireDamage(e.car,pose.punctures??0);
  for(const wheel of e.car.children){if(wheel.name==='front-wheel')wheel.rotation.y=pose.steer??0;const spin=wheel.getObjectByName('wheel-spin');if(spin)spin.rotation.x-=(pose.reversing?-pose.speed:pose.speed)*dt/(e.car.userData.wheelRadius??.445);if(wheel.name==='drs-wing')wheel.rotation.x=THREE.MathUtils.lerp(wheel.rotation.x,pose.boosting?(wheel.userData.openAngle??.3):(wheel.userData.closedAngle??0),Math.min(1,dt*6));}
  const steering=e.car.getObjectByName('asset-steering');if(steering)steering.rotation.z=-(pose.steer??0)*3;
  const compound=pose.compound??'soft';if(e.car.userData.compound!==compound){e.car.traverse(o=>{if(o instanceof THREE.Mesh&&!Array.isArray(o.material)&&o.material.userData.compoundRing)o.material.color.set(COMPOUNDS[compound].color);});e.car.userData.compound=compound;}
 }

 // Network prediction can briefly put two owners in the same space. Project
 // their visible bodies apart until the next authoritative owner samples arrive.
 const visibleBodies=[...(this.done?[]:[{car:this.car,x:s.x,z:s.z,yaw:s.yaw,fixed:true}]),...opponents.filter(car=>car.visible).map(car=>({car,x:car.position.x,z:car.position.z,yaw:car.rotation.y,fixed:this.ai.some(a=>a.car===car&&a.pit.phase==='service')}))];
 separateVisibleCars(visibleBodies);
 for(const body of visibleBodies){
  if(this.remote.size&&(body.x!==body.car.position.x||body.z!==body.car.position.z)){
   this.path.confine(body);
  }
  body.car.position.x=body.x;body.car.position.z=body.z;
 }

 if(this.done&&!focus){
  // View the parked car from the pit apron after the last driver finishes.
  this.camera.position.set(s.x-7*Math.sin(s.yaw)+2*Math.cos(s.yaw),1.85,s.z-7*Math.cos(s.yaw)-2*Math.sin(s.yaw));
  this.camera.up.set(0,1,0);this.camera.lookAt(s.x,.65,s.z);this.camera.fov=43;this.camera.updateProjectionMatrix();
 }else{
 if(focus)this.cameraRig.update({...s,...focus},0,this.camera.aspect,dt);
 else this.cameraRig.update(s,this.cameraMode,this.camera.aspect,motionDt,this.pit.phase==='service',this.bodyPitch,this.bodyRoll);this.camera.position.copy(this.cameraRig.position);this.camera.up.set(0,1,0);this.camera.lookAt(this.cameraRig.target);this.camera.rotateZ(this.cameraRig.roll);if(Math.abs(this.camera.fov-this.cameraRig.fov)>.01){this.camera.fov=this.cameraRig.fov;this.camera.updateProjectionMatrix();}
 }
 this.camera.updateMatrixWorld();
 const labels:DriverLabel[]=[];
 for(const [id,e] of this.remote){
  const distance=e.car.position.distanceTo(this.car.position),point=e.labelPoint.copy(e.car.position);point.y+=1.65;point.project(this.camera);
  if(e.car.visible)labels.push({id,x:point.x,y:point.y,z:point.z,distance,width:Math.min(155,e.name.length*8+22)});
 }
 for(const [i,a] of this.ai.entries())if(a.label){a.label.style.display='none';if(a.pit.phase==='service'){a.label.textContent=`${a.name} · PIT ${Math.max(0,SERVICE_SECONDS-a.pit.service).toFixed(1)}s`;const point=a.car.position.clone();point.y+=1.8;point.project(this.camera);labels.push({id:`ai-${i}`,x:point.x,y:point.y,z:point.z,distance:a.car.position.distanceTo(this.car.position),width:175});}}
 const placed=layoutDriverLabels(labels,this.viewportWidth,this.viewportHeight),visibleLabels=new Set(placed.map(label=>label.id));
 for(const [id,e] of this.remote){const display=visibleLabels.has(id)?'block':'none';if(e.label.style.display!==display)e.label.style.display=display;}
 for(const label of placed){
  const element=this.remote.get(label.id)?.label??this.ai[Number(label.id.slice(3))]?.label;if(!element)continue;const style=element.style;style.display='block';style.transform=`translate3d(${label.x.toFixed(1)}px,${label.y.toFixed(1)}px,0) translate(-50%,-100%)`;const width=`${label.width}px`;if(style.width!==width)style.width=width;style.opacity=String(label.opacity);
 }
 const shadowStep=104/this.sun.shadow.mapSize.x,sx=Math.round(anchor.x/shadowStep)*shadowStep,sz=Math.round(anchor.z/shadowStep)*shadowStep;this.sun.position.set(sx-120,160,sz-100);this.sun.target.position.set(sx,0,sz);this.sun.target.updateMatrixWorld();const dummy=this.particleDummy;let smokeChanged=false;this.smokeData.forEach((p,i)=>{if(p.life<=0)return;smokeChanged=true;p.life=Math.max(0,p.life-dt*.7);dummy.position.set(p.x,p.y+(1-p.life)*2,p.z);dummy.scale.setScalar(p.life>0?(1-p.life)*3+.4:0);dummy.updateMatrix();this.smoke.setMatrixAt(i,dummy.matrix);});if(smokeChanged)this.smoke.instanceMatrix.needsUpdate=true;
 this.audio?.update(s.speed,this.input.throttle&&!this.paused,this.paused?0:s.slip,s.boosting&&!this.paused,this.paused||this.done?0:this.volume);if(this.audio&&this.pit.phase==='service'&&!this.paused){const gun=this.pit.service>.65&&this.pit.service<1.05||this.pit.service>2.2&&this.pit.service<2.7;this.audio.noiseGain.gain.setTargetAtTime(gun?this.volume*.2:0,this.audio.ctx.currentTime,.02);}if(!this.paused&&!this.done)this.adaptive.sample(rawDt);else this.adaptive.reset();const water=this.scene.userData.water as THREE.Mesh<THREE.PlaneGeometry,THREE.MeshPhysicalMaterial>|undefined;if(water?.material.normalMap)water.material.normalMap.offset.x=now*.000001;if(this.adaptive.constrained&&!this.shadowsReduced){this.shadowsReduced=true;this.sun.castShadow=false;this.host.dataset.dynamicShadows='off';}this.shadowElapsed+=dt;const shadowRate=this.quality==='high'?30:12;if(this.sun.castShadow&&this.shadowElapsed>=1/shadowRate){this.renderer.shadowMap.needsUpdate=true;this.shadowElapsed=0;}const renderBegan=performance.now();this.renderer.render(this.scene,this.camera);const renderMs=performance.now()-renderBegan;
 this.hudTick+=dt;if(this.hudTick>=.1){this.host.dataset.frameMs=(rawDt*1000).toFixed(1);this.host.dataset.cpuMs=(performance.now()-frameBegan).toFixed(1);this.host.dataset.renderMs=renderMs.toFixed(1);this.host.dataset.triangles=String(this.renderer.info.render.triangles);this.hudTick=0;const standings=this.standings();this.onHUD({networkWaiting:this.config.mode==='multi'&&!this.config.startsAt,cameraMode:this.cameraMode,rpm:powertrain(s.speed,this.input.throttle,s.reversing).shift,throttle:this.input.throttle,brake:this.input.brake,compound:this.tires.compound,tireWear:this.tires.wear,punctures:this.tires.punctures,carModel:this.car.userData.assetStatus,tireTemp:this.tires.temperature,pitPhase:this.pit.phase,pitRequested:this.pit.requested,pitNext:this.pit.next,pitService:this.pit.service,pitStops:this.pit.stops,pitDistance:((.02-this.tracker.last+1)%1)*this.length,assist:this.assist,loading:false,speed:s.speed*3.6,gear:powertrain(s.speed,this.input.throttle,s.reversing).gear,nitro:s.nitro,lap:Math.min(this.config.laps,this.tracker.lap+1),time:this.finish.finishedAt??this.time,bestLap:Number.isFinite(this.bestLap)?this.bestLap:0,position:this.position(),total:1+this.ai.length+this.remote.size,drift:this.drift,drifting:this.input.drift&&s.speed>10&&s.slip>1,boosting:s.boosting,countdown:this.countdown,progress:this.tracker.progress,fps:this.adaptive.fps,renderScale:this.adaptive.scale,drawCalls:this.renderer.info.render.calls,map:[{id:this.localId||'you',name:'YOU',x:s.x,z:s.z,yaw:s.yaw,color:this.owned.color,number:(this.config.grid??0)+1,you:true},...this.ai.map((a,i)=>({id:`ai-${i}`,name:a.name,x:a.car.position.x,z:a.car.position.z,yaw:a.car.rotation.y,color:'#dce2e8',number:i+2,you:false})),...[...this.remote.entries()].map(([id,a])=>({id,name:a.name,x:a.car.position.x,z:a.car.position.z,yaw:a.car.rotation.y,color:a.color,number:a.number,you:false}))],standings});}
 };
 dispose(){for(const a of this.ai)a.label?.remove();for(const e of this.remote.values())e.label.remove();this.disposed=true;this.loadingAbort.abort();this.people.dispose();cancelAnimationFrame(this.frame);this.observer.disconnect();window.removeEventListener('keydown',this.keyDown);window.removeEventListener('keyup',this.keyUp);window.removeEventListener('blur',this.blur);this.audio?.dispose();this.renderer.domElement.remove();void this.warming.finally(()=>{disposeScene(this.scene);this.env.dispose();this.renderer.dispose();});}
}
