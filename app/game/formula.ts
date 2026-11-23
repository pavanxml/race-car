import {compactRacingModel,addRacingDistanceLOD} from './racing-model';
import * as THREE from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type {Car} from './data';
import {contactShadow} from './rendering';
import {RaceDriver} from './driver';
import {addCarBranding} from './car-branding';
import {buildFormulaModel,formulaAssetsReady} from './formula-model';

function mesh(geo:THREE.BufferGeometry,mat:THREE.Material,x=0,y=0,z=0){const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;return m;}
const box=(w:number,h:number,d:number,mat:THREE.Material,x=0,y=0,z=0)=>mesh(new THREE.BoxGeometry(w,h,d),mat,x,y,z);
function hull(slices:number[][],mat:THREE.Material){
 const v:number[]=[],uv:number[]=[],ix:number[]=[],rings=24,steps=(slices.length-1)*4;
 const spline=(a:number,b:number,c:number,d:number,t:number)=>.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t);
 for(let i=0;i<=steps;i++){
  const f=i/steps*(slices.length-1),k=Math.min(slices.length-2,Math.floor(f)),t=f-k;
  const values=[0,1,2,3].map(n=>spline(slices[Math.max(0,k-1)][n],slices[k][n],slices[k+1][n],slices[Math.min(slices.length-1,k+2)][n],t));
  const [z,w,lo,hi]=values;
  for(let j=0;j<=rings;j++){const a=j/rings*Math.PI*2,c=Math.cos(a),s=Math.sin(a);v.push(Math.sign(c)*Math.pow(Math.abs(c),.58)*Math.max(.01,w),(lo+hi)*.5+Math.sign(s)*Math.pow(Math.abs(s),.65)*(hi-lo)*.5,z);uv.push(j/rings,i/steps);}
 }
 for(let i=0;i<steps;i++)for(let j=0;j<rings;j++){const a=i*(rings+1)+j,b=a+1,c=a+rings+1;ix.push(a,b,c,b,c+1,c);}
 for(let j=1;j<rings-1;j++){ix.push(0,j+1,j);const b=steps*(rings+1);ix.push(b,b+j,b+j+1);}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(v,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setIndex(ix);geo.computeVertexNormals();return mesh(geo,mat);
}

