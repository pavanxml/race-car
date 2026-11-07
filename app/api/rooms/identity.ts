import {getChatGPTUser} from '../../chatgpt-auth';
import {CARS} from '../../game/data';

// The HttpOnly guest session is secret; only its hash becomes a public player ID.
export async function roomIdentity(req:Request,db:D1Database,allowGuestCreation:boolean){
 const user=await getChatGPTUser();
 if(user){
  if(allowGuestCreation)await db.batch([
   db.prepare('INSERT OR IGNORE INTO accounts (id,email,created) VALUES (?,?,?)').bind(user.userId,user.email,Date.now()),
   db.prepare('INSERT OR IGNORE INTO profiles (id,name) VALUES (?,?)').bind(user.userId,user.displayName.split('@')[0].slice(0,24)),
   db.prepare('INSERT OR IGNORE INTO cars (user_id,car_id,color) VALUES (?,?,?)').bind(user.userId,'vortex',CARS[0].color),
  ]);
  return {id:user.userId,guest:false,cookie:null};
 }
 let token=req.headers.get('cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith('apex-driver-session='))?.slice('apex-driver-session='.length);
 let cookie:string|null=null;
 if(!token||! /^[a-f0-9]{64}$/.test(token)){
  if(!allowGuestCreation)throw new Error('Join or create a room first.');
  token=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
  cookie=`apex-driver-session=${token}; HttpOnly; SameSite=Lax; Path=/api; Max-Age=31536000${new URL(req.url).protocol==='https:'?'; Secure':''}`;
 }
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),x=>x.toString(16).padStart(2,'0')).join('');
 const id=`guest-${hash}`;
 if(allowGuestCreation)await db.prepare('INSERT OR IGNORE INTO accounts (id,email,created) VALUES (?,?,?)').bind(id,'',Date.now()).run();
 return {id,guest:true,cookie};
}
