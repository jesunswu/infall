import {directorSep,directorIgnition} from './evaGame.js';
import {labMode,flight} from './modes.js';
import {presetOrbit,zamo,fromOmega,storyCheck,labNames,arcChapters} from './labOrbit.js';
import {createMap} from './labMap.js';
import {panel} from './labPanel.js';
const $=id=>document.getElementById('lab'+id), text=(id,s)=>$(id).textContent=s;
const d=Math.PI/180,fmt=(x,n=6)=>Number.isFinite(x)?String(+x.toFixed(n)):'—';
const wrap=t=>Math.atan2(Math.sin(t),Math.cos(t)),fix=(a,b,x)=>Math.min(b,Math.max(a,x));
const names=['Radial','Original','Half turn','Full turn','High inclination','Critical','Flyby'];
const titles={start:'Departure',horizon:'Outer horizon',equator:'Equator',ergo:'Static limit',inside:'Inside',cut:'Last light',turn:'Periapsis',return:'Outbound',end:'End'};
const storeKey='infall.lab.v1';
const press=(id,b)=>$(id).setAttribute('aria-pressed',String(b));
function button(into,name,fn){
 const b=document.createElement('button');b.textContent=name;b.onclick=fn;$(into).appendChild(b);return b;
}
export function installLab({render,launch,hide,save}){
 const dialog=$('Dialog');dialog.innerHTML=panel;
 let c=presetOrbit(),story=false,show=false,p,m,r,check,af,t=0,map,play=false,startAt=0,unit=1/d,yaw=0,pitch=0,drag;
 let saves=[];
 try{const data=JSON.parse(localStorage.getItem(storeKey)??'[]');if(Array.isArray(data))saves=data}catch{}
 const saved=()=>$('Saved').replaceChildren(new Option('Saved flights',''),...saves.map((f,j)=>new Option(f.name,String(j))));
 saved();
 const data=()=>({version:story?3:1,modeId:story?'custom-eva':'orbit-lab',orbit:p.config,view:story?'astronaut':$('Suit').value,guide:story?'flight':$('Guide').value,
   director:story,epoch:'ZAMO proper seconds',massSolar:4000000,name:$('Name').value.trim()||names[labNames.indexOf(c.preset)]||'Custom orbit',
   initial:zamo(c),events:p.events,previewTime:t,units:{i:'rad',w:'rad',phi:'rad',L:'GM/c',time:'s',omega:'rad/s'}});
 function fill(){
   for(const s of dialog.querySelectorAll('[type=range]'))s.style.setProperty('--value',100*(s.valueAsNumber-Number(s.min))/(Number(s.max)-Number(s.min))+'%');
 }
 const forget=()=>{play=false;text('Animate','▶')};
 function warn(s){
   text('Warn',s||'');$('Launch').disabled=$('Director').disabled=$('From').disabled=$('Download').disabled=$('Copy').disabled=$('Save').disabled=!!s;
   if(s)forget();
 }
 function preview(){
   cancelAnimationFrame(af);
   if(!dialog.open)return;
   af=requestAnimationFrame(now=>{
     if(!dialog.open||!p)return;
     if(play){
       t=(now-startAt)*p.tEnd/45000;
       if(t>=p.tEnd){t=p.tEnd-.01;forget()}
     }
     const limit=story&&!show?(check.sepTime??p.tEnd):p.tEnd;
     t=fix(0,Math.max(.00001,limit-.001),t);
     if(play&&t>=limit-.002)forget();
     $('Scrub').value=t;fill();
     $('From').hidden=story||t<=.01||p.tEnd-t<.1;
     const ev=p.sample(t);
     text('X','r  '+ev.x.toFixed(4)+' M');
     text('Time',t.toFixed(2)+' s   /   '+limit.toFixed(2)+' s');
     try{
       if(!map)map=createMap($('Map'));
       map.update(p,t,story&&!show?limit:null);
       render($('POV'),m,t,{yaw,pitch},r,play||!!drag);
     }catch(e){warn(e.message);console.error(e);return}
     if(play)preview();
   });
 }
 function fields(){
   const z=zamo(c);
   press('Kerr',!!c.spin);press('Sch',!c.spin);press('10',c.startRs===10);press('34',c.startRs===34);
   press('Story',story);press('Solo',!story);
   $('Reveal').hidden=$('Director').hidden=!story;
   $('ViewOptions').hidden=story;
   text('Launch',story?'Play custom flight':'Begin flight');
   text('Reveal',show?'Hide prediction':'Show prediction');
   text('Label',story?'Ship orbit · unpowered':'Live POV · 68°');
   text('MapKey','Drag to rotate  ·  5 M rings');
   for(const [i,b] of [...$('Presets').children].entries())b.setAttribute('aria-pressed',String(labNames[i]===c.preset));
   $('OmegaR').max=z.omegaMax*unit;
   const vals={Omega:z.omega*unit,Inc:c.i/d,W:c.w,L:c.L,Delta:c.L-z.Lcrit,Phi:c.phi};
   for(const [id,v] of Object.entries(vals)){
     if(document.activeElement!==$(id))$(id).value=id==='L'?String(v):fmt(v,14);
     if($(id+'R'))$(id+'R').value=['W','Phi'].includes(id)?wrap(v):v;
   }
   text('Unit',unit===1?'rad/s':'°/s');
   text('Bound','Critical Ω  '+fmt(z.omegaCrit*unit,10)+' '+$('Unit').textContent);
   const stats=[['θ₀',fmt(z.theta/d,4)+'°'],['α',fmt(z.alpha/d,4)+'°'],['Ωθ',fmt(z.omegaTheta*unit,10)],['Ωφ',z.pole?'polar axis':fmt(z.omegaPhi*unit,10)],['vᵣ / c',fmt(z.vr)],['vₜ / c',fmt(z.vt)],['v / c',fmt(z.v)],['vφ / c',fmt(z.vPhi)],['Lz',fmt(z.Lz,8)],['Q',fmt(z.Q,8)],['Critical ℓ',fmt(z.Lcrit,12)],['Critical r',fmt(z.xcrit,7)+' M']];
   $('Stats').replaceChildren(...stats.map(([label,value])=>{const x=document.createElement('div');x.textContent=label+'   '+value;return x}));
 }
 function refresh(reset=false){
   try{
     forget();fields();
     const old=p;
     const prev=reset?0:t/(old?.tEnd||1);
     p=flight(c);check=storyCheck(c);
     if(story&&check.ok)check.sepTime=check.openTime+directorSep;
     r={orbit:c,view:story?'original':$('Suit').value,guide:story?'flight':$('Guide').value};
     m=labMode(r);t=prev*p.tEnd;
     const hidden=story&&!show,limit=hidden?(check.sepTime??p.tEnd):p.tEnd;
     const list=p.events.filter(e=>e.time<=limit).map(e=>[titles[e.type]??e.type,e.time]);
     if(story&&check.ok)list.push(['Airlock',check.openTime],['Ignition · director',check.openTime+directorIgnition],['Breakaway · director',check.sepTime]);
     if(!hidden)list.push(...arcChapters(p));
     if(!hidden&&p.tH!=null&&c.i>1&&c.i<2.1){
       const u=p.atX(c.spin?3.42:4.08);
       if(u!=null)list.push(['Inner orbit',u]);
     }
     $('Events').replaceChildren(new Option('Jump to…',''),...list.sort((a,b)=>a[1]-b[1]).map(([n,s])=>new Option(n+' · '+fmt(s,1),s)));
     $('Scrub').max=limit;
     text('Result',hidden?'Unpowered approach':p.tH!=null?'Horizon   '+p.tH.toFixed(3)+' s':p.tTurn!=null?'Flyby   ·   rₘᵢₙ  '+fmt(p.minX,5)+' M':'Critical orbit · finite preview');
     text('Cycles',hidden?'Ship trajectory':fmt(p.cycles,3)+' turns');
     text('Checks',story?(check.ok?'Airlock at '+fmt(check.openTime,2)+' s · 122.48 s to repair. Clearance '+fmt(check.clearance,3)+' M. '+(check.fullRisk?'The unpowered return intersects luminous gas. ':'')+'Ignition starts on contact with the last rail.':'Preflight check failed.'):
       (p.risk?'Gas crossing · test particle · ':'ZAMO angular speed · ')+(p.tTurn!=null?'Outbound to '+c.startRs+' Rs':p.tH!=null?'Through the horizon':'Finite observation window')+' · '+p.tEnd.toFixed(3)+' s');
     warn(story&&!check.ok?check.reason:'');
     preview();
   }catch(e){warn(e.message)}
 }
 function change(id,v){
   try{
     if(!Number.isFinite(v))throw Error('Enter a finite value.');
     const old=zamo(c),next={...c,preset:'custom'};
     if(id==='Omega')next.L=fromOmega(c,v/unit);
     if(id==='L')next.L=v;
     if(id==='Delta')next.L=v+old.Lcrit;
     if(id==='Inc'){
       next.i=v*d;
       if($('Latitude').checked){
         const mu=Math.cos(old.theta),si=Math.sin(next.i);
         if(Math.abs(mu)>si+1e-12)throw Error('That inclination cannot reach the locked latitude.');
         next.w=Math.acos(fix(-1,1,si>1e-10?mu/si:0))*(Math.sin(c.w)<0?-1:1);
       }
     }
     if(id==='W')next.w=v;
     if(id==='Phi')next.phi=v;
     if(id==='spin'||id==='startRs')next[id]=v;
     if(['Inc','W','spin','startRs'].includes(id)){
       if($('Lock').value==='omega')next.L=fromOmega(next,old.omega);
       if($('Lock').value==='delta')next.L=c.L+(zamo(next).Lcrit-old.Lcrit);
     }
     const z=zamo(next);
     if(!z.valid)throw Error('No inward solution. Choose ℓ from 0 to '+fmt(z.Lmax,10)+'.');
     c=next;refresh();
   }catch(e){warn(e.message)}
 }
 function pick(id){c=presetOrbit(id,{spin:c.spin,startRs:c.startRs});yaw=pitch=0;refresh(true)}
 labNames.forEach((id,j)=>button('Presets',names[j],()=>pick(id)));
 for(const v of [0,45,80,90,100,135,180])button('Angles',v+'°',()=>change('Inc',v));
 button('Angles','Flip',()=>change('Inc',180-c.i/d));
 for(const [s,n] of [['−.001',-.001],['−10⁻⁵',-1e-5],['−10⁻⁷',-1e-7],['±0',0],['+10⁻⁷',1e-7],['+10⁻⁵',1e-5],['+.001',.001]])button('Fine',s,()=>change('Delta',n));
 for(const id of ['Omega','Inc','W','Phi','L','Delta']){
   if($(id+'R'))$(id+'R').oninput=e=>change(id,e.target.valueAsNumber);
   $(id).oninput=e=>change(id,e.target.valueAsNumber);
   $(id).onblur=()=>{if(!$('Warn').textContent)fields()};
 }
 for(const [id,spin] of [['Kerr',.9],['Sch',0],['10',10],['34',34]])$(id).onclick=()=>{
   if(labNames.includes(c.preset)){
     c=spin>=10?{...c,startRs:spin}:{...c,spin};pick(c.preset);
   }else change(spin>=10?'startRs':'spin',spin);
 };
 $('Unit').onclick=()=>{unit=unit===1?1/d:1;fields()};
 $('Suit').onchange=$('Guide').onchange=()=>refresh();
 $('Animate').onclick=()=>{if(play)forget();else{play=true;startAt=performance.now()-45000*(t>=Number($('Scrub').max)-.01?0:t/p.tEnd);text('Animate','Ⅱ');preview()}};
 $('Events').onchange=e=>{if(e.target.value!==''){forget();t=Number(e.target.value);e.target.value='';preview()}};
 $('Scrub').oninput=e=>{forget();t=+e.target.value;preview()};
 $('POV').onpointerdown=e=>{e.target.setPointerCapture(e.pointerId);drag=e};
 $('POV').onpointermove=e=>{if(drag){yaw-=(e.clientX-drag.clientX)*2/e.target.clientHeight;pitch=fix(-1.56,1.56,pitch+(e.clientY-drag.clientY)*2/e.target.clientHeight);drag=e;preview()}};
 $('POV').onlostpointercapture=()=>{drag=null;preview()};
 $('Reset').onclick=()=>{yaw=pitch=0;preview()};
 $('Plus').onclick=()=>map?.scale(1.42);$('Minus').onclick=()=>map?.scale(.71);
 function load(f){
   try{
     if(!f.orbit||!['orbit-lab','custom-eva'].includes(f.modeId))throw Error('Choose an INFALL orbit file.');
     const n=flight(f.orbit);c=n.config;story=f.modeId==='custom-eva';show=false;
     $('Suit').value=f.view==='astronaut'?'astronaut':'original';$('Guide').value=f.guide==='gyro'?'gyro':'flight';
     $('Name').value=f.name??'';pitch=yaw=0;refresh(true);t=Number.isFinite(f.previewTime)?f.previewTime:0;preview();
   }catch(e){warn(e.message)}
 }
 $('Save').onclick=()=>{
   const f=data();saves=[f,...saves.filter(a=>a.name!==f.name)].slice(0,40);saved();$('Saved').value='0';
   try{localStorage.setItem(storeKey,JSON.stringify(saves));text('SavedMsg','Saved on this device.')}catch{text('SavedMsg','Temporary save only. Export JSON for permanent storage.')}
 };
 $('Saved').onchange=e=>{if(e.target.value!=='')load(saves[+e.target.value])};
 $('Download').onclick=()=>save(new Blob([JSON.stringify(data(),null,2)],{type:'application/json'}),'INFALL-'+data().modeId+'.json');
 $('Import').onclick=()=>$('File').click();
 $('File').onchange=async e=>{try{load(JSON.parse(await e.target.files[0].text()))}catch{warn('Choose a valid orbit JSON file.')}e.target.value=''};
 $('Copy').onclick=async()=>{try{await navigator.clipboard.writeText(JSON.stringify(data(),null,2));text('SavedMsg','Copied flight parameters.')}catch{text('SavedMsg','Clipboard unavailable. Use Export JSON.')}};
 $('Reveal').onclick=()=>{show=!show;refresh()};
 const tab=val=>{story=val;show=false;refresh(true)};
 $('Solo').onclick=()=>tab(false);$('Story').onclick=()=>tab(true);
 $('Close').onclick=()=>dialog.close();
 dialog.onclose=()=>{forget();cancelAnimationFrame(af);hide()};
 for(const id of ['Launch','Director','From'])$(id).onclick=()=>{
   const f=data(),start=id==='From'?t:0;
   try{launch(f,id==='Director',start,id==='From'?{yaw,pitch}:null);dialog.close()}catch(e){warn(e.message)}
 };
 function open(custom){dialog.showModal();tab(custom)}
 $('Open').onclick=()=>open(false);$('Custom').onclick=()=>open(true);
 return {open};
}
