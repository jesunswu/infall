// Self-selected EVA: timelike non-geodesic motion in horizon-penetrating
// coordinates. The angular pair (N,P) lives in R³ even on the spin axis.
// Rows: v, x, Nxyz, Sigma ur, Pxyz, E, Lz, Q, mass, three Cartesian KS axes.
import {tg} from './kerrOrbit.js';
import {c0} from './evaDynamics.js';
import {carryAxes,cart,chart,orthonormal} from './labFrame.js';
const {abs,sin,cos,atan2,hypot,min,max,sqrt}=Math,TAU=2*Math.PI;
const size=25;
function axial(e,kick){
  const a=e.spin,aa=a*a,x=e.x,s=sin(e.theta),m=cos(e.theta),S=x*x+aa*m*m;
  const f=sin(e.phiIn),g=cos(e.phiIn),N=[s*f,m,s*g];
  const U=cart(e,e.u),V=[e.e1,e.e2,e.e3].map(w=>cart(e,w));
  if(kick){
    const b=kick.map(q=>q/c0),G=1/sqrt(1-hypot(...b)**2);
    for(let j=0;j<4;j++){
      const d=b[0]*V[0][j]+b[1]*V[1][j]+b[2]*V[2][j];
      for(let k=0;k<3;k++)V[k][j]+=G*b[k]*(U[j]+d*G/(G+1));
      U[j]=G*(U[j]+d);
    }
  }
  const z=new Float64Array(size);
  z.set([e.v,x,...N,0,0,0,0,0,0,0,0,...V[0],...V[1],...V[2]]);
  const [T,A,B,C]=U,b=x*x+aa,X=x*N[0]+a*N[2],Z=x*N[2]-a*N[0];
  const W=T+N[0]*A+N[1]*B+N[2]*C,H=2*x/S;
  z[9]=T-H*W;z[10]=Z*A-X*C-a*s*s*H*W;
  const d=a*(W-z[9]);
  z[5]=x*(X*A+Z*C)+b*m*B;
  z[6]=((x*A-a*C)*S+(X-2*x*N[0])*z[5])/b-d*N[2];
  z[7]=(B*S-m*z[5])/x;
  z[8]=((x*C+a*A)*S+(Z-2*x*N[2])*z[5])/b+d*N[0];
  z[11]=z[6]**2+z[7]**2+z[8]**2-z[10]**2+aa*(1-z[9]**2)*m*m;
  if(!kick){z[9]=e.E;z[10]=e.Lz;z[11]=e.Q}
  return z;
}
function derivatives(a,z,d,t,engine){
  const x=z[1],n=z[2],m=z[3],l=z[4],w=z[5],A=z[6],B=z[7],C=z[8];
  const E=z[9],L=z[10],Q=z[11],aa=a*a,S=x*x+aa*m*m,b=x*x+aa,H=2*x/S;
  const dt=1/(tg*S),P=b*E-a*L,D=x*x+(L-a*E)**2+Q;
  const W=D/(P-w),drag=a*(W-E),h=aa*(1-E*E),j=Q+L*L-2*h*m*m;
  d[0]=(a*(L-a*E*(1-m*m))+b*W)*dt;
  d[1]=w*dt;d[2]=(A+drag*l)*dt;d[3]=B*dt;d[4]=(C-drag*n)*dt;
  d[5]=(2*x*E*P-(x-1)*D-x*(b-2*x))*dt;
  d[6]=(-j*n+drag*C)*dt;d[7]=-(j+h)*m*dt;d[8]=(-j*l-drag*A)*dt;
  d[9]=d[10]=d[11]=d[12]=0;
  carryAxes(z,d,13,a,x,n,m,l,d[2],d[3],d[4],d[1],d[0]);
  if(!engine)return;
  const f=max(0,min(1,(t-engine.t)/engine.duration));
  const flow=engine.fuel*6*f*(1-f)/engine.duration;
  const acc=flow*engine.ve/(c0*z[12]),{dir}=engine;
  d[12]=-flow;
  const ax=acc*dir[0],ay=acc*dir[1],az=acc*dir[2];
  const T=ax*z[13]+ay*z[17]+az*z[21],U=ax*z[14]+ay*z[18]+az*z[22];
  const V=ax*z[15]+ay*z[19]+az*z[23],Z=ax*z[16]+ay*z[20]+az*z[24];
  const px=x*n+a*l,pz=x*l-a*n,F=T+n*U+m*V+l*Z;
  d[9]=T-H*F;d[10]=pz*U-px*Z-a*(1-m*m)*H*F;
  const spinRate=a*(F-d[9]),r=x*(px*U+pz*Z)+b*m*V;
  const dn=((x*U-a*Z)*S+(px-2*x*n)*r)/b-spinRate*l;
  const dm=(V*S-m*r)/x;
  const dl=((x*Z+a*U)*S+(pz-2*x*l)*r)/b+spinRate*n;
  d[5]+=r;d[6]+=dn;d[7]+=dm;d[8]+=dl;
  d[11]=2*(A*dn+B*dm+C*dl-L*d[10]-aa*E*m*m*d[9]);
  // The Fermi-Walker contribution in Cartesian KS components is u(a.e).
  const dT=(d[0]-d[1])*tg,dx=(d[1]*n+x*d[2]+a*d[4])*tg;
  const dy=(d[1]*m+x*d[3])*tg,dz=(d[1]*l+x*d[4]-a*d[2])*tg;
  for(let i=0;i<3;i++){
    const r=13+4*i,h=dir[i]*acc;
    d[r]+=h*dT;d[r+1]+=h*dx;d[r+2]+=h*dy;d[r+3]+=h*dz;
  }
}
function event(z,t,a,reference,innerX){
  const x=z[1],n=z[2],m=z[3],l=z[4],rho=hypot(n,l),aa=a*a;
  const theta=atan2(max(rho,1e-14),m),s=sin(theta),c=cos(theta),arg=atan2(n,l);
  const phiIn=arg+TAU*Math.round((reference-arg)/TAU),polar=c*(sin(arg)*z[6]+cos(arg)*z[8])-s*z[7];
  const E=z[9],Lz=z[10],Q=z[11],b=x*x+aa,S=x*x+aa*c*c;
  const P=b*E-a*Lz,D=x*x+(Lz-a*E)**2+Q;
  // Correct only redundant momenta of the interpolated dense output.
  // At turns keep the signed integrated momentum. Neither the knots nor
  // the physical E,Lz,Q accumulated by the force are modified.
  const R=P*P-(b-2*x)*D,wr=R>.0001?Math.sign(z[5])*sqrt(R):z[5],W=D/(P-wr);
  const azimuthal=cos(arg)*z[6]-sin(arg)*z[8],norm=hypot(polar,azimuthal);
  const scale=norm>1e-6?sqrt(max(0,Lz*Lz+Q-aa*(1-E*E)*c*c))/norm:1;
  const pTheta=polar*scale;
  const u=[(a*(Lz-a*E*s*s)+b*W)/S,wr/S,pTheta/S,(azimuthal*scale/s+a*(W-E))/S];
  const e={globalSec:t,x,v:z[0],theta,phiIn,pTheta,E,Lz,Q,mass:z[12],u,spin:a,innerX};
  e.e1=chart(e,z.subarray(13,17));e.e2=chart(e,z.subarray(17,21));e.e3=chart(e,z.subarray(21));
  return orthonormal(e);
}
// Time-stepped fifth order RK, segmented at every thrust boundary. Arrays
// are local to each generator and only complete steps may yield.
export function* preparePowered(initial,{kick,mass=158,engines=[],exitX,scale=1,innerX=6.2,limit=4200}={}){
  const a=initial.spin,aa=a*a,xH=1+sqrt(1-aa),cut=a?.8:.1;
  let z=axial(initial,kick),t=0,j=0,turn=null,tE=null,prevErgo=1;
  z[12]=mass;
  const ts=[0],rows=[z],slopes=[],az=[initial.phiIn];
  const [k1,k2,k3,k4,k5,k6,tmp]=Array.from({length:7},()=>new Float64Array(size));
  while(t<limit&&z[1]>(a?.705:.083)&&z[1]<exitX+.08){
    while(j<engines.length&&engines[j].t+engines[j].duration<=t+1e-10)j++;
    const e=engines[j],engine=e&&t>=e.t-1e-10?e:null;
    const bound=engine?engine.t+engine.duration:e?.t??limit;
    const x=z[1],S=x*x+aa*z[3]*z[3];
    const cap=min(1.25,.00325*tg*S,.0175*tg*S*x/(1+abs(z[5])));
    const h=min(scale*(engine?min(cap,engine.duration<1?.03125:.25):cap),limit-t,bound-t);
    const next=new Float64Array(size);
    derivatives(a,z,k1,t,engine);
    for(let i=0;i<size;i++)tmp[i]=z[i]+h*.2*k1[i];
    derivatives(a,tmp,k2,t+.2*h,engine);
    for(let i=0;i<size;i++)tmp[i]=z[i]+h*(.075*k1[i]+.225*k2[i]);
    derivatives(a,tmp,k3,t+.3*h,engine);
    for(let i=0;i<size;i++)tmp[i]=z[i]+h*(44/45*k1[i]-56/15*k2[i]+32/9*k3[i]);
    derivatives(a,tmp,k4,t+.8*h,engine);
    for(let i=0;i<size;i++)tmp[i]=z[i]+h*(19372/6561*k1[i]-25360/2187*k2[i]+64448/6561*k3[i]-212/729*k4[i]);
    derivatives(a,tmp,k5,t+8/9*h,engine);
    for(let i=0;i<size;i++)tmp[i]=z[i]+h*(9017/3168*k1[i]-355/33*k2[i]+46732/5247*k3[i]+49/176*k4[i]-5103/18656*k5[i]);
    derivatives(a,tmp,k6,t+h,engine);
    for(let i=0;i<size;i++)next[i]=z[i]+h*(35/384*k1[i]+500/1113*k3[i]+125/192*k4[i]-2187/6784*k5[i]+11/84*k6[i]);
    if(!Number.isFinite(next[1])||!(h>0))throw Error('Powered orbit failed to converge.');
    if(!engine&&x>7){
      const X=next[1],E=next[9],L=next[10],Q=next[11],d=E*E-1;
      const R=(((d*X+2)*X+aa*d-L*L-Q)*X+2*((L-a*E)**2+Q))*X-aa*Q;
      if(R>1)next[5]=Math.sign(next[5])*sqrt(R);
    }
    if(!turn&&z[5]<0&&next[5]>=0)turn=[t,t+h];
    const ergo=next[1]-1-sqrt(1-aa*next[3]*next[3]);
    if(!tE&&prevErgo>0&&ergo<=0)tE=[t,t+h];
    prevErgo=ergo;
    const phi=atan2(next[2],next[4]),ref=az.at(-1);
    az.push(phi+TAU*Math.round((ref-phi)/TAU));
    slopes.push(k1.slice());t+=h;z=next;rows.push(z);ts.push(t);
    if((rows.length&31)===0)yield;
  }
  const tail=new Float64Array(size);derivatives(a,z,tail,t,null);slopes.push(tail);
  function interval(at){
    let l=0,r=ts.length-1;
    while(r-l>1){const m=(l+r)>>>1;if(ts[m]<=at)l=m;else r=m}
    return l;
  }
  function state(at,l=interval(at)){
    if(at<=0)return rows[0];
    if(at>=t)return rows.at(-1);
    const r=l+1,h=ts[r]-ts[l],f=(at-ts[l])/h,p=f*f*(3-2*f),q=h*f*(1-f);
    const w=new Float64Array(size);
    for(let i=0;i<size;i++)w[i]=rows[l][i]+p*(rows[r][i]-rows[l][i])+q*((1-f)*slopes[l][i]-f*slopes[r][i]);
    return w;
  }
  function root(fn,l,r){
    const a=fn(state(l)),b=fn(state(r));
    if(!a)return l;if(!b)return r;
    if(a*b>0)return null;
    for(let i=0;i<54;i++){const m=(l+r)*.5;if((fn(state(m))>0)===(a>0))l=m;else r=m}
    return (l+r)*.5;
  }
  const sample=(at,globalSec=at)=>{const i=interval(at);return event(state(at,i),globalSec,a,az[i],innerX)};
  const tTurn=turn?root(z=>z[5],...turn):null;
  const atX=(x,out=false)=>out?(tTurn==null?null:root(z=>z[1]-x,tTurn,t)):root(z=>z[1]-x,0,tTurn??t);
  const tH=atX(xH),tErgo=tE?root(z=>z[1]-1-sqrt(1-aa*z[3]*z[3]),...tE):null;
  const tInside=atX(1),tCut=atX(cut),tReturn=atX(exitX,true);
  return {sample,state,atX,tTurn,tH,tErgo,tInside,tCut,tReturn,tEnd:tCut??tReturn??t,until:t,
    outcome:tCut!=null?'capture':tReturn!=null?'flyby':'unresolved',minX:state(tTurn??t)[1]};
}
export function powered(e,opts){
  const iter=preparePowered(e,opts);
  let q;do{q=iter.next()}while(!q.done);
  return q.value;
}
