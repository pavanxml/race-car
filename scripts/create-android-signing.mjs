import {randomBytes} from 'node:crypto';
import {mkdir,access,writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
const dir=path.join(os.homedir(),'.apex-formula-signing'),config=path.join(dir,'release.json');
try{await access(config);console.log('Existing release signing key retained.');process.exit(0);}catch{}
await mkdir(dir,{recursive:true,mode:0o700});
const password=randomBytes(32).toString('base64url'),keystore=path.join(dir,'apex-formula-release.jks'),alias='apex-formula';
const executable=process.env.JAVA_HOME?path.join(process.env.JAVA_HOME,'bin',process.platform==='win32'?'keytool.exe':'keytool'):'keytool';
const r=spawnSync(executable,['-genkeypair','-keystore',keystore,'-storetype','JKS','-alias',alias,'-keyalg','RSA','-keysize','4096','-validity','10000','-storepass:env','APEX_SIGN_PASSWORD','-keypass:env','APEX_SIGN_PASSWORD','-dname','CN=APEX Formula, OU=Game Release, O=APEX Formula'],{stdio:'inherit',env:{...process.env,APEX_SIGN_PASSWORD:password}});if(r.status!==0)process.exit(r.status??1);
await writeFile(config,JSON.stringify({keystore,alias,storePassword:password,keyPassword:password},null,2),{mode:0o600});
if(process.platform==='win32'){
 const who=spawnSync('whoami',[],{encoding:'utf8'}).stdout.trim();
 const acl=spawnSync('icacls',[dir,'/inheritance:r','/grant:r',`${who}:(OI)(CI)F`],{stdio:'inherit'});if(acl.status!==0)throw new Error('Could not restrict signing folder access');
}
console.log(`Release signing key saved outside the repository: ${dir}. Back up this folder privately to sign future updates.`);
