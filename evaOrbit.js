import {a,xH,xCut,seed,flight,prepareFlight,asEvent,boost} from './evaDynamics.js';
import {opticalLink} from './evaRadio.js';
import {releaseVelocity,outboardKicks} from './evaFeed.js';
import {connect} from './evaRadioSolve.js';
import {solveOrbit,storyCheck} from './labOrbit.js';
import {powered,preparePowered} from './labPowered.js';
const common=seed(), coast=flight(common,{end:-150});
export const evaSep=-coast.atX(12.5);
export const suitMass=158, suitExhaust=700, pulse=.3, pulseCount=8, pulseSec=.5;
export const shipMass=230000,shipDryMass=222600;
export const shipEngine={t:3,duration:40,dir:[1,0,0],fuel:Math.min(shipMass-shipDryMass,shipMass*160/5600),ve:5600};
const cache=new Map();
const sharedFlights=new Map();
// The detached wing's origin is its rigid-body centre of mass. Continue
// the local release velocity at S in the transported axes.
const kicks=[null,[2.026643328638862,.36124162143335653,-1.294689657573503],
  [1.5516656595979097,1.4108477025855455,-.8075682267980043],
  [1.137257150321031,.8115319089576558,-.627923669554852],
  [2.107510755908978,.5196738195956848,-1.9270800541116087]];
const fragmentKick=index=>kicks[index]??[.5+1.5*Math.sin(index*2.4),1.3*Math.cos(index*2.4),1.1*Math.sin(index*1.9)];
export function relativeV(grab,blast=false){
  if(blast)return releaseVelocity(grab,suitMass);
  return grab?[-1.25,-.20,.12]:[-2.35,-.42,.25];
}
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function pulses(burns,sep){
  const out=[];
  for(const b of burns.slice().sort((a,b)=>a.time-b.time)){
    const t=b.time-sep;
    if(out.length===pulseCount)break;
    if(!Number.isFinite(t)||t<0||t<(out.at(-1)?.t??-1)+pulseSec-1e-10)continue;
    if(!b.dir||b.dir.length!==3)continue;
    const n=Math.hypot(...b.dir);
    if(!Number.isFinite(n)||n===0)continue;
    const mass=suitMass*Math.exp(-out.length*pulse/suitExhaust);
    out.push({t,dir:Array.from(b.dir,x=>x/n),duration:pulseSec,ve:suitExhaust,
      fuel:mass*(-Math.expm1(-pulse/suitExhaust))});
  }
  return out;
}
// The airlock clock stays fixed on the incoming worldline. The original
// x=10 reference event anchors that clock even when a release happens earlier.
function release(orbit,sep,blast){
  if(orbit){
    const plan=storyCheck(orbit);
    if(!plan.ok)throw RangeError(plan.reason);
    const {openTime,inner}=plan,sepTime=sep===evaSep?plan.sepTime:openTime+sep;
    const base=solveOrbit(orbit),initial=base.sample(sepTime);
    const settings={exitX:base.sample(openTime).x,innerX:inner};
    const craft=powered(initial,{...settings,mass:shipMass,engines:[shipEngine]});
    function bring(line,t){
      if(t>=sep)return line.sample(t-sep,t);
      return {...base.sample(clamp(openTime+t,0,sepTime)),globalSec:t,innerX:inner,
        mass:line===craft?shipMass:suitMass};
    }
    return {base,initial,craft,bring,check:{...plan,sepTime},
      person:(kick,engines)=>powered(initial,{...settings,kick,engines}),
      fragment:kick=>preparePowered(initial,{...settings,kick})};
  }
  const initial=coast.state(sep-evaSep);
  const initialShip=initial.slice();initialShip[9]=shipMass;
  const extra=evaSep-sep;
  const craft=flight(initialShip,{end:1450+extra,engines:[shipEngine]});
  function bring(line,t){
    if(t>=sep)return asEvent(line.state(t-sep),t);
    const e=asEvent(coast.state(t-evaSep),t);
    // Preserve the original pre-release state for v1/v2 recordings.
    if(line===craft&&(blast||sep!==evaSep))e.mass=shipMass;
    return e;
  }
  return {initial,craft,bring,
    person:(kick,engines)=>flight(boost(initial,kick),{end:950+extra,engines}),
    fragment:kick=>prepareFlight(boost(initial,kick),{end:950+extra})};
}

