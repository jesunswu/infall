// Receiver-plane depth correction is measured at each texel centre. This
// keeps the edges of obliquely lit cylinders continuous across texel borders.
// The two maps use the same filter at metre and millimetre scales.
export const shadows=/* glsl */`
uniform highp sampler2D depth,hullDepth,blastDepth;
uniform mat4 blastVP;
uniform vec4 frustumData,arms[8];
uniform bool liveShadow;
float filteredVisibility(highp sampler2D field,vec3 p,float depthSpan,float worldWidth,float pedestal){
 vec3 a=dFdx(p),b=dFdy(p),normal=cross(a,b);
 if(any(lessThan(p,vec3(.002)))||any(greaterThan(p,vec3(.998))))return 1.;
 vec2 size=vec2(textureSize(field,0)),texel=p.xy*size;
 vec2 slope=normal.xy*(sign(normal.z)/max(abs(normal.z),1.e-15))*depthSpan/size;
 float pitch=worldWidth/size.x;
 float bias=.0000016*depthSpan+.089*pitch+.019*length(slope);
 ivec2 centre=ivec2(floor(texel));
 float light=0.,weight=0.,block=0.;
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
   ivec2 tap=centre+ivec2(i,j);
   vec2 d=vec2(tap)+.5-texel;
   vec2 tent=max(vec2(0.),1.52-abs(d));
   float w=tent.x*tent.y;
   float z=texelFetch(field,tap,0).x;
   float gap=(p.z-z)*depthSpan-dot(d,slope);
   block+=w*min(max(gap-bias,0.),pitch*95.);
   light+=w*(1.-smoothstep(bias,bias+.155*pitch,gap));
   weight+=w;
 }
 float margin=min(min(p.x,1.-p.x),min(p.y,1.-p.y));
 float vis=light/weight;
 // Preserve the contact edge at the base of a fastener. The further
 // the receiving surface is from a blocker, the softer its penumbra.
 float radius=block/(weight*pitch)*.067;
 if(radius>.73&&margin>.005&&(!liveShadow||vis>.001&&vis<.999)){
   float broad=0.;
   vec2 dir=vec2(.8165,.57735);
   int samples=liveShadow?6:16;
   for(int j=0;j<16;j++){
     if(j>=samples)break;
     float r=sqrt((float(j)+.5)/float(samples))*min(radius+.45,liveShadow?3.1:5.3);
     dir=mat2(-.737369,.67549,-.67549,-.737369)*dir;
     ivec2 tap=ivec2(texel+dir*r);
     vec2 d=vec2(tap)+.5-texel;
     float z=texelFetch(field,tap,0).x;
     float gap=(p.z-z)*depthSpan-dot(d,slope);
     broad+=1.-smoothstep(bias,bias+.19*pitch,gap);
   }
   vis=mix(vis,broad/float(samples),.68*smoothstep(.73,2.41,radius));
 }
 return mix(1.,mix(pedestal,1.,vis),smoothstep(.003,.081,margin));
}
// Finite-radius light scattered by the broken lines. Use perspective
// depth for the small moving fittings around the emitter.
float flashVisibility(vec3 p){
 vec4 h=blastVP*vec4(p,1.);
 if(h.w<.067||h.w>4.5)return 1.;
 vec3 q=h.xyz*(.5/h.w)+.5;
 float radius=max(abs(q.x-.5),abs(q.y-.5));
 if(radius>.482)return 1.;
 vec2 dir=vec2(.71,.705);
 float coverage=0.;
 for(int j=0;j<9;j++){
   vec2 uv=q.xy+dir*((.52+.47*float(j))/768.);
   float gap=(q.z-textureLod(blastDepth,uv,0.).x)*h.w;
   coverage+=smoothstep(.0017,.0057,gap);
   dir=mat2(-.737,.675,-.675,-.737)*dir;
 }
 return 1.-.089*coverage*(1.-smoothstep(.37,.48,radius));
}
// Eight blocker spheres follow both IK rigs including the proximal fingers.
float occlusion(vec3 n,vec3 l){
 float shade=0.,contact=0.;
 for(int j=0;j<8;j++){
   vec3 d=arms[j].xyz-W;
   float rad=arms[j].w;if(rad<=.0)continue;
   float along=dot(l,d);
   float d2=dot(d,d);
   float nd=dot(n,d),sep=sqrt(max(0.,d2-along*along));
   float blur=.011+.32*max(0.,along);
   float lit=smoothstep(-.03,rad*.55,nd)*smoothstep(.002,.86*rad,along)*(1.-smoothstep(.09,.49,along));
   shade=max(shade,lit*(1.-smoothstep(rad-blur,rad+blur,sep)));
   contact=max(contact,smoothstep(-.01,rad*.63,nd)*(1.-smoothstep(.67*rad,rad*2.19,sqrt(d2))));
 }
 return 1.-.53*max(shade,contact)-.17*contact;
}`;
