import {Vector3,Quaternion,Matrix4} from 'three';
import {metricAt} from './kerrOrbit.js';
const V=(...x)=>new Vector3(...x), Q=()=>new Quaternion();
const smooth=(a,b,t)=>{t=Math.max(0,Math.min(1,(t-a)/(b-a)));return t*t*(3-2*t)};
function initialFrame(o){
 const e=o.sample(0),g=metricAt(e.x,e.theta,e.spin),axes=[e.e1,e.e2,e.e3];
 const f=V(...axes.map(a=>-a[0]*g[0]-a[1]-a[3]*g[3])).normalize();
 const r=V(...axes.map(a=>a[1])).normalize();
 const y=r.clone().addScaledVector(f,-r.dot(f));
 if(y.lengthSq()<1e-10||o.config?.L<.05)y.copy(V(...axes.map(a=>-a[2]))).projectOnPlane(f);
 const right=f.clone().cross(y).normalize(),up=right.clone().cross(f);
 return Q().setFromRotationMatrix(new Matrix4().makeBasis(right,up,f.negate()));
}
const first=new WeakMap();
// A gyro-stable view can be sampled at any proper time, in either direction.
// The reference vector is the velocity relative to a static observer at
// launch, expressed in the parallel transported spatial triad.
export function flightView(path,t,e,mode){
 if(!first.has(path))first.set(path,initialFrame(path));
 const ref=first.get(path).clone();
 if(mode.guide==='gyro')return ref;
 const stop=path.tH!=null?path.tH-(mode.spin?18:12):Infinity;
 if(t>stop-10){
   // Smoothly brake the head turn, then carry the sight line freely
   // as the orbit crosses the horizon. No reference to a static tetrad at H.
   const u=Math.min(1,(t-stop+10)/20);
   e=path.sample(stop-10+20*(u-u*u*u+.5*u*u*u*u));
 }
 const axes=[e.e1,e.e2,e.e3],g=metricAt(e.x,e.theta,e.spin);
 const f=V(...axes.map(a=>-a[0]*g[0]-a[1]-a[3]*g[3])).normalize();
 const r=V(...axes.map(a=>a[1])).normalize();
 const up=r.clone().projectOnPlane(f);
 if(up.lengthSq()<1e-10||mode.orbit.L<.05){
   // The projected radial normal degenerates on a straight plunge.
   // Make one deliberate turn towards transverse light before crossing.
   return ref.multiply(Q().setFromAxisAngle(V(0,1,0),1.49*smooth(-115,4,t-(path.tH??path.tEnd+185))));
 }
 const right=f.clone().cross(up).normalize();
 const along=Q().setFromRotationMatrix(new Matrix4().makeBasis(right,right.clone().cross(f),f.negate()));
 const final=Number.isFinite(stop)?smooth(stop-34,stop+4,t):0;
 along.multiply(Q().setFromAxisAngle(V(1,0,0),final*.25));
 return along;
}
// Diffuse moments of the actual geodesic transfer, interpolated in proper
// time. The reflected environment stays in the carried frame on head turns.
const probes=Array.from({length:2048},(_,i)=>{
 const y=(i+.5)*2/2048-1,s=Math.sqrt(1-y*y);
 return [s*Math.sin(i*2.39996323),y,s*Math.cos(i*2.39996323)];
});
const cache=new WeakMap();
export function diskLighting(lens,path,mode,replay,t){
 let map=cache.get(path);
 if(!map){map=new Map();cache.set(path,map)}
 const dt=t>(path.tH??path.tCut)-20?.5:t>(path.tH??path.tCut)-180?2:6;
 function moment(k){
   if(map.has(k))return map.get(k);
   const hits=lens.probe({modeId:mode.modeId,time:k,replay,directions:probes});
   const hot=V(),ice=V(),shadow=V();let flux=0,shift=0;
   for(let i=0;i<hits.length;i++){
     const b=hits[i],n=V(...probes[i]);
     if(b.status==='noSky')shadow.add(n);
     const h=b.hits[0];
     if(!h)continue;
     const f=Math.min(8,h.g**3*(7/h.x)**2.05)*smooth(6.2,7.5,h.x)*(1-smooth(17,40,h.x));
     hot.addScaledVector(n,f);ice.addScaledVector(n,f*h.g**3);flux+=f;shift+=f*h.g;
   }
   if(flux===0){hot.set(0,1,0);ice.set(1,0,0)}
   const entry={hot:hot.normalize(),ice:ice.normalize(),shadow:shadow.normalize(),gain:flux/2048,g:shift/(flux||1)};
   if(map.size>300)map.delete(map.keys().next().value);
   map.set(k,entry);return entry;
 }
 const t0=Math.floor(Math.max(t,0)/dt)*dt,t1=Math.min(mode.tCut,t0+dt);
 const a=moment(t0),b=moment(t1),w=Math.max(0,(t-t0)/(t1-t0||1));
 const dir=k=>a[k].clone().lerp(b[k],w).normalize();
 return {hot:dir('hot'),ice:dir('ice'),shadow:dir('shadow'),gain:a.gain+w*(b.gain-a.gain),g:a.g+w*(b.g-a.g)};
}
export function suitLight(l,q,exposure){
 const eye=q.clone().invert(),hot=l.hot.clone().applyQuaternion(eye),ice=l.ice.clone().applyQuaternion(eye);
 return {hot,ice,bounce:hot.clone().add(ice).negate().normalize(),flux:(.13+1.4*Math.pow(l.gain,.36))*Math.sqrt(.63/exposure),
 blueShift:Math.max(0,Math.min(.83,(l.g-1.)*.34))};
}
