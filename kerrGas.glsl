// Piecewise emitting slab. All intersections live in the integration
// interval and are composited in past-ray order, even on a returning leg.
vec4 diskPoint(Ray r,Arc f,float w,vec2 phase){
 vec4 y=at(f,w);
 vec2 q=phase+elapsed(r,f,w);
 float x=1./y.x;
 return vec4(x,atan(y.y,y.w)+q.x,observer.w+q.y,gasG(r,x,y.z));
}
vec3 bands(float t){
 // Evaluate three source Planck bands at nu/g, multiply by g^3.
 // The cubic prefactors cancel exactly. t is already g*T/6200K.
 vec3 h=vec3(3.52,4.31,5.46);
 return vec3(1.13,.74,.47)*(exp(h)-1.)/(exp(h/clamp(t,.081,25.))-1.);
}
vec3 sampleField(vec2 p,float lod){return textureLod(uField,p,max(lod,0.)).rgb-.5;}
vec2 threads(float phi,float rho,float h,float lod){
 float a=phi/twopi;
 float v=rho*.942;
 vec3 q=sampleField(vec2(a+v*.19,v*.48+.0027*h),lod-1.7);
 float y=v+.019*q.y+.007*q.x+.0008*h;
 vec3 b=sampleField(vec2(3.*a+y*.83+.04*q.z,y*2.21),lod-.52);
 y+=.0047*b.y+.0024*b.z;
 vec3 c=sampleField(vec2(7.*a+1.74*y+.052*b.z,y*6.5+.00074*h),lod+.8);
 vec3 d=sampleField(vec2(13.*a+y*2.3+.050*c.y,y*18.+.018*c.z),lod+1.58);
 vec3 w=sampleField(vec2(2.*a+.3*y,y*12.+.037*b.x),lod+1.4);
 vec3 fine=sampleField(vec2(5.*a+.9*y+.014*q.z,y*34.+.17*c.y+.084*d.z),lod+2.33);
 float rope=exp2(-31.*abs(c.z+.2*d.x+.11*w.z+.055*fine.y));
 // Sheared bundles in the emitting layer. Follow the azimuth at emission
 // through both regeneration phases, with a common footpoint across the
 // height of the flow. Keep this emissivity variation out of the opacity.
 float pitch=v+.018*q.z+.0037*b.y+.0014*c.z+.00019*h;
 vec3 curl=sampleField(vec2(11.*a+1.53*pitch+.024*b.x,9.1*pitch),lod+1.33);
 vec3 thread=sampleField(vec2(29.*a+2.93*pitch+.041*curl.z,
                   20.6*pitch+.084*curl.x+.017*d.x),lod+2.39);
 float sheet=.51*curl.x+.63*curl.y+.73*thread.z+.54*fine.y+.33*w.x;
 float fibril=exp2(-17.*abs(thread.x+.57*curl.y+.22*fine.z));
 float resolved=1.-smoothstep(.47,2.21,lod);
 float field=resolved*(.75*sheet+.29*fibril-.074);
 return vec2(dot(q,vec3(.89,.33,.6))+.78*b.x+.58*c.y+.33*d.z,
   .44*q.x+.4*q.z+.58*b.y+.69*c.x+.6*d.y+.78*w.y+.44*fine.x+.36*rope+field);
}
vec2 fluid(Ray r,vec4 hit,float h,float lod){
 float a=metric.x,rp=metric.y,rm=2.-rp,x=hit.x;
 float lf=log(x-rp),lg=log(x-rm);
 float timeBL=hit.z-x-2.*(rp*lf-rm*lg)/(rp-rm);
 float phiBL=hit.y-a*(lf-lg)/(rp-rm);
 float omega=1./(x*sqrt(x)+abs(a));
 float rho=log(x*.25);
 float epoch=timeBL/78.;
 float t=fract(epoch), az=(a<0.?-phiBL:phiBL);
 // Regeneration of short-lived shear cells limits winding. Each
 // population moves at Keplerian Omega between successive births.
 vec2 f=threads(az-78.*(t-.5)*omega+1.736*floor(epoch),rho,h,lod);
 vec2 g=threads(az-78.*(fract(epoch+.5)-.5)*omega+1.736*floor(epoch+.5)+.95,rho,h,lod);
 return mix(g,f,smoothstep(0.,.48,min(t,1.-t)));
}
void emitLayer(Ray r,Arc arc,float s,float ds,vec2 phase,inout Beam b){
 vec4 y=at(arc,s);
 if(y.x<.025||y.x>1./metric.w||abs(y.z)>.033)return;
 vec4 hit=diskPoint(r,arc,s,phase);
 float x=hit.x;
 float edge=smoothstep(metric.w,metric.w*1.21,x)*(1.-smoothstep(17.,40.,x));
 if(edge<.00001||hit.w<=0.)return;
 float H=.0066+.0025*smoothstep(4.,24.,x);
 float h=y.z/H;
 float footprint=(2.*focal/viewport.y)*max(.8,observer.x/x);
 // Near a grazing ray a single integration cell can span many radial
 // filaments even at 4K. Filter the log-radius footprint of the cell too.
 float radialSpan=abs(grad(arc,s).x)*ds*x;
 float lod=log2(max(max(.65,footprint*367.),radialSpan*310.));
 vec2 cell=fluid(r,hit,h,lod);
 float density=exp2(1.85*cell.x);
 float vertical=exp(-.5*h*h)+.013*exp(-.078*h*h);
 // The laboratory has a truncated disc. Concentrate the luminous gas
 // near its inner annulus and keep a diffuse atmosphere out to |mu|=.033.
 // Both profiles are local to the emitter, independent of observer and
 // ray fate. The foreground must survive even if the ray later terminates.
 float outer=min(1.,8./x);
 if(labFlow){
   vertical=(3.6*exp(-12.5*h*h)+.002*exp(-.105*h*h))*pow(outer,3.6);
 }
 float dl=(x*x+metric.x*metric.x*y.z*y.z)*ds/hit.w;
 float optical=dl*(.28+3.8*density)*vertical*edge*pow(4./x,.62);
 float absorbed=1.-exp(-optical);
 float heat=clamp(.945+.171*cell.y,.56,1.29);
 float temp=.844*pow(1.44*metric.w/x,.55)*heat*sqrt(.42+.58*edge);
 if(labFlow)temp*=pow(outer,.20);
 // Broad low-frequency continuum with local spectral slope +1.65.
 // I_nu(obs) = g^3 I_nu(em)(nu/g). Artistic false-colour response.
 vec3 continuum=vec3(.061,.0031,.0058)*pow(hit.w,1.35)*pow(3.6/x,1.65);
 // Restore the earlier warm film response of the spinning disk. Work
 // in the observed temperature, leaving hot blue-shifted filaments intact.
 float kerr=smoothstep(0.,.65,abs(metric.x));
 float ember=kerr*(1.-smoothstep(.52,1.36,temp*hit.w));
 vec3 response=vec3(1.01,.833,.62)+ember*vec3(.086,-.206,-.221);
 continuum*=vec3(1.+.42*ember,1.-.08*ember,1.-.23*ember);
 vec3 emission=(bands(temp*hit.w)*response+continuum)
           *(.94*edge*exp2(1.95*cell.y+.97*cell.x));
 b.energy+=b.transmit*absorbed*emission;
 b.transmit*=1.-absorbed;
}
// Split dense ODE output at a turning point of u (component 0) or
// cos(theta) (component 2). Each piece is then monotone in both variables.
float extremum(Arc f,float h,int k,float slope){
 float t=h*f.p[k]/(f.p[k]-slope);
 for(int j=0;j<2;j++){
   float a=2.*f.c2[k]+t*(6.*f.c3[k]+t*(12.*f.c4[k]+t*(20.*f.c5[k]+30.*t*f.c6[k])));
   if(abs(a)>1.e-20)t=clamp(t-grad(f,t)[k]/a,0.,h);
 }
 return t;
}
float boundary(Arc f,vec2 span,int k,float left,float right,float value){
 float t=mix(span.x,span.y,(value-left)/(right-left));
 for(int j=0;j<3;j++){
   float v=grad(f,t)[k];
   if(abs(v)>1.e-20)t=clamp(t-(at(f,t)[k]-value)/v,span.x,span.y);
 }
 return t;
}
void clipGas(Arc f,int k,float a,float c,vec2 bounds,vec2 span,inout vec2 window){
 if(max(a,c)<bounds.x||min(a,c)>bounds.y){window=vec2(0.);return;}
 if(a<bounds.x||a>bounds.y)window.x=max(window.x,boundary(f,span,k,a,c,clamp(a,bounds.x,bounds.y)));
 if(c<bounds.x||c>bounds.y)window.y=min(window.y,boundary(f,span,k,a,c,clamp(c,bounds.x,bounds.y)));
}
void intersectFlow(Ray r,Arc arc,float h,vec4 end,vec2 phase,inout Beam b) {
 float a=arc.y.z,c=end.z;
 vec2 du=grad(arc,h).xz;
 bvec2 turn=lessThan(arc.p.xz*du,vec2(0.));
 if(!turn.x&&(max(arc.y.x,end.x)<.025||min(arc.y.x,end.x)>1./metric.w))return;
 if(!turn.y&&(min(a,c)>.033||max(a,c)<-.033))return;
 if((a>0.)!=(c>0.)){
   float s=h*a/(a-c);
   for(int l=0;l<2;l++)s-=at(arc,s).z/grad(arc,s).z;
   vec4 p=at(arc,s);
   if(p.x>=.025&&p.x<=1./metric.w){
     vec4 hit=diskPoint(r,arc,s,phase);
     if(b.crossings==0.)b.hit0=hit;else if(b.crossings==1.)b.hit1=hit;
     b.crossings+=1.;
#ifdef RAY_PROBE
     if(channel!=0)b.transmit*=exp(-.085*hit.x*hit.x/(hit.w*max(.0001,abs(grad(arc,s).z))));
#else
     if(channel==8){
       b.energy+=b.transmit*bands(.93*hit.w*pow(metric.w/hit.x,.62));
       b.transmit*=.07;
     }
#endif
   }
 }
#ifdef RAY_PROBE
 if(channel!=0)return;
#endif
 if(channel==8||b.transmit<.0001)return;
 // Integrate only the occupied parts, in past-ray order, including
 // partial cells at the eye, both disc surfaces and both radial edges.
 float radial=turn.x?extremum(arc,h,0,du.x):h;
 float polar=turn.y?extremum(arc,h,2,du.y):h;
 vec3 stops=vec3(min(radial,polar),max(radial,polar),h);
 float qa=r.K-(r.L-r.aE)*(r.L-r.aE);
 float vz2=max(0.,qa+.00117*max(0.,r.base.z));
 float base=4.7*abs(r.base.y)+15.*r.E*r.E;
 float start=0.;
 vec2 prev=arc.y.xz;
 for(int part=0;part<3;part++){
   float stop=stops[part];
   vec2 next=stop==h?end.xz:at(arc,stop).xz;
   vec2 span=vec2(start,stop),window=span;
   clipGas(arc,0,prev.x,next.x,vec2(.025,1./metric.w),span,window);
   if(window.y>window.x)clipGas(arc,2,prev.y,next.y,vec2(-.033,.033),span,window);
   float pos=window.x;
   for(int i=0;i<64;i++){
     if(pos>=window.y||b.transmit<.00015)break;
     // Resolve d(log r) as well as polar motion. A radial ray in the
     // midplane may span the whole luminous annulus in a single ODE step.
     vec2 point=at(arc,pos).xz;
     float rate=grad(arc,pos).x/point.x;
     // Resolve the narrow core even when entering from either face.
     // At five layers dmu <= sqrt(.0024^2 + (.45*mu)^2).
     float verticalRate=labFlow?1./(.000144+5.0625*point.y*point.y):229.5684;
     float stepSize=inversesqrt(max(1.e-20,base+vz2*verticalRate+36.*rate*rate))/float(layers);
     float left=window.y-pos;
     float ds=clamp(stepSize,left/float(64-i),left);
     emitLayer(r,arc,pos+(.5+.90*randomShift)*ds,ds,phase,b);
     pos+=ds;
   }
   if(stop>=h||b.transmit<.00015)break;
   start=stop;prev=next;
 }
}
