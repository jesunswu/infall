// Mission input compiler. All times are proper seconds from the first frame.
// An ordinary replay never gets director inputs, even if its input list is empty.
import {releaseLag,reliefDelay,cueTime} from './evaClock.js';
import {buildEvaOrbit,evaSep} from './evaOrbit.js';
import {snapshotTrack} from './recording.js';

export const evaDeadline=evaSep-16;
export const grabWindow=Object.freeze([evaSep-4.3,evaSep-2.1]);
export const evaSeed=170090;
const procedure=[
  ['hook',1.5,'Clip the safety hook'],['check',1.2,'Test the spring gate'],
  ['flash',.65,'Flash the wrist light'],['flash',4.15,'Flash once more'],
  ['vent',5.25,'Depressurize the airlock'],
  ['rail',3.5,'Grip the transfer rails'],['rail',3.5,'Move along the handrail'],
  ['rail',3.5,'Clear the radiator wing'],['rail',3.5,'Cross to the service bay'],
  ['boot',2.3,'Engage the boot locks'],['open',2.3,'Open the service panel'],
  ['inspect',2.3,'Trace the fault light'],['pull',2.3,'Pull the failed module'],
  ['align',2.3,'Line up the guide rails'],['insert',2.3,'Seat the spare module'],
  ['lock',2.3,'Tighten the collar'],['power',6.5,'Restore bus power'],
  ['return',3.5,'Release boots and return'],['return',3.5,'Reach for the next rail']
];
const directorTimes=[7,10,15,16.25,21,28,34,40,46,53,58,63,68,75,81,87,92,101,109];
const phases=['preflight','preflight','signal','signal','airlock',
  'traverse','traverse','traverse','traverse','repair','repair','repair','repair','repair','repair','repair','repair',
  'return','return','ready'];
const checkpoints=new Map([[2,'Gate test'],[5,'Airlock'],[9,'Service bay'],[13,'Spare module'],[17,'Return rail']]);
const freeActions=new Set(['stabilize','lamp','burn','call','flash']);
const delays={stabilize:1.25,lamp:.4,burn:.5,call:2,flash:.64};
const pulse=(a,duration=.42)=>a<0||a>=duration?0:Math.min(1,a/.035,(duration-a)/.065);
const freeze=Object.freeze;
const empty=freeze([]);
const lowerBound=(keys,t)=>{
  let lo=0,hi=keys.length;
  while(lo<hi){const mid=(lo+hi)>>>1;if(keys[mid].time<=t)lo=mid+1;else hi=mid;}
  return lo;
};
const paths=new Map();
function pathFor(grab,burns,orbit,sep,blast){
  const key=JSON.stringify([grab,burns,orbit,sep,blast]);
  if(!paths.has(key)){
    if(paths.size>=5)paths.delete(paths.keys().next().value);
    paths.set(key,buildEvaOrbit({grab,burns,orbit,sep,blast}));
  }
  return paths.get(key);
}
export const directorIgnition=directorTimes.at(-1)+procedure.at(-1)[1];
export const directorSep=directorIgnition+releaseLag;
function plan(blast){
  const S=blast?directorSep:evaSep;
  const inputs=directorTimes.map((time,i)=>({time,action:procedure[i][0]}));
  for(const [d,action] of [[blast?-2.04:-3.3,'grab'],[13,'stabilize'],[18,'lamp'],[21,'burn'],[22,'burn'],
    [25,'call'],[32,'flash'],[33.3,'flash'],[38,'lamp']])inputs.push({time:S+d,action});
  return inputs;
}
function normal(dir=[1,0,0]){
  if(!Array.isArray(dir)||dir.length!==3||!dir.every(Number.isFinite))throw Error('Invalid thrust direction.');
  const n=Math.hypot(...dir);
  if(!(n>1e-10)||!Number.isFinite(n))throw Error('Thrust requires a nonzero direction.');
  return freeze(dir.map(x=>x/n));
}
function delayAfter(index){
  let need=0;
  for(let i=index;i<procedure.length-1;i++)need+=procedure[i][1]+.85;
  return need;
}
export function evaAction(state,action){
  if(state.failed||state.cut)return 'This mission has ended.';
  if(state.time<state.sep){
    if(action==='grab'){
      if(state.grab)return 'Grip secured.';
      if(state.time>state.grabWindow[1])return 'Rail out of reach.';
      if(!state.canGrab)return 'Rail out of reach.';
      return null;
    }
    if(!state.next)return 'No contact point in reach.';
    if(state.next!==action)return state.instruction+' first.';
    if(state.busy)return 'Wait for contact.';
    return null;
  }
  if(!freeActions.has(action))return 'Outside reach.';
  if(action==='burn'&&state.burns>=8)return 'Maneuvering gas depleted.';
  if(action==='burn'&&state.time<state.sep+.1)return 'Thruster initializing.';
  if(action==='stabilize'&&state.stable)return 'Attitude is steady.';
  if(state.cooldowns[action]>state.time+1e-11)return 'Control cycling.';
  return null;
}

