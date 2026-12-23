import {AdditiveBlending,Mesh,ShaderMaterial,CylinderGeometry,Data3DTexture,RedFormat,LinearFilter,RepeatWrapping} from 'three';
import {V,ramp} from './evaMotion.js';
import {seeded} from './evaKit.js';
import {failurePorts} from './evaFeed.js';

// The frustum is a depth-tested integration bound, not the luminous surface.
// Local z is the distance from the face of the pressure seal, in metres.
const bounds=`const float slope=.154, aperture=.067;`;
const vertexShader=`
 ${bounds}
 uniform float reach;
 varying vec3 entry,eye;
 void main(){
   entry=vec3(position.xy*(aperture+slope*position.z*reach),position.z*reach);
   eye=transpose(mat3(modelViewMatrix))*(-modelViewMatrix[3].xyz);
   gl_Position=projectionMatrix*modelViewMatrix*vec4(entry,1.);
 }`;
const fragmentShader=`
 ${bounds}
 uniform highp sampler3D field;
 uniform float age,reach,warm,second;
 varying vec3 entry,eye;
 float N(vec3 p){return textureLod(field,p,0.).r;}
 void main(){
    // Stop at the far wall or the mouth. Solving for the far root
    // keeps grazing rays from stepping over the narrow hot filaments.
    vec3 d=normalize(entry-eye);
    float k=slope*d.z, r=aperture+slope*entry.z;
    float a=dot(d.xy,d.xy)-k*k, b=dot(d.xy,entry.xy)-r*k;
    float span=entry.z/max(.00001,-d.z);
    if(a>.00001){
      float c=min(0.,dot(entry.xy,entry.xy)-r*r);
      span=min(span,(sqrt(max(0.,b*b-a*c))-b)/a);
    }
    // A nonuniform quadrature puts more samples near the fracture.
    vec3 farPoint=entry+d*span, light=vec3(0.);
    float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    for(int j=0;j<22;j++){
      float u=(float(j)+.29+.42*jitter)/22.;
      vec3 p=farPoint-d*(span*u*(.38+.62*u));
      float z=max(p.z,0.), dz=span*(.38+1.24*u)/22.;
      // Transit of the visible ejecta front, then rapid blowdown.
      float emission=age-z/mix(13.,18.,second);
      vec4 dt=emission-vec4(0.,.19,.52,1.48);
      vec4 pulses=smoothstep(vec4(0.),vec4(.017),dt)
             *exp(-max(dt,vec4(0.))*vec4(mix(6.9,3.7,second),9.,6.6,9.6));
      float power=mix(dot(pulses,vec4(1.,.37,.87,.48)),
         1.27*pulses.x*(1.-smoothstep(.135,.268,emission)),second);
      float pilot=smoothstep(0.,.07,emission)*exp(-max(0.,emission)*1.21)*(1.-second);
      if(power+pilot<.0004&&warm<.001)continue;
      float w=.038+.091*z;
      vec2 uv=p.xy/w;
      float radius=length(uv);
      if(radius>1.65)continue;
      // Radial expansion stretches the eddies into long strands. A second
      // scale of advected noise roughens the shear layer at their edges.
      float flow=z*4.2-age*12.8;
      vec3 st=vec3(uv*3.65,flow)+vec3(7.3,1.2,11.)*second;
      float n=N(st/48.);
      float h=N((st*vec3(2.7,2.7,2.06)+n*1.4)/48.);
      float f=N((st*vec3(6.8,6.8,4.2)+h*1.6)/48.);
      float mixNoise=(n-.5)+.58*(h-.5)+.34*(f-.5);
      float shell=radius-.47*mixNoise;
      float filaments=smoothstep(.03,.48,mixNoise);
      float envelope=(1.-smoothstep(.56,1.,z/reach))*(1.-smoothstep(1.22,1.63,radius));
      float fuel=power*envelope*exp(-2.58*z);
      float core=(1.-smoothstep(.16,.71,shell))*(.46+1.65*filaments);
      float mantle=exp(-16.*(shell-.79)*(shell-.79))*filaments;
      float hot=exp(-4.2*z)*core;
      vec3 radiant=vec3(1.,.235,.025)*(core+2.68*mantle);
      radiant+=vec3(.86,1.46,1.95)*hot;
      radiant+=vec3(.15,.39,.91)*exp(-30.*(shell-1.19)*(shell-1.19))*filaments;
      light+=dz*33.*fuel*radiant;
      // Thin, cold gas persists after the initial flash. Heat in the
      // scored disc builds before the petals move and cools at the rim.
      light+=dz*pilot*envelope*exp(-4.*z)*vec3(.34,.76,1.48)*(core+2.*mantle);
      light+=dz*warm*exp(-z*117.)*vec3(66.,7.7,.74)
             *(.32+filaments)*(1.-smoothstep(.8,1.44,radius));
    }
    gl_FragColor=vec4(light,0.);
 }`;

export function plasma(group){
 const size=48,rand=seeded(38281);
 const field=new Data3DTexture(Uint8Array.from({length:size**3},()=>256*rand()),size,size,size);
 field.wrapR=field.wrapS=field.wrapT=RepeatWrapping;
 field.magFilter=field.minFilter=LinearFilter;
 field.format=RedFormat;field.needsUpdate=true;
 const bound=new CylinderGeometry(1,1,1,40).rotateX(Math.PI/2).translate(0,0,.5);
 const jets=failurePorts.map(({origin,axis},i)=>{
   const uniforms={field:{value:field},age:{value:0},second:{value:i},reach:{value:0},warm:{value:0}};
   const mat=new ShaderMaterial({transparent:true,premultipliedAlpha:true,blending:AdditiveBlending,
     depthTest:true,depthWrite:false,toneMapped:false,uniforms,vertexShader,fragmentShader});
   const mesh=new Mesh(bound,mat);
   mesh.position.copy(origin);
   mesh.quaternion.setFromUnitVectors(V(0,0,1),axis);
   mesh.layers.set(1);mesh.frustumCulled=false;
   group.add(mesh);
   return age=>{
     const pre=i?.12:.29;
     mesh.visible=age>=-pre&&age<(i?.33:2.3);
     if(!mesh.visible)return;
     uniforms.age.value=age;
     uniforms.warm.value=ramp(-pre,0,age)*ramp(.33,.02,age);
     const open=ramp(0,.045,age);
     const length=i?.853:1.127-.55*ramp(1.62,2.3,age);
     uniforms.reach.value=.035+(length-.035)*open;
   };
 });
 return (first,second)=>{jets[0](first);jets[1](second)};
}
