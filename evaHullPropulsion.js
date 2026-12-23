import {V,Q,rad} from './evaMotion.js';
import {lit} from './evaKit.js';
import {rx,ry,eye} from './evaFoundry.js';
import {circle,finish,spin,stay} from './evaHullFabrication.js';

const {sin,cos}=Math,reverse=rx(180),aft=ry(-90);
const pair=[-1,1];
const green=lit(.314,1.81,2.3),red=lit(4.86,.152,.027);

// Three propellant vessels sit between the two deployable radiator
// spars. The axial lines collect in a manifold just outside each dome.
function tank(b,y,z,i){
 const p=[0,y,z],f=(x,t,h)=>[x,t+y,z+h];
 spin(b,p,[[3.173,-11.281,0],[3.173,11.281,0]],'steel',28);
 spin(b,p,[[3.057,-9.926,-76],[3.244,-9.705,-22],[3.256,-9.523,0],
    [3.256,9.523,0],[3.244,9.705,22],[3.057,9.926,76]],i===1?'silverMLI':'pale',28);
 for(const s of pair){
   const q=s>0?eye:reverse,h=[0,y,z+12.067*s];
   spin(b,h,[[3.086,-1.067,-61],[3.227,-1.017,-12],[3.227,0,0],
       [3.184,.473,11],[3.028,1.008,21],[2.791,1.485,32],
       [2.397,1.973,41],[1.889,2.438,56],[1.25,2.766,69],
       [.881,2.862,80],[.494,2.887,90]],'pearl',28,q);
   spin(b,h,[[3.115,-2.281,-72],[3.443,-2.164,-27],[3.449,-1.726,7],
       [3.304,-1.588,69],[3.025,-1.561,83]],'blackMetal',28,q);
   spin(b,h,[[3.402,-2.116,-35],[3.501,-2.047,-7],[3.501,-1.896,7],[3.4,-1.83,45]],'inox',28,q);
   spin(b,h,[[3.169,-.447,-57],[3.333,-.4,-18],[3.333,-.211,18],[3.124,-.15,77]],'satin',28,q);
   spin(b,h,[[.93,2.722,-65],[1.162,2.776,-11],[1.122,2.919,62],
            [.674,3.017,80],[.577,3.062,39],[.577,3.41,0],[.497,3.437,72],[.158,3.437,90]],'ti',20,q);
   spin(b,h,[[.732,2.937,0],[.786,3.118,52],[.665,3.189,90],[.578,3.136,120]],'blackMetal',20,q);
   stay(b,f(0,0,s*15.127),f(0,0,s*16.214),.246,'satin',10);
   b.line(f(0,-.515,s*16.185),f(0,.516,s*16.185),.38,'ti',10);
   spin(b,p,[[3.145,4.388,-34],[3.354,4.449,-19],[3.354,4.729,19],[3.145,4.811,33]],'ti',28,q);
   // Metalized blanket stops just short of the fill port on each dome.
   spin(b,h,[[3.161,.49,9],[3.156,.89,16],[2.927,1.467,29],[2.493,1.993,46],
      [1.951,2.484,57],[1.197,2.833,73],[1.04,2.723,113]],i===1?'silverMLI':'mist',24,q);
   spin(b,h,[[2.887,1.23,-13],[2.99,1.373,29],[2.896,1.571,37],[2.708,1.604,79]],'ti',24,q);
   spin(b,h,[[1.119,2.757,-23],[1.216,2.823,66],[.942,3.024,77],[.758,3.026,94]],
        i===1?'brass':'satin',16,q);
   for(let k=0;k<4;k++){
     const a=(k+.5)*circle/4,pp=(r,t)=>f(cos(a)*r,sin(a)*r,s*(12.067+t));
     stay(b,pp(3.271,-.383),pp(2.956,1.443),.087,'satin',6);
     stay(b,pp(2.956,1.443),pp(1.978,2.467),.089,'satin',6);
     stay(b,pp(1.978,2.467),pp(1.006,2.877),.083,'ti',6);
   }
 }
 // Longitudinal tension straps clamp the blanket to the two heavy
 // circumferential saddles instead of penetrating the propellant tanks.
 for(const side of pair){
   const x=3.165*side;
   for(let d of pair){
     const pp=(u,h)=>f(side*u,-.447,h*d);
     stay(b,pp(3.446,.215),pp(3.446,8.339),.124,'steel',8);
     stay(b,pp(3.446,8.339),pp(3.229,9.492),.122,'ti',8);
     stay(b,pp(3.446,1.039),pp(3.446,3.811),.186,i===2?'brass':'satin',8);
   }
   b.panel(f(3.327*side,.037,0),[1.994,1.819,.422],'ti',.177,.086,side===1?ry(90):aft,2);
   b.panel(f(3.551*side,.037,0),[1.636,1.344,.18],i===1?'gold':'vent',.147,.069,side===1?ry(90):aft,2);
   for(const d of pair){
     stay(b,f(x,d*.963,-10.282),f(x,d*.963,10.282),.077,d>0?'satin':'ti',6);
     for(const h of [-4.552,4.552]){
       b.box(f(x,d*.963,h),[.27,.463,.565],'graphite');
       b.box(f(x+.177*side,d*.963,h),[.147,.33,.28],'satin');
     }
   }
 }
}

