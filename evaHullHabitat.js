import {V,rad} from './evaMotion.js';
import {Kit,group,lit} from './evaKit.js';
import {rx,eye,mark,stencil,rule,darkInk,softInk} from './evaFoundry.js';
import {position as pos,face,align,circle,finish,spin,skinPlate,stay} from './evaHullFabrication.js';
import {distanceSwitch,orbitalRing} from './evaHullDistant.js';

const {PI,sin,cos}=Math;
const lamp=[lit(2.41,1.97,1.44),lit(.96,1.51,1.93),lit(1.44,1.61,1.76),lit(.53,.65,.77)];
const warm=lit(1.82,1.53,1.11),cold=lit(.515,1.893,2.639);
const paint=['pearl','white','pearl','pale','pearl','pearl','ice','white'];
const pair=[-1,1],mirrored=rx(180);
const ceramic=(c,g=1)=>finish(c,g,12);
const foil=finish('gold',.737),insulation=finish('silverMLI',.529);

// The outer closure is a rolled pressure dome, with a separate blanket
// on its steep shoulder and an annular equipment well around the docking neck.
function shoulder(b,trim,z,s,R,count,detail){
 const q=s>0?eye:mirrored,n=count*(detail?5:2),o=[0,0,z];
 const turn=(profile,c)=>spin(b,o,profile,c,n,q);
 const neck=Math.max(5.89,R*.609);
 turn([[R-.324,-1.586,-75,.55],[R+.053,-1.542,-46],[R+.16,-1.277,0],
       [R+.16,-1.142,0],[R+.122,-1.092,44],[R-.024,-1.091,90]],'ti');
 turn([[R-.152,-1.12,0,.66],[R+.024,-1.055,-68],[R+.19,-.872,-19],
       [R+.225,-.561,0],[R+.225,.019,0],[R+.173,.274,22],
       [R+.067,.469,45],[R-.078,.596,57],[R-1.691,1.577,63,.91],
       [R-1.907,1.67,81,.83],[R-2.077,1.684,90,.75],
       [R-2.142,1.616,151,.54],[R-2.16,1.287,180,.46]],'pearl');
 turn([[R-.18,-1.346,0],[R-.18,-.48,0]],'blackMetal');
 turn([[R+.211,-.561,-61],[R+.262,-.51,0],[R+.262,-.389,0],[R+.206,-.344,63]],'inox');
 turn([[R-1.858,1.363,53],[R-2.332,1.573,77],[neck+.34,2.207,76,.5],
       [neck,2.233,90],[neck-.09,2.289,45],[neck-.09,2.52,0]],detail?insulation:'steel');
 turn([[R-2.05,1.44,0],[R-2.298,1.695,74],[R-2.598,1.725,90],[R-2.662,1.514,157]],'blackMetal');
 turn([[neck+.09,2.011,-61],[neck+.32,2.198,-21],[neck+.289,2.354,35],
       [neck+.091,2.416,87],[neck-.217,2.416,90]],'satin');
 turn([[neck-.028,2.36,0],[neck-.028,2.65,0],[neck-.154,2.682,90],[4.526,2.682,90]],'dark');
 if(!detail)return;
 const step=circle/count,theta=s*58.6*rad;
 for(let j=0;j<count;j++){
   const a=step*j,h=R-.74;
   // Shingled nose-cone panels end above the dark interstage; no flat
   // end caps bridge the gap between modules of different diameters.
   skinPlate(trim,h,a,z+1.166*s,h*step-.088,1.874,j%5===4?'pale':'pearl',.204,.168,.052,4,theta,1);
   if(cos(a-.29)>.24)continue;
   const t=a+step*.5,r0=R-2.414,r1=neck+.059;
   const p=(r,f,d=0)=>pos(r,t,z+s*f,d);
   if(j%3===1){
     // Formed elbow protectors let the feed line turn into the axial bore.
     const d=R-2.436-neck;
     skinPlate(trim,R-2.401-d*.49,a,z+2.125*s,2.48,d*1.093,'graphite',
                   .485,.287,.106,3,s*73*rad,1);
     skinPlate(trim,R-2.401-d*.49,a,z+2.221*s,2.183,d*.997,foil,
                   .252,.214,.072,3,s*73*rad,1);
     for(let k of pair)stay(trim,pos(r0,a,z+s*1.823,k*.724),
        pos(r1,a,z+s*2.588,k*.524),.119,'satin');
   }
   if(j%4===2){
     skinPlate(trim,h,a,z+1.272*s,h*step*.74,.588,'dark',.168,.133,.042,4,theta,1);
     skinPlate(trim,h,a,z+1.318*s,h*step*.613,.377,'vent',.102,.089,.031,4,theta,1);
   }
   if(j%2===0){
     stay(trim,p(r0,1.636),p(r1,2.334),.142,'satin',7);
     stay(trim,p(r0,1.705,.276),p(r1,2.31,.276),.079,'bronze',6);
   }else{
     stay(trim,p(r0,1.629),p(r1,2.344),.254,'ti',8,.178);
     stay(trim,p(r0,1.692),p(r0-.544,1.822),.309,'pale',8,.309);
   }
 }
}

