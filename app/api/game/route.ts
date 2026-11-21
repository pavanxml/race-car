import {env} from 'cloudflare:workers';
import {getChatGPTUser} from '../../chatgpt-auth';
import {CARS,TRACKS,EVENTS,circuitUnlocked,advanceCareer} from '../../game/data';
export const dynamic='force-dynamic';
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
async function context(){const user=await getChatGPTUser();if(!user)throw new Error('AUTH');if(!env.DB)throw new Error('Database unavailable');return {user,db:env.DB};}
async function initialize(db:D1Database,user:{userId:string;email:string;displayName:string}){await db.batch([
 db.prepare('INSERT OR IGNORE INTO accounts (id,email,created) VALUES (?,?,?)').bind(user.userId,user.email,Date.now()),
 db.prepare('INSERT OR IGNORE INTO profiles (id,name) VALUES (?,?)').bind(user.userId,user.displayName.split('@')[0].slice(0,24)),
 db.prepare('INSERT OR IGNORE INTO cars (user_id,car_id,color) VALUES (?,?,?)').bind(user.userId,'vortex',CARS[0].color)
]);}
async function snapshot(db:D1Database,id:string){const [profile,cars,history,achievements,leaderboard]=await Promise.all([
 db.prepare('SELECT id,name,credits,xp,selected_car AS selectedCar,career,races,wins FROM profiles WHERE id=?').bind(id).first(),
 db.prepare('SELECT car_id AS carId,color,engine,handling,nitro FROM cars WHERE user_id=?').bind(id).all(),
 db.prepare('SELECT * FROM races WHERE user_id=? AND finished IS NOT NULL ORDER BY finished DESC LIMIT 30').bind(id).all(),
 db.prepare('SELECT achievement FROM achievements WHERE user_id=?').bind(id).all<{achievement:string}>(),
 db.prepare('SELECT p.name,r.track,MIN(r.best_lap) AS bestLap FROM races r JOIN profiles p ON r.user_id=p.id WHERE r.finished IS NOT NULL AND r.best_lap>0 GROUP BY r.user_id,r.track ORDER BY bestLap LIMIT 50').all()
]);return {profile,cars:cars.results,history:history.results,achievements:achievements.results.map(a=>a.achievement),leaderboard:leaderboard.results};}
function fail(e:unknown){const msg=e instanceof Error?e.message:'Request failed';return json({error:msg==='AUTH'?'Sign in to save your racing progress.':msg},msg==='AUTH'?401:400);}
export async function GET(){try{const {db,user}=await context();await initialize(db,user);return json(await snapshot(db,user.userId));}catch(e){return fail(e);}}
export async function POST(request:Request){try{
 const origin=request.headers.get('origin');if(origin&&origin!==new URL(request.url).origin)throw new Error('Invalid origin');
 const {db,user}=await context();const id=user.userId;const b=await request.json() as any;
 const p=await db.prepare('SELECT * FROM profiles WHERE id=?').bind(id).first<any>();if(!p)throw new Error('Load your profile first');
 const car=CARS.find(c=>c.id===b.car);const owned=car?await db.prepare('SELECT * FROM cars WHERE user_id=? AND car_id=?').bind(id,car.id).first<any>():null;
 if(b.action==='name'){if(typeof b.name!=='string'||b.name.trim().length<2||b.name.length>24)throw new Error('Use 2–24 characters');await db.prepare('UPDATE profiles SET name=? WHERE id=?').bind(b.name.trim(),id).run();}
 else if(b.action==='select'){if(!owned)throw new Error('Car not owned');await db.prepare('UPDATE profiles SET selected_car=? WHERE id=?').bind(car!.id,id).run();}
 else if(b.action==='paint'){if(!owned||!/^#[0-9a-fA-F]{6}$/.test(b.color))throw new Error('Invalid paint');await db.prepare('UPDATE cars SET color=? WHERE user_id=? AND car_id=?').bind(b.color,id,car!.id).run();}
 else if(b.action==='buy'){if(!car||owned)throw new Error('Car is unavailable');if(p.credits<car.price)throw new Error('Not enough credits. Earn more by racing.');const res=await db.batch([
 db.prepare('UPDATE profiles SET credits=credits-? WHERE id=? AND credits=?').bind(car.price,id,p.credits),
 db.prepare('INSERT INTO cars (user_id,car_id,color) SELECT ?,?,? WHERE changes()=1').bind(id,car.id,car.color)
 ]);if(!res[0].meta.changes)throw new Error('Balance changed. Please retry');}
 else if(b.action==='upgrade'){if(!owned||!['engine','handling','nitro'].includes(b.part))throw new Error('Invalid upgrade');const level=owned[b.part];if(level>=3)throw new Error('Fully upgraded');const price=(level+1)*2500;if(p.credits<price)throw new Error('Not enough credits. Earn more by racing.');const res=await db.batch([
 db.prepare(`UPDATE profiles SET credits=credits-? WHERE id=? AND credits=? AND EXISTS (SELECT 1 FROM cars WHERE user_id=? AND car_id=? AND ${b.part}=?)`).bind(price,id,p.credits,id,car!.id,level),
 db.prepare(`UPDATE cars SET ${b.part}=${b.part}+1 WHERE user_id=? AND car_id=? AND changes()=1`).bind(id,car!.id)
 ]);if(!res[0].meta.changes)throw new Error('Upgrade changed. Please retry');}
 else if(b.action==='begin'){
  if(!['quick','career','time','multi'].includes(b.mode))throw new Error('Invalid race mode');
  let track=b.track,laps=b.mode==='time'?1:Math.max(1,Math.min(5,Number(b.laps)||3)),event=null;
  if(b.mode==='career'){const e=EVENTS[b.event];if(!e||b.event>p.career)throw new Error('Chapter locked');track=e.track;laps=e.laps;event=e.id;}
  if(b.mode==='quick')event=TRACKS.findIndex(t=>t.id===track);
  if(b.mode==='multi'){const room=await db.prepare('SELECT r.* FROM rooms r JOIN members m ON m.room_id=r.id WHERE r.id=? AND m.user_id=?').bind(b.room,id).first<any>();if(!room||!['loading','racing'].includes(room.status))throw new Error('Room is not racing');track=room.track;laps=room.laps;}
  if(!TRACKS.some(t=>t.id===track))throw new Error('Invalid track');if(b.mode!=='multi'&&!circuitUnlocked(track,p.career))throw new Error('Circuit locked. Finish in the top 3 at the previous championship round.');const raceId=crypto.randomUUID();await db.prepare('INSERT INTO races (id,user_id,track,mode,laps,event,started) VALUES (?,?,?,?,?,?,?)').bind(raceId,id,track,b.mode,laps,event,Date.now()).run();return json({id:raceId,track,laps,event});
 }
 else if(b.action==='finish'){
  const r=await db.prepare('SELECT * FROM races WHERE id=? AND user_id=?').bind(b.id,id).first<any>();if(!r)throw new Error('Race not found');if(r.finished)return json({...await snapshot(db,id),reward:r.reward});
  const {time,bestLap,position,drift,topSpeed}=b.result??{};if(![time,bestLap,position,drift,topSpeed].every(Number.isFinite)||time<9*r.laps||time>(Date.now()-r.started)/1000+8||bestLap<9||bestLap>time||position<1||position>20||!Number.isInteger(position)||drift<0||drift>time*120||topSpeed<0||topSpeed>550)throw new Error('Invalid race result');
  const passed=(r.mode==='career'||r.mode==='quick')&&r.event!==null&&position<=3;const reward=r.mode==='time'?1500:passed?EVENTS[r.event].reward:Math.max(1000,5000-(position-1)*700);
  const finish=await db.batch([
   db.prepare('UPDATE races SET finished=?,time=?,best_lap=?,position=?,drift=?,top_speed=?,reward=? WHERE id=? AND user_id=? AND finished IS NULL').bind(Date.now(),time,bestLap,position,Math.floor(drift),topSpeed,reward,r.id,id),
   db.prepare('UPDATE profiles SET credits=credits+?,xp=xp+?,races=races+1,wins=wins+?,career=MAX(career,?) WHERE id=? AND changes()=1').bind(reward,position===1?500:200,position===1?1:0,passed?advanceCareer(p.career,r.event,position):p.career,id)
  ]);if(!finish[0].meta.changes)throw new Error('Race already saved');
  const earn=['first',...(position===1?['winner']:[]),...(drift>=500?['drifter']:[]),...(p.races+1>=10?['veteran']:[]),...(passed&&r.event===EVENTS.length-1?['champion']:[])];await db.batch(earn.map(a=>db.prepare('INSERT OR IGNORE INTO achievements VALUES (?,?,?)').bind(id,a,Date.now())));return json({...await snapshot(db,id),reward});
 }
 else throw new Error('Unknown action');
 const count=await db.prepare('SELECT COUNT(*) AS n FROM cars WHERE user_id=?').bind(id).first<{n:number}>();if(count&&count.n>=3)await db.prepare('INSERT OR IGNORE INTO achievements VALUES (?,?,?)').bind(id,'collector',Date.now()).run();
 return json(await snapshot(db,id));
}catch(e){return fail(e);}}
