import {Infall} from './renderer.js';
import {Score} from './audio.js';
import {duration} from './shot.js';

const $=id=>document.getElementById(id);
const canvas=$('view'),panel=$('panel'),support=$('support');
const viewNames={astronaut:'Astronaut POV',original:'Cinematic View'};
const scores=new Map();
function scoreFor(id){
  if(!Object.hasOwn(viewNames,id))throw Error('Unknown view.');
  if(!scores.has(id))scores.set(id,new Score(id));
  return scores.get(id);
}
let view='astronaut',score=scoreFor(view);
const alternate=()=>view==='astronaut'?'original':'astronaut';
const studioMode=location.hash==='#studio';
const posterTime=25.7;
const fit=(a,x,b)=>Math.max(a,Math.min(x,b));
const stamp=t=>[Math.floor(t/60),Math.floor(t)%60].map(n=>String(n).padStart(2,'0')).join(':');
const redraw=()=>new Promise(resolve=>requestAnimationFrame(resolve));
const blobUrl=blob=>new Promise((ok,fail)=>{
  let r=new FileReader(); r.onload=()=>ok(r.result);r.onerror=()=>fail(r.error);r.readAsDataURL(blob);
});
let engine,state='boot',time=0,origin=0,quality='ultra',volume=.75,lastVol=.75;
let idleId=0,finishId=0,frameId=0,exporting=false,cancel=false,fsAttempted=false;
let due=0,scale=1,last=0,stampStart=0,frameNum=0,period=1/60,limits=0,nextResize=0,lastProbe=-Infinity;
const notes={
  auto:'Adjusts resolution during playback to target 60 fps.',
  high:'Up to 2560 × 1440 with two samples per frame.',
  ultra:'3840 × 2160 at 16∶9. For smoother playback on slower devices, choose Adaptive.'
};
const settingsText=()=>{
  $('qualityNote').textContent=notes[quality];
  $('qualityBadge').textContent={auto:'AUTO',high:'HD',ultra:'4K'}[quality];
  $('when').textContent=viewNames[view]+' · '+(state==='home'?'Cover '+posterTime.toFixed(1):time.toFixed(3))+' s';
  $('where').textContent=viewNames[view];
  $('alternate').textContent=viewNames[alternate()];
  document.body.dataset.view=view;
  for(const el of document.querySelectorAll('[data-view].playgroup'))el.dataset.active=String(el.dataset.view===view);
};
function selectView(id){
  if(id===view)return;
  const next=scoreFor(id);
  score.pause();
  view=id;score=next;score.setVolume(volume);
  sync();
}
function chooseView(){
  if(!engine||exporting||studioMode||state==='failed')return;
  pause();
  time=0;
  stateTo('home');
  sync();refresh();
}
function stateTo(value) {
  state=value;
  document.body.dataset.state=value;
  if(value==='playing')document.activeElement?.blur();
}
function setSlider(input,value) {
  input.value=String(value);input.style.setProperty('--value',100*value/Number(input.max)+'%');
}
function sync() {
  $('position').textContent=stamp(time);
  setSlider($('seek'),time);
  settingsText();
}
function changeVolume(value) {
  volume=fit(0,value,1);
  if(volume>0)lastVol=volume;
  score.setVolume(volume);
  $('mute').querySelector('use').setAttribute('href',volume>0?'#sound':'#muted');
  const label=volume>0?'Mute':'Unmute';
  $('mute').setAttribute('aria-label',label);
  $('mute').title=label+' (M)';
  $('level').textContent=Math.round(100*volume)+'%';
  setSlider($('gain'),Math.round(100*volume));
}
function mute(){changeVolume(volume>0?0:lastVol);}
function choose(value) {
  quality=value;scale=1;
  for(const el of $('qualities').children)el.setAttribute('aria-pressed',el.dataset.q===quality);
  settingsText();
  refresh();
}
function dimensions(still=false) {
  const a=innerWidth/Math.max(innerHeight,1);
  let budget=quality==='ultra'?3840*2160:quality==='high'?2560*1440:1920*1080;
  let factor=Math.min(1,scale);
  if(still)factor=1;
  if(quality==='auto' && !still)budget*=factor*factor;
  const actual=innerWidth*innerHeight*devicePixelRatio**2;
  if(quality!=='ultra')budget=Math.min(actual*(still?1:factor*factor),budget);
  const height=Math.min(Math.sqrt(budget/a),engine.maxSide/Math.max(a,1));
  return [Math.max(1,Math.round(height*a)),Math.max(1,Math.round(height))];
}
function renderIdle(quick=false){
  if(exporting||state==='playing'||state==='boot'||state==='failed'||studioMode)return;
  const [w,h]=dimensions(true);
  const at=state==='home'?posterTime:time;
  engine.render(at,w,h,quick?1:quality==='ultra'?8:6,quick?60:48,quick?6:12,view);
}
function refresh(quick=false){
  cancelAnimationFrame(idleId);clearTimeout(finishId);
  idleId=requestAnimationFrame(()=>{renderIdle(quick);});
  if(quick)finishId=setTimeout(()=>refresh(),150);
}
function adapt(now) {
  if(last)period=fit(1/100,(now-last)/1000*.09+period*.91,1/24);
  last=now;frameNum++;
  if(now-stampStart<950)return;
  const fps=1000*frameNum/(now-stampStart);
  if(quality==='auto' && now>nextResize) {
    if(fps<53 && scale>.398) {
      // Fall back quickly when the GPU is busy. After a failed increase,
      // give the new level longer to settle to avoid oscillating.
      scale=Math.max(.39,scale*Math.min(.91,Math.sqrt(fps/57)));
      nextResize=now+(now-lastProbe<2900?3600:1050);limits=0;
    } else if(fps>58.2 && scale<1) {
      const low=scale<.73;
      if(++limits>=(low?2:3)) {
        scale=Math.min(1,scale*(low?1.21:1.105));
        limits=0;lastProbe=now;nextResize=now+750;
      }
    } else limits=0;
  }
  frameNum=0;stampStart=now;
}
function loop(now) {
  if(state!=='playing')return;
  // Bound GPU work on high refresh displays without stepping the shot clock.
  if(now<due-.65){frameId=requestAnimationFrame(loop);return;}
  due=now-due>17 ? now+1000/60 : due+1000/60;
  time=fit(0,(performance.now()-origin)/1000,duration);
  adapt(now);
  const [w,h]=dimensions();
  const ultra=quality==='ultra';
  const low=quality==='auto'&&scale<.6;
  engine.render(time,w,h,low?1:2,1/period,ultra?8:low?4:6,view);
  if(time>=duration) {
    score.pause();stateTo('ended');sync();return;
  }
  frameId=requestAnimationFrame(loop);
}
function full(){
  fsAttempted=true;
  if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
  else document.documentElement.requestFullscreen?.({navigationUI:'hide'}).catch(()=>{});
}
function play(reset=false) {
  if(exporting||!engine||studioMode||state==='failed')return;
  if(panel.open)panel.close();
  cancelAnimationFrame(frameId);cancelAnimationFrame(idleId);clearTimeout(finishId);
  if(reset||state==='home'||state==='ended'||time>=duration)time=0;
  if(!fsAttempted)full();
  try{score.play(time);}catch(err){ console.warn('Sound unavailable',err); }
  const now=performance.now();
  origin=now-1000*time;
  due=0;last=0;stampStart=now;frameNum=-1;limits=0;period=1/60;
  stateTo('playing');frameId=requestAnimationFrame(loop);
}
function pause(){
  if(state!=='playing')return;
  cancelAnimationFrame(frameId);
  score.pause();stateTo('paused');sync();refresh();
}
function toggle(){if(state==='playing')pause();else play();}
function seek(sec,quick=false){
  if(exporting||!engine||studioMode||state==='failed')return;
  time=fit(0,sec,duration);
  if(time>=duration){score.pause();cancelAnimationFrame(frameId);stateTo('ended');sync();refresh();}
  else if(state==='playing')play();
  else {stateTo('paused');sync();refresh(quick);}
}
function openPanel(){
  if(panel.open){if(!exporting)panel.close();return;}
  pause();
  $('exportMsg').textContent='';
  settingsText();estimate();
  panel.showModal();
}
async function renderImage({time:t,width=3840,height=2160,samples=16,fps=24,format='png',view:mode=view}={}){
  if(!Object.hasOwn(viewNames,mode))throw Error('Unknown view.');
  if(![t,width,height,samples,fps].every(Number.isFinite)||!Number.isInteger(width)||!Number.isInteger(height)||
     !Number.isInteger(samples)||samples<1||samples>64||fps<=0||width*height>35e6)
    throw Error('Invalid frame size or sample count.');
  if(engine.gl.isContextLost())throw Error('The WebGL context was lost.');
  engine.render(fit(0,t,duration),width,height,samples,fps,14,mode);
  return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Unable to encode the frame.')),
    format==='jpeg'?'image/jpeg':'image/png',.98));
}
function save(blob,name) {
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
function bounds() {
  const rate=+$('fps').value;
  return [Math.ceil(+$('from').value*rate),Math.ceil(+$('to').value*rate),rate];
}
function estimate(){
  const [a,z]=bounds();
  const supported='showDirectoryPicker' in window;
  $('estimate').textContent=supported?'3840 × 2160 PNG · '+Math.max(0,z-a)+' frames. The end time is excluded. Allow several GB for a full sequence.':'This browser cannot save folders. Use desktop Chrome, Edge or the command-line exporter.';
  $('render').disabled=!supported||a<0||z>duration*+$('fps').value||z<=a;
}
async function sequence(){
  const [a,z,fps]=bounds(),samples=+$('samples').value;
  const handle=await window.showDirectoryPicker({mode:'readwrite'});
  const folder='INFALL-'+view+'-'+new Date().toISOString().replace(/[:.]/g,'-');
  const dest=await handle.getDirectoryHandle(folder,{create:true});
  let done=0;
  for(let i=a;i<z&&!cancel;i++){
    $('exportMsg').textContent='Rendering '+(i-a+1)+' / '+(z-a);
    await redraw();
    const blob=await renderImage({time:i/fps,samples,fps});
    if(cancel)break;
    const file=await dest.getFileHandle('frame_'+String(i).padStart(6,'0')+'.png',{create:true});
    const stream=await file.createWritable();
    try{await stream.write(blob);await stream.close();done++;}
    catch(e){await stream.abort().catch(()=>{});throw e;}
  }
  return (cancel?'Stopped. ':'Done. ')+done+' frames saved to '+folder;
}
async function output(kind){
  if(exporting){if(kind==='sequence')cancel=true;return;}
  exporting=true;cancel=false;
  const task=$('exportMsg');
  task.textContent=kind==='sequence'?'Choose a destination folder.':'Preparing export…';
  const controls=panel.querySelectorAll('button,input,select');
  for(const el of controls)el.disabled=true;
  if(kind==='sequence'){$('render').textContent='Stop export';$('render').disabled=false;}
  try {
    if(kind==='sequence')task.textContent=await sequence();
    else{
      await redraw();await redraw();
      if(kind==='still') {
        const t=state==='home'?posterTime:time;
        save(await renderImage({time:t}),'INFALL-'+view+'-'+t.toFixed(3)+'s-4K.png');
      }else save(await score.wav(),'INFALL-'+view+'-48kHz.wav');
      task.textContent='Ready. Check your browser downloads.';
    }
  } catch(e){task.textContent=e.name==='AbortError'?'Export canceled.':('Export failed. '+e.message);}
  finally {
    exporting=false;
    for(const el of controls)el.disabled=false;
    $('render').textContent='Choose folder & export';estimate();refresh();
  }
}
async function copyAddress(){
  const address=$('btc'),status=$('copied');
  try {
    await navigator.clipboard.writeText(address.textContent);
    status.textContent='Address copied';
  } catch {
    const range=document.createRange();
    range.selectNodeContents(address);
    const selection=window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    let ok=false;
    try{ok=document.execCommand('copy');}catch{}
    status.textContent=ok?'Address copied':'Select and copy the address above.';
    if(ok)selection.removeAllRanges();
  }
}
function events(){
  canvas.onclick=toggle;
  for(const el of document.querySelectorAll('#home [data-view]')){
    const preview=()=>{
      if(state!=='home'||panel.open||view===el.dataset.view)return;
      selectView(el.dataset.view);
      refresh(true);
    };
    el.onfocus=preview;
    el.onpointerenter=e=>{if(e.pointerType==='mouse')preview();};
    el.onclick=()=>{selectView(el.dataset.view);play(true);};
  }
  $('other').onclick=()=>{selectView(alternate());play(true);};
  $('back').onclick=chooseView;
  $('resume').onclick=toggle;
  $('tip').onclick=()=>{$('copied').textContent='';support.showModal();};
  $('copyBtc').onclick=copyAddress;
  $('closeTip').onclick=()=>support.close();
  $('restart').onclick=$('replay').onclick=()=>play(true);
  $('mute').onclick=mute;$('full').onclick=full;
  $('settings').onclick=openPanel;$('close').onclick=()=>panel.close();
  $('seek').oninput=e=>seek(Number(e.target.value),true);
  $('gain').oninput=e=>changeVolume(+e.target.value/100);
  $('qualities').onclick=e=>{if(e.target.dataset.q)choose(e.target.dataset.q);};
  $('still').onclick=()=>output('still');
  $('wav').onclick=()=>output('wav');
  $('render').onclick=()=>output('sequence');
  $('sequence').oninput=estimate;
  panel.onclose=()=>document.activeElement?.blur();
  panel.oncancel=e=>{if(exporting){e.preventDefault();cancel=true;}};
  for(const dialog of [panel,support])dialog.addEventListener('click',e=>{
    const rect=dialog.getBoundingClientRect();
    if(!exporting && e.target===dialog && (e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom))dialog.close();
  });
  document.addEventListener('keydown',e=>{
    if(e.altKey||e.metaKey||e.ctrlKey||exporting||support.open)return;
    if(panel.open){
      if(e.code==='KeyS')openPanel();
      return;
    }
    if(e.target.closest?.('a,button') && (e.code==='Enter'||e.code==='Space'))return;
    const at=state==='home'?0:time;
    switch(e.code) {
      case 'Space':case 'Enter':if(!e.repeat)toggle();break;
      case 'KeyF':if(!e.repeat)full();break;
      case 'KeyR':if(!e.repeat)play(true);break;
      case 'KeyH':if(!e.repeat)chooseView();break;
      case 'KeyM':if(!e.repeat)mute();break;
      case 'KeyS':if(!e.repeat)openPanel();break;
      case 'ArrowLeft':seek(at-5,true);break;
      case 'ArrowRight':seek(at+5,true);break;
      case 'Period':case 'Comma':pause();seek((Math.round(at*24)+(e.code==='Period'?1:-1))/24,true);break;
      default:return;
    }
    e.preventDefault();
  });
  document.addEventListener('fullscreenchange',()=>{
    $('full').querySelector('use').setAttribute('href',document.fullscreenElement?'#contract':'#expand');
    $('full').title=(document.fullscreenElement?'Exit full screen':'Full screen')+' (F)';
    $('full').setAttribute('aria-label',document.fullscreenElement?'Exit full screen':'Full screen');
    refresh();
  });
  $('full').hidden=!document.fullscreenEnabled;
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  window.addEventListener('resize',()=>refresh(true));
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();pause();fail(Error('Graphics connection lost. Wait for recovery or refresh the page.'));});
  canvas.addEventListener('webglcontextrestored',()=>location.reload());
}
function fail(e){
  console.error(e);stateTo('failed');$('status').hidden=false;
  $('status').textContent=e.message.slice(0,360);
}
function init(){
  try{
    engine=new Infall(canvas);
    if(studioMode) {
      window.studio={ready:true,frame:async p=>blobUrl(await renderImage(p)),
        wav:async({view:mode='astronaut'}={})=>blobUrl(await scoreFor(mode).wav())};
      $('status').hidden=true;return;
    }
    stateTo('home');changeVolume(volume);sync();
    events();renderIdle();
    $('status').hidden=true;
    setTimeout(()=>score.prepare(0),350);
  } catch(e){fail(e);}
}
if(studioMode)init();
else requestAnimationFrame(()=>setTimeout(init,0));
