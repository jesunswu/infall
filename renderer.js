import { WebGLRenderer, WebGLRenderTarget, DepthTexture, UnsignedIntType, GLSL3, RawShaderMaterial, BufferGeometry,
  Float32BufferAttribute, Mesh, OrthographicCamera, NoBlending, CustomBlending, OneFactor,
  FloatType, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, Matrix3, Vector2, Vector3, Vector4 } from 'three';
import {evaShot} from './evaCamera.js';
import {createEVA} from './evaScene.js';
import {measure,legacyBasis} from './cost.js';
import {createLens,invariants,passes} from './kerrLens.js';
import {anchors,starBasis,camera as kerrCamera,seekStars,kerrShot} from './kerrCamera.js';
import { sampleShot } from './shot.js';
import { properShot } from './proper.js';
import { resolve,modeFor } from './modes.js';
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
    this.suit.pass.depthTexture=new DepthTexture(1,1,UnsignedIntType);
    const trace=traceShader.replace('//__SKY__',skyGLSL);
    this.trace=setup(trace,{...sky.uniforms,uField:{value:this.field.texture},
      uRays:{value:this.geodesics.angles},uBranch:{value:this.geodesics.branches}},true);
    this.lens=createLens(this,setup,sky);
    this.probe=this.lens.probe;
    const toSky=starBasis.clone().transpose();
    this.stars=sky.catalog.map(s=>({...s,direction:new Vector3(...s.direction).applyMatrix3(toSky).normalize().toArray()}));
    this.camera=p=>resolve(p).story?evaShot(p.time??0,resolve(p),null,p).qHead.toArray():kerrCamera(p);
    this.lookBack=(mode,time,prev,replay)=>seekStars(this.lens,mode,time,prev,replay);
    this.pathCost=setup('#define PROPER 1\n#define PATH_COST 1\n'+trace);
    this.bench=options=>measure(this,options);
    this.flight=makeFlightTable(floatLinear);
    this.triad=landmarks();
    this.properTrace=setup('#define PROPER 1\n'+trace,{...sky.uniforms,uField:{value:this.field.texture},
      uRays:{value:this.flight.tex},uBranch:{value:this.geodesics.branches},uTimes:{value:this.geodesics.times}},true);
    this.fullFloat=floatLinear && !!gl.getExtension('EXT_float_blend') && !!gl.getExtension('EXT_color_buffer_float');
    this.reduce=setup(reduce);
    this.combine=setup(combine);
    this.finish=setup(finish);
    this.finishProper=setup('#define PROPER 1\n'+finish);
    this.finishKerr=setup('#define PROPER 1\n#define KERR 1\n'+finish);
    this.scene=target();
    this.skyBuffer=target();
    this.mirror=target();
    Object.assign(this.mirror.texture,{generateMipmaps:true,minFilter:LinearMipmapLinearFilter,wrapS:RepeatWrapping});
    this.mirrorAxes=new Matrix3();
    // Half-float coverage samples require matching color and depth formats.
    const supported=fmt=>Array.from(gl.getInternalformatParameter(gl.RENDERBUFFER,fmt,gl.SAMPLES)??[]);
    const depthModes=supported(gl.DEPTH_COMPONENT24);
    this.coverage=supported(gl.RGBA16F).filter(n=>n>1&&n<=4&&depthModes.includes(n)).sort()[0]??0;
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
  render(t,w,h,samples=2,fps=60,layers=6,view='astronaut',look=null,options={}) {
    const mode=typeof view==='string'?resolve({view}):view;
    const proper=mode.clock==='proper';
    if(mode.lab||mode.metric==='kerr')options={...options,lens:this.lens};
    const kerr=!!mode.lab||mode.metric==='kerr', channel=options.pathCost?9:passes.indexOf(options.pass??'beauty');
    if(channel<0||(!kerr&&channel!==0&&!options.pathCost))throw Error('Invalid pass for this mode');
    const science=kerr&&[1,2,3,5,6,9].includes(channel);
    const sample=t=>{
      if(mode.story)return evaShot(t,mode,look,options);
      if(kerr)return kerrShot(t,mode,look,options);
      if(!proper)return sampleShot(Math.max(0,t),w/h,mode.view,look);
      if(t<0&&mode.startRs===10){
        const parent=modeFor(mode.metric,34,mode.view);
        return properShot(t+parent.tH-mode.tH,w/h,parent,look);
      }
      const s=properShot(t,w/h,mode,look);
      if(options.matched){
        s.basis=legacyBasis(s,options.matched);s.vf=Math.tan(Math.PI*options.fov/360);
      }
      return s;
    };
    const type=proper&&samples>=8&&this.fullFloat?FloatType:HalfFloatType;
    if(this.scene.texture.type!==type){this.scene.dispose();this.scene.texture.type=type;}
    this.resize(w,h);
    const renderer=this.renderer;
    renderer.setRenderTarget(this.scene);
    renderer.clear(true,false,false);
    const shot=sample(t);
    const interactive=mode.story&&channel===0&&samples===1&&!options.tile&&!options.paused&&!!options.preview;
    const split=interactive&&options.skyRatio<.99;
    const coverage=interactive&&options.quality==='native'&&w*h<=4100000&&options.coverage!==false?this.coverage:0;
    if(this.suit.pass.samples!==coverage){
      this.suit.pass.dispose();
      this.suit.pass.samples=coverage;
    }
    this.raster={skyWidth:w,skyHeight:h,coverage};
    if(proper&&shot.cut){
      renderer.setRenderTarget(null);
      renderer.clear(true,false,false);
      return shot;
    }
    // Stratified exposures use distinct geodesics, Doppler factors and plasma
    // phases at every shutter time. Accumulate in linear half-float HDR.
    // Use a short shutter for the high angular speed of both shocks.
    // Bound the gap between temporal samples so a valve or rail does not
    // strobe into several edges on a two- or four-sample live frame.
    const e=shot.eva;
    const burst=e?.blast&&t>=e.ignition-.05&&t<e.sep+1.6;
    const angle=options.paused?0:burst?Math.min(.22,samples*(e.d>-.25&&e.d<.18?.008:.019)):mode.story?.31:proper?.5:.52;
    const shutter=angle/fps;
    let used=samples;
    if(proper && t+shutter*.5>=mode.tCut)
      while(used>1&&t+shutter*((used-.5)/samples-.5)>=mode.tCut) used--;
    if(shot.light>0&&mode.story&&channel===0){
      // One mid-shutter probe for all subpixels. Work in the transported
      // observer basis to keep reflections stationary during a head turn.
      const size=interactive?(options.quality==='auto'?192:288):768;
      this.mirror.setSize(size,size/2);
      renderer.setRenderTarget(this.mirror);renderer.clear(true,false,false);
      this.lens.trace(this.mirror,{...invariants(shot.event,options.step,mode.lab),focal:Math.PI/2,cameraAxes:this.mirrorAxes,
        viewport:[size,size/2],origin:[0,0],offset:[0,0],exposure:1,randomShift:0,
        spherical:true,channel:0,layers:interactive?5:10,starBasis,anchors,detail:1,
        uDepth:null,contactShadows:0,uSuit:null,uHands:false,handDistance:1});
    }
    if(shot.light>0) for(let i=0;i<used;i++){
      const phase=(i+.5)/samples-.5;
      const cur=samples===1?shot:sample(t+shutter*phase);
      if(!kerr)(proper?this.flight:this.geodesics).update(cur);
      let jx=samples===1?0:fract(.5+(i+.5-samples*.5)*.754877666)-.5;
      let jy=samples===1?0:fract(.5+(i+.5-samples*.5)*.569840291)-.5;
      if(kerr){
        const tile=options.tile;
        if(mode.story&&channel===0)cur.mirror=this.mirror.texture;
        const hands=channel===0&&!!cur.observer&&this.suit.draw(renderer,cur,w,h,jx,jy);
        if(mode.story&&channel===0){
          this.eva??=createEVA(this.field.texture);
          this.eva.draw(renderer,this.suit.pass,cur,w,h,jx,jy,options);
        }
        const viewport=tile?[tile.width,tile.height]:[w,h];
        const origin=tile?[tile.x,tile.height-tile.y-h]:[0,0];
        const detail=options.detail??2;
        const uniforms={...invariants(cur.event,options.step,mode.lab),focal:cur.vf,cameraAxes:cur.basis,
          viewport,origin,offset:science?[0,0]:[jx,jy],exposure:cur.exposure/used,randomShift:phase,
          spherical:options.projection==='sphere',channel,layers:detail===0?5:layers,starBasis,anchors,detail,
          uDepth:mode.story?this.suit.pass.depthTexture:null,contactShadows:mode.story&&options.occlusion!==false&&detail!==0?(options.preview?1:2):0,
          uSuit:hands||mode.story?this.suit.pass.texture:null,uHands:hands||!!mode.story&&channel===0,handDistance:this.suit.distance};
        if(science){
          this.lens.diagnostic(null,{...uniforms,...invariants(shot.event,options.step,mode.lab),cameraAxes:shot.basis});
          return shot;
        }
        if(split){
          const ratio=Math.min(1,Math.max(.5,Math.min(.8,900/h),options.skyRatio)),sw=Math.ceil(w*ratio),sh=Math.ceil(h*ratio);
          this.raster={skyWidth:sw,skyHeight:sh,coverage};
          this.skyBuffer.setSize(sw,sh);
          this.lens.skyOnly(this.skyBuffer,{...uniforms,viewport:[sw,sh]});
          this.lens.local(this.scene,{skyImage:this.skyBuffer.texture,uSuit:uniforms.uSuit,uDepth:uniforms.uDepth,
            contactShadows:uniforms.contactShadows,exposure:uniforms.exposure,viewport,focal:cur.vf});
        }else (mode.story?this.lens.evaTrace:this.lens.trace)(this.scene,uniforms);
        continue;
      }
      const hands=!!cur.observer&&this.suit.draw(renderer,cur,w,h,jx,jy);
      if(options.pathCost){
        this.pathCost(null,{uRays:this.flight.tex,viewport:this.dims,offset:new Vector2(),radial:cur.radial,
          velocity:cur.U,cameraAxes:cur.basis,R:cur.r,V:cur.v,gammaCam:cur.gamma,critical:cur.crit,
          focal:cur.vf,fade:1});
        return shot;
      }
      (proper?this.properTrace:this.trace)(this.scene,{
        ...(proper?{reception:cur.advanced,triad:this.triad}:{}),
        uSuit:hands?this.suit.pass.texture:null,uHands:hands,handDistance:this.suit.distance,
        viewport:this.dims, offset:new Vector2(jx,jy), randomShift:phase,
        radial:cur.radial, velocity:cur.U, cameraAxes:cur.basis, R:cur.r,V:cur.v, gammaCam:cur.gamma,
        critical:cur.crit, focal:cur.vf, time:cur.t, tidal:cur.tidal,
        exposure:cur.exposure/used, fade:cur.light,layers
      });
    }
    if(options.onlyTrace)return shot;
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
    const o=channel===0?shot.observer:null;
    const tile=options.tile;
    (kerr?this.finishKerr:proper?this.finishProper:this.finish)(null,{
      ...(kerr?{lensFocal:shot.vf,glowGain:options.glow===false||channel!==0?0:options.detail===0?.58:1,
        tileOrigin:tile?[tile.x,tile.height-tile.y-h]:[0,0],fullFrame:tile?[tile.width,tile.height]:[w,h]}:{}),
      ...(proper?{visorKey:shot.probe?.hot??new Vector3(0,0,-1),visorRim:shot.probe?.ice??new Vector3(0,0,-1)}:{}),
      wearingHelmet:!!o,eye:o?new Vector4(o.dx/(shot.vf*(tile?tile.width/tile.height:w/h)),o.dy/shot.vf,o.breath,o.bank*12.):new Vector4(),
      breathFilm:o?new Vector3(o.fog,o.panic,o.beat):new Vector3(),flaws:this.field.texture,
      src:this.scene.texture,bloom:input.texture,wide:this.levels[4].texture,
      veil:this.levels[5].texture,seed:fract(Math.floor((proper?shot.t+1e-8:t)*48)*.78132),fade:shot.light,frame:this.dims});
    if(shot.eva&&channel===0)this.eva?.title(renderer,shot,w,h);
    return shot;
  }
  async tiled({t,w,h,samples,fps,mode,look,options}){
    if(!mode.lab&&mode.metric!=='kerr')throw Error('Tiled rendering is available for Kerr. Choose a smaller output for this legacy view.');
    const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext('2d',{alpha:false});
    if(!ctx)throw Error('This device cannot assemble the requested size.');
    const border=Math.min(384,Math.floor(this.maxSide/8));
    const side=Math.max(1,Math.min(options.tileSize??4096,this.maxSide-2*border));
    for(let y=0;y<h;y+=side)for(let x=0;x<w;x+=side){
      if(options.signal?.aborted)throw new DOMException('Cancelled','AbortError');
      const ox=Math.max(0,x-border),oy=Math.max(0,y-border),dw=Math.min(w-x,side),dh=Math.min(h-y,side);
      const tw=Math.min(w,x+dw+border)-ox,th=Math.min(h,y+dh+border)-oy;
      this.render(t,tw,th,samples,fps,14,mode,look,{...options,tile:{x:ox,y:oy,width:w,height:h}});
      ctx.drawImage(this.renderer.domElement,x-ox,y-oy,dw,dh,x,y,dw,dh);
      await new Promise(r=>setTimeout(r,0));
    }
    return canvas;
  }
}
