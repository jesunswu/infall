// Close-focus helmet rim and polycarbonate shell. Only the reflections and
// veiling glare use the reduced HDR image. Rays through clear glass keep
// their original lensed direction. Off-axis eye relief follows the gaze.
uniform vec4 eye;
uniform vec3 breathFilm;
uniform sampler2D flaws;
float bellV(float a,float w){return exp(-a*a/(w*w));}
vec3 helmet(vec3 surface){
  vec2 ndc=vUv*2.-1.;
  float aspect=frame.x/frame.y;
  vec2 q=ndc*vec2(.955,.951)+eye.xy;
  q+=vec2(.015*eye.w*q.y,-.02*eye.w*q.x+.017);
  q.x*=1.-.022*q.y;
  float r=pow(dot(pow(abs(q),vec2(2.84)),vec2(1.)),1./2.84);
  float side=smoothstep(.24,1.,abs(q.x));
  float edge=smoothstep(.52,1.03,r);
  float lower=smoothstep(.41,1.03,-q.y);
  float phase=atan(q.y,q.x);
  float aa=max(1./frame.y,.00033);
  vec2 plate=q*vec2(1.,1./aspect);
  vec2 normalUV=q/(.92+sqrt(1.+dot(q,q)));
  vec3 normal=normalize(vec3(q.x*.89,q.y*.66,1.07-.37*dot(normalUV,normalUV)));
  vec3 reflection=reflect(normalize(vec3(ndc.x*.56,ndc.y*.36,-1.)),normal);
  vec2 sampleUV=.5-.44*reflection.xy+.041*eye.xy;
  vec3 environment=texture(veil,sampleUV).rgb;
  vec3 offAxis=texture(wide,vec2(.5)+.55*(vUv-.5)+vec2(.014*eye.z,.069)).rgb;
  vec3 glaze=min(vec3(2.),mix(offAxis,environment,.6));
  float f=pow(1.-max(0.,normal.z),3.);
  float incidence=dot(glaze,vec3(.33,.52,.15));
  vec3 pane=surface*(1.-.073*edge);
  // Faint return through the two refracting surfaces of the faceplate.
  pane+=glaze*(.007*edge+f*.037)*vec3(.72,.884,1.);
  if(r>.61) {
    vec2 coords=vec2(phase*1.45,r*1.55);
    vec3 irregular=texture(flaws,plate*.68).rgb-.5;
    vec3 scratches=texture(flaws,coords*vec2(.8,5.3)+irregular.rg*.012).rgb;
    float lines=pow(smoothstep(.69,.96,scratches.g),2.);
    float motes=smoothstep(.86,.97,texture(flaws,plate*3.24+irregular.rg*.075).r);
    float scratchLight=(.009*lines+.042*motes)*smoothstep(.61,.96,r);
    pane+=scratchLight*(vec3(.2,.32,.43)+glaze*2.5)*(.34+.68*edge);
    // Exhaled moisture lingers along the chin and the cooler lateral seal.
    float humidity=breathFilm.x*(.27+.73*breathFilm.y);
    float wet=humidity*lower*(.59+.41*side);
    wet*=smoothstep(.56,1.,r)*clamp(.81+irregular.x+irregular.y*.72,0.,1.3);
    vec3 fogColor=vec3(.037,.062,.087)+.27*texture(veil,vUv).rgb+.10*glaze;
    pane=mix(pane,fogColor,wet*.73);
    // Anti-reflection coating and the slightly out-of-focus front gasket.
    float film=bellV(r-.94,.029);
    pane+=edge*edge*(.037*film+.058*bellV(r-.971,.007))*(.047+glaze*.57)*vec3(.65,.8,1.);
    if(r>.915){
      float radial=r+.0011*irregular.x;
      float reveal=1.-smoothstep(1.04,1.17,r);
      vec3 skyBounce=texture(veil,clamp(.5+q*.49,vec2(.04),vec2(.96))).rgb;
      vec3 light=vec3(.03,.048,.073)+.36*min(vec3(1.5),skyBounce)+.29*glaze;
      float frown=.3+.7*abs(cos(1.54*phase+.4*eye.w+.31));
      vec3 alloy=mix(vec3(.653,.84,1.07),vec3(1.05,.627,.236),smoothstep(.03,.43,glaze.r-glaze.b+.09));
      float focus=.009+aa;
      float seam=.27*bellV(radial-.994,focus)
        +.09*bellV(radial-1.015,focus*1.36)
        +.21*bellV(radial-1.042,focus*.85)
        +.023*bellV(radial-1.088,.034);
      float knurl=.5+.5*cos(phase*117.+.8*sin(6.*phase));
      float bedding=.014+(.021+.033*knurl)*smoothstep(1.04,1.10,radial);
      vec3 rim=light*(bedding+seam*frown)*alloy*reveal;
      rim+=(vec3(.075,.092,.124)+skyBounce*.46)*bellV(radial-.984,.004+aa)*(.14+.27*side);
      rim+=.26*bellV(radial-1.051,.005+aa)*vec3(.32,.145,.047)*(.19+incidence)*frown;
      rim+=.15*bellV(radial-1.076,.009+aa)*light*(.34+.66*knurl)*reveal;
      float tube=smoothstep(.949,.984,r)*exp(-max(0.,r-.984)*19.);
      pane+=tube*(.026+.023*side)*glaze*alloy;
      pane=mix(pane,rim,smoothstep(.968,1.004,radial));
      pane+=reveal*light*.033*bellV(radial-1.022,.038)*(.23+.77*side);
    }
  }
  return pane;
}
