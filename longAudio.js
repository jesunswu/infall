import {events} from './events.js';
import {kerrEvents} from './kerrEvents.js';

const RATE = 48000;
const BLOCK = RATE/2;
const abort = () => new DOMException('Audio task cancelled','AbortError');

// Only sources inside the suit. The minimum damping and the 120 ms of pre-roll
// are chosen together, so filter decay and the longest shell reflection both
// fit before the first sample of every addressable tile.
export function suitBlock(base,L,R,bodyAt,kerr=false,hardware=null){
  const rate=48000, hop=120, pi=Math.PI, s=Math.sin;
  const lp=new Float64Array(32), bp=new Float64Array(32);
  const mouth=new Float32Array(L.length);
  const noise=Array.from({length:5},()=>new Float32Array(hop));
  const filtered=new Float64Array(5), gain=[.32,.51,.51,.62,.78];
  let a=new Float64Array(160), b=new Float64Array(160);
  let bands, end;
  const bell=x=>Math.exp(-x*x);
  const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
  function controls(t,v){
    const h=bodyAt(t);
    const {panic:p,breath,inhale,exhale,beat,age,outAge,cycle,gasp,rub,side}=h;
    let j=0;
    function band(stream,hz,damp,level,pan=0){
      const f=2*s(pi*hz/rate);
      const g=level*Math.sqrt(2*damp/f);
      v[j++]=stream;v[j++]=f;v[j++]=damp;
      v[j++]=g*Math.sqrt(1-pan);v[j++]=g*Math.sqrt(1+pan);
    }
    function tone(phase,level,pan=0){
      v[j++]=phase;v[j++]=level*Math.sqrt(1-pan);v[j++]=level*Math.sqrt(1+pan);
    }
    const shade=.5+.5*s(cycle*17.327+1.1);
    const pace=.5+.5*s(cycle*23.841-.8);
    const air=inhale+exhale, out=outAge>0;
    const x=out?outAge:age, flutter=.89+.085*s(15.473*t+.65*s(32.1*t))
      +.078*s(27.89*t+1.36*s(11.8*t))+.06*s(65.48*t+1.62*s(27.34*t));
    const hitch=bell((x-.134-.089*shade)/.035)*(.13+.44*p+.22*gasp);
    const push=flutter*(1-hitch)*(.85+.29*pace);
    const aIn=push*inhale*(.039+.054*p+.045*gasp);
    const aOut=push*exhale*(.031+.043*p)*(.82+.33*shade+.16*bell((x-.2)/.27));
    const jaw=.51*air+.33*breath+.14*p+.16*gasp;
    const morph=.93+.115*shade+.039*s(4.41*t+.32*s(21.5*t));
    const f1=morph*((out?243:378)+243*jaw+139*inhale+72*(1-Math.exp(-x/.051)));
    const f2=morph*((out?1084:1474)+303*jaw+163*pace-158*breath+143*shade);
    // Correlated low fan, separate inlet and outlet turbulence, pressure valve.
    const vent=.93+.068*s(.417*t+.7*s(.237*t))+.026*s(3.746*t)+.043*breath;
    const valve=bell((age-.106)/.093)*(.54+.46*pace)+.43*bell((outAge-.048)/.09);
    band(0,94*vent,.89,.0107*vent);
    band(0,185+11*s(.42*t),.61,.0044*vent,-.2);
    band(1,387+34*vent,.77,.0049*vent,-.81);
    band(2,603+42*s(.36*t),.75,.0046*vent,.78);
    band(2,1260+158*inhale,.71,.0025*vent+.002*inhale,.59);
    band(1,2325+290*inhale,.63,.0017*vent+.0048*valve,-.71);
    band(1,495+72*valve,.41,.0078*valve,-.61);
    // Excite the mouth, nasal cavity and fabric lining separately.
    band(3,196+87*jaw,.77,.23*aIn+.39*aOut);
    band(3,f1,out?.41:.26,.55*aIn+.48*aOut);
    band(3,f2,out?.35:.19,.42*aIn+.31*aOut);
    band(3,2345+357*jaw+162*s(9.27*t),.23,.21*aIn+.14*aOut);
    band(4,3560+437*inhale-287*breath,.39,.134*aIn+.085*aOut);
    band(4,4920+525*shade-314*jaw,.45,.061*aIn+.047*aOut);
    const lip=(.11+.35*p)*bell((x-.043-.015*pace)/.012)
      +.62*bell((t+11.683)/.031)+.3*bell((t+11.535)/.02);
    band(4,645+219*lip,.38,.028*lip);
    band(4,1830+355*lip,.29,.013*lip);
    // Bone-conducted glove folds, then compression and release on the left.
    const cloth=rub*(.75+.15*s(51.1*t+1.76*s(37*t))+.10*s(127.4*t));
    const pad=h.contact*(1-h.contact);
    const press=t<1?.98*pad*4:.42*pad*4;
    const tap=kerr?0:t>.407?bell((t-.433)/.014):0;
    band(1,417+132*s(14*t),.95,.031*cloth,.71*side);
    band(2,1376+213*s(36.6*t),.73,.019*cloth,.79*side);
    band(4,3214+862*s(42.3*t),.63,.008*cloth,.61*side);
    band(1,173+47*press,.73,.025*press+.024*tap,-.49);
    band(4,778+124*s(50.8*t),.42,.016*press+.022*tap,-.77);
    // Audible transmission slowly fades in well after the opening quiet.
    const heart=kerr?(.014+.043*p)*(.48+.52*ease((t+430)/218)):
      (.014+.054*p)*(.47*(1-ease((t+938)/93))+ease((t+807)/57));
    band(0,124+33*beat,.78,beat*heart*.4,-.14);
    bands=j;
    // Fan rotor with mechanical sidebands, below the circulating air.
    const rotor=87.13*t+.48*s(.91*t)+.151*s(1.74*t)+.07*s(3.17*t);
    tone(rotor,.0027*vent,.27);
    tone(2*rotor+.18,.0018*vent,-.43);
    tone(3*rotor+.37,.0012*vent,.39);
    for(const [at,f,g] of [[.157,43,1],[.474,56,.59]]){
      const d=h.beatAge*(1-at/Math.max(.0001,h.beatPhase));
      const u=Math.max(0,d+.024);
      const env=g*heart*ease(u/.022)*Math.exp(-Math.max(0,d)/.043)
        *(1-ease((d-.086)/.047))*ease(h.beatPhase/.042);
      const ph=f*u+1.06*(1-Math.exp(-u/.024));
      tone(ph,env,-.11);
      tone(ph*1.81+.39,.5*env,-.07);
      tone(ph*2.74+.22,.17*env,.08);
    }
    end=j;
    // Subtle irregular glottal pulses form a narrow voiced component inside
    // the breath noise. No shared musical or external atmosphere bus.
    v[155]=(out?91+20*shade:121+27*pace)*x+.21*s(23.8*t+1.25*s(16*t))
      +.077*s(48.68*t)+.038*s(113.1*t)+(out?2.25:-1.67)*(1-Math.exp(-x/.099));
    v[156]=push*air*(.012+.06*p+.32*gasp+(.07+.23*p)*bell((x-.21)/.135));
    v[157]=air*(.091+.17*p+.26*gasp);
  }
  controls(base/rate,a);
  for(let i=0;i<L.length;i+=hop){
    controls((base+i+hop)/rate,b);
    for(let stream=0;stream<noise.length;stream++){
      const src=noise[stream], salt=base+i+47648971*stream;
      let filt=filtered[stream];
      for(let k=0;k<hop;k++){
        let x=salt+k;
        x=Math.imul(x^(x>>>16),0x7feb352d);
        x=Math.imul(x^(x>>>15),0x846ca68b);
        const white=(x^(x>>>16))*8.06549e-10;
        filt+=gain[stream]*(white-filt);src[k]=filt;
      }
      filtered[stream]=filt;
    }
    const dp=(b[155]-a[155])/hop;
    for(let k=0;k<hop;k++){
      const q=k/hop, phase=2*pi*(a[155]+dp*k);
      const voice=s(phase)+.54*s(phase*2+.63)+.32*s(phase*3+1.62);
      const str=a[156]+q*(b[156]-a[156]), rough=a[157]+q*(b[157]-a[157]);
      noise[3][k]=noise[3][k]*(1+rough*voice)+str*voice;
      mouth[i+k]=str*voice*.044;
    }
    for(let j=0,m=0;j<bands;j+=5,m++){
      const src=noise[a[j]], internal=m>=7&&m<=14;
      let l=lp[m],v=bp[m],f=a[j+1],d=a[j+2],gl=a[j+3],gr=a[j+4];
      const df=(b[j+1]-f)/hop,dd=(b[j+2]-d)/hop,dl=(b[j+3]-gl)/hop,dr=(b[j+4]-gr)/hop;
      for(let k=0;k<hop;k++){
        l+=f*v;
        v+=f*(src[k]-l-d*v);
        if(internal)mouth[i+k]+=v*gl;
        else{L[i+k]+=v*gl;R[i+k]+=v*gr}
        gl+=dl;gr+=dr;f+=df;d+=dd;
      }
      lp[m]=l;bp[m]=v;
    }
    for(let j=bands;j<end;j+=3){
      let gl=a[j+1], gr=a[j+2];
      if(gl+gr+b[j+1]+b[j+2]<1e-10)continue;
      const dl=(b[j+1]-gl)/hop,dr=(b[j+2]-gr)/hop;
      const angle=2*pi*a[j],delta=2*pi*(b[j]-a[j])/hop,coef=2*Math.cos(delta);
      let val=s(angle), prev=s(angle-delta);
      for(let k=i;k<i+hop;k++){
        L[k]+=val*gl;R[k]+=val*gr;
        const next=coef*val-prev;prev=val;val=next;
        gl+=dl;gr+=dr;
      }
    }
    const swap=a;a=b;b=swap;
  }
  if(kerr&&kerr!=='eva'){
    // Briefly excite the cuff, through the suit and the neck seal. The
    // elastomer damps the return. No event is triggered by the horizon.
    for(const [at,strength] of [[.4,.043],[1.03,.014]]){
      const first=Math.max(0,Math.ceil(at*rate-base));
      const last=Math.min(L.length,Math.ceil((at+.28)*rate-base));
      for(let i=first;i<last;i++){
        const age=(base+i)/rate-at, a=age*(2*pi);
        const press=ease(age/.0027)*Math.exp(-age/.042);
        const spring=.47*s(276*a)+.37*s(418*a+.35)+.18*s(1331*a)*Math.exp(-age/.009);
        const shell=.68*s(121*a)+.31*s(168*a+.3);
        L[i]+=strength*press*(spring+.82*shell);
        R[i]+=strength*press*(.63*spring+.71*shell);
      }
    }
  }
  if(hardware){
    hardware[0].set(L);hardware[1].set(R);
  }
  for(let i=332;i<L.length;i++){
    const ear=mouth[i]+.117*mouth[i-17]-.083*mouth[i-39]+.075*mouth[i-92];
    L[i]+=ear+.134*mouth[i-45]-.101*mouth[i-83]+.074*mouth[i-161]+.041*mouth[i-321];
    R[i]+=ear+.116*mouth[i-52]-.098*mouth[i-77]+.082*mouth[i-149]+.043*mouth[i-302];
  }
}

