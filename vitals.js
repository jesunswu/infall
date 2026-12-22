// This function is also serialized into the sound worker. No closure state.
export function vitals(t){
  const s=(a,b,x=t)=>{const f=Math.min(1,Math.max(0,(x-a)/(b-a)));return f*f*(3-2*f)};
  const pulse=(x,centre,width)=>Math.exp(-(((x-centre)/width)**2));
  const panic=Math.min(1,.04+.18*s(8,22)+.22*s(21,30)+.34*s(31,41)+.22*s(42,48)
    -.28*s(53,57)+.26*s(60,66)+.035*Math.sin(t*.86)*s(12,23));
  // Phrases, including a short broken inhalation and the involuntary
  // breath-hold as the luminous foreground falls away.
  const times=[-.45,4.75,9.63,14.28,18.2,21.45,23.64,26.4,28.06,30.6,32.75,
    34.61,36.53,37.87,39.06,40.75,42.08,43.93,45.54,46.37,47.78,48.94,
    50.12,51.59,52.81,54.4,55.72,59.08,60.55,62.86,64.39,65.69,66.82,
    68.26,69.1,70.52,71.7,72.89,74.03,75.31,76.36,77.5,80.6];
  let cycle=0;
  while(cycle<times.length-2 && t>=times[cycle+1])cycle++;
  const x=Math.max(0,t-times[cycle]), length=times[cycle+1]-times[cycle];
  const hold=cycle===26;
  const shock=({6:.47,8:.32,13:.51,14:.76,18:.47,19:.95,22:.57,26:1,27:.74,30:.52,33:.97,34:.8,37:.46,39:.79,40:1})[cycle]||0;
  const up=hold?.39:length*(.384+.04*Math.sin(cycle*4.6)-.12*shock);
  const down=hold?2.50:up+length*(.068+.059*shock);
  const end=length*(.93+.045*Math.sin(3.1+cycle*2.1));
  const amp=hold?.92:Math.min(1,.81+.14*Math.cos(cycle*1.64+1.)+.18*shock);
  const breath=amp*s(0,up,x)*(1-s(down,end,x));
  const inhale=amp*s(0,up*.24,x)*(1-s(up*.56,up,x));
  const exhale=amp*s(down,down+.2*(end-down),x)*(1-s(down+.44*(end-down),end,x));
  // Analytically integrated rate ramps, with a short compensatory pause.
  const ramp=(a,b)=>t<=a?0:t>=b?t-(a+b)/2:(t-a)*(t-a)/(2*(b-a));
  const h=t*1.09+.34*ramp(10,22)+.56*ramp(22,37)+.67*ramp(36,49)-.42*ramp(54,58)
     +.57*ramp(60,70)+.049*Math.sin(t*1.72)+.014*Math.sin(t*5.1)+.3-.42*s(56.4,57.09);
  const beatPhase=h-Math.floor(h);
  const beat=pulse(beatPhase,.16,.054)+.58*pulse(beatPhase,.48,.074);
  const rate=(a,b)=>Math.max(0,Math.min(1,(t-a)/(b-a)));
  const beatAge=beatPhase/(1.09+.34*rate(10,22)+.56*rate(22,37)+.67*rate(36,49)-.42*rate(54,58)+.57*rate(60,70));
  return {panic,breath,inhale,exhale,beat,beatPhase,cycle,gasp:shock*inhale,age:x,outAge:x-down,beatAge};
}
