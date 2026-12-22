import {Vector3} from 'three';

export const tg=4e6*4.9254909476412675e-6, ell=1.16;
export const fall=(x,l=ell)=>Math.sqrt(2/x-(1-2/x)*(l/x)**2);
// Integrate in log radius. Advanced time is in rg/c, all proper times
// are seconds. v(origin)=0 at 68, tau(origin)=0 at 2. The origins are
// independent of the chosen entry point.
const stops=[68,50,36,26,20,18,16,14,12,10,8,6,3.41249,3,2,1.5,1,.5,.2,.1];
function slope(x){
  const m=fall(x),q=ell/x;
  return [tg*x/m,q/m,q/(m*(1+q*q)),x*(1+q*q)/((1+m)*m)];
}
export function integrate(resolution=2048) {
  const table=[], at=new Map(), sum=[0,0,0,0], comp=sum.slice();
  let prev=slope(stops[0]);
  function put(x) {
    const row=[...sum,x,...prev.map(d=>d/prev[0]),-x/prev[0]];
    table.push(row);
    return row;
  }
  at.set(stops[0],put(stops[0]));
  for(let j=1;j<stops.length;j++) {
    const a=stops[j-1], b=stops[j], span=Math.log(a/b), n=Math.ceil(span*resolution), h=span/n;
    for(let i=1;i<=n;i++) {
      const x=i===n?b:a*Math.exp(-i*h);
      const f=slope(x), mid=slope(a*Math.exp(-(i-.5)*h));
      for(let k=0;k<4;k++){
        const add=(prev[k]+4*mid[k]+f[k])*h/6-comp[k], v=sum[k]+add;
        comp[k]=(v-sum[k])-add; sum[k]=v;
      }
      prev=f;
      put(x);
    }
    at.set(b,table.at(-1));
  }
  const horizon=at.get(2)[0];
  for(const r of table)r[0]-=horizon;
  function sample(tau) {
    let lo=0, hi=table.length-1;
    while(hi-lo>1) {
      const i=(lo+hi)>>>1;
      if(table[i][0]<=tau)lo=i;else hi=i;
    }
    const a=table[lo], b=table[hi], dt=b[0]-a[0];
    const t=Math.max(0,Math.min(1,(tau-a[0])/dt)), q=t*t*(3-2*t);
    const f=k=>a[k]+q*(b[k]-a[k])+dt*t*(1-t)*((1-t)*a[k+5]-t*b[k+5]);
    const x=f(4), K=1/(tg*tg*x*x*x), a2=3*(ell/x)**2;
    return {x,tau,phi:f(1),psi:f(2),advanced:f(3),Gref:1.8*(2+a2)*K/9.80665};
  }
  return {sample,tauAt:x=>at.get(x)[0],size:table.length};
}
export const orbit=integrate();
const start=new Vector3(0,Math.sin(.094),Math.cos(.094));
const tangent=new Vector3(Math.cos(.105),-Math.cos(.094)*Math.sin(.105),Math.sin(.094)*Math.sin(.105));
const normal=start.clone().cross(tangent).normalize();
export function frame({x,phi,psi},l=ell){
  const s=Math.sin(phi),c=Math.cos(phi),v=Math.sqrt(2/x),q=l/x;
  const radial=start.clone().multiplyScalar(c).addScaledVector(tangent,s);
  const lateral=tangent.clone().multiplyScalar(c).addScaledVector(start,-s);
  const p=q*q/(v+fall(x,l)), gamma=1+v*p;
  const U=radial.clone().multiplyScalar(p).addScaledVector(lateral,q);
  const a=radial.clone().multiplyScalar(gamma).addScaledVector(U,-p/(gamma+1)).normalize();
  const N=normal.clone(), b=N.clone().cross(a).normalize();
  const K=1/(tg*tg*x*x*x);
  const lambda=[(2+3*q*q)*K,-K,-(1+3*q*q)*K];
  const X=a.clone().multiplyScalar(Math.cos(psi)).addScaledVector(b,-Math.sin(psi));
  const Y=b.clone().multiplyScalar(Math.cos(psi)).addScaledVector(a,Math.sin(psi));
  return {v,p,radial,lateral,gamma,U,tide:{a,b,N,lambda},X,Y};
}
