// Proper-time indexed E=1 timelike geodesics. Split the radial domain at
// reachable roots, regularise each end and integrate in a stretched radial
// parameter. Angles are reconstructed from a pole-safe 3-vector in KS.
import {tg} from './kerrOrbit.js';
import {geometry,radial,criticalOrbit,zamo,presetOrbit,originalStart} from './labInitial.js';
import {carryAxes,orthonormal,chart,cart} from './labFrame.js';
export {criticalOrbit,zamo,zamoAt,fromOmega,presetOrbit,labA,labB,labNames} from './labInitial.js';
const {abs,max,min,cos,sin,sqrt,log,exp,cosh,sinh,asinh,atan2,hypot,PI,floor,ceil}=Math;
const TAU=2*PI,clamp=(x,a,b)=>max(a,min(x,b));
function radialMap(g,c,L,xCut,Lmax){
  const {x:x0}=g,{x:xc,L:lc}=c,delta=L-lc;
  const R=x=>radial(x,L,g,c);
  if(abs(delta)<2e-13){
    const span=log((x0-xc)/1e-9);
    const at=q=>{
      const d=(x0-xc)*exp(-q),x=xc+d,w=sqrt(2*x+4*xc-lc*lc);
      return [x,-d*w,1/w];
    };
    return {outcome:delta===0?'critical':'near-critical',span,at,lower:xc+1e-9};
  }
  if(delta>0){
    let lo=xc,hi=x0;
    for(let j=0;j<64;j++){
      const m=.5*(lo+hi);
      if(R(m)>0)hi=m;else lo=m;
    }
    const r=L===Lmax?x0:(lo+hi)/2;
    // R(x)=(x-r)[2(x-r)^2+(6r-L²)(x-r)+R'(r)].
    const deriv=6*r*r-2*L*L*r+2*(L*L-2*g.a*L*g.ci+g.aa);
    const scale=deriv/(6*r-L*L);
    const inverse=x=>2*asinh(sqrt(max(0,(x-r)/(2*scale))));
    const turn=inverse(x0),endX=x0-r<1e-7?x0*1.1:x0,span=turn+inverse(endX);
    const at=q=>{
      const u=q-turn,s=sinh(u*.5),d=2*scale*s*s,x=r+d;
      const F=deriv+d*(6*r-L*L+2*d);
      return [x,s*sqrt(2*scale*F),sqrt((2*scale+d)/F)];
    };
    return {outcome:'flyby',span,turn,at,lower:r};
  }
  const zc=log(xc),scale=delta<-.25?1:sqrt(R(xc)/(6*xc-lc*lc))/xc;
  const inverse=x=>asinh((log(x)-zc)/scale),start=inverse(x0),span=start-inverse(xCut);
  const at=q=>{
    const u=start-q,x=exp(zc+scale*sinh(u)),w=sqrt(R(x));
    return [x,-w,x*scale*cosh(u)/w];
  };
  return {outcome:'capture',span,at,lower:xCut};
}
// Continuous representative on each polar chart. A strictly polar trajectory
// crosses the axis with a pi meridian change. Its Cartesian tangent is smooth.
function longitude(w,c){
  if(c===0)return (abs(sin(w))<3e-14?Math.round(w/PI):floor(w/PI))*PI+PI/2;
  // Use exactly the same arguments as the direction vector. A separately
  // rounded w modulo 2pi gets amplified by 1/|cos(i)| at a near-axis pass.
  const raw=atan2(sin(w),abs(c)*cos(w));
  return Math.sign(c)*(raw+TAU*Math.round((w-raw)/TAU));
}
export function packEvent(e,mass=158){
  const S=e.x*e.x+(e.spin*cos(e.theta))**2;
  return new Float64Array([e.v,e.x,e.theta,e.phiIn,e.u[1]*S,e.pTheta,e.E,e.Lz,e.Q,mass,...e.e1,...e.e2,...e.e3]);
}
const cache=new Map();
export function solveOrbit(input=presetOrbit(),options={}){
  const g=geometry(input),{a,aa,x:x0,i,si,ci,w:w0,phi,startRs}=g;
  const L=input.L,initial=zamo(input);
  if(!Number.isFinite(L)||!initial.valid)throw RangeError('At this entry, angular momentum must be between 0 and '+initial.Lmax+'.');
  const precision=options.resolution??input.resolution??192;
  if(!Number.isFinite(precision)||precision<20||precision>4096)throw RangeError('Invalid orbit sampling resolution.');
  const key=JSON.stringify([a,startRs,i,w0,phi,L,input.preset,precision,input.inner]);
  if(cache.has(key))return cache.get(key);
  const config={...input,spin:a,startRs,i,w:w0,phi,L};
  const {Q,Lz}=initial,c=criticalOrbit(input),xH=1+sqrt(1-aa),xCut=a?.8:.1;
  const map=radialMap(g,c,L,xCut,initial.Lmax),{span,outcome}=map;
  const N=max(100,ceil(span*precision)),size=16,row=2*size,h=span/N;
  const table=new Float64Array(row*(N+1)),base=phi-longitude(w0,ci);
  // For cos(i)<0 the complex phase cos(i) cos(w)+i sin(w) has
  // argument pi - atan2(sin(w), |cos(i)|cos(w)).
  const az=base-(ci<0?PI:0);
  const original=input.preset==='original'&&L===1.16&&i===Math.acos(cos(.094)*cos(.105));
  const legacy=original?originalStart(a,startRs):null;
  const v0=legacy?.v??0;
  // State [tau, lambda, v, KS frame-dragging phase, 3 spatial KS axes].
  function evaluate(q,z,initializing=false){
    const [x,wr]=map.at(q),w=w0+L*z[1],s0=sin(w),c0=cos(w);
    const mu=si*c0,st=hypot(s0,ci*c0),pole=ci===0&&st<3e-14;
    // At an exact axis use the limiting meridian for this chart alone. No
    // azimuthal momentum is introduced. All propagation stays Cartesian.
    const theta=pole?(mu>=0?1e-14:PI-1e-14):atan2(st,mu);
    const phiIn=base+longitude(w,ci)+z[3],pTheta=L*(ci===0?(pole?Math.sign(c0):Math.sign(s0)):si*s0/st);
    const S=x*x+aa*mu*mu,b=x*x+aa,P=b-a*Lz,D=x*x+(Lz-a)**2+Q;
    const W=D/(P-wr),B=Lz-a*st*st;
    // Store the physical angular component in the *represented* chart.
    // sin(atan2(st,mu)) differs from st by up to one ulp of pi at the
    // south pole. Dividing by st twice would destroy the local norm there.
    const u=[(a*B+b*W)/S,wr/S,pTheta/S,((ci===0?0:(Lz/st)/sin(theta))+a*(W-1))/S];
    const e={globalSec:z[0],x,theta,phiIn,v:z[2],u,spin:a,w,pTheta,E:1,Lz,Q,L,pole};
    if(initializing){
      if(legacy&&abs(legacy.phiIn-phi)<1e-9&&abs(legacy.theta-theta)<1e-9)
        return {...e,e1:legacy.e1.slice(),e2:legacy.e2.slice(),e3:legacy.e3.slice()};
      e.e1=[0,0,0,1];e.e2=[0,0,-1,0];e.e3=[1,1,0,0];
    }else{
      e.e1=chart(e,z.subarray(4,8));e.e2=chart(e,z.subarray(8,12));e.e3=chart(e,z.subarray(12,16));
    }
    return orthonormal(e);
  }
  function slope(q,z,d){
    const [x,wr,dl]=map.at(q),w=w0+L*z[1],sw=sin(w),cw=cos(w);
    const mu=si*cw,S=x*x+aa*mu*mu,b=x*x+aa;
    const W=(x*x+(Lz-a)**2+Q)/(b-a*Lz-wr);
    d[0]=tg*S*dl;d[1]=dl;d[2]=(a*(Lz-a*(1-mu*mu))+b*W)*dl;d[3]=a*(W-1)*dl;
    const m=sin(az+z[3]),n=cos(az+z[3]);
    const X=ci*cw*m+sw*n,Z=ci*cw*n-sw*m;
    const dX=L*dl*(-ci*sw*m+cw*n)+d[3]*Z,dZ=L*dl*(-ci*sw*n-cw*m)-d[3]*X;
    carryAxes(z,d,4,a,x,X,mu,Z,dX,-si*sw*L*dl,dZ,wr*dl,d[2]);
  }
  const [z,k1,k2,k3,k4,tmp,err]=Array.from({length:7},()=>new Float64Array(size));
  z[2]=v0;
  const start=evaluate(0,z,true);
  z.set([...cart(start,start.e1),...cart(start,start.e2),...cart(start,start.e3)],4);
  for(let j=0;j<=N;j++){
    const q=j*h;
    slope(q,z,k1);
    table.set(z,row*j);table.set(k1,row*j+size);
    if(j===N)break;
    for(let k=0;k<size;k++)tmp[k]=z[k]+.5*h*k1[k];
    slope(q+.5*h,tmp,k2);
    for(let k=0;k<size;k++)tmp[k]=z[k]+.5*h*k2[k];
    slope(q+.5*h,tmp,k3);
    for(let k=0;k<size;k++)tmp[k]=z[k]+h*k3[k];
    slope(q+h,tmp,k4);
    for(let k=0;k<size;k++){
      const inc=(k1[k]+2*(k2[k]+k3[k])+k4[k])*h/6-err[k],sum=z[k]+inc;
      err[k]=sum-z[k]-inc;z[k]=sum;
    }
  }
  function value(q,k=0){
    const i=min(N-1,max(0,floor(q/h))),f=q/h-i,b=row*i+k;
    return table[b]+f*f*(3-2*f)*(table[b+row]-table[b])+
      h*f*(1-f)*((1-f)*table[b+size]-f*table[b+size+row]);
  }
  const tEnd=table[row*N];
  if(!(tEnd>0&&Number.isFinite(tEnd)))throw RangeError('The selected orbit has no resolved recording interval.');
  function invert(t,k=0){
    if(t<=table[k])return 0;
    if(t>=table[row*N+k])return span;
    let lo=0,hi=N;
    while(hi-lo>1){const m=(lo+hi)>>>1;if(table[row*m+k]<=t)lo=m;else hi=m}
    const b=row*lo+k,delta=table[b+row]-table[b];
    let f=(t-table[b])/delta;
    for(let j=0;j<3;j++){
      const dv=6*f*(1-f)*delta+h*((1-f)*(1-3*f)*table[b+size]+f*(3*f-2)*table[b+size+row]);
      f-=(value((lo+f)*h,k)-t)/dv;
    }
    return (lo+f)*h;
  }
  function sample(t){
    if(!Number.isFinite(t))throw TypeError('Expected finite proper seconds.');
    const q=invert(t),w=new Float64Array(size);
    for(let k=0;k<size;k++)w[k]=value(q,k);
    const e=evaluate(q,w);
    e.globalSec=clamp(t,0,tEnd);
    return e;
  }
  const state=t=>packEvent(sample(t)),tTurn=map.turn==null?null:value(map.turn);
  function atX(x,branch='in'){
    if(!Number.isFinite(x))return null;
    const out=branch==='out'||branch==='outbound'||branch===1||branch==='return';
    if(out&&map.turn==null)return null;
    let l=out?map.turn:0,r=out?span:map.turn??span;
    if(x<map.lower-1e-12||x>(out?map.at(span)[0]:x0)+1e-12)return null;
    if(abs(x-map.lower)<1e-13)return tTurn??tEnd;
    if(!out&&abs(x-x0)<1e-13)return 0;
    for(let j=0;j<56;j++){
      const m=.5*(l+r);
      if((map.at(m)[0]<x)===out)l=m;else r=m;
    }
    return value(.5*(l+r));
  }
  const tH=atX(xH),tInside=atX(1),tCut=outcome==='capture'?tEnd:null;
  const equations=[],events=[],crossings=[];
  function event(type,time){
    if(time==null)return;
    const e=sample(time),ev={type,time,x:e.x,theta:e.theta,phiIn:e.phiIn,w:e.w};
    events.push(ev);
    if(type==='equator')crossings.push(ev);
  }
  const wEnd=w0+L*table[row*N+1];
  if(L>0&&si>0)for(let j=floor((w0-PI/2)/PI)+1;j*PI+PI/2<=wEnd;j++){
    const w=j*PI+PI/2;
    event('equator',value(invert((w-w0)/L,1)));
  }
  const ergo=q=>map.at(q)[0]-1-sqrt(1-aa*(si*cos(w0+L*value(q,1)))**2);
  if(!a&&tH!=null)equations.push(tH);
  if(a&&map.lower<=2){
    for(let k=0;k<N;k++){
      let l=k*h,r=(k+1)*h;
      const pos=ergo(l)>0;
      if((ergo(r)>0)===pos)continue;
      for(let j=0;j<42;j++){const m=(l+r)/2;if((ergo(m)>0)===pos)l=m;else r=m}
      equations.push(value((l+r)/2));
    }
  }
  const tErgo=equations[0]??null;
  event('start',0);equations.forEach(t=>event('ergo',t));event('horizon',tH);event('inside',tInside);
  event('turn',tTurn);event(tCut!=null?'cut':tTurn!=null?'return':'end',tEnd);
  events.sort((u,v)=>u.time-v.time);
  const pivot=sample(tH??tTurn??tEnd),cycles=(pivot.w-w0)/TAU,winding=(pivot.phiIn-phi)/TAU;
  // Conservative geometry diagnostic in (x, vertical height). A negative
  // value marks intersection. A positive value is a coordinate clearance,
  // not a geodesic distance to the flow.
  const inner=6.2,outer=40,layer=.033;
  let clearance=Infinity,inbound=Infinity;
  function inspect(x,mu,incoming){
    const height=x*(abs(mu)-layer),dx=max(0,inner-x,x-outer);
    const gap=dx?hypot(dx,max(0,height)):height;
    clearance=min(clearance,gap);
    if(incoming)inbound=min(inbound,gap);
  }
  for(let j=0;j<=N;j++){
    const x=map.at(j*h)[0],mu=si*cos(w0+L*table[j*row+1]);
    inspect(x,mu,tTurn==null||j*h<=map.turn);
  }
  for(const e of crossings)inspect(e.x,0,tTurn==null||e.time<=tTurn);
  for(const x of [inner,outer])for(const branch of ['in','out']){
    const t=atX(x,branch);if(t!=null)inspect(x,cos(sample(t).theta),branch==='in');
  }
  const path={config,initial:{...initial,...start},events,spin:a,xH,xCut,tH,tErgo,tInside,tCut,tTurn,tEnd,duration:tEnd,
    outcome,sample,state,atX,cycles,winding,crossings,minX:map.lower,periapsis:tTurn==null?null:map.lower,
    x0,size:N+1,resolution:precision,innerX:inner,risk:clearance<=0,clearance,inboundClearance:inbound};
  if(cache.size>=7)cache.delete(cache.keys().next().value);
  cache.set(key,path);
  return path;
}
// Radii picked against the two high-inclination surveys. Recompute the
// proper time for this trajectory, including the EVA impulse and thrust.
export function arcChapters(path){
 const c=path.config;
 if(c?.preset!=='whirl'||path.tH==null)return [];
 const radii=c.spin?[4.85803,3.41454,2.57797]:[5.78011,4.27516,3.71183];
 return radii.map((x,i)=>[['Arc transit','Light band','Return arc'][i],path.atX(x)]).filter(e=>e[1]!=null&&e[1]>0&&e[1]<path.tH);
}
export function storyCheck(config){
  const inner=6.2;
  try{
    const p=solveOrbit(config),sepTime=p.atX(10),openTime=sepTime==null?null:sepTime-138.47900335442569;
    const clearance=p.inboundClearance;
    const risk=clearance<=0;
    const reason=openTime==null||openTime<0?'The incoming orbit misses the maintenance window at x = 10.':
      risk?'The incoming maintenance leg intersects the luminous layer. Try the high-inclination preset.':
      p.outcome.includes('critical')?'Select a resolved offset on either side of the critical orbit.':'';
    return {ok:!reason,reason,openTime,sepTime,clearance:Number.isFinite(clearance)?clearance:null,risk,inner,
      fullRisk:p.risk,fullClearance:p.clearance,recommended:reason?presetOrbit('whirl',{spin:p.spin,startRs:p.config.startRs}):null};
  }catch(e){return {ok:false,reason:e.message,openTime:null,sepTime:null,clearance:null,risk:true,inner}}
}
