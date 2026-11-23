import type {CapacitorConfig} from '@capacitor/cli';
const config:CapacitorConfig={appId:'com.pavanxml.apexformula',appName:'APEX Formula',webDir:'dist/native',android:{path:'native/android',backgroundColor:'#111316',allowMixedContent:false,webContentsDebuggingEnabled:false},server:{androidScheme:'https'},plugins:{CapacitorHttp:{enabled:false}}};
export default config;
