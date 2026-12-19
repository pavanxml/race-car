import test from 'node:test';
import assert from 'node:assert/strict';
import {PeerMotion} from '../app/game/peer-motion.ts';
import {motionSignals} from '../app/game/motion-signals.ts';

test('an outstanding direct link gets time for an answer before relay-only start',()=>{
 let now=0;
 const channel={label:'race-motion',readyState:'connecting',close(){}};
 const pc={createDataChannel:()=>channel,createOffer:()=>new Promise(()=>{}),close(){}};
 const live=new PeerMotion(()=>undefined,()=>{},()=>pc,()=>now);
 live.update([{id:'b',online:true,state:{realtime:1}}],'a');
 assert.equal(live.readyToStart(true),false);
 now=7000;
 assert.equal(live.readyToStart(true),false);
 now=12000;
 assert.equal(live.readyToStart(true),true);
 live.dispose();
});

test('resuming a stalled grid keeps working channels but recycles a silent one',()=>{
 let now=0;
 const sent=[],received=[];
 const channel={label:'race-motion',readyState:'open',bufferedAmount:0,send(data){sent.push(JSON.parse(data));},close(){this.readyState='closed';}};
 const pc={connectionState:'connected',createDataChannel:()=>channel,createOffer:()=>new Promise(()=>{}),close(){this.closed=true;}};
 const state={x:3,z:0,yaw:0,speed:20,progress:0,sequence:1};
 const live=new PeerMotion(()=>state,(_,s)=>received.push(s.sequence),()=>pc,()=>now);
 live.update([{id:'b',online:true,state:{realtime:1}}],'a');
 const deliver=sequence=>channel.onmessage({data:JSON.stringify({kind:'state',t:now,state:{...state,sequence}})});
 live.tick();now=16000;deliver(1);live.tick();
 now+=9800;
 assert.equal(live.active,false,'the relay should cover an interruption');
 live.tick();
 assert.equal(channel.readyState,'open');
 assert.equal(sent.at(-1).t,now,'immediately send the resumed frame');
 deliver(2);
 assert.equal(live.active,true);
 assert.deepEqual(received,[1,2]);
 now+=31000;live.tick();
 assert.ok(pc.closed);
 live.dispose();
});

test('room signalling is bounded and strips unrelated fields',()=>{
 const signal={session:'session',type:'offer',sdp:'v=0',candidates:[{candidate:'candidate:1',sdpMid:'0',sdpMLineIndex:0,secret:'discard'},{candidate:'x'.repeat(601)}],extra:'discard'};
 const filtered=motionSignals({driver:signal,bad:{...signal,sdp:'x'.repeat(6001)}});
 assert.deepEqual({...filtered},{driver:{session:'session',type:'offer',sdp:'v=0',candidates:[{candidate:'candidate:1',sdpMid:'0',sdpMLineIndex:0}]}});
 assert.equal(Object.keys(motionSignals(Object.fromEntries(Array.from({length:50},(_,i)=>['driver'+i,signal])))).length,11);
});

test('live movement drops congested packets, rejects malformed states and cleans up departed peers',async()=>{
 let now=1000;const received=[],sent=[];let options;
 const channel={label:'race-motion',readyState:'open',bufferedAmount:0,send:data=>sent.push(JSON.parse(data)),close(){this.readyState='closed';}};
 const pc={createDataChannel(_name,config){options=config;return channel;},async createOffer(){return {type:'offer',sdp:'v=0'};},async setLocalDescription(){},close(){this.closed=true;}};
 const state={x:3,z:0,yaw:0,speed:40,vx:0,vz:-40,progress:0,sequence:2,frameTime:990};
 const live=new PeerMotion(()=>state,(...args)=>received.push(args),()=>pc,()=>now);
 live.update([{id:'b',online:true,state:{realtime:1}}],'a');await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(options,{ordered:false,maxRetransmits:0});live.tick();assert.equal(sent.filter(m=>m.kind==='state').length,1);assert.equal(sent.find(m=>m.kind==='state').t,990,'use the simulated frame time, not the later send time');
 now+=10;live.tick();assert.equal(sent.filter(m=>m.kind==='state').length,1,'render and timer ticks do not double send');
 channel.bufferedAmount=9000;now+=50;live.tick();assert.equal(sent.filter(m=>m.kind==='state').length,1,'no queue of obsolete movement');
 channel.onmessage({data:JSON.stringify({kind:'state',t:123,state:{...state,x:NaN}})});assert.equal(received.length,0);
 channel.onmessage({data:JSON.stringify({kind:'state',t:123,state:{...state,compound:'invalid'}})});assert.equal(received.length,0,'direct peers cannot inject an invalid render state');
 channel.onmessage({data:JSON.stringify({kind:'state',t:123,state})});assert.equal(received.length,1);assert.equal(received[0][0],'b');assert.ok(live.active);assert.equal(live.readyToStart(true),true);
 live.update([{id:'b',online:false,state:{left:true}}],'a');assert.ok(pc.closed);assert.equal(channel.readyState,'closed');live.dispose();
});

test('unsupported or older clients retain the HTTP fallback',()=>{
 let attempts=0;const live=new PeerMotion(()=>undefined,()=>{},()=>{attempts++;throw new Error('WebRTC unavailable');});
 live.update([{id:'b',online:true,state:{}}],'a');assert.equal(attempts,0);assert.equal(live.active,false);
 live.update([{id:'b',online:true,state:{realtime:1}}],'a');assert.equal(attempts,1);live.tick();assert.equal(live.active,false);live.dispose();
});

test('the grid waits for peer movement after loading, with a bounded relay fallback',()=>{
 let now=0;
 const live=new PeerMotion(()=>undefined,()=>{},()=>{throw new Error('No RTC')},()=>now);
 live.update([{id:'b',online:true,state:{realtime:1}}],'a');
 assert.equal(live.readyToStart(false),false);
 now=12000;
 assert.equal(live.readyToStart(true),false,'time spent loading is not part of the connection deadline');
 now+=4000;
 assert.equal(live.readyToStart(true),false,'a peer can still be connecting');
 now+=2500;
 assert.equal(live.readyToStart(true),true,'the relay can start even without RTC');
 assert.equal(live.readyToStart(false),false,'a driver can withdraw readiness');
 live.dispose();
});
