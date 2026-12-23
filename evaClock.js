// External clocks always use proper seconds. This table only indexes the
// authored stages of structural failure, never a photon or orbital position.
// columns: rail-relative damage parameter, proper seconds after ignition
const sequence=[[-14,0],[-12,.20],[-10,.52],[-9,.70],[-7,1.48],
 [-4.3,2.46],[-2.1,4],[-.45,4.75],[0,5.2]];
export const releaseLag=sequence.at(-1)[1];
// Opening the damaged cross-feed admits hot starter gas to a trapped
// return line. Use the reference release time to calibrate its fill time
// constant. The relief membrane yields at 82% of supply pressure.
const lineOpen=sequence[2][1], threshold=.82;
const fillTime=-(releaseLag-.18-lineOpen)/Math.log1p(-threshold);
export const reliefDelay=lineOpen-fillTime*Math.log1p(-threshold);
export function returnPressure(age){
  const charge=-Math.expm1(-Math.max(0,age-lineOpen)/fillTime);
  return Math.min(1,charge/threshold)*Math.exp(-Math.max(0,age-reliefDelay)/.13);
}
function convert(value,a,b){
 const first=sequence[0],last=sequence.at(-1);
 if(value<=first[a])return first[b]+value-first[a];
 if(value>=last[a])return last[b]+value-last[a];
 for(let k=1;k<sequence.length;k++){
  const l=sequence[k-1],r=sequence[k];
  if(value<=r[a])return l[b]+(value-l[a])*(r[b]-l[b])/(r[a]-l[a]);
 }
}
export const afterIgnition=d=>convert(d,0,1);
export function damageTime(t,sep,blast){
 const d=t-sep;
 return blast&&d<0?convert(d+releaseLag,1,0):d;
}
export const cueTime=(d,sep,blast)=>blast?sep-releaseLag+afterIgnition(d):sep+d;