// Spring rails carry a replaceable heat exchanger. The pipes are exposed
// at one end; the fluted titanium covers stop short of the quick disconnects.
function cooler(b,a,r,z,width,length,k,detail){
 const w=width*.78,h=Math.min(length*.76,7.84);
 const panel=(R,W,H,c,d,rr,e)=>skinPlate(b,r+R,a,z,W,H,c,d,rr,e,3,0,2);
 panel(.278,w,h,'ti',.328,.499,.092);
 panel(.317,w-.259,h-.286,'blackMetal',.157,.38,.048);
 panel(.333,w-.428,h-.48,'heat',.142,.293,.024);
 const quantity=detail?9:5;
 for(let j=0;j<quantity;j++){
   const t=a+(j-(quantity-1)*.5)*(w-.92)/(quantity-1)/r;
   stay(b,pos(r+.404,t,z-h*.457),pos(r+.404,t,z+h*.457),j===0?.079:.067,
        j===0&&k%2===0?'brass':j%4===1?'satin':'ti',6);
 }
 for(let s of pair){
   const y=z+s*(h*.5-.291);
   skinPlate(b,r+.495,a,y,w-.331,.298,'satin',.18,.085,.086,3,0,1);
 }
 if(k%2===0){
   const t=a+.211*w/r;
   skinPlate(b,r+.541,t,z,w*.298,h-.107,'steel',.238,.142,.049,2,0,1);
   skinPlate(b,r+.626,t,z+.109*h,w*.267,h*.623,'pale',.197,.164,.057,2,0,1);
   skinPlate(b,r+.654,t,z+.133*h,w*.177,h*.332,'vent',.108,.068,.031,2,0,1);
 }else{
   const at=(u,v,h)=>pos(r+h,a+u/r,z+v);
   for(let s of pair){
     const v=s*h*.273;
     stay(b,at(-w*.432,v,.473),at(w*.432,v,.473),.082,'satin');
     for(let t of pair) b.box(at(w*.429*t,v,.439),[.32,.232,.221],'ti',0,align(a));
   }
 }
}

// A shielded pair of pump cartridges, their supply risers and the
// braided return. The dark, sunken trough between the covers is open.
function pumps(b,a,r,z,width,length){
 const w=Math.min(width*.77,4.448),L=Math.min(length*.802,8.456);
 const at=(s,u,v)=>pos(r+s,a+u/r,z+v),flat=face(a);
 const plate=(s,u,v,W,H,c,dep,round,e)=>skinPlate(b,r+s,a+u/r,z+v,W,H,c,dep,round,e,3,0,2);
 plate(.286,0,0,w,L,'ti',.231,.427,.064);
 plate(.323,0,0,w-.216,L-.31,'blackMetal',.142,.339,.043);
 plate(.371,-.142*w,0,w*.514,L-.501,'graphite',.144,.272,.06);
 const rail=w*.189;
 for(let i=0;i<4;i++){
   const y=rail+.186*i;
   const shade=i===0?'bronze':i===2?'satin':'ti';
   stay(b,at(.472,y,-L*.414),at(.472,y,L*.414),i===2?.097:.074,shade,7);
 }
 for(let k of pair){
   const v=k*L*.236;
   plate(.526,-.142*w,v,w*.471,L*.426,'pale',.214,.269,.087);
   plate(.562,-.146*w,v,w*.407,L*.373,k>0?'pearl':'mist',.129,.179,.047);
   plate(.598,-.146*w,v+k*L*.089,w*.324,L*.112,k<0?'vent':'porous',.092,.146,.041);
   for(let d of pair){
     const x=v-k*L*.099;
     const u=-.146*w+.402*d;
     const c=at(.584,u,x),q=face(a+u/r);
     spin(b,c,[[.263,-.078,0],[.246,.042,28],[.192,.101,81],[.118,.104,90],[.107,.056,154]],'satin',10,q);
     spin(b,c,[[.132,.009,10],[.123,.087,14],[0,.087,90]],'blackMetal',8,q);
   }
   plate(.606,rail+.279,k*L*.409,1.068,.335,'satin',.307,.116,.079);
   plate(.568,rail+.279,k*L*.216,.984,.179,'steel',.225,.068,.038);
 }
 plate(.584,rail+.284,0,.998,.241,'pale',.248,.097,.054);
 for(let d of pair){
   const y=d*w*.472;
   stay(b,at(.427,y,-L*.416),at(.427,y,L*.416),.059,'satin',7);
   for(let k of [-1,0,1])b.box(at(.351,y,L*.392*k),[.342,.171,.26],'ti',0,flat);
 }
}

// Two low-profile locking bars and a latch socket scale the removable
// thermal covers, without covering the wide ceramic field between them.
function latches(b,a,R,z,width,length){
 const t=width*.343,u=length*.36;
 for(let v of pair){
   const phi=a+v*t/R;
   const ends=[z-u,z+u];
   for(const m of ends){
     const f=face(phi);
     b.panel(pos(R+.214,phi,m),[.817,.266,.194],'ti',.072,.046,f,1);
     b.panel(pos(R+.317,phi,m),[.626,.159,.053],'blackMetal',.061,.018,f,1);
     stay(b,pos(R+.356,phi,m-.219),pos(R+.356,phi,m+.219),.059,'satin',6);
   }
 }
}

