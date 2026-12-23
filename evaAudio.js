import {LongScore,audioChannel,suitBlock} from './longAudio.js';
import {evaRun} from './evaGame.js';
import {evaVitals} from './evaAudioVitals.js';
import {voicePackets} from './evaRadioVoice.js';
import {evaSound} from './evaAudioMix.js';

const RATE=48000;

function setup(mode,replay){
  const {path,events}=evaRun(replay);
  return {modeId:mode.modeId,metric:'kerr',view:'astronaut',offset:0,tH:path.tH??path.tCut+180,
    tCut:path.tCut,sep:path.sep,blast:path.blast,events,liveBuses:true};
}
function voiceWorker(mix,phrases,air,suit){
  let read;
  self.onmessage=({data:{mode,start,count,asPCM}})=>{
    try{
      if(!read)read=mix(mode,phrases,air,suit);
      const result=read(start,count,asPCM);
      self.postMessage({result},asPCM?[result.buffer]:result.map(c=>c.buffer));
    }catch(e){self.postMessage({error:e.message})}
  };
}
let source;
const script=()=>source??='('+voiceWorker+')('+[evaSound,JSON.stringify(voicePackets),evaVitals,suitBlock].join(',')+');';
export const evaMixer=config=>evaSound(config,voicePackets,evaVitals,suitBlock);
export function createEvaPCM(mode,replay,signal){
  return audioChannel(setup(mode,replay),true,signal,evaMixer,script);
}
export class EvaScore extends LongScore{
  constructor(mode,replay){super(setup(mode,replay))}
  // Cold-start WebGL compilation may stall the UI for several seconds.
  // Prime the device before releasing the common film clock.
  startupFrames(n,rate){return RATE*(n===0?5:1)}
  audioStream(){return audioChannel(this.mode,false,null,evaMixer,script)}
  async play(t,rate){
    const config=this.mode;
    const started=await super.play(t,rate);
    if(started&&this.mode!==config)this.refresh();
    return started;
  }
  setReplay(replay,mode){
    this.mode=setup(mode,replay);this.cut=Math.ceil(this.mode.tCut*RATE);
    this.refresh();
  }
  pause(){
    this.pending?.dispose();this.pending=null;
    super.pause();
  }
  async refresh(){
    // The old queue remains audible during compilation of a new timeline.
    // Replace future samples only, at the same clock origin and sample index.
    const prior=this.run,ctx=this.ctx;
    if(!ctx||!prior||prior.origin===null)return;
    this.pending?.dispose();
    const {origin,rate}=prior;
    const from=Math.ceil(RATE*this.time());
    if(from>=this.cut)return;
    const stream=this.pending=this.audioStream();
    try{
      const first=await stream.read(from,Math.min(RATE/2,this.cut-from));
      if(this.pending!==stream||this.run!==prior){stream.dispose();return}
      const next=Math.ceil(RATE*(this.time()+.013*rate));
      const r={origin,rate,next,nodes:new Set(),bytes:0,stream,timer:0};
      const at=origin+next/(RATE*rate);
      this.pending=null;this.run=r;
      this.route(r);
      clearTimeout(prior.timer);
      prior.stream?.dispose();
      prior.gate.gain.cancelScheduledValues(at);
      prior.gate.gain.setValueAtTime(1,at);
      prior.gate.gain.linearRampToValueAtTime(0,at+.006);
      for(const node of prior.nodes)node.stop(at+.008);
      if(!prior.nodes.size)prior.gate.disconnect();
      r.gate.gain.setValueAtTime(0,at);
      r.gate.gain.linearRampToValueAtTime(1,at+.006);
      if(next-from<first[0].length)this.schedule(r,first.map(c=>c.subarray(next-from)));
      this.pump(r);
    }catch(e){
      stream.dispose();
      if(e.name!=='AbortError')console.error('EVA input audio could not refresh',e);
    }
  }
}
