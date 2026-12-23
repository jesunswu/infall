import {orbit} from './orbit.js';
import {sampleShot} from './shot.js';
import {kerrOrbit} from './kerrOrbit.js';
import {evaRun} from './evaGame.js';
import {solveOrbit,presetOrbit} from './labOrbit.js';
const entries=[];
const flights=new Map();
export function flight(c){
  const key=JSON.stringify(c??null);
  if(!flights.has(key)){
    const o=solveOrbit(c??presetOrbit('whirl',{spin:.9,startRs:10}));
    if(flights.size>=8)flights.delete(flights.keys().next().value);
    flights.set(key,o);
    flights.set(JSON.stringify(o.config),o);
  }
  return flights.get(key);
}
export function labMode(replay={}){
 const o=flight(replay.orbit),c=o.config,astro=replay.view==='astronaut';
 return Object.freeze({modeId:'orbit-lab',family:'lab',lab:true,metric:c.spin?'kerr':'schwarzschild',clock:'proper',
   spacetime:c.spin?'kerr':'schwarzschild',view:astro?'astronaut':'original',massSolar:4e6,target:'Sagittarius A*',
   spin:c.spin,startRs:c.startRs,xStart:c.startRs*2,offset:0,
   tErgo:o.tErgo,tTurn:o.tTurn,tH:o.tH,tInside:o.tInside,tCut:o.tEnd,duration:o.tEnd,endHold:o.tH==null?0:2,
   outcome:o.outcome,vFovDeg:68,orbit:c,guide:replay.guide??'flight',audioProfile:astro?'helmet':'score'});
}
function storyMode(replay){
 const path=evaRun(replay).path;
 return Object.freeze({modeId:replay?.orbit?'custom-eva':'kerr-eva',...(replay?.orbit?{lab:true,orbit:replay.orbit,
   spacetime:replay.orbit.spin?'kerr':'schwarzschild',outcome:path.outcome,tTurn:path.tTurn,openTime:path.openTime}:{}),family:'eva',story:true,metric:replay?.orbit?.spin===0?'schwarzschild':'kerr',clock:'proper',
   view:'astronaut',massSolar:4e6,target:'Sagittarius A*',spin:replay?.orbit?.spin??.9,startRs:replay?.orbit?.startRs??6.25,xStart:replay?.orbit?2*replay.orbit.startRs:12.5,offset:0,
   tErgo:path.tErgo,tH:path.tH,tInside:path.tInside,tCut:path.tCut,duration:path.tCut,endHold:path.tH==null?0:2,
   vFovDeg:61,audioProfile:'eva'});
}
for(const [family,startRs] of [['classic',34],['10rs',10],['34rs',34]]){
  const classic=family==='classic', xStart=2*startRs;
  const tH=classic?69:-orbit.tauAt(xStart);
  const tCut=classic?80:tH+orbit.tauAt(.1);
  const endHold=classic?0:(startRs===10?848:5259)-tCut;
  for(const [suffix,view] of [['astro','astronaut'],['cinema','original']]){
    entries.push(Object.freeze({modeId:family+'-'+suffix,family,metric:'schwarzschild',massSolar:classic?1e6:4e6,startRs,xStart,view,
      clock:classic?'classic':'proper',tH,tCut,duration:tCut,endHold,
      tPhoton:classic?62:tH+orbit.tauAt(3),
      audioProfile:classic?'classic-'+suffix:(suffix==='astro'?'helmet':'score')}));
  }
}
for(const startRs of [10,34]){
  const family='kerr-'+startRs+'rs',offset=startRs===10?kerrOrbit.offset:0;
  const tCut=kerrOrbit.tCut-offset;
  for(const [suffix,view] of [['astro','astronaut'],['cinema','original']]){
    entries.push(Object.freeze({modeId:family+'-'+suffix,family,metric:'kerr',massSolar:4e6,
      startRs,xStart:2*startRs,view,spin:kerrOrbit.spin,clock:'proper',offset,
      tJoin:kerrOrbit.offset-offset,tErgo:kerrOrbit.tErgo-offset,tH:kerrOrbit.tH-offset,
      tInside:kerrOrbit.tInside-offset,tCut,duration:tCut,endHold:2,
      vFovDeg:suffix==='astro'?60:52,audioProfile:suffix==='astro'?'helmet':'score'}));
  }
}
for(let i=0;i<entries.length;i++)if(entries[i].massSolar===4e6)entries[i]=Object.freeze({...entries[i],target:'Sagittarius A*'});
entries.push(storyMode());
export const modes=Object.freeze(entries);
const byId=new Map(modes.map(m=>[m.modeId,m]));
export function modeFor(metric,startRs,view,clock='proper'){
  const m=modes.find(m=>m.metric===metric&&m.startRs===startRs&&m.view===view&&m.clock===clock);
  if(!m)throw Error('Unknown INFALL mode '+[metric,startRs,view,clock].join('/'));
  return m;
}
export function pairFor(m){
  if(m.story)return m;
  if(m.lab)return labMode({...m,view:m.view==='astronaut'?'original':'astronaut'});
  return modeFor(m.metric,m.startRs,m.view==='astronaut'?'original':'astronaut',m.clock);
}
export function resolve({modeId,view,replay}={}){
  if(modeId==='orbit-lab')return labMode(replay);
  if(modeId==='custom-eva'&&!replay?.orbit)throw Error('Select a ship orbit for this flight.');
  if((modeId==='custom-eva'||modeId==='kerr-eva')&&replay!=null)return storyMode(replay);
  if(modeId===undefined){
    if(view===undefined)return byId.get('10rs-astro');
    if(view==='astronaut')return byId.get('classic-astro');
    if(view==='original')return byId.get('classic-cinema');
    throw Error('Unknown view '+String(view));
  }
  const m=byId.get(modeId);
  if(!m)throw Error('Unknown INFALL modeId '+String(modeId));
  return m;
}
export function state(T,modeId,replay){
  if(!Number.isFinite(T))throw Error('Expected finite time in seconds');
  const m=resolve({modeId,replay}),cut=T>=m.tCut&&!(m.lab&&m.tH==null),t=Math.min(m.tCut,Math.max(0,T));
  if(m.story){
    const run=evaRun(replay);
    return {...m,...run.path.sample(t),cut,ship:run.path.ship(t),eva:run.sample(t)};
  }
  if(m.lab)return {...m,...flight(m.orbit).sample(t),cut};
  if(m.metric==='kerr'){
    const e=kerrOrbit.sample(cut?kerrOrbit.tCut:t+m.offset);
    return {...m,...e,cut};
  }
  if(m.clock==='classic'){
    const s=sampleShot(t,16/9,m.view);
    return {...m,x:s.r,cut,phi:s.phi,vFovDeg:360*Math.atan(s.vf)/Math.PI};
  }
  const o=orbit.sample(cut?orbit.tauAt(.1):t-m.tH);
  return {...m,...o,cut,vFovDeg:68};
}
