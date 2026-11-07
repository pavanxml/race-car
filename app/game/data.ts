export const CARS = [
  {id:'vortex',name:'AF-01',brand:'AURELIA GP',class:'F1',power:1000,speed:345,accel:2.6,grip:94,price:0,color:'#ef493d',shape:0,desc:'A ground-effect challenger. Hybrid V6 power, a carbon monocoque, and an uncompromising pursuit of the perfect lap.'},
  {id:'phantom',name:'NR-26',brand:'NOCTIS RACING',class:'F1',power:1025,speed:350,accel:2.5,grip:96,price:32000,color:'#a7b8d5',shape:1,desc:'A precision-engineered Formula machine. Aggressive aero and razor-sharp front-end response.'},
  {id:'strada',name:'RC-7',brand:'ROSSO CORSA',class:'F1',power:1040,speed:355,accel:2.4,grip:95,price:48000,color:'#f24b45',shape:2,desc:'Italian racing spirit. A high-revving hybrid V6 and a chassis built to attack the apex.'},
  {id:'spectre',name:'ZX-01',brand:'ZENITH WORKS',class:'F1',power:1065,speed:362,accel:2.3,grip:98,price:76000,color:'#51d8cb',shape:1,desc:'A new era of ground-effect performance. Every aero surface is engineered for the podium.'},
  {id:'comet',name:'FGP-22',brand:'FALKEN GP',class:'F1',power:980,speed:338,accel:2.7,grip:99,price:22000,color:'#e9e4da',shape:2,desc:'Maximum downforce. A planted chassis and exceptional mechanical grip through demanding corners.'},
  {id:'inferno',name:'IR-09',brand:'INFERNO RACING',class:'F1',power:1080,speed:368,accel:2.3,grip:97,price:110000,color:'#f69838',shape:0,desc:'Our ultimate Grand Prix challenger. Peak hybrid output with a low-drag aerodynamic package.'},
] as const;
export type Car = typeof CARS[number];
export const TRACKS = [
 {id:'coast',name:'Azure Bay GP',location:'MONTE CARLO · COASTAL',tag:'COASTAL GRAND PRIX',theme:'coast',length:'1.8',difficulty:'INTERMEDIATE',color:'#739da6',description:'Ocean air. Golden light. A ribbon of asphalt along the edge of the world.',points:[[0,-90],[0,-220],[80,-325],[170,-350],[235,-280],[180,-200],[310,-160],[410,-200],[470,-80],[370,30],[260,40],[240,120],[100,180],[-80,110],[-100,30],[0,0]],laps:3},
 {id:'neon',name:'Marina Night GP',location:'SINGAPORE · STREET',tag:'NIGHT GRAND PRIX',theme:'neon',length:'1.7',difficulty:'TECHNICAL',color:'#a488c5',description:'Thread the neon-lit streets. Own the city after dark.',points:[[0,-90],[0,-240],[140,-240],[150,-360],[300,-360],[340,-220],[250,-180],[260,-60],[430,-20],[400,160],[200,160],[160,70],[40,170],[-100,130],[-130,10],[0,0]],laps:3},
 {id:'canyon',name:'Sakhir Dunes GP',location:'BAHRAIN · DESERT',tag:'DESERT GRAND PRIX',theme:'canyon',length:'2.0',difficulty:'HIGH SPEED',color:'#bd8e6a',description:'Open skies and sweeping turns through ancient red rock.',points:[[0,0],[-80,-240],[60,-400],[300,-380],[430,-250],[300,-180],[420,-60],[380,30],[480,200],[230,260],[160,150],[60,170]],laps:3},
] as const;
export type Track = typeof TRACKS[number];
export const EVENTS = [
 {id:0,name:'First Light',track:'coast',laps:1,reward:5000,chapter:'01',goal:'Finish in the top 3'},
 {id:1,name:'After Hours',track:'neon',laps:2,reward:7500,chapter:'02',goal:'Finish in the top 3'},
 {id:2,name:'Desert Heat',track:'canyon',laps:2,reward:10000,chapter:'03',goal:'Finish in the top 3'},
 {id:3,name:'Coast to Glory',track:'coast',laps:3,reward:12500,chapter:'04',goal:'Finish in the top 3'},
 {id:4,name:'Neon Crown',track:'neon',laps:3,reward:16000,chapter:'05',goal:'Finish in the top 3'},
 {id:5,name:'The Apex',track:'canyon',laps:3,reward:22000,chapter:'06',goal:'Finish in the top 3'},
];
export const ACHIEVEMENTS=[{id:'first',name:'Off the line',description:'Complete your first race'},{id:'winner',name:'Podium royalty',description:'Win a race'},{id:'drifter',name:'Sideways thinking',description:'Score 500 drift points in one race'},{id:'collector',name:'Dream garage',description:'Own three cars'},{id:'veteran',name:'Road warrior',description:'Complete ten races'},{id:'champion',name:'The Apex',description:'Complete all six career chapters'}];
export type OwnedCar={carId:string;color:string;engine:number;handling:number;nitro:number};
export type Profile={id:string;name:string;credits:number;xp:number;selectedCar:string;career:number;races:number;wins:number};
export type GameData={profile:Profile;cars:OwnedCar[];history:any[];achievements:string[];leaderboard:any[]};
export type RaceConfig={id:string;track:string;mode:'quick'|'career'|'time'|'multi';laps:number;event?:number;room?:string;startsAt?:number;grid?:number;difficulty:number};
export type RaceResult={pitStops?:number;compound?:string;tireWear?:number;time:number;bestLap:number;position:number;drift:number;topSpeed:number};
export const formatTime=(s:number)=>`${Math.floor(s/60).toString().padStart(2,'0')}:${(s%60).toFixed(2).padStart(5,'0')}`;
export const money=(n:number)=>new Intl.NumberFormat('en-US').format(n);
