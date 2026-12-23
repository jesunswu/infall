import {Group,Mesh,LatheGeometry,Vector2,CylinderGeometry,TorusGeometry} from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Viewed from inside the helmet only when looking down or to the side.
// The folds over the neck seal have planar UVs. A lathed seam with angular
// UVs here would stretch the weave to a singular point beneath the eye.
export function makeYoke(m) {
  const group=new Group(),batches=new Map();
  group.name='Neck lining and chest restraint';
  const add=(id,g)=>{
    if(!batches.has(id))batches.set(id,[]);
    batches.get(id).push(g.index?g.toNonIndexed():g);
  };
  function ring(id,profile){
    const g=new LatheGeometry(profile.map(([r,y])=>new Vector2(r,y)).reverse(),96);
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i);
      const a=Math.atan2(x,z),r=Math.hypot(x,z);
      const quilt=.39*Math.sin(.106*x+.04*z)+.18*Math.sin(.225*z-.11*x);
      const tuck=.31*Math.sin(a*59+.18*r)*Math.min(1,r/115);
      p.setY(i,p.getY(i)+quilt+tuck);
    }
    g.computeVertexNormals();
    add(id,g.translate(0,0,78));
  }
  ring('seal',[[0,-147.4],[21,-147.7],[57,-147.3],[71,-147.7],[94,-147.8],
    [105,-147.2],[109,-148.3],[115,-148.9],[119,-147.7],[122,-147.6],[127,-151.9]]);
  ring('dark',[[111,-148.8],[112,-147.5],[114.5,-147.4],[115.1,-148.8]]);
  const box=(id,x,y,z,w,h,d,r)=>add(id,new RoundedBoxGeometry(w,h,d,2,r).translate(x,y,z));
  const tilt=-.95;
  function face(id,x,y,z,w,h,d,r){
    add(id,new RoundedBoxGeometry(w,h,d,2,r).translate(x,y,z).rotateX(tilt).translate(0,-219,-122));
  }
  // The chest pack tapers into the existing soft torso tube. Restraints
  // pass beneath the upper flap; a continuous dark lip seals the top.
  box('canvas',0,-428,-70,293,435,125,38);
  box('cloth',0,-384,-91,256,339,103,31);
  box('dark',0,-286,-138,187,101,22,10);
  box('gray',0,-292,-148,182,83,13,6);
  box('canvas',0,-347,-144,183,35,17,8);
  for(const s of [-1,1]){
    box('canvas',114*s,-355,-110,32,265,58,13);
    box('thread',104*s,-343,-137,1.5,195,6,.64);
    box('dark',114*s,-247,-116,37,18,55,5);
    box('metal',114*s,-245,-117,39,12,56,4);
    box('canvas',114*s,-249,-122,23,33,50,5);
    box('thread',114*s,-253,-147,21,1.5,1.5,.61);
  }
  face('seal',0,0,0,185,57,20,8);
  face('metal',0,0,9,179,51,9,4);
  face('dark',0,0,13,169,44,4,1.9);
  face('gray',0,0,14,128,39,3,1.4);
  face('seal',0,0,16,98,29,2,.99);
  face('metal',0,0,17,85,22,4,1.9);
  for(let i=-5;i<=5;i++){
    face('dark',i*6,0,19,3,15,2,.96);
  }
  face('red',-55,0,16,12,32,5,2.1);
  face('thread',-55,9,18.6,10,1.45,.5,.19);
  face('copper',55,0,16,8,28,3,1.38);
  for(const s of [-1,1])for(const y of [-12,12]){
    const disk=(id,r,d,z,n)=>add(id,new CylinderGeometry(r,r,d,n)
      .rotateX(Math.PI/2).translate(75*s,y,z).rotateX(tilt).translate(0,-219,-122));
    disk('edge',3.52,1.9,15.1,16);
    disk('seal',1.73,.62,16.1,6);
  }
  // Keeper on the front locking ring.
  box('seal',0,-177,-76,55,21,11,4);
  box('metal',0,-176,-79,49,17,11,3.4);
  box('red',0,-174,-81,27,14,10,2.1);
  box('thread',0,-167,-81,3,1,8,.45);
  for(const s of [-1,1])add('edge',new TorusGeometry(2,.75,5,12).rotateX(Math.PI/2).translate(19*s,-167.4,-79));
  for(const [id,parts] of batches){
    const g=mergeGeometries(parts),{position:p,uv}=g.attributes;
    for(let j=0;j<p.count;j++)uv.setXY(j,p.getX(j)*.01,(p.getZ(j)+.64*p.getY(j))*.01);
    g.scale(.001,.001,.001);
    const mesh=new Mesh(g,m[id]);
    mesh.name=id;
    group.add(mesh);
  }
  return group;
}
