import * as THREE from 'three';
import {PeerMotion,type MotionPeer} from '../app/game/peer-motion';
import {RemoteCar} from '../app/game/remote-car';
import {makeFormula} from '../app/game/formula';
import {prepareFormulaAssets} from '../app/game/formula-model';
import {updateRacingDistanceLOD} from '../app/game/racing-model';
import {RaceCamera} from '../app/game/camera';
import {CARS} from '../app/game/data';

// A real Chromium/WebRTC test using the same car assets and camera as the game.
const scene=new THREE.Scene();scene.background=new THREE.Color('#8fa7bd');
scene.add(new THREE.HemisphereLight(0xffffff,0x52604c,2));const sun=new THREE.DirectionalLight(0xffffff,3);sun.position.set(5,20,10);scene.add(sun);
const road=new THREE.Mesh(new THREE.PlaneGeometry(24,20000),new THREE.MeshStandardMaterial({color:0x41454a,roughness:.9}));road.rotation.x=-Math.PI/2;scene.add(road);
for(const x of [-10,10]){const stripe=new THREE.Mesh(new THREE.PlaneGeometry(.15,20000),new THREE.MeshBasicMaterial({color:0xffffff}));stripe.rotation.x=-Math.PI/2;stripe.position.set(x,.01,0);scene.add(stripe);}
const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setSize(innerWidth,innerHeight);renderer.toneMapping=THREE.NeutralToneMapping;document.body.appendChild(renderer.domElement);
const camera=new THREE.PerspectiveCamera(54,innerWidth/innerHeight,.035,1800),rig=new RaceCamera();
await prepareFormulaAssets();
const own=makeFormula(CARS[0],'#e63335','remote'),other=makeFormula(CARS[1],'#18b4ed','remote');scene.add(own,other);
await Promise.all([own.userData.modelReady,other.userData.modelReady]);
let id='a',started=performance.now(),sequence=0,live:PeerMotion,received=0,maxGap=0,lastReceive=0,draws=0,maxStep=0,maxNormalStep=0,previousTime=0,previous:THREE.Vector3|undefined,sending=true;
const remote=new RemoteCar(),errors:number[]=[];
const stateAt=(who:string,time:number)=>{
 const t=time/1000,side=who==='a'?-1:1;
 // Alternating leader, hard braking/acceleration, and lateral lane changes.
 const z=-40*t+(who==='b'?12*Math.cos(t*.8):0),vz=-40+(who==='b'?-9.6*Math.sin(t*.8):0);
 const x=side*3+.7*Math.sin(t*1.5),vx=1.05*Math.cos(t*1.5),yaw=Math.atan2(-vx,-vz);
 return {x,z,yaw,speed:Math.hypot(vx,vz),vx,vz,steer:0,progress:Math.min(5,t/60),resetId:0,sequence:++sequence};
};
const start=(name:string)=>{id=name;started=performance.now();live=new PeerMotion(()=>sending?stateAt(id,performance.now()-started):undefined,(peer,state,time,now)=>{remote.push(state,time,now,15);received++;if(lastReceive)maxGap=Math.max(maxGap,now-lastReceive);lastReceive=now;});};
let frames=0;const tick=()=>{requestAnimationFrame(tick);if(!live)return;const now=performance.now(),state=stateAt(id,now-started),pose=remote.sample(now);
 own.position.set(state.x,.025,state.z);own.rotation.y=state.yaw;
 if(pose){other.position.set(pose.x,.025,pose.z);other.rotation.y=pose.yaw;updateRacingDistanceLOD(other,other.position.distanceToSquared(own.position));
  const truth=stateAt(id==='a'?'b':'a',now-started);if(now-started>6000&&live.active){errors.push(Math.hypot(pose.x-truth.x,pose.z-truth.z));if(previous){const step=previous.distanceTo(other.position);maxStep=Math.max(maxStep,step);if(now-previousTime<=50)maxNormalStep=Math.max(maxNormalStep,step);}}previous=other.position.clone();previousTime=now;
 }
 rig.update({...state,nitro:100,boosting:false,slip:0},0,camera.aspect,1/60);camera.position.copy(rig.position);camera.lookAt(rig.target);camera.fov=rig.fov;camera.updateProjectionMatrix();
 renderer.render(scene,camera);frames++;draws=renderer.info.render.calls;
 document.getElementById('caption')!.textContent=`Driver ${id.toUpperCase()} · ${live.active?'Live motion':'Connecting'} · ${received} updates`;
};requestAnimationFrame(tick);
const timer=setInterval(()=>live?.tick(),50);
(window as any).raceTest={start,roster:(peers:MotionPeer[])=>live.update(peers,id),signals:()=>structuredClone(live.signals),status:()=>({active:live.active,received,maxGap,frames,draws,maxStep,maxNormalStep,p95:errors.sort((a,b)=>a-b)[Math.floor(errors.length*.95)],models:[own.userData.assetStatus,other.userData.assetStatus]}),send:(value:boolean)=>{sending=value;},stop:()=>{clearInterval(timer);live.dispose();},pose:(ahead:number)=>{const state=stateAt(id,performance.now()-started);other.position.set(state.x+3,.025,state.z-ahead);other.rotation.y=state.yaw;renderer.render(scene,camera);}};
