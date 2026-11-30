import {createServer} from 'vite';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),electron=require('electron');
const server=await createServer({configFile:false,root:process.cwd(),publicDir:'public',server:{host:'127.0.0.1',port:5192,strictPort:true,hmr:false},logLevel:'warn'});
await server.listen();
try{
 const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
 const child=spawn(electron,['tests/peer-motion.electron.cjs'],{env,stdio:'inherit',windowsHide:true});
 const code=await new Promise((resolve,reject)=>{child.on('error',reject);child.on('exit',resolve);});process.exitCode=code??1;
}finally{await server.close();}