// Closed, cambered aerodynamic sections, swept across the span instead of box wings.
function airfoil(span:number,chord:number,lift:number,material:THREE.Material,sweep=0){
 const v:number[]=[],uv:number[]=[],indices:number[]=[],sections=24,ring=24;
 for(let i=0;i<=sections;i++){const x=(i/sections-.5)*span,bend=Math.pow(Math.abs(x)/(span/2),3)*lift;
  for(let j=0;j<=ring;j++){const a=j/ring*Math.PI*2,u=(1-Math.cos(a))*.5;const thickness=.06*chord*Math.sin(a)*(1-u*.6);v.push(x,bend+Math.sin(u*Math.PI)*chord*.13+thickness,(u-.5)*chord+Math.pow(x/(span/2),2)*sweep);uv.push(i/sections,u);}}
 for(let i=0;i<sections;i++)for(let j=0;j<ring;j++){const a=i*(ring+1)+j,b=a+ring+1;indices.push(a,a+1,b,a+1,b+1,b);}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(v,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setIndex(indices);geo.computeVertexNormals();return mesh(geo,material);
}
function rod(a:THREE.Vector3,b:THREE.Vector3,r:number,mat:THREE.Material){const d=b.clone().sub(a),m=mesh(new THREE.CylinderGeometry(r,r,d.length(),8),mat);m.position.copy(a).add(b).multiplyScalar(.5);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());return m;}
function tube(points:number[][],radius:number,mat:THREE.Material){const path=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p as [number,number,number])));return mesh(new THREE.TubeGeometry(path,40,radius,8,false),mat);}
function decal(text:string,color='#f5f6f0',bg='transparent',width=512,height=128){const c=document.createElement('canvas');c.width=width;c.height=height;const ctx=c.getContext('2d')!;if(bg!=='transparent'){ctx.fillStyle=bg;ctx.fillRect(0,0,width,height);}ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=color;ctx.font=`italic 800 ${Math.floor(height*.7)}px Arial`;ctx.fillText(text,width/2,height/2,width*.92);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return new THREE.MeshStandardMaterial({map:t,transparent:true,roughness:.5,metalness:.15,depthWrite:false,side:THREE.DoubleSide});}
function combine(group:THREE.Group){const buckets=new Map<THREE.Material,THREE.Mesh[]>();for(const child of [...group.children]){if(child instanceof THREE.Mesh&&!child.name&&!Array.isArray(child.material)){const list=buckets.get(child.material)||[];list.push(child);buckets.set(child.material,list);}}for(const [mat,items] of buckets){if(items.length<2)continue;const geometries=items.map(o=>{o.updateMatrix();const copy=o.geometry.clone().applyMatrix4(o.matrix);if(!copy.index)return copy;const expanded=copy.toNonIndexed();copy.dispose();return expanded;});const merged=mergeGeometries(geometries,false);geometries.forEach(g=>g.dispose());if(!merged)continue;items.forEach(o=>{group.remove(o);o.geometry.dispose();});const m=mesh(merged,mat);group.add(m);}}
export function makeFormula(car:Car,color:string,detail:'full'|'race'|'remote'='full'){
 const g=new THREE.Group();g.scale.x=.9;
 const paint=new THREE.MeshPhysicalMaterial({color:new THREE.Color(color).multiplyScalar(.72),metalness:.38,roughness:.26,clearcoat:.65,clearcoatRoughness:.15,envMapIntensity:.6});
 paint.name='car-paint';
 const black=new THREE.MeshPhysicalMaterial({color:0x11151a,roughness:.38,metalness:.6,clearcoat:.3});
 const carbonCanvas=document.createElement('canvas');carbonCanvas.width=carbonCanvas.height=64;const cc=carbonCanvas.getContext('2d')!;cc.fillStyle='#1b1d20';cc.fillRect(0,0,64,64);for(let i=0;i<8;i++)for(let j=0;j<8;j++){cc.fillStyle=(i+j)%2?'#282b2e':'#16191c';cc.fillRect(i*8,j*8,7,7);}const carbonTexture=new THREE.CanvasTexture(carbonCanvas);carbonTexture.wrapS=carbonTexture.wrapT=THREE.RepeatWrapping;carbonTexture.repeat.set(7,7);
 const carbon=new THREE.MeshStandardMaterial({map:carbonTexture,color:0x777777,roughness:.54,metalness:.35});
 const rubberCanvas=document.createElement('canvas');rubberCanvas.width=rubberCanvas.height=128;const rc=rubberCanvas.getContext('2d')!;rc.fillStyle='#969696';rc.fillRect(0,0,128,128);for(let j=0;j<128;j++){rc.fillStyle=`rgb(${115+(j*37%55)},${115+(j*37%55)},${115+(j*37%55)})`;rc.fillRect(0,j,128,1);}const rubberMap=new THREE.CanvasTexture(rubberCanvas);rubberMap.wrapS=rubberMap.wrapT=THREE.RepeatWrapping;
 const rubber=new THREE.MeshStandardMaterial({color:0x191a1c,roughness:.81,bumpMap:rubberMap,bumpScale:.003});
 const rim=new THREE.MeshStandardMaterial({color:0x333940,metalness:.85,roughness:.32});
 const metal=new THREE.MeshStandardMaterial({color:0x90969d,metalness:1,roughness:.22});
 const accent=new THREE.MeshStandardMaterial({color:0xf1f1df,metalness:.2,roughness:.36});
 const red=new THREE.MeshStandardMaterial({color:0xfa192c,emissive:0xe81115,emissiveIntensity:.55});
 const number=String(7+CARS_INDEX(car.id)*9).padStart(2,'0');
 // Sculpted narrow nose and structural monocoque. The driver sits in an open cockpit.
 g.add(hull([[-2.8,.10,.28,.36],[-2.65,.13,.26,.39],[-2.35,.17,.27,.48],[-1.9,.22,.28,.56],[-1.3,.30,.29,.65],[-.85,.34,.27,.70],[-.48,.35,.27,.69]],paint));
 // An actual open cockpit: side walls and a recessed carbon tub, never a solid hood through the driver.
 g.add(hull([[.38,.34,.25,.65],[.9,.32,.24,.7],[1.6,.22,.25,.54],[2.25,.14,.28,.4]],paint));
 for(const side of [-1,1]){
  const wall=hull([[-.48,.055,.28,.69],[-.23,.048,.28,.68],[.05,.052,.27,.66],[.38,.055,.25,.65]],paint);wall.position.x=side*.31;g.add(wall);
 }
 g.add(box(.52,.05,.90,carbon,0,.36,-.03));
 g.add(tube([[-.31,.69,-.48],[-.33,.68,-.12],[-.30,.67,.26],[0,.68,.38],[.30,.67,.26],[.33,.68,-.12],[.31,.69,-.48]],.024,carbon));
 // Carbon floor, splitters, venturi tunnels, and rear diffuser vanes.
 g.add(box(1.69,.065,3.4,carbon,0,.205,.25));
 for(const x of [-1,1]){
  g.add(hull([[-.65,.20,.25,.45],[-.32,.37,.26,.67],[.05,.38,.25,.68],[.5,.36,.26,.6],[1.2,.24,.25,.44],[1.7,.11,.24,.36]],paint).translateX(x*(car.shape===1?.55:car.shape===2?.50:.52)));
  g.add(box(.37,.16,.09,black,x*.60,.52,-.49));
  const sideAccent=hull([[-.37,.035,.3,.51],[.4,.035,.3,.47],[1.1,.028,.28,.36]],accent);sideAccent.position.x=x*.86;g.add(sideAccent);
  for(let k=0;k<7;k++){const vent=box(.31,.015,.035,black,x*.58,.662-k*.012,.12+k*.10);vent.rotation.y=x*.18;g.add(vent);}
  g.add(box(.035,.12,2.45,carbon,x*.85,.24,.36));
  for(const z of [-1.72,1.73]){
   // Visible double-wishbone suspension and steering tie-rods.
   for(const h of [.32,.53])for(const dz of [-.36,.36])g.add(rod(new THREE.Vector3(x*.30,h,z+dz),new THREE.Vector3(x*1.01,.43,z),.022,carbon));
   g.add(rod(new THREE.Vector3(x*.28,.65,z-.1),new THREE.Vector3(x*1.03,.37,z+.08),.027,black));
   g.add(rod(new THREE.Vector3(x*.32,.40,z-.30),new THREE.Vector3(x*1.05,.43,z-.13),.014,metal));
   const wheel=new THREE.Group();wheel.position.set(x*1.03,.44,z);wheel.name=z<0?'front-wheel':'rear-wheel';wheel.userData.tireIndex=(x<0?0:2)+(z<0?0:1);
   const profile=[new THREE.Vector2(.28,-.195),new THREE.Vector2(.37,-.19),new THREE.Vector2(.418,-.15),new THREE.Vector2(.438,-.10),new THREE.Vector2(.445,0),new THREE.Vector2(.438,.1),new THREE.Vector2(.418,.15),new THREE.Vector2(.37,.19),new THREE.Vector2(.28,.195)];
   const tire=mesh(new THREE.LatheGeometry(profile,40),rubber);tire.name='tire-rubber';tire.rotation.z=Math.PI/2;wheel.add(tire);
   const inside=mesh(new THREE.CylinderGeometry(.285,.285,.37,32),rim);inside.rotation.z=Math.PI/2;wheel.add(inside);
   if(detail==='full'){
   const disc=mesh(new THREE.CylinderGeometry(.235,.235,.018,36),metal,-x*.17,0,0);disc.rotation.z=Math.PI/2;wheel.add(disc);const caliper=box(.055,.18,.09,carbon,-x*.19,.13,-.13);wheel.add(caliper);
   const cover=mesh(new THREE.CylinderGeometry(.272,.272,.012,40),black,x*.202,0,0);cover.rotation.z=Math.PI/2;wheel.add(cover);
   const lip=mesh(new THREE.TorusGeometry(.278,.011,8,40),metal,x*.212,0,0);lip.rotation.y=Math.PI/2;wheel.add(lip);
   for(let j=0;j<(detail==='full'?10:0);j++){const a=j/10*Math.PI*2;const spoke=box(.015,.23,.022,metal,x*.22,Math.cos(a)*.125,Math.sin(a)*.125);spoke.rotation.x=a;wheel.add(spoke);}
   const hub=mesh(new THREE.CylinderGeometry(.055,.055,.03,12),accent,x*.23,0,0);hub.rotation.z=Math.PI/2;wheel.add(hub);
   const ring=mesh(new THREE.TorusGeometry(.36,.009,5,48),new THREE.MeshStandardMaterial({color:car.shape===2?0xf5df54:car.shape===1?0xf0f0ed:0xf8484e,roughness:.6}),x*.191,0,0);ring.material.userData.compoundRing=true;ring.rotation.y=Math.PI/2;wheel.add(ring);
   const tireText=decal('A P E X','#e5dbbd');for(const y of detail==='full'?[-.31,.31]:[]){const label=mesh(new THREE.PlaneGeometry(.35,.085),tireText,x*.204,y,0);label.rotation.y=x*Math.PI/2;if(y<0)label.rotation.z=Math.PI;wheel.add(label);}
   }
   combine(wheel);const spin=new THREE.Group();spin.name='wheel-spin';for(const part of [...wheel.children])if(part.name!=='tire-rubber')spin.add(part);wheel.add(spin);g.add(wheel);
  }
  const mirror=hull([[-.67,.055,.79,.84],[-.61,.075,.77,.86],[-.43,.065,.78,.85],[-.39,.04,.79,.84]],paint);mirror.position.x=x*.64;g.add(mirror,rod(new THREE.Vector3(x*.34,.69,-.5),new THREE.Vector3(x*.64,.80,-.51),.012,carbon));
  const mirrorGlass=mesh(new THREE.PlaneGeometry(.105,.045),new THREE.MeshStandardMaterial({color:0xb4c0cb,metalness:1,roughness:.08}),x*.64,.815,-.385);g.add(mirrorGlass);
 }
 // Engine cover, shark fin, roll hoop air intake, cockpit surround.
 g.add(hull([[.27,.24,.61,.75],[.54,.23,.65,1.02],[.82,.20,.55,.99],[1.13,.15,.43,.82],[1.65,.09,.35,.62],[2.02,.035,.33,.43]],paint));
 g.add(box(.025,.30,1.23,paint,0,.78,1.06));
 const intake=mesh(new THREE.CapsuleGeometry(.1,.13,5,12),black,0,.98,.55);intake.rotation.x=Math.PI/2;g.add(intake);
 const seat=box(.32,.33,.08,black,0,.56,.18);seat.rotation.x=-.16;g.add(seat,box(.31,.07,.38,black,0,.40,-.03));
 // Helmet, tinted visor, shoulders and compact steering wheel.
 const suit=new THREE.MeshStandardMaterial({color,roughness:.88});const shoulders=mesh(new THREE.SphereGeometry(.22,20,12),suit,0,.71,-.03);shoulders.name='fallback-driver-body';shoulders.scale.set(1,.78,.72);g.add(shoulders);const driverHead=new THREE.Group();driverHead.name='driver-head';driverHead.position.set(0,.89,.03);g.add(driverHead);
 const helmet=mesh(new THREE.SphereGeometry(.145,32,18,0,Math.PI*2,0,1.08),accent);helmet.scale.set(1,1.12,1.12);driverHead.add(helmet);
 const helmetBack=mesh(new THREE.SphereGeometry(.145,32,18,-Math.PI/4,Math.PI*1.5,.95,1.7),accent);helmetBack.scale.set(1,1.12,1.12);driverHead.add(helmetBack);
 const chin=mesh(new THREE.SphereGeometry(.145,28,10,Math.PI,Math.PI,1.9,.65),accent);chin.scale.set(1,1.12,1.15);driverHead.add(chin);
 const visor=mesh(new THREE.SphereGeometry(.149,28,12,Math.PI*1.25,Math.PI*.5,1.07,.86),new THREE.MeshPhysicalMaterial({color:0x809da7,transparent:true,opacity:detail==='full'?.27:.85,metalness:.15,roughness:.08,depthWrite:false}));visor.scale.set(1,1.12,1.13);driverHead.add(visor);
 const helmetStripe=box(.05,.018,.27,paint,0,1.06,.03);helmetStripe.position.set(0,.17,0);driverHead.add(helmetStripe);
 const steering=new THREE.Group();steering.name='driver-wheel';steering.position.set(0,.77,-.42);g.add(steering);
 const rimWheel=mesh(new THREE.TorusGeometry(.135,.024,8,24),black);rimWheel.scale.set(1.5,.72,1);steering.add(rimWheel,box(.22,.135,.035,carbon));for(const side of [-1,1]){const paddle=box(.055,.14,.012,metal,side*.14,.015,-.042);paddle.rotation.z=side*.12;steering.add(paddle);}
 const dashCanvas=document.createElement('canvas');dashCanvas.width=256;dashCanvas.height=128;const dashContext=dashCanvas.getContext('2d')!,dashTexture=new THREE.CanvasTexture(dashCanvas);dashTexture.colorSpace=THREE.SRGBColorSpace;
 const display=mesh(new THREE.PlaneGeometry(.17,.085),new THREE.MeshBasicMaterial({map:dashTexture}),0,.017,.022);display.name='wheel-display';let previous='';display.userData.update=(gear:number,speed:number,rpm:number)=>{const key=gear+':'+speed+':'+Math.floor(rpm*12);if(key===previous)return;previous=key;dashContext.fillStyle='#071214';dashContext.fillRect(0,0,256,128);dashContext.textAlign='center';dashContext.fillStyle='#edf6e9';dashContext.font='bold 76px monospace';dashContext.fillText(gear<0?'R':String(gear),70,100);dashContext.font='30px monospace';dashContext.fillStyle='#9fe4cf';dashContext.fillText(String(speed).padStart(3,'0'),180,80);for(let i=0;i<12;i++){dashContext.fillStyle=i<rpm*12?(i>8?'#76baff':i>5?'#ff5c42':'#8fda6c'):'#263134';dashContext.fillRect(i*21+2,5,16,9);}dashTexture.needsUpdate=true;};display.userData.update(1,0,0);steering.add(display);
 for(const side of [-1,1]){
  steering.add(box(.05,.075,.05,black,side*.185,-.005,0));
  for(let i=0;i<3;i++)steering.add(mesh(new THREE.SphereGeometry(.012,8,6),new THREE.MeshStandardMaterial({color:[0xe7413c,0x66a8de,0xe3c65b][i]}),side*(.115+i*.02),-.04,.028));
  const upper=new THREE.Vector3(side*.19,.72,-.06),elbow=new THREE.Vector3(side*.24,.65,-.22),hand=new THREE.Vector3(side*.18,.77,-.39);
  const upperArm=rod(upper,elbow,.064,suit),forearm=rod(elbow,hand,.055,suit);upperArm.name=forearm.name='fallback-driver-arm';g.add(upperArm,forearm);const glove=mesh(new THREE.SphereGeometry(.065,14,10),accent,side*.18,0,.025);glove.name='fallback-driver-glove';glove.scale.set(.75,1,1);steering.add(glove);
 }
 // Continuous halo with central support and rear roll structure.
 g.add(tube([[-.36,.75,.31],[-.35,1.02,.15],[-.28,1.09,-.3],[0,1.1,-.67],[.28,1.09,-.3],[.35,1.02,.15],[.36,.75,.31]],.035,black));
 g.add(rod(new THREE.Vector3(0,1.1,-.67),new THREE.Vector3(0,.68,-.81),.032,black));
 // Four-element front wing with curved endplates and rear DRS plane.
 for(let k=0;k<4;k++){
  const wing=airfoil(2.15-k*.06,.25-k*.025,.07+k*.016,k===0?paint:carbon,.10);wing.position.set(0,.18+k*.05,-2.66+k*.13);wing.rotation.x=-.1-k*.04;g.add(wing);
 }
 for(const x of [-1,1]){const end=hull([[-2.82,.025,.17,.35],[-2.6,.026,.17,.44],[-2.25,.026,.19,.45],[-2.12,.015,.24,.36]],paint);end.position.x=x*1.06;g.add(end);const rearEnd=hull([[1.91,.025,.64,1.03],[2.1,.025,.60,1.14],[2.46,.025,.72,1.2],[2.53,.015,.83,1.13]],paint);rearEnd.position.x=x*.69;g.add(rearEnd);g.add(rod(new THREE.Vector3(x*.20,.39,1.82),new THREE.Vector3(x*.36,1.04,2.14),.03,carbon));}
 const rear=airfoil(1.38,.47,.07,paint,.025);rear.position.set(0,1.06,2.23);rear.rotation.x=-.19;g.add(rear);const drs=airfoil(1.35,.22,.04,carbon);drs.position.set(0,1.17,2.43);drs.rotation.x=-.34;drs.name='drs-wing';g.add(drs);const beam=airfoil(1.2,.24,.06,carbon);beam.position.set(0,.73,2.06);g.add(beam);
 for(let i=-3;i<=3;i++){const fin=box(.025,.18,.64,carbon,i*.19,.21,1.98);fin.rotation.x=.12;g.add(fin);}g.add(box(.13,.14,.05,red,0,.40,2.30));
 const exhaust=mesh(new THREE.CylinderGeometry(.06,.06,.23,16),metal,0,.53,2.17);exhaust.rotation.x=Math.PI/2;g.add(exhaust);
 // Original constructor graphics and race numbers, mapped onto real geometry.
 const sponsor=decal(car.brand),num=decal(number,'#f8f8ef'),wordmark=decal('A P E X');
 for(const side of [-1,1]){const label=mesh(new THREE.PlaneGeometry(1.04,.17),sponsor,side*.885,.48,.33);label.rotation.y=side*Math.PI/2;g.add(label);const sideNum=mesh(new THREE.PlaneGeometry(.23,.21),num,side*.25,.76,.83);sideNum.rotation.y=side*Math.PI/2;g.add(sideNum);}
 const noseNum=mesh(new THREE.PlaneGeometry(.28,.31),num,0,.65,-1.57);noseNum.rotation.x=-Math.PI/2+.12;g.add(noseNum);const rearLabel=mesh(new THREE.PlaneGeometry(1.1,.22),wordmark,0,1.128,2.22);rearLabel.rotation.x=-Math.PI/2;g.add(rearLabel);
 const boost=mesh(new THREE.PlaneGeometry(.15,.2),new THREE.MeshBasicMaterial({color:0xff2542,transparent:true,opacity:.8,side:THREE.DoubleSide}),0,.42,2.34);boost.name='boost';boost.visible=false;g.add(boost);
 combine(g);g.add(contactShadow());g.userData.formula=true;g.userData.modelId=car.id;g.userData.liveryColor=color;g.userData.assetStatus='loading';if(detail==='full')g.userData.driver=new RaceDriver(g,driverHead);g.userData.modelReady=installDetailedFormula(g,car,detail);return g;
}
function CARS_INDEX(id:string){return ['vortex','phantom','strada','spectre','comet','inferno'].indexOf(id);}

