import {Group,Mesh,BufferGeometry,Float32BufferAttribute,Matrix4,Vector3,Vector2,Quaternion,BoxGeometry,CylinderGeometry,SphereGeometry,TorusGeometry,TubeGeometry,PlaneGeometry,CatmullRomCurve3,LatheGeometry,CanvasTexture,LinearFilter,LinearMipmapLinearFilter,Color,DoubleSide,MeshBasicMaterial,NormalBlending,ShaderMaterial} from 'three';
import {V,Q,aim,rad} from './evaMotion.js';
const caches=new Map(),m=new Matrix4(),u=V(),Y=V(0,1,0),zq=Q().setFromAxisAngle(V(1,0,0),Math.PI/2);
function cached(name,make){if(!caches.has(name))caches.set(name,make());return caches.get(name)}
const id=Q(),axis=(v,q)=>v?q.setFromUnitVectors(Y,v):q;
const swatch=new Color(),One=V(1,1,1),point=(v)=>v.isVector3?v:V(...v);
const paintCache=new Map();
// The fourth channel is a surface class: matte / metal / MLI / gasket / radiator / emit / markings.
export const P={
 ice:[.70,.72,.72,0],fog:[.445,.488,.524,0],bone:[.73,.685,.569,0],navy:[.048,.075,.094,0],
 ink:[.022,.025,.030,3],steel:[.226,.256,.286,1],alloy:[.525,.57,.616,1],nickel:[.65,.62,.55,1],
 dark:[.064,.077,.091,1],graphite:[.139,.151,.156,1],gold:[.72,.367,.053,2],foil:[.638,.615,.518,2],
 blackFoil:[.069,.066,.066,2],honey:[.95,.48,.026,0],hazard:[1,.575,.053,0],red:[.58,.032,.013,0],
 oxide:[.56,.115,.039,0],grid:[.059,.066,.083,4],blue:[.025,.063,.137,4],black:[.013,.017,.022,0],
 rubber:[.044,.048,.055,3],glass:[.019,.033,.044,1],copper:[.56,.214,.07,1],ceramic:[.197,.231,.254,0],
 cyan:[.144,.581,.703,0],strap:[.69,.636,.481,3],orange:[.92,.19,.018,0],
 // Vacuum-fired zirconia, painted magnesium, shot-peened titanium,
 // passivated stainless steel, fused silica and sintered filters.
 white:[.852,.848,.818,0],pearl:[.741,.753,.746,0],milk:[.855,.829,.776,0],
 pale:[.621,.649,.665,0],mist:[.477,.531,.576,0],cobalt:[.045,.072,.121,0],
 graphiteBlue:[.093,.138,.187,0],ti:[.323,.364,.398,1],satin:[.615,.639,.648,1],
 bronze:[.581,.39,.184,1],inox:[.647,.683,.709,8],brass:[.65,.387,.131,8],
 clear:[.025,.048,.061,6],shade:[.045,.081,.126,6],sapphire:[.013,.031,.079,6],
 porous:[.102,.124,.146,7],carbon:[.044,.055,.065,9],vent:[.14,.153,.16,10],
 heat:[.05,.072,.099,11],blackMetal:[.054,.069,.086,8],silverMLI:[.657,.68,.715,2],
 ochre:[.902,.383,.035,0],cadmium:[.812,.124,.046,0],enamel:[.014,.019,.025,0]};
export const lit=(r,g,b)=>[r,g,b,5];

