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
// Millimetres in hand space. The ulnar knuckles are shorter, with a
// separate saddle for the opposing thumb.
const digits=[
  [42,89,0,111,13.98,16.5,.237],
  [13.8,93,2,119,14.15,17.5,.044],
  [-14.6,90,1,110,13.5,16.8,-.115],
  [-40.6,81,-3,92,12.44,15.1,-.352],
  [37,30,-10,101,18.6,20.6,1]
];
const T=(x,y,z)=>new Matrix4().makeTranslation(x*.001,y*.001,z*.001);
const R=(x,y,z)=>new Matrix4().makeRotationFromEuler(new Euler(x,y,z,'ZYX'));
const shift=(x,y,z,angles)=>T(x,y,z).multiply(angles).multiply(T(-x,-y,-z));

function shell(eva=false) {
  const pos=[],uv=[],rig=[],grades=[],idx=[],tailor=[];
  // Positions in mm. Unassigned weight stays on the palm.
  function vertex([x,y,z,mat,ao,a,b,f,u,v,weight=1]){
    const i=pos.length/3;
    pos.push(x*.001,y*.001,z*.001);
    grades.push(mat,ao);rig.push(a,b,f,weight);
    uv.push(u*.01,v*.01);
    if(eva)tailor.push(x,y,0);
    return i;
  }
  function patch(segments,steps,fn,part=0){
    const first=pos.length/3;
    for(let j=0;j<=steps;j++)for(let i=0;i<=segments;i++){
      const id=vertex(fn(i/segments,j/steps));
      if(part){
        tailor[3*id]=i/segments;
        tailor[3*id+1]=j/steps;
        tailor[3*id+2]=part;
      }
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
    const value=eva?shade*(.83+.17*smooth(z,-.67,.19)):shade;
    return [(interpolate(widths,y)+extra+wrinkle*.66)*x, y+6*x*flex,z*d+shift,mat??(!eva&&sidePanel?3:0),value,0,0,0,theta*46,y];
  }
  // The palm and all four knuckles form a single indexed surface. Each
  // shared web is traversed in opposite directions by the adjacent digits.
  const around=(n,fn)=>Array.from({length:n},(_,i)=>vertex(fn(i)));
  function join(lo,hi){
    for(let i=0;i<lo.length;i++){
      const j=(i+1)%lo.length;
      idx.push(lo[i],lo[j],hi[i],lo[j],hi[j],hi[i]);
    }
  }
  const angle=x=>Math.asin(powS(.919*x,1/.82));
  function palmAngle(i){
    if(i<=32)return angle(i/16-1);
    if(i<40)return angle(1)+(Math.PI-2*angle(1))*(i-32)/8;
    if(i<=72)return Math.PI-angle(1-(i-40)/16);
    return Math.PI+angle(1)+(Math.PI-2*angle(1))*(i-72)/8;
  }
  let rim;
  for(let row=0;row<=54;row++){
    const y=-33+101*row/54;
    const next=around(80,i=>{
      const a=palmAngle(i);
      const p=palm(a>Math.PI?a-tau:a,y);
      p[8]+=(p[0]-p[8])*smooth(y,41,68);
      return p;
    });
    if(rim)join(rim,next);
    rim=next;
  }

  const bone=k=>1+3*k;
  const blend=(a,b,f)=>a+(b-a)*f;
  // Vary the bend in physical distance, even at the shorter pinky joint.
  // The web and the adjoining fingers use the same three bone weights.
  function support(y,a,b,f){
    const bend=j=>{
      const h=digits[(j-1)/3];
      return smooth(y,h[1]-16,h[1]+h[3]*.26);
    };
    const u=bend(a)*(1-f),v=bend(b)*f;
    return [a,b,u+v>0?v/(u+v):f,u+v];
  }
  // Cross-section of a web, from the glove back to the palm. The two
  // outer contours wrap around the hand. In the three inner saddles
  // the flexible material is supported by both metacarpal joints.
  const boundaries=[-51.5,-27.6,-.4,27.9,52.9];
  function web(b,u){
    const k=Math.max(0,3-b), l=Math.min(3,4-b);
    const outside=k===l, s=sin(u*Math.PI), c=cos(u*Math.PI);
    const x=boundaries[b]+(outside?(b===0?-5.9:6.25)*s:0);
    const y=(digits[k][1]+digits[l][1])*.5+(outside?-1:1.2)+(outside?-1.6:4.5)*s;
    const z=(digits[k][2]+digits[l][2])*.5+(outside?14.8:16.0)*c;
    return [x,y,z,!eva&&c<-.12?3:0,(outside?.86:.73)-.15*s,bone(k),bone(l),.5];
  }
  const neighborShare=u=>.5*(1-smooth(Math.min(u,1-u),0,.44));
  function arch(i,front){
    const b=Math.min(3,Math.floor(i/8)),u=i/8-b;
    const a=web(b,front),c=web(b+1,front);
    if(u===0)return a;
    if(u===1)return c;
    const k=3-b,h=digits[k],n=sin(u*Math.PI);
    const x=blend(a[0],c[0],u)+(h[0]-(a[0]+c[0])*.5)*n*n;
    const y=blend(a[1],c[1],u)-n*1.6;
    const z=blend(a[2],c[2],u)+(front?-1:1)*n*(front?4.8:7.6);
    const adjacent=Math.min(3,Math.max(0,k+(u<.5?1:-1)));
    return [x,y,z,!eva&&front?3:0,.73+n*.22,bone(k),bone(adjacent),
      neighborShare(u)];
  }
  const crown=Array.from({length:80},(_,i)=>{
    if(i<=32)return arch(i,0);
    if(i<40)return web(4,(i-32)/8);
    if(i<=72)return arch(72-i,1);
    return web(0,(80-i)/8);
  });
  const base=rim;
  for(let row=1;row<=12;row++){
    const t=row/12;
    const next=around(80,i=>{
      const h=crown[i],j=base[i];
      const x=blend(1000*pos[3*j],h[0],smooth(t,0,1));
      const y=blend(1000*pos[3*j+1],h[1],t);
      const z=blend(1000*pos[3*j+2],h[2],t*t*(1.85-.85*t));
      const ripples=.44*sin(t*10+.22*x)+.19*sin(t*18+.35*x);
      const [a,b,f,w]=support(y,h[5],h[6],h[7]);
      return [x,y,z+sin(t*Math.PI)**2*ripples,h[3],blend(grades[2*j+1],h[4],t),
        a,b,f,x,y,w];
    });
    join(rim,next);rim=next;
  }
  const webs=boundaries.map((_,b)=>Array.from({length:9},(_,i)=>{
    if(i===0)return rim[b*8];
    if(i===8)return rim[72-8*b];
    if(b===0)return rim[80-i];
    if(b===4)return rim[32+i];
    const [x,y,z,m,ao,k,l,r]=web(b,i/8);
    const [a,c,f,w]=support(y,k,l,r);
    return vertex([x,y,z,m,ao,a,c,f,x,y,w]);
  }));
  function baseLoop(k){
    const b=3-k;
    return Array.from({length:32},(_,i)=>{
      if(i<8)return rim[b*8+i];
      if(i<16)return webs[b+1][i-8];
      if(i<24)return rim[40+k*8+i-16];
      return webs[b][32-i];
    });
  }
  // A gusset and piping along both edges of the hand.
  for(const side of [-1,1]){
    const seal=(v,h)=>blend(-1,h,smooth(v,0,.07)*smooth(v,1,.93));
    patch(12,38,(u,v)=>palm(side*1.45+(u-.5)*.29+.13*v,1+66*v,
      seal(v,blend(-1,1.25+.6*sin(u*Math.PI),smooth(Math.min(u,1-u),0,.16))),1));
    for(const line of [-.083,.083])patch(4,38,(u,v)=>palm(side*1.45+line+(u-.5)*.024+.13*v,
      1+66*v,seal(v,1.32+.69*sin(u*Math.PI)),8));
  }
  // Wrist cinch follows the padded palm rather than floating over it.
  if(eva){
    patch(116,14,(u,v)=>{
      const a=tau*(u-.5),y=12.6+v*13.9+sin(tau*u)*2.3;
      const h=smooth(Math.min(v,1-v),0,.132);
      return palm(a,y,-.61+h*(3.66+.31*cos(14*v)+.14*sin(11*a)),9);
    },1);
  }else{
    patch(56,8,(u,v)=>palm(tau*(u-.5),13+v*12+sin(tau*u)*2.3,1.9+sin(v*Math.PI),9));
    for(const k of [0,1])patch(56,2,(u,v)=>palm(tau*(u-.5),14.25+k*8.4+v*1.2+sin(tau*u)*2.3,3.0,1));
  }
  // Stitched reinforcement panel, smoothly following back-of-hand folds.
  function dorsal(u,v,lift,mat){
    const margin=.12*(1-smooth(v,.02,.19))+.15*smooth(v,.86,1.);
    const theta=(u-.5)*(1.89-margin*2)-.04;
    return palm(theta,31+v*36+.09*v*theta*36-5*theta*theta,
      lift+1.6*sin(v*Math.PI)*sin(u*Math.PI),mat);
  }
  if(!eva){
    patch(28,18,(u,v)=>dorsal(u,v,1.35,1));
    for(const edge of [0,1]){
      patch(3,27,(u,v)=>dorsal(.02+edge*.946+u*.014,v,2.25,8));
      patch(25,3,(u,v)=>dorsal(u,.025+edge*.921+v*.024,2.3,8));
    }
    for(let k=0;k<4;k++){
      patch(5,14,(u,v)=>dorsal(.055+k*.229+u*.197,.08+.79*v,1.63+1.4*sin(u*Math.PI)*sin(v*Math.PI),0));
    }
  }else{
    // Quilt the four stays onto one continuous backing. All edges turn
    // under the panel before meeting the outer shell, including the wrist.
    patch(62,30,(u,v)=>{
      const d=Math.min(u,1-u,.48*v,.48*(1-v));
      return dorsal(u,v,-1.15+3.12*smooth(d,0,.034),1);
    },2);
    for(let k=0;k<4;k++){
      patch(20,25,(u,v)=>{
        const end=Math.pow(2*v-1,6);
        const x=.154+.231*k+(u-.5)*(.228-.043*end)+.007*sin(4*v+k);
        const y=.082+.836*v+.013*sin(3*u+k)-.014*cos(5*v+k);
        const d=Math.min(u,1-u,1.74*v,1.74*(1-v));
        const edge=smooth(d,0,.13),arch=sin(u*Math.PI)*sin(v*Math.PI);
        const roll=3.52*edge+2.28*arch+.81*sin(Math.PI*u);
        const fold=.44*sin(21*v+1.4*k+3.37*u)+.22*cos(32*v-6*u+2*k);
        return dorsal(x,y,1.15+roll+fold*edge,10);
      },3);
    }
    // A bias-cut gusset wraps round the thenar eminence. Taper both
    // ends below the welt and blend the grain into the first phalanx.
    function gusset(u,v,seam=false){
      const eye=sin(Math.PI*v),relief=sin(Math.PI*u);
      const theta=1.886+(u-.5)*(.61+.34*eye)-.272*v;
      const y=17+61*v-3.1*sin(.73*Math.PI*u)+1.2*relief*eye;
      const swell=eye*(1.2+2.7*relief+.54*cos(28*v+2.34*u));
      const fold=.51*sin(47*v-4*u+.61*sin(19*u))+.32*sin(89*v+3*u);
      return palm(theta,y,-.94+swell+.39*fold*eye+(seam?.57:0),seam?8:0);
    }
    patch(18,38,(u,v)=>gusset(u,v));
    for(const start of [.147,.864])for(let j=0;j<14;j++)
      patch(3,4,(u,v)=>gusset(start+.015*u,.167+.046*(j+.683*v),true));
    // Folded end of the safety keeper, bar-tacked through the webbing.
    patch(14,24,(u,v)=>{
      const a=-.56+.248*u+.023*sin(4*v);
      const y=6.9+v*24.2;
      const d=Math.min(u,1-u,1.98*v,1.98*(1-v));
      return palm(a,y,1.1+smooth(d,0,.116)*(3.8+.92*sin(Math.PI*v)+1.02*gauss(v,.83,.12)),6);
    },4);
    // Asymmetric wrist gathers taper below the sewn band. Each fold
    // varies around the circumference, even when the wrist is straight.
    for(let j=0;j<3;j++)patch(80,10,(u,v)=>{
      const a=tau*(u-.5);
      const y=-10+6.68*j+6.91*v+1.14*sin(2*a+.61)+.44*cos(5*a+1.7*j);
      const h=-.82+(4.03+.79*cos(4*a+j)+.42*sin(9*a+1.14*j))*sin(Math.PI*v)**.63;
      return palm(a,y,h,0);
    },9);
  }
  if(!eva){
    // Dyed index tab sewn under the strap.
    patch(7,10,(u,v)=>palm(-.51+.21*u,7+v*25,3.45+1.5*sin(Math.PI*v),6));
  }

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
      const taper=thumb?1.:.906+.094*smooth(q,.22,.52);
      let x=x0+powS(s,.887)*cap*(w*outer*taper+extra);
      let y=y0+len*q;
      let z=z0+powS(c,.89)*cap*(d*outer+extra)-2.8*q*q;
      const weight1=smooth(q,j1-.104,j1+.104),weight2=smooth(q,j2-.104,j2+.104);
      const root=smooth(q,-.05,.077);
      let m=(q>.805+.027*c||c<-.19)?3:0;
      if(c<-.6&&q<.765)m=9;
      let occlusion=(.53+.4*root+.06*c)*(.85+.15*c*c)+crease*2.3;
      if(eva&&q<.805+.027*c){
        m=0;
        occlusion*=.741+.259*smooth(c,-.83,.177);
      }
      occlusion*=1.-.15*gauss(q,.793,.016);
      const second=(q>j1+.135);
      return [x,y,z,mat??m,occlusion,start+Number(second),start+Number(second)+1,second?weight2:weight1,thumb?a*w:x,thumb?q*len:y];
    }
    if(thumb){
      // Turn the thumb neck under the thenar gusset. Leave all gripping
      // surfaces and the phalanx centres unchanged.
      patch(30,53,(u,v)=>{
        const q=-.151+v*1.151;
        const p=finger((u-.5)*tau,q);
        if(eva&&q<.052){
          const t=(.052-q)/.203;
          const r=Math.sqrt(Math.max(.00001,1-t*t));
          p[0]=x0+(p[0]-x0)*r;
          p[2]=z0+(p[2]-z0)*r;
        }
        return p;
      });
    }else{
      // Knit each digit to the shared knuckle line. Shift the support
      // gradually from the palm and adjacent digits to the first phalanx.
      const root=baseLoop(k), startQ=.27;
      let prev=root;
      for(let row=1;row<=14;row++){
        const t=row/14;
        const next=around(32,i=>{
          const a=tau*(i-4)/32, s=sin(a), c=cos(a);
          const h=finger(a,startQ);
          const j=root[i];
          const webSide=(i>8&&i<16&&k!==0)||(i>24&&k!==3);
          const shellSide=webSide?Math.sin(Math.PI*(i%8)/8):0;
          const x0=pos[3*j]*1000,y0=pos[3*j+1]*1000,z0=pos[3*j+2]*1000;
          const cross=t*(2-t),yMix=t-shellSide*t*(1.-t)*.74;
          const x=blend(x0,h[0],cross)-s*shellSide*1.12*sin(t*Math.PI);
          const y=blend(y0,h[1],yMix);
          const z=blend(z0,h[2],t*(1.4-.4*t))+.48*c*sin(t*Math.PI)**2*sin(13*t+2*s+k);
          const ra=rig[j*4],rb=rig[j*4+1];
          const other=ra===start?rb:ra;
          const influence=webSide?.5:neighborShare((i%8)/8);
          const [aBone,bBone,f,w]=support(y,start,other,influence*(1-smooth(t,0,.80)));
          return [x,y,z,h[3],blend(grades[2*j+1],h[4],t),aBone,bBone,f,x,y,w];
        });
        join(prev,next);prev=next;
      }
      for(let row=1;row<=37;row++){
        const next=around(32,i=>finger(tau*(i-4)/32,startQ+(1-startQ)*row/37));
        join(prev,next);prev=next;
      }
    }
    // Protective overcap and the moulded lip at the fingertip.
    if(eva){
      // Thin dorsal reinforcement, kept away from all contacting pads.
      // The same bone pair and blend curve deform the crown and its welt.
      for(const [base,height] of [[thumb?.122:.268,thumb?.283:.113],[thumb?.577:.528,thumb?.13:.138]]){
        patch(22,15,(u,v)=>{
          const rim=Math.min(u,1-u,.6*v,.6*(1-v));
          const angle=(u-.5)*(2.14-.37*Math.pow(v*2-1,4));
          const q=base+v*height+.007*cos(4*u+k);
          const arch=sin(u*Math.PI)*sin(v*Math.PI);
          return finger(angle,q,-.38+smooth(rim,0,.081)*(1.48+1.42*arch+.21*sin(15*v+4*u+k)),10);
        },6);
      }
      // Expose a narrow ochre alignment thread at the index and thumb.
      if(k===0||k===4)patch(18,3,(u,v)=>finger((u-.5)*1.99,.763+.017*v+.008*cos(3*u),1.61,7));
    }
    patch(32,13,(u,v)=>{
      let a=(u-.5)*tau;
      const h=.778+.056*cos(a);
      return finger(a,h+(1-h)*v,.95+.41*gauss(v,.18,.14),3);
    });
    patch(32,3,(u,v)=>finger((u-.5)*tau,.773+.056*cos((u-.5)*tau)+v*.021,1.12,2));
    // Slightly recessed graphite flex panels, separated by raised fabric ribs.
    for(const centre of [j1,j2]){
      const span=centre===j1?.127:.094;
      if(eva&&!(thumb&&centre===j2)){
        // A single folded bellows with a sewn stop at either edge. No
        // detached rings when the fingers point directly into the light.
        patch(23,29,(u,v)=>{
          const a=(u-.5)*2.78;
          const bias=.044*sin(3*a+1.32*k)+.031*cos(6*a+2*k);
          const q=centre+(v-.5+bias)*span;
          const relief=sin(Math.PI*v*3)**2;
          const lift=smooth(Math.min(v,1-v,u,1-u),0,.085);
          return finger(a,q,-.61+lift*(1.47+1.33*relief+.15*sin(3*a+15*v)),1);
        },7);
        continue;
      }
      patch(16,11,(u,v)=>finger((u-.5)*2.67,centre+(v-.5)*span,.68,9));
      for(let l=0;l<3;l++)patch(16,4,(u,v)=>finger((u-.5)*2.77,centre+((l-1)*.32+(v-.5)*.21)*span,1.18+.91*sin(v*Math.PI),1));
    }
    for(const side of [-1,1]){
      if(eva){
        // A rolled seam shares a continuous profile, so no loose thread
        // floats off the silhouette between two knuckles.
        patch(8,33,(u,v)=>{
          const turn=smooth(Math.min(v,1-v),0,.08);
          const h=-.62+turn*(1.46+.46*gauss(u,.5,.136))*smooth(Math.min(u,1-u),0,.29);
          return finger(side*1.56+(u-.5)*.257,thumb?.04+v*.72:.28+v*.48,h,1);
        });
        continue;
      }
      patch(4,24,(u,v)=>finger(side*1.56+(u-.5)*.19,(thumb?.04+v*.72:.28+v*.48),.66+.49*sin(u*Math.PI),1));
      patch(2,26,(u,v)=>finger(side*1.56+(u-.5)*.038,(thumb?.04+v*.72:.28+v*.48),1.23,8));
    }
  }
  const geometry=new BufferGeometry();
  for(const [name,data,n] of [['position',pos,3],['uv',uv,2],['rig',rig,4],['grades',grades,2]])
    geometry.setAttribute(name,new Float32BufferAttribute(data,n));
  if(eva)geometry.setAttribute("tailor",new Float32BufferAttribute(tailor,3));
  geometry.setIndex(idx);
  geometry.computeVertexNormals();
  return geometry;
}

