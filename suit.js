import {
  Group, Scene, Vector3, Vector4, Matrix4, Euler, Quaternion, PerspectiveCamera, GLSL3, RawShaderMaterial,
  WebGLRenderTarget, HalfFloatType, LinearFilter, NoBlending, NormalBlending, Mesh, LatheGeometry, Vector2, Float32BufferAttribute
} from 'three';
import {makeGlove} from './glove.js';
import {makeSleeve} from './sleeve.js';
import {smooth} from './shot.js';
import {properPose,padPlane,padCentre} from './properBody.js';
import {lowerArm} from './gaze.js';
const vertexShader=`
precision highp float;
precision highp int;
uniform mat4 modelViewMatrix,projectionMatrix;
uniform mat3 normalMatrix;
uniform int slot;
in vec3 position,normal;
in vec2 uv;
in vec2 grades;
#ifdef GLOVE
in vec4 rig;
uniform mat4 bones[16];
uniform vec3 pads[15];
#ifdef PROPER_BODY
uniform vec4 flex[5],touchPlane;
uniform vec3 touchCentre;
uniform float pressure;
out vec4 tipCoord;
#endif
float occlusion(vec3 p,vec3 n,int j){
  vec3 a=pads[j],line=pads[j+1]-a;
  vec3 D=a+line*clamp(dot(p-a,line)/max(.00002,dot(line,line)),0.,1.)-p;
  float dist=max(.004,length(D));
  float cover=1.-smoothstep(.014,.041,dist);
  return cover*(.18+.82*max(0.,dot(n,D)/dist));
}
#endif
out vec2 fabric;
out vec3 N,P;
out float ambient;
flat out int matID;
void main(){
  vec3 p=position,n=normal;
  ambient=grades.y;
  #ifdef GLOVE
    mat4 skin=bones[int(rig.x)]*(1.-rig.z)+bones[int(rig.y)]*rig.z;
    skin=mat4(1.)*(1.-rig.w)+skin*rig.w;
    p=(skin*vec4(p,1.)).xyz;
    n=mat3(skin)*n;
    // Capsule contacts follow the skinned knuckles as the glove closes.
    float occ=0.;
    int current=(int(rig.x)+2)/3;
    int other=(int(rig.y)+2)/3;
    vec3 nn=normalize(n);
    #ifdef PROPER_BODY
      tipCoord=vec4(0.);
      if(current>0){
        vec4 f=flex[current-1];
        float q=(position.y-f.x)/f.y;
        const float axisX[5]=float[](.042,.0138,-.0146,-.0406,.037);
        tipCoord=vec4(1000.*vec3(position.x-axisX[current-1],(q-.89)*f.y,position.z),q);
        float hinge=current==5?.49:.447;
        float d=q-hinge;
        float groove=exp(-d*d*810.);
        // Offset the compressed fibres along the joint bisector. Without
        // a longer easing interval, the inner lining folds through itself
        // when the padded index bends tightly against the thumb.
        float inside=0.;
        if(current<5&&abs(d)<.22){
          vec4 centreZ=vec4(0.,.002,.001,-.003);
          float inward=max(0.,centreZ[current-1]-position.z);
          inside=smoothstep(.003,.014,inward);
          int proximal=3*current-2;
          vec3 tangent=normalize(bones[proximal][1].xyz+bones[proximal+1][1].xyz);
          float ease=smoothstep(-.104,.104,d)-smoothstep(-.218,.218,d);
          p+=tangent*(2.*sin(.5*f.w)*inward*ease*smoothstep(.35,.83,f.w));
        }
        // Gather the inside of a bent digit, pull the outside taut.
        float pleat=groove*sin(113.*d+position.x*79.)*min(1.,f.w)*(1.-.68*inside);
        float bend=(1.-smoothstep(.08,.21,abs(q-.028)))*min(f.z,1.);
        float tension=sin(137.*q+position.x*141.)*bend;
        p+=nn*(.00057*pleat+.00029*tension)*rig.w;
        ambient*=1.-.15*abs(pleat)-.054*abs(tension);
        if(pressure>0.&&(current==1||current==5)&&q>.65) {
          // Constrain each overcap to its own half-space. The common flat
          // patch grows as the glove lining yields under continued flexion.
          vec3 facing=touchPlane.xyz*(current==1?1.:-1.);
          float gap=dot(p-touchCentre,facing);
          float edge=1.-smoothstep(.019,.029,length(p-touchCentre));
          float indent=max(0.,-gap)*edge;
          p+=facing*indent;
          float load=edge*(1.-smoothstep(-.00022,.00136,gap))*smoothstep(0.,.19,pressure);
          nn=normalize(mix(nn,-facing,load*.94));
          n=nn;
          ambient*=1.-.38*load;
        }
      }
    #endif
    for(int f=0;f<5;f++){
      float part=(current==f+1?1.-rig.z:0.)+(other==f+1?rig.z:0.);
      float strength=1.-part*rig.w;
      if(strength<.001)continue;
      occ+=strength*max(occlusion(p,nn,f*3),occlusion(p,nn,f*3+1));
    }
    ambient*=1.-.31*min(1.4,occ);
    matID=int(grades.x+.5);
  #else
    matID=slot;
    if(ambient<=0.)ambient=1.;
  #endif
  P=(modelViewMatrix*vec4(p,1.)).xyz;
  N=normalMatrix*n;
  gl_Position=projectionMatrix*vec4(P,1.);
  fabric=uv;
}`;
const fragmentShader=`
precision highp float;
precision highp int;
uniform vec3 hot,ice,bounce;
uniform float flux,blueShift;
uniform sampler2D wrinkles;
#ifdef UPPER
uniform float jointMix;
#endif
in vec3 N,P;
#ifdef PROPER_BODY
#ifdef GLOVE
in vec4 tipCoord;
#endif
uniform vec4 blockers[6];
float shadowing(vec3 toward) {
  float shadow=0.;
  for(int i=0;i<6;i++){
    vec4 b=blockers[i];
    if(b.w<=0.)continue;
    vec3 gap=b.xyz-P;
    float s=dot(gap,toward);
    float separation=length(gap-s*toward);
    float width=.009+.18*max(0.,s);
    float near=smoothstep(b.w*.57,b.w*1.64,s);
    shadow=max(shadow,near*(1.-smoothstep(b.w-width,b.w+width,separation)));
  }
  return 1.-.68*shadow;
}
#endif
in vec2 fabric;
in float ambient;
flat in int matID;
out vec4 frag;
const vec3 surfaces[10]=vec3[](
 vec3(.82,.806,.733),vec3(.50,.49,.437),vec3(.025,.029,.034),
 vec3(.175,.177,.170),vec3(.30,.32,.355),vec3(.62,.665,.698),
 vec3(.53,.034,.012),vec3(.73,.32,.068),vec3(.97,.887,.671),vec3(.064,.07,.079)
);
vec3 shade(vec3 n,vec3 L,vec3 V,vec3 tint,vec3 col,float metal,float rough){
  vec3 H=normalize(L+V);
  float nl=dot(n,L),nv=max(.01,dot(n,V)),nh=max(0.,dot(n,H));
  float m=rough*rough;
  float denom=(nh*nh*(m*m-1.)+1.);
  vec3 F0=mix(vec3(.045),col,metal);
  vec3 F=F0+(1.-F0)*pow(1.-max(0.,dot(V,H)),5.);
  float d=m*m/(3.14159*denom*denom);
  float wrap=max(0.,(nl+.235)/1.235);
  vec3 spec=F*d*wrap/(4.*max(.16,nv)*max(.21,nl));
  float fiber=pow(1.-min(1.,nv),3.9)*(.11+max(0.,nl))*.53;
  vec3 cloth=col*(wrap*.63+fiber);
  return tint*((1.-metal)*cloth+min(vec3(7.),spec));
}
void main(){
  vec3 n=normalize(N);
  vec3 view=normalize(-P);
  vec2 st=fabric;
  float weave=sin(st.x*378.+1.5*sin(21.*st.y))*sin(st.y*602.);
  float rib=sin(st.y*439.2+.28*sin(20.*st.x));
  float alias=smoothstep(.0003,.009,max(length(dFdx(st)),length(dFdy(st))));
  vec3 fuzz=texture(wrinkles,st*.83).rgb-.5;
  vec3 flock=texture(wrinkles,st*4.12).rgb-.5;
  bool hard=matID==4||matID==5||matID==7;
  bool fabricMat=matID==0||matID==1||matID==8||matID==9;
  float metal=hard?.93:.015;
  float rough=hard?(matID==4?.38:.265):(fabricMat?.79:.5);
  vec3 color=surfaces[matID];
  color*=clamp(1.+.34*fuzz.x+.51*flock.y, .53,1.33);
  if(fabricMat)color*=(1.+(.17*weave+.18*rib)*(1.-alias));
  n=normalize(n+(hard?.035:.165)*(fuzz+.76*flock+vec3(.3*weave,.21*rib,0.)*(1.-alias)));
  vec3 a=normalize(hot-P*.77);
  vec3 b=normalize(ice-P*.70);
  #ifdef PROPER_BODY
  a=normalize(hot);b=normalize(ice);
  float scuff=smoothstep(.27,.46,abs(flock.x+.31*fuzz.g))*smoothstep(.04,.43,abs(fuzz.b));
  rough+=scuff*(hard?.085:.036);
  color=mix(color,color*vec3(1.08,1.05,.976),scuff);
  #ifdef GLOVE
  // Shallow ridges on the moulded pads, in unbent finger coordinates.
  // Derivative filtering keeps the narrow tread stable during flexion.
  float path=(tipCoord.y+.014*tipCoord.x*tipCoord.x+.23*tipCoord.z)*.38;
  float span=1.-smoothstep(.22,.58,fwidth(path));
  float mould=span*smoothstep(.794,.835,tipCoord.w)*(1.-smoothstep(.977,1.,tipCoord.w));
  float tread=sin(6.283185*path);
  float grip=mould*smoothstep(-.4,.94,tread);
  color*=1.+.123*grip;
  rough+=.062*grip;
  vec3 ribAxis=dFdx(path)*dFdx(P)+dFdy(path)*dFdy(P);
  n=normalize(n+.076*mould*cos(6.283185*path)*ribAxis*inversesqrt(dot(ribAxis,ribAxis)+1.e-12));
  #endif
  #endif
  vec3 key=mix(vec3(1.,.565,.213),vec3(.49,.695,1.05),blueShift);
  #ifdef PROPER_BODY
  vec3 l=shade(n,a,view,key*1.22*shadowing(a),color,metal,rough);
  l+=shade(n,b,view,vec3(.57,.745,1.)*.93*shadowing(b),color,metal,rough);
  #else
  vec3 l=shade(n,a,view,key*1.22,color,metal,rough);
  l+=shade(n,b,view,vec3(.57,.745,1.)*.93,color,metal,rough);
  #endif
  l+=shade(n,normalize(bounce),view,vec3(.15,.175,.218),color,metal,rough);
  l+=color*(.026+.025*n.y)*vec3(.81,.93,1.21);
  float rim=pow(1.-clamp(dot(n,view),.0,1.),4.);
  l+=.085*rim*vec3(.69,.83,1.)*(.4+metal);
  float ao=clamp(ambient,.1,1.);
  frag=vec4(flux*l*ao*ao,1.);
  #ifdef UPPER
  frag.a=jointMix;
  #endif
}`;