export function arrays(b,panels,ports,z){
 for(const sign of pair){
   const at=(x,y,h=0)=>[x,y*sign,z+h];
   for(let i=0;i<3;i++)tank(b,sign*(17.782+7.111*i),z,i);
   // A triangulated carrier brings bending loads back to the two
   // saddles. No unsupported lines end in space at the base of the wing.
   for(const s of pair){
     stay(b,at(0,11.15,s*16.185),at(0,32.08,s*16.185),.207,'satin',9);
     b.line(at(0,10.812,s*16.185),at(0,13.43,s*16.185),.795,'steel',12,.361);
     for(const d of pair){
       const r=d*10.125;
       stay(b,at(s*3.123,9.405,r),at(s*3.123,34.095,r),.318,'steel',9);
       stay(b,at(s*3.127,30.218,r),at(s*8.822,32.014,r),.276,'satin',8);
       stay(b,at(s*3.127,21.388,r),at(s*8.822,29.214,r),.145,'ti',7);
       for(let i=0;i<3;i++){
          const yy=17.782+7.111*i;
          b.box(at(s*3.319,yy,r),[.579,1.219,.774],'ti',.094);
       }
     }
   }
   for(let u of pair){
      const x=8.81*u;
      stay(b,at(u*4.912,9.111),at(x,14.908),1.496,'steel',14,1.164);
      stay(b,at(x,14.706),at(x,112.701),.719,'ti',12);
      b.line(at(x,13.968),at(x,16.582),1.399,'pearl',14,1.181);
      b.line(at(x,16.531),at(x,17.109),1.225,'blackMetal',14);
      for(let y of [18.28,23.8,27.97]){
        b.line(at(x,y-.617),at(x,y+.629),.992,'steel',10);
        b.line(at(x,y-.401),at(x,y+.41),1.087,'pale',10);
      }
      for(let d of pair){
        const top=at(x,29.071,d*14.89);
        stay(b,at(x,15.11),top,.422,'ti',9,.278);
        stay(b,top,at(x,112.324,d*14.89),.238,'satin',8);
        stay(b,at(x,16.719),at(x,28.739,d*7.482),.198,'satin');
        stay(b,at(x,28.727),at(x,21.955,d*7.264),.146,'ti');
        stay(b,at(x,21.955,d*7.264),at(x,28.739,d*7.482),.152,'ti');
        stay(b,at(x,23.58,d*8.788),at(x,28.646,d*14.627),.435,'pearl',10,.429);
      }
      for(let j=0;j<7;j++){
         const y=34.48+12.06*j;
         for(let k of pair){
            const m=7.612*k;
            panels.box(at(x,y,m),[.738,11.986,14.734],'blackMetal');
            panels.box(at(x,y,m),[.856,11.574,14.273],
              finish((j+u)%3===0?'blue':'heat',((j+3)*(k+4))%5*.066+.674));
            for(let q of pair){
               panels.box(at(x,y+q*5.817,m),[1.015,.164,14.61],j%2?'pale':'ti');
               panels.box(at(x,y,m+q*7.197),[1.061,11.835,.187],'satin');
            }
            for(let m0=-2;m0<=2;m0++)panels.box(at(x,y+2.298*m0,m),[.938,.079,14.26],'steel');
            panels.box(at(x,y,m+k*2.337),[.971,11.672,.098],'satin');
            panels.box(at(x,y,m-k*2.337),[.971,11.672,.098],'steel');
            for(let s of pair){
               const v=y+s*5.814;
               panels.box(at(x,v,m+k*6.851),[1.332,.311,.54],'steel');
               panels.box(at(x,v,m-k*6.216),[1.204,.504,1.086],'ti');
            }
         }
         panels.box(at(x,y),[1.856,11.861,.983],'pale');
         for(let d of pair){
           stay(panels,at(x+.827*u,y-5.648,d*.632),at(x+.827*u,y+5.668,d*.632),.135,'satin',6);
           panels.box(at(x,y+5.739,d*.862),[2.014,.782,1.417],'ti');
         }
         panels.box(at(x,y+5.731),[2.203,.731,1.581],'blackMetal');
         panels.box(at(x,y+5.71),[2.323,.286,1.111],'satin');
      }
      b.line(at(x,112.781,-15.147),at(x,112.781,15.147),.463,'pale',10);
      ports.ball(at(x,113.013,.34),.649,sign<0?red:green,8);
   }
 }
}