// Service recess, with double pane, rolled lip and split closure.
function instrument(b,a,r,z,w,k){
 const q=face(a),at=(d,t=0,l=0)=>pos(r+d,a,z+l,t),len=Math.min(2.97,w*.98);
 if(k%3===1){
   const R=Math.min(1.154,.235*w);
   spin(b,at(.03),[[R,.02,-13],[R,.201,0],[R*.962,.261,46],
      [R*.87,.298,90],[R*.834,.267,129],[R*.77,.158,147]],'satin',22,q);
   spin(b,at(.152),[[R*.82,.032,0],[R*.712,.154,90],[R*.595,.154,90],[R*.523,.122,135]],'dark',22,q);
   spin(b,at(.186),[[R*.634,.032,50],[R*.548,.117,61],[R*.248,.192,82],[0,.209,90]],'sapphire',22,q);
   for(let j=0;j<4;j++){
     const ang=j*PI*.5+PI*.25;
     b.box(at(.227,R*.924*cos(ang),R*.924*sin(ang)),[.172,.19,.136],'ti',0,q);
   }
   // Hinged storm shutter is stowed on the pressure-side rim.
   b.panel(at(.417,.04,-R*.932),[.313,R*1.214,.349],'ti',.091,.036,q,2);
   stay(b,at(.557,-R*.623,-R*.912),at(.557,R*.623,-R*.912),.112,'satin',9);
   for(let s of pair) b.box(at(.531,R*.557*s,-R*.922),[.324,.184,.363],'steel',0,q);
 }else{
   b.panel(at(.197),[len,w*.46,.207],'dark',.465,.069,q,3);
   b.panel(at(.308),[len-.207,w*.46-.207,.145],'pale',.366,.051,q,3);
   b.box(at(.382,.02,-len*.191),[.22,w*.27,.06],'blackMetal',0,q);
   b.box(at(.41,.023,-len*.191),[.081,w*.236,.067],'satin',0,q);
   for(let s of pair)b.box(at(.388,.172*w*s,.463),[.418,.098,.074],'ti',0,q);
   for(let s of pair){
     const x=.297*len;
     b.panel(at(.392,.106*w*s,x),[.456,.417,.124],'ti',.076,.031,q,1);
     spin(b,at(.453,.106*w*s,x),[[.122,-.04,0],[.122,.043,7],[.082,.081,84],[0,.081,90]],'blackMetal',8,q);
   }
   b.box(at(.389,0,.028),[.209,.187*w,.032],k%2?'ochre':'graphiteBlue',0,q);
 }
}

// Umbilicals enter through an insulated equipment well. The line centre
// paths rise over its rim, diverge and tuck under the valve cover at one end.
function umbilical(b,a,r,z,width,len,k){
 const w=width*.796,h=Math.min(9.71,len*.803),q=face(a);
 const at=(u,v,d)=>pos(r+d,a+w*u/r,z+v*h);
 const plate=(u,v,d,x,y,c,t,cr)=>skinPlate(b,r+d,a+w*u/r,z+v*h,w*x,h*y,c,t,cr,t*.27,3,0,1);
 plate(0,0,.309,1,1,'steel',.225,.3);
 plate(0,0,.366,.937,.962,'blackMetal',.163,.276);
 plate(-.08,0,.411,.713,.928,k%3?insulation:foil,.148,.219);
 for(let i=0;i<5;i++){
   const x=(i-2)*.131-.084,v=.243-.03*Math.abs(i-2);
   b.hose([at(x,-.384,.437),at(x,-.284,.624),at(x,v-.169,.637),
     at(x+.08,v-.021,.673),at(x+.08,.354,.469)],i===0?.128:.087,
     ['ti','brass','satin','graphite','satin'][i],8,6);
   stay(b,at(x,-.221,.617),at(x,-.193,.627),i===0?.158:.114,'dark',6);
 }
 for(let v of [-.31,-.132,.077,.302]){
   const edge=Math.abs(v)>.2;
   plate(-.02,v,edge?.825:.793,.821,edge?.118:.039,edge?'ti':'satin',.416,.087);
 }
 plate(.347,-.042,.746,.194,.697,'pearl',.428,.132);
 plate(.347,.113,.796,.124,.301,'vent',.109,.071);
 for(let s of pair){
   b.panel(at(.347,-.219+s*.065,.782),[.254,.391,.116],s>0?'graphiteBlue':'ochre',.055,.021,q,1);
 }
}

function registration(root,surf,a,r,z,width,idx){
 const [type,num]=[['HAB','01'],['LAB','02'],['HAB','03'],['AUX','04']][idx];
 // Ink is applied directly to the largest ceramic blanket; no raised
 // nameplates, backlit text or fasteners on the printing surface.
 const w=Math.min(width*.41,4.537),h=w*.338;
 mark(root,surf,pos(r+.016,a,z),w,h,(c,W,H)=>{
   stencil(c,num,.017*W,.55*H,H*1.023,'#253947','left',600,.384*W,-8);
   rule(c,.474*W,.198*H,.009*W,.679*H,'#566370');
   stencil(c,type,.528*W,.452*H,H*.614,darkInk,'left',500,.437*W,11);
   rule(c,.534*W,.778*H,.286*W,.069*H,softInk);
   for(let i=0;i<4;i++)rule(c,(.856+.028*i)*W,.778*H,.013*W,.069*H,'#3b4e61');
 },'pearl',face(a));
}

