// Proper seconds relative to the horizon. This function is also serialized to
// the offline audio worker, so it deliberately has no imports or closure state.
export function events(tau) {
  const t = tau + 824.8729800451; // Director's time on the shared 10 Rs section.
  const sin = Math.sin;
  const unit = a => Math.max(0,Math.min(1,a));
  const rise = (a,b,x=tau) => {const u=unit((x-a)/(b-a));return u*u*(3-2*u)};
  const bell = x => Math.exp(-x*x);
  const dice = n => {
    let z = Math.imul(n ^ (n>>>16),0x7feb352d);
    z = Math.imul(z ^ (z>>>15),0x846ca68b);
    return ((z ^ (z>>>16))>>>0)/4294967296;
  };
  const panic = unit(.09+.025*sin(.0163*t)+.028*sin(.038*t+1.5)
    +.09*rise(-3570,-2800)+.11*rise(-720,-402)-.044*rise(-397,-332)
    +.22*rise(-306,-171)+.22*rise(-166,-85)-.2*rise(-65,-44)
    +.32*rise(-29,-11)-.23*rise(-9,3)+.49*rise(7,20));

  // Each breath has its own volume, opening, delay and rest. The initial
  // estimate need only be within a few cycles of the full-precision onset.
  const phrases = [-195.42,-191.1,-186.22,-181.8,-177.68,-174.49,-170.31,
    -166.48,-162.07,-158.39,-154.97,-151.46,-147.53,-143.89,-139.07,
    -135.35,-131.28,-127.61,-124.12,-119.73,-115.9,-112.87,-109.14,
    -105.53,-101.72,-98.54,-95.66,-92.14,-89.26,-85.7,-80.9,-77.72,
    -74.27,-70.7,-67.55,-62.36,-58.71,-54.19,-49.68,-43.5,-37.93,
    -31.64,-25.5,-21.46,-18.68,-15.09,-9.82,-7.21,-4.18,-1.16,
    3.31,6.64,9.76,12.47,15.23,17.59,19.76,22.04];
  const onset = n => n>=0 ? phrases[n] :
    phrases[0]+5.35*n+3.48*sin(.146*n)+1.17*sin(.379*n)+1.01*(dice(n)-.5)
      -Math.max(0,dice(n+7111)-.96)*25;
  let cycle = Math.min(0,Math.floor((tau-phrases[0])/5.35));
  while (tau<onset(cycle)) cycle--;
  while (cycle<phrases.length-2 && tau>=onset(cycle+1)) cycle++;
  const start = onset(cycle), len = onset(cycle+1)-start;
  const age = tau-start, hold = start===-15.09, crossing = start===-1.16;
  const shock = start===-15.09?.74:start===-9.82?.67:start===19.76?.89:
      .43*Math.max(0,2*dice(172+cycle)-1)*panic;
  const up = hold?1.29:crossing?2.11:start===19.76?1.20:len*(.32+.117*dice(427+cycle)-.079*shock);
  const down = hold?3.49:up+len*(.033+.087*dice(cycle-115));
  const stop = len*(.849+.126*dice(cycle+9433));
  const vol = unit(.68+.29*dice(cycle+38)+.11*shock);
  const breath = vol*rise(0,up,age)*(1-rise(down,stop,age));
  const inhale = vol*rise(0,.248*up,age)*(1-rise(.51*up,up,age));
  const exhale = vol*rise(down,down+.22*(stop-down),age)*(1-rise(down+.38*(stop-down),stop,age));
  const gasp = shock*inhale;

  // Integrate a slowly changing heart rate analytically. The two peaks per
  // cycle also drive the transmitted sound and the camera micro-motion.
  const ramp = (a,b) => tau<=a?0:tau>=b?tau-.5*(a+b):(tau-a)**2/(2*(b-a));
  const h = 1.037*tau+.13*ramp(-1920,-805)+.11*ramp(-591,-334)
    +.37*ramp(-302,-131)-.23*ramp(-67,-38)+.41*ramp(-33,-7)
    -.24*ramp(-8,4)+.48*ramp(8,19)+.29*sin(.128*tau)+.089*sin(.481*tau)
    +.022*sin(2.43*tau+.27*sin(1.91*tau))+.045*breath+.38;
  const beatPhase = h-Math.floor(h);
  const beat = unit(bell((beatPhase-.157)/.067)+.56*bell((beatPhase-.474)/.081));
  const beatAge = beatPhase/(1.037+.13*unit((tau+1920)/1115)+.11*unit((tau+591)/257)
    +.37*unit((tau+302)/171)-.23*unit((tau+67)/29)+.41*unit((tau+33)/26)
    -.24*unit((tau+8)/12)+.48*unit((tau-8)/11));

  const curl = rise(-.693,.407)*(1-rise(1.87,3.1));
  const contact = rise(.407,.56)*(1-rise(1.22,1.87));
  const strain = rise(19.49,20.359);
  let rub = 0, side = 0;
  function seam(at, dir, strength, width=.27) {
    const d=(t-at)/width;
    if (Math.abs(d)>5) return;
    const g = strength*(.78*bell(d)+.22*bell((d-1.18)/.54));
    rub+=g; side+=g*dir;
  }
  // Wrist seals and folds follow the hand choreography. L is negative.
  if (t<0) {
    for (const [at,dir] of [[-4138.6,-1],[-3310.4,1],[-2957.8,-1],
                             [-1989.4,1],[-1154.1,-1],[-425.3,1]]) {
      if (t<at-1 || t>at+20) continue;
      seam(at+1.64,dir,.54,.39); seam(at+6.9+sin(at),dir,.28,.17);
      seam(at+11.3+.7*sin(at*1.343),dir,.31,.35);
    }
  } else if (t<794) {
    seam(113.3,-1,.52,.43); seam(118.21,-1,.30,.2); seam(125.41,-1,.57,.37);
    seam(373.15,1,.29,.23); seam(379.12,1,.38,.45);
    seam(570.81,1,.41,.51); seam(577.66,1,.26,.24); seam(582.64,1,.51,.42);
    seam(618.54,-1,.55,.48); seam(623.79,-1,.38,.22); seam(638.61,-1,.52,.37);
  } else {
    seam(816.24,-1,.46,.46); seam(818.83,-1,.36,.26);
    seam(824.49,-1,.18,.15); seam(827.33,-1,.23,.21);
    seam(831.6,1,.57,.45); seam(837.06,1,.41,.27);
    seam(843.48,1,.28,.32); seam(844.83,-1,.42,.19);
  }
  side = side/(rub+.0001);
  return {panic,breath,inhale,exhale,beat,gasp,strain,contact,curl,rub,side,
          cycle,age,outAge:age-down,beatPhase,beatAge,held:hold&&age>=up&&age<down};
}
