// Dimensions are metres. All the skins below write indexed surfaces into
// the parent Kit so each mechanical assembly still draws as a single mesh.
import {V,rad} from './evaMotion.js';
import {P} from './evaKit.js';
import {rz,ry} from './evaFoundry.js';

const {PI,cos,sin}=Math;
export const circle=PI*2;
export const position=(r,a,z,t=0)=>[r*cos(a)+t*sin(a),r*sin(a)-t*cos(a),z];
export const face=a=>rz(a/rad+180).multiply(ry(-90));
export const align=a=>rz(a/rad-90);
const skin=c=>typeof c==='string'?P[c]:c;
export const finish=(c,gain=1,type=skin(c)[3])=>{
 const [r,g,b]=skin(c);
 return [r*gain,g*gain,b*gain,type];
};
const vertex=(b,p,n,c,g,u,v)=>{
 b.xyz.push(p.x,p.y,p.z);
 b.N.push(n.x,n.y,n.z);
 b.C.push(c[0]*g,c[1]*g,c[2]*g,c[3]);
 b.uv.push(u,v);
};
const quad=(b,i,j,k,l)=>b.I.push(i,j,k,j,l,k);
const p=V(),n=V();

// A revolved profile with independently specified optical normal and
// cavity tint at each point. Long cylinders stay straight up to the fillet.
// Profile entries are [radius, axial station, normal angle, local tint].
export function spin(b,o,profile,c,count=48,q=null,theta=0,arc=circle){
 const color=skin(c),center=o.isVector3?o:V(...o);
 const loops=profile.length;
 let prev=b.xyz.length/3;
 for(let i=0;i<loops;i++){
   const [r,h,phi,g=1]=profile[i],cn=cos(phi*rad),sn=sin(phi*rad);
   const row=b.xyz.length/3;
   for(let j=0;j<=count;j++){
     const u=j/count,a=theta+arc*u,x=cos(a),y=sin(a);
     p.set(r*x,r*y,h);n.set(cn*x,cn*y,sn);
     if(q){p.applyQuaternion(q);n.applyQuaternion(q)}
     vertex(b,p.add(center),n,color,g,u,i/(loops-1));
     if(i&&j)quad(b,prev+j-1,prev+j,row+j-1,row+j);
   }
   prev=row;
 }
}

// Rounded, conformal plate. The face of the plate is a true circular
// sector, including its edges, rather than a tangent box. Tilt rotates the
// plate about the tangent for an annular bulkhead or a sloping shoulder.
// The rear is open and buried inside the gasket or the pressure shell.
export function skinPlate(b,r,a,z,width,height,c,depth,corner,bevel,
                          slices=3,tilt=0,steps=2){
 const mat=skin(c),cs=cos(tilt),sn=sin(tilt),w=width*.5,h=height*.5;
 const arc=Math.min(corner,h*.99,w*.99);
 const e=Math.min(bevel,arc*.96,depth*.88),base=b.xyz.length/3;
 const count=slices+2*steps,stride=(count+1)*2;
 // The two halves of every column are a matched pair, so triangulation
 // follows the actual curvature, even on a long narrow fairing.
 const stages=depth>0?(e>0?3:2):1;
 for(let j=0;j<stages;j++){
   const top=j===stages-1,dh=top?0:j===0?-depth:-e;
   const fillet=arc-(top?e:0),gain=top?1:j===0?.39:.83;
   const xNormal=top?0:j===0?1:.93,wNormal=top?1:j===0?0:.36756;
   for(let i=0;i<=count;i++){
     const lr=i<steps?-1:i>count-steps?1:0;
     const angle=lr?PI*.5*Math.min(i,count-i)/steps:PI*.5;
     const dx=cos(angle)*lr,dy=sin(angle);
     const x=lr?lr*(w-arc)+fillet*dx:(w-arc)*(2*(i-steps)/slices-1);
     const ang=a+x/r,ca=cos(ang),sa=sin(ang);
     for(let k=0;k<2;k++){
       const v=k*2-1,y=v*(h-arc+fillet*dy);
       const nr=wNormal*cs-xNormal*dy*v*sn,nt=dx*xNormal;
       const rr=r+dh*cs-y*sn;
       p.set(rr*ca,rr*sa,z+dh*sn+y*cs);
       n.set(nr*ca-nt*sa,nr*sa+nt*ca,wNormal*sn+xNormal*dy*v*cs);
       const u=.5+x/width,t=.5+y/height;
       vertex(b,p,n,mat,gain,u,mat[3]===12?.4+.2*t:t);
     }
     const t=base+stride*j+2*i;
     if(i&&top)quad(b,t-2,t,t-1,t+1);
     if(j===0)continue;
     const lo=t-stride;
     if(i){
       quad(b,lo-2,lo,t-2,t);
       quad(b,lo+1,lo-1,t+1,t-1);
     }
     if(i===0)quad(b,lo+1,lo,t+1,t);
     if(i===count)quad(b,lo,lo+1,t,t+1);
   }
 }
}

// Cylindrical detail without internal caps. The two ends are fastened
// into adjacent parts. Keeping these open avoids duplicate depth surfaces.
export function stay(b,from,to,r,c,count=7,end=r){
 const f=from.isVector3?from:V(...from),t=to.isVector3?to:V(...to);
 const axis=t.clone().sub(f),height=axis.length();
 if(height<1e-6)return;
 axis.divideScalar(height);
 const right=(Math.abs(axis.z)<.9?V(0,0,1):V(0,1,0)).cross(axis).normalize();
 const up=axis.clone().cross(right),base=b.xyz.length/3,mat=skin(c);
 for(let i=0;i<=count;i++){
   const a=circle*i/count;
   p.copy(right).multiplyScalar(cos(a)).addScaledVector(up,sin(a));
   n.copy(p).addScaledVector(axis,(r-end)/height).normalize();
   const u=base+2*i;
   const xx=p.x,yy=p.y,zz=p.z;
   vertex(b,p.multiplyScalar(r).add(f),n,mat,1,i/count,0);
   vertex(b,p.set(xx,yy,zz).multiplyScalar(end).add(t),n,mat,1,i/count,1);
   if(i>0)quad(b,u-2,u,u-1,u+1);
 }
}
