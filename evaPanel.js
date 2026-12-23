import {V,Q,aim,rad,ramp,windowAt,panel} from './evaMotion.js';
import {Kit,lit,group} from './evaKit.js';
import {eye,rx,rz,PI,mark,badge,barcode,rule,stencil,arrow,darkInk,paper,saffron,recess,handHold,flange,indicator} from './evaFoundry.js';

// One etched overlay across both white cheeks. Keeping it in housing
// coordinates leaves the connector well, lamps and moving knobs clear.
function panelLegend(root,surf){
 mark(root,surf,[0,0,.02282],.422,.274,(c,w,h)=>{
   c.translate(w/2,h/2);
   const s=w/422,grey='#587181';
   const print=(t,x,y,height,max,colour=darkInk)=>stencil(c,t,x*s,-y*s,height*s,colour,'center',700,max*s,1);
   const line=(x,y,l,t=.9,col=grey)=>rule(c,x*s,-y*s,l*s,t*s,col);
   for(const [x,y,l] of [[-195,96,124],[93,96,105],[-186,-111,116],[96,-111,102]])line(x,y,l);
   print('BAY  LOCK',-125,111,14,108);
   print('STATUS',146,111,14,92);
   print('2.4 N·m',-124,-123,10,78);
   print('PWR',150,-123,11,65);
   print('28 V DC',151,-10,9,72);
   line(99,-6,18);line(184,-6,14);
   for(let j=0;j<7;j++){
     const x=-163+13*j;
     line(x-1,56,2,3);line(x-1,26,2,3);
   }
   print('0',-178,40,8,7);print('1',-71,40,8,7);
   c.strokeStyle=grey;c.lineWidth=1.5*s;
   c.beginPath();c.arc(-124*s,44*s,64*s,.11,2.51);c.stroke();
   for(const a of [0,2.61]){
     c.save();c.translate(-124*s,44*s);c.rotate(a);
     c.fillStyle=darkInk;c.beginPath();c.moveTo(60*s,0);
     c.lineTo(67*s,-3.6*s);c.lineTo(67*s,3.6*s);c.fill();c.restore();
   }
   print('I',-190,-86,10,7);
   line(-197,87,3,15,saffron);line(96,87,3,13,saffron);
 },'white');
 mark(root,surf,[.176,.058,.0287],.037,.062,(c,w,h)=>{
    stencil(c,'FAULT',w*.5,.209*h,.168*h,paper,'center',700,w*.95,3);
    rule(c,.08*w,.49*h,.84*w,4,'#8295a0');
    stencil(c,'RUN',w*.5,.809*h,.166*h,paper,'center',700,w*.856,5);
 },'graphiteBlue');
}

