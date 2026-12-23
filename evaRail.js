import {Kit,group,lit} from './evaKit.js';
import {V,Q,aim,ramp} from './evaMotion.js';
import {rx,ry,rz,eye,mark,stencil,arrow,recess,rule,PI} from './evaFoundry.js';

const stations=[-4.04,-2.59,-1.15,.29,1.73,3.17,4.61,6.05,7.49,8.93,10.37,11.81];
const trackY=x=>-.488-.2*ramp(-3.45,-4,x);
const breaks=[-4.01,-1.51,.65,2.81,4.97,12.89];
const carriageX=8.842;
// The glove fitter uses the 22 faces of this 36 mm cylinder. Split it
// axially for the saddle and index bands, with no second skin at the
// contact surface. All the grip sections depart with their own support.
function gripTube(k,x0,x1){
 let left=x0;
 const section=(end,finish)=>{
   const right=Math.min(end,x1);
   if(right<=left)return;
   k.line([left,-.327,.331],[right,-.327,.331],.018,finish,22);
   left=right;
 };
 const collar=[[-.077,'ochre'],[-.07,'graphiteBlue'],[-.064,'ochre'],[-.061,'ink'],
   [-.044,'satin'],[-.039,'blackMetal'],[-.026,'ti'],[.026,'inox'],[.039,'ti'],
   [.044,'blackMetal'],[.061,'satin'],[.064,'ink'],[.07,'ochre'],[.077,'graphiteBlue']];
 for(const x of stations){
   if(x<x0||x>x1)continue;
   for(const [d,c] of collar)section(x+d,c);
   const mid=x+.72;
   if(mid+.08<x1){
      section(mid-.022,'ochre');section(mid-.017,'graphiteBlue');
      section(mid-.012,'ochre');section(mid+.012,'bone');
      section(mid+.017,'ochre');section(mid+.022,'graphiteBlue');
   }
 }
 section(x1-.017,'ochre');section(x1-.013,'blackMetal');section(x1,'ti');
}
function saddle(k,x){
 // The reduced stalk meets a two-piece clamp behind the rail. The flats
 // and recessed heads sit entirely behind the graspable diameter.
 k.line([x,-.342,.331],[x,-.385,.331],.014,'inox',14);
 k.line([x,-.346,.331],[x,-.363,.331],.017,'ti',16);
 k.hose([[x,-.373,.331],[x,-.385,.327],[x,-.386,.305],[x,-.386,.114],[x,-.419,.073],[x,-.49,.064]],.0138,'ti',16,10);
 k.line([x,-.464,.064],[x,-.51,.064],.026,'blackMetal',10);
 k.panel([x,-.386,.188],[.062,.052,.115],'ti',.016,.005,eye,3);
 k.panel([x,-.401,.189],[.065,.018,.102],'steel',.008,.003,eye,3);
 for(const z of [.139,.236])k.disc(x,-.386,z,.018,.011,'satin',18);
 k.panel([x,-.449,.142],[.043,.103,.043],'graphite',.014,.004,eye,3);
 k.bolt(x,-.423,.164,.008);
 k.line([x,-.455,.064],[x,-.469,.064],.022,'satin',12);
}
function tread(b,lights,a,i){
 // Each grating is removable. The flush cam heads, pinned lighting
 // channel and serrated wear strips stay below the stirrup structure.
 for(let j=-2;j<=2;j++){
   const m=a+.115*j;
   b.box([m,-1.225,.642],[.038,.006,.862],'ti');
   for(const d of [-1,1])b.box([m+.011*d,-1.2216,.642],[.005,.0014,.825],'satin');
   for(const s of [-1,1])b.box([m,-1.2217,.642+.39*s],[.028,.0016,.012],'carbon');
 }
 for(const sign of [-1,1]){
   const z=.632+sign*.534;
   b.panel([a,-1.229,z],[.604,.005,.042],'blackMetal',.002,.001,eye,2);
   for(const side of [-1,1]){
     const m=a+side*.262;
     b.line([m,-1.227,z],[m,-1.224,z],.019,'ti',12);
     b.line([m,-1.224,z],[m,-1.222,z],.013,'satin',12);
     b.line([m,-1.222,z],[m,-1.2215,z],.0065,'ink',6);
     b.box([m-.034*side,-1.225,z],[.008,.004,.029],i%3===0?'ochre':'steel');
   }
   for(let j=-1;j<=1;j++){
     const x=a+j*.144;
     b.box([x,-1.2259,z],[.138,.002,.022],'steel');
     if(i>1)lights.box([x,-1.224,z],[.128,.002,.012],lit(.67,1.18,1.62));
     else b.box([x,-1.224,z],[.128,.002,.012],'ochre');
   }
 }
}
export function makeRail(deck,surf,frame,rail,rupture){
 const {mat,make}=surf;
 const runway=new Kit(),lights=new Kit(),support=[new Kit(),new Kit(),new Kit()];
 for(let i=0;i<25;i++){
   const x=-5.11+i*.72,a=x+.36;
   for(const z of [.067,1.21]){
     // Box-section longitudinal members, compression diagonals and local
     // ceramic covers. All deck hardware stays below the stirrup soles.
     frame.box([a,-1.299,z],[.719,.119,.088],'ti')
      .box([a,-1.548,z],[.719,.068,.065],'graphite')
      .line([x,-1.531,z],[a,-1.309,z],.022,'satin',8)
      .line([a,-1.309,z],[x+.72,-1.531,z],.022,'satin',8);
     frame.box([x,-1.424,z],[.057,.326,.076],'blackMetal');
   }
   frame.box([x,-1.307,.641],[.072,.113,1.194],'dark');
   frame.box([a,-1.316,.629],[.682,.039,1.107],'graphite');
   runway.panel([a,-1.263,.632],[.706,1.175,.071],'pearl',.041,.008,rx(-90),3);
   runway.panel([a,-1.231,.642],[.637,.925,.008],'blackMetal',.021,.003,rx(-90),3);
   runway.panel([a,-1.228,.641],[.621,.914,.007],'porous',.017,.002,rx(-90),3);
   tread(runway,lights,a,i);
   for(const sign of [-1,1]){
      const f=.638+.62*sign;
      const q=sign===1?eye:ry(180);
      runway.panel([a,-1.364,f],[.709,.251,.056],'white',.032,.009,q,3);
      runway.panel([a,-1.352,f+sign*.026],[.592,.074,.007],'graphiteBlue',.024,.002,q,3);
      if(i>1)lights.box([a,-1.351,f+sign*.031],[.391,.015,.002],lit(.48,1.061,1.7));
      for(const j of [-1,1])runway.box([a+j*.265,-1.352,f+sign*.03],[.035,.036,.003],'satin');
   }
   if(i%2===0){
     // The old number sat in mid-air over the inter-panel joint.
     const v=group(deck,[a,-1.2268,1.128],rx(-90));
     mark(v,surf,[0,0,0],.24,.041,(c,w,h)=>{
       arrow(c,w*.114,h*.5,w*.17,h*.54,-1,'#4e6678');
       stencil(c,'PORT   /   '+String(25-i).padStart(2,'0'),w*.58,h*.54,h*.59,'#445767','center',700,.694*w,4);
     },'pearl');
   }
 }
 for(let j=0;j<3;j++){
   const y=-.839-j*.078;
   frame.line([-4.611,y,.034],[12.81,y,.034],.028,j===0?'satin':j===1?'carbon':'graphite',14);
   for(const x of stations.slice(1)){
     frame.line([x-.032,y,.034],[x+.032,y,.034],.034,'ti',10);
   }
 }
 for(const x of stations){
    // The upper sockets leave with the fragments, the lower stanchions
    // remain bolted to the sill.
    const moving=x>-1.51&&x<4.97;
    frame.box([x,moving?-.892:-.856,.051],[.054,moving?.68:.752,.072],'dark');
    frame.panel([x,moving?-.875:-.834,.097],[.087,moving?.645:.727,.053],'pale',.026,.009,eye,3);
    if(moving){
      const seat=support[x<.65?0:x<2.81?1:2];
      seat.line([x,-.571,.064],[x,-.5103,.064],.019,'satin',12);
      seat.line([x,-.53,.064],[x,-.5103,.064],.023,'graphite',10);
    }
    frame.panel([x,-.766,.124],[.046,.302,.006],'graphiteBlue',.018,.002,eye,3);
    frame.box([x,-.762,.128],[.012,.218,.004],'ti');
    for(const y of [-.639,-.894]){
      frame.bolt(x,y,.128,.009);
      frame.panel([x,y-.105,.123],[.088,.03,.018],'ti',.007,.003,eye,3);
    }
    frame.panel([x,-1.192,.067],[.119,.113,.136],'ti',.021,.007,eye,3);
    for(const side of [-1,1])frame.bolt(x+side*.033,-1.178,.135,.01);
    frame.box([x,-1.087,.125],[.064,.027,.005],'graphiteBlue');
    frame.box([x,-1.087,.128],[.047,.015,.003],'ochre');
    frame.line([x,-1.172,.057],[x,-1.224,.32],.018,'ti',8);
 }
 runway.mesh(deck,mat);
 const lane=make();lights.mesh(deck,lane);
 // Only three rail runs tear free. There are no duplicated rods behind
 // the moving pieces. A recessed captive-carriage rail travels below.
 for(let i=0;i<5;i++){
    const kit=(i===0||i===4)?rail:rupture[i-1];
    const a=breaks[i],b=breaks[i+1];
    const x0=i===0?-4.069:a+.0012,x1=b-.0012;
    gripTube(kit,x0,x1);
    for(let x of stations){
      if(x<x0||x>x1)continue;
      saddle(kit,x);
    }
    const first=i===0?-3.45:i===4?a+.012:a;
    if(i===0){
      for(let j=0;j<11;j++){
        const x=-4.01+j*.56/11,y=x+.56/11;
        for(const h of [-1,1]){
          kit.line([x,trackY(x)+h*.026,.148],[y,trackY(y)+h*.026,.148],.012,'ti',10);
          kit.ball([x,trackY(x)+h*.026,.148],.012,'ti',8);
        }
        kit.line([x,trackY(x),.142],[y,trackY(y),.142],.025,'blackMetal',10);
      }
      kit.panel([-4.01,-.688,.15],[.023,.079,.063],'ti',.009,.005);
    }
    kit.box([(first+b)*.5,-.488,.147],[b-first-.002,.061,.049],'ti');
    kit.box([(first+b)*.5,-.488,.172],[b-first-.002,.035,.009],'carbon');
    for(const h of [-1,1])kit.line([first,-.488+h*.027,.169],[b-.001,-.488+h*.027,.169],.0079,'inox',12);
 }
 // Two 34 mm transfer grips ride in hollow, wall-mounted linear bearings.
 // The colour bands are fixed on the rods. The full-length rods and both
 // support frames remain in the cabin before, during and after egress.
 const pair=new Kit(),mount=new Kit();
 for(const side of [-1,1]){
   const x=8+side*.48,y=-.122;
   const shaft=(a,b,c,r=.017)=>pair.line([x,y,a],[x,y,b],r,c,32);
   // Return each grip to its own second bearing above and outboard.
   // A closed D-loop gives the glove a tactile stop at the far end.
   const x2=x+side*.206,y2=y+.157;
   const path=[[x,y,.023],[x,y,-.004]];
   for(let j=1;j<=16;j++){
     const a=Math.PI*j/16,u=.5-.5*Math.cos(a);
     path.push([x+side*.206*u,y+.157*u,-.004-.094*Math.sin(a)]);
   }
   path.push([x2,y2,.023]);
   pair.hose(path,.017,'ti',52,22);
   pair.line([x2,y2,.023],[x2,y2,.053],.017,'graphiteBlue',24);
   pair.line([x2,y2,.053],[x2,y2,2.51],.014,'satin',24);
   for(const z of [.06,.08,.1])pair.disc(x2,y2,z,.0142,.008,'ochre',24);
   mount.turn([x2,y2,0],[[.015,3.187],[.025,3.187],[.028,3.192],[.028,3.245],
     [.022,3.252],[.022,5.156],[.015,5.156],[.015,3.187]],'steel',eye,28);
   mount.disc(x2,y2,5.159,.024,.006,'graphiteBlue',26);
   for(const z of [3.347,4.11,5.088]){
     mount.turn([x2,y2,z],[[.022,-.025],[.029,-.025],[.031,-.023],[.031,.023],[.029,.025],[.022,.025],[.022,-.025]],'pale',eye,28);
     mount.line([x2,y2-.027,z],[x2,y+.025,z],.014,'satin',20);
     mount.panel([x2,y+.038,z],[.066,.021,.052],'ti',.01,.004);
     mount.bolt(x2,y+.038,z+.027,.0065);
   }
   shaft(.023,.042,'inox');shaft(.042,.051,'graphiteBlue');
   let end=.051;
   for(const center of [.102,.156,.57,.984,1.398,1.812,2.226]){
      shaft(end,center-.018,'ochre');
      shaft(center-.018,center-.014,'ink');shaft(center-.014,center-.009,'ochre');
      shaft(center-.009,center+.009,'satin');shaft(center+.009,center+.014,'ochre');
      shaft(center+.014,center+.018,'ink');end=center+.018;
   }
   shaft(end,2.453,'ochre');shaft(2.453,2.51,'steel');
   const barrel=(a,b,R,c,r=.0197)=>{
      mount.turn([x,y,0],[[r,a],[R-.002,a],[R,a+.002],[R,b-.002],[R-.002,b],[r,b],[r,a]],c,eye,36);
   };
   barrel(3.185,3.204,.029,'blackMetal');barrel(3.204,3.231,.032,'satin');
   barrel(3.231,3.239,.033,'brass');barrel(3.239,3.31,.0365,'graphiteBlue');
   barrel(3.31,5.153,.028,'ti');barrel(5.153,5.19,.036,'carbon');
   mount.disc(x,y,5.194,.031,.008,'steel',32);
   for(const z of [3.347,4.11,5.088]){
     barrel(z-.031,z+.031,.037,'blackMetal',.0281);
     barrel(z-.023,z+.023,.039,'pale',.0371);
     // Recessed bed on the pressure hull and a twin-web cantilever.
     const off=d=>x+side*d;
     mount.panel([off(.846),y,z],[.087,.151,.15],'steel',.025,.009);
     mount.panel([off(.784),y,z],[.048,.13,.131],'pale',.022,.006);
     mount.panel([off(.412),y,z],[.733,.054,.04],'graphiteBlue',.012,.006);
     mount.line([off(.034),y,z],[off(.072),y,z],.016,'satin',20);
     for(const k of [-1,1]){
       mount.panel([off(.42),y+.028*k,z],[.713,.011,.048],'ti',.005,.003);
       mount.bolt(off(.737),y+.009*k,z+.021,.006);
     }
     mount.panel([off(.084),y,z],[.063,.07,.055],'pale',.014,.004);
     mount.bolt(off(.084),y,z+.028,.009);
   }
 }
 const grasp=pair.mesh(deck,mat);
 grasp.name='Airlock transfer rods';
 mount.mesh(deck,mat).name='Airlock linear bearings';
 const line=new Kit();
 // A second track carries A-17. Open roller throats leave a continuous
 // slot on the port side for the pickup shoe to pass through.
 const socket=new Kit();
 for(const z of [2.351,2.686]){
   socket.panel([9.29,-.518,z],[.151,.221,.158],'pale',.038,.018);
   socket.panel([9.18,-.518,z],[.097,.18,.132],'ti',.028,.009);
   socket.panel([9.023,-.509,z],[.282,.101,.089],'pearl',.027,.011);
   socket.panel([8.899,-.492,z],[.033,.137,.091],'blackMetal',.013,.006);
   socket.panel([9.025,-.509,z+.045],[.245,.067,.005],'mist',.017,.002,eye,3);
   socket.panel([9.025,-.509,z+.048],[.153,.025,.004],'graphiteBlue',.01,.001,eye,3);
   for(let i=-2;i<=2;i++)socket.box([9.025+.024*i,-.509,z+.051],[.01,.019,.003],i===-2?'ochre':'steel',0,rz(-22));
   for(const sign of [-1,1]){
     socket.bolt(9.025+.102*sign,-.509,z+.048,.008);
     socket.bolt(8.899,-.492+.037*sign,z+.046,.009);
   }
   for(const s of [-1,1]){
     socket.line([8.822,-.489+s*.054,z],[8.883,-.489+s*.054,z],.0197,'satin',22);
     socket.line([8.811,-.489+s*.054,z],[8.822,-.489+s*.054,z],.013,'brass',16);
     socket.bolt(9.233,-.519+s*.073,z+.081,.009);
   }
 }
 socket.mesh(deck,mat);
 const travel=2.745;
 line.panel([carriageX,-.489,travel/2],[.063,.061,travel],'ti',.012,.003);
 line.panel([carriageX-.002,-.492,travel/2],[.067,.019,travel-.003],'blackMetal',.009,.002);
 for(const side of [-1,1]){
   line.line([carriageX-.029,-.487+side*.021,.003],[carriageX-.029,-.487+side*.021,travel-.003],.005,'inox',16);
 }
 for(let k=0;k<38;k++)line.box([carriageX,-.458,.035+k*.071],[.041,.002,.007],k%9===0?'ochre':'blackMetal');
 for(const s of [.014,travel-.012]){
   line.panel([carriageX,-.489,s],[.069,.068,.022],'satin',.011,.005);
   line.box([carriageX,-.489,s],[.07,.01,.019],'carbon');
 }
 const captive=line.mesh(deck,mat);
 captive.name='Airlock carriage track';
  // Each floating sleeve follows its own rail through the initial flex.
  // The shear latch then withdraws into its stanchion before separation.
  const sockets=support.map(kit=>{
    const sleeve=group(deck);
    kit.mesh(sleeve,mat,[0,.407,-.234]).userData.socket=true;
    return sleeve;
  });
 return s=>{
    sockets.forEach((sleeve,i)=>{
      const d=s.mech.damage;
      sleeve.rotation.x=(i===0?1:i===1?-.61:.14)*.089*d;
      sleeve.position.set(0,-.407-.017*d+.0016*s.quake*Math.sin(89*s.time)-.061*ramp(-.084,-.012,s.d),.234);
    });
   // The vent cycle and the first traverse are the sole actuators. Waiting
   // in the hatch, replaying or turning your head cannot move these units.
   const elapsed=s.time-s.at('rail',0);
   const deploy=ramp(.59,.997,s.door)*(1-ramp(2.47,3.6,elapsed));
   grasp.position.z=2.606-1.738*deploy;
   const feed=ramp(.695,.995,s.door)*(1-ramp(2.966,4.166,elapsed));
   captive.position.z=2.266-2.075*feed;
   lane.uniforms.power.value=.017+.93*ramp(.6,1,s.door)*(1-.93*ramp(-10,-7,s.d));
 };
}
