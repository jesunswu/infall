// At 2.6 km a metre subtends less than one pixel in the 2160-line
// presentation. The distant model keeps the occupied volumes, dishes,
// angular motion and emissive engines but integrates subpixel fittings
// into the surrounding finish. No flat ship sprite is used.
import {Group} from 'three';
import {V,Q} from './evaMotion.js';
import {Kit} from './evaKit.js';
import {ry} from './evaFoundry.js';
import {spin,stay,position as pos,circle} from './evaHullFabrication.js';

export function distanceSwitch(mesh,coarse){
 const near=mesh.geometry,far=coarse.mesh(new Group(),mesh.material).geometry;
 far.computeBoundingBox();
 return remote=>{mesh.geometry=remote?far:near};
}
export function orbitalRing(R){
 const b=new Kit(),o=[0,0,0];
 spin(b,o,[[R-3.7,-2.98,-166],[R-2.774,-4.301,-125],
     [R+2.518,-4.5,-76],[R+3.496,-3.21,-28],
     [R+3.496,3.21,28],[R+2.518,4.5,76],
     [R-2.774,4.301,125],[R-3.7,2.98,166],[R-3.7,-2.98,180]],'pale',48);
 spin(b,o,[[R+3.55,-1.024,0],[R+3.55,1.024,0]],'dark',48);
 // Resolve the separated carrier down to one projected pixel. The
 // inner and outer edges of the gap agree with the close-up geometry.
 spin(b,o,[[R+5.249,-2.222,-63],[R+5.655,-2.151,0],
      [R+5.655,2.151,0],[R+5.249,2.222,63]],'ti',60);
 for(let s of [-1,1]){
   spin(b,o,[[R+1.151*s,4.574*s,90*s],[R-1.151*s,4.574*s,90*s]],'dark',48);
 }
 b.disc(0,0,0,9.412,9.424,'ti',18);
 for(let j=0;j<6;j++){
   const a=circle*j/6;
   stay(b,pos(8.348,a,0),pos(R-3.212,a,0),1.743,'pale',8);
   for(const s of [-1,1])stay(b,pos(9.318,a,2.411*s),pos(R-3.116,a+.196*s,2.411*s),.19,'ti',4);
 }
 return b;
}
export function distantHull(modules){
 const b=new Kit();
 stay(b,[0,0,-209],[0,0,209],5.322,'steel',12);
 for(let i=0;i<modules.length;i++){
   const [z,r,h]=modules[i],d=h*.5;
   if(h<9)b.disc(0,0,z,r,h,'pale',14);
   else{
     spin(b,[0,0,z],[[4.752,-d-2.434,-90],[r*.77,-d-2.214,-76],
          [r+.128,-d,-24],[r+.128,-d+1.151,0],[r+.128,d-1.151,0],
          [r+.128,d,24],[r*.77,d+2.214,76],[4.752,d+2.434,90]],'pearl',20);
     const side=i%2?1:-1;
     spin(b,[0,0,z+side*(d-2.64)],[[r+.199,-.93,0],[r+.199,.93,0]],'dark',20);
   }
 }
 for(const s of [-1,1]){
   const z=s*182.1,R=s*73;
   b.line([0,0,s*199],[0,0,s*213.8],8.44,'pearl',14,5.5);
   b.line([0,0,s*212],[0,0,s*260],.344,'ti',6,.175);
   for(let i=0;i<3;i++)b.disc(0,0,s*(216+i*6),4.323-i*.93,.265,'satin',10);
   for(let u of [-1,1]){
     const P=V(0,u*37.132,z);
     const axis=V(-.573,u*.472,-s*.667).normalize(),q=Q().setFromUnitVectors(V(0,0,1),axis);
     spin(b,P,[[6.86,2.091,121],[3.21,.416,105],[0,0,90]],'pearl',14,q);
     stay(b,[0,u*10,z],P,1.223,'ti',6);
     for(let k=0;k<3;k++){
       const y=u*(17.782+7.111*k);
       b.line([0,y,R-14.414],[0,y,R+14.414],3.223,k===1?'satin':'pale',10);
     }
     for(let f of [-1,1]){
       const x=f*8.81;
       b.box([x,u*70.641,R],[.973,84.41,29.481],'heat');
       stay(b,[x,u*11,R],[x,u*113,R],.766,'pale',6);
       for(let k=0;k<8;k++)b.box([x,u*(28.47+12.06*k),R],[1.18,.217,29.711],'ti');
       for(let e of [-1,1]){
         stay(b,[x,u*15.139,R],[x,u*29.125,R+e*14.89],.367,'ti',5);
         stay(b,[x,u*28.63,R+e*14.89],[x,u*113,R+e*14.89],.287,'satin',5);
       }
       const tip=[-15.84,u*6.788,z+f*6.491];
       spin(b,tip,[[5.366,-12,0],[4.661,-2.162,23],[2.29,.207,42],
         [2.347,1.921,-9],[5.51,9.331,-29],[5.067,9.402,90],[1.832,.017,154]],'steel',14,ry(-90));
     }
   }
 }
 return b;
}
