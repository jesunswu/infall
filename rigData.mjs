import {register} from 'node:module';
import {Vector3,Quaternion,Euler} from 'three';
register('data:text/javascript,'+encodeURIComponent(`
import fs from 'node:fs/promises';
export async function load(url,ctx,base){
 if(!url.endsWith('.glsl'))return base(url,ctx);
 const source=await fs.readFile(new URL(url),'utf8');
 return {format:'module',shortCircuit:true,source:'export default '+JSON.stringify(source)};
}`));
const {evaShot}=await import('./evaCamera.js');
const {resolve}=await import('./modes.js');
const {skin,rig}=await import('./rigGeometry.mjs');
const mode=resolve({modeId:'kerr-eva'});
const V=(...v)=>new Vector3(...v);
export {skin,rig,mode,V};
let scene,eye;
const capture={render(s,c){scene=s;eye=c;s.updateMatrixWorld()},setRenderTarget(){},clear(){}};
export function evaFrame(t,options={}){
  const shot=evaShot(t,mode,options.look,options);
  if(!rig.draw(capture,shot,1920,1080,0,0))throw Error('Missing shared depth pass');
  const arm=i=>{
    const root=scene.children[i],[hand,sleeve]=root.children;
    const u=hand.material.uniforms,ik=root.userData.ik;
    const pads=u.pads.value.map(p=>p.clone().applyMatrix4(hand.matrixWorld));
    const bend=hand.quaternion.angleTo(sleeve.quaternion)*180/Math.PI;
    return {root,hand,sleeve,u,ik,pads,bend,s:sleeve.children[0].material.uniforms};
  };
  const display=scene.getObjectByName('Relative navigation');
  return {shot,eye,left:arm(0),right:arm(1),display,scene,e:shot.eva};
}
export function metrics(arm,e){
  const {target,normal,grip,reach}=arm.ik;
  const bar=grip==='rail'||grip==='grasp'||grip==='brace';
  const radius=grip==='rail'?.018:grip==='brace'?.0115:.007;
  const anchored=grip==='thumb'?5:1;
  const rot=new Quaternion().setFromUnitVectors(V(0,0,1),normal).invert();
  const gap=Array.from({length:6},()=>Infinity);
  let dist=Infinity;
  for(const {k,p} of skin(arm)){
    const w=p.clone().sub(target).applyQuaternion(rot);
    let r=w.z;
    if(bar){
      const delta=p.clone().sub(target),axis=arm.ik.barAxis;
      const along=delta.dot(axis);
      const x=grip==='grasp'?Math.max(0,Math.abs(along)-.041):0;
      r=Math.hypot(x,delta.addScaledVector(axis,-along).length())-radius;
    }
    gap[k]=Math.min(gap[k],r);
    if(k===anchored)dist=Math.min(dist,p.distanceTo(target));
  }
  return {t:e.time,grip,reach,bend:arm.bend,span:arm.ik.span,gap,dist};
}
if(process.argv.includes('--table')){
  for(const t of [7.58,10.4,15.49,18,21.56,28.6,30.3,35.8,42,59,64,69,69.6,76,82,87.5,88.2,88.88,93.2,128,135.8,137.5,160,mode.tH+.32]){
    const {e,right,left}=evaFrame(t);
    const fmt=v=>v.map(x=>Math.round(x*1000).toString().padStart(4,' ')).join(' ');
    const r=metrics(right,e);
    console.log(t.toFixed(2),e.action.padEnd(8),String(r.grip??'flash').padEnd(6),'bend',Math.round(r.bend),Math.round(left.bend),'(mm)',fmt([r.span]),'target',fmt(right.ik.target.toArray()),'gap',fmt(r.gap),'d',fmt([r.dist]));
  }
}
