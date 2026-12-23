import {Vector3,Matrix4,Quaternion} from 'three';
import {joint} from './articulation.js';
import {kerrPose,visibleSuit} from './kerrBody.js';
import {evaVitals} from './evaAudioVitals.js';
export {makeEvaWatch} from './evaBodyWatch.js';

const V=(...v)=>new Vector3(...v),Q=()=>new Quaternion(),X=V(1,0,0),Y=V(0,1,0),Z=V(0,0,1);
const {sin,cos,max,min}=Math;
const clamp=t=>max(0,min(1,t));
const ramp=(a,b,t)=>{const u=clamp((t-a)/(b-a));return u*u*(3-2*u)};
const hold=(a,b,c,d,t)=>ramp(a,b,t)*ramp(d,c,t);
const along=(y,n)=>{
  y=y.clone().normalize();
  const x=y.clone().cross(n).normalize();
  return Q().setFromRotationMatrix(new Matrix4().makeBasis(x,y,x.clone().cross(y)));
};

export function evaObserver(t,tau,reduceMotion=false,e={}) {
  if(tau==null||!Number.isFinite(tau))tau=-32768;
  const v=evaVitals(t,tau,e.sep,e.blast),sway=v.breath-.43;
  const fade=reduceMotion?0:1;
  let inspect=0,present=0,ready=0,curl=0,contact=0;
  // The clock and the lamp are independent of which way the eyes look.
  // Trigger the finger on the actual command, then land it on the physical
  // switch at the start of the emitted light. No inference from future input.
  for(const input of e.inputs??[]){
    const age=t-input.time;
    if(age<0||age>8)continue;
    if(input.action==='flash'){
      const free=input.time>=e.sep;
      present=max(present,free?hold(0,.223,1.32,2.06,age):hold(0,.26,1.86,2.96,age));
      ready=max(ready,free?hold(.058,.361,1.23,1.94,age):hold(0,.31,1.46,2.81,age));
      curl=max(curl,hold(0,.4,.556,.866,age));
      contact=max(contact,hold(.4,.471,.5,.556,age));
    }else if(['lamp','burn','stabilize','call'].includes(input.action)){
      inspect=max(inspect,hold(0,.86,3.32,5.51,age));
    }else if(input.action==='check'){
      present=max(present,hold(.97,2.61,6.3,7.94,age));
      ready=max(ready,hold(1.21,3.5,6.06,7.35,age));
    }
  }
  inspect=max(inspect,e.wrist??0);
  if(e.failed)inspect=1;
  const last=hold(-6.35,-1.13,2.16,5.62,tau);
  present=max(present,last);
  ready=max(ready,hold(-4.66,-.82,1.96,4.97,tau));
  inspect*=1-present;
  const pitch=-.175*(present+inspect)+fade*(.0064*sway+.00049*v.beat+
    .0013*sin(t*.617)+.0014*(e.quake??0)*sin(69*t));
  const yaw=-.099*present-.174*inspect+fade*(.0027*sin(.287*t)+.0011*sway);
  const bank=.009*present+fade*(.002*cos(.541*t)+.003*sway);
  const fog=.42*evaVitals(t-.19,tau-.19,e.sep,e.blast).exhale+.31*evaVitals(t-.58,tau-.58,e.sep,e.blast).exhale;
  const belowSightline=present*ramp(1,6,t-e.sep)*(1-last);
  const raiseWatch=present*(.026+.052*hold(16.2,17.9,19.68,21,t))+.079*inspect+.008*belowSightline;
  return {...v,inspect,present,ready,curl,contact,yaw,pitch,bank,raiseWatch,belowSightline,
    dx:.145*yaw+fade*.0023*sway,dy:.154*pitch+fade*.003*sway,fog:fog*(.24+.42*v.panic)};
}

