import {useEffect,useRef,useState} from 'react';
import {ArrowRight,ChevronLeft,ChevronRight,Flag,Trophy} from 'lucide-react';
import {formatTime,money,type RaceConfig,type RaceResult} from '../game/data';
import type {RaceEngine} from '../game/scene';

type Driver={id:string;name:string;position:number;finished:boolean;you:boolean;online?:boolean};
type Props={
 engine:{current:RaceEngine|null};mode:RaceConfig['mode'];result:RaceResult;drivers:Driver[];
 pending:boolean;busy:boolean;error:string;offline:boolean;
 saved:{guest:boolean;reward:number;champion?:boolean;unlocked?:string}|null;
 exit:()=>void;retry:()=>void;
};
const PAGE=5;

export function FinishPanel({engine,mode,result,drivers,pending,busy,error,offline,saved,exit,retry}:Props){
 const [chosen,setChosen]=useState('');
 const [page,setPage]=useState(0);
 const screen=useRef<HTMLDivElement>(null);
 const active=drivers.filter(d=>!d.you&&!d.finished&&d.online!==false);
 const current=active.find(d=>d.id===chosen)??active[0];
 const id=current?.id??null;
 const total=Math.max(1,Math.ceil(drivers.length/PAGE)),index=Math.min(page,total-1);
 const solo=mode==='time',winner=!solo&&!pending&&result.position===1;
 useEffect(()=>{
  const race=engine.current;
  race?.watch(id,screen.current);
  return ()=>race?.watch(null,null);
 },[engine,id]);
 const cycle=(delta:number)=>setChosen(active[(active.indexOf(current)+delta+active.length)%active.length].id);
 const message=error|| (pending?(offline?'Reconnecting to grid…':'Confirming position…'):busy?'Saving result…':
  saved?.champion?'World tour complete · 24 / 24':saved?.unlocked?'Unlocked · '+saved.unlocked:
  (mode==='quick'||mode==='career')&&result.position>3?'Finish in the top 3 to unlock the next circuit.':
  saved?.guest?'Guest result saved':saved?'+'+money(saved.reward)+' CR':'Race complete');
 return <>
  <div className={'finish-grid'+(solo?' solo':'')}>
   <section className="finish-summary">
    <div className="finish-rank">
     {winner?<Trophy size={24}/>:<Flag size={22}/>}
     <strong>{solo?formatTime(result.time):pending?'—':'P'+result.position}</strong>
     <span>{solo?'Time attack':pending?'Awaiting timing':winner?'Race winner':'Final position'}</span>
    </div>
    <div className="finish-tv">
     <div className="finish-screen" ref={screen} aria-label={current?'Watching '+current.name:'Your car in the finish garage'}/>
     <div className="finish-channel">
      <b>{current?'LIVE':'PARKED'}</b>
      <span>{current?.name??'Finish garage'}</span>
      {active.length>1&&<>
       <button aria-label="Watch previous driver" onClick={()=>cycle(-1)}><ChevronLeft/></button>
       <button aria-label="Watch next driver" onClick={()=>cycle(1)}><ChevronRight/></button>
      </>}
     </div>
    </div>
   </section>
   {!solo&&<section className="finish-table" aria-label="Race classification">
    <div className="finish-table-head"><span>Classification</span>
     {total>1&&<><button aria-label="Previous standings" disabled={!index} onClick={()=>setPage(index-1)}><ChevronLeft/></button>
     <small>{index+1} / {total}</small>
     <button aria-label="Next standings" disabled={index===total-1} onClick={()=>setPage(index+1)}><ChevronRight/></button></>}
    </div>
    {drivers.slice(index*PAGE,index*PAGE+PAGE).map(d=>{
     const canWatch=!d.you&&!d.finished&&d.online!==false;
     return <button className="finish-row" key={d.id} disabled={!canWatch} data-you={d.you} data-watching={id===d.id}
      aria-label={canWatch?'Watch '+d.name:undefined} onClick={()=>setChosen(d.id)}>
      <b>{d.you&&pending?'–':d.position}</b><strong>{d.name}</strong>
      <small>{d.you?'You':d.finished?'Finished':!canWatch?'Offline':id===d.id?'Live':'Watch'}</small>
     </button>;
    })}
   </section>}
  </div>
  <dl className="finish-stats">
   <div><dt>Race time</dt><dd>{formatTime(result.time)}</dd></div>
   <div><dt>Best lap</dt><dd>{formatTime(result.bestLap)}</dd></div>
   <div><dt>Top speed</dt><dd>{Math.round(result.topSpeed)} <small>km/h</small></dd></div>
   <div><dt>Pit stops</dt><dd>{result.pitStops??0}</dd></div>
  </dl>
  <div className="finish-actions">
   <span role="status" title={message}>{message}</span>
   {error&&<button onClick={retry}>Retry save</button>}
   <button className="finish-exit" onClick={exit}>Back to paddock <ArrowRight size={16}/></button>
  </div>
 </>;
}
