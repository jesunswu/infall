// Studio only. Fixed, matched camera inputs. One pixel fence is used
// here to include GPU completion, never in the interactive renderer.
import {Vector3,Matrix3,Quaternion,Euler} from 'three';
import {kerrOrbit,buildOrbit} from './kerrOrbit.js';
import {orbit,frame} from './orbit.js';
import {resolve} from './modes.js';
import {axes} from './kerrLens.js';
let comparison,transform;
function calibrate(){
 if(transform)return;
 comparison=buildOrbit(0,{legacyInclination:true});
 const e=comparison.sample(0),f=frame(orbit.sample(orbit.tauAt(68)));
 // Ingoing EF to the original rain frame, then undo the local boost.
 // Compute this change of parallel basis only at the common starting event.
 const v=f.v;
 const convert=k=>{
   const x=new Vector3().copy(f.radial).multiplyScalar(v*k[0]+k[1]/(1+v))
     .addScaledVector(new Vector3(1,0,0),68*Math.sin(e.theta)*k[3])
     .addScaledVector(new Vector3(0,-Math.sin(e.theta),Math.cos(e.theta)),68*k[2]);
   x.addScaledVector(f.U,-x.dot(f.U)/(f.gamma*(1+f.gamma)));
   return [x.dot(f.X),x.dot(f.Y),x.dot(f.tide.N)];
 };
 transform=new Matrix3().fromArray([e.e1,e.e2,e.e3].flatMap(convert));
}
export function legacyBasis(s,matched){
 calibrate();
 const world=new Matrix3().fromArray([s.X,s.Y,s.tide.N].flatMap(v=>v.toArray()));
 const m=world.multiply(transform).multiply(axes(matched));
 for(let j=6;j<9;j++)m.elements[j]*=-1;
 return m;
}
function sampleInput(i,N){
 // Eight equal-duration samples, both horizons appear on all three paths.
 const u=i/N*8,j=Math.min(7,Math.floor(u)),v=u-j;
 let x=[20-.22*v,4.12-.23*v,2.027-.054*v,1.46-.05*v,1.031-.06*v,3.23-.09*v,1.8,1.8-.085*v][j];
 let yaw=[-3,-9,4,12,9,360*v-8,8+2*Math.sin(6.283*v),10][j];
 const q=new Quaternion().setFromEuler(new Euler(.048,-yaw*Math.PI/180,.032,'YXZ'));
 return {x,q,segment:['start','lens','H0','H9','inside','turn','paused','resume'][j]};
}
function summary(x){
 if(!x.length)return null;
 const s=x.slice().sort((a,b)=>a-b),p=k=>s[Math.max(0,Math.ceil(k*s.length)-1)];
 return {samples:s.length,mean:x.reduce((a,b)=>a+b,0)/x.length,p50:p(.5),p95:p(.95),p99:p(.99)};
}
export async function measure(engine,{kernel='spin',pathCost=false,width=1920,height=1080,count=300,warmup=60,view='astro',detail=2,post=true,stage='deck',spp=1}={}){
 const story=kernel==='eva';
 if(story&&(!['deck','fracture','pan','lens'].includes(stage)||![1,2,4,8].includes(spp)))throw Error('Invalid scene');
 if(!['old','zero','spin','eva'].includes(kernel)||![width,height,count,warmup].every(Number.isSafeInteger)||width<2||height<2||count<1||warmup<0||count>6000||warmup>1200)throw Error('Invalid benchmark');
 calibrate();
 const m=resolve({modeId:story?'kerr-eva':(kernel==='old'?'':'kerr-')+'10rs-'+(pathCost?'cinema':view)});
 const path=kernel==='spin'?kerrOrbit:comparison;
 const g=engine.gl, timer=g.getExtension('EXT_disjoint_timer_query_webgl2'),gpu=g.getExtension('WEBGL_debug_renderer_info'),pix=new Uint8Array(4);
 const rows=[],queries=[];
 const submit=({x,q,segment},record)=>{
   const t=story?x:path.atX(x)-path.offset;
   const options=story?{detail}:{matched:q,fov:60,spin:path.spin,observerPath:path,pathCost,detail,onlyTrace:!post};
   let query=null;
   if(timer&&record){query=g.createQuery();g.beginQuery(timer.TIME_ELAPSED_EXT,query)}
   const start=performance.now();
   engine.render(t,width,height,story?spp:1,60,6,m,kernel==='old'||!q?null:{quaternion:q.toArray()},options);
   const issued=performance.now();
   if(query)g.endQuery(timer.TIME_ELAPSED_EXT);
   g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,pix);
   const end=performance.now();
   if(record){
     rows.push({segment,x,cpu:issued-start,total:end-start,gpu:null});
     if(query)queries.push([query,rows.at(-1)]);
   }
 };
 const input=(i,n)=>{
   if(!story)return sampleInput(i,n);
   const u=i/n,x=stage==='deck'?63+6*u:stage==='fracture'?126.2+6.45*u:stage==='pan'?140+3*u:m.tH-2.5+5*u;
   const q=stage==='pan'?new Quaternion().setFromEuler(new Euler(.074,-u*2*Math.PI,.06,'YXZ')):null;
   return {x,q,segment:stage};
 };
 const warm=Array.from({length:warmup},(_,i)=>input(i,warmup));
 const plan=Array.from({length:count},(_,i)=>input(i,count));
 warm.forEach(x=>submit(x,false));
 const start=performance.now();
 for(const x of plan)submit(x,true);
 const dt=performance.now()-start;
 if(timer){
   for(let i=0;i<25&&queries.length;i++){
     await new Promise(r=>setTimeout(r,8));
     if(g.getParameter(timer.GPU_DISJOINT_EXT)){for(const row of rows)row.gpu=null;break}
     while(queries.length&&g.getQueryParameter(queries[0][0],g.QUERY_RESULT_AVAILABLE)){
       const [q,row]=queries.shift();row.gpu=g.getQueryParameter(q,g.QUERY_RESULT)*1e-6;g.deleteQuery(q);
     }
   }
   for(const [q] of queries)g.deleteQuery(q);
 }
 const error=g.getError();if(error)throw Error('WebGL benchmark error '+error);
 if(engine.gl.isContextLost())throw Error('Context lost');
 return {kernel,pathCost,width,height,count,warmup,detail,post,view:m.view,stage:story?stage:undefined,spp:story?spp:1,vFovDeg:story?m.vFovDeg:60,fps:1000*count/dt,elapsed:dt,
  device:gpu?g.getParameter(gpu.UNMASKED_RENDERER_WEBGL):g.getParameter(g.RENDERER),agent:navigator.userAgent,
  timer:!!timer,cpu:summary(rows.map(x=>x.cpu)),endToEnd:summary(rows.map(x=>x.total)),gpu:summary(rows.map(x=>x.gpu).filter(x=>x!=null)),rows};
}