// High-gain reflector. P(r)=r²/(4f) fixes both the rib anchor heights
// and the horn focus; analytic surface normals avoid concentric shading
// bands on the face as the eye traverses the dish.
function aerial(b,ports,z,s){
 const center=V(0,s*37.132,z),look=V(-.573,s*.472,z<0?.667:-.667).normalize();
 const q=Q().setFromUnitVectors(V(0,0,1),look);
 const at=(x,y,h)=>V(x,y,h).applyQuaternion(q).add(center);
 const polar=(angle,r,h)=>at(r*cos(angle),r*sin(angle),h);
 const focal=5.952,curve=r=>r*r/(4*focal);
 const n=r=>90+Math.atan(r/(2*focal))/rad;
 // The three chord members meet at gussets on successive triangular
 // diaphragms. Every diagonal runs from joint to joint.
 b.line([0,10*s,z],[0,15*s,z],3.717,'steel',16,2.781);
 b.line([0,14.39*s,z],[0,16.681*s,z],3.15,'pearl',16,2.06);
 b.line([0,15.83*s,z],[0,16.45*s,z],2.644,'dark',16,2.415);
 stay(b,[0,16.64*s,z],[0,34.43*s,z],.327,'steel',10);
 const point=(j,k)=>{
   const phi=circle*j/3,r=2.427-.231*k;
   return [r*cos(phi),(16.22+3.467*k)*s,z+r*sin(phi)];
 };
 for(let j=0;j<3;j++){
   stay(b,point(j,0),point(j,5),.201,'satin',9,.154);
   for(let k=0;k<5;k++){
      stay(b,point(j,k),point(j+1,k),.107,'ti',6);
      stay(b,point(j+(k%2),k),point(j+1-k%2,k+1),.087,'satin',6);
      if(k===2||k===4)b.ball(point(j,k),.29,'ti',6);
   }
 }
 b.line([0,32.629*s,z],[0,35.361*s,z],1.657,'ti',14,1.251);
 b.ball([0,s*35.307,z],1.646,'blackMetal',16);
 b.line([0,s*35.241,z],at(0,0,-1.396),1.166,'satin',14);
 spin(b,center,[[0,-2.4,-90],[1.661,-2.4,-67],[2.183,-1.955,-11],
    [2.021,-.716,31],[2.736,-.118,12]],'steel',28,q);
 spin(b,center,[[2.04,-1.811,-71],[2.249,-1.733,-9],[2.249,-1.341,9],[2.049,-1.212,73]],'pearl',28,q);
 const dish=[];
 for(let i=9;i>=0;i--){
    const r=6.844*i/9;
    dish.push([r,curve(r),n(r)]);
 }
 spin(b,center,dish,'pearl',48,q);
 spin(b,center,dish.slice().reverse().map(([r,z,a])=>[r,z-.212,a-180]),'ti',48,q);
 spin(b,center,[[6.607,1.648,-63],[6.894,1.749,-26],[6.965,1.88,0],
       [6.921,2.015,44],[6.747,2.052,90],[6.65,1.774,158]],'satin',48,q);
 for(let r of [3.712,5.133]){
    spin(b,center,[[r-.112,curve(r)-.201,-142],[r-.034,curve(r)-.33,-105],
          [r+.084,curve(r)-.346,-76],[r+.107,curve(r)-.103,-25]],'satin',40,q);
 }
 for(let i=0;i<12;i++){
    const a=circle*i/12;
    stay(b,polar(a,1.7,-1.46),polar(a,3.779,curve(3.779)-.31),.12,'ti',6);
    stay(b,polar(a,3.779,curve(3.779)-.31),polar(a,6.782,curve(6.782)-.204),.093,'satin',6);
    if(i%3===0){
       const anchor=polar(a,6.337,curve(6.337)+.023);
       stay(b,anchor,polar(a,.334,focal+.406),.073,'satin',7);
       stay(b,anchor,polar(a,5.729,curve(6.337)+.472),.153,'ti',7);
    }
    // Narrow radial joints on the focusing face follow the parabola.
    for(let k=0;k<4;k++){
       const r=1.236+1.369*k;
       stay(b,polar(a,r,curve(r)+.017),polar(a,r+1.369,curve(r+1.369)+.017),.034,'mist',5);
    }
 }
 spin(b,center,[[1.117,-.102,0],[1.166,.079,46],[.911,.173,90],
       [.588,.173,90],[.544,.062,143],[0,.06,90]],'steel',24,q);
 spin(b,center,[[.687,5.557,-101],[.801,5.694,-21],[.801,5.874,7],[.463,6.585,26],
       [.463,6.977,0],[.369,7.074,61],[0,7.074,90]],'ti',16,q);
 spin(b,center,[[.758,5.746,-54],[.881,5.793,-16],[.881,6.102,7],[.666,6.161,58]],'blackMetal',16,q);
 ports.ball(at(0,0,7.08),.264,s===1?green:red,8);
}

