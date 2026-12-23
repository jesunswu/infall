// Local coordinates are metres in the transported rest space at release.
// The deck and guide rail use the same coordinates before rigid-body transforms.
import {Vector3,Quaternion,Euler,Matrix4} from 'three';
import {damageTime,reliefDelay,returnPressure} from './evaClock.js';
import {relativeV,suitMass} from './evaOrbit.js';
import {failurePorts,rotation,stroke,discharge,travel} from './evaFeed.js';
export {rotation};
export const V=(x=0,y=0,z=0)=>new Vector3(x,y,z), Q=()=>new Quaternion();
export const rad=Math.PI/180,clamp=(v,m=0,M=1)=>Math.max(m,Math.min(M,v));
export function ramp(l,h,t){let u=clamp((t-l)/(h-l));return u*u*(3-2*u)}
export const windowAt=(a,b,c,d,t)=>ramp(a,b,t)*ramp(d,c,t);
export const aim=(yaw=0,pitch=0,bank=0)=>Q().setFromEuler(new Euler(pitch*rad,-yaw*rad,bank*rad,'YXZ'));
export const add=(p,q,t=1)=>p.clone().addScaledVector(q,t);
export const dock=V(8,0,3.42),bay=V(-4.60,0,.78);
export const panel=V(bay.x,-.103,.206),A=V(.156,-.16,.242);
export const portal=V(8,-.18,1.84),lampPort=V(7.67,.33,1.85);
const P=[dock,V(8,0,.78),V(3.35,0,.78),V(-2.23,.04,.78),bay,V(-2.4,.04,.78),V(0,0,.78)];
const angles=[0,-66,-61,-11,0,12,8];
const lerp=(a,b,t)=>a+(b-a)*t;
export const edgeTime=(inputs,key,i=0)=>inputs.filter(q=>q.action===key)[i]?.time??1e9;
const frameCache=new Map();
const advance=1/120, count=7*120;
const qBreak=rotation(0);
export const releaseOffset=V(-.17,-.33,.015);
// Slack lanyard and energy absorber. In the rotating deck frame the loose astronaut
// has the transverse velocity of the rail. A reel pulls in only after load has risen.
// The grab is a damped second attachment. At failure these constraints go away.
function localFlight(grab,blast){
 const key=(blast?'blast:':'classic:')+(Number.isFinite(grab)?grab:'free');
 if(frameCache.has(key))return frameCache.get(key);
 const p=P[6].clone(),v=V(-.24,.085,1.04),m=suitMass,dt=advance,frames=[];
 let fatigue=0;
 for(let k=0;k<=count;k++){
   const time=k*dt-7;
   const g=Number.isFinite(grab)?ramp(grab,grab+.19,time):0;
   const attach=p.clone().add(releaseOffset),dir=attach.sub(A),d=dir.length();dir.normalize();
   const pull=ramp(-5.4,-4.5,time);
   const free=1.88-pull*1.163;
   const passive=pull*(1-g)*(1-ramp(-3,-2,time));
   const load=Math.max(0,4500*Math.max(0,d-free)+430*Math.max(0,v.dot(dir))*ramp(free-.05,free,d)+passive*39);
   
   const center=V(0,0,.78);
   const a=V(.043,-.025,.098);
   a.addScaledVector(dir,-load/m);
   const recoil=windowAt(-2.7,-1.8,-.4,0,time);
   a.x-=recoil*(g?.42:.81);
   a.z+=.46*recoil;
   const grip=add(center,p,-1).multiplyScalar(16).addScaledVector(v,-6.4).multiplyScalar(g);
   if(grip.length()>7)grip.setLength(7);
   a.add(grip);
   // The failed gimbal loads a cantilever. Relative damage accumulation
   // deliberately uses a cubic load law rather than a time-linear animation.
   const shear=2400*ramp(-7,-.32,time)+load+.61*grip.length()*m;
   fatigue+=dt*(shear/2400)**3;
   frames.push({p:p.clone(),v:v.clone(),d,load,grip:grip.length()*m,free,shear,fatigue});
   v.addScaledVector(a,dt);p.addScaledVector(v,dt);
   // Padded impact with the standoff bumper and rail face
   if(p.z<.697){p.z=.697;if(v.z<0)v.z*=-.16}
   if(p.y<-.68){p.y=-.68;v.y=Math.abs(v.y)*.25}
 }
 // After the petals open, the harness takes up the remaining lateral
 // drift. Superpose the transmitted gas impulse on the constrained motion.
 const last=frames[count],arm=last.p.clone().sub(P[6]);
 const w=arm.clone().applyQuaternion(qBreak).sub(arm.clone().applyQuaternion(rotation(-.0001))).multiplyScalar(1e4);
 const push=V(...relativeV(Number.isFinite(grab),blast)).sub(w).applyQuaternion(qBreak.clone().invert()).sub(last.v);
 for(let k=0;k<=count;k++){
    const q=frames[k],h=blast?stroke:.24,u=clamp(1+(k*dt-7)/h);
    const velocity=blast?discharge(u):u*u*(3-2*u);
    q.p.addScaledVector(push,h*(blast?travel(u):u*u*u*(1-.5*u)));
    q.v.addScaledVector(push,velocity);
    q.d=q.p.clone().add(releaseOffset).distanceTo(A);
    q.load+=Math.max(0,q.d-q.free)*900*u;
    q.impulse=m*push.length()*velocity;
    q.damage=q.fatigue/last.fatigue;
 }
 if(frameCache.size>12)frameCache.clear();
 frameCache.set(key,frames);return frames;
}
export function pendulum(d,grab,blast=false){
 const frames=localFlight(grab,blast),x=clamp((d+7)*120,0,count),i=Math.floor(x),p=frames[i],q=frames[Math.min(count,i+1)];
 return {eye:p.p.clone().lerp(q.p,x-i),vel:p.v.clone().lerp(q.v,x-i),stretch:p.d,tension:lerp(p.load,q.load,x-i),damage:lerp(p.damage,q.damage,x-i),shear:p.shear,impulse:lerp(p.impulse,q.impulse,x-i),grip:p.grip,payout:p.free};
}
export function localState(t,run){
 const inputs=run.inputs,at=(k,i)=>edgeTime(inputs,k,i),ev=run.sample(t),S=ev.sep,d=damageTime(t,S,ev.blast);
 const age=t-ev.ignition;
 const pulse=(a,duration)=>a<=0?0:ramp(0,.013,a)*Math.exp(-a/duration);
 const relief=t-(ev.ignition+reliefDelay),second=relief>=-.12;
 const pressure=ev.blast&&ev.complete?returnPressure(age):0;
 const blastFlash=ev.blast&&ev.complete?(second?
    .063*windowAt(-.12,0,.001,.04,relief)+1.22*pulse(relief,.15):
    .045*windowAt(-.29,0,.001,.04,age)+pulse(age,.165)+.38*pulse(age-.19,.14)+
    .64*pulse(age-.52,.16)+.32*pulse(age-1.48,.13)):0;
 const {origin:blastOrigin,axis:blastAxis}=failurePorts[Number(second)];
 const grab=at('grab')<1e8?damageTime(at('grab'),S,ev.blast):Infinity;
 const vent=t-at('vent'),walk=[at('rail',0),at('rail',1),at('rail',2),at('rail',3),at('return',0),at('return',1)];
 let eye=dock.clone(),yaw=0,tilt=-8,bank=0,move=0;
 let stage=0;
 for(let i=0;i<6;i++){
   const age=t-walk[i],f=ramp(.36,3.46,age);
   if(age<0)break;
   eye=P[i].clone().lerp(P[i+1],f);
   eye.y-=.06*Math.sin(f*Math.PI);
   eye.z+=.075*Math.sin(f*Math.PI);
   yaw=lerp(angles[i],angles[i+1],ramp(.3,3.4,age));
   tilt=lerp([0,-2,-7,2,-8,-7][i],[-2,-7,2,-8,-7,-7][i],f);
   if(i===2)tilt=lerp(-7,2,ramp(0,2.4,age));
   bank=[-3,-4,-7,3,2,-3][i]*Math.sin(f*Math.PI);
   move=f;stage=i+1;
 }
 if(stage===0){
  const scan=ev.blast?1-ramp(3.56,6.27,t):0;
  yaw=8-14*ramp(10.7,13,t)+6*ramp(19,21,t)+52*scan;
  const travel=ramp(.21,5.14,vent);yaw*=1-travel;
  tilt=-15+15*ramp(10.9,13.2,t)+8*windowAt(16.7,17.8,19.7,21,t)-3*windowAt(21.1,21.6,22.4,23.7,t);
  tilt=(tilt+17*scan)*(1-travel);bank=-3*ramp(12,6,t)*(1-travel);
 }


 if(stage===4){
   tilt-=52*windowAt(-.02,.85,1.63,2.42,t-at('boot'));
   yaw+=6*windowAt(.3,1.1,2.35,3.5,t-at('power'));
 }
 let roll=0;
 const mech=pendulum(Math.min(0,d),grab,ev.blast);
 if(ev.blast&&ev.complete)eye.addScaledVector(failurePorts[0].axis,.029*windowAt(.046,.21,.35,1.45,age));
 if(d>=-7)eye.copy(mech.eye);
 const pivot=V(0,0,.78),quake=windowAt(-13.75,-12.5,-9.5,-6.7,d);
 const angle=33*(1-ramp(2,28,d))+19*ramp(-13,-2,d)+8*ramp(-5,4,d)+16*ramp(1,16,d)-18*ramp(18,49,d);
 const hull=rotation(d);
 const anch=V(eye.x+.15,-.16,eye.z-.51);
 if(stage>0){
   anch.z=lerp(dock.z-.51,.242,ramp(0,3.46,t-walk[0]));
   anch.y-=.29*windowAt(.45,2.9,1,0,t-walk[0]);
   anch.x=eye.x+.15+.07*ramp(0,1,t-walk[0]);
 }
 if(stage===6)anch.lerp(A,ramp(2.2,3.5,t-walk[5]));
 if(d>=-7)anch.copy(A);
 const ship=run.path.ship(t);
 const q0=qBreak;
 const root=eye.clone().sub(pivot).applyQuaternion(d<=0?hull:q0).negate().sub(pivot.clone().applyQuaternion(hull));
 if(d>=0)root.add(V().fromArray(ship.pos));
 const plate=anch.clone().applyQuaternion(hull).add(root);
 const plateQ=hull.clone(),tension=d<0?mech.tension:0;
 const world=p=>p.clone().applyQuaternion(hull).add(root);
 const port=world(portal),distance=port.length();
 const suitRadio=run.inputs.find(q=>q.action==='stabilize')?.time??Infinity;
 const elapsed=Math.max(0,t-suitRadio);
 const stableTime=Number.isFinite(suitRadio)?Math.min(d,suitRadio-S)+2*(1-Math.exp(-elapsed*.5)):d;
 const settle=clamp(stableTime,0,1e5);
 if(d>-13.75){
   const swing=windowAt(-7,-5.3,-3.8,-1,d);
   const brace=Number.isFinite(grab)?ramp(grab,grab+.5,d):0;
   tilt=-7+6*quake+8*swing-4*brace;
   yaw=8+9*ramp(-12,-7,d)+18*swing;
   roll=(16-11*brace)*ramp(-6,-1,d)+12*swing;
   bank=roll;
 }
 // Follow the hands to the last hold, then lift the eyes to the leak.
 if(ev.blast&&stage===6){
   const lift=ramp(-1.31,-.32,age);
   const reach=ramp(.58,2.38,t-walk[5])*(1-lift);
   tilt-=17.4*reach;
   yaw-=3.2*reach;
   tilt=lerp(tilt,-3, lift*(1-ramp(.12,1.1,age)));
   yaw=lerp(yaw,20, lift*(1-ramp(.12,1.1,age)));
 }
 // A vented jet throws the helmet back against its collar. The second
 // reaction is the last load on the harness, just before the free impulse.
 if(ev.blast&&age>=0){
   const recoil=windowAt(.044,.185,.193,.82,age);
   const flinch=windowAt(.5,.62,.67,1.44,age);
   const tear=windowAt(-.125,.043,.07,.71,t-S);
   tilt+=6.8*recoil-5.2*flinch+8*tear;
   yaw-=8.2*recoil-3.1*flinch+7.5*tear;
   bank+=7*recoil-4*flinch-11*tear;
 }
 return {...ev,reliefAge:relief,returnPressure:pressure,blastOrigin,blastAxis,blastFlash,mech,qBreak,returnGuide:run.path.plannedTurn!=null,offset:mech.eye.clone().sub(pivot).applyQuaternion(qBreak).negate(),time:t,tau:t-(run.path.tH??run.path.tCut+180),sep:S,inputs,events:run.events,at,d,eye,world,root,hull,plate,plateQ,ship,
  move,stage,vent,yaw,tilt,bank,angle,grabTime:grab,quake,settle,port,stableTime,elapsed,
  distance,closing:ship.closing??0,dv:ship.dv??2.4,tension,stretch:mech.stretch,payout:mech.payout,
  door:ramp(1.36,5.12,vent),release:ramp(-7,-6.43,d),
  room:1-ramp(.15,3.3,t-walk[0]),power:ramp(1.21,1.37,t-at('power')),
  hook:ramp(.43,1.0,t-at('hook')),gate:windowAt(.2,.53,.74,1.17,t-at('check')),
  cover:ramp(.52,1.85,t-at('open')),pull:ramp(.76,1.83,t-at('pull')),
  lock:ramp(.54,1.88,t-at('lock')),align:ramp(.26,1.82,t-at('align')),insert:ramp(.64,1.79,t-at('insert')),
  boot:ramp(.69,1.15,t-at('boot'))*(1-ramp(0,.51,t-walk[4])),
  smoke:windowAt(-10,-9,-6.2,-3.4,d),fault:ramp(-12,-7,d)};
}
