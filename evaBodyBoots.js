import {V,aim,bay,ramp} from './evaMotion.js';
import {Kit,group,lettering,lit} from './evaKit.js';
import {LatheGeometry,Vector2} from 'three';

// Eye-relative transports and deck frames are intentionally separate. The
// two soles stay in their stirrups while the upper body bends over the locks.
const up=V(0,1,0);
const floor=-1.059,seat=.589,spacing=.184;
const thigh=.393,shin=.385;
const joint=(side,foot,base,body)=>{
  const hip=V(side*.13,-.589,.052).applyQuaternion(body);
  const ankle=V(0,.125,.037).applyQuaternion(base).add(foot);
  const link=ankle.clone().sub(hip),span=link.length();
  link.normalize();
  const pole=V(side*.904,.077,-.433).applyQuaternion(body);
  pole.addScaledVector(link,-link.dot(pole)).normalize();
  const length=(thigh**2-shin**2+span**2)/(2*span);
  const knee=hip.clone().addScaledVector(link,length)
    .addScaledVector(pole,Math.sqrt(Math.max(0,thigh**2-length**2)));
  return {hip,knee,ankle};
};
export function footPlacement(s,body,side){
  const t=s.time,beg=s.at('boot'),age=t-beg,end=t-s.at('return');
  const delay=side<0?0:.211;
  const clamp=ramp(.665+delay,.89+delay,age)*ramp(.233,.009,end);
  const down=ramp(.112+delay,.643+delay,age)*ramp(.829,.241,end);
  const dock=ramp(2.7,3.47,t-s.at('rail',3))*ramp(.89,.256,end);
  const loose=V(side*(.166+.018*Math.sin(t*.649+side)),
    -1.252+.026*Math.cos(t*.482+2*side),-.051+.038*Math.sin(t*.531+side));
  // While travelling, tuck the toes inside the deck's clear envelope.
  // Below the bracket the body can extend only once the deck recedes.
  const floatingY=-.863+.011*Math.sin(side+t*2.31);
  loose.y=floatingY+(loose.y-floatingY)*ramp(.93,4.8,s.d);
  loose.applyQuaternion(body);
  const hover=1-down;
  const p=V(bay.x+side*(spacing+.026*hover),floor+.116*hover,
    seat+.087*hover);
  // Ramp with the travelling eye, locking only at the final station. At
  // release the deck moves away from the sole before it moves sideways.
  if(dock>0){
    p.x+=(s.eye.x-bay.x)*hover;
    p.z+=(s.eye.z-bay.z)*hover;
  }
  const fixed=s.world(p);
  const foot=loose.lerp(fixed,dock);
  const floating=body.clone().multiply(aim(6*side+3*Math.sin(t*.4),-5+3*Math.sin(t*.32+side),2*side));
  const planted=s.hull.clone().multiply(aim(3.7*side*hover,11*hover,side*2*hover));
  const base=floating.slerp(planted,dock);
  return {clamp,down,foot,base,...joint(side,foot,base,body)};
}
function legSection(parent,mat,length,w0,w1,upper){
  const fabric=new Kit(),{sin,cos,PI}=Math,phase=upper?1.42:-.72;
  const radius=(a,v)=>{
    const turn=69*v+1.91*cos(2*a+phase-7*v)+.77*sin(4*a+11*v);
    const roll=sin(turn)+.41*cos(1.87*turn)+.24*sin(2.873*turn);
    const dart=sin(3*a+v*12)+.56*cos(7*a-8*v)+.21*cos(11*a+39*v);
    const band=upper?.77:ramp(.11,.235,v);
    return w0+(w1-w0)*v+.0026+band*(.00279*roll+.0016*dart);
  };
  // A single gathered pressure shell, with bias folds tucked beneath the
  // boot bearing and the restraint at the knee. Sewn seams share its bias.
  const g=new LatheGeometry(Array.from({length:113},(_,k)=>new Vector2(1,length*k/112)),48);
  const {position:p,uv}=g.attributes;
  for(let i=0;i<p.count;i++){
    const a=uv.getX(i)*PI*2,v=uv.getY(i),r=radius(a,v);
    p.setXYZ(i,r*sin(a),v*length,r*cos(a));
    uv.setXY(i,.94*a,v*3.85);
  }
  g.computeVertexNormals();
  fabric.put(g,V(),V(1,1,1),'white');
  for(const theta of [-1.73,.42,2.44]){
    const seam=Array.from({length:69},(_,j)=>{
      const v=j/68,a=theta+.039*sin(7*v+phase),r=radius(a,v)+.0007;
      return V(r*sin(a),v*length,r*cos(a));
    });
    fabric.hose(seam,.0019,'pale',92,6);
  }
  if(!upper){
    const cuff=(at,r,paint,width)=>fabric.line([0,at,0],[0,at+width,0],r,paint,32);
    cuff(.031,.098,'rubber',.054);
    cuff(.039,.101,'steel',.014);cuff(.056,.102,'alloy',.009);
    cuff(.069,.101,'steel',.006);
    cuff(.139,.10,'red',.019);cuff(.134,.098,'oxide',.004);
    cuff(.159,.10,'satin',.004);cuff(.166,.1,'red',.003);
    cuff(.075,.098,'white',.021);cuff(.096,.097,'ti',.0025);
    for(let i=0;i<10;i++){
      const a=i*Math.PI/5;
      fabric.line([.101*Math.cos(a),.042,.101*Math.sin(a)],[.101*Math.cos(a),.056,.101*Math.sin(a)],.0035,'nickel');
    }
  }
  return fabric.mesh(parent,mat);
}
function boot(parent,mat){
  const foot=new Kit();
  foot.box([0,.018,-.014],[.176,.036,.343],'rubber',.012);
  for(let j=0;j<9;j++)foot.box([0,.006,-.157+.035*j],[.16,.012,.021],'ink',.005);
  foot.box([0,.039,-.014],[.176,.017,.338],'graphite',.008);
  foot.box([0,.064,-.013],[.143,.074,.312],'fog',.032);
  foot.box([0,.068,-.14],[.16,.067,.101],'steel',.02);
  foot.box([0,.075,-.119],[.155,.074,.105],'white',.025);
  foot.ball([0,.087,.016],[.074,.073,.128],'ice',22);
  foot.line([0,.071,.037],[0,.178,.037],.076,'pearl',32,.088);
  for(let j=0;j<4;j++)foot.box([0,.111+.006*j,-.092+j*.019],[.142,.011,.013],'strap',.005);
  for(const a of [-1,1]){
    foot.box([a*.072,.076,.112],[.017,.086,.062],'alloy',.007);
    foot.box([a*.071,.071,-.03],[.016,.057,.081],'ink',.008);
    foot.box([a*.077,.097,-.043],[.014,.024,.049],'steel',.004);
  }
  for(let j=-2;j<=2;j++)foot.box([j*.021,.113,-.136],[.009,.003,.025],'ceramic');
  foot.box([0,.134,-.038],[.119,.013,.027],'red',.006);
  foot.box([.022,.143,-.038],[.041,.009,.034],'alloy',.004);
  foot.box([.022,.149,-.038],[.027,.004,.023],'ink',.002);
  return foot.mesh(parent,mat);
}
function station(deck,frame,surf,side){
  const {mat,make}=surf;
  const x=bay.x+spacing*side,led=make(),jaw=[];
  frame.box([x,-1.191,.686],[.332,.061,.687],'navy',.012);
  frame.box([x,-1.145,seat],[.301,.056,.551],'steel',.012);
  frame.box([x,-1.099,seat],[.207,.046,.397],'dark',.012);
  for(let k=0;k<5;k++)frame.box([x,floor-.009,seat-.151+k*.071],[.16,.018,.032],'rubber',.005);
  frame.box([x,-1.079,seat-.2],[.174,.067,.022],'ink',.005);
  for(const a of [-1,1]){
    frame.box([x+.13*a,-1.09,seat-.023],[.063,.072,.202],'graphite',.012);
    for(let j=0;j<4;j++)frame.box([x+a*.131,-1.052,seat-.098+j*.048],[.054,.007,.019],'ink');
    frame.line([x+.088*a,-1.063,seat+.044],[x+.15*a,-1.063,seat+.044],.0075,'alloy',12);
    const jawKit=new Kit();
    jawKit.box([0,0,0],[.027,.09,.128],'honey',.007);
    jawKit.box([-.012*a,.042,0],[.047,.02,.129],'alloy',.006);
    jawKit.box([-.017*a,.053,0],[.033,.007,.081],'honey',.003);
    for(let j=-1;j<=1;j++)jawKit.box([-.016*a,.0576,j*.02],[.032,.002,.008],'ink');
    jawKit.bolt(0,.021,.065,.009);
    jaw.push({a,mesh:jawKit.mesh(deck,mat)});
  }
  // Twin status windows on the keeper change separately after each lock.
  frame.box([x,-1.084,seat-.234],[.241,.071,.073],'ink',.008);
  const status=new Kit();
  for(const a of [-1,1]){
    status.box([x+.082*a,-1.045,seat-.234],[.052,.009,.031],lit(.13,5.83,1.21),.003);
    frame.box([x+.082*a,-1.047,seat-.234],[.064,.005,.038],'ceramic',.002);
  }
  status.mesh(deck,led);
  lettering(deck,[x,-1.046,seat-.234],.088,.031,side<0?'L   01':'R   02','#ffe3b4',0,aim(0,-90));
  return lock=>{
    led.uniforms.power.value=.001+1.2*ramp(.88,1,lock);
    for(const {mesh,a} of jaw){
      mesh.position.set(x+a*(.151-.032*lock),-1.025-.018*lock,seat-.024);
      mesh.rotation.z=a*(lock-1)*.33;
    }
  };
}
function suitLeg(deck,scene,frame,surf,side){
  const mount=station(deck,frame,surf,side);
  const parent=group(scene),{mat}=surf;
  const shoe=boot(parent,mat),calf=legSection(parent,mat,shin,.085,.103,false);
  const upper=legSection(parent,mat,thigh,.106,.117,true);
  const knee=new Kit();
  knee.ball([0,0,0],[.112,.115,.113],'fog',18);
  knee.box([0,0,-.073],[.153,.171,.076],'rubber',.031);
  knee.box([0,0,-.089],[.147,.15,.062],'bone',.029);
  for(const k of [-1,0,1])knee.box([0,k*.031,-.119],[.103,.009,.012],'strap',.005);
  const pad=knee.mesh(parent,mat);
  const orient=(mesh,a,b,basis)=>{
    mesh.position.copy(a);
    mesh.quaternion.setFromUnitVectors(up.clone().applyQuaternion(basis),b.clone().sub(a).normalize()).multiply(basis);
  };
  return (s,shot,visible)=>{
    const {foot,base,hip,knee,ankle,clamp}=footPlacement(s,shot.qBody,side);
    mount(clamp);
    parent.visible=visible;
    if(!visible)return;
    shoe.position.copy(foot);shoe.quaternion.copy(base);
    orient(calf,ankle,knee,base);
    orient(upper,knee,hip,shot.qBody);
    pad.position.copy(knee);pad.quaternion.copy(shot.qBody);
  };
}
export function evaBoots(deck,scene,frame,surf){
  const legs=[-1,1].map(side=>suitLeg(deck,scene,frame,surf,side));
  return (s,shot)=>{
    const visible=up.clone().applyQuaternion(shot.qBody).dot(V(0,0,-1).applyQuaternion(shot.qHead))<-.029;
    for(const leg of legs)leg(s,shot,visible);
  };
}
