import {Vector3} from 'three';
import {modes} from './modes.js';
import {properShot} from './proper.js';
import {flight} from './delay.js';

// Fix a tiny asterism in inertial sky coordinates once, by tracing
// the three sight lines at the moment of the glove alignment.
export function directionAt(shot,x,y,aspect=16/9){
  const d=new Vector3(x*shot.vf*aspect,y*shot.vf,1).applyMatrix3(shot.basis).normalize();
  d.addScaledVector(shot.U,d.dot(shot.U)/(1+shot.gamma)-1).normalize();
  const m=d.dot(shot.radial), tangent=d.addScaledVector(shot.radial,-m), s=tangent.length();
  if(Math.atan2(s,-m)<=shot.crit)return null;
  const [a]=flight(1/shot.r,(-m-shot.v)/(shot.r*s),(1+m*shot.v)/(shot.r*s));
  return shot.radial.clone().multiplyScalar(Math.cos(a)).addScaledVector(tangent,Math.sin(a)/s);
}
export function landmarks(){
  const shot=properShot(119.64,16/9,modes[2]);
  return [[-.631,.290],[-.662,.338],[-.596,.363]].map(([x,y])=>directionAt(shot,x,y));
}
