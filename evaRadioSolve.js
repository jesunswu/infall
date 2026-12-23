// Two-point light boundary problem in ingoing Kerr coordinates. Unknowns
// are the three components of the initial spatial Mino tangent, plus the
// other clock's offset (in tg). No coordinate-time synchronization assumption.
import {metricAt,inner,tg} from './kerrOrbit.js';
import {rg} from './evaDynamics.js';
import {cartesianVelocity,carry,radialVelocity} from './evaRadioTransport.js';
const {sin,cos,sqrt,hypot,abs,max,ceil}=Math;
const smooth=(a,b,x)=>{let u=max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u)};
function optical(x,m,E,L,ds,a,innerX) {
  const aa=a*a;
  // Same radial taper and mean vertical opacity as the rasterized slab.
  const edge=smooth(innerX,innerX===2.32088304176?2.80826848:innerX*1.21,x)*(1-smooth(17,40,x));
  const r3=x*sqrt(x),omega=1/(r3+a);
  const invG=(E-omega*L)*(1+a/r3)/sqrt(1-3/x+2*a/r3);
  const h=m/(.0066+.0025*smooth(4,24,x));
  return (x*x+aa*m*m)*ds*invG*4.08*edge*Math.pow(4/x,.62)*
    (Math.exp(-.5*h*h)+.013*Math.exp(-.078*h*h));
}
const size=15;
const [k1,k2,k3,k4,k5,k6,tmp]=Array.from({length:7},()=>new Float64Array(size));
function rhs(y,d,s,E,L,K,velocity,a) {
  const aa=a*a;
  const x=y[1],ct=y[3],ss=1-ct*ct,w=y[5];
  const b=x*x+aa,P=E*b-a*L,B=L-a*E*ss;
  const F=s*w<=0&&P>0?K/(P-s*w):(P+s*w)/(b-2*x);
  const ae2=aa*E*E, j=K+2*a*E*L-ae2+2*ae2*ct*ct;
  d[0]=s*(a*B+b*F);d[1]=w;
  d[2]=y[6];d[3]=y[7];d[4]=y[8];
  d[5]=2*x*E*P-(x-1)*K;
  d[6]=-j*y[2];d[7]=(ae2-j)*ct;d[8]=-j*y[4];
  d[9]=s*a*(F-E); d[10]=x*x+aa*ct*ct;
  if(velocity)carry(y,d,a);
}
function launch(e,g,Z,s,accuracy,velocity=false){
  const a=e.spin??.9,innerX=e.innerX??2.32088304176,xH=1+sqrt(1-a*a);
  const lower=a?.615:.066,upper=max(24,2*e.x);
  const rho=hypot(Z[0],Z[1],Z[2]),S=g[10],st=sin(e.theta);
  const d=e.u.map((x,i)=>s*rho*x+Z[0]*e.e1[i]+Z[1]*e.e2[i]+Z[2]*e.e3[i]);
  const E=-s*(d[0]*g[0]+d[1]+d[3]*g[3])/S;
  const L=s*(d[0]*g[12]+d[1]*g[13]+d[3]*g[15])/S;
  const K=d[2]*d[2]+(L/st-a*E*st)**2;
  const mu=cos(e.theta);
  const y=new Float64Array([e.v,e.x,0,mu,st,d[1],s*L/st,-st*d[2],mu*d[2],0,0,0,0,0,0]);
  if(velocity)y.set(cartesianVelocity(e,0),11);
  const size=velocity?15:11;
  const n=ceil(accuracy*(sqrt(K)+abs(E)*(e.x+.5)+abs(d[1])/e.x));
  if(!n||n>4096)return null;
  const h=1/n;
  let opacity=0;
  for(let j=0;j<n;j++){
    rhs(y,k1,s,E,L,K,velocity,a);
    for(let i=0;i<size;i++)tmp[i]=y[i]+h*.2*k1[i];
    rhs(tmp,k2,s,E,L,K,velocity,a);
    for(let i=0;i<size;i++)tmp[i]=y[i]+h*(.075*k1[i]+.225*k2[i]);
    rhs(tmp,k3,s,E,L,K,velocity,a);
    for(let i=0;i<size;i++)tmp[i]=y[i]+h*(44/45*k1[i]-56/15*k2[i]+32/9*k3[i]);
    rhs(tmp,k4,s,E,L,K,velocity,a);
    for(let i=0;i<size;i++)tmp[i]=y[i]+h*(19372/6561*k1[i]-25360/2187*k2[i]+64448/6561*k3[i]-212/729*k4[i]);
    rhs(tmp,k5,s,E,L,K,velocity,a);
    for(let i=0;i<size;i++)tmp[i]=y[i]+h*(9017/3168*k1[i]-355/33*k2[i]+46732/5247*k3[i]+49/176*k4[i]-5103/18656*k5[i]);
    rhs(tmp,k6,s,E,L,K,velocity,a);
    if(y[1]>innerX&&abs(y[3])<.033)opacity+=optical(y[1],y[3],E,L,h,a,innerX);
    for(let i=0;i<size;i++)y[i]+=h*(35/384*k1[i]+500/1113*k3[i]+125/192*k4[i]-2187/6784*k5[i]+11/84*k6[i]);
    if(!(y[1]>lower&&y[1]<upper&&abs(y[3])<=1.001&&abs(y[0]-e.v)<400))return null;
    if(!e.innerX&&s>0&&y[1]<=xH)return null;
  }
  rhs(y,k1,s,E,L,K,false,a);
  const sn=hypot(y[2],y[4]);
  const end=[y[0],y[1],e.innerX?Math.atan2(sn,y[3]):Math.acos(y[3]),e.phiIn+Math.atan2(y[2],y[4])+y[9],0,0,y[10]];
  const velocityEnd=[k1[0],k1[1],-y[7]/sn,s*L/(sn*sn)+k1[9]];
  return {y:end,d:velocityEnd,rho,n,E,L,K,carried:velocity?y.subarray(11):null,transmission:Math.exp(-max(0,opacity))};
}
function solve(A,b) {
  for(let i=0;i<4;i++){
    let p=i;
    for(let j=i+1;j<4;j++)if(abs(A[j][i])>abs(A[p][i]))p=j;
    if(abs(A[p][i])<1e-12)return null;
    [A[i],A[p]]=[A[p],A[i]];[b[i],b[p]]=[b[p],b[i]];
    for(let j=i+1;j<4;j++){
      const f=A[j][i]/A[i][i];
      for(let k=i;k<4;k++)A[j][k]-=f*A[i][k];
      b[j]-=f*b[i];
    }
  }
  for(let i=3;i>=0;i--){
    for(let j=i+1;j<4;j++)b[i]-=A[i][j]*b[j];
    b[i]/=A[i][i];
  }
  return b;
}
export function aim(e,target,s,wind=0){
  const g=metricAt(e.x,e.theta,e.spin),p=target(e.globalSec);
  const phi=p.phiIn-e.phiIn;
  const d=[p.v-e.v,p.x-e.x,p.theta-e.theta,(e.innerX?Math.atan2(sin(phi),cos(phi)):phi)+wind*2*Math.PI];
  const u=[e.e1,e.e2,e.e3].map(v=>inner(g,d,v));
  return [...u,hypot(...u)+s*inner(g,d,e.u)];
}
export function connect(e,target,s,{seed,wind=0,accuracy=12,iterations=14,velocity=false}={}){
  const g=metricAt(e.x,e.theta,e.spin),t=e.globalSec;
  let z=seed?.slice()??aim(e,target,s,wind);
  function shot(z){
    const p=target(t+s*z[3]*tg);
    if(!p)return null;
    const arc=launch(e,g,z,s,accuracy);
    if(!arc)return null;
    const y=arc.y;
    const phi=p.phiIn-y[3];
    const v=[p.v-y[0],p.x-y[1],p.theta-y[2],Math.atan2(sin(phi),cos(phi))];
    return {p,arc,v,residual:hypot(...v)};
  }
  let q=shot(z);
  for(let i=0;q&&i<=iterations;i++){
    const {p,arc,v,residual}=q,{rho,d}=arc;
    // In deep Schwarzschild the source angle may move by more than the
    // nominal residual in one representable tick of the ship clock.
    const timeFloor=e.innerX?1.5*Number.EPSILON*abs(t)/tg*hypot(...p.u):0;
    if(residual<max(2e-13,1e-12*rho,timeFloor)){
      const gm=metricAt(p.x,p.theta,p.spin);
      const r=-s*inner(gm,d,p.u)*g[10]/(gm[10]*rho);
      const direction=z.slice(0,3).map(x=>x/rho),distance=rho*arc.y[6]*rg/g[10];
      if(!(r>0&&distance>0))return null;
      const transport=velocity&&s<0?launch(e,g,z,s,accuracy*3,true):null;
      if(velocity&&s<0&&!transport)return null;
      const motion=transport?radialVelocity(e,p,transport.carried,1/r):null;
      return {z,direction,pos:direction.map(v=>v*distance),distance,clockOffset:z[3]*tg,delay:s*(p.v-p.x-e.v+e.x)*tg,
        emitTime:s<0?t-z[3]*tg:t,arrival:s<0?t:t+z[3]*tg,g:s<0?1/r:r,
        residual,steps:arc.n,iterations:i,wind,E:arc.E,L:arc.L,K:arc.K,transmission:arc.transmission,...motion};
    }
    const A=p.u.map(a=>[0,0,0,-s*a]);
    const delta=max(2e-8,rho*1e-7);
    for(let j=0;j<3;j++){
      const y=z.slice();y[j]+=delta;
      const r=launch(e,g,y,s,accuracy);
      if(!r)return null;
      for(let k=0;k<4;k++)A[k][j]=(r.y[k]-arc.y[k])/delta;
    }
    const step=solve(A,v.slice());if(!step)return null;
    let best=null;
    for(let f=1;f>=1/128;f*=.5){
      const y=z.map((v,j)=>v+step[j]*f),r=shot(y);
      if(r&&r.residual<residual){z=y;best=r;break}
    }
    q=best;
  }
  return null;
}
