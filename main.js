import {Infall} from './renderer.js';
import {Score} from './audio.js';
import {LongScore,createPCM} from './longAudio.js';
import {modes,resolve,state as sceneState} from './modes.js';
import {createLook} from './look.js';

const $=id=>document.getElementById(id);
const canvas=$('view'),panel=$('panel'),support=$('support');
const viewNames={astronaut:'Astronaut POV',original:'Cinematic View'};
const studioMode=location.hash==='#studio';
const fit=(a,x,b)=>Math.max(a,Math.min(x,b));
const stamp=(t,hour=t>=3600)=>{
  const parts=[Math.floor(t/60)%60,Math.floor(t)%60];
  if(hour)parts.unshift(Math.floor(t/3600));
  return parts.map(n=>String(n).padStart(2,'0')).join(':');
};
const redraw=()=>new Promise(resolve=>requestAnimationFrame(resolve));
const blobUrl=blob=>new Promise((ok,fail)=>{
  let r=new FileReader(); r.onload=()=>ok(r.result);r.onerror=()=>fail(r.error);r.readAsDataURL(blob);
});
let mode=resolve(),engine,score,state='boot',time=0,origin=0,quality='ultra',volume=.75,lastVol=.75;
let idleId=0,finishId=0,frameId=0,prepareId=0,exporting=false,fsAttempted=false;
let due=0,scale=1,last=0,stampStart=0,frameNum=0,period=1/60,limits=0,nextResize=0,lastProbe=-Infinity;
let generation=0,frames=0,lastSize='',lastFps=0,silent=false;
const rates=[.25,.5,1,1.5,2,4,8];
let rate=1,look;
const alternate=()=>modes.find(m=>m.family===mode.family&&m.view!==mode.view);
const end=(m=mode)=>m.duration+m.endHold;
const joinTime=()=>mode.tH-resolve({modeId:'10rs-astro'}).tH;
const posterTime=()=>({classic:25.7,'10rs':119.64,'34rs':280.9})[mode.family];
const stillTime=()=>state==='home'?posterTime():time;
const mass=m=>(m.massSolar/1e6)+' million M☉ · '+m.startRs+' Rs';
const pace=m=>m.clock==='classic'?'Classic · Time-compressed':m.family==='34rs'?'Full Infall · 1∶1 proper time':'1∶1 proper time';

