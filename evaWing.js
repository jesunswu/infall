import {cueTime} from './evaClock.js';
import {V,Q,aim,rad,ramp,rotation} from './evaMotion.js';
import {Kit,group,lit} from './evaKit.js';
import {stay,finish} from './evaHullFabrication.js';
import {rx,ry,rz,PI,eye,mark,stencil,rule,barcode,arrow,darkInk,paper,saffron,recess,flange,indicator} from './evaFoundry.js';
const pitch=1.718,hub=V(-.35,-1.274,-.904),cog=V(7.731,5.31,0),origin=V(0,0,.78);
const spin=V(-.294,.023,.054),rate=spin.length(),axis=spin.clone().normalize();
// The radiator breaks at damage coordinate −9.12. The initial
// transport velocity is also used to seed worldline 4 in the orbit solver.
const timeToSeparation=9.12;
const initial=rotation(-timeToSeparation);
const velocity=V(.45,.52,-2.82).applyQuaternion(initial);
const start=hub.clone().add(cog).sub(origin).applyQuaternion(initial);

function instrument(b,root,surf){
 const x=.564,y=1.557;
 b.panel([x,y,.139],[.647,.718,.093],'blackMetal',.09,.017);
 b.panel([x,y,.183],[.631,.702,.029],'satin',.078,.009);
 b.panel([x,y,.198],[.603,.663,.022],'pearl',.055,.007);
 for(const sign of [-1,1])for(const t of [-1,1])b.bolt(x+.249*sign,y+.28*t,.21,.0108);
 mark(root,surf,[x,y+.044,.2095],.486,.428,(c,w,h)=>{
   stencil(c,'THERMAL    CONTROL',w*.014,h*.076,h*.079,darkInk,'left',600,.953*w,7);
   rule(c,.011*w,.169*h,.978*w,.01*h,'#435765');
   stencil(c,'03',w*.005,h*.428,h*.462,darkInk,'left',400,w*.407);
   stencil(c,'HX',w*.994,h*.438,h*.462,darkInk,'right',700,w*.503);
   rule(c,w*.013,h*.736,w*.97,h*.009,darkInk);
   stencil(c,'PORT   /   PRIMARY',w*.015,h*.879,h*.066,darkInk,'left',600,w*.651,6);
   barcode(c,w*.7,h*.81,w*.281,h*.132);
 },'pearl');
 mark(root,surf,[x,y-.228,.2097],.483,.073,(c,w,h)=>{
    rule(c,0,0,w,h,'#e49742');stencil(c,'HOT SURFACE     /     KEEP CLEAR',w*.499,h*.52,h*.402,'#202b31','center',700,.913*w,2);
 },'pearl');
}
function radiator(comp,surf,b,h){
 const rear=ry(180),portLamp=new Kit(),signal=surf.make();
 for(let i=0;i<9;i++){
   const x=(i+.5)*pitch;
   for(let j=0;j<5;j++){
      const y=1.145+2.062*j;
      // Replaceable sandwich panel. Black ceramic fins and the return
      // circuit share the same titanium back plane, on opposite faces.
      b.panel([x,y,-.047],[1.692,2.045,.201],'blackMetal',.077,.016,eye,3);
      b.panel([x,y,.049],[1.585,1.943,.058],'ti',.054,.012,eye,3);
      b.panel([x,y,.076],[1.535,1.891,.033],'heat',.044,.007,eye,3);
      b.panel([x,y,-.157],[1.544,1.901,.031],'heat',.042,.006,rear,3);
      b.box([x,y-.973,.102],[1.579,.057,.108],'pale');
      b.box([x,y+.984,-.165],[1.659,.061,.107],'mist');
      // Return edge. A spring clip joins each blanket to its neighbour
      // without connecting the released assembly to the fixed truss.
      b.box([x,y-.924,-.19],[1.592,.018,.026],'satin');
      if((i+j)%2===0){
        for(const side of [-1,1]){
          const u=x+side*.439;
          b.panel([u,y-.96,-.213],[.226,.103,.064],'ti',.025,.007,rear,2);
          b.box([u,y-.958,-.249],[.134,.054,.013],'blackMetal');
        }
      }
      for(const d of [-1,1]){
         b.line([x-.659,y+d*.965,-.205],[x+.645,y-d*.965,-.205],.017,'ti',7);
         b.line([x+d*.654,y-.91,.101],[x+d*.654,y+.924,.101],.016,'satin',9);
      }
      if((j===0||j===3)&&!(j===0&&(i===0||i===4))){
        b.panel([x+.51,y+.511,.105],[.368,.712,.05],'pale',.058,.011,eye,3);
        b.panel([x+.51,y+.58,.129],[.335,.514,.028],'white',.043,.008,eye,3);
        recess(b,[x+.51,y+.538,.146],.28,.33,.015,.031,'porous');
        for(let v of [-1,1]){
           b.panel([x+.51+.116*v,y+.187,.129],[.043,.109,.029],'ti',.011,.003,eye,3);
           if(j===0){
             b.bolt(x+.51+.116*v,y+.187,.144,.0074);
             b.bolt(x+.51+.111*v,y+.785,.144,.0062);
           }
        }
        if(j===0){
          b.panel([x+.51,y+.776,.145],[.119,.025,.005],'blackMetal',.011,.001,eye,3);
          portLamp.panel([x+.51,y+.776,.148],[.091,.009,.002],lit(1.29,2.21,2.93),.004,.0006,eye,3);
          for(let k of [-1,1]){
            b.hose([[x+.51+k*.074,y+.217,.114],[x+.51+k*.074,y+.073,.133],[x+.552+k*.052,y-.07,.129],[x+.552+k*.052,y-.844,.129]],.015,k===1?'ti':'carbon',13,8);
            for(let j=0;j<3;j++){
              const u=y-.151-j*.244;
              b.line([x+.552+k*.052,u,.129],[x+.552+k*.052,u-.034,.129],.0192,'satin',10);
            }
          }
          b.panel([x+.552,y-.865,.114],[.207,.122,.069],'pale',.028,.007,eye,3);
          for(let h of [-1,1])b.bolt(x+.552+h*.063,y-.854,.149,.011);
        }
      }
   }
   const m=i*pitch+.067;
   b.line([m,.113,-.203],[m,10.436,-.203],.054,'satin',12);
   b.panel([m,5.27,.114],[.174,10.49,.127],'pearl',.057,.018,eye,3);
   b.box([m,5.27,.174],[.078,10.11,.022],'blackMetal');
   b.line([m,.19,.182],[m,10.398,.182],.017,'satin',10);
   b.line([m+.099,.217,.117],[m+.099,10.413,.117],.019,i%3?'ti':'bronze',12);
   for(let j=0;j<6;j++){
     const f=.17+2.053*j;
     b.panel([m,f,.199],[.185,.079,.041],'satin',.021,.006,eye,3);
     b.box([m,f,.219],[.083,.043,.004],'steel');
   }
   b.panel([x,10.519,0],[1.716,.171,.341],'pearl',.052,.024,eye,3);
   const edge=rx(-90);
   b.panel([x,10.609,0],[1.56,.262,.047],'steel',.061,.011,edge,2);
   b.panel([x,10.628,0],[1.381,.19,.036],i%3===1?'vent':'blackMetal',.044,.01,edge,2);
   for(let v of [-1,1]){
      stay(b,[x-.695,10.648,.049*v],[x+.695,10.648,.049*v],.019,v>0?'satin':'bronze',7);
      b.panel([x+.634*v,10.637,0],[.118,.235,.1],'mist',.036,.011,edge,2);
   }
   if(i===1||i===7)b.box([x,10.663,0],[.551,.061,.245],'ochre');
   b.panel([x,.129,0],[1.665,.243,.351],'mist',.067,.029,eye,3);
   // Fixed sockets receive the moving bottom extrusion. The load-bearing
   // hinge is entirely below the walking surface.
   h.line([x-.841,-.137,-.009],[x+.841,-.137,-.009],.143,'ti',16);
   for(const side of [-1,1]){
     const a=x+.546*side;
     h.line([a-.13,-.131,-.014],[a+.13,-.131,-.014],.184,'blackMetal',20);
     h.line([a-.064,-.131,-.014],[a+.064,-.131,-.014],.193,'pearl',20);
     h.line([a,-.151,.071],[a,-.176,1.143],.075,'ti',10);
     h.line([a,-.206,.127],[a,-.272,1.422],.029,'satin',10);
   }
   if(i===0||i===8){
     portLamp.panel([x,10.531,.172],[.511,.066,.015],lit(2.3,.166,.048),.027,.005);
   }
 }
 b.panel([pitch*9-.071,5.336,.018],[.141,10.483,.36],'pale',.05,.016);
 for(let side of [-1,1]){
   const x=side<0?.008:pitch*9-.008,f=ry(90*side);
   for(let j=0;j<5;j++){
     const y=1.205+2.061*j;
     b.panel([x,y,0],[.266,1.94,.046],'steel',.051,.012,f,2);
     stay(b,[x+.021*side,y-.916,0],[x+.021*side,y+.916,0],.062,'satin',9);
     for(let u of [-1,1]){
       b.panel([x+.046*side,y+u*.858,0],[.314,.115,.142],'ti',.022,.011,f,2);
       b.box([x+.121*side,y+u*.858,0],[.013,.054,.161],'graphiteBlue');
     }
   }
 }
 // An outboard direction plate marks the service bay as the doors part.
 const sign=4.5*pitch,level=1.598;
 b.panel([sign,level,.131],[1.29,.53,.106],'ti',.069,.012);
 b.panel([sign,level,.176],[1.249,.493,.041],'white',.055,.011);
 b.panel([sign,level,.196],[1.171,.391,.016],'graphiteBlue',.044,.004);
 for(const side of [-1,1])for(const t of [-1,1])b.bolt(sign+side*.595,level+.194*t,.197,.0084);
 mark(comp,surf,[sign,level,.2044],1.094,.327,(c,w,h)=>{
   arrow(c,w*.126,h*.594,w*.215,h*.392,-1,'#ffe3a5');
   rule(c,.269*w,.124*h,2,.754*h,'#60727c');
   stencil(c,'SERVICE    /    PORT',.307*w,.202*h,.136*h,'#c1cfdb','left',600,.636*w,5);
   stencil(c,'TVC   02',.30*w,h*.61,.358*h,paper,'left',600,.398*w);
   stencil(c,'12 m',.951*w,.632*h,.214*h,'#b4ced7','right',400,.214*w);
 },'graphiteBlue');
 for(let j=0;j<4;j++){
    const x=sign-.313+j*.202;
    b.panel([x,level-.224,.198],[.142,.013,.003],'blackMetal',.006,.001,eye,2);
    portLamp.box([x,level-.224,.201],[.123,.007,.002],lit(.61,1.291,1.961));
 }
 instrument(b,comp,surf);
 // A formed shield behind the detaching feed block. Thin retaining
 // plates and the bolt heads are animated individually in deck space.
 b.panel([.987,.725,.171],[1.204,.321,.073],'pearl',.044,.011);
 b.panel([1.279,1.808,.228],[.514,.337,.177],'mist',.052,.018);
 recess(b,[1.267,1.833,.319],.412,.197,.016,.029,'vent');
 for(let i=0;i<6;i++){
   const x=.78+.106*i;
   b.hose([[x,.12,.143],[x,.43,.195],[x,.621,.25],[x,.79,.251],[x+.13,1.05,.276],[x+.136,1.602,.28],[x+.136,1.85,.157]],.031,i%3===0?'carbon':i%3===1?'satin':'ti',34,20);
   // Split unions on the six feed lines. Machined rings, lock washers
   // and indexed fasteners stay fixed to the displaced radiator.
   for(const y of [.312,.432,1.333,1.442]){
     const upper=y>1,px=x+(upper?.136:0),pz=upper?.28:(y<.4?.179:.2);
     b.line([px,y,pz],[px,y+.042,pz],.041,upper?'blackMetal':'ti',12);
     b.line([px,y+.012,pz],[px,y+.026,pz],.0423,'satin',24);
     b.line([px,y+.041,pz],[px,y+.049,pz],.0388,i%2?'brass':'inox',24);
     b.line([px,y+.049,pz],[px,y+.064,pz],.0388,'ti',18,.032);
     b.line([px,y-.006,pz],[px,y,pz],.039,'carbon',22);
     if(upper&&y>1.4){
       b.line([px,y+.09,pz],[px,y+.106,pz],.0326,i%3===0?'bronze':'blackMetal',24);
       b.line([px,y+.107,pz],[px,y+.114,pz],.0325,'satin',24);
     }
   }
 }
 b.panel([1.218,1.405,.309],[.724,.159,.065],'ti',.038,.011);
 b.bezel([1.218,1.405,.3415],[.695,.127,.003],'inox',.026,.001,.004);
 b.panel([1.24,1.704,.321],[.426,.037,.007],'blackMetal',.014,.002);
 for(let i=0;i<6;i++){
   const x=.954+.106*i;
   for(const high of [false,true]){
     const px=high?x:x-.174,y=high?1.405:.755,z=high?.3418:.3062;
     b.disc(px,y,z,.026,.002,'carbon',28);
     b.ring([px,y,z+.001],.0245,.0014,'inox',eye,26,6);
     b.disc(px,y,z+.001,.015,.002,'black',16);
   }
   portLamp.panel([1.103+i*.056,1.704,.325],[.04,.009,.002],lit(.19,2.04,1.78),.003,.0006,eye,2);
 }
 mark(comp,surf,[1.171,1.453,.3424],.569,.017,(c,w,h)=>{
   for(let i=0;i<6;i++)stencil(c,'0'+(i+1),w*(.031+.186*i),h*.5,h*.685,paper,'center',600);
 },'ti');
 for(let j=0;j<8;j++)b.line([.713+j*.027,.775,.225],[.713+j*.027,.929,.225],.006,'blackMetal',8);
 mark(comp,surf,[.571,.766,.209],.234,.103,(c,w,h)=>{
    rule(c,0,0,w,h,'#202932');
    stencil(c,'LOOP  B',w*.094,h*.348,h*.32,paper,'left',500,w*.78,5);
    barcode(c,w*.104,h*.64,w*.769,h*.2,paper);
 },'blackMetal');
 b.panel([1.055,.755,.29],[.716,.113,.032],'steel',.031,.008);
 b.panel([.996,.539,.16],[1.102,.198,.051],'white',.038,.011);
 b.line([.065,.076,.224],[.065,10.398,.224],.016,'bronze',12);
 for(let i=0;i<19;i++){
   const y=.362+i*.527;
   b.panel([.067,y,.238],[.148,.037,.027],'ti',.009,.003,eye,3);
 }
 portLamp.mesh(comp,signal);return signal;
}

