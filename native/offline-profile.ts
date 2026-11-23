import {CARS,TRACKS,EVENTS,advanceCareer,circuitUnlocked,type GameData,type RaceConfig,type RaceResult} from '../app/game/data.ts';

type Save={version:1;data:GameData;active:Record<string,RaceConfig>;finished:Record<string,number>};
type StoragePort={getItem(key:string):string|null;setItem(key:string,value:string):void};
const KEY='apex-installed-profile-v1';
function fresh():Save{return {version:1,data:{profile:{id:'device',name:'Driver',credits:0,xp:0,selectedCar:'vortex',career:0,races:0,wins:0},cars:[{carId:'vortex',color:CARS[0].color,engine:0,handling:0,nitro:0}],history:[],achievements:[],leaderboard:[]},active:{},finished:{}};}

/** Offline progress belongs to this installation, never to a cloud account. */
export class OfflineProfile{
 private storage:StoragePort;
 constructor(storage:StoragePort){this.storage=storage;}
 private read():Save{
  const text=this.storage.getItem(KEY);if(!text)return fresh();
  try{const s=JSON.parse(text);if(s.version===1&&s.data?.profile?.id==='device'&&Array.isArray(s.data.cars)&&s.active&&s.finished)return s;}catch{}
  throw new Error('The saved profile could not be read. Your existing save has been kept.');
 }
 private write(save:Save){this.storage.setItem(KEY,JSON.stringify(save));}
 request(body?:Record<string,any>,room?:{id:string;track:string;laps:number}){
  const s=this.read(),d=s.data,p=d.profile;
  if(!body)return structuredClone(d);
  const car=CARS.find(c=>c.id===body.car),owned=d.cars.find(c=>c.carId===body.car);
  switch(body.action){
   case 'name':if(typeof body.name!=='string'||body.name.trim().length<2||body.name.length>24)throw new Error('Use 2–24 characters');p.name=body.name.trim();break;
   case 'select':if(!owned)throw new Error('Car not owned');p.selectedCar=owned.carId;break;
   case 'paint':if(!owned||!/^#[0-9a-f]{6}$/i.test(body.color))throw new Error('Choose a valid car paint');owned.color=body.color;break;
   case 'buy':if(!car||owned)throw new Error('Car is unavailable');if(p.credits<car.price)throw new Error('Earn more credits by racing');p.credits-=car.price;d.cars.push({carId:car.id,color:car.color,engine:0,handling:0,nitro:0});break;
   case 'upgrade':{
    if(!owned||!['engine','handling','nitro'].includes(body.part))throw new Error('Invalid upgrade');
    const part=body.part as 'engine'|'handling'|'nitro',level=owned[part],price=(level+1)*2500;
    if(level>=3)throw new Error('Upgrade is already at maximum');if(p.credits<price)throw new Error('Earn more credits by racing');p.credits-=price;owned[part]++;break;
   }
   case 'begin':{
    if(!['quick','career','time','multi'].includes(body.mode))throw new Error('Choose a race mode');
    let track=body.track,laps=body.mode==='time'?1:Math.max(1,Math.min(5,Number(body.laps)||3)),event=TRACKS.findIndex(t=>t.id===track);
    if(body.mode==='career'){const e=EVENTS[body.event];if(!e||e.id>p.career)throw new Error('Circuit is locked');track=e.track;laps=e.laps;event=e.id;}
    if(body.mode==='multi'){if(!room||room.id!==body.room)throw new Error('Join an online room first');track=room.track;laps=room.laps;event=-1;}
    if(!TRACKS.some(t=>t.id===track)||body.mode!=='multi'&&!circuitUnlocked(track,p.career))throw new Error('Circuit is locked');
    const race:RaceConfig={id:crypto.randomUUID(),track,laps,mode:body.mode,event,difficulty:1,room:body.room};
    // Bound abandoned sessions without discarding recent unfinished races.
    const active=Object.entries(s.active).slice(-19);s.active=Object.fromEntries(active);s.active[race.id]=race;this.write(s);return structuredClone(race);
   }
   case 'finish':{
    if(s.finished[body.id]!==undefined)return {...structuredClone(d),reward:0};
    const race=s.active[body.id];if(!race)throw new Error('Race not found');const r=body.result as RaceResult;
    if(!r||![r.time,r.bestLap,r.position,r.drift,r.topSpeed].every(Number.isFinite)||r.time<=0||r.bestLap<=0||r.bestLap>r.time||!Number.isInteger(r.position)||r.position<1||r.position>20)throw new Error('Invalid race result');
    const passed=(race.mode==='quick'||race.mode==='career')&&r.position<=3;
    const reward=race.mode==='time'?1500:passed?EVENTS[race.event!].reward:Math.max(1000,5000-(r.position-1)*700);
    p.credits+=reward;p.xp+=r.position===1?500:200;p.races++;p.wins+=Number(r.position===1);
    if(passed)p.career=advanceCareer(p.career,race.event!,r.position);
    const earn=['first',...(r.position===1?['winner']:[]),...(r.drift>=500?['drifter']:[]),...(p.races>=10?['veteran']:[]),...(p.career>=EVENTS.length?['champion']:[])];
    d.achievements=[...new Set([...d.achievements,...earn])];
    d.history=[{...race,...r,reward,finished:Date.now()},...d.history].slice(0,30);
    const best=d.leaderboard.find(l=>l.track===race.track);if(!best||r.bestLap<best.bestLap)d.leaderboard=[...d.leaderboard.filter(l=>l.track!==race.track),{track:race.track,name:p.name,bestLap:r.bestLap}];
    s.finished[body.id]=reward;s.finished=Object.fromEntries(Object.entries(s.finished).slice(-100));delete s.active[body.id];this.write(s);return {...structuredClone(d),reward};
   }
   default:throw new Error('Unknown profile action');
  }
  if(d.cars.length>=3&&!d.achievements.includes('collector'))d.achievements.push('collector');this.write(s);return structuredClone(d);
 }
}
