export const installedApp=false;
export const shareBaseUrl=()=>window.location.origin;
export async function gameApi(body?:object,path='game',signal?:AbortSignal){
 const r=await fetch(`/api/${path}`,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal}:undefined);
 const data:any=await r.json();if(!r.ok)throw new Error(data.error||'Unable to connect. Please try again.');return data;
}
