import {orbit} from './orbit.js';
import {sampleShot} from './shot.js';
const entries=[];
for(const [family,startRs] of [['classic',34],['10rs',10],['34rs',34]]){
  const classic=family==='classic', xStart=2*startRs;
  const tH=classic?69:-orbit.tauAt(xStart);
  const tCut=classic?80:tH+orbit.tauAt(.1);
  const endHold=classic?0:(startRs===10?848:5259)-tCut;
  for(const [suffix,view] of [['astro','astronaut'],['cinema','original']]){
    entries.push(Object.freeze({modeId:family+'-'+suffix,family,massSolar:classic?1e6:4e6,startRs,xStart,view,
      clock:classic?'classic':'proper',tH,tCut,duration:tCut,endHold,
      tPhoton:classic?62:tH+orbit.tauAt(3),
      audioProfile:classic?'classic-'+suffix:(suffix==='astro'?'helmet':'score')}));
  }
}
export const modes=Object.freeze(entries);
const byId=new Map(modes.map(m=>[m.modeId,m]));
export function resolve({modeId,view}={}){
  if(modeId===undefined){
    if(view===undefined)return modes[2];
    if(view==='astronaut')return modes[0];
    if(view==='original')return modes[1];
    throw Error('Unknown view '+String(view));
  }
  const m=byId.get(modeId);
  if(!m)throw Error('Unknown INFALL modeId '+String(modeId));
  return m;
}
export function state(T,modeId){
  if(!Number.isFinite(T))throw Error('Expected finite time in seconds');
  const m=resolve({modeId}),cut=T>=m.tCut,t=Math.min(m.tCut,Math.max(0,T));
  if(m.clock==='classic'){
    const s=sampleShot(t,16/9,m.view);
    return {...m,x:s.r,cut,phi:s.phi,vFovDeg:360*Math.atan(s.vf)/Math.PI};
  }
  const o=orbit.sample(cut?orbit.tauAt(.1):t-m.tH);
  return {...m,...o,cut,vFovDeg:68};
}
