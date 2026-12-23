import {Kit,group,lit,P} from './evaKit.js';
import {V,Q,ramp,rad} from './evaMotion.js';
import {eye,rz,mark,rule,stencil,paper} from './evaFoundry.js';
import {failurePorts} from './evaFeed.js';

const Z=V(0,0,1),pi=Math.PI;

// The headers stay with the fixed sill, forward of the radiator's swept volume.
// The two pipes meet the rear chambers tangentially, behind the burst discs.
function pipeRack(root,surf){
 const b=new Kit();
 for(const [x,y,z] of [[.307,-.028,-.231],[.827,.013,-.464]]){
   const post=(a,d,r,c,n=18)=>b.line([x,a,z],[x,d,z],r,c,n);
   // Box-section brackets extend from the inner deck stringer.
   b.panel([x,-1.316,(z+.058)/2],[.132,.11,.058-z],'steel',.023,.009);
   b.panel([x,-1.26,z],[.157,.082,.161],'pale',.023,.006);
   b.line([x,-1.503,.039],[x,-1.345,z],.032,'ti',8);
   b.line([x,-1.213,.046],[x,-.695,z],.024,'satin',10);
   b.panel([x,-1.233,.047],[.121,.11,.104],'ti',.016,.007);
   post(-1.31,y,.044,'satin',30);
   for(const h of [-1.17,-.74,-.416,y-.141]){
     post(h-.042,h+.039,.048,'graphite');
     post(h-.022,h+.014,.055,'ti',10);
     post(h+.014,h+.023,.053,'brass');
     post(h+.024,h+.036,.051,'inox');
     post(h-.057,h-.044,.045,'ochre');
   }
   post(y-.114,y,.054,'steel');
   b.ball([x,y,z],[.055,.047,.051],'ti',24);
   // Instrument return held against the column by saddle clips.
   const u=x+.082;
   b.hose([[u,-1.281,z],[u,-.67,z],[u,y-.113,z],[u,y-.05,z],[x+.04,y,z]],.012,'bronze',30,12);
   for(const h of [-1.16,-.74,-.416,y-.141]){
     b.panel([x+.060,h,z],[.088,.024,.036],'ti',.008,.004,eye,3);
     b.bolt(u,h,z+.019,.005);
   }
 }
 // Reduced necks only enter the blind side of each valve. Leave 38 mm
 // between the face of the retainer and the hot end of the inner bore.
 b.line([.827,.003,-.464],[.81,.108,-.513],.04,'ti',24,.026);
 b.line([.307,-.028,-.231],[.302,-.008,-.18],.044,'ti',24,.035);
 // A swaged transfer line, with a smaller pilot line parallel to it.
 const D=V(.84,.105,-.532).normalize();
 const mid=V(.56,-.117,-.332),bend=(d,y)=>mid.clone().addScaledVector(D,d).add(V(0,y,0));
 const coupling=(p,r)=>{
   for(const [a,h,c,R] of [[-.04,.08,'steel',1.12],[-.033,.049,'satin',1.3],
     [-.025,.03,'ti',1.43],[.017,.009,'brass',1.26],[.029,.009,'blackMetal',1.2],
     [.044,.008,'ochre',1.035],[.057,.004,'ochre',1.035]]){
     b.line(p.clone().addScaledVector(D,a),p.clone().addScaledVector(D,a+h),r*R,c,R===1.43?8:20);
   }
 };
 for(const [y,r,c] of [[0,.037,'satin'],[-.071,.014,'bronze']]){
   b.hose([[.307,-.102+y,-.231],[.375,-.119+y,-.231],bend(-.161,y),bend(-.078,y),
     bend(.073,y),bend(.165,y),[.756,-.087+y,-.459],[.827,-.079+y,-.464]],r,c,32,18);
   for(const t of [-.086,.071])coupling(bend(t,y),r);
 }
 b.hose([[.304,.026,-.232],[.399,.082,-.225],[.553,.121,-.322],
   [.665,.155,-.45],[.723,.174,-.508],[.804,.164,-.49]],.012,'carbon',30,10);
 b.line([.307,-.74,-.231],[.827,-.74,-.464],.028,'steel',8);
 b.line([.307,-.417,-.231],[.827,-.74,-.464],.013,'inox',8);
 b.mesh(root,surf.mat).name='Propellant headers and pressure bridge';
}