// Each take begins and ends out of frame. Wrist position is in metres from
// the eyes. The last five columns describe hand yaw, reach, axial twist,
// finger flexion and splay. The left and right arm are never phase copies.
const takes=[
  [-1,[
    [-1,.266,-.241,.49,24,26,13,.19,.62],
    [1,.254,-.214,.50,22,30,17,.21,.56],
    [4.1,.249,-.288,.54,15,46,24,.24,.33],
    [7.2,.31,-.467,.43,28,47,11,.19,.42]]],
  [-1,[
    [19.2,.32,-.49,.35,27,45,19,.46,.37],
    [21.72,.28,-.287,.43,22,41,16,.41,.46],
    [22.91,.226,-.238,.488,17,40,12,.28,.72],
    [23.65,.181,-.162,.473,18,27,-12,.16,.87],
    [24.16,.168,-.114,.436,16,22,-26,.34,.65],
    [24.75,.178,-.129,.423,18,24,-31,.59,.52],
    [25.69,.22,-.144,.50,20,31,7,.122,.88],
    [26.34,.185,-.151,.554,29,53,18,.032,1.],
    [26.94,.171,-.177,.544,36,57,26,.49,.71],
    [28,.224,-.282,.462,33,48,19,.38,.56],
    [30,.331,-.54,.41,16,42,6,.31,.61]]],
  [1,[
    [35.05,.38,-.50,.34,44,46,30,.31,.58],
    [36.85,.318,-.252,.395,15,25,14,.38,.44],
    [37.44,.287,-.186,.491,14,32,17,.22,.85],
    [38.07,.211,-.117,.547,28,46,22,.023,1.],
    [38.56,.144,-.074,.555,52,43,38,.045,.99],
    [38.99,.131,-.102,.542,54,40,39,.84,.53],
    [39.36,.139,-.135,.493,35,38,32,.94,.39],
    [40.04,.23,-.196,.467,3,41,-13,.35,.66],
    [41.29,.351,-.255,.448,21,42,14,.23,.68],
    [42.75,.49,-.53,.32,33,44,0,.37,.63]]],
  [-1,[
    [43.31,.40,-.54,.36,36,50,0,.46,.43],
    [45.03,.312,-.281,.425,18,44,-16,.52,.43],
    [45.96,.265,-.20,.442,21,26,14,.18,.88],
    [46.33,.183,-.106,.387,49,18,8,.2,.76],
    [46.65,.089,-.016,.343,69,9,-11,.075,.93],
    [46.97,.084,-.023,.355,68,15,-6,.096,.81],
    [47.23,.155,-.051,.429,35,32,12,.15,.86],
    [47.47,.22,-.062,.466,19,37,-5,.19,.68],
    [48.22,.295,-.109,.464,7,22,-12,.41,.65],
    [49.12,.313,-.143,.471,6,19,12,.11,.86],
    [50.14,.25,-.181,.453,24,27,11,.47,.65],
    [51.66,.295,-.31,.453,31,42,21,.39,.67],
    [53.19,.394,-.54,.333,27,56,11,.5,.52]]],
  [1,[
    [45.29,.464,-.496,.43,41,42,23,.48,.61],
    [46.6,.37,-.257,.434,20,31,3,.35,.59],
    [47.2,.296,-.164,.484,8,42,-12,.24,.81],
    [48.04,.22,-.117,.526,19,39,13,.115,.93],
    [48.53,.172,-.079,.54,20,47,26,.103,.86],
    [49.13,.122,-.102,.52,35,39,17,.58,.77],
    [49.58,.173,-.114,.488,20,36,20,.42,.7],
    [50.29,.268,-.217,.43,-4,52,-2,.19,.73],
    [51.97,.416,-.56,.382,4,44,-14,.36,.52]]],
  [-1,[
    [54.2,.418,-.512,.31,32,33,24,.52,.71],
    [55.44,.257,-.24,.439,22,32,10,.49,.56],
    [56.10,.222,-.172,.444,17,34,-9,.43,.63],
    [58.24,.199,-.163,.493,8,34,-17,.34,.75],
    [59.16,.232,-.237,.499,22,43,-3,.65,.66],
    [60.36,.36,-.545,.371,14,38,3,.32,.47]]],
  [1,[
    [54.62,.384,-.542,.337,16,46,1,.35,.58],
    [56.27,.30,-.251,.427,23,31,6,.32,.49],
    [58.39,.312,-.264,.434,19,36,9,.44,.61],
    [59.77,.394,-.504,.313,14,40,23,.32,.65]]],
  [1,[
    [63.3,.446,-.555,.314,18,34,15,.50,.41],
    [65.13,.327,-.226,.458,11,26,19,.16,.8],
    [65.85,.275,-.124,.447,12,28,3,.17,.76],
    [66.33,.246,-.073,.439,17,31,45,.36,.8],
    [67.18,.224,-.118,.467,7,22,12,.58,.56],
    [68.4,.314,-.219,.434,2,27,-14,.24,.74],
    [69.22,.30,-.175,.429,12,25,8,.09,.9],
    [70.6,.32,-.27,.41,12,42,21,.38,.63],
    [72.42,.461,-.58,.28,27,52,13,.49,.54]]],
  [-1,[
    [64.8,.496,-.532,.336,18,16,0,.53,.5],
    [65.88,.32,-.24,.413,23,31,18,.10,.79],
    [66.64,.282,-.181,.456,31,42,22,.19,.81],
    [67.24,.225,-.181,.482,25,46,26,.13,.96],
    [68.44,.214,-.088,.526,14,47,8,.03,.98],
    [69.16,.20,-.076,.542,31,52,22,.078,.98],
    [70.11,.207,-.104,.525,20,36,30,.58,.67],
    [70.63,.237,-.14,.499,14,37,12,.61,.52],
    [71.84,.253,-.212,.399,13,28,-19,.24,.64],
    [74.55,.412,-.602,.279,18,62,12,.52,.51]]]
];
function values(knots,t){
  let i=0;
  while(i<knots.length-2&&knots[i+1][0]<t)i++;
  const a=knots[i],b=knots[i+1],l=knots[i-1]||a,h=knots[i+2]||b;
  const dt=b[0]-a[0], u=(t-a[0])/dt;
  return a.slice(1).map((x,n)=>{
    const j=n+1,y=b[j];
    const p=(y-l[j])/(b[0]-l[0]);
    const q=(h[j]-x)/(h[0]-a[0]);
    return x+(y-x)*u*u*(3-2*u)+dt*u*(1-u)*((1-u)*p-u*q)*.81;
  });
}
const v=(x,y,z)=>new Vector3(x,y,z);
const deg=Math.PI/180;
const vertexNames=['cloth','canvas','seal','gray','metal','edge','red','copper','thread','dark'];