// Cinematic score. Each cue is a new voicing, with a composed entry time
// (seconds before or after crossing), register, orchestration and dynamic.
// Roots are in semitones above C1. Other pitches are relative to that C1.
function composition(kerr=false,mode={}){
  const chords=[
    [0,19,26,31,38,43,51],[-2,17,24,29,36,41,50],[3,19,26,34,38,43,50],
    [5,17,24,31,39,43,48],[-4,15,24,31,36,39,46],[7,19,26,33,38,43,48],
    [0,15,22,29,34,39,46],[2,17,24,33,36,41,45],[5,17,26,31,36,41,50],
    [-2,17,24,31,38,41,48],[3,15,22,29,36,43,46],[7,22,26,31,41,46,50],
    [0,19,24,31,38,46,50],[-4,20,26,32,38,43,50],[2,14,21,28,36,40,45],
    [0,19,24,29,36,43,48]
  ];
  // Irregular harmonic rhythm. A rest ends the preceding phrase. Returning
  // pitches change register and density as new strands enter the field.
  const cues=[
    [-5266,12,.41],[-5134,0,.39],[-5040,9,.32],[-4909,2,.46],[-4810,5,.27],
    [-4663,8,.48],[-4578,7,.39],[-4469,6,.28],[-4345,-1,0],
    [-4329,4,.35],[-4200,10,.41],[-4101,6,.52],[-3980,8,.41],[-3872,2,.47],
    [-3731,11,.53],[-3613,0,.37],[-3502,12,.58],[-3438,9,.36],[-3342,3,.51],
    [-3218,6,.59],[-3141,4,.43],[-3033,1,.52],[-2914,9,.36],[-2806,-1,0],
    [-2785,7,.43],[-2698,5,.56],[-2580,11,.38],[-2509,2,.61],[-2402,0,.48],
    [-2322,15,.56],[-2204,3,.62],[-2113,4,.33],[-2042,13,.46],[-1952,5,.53],
    [-1846,12,.61],[-1769,8,.48],[-1651,7,.62],[-1560,9,.45],[-1496,11,.55],
    [-1405,5,.33],[-1317,-1,0],[-1304,0,.48],[-1203,6,.61],[-1119,10,.47],
    [-1030,4,.61],[-953,1,.39],[-883,12,.59],
    // The -883 phrase sustains through both openings. There is no cue at 10 Rs.
    [-766,2,.54],[-681,8,.65],[-608,3,.51],[-533,7,.69],[-461,5,.49],
    [-408,6,.56],[-334,4,.73],[-289,1,.66],[-238,9,.79],[-186,11,.53],
    [-143,2,.78],[-103,5,.91],[-74,13,.49],[-53,14,.76],
    [-29,12,.86],[-12,15,.96],[7.31,4,.87],[16.19,0,1.09],[41,-1,0]
  ];
  if(kerr){
    // Let the glass notes open out into a single unresolved phrase. The
    // last long note runs beyond the intentional cut at x=0.8.
    cues.splice(cues.findIndex(c=>c[0]===-74),9,
      [-74,13,.47],[-51,14,.66],[-30,12,.61],[-15.5,6,.43],[4.12,10,.63],[36,-1,0]);
  }
  const score=[];
  let seed=kerr?0x790f3a1:0x5577a451;
  const rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
  function note(kind,at,len,key,amp,pan){
    if(kerr){
      // Longer silences in the distant part of the flight. Move the upper
      // voices into a higher inversion while keeping the bass in register.
      if(at<-950&&(kind===2||kind===3)&&rng()<.51)return;
      if(kind>0)key+=5;
      else key-=7;
      amp*=kind===0?.83:.76;
    }
    score.push({kind,at,len,f:32.7031956626*2**(key/12),amp,pan,seed:6.28*rng()});
  }
  for(let i=0;i<cues.length-1;i++){
    const [at,id,g]=cues[i];
    if(id<0)continue;
    const len=cues[i+1][0]-at, keys=chords[id];
    const bloom=(at+5266)/5300, rest=cues[i+1][1]<0;
    const overlap=rest?0:Math.min(25,len*.47);
    note(0,at,len+overlap,keys[0],.108*g,0);
    const n=1+Math.floor(.3+1.34*bloom+1.45*rng());
    for(let k=1;k<=n;k++){
      const offset=(.05+.4*rng())*len;
      const dur=(len-offset)*(.54+.46*rng())+rng()*overlap;
      note(1,at+offset,dur,keys[k],(.061-.009*k)*g,(k%2?-1:1)*(.24+.44*rng()));
    }
    if(rng()<bloom+.13)note(2,at+.31*len,.66*len+.64*overlap,
      keys[3+Math.floor(rng()*2)],.017*g,.96*rng()-.48);
    const hits=(rng()>.21 && len>22)?1+Math.floor(3*rng()):0;
    let hit=at+(.145+.31*rng())*len;
    for(let k=0;k<hits;k++){
      const key=keys[3+Math.floor(4*rng())];
      note(3,hit,Math.min(23,at+len-hit+overlap),key,.038*g*(.5+.53*rng()),1.44*rng()-.72);
      hit+=2.36+3.13*rng();
      if(hit>at+.84*len)break;
    }
  }
  // A three-note answer to the recurring star group. The final answer
  // lingers unresolved through the crossing. There is no impact cue.
  for(const [at,key,strength,pan] of [[-836,43,.025,-.34],[-812,38,.014,.4],
      [-735.2,50,.032,.39],[-731.1,43,.025,-.27],[-722.6,38,.016,-.61],
      [-599.8,50,.026,-.24],[-590.1,43,.019,.3],[-584.5,38,.024,.48],
      [-357.6,46,.032,-.42],[-352.7,39,.024,.27],[-341.4,34,.032,.46],
      [-163.89,50,.03,.29],[-160.6,43,.035,-.13],[-154.2,38,.03,-.4],
      [-41.2,45,.022,.23],[-35.6,40,.027,-.48],[-31.9,36,.016,-.27],
      [-17.82,48,.021,.26],[-9.43,43,.024,-.33],[4.6,36,.028,-.19]]){
    note(3,at,24,key,strength,pan);
  }
  if(kerr){
    note(2,-51.6,71,31,.022,-.31);
    note(1,-24.8,49,24,.041,.24);
    note(1,-11.3,44,15,.038,-.15);
    note(3,7.4,25,38,.028,.23);
  }else{
    note(2,-37,61,31,.026,-.18);
    note(1,-18.6,44,24,.053,.19);
    note(1,9.8,25,19,.083,-.23);
  }
  if(mode.lab){
    // Each onset is in proper seconds on the same sample grid as the
    // existing cues. Long approaches can start well before that score.
    const turn=mode.tTurn;
    if(turn!=null){
      // Shift the inbound climax to periapsis. Orchestrate the outbound
      // return independently so that individual instruments still decay forward.
      const delta=turn-mode.tH;
      for(const n of score)n.at+=delta;
      const span=mode.tCut-turn;
      for(let j=0,u=14;u<span;u+=83+27*rng(),j++){
        const keys=chords[[10,2,7,0,4,12,8][j%7]],amp=.075*Math.exp(-2*u/span);
        note(0,delta+u,144,keys[0],amp,0);
        note(1,delta+u+6,110,keys[2],amp*.61,-.51);
        note(1,delta+u+18,83,keys[3],amp*.47,.43);
        note(3,delta+u+37,32,keys[4],amp*.61,.19);
      }
    }
    if(mode.startRs===34){
      // An unbroken low pedal beneath the rests of the long opening.
      for(let at=-mode.tH-24;at<Math.min(-3000,(turn??mode.tH)-mode.tH-1200);at+=142){
        note(0,at,216,0,.008,0);note(1,at+26,160,19,.0026,.37);
      }
    }
    for(let j=0,u=0;u<(turn??mode.tH)-5266;u+=104,j++){
      const keys=chords[[0,12,9,4,2,10][j%6]],at=(turn??mode.tH)-mode.tH-5370-u;
      note(0,at,119,keys[0],.036,0);
      note(1,at+19,77,keys[2],.019,-.42);
      note(1,at+36,68,keys[4],.021,.41);
    }
  }
  return score;
}

