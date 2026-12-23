// Pattern coordinates are fixed on the unbent cloth. The deformed view-space
// surface supplies the tangent frame, including the mirrored right glove.
export const evaFinish=String.raw`
uniform sampler2D pressureWeave,transfers;
in vec3 pattern;
#ifdef GLOVE
uniform float handSign;
#endif
const vec3 pressureFabric[11]=vec3[](
  vec3(.971,.971,.94),vec3(.695,.713,.714),vec3(.017,.021,.024),
  vec3(.147,.162,.17),vec3(.48,.529,.584),vec3(.883,.897,.917),
  vec3(.882,.052,.015),vec3(.958,.533,.166),vec3(.992,.966,.884),
  vec3(.046,.052,.062),vec3(.787,.829,.851)
);
float fadedWave(float f) {
  return cos(6.28318531*f)*(1.-smoothstep(.135,.465,fwidth(f)));
}
float softBand(float x,float h,float aa){
  return 1.-smoothstep(max(0.,h-aa),h+aa,abs(x));
}
float transfer(vec2 st,float row){
  float mask=step(max(abs(st.x-.5),abs(st.y-.5)),.5);
  vec2 p=vec2(clamp(st.x,0.,1.),(clamp(st.y,0.,1.)+3.-row)*.25);
  return mask*texture(transfers,p).r;
}
void thermalFabric(vec2 st,vec3 grain,vec3 lint,inout vec3 n,inout vec3 col,
  inout float metal,inout float rough){
  col=pressureFabric[matID];
  bool face=matID==10;
  bool fibres=matID==0||matID==1||matID==8;
  bool hard=matID==4||matID==5||matID==7;
  metal=hard?(matID==4?.82:.93):.003;
  rough=hard?(matID==4?.387:.294):face?.405:fibres?.769:.61;
  vec3 U=dFdx(P),V=dFdy(P);
  vec2 ds=dFdx(st),dt=dFdy(st);
  vec3 d1=cross(V,n),d2=cross(n,U);
  vec3 warp=ds.x*d1+dt.x*d2,weft=ds.y*d1+dt.y*d2;
  warp*=inversesqrt(max(1.e-25,dot(warp,warp)));
  weft*=inversesqrt(max(1.e-25,dot(weft,weft)));
  float mm=1000.*max(length(U),length(V));
  float aa=clamp(mm*.47,.09,.84);
  float fine=1.-smoothstep(.65,2.3,mm);
  vec2 q=pattern.xy;
  int cut=int(pattern.z+.5);
  float fibre=fibres?1.:0.;
  float ink=0.;
  vec3 dye=vec3(.973,.937,.839);
  float seam=1.,bump=0.;
  vec2 yarnUV=st;
  #ifdef GLOVE
  if(cut>0){
    // Seam allowance and lock stitches are sized in millimetres, so gaps
    // remain visible when the palm folds. Hold the row on the actual tape.
    vec2 size=cut==1?vec2(306.,13.9):cut==2?vec2(97.,36.):
      cut==3?vec2(21.4,29.8):cut==4?vec2(12.4,24.2):
      cut==6?vec2(29.,14.):cut==7?vec2(39.,13.):vec2(290.,6.9);
    yarnUV=q*size*.01;
    vec2 edges=min(q,1.-q)*size;
    float d=min(edges.x,edges.y);
    float along=edges.x<edges.y?q.y*size.y:q.x*size.x;
    float row=d-(cut==1?2.37:cut==2?1.87:cut==3?2.32:cut==4?1.93:1.72);
    float punch=softBand(row,.61,aa);
    float stitch=fine*softBand(row,.329,aa)*softBand(fract(along*.298)-.5,.317,.097);
    fibre=1.; rough=.763;
    seam=.605+.395*smoothstep(.28,cut==3?3.12:2.12,d);
    if(cut==1){
      col=vec3(.038,.048,.065);
      vec2 band=vec2((q.x-.527)*handSign*6.5+.5,(q.y-.5)*1.6+.5);
      ink=transfer(band,handSign<0.?1.:0.);
      stitch*=.64;
    }else if(cut==2){
      col=vec3(.555,.566,.558);
    }else if(cut==3||cut==6){
      col=cut==3?vec3(.838,.855,.842):vec3(.799,.821,.815);
      fibre=.78; rough=.682;
      float welt=softBand(d-1.55,.32,aa);
      seam*=1.-.24*welt;
      bump+=.093*welt;
    }else if(cut==4){
      float tack=softBand(q.y-.289,.053,.026)+softBand(q.y-.707,.053,.026);
      stitch+=.76*tack*smoothstep(.84,1.65,edges.x);
      stitch*=.68;
    }else if(cut==7){
      float gathered=sin(q.y*9.424778);
      seam*=.471+.529*pow(abs(gathered),.65);
      col=vec3(.781,.76,.705);
      stitch=0.;punch=0.;
    }else{
      seam=.59+.41*smoothstep(.27,2.82,d);
      stitch=0.;punch=0.;
    }
    col=mix(col*seam*(1.-.306*punch),vec3(1.,.969,.854),stitch);
    bump+=stitch*.32-punch*.143-.38*(1.-seam);
  }else if(matID==0){
    // Four flexible darts join the broad metacarpal to the finger tubes.
    // Their grooves continue across the shared knuckle triangles.
    float x=q.x+.43*cos(.28*q.y+.3*q.x);
    float f=abs(fract((x+.4)/27.72)-.5)*27.72;
    float y=q.y+.043*(q.x-11.)+.0041*(q.x-6.)*(q.x-6.);
    float edge=min(10.84-f,min(y-71.8,116.2-y)*.84);
    float seamLine=softBand(edge,.83,aa);
    float needle=softBand(edge-1.32,.393,aa)*fine*softBand(fract(q.y*.279)-.5,.334,.082);
    float inset=smoothstep(-.48,1.83,edge);
    float joint=softBand(y-88.-2.12*cos(.35*x),1.23,.88);
    float folds=softBand(y-94.-1.54*cos(.23*x),1.52,.96);
    col*=1.-.065*inset-.298*seamLine-.127*joint-.092*folds;
    col=mix(col,vec3(1.,.963,.849),needle);
    bump+=.38*inset-.39*seamLine+.21*needle-.374*joint-.29*folds;
  }
  #else
  if(cut==11){
    ink=transfer(vec2(q.x,1.-q.y),2.);
  }else if(cut==12){
    ink=transfer(q,3.);
    dye=vec3(.012,.017,.025);
  }
  #endif
  vec4 textile=texture(pressureWeave,yarnUV*1.25)-.5;
  float twill=fadedWave(35.*yarnUV.x+.47*yarnUV.y)*fadedWave(38.*yarnUV.y);
  float scratch=fadedWave(197.6*st.y+.1*st.x);
  float grainLevel=(hard?.021:.047)*grain.x+(hard?.052:.093)*lint.z;
  col=mix(col,dye,ink);
  col*=clamp(1.+fibre*(.872*textile.z+.104*textile.w+.041*twill)+grainLevel,.55,1.42);
  vec3 texel=(grain+.66*lint);
  vec3 rib=warp*textile.x+weft*textile.y;
  float dx=dFdx(bump),dy=dFdy(bump);
  float det=abs(dot(d1,U));
  vec3 slope=(dx*d1+dy*d2)*(.001/max(det,1.e-12));
  slope*=inversesqrt(1.+5.4*dot(slope,slope));
  n=normalize(n+(matID==0?.485:.354)*fibre*rib+.018*texel-slope+
      (hard?.029*scratch:0.)*weft);
  if(hard)rough+=.051*lint.x+.035*scratch;
}
vec3 fabricLight(vec3 n,vec3 V,vec3 L,vec3 c,float metal,float rough){
  float nv=clamp(dot(n,V),.0001,1.);
  float nl=dot(n,L);
  vec3 R=reflect(-V,n);
  // The wide soft source is the reflective visor and white neck ring.
  // Two strip reflections break up the sheen on the polished bearing.
  float edge=pow(1.-nv,4.);
  float high=1.-smoothstep(.028,.186,abs(R.y-.57-.139*R.x));
  float low=1.-smoothstep(.016,.091,abs(R.y+.316+.182*R.x));
  float bounce=max(0.,.43+.57*R.z);
  float silhouette=pow(1.-nv,2.7);
  float wool=(matID==0||matID==1||matID==8)?1.:0.;
  #ifdef GLOVE
  if(matID==10)wool=.73;
  #endif
  vec3 incoming=mix(vec3(.324,.439,.576),vec3(.924,.95,1.),.5+.5*n.y);
  vec3 lining=(.065+.169*bounce)*incoming;
  vec3 shell=(.38*high+.73*low)*mix(vec3(.49,.65,1.),vec3(1.,.75,.53),blueShift<.5?.64:.08);
  vec3 reflective=(lining+shell)*mix(vec3(.043+.27*edge),c,metal);
  float cloth=.106+.108*max(0.,n.z)+.076*max(0.,n.y);
  float nap=pow(max(0.,dot(n,normalize(L+V))),6.);
  return reflective+c*cloth*(1.-metal)*incoming+
     c*wool*(.062*nap+(.105+.26*max(0.,nl))*silhouette);
}
`;

