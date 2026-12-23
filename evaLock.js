import {Shape,Path,ExtrudeGeometry,Mesh,CircleGeometry,MeshBasicMaterial,DoubleSide} from 'three';
import {Kit,group,lit} from './evaKit.js';
import {V,Q,aim,rad,clamp,ramp,windowAt} from './evaMotion.js';
import {rx,ry,rz,PI,eye,mark,barcode,stencil,rule,arrow,darkInk,softInk,paper,saffron,handHold,indicator,recess,flange} from './evaFoundry.js';

const cy=-.148;
const port=[-.443,.153], bore=.177;

function half(b,side,x0,x1,y,h,r,z,depth,edge,paint,hole=false){
  const x=side===1?x0:-x1,w=x1-x0,a=y-.5*h;
  const f=new Shape();
  f.moveTo(x+r,a);
  f.lineTo(x+w-r,a);f.quadraticCurveTo(x+w,a,x+w,a+r);
  f.lineTo(x+w,a+h-r);f.quadraticCurveTo(x+w,a+h,x+w-r,a+h);
  f.lineTo(x+r,a+h);f.quadraticCurveTo(x,a+h,x,a+h-r);
  f.lineTo(x,a+r);f.quadraticCurveTo(x,a,x+r,a);f.closePath();
  if(hole&&side===-1){
    const glass=new Path();
    glass.absarc(port[0],port[1],bore+.012,0,2*PI,true);f.holes.push(glass);
  }
  const mesh=new ExtrudeGeometry(f,{depth,curveSegments:18,bevelThickness:edge,bevelSize:edge,bevelSegments:3});
  b.put(mesh,[0,0,z],V(1,1,1),paint);
}
function portLight(left,surf,b){
 const [x,y]=port,light=surf.make(),bulb=new Kit();
 // Real through aperture in every layer of both pressure shells. Both
 // panes are shaded after the exterior. The reply is a physical lamp
 // behind a lower light pipe so the radiator remains visible through it.
 flange(b,x,y,.115,.251,20,72);
 b.turn([x,y,0],[[.189,-.115],[.189,.142],[.178,.157],[.169,.154],[.164,.137],[.164,-.097],[.182,-.115],[.189,-.115]],'blackMetal',eye,72);
 b.ring([x,y,.142],.165,.0042,'satin',eye,72,6);
 b.ring([x,y,.153],.179,.0036,'rubber',eye,72,6);
 b.ring([x,y,-.107],.189,.011,'inox',eye,64,6);
 b.ring([x,y,.117],.26,.0058,'dark',eye,64,6);
 for(const k of [-1,1]){
    b.panel([x+k*.153,y,.128],[.028,.129,.029],'ti',.013,.005);
    b.panel([x+k*.153,y,.144],[.018,.076,.004],'porous',.008,.001,eye,3);
 }
 b.panel([x,y-.129,.129],[.155,.059,.042],'blackMetal',.024,.009);
 b.panel([x,y-.127,.151],[.129,.04,.007],'enamel',.018,.002);
 for(let k=-2;k<=2;k++){
   const a=x+k*.021;
   b.ring([a,y-.127,.155],.009,.001,'satin',eye,16,5);
   bulb.disc(a,y-.127,.155,.008,.003,lit(7.8,8.9,10),18);
 }
 bulb.mesh(left,light);
 const pane=new Mesh(new CircleGeometry(.164,64),new MeshBasicMaterial({color:0x628392,opacity:.103,depthWrite:false,transparent:true,side:DoubleSide}));
 pane.position.set(x,y,.123);pane.userData.pane=true;left.add(pane);
 const inner=pane.clone();inner.position.z=-.049;left.add(inner);
 return {light,pane,inner};
}
// The equalisation gauge and the four cam witnesses are mechanically
// attached to their own leaf. The gauge reports relative pressure only.
function pressureGauge(left,surf,b){
 const x=port[0],y=-.177;
 b.panel([x,y,.111],[.455,.099,.019],'pale',.026,.005);
 b.panel([x,y,.121],[.427,.08,.013],'ti',.021,.004);
 b.panel([x,y,.127],[.403,.068,.009],'blackMetal',.017,.003);
 b.bezel([x,y,.131],[.398,.065,.005],'inox',.016,.001,.003,eye,4);
 for(const sign of [-1,1])b.bolt(x+.214*sign,y,.121,.0068);
 mark(left,surf,[x,y,.132],.382,.051,(c,w,h)=>{
    const text='#e1e4de';
    rule(c,0,0,w,h,'#151e27');
    stencil(c,'ΔP',w*.025,.488*h,.474*h,text,'left',700,w*.137,2);
    rule(c,.163*w,.09*h,2,.82*h,'#9ba9b0');
    for(let i=0;i<=20;i++){
      const u=w*(.206+.037*i),f=i%5===0;
      rule(c,u,.478*h,f?4:2,h*(f?.269:.127),text);
    }
    stencil(c,'0',w*.206,.229*h,h*.264,text,'center');
    stencil(c,'50',w*.576,.229*h,h*.264,text,'center');
    stencil(c,'100 %',w*.935,.229*h,h*.264,text,'center');
    rule(c,.192*w,.821*h,.766*w,.083*h,'#526571');
    rule(c,.192*w,.821*h,.08*w,.083*h,'#71ccaf');
    rule(c,.827*w,.821*h,.131*w,.083*h,'#ea9153');
 },'enamel');
 const cursor=new Kit();
 cursor.panel([0,0,0],[.012,.027,.003],'ochre',.003,.001);
 cursor.box([0,.001,.0015],[.003,.02,.0007],'bone');
 const needle=cursor.mesh(left,surf.mat,[x,y-.009,.1342]);
 return vent=>needle.position.x=x+.382*(.446-.74*ramp(.455,1.263,vent));
}
function door(leaf,side,surf,status,seal,locks){
 const b=new Kit(),x=side;
 half(b,x,.012,1.32,cy,2.824,.065,-.084,.147,.009,'blackMetal',true);
 half(b,x,.033,1.294,cy,2.718,.096,-.095,.012,.005,'pale',true);
 half(b,x,.047,1.276,cy,2.719,.092,.061,.033,.009,'satin',true);
 half(b,x,.066,1.268,cy,2.68,.102,.091,.009,.006,'white',true);
 b.panel([x*.032,cy,.086],[.048,2.668,.042],'ti',.018,.006);
 b.panel([x*.038,cy,.11],[.018,2.646,.012],'blackMetal',.008,.003);
 b.panel([x*.011,cy,.067],[.016,2.635,.039],'rubber',.007,.003);
 b.box([x*.006,cy,.003],[.012,2.778,.113],'ink');
 // An enclosed pair of pressure dogs transmits load into each jamb.
 for(const s of [-1,1]){
   const y=cy+s*.636;
   b.panel([x*.642,y,.111],[1.117,.174,.027],'pale',.038,.007);
   b.panel([x*.643,y,.123],[1.086,.133,.016],'graphiteBlue',.052,.005);
   b.panel([x*.638,y,.13],[1.062,.111,.016],'satin',.052,.004);
   b.panel([x*.738,y,.138],[.742,.039,.009],'blackMetal',.019,.003);
   b.box([x*.7,y,.143],[.586,.006,.002],'steel');
   b.disc(x*.238,y,.134,.113,.032,'blackMetal',48);
   b.disc(x*.238,y,.149,.099,.016,'satin',48);
   b.disc(x*.238,y,.159,.082,.014,'ti',48);
   b.ring([x*.238,y,.166],.078,.003,'inox',eye,48,6);
   const arm=new Kit();
   arm.disc(0,0,.168,.051,.013,'dark',12);
   arm.disc(0,0,.174,.031,.006,'enamel',6);
   arm.ring([0,0,.175],.043,.0026,'inox',eye,36,6);
   arm.disc(0,0,.1777,.021,.0041,'steel',6);
   arm.disc(0,0,.18,.012,.0026,'blackMetal',6);
   arm.panel([0,.055,.1705],[.015,.035,.005],'blackMetal',.006,.001);
   arm.panel([0,.058,.1732],[.007,.021,.0016],'ochre',.002,.0005);
   const hand=arm.mesh(leaf,surf.mat,[x*.238,y,0]);
   locks.push({hand,x});
   for(let k=0;k<14;k++){
     const theta=PI*(k-6.5)/18;
     b.box([x*.238+.066*Math.sin(theta),y+.066*Math.cos(theta),.1669],[.0028,k%3?.005:.011,.0023],k===6?'ochre':'blackMetal',0,rz(-theta/rad));
   }
   for(let h of [-1,1]){
     const u=x*(.747+.318*h);
     b.panel([u,y,.14],[.118,.072,.008],'ti',.028,.002,eye,3);
     b.disc(u,y,.144,.023,.004,'blackMetal',22);
     b.bolt(u,y,.146,.012);
     for(const t of [-1,1])b.bolt(u+.043*t,y,.144,.005);
   }
   b.line([x*.486,y,.144],[x*.983,y,.144],.008,'inox',16);
   for(let j=0;j<4;j++){
     const a=x*(.501+.146*j);
     b.line([a-.017,y,.145],[a+.017,y,.145],.011,'ti',14);
     b.line([a-.008,y,.145],[a+.008,y,.145],.0117,'blackMetal',14);
   }
   for(let j=0;j<8;j++){
     const a=(j+.5)*PI*.25;
     b.bolt(x*.238+Math.cos(a)*.09,y+Math.sin(a)*.09,.157,.0045);
   }
   b.panel([x*.122,y,.128],[.101,.052,.139],'ti',.017,.01);
   b.line([x*.103,y,.164],[x*.155,y,.164],.011,'satin',14);
   b.panel([x*.817,cy+s*.96,.11],[.714,.288,.014],'pearl',.047,.004);
   recess(b,[x*.807,cy+s*.964,.119],.611,.193,.008,.032,'vent','ti');
   for(let j=0;j<4;j++){
      const a=cy+s*(.183+.076*j);
      b.panel([x*.089,a,.108],[.02,.058,.004],j===0?'ochre':'dark',.009,.001,eye,3);
   }
 }
 b.panel([x*.857,cy+.032,.106],[.171,.842,.015],'mist',.074,.006);
 b.panel([x*.857,cy+.033,.116],[.133,.78,.018],'blackMetal',.064,.007);
 b.panel([x*.857,cy+.032,.127],[.098,.708,.012],'graphite',.048,.005);
 for(let t of [-1,1]){
    const y=cy+.033+.249*t;
    b.disc(x*.857,y,.142,.05,.021,'ti',24);
    b.disc(x*.857,y,.167,.027,.044,'inox',24);
    b.ball([x*.857,y,.191],.023,'satin',18);
 }
 b.line([x*.857,cy-.217,.191],[x*.857,cy+.282,.191],.022,'inox',24);
 b.line([x*.857,cy-.166,.191],[x*.857,cy+.223,.191],.023,'ochre',24);
 for(const v of [-1,1]){
    const y=cy+.033+.249*v;
    b.ring([x*.857,y,.152],.04,.003,'inox',eye,30,5);
    b.line([x*.857,y-.03*v,.191],[x*.857,y-.043*v,.191],.0239,'ti',24);
    b.line([x*.857,y-.036*v,.191],[x*.857,y-.039*v,.191],.0244,'blackMetal',24);
 }
 for(const sign of [-1,1]){
   // Flush stamped web and the spring catches for the side filters.
   const y=cy+.035+sign*.241;
   for(const t of [-1,1])b.bolt(x*.857+.055*t,y,.1245,.006);
   b.panel([x*1.174,y,.11],[.034,.223,.009],'pale',.016,.003,eye,3);
   b.panel([x*1.174,y,.115],[.009,.153,.004],'ti',.004,.001,eye,3);
   for(const t of [-1,1])b.bolt(x*1.174,y+.091*t,.1147,.005);
 }
 mark(leaf,surf,[x*.993,.345,.1064],.242,.035,(c,w,h)=>{
   stencil(c,side>0?'2   /   PRESSURE SEAL':'1   /   PRESSURE SEAL',w*.5,h*.5,.48*h,softInk,'center',600,w*.99,2);
 },'white');
 for(const sign of [-1,1])for(let i=0;i<3;i++){
   const y=cy+.033+sign*(.139+.016*i);
   b.line([x*.857,y-.003,.191],[x*.857,y+.003,.191],.0233,'dark',20);
 }
 // The strip is attached to the moving door leaf. Nothing is drawn down
 // the centreline once the two halves separate.
 b.panel([x*.131,cy-.042,.108],[.023,.71,.005],'blackMetal',.011,.001);
 seal.panel([x*.131,cy-.042,.111],[.008,.654,.003],lit(6.2,.34,.031),.004,.0009);
 for(const y of [-.612,.383])for(const j of [.132,.711,1.104])b.bolt(j*x,y,.107,.009);
 for(let j=0;j<2;j++){
    const y=-.056-j*.278;
    b.panel([x*1.054,y,.108],[.141,.253,.011],'pale',.027,.003);
    recess(b,[x*1.054,y,.116],.111,.201,.008,.019,'porous','ti');
    for(let t of [-1,1]){
      b.bolt(x*1.054,y+t*.111,.114,.006);
      b.panel([x*1.054,y+t*.05,.12],[.105,.009,.006],'satin',.004,.002,eye,3);
    }
 }
 b.panel([x*.445,-.325,.106],[.486,.161,.013],'pearl',.031,.005);
 b.panel([x*.445,-.325,.114],[.448,.133,.007],'pale',.021,.002);
 const id=side>0?'OUTBOARD':'INTERLOCK';
 if(side===1){
   b.panel([.443,.157,.107],[.553,.407,.011],'mist',.032,.003);
   b.panel([.443,.157,.113],[.54,.394,.007],'pearl',.027,.002);
   for(const j of [-1,1])for(const k of [-1,1])b.bolt(.443+.251*j,.157+.173*k,.1167,.0054);
   mark(leaf,surf,[.443,.157,.117],.491,.341,(c,w,h)=>{
     stencil(c,'AIRLOCK    /    OUTBOARD',w*.02,h*.086,h*.065,darkInk,'left',600,.954*w,8);
     rule(c,.022*w,h*.181,.954*w,3,darkInk);
     stencil(c,'EVA',w*.001,h*.44,h*.308,darkInk,'left',700,.46*w);
     stencil(c,'02',w*.959,h*.44,h*.322,'#435665','right',400,.43*w);
     rule(c,.022*w,h*.673,.954*w,3,darkInk);
     rule(c,.022*w,h*.763,.017*w,h*.138,saffron);
     stencil(c,'PUSH TO VENT',w*.077,h*.795,h*.064,darkInk,'left',600,.523*w,2);
     stencil(c,'DECK   /   2.04',w*.077,h*.886,h*.047,softInk,'left',500,.523*w,3);
     barcode(c,.707*w,h*.776,.269*w,h*.125);
   },'pearl');
   mark(leaf,surf,[.445,-.326,.118],.396,.112,(c,w,h)=>{
     arrow(c,w*.819,h*.497,.25*w,.409*h);
     stencil(c,'OPEN',w*.056,h*.51,h*.432,darkInk,'left',600,.565*w,8);
   },'pale');
 }else{
   mark(leaf,surf,[-.445,-.325,.118],.414,.118,(c,w,h)=>{
     rule(c,w*.019,h*.177,w*.022,h*.646,saffron);
     stencil(c,'CAUTION   ΔP',w*.082,h*.368,.355*h,darkInk,'left',700,.903*w,3);
     stencil(c,'VERIFY  ZERO  PRESSURE',w*.084,h*.739,.18*h,darkInk,'left',600,.9*w,4);
   },'pale');
 }
 const led=new Kit();
 led.panel([x*.038,cy,.117],[.005,1.715,.002],lit(.406,.798,1),.002,.0004);led.mesh(leaf,status);
 const bulb=side===-1?portLight(leaf,surf,b):null;
 if(bulb)bulb.gauge=pressureGauge(leaf,surf,b);
 b.mesh(leaf,surf.mat);
 return bulb;
}

