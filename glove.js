import { BufferGeometry, Float32BufferAttribute, Mesh, Matrix4, Euler } from 'three';

const tau=Math.PI*2;
const {sin,cos,exp,abs,pow}=Math;
const gauss=(x,c,w)=>exp(-(((x-c)/w)**2));
const powS=(x,e)=>Math.sign(x)*pow(abs(x),e);
const sat=x=>Math.min(1,Math.max(0,x));
const smooth=(x,a,b)=>{let v=sat((x-a)/(b-a));return v*v*(3-2*v);};
const interpolate=(knots,t)=>{
  let i=1;while(i<knots.length-1&&knots[i][0]<t)i++;
  let a=knots[i-1], b=knots[i];
  return a[1]+(b[1]-a[1])*sat((t-a[0])/(b[0]-a[0]));
};
// Measured in millimetres in hand space. Fingers are individually lofted,
// with shortened ulnar knuckles and a saddle mounted, opposing thumb.
const digits=[
  [42,89,0,111,15.25,16.5,.237],
  [13.8,93,2,119,15.7,17.5,.044],
  [-14.6,90,1,110,15.0,16.8,-.115],
  [-40.6,81,-3,92,13.4,15.1,-.352],
  [37,30,-10,101,18.6,20.6,1]
];
const T=(x,y,z)=>new Matrix4().makeTranslation(x*.001,y*.001,z*.001);
const R=(x,y,z)=>new Matrix4().makeRotationFromEuler(new Euler(x,y,z,'ZYX'));
const shift=(x,y,z,angles)=>T(x,y,z).multiply(angles).multiply(T(-x,-y,-z));