export function manifold(hub,b,trim,glow,z,R,length,idx,surf,print){
 const D=length*.5,detail=idx<5,dir=idx%2?1:-1;
 const count=idx===0?24:idx<3?20:16,step=circle/count,w=R*step;
 const meridians=detail?count*5:count*2;
 // The sealed liner continues beneath the Whipple shields and the glass.
 spin(b,[0,0,z],[[R-.247,-D+.74,0],[R-.247,D-.74,0]],'dark',meridians);
 for(const s of pair)shoulder(b,trim,z+ D*s,s,R,count,detail);
 const gallery=z+dir*(D-2.683),start=z-dir*(D-1.604),end=gallery-dir*1.084;
 const lengthZ=Math.abs(end-start),gap=detail?(idx===3?2.418:1.694):.857;
 const split=[.426,.63,.574,.409,.573][idx]??.518;
 const belt=start+dir*lengthZ*split;
 const span1=lengthZ*split-gap*.5,span2=lengthZ*(1-split)-gap*.5;
 const first=start+dir*span1*.5,last=end-dir*span2*.5;
 const turn=(m,profile,c)=>spin(b,[0,0,m],profile,c,meridians);
 turn(gallery,[[R-.212,-1.116,-9],[R-.128,-.827,0],[R-.128,.827,0],[R-.212,1.116,8]],'shade');
 turn(belt,[[R-.17,-gap*.54,0],[R-.17,gap*.54,0]],'blackMetal');
 if(detail){
   turn(belt,[[R-.139,-gap*.335,0],[R-.139,gap*.335,0]],finish('silverMLI',.377));
 }
 for(const side of pair){
   turn(gallery+.974*side,[[R-.17,-.100,-72],[R+.132,-.052,-24],
          [R+.132,.051,18],[R-.17,.1,67]],'inox');
   turn(belt+(gap*.5-.081)*side,[[R-.226,-.1,-74],[R+.178,-.1,-74],
          [R+.254,-.061,-32],[R+.254,.061,32],[R+.178,.1,74],[R-.213,.1,83]],'satin');
   if(detail)turn(belt+.194*side*gap,[[R-.157,-.088,-37],[R-.018,-.055,-21],[R-.018,.055,21],
          [R-.157,.088,46]],side>0?'ti':'bronze');
 }
 const named=[12,11,11,9][idx];
 for(let j=0;j<count;j++){
   const a=step*j,q=align(a),seam=a+step*.5,close=detail&&cos(a-.31)<.22;
   const labelled=j===named,k=j+3*idx,chem=(k+Math.floor(j/4))%5;
   const shade=paint[(j+2*idx)%8],color=labelled?'pearl':shade;
   const width=w-(detail?.203:.135),r=R+.15;
   // Expansion spaces and the depth of the removable skins are actual
   // geometry, including the sloped edge in grazing views.
   let firstPoint=b.xyz.length/3;
   skinPlate(b,r,a,first,width,span1-.042,ceramic(shade),.448,.316,.082,detail?5:4,0,close?2:1);
   if(close)print.plate(b,firstPoint,(7*k+1)%16);
   firstPoint=b.xyz.length/3;
   skinPlate(b,r,a,last,width,span2-.042,ceramic(color),.448,.349,.091,detail?5:4,0,close?2:1);
   if(close)print.plate(b,firstPoint,labelled?6:(5*k+3)%16);
   if(labelled)registration(hub,surf,a,r,last+span2*.224,span2,idx);
   if(close){
     const occupied=idx===0&&(j===13||j===14);
     if(!occupied){
       const group=(j+idx)%5;
       const service=idx===3&&(j===8||j===11)||idx===0&&j===11||
                     idx===1&&j===10||idx===2&&j===11||idx===4&&j===10;
       const feed=!service&&(j===named+1||j===named-2||idx===4&&j===9);
       if(feed){
         umbilical(trim,a,R,first,width,span1,k);
       }else if(service){
         pumps(trim,a,R,first,width,span1);
       }else if(group===2||group===0&&!labelled){
         const rear=group===0&&idx!==1;
         cooler(trim,a,R,rear?last:first,w,rear?span2:span1,k,true);
       }else if(chem===3||chem===2){
         instrument(trim,a,R,first,w,k);
       }else if(!labelled&&chem===1){
         instrument(trim,a,R,first,w,1);
       }
       if(labelled){
         instrument(trim,a,R,last-span2*.247,w,idx===1?2:1);
         latches(trim,a,R,last,w,span2);
       }else if(group===1||group===4){
         instrument(trim,a,R,last,w,k+1);
       }else if(group===3&&span2>8){
         cooler(trim,a,R,last,w,span2,k,false);
       }
       if((chem===0||chem===4)&&!service&&!feed&&group!==2){
         const v=first-dir*(span1*.5-1.03);
         skinPlate(trim,r+.097,a,v,w*.672,.864,'mist',.14,.192,.042,4,0,1);
         skinPlate(trim,r+.14,a,v,w*.611,.542,'vent',.068,.118,.025,3,0,1);
       }
       if(group===0&&idx===1&&!labelled||!labelled&&group===2){
          umbilical(trim,a,R,last,width,span2,k+1);
       }
       if(j%2===0&&!labelled&&group!==0&&group!==2)latches(trim,a,R,last,w,span2);
     }
     // Independent metal tracks retain adjacent blankets. A doubled
     // pipe set crosses the thermal joint only at a flanged seat.
     const seamQ=align(seam);
     for(let [m,span] of [[first,span1],[last,span2]]){
       const d=span*.5-.19;
       if(k%3===1){
         stay(trim,pos(R+.164,seam,m-d),pos(R+.164,seam,m+d),.127,'ti',8);
         // Segmented insulation and bright metal compression collars.
         for(let s of pair){
           stay(trim,pos(R+.217,seam,m+s*.128),pos(R+.217,seam,m+s*(d-.742)),.184,
               s<0?insulation:'steel',9);
           stay(trim,pos(R+.217,seam,m+s*.098),pos(R+.217,seam,m+s*.231),.202,'satin',9);
         }
       }else{
         for(const side of pair)stay(trim,pos(R+.19,seam,m-d,side*.083),pos(R+.19,seam,m+d,side*.083),
             .067,k%4===0&&side<0?'bronze':'satin',7);
       }
       for(const s of pair){
         const y=m+s*(d-.596);
         trim.box(pos(R+.108,seam,y),[.434,.417,.462],'steel',0,seamQ);
         trim.box(pos(R+.335,seam,y),[.405,.094,.265],'pale',0,seamQ);
       }
     }
     if(j%2===1){
        trim.panel(pos(R+.277,seam,belt),[gap+1.022,.719,.346],'ti',.22,.089,face(seam),2);
        trim.panel(pos(R+.457,seam,belt),[gap+.559,.52,.105],'pearl',.154,.039,face(seam),2);
        trim.box(pos(R+.508,seam,belt),[.193,.061,gap+.06],'dark',0,seamQ);
     }else{
        trim.box(pos(R-.036,seam,belt),[.41,.413,gap-.27],'ti',0,seamQ);
     }
     const center=idx===3?.018:-.014;
     for(let m=0;m<3;m++){
        const t=a+step*(m-1)*.266;
        skinPlate(trim,R+.053,t,belt+center,w*.149,gap*.62,j%4===1?'ti':'steel',.198,.136,.065,2,0,1);
        const r=R+.113,v=belt+.292*gap;
        stay(trim,pos(r,t,v),pos(r,t,belt-.292*gap),.072,'satin',7);
     }
   }else if(j%3===2&&!labelled){
     skinPlate(trim,R+.295,a,last,w*.634,span2*.596,'vent',.259,.31,.074,3,0,1);
     for(let s of pair)trim.box(pos(R+.266,a,last,s*w*.221),[.117,.211,span2*.521],'ti',0,q);
   }
   // Independent pressure panes with a raised perimeter reveal. The
   // luminous part occupies only the upper part of an occupied cell.
   for(let i=-1;i<=1;i++){
     const m=a+step*i*.251,w0=Math.min(1.113,w*.186),id=k*3+i+3;
     if(!detail){
       skinPlate(b,R+.071,m,gallery,w0,1.184,'blackMetal',.308,.229,0,1,0,1);
       if(id%4===1)skinPlate(glow,R+.165,m,gallery,w0*.633,.601,lamp[k%4],0,.148,0,1,0,1);
       continue;
     }
     if(i===0&&j%5===4){
       skinPlate(b,R+.101,m,gallery,w0,1.228,'steel',.303,.218,.079,1,0,1);
       skinPlate(b,R+.128,m,gallery,w0*.61,.951,'vent',.112,.151,.04,1,0,1);
       continue;
     }
     skinPlate(b,R+.041,m,gallery,w0,1.249,'ti',.244,.314,.073,1,0,close?3:1);
     skinPlate(b,R+.087,m,gallery,w0-.168,1.073,'sapphire',.078,.242,.029,1,0,close?3:1);
     if(id%7!==2&&id%5!==1){
       const h=id%3===1?.363:id%4===0?.723:.571;
       skinPlate(glow,R+.131,m,gallery+.356-h*.5,(w0-.313),h,
           finish(lamp[(k+Math.floor(j/3))%4],id%4===0?.63:.87),0,.12,0,1,0,close?3:1);
       if(close&&id%3!==1){
         trim.box(pos(R+.154,m,gallery+.198),[w0-.22,.081,.058],'dark',0,align(m));
       }
     }
   }
   const r2=R+.199;
   if(j%4===0){
      skinPlate(b,r2,seam,gallery,.479,1.869,'ti',.409,.185,.083,1,0,1);
      skinPlate(glow,r2+.058,seam,gallery,.118,1.287,cold,0,.058,0,1,0,1);
   }
 }
}