export function makeWing(ship,deck,surf){
 const g=group(ship,hub),b=new Kit(),h=new Kit();
 const signals=radiator(g,surf,b,h);
 b.mesh(g,surf.mat);h.mesh(deck,surf.mat,hub);
 return s=>{
   if(s.distance>=1450&&s.d<=0){g.visible=false;return;}
   signals.uniforms.power.value=(1-ramp(-10,-9.12,s.d))*.73;
   const d=s.d;
   if(d<=-timeToSeparation){
     g.visible=true;g.position.copy(hub);g.quaternion.identity();return;
   }
   const f=d>0?s.fragment(4):null;
   g.visible=!f||f.active&&f.distance<44000;
   if(!g.visible)return;
   const coast=s.sep-cueTime(-timeToSeparation,s.sep,s.blast);
   const t=coast+(f?Math.max(0,f.emitTime-s.sep):s.time-s.sep);
   // The fragment's transported orbit starts at the centre of mass, not
   // the hinge. No corner can swing through the lock or return walkway.
   const c=start.clone().addScaledVector(velocity,Math.min(coast,t));
   const inv=s.hull.clone().invert();
   if(f)c.add(s.offset).add(V().fromArray(f.pos)).sub(s.root).applyQuaternion(inv);
   else c.applyQuaternion(inv).add(origin);
   g.quaternion.setFromAxisAngle(axis,rate*t).premultiply(initial).premultiply(inv);
   g.position.copy(c).sub(cog.clone().applyQuaternion(g.quaternion));
 };
}

