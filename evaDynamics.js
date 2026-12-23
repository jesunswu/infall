// Ingoing Kerr equations. Positions are in rg, times in SI seconds. State:
// v, x, theta, psi, Sigma*u^x, p_theta, E, Lz, Q, mass, e1, e2, e3.
import {tg,metricAt,inner} from './kerrOrbit.js';
export const a=.9, c0=299792458, rg=tg*c0, xH=1+Math.sqrt(1-a*a), xCut=.8;
const {sin,cos,sqrt,acos,abs,max,min}=Math;
const aa=a*a, i=.18, ci=cos(i), si=sin(i);
export const critical=(()=>{
  let x=1.75,L=2.65;
  for(let j=0;j<9;j++){
    const R=2*x*x*x-L*L*x*x+2*(L*L-2*a*L*ci+aa)*x-aa*L*L*si*si;
    const d=6*x*x-2*L*L*x+2*(L*L-2*a*L*ci+aa);
    const l=-2*L*x*x+4*(L-a*ci)*x-2*aa*L*si*si,dd=12*x-2*L*L,dl=-4*L*x+4*(L-a*ci);
    const det=d*dl-l*dd;
    x-=(R*dl-l*d)/det;L-=(d*d-R*dd)/det;
  }
  return {x,L};
})();
export const L0=critical.L-2e-6;
const size=22;
export function four(z) {
  const x=z[1],s=sin(z[2]),m=cos(z[2]),S=x*x+aa*m*m,ss=s*s;
  const E=z[6],L=z[7],b=x*x+aa,P=E*b-a*L,D=x*x+(L-a*E)**2+z[8];
  const W=D/(P-z[4]), B=L-a*E*ss;
  return [(a*B+b*W)/S,z[4]/S,z[5]/S,(B/ss+a*W)/S];
}
function rest(g,u,...axes){
  const basis=[u];
  for(const e of axes){
    for(const b of basis){
      const v=inner(g,e,b)*(b===u?-1:1);
      for(let j=0;j<4;j++)e[j]-=b[j]*v;
    }
    const scale=1/sqrt(inner(g,e,e));
    for(let j=0;j<4;j++)e[j]*=scale;
    basis.push(e);
  }
}
export function seed(L=L0){
  const x=10,w=-1.16,th=acos(si*cos(w)),Lz=L*ci,Q=L*L*si*si;
  const W=-sqrt(2*x**3-L*L*x*x+2*(L*L-2*a*Lz+aa)*x-aa*Q);
  const z=new Float64Array(size);
  z.set([0,x,th,0,W,L*si*sin(w)/sin(th),1,Lz,Q,158]);
  const u=four(z),g=metricAt(x,th),X=[0,0,0,1],Y=[0,0,-1,0],Z=[1,1,0,0];
  rest(g,u,Z,Y,X);
  z.set([...X,...Y,...Z],10);
  return z;
}
// Collision impulses are local boosts. Recompute the constants from the
// actual post-contact momentum, including its energy and polar component.
export function boost(z,v){
  const b=v.map(x=>x/c0),q=b.reduce((s,x)=>s+x*x,0),G=1/sqrt(1-q);
  const u=four(z),g=metricAt(z[1],z[2]),out=z.slice();
  for(let j=0;j<4;j++){
    const w=b[0]*z[10+j]+b[1]*z[14+j]+b[2]*z[18+j];
    for(let k=0;k<3;k++)out[10+k*4+j]+=G*b[k]*(u[j]+G/(1+G)*w);
    u[j]=G*(u[j]+w);
  }
  out[4]=u[1]*g[10];out[5]=u[2]*g[10];
  out[6]=-inner(g,u,[1,0,0,0]);out[7]=inner(g,u,[0,0,0,1]);
  out[8]=out[5]**2+cos(z[2])**2*(aa*(1-out[6]**2)+(out[7]/sin(z[2]))**2);
  return out;
}
export function asEvent(z,t) {
  const x=z[1],theta=z[2],g=metricAt(x,theta),u=four(z);
  const e1=Array.from(z.subarray(10,14)),e2=Array.from(z.subarray(14,18)),e3=Array.from(z.subarray(18));
  rest(g,u,e3,e2,e1);
  return {globalSec:t,v:z[0],x,theta,phiIn:z[3],u,e1,e2,e3,spin:a,pTheta:z[5],E:z[6],Lz:z[7],Q:z[8],mass:z[9]};
}