const curls=[.118,.026,-.047,-.15];
function gripProfile(type) {
  const folded=type==='thumb',bar=['rail','grasp','brace'].includes(type);
  // Fitted to the skinned palm, including the stitched webbing. The bar,
  // hatch rail and removable cartridge have different diameters.
  const wrap=type==='rail'?[.14639,.27757,.18762,-.19312,1.42983]:
    type==='brace'?[.01114,.08749,.03161,-.06568,.93185]:[.08952,.13788,.11453,.05475,.76654];
  const out=[];
  for(let i=0;i<4;i++){
    const open=i===0&&['index','twist','palm'].includes(type);
    out.push(open?[.02,.043,-.061,.114,.09,0]:
      folded?[.083,.014,-curls[i]*.4,.57,.29,0]:
      bar?[wrap[i],.019,-curls[i]*.38,1.14,.87,0]:
      [.59+.064*i,.03,-curls[i],.88+.047*i,.55,0]);
  }
  out.push(folded?[.69,.13,-1.19,.43,.14,.03]:
    bar?[wrap[4],1.06,type==='grasp'?-.74:-.52,.59,.3,.11]:[.662,.86,-.88,.53,.22,.09]);
  return out;
}
const profiles=Object.fromEntries(['index','thumb','rail','palm','grasp','brace','twist'].map(g=>[g,gripProfile(g)]));
const samples={};
function tipFor(hand,thumb,normal){
  // Rigid distal caps. Use the true skinned support vertex rather than an
  // origin placed at the end of a bone inside the liner.
  const {position,rig}=hand.geometry.attributes;
  const index=thumb?15:3,bone=hand.material.uniforms.bones.value[index];
  if(!samples[index]){
    const set=samples[index]=[];
    for(let i=0;i<position.count;i++){
      if(rig.getY(i)===index&&rig.getZ(i)===1&&position.getY(i)>(thumb?.12:.18))
        set.push(V().fromBufferAttribute(position,i));
    }
  }
  const n=normal.clone().transformDirection(bone.clone().transpose());
  let min=Infinity,p;
  for(const q of samples[index]){
    const z=q.dot(n);
    if(z<min){min=z;p=q}
  }
  return p.clone().applyMatrix4(bone);
}
const point=along(V(-.14,.419,-.892),V(.16,.96,.36));
const clipPoint=along(V(-.526,.138,-.8392),V(.232,.9726,.0145));
const dialPoint=along(V(-.425,.383,-.82),V(-.664,.65,.51));
const thumb=along(V(.136,.9904,-.0256),V(.185,0,.983));
const bar=along(V(0,.49,-.87),V(0,.87,.49));
const guideGrip=Q().setFromAxisAngle(X,-.375);
const guideRoll=guideGrip.clone().multiply(bar.clone().invert());
const handle=Q().setFromAxisAngle(X,-.49);
const brace=Q().setFromAxisAngle(X,-.76);
const mirror=(p,side)=>{p.x*=-side;return p};
// One redundant DOF remains after fixing a two-link wrist. Choose it on
// the elbow circle, keeping the flexible parts outside the chest pack and
// preserving room for both tangent fillets. Deterministic bounded search,
// independent of playback order, subframe jitter or previous answers.
function elbowOnCircle(side,mid,pole,axis,radius,wrist,up,weight){
  const turn=axis.clone().cross(pole),p=V(),f=V(),u=V(),q=V();
  const cap=V(side*joint.capX,joint.capY,joint.capZ);
  function geometry(a){
    p.copy(mid).addScaledVector(pole,radius*cos(a)).addScaledVector(turn,radius*sin(a));
    return p;
  }
  const penalty=x=>max(0,x)**2;
  const tanHalf=x=>Math.sqrt(max(0,1-x)/max(.0001,1+x));
  const chest=p=>Math.hypot(max(0,Math.abs(p.x)-.15),max(0,-p.y-.652,p.y+.18),
    max(0,-p.z-.157,p.z+.006));
  function cost(a){
    geometry(a);
    f.copy(p).sub(wrist).normalize();
    u.copy(cap).sub(p);
    const len=u.length();
    u.normalize();
    const back=joint.elbowRadius*tanHalf(f.dot(u)),front=joint.shoulderRadius*tanHalf(-side*u.x);
    let unsafe=penalty(back+front+.022-len)+penalty(back-.232)+penalty(front-.136);
    for(let k=0;k<9;k++){
      q.copy(wrist).lerp(p,k/8);
      unsafe+=penalty((k<2?.101:.12)-chest(q));
    }
    for(let k=1;k<5;k++)unsafe+=penalty(.112-chest(q.copy(p).lerp(cap,k*.2)));
    const cosine=-up.dot(f);
    return .48*a*a+.032*(1-cosine)+weight*(10*penalty(.635-cosine)+8500*unsafe);
  }
  let lo=-1.21,hi=1.21;
  for(let j=0;j<16;j++){
    const a=(lo*2+hi)/3,b=(hi*2+lo)/3;
    if(cost(a)<cost(b))hi=b;else lo=a;
  }
  return geometry(.5*(lo+hi)*weight);
}
function place(arm,side,wrist,hand,reach=0,sill=false) {
  const shoulder=arm.root.userData.ik.shoulder;
  // The outer elbow and shoulder rolls must have room to form two
  // tangent fillets even at a near-folded idle pose. Ease the wrist out
  // of the short-radius region before solving for the elbow.
  const spanX=wrist.x-side*joint.capX,spanY=wrist.y-joint.capY;
  const forward=joint.capZ-wrist.z;
  const chord=Math.hypot(spanX,spanY,forward);
  const gap=max(0,.319-chord);
  wrist.z-=gap*gap/(gap+.018)*1.07*ramp(1,.775,reach);
  const axis=wrist.clone().sub(shoulder),span=axis.length();
  const d=min(span,joint.upper+joint.forearm-.00018);
  axis.normalize();
  if(span>d)wrist.copy(shoulder).addScaledVector(axis,d);
  // The longitudinal guides sit at shoulder height. Lead the grip with
  // the thumb along the guide and fan the elbow outside the wrist.
  const sweep=sill?ramp(.18,.79,reach):0;
  const pole=V(side*(.89+.55*sweep),-.78-.04*sweep,.07+.29*sweep);
  pole.addScaledVector(axis,-axis.dot(pole)).normalize();
  const u=(joint.upper**2-joint.forearm**2+d*d)/(2*d);
  const up=Y.clone().applyQuaternion(hand);
  const mid=shoulder.clone().addScaledVector(axis,u);
  const radius=Math.sqrt(max(0,joint.upper**2-u*u));
  const weight=max(ramp(.22,.955,reach),ramp(.386,.282,d));
  const elbow=weight>0?elbowOnCircle(side,mid,pole,axis,radius,wrist,up,weight):
    mid.addScaledVector(pole,radius);
  const forearm=wrist.clone().sub(elbow).normalize();
  arm.sleeve.quaternion.setFromUnitVectors(up,forearm).multiply(hand);
  arm.root.position.copy(wrist);
  arm.hand.quaternion.copy(hand);
  const bend=arm.hand.quaternion.angleTo(arm.sleeve.quaternion);
  if(reach>0&&bend>.94)arm.hand.quaternion.slerp(arm.sleeve.quaternion,(1-.94/bend)*ramp(1,.77,reach));
  arm.root.userData.ik={shoulder,elbow,wrist,axis:forearm,span};
}
function touch(arm,side,pos,reach,grip,normal,e,t,basis){
  if(!pos||!(reach>0))return;
  if(grip==='rail'&&e.action==='grab')reach+=.23*reach*(1-reach)*(1-2*reach);
  const target=V(...pos);
  const n=normal?V(...normal).normalize():Z.clone();
  const hatch=grip==='grasp'&&e.action==='open';
  if(hatch)grip='index';
  const onBar=grip==='rail'||grip==='grasp'||grip==='brace';
  const isThumb=grip==='thumb';
  const q=basis.clone();
  if(normal)q.premultiply(Q().setFromUnitVectors(Z.clone().applyQuaternion(q),n));
  const sill=grip==='rail'&&e.stage===1&&e.action==='rail';
  if(sill)q.multiply(Q().setFromAxisAngle(Y,-side*Math.PI*.5));
  const contact=target.clone();
  if(grip==='twist'){
    contact.add(V(.026,0,.00145).applyAxisAngle(Z,-2.61*e.lock).applyQuaternion(q));
    q.multiply(Q().setFromAxisAngle(Z,-.457+.378*e.lock));
  }
  if(grip==='brace')q.multiply(Q().setFromAxisAngle(Z,-Math.PI/2));
  if(hatch){
    const age=t-e.at('open'),slip=ramp(1.05,1.19,age);
    n.copy(Z).applyAxisAngle(X,-2.42*e.cover).applyQuaternion(q);
    contact.addScaledVector(n,.00856+.013*slip);
    contact.addScaledVector(X.clone().applyQuaternion(q),.119*slip);
    if(age>1.05)reach=ramp(1.632,1.123,age);
    q.multiply(Q().setFromAxisAngle(X,-1.97*min(.48,e.cover)));
  }
  if(grip==='grasp'){
    const angle=e.action==='pull'?-.09*ramp(1.69,2.05,t-e.at('pull')):
      e.action==='align'?-.28*(1-e.align):0;
    q.multiply(Q().setFromAxisAngle(Z,angle));
    if(e.action==='align')q.multiply(Q().setFromAxisAngle(X,.18*sin(Math.PI*e.align)));
  }
  const axis=X.clone().applyQuaternion(q);
  const barBasis=q.clone();
  q.multiply(isThumb?thumb:sill?guideGrip:grip==='rail'?bar:grip==='brace'?brace:onBar?handle:
    grip==='twist'?dialPoint:e.action==='hook'?clipPoint:point);
  let fixed=profiles[grip]??profiles.index;
  if(onBar&&reach<1){
    const relax=ramp(1,.7,reach);
    fixed=fixed.map(([a,b,c,d,f,g],i)=>i===4?[a-.37*relax,b,c-.37*relax,d-.28*relax,f-.13*relax,g]:
      [a-.132*relax,b,c,d-.84*relax,f-.59*relax,g]);
  }
  const action={weight:0,pressure:0,fixed,fixedWeight:ramp(.02,onBar?.56:.7,reach)};
  arm.pose(t,.31,.38,0,null,action);
  const local=mirror(n.clone().applyQuaternion(q.clone().invert()),side);
  const pivot=onBar?(grip==='rail'?V(0,.099,-.039):grip==='brace'?V(0,.119,-.058):V(0,.121,-.061)):tipFor(arm.hand,isThumb,local);
  const at=contact.clone().sub(mirror(pivot.clone(),side).applyQuaternion(q));
  // Withdraw along the device normal before stowing the hand. Rolled
  // fingers unwind over the top of a grip, never down through its bar.
  const approach=hatch?reach:onBar?ramp(0,.694,reach):ramp(0,.908,reach);
  const w=arm.root.position.clone().lerp(at,approach);
  if(onBar){
    const path=grip==='rail'?V(0,.085,.096):V(0,.015,.056);
    if(sill)path.applyQuaternion(guideRoll);
    w.addScaledVector(path.applyQuaternion(barBasis),hold(.12,.66, .706,1,reach));
  }else w.addScaledVector(n,(e.action==='hook'?.031:hatch?.014:grip==='twist'?.025:.051)*hold(.112,.72,.82,1,reach));
  if(!hatch&&w.z>-.282){
    w.z+=(-.282-w.z)*ramp(.284,.208,Math.abs(w.x))*(1-ramp(.852,1,reach));
  }
  if(e.action==='hook'){
    const pass=hold(.179,.576,.814,1,reach);
    w.x+=.057*pass;
    w.y-=.026*pass;
  }
  if(e.action==='power'&&side===1){const k=hold(.102,.26,.485,.676,reach);w.z+=.125*k;w.x-=.036*k;}
  if(e.action==='return'&&side===-1){const k=hold(.08,.256,.495,.712,reach);w.z+=.183*k;w.y+=.023*k;}
  const hand=arm.hand.quaternion.clone().slerp(q,ramp(0,onBar?.68:.782,reach));
  place(arm,side,w,hand,reach,sill);
  Object.assign(arm.root.userData.ik,{target:contact,normal:n,barAxis:axis,pivot,grip,reach});
}

