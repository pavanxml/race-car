// Build-time downloads only. Runtime assets are self-hosted; no live API dependency.
import {mkdir,writeFile} from 'node:fs/promises';
import sharp from 'sharp';
const root=new URL('../public/materials/',import.meta.url);
await mkdir(root,{recursive:true});
const requests=[
 ['asphalt_02','Diffuse','1k','jpg','asphalt-color.jpg'],
 ['asphalt_02','nor_gl','1k','jpg','asphalt-normal.jpg'],
 ['asphalt_02','Rough','1k','jpg','asphalt-rough.jpg'],
 ['aerial_grass_rock','Diffuse','1k','jpg','grass-color.jpg'],
 ['aerial_grass_rock','nor_gl','1k','jpg','grass-normal.jpg'],
 ['aerial_sand','Diffuse','1k','jpg','sand-color.jpg'],
 ['aerial_sand','nor_gl','1k','jpg','sand-normal.jpg'],
 ['kloppenheim_06_puresky','hdri','2k','hdr','daylight.hdr'],
 ['kloppenheim_06_puresky','hdri','1k','hdr','daylight-low.hdr'],
 ['qwantani_dusk_2_puresky','hdri','1k','hdr','dusk.hdr'],
];
const metadata=new Map();
for(const id of new Set(requests.map(r=>r[0]))){const response=await fetch('https://api.polyhaven.com/files/'+id);if(!response.ok)throw Error(id+': '+response.status);metadata.set(id,await response.json());}
const records=await Promise.all(requests.map(async([id,type,res,format,name])=>{const asset=metadata.get(id)[type][res][format];const response=await fetch(asset.url);if(!response.ok)throw Error(name+': '+response.status);const input=Buffer.from(await response.arrayBuffer());const data=format==='jpg'?await sharp(input).webp({quality:type==='nor_gl'?92:86}).toBuffer():input;const outputName=name.replace('.jpg','.webp');await writeFile(new URL(outputName,root),data);console.log(outputName,data.byteLength);return {file:outputName,source:'https://polyhaven.com/a/'+id,url:asset.url,license:'CC0-1.0',bytes:data.byteLength};}));
await writeFile(new URL('credits.json',root),JSON.stringify({credit:'Powered by Poly Haven',license:'https://polyhaven.com/license',assets:records},null,2)+'\n');
