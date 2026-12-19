import {env} from 'cloudflare:workers';
import {CARS,TRACKS} from '../../game/data';
import {roomIdentity} from './identity';
import {ROOM_CAPACITY,ROOM_LAPS} from '../../game/multiplayer';
import {motionSignals} from '../../game/motion-signals';
export const dynamic='force-dynamic';
const json=(x:unknown,status=200,cookie:string|null=null)=>Response.json(x,{status,headers:{'Cache-Control':'no-store',...(cookie?{'Set-Cookie':cookie}:{})}});
export async function POST(req:Request){let cookie:string|null=null;try{
 const origin=req.headers.get('origin');if(origin&&origin!==new URL(req.url).origin)throw new Error('Invalid origin');
 const db=env.DB;if(!db)throw new Error('Database unavailable');
 const b=await req.json() as any,now=Date.now();
 if(!['create','join','poll','ready','start','state','leave'].includes(b.action))throw new Error('Unknown room action');
 const identity=await roomIdentity(req,db,b.action==='create'||b.action==='join');cookie=identity.cookie;const id=identity.id;
 const p=identity.guest?{name:typeof b.name==='string'&&b.name.trim().length>=2?b.name.trim().slice(0,24):'Guest driver',selected_car:CARS.some(c=>c.id===b.car)?b.car:'vortex',color:/^#[0-9a-f]{6}$/i.test(b.color)?b.color:CARS[0].color}:await db.prepare('SELECT p.name,p.selected_car,c.color FROM profiles p JOIN cars c ON p.id=c.user_id AND p.selected_car=c.car_id WHERE p.id=?').bind(id).first<any>();
 if(!p)throw new Error('Load your profile first');
 if(b.action==='create'||b.action==='join'){if(CARS.some(c=>c.id===b.car))p.selected_car=b.car;if(/^#[0-9a-f]{6}$/i.test(b.color))p.color=b.color;}
 let code=String(b.code??'').trim().toUpperCase();
 if(b.action==='create'){
  if(!TRACKS.some(t=>t.id===b.track))throw new Error('Invalid track');
  code=crypto.randomUUID().slice(0,6).toUpperCase();
  await db.batch([
   db.prepare('INSERT INTO rooms (id,host,track,laps,status,created) VALUES (?,?,?,?,?,?)').bind(code,id,b.track,ROOM_LAPS.includes(b.laps)?b.laps:3,'waiting',now),
   db.prepare('INSERT INTO members (room_id,user_id,name,car,color,state,updated) VALUES (?,?,?,?,?,?,?)').bind(code,id,p.name,p.selected_car,p.color,'{}',now),
  ]);
 }
 if(!/^[A-Z0-9]{6}$/.test(code))throw new Error('Enter the six-character room code');
 let room=await db.prepare('SELECT * FROM rooms WHERE id=?').bind(code).first<any>();
 if(!room||now-room.created>7200000)throw new Error('Room not found or expired');
 if(b.action==='join'){
  if(room.status!=='waiting')throw new Error('Race already started or room closed');
  await db.prepare('DELETE FROM members WHERE room_id=? AND updated<? AND user_id<>?').bind(code,now-30000,room.host).run();
  await db.prepare('INSERT OR IGNORE INTO members (room_id,user_id,name,car,color,state,updated) SELECT ?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM members WHERE room_id=?)<?').bind(code,id,p.name,p.selected_car,p.color,'{}',now,code,ROOM_CAPACITY).run();
 }
 const member=await db.prepare('SELECT user_id,state FROM members WHERE room_id=? AND user_id=?').bind(code,id).first<{user_id:string;state:string}>();
 if(!member)throw new Error('Room full or membership required');
 if(b.action==='leave'){
  if(room.status==='racing')await db.prepare("UPDATE members SET state=json_set(state,'$.left',1),updated=0 WHERE room_id=? AND user_id=?").bind(code,id).run();
  else await db.prepare('DELETE FROM members WHERE room_id=? AND user_id=?').bind(code,id).run();
  if(room.host===id&&(room.status==='waiting'||room.status==='loading'))await db.prepare("UPDATE rooms SET status='closed' WHERE id=?").bind(code).run();
  return json({left:true},200,cookie);
 }
 if(JSON.parse(member.state).left)throw new Error('You left this race.');
 if(b.action==='ready'){
  if(room.status!=='waiting')throw new Error('The grid has already been locked');
  await db.prepare("UPDATE members SET state=json_set(state,'$.lobbyReady',json(?)),updated=? WHERE room_id=? AND user_id=?").bind(b.ready===true?'true':'false',now,code,id).run();
 }
 if(b.action==='start'){
  if(room.host!==id||room.status!=='waiting')throw new Error('Only the host can start a waiting room');
  const n=await db.prepare('SELECT COUNT(*) AS n FROM members WHERE room_id=? AND updated>?').bind(code,now-15000).first<{n:number}>();
  if(!n||n.n<2)throw new Error('Wait for at least one other driver');
  const unready=await db.prepare("SELECT COUNT(*) AS n FROM members WHERE room_id=? AND updated>? AND COALESCE(json_extract(state,'$.lobbyReady'),0)<>1").bind(code,now-15000).first<{n:number}>();
  if(unready?.n)throw new Error('Every connected driver must select Ready before starting');
  await db.batch([
   db.prepare('DELETE FROM members WHERE room_id=? AND updated<? AND user_id<>?').bind(code,now-15000,id),
   db.prepare("UPDATE rooms SET status='loading',starts_at=NULL WHERE id=? AND status='waiting'").bind(code),
   db.prepare("UPDATE members SET state='{}' WHERE room_id=?").bind(code),
  ]);
  room=await db.prepare('SELECT * FROM rooms WHERE id=?').bind(code).first<any>();
 }
 if(b.action==='state'){
  if(!['loading','racing'].includes(room.status))throw new Error('Room is not racing');
  const s=b.state;
  if(!s||![s.x,s.z,s.yaw,s.progress,s.speed].every(Number.isFinite)||Math.abs(s.x)>3000||Math.abs(s.z)>3000||s.speed<0||s.speed>160||s.progress<0||s.progress>6)throw new Error('Invalid car state');
  const previous=JSON.parse(member.state),stale=Number.isSafeInteger(s.sequence)&&Number.isSafeInteger(previous.sequence)&&s.sequence<=previous.sequence,finished=previous.finished===true||s.finished===true;const state=JSON.stringify({realtime:s.realtime===1?1:0,sequence:Number.isSafeInteger(s.sequence)&&s.sequence>=0?s.sequence:undefined,sampledAt:Number.isFinite(s.sampledAt)?Math.max(now-5000,Math.min(now,s.sampledAt)):now,resetId:Number.isSafeInteger(s.resetId)&&s.resetId>=0?s.resetId:0,compound:['soft','medium','hard'].includes(s.compound)?s.compound:'soft',inPit:s.inPit===true,reversing:s.reversing===true,boosting:s.boosting===true,lift:Number.isFinite(s.lift)?Math.max(0,Math.min(.12,s.lift)):0,finishedAt:previous.finishedAt??(finished?now:null),x:s.x,z:s.z,yaw:s.yaw,progress:s.progress,speed:s.speed,vx:Number.isFinite(s.vx)?Math.max(-160,Math.min(160,s.vx)):0,vz:Number.isFinite(s.vz)?Math.max(-160,Math.min(160,s.vz)):0,steer:Number.isFinite(s.steer)?Math.max(-.6,Math.min(.6,s.steer)):0,punctures:Number.isInteger(s.punctures)?Math.max(0,Math.min(15,s.punctures)):0,held:s.held===true,ready:s.ready===true,finished});
  // Recheck the sequence in the write itself: a timed-out request may still finish after its retry.
  const sequence=Number.isSafeInteger(s.sequence)&&s.sequence>=0?s.sequence:null;
  if(!stale)await db.prepare("UPDATE members SET state=json_set(json_patch(state,?),'$.rtc',json(?)),updated=? WHERE room_id=? AND user_id=? AND (? IS NULL OR COALESCE(json_extract(state,'$.sequence'),-1)<?)").bind(state,JSON.stringify(motionSignals(s.rtc)),now,code,id,sequence,sequence).run();
 }else await db.prepare('UPDATE members SET updated=? WHERE room_id=? AND user_id=?').bind(now,code,id).run();
 // A disconnected client must not hold the entire loading grid indefinitely.
 if(room.status==='loading')await db.prepare('DELETE FROM members WHERE room_id=? AND updated<? AND user_id<>?').bind(code,now-45000,room.host).run();
 const rows=await db.prepare('SELECT user_id AS id,name,car,color,state,updated FROM members WHERE room_id=? ORDER BY user_id').bind(code).all<any>();
 const peers=rows.results.map(m=>{const state=JSON.parse(m.state);const signal=state.rtc?.[id];state.rtc=signal?{[id]:signal}:{};return {...m,state,online:!state.left&&now-m.updated<15000};});
 if(room.status==='loading'&&peers.length>=2&&peers.every(p=>p.online&&p.state.ready)){
  await db.prepare("UPDATE rooms SET status='racing',starts_at=? WHERE id=? AND status='loading'").bind(now+4000,code).run();
  room=await db.prepare('SELECT * FROM rooms WHERE id=?').bind(code).first<any>();
 }
 const ranking=[...peers].sort((a,b)=>{const af=a.state.finishedAt,bf=b.state.finishedAt;return af&&bf?af-bf||a.id.localeCompare(b.id):af?-1:bf?1:a.state.left&&!b.state.left?1:b.state.left&&!a.state.left?-1:(b.state.progress??0)-(a.state.progress??0);}).map((p,i)=>({id:p.id,name:p.name,position:i+1,online:p.online,finished:!!p.state.finishedAt}));
 return json({room,capacity:ROOM_CAPACITY,me:id,guest:identity.guest,serverNow:Date.now(),peers,ranking},200,cookie);
}catch(e){return json({error:e instanceof Error?e.message:'Network request failed'},400,cookie);}}