// Doors in the utility tunnel crown. Components are dimensioned in the
// tangent plane of the crown, then rotated as a unit into tunnel space.
function roofCassette(b,bay,surf,x,i){
 const q=rx(-72),origin=V(x,.928,.193);
 const p=(u,v,d)=>V(u,v,d).applyQuaternion(q).add(origin);
 const plate=(u,v,d,w,h,t,c,r=.029)=>b.panel(p(u,v,d),[w,h,t],c,r,.21*t,q,2);
 const rail=(u,U,v,d,r,c)=>stay(b,p(u,v,d),p(U,v,d),r,c,9);
 const side=i%3,frame=side===0?'mist':side===1?'pearl':'pale';
 plate(0,0,0,1.164,.653,.088,frame,.091);
 plate(0,.039,.049,1.081,.461,.022,'ti',.063);
 plate(0,.039,.062,1.037,.418,.021,'blackMetal',.052);
 if(side===0){
   // Twin airless cooling loops. Clamp strips and fittings share their
   // endpoint seats with the axial tubes, including the recessed return.
   plate(0,.039,.076,.956,.336,.027,'vent',.036);
   for(let k=-2;k<=2;k++){
     rail(-.46,.46,.036+k*.058,.106,.018,k===-1?'bronze':'satin');
   }
   for(let s of [-1,1]){
     plate(s*.391,.041,.108,.099,.376,.057,'ti',.023);
     plate(s*.391,.041,.139,.064,.305,.011,'white',.016);
   }
   plate(-.038,.041,.113,.071,.397,.047,'steel',.012);
 }else if(side===1){
   plate(0,.039,.076,.964,.352,.044,finish('silverMLI',.536),.045);
   for(let k of [-1,1]){
      rail(-.47,.47,.039+.124*k,.116,.025,'satin');
      plate(.412*k,.039,.126,.069,.39,.056,'ti',.019);
   }
   plate(0,.039,.106,.733,.197,.051,'pale',.039);
   plate(-.237,.039,.137,.169,.133,.02,'blackMetal',.018);
   for(let k of [-1,1])plate(-.237+k*.047,.039,.15,.049,.09,.018,'satin',.007);
   if(i<8)mark(bay,surf,p(.091,.039,.132),.413,.115,(c,w,h)=>{
     stencil(c,'HX '+String(i+1).padStart(2,'0'),0,h*.51,h*.78,darkInk,'left',700,w*.57);
     rule(c,.609*w,h*.118,w*.016,h*.754,darkInk);
     barcode(c,w*.682,h*.197,w*.309,h*.643);
   },'pale',q);
 }else{
   plate(0,.039,.074,.988,.379,.038,'pearl',.049);
   plate(.231,.039,.096,.397,.269,.022,'ti',.032);
   plate(.231,.039,.108,.346,.218,.016,'blackMetal',.026);
   for(let k=-2;k<=2;k++)plate(.231+.061*k,.039,.117,.027,.166,.024,'satin',.011);
   plate(-.224,.039,.097,.381,.217,.031,'mist',.04);
   plate(-.224,.039,.115,.34,.174,.017,'dark',.028);
   rail(-.375,-.074,.04,.156,.025,'ochre');
   for(let s of [-1,1])plate(-.224+s*.147,.04,.137,.059,.132,.091,'ti',.021);
 }
 for(let s of [-1,1]){
   const u=s*.524;
   for(let v of [-.226,.232]){
     b.line(p(u,v,.053),p(u,v,.079),.033,'graphite',9);
     b.line(p(u,v,.078),p(u,v,.086),.022,'satin',6);
   }
 }
 // Covered hinge and exposed stainless safety wire.
 rail(-.448,.448,-.228,.068,.024,'satin');
 for(let u of [-.402,-.103,.103,.402])rail(u-.044,u+.044,-.228,.068,.036,'steel');
}

