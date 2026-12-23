import {AdditiveBlending,Mesh,ShaderMaterial,SphereGeometry,Data3DTexture,RedFormat,LinearFilter,RepeatWrapping} from 'three';
import {V} from './evaMotion.js';
import {seeded} from './evaKit.js';

// Ray integrate short optically thin jets of hot gas at the broken feeds.
// The ellipsoid is only a bounding volume. Sample in 3D, including when
// the player turns their head. The source dies as the manifold empties.
export function plasma(group){
 const n=48,rand=seeded(38281);
 const noise=new Data3DTexture(Uint8Array.from({length:n*n*n},()=>256*rand()),n,n,n);
 noise.wrapR=noise.wrapS=noise.wrapT=RepeatWrapping;
 noise.magFilter=noise.minFilter=LinearFilter;
 noise.format=RedFormat;noise.needsUpdate=true;
 const g=new SphereGeometry(1,30,22);
 const make=(t,p,v,a,life)=>{
  const mat=new ShaderMaterial({transparent:true,premultipliedAlpha:true,blending:AdditiveBlending,depthTest:true,depthWrite:false,toneMapped:false,
   uniforms:{field:{value:noise},phase:{value:0},power:{value:a}},
   vertexShader:`
    varying vec3 nearPoint,eye;
    void main(){
     eye=inverse(mat3(modelViewMatrix))*(-modelViewMatrix[3].xyz);
     nearPoint=position;
     gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
   fragmentShader:`
    uniform highp sampler3D field;
    uniform float phase,power;
    varying vec3 nearPoint,eye;
    float N(vec3 x){return texture(field,x).r;}
    void main(){
     vec3 d=normalize(nearPoint-eye);
     float span=-dot(d,nearPoint)*2.;
     float stepLen=span/14.;
     vec3 ray=nearPoint+d*.5*stepLen;
     float flux=0.;
     for(int j=0;j<14;j++){
       float x=ray.x;
       vec3 p=ray*vec3(.119,.061,.061)-vec3(.32,.042,.07)*phase;
       float f=N(p)+.53*N(p*2.3)+.24*N(p*5.2);
       float width=.19+.24*(x+.9);
       float jet=dot(ray.yz,ray.yz)/(width*width);
       float col=smoothstep(.0,.39,1.-dot(ray,ray))*max(.0,f-.38-.32*jet);
       flux+=col*col*stepLen*(1.-.58*x);
       ray+=d*stepLen;
     }
     float k=power*flux*exp(-4.6*phase)*smoothstep(0.,.021,phase);
     gl_FragColor=vec4(vec3(1.,.265,.044)*k+vec3(.25,.71,1.2)*k*smoothstep(.66,6.,k),0.);
    }`});
  const node=new Mesh(g,mat);
  node.layers.set(1);node.frustumCulled=false;
  node.quaternion.setFromUnitVectors(V(1,0,0),v);
  group.add(node);
  return now=>{
   const u=(now-t)/life;
   node.visible=u>=0&&u<1;
   if(!node.visible)return;
   const r=(.09+.55*(1-Math.exp(-u*5.3))+.17*u)*Math.sqrt(a);
   const w=r*(.31+.24*u);
   node.scale.set(r,w,w);
   node.position.copy(p).addScaledVector(v,r*(.68+.64*u*u));
   mat.uniforms.phase.value=u;
   mat.uniforms.power.value=a*45*(1-u);
  };
 };
 const p=V(.763,.122,-.444),q=V(.246,-.26,.371);
 const jobs=[make(0,p,V(-1,.23,.33).normalize(),1,.48),
   make(.037,p,V(-.77,-.58,.26).normalize(),.68,.46),
   make(.179,p,V(-.76,.71,.45).normalize(),.55,.29),
   make(.51,p,V(-.96,.14,.16).normalize(),.73,.51),
   make(5.02,q,V(-.97,.12,.05).normalize(),.68,.39),
   make(5.078,q,V(.53,.88,.06).normalize(),.39,.27)];
 return s=>{for(const update of jobs)update(s.time-s.ignition)};
}
