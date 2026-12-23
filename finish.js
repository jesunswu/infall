import visor from './visor.glsl';

export const reduce = /* glsl */`
precision highp float;
in vec2 vUv;
out vec4 frag;
uniform sampler2D src;
uniform vec2 stride;
uniform bool prefilter;
vec3 sampleAt(vec2 off){return texture(src,vUv+off*stride).rgb;}
void main(){
  vec3 sum=sampleAt(vec2(0.))*.125;
  sum+=(sampleAt(vec2(1.,1.))+sampleAt(vec2(1.,-1.))+sampleAt(vec2(-1.,1.))+sampleAt(vec2(-1.,-1.)))*.125;
  sum+=(sampleAt(vec2(2.,0.))+sampleAt(vec2(-2.,0.))+sampleAt(vec2(0.,2.))+sampleAt(vec2(0.,-2.)))*.0625;
  sum+=(sampleAt(vec2(2.,2.))+sampleAt(vec2(2.,-2.))+sampleAt(vec2(-2.,2.))+sampleAt(vec2(-2.,-2.)))*.03125;
  if(prefilter){
    float peak=max(sum.r,max(sum.g,sum.b));
    sum*=smoothstep(.015,.32,peak)/(1.+.07*peak);
  }
  frag=vec4(sum,1.);
}`;

export const combine = /* glsl */`
precision highp float;
in vec2 vUv;
out vec4 frag;
uniform sampler2D src,lo;
uniform vec2 stride;
uniform float tint;
vec3 sampleAt(vec2 off){return texture(lo,vUv+off*stride).rgb;}
void main(){
  vec3 sum=sampleAt(vec2(0.))*.25;
  sum+=(sampleAt(vec2(1.,0.))+sampleAt(vec2(-1.,0.))+sampleAt(vec2(0.,1.))+sampleAt(vec2(0.,-1.)))*.125;
  sum+=(sampleAt(vec2(1.,1.))+sampleAt(vec2(1.,-1.))+sampleAt(vec2(-1.,1.))+sampleAt(vec2(-1.,-1.)))*.0625;
  frag=vec4(texture(src,vUv).rgb*tint+sum,1.);
}`;

export const finish = /* glsl */`
precision highp float;
in vec2 vUv;
out vec4 frag;
uniform sampler2D src, bloom, wide, veil;
uniform float fade,seed;
uniform bool wearingHelmet;
uniform vec2 frame;
${visor}
vec3 aces(vec3 x) {
  return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);
}
vec3 srgb(vec3 rgb) {
  return mix(12.92*rgb,1.055*pow(max(rgb,vec3(0.)),vec3(1./2.4))-.055,step(.0031308,rgb));
}
float grain(vec2 p) {
  vec3 q=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787)+seed);
  q+=dot(q,q.yzx+19.19);
  return fract((q.x+q.y)*q.z);
}
void main() {
  vec2 dx=vUv-.5;
  vec3 light=texture(src,vUv).rgb;
  vec3 diffuse=texture(bloom,vUv).rgb;
  // A small reflection from the broad highlights in the lens.
  vec3 ghost=texture(veil,.5-.79*dx).rgb;
  vec3 glare=texture(wide,vUv).rgb;
  #ifdef KERR
  dx=(gl_FragCoord.xy+tileOrigin)/fullFrame-.5;
  // Limit the local contrast recovery by radiance so black silhouettes,
  // thin images of the disk and isolated star points stay unringed.
  vec2 texel=1./frame;
  vec3 surround=(texture(src,vUv+vec2(texel.x,0.)).rgb+texture(src,vUv-vec2(texel.x,0.)).rgb+
    texture(src,vUv+vec2(0.,texel.y)).rgb+texture(src,vUv-vec2(0.,texel.y)).rgb)*.25;
  light+=clamp((light-surround)*.29,-.066*light,.093*light);
  vec3 hdr=light+glowGain*(.034*diffuse+.012*glare+vec3(.0012,.00074,.00042)*ghost);
  #else
  vec3 hdr=light+.048*diffuse+.018*glare+vec3(.001,.002,.003)*ghost;
  #endif
  hdr*=1.-.37*dot(dx,dx);
  if(wearingHelmet)hdr=helmet(hdr);
  hdr=max(hdr-vec3(.00053),vec3(0.));
  vec3 rgb=srgb(aces(hdr));
  float luma=dot(rgb,vec3(.2126,.7152,.0722));
  #ifdef KERR
  vec2 xy=gl_FragCoord.xy+tileOrigin;
  float noise=grain(xy)-grain(xy.yx+7.);
  #else
  float noise=grain(gl_FragCoord.xy)-grain(gl_FragCoord.yx+7.);
  #endif
  rgb+=noise*(.004+.012*sqrt(luma))*smoothstep(.0,.035,luma);
  frag=vec4(rgb*fade,1.);
}`;