// Extend the handles of a take into a relaxed pose. Keep the handles
// shorter than half the time to the adjacent gesture on the same side.
const tracks={};
for(const side of [-1,1]){
  const clips=takes.filter(([which])=>which===side).map(([,keys])=>keys);
  tracks[side]=clips.map((keys,i)=>{
    const start=keys[0][0],end=keys.at(-1)[0];
    const pre=Math.min(1.1,(start-(clips[i-1]?.at(-1)[0]??-10))*.5);
    const post=Math.min(1.1,((clips[i+1]?.[0][0]??90)-end)*.5);
    return {keys,start,end,pre,post};
  });
}

// Complete the part of the pressure suit outside the authored framing.
// Local +Y runs from the elbow to the shoulder. A padded elbow cap overlaps
// the forearm, then a concertina section and restraint ring run up the arm.
function makeUpper(material,side){
  const {sqrt,sin,cos,PI}=Math, n=60, rows=177, path=[];
  for(let j=0;j<=rows;j++){
    const y=-.116+j*.003;
    const radius=.116-.011*smooth(.012,.14,y)+.018*smooth(.196,.3,y);
    const cap=Math.max(0,-y,y-.292);
    path.push(new Vector2(sqrt(Math.max(0,radius*radius-cap*cap)),y));
  }
  const g=new LatheGeometry(path,n);
  const {position,uv}=g.attributes, grades=[];
  for(let k=0;k<position.count;k++){
    const a=uv.getX(k)*PI*2,y=position.getY(k), r=path[k%(rows+1)].x;
    const s=y+.004*sin(a*3+side)+.006*cos(a*2-27*y);
    const rib=sin(277*s+2*sin(5*a+50*y));
    const band=smooth(.018,.011,Math.abs(y-.222));
    const seam=smooth(.045,.011,Math.abs(sin(a+.12*sin(16*y))));
    const creases=.0034*sin(126*s+.65*sin(4*a+39*y))+.0021*sin(7*a-62*y)+
      .0013*cos(14*a+35*y)+.001*cos(17*a-106*y)+.0013*rib;
    const gather=smooth(.11,.036,Math.abs(y-.055));
    const folds=creases*(1-band)+gather*.0037*rib+.0022*seam-.004*band;
    const width=r+folds*smooth(.024,.077,r);
    position.setXYZ(k,Math.sin(a)*width,y,Math.cos(a)*width);
    // Project the crown onto the cap so the weave does not pinch at a pole.
    if(y>.292)uv.setXY(k,position.getX(k)*10,position.getZ(k)*10);
    else uv.setXY(k,a,10*y);
    grades.push(0,.82+.083*rib*gather+7*folds-.16*band-.10*seam);
  }
  g.setAttribute('grades',new Float32BufferAttribute(grades,2));
  g.computeVertexNormals();
  return new Mesh(g,material);
}

