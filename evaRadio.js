import {inner,metricAt} from './kerrOrbit.js';
import {rg,c0,a} from './evaDynamics.js';
import {connect} from './evaRadioSolve.js';
const {abs,hypot,min,max}=Math;
export function relative(e,p) {
  const g=metricAt(e.x,e.theta,e.spin), d=[p.v-e.v,p.x-e.x,p.theta-e.theta,p.phiIn-e.phiIn];
  return [e.e1,e.e2,e.e3].map(v=>rg*inner(g,v,d));
}
// Convert a trial incoming null geodesic, specified by its invariants,
// to the current receiver's co-moving tangent. This is much better conditioned
// than carrying an old camera-space direction through a different EVA replay.
function trial(e,E,L,K,polar,offset){
  const {x,theta}=e,g=metricAt(x,theta),s=Math.sin(theta);
  const B=L-a*E*s*s,b=x*x+a*a,P=E*b-a*L;
  const w=Math.sqrt(P*P-(b-2*x)*K),W=K/(P+w);
  const k=[a*B+b*W,-w,polar*Math.sqrt(K-(B/s)**2),B/(s*s)+a*W];
  return [...[e.e1,e.e2,e.e3].map(v=>-inner(g,k,v)),offset];
}
// Seek an extra retro-circulating image near the orbit's strongest whirl.
// These are trial momenta for Newton shooting. The two worldline events,
// not the trial tangent or assumed winding, set each observable image.
function secondarySeed(e){
  const {x,theta,spin:a,Lz,Q,pTheta}=e,ell=Math.sqrt(Lz*Lz+Q);
  if(!(x>2.45&&x<4.65&&ell>2.8&&Math.abs(Lz)<.7*ell))return null;
  const g=metricAt(x,theta,a),s=Math.sin(theta),b=x*x+a*a;
  const E=.70,L=-3.2*Lz/ell,P=b*E-a*L,B=L-a*E*s*s;
  const dr=P*(a?max(-.4,min(.6,.1+(x-3.05)*.38)):.2);
  const K=(P*P-dr*dr)/(b-2*x),W=K/(P-dr);
  const polar=-Math.sign(pTheta)*Math.sqrt(K-(B/s)**2);
  if(!Number.isFinite(polar))return null;
  const k=[a*B+b*W,dr,polar,B/(s*s)+a*W];
  return [...[e.e1,e.e2,e.e3].map(u=>-inner(g,u,k)),2.58*x];
}

