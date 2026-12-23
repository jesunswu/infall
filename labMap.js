import {WebGLRenderer,PerspectiveCamera,Mesh,Scene,Group,Line,LineLoop,MeshBasicMaterial,LineBasicMaterial,Vector3,SphereGeometry,RingGeometry,BufferGeometry,DoubleSide} from 'three';
function xyz(x,t,p,a){
 const s=Math.sin(t),m=Math.sin(p),n=Math.cos(p);
 return new Vector3((x*m+a*n)*s,x*Math.cos(t),(x*n-a*m)*s);
}
const point=e=>xyz(e.x,e.theta,e.phiIn,e.spin);
export function createMap(canvas){
 const renderer=new WebGLRenderer({canvas,alpha:true,antialias:true});
 renderer.setClearColor(0,0);renderer.setPixelRatio(Math.min(2,devicePixelRatio));
 const scene=new Scene(),camera=new PerspectiveCamera(35,1,.025,1700),traces=new Group(),black=new Group();
 scene.add(traces,black);
 let modelLimit;let yaw=1.27,alt=.48,dist=1,zoom=1,drag,model;
 const dot=(r,color,group)=>{const s=new Mesh(new SphereGeometry(r,18,12),new MeshBasicMaterial({color}));group.add(s);return s};
 const eye=dot(.28,0xfff6d9,scene);
 const line=(pts,color,opacity,g,ring=false)=>{
   const obj=new (ring?LineLoop:Line)(new BufferGeometry().setFromPoints(pts),new LineBasicMaterial({color,opacity,transparent:opacity<1,depthWrite:opacity===1}));
   g.add(obj);return obj;
 };
 const loop=(x,a,color,opacity)=>line(Array.from({length:200},(_,i)=>xyz(x,Math.PI/2,i*Math.PI/100,a)),color,opacity,black,true);
 function rebuild(s,limit){
   model=s;modelLimit=limit;
   for(const group of [black,traces]){
     for(const o of group.children){o.geometry.dispose();o.material.dispose()}
     group.clear();
   }
   const a=s.spin,r=s.xH,extent=s.x0;
   const surface=(staticLimit)=>{
     const b=new SphereGeometry(1,32,20),pos=b.attributes.position;
     for(let i=0;i<pos.count;i++){
       const t=Math.acos(pos.getY(i)),p=Math.atan2(pos.getX(i),pos.getZ(i)),x=staticLimit?1+Math.sqrt(1-(a*Math.cos(t))**2):r;
       pos.setXYZ(i,...xyz(x,t,p,a).toArray());
     }
     const m=new Mesh(b,new MeshBasicMaterial({color:staticLimit?0x7bd9f5:0x000000,wireframe:staticLimit,transparent:staticLimit,opacity:staticLimit?.13:1}));
     black.add(m);
   };
   surface(false);if(a)surface(true);
   for(let i=5;i<extent*1.2;i+=5)loop(i,a,0x80afc6,i%10===0?.27:.14);
   for(const rad of [r,6.2,extent])loop(rad,a,rad===r?0xfffff0:0xedb678,.63);
   for(let j=0;j<8;j++)line([0,extent*1.1].map(x=>xyz(x,Math.PI/2,j*Math.PI/4,a)),0x6a889f,.22,black);
   line([new Vector3(0,-r*2,0),new Vector3(0,r*2,0)],0xa6cad5,.6,black);
   const gas=new Mesh(new RingGeometry(Math.hypot(a,6.2),Math.hypot(a,Math.min(40,extent)),128),new MeshBasicMaterial({side:DoubleSide,opacity:.062,color:0xfbb76b,transparent:true,depthWrite:false}));
   gas.rotation.x=Math.PI/2;black.add(gas);
   const end=limit??s.tEnd,split=Math.min(end,s.tTurn??s.tH??s.tEnd);
   for(const [t,z,color] of [[0,split,0xffce89],[split,end,0x92ddea]]){
     if(z<=t)continue;
     const sample=Array.from({length:841},(_,j)=>point(s.sample(t+(z-t)*(.5-.5*Math.cos(j*Math.PI/840)))));
     line(sample,color,1,traces);const ghost=line(sample,color,.18,traces);ghost.material.depthTest=false;
   }
   for(const e of s.events.filter(e=>e.time<=end&&['turn','equator','horizon','start'].includes(e.type))){
     const d=dot(e.type==='start'?.26:.17,e.type==='turn'?0x7febff:e.type==='equator'?0xd18a51:0xdbe6fd,traces);
     d.position.copy(point(s.sample(e.time)));
   }
 }
 function draw(){
   if(!model||!canvas.clientWidth)return;
   const w=canvas.clientWidth,h=canvas.clientHeight;
   renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
   dist=3.55*Math.min(model.x0,24)/zoom;
   const c=Math.cos(alt);camera.position.set(c*Math.sin(yaw),Math.sin(alt),c*Math.cos(yaw)).multiplyScalar(dist);
   camera.lookAt(0,0,0);eye.scale.setScalar(dist/65);
   renderer.render(scene,camera);
 }
 const scale=f=>{zoom=Math.min(6,Math.max(.25,zoom*f));draw()};
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=e};
 canvas.onpointermove=e=>{if(drag){yaw-=(e.clientX-drag.clientX)*.01;alt=Math.max(-1.55,Math.min(1.55,alt+(e.clientY-drag.clientY)*.01));drag=e;draw()}};
 canvas.onlostpointercapture=()=>drag=null;
 canvas.onwheel=e=>{e.preventDefault();scale(Math.exp(-e.deltaY*.001))};
 canvas.ondblclick=()=>{zoom=Math.min(1,24/model.x0);alt=.48;yaw=1.27;draw()};
 new ResizeObserver(draw).observe(canvas);
 return {scale,update(s,t,limit){
   if(s!==model||limit!==modelLimit){if(!model||s.x0!==model.x0)zoom=Math.min(1,24/s.x0);rebuild(s,limit)}
   eye.position.copy(point(s.sample(t)));draw();
 }};
}
