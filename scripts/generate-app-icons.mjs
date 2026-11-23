import sharp from 'sharp';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
const svg=await readFile('public/favicon.svg');await mkdir('native/icons',{recursive:true});
const png=await sharp(svg).resize(512,512).png().toBuffer();await writeFile('native/icons/app.png',png);await writeFile('public/app-icon.png',png);
const icon=await sharp(svg).resize(256,256).png().toBuffer(),header=Buffer.alloc(22);header.writeUInt16LE(1,2);header.writeUInt16LE(1,4);header[6]=0;header[7]=0;header.writeUInt16LE(1,10);header.writeUInt16LE(32,12);header.writeUInt32LE(icon.length,14);header.writeUInt32LE(22,18);await writeFile('native/icons/app.ico',Buffer.concat([header,icon]));
for(const [density,size] of Object.entries({mdpi:48,hdpi:72,xhdpi:96,xxhdpi:144,xxxhdpi:192})){
 const dir=`native/android/app/src/main/res/mipmap-${density}`;await mkdir(dir,{recursive:true});
 for(const name of ['ic_launcher','ic_launcher_round'])await sharp(svg).resize(size,size).png().toFile(`${dir}/${name}.png`);
 await sharp(svg).resize(Math.round(size*1.5),Math.round(size*1.5)).extend({top:Math.round(size*.375),bottom:Math.round(size*.375),left:Math.round(size*.375),right:Math.round(size*.375),background:'#13161b'}).png().toFile(`${dir}/ic_launcher_foreground.png`);
}
