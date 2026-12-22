// A local direction relative to the director's camera. Input always follows
// wall time: a paused frame and a fast pass have the same hand response.
const rad=Math.PI/180;
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const arrows={KeyJ:[-1,0],KeyL:[1,0],KeyI:[0,1],KeyK:[0,-1]};

export function createLook(canvas,{available,astronaut,toggle,change}){
  let yaw=0,pitch=0,toYaw=0,toPitch=0,enabled=true;
  let frame=0,last=0,drag=null,skipClick=false,returning=false;
  const keys=new Set();
  const moving=()=>!!(yaw||pitch||toYaw||toPitch);
  const value=()=>yaw||pitch?{yaw:wrap(yaw),pitch}:null;
  function offset(x,y){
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
      for(const k of keys){x+=arrows[k][0];y+=arrows[k][1];}
      const step=dt*(astronaut()?63:93)*rad/Math.max(1,Math.hypot(x,y));
      offset(x*step,y*step);
    }
    const response=returning ? .075 : astronaut() ? .047 : .033;
    const a=-Math.expm1(-dt/response);
    yaw+=(toYaw-yaw)*a;pitch+=(toPitch-pitch)*a;
    if(Math.abs(toYaw-yaw)<.0001)yaw=toYaw;
    if(Math.abs(toPitch-pitch)<.0001)pitch=toPitch;
    // Keep an unwrapped target during a fast drag across the rear meridian.
    if(yaw===toYaw&&Math.abs(yaw)>Math.PI)yaw=toYaw=wrap(yaw);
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
  function reset(smooth=false){
    release();cancelAnimationFrame(frame);frame=0;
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
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,slop:e.pointerType==='touch'?8:4};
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
  canvas.addEventListener('pointermove',move);
  canvas.addEventListener('pointerup',e=>{
    if(drag?.id!==e.pointerId)return;
    move(e);drag=null;
  });
  const cancel=e=>{if(drag?.id===e.pointerId)release();};
  canvas.addEventListener('pointercancel',cancel);
  canvas.addEventListener('lostpointercapture',cancel);
  canvas.addEventListener('click',e=>{
    if(!skipClick&&e.button===0)toggle();
    skipClick=false;
  });
  const keydown=e=>{
    if(!available()||!enabled)return false;
    if(e.code==='KeyC'){if(!e.repeat)reset(true);return true;}
    if(!arrows[e.code])return false;
    if(!keys.has(e.code)){
      if(!e.repeat)offset(arrows[e.code][0]*rad*1.25,arrows[e.code][1]*rad*1.25);
      keys.add(e.code);animate();
    }
    return true;
  };
  window.addEventListener('keyup',e=>keys.delete(e.code));
  window.addEventListener('blur',release);
  return {get enabled(){return enabled},setEnabled,moving,reset,release,value,keydown};
}