function scoreBlock(base,L,R,score){
  const rate=48000, hop=120, TAU=Math.PI*2, s=Math.sin;
  const rise=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x)};
  const t0=base/rate, t1=(base+L.length)/rate;
  const active=score.filter(n=>n.at+n.len>t0 && n.at<t1);
  // Fundamental, detuned partner, low overtones. Bowed and glass voices
  // have different transients, beating, damping and spatial spread.
  const spectra=[
    [[1,1,0],[1.0027,.41,.11],[2,.55,-.13],[3,.31,.21],[4,.15,-.16],[6.004,.1,.26]],
    [[1,.78,0],[.997,.47,-.31],[1.004,.38,.37],[2.003,.4,.04],[3,.16,-.12],[4.01,.08,.17]],
    [[1,.75,-.64],[1.0036,.67,.62],[2,.28,.27],[3.005,.21,-.46],[5.018,.084,.37]],
    [[1,1,0],[1.0019,.56,.24],[2.005,.31,-.32],[3.014,.23,.23],[4.126,.09,.21],[6.11,.036,-.23]]
  ];
  for(const {kind,at,len,f,amp,pan,seed} of active){
    const first=Math.max(0,Math.floor((at*rate-base)/hop)*hop);
    const last=Math.min(L.length,Math.ceil(((at+len)*rate-base)/hop)*hop);
    for(const [ratio,weight,stereo] of spectra[kind]){
      const wide=Math.max(-.94,Math.min(.94,pan+stereo));
      const gL=amp*weight*Math.sqrt(1-wide), gR=amp*weight*Math.sqrt(1+wide);
      const key=seed+ratio*1.19+stereo*3.24;
      const rate1=.361+.43*key%1, rate2=.87+.22*ratio;
      const freq=f*ratio;
      let phase=0,vol=0;
      function state(x){
        const pulse=s(.23*x+key+.5*s(rate1*x+seed));
        const flutter=s(rate2*x+.64*s(.37*x)+key);
        phase=freq*x+.29*key+(.086*ratio+.054)*s(rate1*x+key)+.057*flutter;
        const y=Math.max(0,x);
        if(kind===3){
          const attack=.025+.103/ratio;
          vol=rise(x/attack)*Math.exp(-y*(.133+.078*ratio))*rise((len-x)/2.6);
          phase+=.041*ratio*(1-Math.exp(-y/.072));
        }else{
          const fade=kind===0?.27:kind===1?.32:.43;
          vol=rise(x/(fade*len))*rise((len-x)/(.36*len))*(.78+.16*pulse+.058*flutter);
          if(kind===2)vol*=.64+.35*s(.128*x+seed);
        }
      }
      state((base+first)/rate-at);
      for(let i=first;i<last;i+=hop){
        const p=phase, a=vol;
        state((base+i+hop)/rate-at);
        const delta=TAU*(phase-p)/hop, coef=2*Math.cos(delta);
        let val=s(TAU*p), prev=s(TAU*p-delta), g=a;
        const dg=(vol-a)/hop;
        for(let k=i;k<i+hop;k++){
          L[k]+=val*g*gL;R[k]+=val*g*gR;
          const next=coef*val-prev;prev=val;val=next;
          g+=dg;
        }
      }
    }
  }
  // Asymmetric early reflections; reverse iteration reads the dry signal.
  for(let i=L.length-1;i>=5480;i--){
    L[i]+=.121*R[i-1601]+.108*L[i-2768]-.073*R[i-4213]+.061*L[i-5383];
    R[i]+=.107*L[i-1969]+.128*R[i-2481]-.085*L[i-3827]+.059*R[i-5473];
  }
}

