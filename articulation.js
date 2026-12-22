import {Vector3,Vector4} from 'three';

// The IK shoulder is inside the garment. The outer sleeve travels over
// the deltoid and into a fixed lateral socket on the pressure yoke.
// Distances measured along the unbent cloth are in metres.
const down=new Vector3(0,-1,0);
export const joint={forearm:.302,upper:.345,capX:.315,capY:-.276,capZ:.038,
  elbowRadius:.104,shoulderRadius:.095,upperPattern:.295,socketX:.162};

export function createArticulation(side){
  const {capX,capY,capZ,forearm,elbowRadius,shoulderRadius}=joint;
  const cap=new Vector3(side*capX,capY,capZ),lateral=new Vector3(-side,0,0);
  const upper=new Vector3(),inward=new Vector3(),axis=new Vector3();
  const uniforms={
    armLine:{value:new Vector4()},armExit:{value:new Vector3()},
    elbowTurn:{value:new Vector4()},shoulderTurn:{value:new Vector4()},
    setbacks:{value:new Vector4()}
  };
  function fillet(from,to,r,rot){
    axis.crossVectors(from,to);
    const sine=axis.length(),angle=Math.atan2(sine,from.dot(to));
    if(sine<1e-9)axis.set(1,0,0);else axis.multiplyScalar(1/sine);
    rot.set(axis.x,axis.y,axis.z,angle);
    return r*Math.tan(.5*angle);
  }
  function pose(wrist,sleeve){
    const inverse=sleeve.quaternion.clone().invert();
    upper.subVectors(cap,wrist).applyQuaternion(inverse).addScaledVector(down,-forearm);
    const len=upper.length();
    upper.multiplyScalar(1/len);
    inward.copy(lateral).applyQuaternion(inverse);
    uniforms.armLine.value.set(upper.x,upper.y,upper.z,len);
    uniforms.armExit.value.copy(inward);
    uniforms.setbacks.value.set(
      fillet(down,upper,elbowRadius,uniforms.elbowTurn.value),
      fillet(upper,inward,shoulderRadius,uniforms.shoulderTurn.value),
      elbowRadius,shoulderRadius);
  }
  return {pose,uniforms};
}

// Parallel transport the entire ring, including seams and stitching.
// Tangent circular arcs replace the corners of the two-link centreline.
// The axis-aligned normal correction uses the smaller metric on the
// compression side of each bend, where adjacent pleats bunch together.
export const bendShader=`
uniform vec4 armLine,elbowTurn,shoulderTurn,setbacks;
uniform vec3 armExit;
const vec3 down=vec3(0.,-1.,0.);
const float elbowAt=${joint.forearm}, upperPattern=${joint.upperPattern};
vec3 spun(vec3 x,vec3 axis,float co,float si){
  return co*x+si*cross(axis,x)+(1.-co)*dot(axis,x)*axis;
}
void curve(inout vec3 p,inout vec3 n,inout float ao,vec3 hinge,vec3 dir,
           vec4 turn,float r,float cut,float d,float scale){
  float u=clamp(d/cut,-1.,1.),u2=u*u,u4=u2*u2;
  // Match axial velocity where the arc meets each straight panel.
  float speed=r*turn.w/(2.*cut);
  float ease=.25*(1./speed-1.);
  float angle=.5*turn.w*(1.+u*(1.+ease*(u4-1.)));
  float co=cos(angle),si=sin(angle);
  vec3 inner=cross(turn.xyz,dir);
  // The inside yields under pressure instead of letting the folds pile
  // into the bend centre. Ease the load to zero at the tangent rings.
  float depth=dot(p,inner);
  float pressure=smoothstep(.15,.86,turn.w)*(1.-u2)*(1.-u2);
  float load=max(0.,depth/r-.25);
  float dent=.024*pressure*load*load;
  p-=inner*dent;
  float k=(depth-dent)/r;
  float metric=1.-.048*pressure*load/r;
  n+=inner*dot(n,inner)*(1./metric-1.);
  // Limit the inverse normal stretch at a compressed pleat. Preserve
  // its radial component so a smooth normal cannot point through the
  // adjacent panel or flash as a triangle moves across a pixel.
  float slope=max(.42,(1.-k)*speed*scale*(1.+ease*(5.*u4-1.)));
  n+=dir*dot(n,dir)*(1./slope-1.);
  vec3 radial=p*inversesqrt(max(1.e-10,dot(p,p)));
  n=spun(normalize(n)+radial*.29*smoothstep(.3,.7,k),turn.xyz,co,si);
  ao*=1.-.29*smoothstep(.14,.85,k)*(1.-smoothstep(.6,1.,abs(d/cut)));
  p=hinge+dir*(r*si-cut)+inner*(r*(1.-co))+spun(p,turn.xyz,co,si);
}
void articulate(inout vec3 p,inout vec3 n,inout float ao){
  float s=-p.y;
  if(s<=elbowAt-setbacks.x)return;
  float e=s-elbowAt;
  float t=clamp(e/upperPattern,0.,1.);
  float extra=armLine.w-upperPattern;
  float d=e+extra*t*t*(3.-2.*t);
  float scale=1.+6.*t*(1.-t)*extra/upperPattern;
  vec3 elbow=down*elbowAt;
  p.y=0.;
  if(d<setbacks.x&&setbacks.x>1.e-7){
    curve(p,n,ao,elbow,down,elbowTurn,setbacks.z,setbacks.x,d,scale);
    return;
  }
  vec3 u=armLine.xyz;
  p=spun(p,elbowTurn.xyz,cos(elbowTurn.w),sin(elbowTurn.w));
  n=spun(n,elbowTurn.xyz,cos(elbowTurn.w),sin(elbowTurn.w));
  float h=d-armLine.w;
  if(h<=-setbacks.y){
    n+=u*dot(n,u)*(1./scale-1.);
    p+=elbow+u*d;
    return;
  }
  vec3 cap=elbow+armLine.w*u;
  if(h<setbacks.y&&setbacks.y>1.e-7){
    curve(p,n,ao,cap,u,shoulderTurn,setbacks.w,setbacks.y,h,scale);
    return;
  }
  float co=cos(shoulderTurn.w),si=sin(shoulderTurn.w);
  p=cap+armExit*h+spun(p,shoulderTurn.xyz,co,si);
  n=spun(n,shoulderTurn.xyz,co,si);
}`;
