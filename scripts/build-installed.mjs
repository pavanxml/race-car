import {spawnSync} from 'node:child_process';
import {cp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));process.chdir(root);
const target=process.argv[2]??'web';
const {version}=JSON.parse(await readFile('package.json','utf8'));
if(!/^\d+\.\d+\.\d+$/.test(version))throw new Error('Use a stable major.minor.patch version');
function run(args){const r=spawnSync(process.execPath,args,{stdio:'inherit',env:process.env});if(r.status!==0)process.exit(r.status??1);}
run(['node_modules/vite/bin/vite.js','build','--config','native/vite.config.ts']);
if(target==='windows'){
 const metadata=JSON.parse(await readFile('native/desktop/package.json','utf8'));metadata.version=version;await writeFile('native/desktop/package.json',JSON.stringify(metadata,null,2)+'\n');
 // The renderer is already bundled; the desktop main process has no npm dependencies.
 await mkdir('native/desktop/node_modules',{recursive:true});
 const web=path.resolve(root,'native/desktop/web');
 if(path.relative(root,web)!==path.join('native','desktop','web'))throw new Error('Invalid desktop output directory');
 await rm(web,{recursive:true,force:true});
 await cp(path.join(root,'dist/native'),web,{recursive:true});
 run(['node_modules/electron-builder/cli.js','--win','--x64','--config','native/electron-builder.yml',`--config.directories.output=releases/${version}`,'--publish','never']);
}else if(target==='android'){
 run(['node_modules/@capacitor/cli/bin/capacitor','sync','android']);
 run(['scripts/build-android.mjs']);
}else if(target!=='web')throw new Error('Use web, windows, or android');
