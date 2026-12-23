import {BufferGeometry,Float32BufferAttribute,Mesh,Vector3,Quaternion,DynamicDrawUsage,Matrix4} from 'three';
import {mark,barcode,stencil,rule,eye,rz} from './evaFoundry.js';
import {Kit,group,seeded} from './evaKit.js';
import {outlet,clearancePath} from './evaBodyClearance.js';
import {V,Q,aim,rad,clamp,ramp,windowAt} from './evaMotion.js';
const PI=Math.PI;
const a=V(0,1,0),b=V(0,0,1),h=V(1,0,0);
// The snap is carried in the XY plane. The loaded leg of the shackle
// points out of the plate along +Z, through the throat of the snap.
const stud=V(.010,-.017,.065);
function clipPose({hook:u,gate:test}){
 const approach=ramp(0,.374,u),seat=ramp(.686,.976,u),feed=ramp(.31,.725,u);
 const swing=.171*(1-approach)-.157*seat;
 // Feed the open throat across the leg, then pull back against the crown.
 // The test depresses the sprung slide only 3 mm inside its 4 mm socket.
 const slide=-.032*(1-ramp(.696,.944,u))-.003*test;
 const latch=V(-.082*(1-feed),-.078*(1-approach)-.0188*seat,-.0328*(1-ramp(0,.28,u)))
    .applyAxisAngle(b,swing).add(stud);
 return {latch,swing,slide};
}
export function gateContact(s){
 const {latch,swing,slide}=clipPose(s);
 return V(.043,-.01+slide,.01185).applyAxisAngle(b,swing).add(latch)
   .applyQuaternion(s.plateQ).add(s.plate);
}
// Flexible braided tether. A preloaded reel feeds a constant-length arc,
// relaxed spans are reconstructed from the hinge positions at any shutter time.
// Shortest collision-free lead consists of two tangents and the intervening
// great-circle arc. Include the rope radius and discretization allowance.
function clearance(from,to){
 const a=from.length(),b=to.length(),r=.25;
 const theta=Math.acos(clamp(from.dot(to)/(a*b),-1,1));
 const t0=Math.acos(r/a),t1=Math.acos(r/b);
 return theta>t0+t1?Math.sqrt(a*a-r*r)+Math.sqrt(b*b-r*r)+r*(theta-t0-t1):from.distanceTo(to);
}
export function ropeSpline(from,to,length,t,load){
 const N=40,axis=to.clone().sub(from),d=axis.length();axis.normalize();
 const down=V(-.37+.13*Math.sin(t*.71),-1,.1+.13*Math.cos(t*.46));
 down.addScaledVector(axis,-down.dot(axis)).normalize();
 const foot=from.clone().addScaledVector(axis,clamp(-axis.dot(from),0,d));
 const hit=foot.length();
 if(hit<.265){
   // Keep the loaded span on the outer side of the helmet. Increase the
   // radius of the tangent path until it uses the available free length.
   const R=.25,a=from.length(),b=to.length();
   const u=from.clone().normalize(),v=to.clone().normalize(),theta=Math.acos(clamp(u.dot(v),-1,1));
   const normal=u.clone().cross(v);
   if(normal.lengthSq()<1e-14)normal.crossVectors(u,down);
   normal.normalize();
   let low=Math.max(R,hit),high=Math.min(a,b)-1e-7;
   const target=Math.max(clearance(from,to),length);
   for(let j=0;j<15;j++){
     const r=(low+high)/2;
     const s=Math.sqrt(a*a-r*r)+Math.sqrt(b*b-r*r)+r*(theta-Math.acos(r/a)-Math.acos(r/b));
     if(s>target)high=r;else low=r;
   }
   const r=(low+high)/2,t0=Math.acos(r/a),t1=theta-Math.acos(r/b);
   const p=u.clone().applyAxisAngle(normal,t0).multiplyScalar(r),q=u.clone().applyAxisAngle(normal,t1).multiplyScalar(r);
   const path=[];
   for(let j=0;j<=8;j++)path.push(from.clone().lerp(p,j/8));
   for(let j=1;j<=20;j++)path.push(u.clone().applyAxisAngle(normal,t0+(t1-t0)*j/20).multiplyScalar(r));
   for(let j=1;j<=12;j++)path.push(q.clone().lerp(to,j/12));
   // Near a grazing contact the long tangent can have surplus payout
   // even at the largest radius. Bow it out of the tangent plane.
   let used=0;
   for(let k=1;k<path.length;k++)used+=path[k].distanceTo(path[k-1]);
   if(used<target-.00001){
     const last=q.distanceTo(to),needed=target-used+last;
     let a=0,b=needed;
     for(let k=0;k<15;k++){
       const x=(a+b)/2;
       let total=0;
       for(let j=1;j<=12;j++)total+=Math.hypot(last/12,x*(Math.sin(PI*j/12)-Math.sin(PI*(j-1)/12)));
       if(total<needed)a=x;else b=x;
     }
     for(let j=1;j<12;j++)path[j+28].addScaledVector(normal,.5*(a+b)*Math.sin(PI*j/12));
   }
   return path;
 }
 const cross=axis.clone().cross(down),l=Math.max(d,length);
 if(hit<.41&&down.dot(foot)<0){
    const normal=foot.clone().addScaledVector(axis,-axis.dot(foot)).normalize();
    down.reflect(normal);
    cross.crossVectors(axis,down);
 }
 const path=Array.from({length:N+1},()=>V());
 let low=0,high=l*.56;
 for(let j=0;j<13;j++){
   const sag=(low+high)/2;
   let len=0;
   for(let k=0;k<path.length;k++){
    const u=k/N,p=path[k].copy(from).lerp(to,u),curl=Math.sin(PI*u)*sag;
    p.addScaledVector(down,curl).addScaledVector(cross,curl*(.23*Math.sin(6*u+t*.46)+.075*Math.cos(13*u-2*t)));
    if(p.length()<.235&&k>0&&k<N)p.setLength(.235);
    if(k)len+=p.distanceTo(path[k-1]);
   }
   if(len>l)high=sag;else low=sag;
 }
 return path;
}
function makeCable(scene,mat){
 const n=160,w=10;
 const g=new BufferGeometry(),P=[],B=[],D=[],uv=[],I=[];
 for(let i=0;i<=n;i++){
   for(let j=0;j<w;j++){
    P.push(0,0,0);B.push(0,0,0);uv.push(j/w,i/n);
    const amber=(i%24)<3,ink=((i+Math.floor(j*.5))%13)<2;
    D.push(...(amber?[.95,.38,.026,0]:ink?[.09,.086,.08,3]:[.73,.68,.515,3]));
    const k=i*w+j,m=i*w+(j+1)%w;
    if(i)I.push(k-w,m-w,k,k,m-w,m);
   }
 }
 const position=new Float32BufferAttribute(P,3),normal=new Float32BufferAttribute(B,3);
 for(const x of [position,normal])x.setUsage(DynamicDrawUsage);
 g.setAttribute('position',position);g.setAttribute('normal',normal);g.setAttribute('uv',new Float32BufferAttribute(uv,2));
 g.setAttribute('finish',new Float32BufferAttribute(D,4));g.setIndex(I);
 const mesh=new Mesh(g,mat);scene.add(mesh);mesh.frustumCulled=false;
 return (path,visible)=>{
   mesh.visible=visible;if(!visible)return;
   const dir=V(),side=V(0,0,1),across=V(),r=V(),p=V();
   for(let i=0;i<=n;i++){
     const f=i*.25,k=Math.floor(f),c=Math.min(40,k+1);
     p.copy(path[k]).lerp(path[c],f-k);
     dir.subVectors(path[c],path[Math.max(0,k-1)]).normalize();
     if(Math.abs(dir.dot(side))>.999)side.set(1,0,0);
     side.addScaledVector(dir,-dir.dot(side)).normalize();across.crossVectors(dir,side);
     const thick=.0066+(i>n-12||i<9?.0024:0);
     for(let j=0;j<w;j++){
       const theta=(j/w+.023*i)*2*PI;
       r.copy(side).multiplyScalar(Math.cos(theta)).addScaledVector(across,Math.sin(theta));
       normal.setXYZ(i*w+j,r.x,r.y,r.z);
       position.setXYZ(i*w+j,p.x+thick*r.x,p.y+thick*r.y,p.z+thick*r.z);
     }
   }
   position.needsUpdate=normal.needsUpdate=true;
 };
}
function marking(ctx,w,h){
 const ink='#1a252a';
 rule(ctx,0,0,w,h,'#edb24c');
 rule(ctx,0,0,.029*w,h,'#b84816');
 stencil(ctx,'EVA   /   PORT',w*.089,h*.107,h*.098,ink,'left',700,.512*w,4);
 barcode(ctx,w*.634,h*.046,w*.29,h*.121,ink);
 rule(ctx,.085*w,h*.201,.842*w,.012*h,ink);
 stencil(ctx,'A-17',w*.464,h*.5,h*.552,ink,'center',700,w*.791);
 rule(ctx,.091*w,h*.763,.818*w,.012*h,ink);
 stencil(ctx,'TETHER   POINT',w*.089,h*.892,h*.089,ink,'left',600,w*.543,3);
}
function keeper(plate,head,surf){
 // The two legs are retained behind the flange. Raised lands bracket
 // the bearing surface and keep the snap off the plate and outer bend.
 const x=stud.x,lo=stud.y,hi=.048;
 plate.panel([x,.015,.016],[.061,.108,.011],'blackMetal',.012,.003)
      .panel([x,.015,.023],[.056,.103,.01],'ti',.009,.002);
 for(const y of [hi,lo]){
   plate.disc(x,y,.030,.014,.004,'blackMetal',36)
        .ring([x,y,.032],.012,.0014,'inox',eye,32,8)
        .disc(x,y,.034,.010,.005,'steel',36);
   for(const d of [-.02,.02])plate.bolt(x+d,y,.0282,.004);
 }
 // Two straight pins joined by constant-radius bends. The curved tie
 // stays forward of the snap, which bears only on the lower straight.
 const bail=[[x,lo,.034],[x,lo,.059],[x,lo,.077]];
 for(let i=0;i<=10;i++){
   const t=i*PI/20;
   bail.push([x,lo+.014*(1-Math.cos(t)),.085+.014*Math.sin(t)]);
 }
 for(let i=0;i<=10;i++){
   const t=i*PI/20;
   bail.push([x,hi-.014*(1-Math.sin(t)),.085+.014*Math.cos(t)]);
 }
 bail.push([x,hi,.077],[x,hi,.059],[x,hi,.034]);
 plate.hose(bail,.0075,'inox',104,24);
 for(const z of [.052,.078])plate.disc(x,lo,z,.009,.003,'bronze',32);
 plate.line([x,.006,.099],[x,.032,.099],.0081,'ti',28);
 for(const y of [.008,.03])plate.line([x,y-.001,.099],[x,y+.001,.099],.0083,'blackMetal',28);
 // Isolated pressure control pod with a divider and its own backing.
 plate.panel([.094,.001,.014],[.078,.122,.009],'pale',.013,.003)
      .panel([.059,0,.024],[.007,.101,.018],'ti',.003,.003);
 plate.panel([.091,.044,.018],[.05,.026,.005],'graphiteBlue',.006,.001);
 mark(head,surf,[.091,.044,.0208],.047,.02,(c,w,h)=>{
   stencil(c,'VENT',w*.5,h*.49,h*.528,'#fff5df','center',700,w*.892,6);
 },'graphiteBlue');
 plate.panel([.092,-.043,.018],[.05,.022,.005],'carbon',.006,.001);
 for(let j=-2;j<=2;j++)plate.box([.092+j*.008,-.043,.021],[.003,.013,.002],'steel',0,rz(-24));
 plate.disc(.104,.006,.021,.03,.012,'blackMetal',44)
      .ring([.104,.006,.027],.028,.002,'inox')
      .disc(.104,.006,.029,.026,.008,'ti',32)
      .disc(.104,.006,.033,.022,.006,'rubber',32)
      .ring([.104,.006,.035],.02,.001,'satin',eye,32,5);
 for(let j=0;j<8;j++){
   const q=PI*(j+.5)/4;
   plate.disc(.104+.024*Math.cos(q),.006+.024*Math.sin(q),.033,.00115,.001,'ink',8);
 }
 // A single, flush warning inlay replaces the loose raised strips.
 // The open snap parks on a shallow magnetic seat on the lower lip of
 // the plate. Its crown is lifted clear before moving across the bail.
 plate.panel([-.06323,-.0748,.0167],[.031,.012,.012],'ti',.004,.0018,rz(9.8))
      .panel([-.06323,-.0748,.0235],[.023,.009,.0032],'blackMetal',.002,.0008,rz(9.8));
 plate.panel([-.061,-.049,.013],[.095,.029,.005],'ti',.007,.001);
 mark(head,surf,[-.061,-.049,.0158],.088,.021,(c,w,h)=>{
   rule(c,0,0,w,h,'#242d36');
   for(let i=-1;i<6;i++){
     c.save();c.translate(i*w*.2,0);c.rotate(.46);
     rule(c,0,-h,w*.09,h*3,'#efb446');c.restore();
   }
 },'ti');
}
// The free torsion of the carrier is opposed by the load at the keeper.
// All positions here are in the transported frame, independent of eye rotation.
export function tetherPose(s,body){
 if(s.d>=0)return {active:false,tension:0,L:0,path:[]};
 const position=s.plate.clone(),q=s.plateQ.clone();
 // The force on the harness is transmitted through the left yoke. The
 // *external* span begins at its centreline fairlead, outside the chest.
 const from=outlet(s,body,position);
 let lift=0;
 if(s.d<0){
   const stage=s.stage,exit=stage===0?0:stage===1?ramp(.608,.925,s.move):1;
   const lower=ramp(1.29,2.512,s.vent),clear=ramp(2.496,4.224,s.vent);
   const inspected=(s.cradle||0)*(1-clear);
   const pivot=V(8.15+.501*clear+.139*inspected,-.16-.383*lower,2.91-.015*clear-.087*inspected);
   if(stage)pivot.z=Math.max(.331,s.eye.z-.525);
   const guide=Math.max(-3.88,s.eye.x+.22);
   const curve=ramp(-3.45,-4,guide);
   const carriage=V(guide,-.545-.20*curve,.341);
   const spring=ramp(-9.64,-7.18,s.d);
   const mechs=s.d<-7?s.world(V(.156,-.16,.242)):position;
   const work=s.world(pivot.lerp(carriage,exit));
   // Pull the carrier clear of the rail first. Extend on the outer
   // face of the bar, then retract after the bracket swings above it.
   work.lerp(mechs,spring);
   const hot=windowAt(-9.93,-9.23,-7.59,-7.123,s.d);
   work.addScaledVector(V(0,0,1).applyQuaternion(s.hull),.228*hot);
   const settle=s.blast?1-ramp(-5.24,-3.42,s.d):1;
   work.addScaledVector(V(0,1,0).applyQuaternion(s.hull),.104*ramp(-8.45,-7.61,s.d)*settle);
   position.copy(work);
   lift=.379*lower*(1-spring);
 }
 const {latch,swing,slide}=clipPose(s);
 const tip=V(-.01,-.119,0).applyAxisAngle(b,swing).add(latch).applyQuaternion(q).add(position);
 from.copy(outlet(s,body,tip));
 const chord=clearance(from,tip),tension=s.tension;
 const slack=(.013+.19*windowAt(-7,-6.44,-5.87,-5.31,s.d)+.041*ramp(-5.6,-5.12,s.d))/(1+tension*.04);
 const path=ropeSpline(from,tip,chord+slack,s.time,tension);
 let L=clearancePath(s,body,path,Infinity).length;
 // A burst disk opens at S−180 ms. The interlock cuts the line before
 // the broken keeper is ejected laterally, clear of the visor.
 const tearAge=s.blast?s.reliefAge:s.d+.18;
 if(tearAge>0){
   const reel=ramp(0,.116,tearAge),n=path.length-1;
   for(let i=n;i>0;i--){
     const f=i*(1-reel),k=Math.floor(f);
     path[i].copy(path[k].clone().lerp(path[Math.min(k+1,n)],f-k));
   }
   L*=1-reel;
   const dt=Math.max(0,tearAge-.041),flight=dt*dt/(dt+.021);
   position.add(V(-15.1,3.35,.63).multiplyScalar(flight).applyQuaternion(s.hull));
   q.multiply(aim(-flight*500,flight*880,flight*600));
 }
 return {active:true,lift,position,q,from,tip,latch,swing,slide,tension,L,path};
}
export function belay(scene,ship,surf){
 const {mat,make}=surf,head=group(scene),plate=new Kit(),rnd=seeded(119);
 plate.panel([0,0,-.022],[.275,.181,.036],'blackMetal',.03,.009)
  .panel([0,0,.002],[.265,.175,.019],'pearl',.027,.006)
  .bezel([0,0,.011],[.251,.161,.004],'ti',.023,.001,.0026)
  .panel([-.072,.021,.015],[.097,.099,.011],'blackMetal',.015,.004)
  .panel([-.072,.021,.022],[.089,.089,.011],'hazard',.008,.002);
 for(const [x,y] of [[-.116,-.068],[.116,-.068],[.116,.067]])plate.bolt(x,y,.0125,.005);
 for(let x of [-.075,.075]){
   plate.panel([x,.004,-.062],[.048,.219,.06],'steel',.01,.005);
   plate.panel([x,.096,-.034],[.041,.03,.008],'ti',.006,.002);
   plate.bolt(x,.1,-.0298,.005);
   plate.box([x,.113,-.062],[.029,.003,.033],'blackMetal',.001);
   plate.box([x,-.099,-.032],[.036,.004,.005],'blackMetal',.001);
   plate.disc(x,-.075,-.101,.015,.042,'graphite',8);
   plate.disc(x,.078,-.101,.015,.042,'graphite',8);
 }
 keeper(plate,head,surf);
 const vent=new Kit();
 vent.disc(0,0,0,.018,.016,'oxide',40)
    .disc(0,0,.008,.016,.006,'red',40);
 vent.ring([0,0,.0109],.014,.00065,'oxide',eye,32,6);
 for(const sign of [-1,0,1])vent.panel([0,sign*.005,.0111],[.018,.0013,.0005],'bone',.0006,.0002,eye,2);
 const plunger=vent.mesh(head,mat);
 plate.mesh(head,mat);
 mark(head,surf,[-.072,.021,.0281],.083,.079,marking,'hazard');
 // Forged D-shaped load path with a cylindrical spring-return gate.
 // The ferrule terminates at the cable spline endpoint, without a
 // second ring welded across the hook's lower bow.
 const cage=group(head),body=new Kit(),gate=group(cage),spring=new Kit();
 const arc=[[.029,.017,0]];
 for(let i=0;i<=12;i++){
    const t=i*PI/24;arc.push([.015+.014*Math.cos(t),.0195+.014*Math.sin(t),0]);
 }
 arc.push([.005,.0335,0],[-.005,.0335,0],[-.015,.0335,0]);
 for(let i=1;i<=12;i++){
   const t=i*PI/24;
   arc.push([-.015-.016*Math.sin(t),.0175+.016*Math.cos(t),0]);
 }
 arc.push([-.031,.006,0],[-.031,-.012,0],[-.031,-.053,0],[-.031,-.065,0]);
 for(let i=1;i<=12;i++){
    const t=i*PI/24;arc.push([-.011-.02*Math.cos(t),-.065-.02*Math.sin(t),0]);
 }
 arc.push([.01,-.085,0]);
 for(let i=1;i<=12;i++){
    const t=i*PI/24;arc.push([.01+.019*Math.sin(t),-.066-.019*Math.cos(t),0]);
 }
 body.hose(arc,.007,'satin',160,24);
 const shaft=(k,x,y0,y1,r,c)=>k.line([x,y0,0],[x,y1,0],r,c,32);
 shaft(body,-.031,-.061,.003,.0075,'ti');
 for(let j=0;j<4;j++)shaft(body,-.031,-.049+j*.005,-.047+j*.005,.0077,j?'blackMetal':'brass');
 shaft(body,-.01,-.103,-.079,.0108,'steel');
 shaft(body,-.01,-.121,-.103,.0098,'blackMetal');
 for(let j=0;j<3;j++)shaft(body,-.01,-.109-j*.004,-.107-j*.004,.0104,'inox');
 shaft(body,-.01,-.101,-.095,.0113,'brass');
 // Bored lower guide, upper socket and polished sliding pin.
 const sleeve=(y0,y1,r)=>body.turn([.029,0,0],[[.0055,y0],[r-.001,y0],[r,y0+.001],[r,y1-.001],[r-.001,y1],[.0055,y1],[.0055,y0]],'steel',aim(0,-90),36);
 sleeve(-.071,-.028,.0073);
 sleeve(.012,.022,.0094);
 shaft(body,.029,-.071,-.068,.0091,'ti');
 shaft(body,.029,-.067,-.065,.0092,'blackMetal');
 shaft(spring,.029,-.03,.016,.0051,'inox');
 spring.turn([.029,0,0],[[.00765,-.011],[.009,-.011],[.0096,-.0104],[.0096,.006],
    [.0086,.007],[.005,.007],[.005,.005],[.00765,.005],[.00765,-.011]],'brass',aim(0,-90),36);
 for(let j=0;j<3;j++)spring.ring([.029,-.006+j*.004,0],.0095,.00065,'blackMetal',aim(0,-90),32,6);
 // Offset thumb pad rides beside the fixed guide and never enters it.
 spring.panel([.041,-.004,0],[.009,.012,.011],'ti',.003,.0015)
       .panel([.045,-.01,0],[.013,.023,.018],'blackMetal',.005,.002)
       .panel([.045,-.01,.009],[.011,.021,.004],'ochre',.004,.001);
 for(let j=-2;j<=2;j++)spring.panel([.045,-.010+.0034*j,.0112],[.008,.0016,.0012],'brass',.0007,.0003,eye,2);
 body.mesh(cage,mat);
 spring.mesh(gate,mat);
 const tear=group(head);
 const remnant=new Kit();
 for(let x of [-.101,.092]){
   for(let j=0;j<7;j++){
     const l=.055+.123*rnd();
     remnant.line([x+.02*rnd(),.089,-.049],[x+.036*rnd(),.095+l,-.058-.057*rnd()],.006+rnd()*.013,j%3?'graphite':'alloy',5,.001);
   }
   remnant.hose([[x,-.051,-.055],[x,-.126,-.066],[x*1.57,-.158,-.123],[x*2.12,-.237,-.154]],.004,'copper');
 }
 remnant.mesh(tear,mat);
 const base=group(scene),car=new Kit(),rack=new Kit();
 for(const sign of [-1,1]){
   const x=.075*sign;
   car.box([x,-.005,-.098],[.065,.121,.064],'steel',.006);
   car.box([x,-.007,-.13],[.052,.066,.053],'graphite',.007);
   car.disc(x,-.009,-.032,.022,.019,'alloy',12);
   rack.line([x,0,0],[x,1,0],.023,'steel',8);
   rack.line([x-.009,0,.023],[x-.009,1,.023],.006,'copper',8);
   for(let j=0;j<6;j++){
     const h=j*.021;
     rack.box([x,.58+h,.014],[.044,.009,.018],'nickel');
   }
 }
 car.mesh(base,mat);
 const cantilever=rack.mesh(base,mat,[0,0,-.091]);
 // A four-stage pickup links the two lift posts to the feed rail.
 // All four sections retain their real length when the yoke is parked.
 const pickup=group(ship||scene);
 const seat=new Kit();
 seat.panel([.001,0,0],[.016,.065,.067],'blackMetal',.007,.002);
 seat.panel([-.009,0,0],[.011,.052,.059],'ti',.005,.002);
 for(const k of [-1,1])seat.bolt(-.008,k*.019,.03,.005);
 seat.mesh(pickup,mat);
 const stages=[];
 for(let j=0;j<4;j++){
   const arm=new Kit(),r=.021-.0039*j;
   const cross=aim(90);
   arm.turn([0,0,0],[[r-.003,0],[r,0],[r,.21],[r-.003,.21],[r-.003,0]],j%2?'satin':'steel',cross,24);
   arm.turn([0,0,0],[[r,.195],[r+.002,.195],[r+.002,.205],[r,.205],[r,.195]],j===3?'brass':'blackMetal',cross,24);
   stages.push(arm.mesh(pickup,mat));
 }
 const shoe=new Kit();
 shoe.panel([0,0,0],[.026,.028,.035],'ti',.007,.002);
 shoe.bolt(0,0,.0175,.007);
 const end=shoe.mesh(pickup,mat);
 const cable=makeCable(scene,mat);
 return (s,shot)=>{
   const home=s.stage?0:ramp(.994,2.32,s.time-s.at('check'));
   const track=ramp(2.496,4.224,s.vent);
   const cross=.139*home*(1-track)+.501*track;
   const retract=ramp(2.966,4.166,s.time-s.at('rail',0));
   const travel=s.stage?Math.max(.245,s.eye.z-.616):2.819-.015*track-.087*home*(1-track);
   pickup.position.set(8.797,-.489,travel+(2.075*retract));
   if(s.stage>1)pickup.position.z=.245+2.075*retract;
   const stroke=.722-cross;
   stages.forEach((link,i)=>link.position.x=-(stroke-.21)*i/3);
   end.position.x=-stroke;
   // A-17 parts with the sacrificial line at the shear event.
   if(s.d>=0){head.visible=base.visible=false;cable(null,false);return}
   const {lift,position,q,from,tip,latch,swing,slide,tension,L,path}=tetherPose(s,shot.qBody);
   head.position.copy(position);
   plunger.position.set(.104,.006,.04-.005*windowAt(.41,.49,.76,.85,s.vent));
   base.quaternion.copy(s.hull);
   base.visible=s.d<-.139;
   base.position.copy(head.position);
   const collapse=windowAt(-7.64,-7.48,-7.16,-7.02,s.d);
   cantilever.position.y=.018;
   cantilever.scale.y=(-.346+lift)*(1-.931*collapse);
   if(Math.abs(cantilever.scale.y)<.028)cantilever.scale.y=-.028;
   head.quaternion.copy(q);
   head.visible=s.time>.1;
   gate.position.y=slide;
   cage.position.copy(latch);cage.rotation.z=swing;
   tear.visible=s.mech.damage>.58;
   tear.scale.y=Math.max(.001,ramp(.58,.989,s.mech.damage));
   cable(path,s.d<-.064);
 };
}
