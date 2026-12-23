import {Kit,lit} from './evaKit.js';
import {ramp} from './evaMotion.js';
import {eye,rz,mark,stencil,rule,barcode,darkInk,softInk,paper,saffron} from './evaFoundry.js';

// A pressure repeater under the identity plate, driven by the same
// mechanical equalisation cycle as the witness on the opposite leaf.
export function outboard(leaf,surf,b){
 const x=.443;
 const housing=(y,z,w,h,d,color,r,e)=>b.panel([x,y,z],[w,h,d],color,r,e);
 housing(.13,.105,.568,.467,.016,'ti',.048,.004);
 housing(.13,.114,.558,.457,.013,'satin',.043,.004);
 housing(.13,.121,.546,.445,.013,'pearl',.039,.005);
 for(const i of [-1,1])for(const j of [-1,1])b.bolt(x+.238*i,.13+.186*j,.1276,.007);
 mark(leaf,surf,[x,.239,.1281],.418,.184,(c,w,h)=>{
   rule(c,.007*w,.034*h,.099*w,.09*h,saffron);
   stencil(c,'OUTBOARD   /   AIRLOCK',.149*w,.085*h,.126*h,softInk,'left',700,.85*w,6);
   rule(c,.005*w,.218*h,.987*w,3,darkInk);
   stencil(c,'EVA',.001*w,.564*h,.677*h,darkInk,'left',700,.515*w);
   stencil(c,'02',w*.989,h*.561,h*.667,'#475e70','right',400,.365*w);
   rule(c,.005*w,.897*h,.987*w,3,softInk);
 },'pearl');
 // Captive display, retaining strip, smoked glass and locking screws.
 housing(.050,.131,.497,.172,.012,'steel',.024,.003);
 housing(.050,.138,.487,.164,.013,'blackMetal',.019,.003);
 housing(.050,.145,.461,.144,.006,'sapphire',.012,.002);
 for(const i of [-1,1])for(const j of [-1,1])b.bolt(x+.237*i,.05+.049*j,.1447,.004);
 mark(leaf,surf,[x,-.062,.128],.416,.026,(c,w,h)=>{
   stencil(c,'PUSH TO VENT',0,.52*h,.839*h,darkInk,'left',600,.53*w,4);
   barcode(c,.769*w,.142*h,.223*w,.72*h);
 },'pearl');
 const tag=mark(leaf,surf,[x,.05,.1485],.446,.132,()=>{},'clear');
 tag.material.defines.REPEATER=1;
 const map=tag.material.uniforms.pigment.value,canvas=map.image,c=canvas.getContext('2d');
 const {width:w,height:h}=canvas;
 let previous=-1;
 return vent=>{
   const level=Math.round(100*(1-ramp(.455,1.263,vent)));
   const state=vent>=5.12?4:vent>=1.38?3:vent>=1.263?2:vent>=.455?1:0;
   const key=state*128+level;
   if(previous===key)return;
   previous=key;
   const tone=state>=2?'#86efd2':state?'#ffac58':'#ffc779';
   rule(c,0,0,w,h,'#08141b');
   stencil(c,'ΔP',.035*w,.258*h,.211*h,'#88bfce','left',600);
   stencil(c,level+'%',.49*w,.278*h,.332*h,paper,'right',500,.294*w);
   for(let i=0;i<20;i++)rule(c,(.037+.023*i)*w,h*.607,w*.016,h*.207,i*5<level?tone:'#304858');
   rule(c,.534*w,.11*h,3,h*.77,'#486476');
   stencil(c,'SEAL  /  02',.58*w,.244*h,.156*h,'#90b8c6','left',600,.398*w,5);
   stencil(c,['LOCKED','VENTING','CLEAR','OPENING','OPEN'][state],.574*w,.642*h,.267*h,tone,'left',700,.397*w);
   map.needsUpdate=true;
 };
}