/** Deflate only the rubber; the metal rim remains circular and continues turning. */
export function showTireDamage(car:THREE.Group,mask:number){
 for(const wheel of car.children){if(wheel.userData.tireIndex===undefined)continue;const rubber=wheel.getObjectByName('tire-rubber');if(!rubber)continue;const flat=Boolean(mask&(1<<wheel.userData.tireIndex));const axis=rubber.userData.deflateAxis??'x';rubber.scale.set(1,1,1);rubber.scale[axis as 'x'|'y']=flat?.74:1;rubber.position.y=flat?-(wheel.userData.wheelRadius??.445)*.26:0;}
}

function discardParts(group:THREE.Object3D,retained:THREE.Object3D){
 const keepGeometry=new Set<THREE.BufferGeometry>(),keepMaterial=new Set<THREE.Material>(),keepTexture=new Set<THREE.Texture>();
 retained.traverse(o=>{if(o instanceof THREE.Mesh){keepGeometry.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material]){keepMaterial.add(m);for(const value of Object.values(m))if(value instanceof THREE.Texture)keepTexture.add(value);}}});
 const geometry=new Set<THREE.BufferGeometry>(),materials=new Set<THREE.Material>(),textures=new Set<THREE.Texture>();
 group.traverse(o=>{if(o instanceof THREE.Mesh){geometry.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material]){materials.add(m);for(const value of Object.values(m))if(value instanceof THREE.Texture)textures.add(value);}}});
 geometry.forEach(x=>{if(!keepGeometry.has(x))x.dispose();});materials.forEach(x=>{if(!keepMaterial.has(x))x.dispose();});textures.forEach(x=>{if(!keepTexture.has(x))x.dispose();});
}
async function installDetailedFormula(car:THREE.Group,spec:Car,detail:'full'|'race'|'remote'){
 try{
  await formulaAssetsReady();await car.userData.driver?.ready;
  if(car.userData.modelDisposed)return;
  const asset=buildFormulaModel(spec,car.userData.liveryColor,detail);if(!asset)throw new Error('Formula model unavailable');
  addCarBranding(asset,spec);if(detail!=='full')compactRacingModel(asset);
  const cockpit=new THREE.Group();cockpit.name='driver-cockpit';cockpit.scale.setScalar(.83);cockpit.position.z=-.316;
  for(const child of [...car.children])if(['seated-driver','driver-head','driver-wheel'].includes(child.name)||child.name.startsWith('fallback-driver-'))cockpit.add(child);
  const steering=asset.getObjectByName('asset-steering');
  if(detail==='full'&&steering){
   const oldWheel=cockpit.getObjectByName('driver-wheel'),display=oldWheel?.getObjectByName('wheel-display');
   if(display){display.removeFromParent();display.scale.setScalar(.83);display.position.set(0,.014,.028);display.rotation.x=-Math.PI/12;steering.add(display);}
   if(oldWheel){oldWheel.removeFromParent();discardParts(oldWheel,cockpit);}
   steering.name='driver-wheel';steering.position.y+=.039;
  }
  const old=new THREE.Group();for(const child of [...car.children])old.add(child);discardParts(old,cockpit);
  car.scale.setScalar(1);for(const child of [...asset.children])car.add(child);
  if(detail!=='race')for(const wheel of car.children)if(wheel.userData.tireIndex!==undefined){const ringMaterial=new THREE.MeshStandardMaterial({color:0xff5058,roughness:.7});ringMaterial.userData.compoundRing=true;const ring=new THREE.Mesh(new THREE.TorusGeometry(.29,.0055,6,48),ringMaterial);ring.rotation.y=Math.PI/2;ring.position.x=Math.sign(wheel.position.x)*.178;wheel.add(ring);}

  if(detail==='full')car.add(cockpit);else discardParts(cockpit,new THREE.Group());car.add(contactShadow());car.userData.assetStatus='detailed';car.userData.wheelRadius=.36;if(detail!=='full')addRacingDistanceLOD(car);
 }catch(error){car.userData.assetStatus='fallback';console.warn('Detailed Formula asset could not load',error);}
}