function shell() {
  const pos=[],uv=[],rig=[],grades=[],idx=[];
  // [x,y,z,material,occlusion,bone A,bone B,mix,U,V].
  function patch(segments,steps,fn){
    const first=pos.length/3;
    for(let j=0;j<=steps;j++)for(let i=0;i<=segments;i++){
      let [x,y,z,mat,ao,a,b,f,u,v]=fn(i/segments,j/steps);
      pos.push(x*.001,y*.001,z*.001);
      grades.push(mat,ao);rig.push(a,b,f);
      uv.push(u*.01,v*.01);
      if(i<segments&&j<steps){
        let k=first+j*(segments+1)+i,l=k+segments+1;
        idx.push(k,k+1,l,k+1,l+1,l);
      }
    }
  }

  const widths=[[-33,.2],[-29,32],[-25,36],[-7,49],[5,51],[23,51],[43,55],[63,56],[78,57],[89,56],[96,51],[102,40],[107,13],[108,.2]];
  const depths=[[-33,.2],[-29,29],[-25,33],[-7,39],[9,38],[18,36],[42,32],[62,30],[78,29],[87,26],[95,22],[102,14],[108,.3]];
  function palm(theta,y,extra=0,mat){
    const x=powS(sin(theta),.82);
    const z=powS(cos(theta),.79);
    const cx=x*interpolate(widths,y);
    let wrinkle=.77*sin(.23*y+3*x+1.8*cos(4*theta))+.42*sin(.49*y-6*x+.7*cos(theta*7.))+.27*cos(y*1.17+x*3);
    let shallow=(1-smooth(y,40,91))*.65+.35;
    const ridges=gauss(y,15+3*x,2)+.7*gauss(y,64-4*x,3);
    const spacing=.5+.5*cos(.218*cx+3.14);
    const flex=smooth(y,50,88);
    const d=interpolate(depths,y)+extra+wrinkle*shallow+1.35*ridges+3.4*flex*spacing;
    const shift= -2.6*smooth(y,30,96)*x*x;
    const sidePanel=z<-.055+.25*x;
    const shade=.81+.104*shallow*sin(1+.29*y+3*x+1.8*cos(4*theta))+.10*flex*spacing-.28*gauss(y,12,3)-.22*flex*(1-spacing);
    return [(interpolate(widths,y)+extra+wrinkle*.66)*x, y+6*x*flex,z*d+shift,mat??(sidePanel?3:0),shade,0,0,0,theta*46,y];
  }
  patch(64,73,(u,v)=>palm(tau*(u-.5),-33+141*v));
  // A gusset and piping along both edges of the hand.
  for(const side of [-1,1]){
    patch(8,38,(u,v)=>palm(side*1.45+(u-.5)*.23+.13*v,1+86*v,1.2+.62*sin(u*Math.PI),1));
    for(const line of [-.087,.087])patch(4,38,(u,v)=>palm(side*1.45+line+(u-.5)*.019+.13*v,1+86*v,2.1,8));
  }
  // Wrist cinch follows the padded palm rather than floating over it.
  patch(56,8,(u,v)=>palm(tau*(u-.5),13+v*12+sin(tau*u)*2.3,1.9+sin(v*Math.PI),9));
  for(const k of [0,1])patch(56,2,(u,v)=>palm(tau*(u-.5),14.25+k*8.4+v*1.2+sin(tau*u)*2.3,3.0,1));
  // Stitched reinforcement panel, smoothly following back-of-hand folds.
  function dorsal(u,v,lift,mat){
    const margin=.12*(1-smooth(v,.02,.19))+.15*smooth(v,.86,1.);
    const theta=(u-.5)*(1.89-margin*2)-.04;
    return palm(theta,31+v*42+.10*v*theta*42-5*theta*theta,
      lift+1.6*sin(v*Math.PI)*sin(u*Math.PI),mat);
  }
  patch(28,18,(u,v)=>dorsal(u,v,1.35,1));
  for(const edge of [0,1]){
    patch(3,27,(u,v)=>dorsal(.02+edge*.946+u*.014,v,2.25,8));
    patch(25,3,(u,v)=>dorsal(u,.025+edge*.921+v*.024,2.3,8));
  }
  for(let k=0;k<4;k++){
    patch(5,14,(u,v)=>dorsal(.055+k*.229+u*.197,.08+.79*v,1.63+1.4*sin(u*Math.PI)*sin(v*Math.PI),0));
  }
  // Dyed index tab sewn under the strap.
  patch(7,10,(u,v)=>palm(-.51+.21*u,7+v*25,3.45+1.5*sin(Math.PI*v),6));

  for(let k=0;k<digits.length;k++){
    const [x0,y0,z0,len,w,d]=digits[k];
    const thumb=k===4;
    const j1=thumb?.49:.447,j2=thumb?.78:.722;
    const start=1+3*k;
    function finger(a,q,extra=0,mat){
      const s=sin(a),c=cos(a);
      const s1=q-j1,s2=q-j2;
      const fold=q+.013*sin(a+.3*k+q*12);
      const cap=Math.sqrt(Math.max(.0002,1-Math.pow(Math.max(0,(q-.86)/.14),2)));
      let crease=0;
      for(const centre of [j1,j2]){
        crease+=-.048*gauss(fold,centre,.016)+.043*gauss(fold,centre-.034,.022)+.041*gauss(fold,centre+.037,.022);
      }
      const body=1.105-.195*q+.031*sin(q*5.3+k*.81)+crease
        +.01*sin(72*q+4*s+1.3*cos(4*a)+k*4.2)+.012*cos(36*q-2.4*s+k);
      const pad=.081*gauss(q,.849,.075)+.045*gauss(s1,.0,.05);
      let outer=body+pad;
      if(q>.759+.04*c)outer+=.029;
      let x=x0+powS(s,.887)*cap*(w*outer+extra);
      let y=y0+len*q;
      let z=z0+powS(c,.89)*cap*(d*outer+extra)-2.8*q*q;
      const weight1=smooth(q,j1-.104,j1+.104),weight2=smooth(q,j2-.104,j2+.104);
      const root=smooth(q,-.05,.077);
      let m=(q>.805+.027*c||c<-.19)?3:0;
      if(c<-.6&&q<.765)m=9;
      let occlusion=(.53+.4*root+.06*c)*(.85+.15*c*c)+crease*2.3;
      occlusion*=1.-.15*gauss(q,.793,.016);
      const second=(q>j1+.135);
      return [x,y,z,mat??m,occlusion,start+Number(second),start+Number(second)+1,second?weight2:weight1,a*w,q*len];
    }
    patch(30,53,(u,v)=>finger((u-.5)*tau,-.151+v*1.151));
    // Protective overcap and the moulded lip at the fingertip.
    patch(32,13,(u,v)=>{
      let a=(u-.5)*tau;
      const h=.778+.056*cos(a);
      return finger(a,h+(1-h)*v,.95+.41*gauss(v,.18,.14),3);
    });
    patch(32,3,(u,v)=>finger((u-.5)*tau,.773+.056*cos((u-.5)*tau)+v*.021,1.12,2));
    // Slightly recessed graphite flex panels, separated by raised fabric ribs.
    for(const centre of [j1,j2]){
      const span=centre===j1?.127:.094;
      patch(16,11,(u,v)=>finger((u-.5)*2.67,centre+(v-.5)*span,.68,9));
      for(let l=0;l<3;l++)patch(16,4,(u,v)=>finger((u-.5)*2.77,centre+((l-1)*.32+(v-.5)*.21)*span,1.18+.91*sin(v*Math.PI),1));
    }
    for(const side of [-1,1]){
      patch(4,24,(u,v)=>finger(side*1.56+(u-.5)*.19,.04+v*.72,.66+.49*sin(u*Math.PI),1));
      patch(2,26,(u,v)=>finger(side*1.56+(u-.5)*.038,.04+v*.72,1.23,8));
    }
  }
  const geometry=new BufferGeometry();
  for(const [name,data,n] of [['position',pos,3],['uv',uv,2],['rig',rig,3],['grades',grades,2]])
    geometry.setAttribute(name,new Float32BufferAttribute(data,n));
  geometry.setIndex(idx);
  geometry.computeVertexNormals();
  return geometry;
}