// All DSP runs on a single integer grid with sample zero at the horizon.
// Neither start radius lands on that grid. Fractional-delay resampling, once
// per output frame, preserves the sub-sample part for the whole film.
function synthesizer(mode, bodyAt, makeScore, suit, music) {
  const rate=48000, frames=24000, hop=120, pre=5760, pad=2*hop;
  // Both Kerr cuts address the exact same samples. Snap the 10 Rs splice
  // once to the nearest integer sample of the full take, never per block.
  // For the supplied orbit this is 0.4042 samples early (8.42 microseconds).
  const kerr=!!mode.lab||mode.metric==='kerr', origin=kerr?mode.offset:0;
  const join=Math.round(origin*rate);
  const H=(mode.tH+origin)*rate;
  const horizon=Math.ceil(H),fraction=horizon-H;
  const tail=(mode.tCut+origin)*rate,cut=Math.ceil(tail);
  const astro=mode.view==='astronaut';
  const score=astro?null:makeScore(kerr,mode);
  const ease = x => {x=Math.min(1,Math.max(0,x));return x*x*(3-2*x)};
  const L=new Float32Array(frames+pre+pad), R=new Float32Array(L.length);
  const left=new Float32Array(frames), right=new Float32Array(frames);
  const pair=n=>[new Float32Array(n),new Float32Array(n)];
  const hardware=mode.liveBuses?pair(L.length):null;
  const body=hardware?pair(frames):null;
  const pi=Math.PI, sinc=x=>Math.abs(x)<1e-12?1:Math.sin(pi*x)/(pi*x);
  // Reconstruction also removes ultrasonic aliases from the saturator.
  // The Blackman-Harris window rolls off the noisy helmet mic above 15 kHz.
  const weights=new Float64Array(32);
  let sum=0, cached=-1;
  for(let i=-15;i<=16;i++){
    const d=i-fraction, u=pi*d/16;
    const w=.35875+.48829*Math.cos(u)+.14128*Math.cos(2*u)+.01168*Math.cos(3*u);
    sum+=weights[i+15]=sinc(.625*d)*w;
  }
  for(let i=0;i<32;i++)weights[i]/=sum;
  function tile(start) {
    const base=Math.floor((start-horizon)/hop)*hop-pre;
    const offset=start-horizon-base;
    L.fill(0); R.fill(0);
    if(astro)suit(base,L,R,bodyAt,kerr,hardware);
    else music(base,L,R,score);
    for(let i=offset-15;i<offset+frames+16;i++){
      if(!Number.isFinite(L[i]+R[i]))throw Error('Non-finite signal at '+mode.modeId+' frame '+(start+i-offset));
      L[i]=Math.tanh(L[i]);R[i]=Math.tanh(R[i]);
      if(hardware){
        hardware[0][i]=Math.tanh(hardware[0][i]);
        hardware[1][i]=Math.tanh(hardware[1][i]);
      }
    }
    for(let i=0;i<frames;i++){
      const n=start+i;
      if(n>=cut){left[i]=right[i]=0;if(body)body[0][i]=body[1][i]=0;continue}
      const j=offset+i-15;
      let a=0,b=0;
      for(let k=0;k<32;k++){a+=L[j+k]*weights[k];b+=R[j+k]*weights[k]}
      // Both independent starts and the last 4 ms use a click-free envelope.
      const gate=.955*ease(n/192)*ease((tail-n)/192);
      if(!Number.isFinite(a+b))throw Error('Non-finite signal at '+mode.modeId+' frame '+n);
      left[i]=gate*a;right[i]=gate*b;
      if(hardware){
        let l=0,r=0;
        for(let k=0;k<32;k++){
          l+=hardware[0][j+k]*weights[k];
          r+=hardware[1][j+k]*weights[k];
        }
        body[0][i]=gate*l;body[1][i]=gate*r;
        left[i]-=body[0][i];right[i]-=body[1][i];
      }
    }
    cached=start;
  }
  // One reusable, aligned half-second tile. Arbitrary range requests and
  // partial exports always get exactly the same warm-up and control grid.
  return (start,count,asPCM=false) => {
    start+=join;
    const dst=asPCM?new Uint8Array(count*4):hardware?[...pair(count),...pair(count)]:pair(count);
    const view=asPCM?new DataView(dst.buffer):null;
    let pos=0;
    while(pos<count && start+pos<cut){
      const n=start+pos, first=n-n%frames;
      if(cached!==first)tile(first);
      const k=n-first, len=Math.min(count-pos,frames-k);
      if(view){
        for(let i=0;i<len;i++){
          view.setInt16(4*(pos+i),Math.round(32767*left[k+i]),true);
          view.setInt16(4*(pos+i)+2,Math.round(32767*right[k+i]),true);
        }
      }else{
        dst[0].set(left.subarray(k,k+len),pos);
        dst[1].set(right.subarray(k,k+len),pos);
        if(body){
          dst[2].set(body[0].subarray(k,k+len),pos);
          dst[3].set(body[1].subarray(k,k+len),pos);
        }
      }
      pos+=len;
    }
    return dst;
  };
}

