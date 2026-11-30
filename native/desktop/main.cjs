const {app,BrowserWindow,Menu,protocol,ipcMain,session,shell}=require('electron');
const path=require('node:path');
const fs=require('node:fs/promises');
const SERVER='https://apex-racing-unleashed-nov7.rakesh637413.chatgpt.site';
const ORIGIN='apex://game';
protocol.registerSchemesAsPrivileged([{scheme:'apex',privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true,stream:true}}]);
if(!app.requestSingleInstanceLock())app.quit();
else{
 let window;
 app.on('second-instance',()=>{if(window){if(window.isMinimized())window.restore();window.focus();}});
 app.whenReady().then(async()=>{
  const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2','.wasm':'application/wasm','.json':'application/json','.glb':'model/gltf-binary'};
  const root=path.join(__dirname,'web');
  protocol.handle('apex',async request=>{
   try{const url=new URL(request.url);if(url.host!=='game')return new Response('Not found',{status:404});const file=path.resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
    if(!file.startsWith(root+path.sep))return new Response('Not found',{status:404});
    return new Response(await fs.readFile(file),{headers:{'Content-Type':mime[path.extname(file)]||'application/octet-stream','X-Content-Type-Options':'nosniff'}});
   }catch{return new Response('Not found',{status:404});}
  });
  session.defaultSession.setPermissionRequestHandler((contents,permission,callback)=>callback(contents===window?.webContents&&['fullscreen','clipboard-sanitized-write'].includes(permission)));
  const network=session.fromPartition('persist:apex-multiplayer');
  ipcMain.handle('apex:rooms',async(event,body)=>{
   if(event.sender!==window?.webContents||!event.senderFrame?.url.startsWith(ORIGIN+'/'))throw new Error('Invalid sender');
   if(!body||typeof body!=='object'||!['create','join','poll','ready','start','state','leave'].includes(body.action))throw new Error('Invalid room action');
   const json=JSON.stringify(body);if(json.length>(body.action==='state'?262144:16384))throw new Error('Request too large');
   const response=await network.fetch(SERVER+'/api/rooms',{method:'POST',headers:{'Content-Type':'application/json','Origin':SERVER},body:json,credentials:'include',redirect:'error',signal:AbortSignal.timeout(8000)});
   return {status:response.status,data:await response.json()};
  });
  Menu.setApplicationMenu(null);
  window=new BrowserWindow({title:'APEX Formula',width:1366,height:820,minWidth:900,minHeight:600,backgroundColor:'#111316',icon:path.join(__dirname,'web','app-icon.png'),show:false,webPreferences:{preload:path.join(__dirname,'preload.cjs'),nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true}});
  window.webContents.on('will-navigate',(event,url)=>{if(!url.startsWith(ORIGIN+'/'))event.preventDefault();});
  window.webContents.setWindowOpenHandler(({url})=>{if(url==='https://polyhaven.com/')void shell.openExternal(url);return {action:'deny'};});
  window.webContents.on('before-input-event',(event,input)=>{if(input.type==='keyDown'&&input.key==='F11'){window.setFullScreen(!window.isFullScreen());event.preventDefault();}});
  window.once('ready-to-show',()=>window.show());
  await window.loadURL(ORIGIN+'/index.html');
 });
 app.on('window-all-closed',()=>app.quit());
}