// A constant-radius rolled lip around a machined panel. Plan corner radius
// and edge roll are independent. Re-entrant edges have the same topology
// as outside edges, so the aperture in a frame is a real hole.
function stamped(size,r,e,t,n){
 const x=size[0]*.5,y=size[1]*.5,z=size[2]*.5;
 r=Math.min(x,y,r);e=Math.min(r,z,e,t?t*.5:e);
 const p=[],norm=[],uv=[],I=[],m=4*(n+1);
 function rim(d,h,c,s){
   for(let k=0;k<4;k++)for(let j=0;j<=n;j++){
    const theta=Math.PI*.5*(j/n+k),a=Math.cos(theta),b=Math.sin(theta);
    const u=(x-r)*(k===0||k===3?1:-1)+(r-d)*a;
    const v=(y-r)*(k<2?1:-1)+(r-d)*b;
    p.push(u,v,h);norm.push(a*c,b*c,s);uv.push(.5+u/(2*x),.5+v/(2*y));
   }
 }
 function strip(a,b){
   for(let j=0;j<m;j++){const k=(j+1)%m;I.push(a+j,a+k,b+j,a+k,b+k,b+j)}
 }
 function edge(front,inside){
   const sign=inside?-1:1,zs=front?1:-1,base=inside?t:0;
   const start=p.length/3;
   for(let j=0;j<=(n>=4?2:1);j++){
     const a=j*Math.PI/(n>=4?4:2),c=Math.cos(a),s=Math.sin(a);
     rim(base+sign*e*(1-c),zs*(z-e*(1-s)),sign*c,zs*s);
     if(j){const i=start+j*m;front!==inside?strip(i-m,i):strip(i,i-m)}
   }
   return [start,p.length/3-m];
 }
 const [a,b]=edge(false,false),[c,d]=edge(true,false);
 strip(a,c);
 if(t){
    const [f,g]=edge(false,true),[h,k]=edge(true,true);
    strip(h,f);strip(g,b);strip(d,k);
 }else for(let i=1;i<m-1;i++)I.push(d,d+i,d+i+1,b,b+i+1,b+i);
 const g=new BufferGeometry();
 for(const [k,a,n] of [['position',p,3],['normal',norm,3],['uv',uv,2]])g.setAttribute(k,new Float32BufferAttribute(a,n));
 g.setIndex(I);return g;
}
// Store a full subassembly as one indexed draw. Geometry never depends on camera or clock.
export class Kit{
 constructor(){this.xyz=[];this.N=[];this.C=[];this.uv=[];this.I=[]}
 put(g,p,scale=One,paint=P.ice,q=id){
  const {position:a,normal:b,uv}=g.attributes,L=a.count,idx=g.index,k=this.xyz.length/3;
  m.compose(point(p),q,scale);
  const skin=typeof paint==='string'?P[paint]:paint;
  for(let j=0;j<L;j++){
    u.fromBufferAttribute(a,j).applyMatrix4(m);
    this.xyz.push(u.x,u.y,u.z);u.fromBufferAttribute(b,j).divide(scale).applyQuaternion(q).normalize();
    this.N.push(u.x,u.y,u.z);this.uv.push(uv?uv.getX(j):0,uv?uv.getY(j):0);
    this.C.push(skin[0],skin[1],skin[2],skin[3]);
  }
  if(idx)for(let j=0;j<idx.count;j++)this.I.push(k+idx.getX(j));
  else for(let j=0;j<L;j++)this.I.push(k+j);
  return this;
 }
 box(p,size,c='fog',bevel=0,q=id){
  if(bevel>0)return this.panel(p,size,c,bevel,bevel,q,2);
  return this.put(cached('cube',()=>new BoxGeometry()),p,V(...size),c,q);
 }
 panel(p,size,c,r,e,q=id,n=5){
  return this.put(cached('plate'+size+':'+[r,e,n],()=>stamped(size,r,e,0,n)),p,One,c,q);
 }
 bezel(p,size,c,r,e,t,q=id,n=5){
   return this.put(cached('rim'+size+':'+[r,e,t,n],()=>stamped(size,r,e,t,n)),p,One,c,q);
 }
 // Closed or open axisymmetric sections. [radius, axial distance] traces
 // the outline from back to front. Separate pieces share the same seal land.
 turn(p,profile,c,q=id,n=48,a0=0,sweep=2*Math.PI){
   const g=cached('turn'+[profile,n,a0,sweep],()=>{
     const a=new LatheGeometry(profile.map(([r,h])=>new Vector2(r,h)),n,a0,sweep);
     return a.rotateX(Math.PI*.5);
   });
   return this.put(g,p,One,c,q);
 }
 line(a,b,r,c='steel',n=10,r2=r){
   const p=point(a),d=point(b).clone().sub(p),h=d.length();
   if(h<1e-6)return this;
   const q=Q().setFromUnitVectors(Y,d.clone().normalize());
   return this.put(cached('c'+n+'/'+(r2/r),()=>new CylinderGeometry(r2/r,1,1,n)),p.clone().addScaledVector(d,.5),V(r,h,r),c,q);
 }
 disc(x,y,z,r,h,c='steel',n=18){return this.line([x,y,z-h/2],[x,y,z+h/2],r,c,n)}
 ring(p,r,a,c='steel',q=id,n=40,s=8){
   return this.put(cached('tor'+r+':'+a+':'+n+':'+s,()=>new TorusGeometry(r,a,s,n)),p,One,c,q);
 }
 ball(p,size,c='steel',n=14){return this.put(cached('ball'+n,()=>new SphereGeometry(1,n,Math.ceil(n*.66))),p,Array.isArray(size)?V(...size):V(size,size,size),c);}
 hose(list,r,c='dark',n=18,s=8){
   const path=new CatmullRomCurve3(list.map(point));
   return this.put(new TubeGeometry(path,n,r,s,false),[0,0,0],One,c);
 }
 bolt(x,y,z,r=.008){
   this.disc(x,y,z,r*1.16,r*.14,'rubber',10);this.disc(x,y,z+r*.166,r,r*.25,'satin',12);
   this.disc(x,y,z+r*.303,r*.43,r*.04,'black',6);return this;
 }
 mesh(parent,mat,pos=[0,0,0],q=id){
   const g=new BufferGeometry();
   for(const [k,a,n] of [['position',this.xyz,3],['normal',this.N,3],['finish',this.C,4],['uv',this.uv,2]])g.setAttribute(k,new Float32BufferAttribute(a,n));
   g.setIndex(this.I);g.computeBoundingSphere();
   const mesh=new Mesh(g,mat);mesh.position.copy(point(pos));mesh.quaternion.copy(q);parent.add(mesh);
   this.xyz=this.N=this.C=this.I=this.uv=null;
   return mesh;
 }
}
export function group(parent,p=[0,0,0],q=id){const g=new Group();g.position.copy(point(p));g.quaternion.copy(q);parent.add(g);return g}
export function tex(w,h,draw){
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
 const ctx=canvas.getContext('2d');draw(ctx,w,h);
 const texture=new CanvasTexture(canvas);texture.anisotropy=8;texture.minFilter=LinearMipmapLinearFilter;return texture;
}
export function lettering(group,p,w,h,content,color='#dedcc8',size=0,q=id){
 const width=h>w?Math.max(96,Math.round(Math.min(1024,h<.32?512:1024)*w/h)):1024;
 const texture=tex(width,Math.min(1024,Math.max(64,Math.round(width*h/w))),(c,x,y)=>{
   if(typeof content==='function')content(c,x,y);
   else {
    c.fillStyle=color;c.font='bold '+(size||Math.round(y*.92))+'px Arial';c.textAlign='center';c.textBaseline='middle';
    c.fillText(content,x*.5,y*.55,x*.988);
   }
 });
 const material=new MeshBasicMaterial({map:texture,alphaTest:.34,transparent:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
 const tag=new Mesh(new PlaneGeometry(w,h),material);tag.position.copy(point(p));tag.quaternion.copy(q);group.add(tag);
 return tag;
}
export function seeded(seed=17){let a=seed;return ()=>{a=(Math.imul(a,1664525)+1013904223)>>>0;return a/4294967296}}
export function bundle(parent,mat,draw,p,q){let b=new Kit();draw(b);return b.mesh(parent,mat,p,q)}
export function tagPanel(message,title='FLIGHT SYSTEMS',tint='#f1d9b5'){
 return (c,w,h)=>{
   c.fillStyle='#151c20';c.fillRect(0,0,w,h);
   c.fillStyle=tint;c.fillRect(0,0,w,h*.20);c.fillRect(w*.04,h*.84,w*.92,h*.012);
   c.fillStyle='#070909';c.font='bold '+(h*.15)+'px Arial';c.fillText(title,.04*w,h*.153,w*.92);
   c.fillStyle=tint;c.font='bold '+(h*.49)+'px Arial';c.fillText(message,w*.035,h*.7,w*.92);
   c.font='bold '+(h*.086)+'px monospace';c.fillText('EVA   /   0074-241    •    MANUAL ACCESS    /    9.4 Nm',w*.035,h*.968,w*.92);
 };
}
