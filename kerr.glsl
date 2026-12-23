precision highp float;
precision highp int;
precision highp sampler2D;
precision highp samplerCube;
in vec2 vUv;
layout(location=0) out vec4 frag;
#ifdef RAY_PROBE
layout(location=1) out vec4 stats;
layout(location=2) out vec4 firstHit;
layout(location=3) out vec4 secondHit;
uniform sampler2D seeds;
uniform bool measure;
#endif
uniform vec2 viewport,offset,origin;
uniform vec4 observer; // x, sin(theta), cos(theta), v
uniform vec4 metric; // a, x+, min spherical photon radius, inner emitting radius
uniform bool labFlow;
uniform mat4 constants; // future E,L,p_theta, Sigma*k^r/r^2 (affine momentum), linear in (1,-n)
uniform vec3 eventPole; // sin(psi),cos(psi), step control
uniform mat3 cameraAxes;
uniform float focal, exposure, handDistance, randomShift;
uniform sampler2D uField, uSuit;
uniform bool uHands,spherical;
uniform int channel, layers, detail;
uniform vec3 anchors[3];
const float pi=3.141592653589793;
const float twopi=6.283185307179586;
//__SKY__
struct Ray {
 float E,L,K,aE,b;
 vec4 base; // radial coefficient and diagonal of Cartesian polar oscillator
 float cubic,aa;
};
struct Beam{
 vec3 dir;
 float g,escape,steps,crossings;
 vec4 hit0,hit1;
 vec3 energy;
 float transmit;
};
struct Arc {vec4 y,p,c2,c3,c4,c5,c6;};
// Past Mino parameter s. u=1/r, f is the angular unit vector in a
// frame with the radial azimuth integral factored out. No 1/sin(theta)
// in the ODE. du/ds = +Sigma k^r/r^2, f.y'=+sin(theta) p_theta.
// u''=-D u+3K u²-2a²Q u³
// f''=-(D+a²E²+2a²E² f.y²)f + a²E² f.y Y
vec4 coeff(float u,float v){return vec4(u,v,v,v);}
Arc expandRay(Ray r,vec4 y,vec4 p){
 float u=y.x,m=y.z, b=3.*r.K,c=r.cubic,t=-2.*r.aa;
 vec4 d=r.base+coeff(u*(b+c*u),t*m*m);
 vec4 l=coeff(b+2.*c*u,2.*t*m);
 vec4 n=coeff(c,t);
 vec4 d1=l*coeff(p.x,p.z);
 vec4 c2=.5*d*y;
 vec4 c3=(d*p+d1*y)*(1./6.);
 vec4 d2=l*coeff(c2.x,c2.z)+n*coeff(p.x*p.x,p.z*p.z);
 vec4 c4=(d*c2+d1*p+d2*y)*(1./12.);
 vec4 d3=l*coeff(c3.x,c3.z)+2.*n*coeff(p.x*c2.x,p.z*c2.z);
 vec4 c5=(d*c3+d1*c2+d2*p+d3*y)*.05;
 vec4 d4=l*coeff(c4.x,c4.z)+n*coeff(c2.x*c2.x+2.*p.x*c3.x,c2.z*c2.z+2.*p.z*c3.z);
 vec4 c6=(d*c4+d1*c3+d2*c2+d3*p+d4*y)*(1./30.);
 return Arc(y,p,c2,c3,c4,c5,c6);
}
vec4 at(Arc f,float h){
 return f.y+h*(f.p+h*(f.c2+h*(f.c3+h*(f.c4+h*(f.c5+h*f.c6)))));
}
vec4 grad(Arc f,float h){
 return f.p+h*(2.*f.c2+h*(3.*f.c3+h*(4.*f.c4+h*(5.*f.c5+h*6.*f.c6))));
}
// Integrate the extra azimuth and advanced time. Use the conjugate
// branch for infall. F=K/(A-p)=r²(P+dr/dlambda)/Delta stays regular at H.
vec2 drift(Ray r,vec4 y,float p){
 float a=metric.x, u=y.x, u2=u*u, A=r.E+r.b*u2;
 float F=(p<=0.&&A>=0.)?r.K/max(1.e-25,A-p):(A+p)/(u2*(1.+u*(a*a*u-2.)));
 return vec2(r.aE-a*u2*F,r.b-a*r.aE*y.z*y.z-(1.+a*a*u2)*F);
}
vec2 elapsed(Ray r,Arc arc,float h){
 // Gauss-Legendre quadrature on the dense output of this particular ray.
 float l=h*.1127016654, m=h*.5, n=h*.8872983346;
 vec2 lo=drift(r,at(arc,l),grad(arc,l).x);
 vec2 hi=drift(r,at(arc,n),grad(arc,n).x);
 return h*(.27777777778*(lo+hi)+.44444444444*drift(r,at(arc,m),grad(arc,m).x));
}
vec3 turnY(vec3 f,float a){
 vec2 b=vec2(sin(a),cos(a));
 return vec3(dot(f.xz,b.yx),f.y,f.z*b.y-f.x*b.x);
}
float gasG(Ray r,float x,float mu){
 float a=metric.x, s2=1.-mu*mu,sgn=a<0.?-1.:1.;
 float omega=sgn/(x*sqrt(x)+abs(a));
 float f=1.-a*s2*omega;
 float norm=1.-s2*(x*x+a*a)*omega*omega-2.*x*f*f/(x*x+a*a*mu*mu);
 return sqrt(max(0.,norm))/(r.E-r.L*omega);
}
//__GAS__
void propagate(vec3 n, out Beam b) {
 b=Beam(vec3(0.),0.,-1.,0.,0.,vec4(0.),vec4(0.),vec3(0.),1.);
 vec4 k=constants*vec4(1.,-n);
 float E=k.x,L=k.y,T=k.z,a=metric.x, R=observer.x,s=observer.y,c=observer.z;
 if(isnan(E)||isinf(E)){b.escape=-2.;return;}
 // No source inside the static limit. Exclude the other exterior and
 // the outgoing past horizon. A past ray with P+ > 0 can cross to our sky.
 if(E<=0.||(R<=metric.y&&2.*metric.y*E<=a*L)){b.escape=0.;return;}
 float A=a*E, aa=A*A, j=L/s-A*s, K=T*T+j*j, Q=K-(L-A)*(L-A);
 float D=K+2.*A*(L-A), J2=D+aa;
 Ray r=Ray(E,L,K,A,a*(A-L),vec4(-D,-J2,-D,-J2),-2.*a*a*Q,aa);
 vec2 z=eventPole.xy;
 vec4 y=vec4(1./R,s*z.x,c,s*z.y);
 vec4 p=vec4(k.w,-T*c*z.x-L/s*z.y,T*s,-T*c*z.y+L/s*z.x);
 vec2 elapsedVP=vec2(0.);
 float stepMax=eventPole.z*inversesqrt(max(1.e-24,max(J2+aa, .04*K)));
 // Near a radial double root, small bending errors become large phase
 // errors. Use the stationary point of (du/ds)^2 to refine before arrival.
 float disc=9.*K*K-8.*a*a*Q*D;
 float uc=2.*D/max(1.e-25,3.*K+sqrt(max(disc,0.)));
 float nearRoot=abs(E*E+uc*uc*(-D+uc*(2.*K-a*a*Q*uc)))/max(E*E,1.e-24);
 if(uc>0.&&disc>=0.&&uc<1./metric.y)stepMax*=mix(.53,1.,smoothstep(.0001,.018,nearRoot));
 float uMin=1./metric.z;
 for(int i=0;i<1280;i++){
   // An unusually long ray gets a second integration budget at half step.
   // Leave a distinct unresolved value if even that budget is insufficient.
   if(i==480)stepMax*=.5;
   #ifdef RAY_PROBE
   if(!measure)b.steps+=1.;
#else
   b.steps+=1.;
#endif
   if(y.x>=uMin && p.x>=0.){b.escape=0.;break;}
   float h=stepMax;
   float rate=y.x*(3.*K+abs(r.cubic)*y.x);
   h=min(h,eventPole.z*inversesqrt(max(rate,1.e-25)));
   if(y.x>.27)h*=a==0.?.61:.655;
   if(p.x>0.)h=min(h,.25*y.x/p.x);
   if(y.x>0.31){
     float A0=E+r.b*y.x*y.x;
     float gap=A0-p.x;
     // Refine near a horizon generator, including a small positive P+.
     float curvature=-D+y.x*(3.*K+r.cubic*y.x);
     if(p.x<0.&&gap>0.)h=min(h,.27*gap/(abs(y.x*(2.*r.b*p.x-curvature))+1.e-22));
   }
   // Already inside the inner allowed island of the radial potential.
   if(R<metric.y&&p.x<0.&&y.x>1./metric.y&&E+r.b*y.x*y.x<0.){
     float A0=E+r.b*y.x*y.x;
     h=min(h,.12*max(1.e-7,-p.x)/(abs(y.x*(-D+y.x*(3.*K+r.cubic*y.x)))+1.e-24));
   }
   if(p.x<0.)h=min(h,1.04*y.x/(-p.x));
   Arc arc=expandRay(r,y,p);
   vec4 end=at(arc,h);
   bool last=end.x<=0.;
   if(last){
     h-=end.x/grad(arc,h).x;
     h-=at(arc,h).x/grad(arc,h).x;
     end=at(arc,h);
   }
   //__CROSSING__
#ifdef RAY_PROBE
   if(measure)b.steps+=h*sqrt(max(0.,J2+aa*pow(abs(at(arc,.5*h).z),2.)));
#endif
   elapsedVP+=elapsed(r,arc,h);
   y=end;p=grad(arc,h);
   if(last){
     b.dir=normalize(turnY(y.yzw,elapsedVP.x));
     b.g=1./E;b.escape=1.;
     if(any(isnan(b.dir))||any(isinf(b.dir))||isnan(b.g)||isinf(b.g))b.escape=-2.;
     break;
   }
 }
}
float ink(int n, vec2 q){
 const int digits[10]=int[10](31599,11415,29671,29647,23497,31183,31215,29257,31727,31695);
 ivec2 p=ivec2(floor(q*vec2(3.,5.)));
 if(any(lessThan(p,ivec2(0)))||p.x>2||p.y>4)return 0.;
 return float((digits[n]>>((4-p.y)*3+(2-p.x)))&1);
}
vec3 celestialChart(vec3 d){
 vec2 p=vec2(atan(d.x,d.z)/twopi+.5,asin(clamp(d.y,-1.,1.))/pi+.5)*vec2(24.,12.);
 vec2 v=fract(p)-.5;
 vec2 w=max(vec2(.001),fwidth(p));
 float grid=1.-smoothstep(.0,1.4,min((.5-abs(v.x))/w.x,(.5-abs(v.y))/w.y));
 int i=int(floor(p.x))+24*int(floor(p.y))+1;
 vec2 q=(vec2(-v.x,v.y)+vec2(-.037,.064))/vec2(.076,.132);
 vec3 col=vec3(.012,.027,.051)+grid*vec3(.07,.195,.27);
 col+=vec3(1.,.65,.2)*(1.-smoothstep(.006,max(.025,w.y),length(v)));
 return col+vec3(.87,.91,.92)*(ink(i/100,q)+ink(i/10%10,q-vec2(1.25,0))+ink(i%10,q-vec2(2.5,0)));
}
//__LIGHT__
//__SKY_MASK__
void main(){
 vec2 screen=(gl_FragCoord.xy+offset+origin-.5*viewport)*2.*focal/viewport.y;
#ifdef RAY_PROBE
 vec3 n=normalize(texelFetch(seeds,ivec2(gl_FragCoord.xy),0).xyz);
#else
 vec3 n=normalize(cameraAxes*vec3(screen,-1.));
 if(spherical){
   vec2 ang=((gl_FragCoord.xy+offset+origin)/viewport-.5)*vec2(twopi,pi);
   n=cameraAxes*vec3(sin(ang.x)*cos(ang.y),sin(ang.y),-cos(ang.x)*cos(ang.y));
 }
#endif
 //__LOCAL_COVERAGE__
 Beam b;
 propagate(n,b);
#ifdef RAY_PROBE
 frag=vec4(b.dir,b.g);stats=vec4(b.escape,b.steps,b.crossings,b.transmit);
 firstHit=b.hit0;secondHit=b.hit1;
#else
 if(b.escape<0.){frag=b.escape< -1.?vec4(1.,0.,1.,1.):vec4(1.,.6,0.,1.);return;}
 if(channel==9){frag=vec4((.5*b.dir+.5)*b.escape,b.g/(1.+b.g));return;}
 if(channel==1){frag=vec4(vec3(b.escape),1.);return;}
 if(channel==2){frag=vec4((.5*b.dir+.5)*b.escape,1.);return;}
 if(channel==3){frag=vec4(vec3(b.g/(1.+b.g)),1.);return;}
 if(channel==5){frag=vec4(vec3(b.steps/160.),1.);return;}
 if(channel==6){frag=vec4(celestialChart(b.dir)*b.escape,1.);return;}
 //__COMPOSE__
#endif
}
