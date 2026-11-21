const redline=12500;
const limits=[78,116,157,200,244,286,329,370];
/** Shared automatic gearbox readout for the wheel, HUD and engine sound. */
export function powertrain(speed:number,throttle=false,reversing=false){
 const kph=Math.max(0,speed*3.6);
 let gear=1;
 while(gear<8&&kph>limits[gear-1]*.94)gear++;
 const rpm=Math.min(redline,Math.max(throttle?5200:3800,kph/limits[gear-1]*redline));
 return {gear:reversing?-1:gear,rpm,shift:Math.max(0,Math.min(1,(rpm-6500)/(redline-6500)))};
}
