// Shared by the interactive recorder, Studio and command-line exporter.
// Quaternions are x,y,z,w in the observer's transported spatial triad,
// rotating a Three.js camera (local -Z forward). Time is in film seconds.
// A clip can intentionally start before its first key or end after its last.
export function normalizePose(q){
  if(!Array.isArray(q)||q.length!==4||!q.every(Number.isFinite))
    throw Error('Expected four finite quaternion components [x,y,z,w].');
  const n=Math.hypot(...q);
  if(!Number.isFinite(n)||n<1e-12)throw Error('Invalid quaternion length.');
  return q.map(v=>v/n);
}
const snapshots=new WeakSet();
export function snapshotTrack(track){
  if(snapshots.has(track))return track;
  if(!Array.isArray(track)||!track.length)throw Error('Expected one or more camera keys.');
  let previous=-Infinity;
  const copy=Array.from(track,key=>{
    const t=key?.time;
    if(!Number.isFinite(t)||t<=previous)throw Error('Camera times must be finite and strictly increasing.');
    previous=t;
    return Object.freeze({time:t,quaternion:Object.freeze(normalizePose(key.quaternion))});
  });
  snapshots.add(copy);
  return Object.freeze(copy);
}

export function createRecorder(){
  let active=false,id;
  // One take per view. Switching films or going home stops capture and
  // retains the finished take, so it can still be downloaded or exported.
  const tracks=new Map();
  const current=()=>tracks.get(id);
  function switchTo(modeId){
    active=false;id=modeId;
  }
  function start(){
    active=true;
    tracks.set(id,[]);
  }
  function sample(time,getPose){
    if(!active)return;
    const list=current();
    // Edits while paused replace the same key. Rewinding punches in at the
    // new time, with no reverse-time segment or duplicate knot.
    while(list.length&&list[list.length-1].time>=time)list.pop();
    const quaternion=getPose().slice();
    if(list.length){
      const prev=list[list.length-1].quaternion;
      if(prev.reduce((dot,x,i)=>dot+x*quaternion[i],0)<0){
        for(let i=0;i<4;i++)quaternion[i]*=-1;
      }
    }
    list.push({time,quaternion});
  }
  return {switchTo,start,sample,stop(){active=false;},get active(){return active;},
    get length(){return current()?.length??0;},
    get span(){const list=current();return list?.length?[list[0].time,list[list.length-1].time]:null;},
    snapshot:()=>snapshotTrack(current())};
}
