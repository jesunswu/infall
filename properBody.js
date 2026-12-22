import {Vector3, Quaternion, Euler} from 'three';
import {lowerArm} from './gaze.js';

const V=(x,y,z)=>new Vector3(x,y,z);
const rad=Math.PI/180;
const sat=x=>Math.max(0,Math.min(1,x));
const mix=(a,b,x)=>a+(b-a)*x;
const ramp=(s,e,t)=>{const q=sat((t-s)/(e-s));return q*q*(3-2*q)};
const pulse=(a,b,c,d,t)=>ramp(a,b,t)*ramp(d,c,t);

// Tangent plane of the two corrugated overcaps, solved on their actual
// skinned vertices. Positive half-space is the index finger. Millimetre
// scale pad travel is taken up by compression, not by changing bone lengths.
export const padPlane=[-.377086748,.727332436,-.573404842,.086856611];
export const padCentre=[.057747844,.110713851,-.049017345];
const pinIndex=[.36631898,-.14181536,-.09795098,1.14331509,.70720708,.00095468];
const pinThumb=[.61121607,.95771908,-1.12549670,.18141611,.02055641,.12990945];
const readyIndex=[.165,-.048,-.211,.268,.131,0];
const readyThumb=[.505,.839,-1.186,.18,.039,.15];
export function opposition(tau,o,side) {
  const weight=side===-1?pulse(-3.45,-.825,3.14,4.68,tau):0;
  const curl=weight?(o.curl??pulse(-.693,.407,1.87,3.1,tau)):0;
  const pressure=weight?(o.contact??pulse(.407,.56,1.22,1.87,tau)):0;
  const set=(start,end,travel)=>start.map((q,j)=>mix(q,end[j],curl)+pressure*travel[j]);
  return {weight,pressure,curl,
    index:set(readyIndex,pinIndex,[.011,-.004,0,.031,.017,0]),
    thumb:set(readyThumb,pinThumb,[.011,.002,.009,.012,.01,0])};
}

// Resolve the integrated 524 mm reference response onto the real arm.
// The tensor is in world axes, the camera's forward axis is -Z.
function responseAt(shot,camera,span) {
  const {tide,pull,basis}=shot;
  if(!pull||!tide||pull.lengthSq()<1e-20)return V(0,0,0);
  const rows=basis.clone().transpose();
  const axes=[tide.a,tide.b,tide.N].map(axis=>{
    const v=axis.clone().applyMatrix3(rows);v.z*=-1;
    return v.applyQuaternion(camera.quaternion);
  });
  const tensor=r=>axes.reduce((a,v,i)=>a.addScaledVector(v,tide.lambda[i]*v.dot(r)),V(0,0,0));
  const reference=tensor(V(.073,.107,-.508)),actual=tensor(span);
  const scale=actual.length()/Math.max(1e-12,reference.length());
  const rot=new Quaternion().setFromUnitVectors(reference.normalize(),actual.normalize());
  return pull.clone().applyQuaternion(camera.quaternion).applyQuaternion(rot).multiplyScalar(scale).clampLength(0,.072);
}

