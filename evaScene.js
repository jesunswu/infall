import {Scene,Vector3,PerspectiveCamera,OrthographicCamera,Mesh,PlaneGeometry,MeshBasicMaterial,Matrix4,Quaternion,WebGLRenderTarget,DepthTexture,UnsignedIntType,MeshDepthMaterial,DoubleSide} from 'three';
import {V,Q,rad,aim,clamp,ramp,windowAt,panel,portal,lampPort} from './evaMotion.js';
import {Kit,group,tex,lit,lettering,seeded} from './evaKit.js';
import {vessel} from './evaShip.js';
import {catwalk} from './evaDeck.js';
import {service} from './evaPanel.js';
import {belay} from './evaTether.js';
import {airlock} from './evaLock.js';
import {surfaces} from './evaSurface.js';
import {makeBlast} from './evaBlast.js';
import {manifold} from './evaManifold.js';

function opening(){
 const scene=new Scene(),cam=new OrthographicCamera(-1,1,1,-1,.01,3);cam.position.z=1;
 const words=[
  ['I N F A L L',0,42,6,.36,1.7],
  ['THE LAST EVA',1,111,12,1.46,2.85],
  ['S A G I T T A R I U S   A *',0,33,2,3.34,4.35],
  ['GALACTIC CENTER',0,27,4,4.31,5.32],
  ['26,000 LIGHT-YEARS FROM EARTH',0,25,3,5.2,6.33]];
 const lines=words.map(([s,serif,size,spacing],i)=>{
  const map=tex(2048,160,(c,w,h)=>{
   c.textAlign='center';c.textBaseline='middle';c.fillStyle=i===0?'#e9b887':'#f3ebde';
   c.letterSpacing=spacing+'px';c.font=(serif?'normal ':'500 ')+size+'px '+(serif?'Georgia':'Arial');
   c.fillText(s,w/2,h*.535);
   if(i===1){c.fillStyle='#e6bd8e';c.fillRect(w/2-43,h-3,86,2)}
  });
  const m=new Mesh(new PlaneGeometry(2,2),new MeshBasicMaterial({map,transparent:true,depthWrite:false,depthTest:false,toneMapped:false}));
  scene.add(m);return m;
 });
 return (renderer,shot,w,h)=>{
   if(shot.t>9.5)return;
   const tile=shot.tile,W=tile?.width??w,H=tile?.height??h,f=Math.min(W/2440,H/1480);
   lines.forEach((m,i)=>{
     const r=words[i],y=H*.239+[-121,-36,91,147,193][i]*f;
     m.scale.set(2048*f/w,160*f/h,1);m.position.set((W-2*(tile?.x??0))/w-1,1-2*(y-(tile?.y??0))/h,0);
     m.material.opacity=ramp(r[4],r[5],shot.t)*ramp(6.85,6.22,shot.t)*.94;
   });
   renderer.setRenderTarget(null);renderer.render(scene,cam);
 };
}
export function createEVA(field){
 const scene=new Scene(),ship=group(scene),cam=new PerspectiveCamera(61,1,.025,1e6);
 const depth=new WebGLRenderTarget(2048,2048);depth.depthTexture=new DepthTexture(2048,2048,UnsignedIntType);
 const shadow=new OrthographicCamera(-3.2,3.2,3.2,-3.2,.1,75),mask=new MeshDepthMaterial({side:DoubleSide});
 const surf=surfaces(field,depth.depthTexture),{common:u}=surf;
 const changes=[vessel(ship,scene,surf),catwalk(ship,scene,surf),service(ship,surf),belay(scene,ship,surf),airlock(ship,surf),manifold(ship,surf)];
 const ignite=makeBlast(scene);
 const pane=surf.glass();
 scene.traverse(obj=>{
   if(obj.userData.pane)obj.material=pane;
   if(obj.userData.ink||obj.userData.pane||obj.isPoints)obj.layers.set(1);
   // Shade the pressure hull only after the close service panels have
   // populated depth, even when they share the same surface program.
   if(obj.layers.mask===4&&(obj.isMesh||obj.isGroup))obj.renderOrder=2;
 });
 cam.layers.enable(1);cam.layers.enable(2);
 const farDepth=new WebGLRenderTarget(2048,2048);farDepth.depthTexture=new DepthTexture(2048,2048,UnsignedIntType);
 const broad=new OrthographicCamera(-201,201,201,-201,6,502);broad.layers.set(2);u.hullDepth.value=farDepth.depthTexture;
 const flashDepth=new WebGLRenderTarget(768,768);
 flashDepth.depthTexture=new DepthTexture(768,768,UnsignedIntType);
 const flashCam=new PerspectiveCamera(146,1,.067,4.5);
 const orientation=new Matrix4();
 return {title:opening(),draw(renderer,pass,shot,w,h,jx,jy,options){
   const s=shot.eva,t=s.time,tile=shot.tile,aspect=tile?tile.width/tile.height:w/h;
   cam.fov=2*Math.atan(shot.vf)/rad;cam.aspect=aspect;
   if(tile)cam.setViewOffset(tile.width,tile.height,tile.x,tile.y,w,h);
   else if(cam.view?.enabled)cam.clearViewOffset();
   else cam.updateProjectionMatrix();
   cam.projectionMatrix.elements[8]+=2*jx/w;
   cam.projectionMatrix.elements[9]+=2*jy/h;cam.quaternion.copy(shot.qHead);
   cam.updateMatrixWorld();
   const axis=V(0,0,-1).applyQuaternion(shot.qHead);
   ship.position.copy(s.root);ship.quaternion.copy(s.hull);
   u.shipOrigin.value.copy(s.root);
   u.celestialMirror.value=shot.mirror;
   const realtime=options.preview&&!options.paused;
   u.liveShadow.value=realtime;
   const resolution=renderer.capabilities.maxTextureSize>=4096&&!realtime?3072:2048;
   if(farDepth.width!==resolution)farDepth.setSize(resolution,resolution);
   u.shipAxes.value.setFromMatrix4(orientation.makeRotationFromQuaternion(s.hull)).transpose();
   const fill=V(-.52,.81,.49).normalize().applyQuaternion(s.hull);
   const light=(k,n,a)=>u[k].value.set(n.x,n.y,n.z,a);
   u.distant.value=s.distance;
   const wake=ramp(3.9,9.85,t);
   light('sun',s.lighting.hot,1.57*(s.sun+.09*s.ambient)+.13*s.power);
   light('cool',s.lighting.ice,.073+.085*s.ambient);
   light('fill',fill,.11+.144*s.ambient);
   light('lamp',V(.04,.12,0).applyQuaternion(shot.qHead),s.lamp?.94:0);
   u.lamp.value.w+=s.flash*3.54;
   light('room',s.world(V(7.58,.81,3.02)),1.25*s.room*wake+.37*s.room*s.reply);
   light('leak',s.world(V(8.03,-.56,2.06)),(s.spill*2.36+.009*s.room)*wake);
   light('work',s.world(V(-4.9,.255,.564)),.212+.023*s.power);
   light('blast',s.world(s.blastOrigin.clone().addScaledVector(s.blastAxis,.015)),clamp(s.blastFlash));
   u.jetDirection.value.copy(s.blastAxis).applyQuaternion(s.hull);
   light('shadowCone',s.lighting.shadow,clamp(2.44/Math.max(2.6,shot.r),.075,.83));
   u.direction.value.copy(axis);u.lighting.value.set(s.ambient,s.startup*(.013+.987*wake),s.power,t);
   for(const change of changes)change(s,shot,cam,w,h);
   ignite(s);
   pane.uniforms.gate.value=pane.opacity;
   u.arms.value.forEach((v,i)=>{
     const a=s.armShadow?.[i];
     if(a)v.set(a.p.x,a.p.y,a.p.z,a.r);else v.set(0,0,0,0);
   });
   if(s.d<13){
    const focus=V(0,-.14,-.62).applyQuaternion(shot.qBody);
    const bay=ramp(1.39,.76,focus.distanceTo(s.world(panel)));
    const cabin=s.room;
    const target=focus.clone().lerp(s.world(panel),bay).lerp(s.world(portal),cabin);
    const L=s.lighting.hot.clone()
       .lerp(V(-.437,.483,.718).normalize().applyQuaternion(s.hull),bay)
       .lerp(V(-.305,.574,.767).normalize().applyQuaternion(s.hull),cabin).normalize();
    // A dedicated small orthographic frustum resolves socket heads and
    // moving door edges. Its near wall stays inside the pressure vessel.
    const reach=34-32.36*cabin-33.12*bay;
    const span=3.21-1.63*cabin-2.661*bay;
    shadow.left=shadow.bottom=-span;shadow.right=shadow.top=span;
    shadow.near=.023;shadow.far=reach+31*(1-Math.max(cabin,bay))+2;
    shadow.position.copy(target).addScaledVector(L,reach);shadow.lookAt(target);
    shadow.updateProjectionMatrix();shadow.updateMatrixWorld();
    u.frustumData.value.set(2*span,shadow.far-shadow.near,cabin,bay);
    u.shadowVP.value.multiplyMatrices(shadow.projectionMatrix,shadow.matrixWorldInverse);
    scene.overrideMaterial=mask;renderer.setRenderTarget(depth);renderer.clear(true,true,false);renderer.render(scene,shadow);scene.overrideMaterial=null;
   }else{
     u.frustumData.value.set(1,1,0,0);
     u.shadowVP.value.makeScale(0,0,0).setPosition(0,0,5);
   }
   // Separate engineering scales keep the hull shadow sharp from the
   // saddle to the engine pods while retaining millimetric hand contacts.
   if(s.room<.925&&s.distance<2500&&s.d<70){
      const target=s.world(V(49,11,-3));
      broad.position.copy(target).addScaledVector(s.lighting.hot,254);
      broad.lookAt(target);broad.updateMatrixWorld();
      u.hullVP.value.multiplyMatrices(broad.projectionMatrix,broad.matrixWorldInverse);
      scene.overrideMaterial=mask;
      renderer.setRenderTarget(farDepth);renderer.clear(true,true,false);renderer.render(scene,broad);
      scene.overrideMaterial=null;
   }else u.hullVP.value.makeScale(0,0,0).setPosition(0,0,5);
   // A small, very wide frustum covers only the illuminated side of
   // the failed coupling. Follow the new emitter when the rail separates.
   if(u.blast.value.w>.008){
     u.blastDepth.value=flashDepth.depthTexture;
     flashCam.position.copy(u.blast.value);
     flashCam.up.set(0,1,0).applyQuaternion(s.hull);
     flashCam.lookAt(s.world(s.blastOrigin.clone().add(s.blastAxis)));
     flashCam.updateMatrixWorld();
     u.blastVP.value.multiplyMatrices(flashCam.projectionMatrix,flashCam.matrixWorldInverse);
     scene.overrideMaterial=mask;
     renderer.setRenderTarget(flashDepth);renderer.clear(true,true,false);renderer.render(scene,flashCam);
     scene.overrideMaterial=null;
   }else u.blastDepth.value=depth.depthTexture;
   renderer.setRenderTarget(pass);renderer.render(scene,cam);
 }};
}
