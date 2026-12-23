import {Quaternion,Vector3,Matrix4,Matrix3,Euler} from 'three';
import {pathFor,axes} from './kerrLens.js';
import {resolve,flight} from './modes.js';
import {flightView,diskLighting,suitLight} from './labCamera.js';
import {kerrObserver} from './kerrBody.js';
import {illumination} from './kerrLight.js';
const deg=Math.PI/180,V=(...args)=>new Vector3(...args),Q=()=>new Quaternion();
const aim=(yaw,pitch,roll=0)=>Q().setFromEuler(new Euler(pitch,-yaw,-roll,'YXZ'));
const up=V(0,1,0),forward=V(0,0,-1);
const mapCache=new WeakMap();
const clamp=(a,x,b)=>Math.min(b,Math.max(a,x));
export function directionQ(dir){
 const d=V(...dir).normalize();
 return aim(Math.atan2(d.x,-d.z),Math.asin(d.y));
}
// H-relative knots, in the transported rest space. A slow turn on the
// first leg, a return to the three sources on the escaping side of the lens.
const shotCurve=[
 [-5262,2,1,-8],[-4120,-2,2,-6],[-3430,3,0,0],[-2710,0,2,3],
 [-2430,1,1,2],[-2350,18,9,2],[-2310,20,9,1],[-2210,0,1,0],[-1700,-4,-2,-4],
 [-1180,-1,2,-8],[-792,-1.2,1,-6],[-649,-4,.3,-5],[-432,-3,1,0],[-280,-5,2,-2],
 [-157,-8,.4,-5],[-110,-7,2,-4],[-82,-5,3,0],[-60,-3,4,3],[-38,6,4,7],[-20,8,5,6],
 [-8,9,4,4],[0,11,5,3],[3,14,5,2],[9.57,31,3,-3],[14.5,34,0,-8]
];
function spline(t,ks){
 let i=0;while(i<ks.length-2&&ks[i+1][0]<t)i++;
 const a=ks[i],b=ks[i+1],l=ks[i-1]||a,r=ks[i+2]||b;
 const h=b[0]-a[0],u=clamp(0,(t-a[0])/h,1);
 const slope=(x,y)=>x*y<=0?0:2*x*y/(x+y);
 return [1,2,3].map(j=>{
   const d=b[j]-a[j];
   const p=h*slope((a[j]-l[j])/(a[0]-l[0]||1),d/h);
   const q=h*slope(d/h,(r[j]-b[j])/(r[0]-b[0]||1));
   return deg*(a[j]+u*u*(3-2*u)*d+u*(1-u)*((1-u)*p-u*q));
 });
}
function quaternion(v){
 if(!Array.isArray(v)||v.length!==4||!v.every(Number.isFinite)||Math.hypot(...v)<1e-10)throw Error('Expected a finite xyzw quaternion');
 return Q().fromArray(v).normalize();
}
export function pose(T,look,defaultQ){
 if(!look)return defaultQ;
 if(look.quaternion)return quaternion(look.quaternion);
 if(look.track){
   const p=look.track;
   if(!Array.isArray(p)||!p.length)throw Error('Expected at least one camera sample');
   let i=0,z=p.length-1;
   while(z>i+1){const k=(z+i)>>>1;if(p[k].time>T)z=k;else i=k;}
   const a=p[i],b=p[z];
   if(i===z)return quaternion(a.quaternion);
   return quaternion(a.quaternion).slerp(quaternion(b.quaternion),clamp(0,(T-a.time)/(b.time-a.time),1));
 }
 const {yaw=0,pitch=0}=look;
 if(!Number.isFinite(yaw+pitch))throw Error('Expected finite look angles');
 return defaultQ.clone().multiply(aim(yaw,pitch));
}
function director(o,tau,reduced){
 const [yaw,pitch,bank]=spline(tau,shotCurve);
 const q=aim(yaw*(reduced?.55:1),pitch*(reduced?.6:1),reduced?0:bank);
 if(o)q.multiply(aim(o.yaw,o.pitch,o.bank));
 return q;
}
export function kerrShot(time,mode,look,options={}){
 const path=mode.lab?flight(mode.orbit):options.observerPath??pathFor(options.spin),last=mode.lab?path.tEnd:path.tCut;
 const t=options.x!=null?path.atX(options.x):clamp(0,time+(!mode.lab&&mode.startRs===10?path.offset:0),last);
 const tau=t-(path.tH??last+180),event=path.sample(t),cut=path.tH!=null&&(t>=last||time>=mode.tCut);
 const astro=mode.view==='astronaut',reduce=options.reduceMotion;
 const o=astro?kerrObserver(t,tau,reduce):null;
 const guide=mode.lab&&mode.orbit.preset!=='original'?flightView(path,t,event,mode):director(o,tau,reduce);
 if(mode.lab&&o&&mode.orbit.preset!=='original')guide.multiply(aim(o.yaw,o.pitch,o.bank));
 const qHead=pose(time,look,guide);
 let qBody=qHead;
 if(o){
   const orig=aim(o.yaw,o.pitch,o.bank);
   // The first part of a turn is taken by the neck. Shoulders take up
   // increasing swing and twist. Release the neck smoothly at the antipode.
   if(look&&guide.angleTo(qHead)>1.e-7){
     const delta=guide.clone().invert().multiply(qHead);
     const angle=2*Math.acos(Math.min(1,Math.abs(delta.w)));
     const limit=1.17;
     let w=angle>limit?limit/angle:1;
     w*=1-Math.pow(clamp(0,(angle-1.36)/(Math.PI-1.36),1),2);
     orig.multiply(Q().slerp(delta,w));
   }
   qBody=qHead.clone().multiply(orig.invert());
 }
 const exposure=options.exposure??.63, vf=Math.tan(.5*deg*(options.fov??mode.vFovDeg));
 return {...mode,...event,t,tau,vf,r:event.x,proper:true,event,qHead,qBody,observer:o,cut,
   basis:axes(qHead),light:cut?0:1,exposure,pull:V(),probe:o&&options.lens?(mode.lab?suitLight(diskLighting(options.lens,path,mode,options.replay,t),qHead,exposure):illumination(t,qHead,exposure)):null,tile:options.tile};
}
export function camera(p){return kerrShot(p.time??0,resolve(p),p.initialLook??null,p).qHead.toArray()}
// Fixed sky around a common image found by the vacuum ray survey.
const anchor=V(.373845994,.08747150,-.923356771).normalize();
const across=anchor.clone().cross(up).normalize(),above=across.clone().cross(anchor);
export const anchors=[anchor,anchor.clone().addScaledVector(across,.043).addScaledVector(above,.027).normalize(),
 anchor.clone().addScaledVector(across,.068).addScaledVector(above,-.021).normalize()];
