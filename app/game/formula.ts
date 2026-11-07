import * as THREE from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type {Car} from './data';

function mesh(geo:THREE.BufferGeometry,mat:THREE.Material,x=0,y=0,z=0){const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;return m;}
const box=(w:number,h:number,d:number,mat:THREE.Material,x=0,y=0,z=0)=>mesh(new THREE.BoxGeometry(w,h,d),mat,x,y,z);
function hull(slices:number[][],mat:THREE.Material){const v:number[]=[],ix:number[]=[];for(const [z,w,lo,hi] of slices)for(const [x,y] of [[-w*.72,lo],[-w,lo+.06],[-w*.96,hi-.06],[-w*.65,hi],[w*.65,hi],[w*.96,hi-.06],[w,lo+.06],[w*.72,lo]])v.push(x,y,z);for(let i=0;i<slices.length-1;i++)for(let j=0;j<8;j++){const a=i*8+j,b=i*8+(j+1)%8;ix.push(a,a+8,b,b,a+8,b+8);}for(let j=1;j<7;j++){ix.push(0,j,j+1);const b=(slices.length-1)*8;ix.push(b,b+j+1,b+j);}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(v.flatMap((_,i)=>i%3===0?[v[i]*.5+.5,v[i+2]*.3]:[]),2));g.setIndex(ix);g.computeVertexNormals();return mesh(g,mat);}
function rod(a:THREE.Vector3,b:THREE.Vector3,r:number,mat:THREE.Material){const d=b.clone().sub(a),m=mesh(new THREE.CylinderGeometry(r,r,d.length(),8),mat);m.position.copy(a).add(b).multiplyScalar(.5);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());return m;}
function tube(points:number[][],radius:number,mat:THREE.Material){const path=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p as [number,number,number])));return mesh(new THREE.TubeGeometry(path,40,radius,8,false),mat);}
function decal(text:string,color='#f5f6f0',bg='transparent',width=512,height=128){const c=document.createElement('canvas');c.width=width;c.height=height;const ctx=c.getContext('2d')!;if(bg!=='transparent'){ctx.fillStyle=bg;ctx.fillRect(0,0,width,height);}ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=color;ctx.font=`italic 800 ${Math.floor(height*.7)}px Arial`;ctx.fillText(text,width/2,height/2,width*.92);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return new THREE.MeshStandardMaterial({map:t,transparent:true,roughness:.5,metalness:.15,depthWrite:false,side:THREE.DoubleSide});}
function combine(group:THREE.Group){const buckets=new Map<THREE.Material,THREE.Mesh[]>();for(const child of [...group.children]){if(child instanceof THREE.Mesh&&!child.name&&!Array.isArray(child.material)){const list=buckets.get(child.material)||[];list.push(child);buckets.set(child.material,list);}}for(const [mat,items] of buckets){if(items.length<2)continue;const geometries=items.map(o=>{o.updateMatrix();return o.geometry.clone().applyMatrix4(o.matrix).toNonIndexed();});const merged=mergeGeometries(geometries,false);geometries.forEach(g=>g.dispose());if(!merged)continue;items.forEach(o=>group.remove(o));const m=mesh(merged,mat);group.add(m);}}
export function makeFormula(car:Car,color:string){
 const g=new THREE.Group();
 const paint=new THREE.MeshPhysicalMaterial({color,metalness:.5,roughness:.28,clearcoat:1,clearcoatRoughness:.16});
 const black=new THREE.MeshPhysicalMaterial({color:0x11151a,roughness:.38,metalness:.6,clearcoat:.3});
 const carbonCanvas=document.createElement('canvas');carbonCanvas.width=carbonCanvas.height=64;const cc=carbonCanvas.getContext('2d')!;cc.fillStyle='#1b1d20';cc.fillRect(0,0,64,64);for(let i=0;i<8;i++)for(let j=0;j<8;j++){cc.fillStyle=(i+j)%2?'#282b2e':'#16191c';cc.fillRect(i*8,j*8,7,7);}const carbonTexture=new THREE.CanvasTexture(carbonCanvas);carbonTexture.wrapS=carbonTexture.wrapT=THREE.RepeatWrapping;carbonTexture.repeat.set(7,7);
 const carbon=new THREE.MeshStandardMaterial({map:carbonTexture,color:0x777777,roughness:.54,metalness:.35});
 const rubber=new THREE.MeshStandardMaterial({color:0x111214,roughness:.87});
 const rim=new THREE.MeshStandardMaterial({color:0x333940,metalness:.85,roughness:.32});
 const metal=new THREE.MeshStandardMaterial({color:0x90969d,metalness:1,roughness:.22});
 const accent=new THREE.MeshStandardMaterial({color:0xf1f1df,metalness:.2,roughness:.36});
 const red=new THREE.MeshStandardMaterial({color:0xfa192c,emissive:0xe81115,emissiveIntensity:.55});
 const number=String(7+CARS_INDEX(car.id)*9).padStart(2,'0');
 // Sculpted narrow nose and structural monocoque. The driver sits in an open cockpit.
 g.add(hull([[-2.8,.12,.28,.39],[-2.65,.16,.26,.42],[-2.35,.21,.27,.52],[-1.9,.26,.28,.61],[-1.3,.34,.29,.68],[-.85,.39,.27,.73],[-.48,.41,.27,.71],[.06,.4,.27,.65],[.57,.4,.25,.65],[.9,.35,.24,.7],[1.6,.23,.25,.54],[2.25,.16,.28,.4]],paint));
 // Carbon floor, splitters, venturi tunnels, and rear diffuser vanes.
 g.add(box(1.69,.065,3.4,carbon,0,.205,.25));
 for(const x of [-1,1]){
  g.add(hull([[-.65,.20,.25,.45],[-.32,.37,.26,.67],[.05,.38,.25,.68],[.5,.36,.26,.6],[1.2,.24,.25,.44],[1.7,.11,.24,.36]],paint).translateX(x*.52));
  g.add(box(.37,.16,.09,black,x*.60,.52,-.49));
  const sideAccent=hull([[-.37,.035,.3,.51],[.4,.035,.3,.47],[1.1,.028,.28,.36]],accent);sideAccent.position.x=x*.86;g.add(sideAccent);
  for(let k=0;k<7;k++){const vent=box(.31,.015,.035,black,x*.58,.662-k*.012,.12+k*.10);vent.rotation.y=x*.18;g.add(vent);}
  g.add(box(.035,.12,2.45,carbon,x*.85,.24,.36));
  for(const z of [-1.72,1.73]){
   // Visible double-wishbone suspension and steering tie-rods.
   for(const h of [.32,.53])for(const dz of [-.36,.36])g.add(rod(new THREE.Vector3(x*.30,h,z+dz),new THREE.Vector3(x*1.01,.43,z),.022,carbon));
   g.add(rod(new THREE.Vector3(x*.28,.65,z-.1),new THREE.Vector3(x*1.03,.37,z+.08),.027,black));
   g.add(rod(new THREE.Vector3(x*.32,.40,z-.30),new THREE.Vector3(x*1.05,.43,z-.13),.014,metal));
   const wheel=new THREE.Group();wheel.position.set(x*1.03,.44,z);wheel.name=z<0?'front-wheel':'rear-wheel';
   const profile=[new THREE.Vector2(.28,-.195),new THREE.Vector2(.37,-.19),new THREE.Vector2(.418,-.15),new THREE.Vector2(.438,-.10),new THREE.Vector2(.445,0),new THREE.Vector2(.438,.1),new THREE.Vector2(.418,.15),new THREE.Vector2(.37,.19),new THREE.Vector2(.28,.195)];
   const tire=mesh(new THREE.LatheGeometry(profile,40),rubber);tire.rotation.z=Math.PI/2;wheel.add(tire);
   const inside=mesh(new THREE.CylinderGeometry(.285,.285,.37,32),rim);inside.rotation.z=Math.PI/2;wheel.add(inside);
   const cover=mesh(new THREE.CylinderGeometry(.272,.272,.012,40),black,x*.202,0,0);cover.rotation.z=Math.PI/2;wheel.add(cover);
   const lip=mesh(new THREE.TorusGeometry(.278,.011,8,40),metal,x*.212,0,0);lip.rotation.y=Math.PI/2;wheel.add(lip);
   for(let j=0;j<10;j++){const a=j/10*Math.PI*2;const spoke=box(.015,.23,.022,metal,x*.22,Math.cos(a)*.125,Math.sin(a)*.125);spoke.rotation.x=a;wheel.add(spoke);}
   const hub=mesh(new THREE.CylinderGeometry(.055,.055,.03,12),accent,x*.23,0,0);hub.rotation.z=Math.PI/2;wheel.add(hub);
   const ring=mesh(new THREE.TorusGeometry(.36,.009,5,48),new THREE.MeshStandardMaterial({color:car.shape===2?0xf5df54:car.shape===1?0xf0f0ed:0xf8484e,roughness:.6}),x*.191,0,0);ring.rotation.y=Math.PI/2;wheel.add(ring);
   const tireText=decal('A P E X','#e5dbbd');for(const y of [-.31,.31]){const label=mesh(new THREE.PlaneGeometry(.35,.085),tireText,x*.204,y,0);label.rotation.y=x*Math.PI/2;if(y<0)label.rotation.z=Math.PI;wheel.add(label);}
   combine(wheel);g.add(wheel);
  }
  const mirror=box(.16,.10,.28,paint,x*.60,.85,-.51);g.add(mirror,rod(new THREE.Vector3(x*.34,.71,-.5),mirror.position.clone(),.014,carbon));
 }
 // Engine cover, shark fin, roll hoop air intake, cockpit surround.
 g.add(hull([[.27,.24,.61,.75],[.54,.23,.65,1.02],[.82,.20,.55,.99],[1.13,.15,.43,.82],[1.65,.09,.35,.62],[2.02,.035,.33,.43]],paint));
 g.add(box(.025,.30,1.23,paint,0,.78,1.06));
 const intake=mesh(new THREE.CapsuleGeometry(.1,.13,5,12),black,0,.98,.55);intake.rotation.x=Math.PI/2;g.add(intake);
 const seat=mesh(new THREE.CapsuleGeometry(.21,.25,6,16),black,0,.69,-.03);seat.rotation.x=Math.PI/2;seat.scale.y=.75;g.add(seat);
 // Helmet, tinted visor, shoulders and compact steering wheel.
 const suit=new THREE.MeshStandardMaterial({color:0x222832,roughness:.8});g.add(mesh(new THREE.SphereGeometry(.22,20,12),suit,0,.71,-.03));
 const helmet=mesh(new THREE.SphereGeometry(.16,28,18),accent,0,.89,.03);helmet.scale.set(1,1.12,1);g.add(helmet);
 const visor=mesh(new THREE.SphereGeometry(.164,24,12,Math.PI*.55,Math.PI*.9,Math.PI*.36,Math.PI*.32),new THREE.MeshPhysicalMaterial({color:0x243d4c,metalness:.95,roughness:.1}),0,.9,.03);visor.rotation.y=Math.PI;g.add(visor);
 const helmetStripe=box(.05,.018,.27,paint,0,1.06,.03);g.add(helmetStripe);
 const steering=mesh(new THREE.TorusGeometry(.13,.028,8,16),black,0,.77,-.38);steering.scale.x=1.35;g.add(steering,box(.13,.075,.025,black,0,.78,-.405),box(.08,.045,.005,new THREE.MeshBasicMaterial({color:0x69bcc5}),0,.78,-.423));
 // Continuous halo with central support and rear roll structure.
 g.add(tube([[-.36,.75,.31],[-.35,1.02,.15],[-.28,1.09,-.3],[0,1.1,-.67],[.28,1.09,-.3],[.35,1.02,.15],[.36,.75,.31]],.035,black));
 g.add(rod(new THREE.Vector3(0,1.1,-.67),new THREE.Vector3(0,.68,-.81),.032,black));
 // Four-element front wing with curved endplates and rear DRS plane.
 for(let k=0;k<4;k++){
  const span=2.12-k*.07,wing=box(span,.035,.19, k===0?paint:carbon,0,.20+k*.055,-2.66+k*.15);wing.rotation.x=-.12;g.add(wing);
  for(const x of [-1,1]){const tip=box(.33,.035,.19,paint,x*(span/2-.16),.22+k*.055,-2.66+k*.15);tip.rotation.z=x*.10;g.add(tip);}
 }
 for(const x of [-1,1]){g.add(box(.035,.31,.74,paint,x*1.06,.32,-2.46));g.add(box(.035,.51,.65,paint,x*.65,.85,2.17));g.add(rod(new THREE.Vector3(x*.20,.39,1.82),new THREE.Vector3(x*.36,1.04,2.14),.03,carbon));}
 const rear=box(1.32,.055,.43,paint,0,1.09,2.21);rear.rotation.x=-.12;g.add(rear);g.add(box(1.26,.04,.24,carbon,0,.94,2.04));g.add(box(1.30,.05,.10,accent,0,1.13,2.40));
 for(let i=-3;i<=3;i++){const fin=box(.025,.18,.64,carbon,i*.19,.21,1.98);fin.rotation.x=.12;g.add(fin);}g.add(box(.13,.14,.05,red,0,.40,2.30));
 const exhaust=mesh(new THREE.CylinderGeometry(.06,.06,.23,16),metal,0,.53,2.17);exhaust.rotation.x=Math.PI/2;g.add(exhaust);
 // Original constructor graphics and race numbers, mapped onto real geometry.
 const sponsor=decal(car.brand),num=decal(number,'#f8f8ef'),wordmark=decal('A P E X');
 for(const side of [-1,1]){const label=mesh(new THREE.PlaneGeometry(1.04,.17),sponsor,side*.885,.48,.33);label.rotation.y=side*Math.PI/2;g.add(label);const sideNum=mesh(new THREE.PlaneGeometry(.23,.21),num,side*.25,.76,.83);sideNum.rotation.y=side*Math.PI/2;g.add(sideNum);}
 const noseNum=mesh(new THREE.PlaneGeometry(.28,.31),num,0,.65,-1.57);noseNum.rotation.x=-Math.PI/2+.12;g.add(noseNum);const rearLabel=mesh(new THREE.PlaneGeometry(1.1,.22),wordmark,0,1.128,2.22);rearLabel.rotation.x=-Math.PI/2;g.add(rearLabel);
 const boost=mesh(new THREE.PlaneGeometry(.15,.2),new THREE.MeshBasicMaterial({color:0xff2542,transparent:true,opacity:.8,side:THREE.DoubleSide}),0,.42,2.34);boost.name='boost';boost.visible=false;g.add(boost);
 combine(g);g.userData.formula=true;return g;
}
function CARS_INDEX(id:string){return ['vortex','phantom','strada','spectre','comet','inferno'].indexOf(id);}
