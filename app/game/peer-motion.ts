import type {RemoteSample} from './remote-car';

export type LiveState=RemoteSample&{progress:number;frameTime?:number};
export type MotionSignal={session:string;type:'offer'|'answer';sdp:string;candidates:RTCIceCandidateInit[]};
export type MotionPeer={id:string;online:boolean;state:{left?:boolean;realtime?:number;rtc?:Record<string,MotionSignal>}};
type Link={pc:RTCPeerConnection;channel?:RTCDataChannel;session:string;signal?:MotionSignal;remoteSet:boolean;candidates:number;busy:boolean;created:number;opened?:number;received:number;ping:number;offset?:number;rtt:number};
const validState=(s:LiveState)=>s&&[s.x,s.z,s.yaw,s.speed,s.progress,s.sequence].every(Number.isFinite)&&Number.isSafeInteger(s.sequence)&&s.sequence!>=0&&Math.abs(s.x)<=3000&&Math.abs(s.z)<=3000&&s.speed>=0&&s.speed<=160&&s.progress>=0&&s.progress<=6
 &&[s.vx,s.vz].every(v=>v===undefined||typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=160)
 &&(s.steer===undefined||Number.isFinite(s.steer)&&Math.abs(s.steer)<=.6)&&(s.lift===undefined||Number.isFinite(s.lift)&&s.lift>=0&&s.lift<=.12)
 &&(s.compound===undefined||['soft','medium','hard'].includes(s.compound))&&(s.punctures===undefined||Number.isInteger(s.punctures)&&s.punctures>=0&&s.punctures<=15)
 &&(s.resetId===undefined||Number.isSafeInteger(s.resetId)&&s.resetId>=0)&&[s.held,s.finished,s.inPit,s.reversing,s.boosting].every(v=>v===undefined||typeof v==='boolean');

/** HTTP carries membership/results/signalling; unordered datagrams carry live motion.
 * An old packet must never hold up the next frame. HTTP remains available on networks
 * that cannot establish a direct connection (including restrictive mobile NATs).
 */
