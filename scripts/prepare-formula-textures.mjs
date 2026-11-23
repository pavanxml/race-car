// Run once after replacing the licensed Formula GLBs. Normal builds use the
// checked-in result, so players never need a Basis texture worker at startup.
import fs from 'node:fs/promises';
import {createRequire} from 'node:module';
import sharp from 'sharp';

await fs.mkdir('.sites-runtime',{recursive:true});
await fs.copyFile('public/decoders/basis/basis_transcoder.js','.sites-runtime/basis.cjs');
const require=createRequire(new URL('../.sites-runtime/prepare.cjs',import.meta.url));
const factory=require('./basis.cjs');
const basis=await factory({wasmBinary:await fs.readFile('public/decoders/basis/basis_transcoder.wasm')});
basis.initializeBasis();
const pad=(buffer,fill=0)=>Buffer.concat([buffer,Buffer.alloc((4-buffer.length%4)%4,fill)]);
for(const level of [0,1]){
 const path=`public/models/formula/formula-lod${level}.glb`,source=await fs.readFile(path);
 const jsonLength=source.readUInt32LE(12),gltf=JSON.parse(source.toString('utf8',20,20+jsonLength));
 if(!gltf.extensionsUsed?.includes('KHR_texture_basisu')){console.log(`${path}: already prepared`);continue;}
 if(!gltf.buffers[0]||source.readUInt32LE(24+jsonLength)!==0x004e4942)throw new Error('Expected a single embedded GLB buffer');
 // Preserve every original byte offset, including EXT_meshopt_compression.
 const buffers=[pad(source.subarray(28+jsonLength,28+jsonLength+gltf.buffers[0].byteLength))];
 let length=buffers[0].length;
 for(const image of gltf.images){
  if(image.mimeType!=='image/ktx2')continue;
  const view=gltf.bufferViews[image.bufferView],bytes=buffers[0].subarray(view.byteOffset??0,(view.byteOffset??0)+view.byteLength);
  const file=new basis.KTX2File(new Uint8Array(bytes));
  try{
   if(!file.isValid()||file.getFaces()!==1||file.getLayers()>1||!file.startTranscoding())throw new Error('Unsupported Formula texture');
   const width=file.getWidth(),height=file.getHeight(),rgba=new Uint8Array(file.getImageTranscodedSizeInBytes(0,0,0,13));
   if(!file.transcodeImage(rgba,0,0,0,13,0,-1,-1))throw new Error('Texture transcode failed');
   const png=await sharp(rgba,{raw:{width,height,channels:4}}).png({compressionLevel:9}).toBuffer();
   image.bufferView=gltf.bufferViews.length;image.mimeType='image/png';
   gltf.bufferViews.push({buffer:0,byteOffset:length,byteLength:png.length});
   buffers.push(pad(png));length+=buffers.at(-1).length;
   console.log(`LOD ${level}: ${width} x ${height}, ${png.length} PNG bytes`);
  }finally{file.close();file.delete();}
 }
 for(const texture of gltf.textures){
  if(texture.extensions?.KHR_texture_basisu){texture.source=texture.extensions.KHR_texture_basisu.source;delete texture.extensions.KHR_texture_basisu;if(!Object.keys(texture.extensions).length)delete texture.extensions;}
 }
 for(const key of ['extensionsUsed','extensionsRequired'])if(gltf[key])gltf[key]=gltf[key].filter(name=>name!=='KHR_texture_basisu');
 gltf.buffers[0].byteLength=length;
 const json=pad(Buffer.from(JSON.stringify(gltf)),32),bin=Buffer.concat(buffers),header=Buffer.alloc(20),binHeader=Buffer.alloc(8);
 header.writeUInt32LE(0x46546c67,0);header.writeUInt32LE(2,4);header.writeUInt32LE(28+json.length+bin.length,8);header.writeUInt32LE(json.length,12);header.writeUInt32LE(0x4e4f534a,16);
 binHeader.writeUInt32LE(bin.length,0);binHeader.writeUInt32LE(0x004e4942,4);
 await fs.writeFile(path,Buffer.concat([header,json,binHeader,bin]));
 console.log(`${path}: ${source.length} -> ${28+json.length+bin.length} bytes`);
}
