import * as T from 'three';
import {createSuit} from './suit.js';
import {kerrObserver} from './kerrBody.js';
import {resolve} from './modes.js';
export const mode=resolve({modeId:'kerr-10rs-astro'});
export const V=(x,y,z)=>new T.Vector3(x,y,z);
export const rig=createSuit(null);
let scene,eye;
const capture={render(s,c){scene=s;eye=c;scene.updateMatrixWorld();},setRenderTarget(){},clear(){}};
export function frame(tau,direction,tiling){
  const t=tau+mode.tH+mode.offset;
  const observer=kerrObserver(t,tau),qBody=new T.Quaternion();
  const qHead=direction??new T.Quaternion().setFromEuler(new T.Euler(observer.pitch,-observer.yaw,-observer.bank,'YXZ'));
  const shot={...mode,proper:true,tau,t,observer,qBody,qHead,vf:Math.tan(Math.PI/6),tile:tiling};
  rig.draw(capture,shot,tiling?960:1920,tiling?540:1080,0,0);
  const arm=i=>{
    const root=scene.children[i], {ik}=root.userData;
    const [hand,sleeve]=root.children;
    const u=hand.material.uniforms,s=sleeve.children[0].material.uniforms;
    const pads=u.pads.value.map(p=>p.clone().applyMatrix4(hand.matrixWorld));
    return {root,hand,sleeve,pads,u,s,ik};
  };
  return {shot,left:arm(0),right:arm(1),eye,scene};
}
const smooth=(a,b,t)=>{let x=Math.min(1,Math.max(0,(t-a)/(b-a)));return x*x*(3-2*x)};
// CPU mirror of the production skin and the pressure half-space, including
// inverse signs for the mirrored right hand via the world matrix.
export function skin(arm,capOnly=false){
  const {hand,u}=arm,{position,rig,normal}=hand.geometry.attributes;
  const p=V(),n=V(),a=V(),b=V(),tangent=V();
  const bones=u.bones.value;
  const result=[], plane=V().copy(u.touchPlane.value), pressure=u.pressure.value;
  for(let j=0;j<position.count;j++){
    const id=rig.getX(j),next=rig.getY(j),f=rig.getZ(j),w=rig.getW(j);
    const k=Math.trunc((id+2)/3);
    if(capOnly&&(k!==1||position.getY(j)<.159))continue;
    p.fromBufferAttribute(position,j);
    a.copy(p).applyMatrix4(bones[id]);
    b.copy(p).applyMatrix4(bones[next]);
    p.lerp(a.lerp(b,f),w);
    let q=0;
    if(k){
      const flex=u.flex.value[k-1];
      q=(position.getY(j)-flex.x)/flex.y;
      n.fromBufferAttribute(normal,j);
      a.copy(n).transformDirection(bones[id]);
      b.copy(n).transformDirection(bones[next]);
      n.lerp(a.lerp(b,f),w).normalize();
      const d=q-(k===5?.49:.447),groove=Math.exp(-d*d*810);
      let inside=0;
      if(k<5&&Math.abs(d)<.22){
        const depth=Math.max(0,[0,.002,.001,-.003][k-1]-position.getZ(j));
        inside=smooth(.003,.014,depth);
        const r=3*k-2;
        tangent.setFromMatrixColumn(bones[r],1).add(a.setFromMatrixColumn(bones[r+1],1)).normalize();
        const ease=smooth(-.104,.104,d)-smooth(-.218,.218,d);
        p.addScaledVector(tangent,2*Math.sin(.5*flex.w)*depth*ease*smooth(.35,.83,flex.w));
      }
      const x=position.getX(j);
      const pleat=groove*Math.sin(113*d+x*79)*Math.min(flex.w,1)*(1-.68*inside);
      const bend=(1-smooth(.08,.21,Math.abs(q-.028)))*Math.min(flex.z,1);
      const tension=Math.sin(137*q+x*141)*bend;
      p.addScaledVector(n,(.00057*pleat+.00029*tension)*w);
      if(pressure&&k===1&&q>.65){
        const delta=a.copy(p).sub(u.touchCentre.value);
        const edge=1-smooth(.019,.029,delta.length());
        p.addScaledVector(plane,Math.max(0,-delta.dot(plane))*edge);
      }
    }
    result.push({j,k,q,p:p.clone().applyMatrix4(hand.matrixWorld)});
  }
  return result;
}
