export type LoadingProgress={label:string;completed:number;total:number};
export type LoadingStage={label:string;ready:Promise<unknown>};

/** A failed request or GPU worker must never leave the player waiting forever. */
export function waitForLoad<T>(work:Promise<T>,label:string,timeoutMs=15000,signal?:AbortSignal):Promise<T>{
 return new Promise((resolve,reject)=>{
  let settled=false;
  const finish=(error?:unknown,value?:T)=>{
   if(settled)return;settled=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);
   if(error)reject(error);else resolve(value as T);
  };
  const abort=()=>finish(new DOMException('Loading cancelled','AbortError'));
  const timer=setTimeout(()=>{const error=new Error(`${label} took too long. Please retry, or use Performance graphics.`);error.name='LoadingTimeoutError';finish(error);},timeoutMs);
  // Attach both handlers even when already cancelled, to consume late failures.
  work.then(value=>finish(undefined,value),error=>finish(error));
  if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
 });
}

export async function prepareRace(stages:LoadingStage[],warm:()=>Promise<unknown>,onProgress:(progress:LoadingProgress)=>void,signal:AbortSignal,timeoutMs=15000){
 const done=new Set<number>(),total=stages.length+1;
 let active=true;
 const report=()=>{if(active&&!signal.aborted)onProgress({label:stages.find((_,i)=>!done.has(i))?.label??'Preparing graphics',completed:done.size,total});};
 report();
 try{
  await waitForLoad(Promise.all(stages.map(async(stage,i)=>{await stage.ready;done.add(i);report();})),'Race assets',timeoutMs,signal);
  if(signal.aborted)throw new DOMException('Loading cancelled','AbortError');
  await waitForLoad(Promise.resolve().then(warm),'Graphics preparation',timeoutMs,signal);
  if(!signal.aborted)onProgress({label:'Ready to race',completed:total,total});
 }finally{active=false;}
}
