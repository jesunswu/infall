import {ShaderMaterial,BufferGeometry,Float32BufferAttribute,Points,AdditiveBlending,NormalBlending,Group} from 'three';
import {seeded} from './evaKit.js';
import {V} from './evaMotion.js';
import {plasma} from './evaPlasma.js';

// Short bursts of incandescent fragments and expanding propellant. The
// emitter travels with the damaged plumbing; particles travel in local
// 3-space with finite velocity and do not orbit the suit after release.
export function makeBlast(scene){
 const root=new Group();scene.add(root);root.visible=false;
 const flame=plasma(root);
 const random=seeded(473838),clock={value:-1};
 function spray(dust){
  const data=[],path=[],life=[];
  for(const [time,total,energy] of [[0,272,1],[.18,106,.72],[.52,114,.85],[.738,32,.57],[1.48,49,.53],[5.02,183,.9]]){
   for(let j=0;j<(dust?total*.45:total);j++){
    const u=random()**2,v=6.2831853*random(),radius=random()**.62,late=time>4;
    const speed=(dust?1.5:3.8)*(.45+random()*2.6)*energy;
    const duration=(dust?.46:.275)*(.57+random()*1.53);
    const y=Math.sin(v)*radius, z=Math.cos(v)*radius;
    const p=late?[.246,-.26,.343]:[.763,.122,-.49];
    data.push(p[0]+(random()-.5)*.046,p[1]+(random()-.5)*.089,p[2]+(random()-.5)*.041);
    path.push(-speed*(.2+1.17*random()),speed*(y*.83+(late?.25:.08)),speed*(.27+z*.52));
    life.push(time+u*(dust?.17:.13),duration,(.15+.85*random())*energy,random());
   }
  }
  const geo=new BufferGeometry();
  geo.setAttribute('position',new Float32BufferAttribute(data,3));
  geo.setAttribute('speed',new Float32BufferAttribute(path,3));
  geo.setAttribute('birth',new Float32BufferAttribute(life,4));
  const mat=new ShaderMaterial({transparent:true,depthTest:true,depthWrite:false,toneMapped:false,
    premultipliedAlpha:!dust,blending:dust?NormalBlending:AdditiveBlending,uniforms:{clock},defines:{VAPOR:dust?1:0},
    vertexShader:`
      uniform float viewportHeight;attribute vec3 speed;attribute vec4 birth;uniform float clock;
      varying float strength;varying float heat;varying vec2 trail;
      void main(){
        float age=clock-birth.x;float u=age/birth.y;
        if(u<0.||u>=1.){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;}
        vec4 p=modelViewMatrix*vec4(position+speed*age,1.);
        gl_Position=projectionMatrix*p;
        heat=birth.w;
        vec3 w=mat3(modelViewMatrix)*speed;
        trail=normalize(w.xy-w.z*p.xy/min(-.02,p.z)+vec2(.00001));
        strength=birth.z*(1.-u)*(1.-u);
        float scale=projectionMatrix[1][1]/max(.26,-p.z);
        #if VAPOR
         gl_PointSize=clamp((.072+.33*u)*scale*float(viewportHeight),2.,220.);
         strength*=smoothstep(0.,.026,age);
        #else
         gl_PointSize=clamp((.004+.024*heat)*scale*float(viewportHeight),2.,59.);
        #endif
      }`,
    fragmentShader:`
      varying float strength;varying float heat;varying vec2 trail;
      void main(){
        vec2 q=gl_PointCoord-.5;q.y=-q.y;
        #if VAPOR
          float a=exp(-20.*dot(q,q))*.136*strength;
          gl_FragColor=vec4(mix(vec3(.64,.82,1.08),vec3(1.43,.84,.47),heat),a);
        #else
          float a=dot(q,trail),b=dot(q,vec2(-trail.y,trail.x));
          float w=exp(-15.*a*a-633.*b*b);
          gl_FragColor=vec4(mix(vec3(5.3,1.5,.24),vec3(6.1,4.9,2.7),heat)*strength*w,0.);
        #endif
      }`});
  mat.uniforms.viewportHeight={value:720};
  const obj=new Points(geo,mat);obj.frustumCulled=false;obj.layers.set(1);
  obj.onBeforeRender=renderer=>{const r=renderer.getRenderTarget();mat.uniforms.viewportHeight.value=r?.height??renderer.domElement.height};
  root.add(obj);
 }
 spray(true);spray(false);
 return s=>{
   clock.value=s.time-s.ignition;
   root.visible=!!s.blast&&clock.value>=0&&clock.value<5.7;
   if(root.visible){flame(s);root.position.copy(s.root);root.quaternion.copy(s.hull)}
 };
}