// Removable return-air filters on each side of the inner pressure liner.
// Build in the tangent plane of the cassette, then place in the liner
// batch. The front lamp diffuser has its own landing above the filters.
function returnAir(b,center,facing,side){
 const start=b.xyz.length;
 b.panel([0,0,.002],[.741,.32,.009],'mist',.045,.003);
 b.panel([0,0,.008],[.73,.309,.01],'pearl',.041,.003);
 b.bezel([0,0,.013],[.715,.294,.008],'satin',.038,.002,.005);
 for(const k of [-1,1]){
   for(const s of [-1,1])b.bolt(k*.328,s*.118,.0134,.007);
   const x=-side*.157;
   recess(b,[x,k*.058,.018],.289,.095,.011,.022,'vent','ti');
   for(const s of [-1,1])b.panel([x+s*.081,k*.058,.022],[.009,.085,.004],'satin',.004,.001);
 }
 const x=side*.158;
 b.panel([x,0,.016],[.291,.211,.008],'graphiteBlue',.033,.002);
 b.panel([x,0,.02],[.28,.2,.009],'mist',.029,.003);
 b.panel([x,0,.024],[.264,.185,.009],'pearl',.024,.003);
 b.panel([x,0,.029],[.178,.061,.009],'ti',.024,.003);
 b.panel([x,0,.032],[.168,.05,.008],'blackMetal',.022,.002);
 b.panel([x,0,.036],[.125,.018,.009],'satin',.008,.003);
 b.box([x+side*.044,0,.0407],[.01,.012,.001],'ochre');
 for(const s of [-1,1]){
   b.disc(x+s*.107,0,.029,.012,.004,'steel',24);
   b.bolt(x+s*.107,0,.031,.009);
 }
 const v=V();
 for(let i=start;i<b.xyz.length;i+=3){
   v.fromArray(b.xyz,i).applyQuaternion(facing).add(center).toArray(b.xyz,i);
   v.fromArray(b.N,i).applyQuaternion(facing).toArray(b.N,i);
 }
}
export function airlock(ship,surf){
 const {make,mat}=surf,pod=group(ship,[8,0,1.84]);
 const left=group(pod),right=group(pod),status=make(),breach=make(),roomLight=make();
 const locks=[],seam=new Kit(),seamR=new Kit(),reply=door(left,-1,surf,status,seam,locks);
 door(right,1,surf,status,seamR,locks);seam.mesh(left,breach);seamR.mesh(right,breach);
 // The outboard shell and cabin liner are separate. Open jamb pockets
 // span the entire translation of the two door leaves.
 const liner=new Kit(),strips=new Kit();
 liner.bezel([0,cy,-.171],[5.512,3.141,.13],'satin',1.047,.019,.291,eye,12);
 liner.bezel([0,cy,-.214],[3.107,3.143,.086],'pearl',1.103,.019,.277,eye,12);
 liner.bezel([0,cy,-.246],[2.662,2.816,.065],'blackMetal',.982,.011,.074,eye,12);
 for(const side of [-1,1]){
    liner.panel([side*2.004,cy,-.159],[1.484,3.062,.086],'pearl',.338,.023);
    liner.panel([side*2.088,cy,.345],[1.399,3.061,.218],'pearl',.334,.047);
    liner.panel([side*2.748,cy,.081],[.1,2.519,.617],'ti',.047,.013);
    liner.line([side*1.486,cy-1.434,.056],[side*2.543,cy-1.434,.056],.073,'steel',16);
 }
 liner.bezel([0,cy,.278],[3.169,3.231,.108],'blackMetal',1.206,.018,.349,eye,12);
 liner.bezel([0,cy,.321],[3.066,3.132,.09],'pale',1.184,.018,.267,eye,12);
 liner.bezel([0,cy,.364],[2.909,3.019,.069],'white',1.11,.013,.163,eye,12);
 liner.bezel([0,cy,.4],[2.73,2.834,.036],'ti',1.022,.008,.062,eye,12);
 liner.bezel([0,cy,.411],[2.729,2.834,.025],'blackMetal',1.022,.007,.044,eye,12);
 strips.bezel([0,cy,.424],[2.714,2.818,.006],lit(.68,1.14,1.46),1.017,.001,.013,eye,12);
 // Continuous pressure cylinder overlaid with removable 36 degree liner
 // segments. Segment joints have a small expansion gap.
 const R=1.55;
 liner.turn([0,cy,0],[[R+.018,.38],[R+.018,3.92],[R-.108,3.92],[R-.108,.38],[R+.018,.38]],'dark',eye,80);
 for(let j=0;j<10;j++){
   const a=j*PI/5,ang=rz(a/rad);
   const pt=(x,y,z)=>V(x,y,z).applyQuaternion(ang).add(V(0,cy,0));
   for(let k=0;k<3;k++){
     const z=.984+k*1.089;
     liner.turn([0,cy,0],[[1.572,z-.53],[1.588,z-.501],[1.588,z+.492],[1.577,z+.539],[1.429,z+.539],[1.405,z+.516],[1.405,z-.513],[1.429,z-.53],[1.572,z-.53]],k%2?'white':'pearl',eye,12,a-PI/10+.003,PI/5-.006);
     const g=ang.clone().multiply(rx(-90));
     // A flat face must fit inside the chord at *both* edges. Keep the
     // panel and the rib ends clear of the curved wall behind them.
     const pad=(x,y)=>pt(x,y+.023,z);
     liner.panel(pad(0,-1.406),[.693,.945,.057],'mist',.088,.007,g,6);
     liner.panel(pad(0,-1.391),[.677,.926,.043],j===0?'graphiteBlue':'pearl',.081,.012,g,6);
     if(j%2){
       liner.panel(pad(.245,-1.367),[.103,.811,.016],'satin',.051,.005,g,7);
       liner.panel(pad(.245,-1.357),[.092,.798,.013],'blackMetal',.046,.005,g,7);
       strips.panel(pad(.245,-1.348),[.053,.723,.009],lit(1.13,1.63,1.95),.026,.004,g,7);
     }
     if((j===3||j===7)&&k===1){
       const side=j===3?1:-1;
       returnAir(liner,pad(-.043,-1.3695),g.clone().multiply(rz(-90*side)),side);
     }
   }
   for(let z of [.462,1.542,2.632,3.728]){
     liner.panel(pt(0,-1.379,z),[.827,.068,.106],'mist',.029,.007,ang.clone().multiply(rx(-90)),5);
   }
 }
 for(const z of [.462,1.537,2.621,3.746]){
    liner.ring([0,cy,z],1.58,.035,'ti',eye,72,6);
    // Keep the backing hoop behind the tangent rib across its full arc.
    liner.ring([0,cy,z],1.44,.019,'satin',eye,96,6);
 }
 liner.disc(0,cy,3.911,1.551,.209,'pearl',72);
 for(const [r,z,c] of [[1.136,3.798,'ti'],[1.059,3.757,'blackMetal'],[.93,3.733,'white'],[.405,3.702,'satin'],[.373,3.67,'dark'],[.343,3.654,'shade']]){
    liner.disc(0,cy,z,r,.045,c,64);
    liner.ring([0,cy,z-.02],r,.014,'inox',eye,64,6);
 }
 liner.mesh(pod,mat);strips.mesh(pod,roomLight);
 return s=>{
   pod.visible=s.distance<460;if(!pod.visible)return;
   left.position.x=-s.door*1.325;right.position.x=-left.position.x;
   reply.gauge(s.vent);
   for(const {hand,x} of locks)hand.rotation.z=x*(.88-1.76*ramp(1.26,1.38,s.vent));
   const wake=ramp(1.86,5.9,s.time),alert=windowAt(.91,1.24,3.73,5.12,s.vent);
   roomLight.uniforms.power.value=wake*(1-.71*s.door);
   status.uniforms.power.value=.87*wake*(1-.93*alert);
   reply.light.uniforms.power.value=.008+4.05*s.reply;
   reply.pane.material.opacity=.093*ramp(4,9,s.time);
   breach.uniforms.power.value=alert;
 };
}
