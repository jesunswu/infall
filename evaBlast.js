import {ShaderMaterial,InstancedBufferGeometry,InstancedBufferAttribute,Mesh,PlaneGeometry,
 AdditiveBlending,NormalBlending,Group} from 'three';
import {seeded} from './evaKit.js';
import {V} from './evaMotion.js';
import {plasma} from './evaPlasma.js';
import {failurePorts} from './evaFeed.js';

// A streak connects two points on a ballistic trajectory. Extrude across
// the projected velocity at each endpoint so close passes retain parallax.
const vertexShader=`
 uniform vec2 clocks;
 uniform float pixel;
 attribute vec3 start,velocity;
 attribute vec4 birth;
 varying vec2 st;
 varying float strength,heat;
 void main(){
   float t=mix(clocks.x,clocks.y,step(1.,birth.w))-birth.x;
   float u=t/birth.y;
   if(u<0.||u>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
   st=position.xy*2.;
   heat=fract(birth.w);
   vec3 p=(modelViewMatrix*vec4(start+velocity*t,1.)).xyz;
   vec3 w=mat3(modelViewMatrix)*velocity;
   vec2 axis=normalize(w.xy+w.z*p.xy/max(.025,-p.z)+vec2(.00001));
   strength=birth.z*(1.-u)*(1.-u)*smoothstep(.09,.32,-p.z);
   #if VAPOR
     float diameter=.038+t*(.59+1.44*heat);
     strength*=smoothstep(.004,.073,t);
     p.xy+=position.xy*diameter;
   #else
     float r=.0016+.0041*heat*heat;
     float width=max(r,-p.z*pixel*1.75);
     strength*=r/width;
     p-=w*min(t,.0027+.006*heat)*(.5-position.x);
     p.xy+=(axis*st.x+vec2(-axis.y,axis.x)*st.y)*width;
   #endif
   gl_Position=projectionMatrix*vec4(p,1.);
 }`;
const fragmentShader=`
 varying vec2 st;
 varying float strength,heat;
 void main(){
   #if VAPOR
     float q=dot(st,st);
     float a=.096*strength*max(0.,exp(-5.4*q)-.005);
     gl_FragColor=vec4(mix(vec3(.29,.48,.74),vec3(.95,.91,.81),heat),a);
   #else
     float x=st.x,y=st.y;
     float halo=exp(-4.*y*y-2.*x*x);
     float line=exp(-25.*y*y)*(1.-smoothstep(.7,1.,abs(x)));
     float hot=smoothstep(.08,.83,heat+.17*x);
     vec3 color=mix(vec3(6.7,1.05,.068),vec3(8.,5.4,2.6),hot);
     gl_FragColor=vec4(color*strength*(.68+.52*x)*(line+.16*halo),0.);
   #endif
 }`;

export function makeBlast(scene){
 const root=new Group();scene.add(root);root.visible=false;
 const flame=plasma(root),random=seeded(473838),clocks={value:[0,0]};
 function spray(dust){
  const data=[],path=[],life=[];
  // Each bank is relative to its own seal opening, even on manual flights.
  for(const [bank,time,total,energy] of [[0,0,270,1],[0,.19,84,.72],[0,.52,149,.85],
        [0,.67,54,.57],[0,1.48,76,.56],[1,0,314,1],[1,.071,108,.9]]){
   const {origin,axis}=failurePorts[bank];
   const x=V(0,1,0).cross(axis).normalize(),y=axis.clone().cross(x);
   for(let j=0;j<(dust?total*.41:total);j++){
    const angle=random()*Math.PI*2;
    const radial=x.clone().multiplyScalar(Math.cos(angle)).addScaledVector(y,Math.sin(angle));
    const velocity=axis.clone().addScaledVector(radial,(dust?.56:1.34)*random()**1.35);
    const speed=(dust?2.6:3.7)*(.44+random()*2.27)*energy;
    const duration=(dust?.57:.29)*(.57+random()*1.32);
    const initial=origin.clone().addScaledVector(radial,Math.sqrt(random())*.044);
    data.push(...initial.toArray());
    path.push(...velocity.setLength(speed).toArray());
    life.push(time+.005+random()**2*(dust?.16:.118),duration,(.16+.84*random())*energy,bank+random());
   }
  }
  const quad=new PlaneGeometry(1,1),geo=new InstancedBufferGeometry();
  geo.setAttribute('position',quad.attributes.position);
  geo.setIndex(quad.index);
  geo.setAttribute('start',new InstancedBufferAttribute(new Float32Array(data),3));
  geo.setAttribute('velocity',new InstancedBufferAttribute(new Float32Array(path),3));
  geo.setAttribute('birth',new InstancedBufferAttribute(new Float32Array(life),4));
  geo.instanceCount=life.length/4;
  const mat=new ShaderMaterial({transparent:true,depthTest:true,depthWrite:false,toneMapped:false,
    premultipliedAlpha:!dust,blending:dust?NormalBlending:AdditiveBlending,uniforms:{clocks,pixel:{value:0}},
    defines:{VAPOR:dust?1:0},vertexShader,fragmentShader});
  const obj=new Mesh(geo,mat);obj.frustumCulled=false;obj.layers.set(1);
  obj.onBeforeRender=(renderer,scene,camera)=>{
    const h=renderer.getRenderTarget()?.height??renderer.domElement.height;
    mat.uniforms.pixel.value=2/(h*camera.projectionMatrix.elements[5]);
  };
  root.add(obj);
 }
 spray(true);spray(false);
 return s=>{
   const first=s.time-s.ignition,second=s.reliefAge;
   root.visible=!!(s.blast&&s.complete&&((first>=-.29&&first<2.8)||(second>=-.12&&second<1.34)));
   if(!root.visible)return;
   clocks.value[0]=first;clocks.value[1]=second;
   flame(first,second);
   root.position.copy(s.root);root.quaternion.copy(s.hull);
 };
}
