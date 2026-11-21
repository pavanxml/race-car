// Run against a built, LOCAL Worker only: npm start -- --port 8787.
// Identity headers simulate the trusted hosting gateway for disposable test accounts.
import assert from 'node:assert/strict';
const base='http://127.0.0.1:8787',prefix='qa-'+Date.now(),host=prefix+'-host',peer=prefix+'-peer';
let passed=0;
async function request(user,body,path='game',extra={}){const headers={'Content-Type':'application/json',...(user?{'oai-authenticated-user-id':user,'oai-authenticated-user-email':user+'@example.test'}:{}),...extra};let r=await fetch(`${base}/api/${path}`,{headers,...(body?{method:'POST',body:JSON.stringify(body)}:{})});if(r.status===503){console.log('RETRY local Worker transient 503');await r.text();await new Promise(resolve=>setTimeout(resolve,300));r=await fetch(`${base}/api/${path}`,{headers,...(body?{method:'POST',body:JSON.stringify(body)}:{})});}return {status:r.status,data:await r.json()};}
function check(condition,label){assert(condition,label);console.log('PASS',label);passed++;}
let r=await request(null);check(r.status===401,'anonymous save access rejected');
r=await request(host);check(r.status===200&&r.data.profile.credits===15000&&r.data.cars.length===1,'SQLite account and starter car initialized');
await request(peer);
r=await request(host,{action:'name',name:'QA Formula Driver'});check(r.data.profile.name==='QA Formula Driver','profile rename persisted');
r=await request(host,{action:'upgrade',car:'vortex',part:'engine'});check(r.data.profile.credits===12500&&r.data.cars[0].engine===1,'upgrade atomically debits credits');
r=await request(host,{action:'buy',car:'inferno'});check(r.status===400,'unaffordable purchase rejected');
r=await request(host,{action:'paint',car:'vortex',color:'#51d8cb'});check(r.data.cars[0].color==='#51d8cb','livery saved');
r=await request(host,{action:'select',car:'strada'});check(r.status===400,'unowned car selection rejected');
r=await request(host,{action:'name',name:'Injected'},'game',{origin:'https://unrelated.example'});check(r.status===400,'cross-origin mutation rejected');
r=await request(host,{action:'begin',mode:'career',track:'melbourne',event:5,laps:3});check(r.status===400,'locked chapter rejected');
const first=(await request(host,{action:'begin',mode:'career',event:0,track:'melbourne',laps:1})).data;
const second=(await request(host,{action:'begin',mode:'quick',track:'melbourne',laps:1})).data;
r=await request(peer,{action:'finish',id:first.id,result:{time:15,bestLap:15,position:1,drift:0,topSpeed:280}});check(r.status===400,'race ownership enforced');
const created=await request(host,{action:'create',track:'melbourne'},'rooms');const code=created.data.room.id;check(created.status===200&&code.length===6,'multiplayer room created');
r=await request(peer,{action:'join',code},'rooms');check(r.data.peers.length===2,'second driver joins shared room');
r=await request(peer,{action:'start',code},'rooms');check(r.status===400,'only host may start');
await request(host,{action:'ready',code,ready:true},'rooms');await request(peer,{action:'ready',code,ready:true},'rooms');
r=await request(host,{action:'start',code},'rooms');check(r.data.room.status==='loading'&&!r.data.room.starts_at,'host start waits for both renderers');
await request(host,{action:'state',code,state:{x:2,z:-12,yaw:.2,progress:.01,speed:0,ready:true}},'rooms');
r=await request(peer,{action:'state',code,state:{x:5,z:-12,yaw:.2,progress:.01,speed:0,ready:true}},'rooms');
check(r.data.room.status==='racing'&&r.data.room.starts_at>Date.now(),'shared start timestamp established after both ready');
await request(host,{action:'state',code,state:{x:2,z:-12,yaw:.2,progress:.01,speed:22}},'rooms');
r=await request(peer,{action:'poll',code},'rooms');check(r.data.peers.find(p=>p.id===host).state.z===-12,'position updates reach other driver');
r=await request(peer,{action:'begin',mode:'multi',room:code,track:'canyon',laps:1});check(r.data.track==='melbourne'&&r.data.laps===3,'server enforces multiplayer room circuit');
r=await request(host,{action:'finish',id:first.id,result:{time:1,bestLap:1,position:1,drift:0,topSpeed:200}});check(r.status===400,'impossible result rejected');
await new Promise(resolve=>setTimeout(resolve,16000));
const result={time:15,bestLap:15,position:1,drift:600,topSpeed:290};
r=await request(host,{action:'finish',id:first.id,result});check(r.status===200&&r.data.profile.career===1&&r.data.achievements.includes('winner')&&r.data.achievements.includes('drifter'),'result unlocks chapter and achievements');
const balance=r.data.profile.credits;
r=await request(host,{action:'finish',id:first.id,result});check(r.data.profile.credits===balance&&r.data.profile.races===1,'retry does not duplicate reward');
r=await request(host,{action:'finish',id:second.id,result});check(r.status===200&&r.data.profile.races===2,'race history accumulates');
r=await request(host,{action:'buy',car:'comet'});check(r.status===200&&r.data.cars.length===2&&r.data.profile.credits===500,'car purchase atomically debits and grants ownership');
r=await request(host,{action:'select',car:'comet'});check(r.data.profile.selectedCar==='comet','purchased car can be equipped');
r=await request(host);check(r.data.history.length===2&&r.data.profile.selectedCar==='comet','fresh request retrieves saved garage and history');
await request(peer,{action:'leave',code},'rooms');await request(host,{action:'leave',code},'rooms');
console.log(`${passed} API integration checks passed. Test identities: ${prefix}`);