let shared,mission;
export function makeGlove(material,side) {
  shared??=shell();
  const hand=new Mesh(shared,material);
  hand.scale.x=-side;
  hand.frustumCulled=false;
  const bones=material.uniforms.bones.value;
  function pose(t,curl,spread,tension,byDigit,action){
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
      const k1=y+len*(thumb?.49:.447),k2=y+len*(thumb?.78:.722);
      const angles=[-bend,twist,turn,.088+grip*(thumb?.64:1.38)+jitter+.026*i,.064+grip*(thumb?.37:.78),thumb?.17:0];
      if(action) {
        if(action.fixed)for(let k=0;k<6;k++)angles[k]+=(action.fixed[i][k]-angles[k])*action.fixedWeight;
        const weight=action.weight;
        if(weight>0&&(i===0||thumb)){
          const target=thumb?action.thumb:action.index;
          for(let k=0;k<angles.length;k++)angles[k]+=(target[k]-angles[k])*weight;
        }
        material.uniforms.flex.value[i].set(y*.001,len*.001,angles[0],angles[3]);
        material.uniforms.pressure.value=action.pressure;
      }
      bones[j].copy(shift(x,y,z,R(-angles[0],angles[1],angles[2])));
      bones[j+1].copy(bones[j]).multiply(shift(x,k1,z,R(-angles[3],0,angles[5])));
      bones[j+2].copy(bones[j+1]).multiply(shift(x,k2,z,R(-angles[4],0,0)));
      const pads=material.uniforms.pads?.value;
      if(pads) {
        pads[j-1].set(x,y,z).multiplyScalar(.001).applyMatrix4(bones[j]);
        pads[j].set(x,k1,z).multiplyScalar(.001).applyMatrix4(bones[j+1]);
        pads[j+1].set(x,y+len*.90,z-2).multiplyScalar(.001).applyMatrix4(bones[j+2]);
      }
    }
  }
  function equipment(eva){
    if(eva)mission??=shell(true);
    hand.geometry=eva?mission:shared;
  }
  return {hand,pose,equipment};
}
