// Cartesian ingoing Kerr-Schild coordinates and tangent conversion.
// x denotes the oblate radial coordinate in rg. Rotation is about +Y.
import {inner,metricAt} from './kerrOrbit.js';
const {sin,cos,sqrt}=Math;
export function orthonormal(e){
  const g=metricAt(e.x,e.theta,e.spin),axes=[e.u,e.e3,e.e2,e.e1];
  for(let i=1;i<4;i++){
    const v=axes[i];
    for(let j=0;j<i;j++){
      const p=axes[j],k=inner(g,v,p)*(j?-1:1);
      for(let l=0;l<4;l++)v[l]+=k*p[l];
    }
    const h=1/sqrt(inner(g,v,v));
    for(let l=0;l<4;l++)v[l]*=h;
  }
  return e;
}
export function cart(e,V){
  const {x,theta,phiIn,spin:a}=e,s=sin(theta),c=cos(theta),m=sin(phiIn),n=cos(phiIn);
  const A=x*m+a*n,B=x*n-a*m;
  const [v,r,t,p]=V;
  return [v-r,r*s*m+t*c*A+p*s*B,r*c-t*x*s,r*s*n+t*c*B-p*s*A];
}
export function chart(e,V){
  const {x,theta,phiIn,spin:a}=e,s=sin(theta),c=cos(theta),m=sin(phiIn),n=cos(phiIn);
  const A=x*m+a*n,B=x*n-a*m,b=x*x+a*a,S=x*x+a*a*c*c;
  const [T,X,Y,Z]=V;
  const r=(x*s*(A*X+B*Z)+b*c*Y)/S;
  return [T+r,r,(c*(A*X+B*Z)-x*s*Y)/S,(B*X-A*Z+a*s*r)/(b*s)];
}
// Transport three spatial axes. R is the unit spheroidal radial vector,
// pos = x R + a Y cross R, and T = v - x. All dots use one parameter.
// Contract the exact derivatives of g = eta + (2x/Sigma) l l, l = (1,R).
export function carryAxes(z,d,k,a,r,x,m,y,rx,dm,rz,dr,dv){
  const aa=a*a,b=r*r+aa,S=r*r+aa*m*m,H=2*r/S,px=r*x+a*y,pz=r*y-a*x;
  const X=dr*x+r*rx+a*rz,Y=dr*m+r*dm,Z=dr*y+r*rz-a*rx;
  const B=dv-dr+x*X+m*Y+y*Z;
  const gx=r*px/S,gy=b*m/S,gz=r*pz/S,lx=(px-2*r*x)/b,ly=-m/r,lz=(pz-2*r*y)/b;
  const Hr=2*(3*aa*m*m-r*r)/(S*S),Hy=-4*aa*m/(S*S);
  for(let i=k;i<k+12;i+=4){
    const U=z[i+1],V=z[i+2],W=z[i+3],A=z[i]+x*U+m*V+y*W,ru=gx*U+gy*V+gz*W;
    const ux=(r*U-a*W)/b+lx*ru,uy=V/r+ly*ru,uz=(r*W+a*U)/b+lz*ru;
    const C=(Hr*dr+Hy*Y)*A+(Hr*ru+Hy*V)*B+H*(rx*U+dm*V+rz*W+ux*X+uy*Y+uz*Z);
    const J=A*X+B*U,K=A*Y+B*V,L=A*Z+B*W;
    const G=A*B*Hr+H*(J*lx+K*ly+L*lz);
    const cx=C*x+H*(A*rx+B*ux-(r*J+a*L)/b)-G*gx;
    const cy=C*m+H*(A*dm+B*uy-K/r)-G*gy-A*B*Hy;
    const cz=C*y+H*(A*rz+B*uz-(r*L-a*J)/b)-G*gz;
    const trace=H*(-C+x*cx+m*cy+y*cz);
    d[i]=.5*(C-trace);d[i+1]=-.5*(cx-x*trace);
    d[i+2]=-.5*(cy-m*trace);d[i+3]=-.5*(cz-y*trace);
  }
}