// Each leaf carries its own fittings. All lie within the seal pocket
// throughout the slide, including the outboard edge when fully stowed.
export function doorFittings(b,leaf,surf,x,cy){
 const warn=new Kit(),safe=new Kit(),hot=surf.make(),ok=surf.make();
 const emission=lit(.144,2.09,1.61);
 // Brushed register plates and a recessed channel under each of the
 // two pressure equalisation grilles. Vanes stand proud of the mesh.
 for(const s of [-1,1]){
   const y=cy+s*.964,a=.807*x;
   b.panel([a,y,.104],[.682,.263,.015],'ti',.053,.004);
   b.panel([a,y,.115],[.671,.251,.015],'pale',.048,.004);
   b.bezel([a,y,.127],[.599,.198,.019],'blackMetal',.031,.004,.014);
   b.panel([a,y,.124],[.577,.177,.009],'porous',.022,.003);
   for(let k=-3;k<=3;k++){
     const t=y+k*.022;
     b.panel([a,t,.137],[.551,.009,.018],'graphite',.004,.002,eye,3);
     b.box([a,t+.002,.146],[.535,.002,.001],'ti');
   }
   for(const k of [-1,1]){
     b.panel([a+k*.178,y,.143],[.014,.183,.011],'satin',.005,.002,eye,3);
     for(const j of [-1,1])b.bolt(a+k*.314,y+j*.069,.1228,.007);
   }
   // Manual override behind an indexed quarter-turn cover. The lip
   // and cap height are below the engagement face of the latch dogs.
   const px=x*.269;
   b.panel([px,y,.108],[.309,.223,.018],'mist',.065,.005);
   b.panel([px,y,.118],[.298,.211,.014],'white',.061,.006);
   for(const k of [-1,1])b.bolt(px+k*.116,y,.125,.0078);
   b.disc(px,y,.126,.087,.012,'ti',48);
   b.disc(px,y,.134,.078,.009,'ink',48);
   b.disc(px,y,.139,.064,.012,'satin',48);
   b.ring([px,y,.146],.058,.003,'inox',eye,40,6);
   b.panel([px,y,.146],[.085,.026,.006],'dark',.012,.002,rz(36*x*s));
   b.panel([px,y,.149],[.066,.008,.004],'alloy',.004,.001,rz(36*x*s));
   b.box([px,y+.071*s,.139],[.009,.011,.003],'ochre');
   // Seal witness, mounted beside each cam.
   const z=cy+s*.495,xc=.854;
   b.panel([xc*x,z,.107],[.213,.04,.012],'steel',.019,.004);
   b.panel([xc*x,z,.114],[.205,.033,.006],'blackMetal',.016,.002);
   for(let i=-2;i<=2;i++){
      const X=(xc+.036*i)*x;
      warn.panel([X-.006*x,z,.118],[.019,.014,.002],lit(2.45,.86,.087),.004,.0008,eye,2);
      safe.panel([X+.011*x,z,.118],[.011,.014,.002],emission,.003,.0008,eye,2);
   }
   const u=cy+s*.639;
   for(const k of [-1,1]){
      b.panel([.741*x,u+.077*k,.125],[.594,.009,.004],'ti',.004,.001);
      for(const n of [-1,1])b.bolt((.741+.333*n)*x,u+.075*k,.125,.0057);
   }
 }
 // Gasket at the perimeter. Recessed, interrupted steps leave the
 // centre seal, through aperture and two handles mechanically free.
 b.bezel([x*.657,cy,.098],[1.193,2.499,.008],'mist',.153,.002,.008,eye,10);
 b.bezel([x*.657,cy,.101],[1.182,2.488,.007],'satin',.148,.002,.004,eye,10);
 b.bezel([x*.858,cy+.032,.104],[.183,.856,.012],'ti',.085,.003,.007,eye,8);
 for(const i of [-1,1]){
   const y=cy+.033+.249*i;
   b.ring([x*.857,y,.159],.033,.0035,'brass',eye,30,5);
   for(let k=-1;k<=1;k++){
     const u=.142+.018*k;
     b.box([u*x,cy+.48*i,.105],[.009,.023,.003],k?'mist':'ochre',0,rz(-26*x));
   }
 }
 warn.mesh(leaf,hot);safe.mesh(leaf,ok);
 return s=>{
   const u=ramp(1.263,1.38,s.vent);
   hot.uniforms.power.value=(1-u)*(.58+.4*ramp(.456,.87,s.vent));
   ok.uniforms.power.value=u;
 };
}
