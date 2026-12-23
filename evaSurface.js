import {ShaderMaterial,Matrix3,Vector2,Vector3,Vector4,Matrix4,DoubleSide} from 'three';
import {environment,photometry} from './evaSurfaceLight.js';
import {shadows} from './evaSurfaceShadows.js';
// HDR area lighting in the same floating origin as the gloves. The two incident
// directions are angular moments of the time-dependent disc, not sky sprites.
// Preserve the common 25 mm camera near plane for all body contacts.
// Beyond the working distance, reserve half the remaining depth range
// for a second perspective interval around the distant spacecraft. Both
// curves share the splice point, K. x, y, w and hence light paths stay fixed.
export const depthCurve=`
uniform float distant;
void splitDepth(inout vec4 clip){
 if(distant<=300.||clip.w<=2.6)return;
 float K=max(6.,.62*(distant-270.));
 float q=clip.w<=K ? .55*2.6+.45*clip.w : .55*2.6+.45*K;
 float z=clip.w-(.05/2.6)*q;
 clip.z=mix(clip.z,z,smoothstep(300.,620.,distant));
}
`;
const vertexShader=`
${depthCurve}
attribute vec4 finish;
varying vec4 substance;
varying vec3 W,N,P,eye,localN;
varying vec2 st;
uniform mat4 shadowVP,hullVP;
varying vec3 shadowPos,hullPos;
void main(){
 substance=finish;P=position;st=uv;localN=normal;
 W=(modelMatrix*vec4(position,1.)).xyz;
 N=normalize(mat3(modelMatrix)*normal);
 eye=(viewMatrix*vec4(W,1.)).xyz;
 hullPos=(hullVP*vec4(W,1.)).xyz*.5+.5;
 shadowPos=(shadowVP*vec4(W,1.)).xyz*.5+.5;
 gl_Position=projectionMatrix*vec4(eye,1.);splitDepth(gl_Position);
}`;
const fragmentShader=`
precision highp float;
varying vec3 W,N,P,eye,localN;
varying vec4 substance;
varying vec3 shadowPos,hullPos;
varying vec2 st;
uniform sampler2D plating;
uniform float power;
uniform vec3 direction;

#ifdef STAMPED
uniform sampler2D pigment;
#endif
${environment}
${shadows}
${photometry}
float hexCell(vec2 u){
 vec2 scale=vec2(1.,1.7320508);
 vec2 a=mod(u,scale)-.5*scale,b=mod(u+.5*scale,scale)-.5*scale;
 vec2 d=abs(dot(a,a)<dot(b,b)?a:b);
 return max(d.x,dot(d,vec2(.5,.866025)));
}
float grid(float p,float width){
 float fw=max(.0001,fwidth(p));
 return (1.-smoothstep(max(.0,width-fw*.46),width+fw*.46,abs(fract(p+.5)-.5)))*(1.-smoothstep(.2,.76,fw));
}
void main(){
 vec3 base=substance.rgb,n=normalize(N)*(gl_FrontFacing?1.:-1.);
 float mat=substance.a,d2=dot(W,W);
 vec3 emission=vec3(0.);
 float unlit=1.;
 if(abs(mat-5.)<.4){
   emission=base*power;
   unlit=1.-smoothstep(.0,.062,power);
   if(unlit<=0.){gl_FragColor=vec4(emission*lighting.y,1.);return;}
   // An extinguished cell still has a glass front.
   base=vec3(.011,.019,.032);
   mat=6.;
 }
 #ifdef STAMPED
 vec4 film=texture2D(pigment,st);
 if(film.a<.15)discard;
 base=mix(base,film.rgb,smoothstep(.14,.91,film.a));
 #ifdef REPEATER
 emission=film.rgb*(1.84*smoothstep(6.6,7.36,lighting.w));
 base=vec3(.007,.012,.014);
 #endif
 #endif
 vec3 V=normalize(-W);
 float foil=float(abs(mat-2.)<.4),steel=float(abs(mat-8.)<.4);
 float metal=float(mat>.45&&mat<2.5)+steel,windowGlass=float(abs(mat-6.)<.4);
 float closeUp=1.-smoothstep(2.,52.,d2);
 // Tangent along the machined circumference, or the long edge of a
 // pressed sheet. Resolve polar singularities with a stable second axis.
 vec3 dx=dFdx(W),dy=dFdy(W);
 vec3 tangent=dx*dFdy(st.y)-dy*dFdx(st.y);
 tangent*=sign(dFdx(st.x)*dFdy(st.y)-dFdy(st.x)*dFdx(st.y));
 tangent-=n*dot(n,tangent);
 if(dot(tangent,tangent)<1.e-20)tangent=cross(n,abs(n.z)<.9?vec3(0.,0.,1.):vec3(0.,1.,0.));
 tangent=normalize(tangent);
 vec3 bitan=cross(n,tangent);
 vec3 an=abs(localN);
 vec2 coord=an.z>.61?P.xy:an.x>an.y?P.zy:P.xz;
 vec4 grain=texture2D(plating,coord*2.1);
 vec4 fine=texture2D(plating,coord*vec2(3.8,53.)+.077);
 vec4 longGrain=texture2D(plating,coord*vec2(.73,23.4)+.18);
 float polish=(fine.y-.5)*.44+(longGrain.y-.5)*.56;
 float rough=mix(.245,.133,metal)-steel*.057+.057*foil;
 float specular=.037;
 float brush=.76*metal-.65*foil;
 vec2 micro=vec2(grain.x-.5,polish*2.04+grain.y-.5)*(.009+.022*metal+.009*closeUp);
 // The polish changes microfacet slope and roughness. All high-frequency
 // components are mip filtered before the BRDF is evaluated.
 base*=1.+closeUp*(.032*(grain.x-.5)+polish*(.032+.099*metal));
 rough+=polish*.117+.072*(grain.g-.45);
 if(mat<.4){
   // Shot-peened substrate under the ceramic topcoat. Long rolled
   // undulations are independent of the much finer bead size.
   vec3 pressed=texture2D(plating,coord*.239+vec2(.183,.029)).rgb-.5;
   micro+=.024*pressed.xy+.015*grain.zy-.0075;
   rough+=.082*pressed.z+.032*grain.b;
   float enamel=smoothstep(.15,.57,base.r);
   rough-=enamel*.043;
   specular+=enamel*.017;
 }
 if(foil>.5){
   // Two scales of pressed pleats in silver and gold thermal blankets.
   vec3 fold=texture2D(plating,coord*.123+.007*grain.zy).xyz-.5;
   vec3 ridge=texture2D(plating,coord*vec2(.48,.94)+.019*fold.yz).xyz-.5;
   micro+=.46*fold.xy+.34*ridge.yz+.119*sin(19.*fold.zx);
   rough+=.13*ridge.z+.04*fold.x;
 }
 if(abs(mat-3.)<.4){rough=.51;specular=.026;base*=.91+.1*fine.y;}
 if(abs(mat-4.)<.4||abs(mat-11.)<.4){
   // Aluminium heat pipes are pressed into the black ceramic fin sheets.
   float a=grid(st.x*26.,.032),b=grid(st.y*16.,.021),edge=grid(st.x*13.,.012);
   float rib=grid(st.x*260.,.076);
   float boxes=grid(st.x*4.,.004)+grid(st.y*4.,.005);
   float cell=fract(st.x*13.);
   float strip=smoothstep(.05,.93,cell)*(1.-smoothstep(.25,.8,fwidth(st.x*13.)));
   base*=vec3(.61,.79,1.023)*(.813+.397*a+.36*b+.16*rib+.121*strip);
   base+=vec3(.154,.197,.283)*(edge+.31*boxes);
   rough=.168+.092*max(a,b);
   brush=.563;
   specular=.086;
 }
 if(abs(mat-7.)<.4){
   vec2 u=coord*184.;
   float h=hexCell(u),ww=min(.31,.62*length(fwidth(u)));
   float v=smoothstep(.32-ww*.6,.431+ww*.58,h);
   base*=.177+v*1.57;
   n=normalize(n+vec3(0.,.11,.05)*sin(11.*h));
   rough=.387;
 }
 if(abs(mat-9.)<.4){
   vec2 u=vec2(coord.x+coord.y,coord.x-coord.y)*283.;
   base*=.94+.1*grid(u.x,.24)+.13*grid(u.y,.24);
   rough=.437;
 }
 if(abs(mat-10.)<.4){
   float f=grid(st.y*18.,.18);
   base*=.16+f*1.03;
   rough=.412;
 }
 if(abs(mat-12.)<.4){
   // Unfold the actual meridian of a large ceramic shield. Aperture
   // rebates, cord seals and their fasteners have finite physical width.
   vec2 u=vec2(st.x,(st.y-.4)*5.);
   vec2 e=min(u,1.-u);
   vec2 fw=fwidth(u);
   float edge=1.-smoothstep(.003,.027+fw.x*.24,e.x);
   float cut=grid((u.y+.018)*2.,.007);
   float bead=grid((u.y+.006)*2.,.0035);
   float socket=length(vec2((e.x-.063)*.47,abs(fract(u.y*4.+.5)-.5)*.25-.041));
   float bolt=1.-smoothstep(.004,.009+min(.01,fw.y),socket);
   float visible=1.-smoothstep(.013,.057,max(fw.x,fw.y));
   float bevel=smoothstep(.0,.057,e.x);
   float split=fract(2.*u.y+.5)-.5;
   float crease=streak(split+.023,.028,min(.2,fw.y));
   base*=.936-.51*edge-.36*cut+.174*bead-.43*bolt*visible;
   base*=.89+.11*bevel;
   float grey=smoothstep(.48-fw.y,.5+fw.y,u.y);
   base*=mix(vec3(1.),vec3(.821,.916,.986),grey*.66);
   // Slight spring-back across the width of a stamped shield. Adjacent
   // rolled sheets have different normals, even on a common pressure shell.
   float waviness=sin(6.283185*u.x)*sin(3.14159*u.y)*bevel;
   vec2 pressing=texture2D(plating,vec2(.39,.67)*u+vec2(.08,.37)).xy-.5;
   micro+=.024*pressing;
   micro.x-=.058*waviness;
   micro.y+=.022*sin(6.283185*u.y)*bevel;
   base*=.969+.034*pressing.y;
   rough=.18-.051*grey+.056*pressing.x;
   specular=.069;
   brush=.247;
   // Rolled sides and a shallow cord-seal relief in the tangent frame.
   micro.x+=.077*(1.-bevel)*sign(st.x-.5);
   micro.y+=.043*crease*sign(split+.023);
 }
 n=normalize(n+tangent*micro.x+bitan*micro.y);
 if(windowGlass>.5){
   rough=.053;specular=.112;
   vec2 pr=st-.5;
   float ar=length(pr);
   base*=.26+.75*ar;
   base+=vec3(.008,.033,.059)*smoothstep(.21,.57,ar);
 }
 // Specular antialiasing also accounts for the brushed normal variance.
 float width=length(fwidth(n));
 rough=clamp(sqrt(rough*rough+min(.034,.047*width*width)),.064,.57);
 tangent=normalize(tangent-dot(tangent,n)*n);
 vec3 alb=base*(1.-metal*(.752+.132*steel));
 vec3 f0=mix(vec3(specular),base*.842,metal);
 Finish skin=Finish(n,tangent,cross(n,tangent),V,alb,f0,clamp(dot(n,V),.001,1.),rough,brush);
 float local=filteredVisibility(depth,shadowPos,frustumData.y,frustumData.x,.124);
 float hull=filteredVisibility(hullDepth,hullPos,496.,402.,.093);
 vec3 projectedRay=normalize(mix(mix(fill.xyz,normalize(room.xyz-W),frustumData.z),normalize(work.xyz-W),frustumData.w));
 float shade=d2<4.1?occlusion(n,projectedRay):1.;
 vec3 hdr=emission+unlit*illuminate(skin,W,hull,local,shade,metal,windowGlass);
 gl_FragColor=vec4(clamp(hdr*lighting.y,vec3(0.),vec3(58.)),1.);
}`;
export function surfaces(field,depth){
 const common={shipAxes:{value:new Matrix3()},shipOrigin:{value:new Vector3()},jetDirection:{value:new Vector3()},celestialMirror:{value:null},busLeds:{value:new Vector2()},liveShadow:{value:false},
   hullVP:{value:new Matrix4()},hullDepth:{value:depth},blastVP:{value:new Matrix4()},blastDepth:{value:depth},
   distant:{value:0},plating:{value:field},depth:{value:depth},shadowVP:{value:new Matrix4()},direction:{value:new Vector3()}};
 for(const k of ['sun','cool','fill','leak','lamp','lighting','room','work','blast','shadowCone'])common[k]={value:new Vector4()};
 common.arms={value:Array.from({length:8},()=>new Vector4())};common.frustumData={value:new Vector4(1,1,0,0)};
 const make=(power=1)=>new ShaderMaterial({vertexShader,fragmentShader,uniforms:{...common,power:{value:power}},side:DoubleSide});
 const stamp=texture=>{
   const m=make();m.defines={STAMPED:1};m.uniforms.pigment={value:texture};
   m.polygonOffset=true;m.polygonOffsetFactor=-.4;m.polygonOffsetUnits=-1;
   return m;
 };
 // Two transparent pressure panes share a coating. The actual separation
 // between their meshes displaces the reflected light banks.
 const glass=()=>new ShaderMaterial({
   side:DoubleSide,transparent:true,depthWrite:false,
   uniforms:{...common,gate:{value:0}},
   vertexShader:`
   varying vec3 W,N;
   varying vec2 radial;
   void main(){
     W=(modelMatrix*vec4(position,1.)).xyz;N=mat3(modelMatrix)*normal;
     radial=2.*uv-1.;gl_Position=projectionMatrix*(viewMatrix*vec4(W,1.));
   }`,
   fragmentShader:`
   varying vec3 W,N;
   varying vec2 radial;
   uniform float gate;
   ${environment}
   void main(){
     vec3 n=normalize(N),v=normalize(-W);
     vec3 r=reflect(-v,n);
     float edge=smoothstep(.67,.995,length(radial));
     float grazing=pow(1.-clamp(abs(dot(n,v)),0.,1.),5.);
     vec3 radiance=liner(shipAxes*(W-shipOrigin),shipAxes*r,.017);
     radiance+=discImage(r,.041)*(1.-smoothstep(.12,.93,room.w));
     vec3 coating=vec3(.011,.041,.062)+vec3(.19,.35,.483)*radiance;
     float a=gate*(.73+.66*edge+5.*grazing);
     gl_FragColor=vec4(coating*lighting.y,clamp(a,0.,.86));
   }`
 });
 return {common,make,stamp,glass,mat:make()};
}
