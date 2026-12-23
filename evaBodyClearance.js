import {V,ramp,clamp} from './evaMotion.js';
import {footPlacement} from './evaBodyBoots.js';

// Rig the lower front guide on an inbound orbit with a planned return.
// This setting is available before the EVA. Subsequent burns cannot
// retroactively change the harness or the visible turns of the lead.
function frontGuide(s,p){
 if(!s.returnGuide)return 0;
 const r=Math.max(.01,p.length());
 return ramp(14,23,s.d)*ramp(.22,.786,-p.y/r)*ramp(.22,.045,p.z/r);
}

// A freely turning cable outlet rides the circumferential harness track.
// It follows the lead in torso space, independent of the helmet rotation.
export function outlet(s,body,tip){
 const time=s.d;
 const gate=ramp(1.24,5.78,time);
 const local=tip.clone().applyQuaternion(body.clone().invert());
 // A nearly vertical lead has an ill-conditioned azimuth. Use the
 // forward offset of the guide until there is a clear lateral pull.
 const rise=s.returnGuide ? .17*ramp(14,23,s.d)*ramp(1.05,1.45,local.y)
              *ramp(.69,.28,Math.hypot(local.x,local.z)) : 0;
 const angle=Math.atan2(local.x-.028,.031-local.z+rise)*gate;
 const angle0=.047*(1-gate)+.528*gate*ramp(-.27,-.77,angle)*ramp(-2.22,-1.6,angle)*ramp(-.066,.285,local.y);

 const descent=frontGuide(s,local);
 if(descent){
   const x0=Math.sin(angle+angle0),z0=-Math.cos(angle+angle0);
   const x1=local.x/Math.max(2.475,Math.hypot(local.x,local.z));
   const z1=-Math.sqrt(Math.max(0,1-x1*x1));
   const phase=Math.atan2(x0+(x1-x0)*descent,-z0-(z1-z0)*descent);
   return V(.239*Math.sin(phase),-.425-.077*gate,.021-.242*Math.cos(phase)).applyQuaternion(body);
 }
 const x=.239*Math.sin(angle+angle0),z=.021-.242*Math.cos(angle+angle0);
 return V(x,-.425-.077*gate,z).applyQuaternion(body);
}
function bodyObstacles(s,body){
 const volumes=[];
 const add=(p,r)=>volumes.push({p,r:r+.012});
 const fixed=(x,y,z,r)=>add(V(x,y,z).applyQuaternion(body),r);
 const line=(a,b,r,n)=>{for(let i=1;i<n;i++)add(a.clone().lerp(b,i/n),r)};
 add(V(),.279);
 fixed(0,-.301,-.004,.187);fixed(0,-.497,.027,.18);
 fixed(0,-.641,.063,.169);
 for(const sign of [-1,1]){
   const {hip,knee,ankle,foot,base}=footPlacement(s,body,sign);
   add(hip,.135);add(knee,.137);add(ankle,.114);
   line(hip,knee,.143,4);line(knee,ankle,.126,4);
   add(V(0,.071,-.101).applyQuaternion(base).add(foot),.132);
   fixed(.291*sign,-.268,.038,.112);
 }
 const arms=s.armShadow;
 if(arms)for(const i of [0,4]){
   const a=arms[i],b=arms[i+1],w=arms[i+2],k=arms[i+3];
   const elbow=b.p.clone().multiplyScalar(2).sub(w.p);
   const shoulder=V(i===0?-.315:.315,-.276,.038).applyQuaternion(body);
   add(w.p,.081);add(a.p,.082);add(k.p,.093);
   add(b.p,.106);add(elbow,i===0&&s.d>0?.137:.111);
   line(shoulder,elbow,.119,4);line(w.p,elbow,.103,5);
   if(!i)add(b.p.clone().lerp(w.p,.176),.132);
 }
 if(s.d>0&&s.thumbClearance)for(const tip of s.thumbClearance)add(tip,.045);
 return volumes;
}
const size=p=>{
 let d=0;
 for(let i=1;i<p.length;i++)d+=p[i].distanceTo(p[i-1]);
 return d;
};
export function clearancePath(s,body,p,limit){
 const legs=bodyObstacles(s,body);
 const n=p.length-1;
 const a=V(),b=V(),nudge=V();
 // A lead running down the hip must stay outside the arm. If it
 // enters the pocket between palm and knee, a sequence of local
 // distance projections cannot move it back through the glove.
 if(s.d>0&&s.armShadow){
   const right=V(1,0,0).applyQuaternion(body);
   const down=-p[n].dot(V(0,1,0).applyQuaternion(body));
   const fall=ramp(.97,1.29,down);
   if(fall)for(const j of [0,4]){
     const side=j?1:-1,palm=s.armShadow[j].p;
     const offset=side*palm.dot(right);
     const bias=fall*ramp(.135,.215,offset)*ramp(.11,.22,side*p[0].dot(right));
     if(!bias)continue;
     for(let i=1;i<n;i++){
       const v=p[i];
       const gap=Math.max(0,offset+.174-side*v.dot(right));
       v.addScaledVector(right,side*gap*bias*ramp(.461,.201,v.distanceTo(palm)));
     }
   }
 }
 // Continue the forward lead around the knees. Taper the correction
 // in a fixed number of links so the carrier end remains undisturbed.
 if(s.returnGuide&&s.d>14){
   const local=p[n].clone().applyQuaternion(body.clone().invert());
   const up=V(0,1,0).applyQuaternion(body);
   const back=V(0,0,1).applyQuaternion(body);
   const descent=frontGuide(s,local);
   if(descent)for(let i=1;i<n;i++){
     const v=p[i],y=-v.dot(up);
     const arc=ramp(.49,.66,y)*ramp(1.51,1.19,y);
     const w=descent*arc*ramp(n-1,n-12,i);
     v.addScaledVector(back,w*Math.min(0,-.422-v.dot(back)));
   }
 }
 const inReach=[];
 const loose=.065;
 for(const v of legs){
   let found=false;
   for(const q of p)if(v.p.distanceToSquared(q)<(v.r+loose)**2){found=true;break}
   if(found)inReach.push(v);
 }
 const across=s.d> -8.2&&s.d<.07;
 const railMid=across?s.world(V(.1,-.327-.021*s.mech.damage,.331+.006*s.mech.damage)):null;
 const bar=across?V(1,0,0).applyQuaternion(s.hull):null;
 // Alternating projection on padded obstacle shells and an elastic cable.
 // The provisional curve is stateless: rewinding or sub-sampling a frame
 // uses exactly the same initial conditions and constraint ordering.
 let hits=0;
 for(let k=0;k<14;k++){
   for(let i=1;i<n;i++){
     const v=p[i];
     if(k>0)v.lerp(a.addVectors(p[i-1],p[i+1]).multiplyScalar(.5),.49);
     if(across){
       a.subVectors(v,railMid);
       a.addScaledVector(bar,-a.dot(bar));
       const len=a.length();
       if(len<.039){v.addScaledVector(a,(.039-len)/Math.max(1e-8,len));hits++}
     }
     for(let j=0;j<inReach.length;j++){
       const {p:centre,r}=inReach[j],d=a.subVectors(v,centre).lengthSq();
       if(d>=r*r)continue;
       v.addScaledVector(a,r/Math.max(.000001,Math.sqrt(d))-1);
       hits++;
     }
   }
   if(!hits)break;
 }
 // A sparse polyline can have both endpoints clear and still cut across
 // a cuff. Check each finite segment, not only the 41 solver nodes.
 if(hits)for(let k=0;k<12;k++){
   let changed=false;
   for(let i=0;i<n;i++){
     const u=p[i],v=p[i+1];
     for(const {p:centre,r} of inReach){
       a.subVectors(v,u);
       const d=b.subVectors(centre,u),s=clamp(d.dot(a)/Math.max(a.lengthSq(),1e-12));
       const delta=nudge.copy(a).multiplyScalar(s).sub(d);
       const d2=delta.lengthSq();
       if(d2>=r*r-1e-8)continue;
       const left=i===0?0:1-s,right=i===n-1?0:s;
       const q=Math.max(.125,left*left+right*right);
       delta.multiplyScalar(Math.min(60,(r/Math.max(.000001,Math.sqrt(d2))-1)/q));
       u.addScaledVector(delta,left);v.addScaledVector(delta,right);
       changed=true;
     }
   }
   if(!changed)break;
 }
 return {length:size(p),hits};
}
