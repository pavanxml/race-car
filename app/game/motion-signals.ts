/** Bound untrusted signalling before storing it alongside room membership. */
export function motionSignals(value:unknown){
 const result:Record<string,{session:string;type:'offer'|'answer';sdp:string;candidates:{candidate:string;sdpMid:string|null;sdpMLineIndex:number|null}[]}>=Object.create(null);
 if(!value||typeof value!=='object'||Array.isArray(value))return result;
 for(const [id,signal] of Object.entries(value).slice(0,11)){
  if(!/^[a-zA-Z0-9_-]{1,80}$/.test(id)||!signal||typeof signal!=='object')continue;
  const s=signal as any;
  if(typeof s.session!=='string'||s.session.length>80||!['offer','answer'].includes(s.type)||typeof s.sdp!=='string'||s.sdp.length>6000||!Array.isArray(s.candidates))continue;
  const candidates=s.candidates.slice(0,24).filter((c:any)=>c&&typeof c.candidate==='string'&&c.candidate.length<=600&&(c.sdpMid===null||typeof c.sdpMid==='string'&&c.sdpMid.length<=40)&&(c.sdpMLineIndex===null||Number.isInteger(c.sdpMLineIndex)&&c.sdpMLineIndex>=0&&c.sdpMLineIndex<10)).map((c:any)=>({candidate:c.candidate,sdpMid:c.sdpMid,sdpMLineIndex:c.sdpMLineIndex}));
  result[id]={session:s.session,type:s.type,sdp:s.sdp,candidates};
 }
 return result;
}
