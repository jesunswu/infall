// Shared by the visor, gloves and PCM worker. Use the actual path horizon,
// never the nominal director's impact time. Blend the last inspiration in
// over 24 seconds, with no discontinuity or trigger at the horizon itself.
export function evaVitals(t,tau,sep,blast=false) {
  const {sin,cos,exp,floor,max,min}=Math;
  const sat=x=>min(1,max(0,x));
  const s=(a,b,x)=>{const u=sat((x-a)/(b-a));return u*u*(3-2*u)};
  const bell=x=>exp(-x*x);
  const near=t-sep;
  // V3 has no foreknowledge of when the player will touch the rail.
  const stress=(blast?s(-5.2,-3.64,near):s(-19,-9,near))*s(85,6,near);
  const panic=sat(.138+.042*sin(.048*t)+.23*s(42,100,t)+.44*stress-
    .19*s(153,265,t)+.31*s(-146,-14,tau));
  const wave=x=>x/4.93+.11*sin(x*.136+.31)+.047*sin(x*.317)
     +.79*s(blast?-5.2:-23,14,x-sep)+1.73*s(-5,62,x-sep);
  const H=t-tau;
  const endPhase=wave(H);
  const final=Math.round(endPhase-.243)+.243+tau/4.93;
  const phase=wave(t)+(final-wave(t))*s(-32,-8,tau);
  const cycle=floor(phase),age=4.93*(phase-cycle);
  const crossing=cycle===floor(final-tau/4.93)&&tau>-5;
  const hold=bell((near-2.5)/3);
  const up=crossing?2.45:1.72+.17*cos(4.118*cycle)+.12*sin(2.65*cycle);
  const down=up+.22+.075*cos(cycle*2.7)+.28*hold;
  const volume=crossing?.983:.789+.088*cos(cycle*3.893)+.032*sin(7.79*cycle);
  const stop=4.55+.127*sin(1.24*cycle);
  const inhale=volume*s(0,.23*up,age)*s(up,.55*up,age);
  const exhale=volume*s(down,down+.23*(stop-down),age)*s(stop,down+.34*(stop-down),age);
  const breath=volume*s(0,up,age)*s(stop,down,age);
  const gasp=inhale*(.41*stress+.29*bell((near-3)/2.1));
  const pulse=1.08*t+.117*sin(.36*t)+.087*sin(.723*t)+
    9.3*s(31,159,t)+21*s(blast?-5.2:-32,72,near)+.29*s(-90,12,tau)+.04*breath;
  const beatPhase=pulse-floor(pulse);
  const beat=sat(bell((beatPhase-.157)/.077)+.55*bell((beatPhase-.474)/.083));
  return {panic,breath,inhale,exhale,age,outAge:age-down,cycle,beat,beatPhase,
    beatAge:beatPhase/(1.08+.31*stress),gasp,rub:0,side:0,contact:0};
}
