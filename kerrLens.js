import {WebGLRenderTarget,DataTexture,FloatType,RGBAFormat,NearestFilter,Matrix4,Matrix3,Vector3} from 'three';
import {kerrOrbit,buildOrbit,metricAt,inner} from './kerrOrbit.js';
import {resolve,flight} from './modes.js';
import {evaRun} from './evaGame.js';
import core from './kerr.glsl';
import gas from './kerrGas.glsl';
import light from './kerrSky.glsl';
import {skyGLSL} from './sky.js';
import {maskSky,resolveLocal} from './evaResolve.js';
const {sin,cos,acos,abs,sqrt,PI}=Math;
const paths=new Map([[.9,kerrOrbit]]);
export function pathFor(spin=.9){
 if(![0,.9,-.9].includes(spin))throw Error('Available test spins are 0, +0.9, -0.9');
 if(!paths.has(spin))paths.set(spin,buildOrbit(spin));
 return paths.get(spin);
}
export function atEvent({modeId='kerr-10rs-cinema',time=0,spin=.9,x,replay}={}){
 if(modeId==='orbit-lab'){const o=flight(replay?.orbit);return o.sample(x==null?time:o.atX(x))}
 if(modeId==='kerr-eva'||modeId==='custom-eva'){const o=evaRun(replay).path;return o.sample(x==null?time:o.atX(x))}
 const m=resolve({modeId}),o=pathFor(spin);
 if(m.metric!=='kerr')throw Error('Select a Kerr mode');
 return o.sample(x!==undefined?o.atX(x):time+(m.startRs===10?o.offset:0));
}
export function invariants(e,step=.215,lab=false){
 const {x,theta,phiIn,v,spin:a}=e, g=metricAt(x,theta,a);
 const column=k=>[-inner(g,k,[1,0,0,0]),inner(g,k,[0,0,0,1]),g[10]*k[2],g[10]*k[1]/(x*x)];
 const constants=new Matrix4().fromArray([e.u,e.e1,e.e2,e.e3].flatMap(column));
 return {constants,labFlow:!!lab,observer:[x,sin(theta),cos(theta),v],eventPole:[sin(phiIn),cos(phiIn),step],
  metric:[a,1+sqrt(1-a*a),2*(1+cos(2/3*acos(-abs(a)))),lab?6.2:a===0?6:2.320883041761887]};
}
export function principal(e){
 const g=metricAt(e.x,e.theta,e.spin),k=[0,-1,0,0],w=-inner(g,k,e.u);
 return {n:[e.e1,e.e2,e.e3].map(b=>-inner(g,k,b)/w),expected:w};
}
export const passes=['beauty','skyMask','direction','redshift','diskOnly','steps','grid','vacuum','sheet'];
const status=['invalid','unresolved','noSky','sky'];
const lookup=new Vector3();
export function lensSource(){
 return core.replace('//__SKY__',skyGLSL).replace('//__GAS__',gas)
 .replace('//__LIGHT__',light).replace('//__CROSSING__',`#ifdef RAY_PROBE
   intersectFlow(r,arc,h,end,elapsedVP,b);
#else
   if(channel==0||channel==4||channel==8)intersectFlow(r,arc,h,end,elapsedVP,b);
#endif`).replace('//__COMPOSE__',`vec3 signal=resolveBeam(b);
 vec4 suit=suitSample();
 frag=vec4((suit.rgb+(1.-suit.a)*signal)*exposure,1.);`);
}
export function createLens(engine,setup,sky){
 const shader=lensSource();
 const shared=()=>({...sky.uniforms,uField:{value:engine.field.texture}});
 const trace=setup(shader,shared(),true), diagnostic=setup(shader,shared());
 const probePass=setup('#define RAY_PROBE 1\n'+shader,shared());
 let target,texture;
 function probe({n,direction,directions,step,principalRay=false,...opts}={}){
   const e=atEvent(opts),pn=principal(e),list=directions??[principalRay?pn.n:n??direction];
   if(!list.length||list.length>65536)throw RangeError('1 to 65536 test directions required');
   const w=Math.min(list.length,1024),h=Math.ceil(list.length/w);
   if(target?.width!==w||target.height!==h){
    target?.dispose();texture?.dispose();
    target=new WebGLRenderTarget(w,h,{count:4,type:FloatType,depthBuffer:false,stencilBuffer:false,minFilter:NearestFilter,magFilter:NearestFilter});
    texture=new DataTexture(new Float32Array(w*h*4),w,h,RGBAFormat,FloatType);
   }
   list.forEach((v,i)=>{
     if(!v||v.length!==3||!v.every(Number.isFinite)||!Math.hypot(...v))throw Error('Expected a nonzero 3-vector');
     lookup.fromArray(v).normalize().toArray(texture.image.data,4*i);
   });
   texture.needsUpdate=true;
   const r=engine.renderer,prior=r.getRenderTarget();
   probePass(target,{...invariants(e,step,!!opts.replay?.orbit||opts.modeId==='orbit-lab'),seeds:texture,channel:opts.radiative?0:7,layers:opts.layers??14,randomShift:0,focal:.6745085,viewport:[3840,2160],measure:!!opts.measure});
   const [xy,flags,first,second]=Array.from({length:4},(_,index)=>{
     const arr=new Float32Array(w*h*4);r.readRenderTargetPixels(target,0,0,w,h,arr,undefined,index);return arr;
   });
   r.setRenderTarget(prior);
   const result=list.map((n,i)=>{
     const j=i*4;
     const hits=[first,second].filter(a=>a[j]>0).map(a=>({x:a[j],phiIn:a[j+1],v:a[j+2],g:a[j+3]}));
     return {status:status[flags[j]+2],direction:Array.from(xy.subarray(j,j+3)),g:xy[j+3],...(opts.measure?{angularPath:flags[j+1]}:{steps:flags[j+1]}),crossings:flags[j+2],transmission:flags[j+3],hits,...(principalRay?pn:{})};
   });
   return directions?result:result[0];
 }
 // Early exit only for the opaque interior of the EVA geometry buffer.
 // Leave two extra texels around silhouettes for derivative helper lanes.
 const evaTrace=setup('#define EVA_FULL 1\n'+shader.replace('//__LOCAL_COVERAGE__',`
 if(channel==0&&uHands){
   vec2 o=vec2(3.)/vec2(textureSize(uSuit,0));
   if(textureLod(uSuit,vUv,0.).a>.99999&&textureLod(uSuit,vUv+o,0.).a>.99999&&textureLod(uSuit,vUv-o,0.).a>.99999&&textureLod(uSuit,vUv+vec2(o.x,-o.y),0.).a>.99999&&textureLod(uSuit,vUv+vec2(-o.x,o.y),0.).a>.99999){
      vec4 local=suitSample();
      if(local.a>=1.){frag=vec4(local.rgb*exposure,1.);return;}
   }
 }
 `),shared(),true);
 const skyOnly=setup(shader.replace('//__SKY_MASK__',maskSky)
   .replace('//__LOCAL_COVERAGE__','if(covered()){frag=vec4(0.);return;}')
   .replace('vec4 suit=suitSample();','vec4 suit=vec4(0.);'),shared());
 const local=setup(resolveLocal(light.slice(light.indexOf('uniform highp sampler2D uDepth'),light.indexOf('vec4 suitSample'))));
 return {probe,trace,diagnostic,evaTrace,skyOnly,local};
}
export const axes=q=>new Matrix3().setFromMatrix4(new Matrix4().makeRotationFromQuaternion(q));
