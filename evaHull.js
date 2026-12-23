import {Kit,group,lit} from './evaKit.js';
import {rx,ry,eye} from './evaFoundry.js';
import {position as pos,spin,stay} from './evaHullFabrication.js';
import {manifold,wheel} from './evaHullHabitat.js';
import {arrays,engineRoom} from './evaHullPropulsion.js';
import {distanceSwitch,distantHull} from './evaHullDistant.js';
import {servicePrint} from './evaHullPrint.js';

const PI=Math.PI,aft=ry(-90),edgeLight=lit(.314,1.81,2.3);
function band(b,z,r,d,c,n=64){
 b.turn([0,0,z],[[r-.41,-d*.5],[r-.11,-d*.5],[r,-d*.327],[r,d*.327],[r-.11,d*.5],[r-.41,d*.5]],c,eye,n);
}

export function shipHull(ship,surf,nav,cabin,engine){
 const core=group(ship,[49,11,-3]),trimRoot=group(core),base=new Kit(),trim=new Kit(),glass=new Kit(),panels=new Kit(),ports=new Kit(),jets=new Kit();
 base.line([0,0,-204],[0,0,208],4.879,'graphite',28);
 for(let i=0;i<8;i++){
   const a=i*PI*.25;
   base.line(pos(5.298,a,-202),pos(5.298,a,207),.328,'ti',9);
   for(let k=0;k<31;k++){
      const u=-200+k*13.106;
      if(Math.abs(u+6.5)>89)stay(base,pos(5.521,a,u),pos(5.521,a+PI*.25,u+12.977),.167,'satin',6);
   }
 }
 const modules=[[0,18.78,31],[-33.61,14.04,24.94],[34.72,15.917,26.982],[-72.42,12.152,38.284],[74,11.978,38.601],[-99.551,9.473,5.57],[100.69,9.587,5.847],[-151.41,10.874,19.1],[151.1,10.029,18.2],[-182.471,12.42,29.02],[181.92,12.036,29.948]];
 const print=servicePrint(trimRoot,surf);
 for(let i=0;i<modules.length;i++){
   const [z,r,h]=modules[i];
   if(h<9){
     base.disc(0,0,z,r,h,'pearl',32);
     band(base,z,r+.112,h*.367,'dark',40);
   }else manifold(core,base,trim,glass,z,r,h,i,surf,print);
 }
 print.apply();
 const wheels=[wheel(core,-122.1,45.67,-1,surf.mat,cabin),wheel(core,122.66,42.29,1,surf.mat,cabin)];
 for(let s of [-1,1]){
    arrays(base,panels,ports,s*73);
    engineRoom(base,trim,jets,ports,s*182.1);
    const q=s>0?eye:rx(180);
    base.turn([0,0,s*199],[[5.22,0],[8.39,1.2],[8.573,2.4],[8.588,8.9],[8.371,10.2],[7.19,12.4],[6.551,13.25],[4.685,14.1],[2.672,14.88],[0,15.1]],'white',q,40);
    for(let q of [202,204,207])band(base,s*q,8.72,q===207?.34:.79,q===204?'shade':'ti',40);
    base.line([0,0,s*212],[0,0,s*241],.433,'ti',12);
    for(let i=0;i<3;i++)base.disc(0,0,s*(216+i*6),4.323-i*.93,.265,'satin',24);
    base.line([0,0,s*235],[0,0,s*260],.126,'satin',7);
    ports.ball([0,0,s*260],.511,edgeLight,9);
 }
 const level=distanceSwitch(base.mesh(core,surf.mat),distantHull(modules));
 trim.mesh(trimRoot,surf.mat);
 const lights=glass.mesh(core,cabin),running=ports.mesh(core,nav);
 const fins=panels.mesh(core,surf.mat);jets.mesh(core,engine);
 // The main vehicle never lies inside the service shadow frustum.
 // Keep the toroidal habitats and thermal fins out of that depth pass.
 core.traverse(o=>o.layers.set(2));
 return (distance,t,s)=>{
   core.visible=s.room<.925||s.d>-14;
   const remote=distance>2600;
   level(remote);
   trimRoot.visible=lights.visible=running.visible=fins.visible=!remote;
   for(const w of wheels)w(t,remote);
 };
}
// The flank of the lock is cylindrical, so the heel of the weld is a
// saddle, not a flat cylinder cap. Conform its first three rows to the
// *outside* of the barrel (the pressure skin spans radii 1.442–1.568 m).
// The neck then fairs to a plane normal to +X, clear of the aft ring.
function pressureSaddle(frame){
 const center=[8,-.148,4.592],along=ry(90),n=64,start=frame.xyz.length;
 spin(frame,center,[[.968,1.543,0,.36],[.968,1.637,0,.83],[.941,1.661,46],
   [.836,1.691,39],[.838,1.708,0],[.911,1.756,-39],[1.129,1.817,-65],
   [1.154,1.841,-28],[1.154,1.906,0]],'ti',n,along);
 for(let j=0;j<3*(n+1);j++){
   const k=start+j*3,r=frame.xyz[k]-center[0],y=frame.xyz[k+1]-center[1];
   const x=Math.sqrt(r*r-y*y);
   frame.xyz[k]=center[0]+x;
   // Inverse transpose of x = sqrt(r²-y²).
   const h=frame.N[k]/r;
   frame.N[k]=x*h;frame.N[k+1]+=y*h;
   const norm=Math.hypot(frame.N[k],frame.N[k+1],frame.N[k+2]);
   for(let i=0;i<3;i++)frame.N[k+i]/=norm;
 }
 spin(frame,center,[[1.154,1.889,0],[1.19,1.905,-28],[1.19,1.963,0],
   [1.162,1.976,48],[.927,1.976,90]],'graphiteBlue',n,along);
 spin(frame,center,[[1.189,1.92,0],[1.198,1.928,-26],[1.198,1.94,0],[1.189,1.95,26]],'satin',n,along);
}
export function gangway(ship,surf){
 const frame=new Kit();
 // Exterior inspection cover on the back of the airlock. The forward
 // surface is on the closed end of the liner, clear of the sliding leaves.
 const cap=[8,-.148,5.855];
 spin(frame,cap,[[1.501,-.178,-78],[1.638,-.134,-15],[1.642,.023,12],
   [1.593,.111,46],[1.44,.186,76],[1.197,.203,90],[1.126,.142,141],[1.124,-.031,180]],'ti',48);
 spin(frame,cap,[[1.142,-.029,0],[1.142,.087,0],[1.061,.125,85],[.87,.125,90],
    [.818,.088,140],[.815,-.023,180]],'blackMetal',40);
 spin(frame,cap,[[.86,-.031,0],[.856,.09,13],[.722,.188,71],[.454,.213,87],
    [.339,.213,90],[.32,.11,180]],'pearl',36);
 frame.disc(8,-.148,6.001,.322,.071,'shade',32);
 for(let i=0;i<10;i++){
   const a=PI*.2*i,x=8+1.31*Math.cos(a),y=-.148+1.31*Math.sin(a);
   frame.disc(x,y,6.063,.089,.042,'dark',10);
   frame.disc(x,y,6.093,.057,.051,'satin',6);
 }
 // Pressure link to the airlock, then an enclosed service manifold
 // meeting the near shell of the central habitat at a bolted boss.
 pressureSaddle(frame);
 // No end plate inside the cabin. Both ends of the conduit are buried
 // in their respective couplings, including the end of the first sleeve.
 stay(frame,[9.848,-.079,4.592],[35.871,1.86,4.592],1.058,'ti',40,1.973);
 for(let i=0;i<14;i++){
   const x=9.463+i*1.8,y=-.112+i*.1336,r=1.236+i*.068;
   const start=i===0?.564:0;
   frame.line([x+start,y+.0742*start,4.592],[x+1.687,y+.126,4.592],r,'pearl',32,r+.048);
   frame.line([x+start+.143,y+.0742*start+.016,4.592],[x+start+.297,y+.0742*start+.023,4.592],r+.062,'satin',32);
   if(i%3===1)frame.line([x+.508,y+.042,4.592],[x+.831,y+.062,4.592],r+.055,'graphiteBlue',24);
   if(i%3!==1){
     const p=[x+.892,y+.081,4.592+r];
     frame.panel(p,[1.239,1.447,.258],'ti',.155,.044,eye,2);
     frame.panel([p[0],p[1],p[2]+.138],[1.041,1.253,.138],i%2?'silverMLI':'vent',.124,.033,eye,2);
     frame.box([p[0],p[1],p[2]+.218],[.093,1.337,.088],'steel');
   }
   for(const d of [-1,1]){
       const p=[x+start+.264,y+.148+d*.311,4.892+r],t=[x+2.064,y+.2816+d*.311,4.96+r];
       if(i<13)stay(frame,p,t,.051,d===1?'satin':'bronze',7);
       frame.panel([x+start+.223,y+.156+d*.311,4.728+r],[.199,.228,.521],'ti',.048,.036,eye,2);
   }
 }
 frame.panel([19.6,-1.371,-.481],[5.118,5.884,11.728],'pale',.792,.446,eye,5);
 frame.panel([19.584,-1.4,-.55],[5.247,5.593,11.2],'white',.732,.192);
 // Two mechanically isolated exchanger banks beneath the link pipe.
 for(let side of [-1,1]){
   const q=side>0?eye:rx(180),z=-.481+side*5.884;
   const point=(x,y,h)=>[x,y,z+h*side];
   frame.panel(point(19.6,-2.243,.012),[3.717,2.512,.194],'ti',.235,.054,q,2);
   frame.panel(point(19.6,-2.243,.112),[3.486,2.257,.091],'blackMetal',.164,.028,q,2);
   for(let j=0;j<8;j++){
     const x=18.16+j*.414;
     stay(frame,point(x,-3.224,.194),point(x,-1.214,.194),.126,j===2?'bronze':'satin',8);
   }
   for(let y of [-3.159,-1.345])frame.panel(point(19.6,y,.279),[3.53,.218,.313],'pale',.081,.045,q,2);
 }
 for(let i=0;i<6;i++){
   const z=-5.61+i*1.806;
   frame.panel([16.937,-1.078,z],[1.665,4.635,.371],'pearl',.239,.066,aft,3);
   frame.panel([16.718,-1.242,z],[1.292,2.57,.141],'vent',.218,.052,aft,3);
   frame.box([16.663,.485,z],[.067,.16,1.177],'blackMetal');
 }
 for(let v of [-1,1]){
   const z=.208+v*4.417;
   const boss=[32.562,6.013,z+v*4.627];
   frame.line([31.221,5.517,z+v*4.178],boss,.767,'ti',16,1.369);
   frame.line([32.08,5.834,z+v*4.467],boss,1.241,'pale',16,1.434);
   frame.line([32.215,5.886,z+v*4.512],boss,1.387,'blackMetal',16,1.441);
   frame.line([32.245,.333,z],[34.491,.881,z],1.082,'ti',18,1.793);
   frame.line([15.913,-2.601,z],[16.554,-2.494,z],.386,'steel',16,.637);
   frame.line([15.794,-2.622,z],[15.957,-2.595,z],.307,'shade',14,.407);
   frame.line([16.417,-2.51,z],[34.618,.748,z],.624,'steel',12,1.097);
   frame.line([17.383,.482,z],[34.488,6.712,z+v*5.194],.417,'satin',14,.704);
   for(let j=0;j<4;j++){
     const x=17.39+4.29*j,y=.49+1.554*j,t=z+v*1.291*j;
     frame.line([x,y,t],[x+.319,y+.131,t+v*.09],.612+j*.072,'dark',14);
     frame.line([x+.343,y+.127,t+v*.098],[x+.526,y+.189,t+v*.158],.576+j*.063,'satin',14);
     const p=[x,y-.061,t+v*(.524+j*.071)],e=[x+4.29,y+1.493,t+v*(1.886+j*.071)];
     stay(frame,p,e,.081,'satin',7);
     frame.box(p,[.247,.266,.387],'ti');
   }
   for(let i=0;i<4;i++){
     frame.line([17.1+i*4.033,-2.33+i*.735,z],[21.11+i*4.033,2.376+i*1.702,z+v*(1.204+i)],.226,'ti',10);
   }
 }
 frame.line([12.799,-1.427,.521],[17.488,-1.427,.521],.285,'ti',12);
 frame.line([14.6,-2.947,-5.962],[17.66,-2.381,-4.919],.817,'pearl',24);
 frame.line([14.011,-3.003,-5.892],[16.73,-2.712,.534],.236,'satin',12);
 frame.line([12.413,-1.443,.381],[16.917,-2.991,-2.227],.132,'ti',10);
 frame.mesh(ship,surf.mat).layers.enable(2);
}
