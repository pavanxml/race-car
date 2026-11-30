import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {fileURLToPath} from 'node:url';
import {randomBytes} from 'node:crypto';
const root=fileURLToPath(new URL('.',import.meta.url));
// Local reviews can use the local room Worker without changing packaged endpoints.
const roomTarget=process.env.APEX_ROOM_PROXY||'https://apex-racing-unleashed-nov7.rakesh637413.chatgpt.site';
export default defineConfig(({command})=>{
 const nonce=command==='serve'?randomBytes(18).toString('base64'):undefined;
 return {
  root,publicDir:'../public',html:{cspNonce:nonce},
  plugins:[react(),{name:'native-preview-policy',apply:'serve',transformIndexHtml(html){
   return html.replace("script-src 'self'",`script-src 'self' 'nonce-${nonce}'`).replace("connect-src 'self'","connect-src 'self' ws://127.0.0.1:5174 ws://localhost:5174");
  }}],
  resolve:{alias:[{find:'../platform/api',replacement:fileURLToPath(new URL('./api.ts',import.meta.url))}]},
  build:{outDir:'../dist/native',emptyOutDir:true,target:'es2022'},
  server:{host:'127.0.0.1',port:5174,strictPort:true,proxy:{'/api/':{target:roomTarget,changeOrigin:true,headers:{Origin:new URL(roomTarget).origin}}}},
 };
});