export function evaPose(shot,arms,camera,light,collar){
  const {eva:e,observer:o,t}=shot;
  kerrPose(shot,arms,camera,light);
  const left=arms[-1],right=arms[1];
  const checking=e.inputs?.find(k=>k.action==='check')?.time??Infinity;
  const opening=1-ramp(.885,1.33,t-checking);
  const prepared=ramp(2.821,4.025,t-e.at('flash',1));
  const work=prepared*ramp(4.6,.34,e.d)*(1-max(o.present,o.inspect));
  // Keep relaxed hands in a working posture between inputs. Active
  // fingers do not drop to the thighs between adjacent service steps.
  if(work>0){
    const lean=hold(-.02,.85,1.63,2.42,t-e.at('boot'));
    const service=ramp(2.37,3.48,t-e.at('rail',3))*ramp(.81,0,t-e.at('return'));
    for(const [a,s] of [[left,-1],[right,1]]){
      const bias=s>0?service:0;
      const tuck=hold(-6.88,-5.89,-1.5,.31,e.d);
      const v=V(s*(.339+.01*cos(t*.74+s)),-.471+.058*bias+.009*sin(.91*t+s)+.006*o.breath-.095*lean+.019*tuck,
          -.159-.014*bias+.009*sin(.772*t-s)+.039*lean-.012*tuck);
      const q=along(V(-s*.281,.507+.14*bias,-.619),V(s*.26,.86,.72));
      const middle=along(V(-s*.231,-.413,-.832),V(s*.63,.89,.4));
      const eased=a.hand.quaternion.clone().slerp(middle,work).slerp(middle.slerp(q,work),work);
      place(a,s,a.root.position.clone().lerp(v,work),eased);
    }
  }
  // Preflight holds both hands just off the work surface until instructed.
  if(opening>0){
    for(const [a,s] of [[left,-1],[right,1]]){
      const v=V(s*(s<0?.208:.306),-.185+.006*o.breath+.007*sin(t*.65+s),(s<0?-.366:-.239)+.008*cos(.8*t+s));
      const q=along(V(-s*.31,.659,-.697),V(s*.19,.411,.95));
      place(a,s,a.root.position.clone().lerp(v,opening),a.hand.quaternion.clone().slerp(q,opening));
    }
  }
  const vent=ramp(.59,1.27,e.vent)*ramp(.53,.02,t-e.at('rail'));
  if(vent>0){
    const hover=V(.333+.012*sin(t*.92),-.177+.005*o.breath,-.248+.013*cos(t*1.21));
    const turn=along(V(-.39,.735,-.571),V(.42,.34,.98));
    place(right,1,right.root.position.clone().lerp(hover,vent),right.hand.quaternion.clone().slerp(turn,vent));
  }
  // Follow the access door with an open hand. After the latch is clear
  // the hand passes the edge of the rotating cover before dropping.
  const follow=hold(.57,.996,1.45,2.26,t-e.at('open'));
  if(follow>0){
    const out=V(.331,-.305,-.334);
    const q=along(V(-.37,.446,-.817),V(.31,.44,.97));
    place(right,1,right.root.position.clone().lerp(out,follow),right.hand.quaternion.clone().slerp(q,follow));
  }
  // With the hands clear, the wrists keep moving toward the rail as
  // the torso is thrown back. Damped shoulder extension, asymmetric by grip.
  if(e.blast&&e.d>0&&e.d<3.2){
    for(const [a,s] of [[left,-1],[right,1]]){
      const h=s>0 && e.grab;
      const f=hold(.016,h?.232:.374,h?.50:.68,h?2.1:2.86,e.d)*(1-max(o.inspect,o.present));
      const v=V(s*(h?.228:.284),h?-.098:-.137,-.467);
      const q=along(V(-s*.37,.72,-.54),V(s*.37,.40,.92));
      place(a,s,a.root.position.clone().lerp(v,f),a.hand.quaternion.clone().slerp(q,f));
    }
  }
  if(o.present<.999||o.ready<.98){
    const basis=shot.qBody.clone().invert().multiply(e.hull);
    touch(left,-1,e.left,e.leftReach,e.leftGrip??(e.stage===4&&e.grip!=='rail'?'brace':'rail'),e.leftNormal??e.normal,e,t,basis);
    touch(right,1,e.target,e.reach,e.grip??'index',e.normal,e,t,basis);
  }
  if(e.reach>0&&e.target){
    const c=V(...e.target).applyMatrix4(camera.matrixWorldInverse);
    light.contactPatch.value.set(c.x,c.y,c.z,.31*ramp(.9,1,e.reach));
  }
  e.armShadow=[];e.thumbClearance=[];
  for(const [a,j] of [[left,0],[right,3]]){
    const {wrist:w,elbow:b}=a.root.userData.ik;
    const cast=(p,r)=>e.armShadow.push({p:p.applyQuaternion(shot.qBody),r});
    cast(V(0,.075,0).applyQuaternion(a.hand.quaternion).add(w),.058);
    cast(w.clone().lerp(b,.50),.084);
    cast(w.clone(),.064);
    const k=a.hand.material.uniforms.pads.value[4].clone();
    const thumb=a.hand.material.uniforms.pads.value[14].clone();
    thumb.x*=a.hand.scale.x;
    e.thumbClearance.push(thumb.applyQuaternion(a.hand.quaternion).add(w).applyQuaternion(shot.qBody));
    k.x*=a.hand.scale.x;
    cast(k.applyQuaternion(a.hand.quaternion).add(w),.043);
    const cover=(i,p,r)=>{
      p.applyMatrix4(camera.matrixWorldInverse);
      light.blockers.value[i+j].set(p.x,p.y,p.z,r);
    };
    cover(0,w.clone().lerp(b,.17),.062);
    cover(1,w.clone().lerp(b,.54),.072);
    cover(2,V(0,.068,0).applyQuaternion(a.hand.quaternion).add(w),.049);
  }
  left.watch.update(e,light);
  light.evaLamp.value=.87*(e.flash??0)+(e.lamp?.33:0);
  light.evaSlit.value=e.spill??0;
  visibleSuit(shot,arms,camera,collar);
  return 1.8;
}
