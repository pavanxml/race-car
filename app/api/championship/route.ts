import {env} from 'cloudflare:workers';
import {roomIdentity} from '../rooms/identity';
import {EVENTS,advanceCareer} from '../../game/data';
export const dynamic='force-dynamic';
const json=(value:unknown,status=200,cookie:string|null=null)=>Response.json(value,{status,headers:{'Cache-Control':'no-store',...(cookie?{'Set-Cookie':cookie}:{})}});
// Guests can save championship progress in SQLite without gaining access to
// account garages, purchases, or another driver's results.
export async function POST(req:Request){let cookie:string|null=null;try{
 const origin=req.headers.get('origin');if(origin&&origin!==new URL(req.url).origin)throw new Error('Invalid origin');
 const db=env.DB;if(!db)throw new Error('Database unavailable');
 const b=await req.json() as any;if(!['load','begin','finish'].includes(b.action))throw new Error('Unknown championship action');
 const user=await roomIdentity(req,db,b.action==='load');cookie=user.cookie;
 if(!user.guest)throw new Error('Use your signed-in championship profile.');
 if(b.action==='load')await db.prepare('INSERT OR IGNORE INTO profiles (id,name,credits) VALUES (?,?,0)').bind(user.id,'Guest driver').run();
 const profile=await db.prepare('SELECT career FROM profiles WHERE id=?').bind(user.id).first<{career:number}>();
 if(!profile)throw new Error('Load championship progress first.');
 if(b.action==='load')return json({career:profile.career},200,cookie);
 if(b.action==='begin'){
  const event=EVENTS[b.event];if(!Number.isInteger(b.event)||!event||event.id>profile.career)throw new Error('Circuit locked. Finish in the top 3 at the previous round.');
  const mode=b.mode==='quick'?'quick':'career',laps=mode==='quick'?Math.max(1,Math.min(5,Number(b.laps)||3)):event.laps;const id=crypto.randomUUID();await db.prepare('INSERT INTO races (id,user_id,track,mode,laps,event,started) VALUES (?,?,?,?,?,?,?)').bind(id,user.id,event.track,mode,laps,event.id,Date.now()).run();
  return json({id,track:event.track,laps,event:event.id},200,cookie);
 }
 const race=await db.prepare("SELECT * FROM races WHERE id=? AND user_id=? AND mode IN ('career','quick')").bind(b.id,user.id).first<any>();
 if(!race)throw new Error('Race not found');
 if(race.finished)return json({career:profile.career,passed:race.position<=3},200,cookie);
 const {time,bestLap,position,drift,topSpeed}=b.result??{};
 if(![time,bestLap,position,drift,topSpeed].every(Number.isFinite)||time<9*race.laps||time>(Date.now()-race.started)/1000+8||bestLap<9||bestLap>time||!Number.isInteger(position)||position<1||position>20||drift<0||drift>time*120||topSpeed<0||topSpeed>550)throw new Error('Invalid race result');
 const career=advanceCareer(profile.career,race.event,position);
 await db.batch([
  db.prepare('UPDATE races SET finished=?,time=?,best_lap=?,position=?,drift=?,top_speed=?,reward=0 WHERE id=? AND user_id=? AND finished IS NULL').bind(Date.now(),time,bestLap,position,Math.floor(drift),topSpeed,race.id,user.id),
  db.prepare('UPDATE profiles SET career=MAX(career,?),races=races+1,wins=wins+? WHERE id=? AND changes()=1').bind(career,position===1?1:0,user.id),
 ]);
 const latest=await db.prepare('SELECT career FROM profiles WHERE id=?').bind(user.id).first<{career:number}>();
 return json({career:latest!.career,passed:position<=3},200,cookie);
}catch(e){return json({error:e instanceof Error?e.message:'Championship request failed'},400,cookie);}}
