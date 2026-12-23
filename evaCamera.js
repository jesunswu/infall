import {action} from './evaBodyTask.js';
import {Vector3,Quaternion,Matrix4} from 'three';
import {axes} from './kerrLens.js';
import {pose} from './kerrCamera.js';
import {flightView,diskLighting} from './labCamera.js';
import {evaRun} from './evaGame.js';
import {evaObserver} from './evaBody.js';
import {lobes} from './evaIrradiance.js';
import {V,Q,rad,clamp,aim,ramp,windowAt,localState,panel,portal,bay,A} from './evaMotion.js';
const {sin,cos,exp,PI}=Math;
const tau=2*Math.PI;
const worldY=V(0,1,0),forward=V(0,0,-1);
function to(p,bank=0){return aim(Math.atan2(p.x,-p.z)/rad,Math.atan2(p.y,Math.hypot(p.x,p.z))/rad,bank)}
function lobe(t){
 let i=0,j=lobes.length-1;
 while(j>i+1){const q=(i+j)>>1;if(lobes[q][0]>t)j=q;else i=q}
 const a=lobes[i],b=lobes[j],f=clamp((t-a[0])/(b[0]-a[0]));
 const num=k=>a[k]+f*(b[k]-a[k]);
 const dir=k=>V(num(k),num(k+1),num(k+2)).normalize();
 return {hot:dir(1),ice:dir(4),gain:num(7),g:num(8),shadow:dir(9)};
}
// Smooth transport-relative pointing. The late camera keeps the boundary
// of the moving escape cone in shot during the near-critical revolutions.
function guide(s,o,reduced){
 const {d,time:t,at,tau:h,hull,port}=s;
 const m=reduced?.21:1;
 const roll=s.bank*m;
 let head=hull.clone().multiply(aim(s.yaw,s.tilt,roll));
 let body=hull.clone().multiply(aim(clamp(s.yaw,-9,9),0,roll*.16));
 if(s.stage===0)body=hull.clone().multiply(aim(0));
 if(s.stage===1){
   const u=t-at('rail'),follow=windowAt(.06,.78,1.14,2.46,u);
   head.multiply(aim(-29*follow,-16*follow,-2*m*follow));
 }
 if(s.stage===4){
   const lean=windowAt(-.02,.85,1.63,2.42,t-at('boot'));
   body=hull.clone().multiply(aim(0,-34*lean,0));
   head.multiply(aim(0,-8*lean,0));
 }
 if(s.stage===6)body=hull.clone().multiply(aim(4,0,roll*.19));
 if(d>-1.9){
    const spin=(s.grab?9:17)*m;
    const w=s.settle;
    const drift=s.stable?1-ramp(.3,4.5,s.elapsed):1;
    const shipQ=to(port,spin*m*Math.sin(.49*w)*drift+3*Math.sin(d*.184));
    shipQ.multiply(aim(4*Math.sin(.4*w)*drift,5*ramp(3,10,d)+1.7*Math.sin(.54*w),0));
    if(!s.stable||s.elapsed<6.5)shipQ.multiply(aim(0,0,drift*clamp((d-6)*.15)*Math.sin(.2*w)*27*m));
    // The eyes lag behind the body during the shove. Look over the torn
    // rail first, then reacquire the airlock as the hull recedes.
    const shock=s.blast?(s.grab?1:1.46)*m:0;
    const deck=s.world(V(1.16,.07,-.18));
    const brace=to(deck,roll+.22*spin-19*shock*windowAt(-.04,.48,.54,2.24,d));
    head.slerp(brace,s.blast?ramp(-.07,.97,d):ramp(-.39,.94,d));
    head.slerp(shipQ,ramp(.36,3.78,d));
    if(s.flight){
      head.slerp(s.flight,ramp(31,63,d));
    }else if(d>30){
      let q=aim(87,0,0);
      const knots=[[44,89,1,0],[60,78,3,-3],[100,8,2,-3],[180,7,0,4],[260,-11,2,7],[320,-9,3,-6],[370,-12,7,-9],[402,-23,2,-4],[468,-67,11,6],[560,-102,0,10],[641,-108,-14,-12],[706,-100,2,-6],[756,-109,8,6],[800,-95,10,0]];
      for(let i=0;i<knots.length;i++){
        const [a,y,p,r]=knots[i],l=knots[i-1]?.[0]??34;
        if(d>=l)q.slerp(aim(y,p,r*m),ramp(l,a,d));
      }
      head.slerp(q,ramp(42,100,d));
      if(t>491){
        const shadow=s.lighting.shadow;
        const az=Math.atan2(shadow.x,-shadow.z)/rad,el=Math.asin(clamp(shadow.y,-1,1))/rad;
        const orbit=aim(az+80+6*sin(t*.033),el*.27+4*cos(t*.025),m*9*sin(t*.034));
        head.slerp(orbit,ramp(491,582,t));
      }
      // Return to the same side of the sky, with no discrete cue at H.
      head.slerp(aim(215-29*ramp(-9,18,h)-14*ramp(15,22,h),5+2*ramp(0,22,h),m*(-6+11*ramp(4,22,h))),ramp(-23,-3,h));
    }
    // No restoring torque in vacuum. X applies exponential damping to
    // the angular velocity. A late burn arrests the roll where it ended.
    const u=Math.max(0,s.settle-4);
    const spinRate=s.grab?1.77:6.5;
    const total=spinRate*u*u/(u+5);
    head.multiply(aim((s.grab?4:13)*Math.sin(total*.018)*m,(s.grab?3:10)*Math.sin(total*.024)*m,total*m));
    body.slerp(head,ramp(-1.6,2.7,d));
 }
 const raise=Math.max(s.wrist,o.present||0,o.inspect||0);
 head.multiply(aim((-1.7*raise+.22*sin(.48*t))*m,-4.7*raise+o.pitch/rad*.18*m,(o.bank/rad*.23+.19*sin(.31*t))*m));
 return {head,body};
}
// Approximate soft area visibility against the wide occluders in deck space.
function lightState(s,q){
 const l=s.lighting,h=s.hull.clone().invert();
 const d=l.hot.clone().applyQuaternion(h),o=s.root.clone().negate().applyQuaternion(h);
 function rect(z,x0,x1,y0,y1){
   if(Math.abs(d.z)<.001)return 0;
   const t=(z-o.z)/d.z;if(t<=0)return 0;
   const x=o.x+d.x*t,y=o.y+d.y*t,k=.08+.28*t;
   return ramp(x0-k,x0+k,x)*ramp(x1+k,x1-k,x)*ramp(y0-k,y0+k,y)*ramp(y1+k,y1-k,y);
 }
 const cover=rect(-.91,-.35,16,-3,9)*(1-ramp(-9,-4,s.d)),shade=rect(1.84,6.6,9.4,-1.4,1.3);
 const spill=(1-s.room+s.room*s.door)*(1-.94*cover)*(1-(1-s.door)*shade);
 const sun=clamp(.34+1.2*Math.pow(l.gain,.36),.25,1.62);
 const startup=ramp(.08,1.8,s.time);
 const flash=s.flash*2.2+s.lamp*.49;
 const fire=s.blastFlash;
 const wall=windowAt(1.02,1.4,4,5.8,s.vent);
 const shadow=1-.85*windowAt(-9,-8.5,-7.1,-5.4,s.d);
 s.ambient=clamp(.96*s.room+.86*(1-ramp(-10,-6,s.d))+.72*exp(-.13*Math.max(0,s.d)),.02,1);
 s.sun=spill*sun*shadow;s.spill=wall;s.startup=startup;
 const inv=q.clone().invert();
 const eye=a=>a.clone().applyQuaternion(inv);
 const hot=eye(l.hot).lerp(V(.42,.62,-.57),s.room*.78).normalize();
 if(fire>0)hot.lerp(eye(s.world(s.blastOrigin)).normalize(),Math.min(.95,fire*1.6)).normalize();
 const ice=eye(l.ice).lerp(V(-.84,.73,-.2),s.ambient*.8).normalize();
 return {hot,ice,bounce:V(.1,.5,.83),flux:startup*(.38*s.ambient+.065+wall*.92+sun*spill*.66*shadow+flash+s.reply*.31+fire*3.6),
   blueShift:clamp(.21+.28*s.ambient+.45*flash+.27*s.reply-.38*wall+.17*(l.g-1)-fire*.73)};
}
export function evaShot(time,mode,look,options={}){
 const run=evaRun(options.replay),path=run.path,t=clamp(time,0,path.tCut),event=path.sample(t);
 const s=localState(t,run),tau=t-(path.tH??path.tCut+180),r=options.reduceMotion??options.replay?.reduceMotion;
 const k=tau>-70?lobes.at(-1)[0]+tau-(path.tCut-path.tH):t;
 s.lighting=mode.lab&&options.lens?diskLighting(options.lens,path,mode,options.replay,t):lobe(k);
 if(mode.lab)s.flight=flightView(path,t,event,mode);
 s.wrist=s.inputs.reduce((r,b)=>b.action==='flash'||b.action==='call'||b.action==='lamp'||b.action==='burn'?Math.max(r,windowAt(-.45,.18,.61,1.31,t-b.time)):r,0);
 if(options.replay&&!options.replay.director)s.wrist=s.inputs.reduce((r,b)=>b.action==='flash'||b.action==='call'||b.action==='lamp'||b.action==='burn'?Math.max(r,windowAt(0,.21,.61,1.31,t-b.time)):r,0);
 s.wrist=Math.max(s.wrist,.8*windowAt(13.1,15.6,27,29,s.d),.94*windowAt(51,52,56,59,s.d),.81*windowAt(184,187,192,196,s.d));
 const o=evaObserver(t,tau,r,s),{head,body}=guide(s,o,r);
 const manual=look??(run.track?.length?{track:run.track}:null);
 const qHead=pose(t,manual,head);
 if(manual){
   const dd=head.clone().invert().multiply(qHead),angle=head.angleTo(qHead);
   const u=angle<1.16?0:1-1.16/angle*(1-ramp(1.79,PI,angle));
   body.multiply(Q().slerp(dd,u*ramp(1,6,s.d)));
 }
 action(s,body);const probe=lightState(s,qHead);
 s.fragment=i=>path.debris(t,i);
 const exposure=options.exposure??.69,vf=Math.tan(.5*rad*(options.fov??mode.vFovDeg));
 return {...mode,...event,r:event.x,t,tau,observer:o,proper:true,vf,cut:path.tH!=null&&time>=path.tCut,
   basis:axes(qHead),qHead,qBody:body,guide:head,event,light:1,exposure,eva:s,probe,tile:options.tile};
}
