import {Vector3,Matrix3} from 'three';
import {criticalCos,smooth} from './shot.js';
import {state} from './modes.js';
import {orbit,frame} from './orbit.js';
import {events} from './events.js';
import {steer} from './gaze.js';

const deg=Math.PI/180, focal=Math.tan(34*deg);
const {sin,cos,abs,exp}=Math;
const shift=-orbit.tauAt(20);
const vec=(x=0,y=0,z=0)=>new Vector3(x,y,z);
const spring=t=>t*t*t*(10+t*(-15+6*t));
function spline(t,knots){
  let i=1;
  while(i+1<knots.length && t>knots[i][0])i++;
  const a=knots[i-1],b=knots[i],l=knots[i-2]||a,r=knots[i+1]||b;
  const h=b[0]-a[0], u=Math.max(0,Math.min(1,(t-a[0])/h));
  return [1,2,3].map(j=>{
    const d=b[j]-a[j];
    const slope=(x,y)=>x*y<=0?0:2*x*y/(x+y);
    const p=h*slope((a[j]-l[j])/(a[0]-l[0]||1),d/h);
    const q=h*slope((r[j]-b[j])/(r[0]-b[0]||1),d/h);
    return deg*(a[j]+u*u*(3-2*u)*d+u*(1-u)*((1-u)*p-u*q));
  });
}
// Yaw, elevation and roll are measured against the transported frame.
// No target tracking or lens changes. Slow drifts cross the 10 Rs mark.
const torso=[
  [-4412,3,2,-2],[-3900,-5,1,-6],[-3270,-1,4,-3],[-2822,6,2,1],
  [-2380,1,1.5,-6],[-2110,-8,-1,-9],[-1831,-17,3,-5],[-1553,-4,0,-2],
  [-1188,1,-2,0],[-864,4,-1,3],[-695,-7,2,-3],[-433,-9,1,-8],
  [-155,-5,2,-6],[48,-3.4,1.6,-3],[115,-10,-1,-5],[172,-6,2,-2],
  [218,-6,1,-3],[268,-13,2,-4],[327,-9,.9,-1],[374,8,4,2],
  [417,-9,1,-1],[496,-10,1.3,-5],[552,-11.5,.6,-6],[586,-16,-1.1,-5],
  [641,-10,1.8,-3],[697,-16,1,-1],[746,-18,1,1],[777,-21,.4,-2],
  [796,-24.8,-.7,-3],[803,-28,0,-4],[814,-42,6,-7],
  [822,-54,4,-7],[829,-57,1,-5],[835,-66,6,-4],[841,-85,10,2],[846,-112,13,6]
];
const camera=[
  [-4412,-4,-1,-10],[-3500,1,1,-7],[-2750,4,-1,1],[-2230,-4,1,5],
  [-1700,-12,4,-3],[-1230,-4,3,-7],[-821,1,2,-9],[-547,-2,1,-8],
  [-128,-8.6,1,-5],[37,-9,1.55,-4],[117,-5,2.7,-1],[238,-7,2,1],
  [343,-3,-1,-2],[415,-7,0,-6],[544,-12,.3,-7],[627,-16,1,-5],
  [696,-17,-.9,-1],[777,-21,.1,1],[791.6,-24,.27,2],[800,-25,0,2],
  [815,-12,6,-1],[825,-4,11,-3],[834,4,14,-6],[841,23,14,-8],[846,52,10,-9]
];
const looks=[
 [-4090,9,17,11,5,3],[-3633,13,4,-14,-3,-2],[-3110,5,19,-9,-7,1],
 [-2630,18,11,16,2,3],[-2231,14,22,-25,9,-4],[-1692,9,14,12,-5,2],
 [-1316,23,32,15,3,4],[-914,12,15,-14,-5,-2],[-527,11,5,7,-6,-3],
 [-290,19,32,-12,5,1],[-96,9,6,-7,-1,-2],
 [71,13,5,-15,1,-2],[101,11,10,-3,-3,1],[137,10,8,7,4,-1],
 [240,13,7,-13,4,2],[348,16,18,22,6,4],[405,8,10,-5,1,-3],
 [568,6,7,-4,-6,1],[602,8,16,12,4,-3],[656,9,5,-10,2,-3],
 [741,4,2,1.8,.9,-.75],[801,7,1,-5,3,1],[814,4,1,-9,4,-1],
 [821,2.5,3.7,1,-5,-1],[829,3,2,-14,5,-3],[837,3.8,.7,-17,-5,2]
];
function observer(t,tau){
  const e=events(tau);
  let yaw=0,pitch=0,bank=0,dx=0,dy=0;
  for(const [start,rise,hold,u,v,w] of looks) {
    if(t<start||t>start+2.16*rise+hold+1)continue;
    const f=x=>spring(Math.min(1,Math.max(0,(x-start)/rise)))-spring(Math.min(1,Math.max(0,(x-start-rise-hold)/(rise*1.16))));
    const a=f(t), lag=a-f(t-.28);
    yaw+=u*a;pitch+=v*a;bank+=w*f(t-.14);
    dx+=u*(a*.20+lag*.8);dy+=v*(a*.23+lag*.69);
  }
  const sway=e.breath-.42,p=e.panic;
  const breathFog=.44*events(tau-.12).exhale+.35*events(tau-.34).exhale+.21*events(tau-.69).exhale;
  return {...e,yaw:deg*(yaw+.105*sin(t*.38)+sway*(.11+.17*p)),pitch:deg*(pitch+sway*(.21+.42*p)+.06*p*e.beat),
    bank:deg*(bank+.11*sway+.075*sin(.6*t)),dx:deg*(dx+sway*.28),dy:deg*(dy+sway*.52),fog:breathFog*(.25+.51*p)};
}
function orientation(F,t,astro,o) {
  const [az,el,roll]=spline(t,astro?torso:camera);
  const aim=F.X.clone().multiplyScalar(-cos(az)).addScaledVector(F.Y,sin(az));
  const up=F.tide.N.clone(), right=aim.clone().cross(up).normalize();
  aim.applyAxisAngle(right,el);
  right.applyAxisAngle(aim,roll);
  up.copy(right).cross(aim);
  if(o){
    aim.applyAxisAngle(up,-o.yaw); right.applyAxisAngle(up,-o.yaw);
    aim.applyAxisAngle(right,o.pitch); right.applyAxisAngle(aim,o.bank);
    up.copy(right).cross(aim);
  }
  return new Matrix3().set(right.x,up.x,aim.x,right.y,up.y,aim.y,right.z,up.z,aim.z);
}
function cameraSpace(v,basis) {
  const e=basis.elements, {x,y,z}=v;
  return vec(e[0]*x+e[1]*y+e[2]*z, e[3]*x+e[4]*y+e[5]*z, -e[6]*x-e[7]*y-e[8]*z);
}
// Relative motion of the glove against its shoulder. Integrate in the
// transported triad, then project the response into the camera frame.
// Spring and travel are artistic suit parameters, not injury thresholds.
export function response(h=1/720) {
  const stop=orbit.tauAt(.1), n=Math.ceil(6/h), q=new Float64Array(3*(n+1));
  const p=vec(),v=vec(),dt=6/n;
  for(let i=0;i<n;i++){
    const tau=stop-6+dt*(i+.5), s=orbit.sample(tau), F=frame(s), {a,b,N,lambda:L}=F.tide;
    const m=orientation(F,tau+shift,true).elements;
    const reach=vec().fromArray(m,0).multiplyScalar(.073).addScaledVector(vec().fromArray(m,3),.107).addScaledVector(vec().fromArray(m,6),.508);
    // Stiffness 125 s^-2, damping 15 s^-1, symmetric travel stops.
    const half=p.clone().addScaledVector(v,.5*dt);
    const gap=reach.addScaledVector(F.X,half.x).addScaledVector(F.Y,half.y).addScaledVector(N,half.z);
    const force=a.clone().multiplyScalar(L[0]*a.dot(gap)).addScaledVector(b,L[1]*b.dot(gap)).addScaledVector(N,L[2]*N.dot(gap));
    const accel=vec(force.dot(F.X),force.dot(F.Y),force.dot(N)).addScaledVector(half,-125);
    v.multiplyScalar(1-7.5*dt).addScaledVector(accel,dt).multiplyScalar(1/(1+7.5*dt));
    p.copy(half).addScaledVector(v,.5*dt);
    if(p.length()>.072) {p.setLength(.072);v.addScaledVector(p,-Math.max(0,v.dot(p)/p.lengthSq()));}
    p.toArray(q,3*i+3);
  }
  return tau=>{
    const u=Math.min(n,Math.max(0,(tau-stop+6)/dt)), i=Math.min(n-1,Math.floor(u));
    return vec().fromArray(q,3*i).lerp(vec().fromArray(q,3*i+3),u-i);
  };
}
let strain;
function probe(F,basis,x,exposure,critical) {
  // Irradiance quadrature over the two faces of the luminous annulus.
  // Keep two directions for the differently shifted approaching and
  // receding halves. A bent inner image contributes to the indirect fill.
  const sums=[vec(),vec()], power=[0,0], heat=[0,0], at=F.radial.clone().multiplyScalar(x);
  for(const r of [7.3,10.5,16,24]){
    for(let i=0;i<32;i++){
      const angle=(i+.5)*Math.PI/16, pos=vec(sin(angle)*r,0,cos(angle)*r);
      const d=pos.sub(at), dist2=d.lengthSq()+(.19*r)**2;
      d.normalize();
      const lz=-at.clone().cross(d).y;
      const g=Math.max(.35,Math.min(2.3,Math.sqrt(1-3/r)/(1-lz/(r*Math.sqrt(r)))));
      const f=(.1+abs(d.y))*g**3*(7/r)**.7/dist2;
      const side=lz>0?0:1;
      sums[side].addScaledVector(d,f);power[side]+=f;heat[side]+=f*g*(9/r)**.6;
    }
  }
  const p=power[0]+power[1], bend=F.radial.clone().negate().addScaledVector(F.U,Math.cos(critical)-F.p/(F.gamma+1)).normalize();
  const local=sums.map((v,j)=>cameraSpace(v.addScaledVector(bend,power[j]*.34).normalize(),basis));
  const incidence=Math.min(1,Math.sqrt(p*3.5));
  return {hot:local[0],ice:local[1],bounce:cameraSpace(bend,basis).negate(),flux:(.23+1.35*incidence)*Math.pow(.45/exposure,.55),blueShift:smooth(.78,1.64,heat[0]/Math.max(1e-7,power[0]))};
}
export function properShot(T,aspect,mode,look=null){
  const s=state(T,mode.modeId),F=frame(s),t=s.tau+shift, r=s.x;
  const astro=mode.view==='astronaut';
  const o=astro?observer(t,s.tau):null;
  const basis=steer(orientation(F,t,astro,o),o,look);
  const crit=Math.acos(criticalCos(r));
  const exposure=(.43+.24*smooth(10,36,r)+.18*smooth(7,2.8,r))/(1+.22*smooth(1.8,.3,r));
  const pull=vec();
  if(o && s.tau>orbit.tauAt(.1)-6){
    strain??=response();
    const d=strain(s.tau);
    pull.copy(cameraSpace(F.X.clone().multiplyScalar(d.x).addScaledVector(F.Y,d.y).addScaledVector(F.tide.N,d.z),basis));
  }
  return {...s,...F,proper:true,t,r,basis,crit,vf:focal,observer:o,tidal:0,light:s.cut?0:1,exposure,pull,
    probe:astro?probe(F,basis,r,exposure,crit):null};
}
