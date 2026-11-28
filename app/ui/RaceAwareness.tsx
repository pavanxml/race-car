import type {MapDriver} from '../game/race-awareness';
import {nearbyDrivers} from '../game/race-awareness';

export function RaceAwareness({drivers}:{drivers:MapDriver[]}){
 const nearby=nearbyDrivers(drivers);
 return <aside className="race-radar" aria-label="Nearby racers">
  <span>NEARBY · {nearby.length}</span>
  <svg viewBox="-50 -50 100 100" role="img" aria-label={`${nearby.length} racers within 45 metres; forward is up`}>
   <circle r="48" fill="#101820d9" stroke="#ffffff40"/>
   <path d="M0 -44V44M-44 0H44" stroke="#ffffff20"/>
   <path d="M-3 5V-3L0 -6L3 -3V5Z" fill="#fff"><title>You</title></path>
   {nearby.map(driver=><g key={driver.id} transform={`translate(${driver.right} ${-driver.ahead})`}>
    <title>{driver.number}. {driver.name} · {driver.side.toLowerCase()} · {Math.round(driver.distance)} m</title>
    <rect x="-2.5" y="-4.5" width="5" height="9" rx="1" fill={driver.color} stroke="#fff" strokeWidth=".8" transform={`rotate(${-driver.relativeYaw*180/Math.PI})`}/>
   </g>)}
  </svg>
  <div className="radar-nearest">{nearby.slice(0,2).map(driver=><div key={driver.id}><b>{driver.number}. {driver.name}</b><small>{driver.side} · {Math.round(driver.distance)} m</small></div>)}</div>
 </aside>;
}