// A private renderer instance belongs to exactly one playback or export.
// The constructor is serialized into the standalone document's blob worker.
function offlineWorker(synth,body,score,suit,music) {
  let render;
  self.onmessage=({data:{mode,start,count,asPCM}})=>{
    try {
      if(!render)render=synth(mode,body,score,suit,music);
      const result=render(start,count,asPCM);
      self.postMessage({result},asPCM?[result.buffer]:result.map(c=>c.buffer));
    }catch(e){self.postMessage({error:e.message})}
  };
}

export function createMixer(mode){
  return synthesizer(mode,mode.lab||mode.metric==='kerr'?kerrEvents:events,composition,suitBlock,scoreBlock);
}

function channel(mode,asPCM,signal){
  if(mode.lab&&mode.tH==null)mode={...mode,tH:mode.tCut+180};
  if (!Number.isFinite(mode.tH) || !(mode.tCut>mode.tH||mode.lab) ||
      (mode.view!=='astronaut' && mode.view!=='original')) throw Error('Invalid proper-time audio configuration');
  const config={modeId:mode.modeId,view:mode.view,tH:mode.tH,tCut:mode.tCut,lab:mode.lab,tTurn:mode.tTurn,startRs:mode.startRs,
    metric:mode.lab?'kerr':mode.metric,offset:mode.offset,liveBuses:!asPCM&&(!!mode.lab||mode.metric==='kerr')&&mode.view==='astronaut'};
  const body=config.metric==='kerr'?kerrEvents:events;
  const code=()=> '('+offlineWorker+')('+[synthesizer,body,composition,suitBlock,scoreBlock].join(',')+');';
  return audioChannel(config,asPCM,signal,createMixer,code);
}
export function audioChannel(config,asPCM,signal,createRenderer,source){
  let worker=null, render=null, busy=null, stopped=false;
  function finish(data){
    if(!busy||stopped)return;
    const job=busy; busy=null;
    if(data.error)job.reject(new Error(data.error));
    else job.resolve(data.result);
  }
  async function fallback(){
    worker?.terminate();worker=null;
    const job=busy;
    if(!job)return;
    try{
      if(!render)render=createRenderer(config);
      const {start,count}=job;
      const dst=asPCM?new Uint8Array(count*4):Array.from({length:config.liveBuses?4:2},()=>new Float32Array(count));
      for(let i=0;i<count;){
        await new Promise(resolve=>setTimeout(resolve,0));
        if(stopped||job!==busy)return;
        const len=Math.min(count-i,BLOCK-(start+i)%BLOCK);
        const samples=render(start+i,len,asPCM);
        if(asPCM)dst.set(samples,4*i);
        else for(let j=0;j<dst.length;j++)dst[j].set(samples[j],i);
        i+=len;
      }
      finish({result:dst});
    }catch(e){finish({error:e.message})}
  }
  const dispose=()=>{
    if(stopped)return;
    stopped=true; signal?.removeEventListener('abort',dispose);
    worker?.terminate();worker=null;render=null;
    busy?.reject(abort());busy=null;
  };
  if(signal?.aborted)stopped=true;
  else signal?.addEventListener('abort',dispose,{once:true});
  if(!stopped && typeof Worker==='function'){
    try{
      const code=source();
      const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
      try{worker=new Worker(url)}finally{URL.revokeObjectURL(url)}
      worker.onmessage=({data})=>finish(data);
      worker.onerror=e=>{e.preventDefault();fallback()};
      worker.onmessageerror=fallback;
    }catch{worker?.terminate();worker=null}
  }
  return {
    dispose,
    get worker(){return !!worker},
    read(start,count){
      return new Promise((resolve,reject)=>{
        if(stopped)return reject(abort());
        if(busy)return reject(Error('Await the previous audio block before requesting another.'));
        if(!Number.isSafeInteger(start)||!Number.isSafeInteger(count)||count<0||start<0)
          return reject(new RangeError('Audio range must use non-negative integer sample indices.'));
        busy={resolve,reject,start,count};
        if(worker){
          try{worker.postMessage({mode:config,start,count,asPCM});return}catch{}
        }
        fallback();
      });
    }
  };
}

