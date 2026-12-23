import {Vector3,Group,Mesh,CylinderGeometry,Matrix4} from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// The replacement finger guard slips over the existing left over-centre
// lever. Dimensions in mm, then converted to suit metres. +Z is the push
// plate normal. Its 29 x 15 mm flat is the actual constraint in kerrBody.
export const clasp={angle:-.085,centre:new Vector3(0,-.0395,0),height:.084,
  travel:.0014,x:-.005,flat:[.0145,.0075]};

export function makeClasp(m) {
  const socket=new Group(),cap=new Group();
  socket.position.copy(clasp.centre);
  socket.rotation.y=clasp.angle;
  socket.name='Guard · left wrist';
  cap.name='Press plate';
  socket.add(cap);
  const seat=new Map(),button=new Map();
  function add(set,id,g,x,y,z){
    if(!set.has(id))set.set(id,[]);
    set.get(id).push(g.translate(x,y,z));
  }
  function box(set,id,x,y,z,w,h,d,r){
    add(set,id,new RoundedBoxGeometry(w,h,d,2,r),x,y,z);
  }
  function disk(id,x,y,z,r,h,n=20){
    const g=new CylinderGeometry(r,r,h,n).rotateX(Math.PI/2).toNonIndexed();
    add(seat,id,g,x,y,z);
  }
  // Boot, satin housing, and a recessed, movable oxide-red tactile cap.
  box(seat,'seal',0,0,67,58,30,12,3.1);
  box(seat,'metal',0,0,72,55,27,8.7,2.7);
  box(seat,'dark',-5,0,76,39.8,24.5,4.1,1.8);
  box(seat,'seal',-5,0,77.2,37.9,22.8,4.7,2.1);
  box(button,'red',-5,0,80.7,34,20,6.6,2.5);
  // White corner registration lines remain visible when the pad is down.
  for(const sign of [-1,1]){
    box(button,'thread',-5+sign*13.2,0,83.97,.75,12.3,.20,.08);
    box(seat,'edge',-3,sign*12.49,76,39,.8,1.7,.35);
    box(seat,'edge',-25.72,sign*6,76.2,1.55,8,1.1,.35);
  }
  disk('dark',20.4,0,76.2,6.47,1.6);
  disk('copper',20.4,0,77.4,5.17,1.63);
  disk('edge',20.4,0,78.2,3.24,1.47);
  disk('seal',20.4,0,78.95,1.84,.24,6);
  for(const sign of [-1,1])for(let k=0;k<3;k++){
    box(seat,k===0?'copper':'edge',17.6+2.6*k,sign*8.67,76.26,1.16,3,1,.38);
  }
  const scale=new Matrix4().makeScale(.001,.001,.001);
  for(const [set,parent] of [[seat,socket],[button,cap]]){
    for(const [key,parts] of set){
      const g=mergeGeometries(parts);
      g.applyMatrix4(scale);
      const p=g.attributes.position;
      for(let i=0;i<p.count;i++)g.attributes.uv.setXY(i,p.getX(i)*10,p.getY(i)*10);
      const mesh=new Mesh(g,m[key]);
      mesh.name=key;
      parent.add(mesh);
    }
  }
  socket.visible=false;
  return {socket,cap};
}
