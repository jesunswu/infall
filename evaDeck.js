import {cueTime} from './evaClock.js';
import {makeWing,serviceBridge} from './evaWing.js';
import {makeRail} from './evaRail.js';
import {V,Q,aim,panel,rad,clamp,ramp,windowAt} from './evaMotion.js';
import {evaBoots} from './evaBodyBoots.js';
import {Kit,group,lettering,tagPanel,lit,seeded} from './evaKit.js';
import {AdditiveBlending,Points,PointsMaterial,BufferGeometry,Float32BufferAttribute,ShaderMaterial} from 'three';
const PI=Math.PI,ry=a=>aim(a),rz=a=>aim(0,0,a);
export function catwalk(ship,scene,surf){
 const {mat,make}=surf,deck=group(ship),frame=new Kit(),rails=group(deck),rail=new Kit();
 const rnd=seeded(241167),lamps=[],loose=[],dust=[];
 const rupture=[new Kit(),new Kit(),new Kit()];
 const guides=makeRail(deck,surf,frame,rail,rupture);
 // Fracture blocks pivot around their local centres, then follow distinct
 // geodesic initial data. They must not accelerate with the escaping ship.
 const debris=rupture.map((kit,i)=>{
   const x=-.43+2.16*i,center=V(x,-.407,.234);
   const g=group(scene);
   for(const sign of [-1,1]){
     for(let j=0;j<5;j++)kit.line([x+1.017*sign,-.508+j*.012,.14],[x+(1.052+.024*rnd())*sign,-.5+j*.009,.139+.024*rnd()],.007,'nickel',5,.001);
   }
   kit.mesh(g,mat,center.clone().negate());return {g,center};
 });
 const boots=evaBoots(deck,scene,frame,surf);
 const rigid=frame.mesh(deck,mat),bar=rail.mesh(rails,mat);
 serviceBridge(deck,surf,lamps);
 const wing=makeWing(ship,deck,surf);
 const web=new Kit();
 web.line([-.346,-1.488,-.65],[-.346,-1.488,1.12],.139,'graphite');
 for(let z of [-.52,-.15,.222,.59,.96])web.line([-.351,-1.469,z],[-.351,-1.284,z],.084,'steel',8);
 web.mesh(deck,mat);
 for(let i=0;i<24;i++){
   const o=new Kit(),r=i<12?.018:.015;
   if(i<12){
     o.disc(0,0,0,r,.013,'satin',6).disc(0,0,-.02,r*.56,.029,'graphite',12);
     o.disc(0,0,.007,r*.44,.0015,'ink',6);
   }else o.ring([0,0,0],r,.0043,'ti',Q(),20,6);
   const piece=o.mesh(scene,mat),seat=i%12,first=seat<6;
   const p=V((first?.43:.604)+seat%6*.106,first?-.519:.131,(first?-.598:-.563)+(i<12?.015:.004));
   loose.push({piece,p,release:-12.2+seat*.168+(i>=12?.291:0),v:V(.093+rnd()*.541,.174+.328*rnd(),.069+.099*rnd()),turn:rnd()*5.1+1});
 }
 // Fine vent condensate carries the plume tangentially off the broken feed.
 const a=[],k=[];
 for(let j=0;j<860;j++){a.push(rnd(),rnd(),rnd());k.push(rnd())}
 const pts=new BufferGeometry();pts.setAttribute('position',new Float32BufferAttribute(a,3));pts.setAttribute('phase',new Float32BufferAttribute(k,1));
 const plumeMat=new ShaderMaterial({transparent:true,blending:AdditiveBlending,depthWrite:false,uniforms:{age:{value:0},height:{value:0}},vertexShader:`
 attribute float phase;
 uniform float age,height;
 varying float fall;
 void main(){
   float f=fract(phase+age*.654);
   vec3 p=vec3(.64,-.41,-.44)+vec3(-2.93*(.48+position.z),.9+.72*position.x,.11)*f+vec3(position.xy-.5,position.z-.5)*f*vec3(.71,.83,.29);
   vec4 eye=modelViewMatrix*vec4(p,1.);
   gl_Position=projectionMatrix*eye;
   gl_PointSize=clamp(height*(.004+.091*f)/max(.23,-eye.z),1.,128.);
   fall=(1.-f)*.123*smoothstep(0.,.19,age)*(1.-smoothstep(3.,5.,age));
 }`,fragmentShader:`
 varying float fall; void main(){vec2 v=gl_PointCoord-.5;gl_FragColor=vec4(.53,.64,.83,fall*exp(-14.*dot(v,v)));}
 `});
 const plume=new Points(pts,plumeMat);plume.frustumCulled=false;ship.add(plume);
 return (s,shot,cam,w,h)=>{
   const {d,quake,time:t}=s;
   const paths=d>0&&d<360?debris.map((_,i)=>s.fragment(i+1)):null;
   const flight=(p,v)=>p.clone().sub(V(0,0,.78)).applyQuaternion(s.qBreak).add(s.offset).add(v);
   const origin=paths?.map(x=>V().fromArray(x.pos));
   debris.forEach(({g,center},i)=>{
     g.visible=d<360&&(!paths||paths[i].active&&paths[i].distance<14500);
     if(!g.visible)return;
     g.position.copy(paths?flight(center,origin[i]):s.world(center));
     g.quaternion.copy(paths?s.qBreak:s.hull);
     const delta=i===0?1:i===1?-.61:.14;
     g.rotateX(delta*s.mech.damage*.089);
     g.position.y+=.0016*quake*Math.sin(89*t)-.017*s.mech.damage;
     if(paths){
       const t=Math.max(0,paths[i].emitTime-s.sep);
       g.quaternion.multiply(aim(5*t*delta,51*t*(i+.24),-4*t));
       g.scale.setScalar(1-ramp(8200,14500,paths[i].distance));
     }
   });
   deck.visible=s.distance<530;wing(s);
   guides(s);boots(s,shot);
   rails.position.y=.0016*quake*Math.sin(89*t);
   lamps.forEach((l,j)=>l.uniforms.power.value=.9*ramp(1.38+j*.106,1.58+j*.106,t-s.at('power'))*(1-ramp(-8.61+j*.222,-8.49+j*.222,d)));
   let j=-1;
   for(const {piece,p,release,v,turn} of loose){
     const i=(++j)%3;
     const u=Math.max(0,t-cueTime(release,s.sep,s.blast));
     piece.visible=d<39;
     if(!piece.visible)continue;
     const base=p.clone().addScaledVector(v,u);
     piece.position.copy(paths?flight(base,origin[i]):s.world(base));
     piece.rotation.set(u*turn*.57,u*turn,u*turn*.209);
     piece.quaternion.premultiply(paths?s.qBreak:s.hull);
     piece.scale.setScalar(1-ramp(19,39,d));
   }
   plume.visible=!s.blast&&d>-10.21&&d<-5.19;plumeMat.uniforms.age.value=d+10.21;plumeMat.uniforms.height.value=shot.tile?.height??h;
 };
}
