import {Vector3} from 'three';
import {lighting} from './irradiance.js';
// 4096 solid-angle probes per lighting key from an independent Hamiltonian
// solver. Interpolate only diffuse suit lighting, never the camera image.
export function illumination(t,q,exposure){
 let l=0,r=lighting.length-1;
 while(r-l>1){const k=(l+r)>>>1;if(lighting[k][0]<=t)l=k;else r=k}
 const a=lighting[l],b=lighting[r],f=(t-a[0])/(b[0]-a[0]),eye=q.clone().invert();
 const lerp=i=>a[i]+f*(b[i]-a[i]);
 const axis=i=>new Vector3(lerp(i),lerp(i+1),lerp(i+2)).normalize().applyQuaternion(eye);
 const hot=axis(1),ice=axis(4);
 return {hot,ice,bounce:hot.clone().add(ice).negate().normalize(),flux:(.13+1.4*Math.pow(lerp(7),.36))*Math.sqrt(.63/exposure),
 blueShift:Math.max(0,Math.min(.83,(lerp(8)-1.)*.34))};
}
