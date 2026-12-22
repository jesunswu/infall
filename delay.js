import { DataTexture,RGBAFormat,FloatType,LinearFilter,NearestFilter } from 'three';
// Parametrize a past-directed ray by positive angular distance. p=du/dphi.
// The conserved energy per angular momentum q is positive for light
// received from infinity. dv/dphi = -(q+p)/[u²(1-2u)] = -1/(q-p).
// The rationalized form is regular through the future horizon.
export function flight(u,p,q){
  let a=0,d=0;
  for(let k=0;k<880;k++) {
    let h=u>1.6?.005/Math.sqrt(u):u>.46?.012/Math.sqrt(u):.032;
    if(p<0)h=Math.min(h,1.002*u/-p);
    else if(p>0)h=Math.min(h,.16*u/p);
    const m=h*.5, A=u*(3*u-1), b=u+m*p, B=b*(3*b-1), P=p+m*A;
    const c=u+m*P, C=c*(3*c-1), Q=p+m*B, y=u+h*Q, D=y*(3*y-1), S=p+h*C;
    const un=u+h*(p+h*(A+B+C)/6);
    const pn=p+h*(A+2*B+2*C+D)/6;
    // For rays initially directed toward the mass restrict the step
    // growth in coordinate radius, where the time integrand is steep.
    d+=h*(1/(q-p)+2/(q-P)+2/(q-Q)+1/(q-S))/6;
    if(un<=0) {
      const t=un/pn;
      return [a+h-t*(1-t*t*(1/3-un*.75)),Math.max(0,d-t/(q-pn))];
    }
    if(un>.5 && pn>=0)return [0,0];
    u=un;p=pn;a+=h;
  }
  return [0,0];
}
export function makeFlightTable(linear){
  const count=1536, data=new Float32Array(8*(count+1));
  const tex=new DataTexture(data,count+1,2,RGBAFormat,FloatType);
  tex.magFilter=tex.minFilter=linear?LinearFilter:NearestFilter;
  let last=-1;
  return {tex,update({r,v,crit}){
    if(last===r)return;
    last=r;
    const u=1/r, rs=r>5.99?r+2*Math.log(r/2-1):0;
    const ray=(i,alpha,open)=>{
      const si=Math.max(1.e-9,Math.sin(alpha)), c=Math.cos(alpha);
      const q=(1-v*c)*u/si, p=(c-v)*u/si;
      let far=0,delay=0,near=100,base=0;
      if(open) {
        [far,delay]=flight(u,p,q);
        if(far===0){far=18;delay=18*Math.sqrt(27)+rs*2;}
      }
      if(r>6 && p>0){
        // In the opposite direction the missing 2*r* is the difference
        // between ingoing and outgoing null coordinates.
        [near,base]=flight(u,-p,q);
        base-=2*rs;
      }
      data[i]=far;data[i+1]=near;data[i+2]=delay;data[i+3]=base;
    };
    for(let i=0;i<=count;i++){
      const d=Math.max(1e-9,(i/count)**2);
      ray(4*i,(1-d)*crit,false);
      ray(4*(count+1+i),crit+(Math.PI-crit)*d,true);
    }
    tex.needsUpdate=true;
  }};
}
