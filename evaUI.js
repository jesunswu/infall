import {arcChapters} from './labOrbit.js';
import {Vector3, Quaternion} from 'three';
import {evaRun,evaAction,evaDeadline,evaSeed} from './evaGame.js';
import {localState} from './evaMotion.js';

const $=id=>document.getElementById(id);
const text=(id,t)=>{if($(id).textContent!==t)$(id).textContent=t;};
const controls=[['X','stabilize','Damp spin'],['A','aim','Airlock'],['T','burn','Thrust'],['N','lamp','Lamp'],['Y','call','Radio'],['V','flash','Flash']];
const repair=['boot','open','inspect','pull','align','insert','lock','power'];
const phases={preflight:'Safety · A-17',signal:'Light check',airlock:'Pressure',traverse:'Outer rail',repair:'Propulsion bus',return:'Return rail',ready:'Airlock',impact:'Ignition',tether:'Handrail'};
const pad=n=>String(n).padStart(2,'0');
const mmss=t=>pad(Math.floor(t/60))+':'+pad(Math.floor(t%60));
function measurement(x,velocity=false){
  if(!Number.isFinite(x))return '—';
  const m=Math.abs(x);
  const power=m<1e3?0:m<1e6?1:m<1e9?2:m<1e12?3:4;
  const amount=m/1000**power;
  const prefix=velocity?(x<0?'−':'+'):'';
  return prefix+amount.toFixed(power&&amount<10?2:1)+' '+['m','km','Mm','Gm','Tm'][power]+(velocity?'/s':'');
}
const hotkeys=new Map();
const q=new Quaternion();
const facing=pose=>new Vector3(0,0,-1).applyQuaternion(q.fromArray(pose));
function installButtons(rows,id){
  for(const [key,name,label] of rows){
    const button=document.createElement('button');
    button.dataset.action=name;
    button.setAttribute('aria-keyshortcuts',key);
    button.innerHTML='<kbd>'+key+'</kbd><span>'+label+'</span>';
    $(id).append(button);
    hotkeys.set((isNaN(+key)?'Key':'Digit')+key,name);
  }
}
function aim(d){
  const up=new Vector3(0,1,0);
  const axis=new Vector3(1,0,0);
  return new Quaternion().setFromAxisAngle(up,-Math.atan2(d.x,-d.z))
    .multiply(new Quaternion().setFromAxisAngle(axis,Math.asin(d.y))).toArray();
}
export function createMission({launch,changed,turn,view,pause,seek,home,save,clock,reduced,active,manual=()=>false}){
  let kind='',run,replay,lastRun,keys=[],failed=false,lastMessage='',messageUntil=-1;
  let readyAt=0,readyFrom=0,lastMeter=-1;
  const live=()=>kind==='live';
  const recordedUntil=()=>kind==='replay'&&replay?.complete===false&&Number.isFinite(replay.elapsed)?
    Math.min(run.path.tCut,Math.max(0,replay.elapsed)):Infinity;
  function setHud(hidden){
    $('evaHud').classList.toggle('quiet',hidden);
    $('evaQuiet').setAttribute('aria-pressed',String(hidden));
    const label=hidden?'Show controls':'Hide controls';
    $('evaQuiet').setAttribute('aria-label',label);
    $('evaQuiet').title=label+' (Z)';
  }
  const snapshot=(time=clock())=>{
    if(!live())return replay;
    return {modeId:replay?.orbit?'custom-eva':'kerr-eva',orbit:replay?.orbit,version:3,seed:run.seed,inputs:run.inputs.slice(),track:keys.slice(),checkpoints:run.checkpoints.slice(),
      elapsed:time,complete:time>=run.path.tCut,reduceMotion:reduced(),
      parameters:{massSolar:4e6,spin:replay?.orbit?.spin??.9,clock:'proper',units:'s',frame:'transported',quaternion:'xyzw',forward:'-Z'}};
  };
  function mark(t,getPose){
    if(!live()||t>=run.path.tCut||failed)return;
    while(keys.length&&keys.at(-1).time>=t)keys.pop();
    const key={time:t,quaternion:getPose().slice()};
    if(manual())key.manual=true;
    keys.push(key);
  }
  function close(){
    if(live())lastRun=snapshot();
    kind='';failed=false;keys=[];run=replay=undefined;
    $('evaPrevious').hidden=!lastRun;
    visible('home');
  }
  function begin(type,data,startAt=0){
    if(live()&&type!=='live')lastRun=snapshot();
    const next=type==='director'?(data?.orbit?{version:3,orbit:data.orbit,director:true,modeId:'custom-eva'}:undefined):type==='live'?
      {version:3,orbit:data?.orbit,seed:data?.seed??evaSeed,inputs:data?.inputs??[],reduceMotion:data?.reduceMotion??reduced()}:data;
    const ready=evaRun(next);
    kind=type;run=ready;replay=next;keys=type==='live'?data?.track?.slice()??[]:[];
    failed=false;lastMessage='';readyAt=0;messageUntil=lastMeter=-1;
    setHud(false);
    const menu=$('evaChapters');
    menu.replaceChildren(new Option('Replay chapters',''));
    const S=run.sep;
    const choices=[['Airlock',0],['Outer rail',run.inputs.find(e=>e.action==='rail')?.time],
      ['Service bay',run.inputs.find(e=>e.action==='boot')?.time],
      ['Ignition',run.ignition-1],['Breakaway',S-.4],['Return signal',S+31],['Late orbit',(run.path.tH??run.path.tCut)-55],[next?.orbit?'Turning point':'Ship periapsis',run.path.tTurn],['Outer horizon',run.path.tH],['Inside',run.path.tInside]];
    choices.push(...arcChapters(run.path));
    choices.sort((a,b)=>a[1]-b[1]);
    for(const [name,t] of choices)if(Number.isFinite(t)&&t>=0&&t<recordedUntil())menu.add(new Option(name,String(t)));
    launch(next,startAt);
  }
  function retry(){
    if(!live())return;
    const t=clock(),cp=run.checkpoints.filter(c=>c.time<=t).at(-1);
    if(!cp)return;
    const file=snapshot(t),track=file.track.filter(k=>k.time<=cp.time);
    const prior=track.at(-1);
    begin('live',{...file,inputs:file.inputs.slice(0,cp.count),track},cp.time);
    // Returning to a checkpoint must preserve the player's original
    // choice between a hand-controlled view and suit-relative guidance.
    if(prior?.manual)turn(prior.quaternion);
  }
  function message(t,s,delay=1.25){lastMessage=s;messageUntil=t+delay;text('evaAlerts',s);}
  function act(name){
    if(!live()||!active()||failed)return;
    const t=clock(),state=run.sample(t);
    if(t>=run.path.tCut||state.failed)return;
    const action=name==='use'?state.next??(state.phase==='tether'?'grab':null):name;
    if(!action)return;
    if(action==='aim'&&t>=run.sep){
      const s=localState(t,run);
      if(s.ship.status==='unresolved')message(t,'No airlock fix');
      else turn(aim(s.port.normalize()));
      return;
    }
    const error=evaAction(state,action);
    if(error){
      message(t,error);
      if(state.busy||state.cooldowns[action]>t)return;
      const prior=run.inputs.at(-1);
      if(prior?.action==='error'&&t-prior.time<.75)return;
    }
    const input=error?{time:t,action:'error',reason:error}:{time:t,action};
    if(action==='burn'&&!error)input.dir=facing(view()).toArray();
    replay={version:3,orbit:replay?.orbit,seed:run.seed,inputs:[...run.inputs,input],reduceMotion:reduced()};
    run=evaRun(replay);
    changed(replay);
    if(!error){
      const s=run.sample(t);
      const feedback=({grab:'Rail secured',power:'Bus powering up',call:'Transmitting',burn:'Impulse · 0.30 m/s',
        stabilize:'Attitude hold',lamp:s.lamp?'Headlight on':'Headlight off'})[action];
      message(t,feedback??'',1.1);
    }
  }
  function visible(state){
    const mission=!!kind;
    document.body.dataset.eva=kind;
    $('evaHud').hidden=!live()||state!=='playing';
    $('evaPauseMenu').hidden=!mission||failed;
    $('evaSaveEnd').hidden=!mission;
    $('evaFailure').hidden=!failed||state!=='paused';
    document.querySelector('main.ui').inert=!$('evaFailure').hidden;
    $('evaCheckpoint').hidden=!live();$('evaSave').hidden=!mission;
    $('evaChapters').hidden=live();
    $('evaSession').textContent=live()?'Live · 1∶1 proper time':kind==='director'?'Director replay':
      Number.isFinite(recordedUntil())?'Partial recording':'Recorded mission';
    if(failed)$('evaRetry').focus();
    $('seek').hidden=live();
  }
  function tick(t){
    if(!live()||failed)return false;
    const s=run.sample(t);
    if(s.failed){
      failed=true;
      const cp=run.checkpoints.filter(c=>c.time<=t).at(-1);
      text('failCause',s.step>=17?'The crew held ignition. You were still inside the propulsion exclusion zone.':
        'The thrust controller stayed offline. The crew missed the correction window.');
      text('evaRetry','Restore · '+cp.label+' · '+mmss(cp.time));
      return true;
    }
    $('evaHud').hidden=s.cut;
    if(s.cut)return false;
    const S=s.sep,grabWindow=s.grabWindow,flight=t>=S;
    text('evaClock','EVA   '+mmss(t));
    text('evaDeadline',s.complete?'':'T−'+mmss(Math.max(0,evaDeadline-t)));
    text('evaAlerts',t<messageUntil?lastMessage:'');
    $('evaTasks').hidden=flight||(!s.next&&t<grabWindow[0]&&s.step>=19)||t>grabWindow[1]||s.grab;
    $('evaThrusters').hidden=!flight||t<S+.1;
    if(flight){
      if(t-lastMeter>.11||t<lastMeter){
        lastMeter=t;
        const ship=localState(t,run);
        const delta=Math.acos(Math.max(-1,Math.min(1,facing(view()).dot(ship.port.normalize()))))*180/Math.PI;
        const fuel='Δv '+ship.dv.toFixed(1)+' m/s';
        text('evaRange',ship.ship.status==='unresolved'?'No airlock fix   /   '+fuel:
          measurement(ship.distance)+'   /   '+measurement(ship.closing,true)+'   /   '+fuel+'   /   '+delta.toFixed(0)+'°');
        for(const b of $('evaControls').children){
          const a=b.dataset.action;
          if(a==='lamp'||a==='stabilize')b.setAttribute('aria-pressed',String(a==='lamp'?s.lamp:s.stable));
          b.disabled=(a==='burn'&&s.burns>=8)||s.cooldowns[a]>t;
        }
      }
    }else if(!$('evaTasks').hidden){
      if(s.ready!==readyAt){readyFrom=t;readyAt=s.ready;}
      const busy=s.busy&&!s.canGrab;
      const f=s.canGrab?(grabWindow[1]-t)/(grabWindow[1]-grabWindow[0]):busy?(t-readyFrom)/Math.max(.001,readyAt-readyFrom):1;
      $('evaConsole').style.setProperty('--work',Math.max(0,Math.min(1,f)));
      $('evaConsole').classList.toggle('urgent',s.canGrab);
      $('evaUse').disabled=busy;
      text('evaPhase',phases[s.phase]+(s.phase==='repair'?'  /  '+(s.step-8)+' of 8':''));
      text('evaTask',s.instruction);
      text('evaHotkey',s.canGrab?'G':s.next==='flash'?'V':'E');
      $('evaRepair').hidden=s.phase!=='repair';
      if(s.phase==='repair')for(const [i,b] of [...$('evaRepair').children].entries()){
        b.classList.toggle('done',i<s.step-9);b.classList.toggle('hot',b.dataset.action===s.next);
      }
    }
    return false;
  }
  function key(e){
    if(!live())return false;
    if(e.code==='KeyZ'){
      if(!e.repeat&&active())$('evaQuiet').click();
      return true;
    }
    const command=hotkeys.get(e.code)??({KeyE:'use',KeyG:'grab'})[e.code];
    if(command){if(!e.repeat)act(command);return true;}
    return ['ArrowLeft','ArrowRight','Period','Comma','KeyI','BracketLeft','BracketRight','Digit1'].includes(e.code);
  }
  function saveRun(){
    const data=(kind==='director'&&replay?.orbit?{...replay,inputs:run.inputs,complete:true,version:3,elapsed:run.path.tCut}:snapshot())??{seed:run.seed,modeId:'kerr-eva',inputs:run.inputs,track:[],checkpoints:run.checkpoints,
      version:3,director:true,complete:true,elapsed:run.path.tCut,reduceMotion:reduced(),
      parameters:{massSolar:4e6,spin:.9,clock:'proper',units:'s',frame:'transported',quaternion:'xyzw',forward:'-Z'}};
    save(new Blob([JSON.stringify(data)],{type:'application/json'}),'INFALL-Last-EVA-'+Math.floor(clock()*1000)+'.json');
  }
  $('evaStart').onclick=()=>begin('live');
  $('evaDirector').onclick=()=>begin('director');
  $('evaPrevious').onclick=()=>begin('replay',lastRun);
  $('evaImport').onclick=()=>$('evaFile').click();
  $('evaFile').onchange=async e=>{
    const file=e.target.files[0];e.target.value='';
    if(!file)return;
    try{
      const data=JSON.parse(await file.text());
      if(!['kerr-eva','custom-eva'].includes(data.modeId)||(!data.director&&!Array.isArray(data.inputs)))throw Error('Choose an EVA mission JSON file.');
      evaRun(data);
      text('evaLoadError','');begin('replay',data);
    }catch(err){text('evaLoadError',err.message.slice(0,100));}
  };
  $('evaPause').onclick=pause;$('evaUse').onclick=()=>act('use');
  $('evaQuiet').onclick=()=>setHud(!$('evaHud').classList.contains('quiet'));
  $('evaRetry').onclick=$('evaCheckpoint').onclick=retry;$('evaLeave').onclick=home;
  $('evaSave').onclick=$('evaSaveEnd').onclick=saveRun;
  $('evaChapters').onchange=e=>{if(e.target.value!=='')seek(Number(e.target.value));e.target.value='';};
  installButtons(repair.map((a,i)=>[String(i+1),a,['Boot','Open','Inspect','Pull','Align','Insert','Lock','Power'][i]]),'evaRepair');
  installButtons(controls,'evaControls');
  for(const id of ['evaControls','evaRepair'])$(id).onclick=e=>{
    const b=e.target.closest('button');
    if(!b)return;
    if(e.detail>0)b.blur();
    act(b.dataset.action);
  };
  return {begin,retry,live,mark,close,snapshot,visible,key,tick,saveRun,recordedUntil,
    restart(){begin(kind,live()?{orbit:replay?.orbit}:replay);},
    get replay(){return replay;},get run(){return run;},get kind(){return kind;},get failed(){return failed;}};
}
