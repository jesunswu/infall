import {installLab} from './labUI.js';
import {presetOrbit,zamo,fromOmega,storyCheck} from './labOrbit.js';
import {flight} from './modes.js';
import {Infall} from './renderer.js';
import {createMission} from './evaUI.js';
import {evaRun} from './evaGame.js';
import {EvaScore,createEvaPCM} from './evaAudio.js';
import {Score} from './audio.js';
import {LongScore,createPCM} from './longAudio.js';
import {modes,resolve,state as sceneState,modeFor,pairFor} from './modes.js';
import {createLook} from './look.js';
import {createRecorder,normalizePose,snapshotTrack} from './recording.js';
import {adaptiveBudget,skyBudget} from './adaptive.js';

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
let rate=1,look,mission,beforeMission;
const live=()=>!!mode.story&&mission?.live();
const history=()=>mode.story?mission?.replay:mode.lab?{modeId:mode.modeId,orbit:mode.orbit,guide:mode.guide,view:mode.view}:undefined;
const recordingKey=()=>mode.lab&&!mode.story?JSON.stringify(history()):mode.modeId;
const qualityKey=()=>mode.story?'eva':mode.lab?'kerr':mode.metric;
const filmModes=modes.filter(m=>!m.story);
const kerr=()=>!!mode.lab||mode.metric==='kerr';
const previousModes=new Map(),qualities={schwarzschild:'ultra',kerr:'native',eva:'native'};
const recording=createRecorder();
const budget=adaptiveBudget();
const sky=skyBudget();
const preparedLinks=new WeakSet();
let targetFps=60,reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
let detail=2,lastPlayback=null,preview=null;
const alternate=()=>pairFor(mode);
const end=(m=mode)=>m.duration+m.endHold;
const joinTime=()=>mode.lab?null:mode.tJoin??mode.tH-modeFor(mode.metric,10,mode.view).tH;
const posterTime=()=>kerr()?0:({classic:25.7,'10rs':119.64,'34rs':280.9})[mode.family];
const stillTime=()=>state==='home'?posterTime():time;
const director=()=>engine.camera({time:stillTime(),modeId:mode.modeId,reduceMotion,replay:history()});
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
  for(const family of new Set(filmModes.map(m=>m.family))){
    const pair=filmModes.filter(m=>m.family===family);
    const row=document.createElement('div');
    row.className='mode-row';row.dataset.model=pair[0].metric;
    row.innerHTML='<div class="scene">'+mass(pair[0])+'<small>'+pace(pair[0])+'</small></div>'+
      '<span class="runtime">'+stamp(pair[0].duration)+'</span>';
    for(const m of pair){
      const button=document.createElement('button');
      button.className='mode';button.dataset.mode=m.modeId;
      button.setAttribute('role','radio');
      button.setAttribute('aria-label',[m.metric==='kerr'?'Kerr, spin 0.90':'Schwarzschild',
        m.target??'Classic',viewNames[m.view],mass(m),pace(m),stamp(m.duration)].join(', '));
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
  score=mode.story?new EvaScore(mode,history()):mode.clock==='classic'?new Score(mode.view):new LongScore(mode);
  score.setVolume(volume);
  if(mode.clock==='classic'&&state==='home')prepareId=setTimeout(()=>score.prepare(0),350);
}
function select(next,redraw=true){
  if(mode===next&&score)return;
  mode=next;time=0;frames=0;
  if(!mode.lab)previousModes.set(mode.metric,mode);
  recording.switchTo(recordingKey());
  $('sequenceView').value='director';
  quality=qualities[qualityKey()];
  resetQuality();
  look.reset();
  resetScore();resetRange();sync();
  if(redraw)refresh(true);
}
function launchMission(replay,startAt){
  if(!mode.story)beforeMission={mode,rate,enabled:look.enabled,reduceMotion};
  cancelAnimationFrame(frameId);cancelAnimationFrame(idleId);clearTimeout(finishId);
  mode=resolve({modeId:'kerr-eva',replay});
  if(Number.isFinite(mission.recordedUntil()))mode={...mode,duration:mission.recordedUntil(),endHold:0};
  rate=1;quality=qualities.eva;frames=0;time=startAt;
  reduceMotion=replay?.reduceMotion??beforeMission.reduceMotion;
  stateTo('paused');
  recording.switchTo(recordingKey());
  $('sequenceView').value='director';
  resetQuality();look.reset();look.setEnabled(true);
  resetScore();resetRange();sync();play();
}
function updateMission(replay){
  const next=resolve({modeId:'kerr-eva',replay});
  const adjust=mode.tCut!==next.tCut;
  mode=next;
  score.setReplay(replay,mode);
  if(adjust)changeRange();
}
function leaveMission(){
  if(!mode.story)return;
  mission.close();
  mode=beforeMission.mode;rate=beforeMission.rate;
  reduceMotion=beforeMission.reduceMotion;
  quality=qualities[qualityKey()];recording.switchTo(recordingKey());
  look.setEnabled(beforeMission.enabled);
}
function restart(){
  if(mode.story)mission.restart();
  else play(true);
}
function chooseView(){
  if(!engine||exporting||studioMode||state==='failed'||state==='home')return;
  pause();leaveMission();recording.stop();time=0;frames=0;resetQuality();
  stateTo('home');
  if(mode.lab){select(previousModes.get(mode.metric)??resolve());return}
  look.reset();resetScore();resetRange();sync();refresh(true);
}
function stateTo(value) {
  state=value;
  if(state==='ended'||state==='failed'){recording.stop();look?.reset();}
  document.body.dataset.state=value;
  mission?.visible(value);
  if(value==='playing'||value==='loading')document.activeElement?.blur();
  $('status').hidden=value!=='loading';
  if(value==='loading')$('status').textContent='Preparing sound…';
}
function setSlider(input,value) {
  input.value=String(value);input.style.setProperty('--value',100*value/Number(input.max)+'%');
}
function qualityText(){
  const [w,h]=dimensions();
  const target=playbackFps();
  const [dw,dh]=displaySize();
  const samples=playbackSamples();
  for(const el of $('qualities').children)el.setAttribute('aria-pressed',String(el.dataset.q===quality));
  $('qualityBadge').textContent={auto:'AUTO',high:'HD',native:'FIDELITY',ultra:'4K'}[quality];
  $('adaptiveRate').hidden=!kerr()||quality!=='auto';
  $('target30').setAttribute('aria-pressed',String(targetFps===30));
  $('target60').setAttribute('aria-pressed',String(targetFps===60));
  if(kerr()){
    const aim=quality==='auto'?'Adaptive · '+target+' fps target · up to 4K paused.':quality==='high'?'High · up to 2560 × 1440.':quality==='native'?(mode.story?'Fidelity · Native EVA detail, adaptive sky.':'Fidelity · Display resolution up to 4K.'):'Ultra · 3840 × 2160 at 16∶9.';
    const info=lastPlayback??{width:w,height:h,samples,detail};
    const text=(lastPlayback?'Last playback':'Playback')+' · '+info.width+' × '+info.height+' internal · '+dw+' × '+dh+' display · '+
      info.samples+(info.samples===1?' sample':' samples')+' · '+['minimal','reduced','full'][info.detail]+' effects';
    const split=info.skyWidth&&info.skyWidth!==info.width?' · Sky '+info.skyWidth+' × '+info.skyHeight:'';
    $('qualityNote').textContent=aim+' '+text+split+(info.coverage?' · '+info.coverage+'× MSAA':'')+(lastFps?' · '+lastFps+' fps':'')+'.';
    return;
  }
  const setting=quality==='auto'?'Adaptive targets 60 fps.':quality==='high'?'High uses up to 2560 × 1440.':quality==='native'?'Fidelity uses display resolution up to 4K.':'Ultra renders 3840 × 2160 at 16∶9.';
  $('qualityNote').textContent=setting+' '+(lastSize?'Last playback · '+lastSize+(lastFps?' · '+lastFps+' fps':''):
    'Playback · '+w+' × '+h+' internal · 2 samples')+' · '+dw+' × '+dh+' display.';
}
function resetQuality(){
  budget.reset();sky.reset();lastPlayback=preview=null;lastFps=0;lastSize='';
  scale=kerr()&&quality==='auto'?budget.scale:1;detail=2;
}
const displaySize=()=>[Math.round(innerWidth*devicePixelRatio),Math.round(innerHeight*devicePixelRatio)];
const playbackFps=()=>kerr()&&quality==='auto'?targetFps:60;
const playbackSamples=()=>kerr()?(quality==='ultra'?2:1):quality==='auto'&&scale<.6?1:2;
const previewOptions=()=>({preview:true,quality,detail,targetFps:playbackFps(),reduceMotion,replay:history(),
  skyRatio:mode.story&&quality==='native'?sky.scale:1});
function setRate(next){
  if(live()||next===rate||!rates.includes(next)||exporting)return;
  const running=state==='playing'||state==='loading';
  // Save the source position before the old clock is replaced.
  if(running)time=clock();
  rate=next;
  sync();
  if(running)play();
}
function syncCamera(){
  const shifted=look.moving();
  const actions=kerr()&&state==='paused';
  $('lookHint').hidden=!look.enabled||shifted||actions||!!mode.story&&state==='ended';
  $('lookBack').hidden=!actions;
  $('centerView').hidden=!shifted&&!actions;
  $('centerSetting').hidden=!shifted;
}
function cameraChanged(){
  syncCamera();
  if(state==='paused'&&!exporting&&time<mode.tCut){
    recording.sample(time,look.orientation);
    if(live())mission.mark(time,look.orientation);
  }
  if((state==='paused'||state==='home')&&!exporting)refresh(true);
}
function lookBack(){
  if(!kerr()||!['playing','paused'].includes(state))return;
  const next=engine.lookBack(mode,time,look.orientation(),history());
  if(next){
    setLook(true);
    look.turnTo(next);
  }
}
function inside(){
  if(!Number.isFinite(mode.tInside)||mode.tInside>=mode.duration||live()||!kerr()||!['playing','paused','loading'].includes(state))return;
  look.freeze();pause();seek(mode.tInside,true);
}
function setLook(on){
  if(look.enabled===on)return;
  look.setEnabled(on);
  sync();
}
function syncRecording(){
  const active=recording.active,count=recording.length,span=recording.span;
  $('record').setAttribute('aria-pressed',String(active));
  $('record').querySelector('b').textContent=active?'Stop recording':count?'New recording':'Record view';
  $('record').disabled=state==='ended'||exporting;
  $('saveTrack').disabled=!count||exporting;
  $('sequenceView').querySelector('[value=track]').disabled=!count;
  if(!count)$('sequenceView').value='director';
  const range=span?span.map(t=>t.toFixed(2)).join('–')+' s · '+count.toLocaleString('en')+(count===1?' key.':' keys.'):'';
  $('recordNote').textContent=active?'Recording. Resume to capture motion. Seeking back replaces later keys.':
    count?range+' A new take replaces this one.':'Capture your camera during playback. Turn while paused to set a single key.';
  $('trackHint').textContent=$('sequenceView').value==='track'?
    range+' Shortest-arc interpolation. Holds the first and last views outside this interval.':
    'Stills use your current view. Sequences follow the director unless you select a recording.';
}
function sync(){
  const view=viewNames[mode.view],duration=stamp(mode.duration),long=mode.duration>=3600;
  const at=stamp(Math.min(time,mode.duration),long);
  $('position').textContent=at;$('length').textContent=duration;
  $('seek').max=String(mode.duration);setSlider($('seek'),Math.min(time,mode.duration));
  $('seek').setAttribute('aria-valuetext',at+' of '+duration);
  $('where').textContent=(kerr()?'Kerr · ':'')+view+' · '+mass(mode);
  $('markers').hidden=mode.clock==='classic'||live()||!!mode.story&&mode.duration<mode.tCut;
  $('join').hidden=mode.startRs!==34||!!mode.lab;
  $('photon').hidden=kerr();
  $('horizon').textContent=kerr()?'Outer horizon':'Event horizon';
  $('ergo').hidden=!kerr()||!Number.isFinite(mode.tErgo)||mode.spin===0;
  $('inside').hidden=!kerr()||!Number.isFinite(mode.tInside)||mode.tInside>=mode.duration;
  $('horizon').hidden=!Number.isFinite(mode.tH);
  $('turn').hidden=!Number.isFinite(mode.tTurn);
  if(mode.lab)$('where').textContent=(mode.spin?'Kerr':'Schwarzschild')+' · '+mode.startRs+' Rs · Orbit Lab';
  for(const [key,t] of [['turn',mode.tTurn],['photon',mode.tPhoton],['horizon',mode.tH],['join',joinTime()],['ergo',mode.tErgo],['inside',mode.tInside]]){
    if(!Number.isFinite(t))continue;
    $(key).title='Jump to '+stamp(Math.max(0,t),long)+(key==='inside'?' (I)':'');
    $(key).setAttribute('aria-current',Math.abs(t-time)<.00001?'time':'false');
  }
  $('when').textContent=view+' · '+mass(mode)+' · '+(state==='home'?'Cover ':'')+stamp(stillTime(),long);
  $('alternate').textContent=mode.story?(live()?'Watch this run':'Play The Last EVA'):viewNames[alternate().view];
  $('destination').textContent=mode.target?'Sagittarius A* · Galactic Center':'Falling into a black hole';
  $('selected').innerHTML=view+' · '+duration+'<small>'+mass(mode)+'</small>';
  $('notice').textContent=kerr()?'Kerr · a* 0.90 · 1∶1 proper time':long?'Full Infall · 1 h 27 min 36 s · Pause anytime':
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
    kerr()?'Drag to take over. Look back with B or return to the director with C.':
      mode.view==='astronaut'?'Drag to turn your head inside the helmet.':'Drag to look around in any direction.';
  $('kerrOptions').hidden=$('sequenceCamera').hidden=!kerr();
  $('reduceMotion').checked=reduceMotion;
  $('lookKeys').textContent=kerr()?'Drag or U J K L   Look around     C   Recenter\nB   Look back     I   Inside and pause':'Drag or I J K L   Look around     C   Recenter';
  $('take').hidden=$('recordNote').hidden=!!mode.story;
  $('sequenceCamera').hidden=!kerr()||!!mode.story;
  $('rates').hidden=$('rateTitle').parentElement.hidden=live();
  $('guided').disabled=live();
  $('evaHelp').hidden=!live();
  $('qualities').querySelector('[data-q=ultra]').textContent='Ultra 4K';
  if(mode.story){
    $('cameraNote').textContent=live()?'Drag or U J K L to look. C returns to the suit view. B looks back. Space pauses. Z toggles the controls. E uses the highlighted part.':
      'Drag to take over. Press C to follow the replay camera again.';
    $('where').textContent=mode.lab?'The Last EVA · Custom Flight':'The Last EVA · Sagittarius A*';
    $('when').textContent='The Last EVA · '+stamp(time);
    $('lookKeys').textContent='U J K L   Turn     B   Look back     C   Recenter';
  }
  if(kerr()&&!mode.story)syncRecording();
  canvas.setAttribute('aria-label',live()?'The Last EVA. Drag to turn. E to interact. Space to pause.':'INFALL. '+(look.enabled?'Drag to look around. ':'')+'During playback click to pause or resume.');
  syncCamera();
  document.body.dataset.modeId=mode.modeId;
  document.body.dataset.view=mode.view;
  document.body.dataset.model=mode.metric;
  for(const el of $('metrics').children){
    const chosen=el.dataset.metric===mode.metric;
    el.setAttribute('aria-checked',String(chosen));el.tabIndex=chosen?0:-1;
  }
  for(const row of $('modes').children)row.hidden=row.dataset.model!==mode.metric;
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
  // An explicit choice on the title screen must also reach the story and
  // custom flight launched there. Without a choice keep the mode defaults.
  if(state==='home')for(const key of Object.keys(qualities))qualities[key]=value;
  quality=qualities[qualityKey()]=value;resetQuality();qualityText();
  refresh();
}
function dimensions(still=false) {
  const a=innerWidth/Math.max(innerHeight,1);
  const large=(quality==='native'||kerr()&&quality==='auto')&&still&&innerWidth>=960&&engine.maxSide>=3840;
  let budget=quality==='ultra'||quality==='native'||large?3840*2160:quality==='high'?2560*1440:1920*1080;
  let factor=Math.min(1,scale);
  if(still)factor=1;
  if(quality==='auto'&&!still)budget*=factor*factor;
  const actual=innerWidth*innerHeight*devicePixelRatio**2;
  if(quality!=='ultra'&&!large)budget=Math.min(actual*(kerr()||still?1:factor*factor),budget);
  const height=Math.min(Math.sqrt(budget/a),engine.maxSide/Math.max(a,1));
  return [Math.max(1,Math.round(height*a)),Math.max(1,Math.round(height))];
}

function renderIdle(quick=false){
  if($('labDialog').open||exporting||!['home','paused','ended'].includes(state)||studioMode)return;
  const [w,h]=dimensions(!kerr()||!quick);
  const samples=quick?1:kerr()?(quality==='ultra'?6:4):quality==='ultra'?8:6;
  try{
    engine.render(stillTime(),w,h,samples,quick?60:48,quick?6:12,mode,look.value(),
      {...previewOptions(),detail:quick?detail:2,paused:true});
    preview={width:w,height:h,samples,detail:quick?detail:2};
  }
  catch(e){fail(e);}
}
function refresh(quick=false){
  cancelAnimationFrame(idleId);clearTimeout(finishId);
  idleId=requestAnimationFrame(()=>{renderIdle(quick);});
  if(quick)finishId=setTimeout(()=>refresh(),150);
}
function adapt(now) {
  if(mode.story&&quality==='native')sky.add(now);
  if(last)period=fit(1/100,(now-last)/1000*.09+period*.91,1/24);
  if(kerr()&&quality==='auto'){
    budget.add(now,targetFps);
    scale=budget.scale;detail=budget.level;
  }
  last=now;frameNum++;
  if(now-stampStart<950)return;
  const fps=1000*frameNum/(now-stampStart);
  lastFps=Math.max(0,Math.round(fps*10)/10);
  if(!kerr()&&quality==='auto' && now>nextResize) {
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
  const interval=1000/playbackFps();
  due=now-due>interval+.33 ? now+interval : due+interval;
  time=clock();
  if(live()&&mission.tick(time)){pause();return;}
  adapt(now);
  const [w,h]=dimensions();
  const ultra=quality==='ultra',low=quality==='auto'&&scale<.6,samples=playbackSamples();
  const begin=performance.now();
  try{
    const shot=engine.render(time,w,h,samples,1/(period*rate),ultra?8:low?4:6,mode,look.value(),previewOptions());
    if(mode.story&&(frames&3)===3){
      // Prime the delayed-light lookup in small steps. A grab or a burn
      // replaces this path, so subsequent frames prime its own tables.
      const {path}=mission.run;
      if(!preparedLinks.has(path)&&path.prewarm?.(.5)===true)preparedLinks.add(path);
    }
    if(kerr())score?.setHead?.(shot);
    if(live())mission.mark(time,()=>shot?.qHead?.toArray()??look.orientation());
    if(time<mode.tCut)recording.sample(time,()=>shot?.qHead?.toArray()??look.orientation());
  }
  catch(e){fail(e);return;}
  frames++;
  window.verification?.sample?.({now,submit:performance.now()-begin,time,width:w,height:h,samples,detail,...engine.raster});
  lastSize=w+' × '+h+' internal'+(samples===1?' · 1 sample':' · 2 samples');
  preview=lastPlayback={width:w,height:h,samples,detail,...engine.raster};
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
  if(reset||state==='home'||state==='ended'||time>=end()){
    if(state!=='home')recording.stop();
    time=0;frames=0;look.reset();
  }
  const token=++generation;
  stateTo('loading');
  silent=false;
  try{
    const ready=score.play(time,rate);
    if(!fsAttempted)full();
    if(mode.story&&!time&&!frames){
      // Start the audio context in the gesture. Compile the visor and hull
      // while the worker prepares PCM, before it sets the playback origin.
      try{
        const [w,h]=dimensions();
        engine.render(0,w,h,1,playbackFps(),6,mode,look.value(),previewOptions());
        const gl=engine.gl;
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
        if(live())mission.mark(0,look.orientation);
      }catch(e){Promise.resolve(ready).catch(()=>{});fail(e);return;}
    }
    if(await ready===false)return;
  }catch(err){
    if(token!==generation)return;
    silent=true;console.warn('Sound unavailable',err);
  }
  if(token!==generation)return;
  const now=performance.now();
  origin=now-1000*time/rate;
  budget.resume();sky.resume();
  due=0;last=0;lastFps=0;stampStart=now;frameNum=-1;limits=0;period=1/playbackFps();nextResize=0;lastProbe=-Infinity;
  stateTo('playing');frameId=requestAnimationFrame(loop);
}
function pause(){
  if(state!=='playing'&&state!=='loading')return;
  ++generation;cancelAnimationFrame(frameId);
  time=clock();score.pause();stateTo('paused');
  if(time<mode.tCut)recording.sample(time,look.orientation);
  if(live())mission.mark(time,look.orientation);
  sync();refresh(kerr());
}
function toggle(){
  if(live()&&mission.failed)return;
  if(state==='playing'||state==='loading')pause();
  else if(state==='paused')play();
}
function seek(sec,quick=false){
  if(live()||exporting||!engine||studioMode||state==='failed'||state==='home')return;
  time=fit(0,sec,end());
  if(time>=end()){
    ++generation;score.pause();cancelAnimationFrame(frameId);stateTo('ended');sync();refresh();
  }
  else if(state==='playing'||state==='loading')play();
  else {
    stateTo('paused');
    if(time<mode.tCut)recording.sample(time,look.orientation);
    sync();refresh(quick||kerr());
  }
}
function openPanel(){
  if(panel.open){if(!exporting)panel.close();return;}
  look.freeze();pause();
  $('exportMsg').textContent='';
  sync();if(live())changeRange();else estimate();
  panel.showModal();panel.scrollTop=0;
}
async function renderImage({time:t,width=3840,height=2160,samples=16,modeId,view,
  fps=modeId===undefined&&view!==undefined?24:60,format='png',direction=null,
  quaternion,track,pass='beauty',...options}={}){
  const m=resolve({modeId,view,replay:options.replay});
  if(![t,width,height,samples,fps].every(Number.isFinite)||!Number.isInteger(width)||!Number.isInteger(height)||
     width<1||height<1||!Number.isInteger(samples)||samples<1||samples>128||fps<=0||width*height>35e6)
    throw Error('Invalid frame size, time, frame rate or sample count.');
  if(engine.gl.isContextLost())throw Error('The WebGL context was lost.');
  if(quaternion!=null||track!=null){
    if(!m.lab&&m.metric!=='kerr')throw Error('Transported camera poses require a Kerr mode.');
    if(direction!=null||quaternion!=null&&track!=null)throw Error('Choose one camera input.');
    direction=track!=null?{track:snapshotTrack(track)}:{quaternion:normalizePose(quaternion)};
  }
  t=fit(0,t,end(m));
  if(options.tileSize!=null&&(!Number.isInteger(options.tileSize)||options.tileSize<1))throw Error('Invalid tile size.');
  const config={...options,pass,preview:false};
  let target=canvas;
  if(options.tileSize||Math.max(width,height)>engine.maxSide){
    target=await engine.tiled({t,w:width,h:height,samples,fps,mode:m,look:direction,options:config});
  }else engine.render(t,width,height,samples,fps,14,m,direction,config);
  if(engine.gl.isContextLost()||target.width!==width||target.height!==height)
    throw Error('The graphics device could not create a full-size frame.');
  const type=format==='jpeg'?'image/jpeg':'image/png';
  if(target.convertToBlob)return target.convertToBlob({type,quality:.98});
  return new Promise((resolve,reject)=>target.toBlob(b=>b?resolve(b):reject(Error('Unable to encode the frame.')),type,.98));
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
const streamFor=(m,signal)=>m.story?createEvaPCM(m,m.replay,signal):createPCM(m,signal);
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
    const stream=existingStream??streamFor(m,signal);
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
  const meta=resolve(options);
  const m=meta.story?{...meta,replay:options.replay}:meta;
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
function exportEnd(){
  const cap=$('hold').checked?end():mode.duration;
  return live()?Math.min(cap,time):cap;
}
function changeRange(reset=false){
  const before=rangeRate,oldLimit=+$('to').max;
  const a=Number($('from').value),b=Number($('to').value);
  rangeRate=unitRate();
  const cap=exportEnd();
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
  const cap=exportEnd();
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
  $('sequenceView').onchange=syncRecording;
  $('record').onclick=()=>{
    if(recording.active)recording.stop();
    else{
      recording.start();
      if(state==='paused'&&time<mode.tCut)recording.sample(time,look.orientation);
    }
    syncRecording();
  };
  $('saveTrack').onclick=()=>{
    const data={...history(),modeId:mode.modeId,units:'seconds',space:'transported',quaternion:'xyzw',forward:'-Z',reduceMotion,
      interpolation:'shortest-arc slerp',outside:'hold',track:recording.snapshot()};
    save(new Blob([JSON.stringify(data)],{type:'application/json'}),'INFALL-'+mode.modeId+'-track.json');
  };
}
const prefix=j=>'INFALL-'+j.modeId+'-';
async function hashSuffix(data){
  const bytes=new TextEncoder().encode(JSON.stringify(data));
  const sha=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(sha,0,8),b=>b.toString(16).padStart(2,'0')).join('');
}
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
  // Request the directory while the original button activation is live.
  const root=await window.showDirectoryPicker({mode:'readwrite'});
  checkAbort(signal);
  let tag='';
  if(j.track||j.replay){
    tag=(j.replay?'-replay-':'-track-')+await hashSuffix(j.track&&j.replay?{track:j.track,replay:j.replay}:j.track??j.replay);
  }
  const base=prefix(j)+j.width+'px-'+j.fps+'fps-'+j.samples+'spp-f'+j.a+'-'+j.z+tag+(j.reduceMotion?'-steady':'');
  const dest=await root.getDirectoryHandle(base,{create:true});
  let reused=0;
  for(let i=j.a;i<j.z;i++){
    checkAbort(signal);
    msg.textContent='Frame '+(i-j.a+1)+' / '+(j.z-j.a)+' · '+reused+' resumed';
    const name=prefix(j)+j.fps+'fps-frame_'+String(i).padStart(6,'0')+'.png';
    const old=await lookup(dest,name);
    if(old&&await completePNG(old,j)){reused++;continue;}
    await redraw();checkAbort(signal);
    const blob=await renderImage({...j,time:i/j.fps,signal});
    checkAbort(signal);
    const file=await dest.getFileHandle(name,{create:true});
    await writeFile(file,out=>out.write(blob));
  }
  return 'Done. '+(j.z-j.a)+(j.z-j.a===1?' frame':' frames')+' in '+base+'.'+(reused?' '+reused+' resumed.':'');
}
async function soundtrack(j,signal,msg){
  const {mode:m,first:a,last:z}=j;
  const root=z-a>90*RATE?await window.showDirectoryPicker({mode:'readwrite'}):null;
  checkAbort(signal);
  const tag=j.replay?'-replay-'+await hashSuffix(j.replay):'';
  const name=prefix(j)+'48kHz-s'+a+'-'+z+tag;
  const progress=i=>msg.textContent='WAV · '+(100*(i-a)/(z-a)).toFixed(1)+'%';
  if(z-a<=90*RATE){
    const blob=await audioBlob(m,a,z,true,signal,progress);
    checkAbort(signal);save(blob,name+'.wav');
    return 'Done. Check your browser downloads.';
  }
  // Write resumable PCM blocks. Finalization only keeps one block in RAM.
  const dest=await root.getDirectoryHandle(name,{create:true}),chunks=[];
  const block=30*RATE;
  const existing=await lookup(dest,name+'.wav');
  if(existing?.size===44+(z-a)*4&&await existing.slice(0,4).text()==='RIFF')
    return 'Done. '+name+'.wav already exists.';
  if(existing?.size>0)throw Error('A different WAV occupies this filename. Choose another folder.');
  const stream=streamFor(m,signal);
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
  if(mode.lab&&!mode.story)j.replay=history();
  if(mode.story){
    j.replay=mission.snapshot();
    j.mode={...mode,replay:j.replay};
  }
  if(kind==='still')j.direction=look.value();
  if(kind!=='wav'&&kerr())j.reduceMotion=reduceMotion;
  if(kind==='sequence'&&kerr()&&!mode.story&&$('sequenceView').value==='track')j.track=recording.snapshot();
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
      const blob=await renderImage({...j,signal});
      checkAbort(signal);
      const angle=x=>(x*180/Math.PI).toFixed(2);
      const aim=j.direction?.quaternion?'q'+j.direction.quaternion.map(v=>v.toFixed(5)).join('_')+'-':
        j.direction?'yaw'+angle(j.direction.yaw)+'-pitch'+angle(j.direction.pitch)+'-':'';
      const tag=j.replay?'replay-'+await hashSuffix(j.replay)+'-':'';
      save(blob,prefix(j)+tag+j.time.toFixed(6)+'s-'+aim+j.width+'px.png');
      task.textContent='Done. Check your browser downloads.';
    }
  }catch(e){
    task.textContent=e.name==='AbortError'?'Export canceled.'+(kind==='sequence'||kind==='wav'&&j.last-j.first>90*RATE?
      ' Choose the same folder and range to resume.':''):('Export failed. '+e.message);
  }finally{
    cancelTask=null;exporting=false;
    for(const el of controls)el.disabled=false;
    $('cancel').hidden=true;estimate();sync();refresh(kerr());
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
  $('lookBack').onclick=lookBack;
  $('inside').onclick=inside;
  $('ergo').onclick=()=>seek(mode.tErgo);
  $('reduceMotion').onchange=e=>{reduceMotion=e.target.checked;refresh(true);};
  for(const target of [30,60])$('target'+target).onclick=()=>{targetFps=target;resetQuality();qualityText();};
  $('start').onclick=()=>play(true);
  const metricButtons=[...$('metrics').children];
  for(const el of metricButtons)el.onclick=()=>{
    const metric=el.dataset.metric;
    select(previousModes.get(metric)??modeFor(metric,10,'astronaut'));
  };
  $('metrics').onkeydown=e=>{
    if(e.altKey||e.metaKey||e.ctrlKey)return;
    const i=metricButtons.indexOf(e.target);
    if(i<0)return;
    const count=metricButtons.length;
    let next;
    switch(e.code){
      case 'ArrowLeft':case 'ArrowUp':next=(i+count-1)%count;break;
      case 'ArrowRight':case 'ArrowDown':next=(i+1)%count;break;
      case 'Home':next=0;break;
      case 'End':next=count-1;break;
      default:return;
    }
    e.preventDefault();e.stopPropagation();
    metricButtons[next].click();metricButtons[next].focus();
  };
  $('modes').onkeydown=e=>{
    if(e.altKey||e.metaKey||e.ctrlKey||!e.target.dataset.mode)return;
    const accessible=filmModes.filter(m=>m.metric===mode.metric);
    const column=accessible.filter(m=>m.view===mode.view),i=column.indexOf(mode);
    let next;
    switch(e.code){
      case 'ArrowLeft':case 'ArrowRight':next=alternate();break;
      case 'ArrowUp':next=column[(i+column.length-1)%column.length];break;
      case 'ArrowDown':next=column[(i+1)%column.length];break;
      case 'Home':next=accessible[0];break;
      case 'End':next=accessible[accessible.length-1];break;
      default:return;
    }
    e.preventDefault();e.stopPropagation();
    select(next);$('modes').querySelector('[aria-checked=true]').focus();
  };
  $('join').onclick=()=>seek(joinTime());
  $('photon').onclick=()=>seek(mode.tPhoton);
  $('turn').onclick=()=>seek(mode.tTurn);
  $('horizon').onclick=()=>seek(mode.tH);
  $('other').onclick=()=>{
    if(mode.story){
      if(live())mission.begin('replay',mission.snapshot());else mission.begin('live',{orbit:mode.orbit});
    }else{select(alternate(),false);play(true);}
  };
  $('back').onclick=chooseView;
  $('resume').onclick=toggle;
  $('tip').onclick=()=>{$('copied').textContent='';support.showModal();};
  $('copyBtc').onclick=copyAddress;
  $('closeTip').onclick=()=>support.close();
  $('restart').onclick=$('replay').onclick=restart;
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
    if(e.altKey||e.metaKey||e.ctrlKey||exporting||$('labDialog').open||support.open||state==='lost'||state==='failed')return;
    if(panel.open){
      if(e.code==='KeyS')openPanel();
      return;
    }
    if(live()&&mission.failed){
      if(e.code==='KeyH'){e.preventDefault();chooseView();}
      return;
    }
    if(e.target.tagName==='SELECT')return;
    if(live()&&mission.key(e)){e.preventDefault();return;}
    if(look.keydown(e)){e.preventDefault();return;}
    if(e.target.closest?.('a,button') && (e.code==='Enter'||e.code==='Space'&&!(live()&&state==='playing')))return;

    switch(e.code){
      case 'KeyB':if(!kerr())return;if(!e.repeat)lookBack();break;
      case 'KeyI':if(!kerr())return;if(!e.repeat)inside();break;
      case 'Space':case 'Enter':
        if(!e.repeat){if(state==='ended')restart();else toggle();}
        break;
      case 'KeyF':if(!e.repeat)full();break;
      case 'KeyR':if(!e.repeat&&state!=='home'&&(!live()||state==='paused'))restart();break;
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
  // A tab may enter the page lifecycle's frozen state without a preceding
  // visibility transition. Resume only on an explicit playback gesture.
  function suspend(){look.freeze();pause();}
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)suspend();
    else refresh(true);
  });
  document.addEventListener('freeze',suspend);
  window.addEventListener('pagehide',suspend);
  window.addEventListener('pageshow',e=>{if(e.persisted)refresh(true);});
  window.addEventListener('resize',()=>{
    if(panel.open)qualityText();
    refresh(true);
  });
  let recoverState;
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();cancelTask?.abort();look.freeze();pause();
    recoverState=state;
    if(panel.open)panel.close();
    if(support.open)support.close();
    stateTo('lost');$('status').hidden=false;
    $('status').textContent='Graphics connection lost. Playback is paused while the browser reconnects.';
  });
  canvas.addEventListener('webglcontextrestored',()=>{
    // Three.js reinitializes its WebGL state. Rebuild the scene's generated
    // textures, which are render targets and cannot be re-uploaded from CPU.
    try{
      engine.renderer?.dispose();
      engine=new Infall(canvas);
      stateTo(recoverState);sync();refresh(true);
    }catch(e){fail(e);}
  });
  $('recover').onclick=()=>{
    $('recover').hidden=true;
    leaveMission();stateTo('home');select(previousModes.get('schwarzschild')??resolve());
  };
}

