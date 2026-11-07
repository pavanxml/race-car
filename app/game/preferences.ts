import {clampSensitivity,DEFAULT_SENSITIVITY} from './driver-controls';
export type Preferences={version:2;quality:string;volume:number;stats:boolean;sensitivity:number};
export const DEFAULT_PREFERENCES:Preferences={version:2,quality:'auto',volume:.6,stats:false,sensitivity:DEFAULT_SENSITIVITY};
export function readPreferences(value:unknown):Preferences{
 const p=(value&&typeof value==='object'?value:{}) as Partial<Preferences>;
 // Earlier releases selected Ultra automatically. Migrate that old default once.
 const quality=['auto','high','balanced','low'].includes(p.quality??'')?p.quality!:'auto';
 return {version:2,quality:p.version!==2&&quality==='high'?'auto':quality,volume:typeof p.volume==='number'&&Number.isFinite(p.volume)?Math.max(0,Math.min(1,p.volume)):.6,stats:p.stats===true,sensitivity:clampSensitivity(p.sensitivity??DEFAULT_SENSITIVITY)};
}