// Continuation provides initial guesses for a two-ended shooting problem.
// All nodes are solved from the two actual worldlines. Direct random access
// uses exactly the same sequence of seeds as sequential playback.
function continuation(sample,target,s,start,seed,left,right,spacing,custom=false) {
  const rows=[];
  let done=false,lowDone=start===left,highDone=start===right;
  function* generate(){
    const accuracy=custom?12:9;
    const entry=sample(start),deep=custom&&entry.spin===0;
    const first=connect(entry,target,s,{seed,accuracy,iterations:24});
    if(!first)return;
    const root={t:start,q:first};
    rows.push(root);
    yield;
    for(const sign of [-1,1]){
      let prev=root,last=null,h=sign*spacing;
      for(let j=0;j<300;j++){
        if(deep&&sign===1)h=min(h,max(.0002,(right-prev.t)*.21));
        const t=max(left,min(right,prev.t+h));
        if(t===prev.t)break;
        const guess=prev.q.z.map((x,i)=>x+(last?(x-last.q.z[i])*(t-prev.t)/(prev.t-last.t):0));
        const q=connect(sample(t),target,s,{seed:guess,accuracy,iterations:custom?24:14});
        if(!q||abs(q.emitTime-prev.q.emitTime)>max(.2,abs(h)*40)){
          h*=.5;
          yield;
          if(abs(h)<(custom?.00001:.008))break;
          continue;
        }
        last=prev;prev={t,q};
        if(sign===1)rows.push(prev);else rows.unshift(prev);
        if(abs(h)<spacing)h=sign*min(spacing,abs(h)*1.4);
        yield;
      }
      if(sign===1)highDone=true;else lowDone=true;
    }
  }
  const iter=generate();
  function step(){
    if(!done)done=iter.next().done;
    return done;
  }
  function lookup(t){
    if(t<left||t>right)return null;
    // On a cold seek build only to the two enclosing knots. At an exact
    // knot use its own seed, independent of any work done while idle.
    while(!done&&(!rows.length||(!lowDone&&t<rows[0].t)||(!highDone&&t>rows.at(-1).t)))step();
    if(rows.length===1&&t!==rows[0].t)while(!done&&rows.length===1)step();
    const tol=custom?.00001:.02;
    if(!rows.length||t<rows[0].t-tol||t>rows.at(-1).t+tol)return null;
    let l=0,r=rows.length-1;
    while(r-l>1){
      const j=(l+r)>>>1;
      if(t>=rows[j].t)l=j;else r=j;
    }
    const a=rows[l],b=rows[r],f=a===b?0:(t-a.t)/(b.t-a.t);
    const guess=f===0?a.q.z:f===1?b.q.z:a.q.z.map((x,i)=>x+f*(b.q.z[i]-x));
    const e=sample(t);
    const velocity=s<0;
    return connect(e,target,s,{seed:guess,accuracy:14,velocity})??connect(e,target,s,{seed:guess,accuracy:20,velocity});
  }
  return Object.assign(lookup,{step});
}
const dark=(reason)=>({reachable:false,reason,arrival:null,reply:null,delay:null,g:null});
export function opticalLink({sample,shipState,dv,tH,tCut,sep,until,custom=false,shipH=null,tTurn=null}){
  // These are dimensionless Newton seeds, not positions or motion cues.
  // Additional branches are resolved only in the late strong-lensing zone.
  const late=custom&&tH!=null?tH-65:Infinity;
  const direct=custom?(tH!=null?continuation(sample,shipState,-1,late,null,late,tCut,1.25,true):null):
    continuation(sample,shipState,-1,tH-60,null,tH-60,tH+12,3);
  const pivot=custom?(tTurn??tH-(sample(sep).spin?165:120)):null;
  const seed=custom&&pivot>sep+80?secondarySeed(sample(pivot)):null;
  const extra=custom?(seed?continuation(sample,shipState,-1,pivot,seed,max(sep,pivot-140),min(tCut,pivot+135),5,true):null):
    continuation(sample,shipState,-1,tH+8,[1,-3.5,4.5,1.9],tH-24,tCut,1.25);
  const lensed=custom?null:continuation(sample,shipState,-1,tH+12,trial(sample(tH+12),.31,-2.34,9.54,1,1),tH+4,tCut,.75);
  const uplink=custom?(tH!=null?continuation(sample,shipState,1,late,null,late,tCut,1.25,true):null):
    continuation(sample,shipState,1,tH-35,null,tH-35,tH,.75);
  const tables=[direct,extra,lensed,uplink].filter(Boolean);
  let pending=0;
  function prewarm(ms=1){
    if(pending===tables.length)return true;
    const stop=performance.now()+ms;
    do{
      if(tables[pending].step())pending++;
      if(pending===tables.length)return true;
    }while(performance.now()<stop);
    return false;
  }
  const memo=new Map(), baseline=9/c0;
  function images(t){
    const e=sample(t);
    const list=custom?[(t>=late?direct(t):null)??connect(e,shipState,-1,{velocity:true}),extra?.(t)]:
      t<tH-60?[connect(e,shipState,-1,{velocity:true})]:[direct(t),extra(t),lensed(t)];
    return list.filter(q=>q&&q.delay>=0&&q.emitTime<=until).sort((a,b)=>b.emitTime-a.emitTime)
      .filter((q,j,r)=>!j||abs(q.emitTime-r[j-1].emitTime)>.0001);
  }
  function ship(t){
    t=max(0,min(t,tCut));
    if(memo.has(t))return memo.get(t);
    const [p,...other]=t<=sep+1e-7?[]:images(t);
    let q;
    if(p){
      q={...p,dv:dv(t),images:other,status:'received'};
    }else{
      const local=t<=sep+1e-7;
      q={pos:[0,0,0],direction:[1,0,0],distance:0,delay:local?baseline:null,closing:0,
        dv:dv(t),g:local?1:0,emitTime:local?t-baseline:null,transmission:local?1:0,
        images:[],status:local?'attached':'unresolved'};
    }
    if(memo.size>=400)memo.delete(memo.keys().next().value);
    memo.set(t,q);return q;
  }
  function reception(emission){
    if(!Number.isFinite(emission)||emission<0||emission>until)return null;
    if(emission<sep)return emission+baseline;
    let t=min(tCut,emission);
    for(let i=0;i<8;i++){
      const q=ship(t);
      if(!q.g)return null;
      const dt=(emission-q.emitTime)/q.g;
      if(abs(dt)<1e-8)return t;
      if(t===tCut&&dt>0)return null;
      t=max(sep,min(tCut,t+dt));
    }
    // At a caustic the image with the earliest arrival can change. Require
    // an actual connecting ray at the new root before scheduling a response.
    let lo=sep,hi=tCut;
    for(let i=0;i<42;i++){
      const mid=(lo+hi)/2,q=ship(mid);
      if(!q.g)return null;
      if(q.emitTime<emission)lo=mid;else hi=mid;
    }
    return abs(ship(hi).emitTime-emission)<1e-7?hi:null;
  }
  function radio(t){
    if(tH!=null&&t>=tH&&(!custom||shipH==null))return dark('inside horizon');
    if(t<sep)return {reachable:true,arrival:t+baseline,reply:t+2*baseline,delay:baseline,g:1};
    if(t===sep)return {reachable:true,arrival:t,reply:t,delay:0,g:1};
    const q=custom?((t>=late?uplink(t):null)??connect(sample(t),shipState,1)):
      t<tH-35?connect(sample(t),shipState,1):uplink(t);
    if(!q||q.arrival>until||!(q.delay>=0))return dark('outside verified link');
    if(custom&&tH!=null&&t>=tH&&q.arrival<shipH)return dark('inside horizon');
    return {reachable:true,arrival:q.arrival,reply:reception(q.arrival),delay:q.delay,g:q.g};
  }
  return {ship,radio,reception,prewarm};
}
