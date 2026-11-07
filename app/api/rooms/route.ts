import {env} from 'cloudflare:workers';
import {getChatGPTUser} from '../../chatgpt-auth';
import {TRACKS} from '../../game/data';
export const dynamic='force-dynamic';
const json=(x:unknown,status=200)=>Response.json(x,{status,headers:{'Cache-Control':'no-store'}});
export async function POST(req:Request){try{const origin=req.headers.get('origin');if(origin&&origin!==new URL(req.url).origin)throw new Error('Invalid origin');const u=await getChatGPTUser();if(!u)return json({error:'Sign in to race online'},401);const db=env.DB!;const b=await req.json() as any;const now=Date.now();
 const p=await db.prepare('SELECT p.name,p.selected_car,c.color FROM profiles p JOIN cars c ON p.id=c.user_id AND p.selected_car=c.car_id WHERE p.id=?').bind(u.userId).first<any>();if(!p)throw new Error('Load your profile first');
 let code=String(b.code??'').trim().toUpperCase();
 if(b.action==='create'){code=crypto.randomUUID().slice(0,6).toUpperCase();if(!TRACKS.some(t=>t.id===b.track))throw new Error('Invalid track');await db.batch([
 db.prepare('INSERT INTO rooms (id,host,track,laps,status,created) VALUES (?,?,?,?,?,?)').bind(code,u.userId,b.track,3,'waiting',now),
 db.prepare('INSERT INTO members (room_id,user_id,name,car,color,state,updated) VALUES (?,?,?,?,?,?,?)').bind(code,u.userId,p.name,p.selected_car,p.color,'{}',now)]);}
 let room=await db.prepare('SELECT * FROM rooms WHERE id=?').bind(code).first<any>();if(!room||now-room.created>7200000)throw new Error('Room not found or expired');
 if(b.action==='join'){if(room.status!=='waiting')throw new Error('Race already started');await db.prepare('INSERT OR IGNORE INTO members (room_id,user_id,name,car,color,state,updated) SELECT ?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM members WHERE room_id=?)<6').bind(code,u.userId,p.name,p.selected_car,p.color,'{}',now,code).run();}
 const member=await db.prepare('SELECT user_id FROM members WHERE room_id=? AND user_id=?').bind(code,u.userId).first();if(!member)throw new Error('Room full or membership required');
 if(b.action==='leave'){await db.prepare('DELETE FROM members WHERE room_id=? AND user_id=?').bind(code,u.userId).run();if(room.host===u.userId)await db.prepare("UPDATE rooms SET status='closed' WHERE id=?").bind(code).run();return json({left:true});}
 if(b.action==='start'){if(room.host!==u.userId||room.status!=='waiting')throw new Error('Only the host can start');const n=await db.prepare('SELECT COUNT(*) AS n FROM members WHERE room_id=? AND updated>?').bind(code,now-15000).first<{n:number}>();if(!n||n.n<2)throw new Error('Wait for at least one other driver');await db.prepare("UPDATE rooms SET status='racing',starts_at=? WHERE id=? AND status='waiting'").bind(now+6000,code).run();room=await db.prepare('SELECT * FROM rooms WHERE id=?').bind(code).first<any>();}
 if(b.state){const s=b.state;if(![s.x,s.z,s.yaw,s.progress,s.speed].every(Number.isFinite)||Math.abs(s.x)>3000||Math.abs(s.z)>3000||s.speed>160||s.progress<0||s.progress>6)throw new Error('Invalid car state');const state=JSON.stringify({x:s.x,z:s.z,yaw:s.yaw,progress:s.progress,speed:s.speed,finished:!!s.finished});await db.prepare('UPDATE members SET state=?,updated=? WHERE room_id=? AND user_id=?').bind(state,now,code,u.userId).run();}else await db.prepare('UPDATE members SET updated=? WHERE room_id=? AND user_id=?').bind(now,code,u.userId).run();
 const peers=await db.prepare('SELECT user_id AS id,name,car,color,state,updated FROM members WHERE room_id=? ORDER BY user_id').bind(code).all<any>();return json({room,me:u.userId,peers:peers.results.map(m=>({...m,state:JSON.parse(m.state),online:now-m.updated<15000}))});
}catch(e){return json({error:e instanceof Error?e.message:'Network request failed'},400);}}
