import {tg,buildOrbit,kerrOrbit} from './kerrOrbit.js';
const {sin,cos,atan2,sqrt,PI,hypot,abs,max,min}=Math;
export const labB=Object.freeze({spin:.9,startRs:10,i:80*PI/180,w:-1,phi:0,L:3.694093213806182});
export const labA=Object.freeze({spin:0,startRs:10,i:PI/2,w:-.9100985075006132,phi:0,L:3.998});
export const labNames=['radial','original','arc','orbit','whirl','critical','flyby'];
export function geometry(o={}){
  const {spin:a=.9,startRs=10,i=labB.i}=o;
  let {w=-1,phi=0}=o;
  if(a!==0&&a!==.9)throw RangeError('Select Schwarzschild (0) or Kerr (+0.90).');
  if(startRs!==10&&startRs!==34)throw RangeError('Start at 10 or 34 Rs.');
  if(!Number.isFinite(i)||i<0||i>PI)throw RangeError('Inclination must be between 0 and 180 degrees.');
  if(!Number.isFinite(w)||!Number.isFinite(phi))throw RangeError('Phase and initial azimuth must be finite.');
  if(abs(w)>1000)w%=2*PI;
  if(abs(phi)>1000)phi%=2*PI;
  const si=i===PI?0:sin(i),ci=i===PI/2?0:cos(i);
  return {a,aa:a*a,startRs,i,w,phi,si,ci,x:startRs*2};
}
export function criticalOrbit(o={}){
  const {a,aa,si,ci}=geometry(o);
  if(!a)return {x:4,L:4};
  // R - x dR/dx eliminates the linear L term at the double root.
  const L=x=>sqrt(4*x*x*x/(x*x-aa*si*si));
  let lo=1+sqrt(1-aa),hi=8;
  for(let j=0;j<58;j++){
    const x=(lo+hi)/2,q=L(x);
    const d=6*x*x+2*q*q*(1-x)-4*a*q*ci+2*aa;
    if(d>0)lo=x;else hi=x;
  }
  const x=(lo+hi)*.5;
  return {x,L:L(x)};
}
export function radial(x,L,geo,c){
  const {a,aa,si,ci}=geo;
  if(abs(x-c.x)<1.2&&abs(L-c.L)<.4){
    return (x-c.x)**2*(2*x+4*c.x-c.L*c.L)+(L-c.L)*((L+c.L)*(-x*x+2*x-aa*si*si)-4*a*ci*x);
  }
  return ((2*x-L*L)*x+2*(L*L-2*a*L*ci+aa))*x-aa*(L*si)**2;
}
export function zamo(o={}){
  const {x,si,ci,a,aa,w}=geometry(o),L=o.L??labB.L;
  const c=criticalOrbit(o),s=hypot(sin(w),ci*cos(w)),mu=si*cos(w);
  const pole=!ci&&s<2e-15,theta=atan2(s,mu);
  const j=ci===0?(pole?Math.sign(cos(w)):Math.sign(sin(w))):si*sin(w)/s,az=ci===0?0:ci/s;
  const D=x*x-2*x+aa,S=x*x+aa*mu*mu,A=(x*x+aa)**2-aa*D*s*s;
  const N=sqrt(S*D/A),drag=2*a*x/A,B=hypot(j/S,az*S/A);
  const C=x*x-2*x+aa*si*si,H=2*a*x*ci,Lmax=(sqrt(H*H+2*x*(x*x+aa)*C)-H)/C;
  const om=q=>q*N*B/((1-drag*q*ci)*tg);
  const gamma=(1-drag*L*ci)/N,Lz=L*ci,Q=(L*si)**2,pTheta=L*j;
  const omegaTheta=pTheta/(tg*S*gamma),omegaPhi=ci===0?0:L*az*S/(gamma*tg*A*s);
  const R=(Lmax-L)*(C*(Lmax+L)+2*H);
  const vTheta=pTheta/(gamma*sqrt(S)),vPhi=L*az*sqrt(S/A)/gamma;
  const vt=hypot(vTheta,vPhi),vr=-sqrt(max(0,R))/(gamma*sqrt(S*D)),v=hypot(vr,vt);
  const valid=Number.isFinite(L)&&L>=0&&L<=Lmax&&v<1&&gamma>=1;
  return {x,L,Lz,Q,E:1,theta,pTheta,omega:om(L),omegaTheta,omegaPhi,drag,N,gamma,
    vr,vt,v,vTheta,vPhi,alpha:atan2(vt,-vr),Lmax,omegaMax:om(Lmax),Lcrit:c.L,omegaCrit:om(c.L),xcrit:c.x,
    B,R,pole,valid,degenerate:L===0};
}
export function fromOmega(o,omega){
  const {N,B,drag,omegaMax,Lmax}=zamo({...o,L:0}),{ci}=geometry(o);
  if(!(Number.isFinite(omega)&&omega>=0&&omega<=omegaMax*(1+4*Number.EPSILON)))
    throw RangeError('Valid ZAMO angular speed is 0 to '+omegaMax+' rad/s.');
  if(omega>=omegaMax)return Lmax;
  const y=tg*omega,den=N*B+y*drag*ci;
  if(!(den>0))throw RangeError('Angular speed has no future-directed solution at this entry point.');
  return y/den;
}
// Direct observation of a known four-velocity, including a powered flight.
// There is deliberately no E=1 inversion in this readout.
export function zamoAt(e){
  const {x,theta,spin:a,u}=e,aa=a*a,s=sin(theta),b=x*x+aa,delta=b-2*x;
  if(!(x>1+sqrt(1-aa)))return null;
  const S=b-aa*s*s,A=b*b-aa*delta*s*s,N=sqrt(S*delta/A),drag=2*a*x/A;
  const gamma=N*(u[0]-b*u[1]/delta);
  const omegaTheta=u[2]/(gamma*tg),omegaPhi=(u[3]-a*u[1]/delta-drag*gamma/N)/(gamma*tg);
  const vTheta=u[2]*sqrt(S)/gamma,vPhi=omegaPhi*tg*s*sqrt(A/S),vr=u[1]*sqrt(S/delta)/gamma;
  const vt=hypot(vTheta,vPhi),v=hypot(vr,vt);
  return {x,theta,omega:hypot(omegaTheta,s*omegaPhi),omegaTheta,omegaPhi,N,drag,gamma,vTheta,vPhi,vr,vt,v,alpha:atan2(vt,-vr)};
}
let legacy;
export function originalStart(a,startRs){
  const p=a?kerrOrbit:(legacy??=buildOrbit(0,{legacyInclination:true}));
  return p.sample(startRs===10?p.offset:0);
}
function phase(x0,x1,L,g,c){
  let sum=0;
  const n=512,h=Math.log(x0/x1)/n;
  for(let j=0;j<=n;j++){
    const x=x1*Math.exp(j*h);
    sum+=(j===0||j===n?1:j%2?4:2)*x/sqrt(radial(x,L,g,c));
  }
  return L*sum*h/3;
}
export function presetOrbit(id='whirl',base={}){
  if(!labNames.includes(id))throw RangeError('Unknown orbit preset '+id);
  const spin=base.spin??.9,startRs=base.startRs??10;
  const defaults=spin?labB:labA;
  const o={...defaults,spin,startRs,preset:id};
  if(id==='original'){
    const e=originalStart(spin,startRs);
    o.L=1.16;o.i=Math.acos(cos(.094)*cos(.105));
    o.w=atan2(e.pTheta*sin(e.theta)/o.L,cos(e.theta));o.phi=e.phiIn;
    return o;
  }
  const hi=id==='whirl'||id==='critical'||id==='flyby';
  // Keep radial E=1 rays out of the bright equatorial layer at launch.
  // L=0 is independent of this latitude convention.
  o.i=base.i??(hi?defaults.i:id==='radial'?.31:(spin?.18:0));
  o.w=base.w??(hi?defaults.w:-1.16);o.phi=base.phi??0;
  const g=geometry(o),c=criticalOrbit(o);
  if(id==='radial')o.L=0;
  else if(id==='whirl')o.L=o.i===defaults.i?defaults.L:c.L-(spin?.005394:.002);
  else if(id==='critical')o.L=c.L-2e-6;
  else if(id==='flyby')o.L=c.L+.002;
  else{
    // Solve for the proper polar phase advance to H. Reference numbers are
    // exact UI inputs in the supplied Schwarzschild 10 Rs fixtures.
    const goal=id==='arc'?PI:2*PI,xH=1+sqrt(1-spin*spin);
    let l=0,r=c.L-.0001;
    for(let j=0;j<38;j++){
      const q=(l+r)/2;
      if(phase(g.x,xH,q,g,c)<goal)l=q;else r=q;
    }
    o.L=!spin&&startRs===10?(id==='arc'?3.2337878:3.9048886):(l+r)*.5;
  }
  if(startRs===34&&base.w==null)o.w-=phase(68,20,o.L,g,c);
  return o;
}
