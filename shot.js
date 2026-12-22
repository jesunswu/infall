import {Vector3, Matrix3} from 'three';
import {observe} from './observer.js';
import {steer} from './gaze.js';

export const duration = 80;
const {PI, sin, cos, sqrt, log, exp, acos} = Math;
const deg = PI / 180;
const vec = (x,y,z) => new Vector3(x,y,z);
const Y = vec(0,1,0);
const clamp01 = x => Math.max(0, Math.min(1,x));
export function smooth(a,b,t) {
  const f=clamp01((t-a)/(b-a));
  return f*f*(3-2*f);
}
// Cubic Hermite interpolants, with slopes limited at local extrema.
function path(keys) {
  let slopes = keys.slice(1).map(([t,x],i)=>(x-keys[i][1])/(t-keys[i][0]));
  let tan=keys.map((_,i)=>{
    let a=slopes[i-1]??slopes[0],b=slopes[i]??slopes.at(-1);
    return a*b<=0 ? 0 : 2*a*b/(a+b);
  });
  return t=>{
    let i=0;
    while(i<keys.length-2&&keys[i+1][0]<t) i++;
    let [t0,x0]=keys[i],[t1,x1]=keys[i+1],h=t1-t0,s=clamp01((t-t0)/h);
    return x0+(x1-x0)*s*s*(3-2*s) + h*s*(1-s)*((1-s)*tan[i]-s*tan[i+1]);
  };
}

// Cinema time remaps proper time along a single E=1 plunging orbit.
const logR=path([[0,68],[9,59],[16,46],[25,29],[32,18.6],[38,12.5],[44,8.25],[49,5.95],
  [55,4.22],[62,3],[69,2],[73,1.34],[75,0.91],[76.4,0.49],[77.2,0.2]].map(([t,r])=>[t,log(r)]));
const fovy=path([[0,44],[25,43],[39,50],[49,57],[58,54],[65,58],[70,72],[74,88],[77,85]]);
const pan=path([[0,-4.9],[18,-2.4],[28,0],[38,2.6],[46,7],[51,3],[56,-6],[61,-22],[67,-34],[71,-42],[74,-52],[76.1,-32],[77.2,-4]]);
const tilt=path([[0,1.6],[20,0.35],[33,1.4],[42,-2.7],[46,-4.2],[50,2],[54,8],[59,12],[65,10],[69,6],[74,-1],[77,14]]);
const roll=path([[0,-10],[18,-6],[31,0.5],[42,8],[49,15],[56,9],[63,-9],[69,-34],[74,-73],[77.2,-150]]);
const exposure=path([[0,.96],[25,.78],[36,.48],[44,.24],[48,.17],[55,.29],[62,.28],[69,.22],[74,.18],[77,.16]]);
const H = 1.16; // specific angular momentum, in units of M
const r0=68;
const start = vec(0,sin(.094),cos(.094));
const tangent0 = vec(1,0,0).multiplyScalar(cos(.105)).addScaledVector(vec(0,cos(.094),-sin(.094)),-sin(.105));
function inward(r) {
  return sqrt(2/r-(1-2/r)*(H/r)**2);
}
// d phi / dr = -H / (r^2 |dr/dtau|). Integrate in log r.
function orbitPhase(r) {
  const h=log(r0/r)/64;
  let angle=0;
  for(let i=0;i<=64;i++){
    const x=r0*exp(-i*h);
    angle+=(i===0||i===64?1:(i%2===1?4:2))*H/(x*inward(x));
  }
  return angle*h/3;
}
export function criticalCos(r) {
  const v=sqrt(2/r);
  return (27*v+(r-3)*sqrt(r*(r+6)))/(r*r+27*v*v);
}

export function sampleShot(t,aspect=16/9,view='astronaut',look=null) {
  const r=exp(logR(t)), v=sqrt(2/r), c=criticalCos(r);
  const phi=orbitPhase(r);
  const radial=start.clone().multiplyScalar(cos(phi)).addScaledVector(tangent0,sin(phi));
  const lateral=tangent0.clone().multiplyScalar(cos(phi)).addScaledVector(start,-sin(phi));
  // Spatial part of camera four-velocity in the local rain frame. The
  // rationalized form stays finite across r=2, without a static observer.
  const ur=(H/r)**2/(v+inward(r)), gamma=1+v*ur;
  const U=radial.clone().multiplyScalar(ur).addScaledVector(lateral,H/r);
  // Track the centre of the aberrated capture cone, then let the gaze drift.
  const centre=radial.clone().negate().addScaledVector(U,c-ur/(gamma+1)).normalize();
  let right=centre.clone().cross(Y).normalize(), up=right.clone().cross(centre);
  const aim=centre.clone().applyAxisAngle(up,-pan(t)*deg);
  right=aim.clone().cross(up).normalize();
  aim.applyAxisAngle(right,tilt(t)*deg);
  right.applyAxisAngle(aim,roll(t)*deg);
  up=right.clone().cross(aim).normalize();
  // Both views share the same fall. Gaze and breathing belong to the suit.
  const observer=view==='astronaut'?observe(t):null;
  if(observer) {
    aim.applyAxisAngle(up,-observer.yaw);
    right.applyAxisAngle(up,-observer.yaw);
    aim.applyAxisAngle(right,observer.pitch);
    right.applyAxisAngle(aim,observer.bank);
    up=right.clone().cross(aim).normalize();
  }
  const basis=new Matrix3().set(right.x,up.x,aim.x,right.y,up.y,aim.y,right.z,up.z,aim.z);
  const vf=Math.tan(fovy(t)*deg/2)*Math.min(1.95,Math.max(1,1.34/aspect));
  return {t,r,v,U,gamma,radial,phi,basis:steer(basis,observer,look),vf,observer,crit:acos(c), exposure:exposure(t),
    tidal:smooth(70,77.15,t),light:1-smooth(76.23,76.98,t)};
}