export class PeerMotion {
 private lastSent=-Infinity;
 private readySince?:number;
 // Start the shared countdown only once direct movement is flowing. If a
 // network cannot use WebRTC, let the existing room relay take over instead.
 readyToStart(loaded:boolean){
  if(!loaded){this.readySince=undefined;return false;}
  const now=this.now();
  this.readySince??=now;
  // An offer or answer may still be in transit after a slow client loads.
  // Give those links extra time without holding a relay-only room forever.
  const negotiating=this.peers.some(p=>{
   const link=this.links.get(p.id);
   return link&&link.pc.signalingState!=='closed'&&link.received===-Infinity;
  });
  return this.active||now-this.readySince>=(negotiating?12000:6500);
 }
 private links=new Map<string,Link>();private peers:MotionPeer[]=[];private me='';private disposed=false;
 private state:()=>LiveState|undefined;private receive:(id:string,state:LiveState,time:number,received:number)=>void;
 private create:()=>RTCPeerConnection;private now:()=>number;
 constructor(state:()=>LiveState|undefined,receive:(id:string,state:LiveState,time:number,received:number)=>void,
  create:()=>RTCPeerConnection=()=>new RTCPeerConnection({iceServers:[{urls:'stun:stun.cloudflare.com:3478'}]}),now=()=>performance.now()){
  this.state=state;this.receive=receive;this.create=create;this.now=now;
 }
 get signals(){return Object.fromEntries([...this.links].filter(([,l])=>l.signal&&l.channel?.readyState!=='open').map(([id,l])=>[id,l.signal!]));}
 get active(){return this.peers.length>0&&this.peers.every(p=>{const l=this.links.get(p.id);return l?.channel?.readyState==='open'&&this.now()-l.received<500;});}
 update(peers:MotionPeer[],me:string){
  if(this.disposed)return;this.me=me;this.peers=peers.filter(p=>p.id!==me&&!p.state.left&&p.online);
  for(const [id] of this.links)if(!peers.some(p=>p.id===id&&!p.state.left))this.close(id);
  for(const peer of this.peers){
   if(peer.state.realtime!==1)continue;
   let link=this.links.get(peer.id);const signal=peer.state.rtc?.[me];
   if(signal?.type==='offer'&&peer.id<me&&signal.session!==link?.session&&!(link?.channel?.readyState==='open'&&this.now()-link.received<500)){this.close(peer.id);link=this.connect(peer.id,signal.session,false);}
   if(!link&&me<peer.id)link=this.connect(peer.id,crypto.randomUUID(),true);
   if(link&&signal?.session===link.session&&!link.busy)void this.accept(peer.id,link,signal);
  }
 }
 private connect(id:string,session:string,offer:boolean){
  let pc:RTCPeerConnection;try{pc=this.create();}catch{return undefined;}
  const link:Link={pc,session,remoteSet:false,candidates:0,busy:false,created:this.now(),received:-Infinity,ping:-Infinity,rtt:Infinity};this.links.set(id,link);
  const candidates:RTCIceCandidateInit[]=[];
  pc.onicecandidate=e=>{if(e.candidate&&candidates.length<24)candidates.push(e.candidate.toJSON());};
  pc.ondatachannel=e=>this.channel(id,link,e.channel);
  if(offer){try{this.channel(id,link,pc.createDataChannel('race-motion',{ordered:false,maxRetransmits:0}));
   void pc.createOffer().then(async description=>{await pc.setLocalDescription(description);if(this.links.get(id)===link)link.signal={session,type:'offer',sdp:description.sdp!,candidates};}).catch(()=>this.failed(id,link));}catch{this.failed(id,link);}
  }else link.signal={session,type:'answer',sdp:'',candidates};
  return link;
 }
 private async accept(id:string,link:Link,signal:MotionSignal){
  if(link.pc.signalingState==='closed'||!signal.sdp||signal.type===(this.me<id?'offer':'answer'))return;link.busy=true;
  try{
   if(!link.remoteSet){await link.pc.setRemoteDescription({type:signal.type,sdp:signal.sdp});link.remoteSet=true;
    if(signal.type==='offer'){const answer=await link.pc.createAnswer();await link.pc.setLocalDescription(answer);link.signal!.sdp=answer.sdp!;}
   }
   for(const candidate of signal.candidates.slice(link.candidates)){await link.pc.addIceCandidate(candidate);link.candidates++;}
  }catch{this.failed(id,link);}finally{link.busy=false;}
 }
 private channel(id:string,link:Link,channel:RTCDataChannel){
  if(channel.label!=='race-motion'){channel.close();return;}link.channel=channel;
  channel.onmessage=e=>{
   if(this.links.get(id)!==link||typeof e.data!=='string'||e.data.length>4096)return;
   try{const message=JSON.parse(e.data),now=this.now();
    if(message.kind==='ping'&&Number.isFinite(message.t)){if(channel.readyState==='open')channel.send(JSON.stringify({kind:'pong',t:message.t,now}));return;}
    if(message.kind==='pong'&&Number.isFinite(message.t)&&Number.isFinite(message.now)){
     const rtt=now-message.t;if(rtt>=0&&rtt<1000&&rtt<=link.rtt*1.2){link.rtt=rtt;link.offset=now-rtt/2-message.now;}return;
    }
    if(message.kind!=='state'||!Number.isFinite(message.t)||!validState(message.state))return;
    link.received=now;
    // Map the sender's monotonic clock to ours, independently of HTTP/server clocks.
    const time=link.offset===undefined?now:Math.max(now-5000,Math.min(now,message.t+link.offset));
    this.receive(id,message.state,time,now);
   }catch{/* A malformed packet cannot interrupt the render loop. */}
  };
 }
 tick(){
  if(this.disposed)return;
  const now=this.now();
  if(now-this.lastSent<32)return;
  this.lastSent=now;
  let state:LiveState|undefined;
  for(const [id,link] of this.links){
   const channel=link.channel;
   if(channel?.readyState!=='open'){
    if(now-link.created>15000)this.close(id);
    continue;
   }
   // After a render stall a tick can run before queued datagrams. Keep a
   // connected channel alive while the relay covers the gap. Only recycle
   // a genuinely silent channel or a failed transport.
   link.opened??=now;
   const idle=now-Math.max(link.opened,link.received);
   if(idle>30000||link.pc.connectionState==='failed'||link.pc.connectionState==='closed'){
    this.close(id);continue;
   }
   if(channel.bufferedAmount>8192)continue;
   try{
    if(now-link.ping>=1000){link.ping=now;channel.send(JSON.stringify({kind:'ping',t:now}));}
    state??=this.state();if(state){const time=Number.isFinite(state.frameTime)?Math.max(now-5000,Math.min(now,state.frameTime!)):now;channel.send(JSON.stringify({kind:'state',t:time,state}));}
   }catch{this.failed(id,link);}
  }
 }
 private failed(id:string,link:Link){if(this.links.get(id)===link){link.pc.close();link.created=this.now();}}
 private close(id:string){const link=this.links.get(id);this.links.delete(id);if(link){link.channel?.close();link.pc.close();}}
 dispose(){this.disposed=true;for(const [id] of this.links)this.close(id);}
}