// Absolute proper seconds from the 10 Rs point. The first six are infrequent
// changes of posture on the approach from 34 Rs, with long rests in between.
// [start, duration, hand, lateral reach, lift, depth, yaw, tilt, roll, grip, splay]
const studies=[
  [-4138.6,17.3,-1,.271,-.163,.434,20,35,-12,.29,.69],
  [-3310.4,12.7, 1,.404,-.206,.485,11,21,21,.34,.42],
  [-2957.8,19.5,-1,.362,-.238,.413,33,22,5,.24,.43],
  [-1989.4,14.3, 1,.228,-.167,.465,14,24,-18,.35,.35],
  [-1154.1,16.8,-1,.291,-.211,.413,36,36,6,.14,.78],
  [-425.3,12.3, 1,.344,-.139,.432,7,11,-19,.42,.33],
  [371.8,8.8, 1,.291,-.265,.406,33,33,8,.26,.42],
  [569.3,15.2, 1,.232,-.206,.422,36,26,-14,.35,.61],
  [617.6,22.6,-1,.189,-.065,.415,57,15,-10,.12,.65],
];
// X displacement is unsigned. The wrist is positioned in body space, the
// eye moves independently. Each take begins below the field of view.
const sight=[
  [112.3,.36,-.64,.23,15,44,8,.31,.48],
  [115,.433,-.36,.326,12,32,3,.29,.53],
  [117.9,.462,-.112,.359,9,14,-5,.29,.42],
  [119.64,.457,.004,.373,6,16,-3,.238,.35],
  [121.2,.387,.057,.401,12,22,9,.32,.41],
  [123.1,.336,-.075,.423,15,27,17,.31,.51],
  [126.9,.32,-.64,.241,24,43,2,.29,.42]
];
// From the last held breath onward the clock is relative to the horizon.
const grasp=[
  [-9.8,.372,-.67,.23,22,43,1,.27,.42],
  [-7.57,.349,-.343,.369,22,34,8,.29,.61],
  [-5.07,.236,-.215,.442,26,37,1,.19,.76],
  [-3.11,.215,-.177,.426,22,31,32,.22,.67],
  [-1.16,.168,-.156,.418,19,9,95,.26,.65],
  [.18,.146,-.151,.408,20,6,108,.28,.61],
  [1.42,.15,-.153,.412,21,7,109,.29,.62],
  [2.99,.175,-.145,.429,16,24,64,.19,.75],
  [4.47,.237,-.196,.458,19,29,16,.26,.57],
  [6.84,.292,-.237,.441,25,36,3,.29,.42],
  [9.47,.322,-.253,.405,27,31,6,.31,.35],
  [12.5,.322,-.243,.428,25,32,4,.24,.36],
  [15.35,.266,-.209,.448,23,35,14,.18,.67],
  [18.69,.238,-.19,.442,22,34,17,.24,.68],
  [19.73,.237,-.185,.45,20,38,11,.27,.68],
  [20.7,.138,-.077,.505,38,31,10,.044,.97]
];
const free=[
  [5.6,.363,-.645,.205,20,44,10,.39,.46],
  [7.67,.31,-.258,.442,9,26,21,.38,.56],
  [9.39,.283,-.138,.433,15,19,5,.22,.82],
  [10.82,.343,-.211,.449,29,37,-8,.33,.56],
  [13.6,.415,-.698,.227,22,39,11,.34,.43]
];
const reach=[
  [17.9,.412,-.656,.261,19,41,23,.33,.46],
  [19.66,.316,-.267,.416,9,32,13,.28,.63],
  [20.85,.248,-.089,.468,20,21,19,.07,.95]
];
function spline(keys,t) {
  if(t<keys[0][0]||t>keys.at(-1)[0])return null;
  let i=1;while(i<keys.length-1&&keys[i][0]<t)i++;
  const a=keys[i-1],b=keys[i],lo=keys[i-2]||a,hi=keys[i+1]||b;
  const h=b[0]-a[0],u=(t-a[0])/h;
  return a.slice(1).map((v,j)=>{
    const k=j+1,d=b[k]-v;
    const left=d*(v-lo[k])>0?(b[k]-lo[k])/(b[0]-lo[0]):0;
    const right=d*(hi[k]-b[k])>0?(hi[k]-v)/(hi[0]-a[0]):0;
    return v+d*u*u*(3-2*u)+u*(1-u)*h*((1-u)*left-u*right)*.74;
  });
}
function intent(shot,side) {
  const {t,tau}=shot;
  if(tau>=-10)return spline(side===-1?grasp:tau<17?free:reach,tau);
  if(side===-1&&t>=112.3&&t<=126.9)return spline(sight,t);
  for(const [start,duration,s,x,y,d,yaw,tilt,roll,grip,spread] of studies) {
    const u=(t-start)/duration;
    if(s!==side||u<0||u>1)continue;
    const r=.37+.08*Math.sin(start),h=pulse(0,r,r+.23,1,u);
    const look=ramp(.26,.68,u),shift=Math.sin(start*1.13+u*4.36);
    let lift=h;
    if(start===617.6)lift*=.58+.42*ramp(.55,1.65,shot.probe?.flux??0);
    return [mix(.318,x,h)+shift*.028*h,mix(-.638,y,lift)+.021*shift*h,
      mix(.22,d,h)+.028*h*(look-.46),yaw+h*shift*11,tilt+6*look,roll+(look-.5)*h*29,
      grip+(.083+.04*Math.sin(start))*Math.sin(8.5*u+start)*h,spread+.116*shift];
  }
  return null;
}

