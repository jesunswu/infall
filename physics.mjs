import assert from 'node:assert/strict';
import {orbit,integrate,frame,ell,tg,fall} from './orbit.js';
import {modes,state,resolve} from './modes.js';
import {criticalCos} from './shot.js';
import {properShot,response} from './proper.js';
import {flight} from './delay.js';
import {landmarks} from './beacons.js';

const r={};
const test=(label,value,limit)=>{
  assert(Number.isFinite(value) && Math.abs(value)<limit,label+' '+value);
  r[label]=Math.max(Math.abs(value),r[label]||0);
};
const finer=integrate(4096);
assert.equal(modes.length,11);
assert.equal(modes.filter(m=>!m.story).length,10);
assert.equal(new Set(modes.map(m=>m.modeId)).size,11);
assert.equal(resolve().modeId,'10rs-astro');
assert.equal(resolve({view:'astronaut'}).modeId,'classic-astro');
assert.equal(resolve({modeId:'34rs-cinema',view:'unrecognized'}).view,'original');
assert.throws(()=>resolve({modeId:'bad'}));
for(const m of modes){
 const counts=[24,30,60,48000].map(f=>Math.ceil(m.duration*f));
 if(m.story){
   assert.equal(m.modeId,'kerr-eva');
   // The director now ignites at the end of the last rail transfer.
   // Custom flights and older recordings use their own event times.
   test('eva-director-duration',m.duration-975.0927237764349,1e-7);
   assert.deepEqual(counts.slice(2),[58506,46804451]);
   assert.equal(m.target,'Sagittarius A*');
   test('eva-start',state(0,m.modeId).x-12.5,1e-10);
   test('eva-horizon',state(m.tH,m.modeId).x-1-Math.sqrt(.19),1e-10);
   test('eva-inside',state(m.tInside,m.modeId).x-1,1e-10);
   test('eva-cut',state(m.duration,m.modeId).x-.8,1e-10);
   assert(!state(m.duration-1e-6,m.modeId).cut&&state(m.duration,m.modeId).cut);
   continue;
 }
 if(m.metric==='kerr'){
   assert.deepEqual(counts.slice(2),m.startRs===10?[51739,41390978]:[316519,253215088]);
   test('kerr-start',state(0,m.modeId).x-m.xStart,1e-10);
   test('kerr-horizon',state(m.tH,m.modeId).x-1-Math.sqrt(.19),1e-10);
   test('kerr-inside',state(m.tInside,m.modeId).x-1,1e-10);
   test('kerr-cut',state(m.duration,m.modeId).x-.8,1e-10);
   assert(!state(m.duration-1e-6,m.modeId).cut&&state(m.duration,m.modeId).cut);
   continue;
 }
 assert.deepEqual(counts,m.clock==='classic'?[1920,2400,4800,3840000]:
    m.startRs===10?[20286,25358,50715,40571325]:[126153,157691,315382,252305560]);
 test('start',state(0,m.modeId).x-m.xStart,1e-10);
 test('horizon',state(m.tH,m.modeId).x-2,1e-10);
 if(m.clock==='classic')continue;
 assert(!state(m.duration-1e-6,m.modeId).cut&&state(m.duration,m.modeId).cut);
 const a=state(m.tCut,m.modeId);test('cut',a.x-.1,1e-12);
 test('interiorSeconds',m.tCut-m.tH-20.362949573,1e-8);
}
const dt=orbit.tauAt(.1)-orbit.tauAt(68);
let closest=Infinity;
for(let i=0;i<=24000;i++){
 const t=orbit.tauAt(68)+i/24000*dt;
 const s=orbit.sample(t),z=finer.sample(t),F=frame(s),{x}=s;
 const {U,gamma,tide:{a,b,N,lambda},X,Y}=F;
 for(const k of ['x','phi','psi','advanced'])test('step-'+k,s[k]-z[k],2e-9);
 test('velocityNorm',gamma**2-U.lengthSq()-1,5e-11);
 test('energy',gamma-F.v*U.dot(F.radial)-1,5e-12);
 test('angularMomentum',F.lateral.dot(U)*x-ell,1e-11);
 test('tideTrace',lambda.reduce((v,w)=>v+w,0),1e-10);
 for(const [p,q] of [[a,b],[a,N],[b,N],[X,Y],[X,N],[Y,N]]){
  test('orthogonality',p.dot(q),1e-12);test('unit',p.length()-1,1e-12)
 }
 if(x>=6 && x<=37)closest=Math.min(closest,Math.abs(F.radial.y));
 if(i%30===0){
  const ref=frame(s,0);test('radialBoost',ref.U.length(),1e-12);
  test('radialFreeFall',fall(x,0)-Math.sqrt(2/x),1e-12);
  test('radialTides',ref.tide.lambda[0]-2/(tg*tg*x**3),1e-12);
 }
}
r.minHeightFractionInDisc=closest;assert(closest>.023);
const legacy=(rs,v)=>resolve({modeId:rs+'rs-'+v});
const D=legacy(34,'astro').tH-legacy(10,'astro').tH;
for(let k=0;k<190;k++){
 const t=k/189*legacy(10,'astro').duration;
 for(const i of ['astro','cinema']){
  const u=properShot(t,16/9,legacy(10,i)),v=properShot(t+D,16/9,legacy(34,i));
  test('shared-r',u.r-v.r,1e-9);test('shared-v',u.advanced-v.advanced,1e-9);
  for(let j=0;j<9;j++)test('shared-basis',u.basis.elements[j]-v.basis.elements[j],1e-9);
  test('handedness',u.basis.determinant()+1,2e-11);
 }
}
const p=response(1/360),q=response(1/720),w=response(1/1440);
for(let n=0;n<=600;n++){
 const t=orbit.tauAt(.1)-n/600;
 test('response360to720m',p(t).distanceTo(q(t)),.002);
 test('response720to1440m',q(t).distanceTo(w(t)),.001);
}
// Bracket both sides of the capture cone in the local sky. The rays
// here exclude both the gas and the visor. No disk texture is involved.
const diam=[];
for(const [x,expected] of [[20,20.70],[10,34.95],[6,49.15],[3,72.64],[2,87.65],[1,112.65]]){
 const o=orbit.sample(orbit.tauAt(x)),F=frame(o),{radial:R,U,gamma,p}=F,c=criticalCos(x);
 const center=R.clone().negate().addScaledVector(U,c-p/(1+gamma)).normalize();
 let radius;
 for(let i=0;i<32;i++){
  const axis=F.tide.N.clone().applyAxisAngle(center,i*Math.PI/16);
  let a=0,b=Math.PI;
  for(let j=0;j<50;j++){
    const m=.5*(a+b),d=center.clone().applyAxisAngle(axis,m);
    const rain=d.addScaledVector(U,U.dot(d)/(1+gamma)-1).normalize();
    if(-rain.dot(R)>c)a=m;else b=m;
  }
  radius=(a+b)/2;
  test('coneErrorRad',radius-Math.atan2(Math.sqrt(1-c*c),c*gamma-p),2e-11);
 }
 const deg=360/Math.PI*radius;
 test('degreesVsRounded',deg-expected,.012);
 diam.push({x,deg,heightFraction:Math.tan(radius)/Math.tan(34*Math.PI/180)});
}
r.shadow=diam;
r.landmarks=landmarks().map(x=>x.toArray());
// Independent coupled RK4 integration for the ray and advanced time.
function ref(u,p,q){
 let phi=0,t=0;
 while(phi<32){
  const h=Math.min(.0012,p>0?.02*u/p:1);
  const A=u*(3*u-1),b=u+p*h/2,B=b*(3*b-1),pb=p+h*A/2;
  const c=u+pb*h/2,C=c*(3*c-1),pc=p+h*B/2;
  const d=u+pc*h,D=d*(3*d-1),pd=p+h*C;
  u+=h*(p+2*pb+2*pc+pd)/6;
  p+=h*(A+2*B+2*C+D)/6;
  t+=h/6*(1/(q-(pb-h*A/2))+2/(q-pb)+2/(q-pc)+1/(q-pd));
  phi+=h;
  if(u<=0)return [phi-u/p,t-u/p/(q-p)];
 }
 throw Error('Unexpected capture');
}
let rays=0;
for(const x of [68,36,20,10,6,3,2.00001,2,1.99999,1,.5,.2,.1]){
 const crit=Math.acos(criticalCos(x)), V=Math.sqrt(2/x);
 for(let i=0;i<84;i++){
  const a=crit+(Math.PI-crit)*(.023+i*.01162)**2;
  const p=(Math.cos(a)-V)/(x*Math.sin(a)),q=(1-V*Math.cos(a))/(x*Math.sin(a));
  const [phi,d]=flight(1/x,p,q),[phiRef,dRef]=ref(1/x,p,q);
  test('rayAngleRad',phi-phiRef,.001);test('delayRgOverC',d-dRef,.01);
  rays++;
 }
}
r.rays=rays;
console.log(JSON.stringify(r,null,2))
