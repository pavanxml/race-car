import {PitCrew} from './crew';
import * as THREE from 'three';
import {pitTrackT,pitOffset,PIT_SERVICE,SERVICE_SECONDS,type PitStop} from './race-systems';

export class PitLane {
 points:THREE.Vector3[]=[];distances:number[]=[0];length=0;box:THREE.Vector3;yaw:number;
 constructor(public curve:THREE.CatmullRomCurve3){
  for(let i=0;i<=120;i++){const p=this.rawPoint(i/120);if(i){this.length+=p.distanceTo(this.points[i-1]);this.distances.push(this.length);}this.points.push(p);}
  this.box=this.point(PIT_SERVICE);this.yaw=this.heading(PIT_SERVICE);
 }
 private parameter(u:number){const distance=THREE.MathUtils.clamp(u,0,1)*this.length;let i=1;while(i<120&&this.distances[i]<distance)i++;return (i-1+(distance-this.distances[i-1])/(this.distances[i]-this.distances[i-1]))/120;}
 private rawPoint(u:number){const t=pitTrackT(u),p=this.curve.getPointAt(t),d=this.curve.getTangentAt(t),o=pitOffset(u);return p.add(new THREE.Vector3(-d.z*o,.065,d.x*o));}
 point(u:number){return this.rawPoint(this.parameter(u));}
 trackT(u:number){return pitTrackT(this.parameter(u));}
 heading(u:number){const d=this.point(Math.min(1,u+.001)).sub(this.point(Math.max(0,u-.001)));return Math.atan2(-d.x,-d.z);}
 build(scene:THREE.Scene){
  const vertices:number[]=[],indices:number[]=[];
  for(let i=0;i<=120;i++){const p=this.point(i/120),yaw=this.heading(i/120);for(const side of [-1,1])vertices.push(p.x+Math.cos(yaw)*side*7,p.y,p.z-Math.sin(yaw)*side*7);if(i<120){const a=i*2;indices.push(a,a+2,a+1,a+1,a+2,a+3);}}
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geometry.setIndex(indices);geometry.computeVertexNormals();const lane=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:0x434b50,roughness:.88,side:THREE.DoubleSide}));lane.receiveShadow=true;scene.add(lane);
  const white=new THREE.MeshStandardMaterial({color:0xe3e3d9,roughness:.8});const stripe=new THREE.InstancedMesh(new THREE.BoxGeometry(.11,.018,1.5),white,80),dummy=new THREE.Object3D();
  for(let i=0;i<80;i++){const u=(Math.floor(i/2)+.5)/40,p=this.point(u),yaw=this.heading(u),side=i%2?1:-1;dummy.position.set(p.x+Math.cos(yaw)*side*6.8,.083,p.z-Math.sin(yaw)*side*6.8);dummy.rotation.y=yaw;dummy.updateMatrix();stripe.setMatrixAt(i,dummy.matrix);}scene.add(stripe);
  const bay=new THREE.Group();bay.position.copy(this.box);bay.rotation.y=this.yaw;
  const floor=new THREE.Mesh(new THREE.BoxGeometry(6,.025,8),new THREE.MeshStandardMaterial({color:0xa72c32,roughness:.8}));floor.position.y=.015;bay.add(floor);
  for(const z of [-3.8,3.8]){const l=new THREE.Mesh(new THREE.BoxGeometry(5.8,.03,.12),white);l.position.set(0,.04,z);bay.add(l);}
  for(const side of [-1,1]){const l=new THREE.Mesh(new THREE.BoxGeometry(.12,.03,7.7),white);l.position.set(side*2.9,.04,0);bay.add(l);}scene.add(bay);
  const sign=(text:string,u:number,offset:number)=>{const c=document.createElement('canvas');c.width=512;c.height=256;const ctx=c.getContext('2d')!;ctx.fillStyle='#152126';ctx.fillRect(0,0,512,256);ctx.fillStyle='#e6ff93';ctx.textAlign='center';ctx.font='bold 70px Arial';ctx.fillText(text,256,112);ctx.font='bold 35px Arial';ctx.fillText('PIT LANE',256,185);const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;const g=new THREE.Group(),p=this.point(u),y=this.heading(u);g.position.set(p.x+Math.cos(y)*offset,0,p.z-Math.sin(y)*offset);g.rotation.y=y;const panel=new THREE.Mesh(new THREE.BoxGeometry(2.6,1.3,.08),new THREE.MeshStandardMaterial({map,roughness:.7}));panel.position.y=2.2;const pole=new THREE.Mesh(new THREE.CylinderGeometry(.06,.06,2,6),white);pole.position.y=1;g.add(panel,pole);scene.add(g);};sign('80 KM/H',.16,-3.7);sign('PIT EXIT',.89,-3.7);
 }
}

