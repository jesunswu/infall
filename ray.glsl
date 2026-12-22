precision highp float;
precision highp int;
precision highp sampler2D;
precision highp samplerCube;
in vec2 vUv;
out vec4 frag;
uniform sampler2D uRays, uBranch, uField, uSuit;
uniform bool uHands;
uniform float handDistance;
uniform vec3 radial, velocity;
uniform mat3 cameraAxes;
uniform float R, V, gammaCam, critical, focal, time, tidal, exposure, fade, randomShift;
uniform vec2 viewport, offset;
uniform int layers;
const float pi=3.14159265359;
const float tau=6.28318530718;
//__SKY__

vec2 readRG(sampler2D tex, vec2 xy,vec2 size) {
#ifdef MANUAL_FILTER
  ivec2 p=ivec2(floor(xy)), mx=ivec2(size)-1; vec2 f=fract(xy);
  return mix(mix(texelFetch(tex,p,0).rg,texelFetch(tex,min(mx,p+ivec2(1,0)),0).rg,f.x),
             mix(texelFetch(tex,min(mx,p+ivec2(0,1)),0).rg,texelFetch(tex,min(mx,p+1),0).rg,f.x),f.y);
#else
  return textureLod(tex,(xy+.5)/size,0.).rg;
#endif
}
vec2 branch(float x,float y) {
  return readRG(uBranch,vec2(x*256.,y*4096.),vec2(1537.,1025.));
}

vec4 field(vec2 uv,float lod){
  return textureLod(uField,uv,max(lod,0.0));
}

// Material in cylindrical orbital coordinates. Each layer of the flared disk
// is advected at its own angular velocity. A changing magnetic field disturbs
// the stream lines. Only the stochastic basis is tiled, never the scene.
vec2 medium(float az,float rho,float h, float r,float travel,float lod){
  float cycle=(time-36.)*2.35-travel*.34;
  float spin=cycle*inversesqrt(r*r*r);
  float a=(az-spin)/tau;
  float x=a+.138*rho;
  vec3 flow=field(vec2(x*2.,rho*.79)+vec2(.004*h,.002*h+.003*time),lod-1.5).xyz-.5;
  float filamentBase=field(vec2(x,rho*1.63+.02*flow.b),lod-.8).g-.5;
  float y=rho+.015*flow.x+.0007*h+.006*filamentBase;
  vec3 eddy=field(vec2(a*4.+y*.77,y*2.8+flow.z*.047)+h*vec2(.018,.003),lod).xyz-.5;
  float swirl=y+.013*eddy.y+.005*eddy.x+.006*flow.z;
  vec4 v=field(vec2(6.*x+eddy.z*.15,swirl*7.8+.003*h),lod+1.25)-.5;
  vec4 fine=field(vec2(x*14.+eddy.z*.29,swirl*21.+v.y*.052),lod+2.55)-.5;
  float density=1.48*flow.x+.8*flow.y+eddy.z*1.03+v.y*.9+fine.x*.65;
  float heat=.82*eddy.x+v.x*.98+fine.y*.91+flow.z*.71+1.29*filamentBase;
  vec3 threads=field(vec2(3.*x+.14*eddy.x,swirl*13.9+.032*v.y),lod+1.9).xyz-.5;
  heat+=threads.x*1.22+.82*threads.y;
  float filament=abs(v.z+.35*fine.z+.1*flow.y);
  float ropes=exp2(-30.*filament)*(.14+.88*max(0.,flow.z+eddy.x));
  return vec2(exp2(2.5*density),heat+ropes);
}

vec3 spectrum(float temperature) {
  vec3 ember=vec3(1.,.102,.018);
  vec3 gold=vec3(1.,.554,.212);
  vec3 core=vec3(1.,.827,.608);
  vec3 flame=mix(ember,gold,smoothstep(.3,.99,temperature));
  flame=mix(flame,core,smoothstep(.98,1.31,temperature));
  return mix(flame,vec3(.28,.607,1.23),smoothstep(1.28,1.87,temperature));
}

struct Beam {
  vec3 T;
  float phase, latitude, q, stretch, y, lz, L, escape, nearPsi, px, jitter;
  vec2 range;
};
struct Light {vec3 radiance;float remaining;};

