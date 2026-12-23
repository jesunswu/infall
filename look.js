import {Quaternion, Euler} from 'three';

// Input follows wall time. Classic and Schwarzschild keep their original
// relative controls. Kerr captures the actual transported camera on takeover,
// then accumulates continuous pan/tilt angles about that reference.
const rad=Math.PI/180;
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const arrows={KeyJ:[-1,0],KeyL:[1,0],KeyI:[0,1],KeyK:[0,-1]};
const kerrArrows={KeyJ:arrows.KeyJ,KeyL:arrows.KeyL,KeyU:arrows.KeyI,KeyK:arrows.KeyK};

export function createLook(canvas,{available,astronaut,toggle,change,kerr,director,reduced}){
  let yaw=0,pitch=0,toYaw=0,toPitch=0,enabled=true;
  let frame=0,last=0,drag=null,skipClick=false,returning=false;
  let manual=false,blend=null;
  const base=new Quaternion(),pose=new Quaternion(),turn=new Quaternion(),angle=new Euler(0,0,0,'YXZ');
  const keys=new Set();
  const moving=()=>kerr()?manual:!!(yaw||pitch||toYaw||toPitch);
  const value=()=>kerr()?(manual?{quaternion:pose.toArray()}:null):yaw||pitch?{yaw:wrap(yaw),pitch}:null;
  const orientation=()=>manual?pose.toArray():director();
  function capture(q){
    base.fromArray(q).normalize();pose.copy(base);
    yaw=pitch=toYaw=toPitch=0;
    manual=true;blend=null;
  }
  function turnTo(q){
    if(!kerr()||(!q&&!manual))return;
    release();
    capture(orientation());
    blend={from:pose.clone(),to:q?new Quaternion().fromArray(q).normalize():null,start:performance.now()};
    animate();
  }
  function offset(x,y){
    if(kerr()){
      if(!manual||blend)capture(orientation());
      toYaw+=x;toPitch+=y;
      return;
    }
    const suited=astronaut();
    returning=false;
    toYaw=suited?clamp(toYaw+x,-60*rad,60*rad):toYaw+x;
    toPitch=clamp(toPitch+y,(suited?-38:-89)*rad,(suited?32:89)*rad);
  }
  function animate(){
    if(frame)return;
    last=performance.now();
    frame=requestAnimationFrame(tick);
  }
  function tick(now){
    frame=0;
    const dt=clamp((now-last)/1000,1/240,.12);
    last=now;
    if(keys.size){
      let x=0,y=0;
      const controls=kerr()?kerrArrows:arrows;
      for(const k of keys){x+=controls[k][0];y+=controls[k][1];}
      const step=dt*(astronaut()?63:93)*rad/Math.max(1,Math.hypot(x,y));
      offset(x*step,y*step);
    }
    if(blend){
      const u=clamp((now-blend.start)/(reduced()?120:680),0,1);
      pose.slerpQuaternions(blend.from,blend.to??turn.fromArray(director()),u*u*(3-2*u)).normalize();
      if(u>=1){
        base.copy(pose);manual=!!blend.to;blend=null;
      }
      change();
      if(blend)frame=requestAnimationFrame(tick);
      return;
    }
    const response=returning ? .075 : astronaut() ? .047 : .033;
    const a=-Math.expm1(-dt/response);
    yaw+=(toYaw-yaw)*a;pitch+=(toPitch-pitch)*a;
    if(Math.abs(toYaw-yaw)<.0001)yaw=toYaw;
    if(Math.abs(toPitch-pitch)<.0001)pitch=toPitch;
    // Keep an unwrapped target during a fast drag across the rear meridian.
    if(yaw===toYaw&&Math.abs(yaw)>Math.PI)yaw=toYaw=wrap(yaw);
    if(kerr()&&manual){
      if(pitch===toPitch&&Math.abs(pitch)>Math.PI)pitch=toPitch=wrap(pitch);
      angle.set(pitch,-yaw,0,'YXZ');
      pose.copy(base).multiply(turn.setFromEuler(angle)).normalize();
    }
    change();
    if(keys.size||toYaw!==yaw||toPitch!==pitch)frame=requestAnimationFrame(tick);
    else returning=false;
  }
  function release(){
    keys.clear();
    if(drag){
      const id=drag.id;
      drag=null;skipClick=true;
      if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
    }
  }
  // Modal dialogs, visibility and export must freeze the exact displayed
  // orientation, including any unfinished easing or B/C animation.
  function freeze(){
    release();
    if(!kerr())return;
    cancelAnimationFrame(frame);frame=0;
    if(blend)capture(pose.toArray());
    toYaw=yaw;toPitch=pitch;
  }
  function reset(smooth=false){
    if(kerr()&&smooth){turnTo(null);return;}
    release();cancelAnimationFrame(frame);frame=0;
    blend=null;manual=false;
    toYaw=toPitch=0;
    yaw=wrap(yaw);
    if(smooth&&(yaw||pitch)){returning=true;animate();}
    else {returning=false;yaw=pitch=0;change();}
  }
  function setEnabled(on){
    enabled=on;
    if(!on)reset();
    else change();
  }
  function down(e){
    if(!e.isPrimary||e.button!==0)return;
    skipClick=false;
    if(!available())return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,slop:kerr()?5:e.pointerType==='touch'?8:4};
    canvas.setPointerCapture(e.pointerId);
  }
  function move(e){
    if(!drag||drag.id!==e.pointerId||!available())return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!skipClick&&Math.hypot(dx,dy)<drag.slop)return;
    skipClick=true;
    drag.x=e.clientX;drag.y=e.clientY;
    if(!enabled)return;
    const size=Math.min(canvas.clientWidth,canvas.clientHeight);
    const sensitivity=(astronaut()?104:145)*rad/Math.max(240,size);
    offset(dx*sensitivity,-dy*sensitivity);
    animate();
  }
  canvas.addEventListener('pointerdown',down);
  window.addEventListener('pointerdown',e=>{
    if(drag&&drag.id!==e.pointerId)freeze();
  },true);
  canvas.addEventListener('pointermove',move);
  canvas.addEventListener('pointerup',e=>{
    if(drag?.id!==e.pointerId)return;
    move(e);drag=null;
  });
  const cancel=e=>{if(drag?.id===e.pointerId)freeze();};
  canvas.addEventListener('pointercancel',cancel);
  canvas.addEventListener('lostpointercapture',cancel);
  canvas.addEventListener('click',e=>{
    if(!skipClick&&e.button===0&&available())toggle();
    skipClick=false;
  });
  const keydown=e=>{
    if(!available()||!enabled)return false;
    if(e.code==='KeyC'){if(!e.repeat)reset(true);return true;}
    const key=(kerr()?kerrArrows:arrows)[e.code];
    if(!key)return false;
    if(!keys.has(e.code)){
      if(!e.repeat)offset(key[0]*rad*1.25,key[1]*rad*1.25);
      keys.add(e.code);animate();
    }
    return true;
  };
  window.addEventListener('keyup',e=>keys.delete(e.code));
  window.addEventListener('blur',freeze);
  return {get enabled(){return enabled},get turning(){return !!frame},setEnabled,moving,reset,release,freeze,
    value,keydown,turnTo,orientation};
}
