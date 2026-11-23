import {spawnSync} from 'node:child_process';
import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
const signingFile=process.env.APEX_SIGNING_CONFIG||path.join(os.homedir(),'.apex-formula-signing','release.json');
const {version}=JSON.parse(await readFile('package.json','utf8'));
let signing={};try{signing=JSON.parse(await readFile(signingFile,'utf8'));}catch{}
const env={...process.env,APEX_KEYSTORE:process.env.APEX_KEYSTORE||signing.keystore,APEX_STORE_PASSWORD:process.env.APEX_STORE_PASSWORD||signing.storePassword,APEX_KEY_ALIAS:process.env.APEX_KEY_ALIAS||signing.alias,APEX_KEY_PASSWORD:process.env.APEX_KEY_PASSWORD||signing.keyPassword};
if(!env.APEX_KEYSTORE||!env.APEX_STORE_PASSWORD||!env.APEX_KEY_ALIAS||!env.APEX_KEY_PASSWORD)throw new Error('Release signing is required. See docs/BUILDING.md; no debug APK will be published.');
const sdk=env.ANDROID_HOME||env.ANDROID_SDK_ROOT||(process.platform==='win32'?path.join(os.homedir(),'AppData','Local','Android','Sdk'):null);
if(sdk)await writeFile('native/android/local.properties',`sdk.dir=${sdk.replaceAll('\\','/').replace(':','\\:')}\n`);
const command=process.platform==='win32'?'gradlew.bat':'./gradlew';
const r=spawnSync(command,['--no-daemon','assembleRelease','lintRelease'],{cwd:'native/android',stdio:'inherit',env,shell:process.platform==='win32'});if(r.status!==0)process.exit(r.status??1);
await mkdir(`releases/${version}`,{recursive:true});await copyFile('native/android/app/build/outputs/apk/release/app-release.apk',`releases/${version}/APEX-Formula-${version}-Android.apk`);
