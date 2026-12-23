import {
  BufferGeometry, Float32BufferAttribute, Mesh, Group, Vector3, BoxGeometry,
  TubeGeometry, CatmullRomCurve3, CircleGeometry,
} from 'three';
import {joint} from './articulation.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const { PI, sin, cos, exp, max, min, abs } = Math;
const tau = 2 * PI;
const V = (x, y, z) => new Vector3(x, y, z);
const polar = (a, s, r, z = r) => V(sin(a) * r, -s, cos(a) * z);
const bell = x => exp(-x*x);
function smooth(a, b, x) {
  const f = max(0, min(1, (x-a)/(b-a)));
  return f*f*(3-2*f);
}

// Work in millimetres from the wrist towards the elbow. Angle zero faces
// the back of the hand. A separate UV seam lets the fabric tile continuously.
function surface(n, rows, sample, wrap = true, fabric = false) {
  const pos = [], uv = [], index = [];
  for (let j=0; j<rows; j++) {
    for (let i=0; i<=n; i++) {
      const [p, u, v] = sample(i/n, j);
      pos.push(p.x, p.y, p.z);
      uv.push(u/100, v/100);
      if (i<n && j<rows-1) {
        const a = j*(n+1)+i, b = a+n+1;
        index.push(a,b,a+1, a+1,b,b+1);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  if (fabric) {
    // A constant diagonal across a bias fold makes a sawtooth under raking
    // light. Split along the shorter diagonal and average adjacent tangents.
    const at = i=>V(pos[i*3],pos[i*3+1],pos[i*3+2]);
    for (let k=0;k<index.length;k+=6) {
      const a=index[k], b=index[k+1];
      if (at(a).distanceToSquared(at(b+1)) < at(a+1).distanceToSquared(at(b))) {
        index[k+2]=b+1;
        index[k+3]=a;
        index[k+4]=b+1;
        index[k+5]=a+1;
      }
    }
    const normals = [];
    for (let j=0;j<rows;j++) for (let i=0;i<=n;i++) {
      const p = (x,y)=>at(max(0,min(rows-1,j+y))*(n+1)+(i+x+n)%n);
      const t = (x,y)=>p(x,y).sub(p(-x,-y));
      const ds = t(0,1).multiplyScalar(3).add(t(-1,1)).add(t(1,1));
      const da = t(1,0).multiplyScalar(3).add(t(1,-1)).add(t(1,1));
      ds.cross(da).normalize().toArray(normals,normals.length);
    }
    g.setAttribute('normal',new Float32BufferAttribute(normals,3));
    g.setIndex(index);
    return g;
  }
  g.setIndex(index);
  g.computeVertexNormals();
  if (wrap) {
    const normal = g.attributes.normal;
    for (let i=0; i<rows; i++) {
      const a = i*(n+1);
      const v = new Vector3().fromBufferAttribute(normal,a)
        .add(new Vector3().fromBufferAttribute(normal,a+n)).normalize();
      normal.setXYZ(a, v.x, v.y, v.z);
      normal.setXYZ(a+n, v.x, v.y, v.z);
    }
  }
  return g;
}

function turned(profile, n=64, from=-PI, to=PI) {
  return surface(n,profile.length,(t,j)=>{
    const a = from+(to-from)*t;
    const [s,r,z] = profile[j];
    return [polar(a,s,r,z), a*profile[0][1],s];
  }, to-from===tau);
}

// Three divisions give a flat centre, a small radius on the edges and
// smoothly rounded corners. Shared normals keep the six UV islands seamless.
function casting(w,h,d,b) {
  const g = new BoxGeometry(2,2,2,3,3,3);
  const {position,normal,uv} = g.attributes;
  for (let i=0;i<position.count;i++) {
    const {x,y,z} = new Vector3().fromBufferAttribute(position,i);
    const n = V(abs(x)===1?x:0,abs(y)===1?y:0,abs(z)===1?z:0).normalize();
    position.setXYZ(i, Math.sign(x)*(w/2-b)+n.x*b,
      Math.sign(y)*(h/2-b)+n.y*b, Math.sign(z)*(d/2-b)+n.z*b);
    normal.setXYZ(i,n.x,n.y,n.z);
    uv.setXY(i,uv.getX(i)*w*.01,uv.getY(i)*h*.01);
  }
  return g;
}

// Off-axis tucks die out before wrapping around the far side of the arm.
// Each entry gives position, azimuth, bias, reach, width and depth.
const folds = [
  [82, -.9, 14, 2.1, 3, 4.8], [96,.5,-19,2.7,4,6.7],
  [97, -2.5, 16, 1.6, 4.5, 5], [110,-.92, -25,2.3, 4,5.8],
  [116, .93,25,3,3.4,5.2], [131,.24,-24,1.5,5.3,8.2],
  [140,2.5,-16,1.8,5,6], [183,-1.4,-20,1.8,3.9,5.5],
  [190,.2,22,1.8,6,8], [208, 1.22,-33,2,4.8,7.2],
  [218,-.7,-28,1.6,4.9,8], [243,.3,39,2,6,7.6],
  [247,-2.7,23,1.3,5.6,9], [262,-1,-15,2,5,7],
  [276,.95,-34,2.3,6.2,8.8], [290,-.54,26,1.3,5.5,8],
  [311,2.2,24,1.3,6,8.6], [329,.3,-33,1.4,6,10],
  [360,-1.6,20,1.4,6.5,9], [376,.7,-34,1.8,5.2,7],
];

export function makeSleeve(m, side) {
  const batches = new Map();
  function add(key,g) {
    if (!batches.has(key)) batches.set(key,[]);
    batches.get(key).push(g);
    return g;
  }
  const ring = (key, profile, ...args) => add(key,turned(profile,...args));
  const phase = side*.83;
  const restraint = a => 157+5*sin(a-.85)+1.6*cos(2*a+phase);
  const hem = a => 68+1.5*sin(3*a+phase)+.9*cos(5*a);
  const tucks = folds.map(([d,a,bias,reach,w,h],i) =>
    [d+3.2*sin(i*2.3+phase), a+.21*cos(i+phase),bias+4*sin(i+phase),reach,w,h]);
  const socket=1000*(joint.forearm+joint.upperPattern+joint.capX-joint.socketX);
  const upperBelt=a=>458+4.8*cos(2*a+phase)+3*sin(a-.4);
  const radius = (s,band) => 65 - 5*smooth(62,49,s) + 11*smooth(55,95,s) + 11*smooth(109,285,s)
    - 5.4*(1-smooth(8,23,band)) + 1.7*sin(.034*s)
    - 3*smooth(240,305,s)+3*smooth(325,413,s)-6*smooth(465,560,s)-7*smooth(680,745,s);
  function drape(a,s,lift=0) {
    const band = abs(s-restraint(a));
    const loose = smooth(66,88,s)*smooth(10,27,band);
    const base = radius(s,band);
    // Bias-cut panels pull in at different azimuths as the cloth bunches up.
    const q = a + .028*sin(s*.047+phase) + .036*sin(a*2+s*.018);
    let fold = 1.9*sin(3*a+s*.022+phase) + 1.7*sin(5*a-s*.014)
      + .8*sin(10*a+.4*cos(s*.09)+phase) + .66*cos(15*a+s*.065)
      + .6*sin(s*.21 + 1.3*cos(4*a+phase) + 2*cos(a*3+s*.05));
    for (const [centre,axis,bias,reach,w,h] of tucks) {
      if (abs(centre-s)>abs(bias)+w*4) continue;
      const x = a-axis;
      const z = (s-centre-bias*sin(x)-2.05*cos(a*4+centre)-1.15*sin(a*7+phase))/w;
      const atten = exp((cos(x)-1)*reach);
      fold += h * atten * (.59*bell((z+1.41)/1.63)-1.2*bell(z)+.25*bell((z-1.85)/1.27));
    }
    const gathers = (2.1*sin(12*a+phase+s*.03)+1.2*cos(17*a-s*.028))
      * (bell((s-77)/17) + .57*bell((band-18)/12));
    // Keep a radial allowance between the crowns of the folds and the
    // hinge radii, including at the crests of the two raised welts.
    const elbow=smooth(233,276,s)*smooth(393,340,s);
    const cap=smooth(473,541,s)*smooth(741,676,s);
    const edge=smooth(socket-2,socket-31,s);
    const binding=smooth(11,21,abs(s-upperBelt(a)));
    const u=s+3*sin(3*a+phase)+4.3*cos(2*a-s*.023)+1.8*sin(6*a+.038*s)
      +cap*(3.6*sin(2*a+s*.019)+2.8*cos(.061*s+a+phase));
    const crease=sin(.28*u+.67*cos(.038*s+4*a));
    const padding=2.8*elbow+cap*(3.1+.45*sin(3*a+.037*s));
    const tuck=padding*(crease+.23*cos(.55*u));
    const ease=loose*fold*(1-.52*elbow-.42*cap);
    const relief=edge*((ease+tuck)*(.28+.72*binding)+gathers-3.8*(1-binding));
    const limit=94-7*smooth(400,453,s);
    const r=min(limit,base+relief)+lift;
    return polar(q,s,r,r*(1-.056*edge));
  }

  // Closely spaced rings at the gathered cuff, wider spacing near the elbow.
  const rows = [];
  for (let s=49;s<180;s+=2) rows.push(s);
  for (let s=181;s<400;s+=s<290?3:3.5) rows.push(s);
  for(let s=400;s<socket-1;s+=s<495?3:2.5)rows.push(s);
  rows.push(socket);
  // Concentrate angular samples across the inward-facing and dorsal panels.
  add('cloth',surface(78,rows.length,(u,j)=>{
    const theta = tau*(u-.5), a=theta-.415*sin(theta+.28), s=rows[j];
    return [drape(a,s),a*79,s];
  },true,true));
  // A pair of folded panel edges with raised welts. Keep the thread on the
  // cloth's triangulation even where a dart causes an abrupt change of slope.
  function welt(angle,width,first,last) {
    const section = [[-1,-1.1],[-.90,.55],[-.66,1.65],[.43,1.8],[.82,1.15],[1,-.75]];
    const path = rows.filter(s=>s>=first && s<=last);
    const point = (s,x,lift)=>drape(angle+x*width+.022*sin(s*.028+phase),s,lift);
    add('canvas',surface(section.length-1,path.length,(t,j)=>{
      const [x,lift] = section[Math.round(t*(section.length-1))];
      return [point(path[j],x,lift),x*width*80,path[j]];
    },false));
    for (const offset of [-.49,.35]) {
      for (let j=0;j<path.length-1;j+=2) {
        const end = min(path.length-1,j+2);
        add('thread',surface(2,end-j+1,(t,k)=>{
          const x = offset+(t-.5)*.010/width;
          const h = t===.5?2.19:1.78;
          const p = point(path[j+k],x,h);
          if (k===0) p.lerp(point(path[j+1],x,h),.31);
          return [p,t,path[j+k]];
        },false));
      }
    }
  }
  welt(-.57,.088,67,452);
  welt(1.47,.065,67,452);

  function band(key, line, profile, n=68, a0=-PI, a1=PI) {
    add(key,surface(n,profile.length,(u,j)=>{
      const a = a0+(a1-a0)*u, [dz,lift] = profile[j], s=line(a)+dz;
      return [drape(a,s,lift),a*76,s];
    },a1-a0===tau));
  }
  band('canvas',hem,[[-7,-1],[-6,1.85],[-5,2.4],[3.6,2.7],[5.4,2.3],[6,.55],[6.8,-1]]);
  band('thread',hem,[[2.65,2.58],[3.2,3.08],[3.76,2.57]]);
  band('canvas',restraint,[[-12.3,-2],[-12,1.5],[-11,2.65],[-9,3.2],[0,2.9],
    [9,3],[11,2.7],[12,1.8],[12.3,-1.2]]);
  for (const edge of [-9,9]) {
    band('thread',restraint,[[edge-.6,2.96],[edge,3.68],[edge+.6,2.91]]);
  }
  // A sewn load strap separates the elbow bellows from the shoulder.
  band('canvas',upperBelt,[[-12,-2.5],[-11,1.3],[-10,2.7],[-8,3.1],[0,2.9],
    [8,3.1],[10,2.7],[11,1.3],[12,-2.5]],80);
  for(const edge of [-8,8])band('thread',upperBelt,[[edge-.75,2.85],[edge,3.8],[edge+.75,2.85]],80);
  // Free end of the restraint, doubled back through a sewn keeper.
  band('canvas',restraint,[[-10,2],[-9.5,4.1],[-7,5.2],[7,5.2],[9.5,4.1],[10,2]],24,-.24,1.54);
  band('dark',restraint,[[-9.6,4.2],[-8.7,5.72],[8.7,5.72],[9.6,4.2]],5,-.28,-.19);
  band('red',restraint,[[-9.1,4.8],[-8.7,5.77],[8.7,5.77],[9.1,4.8]],3,-.16,-.102);
  band('canvas',restraint,[[-17,-1],[-15,3],[-12.5,5.9],[-10,7.1],[10,7.2],
    [12.5,6.1],[15,3.4],[17,-1]],7,.12,.30);

  // Padded neck, gathered on the glove side of a replaceable O-ring.
  const neck = [[-7,39,27],[-6.5,45,35],[-5,49,38],[-2,50,39],
    [1,49.7,39.2],[4,51,42],[7,53,46],[10.5,54,52],[14,54,54]];
  add('cloth',surface(64,neck.length,(t,j)=>{
    const a = tau*(t-.5),[s,x,z] = neck[j];
    const r = (.86*sin(11*a+phase+s*.12)+.61*sin(17*a-s*.095))*bell(s/8);
    return [polar(a,s,x+r,z+r),a*48,s];
  }));
  add('cloth',new CircleGeometry(1,48).scale(39.5,27.5,1).rotateX(-PI/2).translate(0,7,0));
  ring('gray',[[2.35,45,35],[3.15,51,42.7],[4.15,53.5,45.9],[6.3,55.3,50],[8,55.6,52]]);
  ring('seal',[[6.8,51,45],[7.7,56.6,53],[10,57.9],[12.3,58.8],[14,56.5],
    [25,57.8],[28,59.6],[32,59.6],[35,58.7],[52,60],[57,62]]);
  // Turned titanium housings. Closely spaced pairs at shoulders give hard
  // machined breaks without losing the small specular highlight on a bevel.
  ring('edge',[[12,57],[12.25,60.7],[13.35,61.9],[14.35,61.9],[15,61]]);
  ring('metal',[[14,60.2],[14.6,61.55],[15.5,62.2],[23.8,62.2],[24.9,61.5],[25.4,59.4],[25.6,57]]);
  ring('dark',[[25.4,58],[25.8,60.4],[26.7,60.8],[28.2,60.8],[28.65,59.3]]);
  ring('edge',[[30.4,59.4],[30.8,60.4],[31.9,60.4],[32.35,59.25]]);
  ring('metal',[[33.1,58.8],[33.45,62.3],[34.8,64.8],[36,65.1],[46.7,65.1],
    [48.35,64.5],[49.5,62.4],[49.8,60.2]]);
  ring('edge',[[45.3,65],[45.68,65.42],[46.32,65.42],[46.74,65]]);
  ring('seal',[[49,62],[49.4,65.1],[50.5,66.6],[53.4,66.6],[54.7,65],[55.9,63]]);
  ring('canvas',[[53,64],[54,66.6],[56,68.1],[59.2,68.1,66],[60.8,67.4,64],[62.7,65,62]]);
  ring('red',[[16.15,62],[16.5,62.55],[22.9,62.55],[23.1,62]],15,-1.67,-.61);
  ring('copper',[[16.15,62],[16.5,62.6],[22.9,62.6],[23.1,62]],3,-.565,-.505);
  ring('red',[[35.6,65],[35.88,65.45],[44.3,65.45],[44.6,65]],3,-.565,-.505);

  function place(key,g,a,s,r,x=0) {
    return add(key,g.translate(x,-s,r).rotateY(a));
  }
  function plate(key,a,s,r,w,h,d,b,x=0) {
    place(key,casting(w,h,d,b),a,s,r,x);
  }
  function screw(a,s,r,size,x=0) {
    const head=turned([[-.33,.41],[-.53,.48],[-.53,.78],[-.41,.96],[-.19,1],[.14,1]],12);
    head.scale(size,size*.72,size).rotateX(PI/2);
    place('edge',head,a,s,r,x);
    place('seal',new CircleGeometry(size*.52,12),a,s,r+size*.254,x);
    place('dark',new CircleGeometry(size*.39,6,1.6*a),a,s,r+size*.285,x);
  }
  const line = (key,points,count,r) =>
    add(key,new TubeGeometry(new CatmullRomCurve3(points),count,r,8,false));
  // Over-centre release lever, rocking pin, recessed slide and thumb ridges.
  const latch = .085;
  plate('seal',latch,39.5,64.3,45,15.8,8.7,1.8);
  plate('metal',latch,39.5,67.9,42.5,14.2,4.1,1.5);
  plate('dark',latch,39.5,70,34.5,9.5,1.6,.68,.7);
  plate('edge',latch,39.5,71.2,26.5,8,2.15,.81,-4);
  plate('metal',latch,39.5,72,19.4,6.45,1.6,.59,-.8);
  plate('red',latch,39.5,72.2,9.25,8.15,3.3,1.1,11.9);
  for (let k=-1;k<=1;k++) plate('red',latch,39.5,73.89,1.25,6.8,.91,.38,12+2.35*k);
  place('copper',turned([[-2,3.4],[-1.7,4.1],[.65,4.1],[1.35,3.65]],18).rotateX(PI/2),
    latch,39.5,71.5,-13.1);
  screw(latch,39.5,73.2,2.6,-13.1);
  for (const a of [-2.45,-.355,.431,1.232,2.145]) screw(a,19.9,62,2.68);
  for (const a of [-2.33,-1.768,-1.314,-.76,.608,1.41,2.16]) screw(a,40,64.94,3.14);
  // Folded lanyard staple with two ferrules through the lower body.
  const staple = -1.047;
  plate('metal',staple,40,65.18,22.5,8.9,3.6,1.18);
  for (const sign of [-1,1]) {
    place('copper',turned([[-1.58,2.4],[-1.21,2.9],[1.8,2.9]],12).rotateX(PI/2),
      staple,39.9,67.55,7.35*sign);
  }
  line('edge',[[-7.4,66],[-7.55,72],[-6.4,76],[0,76.2],[6.4,76],[7.55,72],[7.4,66]]
    .map(([x,z])=>V(x,-39.9,z).applyAxisAngle(V(0,1,0),staple)),20,1.45);

  // Two insulated runs share a saddle but leave the gland at different
  // radii. Their last few millimetres disappear beneath the restraint.
  const gland = .928;
  plate('seal',gland,45.2,65,24,21.5,9,2);
  plate('metal',gland,45.2,68.4,21.8,20,9.5,2.26);
  plate('gray',gland,45.5,73.4,15.2,11.2,1.4,.65);
  for (const sign of [-1,1]) {
    const a = gland+.069*sign;
    const r = 71+.9*sign;
    place('copper',turned([[51,4.55],[53,5.26],[57.6,5.26],[58.5,4.4]],6),a,0,r);
    place('metal',turned([[57,4.1],[58.5,4.6],[62,4.55],[62.7,3.6]],12),a,0,r);
    place('seal',turned([[61.6,3.4],[63,3.92],[66.5,3.8],[68,2.85]],12),a,0,r);
    const off = .052*sign;
    const wire = [polar(a,65,r),polar(a,71,r+.65),polar(.90+off,82,79.4),
      polar(.824+off,95,85.8),polar(.695+off,107,84.1),polar(.581+off,126,80.3),
      polar(.55+off,134,79),drape(.52+off,142,2.2),drape(.51+off,151,-1.85)];
    line(sign===1?'metal':'dark',wire,36,sign===1?1.73:2.62);
  }
  plate('canvas',.58,127,71.5,30.5,17.4,13.5,3.35);
  plate('seal',.58,127,77.2,23,10.4,3.25,1.34);
  plate('edge',.58,127,82.5,16.4,7.9,2.04,.79);
  for (const sign of [-1,1]) {
    plate('metal',.58,127,80,4.6,8.4,6.2,.93,8.97*sign);
    screw(.58,127,82.7,1.91,8.97*sign);
  }

  // Local ambient occlusion for the stitch gutters, compressed folds and
  // bearing shoulders. It is independent of the incident disc illumination.
  function occlusion(key,x,s,z) {
    if (s>61 && (key==='cloth' || key==='canvas' || key==='thread')) {
      const a = Math.atan2(x,z/.944);
      const dist = abs(s-restraint(a));
      const height = Math.hypot(x,z/.944)-radius(s,dist);
      const inset = .22*bell((s-hem(a)-6.2)/3.4)+.26*bell((dist-11.95)/4);
      const seam = .22*bell((a+.55)/.107)+.17*bell((a-1.47)/.09);
      const clip = .29*bell((a-.59)/.235)*bell((s-127)/13);
      const fabric = .83+min(.11,height*.044);
      const shoulder=.18*bell((abs(s-upperBelt(a))-11)/4)+.27*smooth(692,socket,s);
      const value = key==='cloth'?fabric-inset-seam*smooth(459,450,s)-clip-shoulder:.84+.015*height;
      return max(.25,min(.98,value));
    }
    if (key==='cloth') return .84-.29*bell((s-7)/5);
    if (key==='seal') return .73-.2*bell((s-30)/5);
    return key==='edge'?.97:.87;
  }

  const result = new Group();
  result.name = side<0?'Left sleeve':'Right sleeve';
  for (const [key,parts] of batches) {
    const g = mergeGeometries(parts);
    const p = g.attributes.position;
    const grades = new Float32Array(p.count*2);
    for (let i=0;i<p.count;i++) {
      grades[i*2+1] = occlusion(key,p.getX(i),-p.getY(i),p.getZ(i));
    }
    g.setAttribute('grades',new Float32BufferAttribute(grades,2));
    g.scale(.001*side,.001,.001);
    if (side<0) {
      const indices = g.index.array;
      for (let i=0;i<indices.length;i+=3) {
        const b = indices[i+1];
        indices[i+1] = indices[i+2];
        indices[i+2] = b;
      }
    }
    const mesh = new Mesh(g,m[key]);
    // The GPU bends the cloth well outside the axial rest-pose bounds.
    if(m[key].defines?.SLEEVE)mesh.frustumCulled=false;
    mesh.name = key;
    result.add(mesh);
  }
  return result;
}

// EVA option for the pressure bearing. All dimensions follow the measured
// cuff profile above. Keep the other ten modes' draw lists and meshes intact.
export function makeEvaCuff(m,side) {
  const group=new Group(),batches=new Map();
  group.name='Sealed pressure bearing';
  const add=(id,g)=>{
    if(!batches.has(id))batches.set(id,[]);
    batches.get(id).push(g);
  };
  function arc(id,a,b,p,n=26){add(id,turned(p,n,a,b))}
  function lug(id,a,s,r,w,h,d,edge){
    add(id,casting(w,h,d,edge).translate(0,-s,r).rotateY(a));
  }
  // Curved enamel arrow on the glove-side lock band. The mask follows
  // the fitted surface and remains readable on mirrored armatures.
  const lock=surface(42,3,(u,j)=>{
    const v=j*.5;
    const a=-1.619+.966*u;
    const s=16.69+6.02*v;
    return [polar(a,s,62.69),100*(side<0?1-u:u),100*v];
  },false);
  const stamp=new Float32Array(lock.attributes.position.count*2);
  for(let i=0;i<stamp.length;i+=2){stamp[i]=11;stamp[i+1]=.91}
  lock.setAttribute('grades',new Float32BufferAttribute(stamp,2));
  lock.scale(.001*side,.001,.001);
  if(side<0)for(let k=0,i=lock.index.array;k<i.length;k+=3){
    const t=i[k];i[k]=i[k+1];i[k+1]=t;
  }
  group.add(new Mesh(lock,m.red));
  // Removable, staggered thermal covers on the outer bearing race.
  for(const [a,b] of [[-2.19,-1.35],[-1.308,-.523],[.506,.703],[1.191,2.057],[2.098,2.82],[-3.426,-2.255]]){
    arc('dark',a,b,[[34.6,64.6],[35.36,65.62],[47.13,65.55],[47.86,64.8]]);
    arc('porcelain',a+.022,b-.022,[[35.28,65.2],[35.64,65.95],[36.74,66.69],[37.3,66.83],[44.39,66.83],[45.85,66.22],[46.45,65.6],[46.6,65.]]);
    for(const cut of [a+.034,b-.034])lug('edge',cut,40.7,66.67,1.26,8.14,.64,.24);
  }
  for(const [a,b]of [[-3.2,-1.72],[-.453,1.04],[1.306,3.05]]){
    arc('porcelain',a,b,[[14.8,61.9],[15.35,62.4],[16.2,62.61],[22.73,62.61],[23.57,62.41],[24.21,61.99]],37);
  }
  // Captive screw seats and the two narrow rails on each side of the
  // guide. Stay within the bearing envelope underneath the press guard.
  for(const a of [-2.78,-1.902,-1.475,1.502,1.927,2.626]){
    const disk=(key,r,z,n)=>add(key,new CircleGeometry(r,n,.39*a)
        .translate(0,-40.65,z).rotateY(a));
    disk('gray',3.24,66.92,26);
    disk('edge',2.63,67.06,26);
    disk('seal',1.43,67.18,6);
    disk('dark',1.04,67.23,6);
  }
  for(const [a,b] of [[-1.654,-.627],[.461,1.02]]){
    arc('edge',a,b,[[24.51,61.3],[24.81,61.89],[25.11,61.9],[25.23,60.39]],38);
    arc('gray',a,b,[[30.29,59.24],[30.47,60.66],[30.69,60.67],[30.78,59.48]],42);
  }
  for(let i=0;i<17;i++){
    const angle=-1.264+.0411*i;
    if(i===6||i===15)continue;
    lug(i===0||i===16?'copper':'gray',angle,40.53,66.94,i%5===0?1.42:.74,i%4===0?5.87:3.18,.41,.19);
  }
  for(let j=0;j<27;j++){
    const a=j*tau/27+.03;
    arc('metal',a,a+.17,[[27.45,60.71],[27.92,61.03],[28.81,61.13],[29.14,60.71]],5);
  }
  arc('copper',-1.586,-.721,[[10.07,57.74],[10.71,58.79],[11.4,59.06],[11.8,58.42]]);
  for(const [id,pieces]of batches){
    const g=mergeGeometries(pieces).scale(.001*side,.001,.001);
    if(side<0)for(let k=0,i=g.index.array;k<i.length;k+=3){
      const t=i[k];i[k]=i[k+1];i[k+1]=t;
    }
    group.add(new Mesh(g,m[id]));
  }
  return group;
}