function buildMenu(){
  for(const speed of rates){
    const button=document.createElement('button');
    button.dataset.rate=speed;
    button.textContent=speed+'×';
    button.onclick=()=>setRate(speed);
    $('rates').append(button);
  }
  for(const family of new Set(modes.map(m=>m.family))){
    const pair=modes.filter(m=>m.family===family);
    const row=document.createElement('div');
    row.className='mode-row';
    row.innerHTML='<div class="scene">'+mass(pair[0])+'<small>'+pace(pair[0])+'</small></div>'+
      '<span class="runtime">'+stamp(pair[0].duration)+'</span>';
    for(const m of pair){
      const button=document.createElement('button');
      button.className='mode';button.dataset.mode=m.modeId;
      button.setAttribute('role','radio');
      button.setAttribute('aria-label',[viewNames[m.view],mass(m),pace(m),stamp(m.duration)].join(', '));
      button.innerHTML='<svg aria-hidden="true" class="icon"><use href="#'+(m.view==='astronaut'?'helmet':'camera')+'"/></svg>'+viewNames[m.view];
      button.onclick=()=>select(m);
      row.append(button);
    }
    $('modes').append(row);
  }
}
function resetScore(){
  clearTimeout(prepareId);
  ++generation;
  score?.dispose();
  score=mode.clock==='classic'?new Score(mode.view):new LongScore(mode);
  score.setVolume(volume);
  if(mode.clock==='classic'&&state==='home')prepareId=setTimeout(()=>score.prepare(0),350);
}
function select(next,redraw=true){
  if(mode===next&&score)return;
  mode=next;time=0;frames=0;scale=1;lastSize='';lastFps=0;
  look.reset();
  resetScore();resetRange();sync();
  if(redraw)refresh(true);
}
function chooseView(){
  if(!engine||exporting||studioMode||state==='failed'||state==='home')return;
  pause();time=0;frames=0;scale=1;lastSize='';lastFps=0;
  stateTo('home');look.reset();resetScore();resetRange();sync();refresh(true);
}
function stateTo(value) {
  state=value;
  if(state==='ended'||state==='failed')look?.reset();
  document.body.dataset.state=value;
  if(value==='playing'||value==='loading')document.activeElement?.blur();
  $('status').hidden=value!=='loading';
  if(value==='loading')$('status').textContent='Preparing sound…';
}
function setSlider(input,value) {
  input.value=String(value);input.style.setProperty('--value',100*value/Number(input.max)+'%');
}
function qualityText(){
  const [w,h]=dimensions();
  const setting=quality==='auto'?'Adaptive targets 60 fps.':quality==='high'?'High uses up to 2560 × 1440.':'Ultra renders 3840 × 2160 at 16∶9.';
  $('qualityNote').textContent=setting+' '+(lastSize?'Last playback · '+lastSize+(lastFps?' · '+lastFps+' fps':''):
    'Playback · '+w+' × '+h+' · 2 samples');
  $('qualityBadge').textContent={auto:'AUTO',high:'HD',ultra:'4K'}[quality];
}
function setRate(next){
  if(next===rate||!rates.includes(next)||exporting)return;
  const running=state==='playing'||state==='loading';
  // Save the source position before the old clock is replaced.
  if(running)time=clock();
  rate=next;
  sync();
  if(running)play();
}
function syncCamera(){
  const shifted=look.moving();
  $('lookHint').hidden=!look.enabled||shifted;
  $('centerView').hidden=!shifted;
  $('centerSetting').hidden=!shifted;
}
function cameraChanged(){
  syncCamera();
  if((state==='paused'||state==='home')&&!exporting)refresh(true);
}
function setLook(on){
  if(look.enabled===on)return;
  look.setEnabled(on);
  sync();
}
function sync(){
  const view=viewNames[mode.view],duration=stamp(mode.duration),long=mode.duration>=3600;
  const at=stamp(Math.min(time,mode.duration),long);
  $('position').textContent=at;$('length').textContent=duration;
  $('seek').max=String(mode.duration);setSlider($('seek'),Math.min(time,mode.duration));
  $('seek').setAttribute('aria-valuetext',at+' of '+duration);
  $('where').textContent=view+' · '+mass(mode);
  $('markers').hidden=mode.clock==='classic';
  $('join').hidden=mode.family!=='34rs';
  for(const [key,t] of [['photon',mode.tPhoton],['horizon',mode.tH],['join',joinTime()]]){
    $(key).title='Jump to '+stamp(Math.max(0,t),long);
  }
  $('when').textContent=view+' · '+mass(mode)+' · '+(state==='home'?'Cover ':'')+stamp(stillTime(),long);
  $('alternate').textContent=viewNames[alternate().view];
  $('selected').innerHTML=view+' · '+duration+'<small>'+mass(mode)+'</small>';
  $('notice').textContent=long?'Full Infall · 1 h 27 min 36 s · Pause anytime':
    mode.clock==='classic'?'Classic · Time-compressed':mode.view==='astronaut'?'Helmet & breathing · Real time':'Clear view & score · Real time';
  const watch=stamp(mode.duration/rate);
  if(rate!==1)$('notice').textContent=(long?'Full Infall · ':'')+watch+' at '+rate+'×';
  $('speedBadge').hidden=rate===1;
  $('speedBadge').textContent=rate+'×';
  $('watchTime').textContent=watch+' at '+rate+'×';
  $('speedNote').hidden=rate===1;
  for(const el of $('rates').children)el.setAttribute('aria-pressed',String(+el.dataset.rate===rate));
  $('guided').setAttribute('aria-pressed',String(!look.enabled));
  $('freeLook').setAttribute('aria-pressed',String(look.enabled));
  $('cameraNote').textContent=!look.enabled?'Follow the original camera throughout the fall.':
    mode.view==='astronaut'?'Drag to turn your head inside the helmet.':'Drag to look around in any direction.';
  canvas.setAttribute('aria-label','INFALL. '+(look.enabled?'Drag to look around. ':'')+'During playback click to pause or resume.');
  syncCamera();
  document.body.dataset.modeId=mode.modeId;
  document.body.dataset.view=mode.view;
  for(const el of $('modes').querySelectorAll('[data-mode]')){
    const chosen=el.dataset.mode===mode.modeId;
    el.setAttribute('aria-checked',String(chosen));el.tabIndex=chosen?0:-1;
  }
  qualityText();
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
  lastSize='';lastFps=0;qualityText();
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
  if(exporting||!['home','paused','ended'].includes(state)||studioMode)return;
  const [w,h]=dimensions(true);
  try{engine.render(stillTime(),w,h,quick?1:quality==='ultra'?8:6,quick?60:48,quick?6:12,mode,look.value());}
  catch(e){fail(e);}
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
  lastFps=Math.max(0,Math.round(fps*10)/10);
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

function clock(){
  if(state!=='playing')return time;
  return fit(0,silent?(performance.now()-origin)*rate/1000:score.time(),end());
}
function loop(now) {
  if(state!=='playing')return;
  if(now<due-.65){frameId=requestAnimationFrame(loop);return;}
  due=now-due>17 ? now+1000/60 : due+1000/60;
  time=clock();
  adapt(now);
  const [w,h]=dimensions();
  const ultra=quality==='ultra',low=quality==='auto'&&scale<.6;
  try{engine.render(time,w,h,low?1:2,1/(period*rate),ultra?8:low?4:6,mode,look.value());}
  catch(e){fail(e);return;}
  frames++;
  lastSize=w+' × '+h+(low?' · 1 sample':' · 2 samples');
  if(time>=end()){
    score.pause();stateTo('ended');sync();return;
  }
  frameId=requestAnimationFrame(loop);
}
function full(){
  fsAttempted=true;
  if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
  else document.documentElement.requestFullscreen?.({navigationUI:'hide'}).catch(()=>{});
}
async function play(reset=false) {
  if(exporting||!engine||studioMode||state==='failed')return;
  if(panel.open)panel.close();
  cancelAnimationFrame(frameId);cancelAnimationFrame(idleId);clearTimeout(finishId);clearTimeout(prepareId);
  if(reset||state==='home'||state==='ended'||time>=end()){time=0;frames=0;look.reset();}
  const token=++generation;
  stateTo('loading');
  silent=false;
  try{
    const ready=score.play(time,rate);
    if(!fsAttempted)full();
    if(await ready===false)return;
  }catch(err){
    if(token!==generation)return;
    silent=true;console.warn('Sound unavailable',err);
  }
  if(token!==generation)return;
  const now=performance.now();
  origin=now-1000*time/rate;
  due=0;last=0;lastFps=0;stampStart=now;frameNum=-1;limits=0;period=1/60;nextResize=0;lastProbe=-Infinity;
  stateTo('playing');frameId=requestAnimationFrame(loop);
}
function pause(){
  if(state!=='playing'&&state!=='loading')return;
  ++generation;cancelAnimationFrame(frameId);
  time=clock();score.pause();stateTo('paused');sync();refresh();
}
function toggle(){
  if(state==='playing'||state==='loading')pause();
  else if(state==='paused')play();
}
function seek(sec,quick=false){
  if(exporting||!engine||studioMode||state==='failed'||state==='home')return;
  time=fit(0,sec,end());
  if(time>=end()){
    ++generation;score.pause();cancelAnimationFrame(frameId);stateTo('ended');sync();refresh();
  }
  else if(state==='playing'||state==='loading')play();
  else {stateTo('paused');sync();refresh(quick);}
}
function openPanel(){
  if(panel.open){if(!exporting)panel.close();return;}
  look.release();pause();
  $('exportMsg').textContent='';
  sync();estimate();
  panel.showModal();panel.scrollTop=0;
}
async function renderImage({time:t,width=3840,height=2160,samples=16,modeId,view,
  fps=modeId===undefined&&view!==undefined?24:60,format='png',direction=null}={}){
  const m=resolve({modeId,view});
  if(![t,width,height,samples,fps].every(Number.isFinite)||!Number.isInteger(width)||!Number.isInteger(height)||
     width<1||height<1||!Number.isInteger(samples)||samples<1||samples>128||fps<=0||width*height>35e6)
    throw Error('Invalid frame size, time, frame rate or sample count.');
  if(engine.gl.isContextLost())throw Error('The WebGL context was lost.');
  engine.render(fit(0,t,end(m)),width,height,samples,fps,14,m,direction);
  if(engine.gl.isContextLost()||canvas.width!==width||canvas.height!==height)
    throw Error('The graphics device could not create a full-size frame.');
  return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Unable to encode the frame.')),
    format==='jpeg'?'image/jpeg':'image/png',.98));
}
function save(blob,name) {
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
const RATE=48000;
function waveHeader(count){
  const data=new DataView(new ArrayBuffer(44));
  const label=(offset,s)=>{for(let i=0;i<s.length;i++)data.setUint8(offset+i,s.charCodeAt(i));};
  label(0,'RIFF');data.setUint32(4,36+count*4,true);label(8,'WAVEfmt ');
  data.setUint32(16,16,true);data.setUint16(20,1,true);data.setUint16(22,2,true);
  data.setUint32(24,RATE,true);data.setUint32(28,RATE*4,true);
  data.setUint16(32,4,true);data.setUint16(34,16,true);
  label(36,'data');data.setUint32(40,count*4,true);
  return data;
}
function checkAbort(signal){
  if(signal?.aborted)throw new DOMException('Export canceled.','AbortError');
}
async function readAudio(m,a,z,signal,write,existingStream){
  checkAbort(signal);
  if(m.clock==='classic'){
    const master=new Score(m.view);
    try{
      let cancel;
      const abort=new Promise((_,reject)=>{cancel=()=>reject(new DOMException('Export canceled.','AbortError'));});
      signal?.addEventListener('abort',cancel,{once:true});
      const blob=await Promise.race([master.wav(),abort]);
      signal?.removeEventListener('abort',cancel);
      checkAbort(signal);
      await write(blob.slice(44+a*4,44+z*4),z);
    }finally{master.dispose();}
  }else{
    const stream=existingStream??createPCM(m,signal);
    try{
      const cut=Math.ceil(m.duration*RATE);
      for(let i=a;i<z;){
        checkAbort(signal);
        const count=Math.min(RATE,z-i,i<cut?cut-i:Infinity);
        const bytes=i<cut?await stream.read(i,count):new Uint8Array(count*4);
        checkAbort(signal);
        if(bytes.byteLength!==count*4)throw Error('Incomplete audio block.');
        i+=count;
        await write(bytes,i);
      }
    }finally{if(!existingStream)stream.dispose();}
  }
}
async function audioBlob(m,a,z,wave=true,signal,progress=()=>{}){
  const parts=wave?[waveHeader(z-a)]:[];
  await readAudio(m,a,z,signal,(block,i)=>{parts.push(block);progress(i);});
  return new Blob(parts,{type:wave?'audio/wav':'application/octet-stream'});
}
async function studioAudio(options={},wave=true){
  const m=resolve(options);
  const top=Math.ceil(end(m)*RATE);
  const a=options.startSample??0;
  const count=options.count??Math.ceil((options.includeHold?end(m):m.duration)*RATE)-a;
  if(!Number.isSafeInteger(a)||a<0||!Number.isSafeInteger(count)||count<=0||a+count>top)
    throw Error('Sample range is outside '+m.modeId+'.');
  if(count>RATE*90)throw Error('Use studio.pcm({modeId,startSample,count}) for segments of up to 90 seconds.');
  return blobUrl(await audioBlob(m,a,a+count,wave,options.signal));
}
let cancelTask,rangeRate=1;
// Decimal inputs like 0.07 s multiply to slightly more than 3360 samples
// in binary. Snap only the rounding error, never the underlying film time.
function gridValue(x){
  const integer=Math.round(x);
  return Math.abs(x-integer)<=Math.abs(x)*Number.EPSILON*2?integer:x;
}
function unitRate(){
  return $('units').value==='f'?+$('fps').value:$('units').value==='a'?RATE:1;
}
function resetRange(){
  $('holdLabel').hidden=!mode.endHold;$('hold').checked=false;
  $('exportMsg').textContent='';
  changeRange(true);
}
function changeRange(reset=false){
  const before=rangeRate,oldLimit=+$('to').max;
  const a=Number($('from').value),b=Number($('to').value);
  rangeRate=unitRate();
  const cap=$('hold').checked?end():mode.duration;
  const toUnits=x=>rangeRate===1?x:Math.ceil(gridValue(x*rangeRate));
  const limit=toUnits(cap);
  $('from').max=$('to').max=String(limit);
  $('from').step=$('to').step=rangeRate===1?'any':'1';
  $('from').value=reset||a/before>=cap?'0':String(toUnits(a/before));
  $('to').value=reset||b===oldLimit?String(limit):String(Math.min(limit,toUnits(b/before)));
  estimate();
}
function job(){
  const fps=+$('fps').value,width=+$('size').value,height=width*9/16,samples=+$('samples').value;
  const from=$('from').valueAsNumber,to=$('to').valueAsNumber;
  const cap=$('hold').checked?end():mode.duration;
  const idx=(n,rate)=>Math.min(Math.ceil(cap*rate),Math.ceil(gridValue(n*rate/rangeRate)));
  const valid=from>=0&&to<=Number($('to').max)&&to>from&&(rangeRate===1||Number.isInteger(from)&&Number.isInteger(to));
  return {mode,modeId:mode.modeId,fps,samples,width,height,valid,time:stillTime(),
    a:idx(from,fps),z:idx(to,fps),first:idx(from,RATE),last:idx(to,RATE)};
}
function storage(bytes){
  return bytes>=1e12?(bytes/1e12).toFixed(2)+' TB':bytes>=1e9?(bytes/1e9).toFixed(2)+' GB':
    bytes>=1e6?(bytes/1e6).toFixed(1)+' MB':Math.ceil(bytes/1000)+' KB';
}
const folderSupport=()=>typeof window.showDirectoryPicker==='function';
function estimate(){
  const j=job(),n=j.z-j.a,len=j.last-j.first;
  const large=len>90*RATE;
  $('render').disabled=!folderSupport()||!j.valid||n<=0;
  $('wav').disabled=!j.valid||len<=0||(!folderSupport()&&large);
  $('still').textContent=(j.width===3840?'4K':'8K')+' still · PNG';
  $('stepRate').textContent=j.fps;
  $('wav').textContent=j.first===0&&j.last>=Math.ceil(mode.duration*RATE)?'Soundtrack · WAV':'Range · WAV';
  $('audioNote').hidden=!large;
  $('audioNote').textContent=folderSupport()?
    'WAV · '+storage(44+len*4)+'. Choose a folder with '+storage(44+len*8)+' free for assembly.':
    'Choose up to 90 seconds in export settings to download WAV on this browser.';
  $('estimate').textContent=!j.valid?'Choose a valid range up to '+$('to').max+'.':
    n.toLocaleString('en')+' PNG frames · '+storage(n*j.width*j.height*4)+' uncompressed. '+(large?'':'WAV · '+storage(44+len*4)+'. ')+
    (folderSupport()?'Choose the same folder and range to resume.':'Saving folders requires desktop Chrome or Edge.');
}
function wireExport(){
  $('units').onchange=$('hold').onchange=$('fps').onchange=()=>changeRange();
  $('sequence').oninput=estimate;
  $('entire').onclick=()=>changeRange(true);
  $('cancel').onclick=()=>cancelTask?.abort();
}
const prefix=j=>'INFALL-'+j.modeId+'-';
const folder=async id=>(await window.showDirectoryPicker({mode:'readwrite'})).getDirectoryHandle(id,{create:true});
async function lookup(dest,name){
  try{return await (await dest.getFileHandle(name)).getFile();}
  catch(e){if(e.name==='NotFoundError')return null;throw e;}
}
async function writeFile(file,fn){
  const out=await file.createWritable();
  try{await fn(out);await out.close();}
  catch(e){await out.abort().catch(()=>{});throw e;}
}
async function completePNG(file,j){
  if(file.size<=64||await file.slice(-8,-4).text()!=='IEND')return false;
  const head=new DataView(await file.slice(0,24).arrayBuffer());
  return head.getUint32(0)===0x89504e47&&head.getUint32(12)===0x49484452&&
    head.getUint32(16)===j.width&&head.getUint32(20)===j.height;
}
async function sequence(j,signal,msg){
  const base=prefix(j)+j.width+'px-'+j.fps+'fps-'+j.samples+'spp-f'+j.a+'-'+j.z;
  const dest=await folder(base);
  let reused=0;
  for(let i=j.a;i<j.z;i++){
    checkAbort(signal);
    msg.textContent='Frame '+(i-j.a+1)+' / '+(j.z-j.a)+' · '+reused+' resumed';
    const name=prefix(j)+j.fps+'fps-frame_'+String(i).padStart(6,'0')+'.png';
    const old=await lookup(dest,name);
    if(old&&await completePNG(old,j)){reused++;continue;}
    await redraw();checkAbort(signal);
    const blob=await renderImage({...j,time:i/j.fps});
    checkAbort(signal);
    const file=await dest.getFileHandle(name,{create:true});
    await writeFile(file,out=>out.write(blob));
  }
  return 'Done. '+(j.z-j.a)+(j.z-j.a===1?' frame':' frames')+' in '+base+'.'+(reused?' '+reused+' resumed.':'');
}
async function soundtrack(j,signal,msg){
  const {mode:m,first:a,last:z}=j;
  const name=prefix(j)+'48kHz-s'+a+'-'+z;
  const progress=i=>msg.textContent='WAV · '+(100*(i-a)/(z-a)).toFixed(1)+'%';
  if(z-a<=90*RATE){
    const blob=await audioBlob(m,a,z,true,signal,progress);
    checkAbort(signal);save(blob,name+'.wav');
    return 'Done. Check your browser downloads.';
  }
  // Write resumable PCM blocks. Finalization only keeps one block in RAM.
  const dest=await folder(name),chunks=[];
  const block=30*RATE;
  const existing=await lookup(dest,name+'.wav');
  if(existing?.size===44+(z-a)*4&&await existing.slice(0,4).text()==='RIFF')
    return 'Done. '+name+'.wav already exists.';
  if(existing?.size>0)throw Error('A different WAV occupies this filename. Choose another folder.');
  const stream=createPCM(m,signal);
  let reused=0;
  try{
    for(let i=a;i<z;i+=block){
      checkAbort(signal);
      const stop=Math.min(i+block,z);
      const file=await dest.getFileHandle(name+'-'+i+'.part',{create:true});
      if((await file.getFile()).size!==(stop-i)*4){
        await writeFile(file,out=>readAudio(m,i,stop,signal,async(bytes,n)=>{
          await out.write(bytes);progress(n);
        },stream));
      }else{reused++;progress(stop);}
      chunks.push(await file.getFile());
    }
  }finally{stream.dispose();}
  checkAbort(signal);
  const master=await dest.getFileHandle(name+'.wav',{create:true});
  await writeFile(master,async out=>{
    await out.write(waveHeader(z-a));
    for(const [i,part] of chunks.entries()){
      checkAbort(signal);
      msg.textContent='Assembling WAV · '+(i+1)+' / '+chunks.length;
      await out.write(part);
    }
    checkAbort(signal);
  });
  if((await master.getFile()).size!==44+(z-a)*4)throw Error('Incomplete WAV. Temporary blocks retained.');
  // Only retire this range's temporary blocks once the WAV has committed.
  let retained=0;
  for(const part of chunks){
    try{
      const current=await (await dest.getFileHandle(part.name)).getFile();
      if(current.size===part.size&&current.lastModified===part.lastModified)await dest.removeEntry(part.name);
      else retained++;
    }catch{retained++;}
  }
  return 'Done. '+name+'.wav saved.'+(reused?' Resumed from '+reused+(reused===1?' part.':' parts.'):'')+
    (retained?' Temporary blocks retained · '+retained+'.':'');
}
async function output(kind){
  if(exporting)return;
  const j=job(),task=$('exportMsg');
  if(kind==='still')j.direction=look.value();
  const controls=panel.querySelectorAll('button,input,select');
  exporting=true;cancelTask=new AbortController();
  const {signal}=cancelTask;
  for(const el of controls)el.disabled=true;
  $('cancel').disabled=false;$('cancel').hidden=false;
  task.textContent='Preparing export…';
  task.scrollIntoView({block:'nearest'});
  try{
    if(kind==='sequence')task.textContent=await sequence(j,signal,task);
    else if(kind==='wav')task.textContent=await soundtrack(j,signal,task);
    else{
      await redraw();await redraw();checkAbort(signal);
      const blob=await renderImage(j);
      checkAbort(signal);
      const angle=x=>(x*180/Math.PI).toFixed(2);
      const aim=j.direction?'yaw'+angle(j.direction.yaw)+'-pitch'+angle(j.direction.pitch)+'-':'';
      save(blob,prefix(j)+j.time.toFixed(6)+'s-'+aim+j.width+'px.png');
      task.textContent='Done. Check your browser downloads.';
    }
  }catch(e){
    task.textContent=e.name==='AbortError'?'Export canceled.'+(kind==='sequence'||kind==='wav'&&j.last-j.first>90*RATE?
      ' Choose the same folder and range to resume.':''):('Export failed. '+e.message);
  }finally{
    cancelTask=null;exporting=false;
    for(const el of controls)el.disabled=false;
    $('cancel').hidden=true;estimate();refresh();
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
  $('guided').onclick=()=>setLook(false);
  $('freeLook').onclick=()=>setLook(true);
  $('centerView').onclick=()=>look.reset(true);
  $('centerSetting').onclick=()=>look.reset();
  $('start').onclick=()=>play(true);
  $('modes').onkeydown=e=>{
    if(e.altKey||e.metaKey||e.ctrlKey||!e.target.dataset.mode)return;
    let i=modes.indexOf(mode);
    switch(e.code){
      case 'ArrowLeft':case 'ArrowRight':i^=1;break;
      case 'ArrowUp':i=(i+4)%6;break;
      case 'ArrowDown':i=(i+2)%6;break;
      case 'Home':i=0;break;
      case 'End':i=5;break;
      default:return;
    }
    e.preventDefault();e.stopPropagation();
    select(modes[i]);$('modes').querySelector('[aria-checked=true]').focus();
  };
  $('join').onclick=()=>seek(joinTime());
  $('photon').onclick=()=>seek(mode.tPhoton);
  $('horizon').onclick=()=>seek(mode.tH);
  $('other').onclick=()=>{select(alternate(),false);play(true);};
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
  wireExport();
  panel.onclose=()=>document.activeElement?.blur();
  panel.oncancel=e=>{if(exporting){e.preventDefault();$('cancel').click();}};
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
    if(look.keydown(e)){e.preventDefault();return;}
    if(e.target.closest?.('a,button') && (e.code==='Enter'||e.code==='Space'))return;

    switch(e.code){
      case 'Space':case 'Enter':
        if(!e.repeat){if(state==='ended')play(true);else toggle();}
        break;
      case 'KeyF':if(!e.repeat)full();break;
      case 'KeyR':if(!e.repeat&&state!=='home')play(true);break;
      case 'KeyH':if(!e.repeat)chooseView();break;
      case 'KeyM':if(!e.repeat)mute();break;
      case 'KeyS':if(!e.repeat)openPanel();break;
      case 'BracketLeft':case 'BracketRight':case 'Digit1':
        if(!e.repeat)setRate(e.code==='Digit1'?1:rates[rates.indexOf(rate)+(e.code==='BracketLeft'?-1:1)]);
        break;
      case 'ArrowLeft':seek(clock()-5,true);break;
      case 'ArrowRight':seek(clock()+5,true);break;
      case 'Period':case 'Comma':{
        pause();const fps=Number($('fps').value);
        const frame=gridValue(time*fps);
        seek((e.code==='Period'?Math.floor(frame)+1:Math.ceil(frame)-1)/fps,true);
        break;
      }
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
  ++generation;score?.pause();
  console.error(e);stateTo('failed');$('status').hidden=false;
  $('status').textContent=e.message.slice(0,360);
}
function init(){
  try{
    engine=new Infall(canvas);
    if(studioMode) {
      window.studio={
        ready:true,modes:()=>modes,state:sceneState,
        frame:async p=>blobUrl(await renderImage(p)),
        wav:p=>studioAudio(p),pcm:p=>studioAudio(p,false)
      };
      $('status').hidden=true;return;
    }
    look=createLook(canvas,{astronaut:()=>mode.view==='astronaut',toggle,change:cameraChanged,
      available:()=>!panel.open&&!support.open&&!exporting&&['home','playing','paused'].includes(state)});
    if(new URLSearchParams(location.search).get('verify')==='1')
      window.verification=()=>({modeId:mode.modeId,time:clock(),state,frames,audio:score.stats?.(),rate,
        freeLook:look.enabled,look:look.value()||{yaw:0,pitch:0}});
    buildMenu();stateTo('home');select(mode,false);changeVolume(volume);
    events();renderIdle();
  }catch(e){fail(e);}
}
if(studioMode)init();
else requestAnimationFrame(()=>setTimeout(init,0));
