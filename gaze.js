import {Euler, Matrix3, Matrix4, Quaternion} from 'three';

const deg=Math.PI/180;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));

// The shader's columns are right, up and FORWARD. The suit camera looks
// along -Z, so conjugate the local camera rotation by a Z reflection.
// Never accumulate onto the previous frame, even while the clock is paused.
export function steer(basis,observer,look){
  const yaw=Number.isFinite(look?.yaw)?look.yaw:0;
  const pitch=Number.isFinite(look?.pitch)?look.pitch:0;
  if(!yaw&&!pitch)return basis;
  const turn=new Quaternion();
  if(observer){
    const o=observer;
    // Stop relative to the neck, including the actor's own movement. A
    // single delta drives the ray frame, arm camera and incident lighting.
    const y=clamp(o.yaw+yaw,-60*deg,60*deg);
    const p=clamp(o.pitch+pitch,-38*deg,32*deg);
    const head=(y,p)=>new Quaternion().setFromEuler(new Euler(p,-y,-o.bank,'YXZ'));
    turn.copy(head(o.yaw,o.pitch)).invert().multiply(head(y,p)).normalize();
    o.turn=turn;
    o.restBasis=basis;
    // The eyes slip slightly within the helmet as the head turns.
    o.dx+=.069*Math.sin(y-o.yaw);
    o.dy+=.081*Math.sin(p-o.pitch);
  } else {
    turn.setFromEuler(new Euler(clamp(pitch,-89*deg,89*deg),-yaw,0,'YXZ'));
  }
  const local=new Matrix3().setFromMatrix4(new Matrix4().makeRotationFromQuaternion(turn));
  for(const i of [2,5,6,7])local.elements[i]*=-1;
  return basis.clone().multiply(local);
}

// Between gestures a relaxed arm hangs beside the body. Interpolate the
// wrist target and grip BEFORE solving the arm, so the elbow follows suit.
const parked=[.296,-.779,.186,-14,124,13,.36,.45];
export function lowerArm(values,f){
  return values.map((v,i)=>v+f*(parked[i]-v));
}
