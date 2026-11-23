import {readFile,writeFile,copyFile,readdir,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
const {version}=JSON.parse(await readFile('package.json','utf8')),dir=`releases/${version}`;
const git=spawnSync('git',['rev-parse','HEAD'],{encoding:'utf8'});if(git.status!==0)throw new Error('A source commit is required');
const names=[`APEX-Formula-${version}-Windows-x64-Setup.exe`,`APEX-Formula-${version}-Android.apk`];
const assets=[];for(const name of names){const bytes=await readFile(`${dir}/${name}`);if(bytes.length<1000000)throw new Error(`Installer is incomplete: ${name}`);assets.push({name,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});}
await copyFile('docs/INSTALL.md',`${dir}/INSTALL.md`);await copyFile(`docs/releases/v${version}.md`,`${dir}/RELEASE-NOTES.md`);
await writeFile(`${dir}/SHA256SUMS.txt`,assets.map(a=>`${a.sha256}  ${a.name}`).join('\n')+'\n');
await writeFile(`${dir}/release-manifest.json`,JSON.stringify({version,sourceCommit:git.stdout.trim(),repository:'https://github.com/pavanxml/race-car',website:'https://apex-racing-unleashed-nov7.rakesh637413.chatgpt.site/',assets},null,2)+'\n');
console.log(`Prepared ${dir}: installers, checksums, installation guide and source manifest.`);