// Intersection of a curved null geodesic with both the radial and vertical
// support of the gas. Coordinates along each leg are measured from infinity.
void volume(Beam b, bool front, inout Light light) {
  float invK=1./b.stretch;
  float ref=front?-b.nearPsi:b.escape;
  float signLeg=front?1.:-1.;
  float p0=ref+signLeg*b.range.x*invK;
  float p1=ref+signLeg*b.range.y*invK;
  float a=max(0.,min(p0,p1)), z=max(p0,p1);
  if(z<=a)return;
  float root=pi*floor(((a+z)*.5+b.phase)/pi+.5)-b.phase;
  // Optically thin corona above the luminous sheet. Use three samples
  // to integrate single scattering with the Thomson angular phase function.
  float halfH=asin(min(1.,.088/max(.0001,b.latitude)));
  float lo=b.latitude>.088?max(a,root-halfH):a;
  float hi=b.latitude>.088?min(z,root+halfH):z;
  if(hi<=lo)return;
  for(int j=0;j<3;j++) {
    float phi=mix(lo,hi,(float(j)+.5+.35*b.jitter)/3.);
    vec2 orbit=branch((phi-ref)*signLeg*b.stretch,b.y);
    float u=orbit.x;
    float r=1./max(.00001,u);
    vec3 dir=radial*cos(phi)+b.T*sin(phi);
    float h=dir.y/.031;
    float profile=exp(-.5*h*h)*smoothstep(4.7,7.,r)*(1.-smoothstep(14.,35.,r));
    if(profile<.001)continue;
    float incidence=clamp(orbit.y*b.stretch/max(.0001,b.q),0.,1.);
    float phaseFn=.75*(1.+incidence*incidence);
    float energy=(b.q-b.lz*inversesqrt(r*r*r))*b.L*inversesqrt(max(.1,1.-3.*u));
    float scatter=profile*r*energy/b.L*(hi-lo)/3.*.26;
    float temp=pow(8./r,.72)/max(.25,energy);
    float irradiance=pow(temp,2.14)*phaseFn;
    vec3 col=spectrum(temp*1.14);
    light.radiance+=light.remaining*scatter*irradiance*col;
    light.remaining*=exp(-scatter);
  }
  const float height=.023;
  if(b.latitude>height) {
    float halfArc=asin(height/b.latitude);
    a=max(a,root-halfArc); z=min(z,root+halfArc);
  }
  if(z<=a)return;
  float arc=z-a;
  float stepAngle=arc/float(layers);
  // The quadrature follows the ray, including arcs seen from below the disk.
  // The optical depth uses the gas-frame path element, not a screen-space mask.
  for(int i=0;i<24;i++) {
    if(i>=layers || light.remaining<.0015) break;
    float f=(float(i)+.5+b.jitter)/float(layers);
    float phi=a+f*arc;
    float x=(phi-ref)*signLeg*b.stretch;
    float u=branch(x,b.y).x;
    float r=1./max(.00001,u);
    float edge=smoothstep(4.65,6.75,r)*(1.-smoothstep(14.,37.,r));
    if(edge<.00001) continue;
    vec3 dir=radial*cos(phi)+b.T*sin(phi);
    float h=dir.y/.0075;
    float vertical=exp2(-.72*h*h);
    float az=atan(dir.x,dir.z);
    float rho=log(r*.125);
    float omega=inversesqrt(r*r*r);
    // g=nu_cam/nu_gas, including projected orbital velocity and gravitational shift.
    float gasEnergy=b.L*(b.q-omega*b.lz)*inversesqrt(max(.10,1.-3.*u));
    float g=1./max(.08,gasEnergy);
    float dl=r*gasEnergy/b.L*stepAngle;
    float travel=length(r*dir-R*radial)+5.*max(0.,phi-2.);
    vec2 state=medium(az,rho,h,r,travel,b.px+.95*smoothstep(1.8,3.5,phi));
    float depth=dl*vertical*edge*(7.*state.x+.58);
    float absorb=1.-exp(-depth);
    float temp=pow(8.1/r,.66)*sqrt(.75+.25*edge);
    float energyFactor=pow(clamp(g,.1,3.6),2.24);
    float brightness=pow(temp,3.6)*edge*energyFactor;
    float grain=exp2(2.61*state.y)*pow(state.x,.36)*.82;
    float temperature=temp*pow(g,.74)*(.98+.24*state.y);
    vec3 emission=spectrum(temperature)*(brightness*grain);
    light.radiance+=light.remaining*absorb*emission;
    light.remaining*=1.-absorb;
  }
}
void main() {
  if(fade<=0.){frag=vec4(0);return;}
  vec2 screen=(gl_FragCoord.xy+offset-.5*viewport)*2.*focal/viewport.y;
  // Artistic tidal shear, introduced only after the horizon. It acts on the
  // bundle of camera directions before the boost and the null integration.
  vec2 stretch=vec2(1.-.61*tidal*tidal,1.+.27*tidal);
  vec3 nCam=normalize(cameraAxes*vec3(screen*stretch,1.));
  float udot=dot(velocity,nCam);
  float D=gammaCam-udot;
  vec3 n=normalize(nCam+velocity*(udot/(gammaCam+1.)-1.));
  float mu=dot(n,radial);
  vec3 across=n-mu*radial;
  float s=max(1.e-7,length(across));
  float alpha=atan(s,-mu);
  float diff=alpha-critical;
  bool openRay=diff>0.;
  float normalizedDistance=abs(diff)/(openRay?(pi-critical):critical);
  vec2 ends=readRG(uRays,vec2(1536.*sqrt(clamp(normalizedDistance,0.,1.)),openRay?1.:0.),vec2(1537.,2.));
  Beam b;
  b.T=across/s;
  b.escape=ends.x;
  b.nearPsi=ends.y;
  b.phase=atan(radial.y,b.T.y);
  b.latitude=length(vec2(radial.y,b.T.y));
  b.L=D*R*s;
  b.lz=-cross(radial,b.T).y;
  float E=D*(1.+V*mu);
  b.q=max(0.,E)/b.L;
  b.stretch=sqrt(1.+16.*b.q*b.q);
  b.y=b.q/b.stretch;
  b.range=branch(6.,b.y);
  float da=2.*focal/viewport.y/max(D,.03);
  b.jitter=randomShift*.66;
  b.px=log2(max(1.,da*max(1.5,R*.118)*870./(.14+b.latitude)));
  vec3 outDir=radial*cos(b.escape)+b.T*sin(b.escape);
  float footprint=clamp(max(length(dFdx(outDir)),length(dFdy(outDir))),da*.1,.075);
  // A sensor pixel can contain several windings of the same emitter.
  // Resolve the narrow critical curve by sampling across the angular
  // footprint. Each tap uses a separate null trajectory, not an added rim.
  float fw=max(.00001,length(vec2(dFdx(alpha),dFdy(alpha))));
  vec4 glove=vec4(0.);
  if(uHands) {
    // The focal plane is far beyond the hands. Integrate a small circle
    // of confusion in premultiplied HDR, retaining partial edge coverage.
    vec2 uv=gl_FragCoord.xy/viewport;
    vec2 d=clamp(viewport.y*.00028/handDistance,.48,1.85)/viewport;
    vec4 A=textureLod(uSuit,uv+d,0.)+textureLod(uSuit,uv-d,0.);
    vec4 B=textureLod(uSuit,uv+vec2(d.x,-d.y),0.)+textureLod(uSuit,uv+vec2(-d.x,d.y),0.);
    glove=(A+B)*.1675+textureLod(uSuit,uv,0.)*.33;
    if(glove.a>.999){frag=vec4(glove.rgb*exposure,1.);return;}
  }
  Light light=Light(vec3(0.),1.);
  if(R>4.5 && b.nearPsi<20. && V+mu<0.)volume(b,true,light);
  if(E>0. && diff>-.6*fw && light.remaining>.001) {
    int taps=diff<fw*3.2 ? 9 : 1;
    Light sheet=Light(vec3(0.),0.);
    for(int k=0;k<9;k++) {
      if(k>=taps) break;
      if(taps>1) {
        float delta=diff+fw*((float(k)+.5)/9.-.5)*1.17;
        if(delta<=0.)continue;
        b.escape=readRG(uRays,vec2(1536.*sqrt(delta/(pi-critical)),1.),vec2(1537.,2.)).x;
      }
      Light ls=Light(vec3(0.),1.);
      if(b.escape>0.)volume(b,false,ls);
      sheet.radiance+=ls.radiance;
      sheet.remaining+=ls.remaining;
    }
    light.radiance+=sheet.radiance*light.remaining/float(taps);
    light.remaining*=sheet.remaining/float(taps);
    float g=clamp(1./E,.01,6.);
    vec3 starlight=skyRadiance(outDir,R*radial,footprint);
    vec3 tint=mix(vec3(1.14,.69,.42),vec3(1.),smoothstep(.4,1.,g));
    tint=mix(tint,vec3(.57,.82,1.25),smoothstep(1.,2.6,g));
    light.radiance+=light.remaining*starlight*tint*pow(g,1.31)*(mix(1.41,7.5,smoothstep(25.,56.,time))+24.*smoothstep(68.,76.,time));
  }
  frag=vec4((glove.rgb+(1.-glove.a)*min(vec3(70.),light.radiance))*exposure,1.);
}