/** Shared geometry and instancing keep fully articulated people affordable on phones. */
export class RacePeople {
 crew:PitCrew;ready:Promise<void>;
 private batches=new Map<string,{mesh:THREE.InstancedMesh;count:number}>();
 private sphere=new THREE.SphereGeometry(1,10,7);private cylinder=new THREE.CylinderGeometry(1,1,1,8);private cube=new THREE.BoxGeometry(1,1,1);
 private root=new THREE.Matrix4();private local=new THREE.Matrix4();private dummy=new THREE.Object3D();private dir=new THREE.Vector3();private up=new THREE.Vector3(0,1,0);private group=new THREE.Group();
 private flags:THREE.Mesh[]=[];private marshal:{p:THREE.Vector3;yaw:number}[]=[];private last=-1;
 constructor(scene:THREE.Scene,public lane:PitLane){
  scene.add(this.group);this.crew=new PitCrew(scene,lane);this.ready=this.crew.ready;
  for(const t of [.16,.35,.57,.77,.93]){const p=lane.curve.getPointAt(t),d=lane.curve.getTangentAt(t);p.add(new THREE.Vector3(-d.z*14,0,d.x*14));this.marshal.push({p,yaw:Math.atan2(d.x,d.z)-Math.PI/2});const flag=new THREE.Mesh(new THREE.PlaneGeometry(.75,.48,5,3),new THREE.MeshStandardMaterial({color:0x46bf71,side:THREE.DoubleSide,roughness:.9}));scene.add(flag);this.flags.push(flag);}
 }
 private part(kind:'sphere'|'cylinder'|'cube',color:number,x:number,y:number,z:number,sx:number,sy:number,sz:number,rx=0,rz=0){
  const key=kind+color;let b=this.batches.get(key);if(!b){const mesh=new THREE.InstancedMesh(this[kind],new THREE.MeshStandardMaterial({color,roughness:color===0x172632?.22:.78,metalness:color===0x172632?.5:0}),256);mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.frustumCulled=false;this.group.add(mesh);b={mesh,count:0};this.batches.set(key,b);}
  this.dummy.position.set(x,y,z);this.dummy.rotation.set(rx,0,rz);this.dummy.scale.set(sx,sy,sz);this.dummy.updateMatrix();this.local.multiplyMatrices(this.root,this.dummy.matrix);b.mesh.setMatrixAt(b.count++,this.local);
 }
 private limb(a:number[],b:number[],radius:number,color:number){
  this.dir.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);const length=this.dir.length();this.dummy.quaternion.setFromUnitVectors(this.up,this.dir.normalize());const e=new THREE.Euler().setFromQuaternion(this.dummy.quaternion);this.part('cylinder',color,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,radius,length,radius,e.x,e.z);
 }
 private human(x:number,z:number,yaw:number,suit:number,kneel:number,reach:number,wave:number,gun=false){
  this.root.compose(new THREE.Vector3(x,.07,z),new THREE.Quaternion().setFromAxisAngle(this.up,yaw),new THREE.Vector3(1,1,1));
  const hip=.91-kneel*.37,shoulder=hip+.47,head=shoulder+.31;
  this.part('sphere',suit,0,hip+.22,-kneel*.11,.25,.34,.15,-kneel*.25);
  this.part('cube',0xf3eee2,0,hip+.34,-.148,.32,.045,.025);
  this.part('cube',0x242a31,0,hip-.04,0,.36,.12,.26);
  for(const side of [-1,1]){
   const foot=[side*.16,.13,kneel*.19],knee=[side*.18,.48-kneel*.2,-kneel*.34];
   this.limb([side*.13,hip,0],knee,.105,suit);this.limb(knee,foot,.085,suit);this.part('cube',0x242a31,foot[0],.09,foot[2]-.07,.19,.17,.34);
   const hand=[side*(.34-reach*.13),shoulder-.43+wave*(side===1?.67:0),-.15-reach*.48];const elbow=[side*.36,shoulder-.23+wave*(side===1?.3:0),-.12-reach*.22];
   this.limb([side*.23,shoulder,0],elbow,.073,suit);this.limb(elbow,hand,.066,suit);this.part('sphere',0x242a31,...hand as [number,number,number],.075,.085,.075);
   if(gun&&side===1)this.part('cube',0x7e858d,hand[0],hand[1],hand[2]-.09,.13,.13,.26);
  }
  this.part('sphere',0xd3aa8a,0,head,-.025,.135,.17,.13);
  this.part('sphere',suit,0,head+.03,.005,.165,.19,.165);
  this.part('sphere',0x172632,0,head+.015,-.13,.137,.078,.06);
  this.part('cube',0xf3eee2,0,head+.17,-.015,.07,.035,.18);
  for(const side of [-1,1])this.part('sphere',0x242a31,side*.16,head,.01,.035,.08,.065);
 }
 dispose(){this.crew.dispose();}
 prewarm(pit:PitStop,car:THREE.Vector3){this.last=-1;this.update(0,pit,car);}
 update(time:number,pit:PitStop,car:THREE.Vector3){
  if(time-this.last<1/30&&time>=this.last)return;this.last=time;this.crew.update(time,pit,car);for(const b of this.batches.values())b.count=0;
  const p=this.lane.box,yaw=this.lane.yaw,near=car.distanceToSquared(p)<180**2;
  if(near&&!this.crew.loaded){
   const service=pit.phase==='service',working=service&&pit.service>.3&&pit.service<3.1,move=service?Math.min(1,pit.service/.55)*Math.max(0,Math.min(1,(3.5-pit.service)/.65)):0;
   for(const side of [-1,1])for(const z of [-1.72,1.73])for(let k=0;k<2;k++){
    const x=side*(move?(k?2.55:1.9):3.9),lz=z+(k?.8:0),wx=p.x+Math.cos(yaw)*x+Math.sin(yaw)*lz,wz=p.z-Math.sin(yaw)*x+Math.cos(yaw)*lz;
    this.human(wx,wz,yaw-side*Math.PI/2,0xc63840,working?.95:.1,working?.9:.1,0,k===0);
    this.root.compose(new THREE.Vector3(wx,.5,wz),new THREE.Quaternion().setFromAxisAngle(this.up,yaw),new THREE.Vector3(1,1,1));
    if(k){this.part('cylinder',0x1c2025,side*.1,0,-.5,.44,.37,.44,0,Math.PI/2);this.part('cylinder',0x7e858d,side*.3,0,-.5,.23,.035,.23,0,Math.PI/2);}
   }
   for(const z of [-3.6,3.6])this.human(p.x+Math.sin(yaw)*z,p.z+Math.cos(yaw)*z,yaw+(z<0?Math.PI:0),0xc63840,service?.7:0,service?.7:.1,0);
   this.root.compose(p,new THREE.Quaternion().setFromAxisAngle(this.up,yaw),new THREE.Vector3(1,1,1));
   for(const z of [-2.7,2.7]){this.part('cube',0x7e858d,0,.15,z,.55,.19,.8);this.part('cylinder',0x7e858d,0,.43,z+(z<0?-.4:.4),.035,.9,.035,z<0?-.7:.7);}
  }
  this.marshal.forEach((m,i)=>{const visible=car.distanceToSquared(m.p)<140**2;this.flags[i].visible=visible;if(!visible)return;const waving=.5+Math.sin(time*2+i)*.3;this.human(m.p.x,m.p.z,m.yaw,0xe57432,0,0,waving);const flag=this.flags[i];flag.position.set(m.p.x+Math.cos(m.yaw)*.8,1.75+Math.sin(time*2+i)*.2,m.p.z-Math.sin(m.yaw)*.8);flag.rotation.set(.2, m.yaw+Math.sin(time*3)*.25,-.25);const pos=flag.geometry.getAttribute('position');for(let j=0;j<pos.count;j++)pos.setZ(j,Math.sin(time*7+pos.getX(j)*7)*.07);pos.needsUpdate=true;});
  for(const b of this.batches.values()){b.mesh.count=b.count;b.mesh.instanceMatrix.needsUpdate=true;}
 }
}