// Each retained leaf is a section of one reverse-scored diaphragm. Opposite
// banks share the same irregular score, which widens as the disc inverts.
function diaphragm(hub,i,heat){
 const b=new Kit(),sector=group(hub,[0,0,0],rz(90*i+12));
 const hinge=.064,leaf=group(sector,[hinge,0,.005]);
 const face=(a,d,e,c)=>{
   const n=d.clone().sub(a).cross(e.clone().sub(a)).normalize(),j=b.xyz.length/3;
   for(const p of [a,d,e]){
     b.xyz.push(p.x-hinge,p.y,p.z);b.N.push(...n.toArray());
     b.C.push(...(P[c]||c));b.uv.push(p.x*10,p.y*10);
   }
   b.I.push(j,j+1,j+2);
 };
 const profile=(t,f)=>{
   const split=t===0||t===10;
   const seam=i+(t===10?1:0);
   const tooth=.047*Math.sin(2.42*f+seam*pi/2+1.4)+.034*Math.cos(4.3*f);
   const a=(t-5)*pi/20+(split?tooth+Math.sign(5-t)*.014:0);
   const r=.0638*f/8;
   return V(r*Math.cos(a),r*Math.sin(a),.006*(1-(f/8)**2));
 };
 const inset=p=>p.clone().add(V(0,0,-.0024));
 for(let f=0;f<8;f++)for(let t=0;t<10;t++){
   const a=profile(t,f),d=profile(t,f+1),e=profile(t+1,f+1),h=profile(t+1,f);
   const outer=f===7?'inox':f===6?'graphite':f===5?'brass':f===0?'steel':'satin';
   const inner=t===0||t===9?'copper':f<3?'blackFoil':f<6?'graphite':'steel';
   face(a,d,e,outer);face(inset(a),inset(e),inset(d),inner);
   if(f){face(a,e,h,outer);face(inset(a),inset(h),inset(e),inner)}
   if(f===7){face(d,inset(d),e,'ti');face(inset(d),inset(e),e,'ti')}
   if(t===0||t===9){
     const u=t===0?a:e,v=t===0?d:h;
     face(u,inset(u),v,'copper');face(inset(u),inset(v),v,'inox');
     b.line(u.clone().add(V(-hinge,0,-.001)),v.clone().add(V(-hinge,0,-.001)),
       .0012,lit(2.1,.302,.02),5);
   }
 }
 // The retaining strap terminates on the stationary compression ring.
 b.panel([-.004,0,-.001],[.011,.015,.003],'ti',.002,.0007,eye,2);
 b.mesh(leaf,heat).name='Scored titanium leaf '+(i+1);
 return leaf;
}