function compile(raw,director){
  const seed=raw.seed??evaSeed;
  if(!Number.isSafeInteger(seed)||seed<0||seed>4294967295)throw Error('Invalid mission seed.');
  if(raw.modeId!==undefined&&raw.modeId!=='kerr-eva'&&raw.modeId!=='custom-eva')throw Error('Expected a Last EVA replay.');
  // V1 and V2 captured controls against a fixed ship clock.
  const blast=!(raw.version>0&&raw.version<3&&Array.isArray(raw.inputs));
  let S=evaSep,ignition=S-14,window=grabWindow;
  const source=director?plan(blast):raw.inputs??[];
  if(!Array.isArray(source))throw Error('Expected a list of EVA actions.');
  const track=raw.track?.length?snapshotTrack(raw.track):empty;
  const inputs=[],events=[],snapshots=[],burns=[];
  const saves=[{time:0,label:'Airlock start',count:0}];
  let i=0,ready=5.5,grab=false,stable=false,lamp=false,last=-1,latest=null;
  let cooldowns={},path;
  function remember(time){
    snapshots.push({time,index:i,ready,grab,stable,lamp,burns:burns.length,latest,cooldowns:freeze({...cooldowns})});
  }
  remember(-Infinity);
  function stateAt(t){
    const snap=snapshots[lowerBound(snapshots,t)-1];
    const complete=snap.index===procedure.length;
    const failed=!complete&&t>evaDeadline;
    const canGrab=complete&&!snap.grab&&t>=window[0]&&t<=window[1];
    const cut=!!path&&t>=path.tCut;
    const phase=failed?'failed':cut?'cut':t>=S?'drift':t>=cueTime(-7,S,blast)?'tether':t>=ignition?'impact':phases[snap.index];
    const info=procedure[snap.index];
    return {time:t,phase,sep:S,ignition,blast,deadline:evaDeadline,grabWindow:window,failed,cut,complete,step:snap.index,grab:snap.grab,stable:snap.stable,lamp:snap.lamp,
      ready:snap.ready,busy:t+1e-9<snap.ready,canGrab,burns:snap.burns,cooldowns:snap.cooldowns,
      action:snap.latest?.action??'',age:snap.latest?t-snap.latest.time:1e6,
      next:canGrab?'grab':info?.[0]??null,instruction:canGrab?'Catch the rail':info?.[2]??''};
  }
  function accept(input){
    const {time,action}=input??{};
    if(!Number.isFinite(time)||time<0||time<last||typeof action!=='string')throw Error('Expected chronological EVA inputs in proper seconds.');
    last=time;
    const prev=stateAt(time);
    if(action!=='error'&&evaAction(prev,action))return;
    if(prev.failed||prev.cut)return;
    const key={time,action};
    if(action==='error'){
      key.reason=String(input.reason??'Check the interlock.').slice(0,96);
    }else if(action==='grab')grab=true;
    else if(time<S){
      ready=time+procedure[i][1];i++;
      if(checkpoints.has(i)&&ready+delayAfter(i)+3<evaDeadline)
        saves.push({time:ready,label:checkpoints.get(i),count:inputs.length+1});
      if(i===procedure.length){
        if(blast){
          ignition=ready;
          S=ignition+releaseLag;
          window=freeze([cueTime(-4.3,S,true),cueTime(-2.1,S,true)]);
        }
        saves.push({time:blast?time:Math.max(time,S-15.5),label:'Emergency ignition',count:inputs.length+1});
      }
    }else{
      cooldowns[action]=time+delays[action];
      if(action==='lamp')lamp=!lamp;
      if(action==='stabilize')stable=true;
      if(action==='burn'){
        key.dir=normal(input.dir);
        burns.push({time,dir:key.dir});
      }
    }
    inputs.push(freeze(key));events.push(key);
    if(action!=='error')latest=key;
    remember(time);
  }
  for(const item of source)accept(item);
  path=pathFor(grab,burns,raw.orbit,S,blast);
  if(director&&path.tH!=null&&path.tH+1.08<path.tCut){
    accept({time:path.tH-.18,action:'flash'});
    accept({time:path.tH+1.08,action:'flash'});
  }
  if(inputs.length&&inputs.at(-1).time>=path.tCut)throw Error('Mission inputs exceed the physical recording interval.');
  if(i===procedure.length)saves.push({time:S+.1,label:'Free flight',count:lowerBound(inputs,S+.1)});
  const first=name=>inputs.find(k=>k.action===name)?.time;
  const event=(time,action,data={})=>{
    if(Number.isFinite(time)&&time>=0&&time<path.tCut)events.push(freeze({time,action,...data}));
  };
  const voice=(time,line,g=1)=>event(time,'voice',{line,g});
  // Evaluate both legs of every exchange, including the airlock check.
  function incoming(emission,action,line){
    const t=path.reception(emission);
    if(!Number.isFinite(t)||t>=path.tCut)return;
    const g=path.ship(t).g;
    event(t,action,{emission,g,...(line?{line}:{})});
  }
  const checked=first('check'),power=first('power');
  if(checked!==undefined)voice(checked+1.35,'give');
  const flashes=inputs.filter(k=>k.action==='flash');
  const flashesBefore=flashes.filter(k=>k.time<S);
  if(flashesBefore.length>=2){
    const pair=flashesBefore.slice(0,2).map(key=>path.radio(key.time+.4));
    if(pair.every(link=>link?.reachable&&Number.isFinite(link.arrival))){
      const received=pair[1].arrival;
      incoming(received+1.2,'reply');incoming(received+2.4,'reply');
      incoming(received+3.06,'voice','see');
    }
  }
  if(power!==undefined){voice(power+1.55,'bus');voice(power+4.15,'copy');}
  if(i===procedure.length){
    for(const [offset,action] of [[-14,'rumble'],[-12,'bolts'],[-10,'pipe'],[-9,'wing'],[-7,'slip'],[0,'shear']])
      event(cueTime(offset,S,blast),action);
    if(blast){event(ignition,'detonation');event(ignition+reliefDelay,'rupture');}
    // Each delayed lamp or radio signal is emitted at a ship event and is
    // visible only if the ship-to-observer leg actually reaches the wearer.
    incoming(S+27.1,'voice','airlock');incoming(S+30,'voice','again');
    let a=null,answered=false;
    for(const flash of flashes){
      if(flash.time<S)continue;
      const emitted=flash.time+.4;
      if(emitted>=path.tCut)continue;
      const link=path.radio(emitted);
      if(!link?.reachable||!Number.isFinite(link.arrival))continue;
      if(a&&emitted-a.emitted<=6&&link.arrival>a.arrival&&!answered&&link.arrival>=S+30){
        incoming(link.arrival+1.2,'reply');incoming(link.arrival+2.4,'reply');
        incoming(link.arrival+3.1,'voice','found');
        answered=true;
      }
      a={emitted,arrival:link.arrival};
    }
  }
  events.sort((a,b)=>a.time-b.time);
  const replies=events.filter(x=>x.action==='reply');
  const errors=events.filter(x=>x.action==='error');
  const light=(list,t,offset)=>pulse(t-offset-(list[lowerBound(list,t-offset)-1]?.time??-1e6));
  function sample(t){
    if(!Number.isFinite(t))throw Error('Invalid EVA time.');
    const state=stateAt(t);
    const error=errors[lowerBound(errors,t)-1];
    return {...state,flash:light(flashes,t,.4),reply:light(replies,t,0),
      error:error&&t-error.time<1.55&&t-error.time<state.age?error.reason:null};
  }
  return freeze({path,sep:S,ignition,blast,grabWindow:window,seed,inputs:freeze(inputs),track,checkpoints:freeze(saves.map(freeze)),events:freeze(events),sample});
}
let guide;
const cache=new WeakMap();
export function evaRun(replay){
  if(replay===undefined)return guide??=compile({},true);
  if(!replay||typeof replay!=='object'||Array.isArray(replay))throw Error('Expected an EVA replay object.');
  const saved=cache.get(replay);
  const signature=JSON.stringify([replay.version,replay.seed,replay.inputs,replay.track?.length,replay.orbit,replay.director]);
  if(saved&&saved.signature===signature&&saved.track===replay.track)return saved.run;
  const run=compile(replay,!!replay.director&&!replay.inputs);
  cache.set(replay,{signature,track:replay.track,run});
  return run;
}
