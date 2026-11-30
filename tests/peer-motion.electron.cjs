const {app,BrowserWindow}=require('electron');
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
app.setPath('userData',path.resolve('.sites-runtime/peer-browser-profile'));
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const run=(window,code)=>window.webContents.executeJavaScript(code);
app.whenReady().then(async()=>{
 setTimeout(()=>{console.error('Two-driver browser test timed out');app.exit(1);},90000);
 const windows=[];
 try{
  for(let i=0;i<2;i++){
   const window=new BrowserWindow({show:false,width:1100,height:650,webPreferences:{offscreen:true,backgroundThrottling:false}});windows.push(window);
   window.webContents.on('console-message',event=>{if(event.level==='error')console.log(event.message);});
   await window.loadURL('http://127.0.0.1:5192/tests/peer-motion.html');
  }
  for(let tries=0;tries<120;tries++){if((await Promise.all(windows.map(w=>run(w,'!!window.raceTest')))).every(Boolean))break;if(tries===119)throw new Error('Car test did not load');await delay(500);}
  await Promise.all(windows.map((w,i)=>run(w,`raceTest.start('${i?'b':'a'}')`)));
  console.log('Both car scenes loaded; starting peer connections.');
  const begin=Date.now();let connected=false,connectedAt=0;
  // Simulate slow room replies for signalling; motion then runs independently.
  while(Date.now()-begin<45000&&(!connectedAt||Date.now()-connectedAt<15000)){
   const signals=await Promise.all(windows.map(w=>run(w,'raceTest.signals()')));await delay(600);
   await Promise.all(windows.map((w,i)=>run(w,`raceTest.roster(${JSON.stringify([{id:i?'a':'b',online:true,state:{realtime:1,rtc:signals[1-i]}}])})`)));
   const statuses=await Promise.all(windows.map(w=>run(w,'raceTest.status()')));if(statuses.every(s=>s.active)){connected=true;connectedAt||=Date.now();}
  }
  const statuses=await Promise.all(windows.map(w=>run(w,'raceTest.status()')));console.log(JSON.stringify({connected,statuses},null,2));assert.ok(connected,'real peer channels must connect');
  for(const s of statuses){assert.ok(s.received>150,'movement must continue independently of 600 ms signalling replies');assert.ok(s.p95<2,'passing car stays within half a car length');assert.ok(s.maxNormalStep<4,'packets must not cause a sudden jump on a normal render frame');assert.ok(s.frames>100&&s.draws>10);assert.deepEqual(s.models,['detailed','detailed']);}
  for(let i=0;i<2;i++){await run(windows[i],'raceTest.pose(8)');await fs.writeFile(`.sites-runtime/peer-motion-driver-${i+1}.png`,(await windows[i].webContents.capturePage()).toPNG());}
  // Data loss must switch the status back to the HTTP path and recover.
  await run(windows[0],'raceTest.send(false)');await delay(800);assert.equal((await run(windows[1],'raceTest.status()')).active,false,'lost movement returns to the HTTP fallback even if the channel is still open');
  await run(windows[0],'raceTest.send(true)');await delay(400);assert.equal((await run(windows[1],'raceTest.status()')).active,true,'movement recovers after packet loss');
  await Promise.all(windows.map(w=>run(w,'raceTest.stop()')));console.log('Real Chromium two-driver movement, signalling and rendered assets passed.');app.exit(0);
 }catch(error){console.error(error);app.exit(1);}
});
