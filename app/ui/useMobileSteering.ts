'use client';
import {useEffect,useRef,useState,type RefObject} from 'react';
import type {RaceEngine} from '../game/scene';
import {TiltSteering} from '../game/tilt-steering';

type MotionStatus='idle'|'requesting'|'waiting'|'ready'|'denied'|'unavailable';
type MotionAPI=typeof DeviceOrientationEvent & {requestPermission?:()=>Promise<string>};
type LockableOrientation=ScreenOrientation & {lock?:(orientation:string)=>Promise<void>};
export function useMobileSteering(engine:RefObject<RaceEngine|null>){
 const [mobile,setMobile]=useState(false),[portrait,setPortrait]=useState(false);
 const [status,setStatus]=useState<MotionStatus>('idle'),[mode,setMode]=useState<'tilt'|'buttons'>('tilt');
 const sensor=useRef(new TiltSteering()),axis=useRef<number|undefined>(undefined),alive=useRef(true);
 const listener=useRef<((event:DeviceOrientationEvent)=>void)|null>(null),timeout=useRef<ReturnType<typeof setTimeout>|null>(null),locked=useRef(false);
 const current=useRef({mobile,portrait,mode});current.current={mobile,portrait,mode};
 function writeAxis(value:number|undefined){axis.current=value;if(engine.current)engine.current.steeringAxis=value;}
 function recenter(){sensor.current.recenter();writeAxis(current.current.mobile&&current.current.mode==='tilt'?0:undefined);}
 function detach(){if(listener.current)window.removeEventListener('deviceorientation',listener.current);listener.current=null;if(timeout.current)clearTimeout(timeout.current);}
 useEffect(()=>{
  alive.current=true;
  const query=window.matchMedia('(pointer:coarse), (max-width:760px), (max-height:540px)');
  const resize=()=>{const isMobile=query.matches||navigator.maxTouchPoints>0;setMobile(isMobile);setPortrait(innerHeight>innerWidth);sensor.current.recenter();writeAxis(isMobile&&current.current.mode==='tilt'?0:undefined);};
  const suspend=()=>{engine.current?.blur();recenter();};
  resize();window.addEventListener('resize',resize);window.addEventListener('orientationchange',resize);window.addEventListener('blur',suspend);document.addEventListener('visibilitychange',suspend);
  return()=>{alive.current=false;detach();window.removeEventListener('resize',resize);window.removeEventListener('orientationchange',resize);window.removeEventListener('blur',suspend);document.removeEventListener('visibilitychange',suspend);if(locked.current)try{screen.orientation?.unlock();}catch{}writeAxis(undefined);};
 },[]);
 async function landscape(){
  try{if(!document.fullscreenElement&&document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();}catch{}
  if(!alive.current)return;
  try{const orientation=screen.orientation as LockableOrientation|undefined;if(orientation?.lock){await orientation.lock('landscape');locked.current=true;}}catch{}
 }
 async function enableTilt(){
  detach();recenter();setMode('tilt');setStatus('requesting');
  const api=window.DeviceOrientationEvent as MotionAPI|undefined;
  if(!api||!window.isSecureContext){setStatus('unavailable');return;}
  // Request sensor permission in the tap handler, before awaiting fullscreen.
  try{
   const permission=api.requestPermission?api.requestPermission():Promise.resolve('granted');
   void landscape();
   if(await permission!=='granted'){if(alive.current)setStatus('denied');return;}
   if(!alive.current)return;
   setStatus('waiting');let received=false;
   listener.current=(event:DeviceOrientationEvent)=>{
    if(document.hidden||current.current.mode!=='tilt')return;
    const angle=screen.orientation?.angle??(window as Window & {orientation?:number}).orientation??0;
    const next=sensor.current.sample(event.beta,event.gamma,angle,performance.now());
    if(next===null)return;
    received=true;if(timeout.current)clearTimeout(timeout.current);
    if(current.current.portrait){writeAxis(0);sensor.current.recenter();return;}
    writeAxis(next);setStatus('ready');
   };
   window.addEventListener('deviceorientation',listener.current);
   timeout.current=setTimeout(()=>{if(alive.current&&!received)setStatus('unavailable');},5000);
  }catch{if(alive.current)setStatus('denied');}
 }
 function useButtons(){detach();setMode('buttons');sensor.current.recenter();writeAxis(undefined);void landscape();}
 return {mobile,portrait,mode,status,axis,blocked:mobile&&(portrait||(mode==='tilt'&&status!=='ready')),enableTilt,useButtons,recenter};
}
