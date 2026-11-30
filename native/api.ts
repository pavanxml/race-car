import {Capacitor,CapacitorHttp} from '@capacitor/core';
import {OfflineProfile} from './offline-profile';

export const installedApp=true;
export const SERVER='https://apex-racing-unleashed-nov7.rakesh637413.chatgpt.site';
export const shareBaseUrl=()=>window.apexDesktop||Capacitor.isNativePlatform()?SERVER:window.location.origin;
declare global{interface Window{apexDesktop?:{rooms(body:object):Promise<{status:number;data:any}>}}}
let profile:OfflineProfile|undefined,room:{id:string;track:string;laps:number}|undefined;
export async function gameApi(body?:object,path='game',signal?:AbortSignal):Promise<any>{
 if(signal?.aborted)throw new DOMException('Request cancelled','AbortError');
 profile??=new OfflineProfile(localStorage);
 if(path==='game')return profile.request(body,room);
 if(path!=='rooms'||!body)throw new Error('This action is unavailable in the installed game');
 const operation=async()=>{
  try{
   const response=window.apexDesktop?await window.apexDesktop.rooms(body):Capacitor.isNativePlatform()?await CapacitorHttp.post({url:SERVER+'/api/rooms',headers:{'Content-Type':'application/json','Origin':SERVER},data:body,responseType:'json',connectTimeout:8000,readTimeout:8000}):await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal}).then(async r=>({status:r.status,data:await r.json()}));
   if(response.status<200||response.status>=300)throw new Error(response.data?.error||'The multiplayer server is unavailable');
   if(response.data.room)room=response.data.room;return response.data;
  }catch(e){if(e instanceof Error&&e.message&&!/fetch|network|connection|timeout/i.test(e.message))throw e;throw new Error('Multiplayer needs an internet connection. Solo racing is available offline.');}
 };
 if(!signal)return operation();
 return new Promise((resolve,reject)=>{const cancel=()=>reject(new DOMException('Request cancelled','AbortError'));signal.addEventListener('abort',cancel,{once:true});operation().then(resolve,reject).finally(()=>signal.removeEventListener('abort',cancel));});
}
