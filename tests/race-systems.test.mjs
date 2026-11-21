import test from 'node:test';
import assert from 'node:assert/strict';
import {TireSet,PitStop,pitTrackT,PIT_LIMIT,SERVICE_SECONDS} from '../app/game/race-systems.ts';
import {LapTracker} from '../app/game/physics.ts';

test('soft tires have more grip and wear faster than hard tires',()=>{
 const soft=new TireSet(),hard=new TireSet();hard.fit('hard');
 assert.ok(soft.grip>hard.grip);
 for(let i=0;i<600;i++){soft.step(4,0,false,40,.1,2400);hard.step(4,0,false,40,.1,2400);}
 assert.ok(soft.wear>hard.wear*1.9);assert.ok(soft.grip<1.08);assert.ok(Number.isFinite(soft.temperature));
});
test('tire wear is independent of simulation frequency and cannot grow at rest',()=>{
 const a=new TireSet(),b=new TireSet();for(let i=0;i<1200;i++)a.step(30/120,2,true,30,1/120,2200);for(let i=0;i<600;i++)b.step(30/60,2,true,30,1/60,2200);
 assert.ok(Math.abs(a.wear-b.wear)<1e-9);const wear=a.wear;a.step(0,20,true,0,10,2200);assert.equal(a.wear,wear);
});
test('pit service needs a request and only enters at the lane entrance',()=>{
 const pit=new PitStop();assert.equal(pit.enter(.02,90),false);pit.request();assert.equal(pit.enter(.6,90),false);assert.equal(pit.enter(.02,90),true);assert.ok(pit.speed<=PIT_LIMIT);pit.request();assert.equal(pit.requested,true);
});
test('hard wheel impacts cause a persistent puncture and worn tires fail only while moving',()=>{
 const tires=new TireSet(),grip=tires.grip;tires.impact(2,1);assert.equal(tires.punctures,4);assert.ok(tires.grip<grip*.5);
 tires.impact(0,1);assert.equal(tires.punctures,4,'one contact cannot damage every wheel in a frame');
 tires.step(1,0,false,2,1,2400);assert.equal(tires.punctures,4,'lifting off does not repair the tire');
 tires.fit('hard');assert.equal(tires.punctures,0);assert.equal(tires.wear,0);
 tires.wear=1;tires.step(0,0,false,0,10,2400);assert.equal(tires.punctures,0);
 tires.step(1,0,false,15,.1,2400);assert.equal(tires.punctures,2,'exhausted rear tire fails under driving load');
});
test('punctured tires are replaced during the wheel fitting phase, not on pit request',()=>{
 const tires=new TireSet(),pit=new PitStop();tires.impact(0,1);pit.request();pit.next='medium';pit.enter(.02,10);
 pit.phase='service';pit.step(2.5,270,tires);assert.equal(tires.punctures,1);assert.equal(pit.speed,0);
 pit.step(.1,270,tires);assert.equal(tires.punctures,0);assert.equal(tires.compound,'medium');assert.equal(tires.wear,0);
 pit.step(1,270,tires);assert.equal(pit.phase,'exit');assert.equal(pit.stops,1);
});
for(const hz of [60,120])test(`pit stop at ${hz} Hz stops, fits selected tires, and rejoins once`,()=>{
 const pit=new PitStop(),tires=new TireSet();tires.wear=.8;pit.next='hard';pit.request();pit.enter(.02,70);let stopped=0,changed=false,lastU=0;
 for(let i=0;i<60*hz&&pit.active;i++){
  const phase=pit.phase;pit.step(1/hz,270,tires);
  assert.ok(pit.speed<=PIT_LIMIT+.0001);assert.ok(pit.u>=lastU);lastU=pit.u;
  if(phase==='service'){stopped+=1/hz;assert.equal(pit.speed,0);}
  if(tires.compound==='hard'){changed=true;assert.equal(tires.wear,0);assert.ok(pit.service>=2.6);}
 }
 assert.equal(pit.active,false);assert.equal(pit.stops,1);assert.equal(pit.requested,false);assert.ok(changed);assert.ok(Math.abs(stopped-SERVICE_SECONDS)<2/hz);assert.equal(pitTrackT(pit.u),.12);
 pit.step(30,270,tires);assert.equal(pit.stops,1);
});
test('driving through the pit lane does not invent a lap or skip sectors',()=>{
 const tracker=new LapTracker();for(let i=0;i<=100;i++)tracker.update(pitTrackT(i/100));assert.equal(tracker.lap,0);
 for(let i=120;i<1000;i++)tracker.update(i/1000);tracker.update(0);assert.equal(tracker.lap,1);
 for(let i=0;i<=100;i++)tracker.update(pitTrackT(i/100));assert.equal(tracker.lap,1);
});
test('cancelled request never sends the car into the pit lane',()=>{const p=new PitStop();p.request();p.request();assert.equal(p.enter(.021,40),false);});
