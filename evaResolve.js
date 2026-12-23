// Interactive dual-resolution HDR path. Both cameras share one transported
// tetrad, time and vertical field angle. The local geometry keeps the display
// raster. Only the number of distant, directly integrated geodesics changes.
export const maskSky=`
bool covered(){
  vec2 size=vec2(textureSize(uSuit,0));
  vec2 centre=floor(vUv*size);
  // Each linear read at a pixel corner covers four full-resolution samples.
  // The 4 x 4 footprint includes all foreground pixels that can see the
  // nearest ray at the minimum supported scale (half linear resolution).
  vec2 st=centre/size,du=1./size;
  float a=textureLod(uSuit,st+du,0.).a;
  if(a<1.)return false;
  a=min(a,textureLod(uSuit,st-du,0.).a);
  a=min(a,textureLod(uSuit,st+vec2(du.x,-du.y),0.).a);
  a=min(a,textureLod(uSuit,st-vec2(du.x,-du.y),0.).a);
  // Border for the 2 x 2 derivative group and Catmull-Rom support.
  vec2 pad=2.4/viewport;
  return a>=1. && min(min(textureLod(uSuit,vUv+pad,0.).a,textureLod(uSuit,vUv-pad,0.).a),
   min(textureLod(uSuit,vUv+vec2(-pad.x,pad.y),0.).a,textureLod(uSuit,vUv+vec2(pad.x,-pad.y),0.).a))>=1.;
}
`;
export function resolveLocal(contact){
 return `
precision highp float;
precision highp sampler2D;
in vec2 vUv;
layout(location=0) out vec4 frag;
uniform sampler2D skyImage,uSuit;
uniform float exposure,focal;
uniform vec2 viewport;
const vec2 origin=vec2(0.),offset=vec2(0.);
`+contact+`
// Cubic reconstruction, combining the two positive lobes in each axis
// in hardware. Clipped to the local extrema for HDR grazing arcs. The
// alpha channel is the ray validity mask, never opacity of local matter.
vec3 skyAt(vec2 uv){
 vec2 size=vec2(textureSize(skyImage,0)),p=uv*size-.5;
 vec2 f=fract(p),i=floor(p)+.5;
 vec2 w0=-.5*f*(1.-f)*(1.-f),w3=-.5*f*f*(1.-f);
 vec2 w12=1.-w0-w3,w2=f*(.5+f*(2.-1.5*f));
 vec2 a=(i-1.)/size,b=(i+w2/w12)/size,c=(i+2.)/size;
 vec4 mid=textureLod(skyImage,b,0.);
 vec4 x0=textureLod(skyImage,vec2(a.x,b.y),0.),x2=textureLod(skyImage,vec2(c.x,b.y),0.);
 vec4 y0=textureLod(skyImage,vec2(b.x,a.y),0.),y2=textureLod(skyImage,vec2(b.x,c.y),0.);
 vec4 lin=textureLod(skyImage,uv,0.);
 if(min(mid.a,min(min(x0.a,x2.a),min(y0.a,y2.a)))<.999)return lin.rgb/max(lin.a,.001);
 vec3 row=mid.rgb*w12.x+x0.rgb*w0.x+x2.rgb*w3.x;
 vec3 v=row*w12.y+(y0.rgb*w0.y+y2.rgb*w3.y)*w12.x;
 v+=w0.y*(textureLod(skyImage,a,0.).rgb*w0.x+textureLod(skyImage,vec2(c.x,a.y),0.).rgb*w3.x);
 v+=w3.y*(textureLod(skyImage,c,0.).rgb*w3.x+textureLod(skyImage,vec2(a.x,c.y),0.).rgb*w0.x);
 vec3 hi=max(mid.rgb,max(max(x0.rgb,x2.rgb),max(y0.rgb,y2.rgb)));
 return clamp(v,.66*lin.rgb,max(lin.rgb,hi));
}
void main(){
 vec4 item=texelFetch(uSuit,ivec2(gl_FragCoord.xy),0);
 if(item.a>.01)item.rgb=indirectContact(item.rgb,vUv);
 vec3 rgb=item.rgb*exposure;
 if(item.a<1.)rgb+=skyAt(vUv)*(1.-item.a);
 frag=vec4(rgb,1.);
}`;
}