let shared;
export function makeGlove(material,side) {
  shared??=shell();
  const hand=new Mesh(shared,material);
  hand.scale.x=-side;
  hand.frustumCulled=false;
  const bones=material.uniforms.bones.value;
  function pose(t,curl,spread,tension,byDigit){
    for(let i=0;i<digits.length;i++){
      const [x,y,z,len,w,d,splay]=digits[i];
      const thumb=i===4;
      const j=1+3*i;
      const jitter=tension*(.020*sin(t*27.3+i*8.7)+.009*cos(t*41.3+i));
      const close=byDigit?.[i]??curl;
      const grip=sat(close*(thumb?.93:.80+.105*i)+jitter+.052*sin(i*2.+t*3.15)
        +(thumb?0:.017*i*i*spread*(1.-close)));
      const turn=thumb?-1.03+grip*.35-.13*spread:-splay*(.36+spread*1.095)*(1.-.6*grip);
      const bend=thumb?-.40-.53*grip:-.032-grip*1.02-jitter-.041*i+.115*spread;
      const twist=thumb?.61+.64*grip:.14-.095*i;
      bones[j].copy(shift(x,y,z,R(bend,twist,turn)));
      const k1=y+len*(thumb?.49:.447),k2=y+len*(thumb?.78:.722);
      bones[j+1].copy(bones[j]).multiply(shift(x,k1,z,R(-.088-grip*(thumb?.64:1.38)-jitter-.026*i,0,thumb?.17:0)));
      bones[j+2].copy(bones[j+1]).multiply(shift(x,k2,z,R(-.064-grip*(thumb?.37:.78),0,0)));
      const pads=material.uniforms.pads?.value;
      if(pads) {
        pads[j-1].set(x,y,z).multiplyScalar(.001).applyMatrix4(bones[j]);
        pads[j].set(x,k1,z).multiplyScalar(.001).applyMatrix4(bones[j+1]);
        pads[j+1].set(x,y+len*.90,z-2).multiplyScalar(.001).applyMatrix4(bones[j+2]);
      }
    }
  }
  return {hand,pose};
}
