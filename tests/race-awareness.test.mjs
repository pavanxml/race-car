import test from 'node:test';
import assert from 'node:assert/strict';
import {nearbyDrivers,mapMarkers} from '../app/game/race-awareness.ts';
const driver=(id,x,z,yaw=0)=>({id:String(id),number:id+1,name:`Driver ${id+1}`,x,z,yaw,color:'#3366cc',you:id===0});

test('nearby racers stay on the correct side through a pass and every camera heading',()=>{
 for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI/2]){
  const you=driver(0,100,200,yaw),c=Math.cos(yaw),s=Math.sin(yaw);
  for(const right of [-3,3])for(const ahead of [-20,-4,0,4,20]){
   const other=driver(1,you.x+right*c-ahead*s,you.z-right*s-ahead*c);
   const [shown]=nearbyDrivers([you,other]);assert.ok(shown);
   assert.ok(Math.abs(shown.right-right)<1e-10&&Math.abs(shown.ahead-ahead)<1e-10);
   assert.equal(shown.side,Math.abs(ahead)<6?(right<0?'LEFT':'RIGHT'):ahead>0?'AHEAD':'BEHIND');
  }
 }
 assert.equal(nearbyDrivers([driver(0,0,0),driver(1,100,0)]).length,0);
});

test('every driver on a twelve-car grid gets a separate map badge, including at map edges',()=>{
 const bounds={x:-100,z:-300,width:600,height:600};
 for(const [x,z] of [[0,0],[-99,-299],[499,299]]){
  const drivers=Array.from({length:12},(_,i)=>driver(i,x,z));
  const markers=mapMarkers(drivers,bounds);assert.equal(markers.length,12);
  for(const p of markers){
   assert.ok(p.x-p.radius>=bounds.x&&p.x+p.radius<=bounds.x+bounds.width);
   assert.ok(p.z-p.radius>=bounds.z&&p.z+p.radius<=bounds.z+bounds.height);
   for(const q of markers)if(p!==q)assert.ok(Math.hypot(p.x-q.x,p.z-q.z)>=p.radius+q.radius,'no driver is covered by another badge');
  }
  assert.deepEqual(mapMarkers([...drivers].reverse(),bounds),markers,'snapshot order cannot swap badges');
 }
});