// The six pressurised transfer shafts and their outboard torque stays
// rotate as a unit with the annulus. The main stays run beside the
// pressure tube, with their clevises on the inside of the load ring.
function causeway(b,glass,a,R,side){
 const q=face(a),flat=align(a),end=R-3.34;
 const at=(r,t=0,h=0)=>pos(r,a,h,t);
 const turn=(profile,c,n=16)=>spin(b,[0,0,0],profile,c,n,q);
 turn([[2.906,8.514,-12],[2.871,9.82,7],[2.444,10.195,38],[1.827,11.848,14],
       [1.36,12.021,29],[1.351,end-6.408,-5],[1.735,end-4.436,-18],
       [2.167,end-3.226,-23],[2.56,end-2.95,-44],[2.704,end-.123,0],[2.658,end+.482,0]],'steel');
 turn([[2.752,9.511,-32],[2.968,9.813,0],[2.853,10.331,31],[2.289,10.812,46],
       [1.971,11.858,9],[1.947,12.326,0],[1.418,12.559,68]],'pearl');
 turn([[1.648,end-5.663,-51],[1.946,end-5.562,-31],[2.553,end-3.267,-23],
       [2.726,end-2.636,0],[2.772,end-1.822,0],[2.651,end-1.633,40]],'pearl');
 turn([[2.552,end-1.675,-33],[2.78,end-1.504,0],[2.781,end-1.184,0],[2.573,end-1.052,39]],'blackMetal');
 turn([[1.918,end-5.442,-56],[2.079,end-5.281,-16],[2.56,end-3.57,-12],
       [2.45,end-3.449,56]],insulation);
 turn([[2.446,end-3.821,-64],[2.613,end-3.648,-16],[2.661,end-3.357,-17],
       [2.371,end-3.301,79]],'satin');
 const start=12.515,L=(end-5.697-start)/3;
 for(let j=0;j<3;j++){
   const x=start+j*L,y=x+L;
   turn([[1.291,x,-87],[1.572,x+.12,-38],[1.629,x+.382,0],[1.634,y-.411,0],
         [1.496,y-.204,47],[1.308,y-.175,79]],j===1?'pale':'white',12);
   turn([[1.464,x,-66],[1.674,x+.097,0],[1.674,x+.308,0],[1.551,x+.354,72]],'ti',12);
   const m=(x+y)*.5;
   b.panel(at(m,0,-side*1.624),[1.816,L-.758,.396],j===1?'pale':'ti',.309,.114,flat,2);
   b.panel(at(m,0,-side*1.814),[1.458,L-1.008,.227],j===1?'vent':'blackMetal',.288,.071,flat,2);
   if(j!==1){
     b.box(at(m,.23,-side*1.973),[.165,L-1.867,.121],'satin',0,flat);
     for(let i of [-1,0,1]){
       glass.box(at(m+i*L*.187,-.211,-side*1.955),[.344,L*.139,.092],
          i===0?finish(cold,.21):j===0?cold:warm,0,flat);
     }
   }else{
     b.box(at(m-.48,0,-side*1.993),[1.874,.246,.263],'satin',0,flat);
     b.panel(at(m+.823,0,-side*1.986),[1.174,1.362,.242],foil,.142,.06,flat,1);
   }
   turn([[1.547,y-.934,-78],[1.696,y-.882,-32],[1.696,y-.682,23],[1.564,y-.628,73]],'steel',12);
 }
 for(let s of pair){
   // Insulated flow and return, fastened to a channel facing away from
   // the traffic tube. The heavy stays take tangential loads at the rim.
   stay(b,at(11.214,1.651*s,.31),at(end-4.861,1.651*s,.31),.139,'satin');
   stay(b,at(11.214,1.651*s,-.283),at(end-4.861,1.651*s,-.283),.094,'bronze');
   for(let k=0;k<4;k++){
     const x=start+k*L;
     b.box(at(x,1.614*s),[.437,.367,1.049],'ti',0,flat);
   }
   const angle=a+.198*s,h=-2.427*side;
   const A=at(8.607,-s*2.521,h),B=pos(R-3.373,angle,h);
   const C=at(9.284,-s*2.07,-h),D=pos(R-3.373,angle,-h);
   stay(b,A,B,.213,'satin',8,.152);stay(b,C,D,.115,'ti');
   stay(b,at(10.155,0,side*2.13),pos(R-3.489,a+.196*s,1.731*side),.081,'satin',6);
   for(let t of pair){
     const from=t<0?A:C,to=t<0?B:D;
     const m=V(...to).lerp(V(...from),.133);
     stay(b,m,to,.235,'steel',8,.441);
     const u=V(...from).lerp(V(...to),.133);
     stay(b,from,u,.424,'ti',8,.239);
   }
   // Flared torque box. The alternating web is supported by the long
   // tension chord and the pressure tube's outboard saddle joints.
   const tangent=(r,f)=>{
     const m=(r-A[0]*cos(a)-A[1]*sin(a))/(B[0]*cos(a)+B[1]*sin(a)-8.607);
     return f?V(...A).lerp(V(...B),m):at(r,-s*1.642,-side*.891);
   };
   for(let j=0;j<=3;j++){
     const x=start+j*L;
     stay(b,tangent(x,0),tangent(x,1),.109,'ti',6);
     if(j<3)stay(b,tangent(x,j%2),tangent(x+L,(j+1)%2),.094,'satin',6);
     if(j===1||j===2){
       b.box(tangent(x,1),[.599,.72,.534],'ti',.118,flat);
       b.box(tangent(x,0),[.681,.948,1.727],'steel',.121,flat);
     }
   }
   // End actuators splay away from the bell at the rim.
   stay(b,at(end-6.192,s*1.284,-side*.784),at(end-.446,s*3.421,-side*2.192),.212,'satin',8);
   stay(b,at(end-2.974,s*2.491,-side*1.59),at(end-.371,s*3.467,-side*2.228),.358,'ti',8);
   b.panel(at(end-.581,s*3.428,-side*2.12),[1.018,1.665,1.593],'pale',.164,.093,flat,1);
   b.box(pos(R-3.681,angle,0),[1.106,.894,5.819],'ti',.112,align(angle));
 }
}

