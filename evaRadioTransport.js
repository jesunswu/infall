// Cartesian Kerr-Schild components, with +Y the symmetry axis. Rotate the
// azimuthal origin to the observer. The whole path, even a ray that passes
// over a pole, is transported in this nonsingular basis.
import {c0} from './evaDynamics.js';
const {sin,cos}=Math;
export function cartesianVelocity(p,phi){
  const a=p.spin??.9;
  const [v,r,th,ps]=p.u, x=p.x, s=sin(p.theta),m=cos(p.theta);
  const u=sin(phi),w=cos(phi),Ax=x*u+a*w,Az=x*w-a*u;
  return [v-r,r*s*u+th*m*Ax+ps*s*Az,r*m-th*x*s,r*s*w+th*m*Az-ps*s*Ax];
}
// Contract the derivatives of eta + H l*l with the null tangent X and
// the parallel-transported observer velocity U. dU/dlambda = -Gamma(X,U).
export function carry(y,d,a=.9){
  const aa=a*a;
  const r=y[1],c=cos(y[9]),s=sin(y[9]),b=r*r+aa;
  const x=y[2]*c+y[4]*s,m=y[3],z=y[4]*c-y[2]*s;
  const dx=d[2]*c+d[4]*s+z*d[9],dm=d[3],dz=d[4]*c-d[2]*s-x*d[9];
  const S=r*r+aa*m*m,H=2*r/S,px=r*x+a*z,pz=r*z-a*x;
  const X=d[1]*x+r*dx+a*dz,Y=d[1]*m+r*dm,Z=d[1]*z+r*dz-a*dx;
  const U=y[12],V=y[13],W=y[14];
  const A=y[11]+x*U+m*V+z*W,B=d[0]-d[1]+x*X+m*Y+z*Z;
  const rx=r*px/S,ry=b*m/S,rz=r*pz/S,ru=rx*U+ry*V+rz*W;
  const lx=(px-2*r*x)/b,ly=-m/r,lz=(pz-2*r*z)/b;
  const ux=(r*U-a*W)/b+lx*ru,uy=V/r+ly*ru,uz=(r*W+a*U)/b+lz*ru;
  const Hr=2*(3*aa*m*m-r*r)/(S*S),Hy=-4*aa*m/(S*S);
  const C=(Hr*d[1]+Hy*Y)*A+(Hr*ru+Hy*V)*B+H*(dx*U+dm*V+dz*W+ux*X+uy*Y+uz*Z);
  const J=A*X+B*U,K=A*Y+B*V,L=A*Z+B*W;
  const G=A*B*Hr+H*(J*lx+K*ly+L*lz);
  const cx=C*x+H*(A*dx+B*ux-(r*J+a*L)/b)-G*rx;
  const cy=C*m+H*(A*dm+B*uy-K/r)-G*ry-A*B*Hy;
  const cz=C*z+H*(A*dz+B*uz-(r*L-a*J)/b)-G*rz;
  const trace=H*(-C+x*cx+m*cy+z*cz);
  d[11]=.5*(C-trace);d[12]=-.5*(cx-x*trace);
  d[13]=-.5*(cy-m*trace);d[14]=-.5*(cz-z*trace);
}
export function radialVelocity(e,p,transported,g){
  const a=e.spin??.9,aa=a*a;
  const phi=p.phiIn-e.phiIn,V=cartesianVelocity(p,phi);
  const [t,X,Y,Z]=transported;
  const x=sin(p.theta)*sin(phi),m=cos(p.theta),z=sin(p.theta)*cos(phi);
  const H=2*p.x/(p.x*p.x+aa*m*m);
  const A=t+x*X+m*Y+z*Z,B=V[0]+x*V[1]+m*V[2]+z*V[3];
  const norm=-t*t+X*X+Y*Y+Z*Z+H*A*A;
  const gamma=(t*V[0]-X*V[1]-Y*V[2]-Z*V[3]-H*A*B)/Math.sqrt(-norm);
  // gamma measures transport along the *same connecting photon* used by
  // the radio. With k_obs = u_obs - n, 1/g = gamma*(1+v.n/c).
  return {closing:c0*(1-1/(g*gamma)),gamma,transportResidual:Math.abs(1+norm)};
}
