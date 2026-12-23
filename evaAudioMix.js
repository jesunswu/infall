// Absolute sample addressing lets a seek, a movie export and live playback
// excite exactly the same filters. Keep this function closed over arguments
// only. It is also used as the body of the offline document's blob worker.
export function evaSound(config,phrases,vitals,suit){
  const {sin,exp,tanh,min,max,ceil,floor,abs}=Math;
  const fs=48000,N=24000,pre=5760,pi2=Math.PI*2;
  const {tH,tCut,sep,events}=config,cut=ceil(tCut*fs);
  const sat=v=>min(1,max(0,v));
  const ease=v=>{v=sat(v);return v*v*(3-2*v)};
  const air=t=>vitals(t,t-tH,sep,config.blast);
  function noise(x){
    x=Math.imul(x^(x>>>16),0x7feb352d);
    x=Math.imul(x^(x>>>15),0x846ca68b);
    return (x^(x>>>16))*8.06549e-10;
  }
  const pair=(n=N)=>[new Float32Array(n),new Float32Array(n)];
  const body=pair(pre+N),equipment=pair(pre+N),breath=pair(),sleeves=pair();
  const metal=pair(),local=pair(),radio=pair(),duck=new Float32Array(N);
  const decoded=new Map(),cues=[];
  function packet(name,local){
    if(decoded.has(name))return decoded.get(name);
    const raw=atob(phrases[name]),samples=new Float32Array(raw.length);
    // Handset pre-emphasis, microphone saturation and the cabin transceiver
    // pass band. Local speech retains more chest resonance and upper detail.
    let dc=0,eq=0,lp=0,lp2=0,agc=.027;
    for(let i=0;i<raw.length;i++){
      const v=(raw.charCodeAt(i)-128)/127;
      const x=Math.sign(v)*Math.expm1(abs(v)*Math.log(128))/127;
      dc+=(x-dc)*(local?.048:.124);
      const y=x-dc;
      eq+=(y-eq)*.443;
      const z=y+(y-eq)*(local?.377:.845);
      agc+=(z*z-agc)*(z*z>agc?.011:.00051);
      const pressed=tanh(z/(.119+.85*Math.sqrt(agc)));
      lp+=(pressed-lp)*(local?.933:.803);
      lp2+=(lp-lp2)*(local?.902:.794);
      samples[i]=lp2*.288;
    }
    decoded.set(name,samples);
    return samples;
  }
  const slip=events.find(e=>e.action==='slip')?.time??Infinity;
  const grab=events.find(e=>e.action==='grab')?.time??Infinity;
  for(const e of events){
    const {action,time}=e;
    // Panel and hull conduction stop at separation, including every tail.
    // Radio and the suit's machinery are entirely independent of this gate.
    const add=(kind,offset,len,gain,pitch,pan=0,external=false,extra={})=>{
      const at=time+offset;
      cues.push({kind,at,end:external?min(at+len,sep):at+len,len,gain,pitch,pan,external,...extra});
    };
    const latch=(at,pitch,gain=.092,pan=.33,len=.18)=>add('impact',at,len,gain,pitch,pan,true);
    const touch=(at,pitch,gain=.047,pan=-.39,len=.119)=>add('impact',at,len,gain,pitch,pan);
    const bend=(at,len,gain=.009,pan=.29)=>add('rub',at,len,gain,382,pan);
    const slide=(at,len,pitch,gain=.027,pan=.21)=>add('strain',at,len,gain,pitch,pan,true);
    switch(action){
      case 'call':case 'voice':{
        const line=e.line??'call',own=line==='copy'||line==='call';
        const g=e.g??1;
        if(!(g>0&&Number.isFinite(g)))break;
        const data=packet(line,own);
        const hop=.25*g;
        add('radio',own?.091:0,(data.length/12000+.229)/g,own?.977:1.21,g,0,false,{data,hop,own});
        if(own)touch(.043,461,.031,.39);
        break;
      }
      case 'hook':
        bend(.012,.435);latch(.44,448,.067);slide(.45,.55,226,.022);
        latch(.992,221,.143);latch(1.025,578,.092);bend(1.083,.39,.006);break;
      case 'check':
        bend(.017,.311);latch(.273,387,.061);latch(.529,266,.128);
        latch(.787,696,.067);latch(.914,278,.062);break;
      case 'flash':
        bend(.018,.374,.008,-.06);
        touch(.4,293,.095);touch(.416,771,.043);touch(.556,448,.043);break;
      case 'vent':
        latch(.4,155,.081);latch(.902,488,.125);
        slide(.912,2.41,187,.031,-.22);slide(1.44,3.646,61,.034,-.26);latch(5.09,121,.11,-.34,.3);break;
      case 'rail':case 'return':case 'grab':{
        const at=action==='grab'?.24:.404;
        bend(.033,at,.018);latch(at,213,.089);latch(at+.063,145,.11,-.38);
        if(action!=='grab'){
          slide(.64,1.01,89,.016,-.34);bend(2.09,.91,.011,-.35);
          latch(2.69,204,.046,-.25);bend(3,.42,.012);
        }
        break;
      }
      case 'boot':
        latch(.688,89,.117,-.42,.36);latch(.89,168,.146,.35,.29);latch(1.147,312,.085);break;
      case 'open':
        bend(.06,.39);latch(.483,317,.086);slide(.536,1.338,121,.021);latch(1.859,172,.128);break;
      case 'inspect':
        bend(.099,.536,.008);latch(.689,302,.064);bend(1.619,.596,.009);break;
      case 'pull':case 'insert':
        bend(.021,.603,.013);latch(.681,280,.117);slide(.767,1.05,193,.034);
        latch(.915,475,.081);latch(1.786,197,action==='insert'?.159:.068);break;
      case 'align':
        bend(.05,1.389,.011);latch(1.682,257,.106);latch(1.799,558,.065);break;
      case 'lock':
        latch(.471,341,.077);slide(.58,1.26,262,.023);
        for(const at of [.748,.914,1.053,1.183,1.305,1.445,1.632,1.866])latch(at,437,.051);
        latch(1.88,214,.108);break;
      case 'power':
        bend(.062,.66);latch(.837,236,.063);latch(1.215,287,.14);latch(1.352,124,.119,-.3,.25);break;
      case 'detonation':
        latch(-1.08,392,.073,.54);latch(-.934,483,.061,.54);
        slide(-.73,.77,143,.066,.48);
        add('blast',0,.98,.362,51,.36,true);latch(.022,112,.19,.4,.42);
        slide(.038,.53,276,.092,.29);bend(.118,.641,.038,-.39);break;
      case 'rupture':
        slide(-.84,.81,231,.057,.15);latch(-.29,412,.093,.14);
        add('blast',0,.54,.29,69,-.14,true);latch(.036,214,.212,.18,.15);
        touch(.055,73,.173,-.13,.28);bend(.056,.55,.066,-.22);break;
      case 'rumble':add('thrust',0,14,.114,38.4,-.09,true);break;
      case 'bolts':
        for(const [i,at] of [0,.216,.547,1.07,1.327].entries())
          latch(at,88+41*i,.228-.014*i,-.47+i*.12,.415);break;
      case 'pipe':latch(0,326,.163);slide(.024,1.41,581,.055,.49);break;
      case 'wing':
        slide(0,1.344,83,.101,-.44);latch(.197,113,.19,-.24,.58);latch(.902,69,.237,-.33,.65);break;
      case 'slip':
        latch(0,147,.213,-.32,.379);latch(.186,183,.159,.25);
        bend(.244,1.34,.037,-.25);break;
      case 'shear':
        slide(-1.95,1.98,189,.088,.12);latch(-.43,97,.219,.12,.31);latch(-.12,183,.206,.28);break;
      case 'stabilize':
        touch(.078,384);add('jet',.094,.336,.024,162,.46);
        add('jet',.677,.23,.017,117,-.46);break;
      case 'burn':
        touch(.069,371,.063,.43);add('jet',.083,.418,.041,137,(e.dir?.[0]??0)*.47);
        touch(.501,211,.057,.24);break;
      case 'lamp':touch(.097,386,.044,.26);touch(.137,768,.027,.21);break;
      case 'error':touch(.049,623,.051);touch(.153,430,.039);break;
    }
  }
  const slots=new Map();
  for(const c of cues){
    for(let i=floor(c.at*fs/N);i<=floor(c.end*fs/N);i++){
      if(!slots.has(i))slots.set(i,[]);
      slots.get(i).push(c);
    }
  }
  function renderCue(c,base){
    const {kind,at,end,len,gain,pitch,pan,external}=c;
    const first=max(0,ceil(at*fs)-base),last=min(N,ceil(end*fs)-base);
    const [left,right]=external?metal:kind==='radio'?radio:local;
    let hp=0,lo=0,sub=0;
    for(let i=max(first-1536,ceil(at*fs)-base);i<last;i++){
      const n=base+i,t=n/fs,x=t-at;
      const z=noise(n+Math.round(at*158321));
      hp+=.46*(z-hp);lo+=.087*(hp-lo);sub+=.015*(lo-sub);
      if(i<first)continue;
      const a=x*pi2,f=pitch*a;
      let sample=0;
      if(kind==='radio'){
        const u=x*pitch,y=(u-.081)*12000,j=floor(y),h=y-j;
        const words=(c.data[j]??0)*(1-h)+(c.data[j+1]??0)*h;
        const tail=y/12000-c.data.length/12000;
        const envelope=ease(u/.014)*ease((.133-tail)/.074);
        const click=exp(-u*81)+exp(-abs(tail-.043)*87);
        const strength=c.own?.41:1;
        const staticLevel=(.006+.027*click+.004*exp(-u*14))*strength;
        const signal=words*(1-.047*strength*sin(59*u)*sin(19*u));
        sample=(signal+staticLevel*(hp-lo)+.039*click*sin(f*803))*envelope;
        duck[i]=max(duck[i],envelope*(c.own?.82:.48));
      }else if(kind==='blast'){
        // A near-field pressure transient conducted through the hull.
        const phase=f+6.6*(1-exp(-x*95));
        sample=ease(x/.0017)*ease((len-x)/.08)*(
          exp(-x*5.6)*(.77*sin(phase)+.37*sin(1.48*phase)+2.28*sub)+
          exp(-x*28)*(.49*hp+2.36*lo)+exp(-x*4.6)*.23*(lo-sub));
      }else if(kind==='impact'){
        const k=x/len;
        const spring=.26*sin(2.31*f+.3)+.13*sin(4.384*f);
        const plate=.67*sin(f+.1)+.23*sin(.632*f+.48)+.21*sin(1.47*f);
        sample=ease(x/.0013)*ease((1-k)*7)*(exp(-k*5)*plate+
          exp(-k*9)*spring+exp(-k*29)*.47*(hp+lo));
      }else if(kind==='thrust'){
        // Direct handrail and boot transmission, then the tether only.
        // Re-grasping the rail restores the higher-frequency coupling.
        const coupling=1-.68*ease((t-slip)/.36)+.58*ease((t-grab-.15)/.119);
        const attack=ease(x/.74)*(.73+.27*ease((x-1.5)/2.23));
        const rotor=f+sin(4.693*x)+2.7*sin(1.12*x);
        sample=attack*(.52+.48*coupling)*(
          .454*sin(rotor)+.249*sin(2.13*rotor+.66)+.179*sin(.703*rotor+.2)+
          2.1*sub+coupling*(.143*sin(3.701*f+.27)+.76*lo));
      }else if(kind==='strain'){
        const k=x/len;
        const scrape=.66+.08*sin(37*x)+.15*sin(85*x+.3*sin(74*x))+.11*sin(57*x);
        const ring=sin(f+.79*sin(12*x))+.53*sin(1.74*f+1.3*sin(23*x));
        sample=ease(k*9)*ease((1-k)*9)*scrape*(.39*ring+1.94*(lo-sub)+.35*hp);
      }else if(kind==='jet'){
        sample=ease(x/.012)*ease((len-x)/.067)*(1.64*lo+.48*(hp-lo)+.22*sin(f+2.83*sin(13*x)));
      }else{
        const k=x/len;
        sample=ease(k*4)*ease((1-k)*2.74)*(.76+.24*sin(49*x+.74*sin(69*x)))*(2.13*lo+.57*hp);
      }
      // A 1.5 ms taper before loss of contact suppresses an electronic
      // click. At the separation sample even the resonating modes are gone.
      const scale=external?gain*ease((sep-t)/.0015):gain;
      left[i]+=sample*scale*(1-.63*pan);
      right[i]+=sample*scale*(1+.63*pan);
    }
  }
  let cached=-1;
  function tile(start){
    for(const v of [...body,...metal,...local,...radio,duck])v.fill(0);
    suit(start-pre,body[0],body[1],air,'eva',equipment);
    for(const c of slots.get(start/N)??[])renderCue(c,start);
    for(let i=0;i<N;i++){
      const n=i+start;
      const gate=.955*ease(n/192)*ease((cut-n)/192);
      for(let j=0;j<2;j++){
        const machine=equipment[j][i+pre];
        const throat=(body[j][i+pre]-machine)*(1-duck[i]);
        const voice=radio[j][i]+throat;
        const hardware=metal[j][i]+local[j][i]+machine;
        const mixed=voice+hardware;
        const level=gate/Math.sqrt(1+mixed*mixed);
        breath[j][i]=level*voice;
        sleeves[j][i]=level*hardware;
      }
    }
    cached=start;
  }
  return function render(start,count,asPCM=false){
    const dst=asPCM?new Uint8Array(count*4):[...pair(count),...pair(count)];
    const view=asPCM?new DataView(dst.buffer):null;
    let pos=0;
    while(pos<count&&start+pos<cut){
      const n=start+pos,first=n-n%N;
      if(cached!==first)tile(first);
      const k=n-first,len=min(count-pos,N-k,cut-n);
      if(view){
        for(let i=0;i<len;i++)for(let j=0;j<2;j++){
          const sample=breath[j][k+i]+sleeves[j][k+i];
          if(!Number.isFinite(sample))throw Error('Non-finite EVA signal at '+(n+i));
          view.setInt16(4*(pos+i)+j*2,Math.round(32767*sample),true);
        }
      }else{
        for(let j=0;j<2;j++){
          dst[j].set(breath[j].subarray(k,k+len),pos);
          dst[j+2].set(sleeves[j].subarray(k,k+len),pos);
        }
      }
      pos+=len;
    }
    return dst;
  };
}