function makeCollar(m){
  const group=new Group();
  // The pressure ring is fixed to the torso, behind the eye point. Nest
  // the shoulder caps in the suit yoke, below the double helmet seal.
  function profile(key,path,x=1,z=.105){
    const g=new LatheGeometry(path.map(([y,r])=>new Vector2(r*.001,y*.001)),100);
    const {uv,position}=g.attributes;
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*10,position.getY(i)*10);
    const part=new Mesh(g,m[key]);
    part.scale.x=x;
    part.position.z=z;
    group.add(part);
  }
  profile('canvas',[[-750,151],[-405,175],[-306,176],[-242,173],[-209,160],[-193,149],[-187,123],[-184,0]],1.48,.07);
  profile('dark',[[-245,146],[-210,163],[-201,165],[-195,165],[-189,159],[-186,153],[-184,127]],1.31,.073);
  profile('gray',[[-207,149],[-200,170],[-196,175],[-192,177],[-187,177],[-184,172],[-182,163],[-181,138]]);
  profile('metal',[[-188,176],[-186,179],[-181,179],[-180,177],[-179,170],[-177,166],[-177,159]]);
  profile('seal',[[-181,142],[-181,163],[-176,166],[-173,164],[-173,154],[-170,154],[-167,162],[-164,163],[-162,159],[-161,134]]);
  profile('edge',[[-164,148],[-163,158],[-162,160],[-160,160],[-159,158],[-158,146],[-157,142]]);
  profile('dark',[[-166,0],[-166,141],[-161,146],[-152,145],[-151,143],[-150,138],[-152,0]]);
  return group;
}

