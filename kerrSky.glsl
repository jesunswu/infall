// The sky is fixed in the asymptotic Cartesian frame. This is a single
// static isometry for the orientation of the precomputed Milky Way.
uniform mat3 starBasis;
vec3 incoming(vec3 d,float g,float spread) {
 if(metric.x<0.)d.x=-d.x;
 vec3 gal=starBasis*d;
 vec3 light=skyRadiance(gal,vec3(0.),spread);
 vec3 axis=normalize(cross(anchors[0],vec3(0.,1.,0.)));
 vec2 v=vec2(dot(d,axis),dot(d,cross(axis,anchors[0])));
 vec2 knots=textureLod(uField,.135*d.xy+vec2(.3,.6),0.).rg-.5;
 vec2 hole=(v+vec2(-.045,.032)+knots*.049)/vec2(.077,.039);
 if(dot(d,anchors[0])>.85)light*=1.-.93*exp(-dot(hole,hole));
 vec3 stars=vec3(0.);
 for(int i=0;i<3;i++){
   vec3 t=1000.*(d-anchors[i]);
   float rr=dot(t,t), v=.68+126000.*spread*spread;
   vec3 hue=i==0?vec3(.73,.91,1.):i==1?vec3(1.,.72,.39):vec3(.8,.88,1.);
   stars+=hue*(i==0?18.:i==1?10.:6.)*(exp(-.5*rr/v)/v+.015*exp(-.036*rr/(1.+v))/(1.+.23*v));
 }
 vec3 tint=mix(vec3(1.42,.53,.28),vec3(1.),smoothstep(.31,1.,g));
 tint=mix(tint,vec3(.56,.76,1.4),smoothstep(1.,2.3,g));
 return (light*1.82+stars)*tint*pow(clamp(g,.04,6.),2.48);
}
uniform highp sampler2D uDepth;
uniform int contactShadows;
// The suit and station write identical near/far depth in metres. Rebuild
// view positions and use the nearer difference on each axis, avoiding
// normal estimates that bridge the glove silhouette to the hull.
vec3 surfaceAt(vec2 uv,vec2 size){
 float d=textureLod(uDepth,uv,0.).x;
 float z=.025/max(1.e-8,1.-d);
 vec2 xy=(uv*size+origin+offset-.5*viewport)*(2.*focal/viewport.y);
 return z*vec3(xy,-1.);
}
vec3 indirectContact(vec3 light,vec2 uv){
 if(contactShadows==0)return light;
 vec2 dims=vec2(textureSize(uDepth,0));
 vec3 p=surfaceAt(uv,dims);
 if(p.z< -280.)return light;
 vec2 t=1./dims;
 vec3 l=p-surfaceAt(uv-vec2(t.x,0.),dims),r=surfaceAt(uv+vec2(t.x,0.),dims)-p;
 vec3 b=p-surfaceAt(uv-vec2(0.,t.y),dims),a=surfaceAt(uv+vec2(0.,t.y),dims)-p;
 vec3 n=cross(abs(l.z)<abs(r.z)?l:r,abs(b.z)<abs(a.z)?b:a);
 if(dot(n,n)<1.e-24)return light;
 n=normalize(n);
 float stepSize=-p.z*2.*focal/viewport.y;
 float R=clamp(.052*(-p.z)+.012,.016,1.9);
 float span=min(R/stepSize,min(78.,viewport.y*.037));
 float occ=0.;
 int count=contactShadows==2?22:10;
 vec2 rot=vec2(.59423,.804295);
 for(int i=0;i<22;i++){
   if(i>=count)break;
   rot=mat2(-.737369,.67549,-.67549,-.737369)*rot;
   float f=(float(i)+.5)/float(count);
   vec2 v=uv+round(rot*(1.+span*f*f))*t;
   vec3 d=surfaceAt(v,dims)-p;
   float h=dot(d,d)+1.e-12;
   float w=max(0.,1.-h/(R*R));
   occ+=w*w*max(0.,(dot(n,d)-.24*stepSize)*inversesqrt(h)-.064);
 }
 occ=min(.69,occ*(3.2/float(count)));
 return light*(vec3(1.)-vec3(.998,.969,.92)*occ);
}
vec4 suitSample(){
 if(!uHands)return vec4(0.);
 vec2 uv=vUv;
#ifdef EVA_FULL
 // A fixed blur radius based on the nearest fingertip used to soften the
 // entire vessel. Resolve the jittered samples at their actual pixel centres.
 vec4 local=texelFetch(uSuit,ivec2(gl_FragCoord.xy),0);
#else
 vec2 d=clamp(viewport.y*.00011/handDistance,.18,.68)/vec2(textureSize(uSuit,0));
 vec4 a=textureLod(uSuit,uv+d,0.)+textureLod(uSuit,uv-d,0.);
 d.y=-d.y;
 vec4 b=textureLod(uSuit,uv+d,0.)+textureLod(uSuit,uv-d,0.);
 vec4 local=textureLod(uSuit,uv,0.)*.78+(a+b)*.055;
#endif
 if(local.a>.01)local.rgb=indirectContact(local.rgb,uv);
 return local;
}
vec3 resolveBeam(Beam b){
 float base=2.*focal/viewport.y;
 vec3 dx=dFdx(b.dir),dy=dFdy(b.dir);
 float lx=length(dx),ly=length(dy);
 float major=min(.054,max(lx,ly)),minor=max(.18*base,min(lx,ly));
 vec3 color=b.energy;
 float level=max(color.x,max(color.y,color.z));
 // Compress the extreme shift-driven highlights while retaining each
 // photosphere's chromaticity. No pedestal or screen-space rim.
 color*=1.24*pow(max(level,.002),-.15)/(1.+.186*pow(level,.74));
 color.gb*=mix(vec2(.665,.69),vec2(1.),smoothstep(.006,1.1,level));
 color*=mix(.47,1.,smoothstep(.75,3.6,observer.x));
 if(b.escape>0.&&b.transmit>.001&&channel!=4&&channel!=8){
   vec3 stars;
   float pixel=clamp(major,.2*base,.045);
   if(detail!=0&&major>minor*1.8&&major<.04){
     float fw=max(minor,.34*pixel);
     vec3 v=.333*(lx>ly?dx:dy);
     stars=(incoming(normalize(b.dir-v),b.g,fw)+incoming(b.dir,b.g,fw)+incoming(normalize(b.dir+v),b.g,fw))/3.;
   }else stars=incoming(b.dir,b.g,pixel);
   color+=b.transmit*stars;
 }
 return min(color,vec3(90.));
}
