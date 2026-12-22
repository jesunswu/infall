import { WebGLRenderer, WebGLRenderTarget, GLSL3, RawShaderMaterial, BufferGeometry,
  Float32BufferAttribute, Mesh, OrthographicCamera, NoBlending, CustomBlending, OneFactor,
  FloatType, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, Vector2, Vector3, Vector4 } from 'three';
import { sampleShot } from './shot.js';
import { properShot } from './proper.js';
import { resolve,modes } from './modes.js';
import { makeFlightTable } from './delay.js';
import { landmarks } from './beacons.js';
import { createGeodesics } from './geodesic.js';
import { createSky, skyGLSL } from './sky.js';
import fieldShader from './plasma.glsl';
import traceShader from './ray.glsl';
import {reduce,combine,finish} from './finish.js';
import {createSuit} from './suit.js';

const vertexShader=`
  precision highp float;
  in vec3 position;
  out vec2 vUv;
  void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position,1.); }
`;

function target() {
  return new WebGLRenderTarget(1,1,{type:HalfFloatType,depthBuffer:false,stencilBuffer:false,
    magFilter:LinearFilter,minFilter:LinearFilter});
}
function fract(f) {return f-Math.floor(f);}
export class Infall {
  constructor(canvas){
    const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,
      stencil:false,powerPreference:'high-performance',preserveDrawingBuffer:false});
    if(!gl)throw Error('WebGL 2 is required. Enable hardware acceleration in your browser.');
    const renderer=this.renderer=new WebGLRenderer({canvas,context:gl,alpha:false});
    this.gl=gl;
    if(!gl.getExtension('EXT_color_buffer_float')&&!gl.getExtension('EXT_color_buffer_half_float'))
      throw Error('This device does not support floating-point HDR rendering.');
    const floatLinear=!!gl.getExtension('OES_texture_float_linear');
    renderer.autoClear=false;
    renderer.setClearColor(0,0);
    renderer.debug.onShaderError=(gl,pr,v,f)=>{
      const err=gl.getProgramInfoLog(pr)+'\n'+gl.getShaderInfoLog(v)+'\n'+gl.getShaderInfoLog(f);
      console.error(err);throw Error(err);
    };
    const camera=new OrthographicCamera(-1,1,1,-1,0,1);
    const triangle=new BufferGeometry();
    triangle.setAttribute('position',new Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
    const setup=(fragmentShader, uniforms={},add=false)=>{
      let mat=new RawShaderMaterial({vertexShader,fragmentShader,glslVersion:GLSL3,depthTest:false,depthWrite:false,
        uniforms,defines:floatLinear?{}:{MANUAL_FILTER:1}, transparent:add,
        blending:add?CustomBlending:NoBlending, blendSrc:OneFactor,blendDst:OneFactor});
      const mesh=new Mesh(triangle,mat);
      mesh.frustumCulled=false;
      return (out,values)=>{
        if(values)for(const key in values) {
          if(!uniforms[key])uniforms[key]={value:values[key]};
          else uniforms[key].value=values[key];
        }
        renderer.setRenderTarget(out);
        renderer.render(mesh,camera);
      };
    };
    const sky=createSky(renderer);
    this.geodesics=createGeodesics(floatLinear);
    this.field=new WebGLRenderTarget(2048,2048,{depthBuffer:false,
      magFilter:LinearFilter,minFilter:LinearMipmapLinearFilter,generateMipmaps:true,wrapS:RepeatWrapping,wrapT:RepeatWrapping});
    setup(fieldShader)(this.field);
    this.suit=createSuit(this.field.texture);
    const trace=traceShader.replace('//__SKY__',skyGLSL);
    this.trace=setup(trace,{...sky.uniforms,uField:{value:this.field.texture},
      uRays:{value:this.geodesics.angles},uBranch:{value:this.geodesics.branches}},true);
    this.flight=makeFlightTable(floatLinear);
    this.triad=landmarks();
    this.properTrace=setup('#define PROPER 1\n'+trace,{...sky.uniforms,uField:{value:this.field.texture},
      uRays:{value:this.flight.tex},uBranch:{value:this.geodesics.branches},uTimes:{value:this.geodesics.times}},true);
    this.fullFloat=floatLinear && !!gl.getExtension('EXT_float_blend') && !!gl.getExtension('EXT_color_buffer_float');
    this.reduce=setup(reduce);
    this.combine=setup(combine);
    this.finish=setup(finish);
    this.finishProper=setup('#define PROPER 1\n'+finish);
    this.scene=target();
    this.levels=Array.from({length:7},target);
    this.ups=this.levels.slice(1).map(target);
    this.dims=new Vector2();
    this.maxSide=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
  }
  resize(w,h){
    if(this.dims.x===w&&this.dims.y===h)return;
    if(Math.max(w,h)>this.maxSide||Math.min(w,h)<1)throw Error('This frame size exceeds the GPU limit.');
    this.dims.set(w,h);
    this.renderer.setSize(w,h,false);
    this.scene.setSize(w,h);
    // Keep the broad point-spread function in angular units when the
    // adaptive buffer changes size, or when exporting at 4K.
    const ratio=Math.min(1.8,Math.max(.58,1040/h));
    w=Math.round(w*ratio);h=Math.round(h*ratio);
    for(let i=0;i<this.levels.length;i++) {
      w=Math.max(1,Math.ceil(w/2));h=Math.max(1,Math.ceil(h/2));
      this.levels[i].setSize(w,h);
      this.ups[i]?.setSize(w,h);
    }
  }
  render(t,w,h,samples=2,fps=60,layers=6,view='astronaut',look=null) {
    const mode=typeof view==='string'?resolve({view}):view;
    const proper=mode.clock==='proper';
    const sample=t=>proper?(t<0&&mode.family==='10rs'?
      properShot(t+modes[4].tH-mode.tH,w/h,modes[mode.view==='astronaut'?4:5],look):properShot(t,w/h,mode,look))
      :sampleShot(Math.max(0,t),w/h,mode.view,look);
    const type=proper&&samples>=8&&this.fullFloat?FloatType:HalfFloatType;
    if(this.scene.texture.type!==type){this.scene.dispose();this.scene.texture.type=type;}
    this.resize(w,h);
    const renderer=this.renderer;
    renderer.setRenderTarget(this.scene);
    renderer.clear(true,false,false);
    const shot=sample(t);
    if(proper&&shot.cut){
      renderer.setRenderTarget(null);
      renderer.clear(true,false,false);
      return shot;
    }
    // Stratified exposures use distinct geodesics, Doppler factors and plasma
    // phases at every shutter time. Accumulate in linear half-float HDR.
    const shutter=(proper?.5:.52)/fps;
    let used=samples;
    if(proper && t+shutter*.5>=mode.tCut)
      while(used>1&&t+shutter*((used-.5)/samples-.5)>=mode.tCut) used--;
    if(shot.light>0) for(let i=0;i<used;i++){
      const phase=(i+.5)/samples-.5;
      const cur=samples===1?shot:sample(t+shutter*phase);
      (proper?this.flight:this.geodesics).update(cur);
      let jx=samples===1?0:fract(.5+(i+.5-samples*.5)*.754877666)-.5;
      let jy=samples===1?0:fract(.5+(i+.5-samples*.5)*.569840291)-.5;
      const hands=!!cur.observer&&this.suit.draw(renderer,cur,w,h,jx,jy);
      (proper?this.properTrace:this.trace)(this.scene,{
        ...(proper?{reception:cur.advanced,triad:this.triad}:{}),
        uSuit:hands?this.suit.pass.texture:null,uHands:hands,handDistance:this.suit.distance,
        viewport:this.dims, offset:new Vector2(jx,jy), randomShift:phase,
        radial:cur.radial, velocity:cur.U, cameraAxes:cur.basis, R:cur.r,V:cur.v, gammaCam:cur.gamma,
        critical:cur.crit, focal:cur.vf, time:cur.t, tidal:cur.tidal,
        exposure:cur.exposure/used, fade:cur.light,layers
      });
    }
    let input=this.scene;
    for(let i=0;i<this.levels.length;i++) {
      const out=this.levels[i];
      this.reduce(out,{src:input.texture,stride:new Vector2(i===0 ? .52/out.width : 1/input.width,i===0 ? .52/out.height : 1/input.height),prefilter:i===0});
      input=out;
    }
    for(let i=this.ups.length-1;i>=0;i--) {
      this.combine(this.ups[i],{src:this.levels[i].texture,lo:input.texture,tint:[.64,.82,.85,.86,.83,.76][i],
        stride:new Vector2(1/input.width,1/input.height)});
      input=this.ups[i];
    }
    const o=shot.observer;
    (proper?this.finishProper:this.finish)(null,{
      ...(proper?{visorKey:shot.probe?.hot??new Vector3(0,0,-1),visorRim:shot.probe?.ice??new Vector3(0,0,-1)}:{}),
      wearingHelmet:!!o,eye:o?new Vector4(o.dx/(shot.vf*w/h),o.dy/shot.vf,o.breath,o.bank*12.):new Vector4(),
      breathFilm:o?new Vector3(o.fog,o.panic,o.beat):new Vector3(),flaws:this.field.texture,
      src:this.scene.texture,bloom:input.texture,wide:this.levels[4].texture,
      veil:this.levels[5].texture,seed:fract(Math.floor((proper?shot.t+1e-8:t)*48)*.78132),fade:shot.light,frame:this.dims});
    return shot;
  }
}