export function serviceBridge(deck,surf,lamps){
 const bay=group(deck,[3.65,-2.923,-5.63],aim(-5)),b=new Kit();
 const mid=-.244;
 b.line([-9.17,0,0],[12.16,0,0],.957,'ti',24);
 b.line([-10.04,0,0],[-9.17,0,0],.627,'pearl',32,.957);
 b.line([-10.165,0,0],[-10.03,0,0],.633,'blackMetal',32);
 b.line([-10.217,0,0],[-10.168,0,0],.522,'satin',32);
 b.line([-10.221,0,0],[-10.214,0,0],.477,'sapphire',32);
 for(let i=0;i<15;i++){
   const x=-8.566+i*1.251;
   b.line([x-.609,0,0],[x+.602,0,0],.983,i%4?'pearl':'pale',24);
   b.line([x-.62,0,0],[x-.55,0,0],1.004,'satin',24);
   // Circumferential anti-meteoroid covers break at the glazing sill.
   roofCassette(b,bay,surf,x,i);
   for(let s of [-1,1]){
     const k=x+s*.447;
     b.panel([k,.811,.623],[.101,.14,.331],'ti',.028,.012,rx(46),2);
     b.panel([k,.842,.651],[.061,.133,.252],'pale',.019,.006,rx(46),2);
   }
   b.panel([x,.656,.807],[1.137,.135,.199],'ti',.036,.011,eye,3);
   for(let k of [-1,1])b.panel([x+k*.449,.661,.912],[.183,.106,.068],'pale',.034,.007,eye,3);
   b.bolt(x-.449,.661,.95,.018);b.bolt(x+.449,.661,.95,.018);
   b.panel([x,.052,.764],[1.206,1.182,.543],'pearl',.202,.078,eye,4);
   b.panel([x,.166,1.012],[1.091,.685,.111],'blackMetal',.19,.028,eye,4);
   b.panel([x,.166,1.056],[.998,.598,.063],'shade',.157,.017,eye,4);
   const light=surf.make(),p=new Kit();
   for(let j=-1;j<=1;j++){
     const a=x+j*.283;
     b.panel([a,.151,1.092],[.267,.424,.021],'clear',.068,.006,eye,3);
     p.panel([a,.153,1.104],[.215,.339,.012],lit(2.51,1.853,1.176),.044,.003,eye,3);
     b.box([a,.218,1.113],[.227,.023,.019],'blackMetal');
   }
   p.mesh(bay,light);lamps.push(light);
   b.box([x,-.387,1.039],[.68,.082,.018],'graphiteBlue');
   for(let d of [-1,1])for(let k of [-1,1])b.bolt(x+.542*k,.047+d*.437,1.037,.0134);
   for(let j=0;j<5;j++)b.box([x-.231+j*.117,-.388,1.049],[.061,.047,.006],'ti');
 }
 b.line([-9.28,-.66,.831],[12.13,-.66,.831],.071,'satin',14);
 for(let d of [-1,1]){
   const y=.839+d*.044,z=.661-d*.053;
   stay(b,[-9.137,y,z],[9.542,y,z],.033,d<0?'steel':'satin',12);
   for(let j=0;j<15;j++){
     const x=-8.566+j*1.251;
     for(let s of [-1,1])stay(b,[x+s*.398,y,z],[x+s*.493,y,z],.047,'blackMetal',10);
   }
 }
 b.line([-9.28,-.792,.813],[12.13,-.792,.813],.034,'dark',12);
 // Attachment spars stay under the wing root, away from the sweep.
 for(let i of [1,4,8,11,14]){
   const x=-9.19+i*1.251;
   // Upper lugs bear on the cylindrical hard points above the viewports.
   b.panel([x,.876,.554],[.361,.381,.721],'satin',.086,.026);
   b.panel([x,.889,.773],[.283,.297,.397],'ti',.094,.012);
   b.panel([x,.886,.944],[.308,.321,.073],'steel',.059,.016);
   b.disc(x,.893,.991,.145,.049,'satin',24);
   b.disc(x,.893,1.034,.126,.061,'blackMetal',20);
   for(let k=0;k<3;k++){
     const z=1.095+.059*k,y=.903+.003*k;
     stay(b,[x,y,z],[x,y+.002,z+.025],.138,k===1?'brass':'ti',16);
   }
   b.line([x,.893,.942],[x,1.115,4.31],.119,'ti',12);
   b.line([x,1.115,4.31],[x+.716,1.462,6.056],.117,'satin',12);
   b.line([x+.116,.878,.819],[x+.091,1.112,4.215],.041,'bronze',10);
   b.line([x-.212,.834,.767],[x-.082,1.112,4.246],.046,'steel',10);
   b.panel([x,1.113,4.288],[.405,.28,.362],'pearl',.069,.013,eye,3);
   for(let k=0;k<3;k++){
      const z=1.213+k*1.357;
      b.panel([x-.024,.921+k*.088,z],[.601,.284,.171],'pale',.068,.015,eye,3);
   }
 }
 b.mesh(bay,surf.mat).layers.enable(2);
}