function engineBell(b,trim,engine,y,z){
 const base=[-15.84,y,z],turn=(p,m,n=32)=>spin(b,base,p,m,n,aft);
 const point=(a,r,h)=>[-15.84-h,y+r*cos(a),z+r*sin(a)];
 // The attached pressure vessel, its gimbal and nozzle have independent
 // surface responses. Output at the throat remains on the engine material.
 turn([[5.42,-13,0],[5.031,-5.667,17],[4.781,-4.091,6],[4.735,-2.445,9],
       [4.547,-1.944,45],[3.626,-1.328,61],[2.589,-1.11,81]],'ti',24);
 turn([[5.216,-7.122,-46],[5.496,-6.955,-22],[5.392,-4.782,13],
       [5.227,-4.606,64],[4.59,-4.466,82]],'pearl',24);
 turn([[3.81,-1.73,-63],[3.689,-.94,32],[2.779,.177,47],
       [2.381,.276,73],[2.114,.32,90]],'dark',24);
 turn([[2.049,.186,-37],[2.19,.476,-17],[2.391,1.96,-16],[2.751,3.251,-18],
       [3.421,4.862,-23],[4.317,6.901,-24],[5.387,9.042,-29],
       [5.479,9.302,24],[5.364,9.431,73],[5.064,9.431,90]],'graphite');
 turn([[5.101,9.421,125],[4.881,9.154,152],[4.034,7.116,155],
       [2.811,4.102,159],[2.172,2.188,164],[1.862,.511,177],[1.877,.09,180]],'steel');
 turn([[5.189,8.828,-44],[5.547,8.947,-22],[5.582,9.277,13],[5.477,9.452,59],
       [5.106,9.461,90],[4.977,9.214,157]],'satin');
 turn([[4.912,7.898,-53],[5.256,7.96,-19],[5.513,8.679,-12],
       [5.332,8.792,24]],'ti');
 turn([[4.58,-3.451,-71],[4.932,-3.342,-22],[4.932,-2.644,8],
       [4.632,-2.503,69]],'blackMetal');
 turn([[3.056,-.302,-71],[3.217,-.183,-24],[3.217,.911,0],
       [2.918,1.144,33],[2.361,1.176,83]],'silverMLI',20);
 turn([[2.361,1.224,-63],[2.734,1.36,-11],[2.734,1.911,16],[2.31,1.972,78]],'brass',24);
 for(let i=0;i<4;i++){
   const p=3.566+1.275*i,r=2.869+.437*(p-3.566);
   turn([[r-.09,p-.12,-65],[r+.137,p-.066,-35],[r+.191,p+.133,-7],[r+.026,p+.247,52]],i===2?'bronze':'ti',28);
 }
 for(let i=0;i<12;i++){
   const a=circle*i/12;
   stay(trim,point(a,5.144,-5.646),point(a,4.096,-1.26),.211,'satin',8);
   stay(trim,point(a,4.153,-1.418),point(a,2.677,1.684),.157,'ti',7);
   stay(trim,point(a,2.677,1.684),point(a,5.391,9.018),.079,'steel',6);
   if(i%3===0){
     const p=(r,h)=>point(a,r,h);
     stay(trim,p(4.891,-2.994),p(4.416,6.721),.219,'satin',8);
     stay(trim,p(4.891,-2.994),p(4.667,1.587),.496,'ti',8);
     stay(trim,p(4.714,.681),p(4.694,1.123),.572,'dark',8);
     stay(trim,p(4.548,4.062),p(4.443,6.185),.362,'steel',8);
     stay(trim,p(4.663,1.676),p(2.834,1.676),.247,'steel',7);
     trim.ball(p(4.44,6.23),.444,'ti',8);
   }
 }
 b.line([-16.029,y,z],[-16.148,y,z],2.101,'blackMetal',24);
 engine.line([-16.149,y,z],[-16.222,y,z],1.811,lit(9.41,16.1,22.84),24);
 spin(engine,base,[[3.688,6.417,142],[3.476,6.311,151],[3.224,5.957,155]],lit(1.92,5.372,8.31),36,aft);
}

export function engineRoom(b,trim,engine,ports,z){
 for(let y of pair)for(let h of pair)engineBell(b,trim,engine,y*6.788,z+h*6.491);
 for(let s of pair)aerial(b,ports,z,s);
}
