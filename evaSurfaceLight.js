// All vectors are in the transported observer frame. For the two close
// reflection volumes convert to metres in the station frame before tracing.
import {reflection} from './evaReflection.js';
export const environment=/* glsl */`
${reflection}
uniform mat3 shipAxes;
uniform vec3 shipOrigin,jetDirection;
uniform vec4 sun,cool,fill,leak,lamp,lighting,room,work,blast,shadowCone;
uniform vec2 busLeds;
float streak(float d,float width,float blur){
 float s=width+blur;
 return (width/s)*exp(-d*d/(s*s));
}
// Parallax-corrected reflection inside the airlock. Ray/liner intersection
// followed by the five banks of lights and the three hoops on each bank.
vec3 liner(vec3 p,vec3 r,float blur){
 vec3 q=p-vec3(8.,-.148,1.84);
 float a=max(.00001,dot(r.xy,r.xy));
 float b=dot(q.xy,r.xy);
 float h=b*b-a*(dot(q.xy,q.xy)-1.899);
 float t=(-b+sqrt(max(0.,h)))/a;
 vec3 wall=q+max(0.,t)*r;
 float w=.006+blur*clamp(t,.23,3.8);
 float angle=atan(wall.x,-wall.y);
 float slit=fract((angle-.8347)*.7957747+.5)-.5;
 float along=fract((wall.z-.984)/1.089+.5)-.5;
 float panels=1.-smoothstep(.36,.41+w,abs(along));
 float source=streak(slit*1.732,.036,w)*panels;
 float hoop=streak(.5-abs(along),.026,w*.61);
 float body=smoothstep(.29-w,.48+w,wall.z)*(1.-smoothstep(3.49-w,3.66+w,wall.z));
 body*=step(.0,h)*smoothstep(-.24,.01,t);
 vec3 rear=mix(vec3(.018,.027,.042),vec3(.22,.23,.24),smoothstep(.18,.69,r.z));
 vec3 metal=vec3(.215,.259,.299)*(.89+.29*r.y-.62*hoop)+vec3(2.2,3.27,4.04)*source;
 return mix(rear,metal,body);
}
vec3 discImage(vec3 r,float blur){
 return stellarReflection(r,blur)*1.54;
}
vec3 deckImage(vec3 p,vec3 r,float blur){
 // Reflect the broad pressure hull and its thin gallery bands in the
 // fittings. A cylindrical proxy gives these bands finite parallax.
 vec3 h=p-vec3(49.,11.,-3.);
 float t=-dot(h.xy,r.xy)/max(.00001,dot(r.xy,r.xy));
 vec3 ray=h+r*max(0.,t);
 float width=blur*max(1.,t);
 float radius=17.8-.071*abs(ray.z);
 float a=(1.-smoothstep(radius-width,radius+width,length(ray.xy)))*smoothstep(0.,1.,t);
 a*=1.-smoothstep(86.,106.,abs(ray.z));
 float gap=abs(fract(ray.z/34.+.5)-.5)*34.;
 vec3 radiance=vec3(.34,.268,.183)*a*(1.05-.33*r.y-.67*streak(gap-15.,2.,width));
 radiance+=vec3(.46,.747,1.)*(1.67*a*streak(gap-12.1,.67,width));
 // The pair of low guide lights is fixed to the travelling rail.
 float s=(-1.225-p.y)/min(-.001,r.y);
 vec2 ground=p.xz+s*r.xz;
 float deck=smoothstep(.02,.12,s)*smoothstep(.01,.2,-r.y)*(1.-smoothstep(8.1,9.3,abs(ground.x-4.)));
 float spread=blur*max(.03,s);
 float guide=streak(abs(ground.y-.632)-.534,.018,spread);
 radiance+=vec3(.45,.72,.92)*deck*(guide*lighting.z+.088*streak(ground.y-.632,.629,spread));
 return radiance;
}
`;
export const photometry=/* glsl */`
struct Finish {
 vec3 n,t,b,v,diffuse,f0;
 float nv,rough,brush;
};
float pow5(float x){float x2=x*x;return x2*x2*x;}
// Anisotropic GGX with a height-correlated visibility term. Source angle
// broadens both slope distributions and suppresses subpixel highlights.
vec3 shadeLight(Finish f,vec3 l,float angle){
 float nl=dot(f.n,l);
 if(nl<=0.)return vec3(0.);
 vec3 h=normalize(f.v+l);
 float nh=clamp(dot(f.n,h),0.,1.),vh=clamp(dot(f.v,h),0.,1.);
 vec2 alpha=f.rough*vec2(1.-.63*f.brush,1.+.96*f.brush);
 alpha=sqrt(alpha*alpha+angle*angle);
 vec2 slope=vec2(dot(f.t,h),dot(f.b,h))/alpha;
 float q=dot(slope,slope)+nh*nh;
 float D=1./(3.141593*alpha.x*alpha.y*q*q+.0000001);
 vec2 rv=alpha*vec2(dot(f.t,f.v),dot(f.b,f.v));
 vec2 rl=alpha*vec2(dot(f.t,l),dot(f.b,l));
 float G=.5/max(.001,nl*sqrt(f.nv*f.nv+dot(rv,rv))+f.nv*sqrt(nl*nl+dot(rl,rl)));
 vec3 F=f.f0+(1.-f.f0)*pow5(1.-vh);
 return nl*(f.diffuse+F*(D*G));
}
vec3 illuminate(Finish f,vec3 p,float hull,float local,float hand,float metal,float glass){
 vec3 localP=shipAxes*(p-shipOrigin),localN=shipAxes*f.n;
 vec3 refl=reflect(-f.v,f.n),localR=shipAxes*refl;
 // A detached anchor can be close to the helmet and far from the vessel.
 // It must keep receiving the wrist lamp without reflecting the lost deck.
 float offDeck=smoothstep(13.,34.,length(localP));
 float core=offDeck*smoothstep(5.,18.,length(p));
 float cabin=frustumData.z*(1.-core);
 float bay=frustumData.w*(1.-core);
 float key=hull*mix(local,1.,max(core,max(cabin,bay)));
 float sky=clamp(.55+.32*localN.y+.21*localN.z,0.,1.);
 float ambient=mix(lighting.x,.48,core);
 float aw=clamp(.12+.82*ambient+.081*room.w,.12,1.);
 float occlusion=mix(local,1.,core);
 float ao=(.64+.36*occlusion)*(.39+.61*hull);
 vec3 bounce=mix(vec3(.021,.024,.033),vec3(.103,.153,.23),sky);
 vec3 hdr=f.diffuse*bounce*aw*ao;
 // Reflections are view dependent but anchored in the ship and disc frames.
 float blur=.018+.71*f.rough;
 float skyr=smoothstep(-.43,.74,localR.y);
 vec3 env=mix(vec3(.006,.009,.017),vec3(.095,.156,.238),skyr);
 env+=vec3(.165,.283,.457)*streak(localR.y-.27,.134,blur);
 env+=vec3(.322,.204,.134)*streak(localR.y+.68,.143,blur);
 env+=discImage(refl,blur)*(.17+.83*key)*(1.+.29*glass);
 if(offDeck<1.)env+=deckImage(localP,localR,blur)*(1.-offDeck);
 if(cabin>0.)env=mix(env,liner(localP,localR,blur)*1.54,cabin);
 vec3 reflectance=mix(f.f0,vec3(.96),pow5(1.-f.nv));
 hdr+=env*reflectance*(.315+.602*aw+.261*glass)*ao*(1.-.83*f.rough);
 // The thermal coating is less diffuse than the high-albedo cabin enamel.
 float coat=mix(1.,.64,core*(1.-metal)*smoothstep(.21,.51,f.diffuse.r));
 hdr+=shadeLight(f,sun.xyz,.092)*vec3(1.,.695,.462)*sun.w*.92*coat*key;
 hdr+=shadeLight(f,cool.xyz,.142)*vec3(.405,.668,1.03)*cool.w*(.52+.48*key);
 hdr+=shadeLight(f,fill.xyz,.126)*vec3(.54,.72,1.)*fill.w*(.46+.54*ao)*(1.-.41*core);
 // Keep the reflected edges of the rail and the steps in the same frame
 // as the diffuse bounce. No lamp casts onto the remote modules.
 if(core<1.){
   vec3 L=leak.xyz-p;
   if(leak.w>.0001)hdr+=shadeLight(f,normalize(L),.138)*vec3(1.,.156,.058)*leak.w/(.43+dot(L,L));
   L=room.xyz-p;
   if(room.w>.0001){
     hdr+=shadeLight(f,normalize(L),.15)*vec3(.866,.934,1.)*room.w*(.19+.81*local)/(.66+dot(L,L));
     // Evaluate the two wall strips at their closest points along the lock.
     float z=clamp(localP.z,2.57,5.06);
     vec3 port=vec3(6.83,.374,z)-localP;
     vec3 starboard=vec3(9.13,-.71,z)-localP;
     vec3 rim=shadeLight(f,normalize(transpose(shipAxes)*port),.102)*vec3(.072,.182,.335)/(.153+dot(port,port));
     rim+=shadeLight(f,normalize(transpose(shipAxes)*starboard),.128)*vec3(.301,.159,.075)/(.142+dot(starboard,starboard));
     hdr+=rim*room.w*(.52+.48*local);
   }
   L=work.xyz-p;
   hdr+=shadeLight(f,normalize(L),.138)*vec3(1.,.852,.681)*work.w*(.143+.857*local)/(.155+dot(L,L));
   if(bay>.001){
     // The fault annunciator and live indicator light their own edges.
     // Both feeds share the intensity of the actual switchbank meshes.
     vec3 led=localP-vec3(-4.60,-.103,.206);
     vec3 d=vec3(.14,.078,.044)-led;
     vec3 e=vec3(.14,.039,.044)-led;
     float rad2=min(dot(d,d),dot(e,e));
     if(rad2<.0196){
       vec3 axis=normalize(transpose(shipAxes)*mix(d,e,busLeds.y));
       vec3 flux=vec3(1.,.054,.009)*busLeds.x+vec3(.013,1.,.46)*busLeds.y;
       float rr=mix(dot(d,d),dot(e,e),busLeds.y);
       hdr+=flux*shadeLight(f,axis,.263)*(.00021/(.00044+rr))*bay*(1.-smoothstep(.003,.0196,rr));
     }
   }
   if(lamp.w>.0001){
     float falloff=smoothstep(.53,.94,dot(direction,-f.v));
     hdr+=shadeLight(f,normalize(lamp.xyz-p),.117)*vec3(.857,.925,1.)*lamp.w*falloff/(.29+dot(p,p));
   }
 }
 hdr*=hand;
 // Hot fragments radiate into the adjacent rail, tether and fusible link.
 // A finite emitting radius keeps the response bounded at the break.
 if(blast.w>.0001){
   vec3 d=blast.xyz-p;
   float rr=dot(d,d);
   float facing=dot(-d,jetDirection)*inversesqrt(max(.00001,rr));
   vec3 emission=vec3(1.,.312,.062)*blast.w*(.36+.88*smoothstep(-.45,.91,facing));
   float angular=.235*inversesqrt(.081+rr);
   vec3 flux=shadeLight(f,normalize(d),.081+angular);
   float visible=blast.w>.008?flashVisibility(p):1.;
   hdr+=emission*(flux*(4.06*visible)+f.diffuse*.245+f.f0*.11)/(.127+rr);
 }
 return hdr;
}`;