// The original clips start/end below the forward-looking camera, but a
// turned head can still see that space. Settle from their exact end poses.
function rest(shot,side) {
  const {t,tau}=shot;
  const duration=1.35;
  let dt=duration, target;
  const consider=(time,start,end)=>{
    const edge=Math.max(start+1e-7,Math.min(end-1e-7,time));
    const gap=Math.abs(edge-time);
    if(gap<dt){
      dt=gap;
      target=intent({...shot,t:t+(edge-time),tau:tau+(edge-time)},side);
    }
  };
  if(tau>-12){
    for(const keys of side<0?[grasp]:[free,reach])consider(tau,keys[0][0],keys.at(-1)[0]);
  } else {
    if(side<0)consider(t,sight[0][0],sight.at(-1)[0]);
    for(const [start,len,s] of studies)if(s===side)consider(t,start,start+len);
  }
  return lowerArm(target??[0,0,0,0,0,0,0,0],ramp(0,duration,dt));
}

export function properPose(shot,aspect,arms,camera,light) {
  const {t,tau,observer:o,probe}=shot;
  camera.rotation.set(o.pitch||0,-o.yaw||0,-o.bank||0,'YXZ');
  if(o.turn)camera.quaternion.multiply(o.turn);
  camera.updateMatrixWorld();
  const blockers=light.blockers.value;
  for(const p of blockers)p.set(0,0,0,0);
  let nearest=1;
  for(const side of [-1,1]) {
    const {root,hand,sleeve,pose}=arms[side];
    const active=intent(shot,side);
    const state=active??(o.turn?rest(shot,side):null);
    root.visible=!!state;
    if(!state)continue;
    const [x,y,d,yaw,tilt,roll,grip,spread]=state;
    const breath=(o.breath??.5)-.45, pulse=o.beat||0;
    const yHeave=.008*breath+.00072*pulse+.0015*Math.sin(t*1.031+side);
    const width=Math.min(1,Math.max(.53,aspect*.82));
    const wrist=V(x*width*side+.0015*Math.sin(.861*t),y+yHeave,-d+.003*breath);
    const shoulder=V(side*.205,-.235+yHeave*.68,.039);
    const passive=responseAt(shot,camera,wrist.clone().sub(shoulder));
    wrist.add(passive);
    const link=wrist.clone().sub(shoulder);
    const distance=Math.min(.6468,link.length());link.normalize();
    wrist.copy(shoulder).addScaledVector(link,distance);
    const pole=V(side*.73,-1,.04);
    pole.addScaledVector(link,-link.dot(pole)).normalize();
    const along=(.345**2-.302**2+distance**2)/(2*distance);
    const elbow=shoulder.clone().addScaledVector(link,along).addScaledVector(pole,Math.sqrt(Math.max(0,.345**2-along**2)));
    const axis=wrist.clone().sub(elbow).normalize();
    root.position.copy(wrist);
    hand.quaternion.setFromEuler(new Euler(-tilt*rad+passive.z*1.42,side*roll*rad+passive.y*.95,side*yaw*rad-passive.x*1.4,'ZXY'));
    const up=V(0,1,0).applyQuaternion(hand.quaternion);
    sleeve.quaternion.setFromUnitVectors(up,axis).multiply(hand.quaternion);
    const bend=hand.quaternion.angleTo(sleeve.quaternion);
    if(bend>.77)hand.quaternion.slerp(sleeve.quaternion,1-.77/bend);
    const action=opposition(tau,o,side);
    const byDigit=[0,.026,.06,.099,-.024].map((k,i)=>mix(grip+k,
      [grip,.085,.123,.19,grip][i]+action.curl*[0,.041,.047,.05,0][i],action.weight)
      +.026*Math.sin(.84*t+i*1.27)+passive.z*(.94+.23*i));
    pose(t,grip,mix(spread,.86,action.weight),.08*(o.panic||0),byDigit,action);
    root.userData.ik={shoulder,elbow,wrist,passive,action};
    const shade=(j,p,r)=>{
      p.applyMatrix4(camera.matrixWorldInverse);
      blockers[(side===-1?0:3)+j].set(p.x,p.y,p.z,r);
    };
    if(active){
      shade(0,wrist.clone().lerp(elbow,.17),.058);
      shade(1,wrist.clone().lerp(elbow,.54),.071);
      shade(2,V(0,.067,0).applyQuaternion(hand.quaternion).add(wrist),.042);
    }
    nearest=Math.min(nearest,wrist.length());
  }
  if(nearest===1)return 1;
  if(probe) {
    for(const key of ['hot','ice','bounce'])light[key].value.copy(probe[key]);
    light.flux.value=probe.flux;
    light.blueShift.value=probe.blueShift;
  }
  return nearest;
}