export function buildEvaOrbit({grab=false,burns=[],orbit,sep=evaSep,blast=false}={}){
  if(!Number.isFinite(sep)||sep<0||sep>evaSep)throw RangeError('Release is outside the incoming maintenance interval.');
  const geometry=orbit?[orbit.spin,orbit.startRs,orbit.i,orbit.w,orbit.phi,orbit.L,orbit.preset,orbit.resolution,orbit.inner]:null;
  const releaseKey=JSON.stringify([geometry,sep,!!blast]);
  const engines=pulses(burns,sep),key=JSON.stringify([releaseKey,!!grab,engines]);
  if(cache.has(key))return cache.get(key);
  let group=sharedFlights.get(releaseKey);
  if(!group){
    group={...release(orbit,sep,blast),free:new Map(),pending:1};
    if(sharedFlights.size>=3)sharedFlights.delete(sharedFlights.keys().next().value);
    sharedFlights.set(releaseKey,group);
  }
  const {base,initial,craft,bring,check}=group;
  const v0=relativeV(grab,blast),path=group.person(v0,engines);
  if(path.outcome==='unresolved')throw RangeError('Powered trajectory unresolved. Increase the offset from the capture boundary.');
  const fromS=t=>t==null?null:sep+t;
  function atX(x,branch='in'){
    if(base){
      const out=branch==='out'||branch==='outbound'||branch==='return'||branch===1;
      if(!out&&x>initial.x){
        const t=base.atX(x);
        return t==null?null:t-check.openTime;
      }
      return fromS(path.atX(x,out));
    }
    if(Math.abs(x-12.5)<1e-11)return 0;
    if(Math.abs(x-xCut)<1e-11)x=xCut;
    if(!(x>=xCut&&x<=12.5))throw RangeError('Radius outside EVA recording');
    return x>initial[1]?evaSep+coast.atX(x):fromS(path.atX(x));
  }
  const tH=base?fromS(path.tH):atX(xH),tInside=base?fromS(path.tInside):atX(1);
  const tCut=base?fromS(path.tEnd):atX(xCut);
  const tErgo=fromS(base?path.tErgo:path.root(z=>z[1]-1-Math.sqrt(1-a*a*Math.cos(z[2])**2)));
  const tTurn=fromS(base?path.tTurn:craft.tTurn),shipH=fromS(craft.tH);
  const sample=t=>bring(path,clamp(t,base?-check.openTime:0,tCut)),shipState=t=>bring(craft,t);
  function dv(t){
    const left=pulseCount*pulse+suitExhaust*Math.log(path.state(t-sep)[base?12:9]/suitMass);
    return left<1e-10?0:Math.min(pulseCount*pulse,left);
  }
  const until=line=>fromS(base?line.until:line.end);
  const link=opticalLink({sample,shipState,dv,tH,tCut,sep,until:until(craft),custom:!!base,shipH,tTurn});
  // The rail and radiator share the release event across later grip/burn
  // changes. The plate at index zero carries the wearer's actual impulse.
  const own=new Map();
  function advance(index){
    const store=index===0?own:group.free;
    let item=store.get(index);
    if(!item){
      const kick=index===0?v0.map((v,i)=>v+[.17,.06,-.04][i]):
        (blast?outboardKicks[index]:null)??fragmentKick(index);
      item={it:group.fragment(kick)};
      store.set(index,item);
    }
    if(!item.path){const q=item.it.next();if(q.done){item.path=q.value;item.it=null}}
    return item.path;
  }
  function prewarm(ms=.5){
    const stop=performance.now()+ms;
    while(group.pending<=4){
      if(advance(group.pending))group.pending++;
      if(performance.now()>=stop)return false;
    }
    return link.prewarm(Math.max(0,stop-performance.now()));
  }
  function fragment(index){
    let r;do{r=advance(index)}while(!r);
    return r;
  }
  function debrisState(t,index=0){return bring(fragment(index),t)}
  function debris(t,index=0){
    const empty={pos:[0,0,0],velocity:[0,0,0],distance:0,active:false};
    if(t<=sep)return {...empty,status:'attached'};
    const line=fragment(index),at=ts=>connect(sample(ts),u=>bring(line,u),-1);
    const p=at(t);
    if(!p||p.emitTime>until(line))return {...empty,status:p?'past interval':'unresolved'};
    const h=Math.min(.04,(t-sep)*.5),prior=at(t-h)??p;
    return {...p,velocity:p.pos.map((x,i)=>(x-prior.pos[i])/h),active:true,status:'received'};
  }
  const meta=base?{config:base.config,plannedTurn:base.tTurn,spin:base.spin,xH:base.xH,xCut:base.xCut,
    openTime:check.openTime,sepTime:check.sepTime,story:check,innerX:check.inner,tEnd:tCut,duration:tCut,
    shipTurn:fromS(craft.tTurn),shipH,shipOutcome:craft.outcome,shipPeriapsis:craft.tTurn==null?null:craft.minX,
    outcome:path.outcome,periapsis:tTurn==null?null:path.minX}:{spin:a,xH,xCut,periapsis:craft.minX};
  const out={...meta,sep,blast:!!blast,tH,tInside,tCut,tErgo,tTurn,atX,sample,shipState,dv,
    v0,engines,debris,debrisState,...link,prewarm};
  if(cache.size>=8)cache.delete(cache.keys().next().value);
  cache.set(key,out);
  return out;
}