// The external impact shield runs on a separate concentric carrier.
// A dark expansion gap, steel lattice and staggered outer arcs break the
// silhouette at the six utility stations without changing the wheel speed.
function outrigger(b,windows,R,side){
 const step=circle/36,O=[0,0,0],f=-side;
 for(const s of pair){
   const q=s>0?eye:mirrored;
   spin(b,O,[[R+5.112,2.396,180],[R+5.112,2.005,-151],[R+5.299,1.908,-90],
     [R+5.633,1.976,-22],[R+5.667,2.326,7],[R+5.52,2.457,61],
     [R+5.112,2.396,114]],'satin',144,q);
 }
 for(let j=0;j<36;j++){
   const a=j*step,u=j%6,w=(R+5.73)*step;
   const p=(r,z,t=0)=>pos(R+r,a,z,t);
   for(let s of pair){
     const st=(r,k,z)=>pos(R+r,a+step*k,z*s);
     stay(b,st(3.527,0,2.061),st(5.33,0,2.179),.221,'steel',6);
     stay(b,st(5.361,-.5,2.18),st(3.558,0,2.129),.113,'satin',6);
     stay(b,st(5.361,.5,2.18),st(3.558,0,2.129),.113,'satin',6);
   }
   if(u===0||u===3){
      const span=u===0?6.98:4.519;
      skinPlate(b,R+5.816,a,0,span,6.655,u?'ti':'pearl',2.441,.442,.215,4);
      skinPlate(b,R+5.977,a,0,span-.659,5.822,u?'heat':'mist',.31,.409,.144,4);
      skinPlate(b,R+3.938,a,4.326*f,span-.066,4.121,'ti',1.357,1.072,.2,4,f*1.281);
      skinPlate(b,R+3.978,a,4.522*f,span-.467,3.729,'pale',.427,.849,.164,4,f*1.281);
      skinPlate(b,R+3.978,a,4.705*f,span-1.279,2.507,u?'steel':'ti',.375,.558,.092,4,f*1.281);
      if(u===0){
        for(let k of pair){
          const angle=a+.035*k;
          skinPlate(b,R+4.16,angle,4.813*f,1.763,1.957,'blackMetal',.29,.216,.084,2,f*1.281);
          skinPlate(windows,R+4.18,angle,4.892*f,1.292,.508,k<0?warm:cold,0,.166,0,2,f*1.281);
        }
      }else for(let k of [-1,0,1]){
        const m=R+3.978+k*.518;
        skinPlate(b,m,a,f*(4.814-.154*k),2.678,.278,'blackMetal',.198,.101,.041,2,f*1.281,1);
      }
   }else{
     stay(b,p(5.371,-2.189),p(5.371,2.189),.173,'ti',7);
     if(u===1||u===5){
       skinPlate(b,R+5.813,a,0,w-.217,4.125,ceramic('pale'),.517,.22,.117,3);
       skinPlate(b,R+5.413,a,2.523*f,w-.322,.391,'white',.297,.121,.071,3,f*PI*.5,1);
     }
   }
   if(u===2||u===4){
     skinPlate(b,R-2.795,a,4.339*f,3.427,2.161,'ti',.768,.314,.149,3,f*2.123);
     skinPlate(b,R-2.846,a,4.451*f,2.97,1.67,'vent',.426,.172,.077,3,f*2.123);
   }
 }
}