function basis(n,v){
 const y=v.clone().addScaledVector(n,-n.dot(v)).normalize();
 return new Matrix3().setFromMatrix4(new Matrix4().makeBasis(y.clone().cross(n),y,n));
}
const pole=V(-.8,1,.49).normalize(),milky=V(-.89,-.21,-1).normalize();
milky.addScaledVector(pole,-pole.dot(milky)).normalize();
export const starBasis=basis(milky,pole).multiply(basis(anchor,across.clone().addScaledVector(above,.43)).transpose());
export function seekStars(lens,mode,time,prev,replay){
 const N=3072, event={modeId:mode.modeId,time,replay};
 const dirs=Array.from({length:N},(_,i)=>{
   const y=(i+.5)*2/N-1,s=Math.sqrt(1-y*y);
   return [Math.sin(i*2.39996323)*s,y,Math.cos(i*2.39996323)*s];
 });
 const old=prev?forward.clone().applyQuaternion(quaternion(prev)):null;
 const center=anchors[0];
 let best=null,score=-Infinity;
 function sample(points,wholeSphere=false){
   let oldMap=mapCache.get(lens);
   if(!oldMap||oldMap.time!==time||oldMap.id!==mode.modeId||oldMap.replay!==replay){
     oldMap={time,id:mode.modeId,replay};mapCache.set(lens,oldMap);
   }
   const hits=wholeSphere&&oldMap.rays?oldMap.rays:lens.probe({...event,directions:points});
   if(wholeSphere)oldMap.rays=hits;
   if(mode.story&&wholeSphere){
     // Center the brightest extended, transmitted star field instead of a
     // single redshifted image of the reference triple. No sky rotation.
     const a=[],weights=[];
     for(let i=0;i<points.length;i++){
       const b=hits[i];
       if(b.status!=='sky'||!(b.g>.04)||b.transmission<.004)continue;
       const n=V(...points[i]),p=V(...b.direction).applyMatrix3(starBasis);
       const gal=.29+.53*Math.exp(-14*p.dot(pole)**2)+.31*Math.max(0,p.dot(milky));
       a.push(n);
       weights.push(gal*b.transmission*Math.min(3.75,b.g)**1.58);
     }
     for(let i=0;i<a.length;i+=2){
       const n=a[i];let sum=0;
       for(let j=0;j<a.length;j++){
         const w=n.dot(a[j])-.82;
         if(w>0)sum+=weights[j]*w*w;
       }
       if(sum>score){best=n;score=sum}
     }
     return;
   }
   for(let i=0;i<points.length;i++){
     const b=hits[i];if(b.status!=='sky')continue;
     const n=V(...points[i]),err=V(...b.direction).distanceToSquared(center);
     const s=-err-.085*(1-b.transmission)+(wholeSphere?-.00003*b.steps+.00068*(old?n.dot(old):0):0);
     if(s>score){score=s;best=n;}
   }
 }
 sample(dirs,true);
 if(!best||score<-.18)return null;
 if(mode.story)return directionQ(best.toArray()).toArray();
 for(const width of [.077,.021,.005,.0011,.00028]){
   const q=directionQ(best.toArray()),grid=[];
   for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++)grid.push(V(width*i/4,width*j/4,-1).normalize().applyQuaternion(q).toArray());
   sample(grid);
 }
 return directionQ(best.toArray()).toArray();
}
