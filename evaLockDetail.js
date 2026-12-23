import {Mesh,SphereGeometry} from 'three';
import {Kit,P,lit,group} from './evaKit.js';
import {V,rad} from './evaMotion.js';
import {rx,ry,rz,eye,PI,mark,stencil,rule,barcode,darkInk,paper,saffron} from './evaFoundry.js';

// A shallow pressing with a shaded rolled return. Its open underside is
// embedded in its support. UVs follow the face, including on the grilles.
function cover(b,x,y,z,w,h,r,t,paint,n=3){
 const c=P[paint]??paint,base=b.xyz.length/3,count=4*(n+1);
 const d=Math.min(r*.68,t*.78);
 const ring=(inset,height,nz,value)=>{
   const lateral=Math.sqrt(1-nz*nz);
   for(let k=0;k<4;k++)for(let i=0;i<=n;i++){
     const a=(k+i/n)*PI*.5,co=Math.cos(a),si=Math.sin(a);
     const u=(w*.5-r)*(k===1||k===2?-1:1)+(r-inset)*co;
     const v=(h*.5-r)*(k<2?1:-1)+(r-inset)*si;
     b.xyz.push(x+u,y+v,z+height);b.N.push(co*lateral,si*lateral,nz);
     b.C.push(c[0]*value,c[1]*value,c[2]*value,c[3]);
     b.uv.push(.5+u/w,.5+v/h);
   }
 };
 ring(0,-.0007,0,.32);
 ring(d*.24,t-d*.46,.61,.84);
 ring(d,t,1,1);
 for(let i=0;i<2;i++)for(let j=0;j<count;j++){
   const a=base+i*count+j,b1=base+i*count+(j+1)%count;
   b.I.push(a,b1,b1+count,a,b1+count,a+count);
 }
 const start=base+2*count;
 for(let j=1;j<count-1;j++)b.I.push(start,start+j,start+j+1);
}