function attachUpper(arm,side,shoulder,elbow,material,enabled) {
  const {root}=arm;
  if(enabled&&!arm.upper){
    arm.upper=makeUpper(material,side);
    root.add(arm.upper);
  }
  if(!arm.upper)return;
  arm.upper.visible=enabled;
  if(!enabled)return;
  // The original sleeve runs 98 mm past the elbow. Centre the pad over
  // that allowance so the entire open edge stays inside its curved lining.
  const cap=elbow.clone().lerp(root.position,-.059/.302);
  const axis=shoulder.clone().sub(cap);
  arm.upper.position.copy(cap).sub(root.position);
  arm.upper.scale.y=axis.length()/.345;
  arm.upper.quaternion.setFromUnitVectors(v(0,1,0),axis.normalize());
}

export function createSuit(wrinkles) {
  const scene=new Scene(),camera=new PerspectiveCamera(60,1,.025,1.5);
  const pass=new WebGLRenderTarget(1,1,{depthBuffer:true,stencilBuffer:false,type:HalfFloatType,
    minFilter:LinearFilter,magFilter:LinearFilter});
  const light={hot:{value:v(0,0,-1)},ice:{value:v(-.5,0,-1)},bounce:{value:v(0,-1,1)},
    flux:{value:1},blueShift:{value:0},wrinkles:{value:wrinkles},
    blockers:{value:Array.from({length:6},()=>new Vector4(0,0,0,0))}};
  const materials=[];
  function shader(slot){
    const glove=slot===-1;
    const s=new RawShaderMaterial({
      vertexShader,fragmentShader,glslVersion:GLSL3,blending:NoBlending,
      defines:glove?{GLOVE:1}:{},
      uniforms:{...light,slot:{value:slot},pads:{value:glove?Array.from({length:15},()=>new Vector3()):[]},
        bones:{value:glove?Array.from({length:16},()=>new Matrix4()):[]},
        flex:{value:glove?Array.from({length:5},()=>new Vector4()):[]},
        pressure:{value:0},touchPlane:{value:new Vector4(...padPlane)},touchCentre:{value:v(...padCentre)}}
    });
    s.defaultAttributeValues={grades:[0,1]};
    materials.push(s);
    return s;
  }
  const fabrics=Object.fromEntries(vertexNames.map((key,i)=>[key,shader(i)]));
  const upperCloth=shader(0);
  upperCloth.defines.UPPER=1;
  upperCloth.uniforms.jointMix={value:1};
  upperCloth.transparent=true;
  upperCloth.blending=NormalBlending;
  const collar=makeCollar(fabrics);
  const arms={};
  for(let side of [-1,1]){
    const root=new Group();
    const glove=makeGlove(shader(-1),side);
    const sleeve=makeSleeve(fabrics,side);
    root.add(glove.hand,sleeve);scene.add(root);
    arms[side]={root,sleeve,...glove};
  }
  scene.add(collar);
  let nearest=1.,proper=false;
  function motion(shot,aspect){
    collar.visible=!!shot.observer?.turn;
    // On the widest classic framings there is already a sliver of elbow
    // at the border. Blend only the overlapping padding into that sliver.
    if(collar.visible)upperCloth.uniforms.jointMix.value=
      smooth(0,6*deg,2*Math.acos(Math.min(1,Math.abs(shot.observer.turn.w))));
    if(proper!==!!shot.proper){
      proper=!!shot.proper;
      for(const mat of materials) {
        if(proper)mat.defines.PROPER_BODY=1;
        else delete mat.defines.PROPER_BODY;
        mat.needsUpdate=true;
      }
    }
    if(shot.proper){
      nearest=properPose(shot,aspect,arms,camera,light);
      for(const side of [-1,1]){
        const arm=arms[side];
        if(!arm.root.visible)continue;
        const {shoulder,elbow}=arm.root.userData.ik;
        attachUpper(arm,side,shoulder,elbow,upperCloth,!!shot.observer.turn);
      }
      return nearest<1;
    }
    const t=shot.t, o=shot.observer;
    nearest=1.;
    let visible=false;
    for (let side of [-1,1]){
      const {root,sleeve,hand,pose}=arms[side];
      root.visible=false;
      const clips=tracks[side];
      const clip=clips.find(({start,end,pre,post})=>o.turn?t>=start-pre&&t<=end+post:t>=start&&t<=end);
      if(clip||o.turn){
        const {keys,start,end,pre,post}=clip??clips[0];
        const at=Math.max(start,Math.min(end,t));
        const rest=!clip?1:(t<start?smooth(start,start-pre,t):smooth(end,end+post,t));
        root.visible=visible=true;
        const state=values(keys,at);
        const [x,y,d,yaw,reach,twist,flex,spread]=rest?lowerArm(state,rest):state;
        const stress=o.panic*o.strain;
        const twitch=.0024*stress*(Math.sin(28*t+side)+.53*Math.cos(43*t-2*side));
        const wobble=.0052*Math.sin(t*4.82-2*side)*stress+twitch;
        const a=Math.max(.74,Math.min(1,aspect*.98));
        const wrist=v(side*x*a+wobble,y+.011*(o.breath-.5)+.008*o.gasp+twitch,-d);
        // Keep the reach continuous even at the widest vertical field of view.
        const outside=(start<0 ? 0:1-smooth(start,start+.76,t))+smooth(end-.93,end,t);
        wrist.y-=.52*outside*smooth(.41,1.25,shot.vf)*(1-rest);
        root.position.copy(wrist);
        nearest=Math.min(nearest,wrist.length());
        const orientation=new Euler(-(reach*deg)+wobble*4,side*twist*deg,side*(yaw*deg+twitch*4),'ZXY');
        hand.quaternion.setFromEuler(orientation);
        // Two-link arm, elbow constrained to the outside of the torso.
        const shoulder=v(side*.209,-.239,.045);
        const link=wrist.clone().sub(shoulder),dist=link.length();link.normalize();
        const pole=v(side*.69,-1,.07);
        pole.addScaledVector(link,-link.dot(pole)).normalize();
        const along=(.345**2-.302**2+dist*dist)/(2*dist);
        const elbow=shoulder.clone().addScaledVector(link,along).addScaledVector(pole,Math.sqrt(Math.max(0,.345**2-along**2)));
        const dir=wrist.clone().sub(elbow).normalize();
        attachUpper(arms[side],side,shoulder,wrist.clone().addScaledVector(dir,-.302),upperCloth,!!o.turn);
        const up=v(0,1,0).applyQuaternion(hand.quaternion);
        const adjust=new Quaternion().setFromUnitVectors(up,dir);
        sleeve.quaternion.copy(adjust).multiply(hand.quaternion);
        // Keep the cuff sealed at extreme extension.
        const maxBend=.78;
        const bend=hand.quaternion.angleTo(sleeve.quaternion);
        if(bend>maxBend)hand.quaternion.slerp(sleeve.quaternion,1-maxBend/bend);
        // The little and ring fingers close first. The thumb catches up
        // after the fingers, just as the wrist starts recoiling.
        const byDigit=[.031,0,-.044,-.079,.095].map(delay=>{
          const grip=values(keys,Math.max(start,Math.min(end,at-delay)))[6];
          return grip+rest*(.36-grip);
        });
        pose(t,flex,spread,stress,byDigit);
      }
    }
    if(!visible)return false;
    camera.rotation.set(o.pitch*.81,-o.yaw*.81,-o.bank*.84,'YXZ');
    const basis=o.restBasis??shot.basis;
    const axes=basis.elements;
    const horizon=v(axes[1],axes[4],-axes[7]);
    const right=v(axes[4],-axes[1],0).normalize();
    const centre=shot.radial.clone().negate().applyMatrix3(basis.clone().transpose());centre.z*=-1;
    centre.lerp(v(0,.05,-1.),.51);
    const lift=.07+.39*smooth(25,49,t);
    light.hot.value.copy(centre).addScaledVector(right,.57).addScaledVector(horizon,lift+.08).normalize();
    light.ice.value.copy(centre).addScaledVector(right,-.63).addScaledVector(horizon,lift).normalize();
    light.bounce.value.set(.34*Math.sin(t*.52),.8,.67);
    if(o.turn){
      camera.quaternion.multiply(o.turn);
      const toEye=o.turn.clone().invert();
      for(const key of ['hot','ice','bounce'])light[key].value.applyQuaternion(toEye);
    }
    light.blueShift.value=.48*smooth(39,48,t)+.25*smooth(51,60,t)-.46*smooth(66,73,t);
    light.flux.value=(.46+.36*smooth(14,36,t)+.35*smooth(36,46,t)-.49*smooth(48,55,t)-.32*smooth(59,73,t))/Math.pow(shot.exposure,.77);
    return true;
  }
  return {pass,get distance(){return nearest;},draw(renderer,shot,w,h,jx,jy) {
    if(!motion(shot,w/h))return false;
    pass.setSize(w,h);
    camera.fov=2*Math.atan(shot.vf)/deg;
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[8]+=2*jx/w;
    camera.projectionMatrix.elements[9]+=2*jy/h;
    renderer.setRenderTarget(pass);
    renderer.clear(true,true,false);
    renderer.render(scene,camera);
    return true;
  }};
}