function fail(e){
  ++generation;score?.pause();
  console.error(e);stateTo('failed');$('status').hidden=false;
  const fallback=!studioMode&&engine&&kerr()&&!engine.gl.isContextLost();
  $('recover').hidden=!fallback;
  $('status').textContent=(fallback?'Kerr preview unavailable. ':'')+e.message.slice(0,360);
}
function init(){
  try{
    engine=new Infall(canvas);
    if(studioMode) {
      window.studio={
        ready:true,modes:()=>modes,state:sceneState,stars:()=>engine.stars,presetOrbit,zamo,fromOmega,storyCheck,
        solveOrbit:c=>{
          const {config,initial,events,tH,tCut,tEnd,tTurn,cycles,winding,minX,outcome}=flight(c);
          return {modeId:'orbit-lab',orbit:config,initial,events,tH,tCut,tEnd,tTurn,cycles,winding,minX,outcome};
        },
        sampleOrbit:(config,t)=>flight(config.orbit??config).sample(t),
        frame:async p=>blobUrl(await renderImage(p)),
        probe:p=>engine.probe(p),bench:p=>engine.bench(p),camera:p=>engine.camera(p),track:snapshotTrack,
        lookBack:p=>engine.lookBack(resolve(p),p.time,p.quaternion??null,p.replay),
        mission:replay=>{
          const {seed,inputs,events,track,checkpoints,path,sep,ignition,grabWindow,blast}=evaRun(replay);
          return {modeId:replay?.orbit?'custom-eva':'kerr-eva',orbit:replay?.orbit,version:blast?3:2,sep,ignition,grabWindow,seed,inputs,events,track,checkpoints,tTurn:path.tTurn,shipH:path.shipH,openTime:path.openTime,tH:path.tH,tInside:path.tInside,tCut:path.tCut};
        },
        wav:p=>studioAudio(p),pcm:p=>studioAudio(p,false)
      };
      canvas.addEventListener('webglcontextlost',e=>{
        e.preventDefault();window.studio.ready=false;
      });
      canvas.addEventListener('webglcontextrestored',()=>{
        try{
          engine.renderer?.dispose();
          engine=new Infall(canvas);
          window.studio.ready=true;
        }catch(e){fail(e);}
      });
      $('status').hidden=true;return;
    }
    look=createLook(canvas,{astronaut:()=>mode.view==='astronaut',toggle:()=>{if(!live())toggle();},change:cameraChanged,kerr,director,
      reduced:()=>reduceMotion,
      available:()=>!$('labDialog').open&&!panel.open&&!support.open&&!exporting&&['home','playing','paused'].includes(state)});
    mission=createMission({launch:launchMission,changed:updateMission,turn:pose=>look.turnTo(pose),view:look.orientation,
      pause,seek,home:chooseView,save,clock,reduced:()=>reduceMotion,manual:look.moving,active:()=>state==='playing'&&!panel.open&&!exporting});
    installLab({save,hide(){if(state==='home')refresh(true)},launch(f,director,start,head){
      if(f.modeId==='custom-eva')mission.begin(director?'director':'live',f);
      else{
        select(resolve({modeId:f.modeId,replay:f}),false);look.setEnabled(true);
        if(start>0){
          time=start;stateTo('paused');sync();
          if(head&&(head.yaw||head.pitch))look.turnTo(engine.camera({modeId:f.modeId,time,replay:f,initialLook:head}));
          play();
        }else play(true);
      }
    },render(target,m,t,direction,replay,fast){
      const width=fast?640:1120,height=width*9/16;
      engine.render(t,width,height,fast?1:3,60,fast?7:12,m,direction,{replay,detail:fast?1:2,paused:true});
      target.width=width;target.height=height;
      target.getContext('2d',{alpha:false}).drawImage(canvas,0,0);
    }});
    if(new URLSearchParams(location.search).get('verify')==='1')
      window.verification=()=>({modeId:mode.modeId,time:clock(),state,frames,audio:score.stats?.(),rate,
        orbit:mode.orbit,duration:mode.duration,tH:mode.tH,tTurn:mode.tTurn,mission:mode.story?{kind:mission.kind,...mission.run.sample(clock()),inputs:mission.run.inputs,
          prewarmed:preparedLinks.has(mission.run.path),tH:mode.tH,tCut:mode.tCut}:undefined,
        quality,targetFps:playbackFps(),detail,internal:dimensions(),display:displaySize(),preview,lastPlayback,lastFps,
        reduceMotion,volume,exporting,turning:look.turning,manual:look.moving(),recording:recording.active,
        keys:recording.length,quaternion:kerr()&&state!=='lost'&&state!=='failed'?look.orientation():undefined,
        freeLook:look.enabled,look:look.value()||{yaw:0,pitch:0}});
    buildMenu();stateTo('home');select(mode,false);changeVolume(volume);
    events();renderIdle();
  }catch(e){fail(e);}
}
if(studioMode)init();
else requestAnimationFrame(()=>setTimeout(init,0));