const dx=new Float64Array(16),dt=new Float64Array(16),mat=new Float64Array(16);
const ax=new Float64Array(4),at=new Float64Array(4);
// Contract the regular connection with the velocity once for all axes.
function rhs(z,d,t,engine){
  const x=z[1],s=sin(z[2]),co=cos(z[2]),ss=s*s,cc=co*co;
  const S=x*x+aa*cc,b=x*x+aa,Delta=b-2*x,H=2*x/S,E=z[6],L=z[7];
  const P=E*b-a*L,D=x*x+(L-a*E)**2+z[8],W=D/(P-z[4]),B=L-a*E*ss;
  const scale=1/(tg*S);
  d[0]=(a*B+b*W)*scale;d[1]=z[4]*scale;d[2]=z[5]*scale;d[3]=(B/ss+a*W)*scale;
  d[4]=(2*x*E*P-(x-1)*D-x*Delta)*scale;
  d[5]=co*(L*L/(s*ss)+aa*(1-E*E)*s)*scale;
  d[6]=d[7]=d[8]=d[9]=0;
  let ax0=0,ax1=0,ax2=0;
  if(engine){
    const h=max(0,min(1,(t-engine.t)/engine.duration));
    const rate=engine.fuel*6*h*(1-h)/engine.duration;
    const A=rate*engine.ve/(c0*z[9]);
    ax0=A*engine.dir[0];ax1=A*engine.dir[1];ax2=A*engine.dir[2];
    const av=ax0*z[10]+ax1*z[14]+ax2*z[18],ar=ax0*z[11]+ax1*z[15]+ax2*z[19];
    const ath=ax0*z[12]+ax1*z[16]+ax2*z[20],ap=ax0*z[13]+ax1*z[17]+ax2*z[21];
    d[6]=(1-H)*av-ar+a*H*ss*ap;
    d[7]=ss*((b+aa*H*ss)*ap-a*(H*av+ar));
    d[8]=2*z[5]*S*ath+2*cc*(-aa*E*d[6]+L*d[7]/ss);
    d[4]+=S*ar;d[5]+=S*ath;d[9]=-rate;
  }
  const dst=2*s*co,Hx=(2-2*x*H)/S,Ht=H*aa*dst/S;
  dx[0]=Hx;dx[3]=dx[12]=-a*Hx*ss;dx[10]=2*x;dx[15]=ss*(2*x+aa*Hx*ss);
  dt[0]=Ht;dt[3]=dt[12]=-a*(Ht*ss+H*dst);dt[7]=dt[13]=-a*dst;
  dt[10]=-aa*dst;dt[15]=dst*(b+2*aa*H*ss)+aa*Ht*ss*ss;
  for(let j=0;j<4;j++){
    const n=j*4;
    ax[j]=dx[n]*d[0]+dx[n+2]*d[2]+dx[n+3]*d[3];
    at[j]=dt[n]*d[0]+dt[n+1]*d[1]+dt[n+2]*d[2]+dt[n+3]*d[3];
  }
  for(let j=0;j<16;j++)mat[j]=d[1]*dx[j]+d[2]*dt[j];
  for(let j=0;j<4;j++){
    mat[j*4+1]+=ax[j];mat[j+4]-=ax[j];mat[j*4+2]+=at[j];mat[j+8]-=at[j];
  }
  for(let j=10;j<size;j+=4){
    const X=z[j],Y=z[j+1],Z=z[j+2],T=z[j+3],f=-.5/S;
    const A=f*(mat[0]*X+mat[1]*Y+mat[2]*Z+mat[3]*T),R=f*(mat[4]*X+mat[5]*Y+mat[6]*Z+mat[7]*T);
    const U=f*(mat[8]*X+mat[9]*Y+mat[10]*Z+mat[11]*T),V=f*(mat[12]*X+mat[13]*Y+mat[14]*Z+mat[15]*T);
    // Fermi-Walker transport under thrust reduces to parallel transport in coast.
    const acc=(j===10?ax0:j===14?ax1:ax2)*tg;
    d[j]=aa*ss*A+b*R+a*V+d[0]*acc;
    d[j+1]=b*A+Delta*R+a*V+d[1]*acc;
    d[j+2]=U+d[2]*acc;d[j+3]=a*(A+R)+V/ss+d[3]*acc;
  }
}
const [k1,k2,k3,k4,k5,k6,tmp]=Array.from({length:7},()=>new Float64Array(size));
// Dormand-Prince order five, segmented at every thrust boundary.
function advance(y,h,z,t,engine){
  rhs(y,k1,t,engine);
  for(let i=0;i<size;i++)tmp[i]=y[i]+h*.2*k1[i];
  rhs(tmp,k2,t+.2*h,engine);
  for(let i=0;i<size;i++)tmp[i]=y[i]+h*(.075*k1[i]+.225*k2[i]);
  rhs(tmp,k3,t+.3*h,engine);
  for(let i=0;i<size;i++)tmp[i]=y[i]+h*(44/45*k1[i]-56/15*k2[i]+32/9*k3[i]);
  rhs(tmp,k4,t+.8*h,engine);
  for(let i=0;i<size;i++)tmp[i]=y[i]+h*(19372/6561*k1[i]-25360/2187*k2[i]+64448/6561*k3[i]-212/729*k4[i]);
  rhs(tmp,k5,t+8/9*h,engine);
  for(let i=0;i<size;i++)tmp[i]=y[i]+h*(9017/3168*k1[i]-355/33*k2[i]+46732/5247*k3[i]+49/176*k4[i]-5103/18656*k5[i]);
  rhs(tmp,k6,t+h,engine);
  for(let i=0;i<size;i++)z[i]=y[i]+h*(35/384*k1[i]+500/1113*k3[i]+125/192*k4[i]-2187/6784*k5[i]+11/84*k6[i]);
}
export function flight(start,options){
  const solver=prepareFlight(start,options);
  let chunk;
  do{chunk=solver.next()}while(!chunk.done);
  return chunk.value;
}
// Yield only between complete RK steps. All cached state belongs to the
// current worldline, so prewarming and random access produce the same rows.
export function* prepareFlight(start,{end=950,scale=1,engines=[]}={}){
  const dir=Math.sign(end),ts=[0],rows=[start],slopes=[];
  let z=start,t=0,j=0,minX=z[1],turn=null;
  while((end-t)*dir>1e-10&&z[1]>.797&&z[1]<12.52){
    while(j<engines.length&&engines[j].t+engines[j].duration<=t+1e-11)j++;
    const e=engines[j],engine=e&&t>=e.t-1e-11?e:null;
    const bounds=engine?engine.t+engine.duration:e?.t??end;
    const cap=engine&&engine.duration<1?.03125:z[1]<1.5?.018:z[1]<2.5?.25:.5;
    const h=dir*min(abs(end-t),cap*scale,abs(bounds-t));
    const next=new Float64Array(size);
    advance(z,h,next,t,engine);
    if(!engine&&next[1]>2.1){
      // Project only the redundant radial momentum, never E, Lz or Q. Far
      // outside the double root this removes small cancellation accumulated
      // through the inbound leg. Near the turn propagate the signed 2nd-order ODE.
      const x=next[1],E=next[6],L=next[7],Q=next[8],d=E*E-1;
      const R=(((d*x+2)*x+aa*d-L*L-Q)*x+2*((L-a*E)**2+Q))*x-aa*Q;
      next[4]=Math.sign(next[4])*sqrt(R);
    }
    slopes.push(k1.slice());
    if(z[4]<0&&next[4]>=0)turn=[t,t+h];
    t+=h;z=next;minX=min(minX,z[1]);ts.push(t);rows.push(z);
    if((rows.length&31)===0)yield;
  }
  const d=new Float64Array(size);rhs(z,d,t,null);slopes.push(d);
  if(dir<0){ts.reverse();rows.reverse();slopes.reverse()}
  function state(time) {
    let l=0,r=ts.length-1;
    if(time<=ts[l])return rows[l];
    if(time>=ts[r])return rows[r];
    while(r-l>1){const m=(l+r)>>>1;if(time<ts[m])r=m;else l=m}
    const h=ts[r]-ts[l],f=(time-ts[l])/h,p=f*f*(3-2*f),q=h*f*(1-f);
    const out=new Float64Array(size);
    for(let i=0;i<size;i++)out[i]=rows[l][i]+p*(rows[r][i]-rows[l][i])+q*((1-f)*slopes[l][i]-f*slopes[r][i]);
    return out;
  }
  function root(fn,l=ts[0],r=ts.at(-1)){
    if(fn(state(l))===0)return l;
    if(fn(state(r))===0)return r;
    if(fn(state(l))*fn(state(r))>0)return null;
    const sign=fn(state(l))>0;
    for(let i=0;i<50;i++){const m=(l+r)/2;if((fn(state(m))>0)===sign)l=m;else r=m}
    return (l+r)/2;
  }
  const tTurn=turn?root(z=>z[4],...turn):null;
  return {state,root,atX:x=>root(z=>z[1]-x),start:ts[0],end:ts.at(-1),size:ts.length,tTurn,minX:tTurn?state(tTurn)[1]:minX};
}