// The keyed card is fully out of its guide before moving sideways.
// Its 113 mm stroke clears the paddle before either card travels sideways.
function cartridge(parent,surf,bad){
 const root=group(parent),b=new Kit(),skin=bad?'pale':'white';
 b.panel([0,0,-.009],[.105,.151,.066],'ti',.012,.003);
 b.panel([0,0,.017],[.11,.155,.015],'blackMetal',.014,.004);
 b.panel([0,0,.025],[.106,.151,.013],skin,.012,.003);
 b.bezel([0,0,.031],[.097,.138,.004],'satin',.01,.001,.003);
 b.panel([0,0,.0313],[.091,.132,.003],'pearl',.007,.0011);
 for(const side of [-1,1]){
   b.box([side*.052,0,-.016],[.004,.125,.037],'dark');
   b.box([side*.054,0,-.023],[.001,.102,.008],'brass');
   for(const y of [-.057,.057])b.bolt(.037*side,y,.033,.0042);
   // Outward flared brackets give gloved fingers 116 mm free width.
   b.line([.042*side,0,.031],[.065*side,0,.052],.008,'satin',16);
   b.line([.065*side,0,.052],[.065*side,0,.081],.0078,'inox',16);
   b.ball([.065*side,0,.052],.008,'satin',12);
   b.ball([.065*side,0,.081],.008,'satin',12);
   b.panel([0,side*.045,-.045],[.092,.027,.01],'blackMetal',.006,.003);
   for(let i=-5;i<=5;i++)b.disc(i*.007,side*.045,-.0515,.00186,.005,'brass',8);
 }
 for(let j=0;j<7;j++)b.box([0,.025-j*.008,-.04],[.107,.0015,.004],'satin');
 b.line([-.065,0,.081],[.065,0,.081],.0077,'inox',20);
 b.line([-.052,0,.081],[.052,0,.081],.0084,bad?'ochre':'graphiteBlue',24);
 for(const sign of [-1,1]){
   const x=.052*sign;
   b.line([x-.0023,0,.081],[x+.0023,0,.081],.0089,'ti',24);
   b.panel([.04*sign,0,.034],[.013,.029,.005],'blackMetal',.005,.0014);
   for(let j=0;j<2;j++){
     const u=sign*(.041+.005*j);
     b.line([u-.0009,0,.081],[u+.0009,0,.081],.00856,'ink',24);
   }
 }
 b.mesh(root,surf.mat);
 badge(root,surf,[0,.031,.0332],.076,.032,'TVC   02',bad?'A     /    0416  H':'B    /    RESERVE');
 mark(root,surf,[0,-.036,.0332],.074,.043,(c,w,h)=>{
   stencil(c,bad?'A':'B',w*.017,h*.635,h*.71,darkInk);
   barcode(c,w*.414,h*.347,w*.55,h*.28);
   stencil(c,bad?'01742A':'01742B',w*.414,h*.807,h*.184,darkInk,'left',600,w*.55,7);
 },'pearl');
 return root;
}
function serviceHousing(root,surf){
 const b=new Kit();
 // Extruded rim around a through slot. The board at the bottom of the
 // recess terminates the guide rails, with two keyed banks of sockets.
 b.panel([0,0,-.177],[.559,.403,.103],'graphite',.057,.018);
 b.panel([0,0,-.112],[.562,.405,.068],'satin',.055,.012);
 b.panel([0,0,-.077],[.549,.389,.037],'carbon',.047,.009);
 b.bezel([0,0,-.026],[.553,.393,.089],'white',.052,.011,.037);
 b.bezel([0,0,.016],[.477,.308,.01],'blackMetal',.035,.002,.012);
 b.panel([0,0,-.061],[.467,.301,.006],'graphite',.029,.002);
 for(const side of [-1,1]){
   const x=side===1?.149:-.134,w=side===1?.139:.166;
   b.panel([x,0,-.017],[w,.283,.071],'pale',.021,.005);
   b.panel([x,0,.017],[w-.006,.276,.011],'white',.017,.0032);
   b.panel([.013,side>0?.115:-.125,-.018],[.121,side>0?.05:.03,.069],'mist',.011,.006);
   b.panel([.013,side>0?.113:-.125,.017],[.119,side>0?.049:.03,.012],'graphiteBlue',.009,.002);
   b.panel([.013+.059*side,-.006,-.012],[.007,.16,.062],'blackMetal',.003,.002);
   b.line([side*.0567+.013,-.062,-.043],[side*.0567+.013,-.062,.023],.0012,'brass',9);
   b.line([side*.0567+.013,.036,-.043],[side*.0567+.013,.036,.023],.0012,'brass',9);
   for(const y of [-.159,.159])b.bolt(side*.233,y,.019,.006);
   for(const y of [-.123,.122])b.bolt(side*.202,y,.0229,.0047);
   const y=-.024+side*.045;
   b.panel([.013,y,-.0566],[.096,.032,.00285],'enamel',.007,.0008);
   b.bezel([.013,y,-.054],[.094,.03,.003],'satin',.006,.0007,.002,eye,3);
   for(let j=-5;j<=5;j++){
     b.disc(.013+j*.007,y,-.0548,.00249,.00149,'brass',12);
     b.disc(.013+j*.007,y,-.054,.00155,.0003,'ink',10);
   }
   for(const j of [-1,1])b.box([.013+.052*j,y,-.054],[.004,.025,.006],'ti');
 }
 b.panel([.013,-.108,-.022],[.134,.012,.074],'dark',.005,.002);
 b.panel([.013,.079,-.022],[.128,.017,.074],'ti',.004,.002);
 // The slot itself is offset down 24 mm, so both dog stops are relieved.
 // Individual lock cover pads sit outside the sweep of the door.
 b.panel([-.25,-.034,.032],[.044,.247,.037],'ti',.018,.008);
 handHold(b,-.25,-.034,.11,.181);
 recess(b,[.25,-.019,.02],.032,.215,.006,.013,'porous');
 for(const x of [-.062,.074])for(const y of [-.111,.107])b.bolt(x,y,.02,.004);
 // Cable loom, positive strain relief and insulated conduit into the sill.
 for(let j=0;j<6;j++){
   const x=-.187+.057*j;
   b.line([x,-.163,-.116],[x,-.24,-.116],.0214,'ti',12);
   b.line([x,-.205,-.116],[x,-.223,-.116],.0241,'inox',8);
   b.line([x,-.223,-.116],[x,-.261,-.116],.018,'rubber',14,.0124);
   for(let i=0;i<3;i++){
      const y=-.227-i*.008;
      b.line([x,y,-.116],[x,y-.004,-.116],.0186-.0012*i,i?'carbon':'ti',16);
   }
   b.hose([[x,-.255,-.116],[x,-.31,-.115],[x+.016,-.386,-.139],[x+.021,-.544,-.146]],.012,j===0?'ochre':j===5?'mist':'carbon',14,8);
   b.line([x,-.276,-.115],[x,-.293,-.115],.0134,j%2?'mist':'ti',16);
   b.line([x,-.281,-.115],[x,-.286,-.115],.0138,j%2?'graphiteBlue':'satin',16);
   b.line([x+.02,-.453,-.144],[x+.02,-.482,-.144],.021,'blackMetal',14);
   b.line([x+.02,-.441,-.144],[x+.02,-.455,-.144],.019,'satin',8);
 }
 b.panel([-.034,-.351,-.112],[.376,.036,.028],'blackMetal',.009,.004);
 b.panel([-.034,-.351,-.098],[.366,.027,.008],'ti',.007,.002);
 for(let j=0;j<=6;j++)b.bolt(-.209+j*.057,-.351,-.094,.0045);
 b.panel([-.025,-.78,-.176],[.418,.614,.17],'pearl',.029,.015);
 b.panel([-.025,-.502,-.141],[.435,.084,.147],'ti',.022,.009);
 recess(b,[-.025,-.748,-.086],.373,.29,.023,.034,'vent');
 for(const x of [-.172,.122]){
   b.panel([x,-.75,-.074],[.023,.299,.013],'ti',.007,.002);
   for(const y of [-.887,-.613])b.bolt(x,y,-.067,.0068);
 }
 mark(root,surf,[-.025,-.582,-.09],.28,.029,(c,w,h)=>{
   stencil(c,'J4   /   PORT     •     AUX    28 V',w*.038,h*.51,h*.426,darkInk,'left',600,w*.684,4);
   barcode(c,w*.75,h*.228,w*.223,h*.544);
 },'pearl');
 for(const s of [-1,1]){
    b.line([.21*s,-1.167,-.123],[.21*s,-.138,-.123],.027,'dark',14);
    b.line([.21*s,-.736,-.123],[.21*s,-.518,-.123],.031,'steel',16);
    b.line([.21*s,-.984,-.14],[.21*s,-1.148,.075],.023,'satin',10);
 }
 // Two angled magnetic rests have no upstanding lips in the removal path.
 for(const [x,y,ang] of [[.391,-.202,-.09],[.283,-.354,-.28]]){
   const q=rz(ang/rad);
   const p=(u,v,z)=>V(u,v,z).applyQuaternion(q).add(V(x,y,0));
   b.line([.19,y+.033,-.128],p(.026,0,-.026),.019,'ti',12);
   b.line([.183,y-.129,-.146],p(-.035,-.037,-.026),.012,'satin',12);
   b.panel(p(0,0,-.01),[.131,.17,.066],'blackMetal',.018,.008,q);
   b.panel(p(0,0,.032),[.126,.165,.022],'pale',.016,.005,q);
   b.panel(p(0,0,.046),[.117,.156,.008],'rubber',.015,.003,q);
   for(const v of [-.045,.045]){
     b.panel(p(0,v,.05445),[.089,.026,.009],'ti',.006,.002,q);
     b.panel(p(0,v,.05891),[.083,.018,.00052],'blackMetal',.005,.00018,q,3);
     for(let j=-5;j<=5;j++)b.box(p(j*.007,v,.05921),[.004,.011,.00031],'brass',0,q);
   }
   for(const t of [-1,1])for(const s of [-1,1]){
      const a=p(.048*t,.066*s,.05);b.bolt(a.x,a.y,a.z,.004);
   }
 }
 for(let i=0;i<9;i++){
    const x=-.191+i*.042;
    b.line([x,.159,.076],[x+.04,.159,.076],.013,i%2?'blackMetal':'satin',20);
    if(!(i%2))b.panel([x+.02,.17,.044],[.04,.029,.061],'satin',.007,.003);
 }
 for(let i=0;i<10;i++){
   const x=-.191+i*.042;
   b.line([x-.0015,.159,.076],[x+.0005,.159,.076],.0135,'ti',20);
 }
 return b;
}
function coverAssembly(root,surf,fault){
 const hinge=group(root,[0,.159,.076]),b=new Kit();
 b.panel([0,-.157,.032],[.416,.303,.027],'blackMetal',.033,.006);
 b.panel([0,-.157,.044],[.411,.295,.025],'white',.032,.008);
 b.bezel([0,-.157,.055],[.39,.273,.006],'pale',.027,.0015,.0045);
 b.panel([-.034,-.144,.0569],[.235,.137,.0037],'pearl',.012,.0012);
 b.panel([.143,-.141,.057],[.064,.186,.007],'graphiteBlue',.023,.002);
 b.panel([.143,-.141,.062],[.052,.145,.005],'enamel',.019,.0018);
 for(let sign of [-1,1]){
    const y=-.141+.059*sign;
    b.line([.143,y,.062],[.143,y,.074],.0083,'inox',16);
    b.ball([.143,y,.074],.0085,'inox',14);
    for(const v of [-.266,-.048])b.bolt(.168*sign,v,.057,.005);
    if(sign<0)for(let j=0;j<3;j++)b.panel([(j-1)*.084,-.014,.018],[.025,.033,.037],'ti',.004,.002);
 }
 b.line([.143,-.201,.074],[.143,-.081,.074],.0084,'ochre',24);
 for(let s of [-1,1]){
   const y=-.141+s*.059;
   b.disc(.143,y,.065,.012,.007,'ti',20);
   b.ring([.143,y,.068],.011,.0011,'inox',eye,20,5);
   for(let i=0;i<3;i++){
     const a=y-s*(.013+.006*i);
     b.line([.143,a-.001,.074],[.143,a+.001,.074],.00856,'graphite',24);
   }
 }
 for(const x of [-.094,.046]){
   b.panel([x,-.046,.058],[.117,.024,.007],'mist',.011,.002,eye,3);
   b.panel([x,-.046,.061],[.11,.016,.004],'blackMetal',.007,.001,eye,3);
   for(let j=-4;j<=4;j++)b.box([x+.009*j,-.046,.063],[.003,.014,.001],'ti',0,rz(-27));
   for(const k of [-1,1])b.bolt(x+.048*k,-.046,.063,.003);
 }
 b.panel([-.034,-.144,.0567],[.242,.145,.0011],'ti',.017,.0004);
 for(const x of [-.146,.078])for(const y of [-.084,-.204])b.bolt(x,y,.0588,.003);
 b.panel([.094,-.141,.0576],[.012,.133,.004],'pale',.005,.0015);
 for(let j=0;j<9;j++)b.box([.094,-.094-j*.011,.0596],[.008,.002,.001],'ti');
 b.panel([0,-.156,.017],[.38,.26,.004],'graphiteBlue',.021,.0015);
 for(const x of [-.164,.164])for(const y of [-.274,-.043])b.disc(x,y,.014,.006,.004,'ti',8);
 // Etched rear schematic remains upright in the flipped door.
 mark(hinge,surf,[0,-.156,.0147],.316,.204,(c,w,h)=>{
   const f='#8b9caa';rule(c,0,0,w,h,'#24313e');
   stencil(c,'TVC   /    02',w*.038,h*.12,h*.106,paper,'left',600,w*.39,3);
   stencil(c,'INTERLOCK',w*.96,h*.123,h*.058,paper,'right',500,w*.38,3);
   rule(c,w*.034,h*.222,w*.932,2,f);
   c.lineWidth=4;c.strokeStyle=f;
   for(let i=0;i<3;i++){
     let x=(.064+i*.324)*w;
     c.strokeRect(x,h*.39,.207*w,h*.39);
     stencil(c,['01','02','03'][i],x+.1035*w,.546*h,.137*h,paper,'center',500);
     stencil(c,['SEAT','LOCK','PWR'][i],x+.1035*w,.68*h,.053*h,'#d4ab78','center',700);
     if(i<2)arrow(c,x+.266*w,.587*h,.075*w,h*.079,1,'#e4b36c');
   }
   rule(c,w*.034,h*.884,w*.932,2,f);
   stencil(c,'RCS    •    PORT       /       J4 - A       /       28 V DC',w*.038,h*.945,h*.046,paper);
 },'graphiteBlue',rx(180));
 mark(hinge,surf,[-.034,-.144,.0591],.217,.123,(c,w,h)=>{
   stencil(c,'THRUST   VECTOR   CONTROL',w*.03,.124*h,.086*h,darkInk,'left',600,.94*w,5);
   rule(c,.031*w,.215*h,.937*w,.009*h);
   stencil(c,'TVC',.01*w,.52*h,.413*h,darkInk,'left',700,w*.497);
   stencil(c,'02',.971*w,.52*h,.414*h,'#425563','right',400,w*.413);
   rule(c,.031*w,.792*h,.937*w,.009*h);
   stencil(c,'PORT     /     28 V      •      2.4 N·m',w*.031,h*.894,.07*h,darkInk,'left',600,w*.66,2);
   barcode(c,.706*w,.854*h,.26*w,.092*h);
 },'pearl');
 mark(hinge,surf,[-.02,-.254,.057],.265,.032,(c,w,h)=>{
   rule(c,0,.073*h,w,h*.85,'#e7a549');
   c.save();c.translate(.066*w,h*.132);
   c.beginPath();c.moveTo(0,0);c.lineTo(.35*h,.618*h);c.lineTo(-.35*h,.618*h);c.closePath();
   c.fillStyle=darkInk;c.fill();stencil(c,'!',0,.408*h,h*.393,'#e7a549','center',800);c.restore();
   stencil(c,'ISOLATE BEFORE REMOVAL',.127*w,.501*h,.421*h,darkInk,'left',700,.846*w,4);
 },'white');
 b.panel([-.171,-.137,.0564],[.019,.094,.0024],'graphiteBlue',.006,.0008);
 for(const s of [-1,1])b.bolt(-.171,-.137+s*.039,.0576,.0037);
 const pilot=new Kit();indicator(b,pilot,-.17,-.13,.059,.0065,[7,.178,.044]);pilot.mesh(hinge,fault);
 b.mesh(hinge,surf.mat);
 return hinge;
}
export function service(ship,surf){
 const {mat,make}=surf,root=group(ship,panel),k=serviceHousing(root,surf);
 const error=make(),live=make(),cover=coverAssembly(root,surf,error);
 const bad=new Kit(),good=new Kit(),dial=group(root,[-.124,-.044,.041]);
 const x=-.124,y=-.044;
 k.disc(x,y,.025,.059,.009,'blackMetal',48);
 k.disc(x,y,.031,.054,.007,'ti',48);
 k.ring([x,y,.036],.045,.0025,'inox');
 for(let i=0;i<=20;i++){
   const a=(-2.61+.131*i),r=.052;
   k.box([x+r*Math.cos(a),y+r*Math.sin(a),.035],[i%5===0?.009:.005,i%5?.0017:.003,.002],i%5?'pearl':'ochre',0,rz(a/rad));
 }
 const rotor=new Kit();
 rotor.disc(0,0,.005,.04,.018,'graphite',44).disc(0,0,.012,.034,.007,'carbon',40);
 rotor.panel([0,0,.017],[.071,.021,.009],'satin',.009,.003);
 rotor.panel([.026,0,.0218],[.013,.013,.002],'ochre',.005,.0006);
 rotor.ring([0,0,.0154],.032,.001,'ti',eye,40,6);
 for(let j=0;j<4;j++)rotor.box([-.014-.004*j,0,.02165],[.0015,.013,.0007],'graphite');
 for(let j=0;j<28;j++){
   const a=PI*j/14;
   rotor.box([.039*Math.cos(a),.039*Math.sin(a),.005],[.004,.004,.017],'satin',0,rz(a/rad));
 }
 rotor.bolt(0,0,.021,.005);
 rotor.mesh(dial,mat);
 // Guarded power paddle has an independent plunger and a recessed stop.
 k.panel([.152,-.067,.024],[.087,.081,.009],'graphiteBlue',.016,.003);
 k.panel([.152,-.067,.029],[.067,.065,.008],'carbon',.012,.003);
 for(const side of [-1,1]){
   const x=.152+.035*side;
   k.panel([x,-.067,.033],[.011,.069,.018],'ti',.005,.002);
   for(const y of [-.044,-.09])k.bolt(x,y,.042,.0035);
 }
 const cap=new Kit();cap.panel([0,0,.002],[.052,.051,.021],'blackMetal',.008,.004);
 cap.panel([0,0,.012],[.049,.048,.014],'ochre',.008,.004);
 for(const y of [-.012,0,.012])cap.panel([0,y,.0189],[.028,.002,.0015],'brass',.001,.0005,eye,2);
 const button=cap.mesh(root,mat,[.152,-.067,.038]);
 k.panel([.155,.058,.024],[.091,.074,.009],'graphiteBlue',.013,.003);
 k.bezel([.155,.058,.028],[.094,.076,.004],'ti',.014,.001,.003);
 indicator(k,bad,.14,.078,.029,.011,[8,.128,.027]);
 indicator(k,good,.14,.039,.029,.011,[.044,4.5,1.64]);
 for(let j=0;j<7;j++){
    const x=-.163+.013*j;
    k.panel([x,.04,.024],[.011,.019,.003],'ink',.003,.001,eye,3);
    good.box([x,.04,.026],[.006,.013,.001],lit(.16,2.36,.93));
 }
 recess(k,[-.124,.073,.025],.094,.018,.005,.007,'porous');
 bad.panel([.013,.080,.025],[.082,.005,.004],lit(6,.093,.021),.002,.001);
 good.panel([.013,.087,.025],[.082,.005,.004],lit(.03,3.8,.974),.002,.001);
 k.mesh(root,mat);bad.mesh(root,error);good.mesh(root,live);
 panelLegend(root,surf);
 mark(root,surf,[.013,.117,.0236],.099,.021,(c,w,h)=>stencil(c,'BUS   02',w*.5,h*.54,.86*h,paper,'center',600,.95*w,6),'graphiteBlue');
 const old=cartridge(root,surf,true),spare=cartridge(root,surf,false);
 return s=>{
   root.visible=s.distance<190;if(!root.visible)return;
   cover.rotation.x=-s.cover*2.42;
   const down=ramp(1.69,2.05,s.time-s.at('pull'));
   old.position.set(.013+.378*down,-.024-.178*down,.113*s.pull);old.rotation.z=-.09*down;
   spare.position.set(.013+.27*(1-s.align),-.024-.33*(1-s.align),.113*(1-s.insert));
   spare.rotation.z=-.28*(1-s.align);
   dial.rotation.z=-2.61*s.lock;button.position.z=.038-.015*s.power;
   error.uniforms.power.value=(1-s.power)*(.43+.34*Math.sin(s.time*4.4)+.81*windowAt(.4,.65,1.2,1.5,s.time-s.at('inspect')))+(s.error?1:0);
   live.uniforms.power.value=s.power;
   surf.common?.busLeds?.value.set(error.uniforms.power.value,s.power);
 };
}
