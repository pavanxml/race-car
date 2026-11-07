import {mkdir,writeFile} from 'node:fs/promises';
const root=new URL('../public/fonts/',import.meta.url);await mkdir(root,{recursive:true});
const query='https://fonts.googleapis.com/css2?family=Inter:wght@400..900&family=Manrope:wght@400..800&family=IBM+Plex+Mono:wght@500;600&display=swap';
const response=await fetch(query,{headers:{'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'}});
const css=await response.text();const blocks=[...css.matchAll(/\/\* latin \*\/\s*(@font-face\s*\{[^}]+\})/g)].map(m=>m[1]);if(!blocks.length)throw Error('No Latin font subset');
let local='';for(const block of blocks){const family=block.match(/font-family: '([^']+)'/)[1],weight=block.match(/font-weight: ([^;]+)/)[1],url=block.match(/url\(([^)]+)\)/)[1];const name=family.toLowerCase().replaceAll(' ','-')+'-'+weight.replaceAll(' ','-')+'.woff2';const r=await fetch(url);if(!r.ok)throw Error(r.status);await writeFile(new URL(name,root),Buffer.from(await r.arrayBuffer()));local+=block.replace(url,'/fonts/'+name)+'\n';}
await writeFile(new URL('../app/fonts.css',import.meta.url),local);
for(const [folder,name] of [['inter','Inter'],['manrope','Manrope'],['ibmplexmono','IBM-Plex-Mono']]){const r=await fetch(`https://raw.githubusercontent.com/google/fonts/main/ofl/${folder}/OFL.txt`);if(!r.ok)throw Error(folder+' license');await writeFile(new URL(name+'-OFL.txt',root),await r.text());}
console.log('Self-hosted fonts:',blocks.length);