function burstHead(root,surf,{origin,axis},j){
 const hub=group(root,origin,Q().setFromUnitVectors(Z,axis));
 const body=new Kit(),hot=new Kit(),alarm=new Kit(),heat=surf.make(0),signal=surf.make(0);
 const turn=(profile,c)=>body.turn([0,0,0],profile,c,eye,56);
 const band=(R,a,z,c)=>body.ring([0,0,z],R,a,c,eye,52,8);
 // Closed back, stepped valve body, seat and non-fragmenting retainer.
 turn([[0,-.085],[.063,-.085],[.086,-.065],[.09,-.054],[.09,-.03],[.083,-.026],
   [.064,-.026],[.059,-.052],[0,-.052]],'steel');
 band(.088,.004,-.053,'inox');
 band(.09,.004,-.041,'blackMetal');
 turn([[.064,-.034],[.103,-.034],[.111,-.029],[.111,-.021],[.106,-.016],[.064,-.016]],'ti');
 turn([[.064,-.017],[.105,-.017],[.105,-.012],[.064,-.012]],'ink');
 turn([[.064,-.012],[.109,-.012],[.112,-.009],[.112,-.003],[.108,.001],[.066,.001],
   [.064,0],[.064,-.012]],'pale');
 band(.107,.002,.0006,'inox');
 band(.078,.003,.001,'blackMetal');
 band(.065,.002,.002,'inox');
 band(.109,.002,-.015,'brass');
 for(let k=0;k<12;k++){
   const a=(k+.4)*pi/6,x=.094*Math.cos(a),y=.094*Math.sin(a);
   body.disc(x,y,.0019,.009,.002,'blackMetal',16)
     .disc(x,y,.004,.0075,.004,'satin',6).disc(x,y,.0061,.0033,.0006,'ink',6);
   if(k%3===0)body.box([.093*Math.cos(a+pi/12),.093*Math.sin(a+pi/12),.0014],
     [.019,.009,.001],'ochre',0,rz(a/rad+15));
 }
 // A separate collar masks the diaphragm edge while it is seated.
 for(let i=0;i<4;i++){
    const q=rz(i*90+12);
    body.panel(V(.069,0,.0046).applyQuaternion(q),[.013,.019,.007],'steel',.003,.001,q,3);
    const p=V(.07,0,0).applyQuaternion(q);body.bolt(p.x,p.y,.008,.0036);
 }
 const tag=.137;
 body.panel([0,tag-.008,-.024],[.176,.085,.04],'steel',.018,.006);
 body.panel([0,tag,-.003],[.177,.064,.018],'pale',.012,.003);
 body.panel([0,tag-.015,.006],[.126,.013,.004],'blackMetal',.004,.001);
 for(const side of [-1,1])body.bolt(side*.076,tag,.006,.005);
 mark(hub,surf,[0,tag+.009,.0064],.135,.034,(c,w,h)=>{
   rule(c,0,0,w,h,'#151e27');
   stencil(c,j?'RELIEF':'SUPPLY',w*.5,h*.56,h*.93,paper,'center',800,.937*w,6);
 },'pale');
 for(let k=-4;k<=4;k++){
   alarm.box([k*.013,tag-.015,.0086],[.011,.0075,.0016],lit(3.7,k<0?.84:.104,.028));
   body.box([k*.013,tag-.024,.0064],[.0014,k%4?.002:.004,.001],'graphiteBlue');
 }
 body.mesh(hub,surf.mat).name=j?'Relief valve':'Supply junction';
 const bars=alarm.mesh(hub,signal).geometry.getAttribute('finish');
 const tint=bars.array.slice(),stride=bars.count/9;
 let segments=-1;
 hot.ring([0,0,.0024],.0724,.0025,lit(3.4,.33,.014),eye,56,8);
 hot.turn([0,0,0],[[.034,-.042],[.055,-.038],[.062,-.024],[.0636,-.012],[.0636,-.001]],
   lit(7.1,.869,.04),eye,52);
 hot.disc(0,0,-.038,.055,.002,lit(14,6.24,1.33),48);
 hot.ring([0,0,-.028],.048,.01,lit(8,2.36,.18),eye,48,10);
 hot.mesh(hub,heat);
 const petals=[0,1,2,3].map(i=>diaphragm(hub,i,heat));
 return (age,armed,returnPressure)=>{
   const a=armed?Math.max(0,age):0,lead=j?.12:.29;
   const heatUp=ramp(-lead,0,age),rupture=ramp(0,.019,age);
   const flare=t=>a<t?0:ramp(t,t+.015,a)*Math.exp((t-a)/.13);
   const afterburn=.14*Math.exp(-a/2.76)+.65*Math.exp(-a/.27)+
     (j?0:.24*flare(.19)+.41*flare(.52)+.2*flare(1.48));
   heat.uniforms.power.value=armed?heatUp*(.36*(1-rupture)+rupture*afterburn):0;
   const start=j?-1.82:-1.33,pressure=j?returnPressure:ramp(start,-lead,age);
   // Keep the bars in a single draw. Reconstruct the reading from the
   // mission clock so that seeking backwards also resets every segment.
   const count=armed?Math.ceil(9*pressure):0;
   if(count!==segments){
     for(let k=0;k<bars.count;k++){
       const level=k<count*stride?1:.004;
       bars.setXYZ(k,level*tint[4*k],level*tint[4*k+1],level*tint[4*k+2]);
     }
     bars.needsUpdate=true;segments=count;
   }
   signal.uniforms.power.value=armed?ramp(start,start+.17,age)*
     (.35+.65*ramp(-.23,.12,Math.cos(age*16)))*(1-ramp(.017,.158,a)):0;
   petals.forEach((leaf,i)=>{
     const u=Math.max(0,a-(i%3)*.003);
     const f=ramp(0,(j?.043:.06)+i*.002,u);
     const spring=12*Math.exp(-u*14)*Math.sin(93*u+i);
     leaf.rotation.y=rad*f*([118,104,132,113][(j+i)%4]+spring);
   });
 };
}

export function manifold(ship,surf){
 const rack=group(ship);
 rack.name='Deck-mounted propellant manifold';
 pipeRack(rack,surf);
 const heads=failurePorts.map((port,i)=>burstHead(rack,surf,port,i));
 return s=>{
   rack.visible=!!s.blast&&s.distance<530;
   if(!rack.visible)return;
   heads[0](s.time-s.ignition,s.stage===6);
   heads[1](s.reliefAge,s.stage===6,s.returnPressure);
 };
}
