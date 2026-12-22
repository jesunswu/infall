import {vitals} from './vitals.js';
const {sin,cos}=Math;
const deg=Math.PI/180;
function ramp(k) {
  const x=Math.max(0,Math.min(1,k));return x*x*x*(x*(x*6-15)+10);
}
// The eyes lead a head turn. The shell and the torso lag by different
// amounts. Absolute times allow a reverse scrub without hidden state.
const checks=[
  // time, rise, fixation, return, yaw, pitch, roll
  [2.82,1.47,.29,2.54,1.02,-.88,.63],
  [10.8,1.43,.72,1.9,-1.35,.7,.8],
  [16.78,.79,.63,1.31,2.78,.93,-.34],
  [21.41,1.2,.46,1.35,-3.14,-2.8,.79],
  [23.37,.47,.55,1.17,-4.75,-4.6,2.51],
  [25.68,.66,.26,.85,.91,.87,-.73],
  [28.09,.69,.41,1.28,3.62,1.27,-1.62],
  [32.25,.84,.22,.88,-3.56,-.5,.26],
  [36.57,.52,.24,1.73,5.69,-2.57,-2.41],
  [38.78,.46,.38,.82,-3.9,2.08,2.92],
  [40.16,.6,.2,.92,3.77,-2.11,-1.2],
  [43.21,.72,.53,.89,-3.28,-3.61,1.02],
  [45.35,.63,.31,.72,5.55,2.92,-2.47],
  [46.28,.44,.31,1.05,-5.96,3.52,2.41],
  [47.68,.55,.32,.98,4.13,-2.65,-3.22],
  [49.53,.68,.45,1.68,-3.82,-1.83,.76],
  [52.77,.73,.32,1.06,3.7,1.32,-1.27],
  [55.68,.52,1.84,.92,-1.37,2.36,-1.6],
  [59.03,.7,.31,1.53,-6.2,-4.45,3.17],
  [64.26,.56,.34,1.23,4.61,1.57,-1.34],
  [65.66,.54,.58,.89,-3.61,-1.8,.94],
  [68.14,.43,.36,1.05,-5.37,3.06,2.22],
  [70.37,.57,.25,1.07,2.19,2.96,-2.51],
  [72.71,.57,.33,1.25,-2.94,-1.27,2.19]
];
export function observe(t){
  const v=vitals(t),p=v.panic;
  let yaw=0,pitch=0,bank=0,dx=0,dy=0;
  for(const [start,rise,hold,fall,a,b,c] of checks) {
    if(t<start-.35||t>start+rise+hold+fall+.55)continue;
    const f=x=>ramp((x-start)/rise)-ramp((x-start-rise-hold)/fall);
    const main=f(t), delayed=f(t-.19);
    yaw+=a*main;pitch+=b*main;bank+=c*f(t-.078);
    dx+=a*(.50*main+.50*(main-delayed));
    dy+=b*(.53*main+.47*(main-delayed));
  }
  const strain=1.-ramp((t-55.77)/.26)+ramp((t-58.32)/.81);
  const sway=v.breath-.40;
  pitch+=(.17+.39*p)*sway+.081*p*v.beat+.18*v.gasp;
  yaw+=.17*sin(.88*t)+(.24*sway+.18*cos(3.85*t))*p*strain;
  bank+=(.10+p*.36)*sin(1.96+t*1.92)*strain+.20*sway;
  const fog=Math.min(1,.27*vitals(t-.09).exhale+.37*vitals(t-.28).exhale+.22*vitals(t-.53).exhale+.14*vitals(t-.83).exhale);
  return {...v,yaw:yaw*deg,pitch:pitch*deg,bank:bank*deg,dx:deg*(dx+sway*.43),dy:deg*(dy+sway*.9),
    fog:fog*(.21+.79*p),strain};
}
