import {Euler,Vector3,Matrix4,Quaternion} from 'three';
import {joint} from './articulation.js';
import {clasp} from './kerrClasp.js';
import {kerrEvents} from './kerrEvents.js';

const V=(x,y,z)=>new Vector3(x,y,z);
const Q=()=>new Quaternion();
const Y=V(0,1,0),Z=V(0,0,1);
const deg=Math.PI/180;
const {sin,cos}=Math;
const mix=(a,b,x)=>a+(b-a)*x;
const ramp=(a,b,t)=>{const u=Math.max(0,Math.min(1,(t-a)/(b-a)));return u*u*(3-2*u);};
const hold=(a,b,c,d,t)=>ramp(a,b,t)*ramp(d,c,t);
const along=(up,out)=>{
  const y=up.clone().normalize(),x=y.clone().cross(out).normalize(),z=x.clone().cross(y);
  return Q().setFromRotationMatrix(new Matrix4().makeBasis(x,y,z));
};

export function kerrObserver(t,tau,reduceMotion=false) {
  const e=kerrEvents(tau);
  const f=reduceMotion?0:1;
  const drift=e.breath-.42;
  const inspect=hold(-680,-677,-674,-671,tau);
  const present=hold(-7,-2.4,1.3,4.8,tau);
  const turn=hold(-51,-40,-36,-21,tau);
  const yaw=deg*(-8.5*inspect-4.3*present+f*(.19*sin(t*.26)+.094*drift+7.7*turn));
  const pitch=deg*(-8.1*inspect-6.3*present+f*((.23+.18*e.panic)*drift+
    .057*e.beat+.114*sin(t*.17)+1.8*turn));
  const bank=deg*(.7*present+f*(1.4*inspect+.14*drift+.09*sin(.281*t)-.95*turn));
  const fog=.41*kerrEvents(tau-.1).exhale+.34*kerrEvents(tau-.36).exhale+
    .25*kerrEvents(tau-.66).exhale;
  return {...e,yaw,pitch,bank,dx:.18*yaw+f*.003*drift,dy:.2*pitch+f*.0041*drift,
    fog:fog*(.24+.51*e.panic),reduced:reduceMotion};
}

// Arm space is rigidly attached to the transported torso. The two joints
// have fixed bone lengths. The suit elbow and shoulder use tangent fillets
// around that skeleton, including as the resting hands leave the frame.
function solve(side,wrist,shoulder,pole) {
  const link=wrist.clone().sub(shoulder),dist=link.length();
  link.normalize();
  pole.addScaledVector(link,-link.dot(pole)).normalize();
  const d=(joint.upper**2-joint.forearm**2+dist*dist)/(2*dist);
  const h=Math.sqrt(Math.max(0,joint.upper**2-d*d));
  const elbow=shoulder.clone().addScaledVector(link,d).addScaledVector(pole,h);
  return {shoulder,elbow,wrist,axis:wrist.clone().sub(elbow).normalize()};
}

// Only the moulded distal index cap participates in contact. Its third
// phalanx is rigid beyond the last knuckle blend. Read the support point
// on the very same tessellation used by the skin shader.
let overcap;
function support(hand,normal) {
  if(!overcap){
    const {position,rig}=hand.geometry.attributes;
    overcap=[];
    for(let j=0;j<position.count;j++)if(rig.getX(j)===2&&rig.getY(j)===3&&
      rig.getZ(j)===1&&position.getY(j)>.181){
      overcap.push(V().fromBufferAttribute(position,j));
    }
  }
  const bone=hand.material.uniforms.bones.value[3];
  const dir=normal.clone().transformDirection(bone.clone().transpose());
  let depth=Infinity;
  for(const p of overcap){
    depth=Math.min(depth,p.dot(dir));
  }
  // A fixed lateral reference keeps the wrist path continuous when two
  // neighbouring vertices exchange their order along the plane normal.
  const pivot=V(.0472162,.19776635,-.00877352);
  return pivot.addScaledVector(dir,depth-dir.dot(pivot)).applyMatrix4(bone);
}

const straight=[.01,.08,-.067,.18,.105,0];
const ready=[.03,.095,-.076,.48,.28,0];
const thumb=[.55,.77,-1.02,.29,.17,.1];
const point=along(V(-.801,.579,-.21),V(.11,.22,1)).multiply(Q().setFromAxisAngle(Y,-.41));
const mirror=p=>{p.x=-p.x;return p;};
const shoulder=(side,sway)=>V(.205*side,-.235,.039).add(sway);
const outside=side=>V(side*.89,-.78,.07);

