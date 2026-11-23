import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('.',import.meta.url));
export default defineConfig({root,publicDir:'../public',plugins:[react()],resolve:{alias:[{find:'../platform/api',replacement:fileURLToPath(new URL('./api.ts',import.meta.url))}]},build:{outDir:'../dist/native',emptyOutDir:true,target:'es2022'},server:{host:'127.0.0.1',port:5174,proxy:{'/api':{target:'https://apex-racing-unleashed-nov7.rakesh637413.chatgpt.site',changeOrigin:true}}}});
