import {gateContact} from './evaTether.js';
import {V,aim,clamp,ramp,windowAt,panel} from './evaMotion.js';

// Positions are in the local station frame until the final transform. Catch
// the moving rail itself, including the torsion of each cracked segment.
function carriage(s,side,reach,sill){
 const {time:t,d,eye,move,stage}=s;
 if(sill){
   return {p:V(8+side*.48,-.122,eye.z-.31),reach};
 }
 const rescue=d>s.grabTime;
 const station=stage===4||stage===5;
 const moving=windowAt(.02,.19,.81,.98,move);
 const cursor=eye.x*4.364+side*1.6;
 const x=eye.x+side*(side<0?.25:.281)+.073*Math.sin(cursor)*moving;
 let grip=x;
 if(d>-15&&side===1)grip+=.154*ramp(-15,-14,d);
 if(rescue&&side===1)grip=Math.max(.439,eye.x+.397);
 // Lift each hand over the rail supports rather than sliding a closed
 // fist through a post. The opposite hand continues to guide the traverse.
 const support=Math.abs(grip-(-4.04+1.44*Math.round((grip+4.04)/1.44)));
 if(!rescue){
   const seated=s.blast&&stage===6?ramp(-14.61,-14.12,d):0;
   reach*=1-.27*(1-seated)*(1-ramp(.052,.411,support));
 }
 if(rescue)reach*=.879+.121*ramp(.058,.203,Math.abs(grip-.65));
 if(station)reach*=ramp(-4.05,-3.77,grip);
 const p=V(grip,-.327,.331);
 if(grip>-1.51&&grip<4.97){
    const i=clamp(Math.floor((grip+1.51)/2.16),0,2);
    const center=V(-.43+2.16*i,-.407,.234);
    const torsion=(i===0?1:i===1?-.61:.14)*s.mech.damage*.089;
    p.sub(center).applyAxisAngle(V(1,0,0),torsion).add(center);
    p.add(V(0,.0016*s.quake*Math.sin(89*t)-.017*s.mech.damage,0).applyQuaternion(s.hull.clone().invert()));
 }else p.y+=.0016*s.quake*Math.sin(89*t);
 return {p,reach};
}

export function action(s,body){
 const {time:t,at,world,eye,d}=s;
 let target=null,grip='index',reach=0,normal=V(0,0,1),left=null,leftReach=0;
 function move(key,p,type='index',a=.67,b=1.63,c=2.26){
   const u=t-at(key),r=windowAt(0,a,b,c,u);
   if(r>0){target=world(p);grip=type;reach=r}
 }
 const z=V(0,0,1);
 const gate=gateContact(s);
 for(const [key,kind,a,b,c] of [['hook','index',.432,.996,1.48],['check','thumb',.238,.842,1.17]]){
    const r=windowAt(0,a,b,c,t-at(key));if(r>0){target=gate;grip=kind;reach=r}
 }
 // The carriage noses out to the right once the gate has been tested.
 // This frees the volume for the wrist check and exposes the vent switch.
 s.cradle=ramp(.994,2.32,t-at('check'));
 // Land on the raised paint and the outer rim, clear of the plunger face.
 move('vent',V(8.254+.139*s.cradle,-.154,2.9616-.087*s.cradle-.005*windowAt(.41,.49,.76,.85,s.vent)), 'palm',.38,.78,1.35);
 const p=(x,y,z)=>panel.clone().add(V(x,y,z));
 move('open',p(.143,.159-.141*Math.cos(s.cover*2.42)+.074*Math.sin(s.cover*2.42),.076+.141*Math.sin(s.cover*2.42)+.074*Math.cos(s.cover*2.42)),'grasp',.48,1.05,1.637);
 move('inspect',p(.14,.078,.0355));
 const put=ramp(1.69,2.05,t-at('pull'));
 move('pull',p(.013+.378*put,-.024-.178*put,.081+.113*s.pull),'grasp',.67,2.05,2.3);
 // Keep the spare in hand, including an indefinite interactive pause
 // between matching the keyways and pushing the connector home.
 if(t>at('align')&&t<at('insert')+2.29){
   target=world(p(.013+.27*(1-s.align),-.024-.33*(1-s.align),.081+.113*(1-s.insert)));
   grip='grasp';reach=ramp(0,.421,t-at('align'))*ramp(2.29,1.85,t-at('insert'));
 }
 move('lock',p(-.124,-.044,.0625),'twist',.45,1.91,2.28);
 move('power',p(.152,-.067,.0578-.015*s.power),'palm',.82,1.59,2.2);
 // Brace the torso throughout the procedure. Let go only after closing
 // the bus, extending the hand again when the boots unlock.
 if(s.stage===4&&d<-7){
   const r=ramp(1.63,2.265,t-at('open'))*ramp(3.14,2.06,t-at('power'));
   if(r>0){left=world(p(-.25,-.034,.101));leftReach=r}
 }
 const last=s.blast&&s.stage===6&&d<-7;
 const rail=(s.action==='rail'||s.action==='return')&&s.age<3.52;
 if(rail||last||d>-14&&d<.42){
   const off=rail&&s.stage===1,rescue=d>s.grabTime;
   const steady=last?ramp(.045,.534,t-at("return",1)):rail?windowAt(.045,.534,off?2.02:3.04,off?2.47:3.45,s.age):ramp(-14,-13.14,d);
   const r=rescue?windowAt(s.grabTime,s.grabTime+.31,-.23,-.012,d):steady*ramp(-6.92,s.blast?-7.57:-7.26,d);
   if(r>0){
      const R=carriage(s,1,r,off),L=carriage(s,-1,r,off);
      target=world(R.p);grip='rail';reach=R.reach;
      if(!rescue){left=world(L.p);leftReach=L.reach}
   }
 }
 const local=p=>p&&p.applyQuaternion(body.clone().invert()).toArray();
 normal.applyQuaternion(s.hull);
 Object.assign(s,{reach,grip,target:local(target),normal:local(normal),left:local(left),leftReach});
}
