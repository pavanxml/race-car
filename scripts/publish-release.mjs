// This file uses only Node built-ins, so it also runs from WSL without npm install.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('../',import.meta.url)));
function run(cmd,args,options={}){const r=spawnSync(cmd,args,{encoding:'utf8',stdio:options.capture?'pipe':'inherit'});if(r.error)throw r.error;if(r.status!==0&&!options.allowFailure)throw new Error(`${cmd} failed with exit code ${r.status}`);return r;}
const {version}=JSON.parse(await readFile('package.json','utf8')),tag=`v${version}`,dir=`releases/${version}`,repo='pavanxml/race-car';
const manifest=JSON.parse(await readFile(`${dir}/release-manifest.json`,'utf8'));
const head=run('git',['rev-parse','HEAD'],{capture:true}).stdout.trim();
if(manifest.sourceCommit!==head)throw new Error('These installers belong to another source commit. Rebuild and prepare the release.');
if(run('git',['status','--porcelain'],{capture:true}).stdout.trim())throw new Error('Commit the source changes before publishing.');
if(run('git',['branch','--show-current'],{capture:true}).stdout.trim()!=='main')throw new Error('Switch to the verified main branch first.');
for(const a of manifest.assets){const bytes=await readFile(`${dir}/${a.name}`);if(createHash('sha256').update(bytes).digest('hex')!==a.sha256)throw new Error(`Checksum mismatch: ${a.name}`);}
run('gh',['auth','status']);
if(run('gh',['release','view',tag,'--repo',repo],{capture:true,allowFailure:true}).status===0)throw new Error(`${tag} already exists. Use a new version; existing release files will not be replaced.`);
const remote='https://github.com/pavanxml/race-car.git';
run('git',['push',remote,'main:main']);
const localTag=run('git',['rev-parse','--verify',`${tag}^{commit}`],{capture:true,allowFailure:true});
if(localTag.status===0&&localTag.stdout.trim()!==head)throw new Error('Existing tag points to a different commit');
if(localTag.status!==0)run('git',['tag','-a',tag,'-m',`APEX Formula ${version}`]);
run('git',['push',remote,`refs/tags/${tag}`]);
const files=[...manifest.assets.map(a=>`${dir}/${a.name}`),`${dir}/INSTALL.md`,`${dir}/SHA256SUMS.txt`,`${dir}/release-manifest.json`];
run('gh',['release','create',tag,'--repo',repo,'--verify-tag','--draft','--title',`APEX Formula ${version}`,'--notes-file',`${dir}/RELEASE-NOTES.md`,...files]);
const release=JSON.parse(run('gh',['release','view',tag,'--repo',repo,'--json','assets'],{capture:true}).stdout);
for(const asset of manifest.assets)if(!release.assets.some(a=>a.name===asset.name&&a.size===asset.bytes))throw new Error('Upload verification failed. The release remains a draft.');
run('gh',['release','edit',tag,'--repo',repo,'--draft=false']);
console.log(`Published https://github.com/${repo}/releases/tag/${tag}`);