function bearing(b,s){
 const o=[0,0,0],q=s===1?eye:mirrored;
 spin(b,o,[[9.506,3.59,0],[9.516,4.182,16],[9.158,4.881,46],
        [8.348,5.371,73],[7.911,5.441,90],[6.018,5.441,90],
        [5.776,5.246,143],[5.717,4.024,180]],'ti',60,q);
 spin(b,o,[[7.316,5.138,0],[7.316,5.611,57],[7.148,5.726,90],
        [6.363,5.726,90],[6.29,5.548,144],[6.29,5.244,180]],'blackMetal',60,q);
 spin(b,o,[[6.69,5.581,0],[6.66,5.809,71],[6.426,5.811,90],[6.365,5.669,145]],'bronze',60,q);
 for(let j=0;j<24;j++){
   const a=circle*j/24;
   skinPlate(b,8.351,a,5.456*s,1.84,1.713,j%4?'pale':'steel',.44,.23,.109,2,s*68*rad,1);
   if(j%4===0)skinPlate(b,8.351,a,5.473*s,.781,1.228,'vent',.12,.111,.041,2,s*68*rad,1);
 }
}

// The axial observation deck is visible broadside throughout the EVA.
// Its windows sit between rounded shield petals at two different angles.
export function wheel(parent,z,R,side,mat,cabin){
 const ring=group(parent,[0,0,z]),b=new Kit(),windows=new Kit(),step=circle/36;
 const O=[0,0,0],L=144;
 outrigger(b,windows,R,side);
 spin(b,O,[[9.565,-4.011,0],[9.565,4.011,0]],'dark',60);
 spin(b,O,[[9.437,-1.746,-54],[9.796,-1.343,0],[9.796,1.343,0],[9.437,1.746,59]],'pearl',60);
 spin(b,O,[[R-3.53,2.999,180],[R-3.53,-2.999,180],[R-3.244,-3.659,-147],
           [R-2.49,-4.142,-112],[R-1.834,-4.349,-90],[R+1.944,-4.349,-90],
           [R+2.918,-3.961,-47],[R+3.311,-3.104,-11],[R+3.335,-2.697,0],
           [R+3.335,2.697,0],[R+3.311,3.104,11],[R+2.918,3.961,47],
           [R+1.944,4.349,90],[R-1.834,4.349,90],[R-2.49,4.142,112],
           [R-3.244,3.659,147],[R-3.53,2.999,180]],'dark',L);
 for(const s of pair){
   const q=s>0?eye:mirrored;
   bearing(b,s);
   spin(b,O,[[R+3.263,2.993,0],[R+3.625,3.226,0],[R+3.313,3.906,44],
       [R+2.679,4.317,74],[R+2.263,4.377,90]],'satin',L,q);
   spin(b,O,[[R+1.23,4.321,0],[R+1.198,4.521,71],[R+1.011,4.573,97],
       [R+.957,4.3,180]],'inox',L,q);
   spin(b,O,[[R-1.661,4.274,0],[R-1.677,4.494,64],
       [R-1.94,4.496,122],[R-1.971,4.112,180]],'ti',L,q);
   spin(b,O,[[R-3.143,3.53,120],[R-3.646,3.27,152],
       [R-3.743,3.046,180],[R-3.469,2.884,230]],'satin',L,q);
 }
 for(let j=0;j<36;j++){
   const a=step*j,w=step*R,G=-side,raised=j%6===0,blind=j%3===0;
   const finishA=raised?'mist':j%2?'white':'pearl';
   for(const s of pair){
     const f=s===G;
     // Narrow end-cap gutters separate the windows from the two
     // armoured tracks. The broad outer track is visible in silhouette.
     skinPlate(b,R+2.067,a,4.622*s,w*1.027,1.918,ceramic(finishA),.551,.262,.131,3,s*74*rad,1);
     skinPlate(b,R-2.697,a,4.131*s,w*.921,1.847,j%3===2?'pale':'pearl',.478,.207,.116,3,s*123*rad,1);
     skinPlate(b,R+3.61,a,2.024*s,w*1.045,2.201,ceramic(finishA),.395,.247,.129,3,0,1);
     if(!f){
       if(blind){
         skinPlate(b,R-.237,a,4.566*s,w*.773,1.931,'steel',.354,.241,.139,2,s*PI*.5,1);
         skinPlate(b,R-.237,a,4.658*s,w*.667,1.077,'vent',.181,.214,.041,2,s*PI*.5,1);
       }else{
         skinPlate(b,R-.237,a,4.409*s,w*.923,2.102,'shade',.171,.203,.079,2,s*PI*.5,1);
         for(let k=-1;k<=1;k++)if((j+k)%4!==2){
           skinPlate(windows,R-.237,a+k*step*.256,4.47*s,1.264,.625,lamp[j%4],0,.132,0,1,s*PI*.5,1);
         }
       }
       continue;
     }
     if(blind){
       skinPlate(b,R-.311,a,4.602*s,w*.839,2.181,raised?'ti':'pale',.39,.429,.13,3,s*PI*.5,2);
       skinPlate(b,R-.311,a,4.669*s,w*.531,1.059,'blackMetal',.154,.247,.059,2,s*PI*.5,1);
       for(let m=-1;m<=1;m++){
         const t=a+m*step*.161;
         skinPlate(windows,R-.311,t,4.714*s,w*.123,.229,m===1?cold:warm,0,.102,0,2,s*PI*.5,1);
       }
     }else{
       skinPlate(b,R-.261,a,4.428*s,w*.945,2.053,'sapphire',.217,.512,.09,3,s*PI*.5,2);
       for(let i=-1;i<=1;i++){
         const t=a+step*i*.277,index=3*j+i+6;
         skinPlate(b,R-.246,t,4.53*s,1.789,1.463,'ti',.199,.298,.118,1,s*PI*.5,1);
         skinPlate(b,R-.246,t,4.617*s,1.519,1.207,'clear',.145,.188,.071,1,s*PI*.5,1);
         if(index%7!==3){
           const col=lamp[(j+(i===-1?2:1))%4];
           skinPlate(windows,R-.173,t,4.688*s,1.221,index%4===1?.375:.761,finish(col,index%4===2?.49:1.68),0,.131,0,1,s*PI*.5,1);
           if(index%3) b.box(pos(R-.179,t,4.736*s),[.086,.974,.101],'dark',0,align(t));
         }
       }
     }
     if(j%3===1){
       skinPlate(b,R+2.021,a,4.752*s,w*.544,.72,'ti',.207,.159,.082,2,s*74*rad,1);
       skinPlate(b,R+2.021,a,4.83*s,w*.449,.361,'blackMetal',.108,.132,.051,2,s*74*rad,1);
     }
     if(j%2===0){
       skinPlate(b,R-2.64,a,4.233*s,w*.793,.311,'satin',.199,.103,.065,2,s*123*rad,1);
     }
   }
   const seam=a+step*.5;
   skinPlate(b,R-3.821,a,0,w*.891,5.416,raised?'steel':'pale',.407,.235,.117,3,PI,1);
   skinPlate(b,R-3.957,a,.041,w*.827,1.52,'sapphire',.197,.208,.08,2,PI,1);
   for(let k=-1;k<=1;k++){
      const t=a+step*k*.231;
      if((j+k+6)%4!==0){
        skinPlate(windows,R+3.374,t,0,1.414,.787,lamp[j%4],0,.163,0,1,0,1);
        if(!raised)skinPlate(windows,R-3.985,t,-.091,1.162,.524,lamp[(j+1)%4],0,.136,0,1,PI,1);
      }
   }
   if(blind){
     const p=(r,z,t=0)=>pos(R+r,seam,z,t);
     for(let s of pair){
       stay(b,p(3.683,-3.39,.213*s),p(3.683,3.39,.213*s),.146,'ti',6);
       stay(b,p(3.683,3.321*s),p(2.161,4.726*s),.179,'satin',6);
       b.box(p(-.239,4.531*s),[.372,5.902,.432],'ti',0,align(seam));
       b.box(p(-.239,4.761*s),[.241,4.526,.113],'satin',0,align(seam));
     }
   }
   if(raised)causeway(b,windows,a,R,side);
 }
 const level=distanceSwitch(b.mesh(ring,mat),orbitalRing(R));
 const lights=windows.mesh(ring,cabin);
 return (t,remote)=>{
   ring.rotation.z=side*(.071*t+.31);
   level(remote);lights.visible=!remote;
 };
}
