import { DataTexture, RGFormat, FloatType, LinearFilter, NearestFilter } from 'three';

// In the orbit plane of each null ray u=1/r, p=du/dphi,
// p²+u²-2u³=(E/L)². Integrating the second order form crosses a turning
// point with no sign selection. A and C are the two distinct midpoint stages.
export function toInfinity(u,p) {
  let a=0;
  for(let j=0;j<650;j++) {
    let h= u>.48 ? .018/Math.sqrt(u) : .043;
    if(p<0 && u < -h*p) h=Math.min(h,u/(-p)*1.02);
    const z=h*.5, A=u*(3*u-1), b=u+z*p, B=b*(3*b-1);
    const c=u+z*(p+z*A), C=c*(3*c-1), d=u+h*(p+z*B), D=d*(3*d-1);
    const un=u+h*(p+h*(A+B+C)/6);
    const pn=p+h*(A+2*B+2*C+D)/6;
    if(un<=0) {
      // Near u=0, the first nonlinear term in the local series is cubic.
      const s=un/pn;
      return a+h-s*(1-s*s*(1/3-un*.75));
    }
    if(un>.5 && pn>=0) return 0;
    u=un; p=pn; a+=h;
  }
  return 0;
}
function texture(data,w,h,filter) {
  const tex=new DataTexture(data,w,h,RGFormat,FloatType);
  tex.magFilter=tex.minFilter=filter;
  tex.needsUpdate=true;
  return tex;
}

// The same universal solution from either asymptote gives the radius of
// any emitting node. x=phi*sqrt(1+16q²), y=q/sqrt(1+16q²), q=E/L.
// This change of variables resolves the limit of nearly radial rays.
function makeBranches(filter) {
  const W=1537,H=1025, texels=new Float32Array(2*W*H),h=6/(W-1),z=h*.5;
  // Companion integral J on the leg from infinity. With z=phi*stretch
  // the advanced-time integral becomes dJ/dz=k/(y+du/dz).
  const times=new Float32Array(2*W*H);
  for(let j=0;j<H;j++) {
    let y=j/(4*(H-1)), k=1-16*y*y, u=0,p=y;
    let outer=0,inner=0,delay=0;
    for(let i=0;i<W;i++){
      const offset=2*(j*W+i);
      times[offset]=delay;
      texels[offset]=u;
      texels[offset+1]=p;
      // Continue past a shallow turning point for correct finite differences.
      if(u>.34 || p<0) continue;
      const A=k*u*(3*u-1), b=u+z*p, B=k*b*(3*b-1);
      const c=u+z*(p+z*A), C=k*c*(3*c-1), d=u+h*(p+z*B), D=k*d*(3*d-1);
      const du=h*(p+h*(A+B+C)/6),dp=h*(A+2*B+2*C+D)/6;
      if(!outer&&u+du>=1/40) outer=h*(i+(1/40-u)/du);
      if(!inner&&u+du>=1/4.5) inner=h*(i+(1/4.5-u)/du);
      if(!inner&&p+dp<=0 && dp<0) inner=h*(i-p/dp);
      if(j>0 && p+dp>=0)delay+=k*h*(1/(y+p)+4/(y+p+z*A)+1/(y+p+dp))/6;
      u+=du;
      p+=dp;
    }
    texels[2*(j*W+W-1)]=outer||inner;
    texels[2*(j*W+W-1)+1]=inner;
  }
  return {branches:texture(texels,W,H,filter),times:texture(times,W,H,filter)};
}

// Spherical symmetry leaves only one ray per polar angle per frame.
// Both sides of the separatrix are sampled quadratically, independently.
export function createGeodesics(floatLinear) {
  const count=1536;
  const rays=new Float32Array(4*(count+1));
  const filter=floatLinear?LinearFilter:NearestFilter;
  const angles=texture(rays,count+1,2,filter),{branches,times}=makeBranches(filter);
  let lastR=-1;
  return {angles,branches,times,update({r,v,crit}) {
    if(lastR===r)return;
    lastR=r;
    const u=1/r;
    for(let i=0;i<=count;i++) {
      const s=Math.max(1e-8,(i/count)**2);
      const a=crit*(1-s), b=crit+(Math.PI-crit)*s;
      const p0=(Math.cos(a)-v)/(r*Math.max(1e-10,Math.sin(a)));
      const p1=(Math.cos(b)-v)/(r*Math.max(1e-10,Math.sin(b)));
      let far=toInfinity(u,p1);
      if(!far && i<4) far=18;
      // Captured rays can meet the foreground disk only on the way in.
      rays[2*i]=-1;
      rays[2*i+1]=r>3.7&&p0>0?toInfinity(u,-p0):100;
      const j=2*(count+1+i);
      rays[j]=far;
      rays[j+1]=r>3.7&&p1>0?toInfinity(u,-p1):far;
    }
    angles.needsUpdate=true;
  }};
}
