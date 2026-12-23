import {shipHull,gangway} from './evaHull.js';
import {depthCurve} from './evaSurface.js';
import {Kit,group,lit,seeded,lettering,tagPanel} from './evaKit.js';
import {V,Q,aim,rad,clamp,ramp,windowAt} from './evaMotion.js';
import {Sprite,SpriteMaterial,ShaderMaterial,CustomBlending,OneFactor,ZeroFactor,PlaneGeometry,Mesh,Vector2,Vector3,DoubleSide,Color} from 'three';
const PI=Math.PI,rz=a=>aim(0,0,a),X=V(1,0,0),Z=V(0,0,1);
const circ=(R,a,z)=>[Math.sin(a)*R,Math.cos(a)*R,z];
// The primary vehicle is built in mechanical coordinates. +X is the
// acceleration direction, Z the spine. The transverse jets act in pairs.
export function vessel(ship,scene,surf){
 const {mat,make}=surf,nav=make(),cabin=make(),engine=make();
 const vehicle=shipHull(ship,surf,nav,cabin,engine);
 gangway(ship,surf);
 const light=make(),bulb=new Kit(),beacon=new Kit();
 // Recessed external optical return array, sealed into the port-side jamb.
 // Its source sits outboard of the liner, never inside the open doorway.
 const q=aim(0,180);
 beacon.panel([6.287,.462,1.52],[.554,.784,.268],'ti',.106,.031,q);
 beacon.panel([6.287,.462,1.379],[.472,.656,.078],'blackMetal',.097,.021,q);
 for(let y of [-1,0,1])for(let x of [-1,1]){
    const m=6.287+.112*x,k=.462+.193*y;
    beacon.disc(m,k,1.342,.091,.066,'satin',24);
    beacon.disc(m,k,1.31,.081,.017,'shade',24);
    bulb.disc(m,k,1.297,.065,.012,lit(7.16,6.71,6.51),24);
 }
 beacon.mesh(ship,mat);bulb.mesh(ship,light);
 // Subpixel sources use a flux-normalised point spread function at the
 // ray boundary-value solutions. No geometric size is assigned to a star.
 const signals=Array.from({length:4},()=>{
  const m=new ShaderMaterial({transparent:true,depthTest:true,depthWrite:false,blending:CustomBlending,blendSrc:OneFactor,blendDst:OneFactor,blendSrcAlpha:ZeroFactor,blendDstAlpha:OneFactor,
   uniforms:{distant:surf.common.distant,rgb:{value:V()},spread:{value:0},location:{value:V()}},
   vertexShader:`${depthCurve}\nuniform float spread;uniform vec3 location; varying vec2 v;
   void main(){v=position.xy;vec3 p=(viewMatrix*vec4(location,1.)).xyz;p.xy+=position.xy*spread;
    gl_Position=projectionMatrix*vec4(p,1.);splitDepth(gl_Position);}`,
   fragmentShader:`uniform vec3 rgb;varying vec2 v;void main(){float d=dot(v,v);
    float f=exp(-983.*d)+.182*exp(-211.*d)+.009*exp(-21.*d)+.013*exp(-3211.*v.y*v.y-38.*v.x*v.x);
    gl_FragColor=vec4(rgb*f*(1.-smoothstep(.16,.25,d)),0.);}`});
  const p=new Mesh(new PlaneGeometry(1,1),m);p.frustumCulled=false;scene.add(p);return p;
 });
 return (s,shot,cam,w,h)=>{
   const {ship:v,d}=s,t=v.emitTime??s.time,dist=s.distance;
   ship.visible=dist<420000&&(v.status!=='unresolved');vehicle(dist,t,s);
   const ignite=windowAt(-13,-12.11,-10,-7.8,d);
   const fire=windowAt(3,8.69,39,43.06,t-s.sep);
   const awake=(.14+.78*s.power)*(1-.73*ramp(-12,-6,d));
   cabin.uniforms.power.value=awake;engine.uniforms.power.value=.00053+(.69*ignite+fire)*.416;
   nav.uniforms.power.value=.19+.34*Math.exp(-81*Math.pow(Math.sin(t*1.87),2));
   light.uniforms.power.value=.068+12*s.reply;
   const location=s.world(V(6.287,.462,1.293));
   const rays=[v,...(v.images??[])];
   for(let i=0;i<signals.length;i++){
    const p=signals[i],u=p.material.uniforms,r=rays[i];
    p.visible=!!r&&d>1.55&&dist>10;if(!p.visible)continue;
    const n=i===0?location.clone().normalize():V().fromArray(r.direction);
    const range=Math.max(10,i===0?location.length():r.distance);
    const size=clamp(range,9,520000),visible=r.transmission??1,g=clamp(r.g??1,.04,4);
    const flash=i===0?s.reply:s.events.reduce((a,e)=>{
     if(e.action!=='reply')return a;
     const u=r.emitTime-e.emission;
     return Math.max(a,clamp(Math.min(u/.035,(.42-u)/.065)));
    },0);
    const apparent=(.24+flash*6.42)*Math.min(31.,Math.pow(3550/range,2));
    const beam=apparent*visible*g**3*ramp(10,36,range);
    u.location.value.copy(n).multiplyScalar(size*.999);
    u.spread.value=size*(.06+flash*.05);
    u.rgb.value.set(beam*.87,beam*.95,beam);
   }
 };
}
