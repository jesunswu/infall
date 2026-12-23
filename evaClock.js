// External clocks always use proper seconds. This table only indexes the
// authored stages of structural failure, never a photon or orbital position.
// columns: rail-relative damage parameter, proper seconds after ignition
const sequence=[[-14,0],[-12,.20],[-10,.52],[-9,.70],[-7,1.48],
 [-4.3,2.46],[-2.1,4],[-.45,4.75],[0,5.2]];
export const releaseLag=sequence.at(-1)[1];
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
