// One clock for the glove rig, respiration, pressure valve, pulse and
// structure-borne sound. This closure is also copied into the audio worker.
// tau is in proper seconds measured from the outer horizon.
export function kerrEvents(tau) {
  const {sin,exp,min,max,imul,floor}=Math;
  const clip=x=>min(1,max(0,x));
  function ramp(a,b,t=tau) { const x=clip((t-a)/(b-a)); return x*x*(3-2*x); }
  const bell=x=>exp(-x*x);
  const hash=n=>{
    let z=imul(n^(n>>>16),0x7feb352d);
    z=imul(z^(z>>>15),0x846ca68b);
    return ((z^(z>>>16))>>>0)/4294967296;
  };
  // The breath begun 1.19 s before H is still drawing in on contact.
  // In the long rests vary both period and depth, without a playback cursor.
  const last=[-64.2,-59.67,-55.13,-49.5,-43.8,-39.11,-35.44,-30.7,
    -26.65,-22.31,-18.83,-14.7,-9.2,-5.49,-1.19,3.59,7.68,11.15,15.46,19.2];
  const onset=i=>i>=0?last[i]:last[0]+i*5.1+1.88*sin(i*.191)+
    1.21*sin(i*.46)+1.28*(hash(i)-.5)+.93*(hash(i+77)-.5);
  let cycle=min(0,floor((tau-last[0])/5.1));
  while(tau<onset(cycle))cycle--;
  while(cycle<last.length-2&&tau>=onset(cycle+1))cycle++;
  const start=onset(cycle), age=tau-start, len=onset(cycle+1)-start;
  const panic=clip(.083+.046*sin(.027*tau)+.018*sin(.0413*tau+1)+
    .091*ramp(-1850,-833)+.082*ramp(-740,-330)+.18*ramp(-320,-100)+
    .138*ramp(-86,-38)-.082*ramp(-20,-7)+.11*ramp(4,16));
  const crossing=start===-1.19;
  const up=crossing?2.33:len*(.31+.112*hash(cycle-140));
  const down=crossing?2.53:up+len*(.038+.085*hash(cycle+350));
  const stop=len*(.881+.092*hash(cycle-70));
  const volume=crossing?.97:.63+.29*hash(cycle+385);
  const inhale=volume*ramp(0,.211*up,age)*(1-ramp(.505*up,up,age));
  const exhale=volume*ramp(down,down+.19*(stop-down),age)*(1-ramp(down+.42*(stop-down),stop,age));
  const breath=volume*ramp(0,up,age)*(1-ramp(down,stop,age));
  const gasp=crossing?0:panic*.36*max(0,2*hash(cycle+200)-1)*inhale;
  const wave=(a,b)=>tau<a?0:tau>b?tau-.5*(a+b):(tau-a)**2/(2*(b-a));
  const phase=1.061*tau+.159*wave(-1440,-470)+.23*wave(-370,-132)+
    .131*wave(-85,-25)-.081*wave(-19,5)+.18*sin(.236*tau)+.071*sin(.477*tau)+.046*breath+.814;
  const beatPhase=phase-floor(phase);
  const beat=clip(bell((beatPhase-.158)/.068)+.52*bell((beatPhase-.483)/.075));
  const beatAge=beatPhase/(1.061+.159*clip((tau+1440)/970)+.23*clip((tau+370)/238)+
    .131*clip((tau+85)/60)-.081*clip((tau+19)/24));

  // One inspection early in the short cut. The real press happens later.
  const inspect=ramp(-681,-677)*ramp(-670,-674);
  const present=ramp(-7.8,-2.82)*ramp(5.42,2.19);
  const ready=ramp(-4.59,-.91)*ramp(4.2,1.96);
  const curl=ramp(-.7,.4)*ramp(1.9,1.03);
  const contact=ramp(.4,.523)*ramp(1.03,.82);
  let rub=0,side=0;
  function fold(t,sign,g,w) {
    const s=(tau-t)/w;
    if(Math.abs(s)>5)return;
    const v=g*(.77*bell(s)+.23*bell((s-1.37)/.45));
    rub+=v;side+=v*sign;
  }
  fold(-679.1,-1,.48,.49);fold(-675.8,-1,.27,.2);fold(-672.05,-1,.49,.43);
  fold(-5.91,-1,.39,.41);fold(-4.73,-1,.25,.22);fold(-3.14,1,.38,.42);
  fold(-2.23,1,.2,.47);fold(-.36,1,.18,.2);fold(1.52,1,.15,.18);
  fold(2.94,1,.41,.39);fold(3.46,-1,.32,.32);fold(4.56,-1,.19,.38);
  side/=rub+.0001;
  return {kerr:true,panic,breath,inhale,exhale,beat,gasp,contact,curl,rub,side,
    inspect,present,ready,cycle,age,outAge:age-down,beatPhase,beatAge};
}
