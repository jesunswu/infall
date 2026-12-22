precision highp float;
precision highp int;
in vec2 vUv;
out vec4 frag;
vec3 rand3(ivec2 pos) {
  uvec3 h=uvec3(uint(pos.x),uint(pos.y),uint(pos.x+385*pos.y));
  h = h*1664525u+1013904223u;
  h.x+=h.y*h.z; h.y+=h.z*h.x; h.z+=h.x*h.y;
  h ^= h>>16;
  h.x+=h.y*h.z; h.y+=h.z*h.x; h.z+=h.x*h.y;
  return vec3(h>>8)*(1./16777216.);
}
vec3 noise3(vec2 p,int size){
  ivec2 ij=ivec2(floor(p)); vec2 f=fract(p);
  f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(rand3(ij%size),rand3((ij+ivec2(1,0))%size),f.x),
    mix(rand3((ij+ivec2(0,1))%size),rand3((ij+1)%size),f.x),f.y);
}
void main(){
  vec3 f=vec3(0); float amp=.51;
  for(int i=0;i<7;i++){
    int s=16<<i;
    f+=amp*(noise3(vUv*float(s),s)-.5);
    amp*=.643;
  }
  frag=vec4(.5+f*1.18,noise3(vUv*512.,512).z);
}
