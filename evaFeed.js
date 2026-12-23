import {Vector3,Quaternion,Euler} from 'three';

// Deck attitude in the transported axes. Use the very same orientation
// to transform the relief-port impulse into the orbital initial condition.
export function rotation(d){
  function ramp(a,b){
    const u=Math.max(0,Math.min(1,(d-a)/(b-a)));
    return u*u*(3-2*u);
  }
  const yaw=33*(1-ramp(2,28))+19*ramp(-13,-2)+8*ramp(-5,4)+16*ramp(1,16)-18*ramp(18,49);
  const rad=Math.PI/180;
  return new Quaternion().setFromEuler(new Euler(3*ramp(-10,1)*rad,-yaw*rad,(-10*ramp(-11,5)+12*ramp(9,46))*rad,'YXZ'));
}

// Ship-local lip centres and normals. The fixed supply is upstream of
// the radiator quick disconnect. The lower relief line shares its plenum.
const port = (p,d)=>Object.freeze({
  origin:new Vector3(...p),axis:new Vector3(...d).normalize()
});
export const failurePorts=[
  port([.763,.122,-.434],[-.64,-.242,1]),
  port([.272,-.021,-.107],[-.353690755,-.158420692,.921849084])
];

// Effective captured momentum in N s, calibrated to the v3 reference
// flight. The arm takes part of the load until the hold tears out.
export const reliefImpulse=1109.0710933;
export const stroke=.125;
export function releaseVelocity(grab,mass){
  const momentum=failurePorts[1].axis.clone().multiplyScalar(reliefImpulse).applyQuaternion(rotation(0));
  if(grab)momentum.add(new Vector3(347.6,63.2,-63.2));
  return momentum.toArray().map(p=>Number((p/mass).toFixed(7)));
}

// Normalized discharge rate 12 u (1-u)^2 integrated once and twice.
export const discharge=u=>u*u*(6-8*u+3*u*u);
export const travel=u=>u*u*u*(2-2*u+.6*u*u);

// Fracture sends the two adjacent segments outboard, away from the
// pressure header. Keep their original speed in the transported frame.
const breakFrame=rotation(0);
export const outboardKicks=[null,...[[0,.24,2.42],[0,1.332,1.81]].map(
  v=>new Vector3(...v).applyQuaternion(breakFrame).toArray())];