export function createPCM(mode,signal){return channel(mode,true,signal)}
export async function pcm(mode,startSample,count,signal) {
  const job=createPCM(mode,signal);
  try{return await job.read(startSample,count)}finally{job.dispose()}
}

// Keep the same clock in silence, including the hold after the last sample.
// The origin never moves when frames drop or while the user adjusts volume.
export class LongScore {
  constructor(mode){
    this.mode=mode;
    this.volume=.75;this.position=0;this.run=null;
    this.cut=Math.ceil(mode.tCut*RATE);this.ctx=null;
    this.underruns=0;this.generated=0;
  }
  setVolume(v){
    this.volume=Math.min(1,Math.max(0,Number(v)||0));
    if(this.master)this.master.gain.setTargetAtTime(this.volume,this.ctx.currentTime,.008);
  }
  setHead(shot){
    if(!shot?.observer||!shot.qHead||!shot.qBody||(!this.mode.lab&&this.mode.metric!=='kerr'))return;
    const {x,y,z,w}=shot.qBody.clone().invert().multiply(shot.qHead);
    const yaw=2*(y*w+x*z),o=shot.observer;
    // Changes relative to the director's naturally pitched and turned head
    // only. Keep the voice centred inside the helmet. A small binaural
    // balance shift follows the vents, sleeves and chest transducer.
    this.pan=.48*(yaw+Math.sin(o.yaw)*Math.cos(o.pitch));
    if(this.run?.panner)this.run.panner.pan.setTargetAtTime(this.pan,this.ctx.currentTime,.039);
  }
  time(){
    const r=this.run;
    if(!r||r.origin===null)return this.position;
    const now=this.ctx?this.ctx.currentTime:performance.now()/1000;
    return Math.max(this.position,(now-r.origin)*r.rate);
  }
  stats(){
    const r=this.run, position=this.time();
    return {active:!!r,worker:!!r?.stream?.worker,generated:this.generated,
      position,buffered:r?Math.max(0,r.next/RATE-position):0,nodes:r?.nodes.size||0,
      bufferBytes:r?.bytes||0,underruns:this.underruns,context:this.ctx?.state||'silent'};
  }
  async play(T=0,rate=1){
    this.pause();
    const n=Math.round(Math.max(0,Number(T)||0)*RATE);
    this.position=n/RATE;
    const r={rate,next:n,nodes:new Set(),origin:null,bytes:0,stream:null,timer:0};
    this.run=r;
    try {
      if(!this.ctx){
        const Context=globalThis.AudioContext||globalThis.webkitAudioContext;
        if(Context){
          try{this.ctx=new Context({sampleRate:RATE,latencyHint:'interactive'})}
          catch{this.ctx=new Context()}
          this.master=this.ctx.createGain();this.master.gain.value=this.volume;
          this.master.connect(this.ctx.destination);
        }
      }
      const ctx=this.ctx;
      if(!ctx){r.origin=performance.now()/1000-this.position/rate;return true}
      // Call resume synchronously in the original Play gesture.
      const resume=ctx.state==='running'?null:ctx.resume();
      this.route(r);
      if(n>=this.cut){
        await resume;
        if(this.run!==r)return false;
        r.origin=ctx.currentTime-this.position/rate;
        return true;
      }
      r.stream=this.audioStream?.()??channel(this.mode,false);
      const lead=this.startupFrames?.(n,rate)??BLOCK;
      const [first]=await Promise.all([r.stream.read(n,Math.min(lead,this.cut-n)),resume]);
      if(this.run!==r)return false;
      const start=ctx.currentTime+.035;
      r.origin=start-this.position/rate;
      if(n>0||this.mode.offset){r.gate.gain.setValueAtTime(0,start);r.gate.gain.linearRampToValueAtTime(1,start+.005)}
      this.schedule(r,first);
      this.pump(r);
      return true;
    }catch(e){
      if(this.run!==r)return false;
      this.pause();throw e;
    }
  }
  route(r){
    const ctx=this.ctx;
    r.gate=ctx.createGain();r.gate.connect(this.master);
    if((this.mode.lab||this.mode.metric==='kerr')&&this.mode.view==='astronaut'){
      const split=r.split=ctx.createChannelSplitter(4);
      const voice=ctx.createChannelMerger(2),body=ctx.createChannelMerger(2);
      for(let i=0;i<2;i++){
        split.connect(voice,i,i);split.connect(body,2+i,i);
      }
      voice.connect(r.gate);
      if(ctx.createStereoPanner){
        r.panner=ctx.createStereoPanner();
        r.panner.pan.value=this.pan??0;
        body.connect(r.panner);r.panner.connect(r.gate);
      }else body.connect(r.gate);
    }
  }
  schedule(r,channels){
    const ctx=this.ctx, len=channels[0].length;
    const t=r.origin+r.next/(RATE*r.rate);
    r.next+=len;this.generated++;
    const now=ctx.currentTime;
    if(now>t)this.underruns++;
    if(now>=t+len/(RATE*r.rate))return;
    const buf=ctx.createBuffer(channels.length,len,RATE);
    for(let i=0;i<channels.length;i++)buf.copyToChannel(channels[i],i);
    const node=ctx.createBufferSource();
    node.playbackRate.value=r.rate;
    node.buffer=buf;node.connect(r.split??r.gate);
    r.nodes.add(node);r.bytes+=len*4*channels.length;
    node.onended=()=>{
      node.disconnect();node.onended=null;
      r.nodes.delete(node);r.bytes-=len*4*channels.length;
      if(!r.nodes.size && this.run!==r)r.gate.disconnect();
    };
    node.start(Math.max(t,now),Math.max(0,now-t)*r.rate);
  }
  async pump(r){
    try{
      // Limit both the audio-clock lead and the amount of PCM in memory.
      const lead=Math.min(6,6/r.rate);
      while(this.run===r && r.next<this.cut){
        const ahead=(r.next/RATE-this.time())/r.rate;
        if(ahead>=lead){
          r.timer=setTimeout(()=>this.pump(r),Math.min(300,lead*250));
          return;
        }
        // A deeply throttled background tab can wake up minutes after its
        // queue ran out. Keep the original AudioContext origin and seek once
        // instead of rendering the entire missed interval of muted audio.
        if(ahead<-.05){
          this.underruns++;
          r.next=Math.min(this.cut,Math.ceil((this.time()+.12*r.rate)*RATE));
          if(r.next===this.cut)break;
          const resume=r.origin+r.next/(RATE*r.rate);
          r.gate.gain.setValueAtTime(0,resume);
          r.gate.gain.linearRampToValueAtTime(1,resume+.005);
        }
        const channels=await r.stream.read(r.next,Math.min(BLOCK,this.cut-r.next));
        if(this.run!==r)return;
        this.schedule(r,channels);
      }
      r.stream?.dispose();
    }catch(e){
      if(this.run===r){r.stream?.dispose();console.error('Proper-time audio stopped',e)}
    }
  }
  pause(){
    const r=this.run;
    if(!r)return;
    this.position=this.time();this.run=null;
    clearTimeout(r.timer);r.stream?.dispose();
    if(!r.gate)return;
    if(!r.nodes.size){r.gate.disconnect();return}
    const now=this.ctx.currentTime;
    r.gate.gain.cancelScheduledValues(now);
    r.gate.gain.setTargetAtTime(0,now,.00078);
    for(const node of r.nodes)node.stop(now+.006);
  }
  dispose(){
    this.pause();
    const ctx=this.ctx;
    this.ctx=this.master=null;
    if(ctx)setTimeout(()=>{if(ctx.state!=='closed')ctx.close().catch(()=>{})},14);
  }
}
