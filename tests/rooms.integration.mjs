// Real local Worker + SQLite, with independent browser-style cookie jars.
import assert from 'node:assert/strict';
import {TRACKS} from '../app/game/data.ts';
const base='http://127.0.0.1:8787';let passed=0;
const check=(condition,label)=>{assert(condition,label);console.log('PASS',label);passed++;};
function driver(){let cookie='';return {async send(body,extra={}){const response=await fetch(`${base}/api/rooms`,{method:'POST',signal:AbortSignal.timeout(15000),headers:{'Content-Type':'application/json',...(cookie?{cookie}:{}),...extra},body:JSON.stringify(body)});const set=response.headers.get('set-cookie');if(set)cookie=set.split(';')[0];return {status:response.status,data:response.headers.get('content-type')?.includes('application/json')?await response.json():{error:await response.text()},cookie:set};},get cookie(){return cookie;}};}
const a=driver(),b=driver(),stranger=driver();let r=await a.send({action:'create',track:'melbourne',name:'Friend One',car:'vortex',color:'#2266ff'});
check(r.status===200&&r.data.guest,'friend one creates a room without an account');
const code=r.data.room.id,aId=r.data.me;
check(r.cookie.includes('HttpOnly')&&!a.cookie.includes(aId),'guest identity uses an HttpOnly secret separate from public driver ID');
r=await a.send({action:'start',code});check(r.status===400,'a race cannot start with only one driver');
r=await b.send({action:'join',code:` ${code.toLowerCase()} `,name:'Friend Two',car:'comet',color:'#22cc88'});
const bId=r.data.me;check(r.status===200&&r.data.peers.length===2&&aId!==bId,'friend two joins with a separate guest session');
check(r.data.peers.find(p=>p.id===bId).name==='Friend Two'&&r.data.peers.find(p=>p.id===bId).color==='#22cc88','driver name, car and paint are shared');
r=await b.send({action:'join',code});check(r.data.peers.length===2,'repeated join does not duplicate the player');
r=await stranger.send({action:'poll',code,userId:aId});check(r.status===400,'knowing the host ID and room code does not impersonate the host');
r=await b.send({action:'start',code});check(r.status===400,'only the host may start');
r=await a.send({action:'start',code});check(r.status===400,'unready drivers cannot be launched into a race');
await a.send({action:'ready',code,ready:true});await b.send({action:'ready',code,ready:true});
r=await a.send({action:'start',code});check(r.data.room.status==='loading'&&r.data.room.starts_at===null,'host start enters a shared loading grid');
r=await stranger.send({action:'join',code});check(r.status===400,'late joins cannot change the starting grid');
const state={x:15,z:-21,yaw:.2,progress:0,speed:0,vx:0,vz:0,ready:true};
r=await a.send({action:'state',code,state});check(r.data.room.status==='loading','fast device waits for the second device');
r=await b.send({action:'state',code,state:{...state,x:18,ready:false}});check(r.data.room.status==='loading','mobile control setup also delays the start');
r=await b.send({action:'state',code,state:{...state,x:18}});const startsAt=r.data.room.starts_at;
check(r.data.room.status==='racing'&&startsAt>Date.now(),'both ready devices receive one future start timestamp');
const offer={session:'rtc-one',type:'offer',sdp:'v=0\r\n',candidates:[{candidate:'candidate:1 1 UDP 1 127.0.0.1 9000 typ host',sdpMid:'0',sdpMLineIndex:0}]};
await a.send({action:'state',code,state:{...state,realtime:1,rtc:{[bId]:offer,[aId]:{...offer,session:'private-to-a'}}}});
r=await b.send({action:'poll',code});const signalled=r.data.peers.find(p=>p.id===aId).state;
check(signalled.realtime===1&&signalled.rtc[bId]?.session==='rtc-one','room relay delivers direct-motion offers and ICE candidates');
check(Object.keys(signalled.rtc).length===1&&!signalled.rtc[aId],'signalling is returned only to its intended driver');
await a.send({action:'state',code,state:{...state,realtime:1,rtc:{}}});
r=await b.send({action:'poll',code});check(Object.keys(r.data.peers.find(p=>p.id===aId).state.rtc).length===0,'connected peers clear stale signalling instead of remerging it');
r=await a.send({action:'poll',code});check(r.data.room.starts_at===startsAt&&Number.isFinite(r.data.serverNow),'both clients receive the same start and server clock');
r=await a.send({action:'state',code,state:{...state,x:35,z:-42,speed:28,vx:4,vz:-27,punctures:4,progress:.1}});
r=await b.send({action:'poll',code});check(r.data.peers.find(p=>p.id===aId).state.x===35&&r.data.peers.find(p=>p.id===aId).state.vz===-27&&r.data.peers.find(p=>p.id===aId).state.punctures===4,'host movement, velocity and puncture reach friend two');
const captured=Date.now()-120;
r=await a.send({action:'state',code,state:{...state,x:36,z:-44,speed:28,vx:4,vz:-27,sequence:20,held:true,sampledAt:captured,compound:'hard',reversing:true,boosting:true,lift:.12,resetId:2}});
const latest=r.data.peers.find(p=>p.id===aId).state;check(latest.held===true,'a paused driver stays paused on the relay');check(latest.sampledAt===captured&&latest.sequence===20,'source timing survives the relay instead of using the polling time');
check(latest.compound==='hard'&&latest.reversing&&latest.boosting&&latest.lift===.12&&latest.resetId===2,'other clients receive tyre, reverse, DRS, pit lift and reset state');
await a.send({action:'state',code,state:{...state,x:-90,sequence:19,sampledAt:captured-100}});
r=await b.send({action:'poll',code});check(r.data.peers.find(p=>p.id===aId).state.x===36,'late packets cannot move an opponent backwards');
await a.send({action:'poll',code});r=await b.send({action:'poll',code});check(r.data.peers.find(p=>p.id===aId).state.sampledAt===captured,'heartbeats do not turn old positions into fresh movement');
await b.send({action:'state',code,state:{...state,x:32,z:-39,speed:25,progress:.09}});
r=await a.send({action:'poll',code});check(r.data.peers.find(p=>p.id===bId).state.x===32&&r.data.room.starts_at===startsAt,'friend two movement reaches host without resetting start');
r=await b.send({action:'state',code,state:{...state,speed:-1}});check(r.status===400,'invalid movement is rejected');
const protectedProfile=await fetch(`${base}/api/game`,{signal:AbortSignal.timeout(15000),headers:{cookie:a.cookie}});check(protectedProfile.status===401,'room guests do not gain saved profile or garage access');
await a.send({action:'state',code,state:{...state,progress:3,finished:true}});
r=await b.send({action:'poll',code});check(r.data.peers.find(p=>p.id===aId).state.finished,'finish state reaches the other driver');
r=await a.send({action:'state',code,state:{...state,progress:3,finished:true}});check(r.data.ranking.find(p=>p.id===aId).position===1,'repeated finish packets preserve the first finish order');
await a.send({action:'leave',code});r=await b.send({action:'poll',code});check(r.data.room.status==='racing'&&r.data.peers.filter(p=>p.online).length===1&&r.data.peers.find(p=>p.id===aId).state.finished,'a finished driver remains in classification after leaving');
await b.send({action:'state',code,state:{...state,progress:3,finished:true}});
r=await b.send({action:'poll',code});check(r.data.ranking.find(p=>p.id===aId).position===1&&r.data.ranking.find(p=>p.id===bId).position===2,'friend finishing later keeps second place even after the winner leaves');
await b.send({action:'leave',code});
const capacityHost=driver(),guests=Array.from({length:12},driver);r=await capacityHost.send({action:'create',track:'melbourne'});const fullCode=r.data.room.id;
for(let i=0;i<11;i++)await guests[i].send({action:'join',code:fullCode,name:`Grid driver ${i+2}`});r=await guests[11].send({action:'join',code:fullCode});check(r.status===400,'room capacity is enforced at twelve drivers');
await capacityHost.send({action:'ready',code:fullCode,ready:true});for(let i=0;i<11;i++)await guests[i].send({action:'ready',code:fullCode,ready:true});
r=await capacityHost.send({action:'start',code:fullCode});check(r.data.room.status==='loading'&&r.data.peers.length===12,'twelve ready drivers enter the same loading grid');
await capacityHost.send({action:'state',code:fullCode,state});for(let i=0;i<11;i++){r=await guests[i].send({action:'state',code:fullCode,state:{...state,x:20+i*3,steer:.12}});if(i<10)check(r.data.room.status==='loading',`grid waits for remaining driver ${i+3}`);}
check(r.data.room.status==='racing'&&r.data.peers.length===12,'all twelve drivers receive the synchronized race start');
const twelveStart=r.data.room.starts_at;for(let i=0;i<11;i++){r=await guests[i].send({action:'poll',code:fullCode});check(r.data.room.starts_at===twelveStart,`driver ${i+2} has the shared start`);}
// Every observer must receive all eleven opponents through a pass, not only the grid.
const grid=[capacityHost,...guests.slice(0,11)];
for(let frame=0;frame<3;frame++){
 const sent=[];
 for(let i=0;i<grid.length;i++){
  const movement={...state,x:i%2?3:-3,z:30-i*6-frame*(20+i),speed:40+i,vx:0,vz:-(40+i),yaw:0,progress:.1+frame*.01+i*.001,sequence:100+frame,sampledAt:Date.now()};
  const reply=await grid[i].send({action:'state',code:fullCode,state:movement});
  assert.equal(reply.status,200);sent.push({id:reply.data.me,state:movement});
 }
 for(let i=0;i<grid.length;i++){
  const reply=await grid[i].send({action:'poll',code:fullCode});
  const opponents=reply.data.peers.filter(peer=>peer.id!==reply.data.me);
  assert.equal(opponents.length,11);
  for(const peer of opponents){const expected=sent.find(driver=>driver.id===peer.id).state;assert.ok(peer.online);assert.equal(peer.state.x,expected.x);assert.equal(peer.state.z,expected.z);assert.equal(peer.state.sequence,expected.sequence);}
 }
 check(true,`all twelve observers receive overtaking positions, snapshot ${frame+1}`);
}
await capacityHost.send({action:'leave',code:fullCode});for(let i=0;i<11;i++)await guests[i].send({action:'leave',code:fullCode});
r=await capacityHost.send({action:'create',track:'melbourne',laps:1});const waitingCode=r.data.room.id;await guests[0].send({action:'join',code:waitingCode});check(r.data.room.laps===1,'host lap choice is preserved');
await capacityHost.send({action:'leave',code:waitingCode});r=await guests[0].send({action:'poll',code:waitingCode});check(r.data.room.status==='closed','host leaving a waiting lobby closes it for both players');
await guests[0].send({action:'leave',code:waitingCode});
const unrestricted=driver();
for(const track of TRACKS){
 const created=await unrestricted.send({action:'create',track:track.id,name:'New online driver'});
 check(created.status===200&&created.data.room.track===track.id,`a new guest can host ${track.id} without career unlocks`);
 await unrestricted.send({action:'leave',code:created.data.room.id});
}
r=await unrestricted.send({action:'create',track:'not-a-circuit'});check(r.status===400,'online map unlocks still reject unknown tracks');
// A rejected external Origin can restart the local Wrangler proxy; test it last.
r=await b.send({action:'poll',code},{origin:'https://unrelated.example',connection:'close'});check([400,403].includes(r.status),'cross-origin room mutations are rejected');
console.log(`${passed} multiplayer integration checks passed.`);