export function kerrPose(shot,arms,camera,light) {
  const {observer:o,probe,t,tau}=shot;
  const {inspect,present,ready:reach,curl,contact}=o;
  if(shot.qBody&&shot.qHead)camera.quaternion.copy(shot.qBody).invert().multiply(shot.qHead);
  else camera.quaternion.setFromEuler(new Euler(o.pitch,-o.yaw,-o.bank,'YXZ'));
  camera.updateMatrixWorld();
  const drift=o.breath-.42;
  const sway=V(.00173*sin(t*.51),.0061*drift+.00041*o.beat,.0018*drift);
  const rest=side=>V(side*(.31+.015*sin(t*.21+side)),-.77+.003*sin(t*.23),-.197+.009*sin(.153*t));
  const left=arms[-1],right=arms[1];
  const lWrist=rest(-1).lerp(V(-.125,-.168,-.474),inspect)
    .lerp(V(-.057,-.141,-.44),present).add(sway);
  if(shot.eva){
    lWrist.y+=o.raiseWatch;
    lWrist.x-=.03*inspect+.084*o.belowSightline;
    lWrist.z-=.067*o.belowSightline;
  }
  const l=solve(-1,lWrist,shoulder(-1,sway),outside(-1));
  const raise=present+inspect;
  const dorsal=V(-.31,.24,1).lerp(V(.16,.22,1),raise);
  const lSleeve=left.sleeve.quaternion.copy(along(l.axis,dorsal)).multiply(Q().setFromAxisAngle(Y,.58*present));
  if(shot.eva)lSleeve.multiply(Q().setFromAxisAngle(Y,.526*inspect));
  const twist=-.083+.12*inspect*sin(1.04*tau);
  left.hand.quaternion.copy(lSleeve).multiply(Q().setFromEuler(new Euler(
    -.18+.096*raise,.037-.047*raise-.22*present,twist,'YXZ')));
  left.root.position.copy(lWrist);
  const grip=.29+.074*raise+.032*sin(.8*t);
  left.pose(t,grip,.43,.008,[grip-.077,grip,grip+.023,grip+.052,.29],
    {weight:0,pressure:0});
  left.root.userData.ik=l;
  left.clasp.cap.position.z=-clasp.travel*contact;
  const qLatch=lSleeve.clone().multiply(Q().setFromAxisAngle(Y,clasp.angle));
  const normal=Z.clone().applyQuaternion(qLatch);
  const target=V(clasp.x+(shot.eva?.0015:.006),shot.eva?.00445*o.belowSightline:0,clasp.height-clasp.travel*contact).applyQuaternion(qLatch)
    .add(clasp.centre.clone().applyQuaternion(lSleeve)).add(lWrist);

  const index=ready.map((v,i)=>mix(v,straight[i],curl));
  const action={index,thumb,weight:reach,pressure:contact};
  const fold=.26+.027*sin(.87*t+1.17);
  const other=[.32,.57,.61,.65,.25].map((v,i)=>mix(fold+.041*i,v,reach));
  right.pose(t,fold,mix(.42,.32,reach),.005,other,action);

  const localNormal=mirror(normal.clone().applyQuaternion(point.clone().invert()));
  let rWrist=rest(1).add(sway);
  let tip;
  if(reach>0) {
    tip=support(right.hand,localNormal);
    const travel=1-curl;
    const hover=V(.09,-.014,.041).multiplyScalar(travel);
    const targetWrist=target.clone().add(hover).addScaledVector(normal,-.00092*contact)
      .sub(mirror(tip.clone()).applyQuaternion(point));
    // Let the elbow open around the chest restraint on the way up. Since
    // reach is already flat before the extension, this has no contact bias.
    rWrist.lerp(targetWrist,reach).addScaledVector(V(.046,0,-.04),4*reach*(1-reach));
  }
  const r=solve(1,rWrist,shoulder(1,sway),outside(1));
  right.root.position.copy(rWrist);
  const idle=shot.eva&&reach>0?solve(1,rest(1).add(sway),shoulder(1,sway),outside(1)):r;
  const relaxed=along(idle.axis,V(.31,.24,1)).multiply(Q().setFromEuler(new Euler(-.12,0,.08)));
  const hand=right.hand.quaternion.copy(relaxed).slerp(point,reach);
  const adjust=Q().setFromUnitVectors(Y.clone().applyQuaternion(hand),r.axis);
  right.sleeve.quaternion.copy(adjust).multiply(hand);
  if(reach===1){
    const centre=mirror(target.clone().sub(rWrist).applyQuaternion(hand.clone().invert()));
    const m=right.hand.material.uniforms;
    m.touchCentre.value.copy(centre);
    m.touchPlane.value.set(localNormal.x,localNormal.y,localNormal.z,0);
  }
  right.root.userData.ik={...r,target,normal,tip,action};
  const patch=target.clone().applyMatrix4(camera.matrixWorldInverse);
  light.contactPatch.value.set(patch.x,patch.y,patch.z,.32*ramp(.84,1,curl));
  const blockers=light.blockers.value;
  for(const [arm,first] of [[left,0],[right,3]]){
    arm.root.visible=true;
    const {wrist,elbow}=arm.root.userData.ik;
    const cover=(j,v,r)=>{
      v.applyMatrix4(camera.matrixWorldInverse);
      blockers[first+j].set(v.x,v.y,v.z,r);
    };
    cover(0,wrist.clone().lerp(elbow,.17),.061);
    cover(1,wrist.clone().lerp(elbow,.54),.07);
    cover(2,V(0,.066,0).applyQuaternion(arm.hand.quaternion).add(wrist),.049);
  }
  if(probe) {
    for(const key of ['hot','ice','bounce'])light[key].value.copy(probe[key]);
    light.flux.value=probe.flux;
    light.blueShift.value=probe.blueShift;
  }
  return Math.min(lWrist.length(),rWrist.length());
}

// The filleted centreline stays inside the convex hull of its vertices.
// Bound it with a 110 mm allowance for the sleeve, and the whole hand with
// a 225 mm sphere. A conservative lower-plane test alone eliminates almost
// all of the resting-arm draws. It never depends on a remembered neck pose.
export function visibleSuit(shot,arms,camera,collar){
  const n=V(0,1,-shot.vf).normalize().applyQuaternion(camera.quaternion);
  collar.visible=n.y<0||.19*Math.abs(n.x)-.145*n.y+Math.max(.247*n.z,-.18*n.z)>=0;
  let visible=collar.visible;
  for(const side of [-1,1]){
    const {root}=arms[side],{wrist,elbow}=root.userData.ik;
    const cap=V(side*joint.capX,joint.capY,joint.capZ);
    const seat=V(side*joint.socketX,joint.capY,joint.capZ);
    root.visible=n.dot(wrist)>=-.225||n.dot(elbow)>=-.11||n.dot(cap)>=-.11||n.dot(seat)>=-.11;
    visible||=root.visible;
  }
  return visible;
}