// Build once in each equipment bay's tangent plane. Only two shared
// batches are needed for the opaque hardware and powered light pipes.
function fit(b,lamps,root,surf,center,q,draw){
 const start=b.xyz.length,s=lamps.xyz.length;
 const locate=p=>p.applyQuaternion(q).add(center);
 const tag=(x,y,z,w,h,paint,fn)=>mark(root,surf,locate(V(x,y,z)),w,h,fn,paint,q);
 draw(tag);
 const v=V();
 for(const [kit,index] of [[b,start],[lamps,s]])for(let i=index;i<kit.xyz.length;i+=3){
    locate(v.fromArray(kit.xyz,i)).toArray(kit.xyz,i);
    v.fromArray(kit.N,i).applyQuaternion(q).toArray(kit.N,i);
 }
}
function screw(b,x,y,z,r=.008){
 b.disc(x,y,z,r,.0022,'ti',10);
 b.disc(x,y,z+.0011,r*.48,.0008,'enamel',6);
}
function catchPlate(b,x,y,z,colour='satin'){
 cover(b,x,y,z,.143,.049,.022,.007,'blackMetal');
 cover(b,x,y,z+.007,.107,.023,.01,.008,colour);
 b.box([x+.033,y,z+.0154],[.009,.013,.001],'ochre');
 for(let i=0;i<3;i++)b.box([x-.035+i*.008,y,z+.0153],[.003,.012,.001],'steel');
}
const amber=lit(1.95,.68,.106),aqua=lit(.133,1.95,1.36);
function luminaire(b,lamps,y,low){
 // Each bank retains its original centreline for the parallax reflection.
 cover(b,0,y,0,.858,.137,.067,.009,'ti',6);
 cover(b,0,y,.009,.841,.12,.059,.009,'blackMetal',6);
 cover(b,0,y,.018,.771,.091,.045,.005,'satin',5);
 cover(b,0,y,.023,.762,.081,.04,.003,'shade',5);
 cover(lamps,0,y,.026,.739,.061,.03,.005,low?lit(.47,.93,1.36):lit(1.36,1.83,2.22),6);
 for(const s of [-1,1]){
   screw(b,.401*s,y,.018,.008);
   // Spring clips seat at the ends of the diffuser, outside its clear arc.
   for(const k of [-1,1])b.box([s*.294,y+k*.046,.022],[.042,.011,.006],'inox');
 }
}
function filterBay(b,l,tag,side){
 cover(b,0,0,0,.795,.363,.066,.008,'steel',5);
 cover(b,0,0,.008,.778,.346,.059,.015,'pale',5);
 const u=-side*.167;
 cover(b,u,0,.023,.318,.243,.03,.006,'ti');
 for(const s of [-1,1]){
   cover(b,u,s*.056,.029,.298,.099,.021,.004,'vent');
   for(const k of [-1,1]){
     b.box([u+k*.085,s*.056,.034],[.008,.097,.007],'satin');
     screw(b,k*.351,s*.137,.023);
   }
 }
 cover(b,-u,0,.023,.305,.242,.043,.008,'graphiteBlue',4);
 cover(b,-u,0,.031,.291,.228,.036,.012,'white',4);
 catchPlate(b,-u,-.038,.043);
 for(const s of [-1,1])screw(b,-u+s*.111,-.038,.043,.012);
 tag(-u,.046,.0434,.211,.055,'white',(c,w,h)=>{
   stencil(c,'RETURN AIR',0,.302*h,.54*h,darkInk,'left',600,w*.992,9);
   rule(c,.003*w,.69*h,.49*w,.101*h,darkInk);barcode(c,.584*w,.675*h,.416*w,.266*h);
 });
 for(let i=0;i<3;i++){
   const x=u+side*(i*.034-.034);
   b.disc(x,-.144,.024,.008,.005,'blackMetal',12);
   l.disc(x,-.144,.027,.005,.002,i===0?aqua:lit(.15,.22,.25),12);
 }
}
function umbilical(b,tag){
 // Paired quick disconnects, with a captive dust-cap keeper on each.
 cover(b,0,0,0,.806,.386,.072,.009,'ti',6);
 cover(b,0,0,.009,.789,.368,.063,.018,'pale',6);
 cover(b,0,-.03,.027,.693,.244,.056,.008,'graphiteBlue',5);
 for(const s of [-1,1]){
    const x=s*.16,y=-.029;
    for(const t of [-1,1])screw(b,s*.351,t*.137,.027);
    b.disc(x,y,.038,.1,.014,'blackMetal',48);
    b.disc(x,y,.055,.086,.021,'satin',12);
    b.disc(x,y,.072,.069,.021,'steel',36);
    b.disc(x,y,.082,.071,.011,s>0?'ochre':'cobalt',36);
    b.disc(x,y,.095,.061,.017,'blackMetal',36);
    b.disc(x,y,.106,.053,.009,'ti',32);
    b.disc(x,y,.11,.044,.007,'dark',32);
    cover(b,x,y,.1135,.071,.022,.009,.016,'satin');
    for(let i=0;i<6;i++){
       const a=PI*i/3;
       screw(b,x+.091*Math.cos(a),y+.091*Math.sin(a),.045,.006);
    }
    b.disc(s*.301,y+.049,.046,.021,.025,'ti',16);
    screw(b,s*.301,y+.049,.059,.011);
    b.hose([[s*.301,y+.039,.053],[s*.311,y-.012,.093],[s*.278,y-.076,.116],[s*.227,y-.059,.106],[s*.202,y-.036,.099]],.006,'rubber',15,7);
 }
 tag(0,.126,.0275,.61,.053,'pale',(c,w,h)=>{
    stencil(c,'O₂   /   SUPPLY',0,h*.48,h*.615,darkInk,'left',600,.424*w,3);
    rule(c,.481*w,.154*h,.012*w,.692*h,saffron);
    stencil(c,'SUIT   /   RETURN',w,h*.48,h*.614,darkInk,'right',600,.436*w,3);
 });
}
function manifold(b,l,tag){
 // Reserve gas regulator and two independent line gauges. Their witness
 // marks show the stored supply, independent of the chamber's vent cycle.
 cover(b,0,0,0,.817,.397,.075,.009,'ti',6);
 cover(b,0,0,.009,.8,.38,.067,.017,'white',6);
 cover(b,-.111,-.015,.026,.442,.231,.042,.009,'steel',4);
 cover(b,-.111,-.015,.035,.422,.211,.034,.006,'enamel',4);
 tag(-.111,-.015,.0415,.386,.185,'enamel',(c,w,h)=>{
   stencil(c,'GAS RESERVE',.01*w,.145*h,.14*h,paper,'left',600,.652*w,9);
   stencil(c,'MPa',.97*w,.151*h,.125*h,paper,'right');
   for(let i=0;i<2;i++){
      const y=(.454+.352*i)*h;
      stencil(c,i?'B':'A',.015*w,y,.163*h,'#a9bdca');
      for(let k=0;k<22;k++){
         const x=(.117+.024*k)*w;
         rule(c,x,y-.063*h,w*.017,h*.126,k>18-i?'#40505b':k<4?'#df9948':'#99d6c7');
         if(k%5===0)rule(c,x,y+.089*h,w*.004,h*.041,'#abbcc8');
      }
      stencil(c,i?'18.2':'19.1',.967*w,y,.227*h,paper,'right',500,.273*w,3);
   }
 });
 const x=.241,y=-.015;
 b.disc(x,y,.032,.124,.015,'ti',48);
 b.disc(x,y,.042,.114,.012,'dark',48);
 for(let j=-8;j<=8;j++){
   const a=j*.246;
   b.box([x+Math.sin(a)*.104,y+Math.cos(a)*.104,.049],[.004,j%4?.009:.016,.002],j===0?'ochre':'white',0,rz(-a/rad));
 }
 b.disc(x,y,.053,.083,.019,'satin',48);
 b.disc(x,y,.074,.076,.025,'blackMetal',36);
 b.disc(x,y,.088,.069,.008,'ti',32);
 b.disc(x,y,.094,.059,.009,'pearl',32);
 cover(b,x,y,.098,.033,.109,.014,.021,'graphiteBlue',4);
 b.box([x,y+.029,.1195],[.009,.026,.0013],'ochre');
 for(const s of [-1,1]){
    for(const t of [-1,1])screw(b,.35*s,.146*t,.026);
    const x=-.307+(s+1)*.017;
    b.disc(x,.131,.028,.012,.006,'dark',16);
    l.disc(x,.131,.031,.0075,.002,aqua,16);
 }
 tag(-.066,.13,.0264,.328,.037,'white',(c,w,h)=>stencil(c,'SUIT   /   REGULATOR',0,h*.5,.72*h,darkInk,'left',600,w*.99,5));
}
function stowage(b,tag,side){
 cover(b,0,0,0,.791,.375,.059,.008,'steel',5);
 cover(b,0,0,.008,.779,.362,.054,.004,'dark',5);
 cover(b,0,0,.012,.754,.336,.047,.018,'white',5);
 catchPlate(b,.188,0,.03);
 for(const s of [-1,1]){
   b.line([-.37,s*.09-.038,.022],[-.37,s*.09+.038,.022],.015,'ti',12);
   b.line([-.37,s*.09-.019,.022],[-.37,s*.09+.019,.022],.016,'satin',12);
   screw(b,.34,s*.117,.03);
 }
 tag(-.133,.007,.0305,.333,.156,'white',(c,w,h)=>{
   rule(c,.02*w,.09*h,.017*w,.76*h,side===1?saffron:'#487898');
   stencil(c,side===1?'S   04':'S   03',w*.103,.34*h,.52*h,darkInk,'left',600,.812*w,6);
   stencil(c,side===1?'EVA   /   TOOLS':'EVA   /   SPARES',w*.103,.768*h,.163*h,darkInk,'left',600,.884*w,7);
 });
}
function sideWall(b,l,tag,side,k){
 if(k===1)filterBay(b,l,tag,side);
 else if(k===2)stowage(b,tag,side);
 else if(side>0)manifold(b,l,tag);
 else umbilical(b,tag);
}
function overhead(b){
 // Open raceway along the crown. A narrow pick-up at each end of the
 // insulated feed tube passes under the adjacent hoop.
 cover(b,0,-.061,0,.867,.39,.064,.012,'ti',5);
 cover(b,0,-.061,.012,.845,.368,.056,.009,'graphiteBlue',5);
 cover(b,0,-.132,.021,.782,.156,.033,.006,'porous');
 for(let i=-2;i<=2;i++)cover(b,i*.141,-.132,.027,.018,.169,.007,.01,'satin',2);
 for(let i=0;i<2;i++){
   const y=.007+i*.069;
   b.line([-.374,y,.052],[.374,y,.052],.019,i?'satin':'dark',16);
   for(const s of [-1,1]){
     b.line([s*.351,y,.052],[s*.365,y,.052],.024,'inox',14);
     b.line([s*.264,y,.052],[s*.29,y,.052],.02,i?'graphiteBlue':'ochre',14);
   }
 }
 for(const s of [-1,1]){
   cover(b,s*.377,.042,.021,.048,.127,.017,.058,'pale');
   cover(b,s*.159,.041,.021,.029,.169,.01,.057,'ti');
   screw(b,s*.159,-.025,.078);
   screw(b,s*.159,.104,.078);
 }
}
function shoulder(b,l,side,k){
 // Recessed running grip: separate end posts, tapered sockets and stops.
 const y=-side*.176;
 cover(b,0,y,0,.782,.149,.072,.009,'ti',5);
 cover(b,0,y,.009,.76,.129,.064,.006,'graphiteBlue',5);
 for(const s of [-1,1]){
   b.disc(s*.298,y,.021,.052,.019,'blackMetal',24);
   b.disc(s*.298,y,.045,.031,.044,'satin',18);
   b.disc(s*.298,y,.067,.024,.027,'ti',18);
   b.line([s*.212,y,.061],[s*.24,y,.061],.022,'ti',14);
   screw(b,s*.298,y,.081,.011);
 }
 b.line([-.296,y,.061],[.296,y,.061],.019,'inox',16);
 b.line([-.213,y,.061],[.213,y,.061],.021,k===1?'ochre':'pale',18);
 const v=side*.095;
 if(k===1){
   cover(b,0,v,0,.571,.222,.069,.009,'mist',4);
   cover(b,0,v,.009,.556,.206,.062,.014,'white',4);
   catchPlate(b,0,v,.023);
   for(const s of [-1,1])screw(b,s*.229,v,.023);
 }else{
   for(const s of [-1,1]){
     cover(b,s*.218,v,0,.298,.098,.047,.007,'mist',4);
     cover(b,s*.218,v,.007,.278,.076,.037,.005,'vent',4);
   }
   b.disc(0,v,.01,.049,.021,'ti',28);
   b.disc(0,v,.021,.039,.012,'dark',24);
   b.disc(0,v,.031,.028,.015,'shade',24);
   b.disc(0,v,.039,.02,.005,'sapphire',20);
   l.disc(.063,v,.003,.004,.008,aqua,10);
 }
}
function kickPlate(b,side,k){
 // Keep the top edge clear of the transfer-rod saddles and leave a wider
 // recess in the first starboard bay for the two A-17 carriage brackets.
 const narrow=k===0&&side>0,y=narrow?-.207:-.086,h=narrow?.127:.369;
 cover(b,0,y,0,.803,h,.049,.008,'steel',4);
 cover(b,0,y,.008,.787,h-.017,.044,.011,'pale',4);
 for(const s of [-1,1]){
   for(const f of [-1,1])screw(b,.362*s,y+f*(h*.5-.042),.019);
   if(!narrow){
     cover(b,s*.267,y,.019,.089,.217,.039,.006,'ti');
     cover(b,s*.267,y,.025,.063,.191,.031,.004,'blackMetal');
     cover(b,s*.267,y,.029,.023,.118,.011,.009,'satin');
     b.box([s*.267,y+.027,.0385],[.015,.018,.001],'ochre');
   }
 }
 if(!narrow){
   cover(b,0,y,.019,.34,.11,.048,.006,'mist',4);
   for(let i=-1;i<=1;i++)cover(b,0,y+.024*i,.025,.267,.012,.005,.004,'steel',2);
 }else{
   cover(b,0,y,.019,.592,.04,.019,.004,'ti');
   b.box([0,y,.024],[.517,.009,.003],'ochre');
 }
}
function sill(b,side){
 cover(b,0,-.044*side,0,.807,.337,.061,.008,'dark',5);
 cover(b,0,-.044*side,.008,.783,.314,.051,.006,'vent',4);
 for(let i=-2;i<=2;i++){
   const x=.151*i;
   cover(b,x,-.044*side,.014,.02,.317,.009,.009,'ti',2);
   for(const t of [-1,1])screw(b,x,-.044*side+t*.14,.023,.005);
 }
}
function tread(b,l){
 cover(b,0,0,0,.837,.449,.058,.008,'blackMetal',5);
 cover(b,0,0,.008,.814,.423,.049,.004,'porous',5);
 for(let i=-5;i<=5;i++)cover(b,i*.066,0,.012,.029,.39,.012,.009,'ti',2);
 for(const s of [-1,1]){
    cover(b,0,.264*s,0,.836,.038,.018,.006,'ti');
    cover(l,0,.264*s,.006,.531,.011,.005,.002,lit(.55,.84,1.08),2);
    for(const f of [-1,1]){
       screw(b,.387*f,.264*s,.006);
       for(let i=0;i<3;i++)b.box([f*(.291+i*.022),s*.264,.007],[.011,.019,.003],'ochre',0,rz(-22));
    }
 }
}
function aftHatch(b,l,tag){
 // Inboard pressure hatch. The bore steps down to a recessed inspection
 // glass. The facing shell and dogs all land on the pressure seat.
 const body=(profile,c,n=96)=>b.turn([0,0,0],profile,c,eye,n);
 body([[1.176,-.103],[1.176,-.074],[1.139,-.036],[1.08,-.025],[1.033,-.031],[.963,-.075],[.963,-.103]],'satin');
 body([[1.079,-.041],[1.059,-.019],[.916,-.019],[.886,-.043],[.886,-.098]],'blackMetal');
 body([[.957,-.061],[.957,-.014],[.928,.012],[.369,.012],[.351,0],[.351,-.069]],'white');
 body([[.411,.005],[.411,.026],[.395,.041],[.319,.041],[.298,.018],[.298,-.068]],'ti');
 body([[.334,.035],[.328,.053],[.317,.057],[.294,.045],[.276,.018],[.276,-.072]],'blackMetal');
 b.disc(0,0,-.073,.318,.023,'shade',72);
 // A stationary inspection shutter behind the laminated sight glass.
 // Lands lie inside the throat; the lip conceals both ends of each vane.
 for(let i=0;i<5;i++){
    const y=-.23+i*.027;
    const width=2*Math.sqrt(.285*.285-y*y);
    b.box([0,y,-.022],[width,.026,.009],'blackMetal',0,rx(-24));
    b.box([0,y+.011,-.018],[width,.003,.005],'steel',0,rx(-24));
 }
 for(let s of [-1,1]){
    b.turn([0,0,0],[[.279,-.032],[.267,-.034],[.262,-.036]] ,'satin',eye,18,PI*.5*s-.48,.96);
    l.turn([0,0,0],[[.271,-.031],[.266,-.03]],lit(.22,.43,.58),eye,18,PI*.5*s-.427,.854);
 }
 b.ring([0,0,.046],.322,.012,'inox',eye,72,6);
 b.ring([0,0,.039],.393,.007,'inox',eye,72,6);
 b.ring([0,0,-.039],.271,.009,'steel',eye,72,6);
 b.ring([0,0,-.019],1.049,.009,'inox',eye,96,6);
 b.ring([0,0,.012],.874,.006,'mist',eye,96,6);
 for(let i=0;i<24;i++){
   const a=(i+.5)*PI/12,s=Math.sin(a),c=Math.cos(a);
   b.bolt(.365*s,.365*c,.041,.012);
   screw(b,1.102*s,1.102*c,-.0285,.014);
 }
 // Interrupted rim lights and load-bearing lock shoes. Each shoe has a
 // separate camshaft, radial witness, and housing anchored to the hoop.
 for(let i=0;i<8;i++){
   const a=i*PI/4,q=rz(-a/rad),p=(y,z)=>V(0,y,z).applyQuaternion(q);
   l.turn([0,0,0],[[1.008,-.019],[1.008,-.015],[.993,-.015],[.993,-.019]],lit(.55,1.08,1.43),eye,12,a+.131,PI/4-.262);
   b.panel(p(1.016,.004),[.181,.351,.091],'ti',.054,.013,q,4);
   b.panel(p(1.039,.041),[.163,.287,.064],'pale',.049,.011,q,4);
   b.panel(p(.939,.069),[.103,.23,.031],'blackMetal',.042,.008,q,4);
   b.panel(p(.89,.08),[.083,.125,.028],'satin',.037,.007,q,4);
   const v=p(1.019,.086);
   b.disc(v.x,v.y,.09,.063,.024,'ti',28);
   b.disc(v.x,v.y,.104,.041,.011,'blackMetal',12);
   b.bolt(v.x,v.y,.11,.023);
   b.box(p(.881,.095),[.014,.045,.004],'ochre',0,q);
   b.box(p(1.123,.075),[.067,.014,.006],'steel',0,q);
 }
 for(const s of [-1,1]){
   const x=.61*s;
   cover(b,x,0,.012,.224,.669,.106,.009,'mist',7);
   cover(b,x,0,.021,.196,.64,.094,.007,'graphiteBlue',7);
   for(const t of [-1,1]){
     const y=t*.228;
     b.disc(x,y,.044,.073,.037,'ti',28);
     b.disc(x,y,.09,.038,.065,'satin',24);
     b.disc(x,y,.124,.034,.04,'blackMetal',22);
     b.bolt(x,y,.144,.016);
     b.line([x,y*.716,.121],[x,y*.806,.121],.028,'ti',16);
   }
   b.line([x,-.227,.121],[x,.227,.121],.024,'inox',18);
   b.line([x,-.164,.121],[x,.164,.121],.026,'ochre',18);
 }
 tag(0,.611,.0126,.707,.23,'white',(c,w,h)=>{
   stencil(c,'HAB',w*.03,.361*h,h*.691,darkInk,'left',700,.522*w,5);
   stencil(c,'01',w*.965,.361*h,h*.697,darkInk,'right',400,.341*w);
   rule(c,w*.035,.741*h,.92*w,.018*h,darkInk);
   stencil(c,'INBOARD   /   PRESSURE HATCH',.035*w,.908*h,h*.135,darkInk,'left',600,.92*w,6);
 });
 cover(b,0,-.579,.012,.556,.156,.062,.011,'ti',5);
 cover(b,0,-.579,.023,.531,.13,.052,.012,'blackMetal',5);
 for(let i=0;i<3;i++)l.disc(-.204+i*.041,-.579,.036,.012,.004,amber,16);
 tag(.069,-.579,.0355,.266,.069,'blackMetal',(c,w,h)=>{
   stencil(c,'LOCKED',.5*w,.518*h,.681*h,paper,'center',600,.986*w,16);
 });
}
function brace(b,y=0,h=.811){
 // Countersunk inserts in the cross-frames at each expansion joint.
 cover(b,0,y,0,.043,h,.021,.006,'steel');
 cover(b,0,y,.006,.032,h-.125,.015,.006,'satin');
 for(const s of [-1,1])screw(b,0,y+s*(h*.5-.037),.006,.012);
}
export function fitCabin(pod,surf,liner,roomLight,cy){
 const detail=group(pod),b=new Kit(),lamps=new Kit();
 detail.name='Airlock service fittings';
 const R=1.55;
 liner.turn([0,cy,0],[[R+.018,.38],[R+.018,3.92],[R-.108,3.92],[R-.108,.38],[R+.018,.38]],'dark',eye,80);
 for(let j=0;j<10;j++){
   const a=j*PI/5,ang=rz(a/rad),side=j>5?-1:1;
   const level=Math.min(j,10-j);
   const pos=(y,z)=>V(0,y,z).applyQuaternion(ang).add(V(0,cy,0));
   const face=ang.clone().multiply(rx(-90)).multiply(rz(-90*side));
   for(let k=0;k<3;k++){
     const z=.984+k*1.089;
     liner.turn([0,cy,0],[[1.572,z-.53],[1.588,z-.501],[1.588,z+.492],[1.577,z+.539],[1.429,z+.539],[1.405,z+.516],[1.405,z-.513],[1.429,z-.53],[1.572,z-.53]],level<2?'ceramic':'mist',eye,12,a-PI/10+.003,PI/5-.006);
     // The chord clears the cylinder at both ends. Local X runs along
     // the axis of the pod; local +Z points into the room.
     liner.panel(pos(-1.383,z),[.956,.708,.057],'dark',.095,.009,face,6);
     liner.panel(pos(-1.368,z),[.926,.677,.043],['graphiteBlue','mist','pale','white','pearl','white'][level],.081,.012,face,7);
     const mount=(y,draw)=>fit(b,lamps,detail,surf,V(0,y,0).applyQuaternion(face).add(pos(-1.3465,z)),face,draw);
     mount(0,()=>{
       if(j%2)luminaire(b,lamps,.245*side,level===1);
       if(level===0)tread(b,lamps);
       if(level===1)sill(b,side);
       if(level===2)kickPlate(b,side,k);
       if(level===4)shoulder(b,lamps,side,k);
       if(level===5)overhead(b);
     });
     if(level===3)mount(-.064*side,tag=>sideWall(b,lamps,tag,side,k));
   }
   for(const z of [.462,1.542,2.632,3.728]){
     liner.panel(pos(-1.379,z),[.068,.827,.106],'pale',.029,.007,face,5);
     fit(b,lamps,detail,surf,pos(-1.326,z),face,()=>{
       // Relieve the decorative cover over the two fixed rod sockets
       // and the A-17 carriage bracket. The load-bearing hoop stays whole.
       if(z===1.542&&level===2)brace(b,-.071,.669);
       else if(z===1.542&&level===3)brace(b,.063,.685);
       else if(z===.462&&j===2){brace(b,-.292,.227);brace(b,.31,.191)}
       else brace(b);
     });
   }
 }
 for(const z of [.462,1.537,2.621,3.746]){
   liner.ring([0,cy,z],1.58,.035,'ti',eye,72,6);
   liner.ring([0,cy,z],1.44,.019,'satin',eye,96,6);
 }
 liner.disc(0,cy,3.911,1.551,.209,'pearl',72);
 fit(b,lamps,detail,surf,V(0,cy,3.71),ry(180),tag=>aftHatch(b,lamps,tag));
 // Same dielectric shader and wake-up sequence as the outboard panes.
 // This shallow spherical cap bows 13 mm clear of the shutter.
 const cap=new SphereGeometry(3.13,64,8,0,PI*2,0,.092);
 cap.rotateX(PI*.5);cap.translate(0,0,-3.13);
 const {position,uv}=cap.attributes;
 for(let i=0;i<uv.count;i++)uv.setXY(i,.5+position.getX(i)/.574,.5+position.getY(i)/.574);
 const glass=new Mesh(cap,surf.mat);
 glass.userData.pane=true;glass.position.set(0,cy,3.68);
 glass.quaternion.copy(ry(180));detail.add(glass);
 b.mesh(detail,surf.mat);lamps.mesh(detail,roomLight);
 return detail;
}
