// Measured display intervals drive the interactive Kerr preset. Hysteresis
// and a longer settle window after a failed increase avoid oscillation.
// The film clock and ray solver are independent of this controller.
// Preserve the independently rasterized suit, tools and pressure hull.
// A rolling time estimate includes the browser compositor. Change the ray
// grid in discrete steps to keep framebuffer reallocations infrequent.
export function skyBudget(){
  const grid=[.5,.5625,.625,.6875,.75,.8125,.875,.9375,1];
  let i=7,start=0,n=0,fast=0;
  function resume(){start=n=fast=0}
  return {resume,reset(){i=7;resume()},get scale(){return grid[i]},
    add(now){
      if(!start){start=now;return}
      const dt=now-start;
      ++n;
      if(dt<640||n<5)return;
      const ms=dt/n;start=now;n=0;
      if(ms>36.5){
        fast=0;i=Math.max(0,i-(ms>51?3:ms>41?2:1));
      }else if(ms<27){
        if(++fast>=2){i=Math.min(grid.length-1,i+1);fast=0}
      }else fast=0;
    }};
}
export function adaptiveBudget(){
  let times=[],next=0,up=-Infinity,stable=0,level=2,scale=2/3;
  function resume(){times.length=0;stable=0;next=0;up=-Infinity;}
  function reset(){resume();level=2;scale=2/3;}
  function add(now,fps){
    times.push(now);
    while(times.length>4&&times[1]<now-1100)times.shift();
    const elapsed=now-times[0];
    if(elapsed<490||times.length<4||now<next)return;
    const ratio=elapsed*fps/(1000*(times.length-1));
    if(ratio>1.13){
      if(level>0)level--;
      // Keep at least 720 × 405 at 16:9 on a full-HD display. If a
      // competing workload dominates, shrinking further loses detail
      // without a useful gain. The panel reports achieved frame rate.
      else scale=Math.max(.375,scale*Math.max(.52,Math.min(.91,Math.sqrt(.93/ratio))));
      stable=0;
      next=now+(now-up<2100?1750:500);
      times=[now];
    }else if(ratio<1.04){
      if(++stable>=3){
        if(scale<1)scale=Math.min(1,scale*1.13);
        else if(level<2)level++;
        else return;
        up=now;times=[now];stable=0;
      }
      next=now+780;
    }else{stable=0;next=now+550;}
  }
  return {add,reset,resume,get scale(){return scale;},get level(){return level;}};
}
