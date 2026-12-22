import {strict as assert} from 'node:assert';
import {sampleShot,criticalCos} from './shot.js';
import {createGeodesics} from './geodesic.js';
import {createSuit} from './suit.js';
import {Vector3} from 'three';

// Checks the clock, tetrad and angular boundaries over the whole shot.
assert(Math.abs(criticalCos(2)-23/31)<1e-13);
let prior=Infinity;
for(let i=0;i<=80*60;i++){
  let {r,gamma,U,v,radial,basis}=sampleShot(i/60);
  assert(r<=prior+1e-13);
  assert(Math.abs(basis.determinant()+1)<2e-12);
  assert(Math.abs(gamma*gamma-U.lengthSq()-1)<1e-10);
  assert(Math.abs(gamma-v*U.dot(radial)-1)<1e-10);
  assert(Math.abs(r*U.clone().cross(radial).length()-1.16)<1e-10);
  prior=r;
}
assert(Math.abs(sampleShot(62).r-3)<1e-13);
assert(Math.abs(sampleShot(69).r-2)<1e-13);

// A separate small-step reference integrator for the escaped rays.
function reference(r,alpha) {
  const h=.0015;
  let u=1/r,p=(Math.cos(alpha)-Math.sqrt(2/r))/(r*Math.sin(alpha)),phi=0;
  const F=x=>x*(3*x-1);
  while (u>0 && phi<24) {
    const k1=p,l1=F(u);
    const k2=p+h*l1/2,l2=F(u+h*k1/2);
    const k3=p+h*l2/2,l3=F(u+h*k2/2);
    const k4=p+h*l3,l4=F(u+h*k3);
    u+=h*(k1+2*k2+2*k3+k4)/6;
    p+=h*(l1+2*l2+2*l3+l4)/6;
    phi+=h;
  }
  assert(phi<24);
  return phi-u/p;
}
const g=createGeodesics(true);
const data=g.angles.image.data;
let max=0,tests=0,who;
for(let time of [0,12,32,45,50,61,62,63,68.99,69,69.01,72,75,76,76.5]) {
  let shot=sampleShot(time);
  g.update(shot);
  for(let j=0;j<=80;j++){
    const s=.02235+j*(.98-.02235)/80, x=1536*s, k=Math.floor(x), frac=x-k;
    const base=(1537+k)*2;
    const phi=data[base]*(1-frac)+data[base+2]*frac;
    const expected=reference(shot.r,shot.crit+(Math.PI-shot.crit)*s*s);
    const err=Math.abs(phi-expected);
    if(err>max){max=err;who={time,s,expected,phi};}
    tests++;
  }
}
console.log({tests,maxErrorRadians:max,where:who});
assert(max<.001);
console.log('Orbit, observer basis, critical angle, clock and sampled escape angles passed.');

// Walk the outer shell from the wrist. Independent finger tubes could
// look closed in a resting pose yet cut through the palm as it flexed.
function checkKnuckles(geometry) {
  const {position,rig}=geometry.attributes;
  const index=geometry.index.array;
  assert.equal(rig.itemSize,4);
  const parent=Uint32Array.from({length:position.count},(_,i)=>i);
  function find(i) {
    while(parent[i]!==i)i=parent[i]=parent[parent[i]];
    return i;
  }
  for(let i=0;i<index.length;i+=3) {
    const root=find(index[i]);
    parent[find(index[i+1])]=parent[find(index[i+2])]=root;
  }
  const wrist=find(0), fingers=new Set(), edges=new Map();
  for(let i=0;i<position.count;i++)if(find(i)===wrist){
    const a=rig.getX(i), b=rig.getY(i), f=rig.getZ(i), w=rig.getW(i);
    assert(a>=0 && a<16 && b>=0 && b<16 && f>=0 && f<=1 && w>=0 && w<=1);
    if(position.getY(i)>.14 && w>.99)fingers.add(Math.ceil(a/3));
  }
  assert.deepEqual(fingers,new Set([1,2,3,4]),'A finger is detached from the palm');
  for(let i=0;i<index.length;i+=3)if(find(index[i])===wrist){
    for(let j=0;j<3;j++){
      const a=index[i+j], b=index[i+(j+1)%3];
      // Exclude the cuff and end caps. Each edge through the knuckles
      // must have two adjacent faces with opposite winding.
      const y=(position.getY(a)+position.getY(b))*.5;
      if(y<.057 || y>.133)continue;
      assert.notEqual(a,b);
      const id=Math.min(a,b)*position.count+Math.max(a,b);
      const face=edges.get(id)||{count:0,orientation:0};
      face.count++;
      face.orientation+=a<b?1:-1;
      edges.set(id,face);
    }
  }
  assert(edges.size>0);
  for(const edge of edges.values()){
    assert.equal(edge.count,2,'Open or non-manifold knuckle edge');
    assert.equal(edge.orientation,0,'Inconsistent winding across knuckle');
  }
  console.log('Connected palm and four fingers.',edges.size,'shared edges checked.');
}

// Pose and audio use absolute story time. Sampling in any order must
// produce the same hand matrices, including during the breath hold.
const suit=createSuit(null);
let count=0,maxBend=0,pose;
const probe={setRenderTarget(){},clear(){},render(scene,camera) {
  scene.updateMatrixWorld();
  camera.updateMatrixWorld();
  pose=[];
  for(const root of scene.children)if(root.visible) {
    const [hand,arm]=root.children;
    if(!count)checkKnuckles(hand.geometry);
    const bend=hand.quaternion.angleTo(arm.quaternion);
    assert(bend<=.78001);
    maxBend=Math.max(maxBend,bend);
    const hem=new Vector3(0,-.4,0).applyMatrix4(arm.matrixWorld).project(camera);
    assert(Math.abs(hem.x)>1 || Math.abs(hem.y)>1 || hem.z>1 || hem.z<0);
    const {bones,pads}=hand.material.uniforms;
    assert(pads.value.every(p=>Number.isFinite(p.length())));
    assert(bones.value.every(b=>Math.abs(b.determinant()-1)<1e-6));
    pose.push(hand.matrixWorld.elements.slice(),...bones.value.map(b=>b.elements.slice()));
    count++;
  }
}};
function sampleHands(t,w=1920,h=1080) {
  const shot=sampleShot(t,w/h);
  assert(Object.values(shot.observer).every(Number.isFinite));
  return suit.draw(probe,shot,w,h,0,0)?pose:null;
}
const grips=sampleHands(46.73);
assert(grips?.length===34);
for (const [w,h] of [[1920,1080],[390,844]]) {
  for(let i=0;i<=80*24;i++)sampleHands(i/24,w,h);
}
assert.deepEqual(sampleHands(46.73),grips);
for(let i=0;i<=60;i++){
  const body=sampleShot(56.2+i/30).observer;
  assert(body.breath>.9 && body.inhale===0 && body.exhale===0 && body.strain===0);
}
assert.equal(sampleShot(77).light,0);
for(const t of [0,20,38.5,46.8,57,62,69,76.5,80]){
  const a=sampleShot(t), b=sampleShot(t,16/9,'original');
  assert.deepEqual(a.radial,b.radial);
  assert.deepEqual(a.U,b.U);
  assert.equal(a.r,b.r);
  assert.equal(a.light,b.light);
  assert.equal(b.observer,null);
  assert(Math.abs(b.basis.determinant()+1)<2e-12);
}
assert(!sampleShot(46.8).basis.equals(sampleShot(46.8,16/9,'original').basis));
console.log('Suit pose checks passed.',{count,maxBendDegrees:180*maxBend/Math.PI});
