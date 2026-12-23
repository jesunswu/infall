// Run npm test for mission timing, transfer grips and orbital dynamics.
// npm run test:pose performs the full 60 Hz pose and rail sweeps.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {gzipSync} from 'node:zlib';
import {Box3,Vector3,Quaternion} from 'three';
import {evaFrame,skin,mode,V} from './rigData.mjs';
import {evaRun,evaAction,evaDeadline} from './evaGame.js';
import {damageTime,cueTime} from './evaClock.js';
import {failurePorts,stroke,discharge,travel,rotation,outboardKicks} from './evaFeed.js';
import {buildEvaOrbit,evaSep,relativeV,shipEngine,shipMass} from './evaOrbit.js';
import {flight,seed,asEvent,c0} from './evaDynamics.js';
import {metricAt,inner} from './kerrOrbit.js';
import {presetOrbit,solveOrbit,storyCheck} from './labOrbit.js';
import {opticalLink} from './evaRadio.js';
import {joint,createArticulation} from './articulation.js';
import {footPlacement} from './evaBodyBoots.js';
import {tetherPose} from './evaTether.js';
import {localState} from './evaMotion.js';
const {evaShot}=await import('./evaCamera.js');
function put(p,v){
  fs.mkdirSync(path.dirname(p),{recursive:true});
  fs.writeFileSync(p,JSON.stringify(v,null,2));
}

function timing(){
  const rows=[],early=[],base=evaRun(),near=(actual,expect,max=1e-8)=>assert.ok(Math.abs(actual-expect)<max,[actual,expect].join(' vs '));
  for(let i=0;i<19;i++){
   const r=evaRun({inputs:early}),t=r.sample(early.at(-1)?.time??0).ready,step=r.sample(t);
   assert(!step.busy);early.push({time:t,action:step.next});
  }
  near(early.at(-1).time,58.35);
  const latest=early.slice(0,-1).concat({action:'return',time:evaDeadline});
  const fail=evaRun({inputs:early.slice(0,-1).concat({action:'return',time:evaDeadline+.000001})});
  assert(fail.sample(evaDeadline+1).failed&&!fail.events.find(e=>e.action==='detonation'));
  for(const [label,data] of [['early',early],['director',base.inputs.slice(0,19)],['latest',latest]]){
   const orig=evaRun({inputs:data}),{ignition,sep,grabWindow:[a,b]}=orig;
   near(ignition,data.at(-1).time+3.5);near(sep,ignition+5.2);
   near(b-a,1.54);
   assert(orig.sample(ignition-.00001).phase==='ready'&&orig.sample(ignition).phase==='impact');
   assert(!orig.sample(a-.000001).canGrab&&orig.sample(a).canGrab&&orig.sample(b).canGrab&&!orig.sample(b+.000001).canGrab);
   for(const [kind,press] of [['miss',null],['first',a],['middle',.5*(a+b)],['last',b]]){
     const replay={version:3,inputs:data.slice()};
     if(press)replay.inputs.push({time:press-.001,action:'error',reason:'early'}, {time:press,action:'grab'});
     const r=evaRun(replay);assert.equal(r.inputs.length,replay.inputs.length);assert(!r.sample(sep).error);
     assert(r.sample(sep).phase==='drift');near(r.path.sep,sep);
     const speed=Math.hypot(...r.path.v0);assert(speed>(press?4.7:6.9));
     const s0=localState(sep,r),l=localState(sep-1.e-5,r);
     const relief=r.events.find(e=>e.action==='rupture').time;
     near(relief,sep-.18);
     near(localState(relief,r).returnPressure,1);
     assert(localState(relief-.5,r).returnPressure<1);
     assert(localState(relief+.1,r).returnPressure<.5);
     near(localState(sep-stroke,r).mech.impulse,0);
     near(localState(sep-stroke*8/15,r).mech.impulse/s0.mech.impulse,discharge(7/15));
     assert(s0.mech.impulse>500 && s0.mech.impulse<1400);
     for(const [j,epoch] of [ignition,relief].entries()){
       const shot=evaShot(epoch-.04,{vFovDeg:61},undefined,{replay});
       const e=shot.eva,mouth=failurePorts[j];
       const p=e.world(mouth.origin).applyQuaternion(shot.qHead.clone().invert());
       assert(e.blastOrigin.equals(mouth.origin)&&e.blastAxis.equals(mouth.axis));
       assert(p.z<0&&Math.max(Math.abs(p.x),Math.abs(p.y))<-.58*p.z);
     }
     const v=new Vector3(...r.path.v0).applyQuaternion(rotation(0).invert());
     assert(v.angleTo(failurePorts[1].axis)<.013);
     for(const kick of outboardKicks.slice(1)){
       assert(new Vector3(...kick).applyQuaternion(rotation(0).invert()).z>1.8);
     }
     near(travel(1),.6);
     let maxDelta=0,at,preLen=0,post=0,prev=null,peak=0;
     const stride=label==='director'?1:4;
     for(let k=-660;k<=1020;k+=stride){
       const t=sep+k/120;
       near(cueTime(damageTime(t,sep,true),sep,true),t);
       const shot=evaShot(t,{vFovDeg:61},undefined,{replay}),s=shot.eva;
       const delta=prev?shot.qHead.angleTo(prev)*180/Math.PI/stride:0;
       assert(Number.isFinite(delta));
       if(delta>maxDelta){maxDelta=delta;at=t-sep}
       peak=Math.max(peak,s.blastFlash);
       prev=shot.qHead;
       if(k>=0){
          const bound=tetherPose(s,shot.qBody);
          assert(!bound.active&&!bound.path.length&&!s.tension);
          post++;
       }else if(k%60===0){
          const p=tetherPose(s,shot.qBody);assert(p.active&&p.L>0);
          preLen=Math.max(preLen,p.L);
       }
     }
     const atShear=l.root.distanceTo(s0.root);
     assert(atShear<.0001);
     for(const t of [sep+32,sep+280,r.path.tH,r.path.tH+2,r.path.tCut-.2]){
       const s=localState(t,r);assert(!tetherPose(s).active);post++;
     }
     assert(peak>.9);assert(maxDelta<4.5);
     const entry={label,kind,ignition,sep,speed,maxDegPer120Hz:maxDelta,at,atShear,peak,preLen,post,horizon:r.path.tH};
     console.log(label,kind,'speed',speed.toFixed(3),'max',maxDelta.toFixed(3),'deg at',at.toFixed(3));rows.push(entry);
     put('frames/timing.json',rows);
   }
  }
  for(const version of [1,2]){
   const legacy=evaRun({version,director:true,inputs:base.inputs.slice(0,19).concat({time:evaSep-3.3,action:'grab'})});
   near(legacy.sep,evaSep);assert(!legacy.blast&&legacy.sample(evaSep).grab);
   assert(!tetherPose(localState(evaSep+.01,legacy)).active);
  }
  console.log('OK',rows.length,'scenarios');
}

function airlock(){
  const run=evaRun(),at=run.inputs.find(e=>e.action==='rail').time;
  const report=[],test=true;
  for(const [a,b,rate] of test?[ [at,at+3,60] ]:[ [0,14,8],[14,21,10],[21,23,30],[23,28,10],[28,31,60],[31,35,10]]){
   const r={a,b,rate,peak:{},closest:{}},prev={};report.push(r);
   for(let k=0;k<=Math.round((b-a)*rate);k++){
    const t=a+k/rate,{left,right,e,shot}=evaFrame(t);
    const map=e.hull.clone().invert().multiply(shot.qBody),world=p=>p.clone().applyQuaternion(map).add(e.eye).sub(V(8,0,0));
    for(const [arm,side] of [[left,-1],[right,1]]){
      const {wrist,elbow,reach}=arm.ik, x=world(wrist),y=world(elbow);
      const record=(n,v,min=false)=>{let b=min?r.closest:r.peak;if(!(n in b)||(min?v<b[n].v:v>b[n].v)) b[n]={v,t,side}};
      if(prev[side]){
        record('elbowStep',1000*y.distanceTo(prev[side].y));
        record('handTurn',180/Math.PI*arm.hand.quaternion.angleTo(prev[side].q));
        record('wristStep',1000*x.distanceTo(prev[side].x));
      }
      prev[side]={x,y,q:arm.hand.quaternion.clone()};
      if(reach>=.99999){
        record('outboard',1000*side*(y.x-x.x),true);
        record('wristHeld',arm.bend);
      }
      record('wrist',arm.bend);
      if((Math.abs(Math.abs(x.x)-.48)>.28||Math.abs(x.y+.122)>.28)&&reach<.01)continue;
      const skinPts=skin(arm);
      let gap=999,collar=999;
      for(const {p} of skinPts){
        const c=world(p),d=Math.hypot(c.x-side*.48,c.y+.122);
        gap=Math.min(gap,Math.hypot(d,Math.max(0,.37-c.z,c.z-3.185))-.017);
        collar=Math.min(collar,Math.hypot(d,Math.max(0,3.185-c.z))-.037);
      }
      record('skinGap',gap*1e3,true);record('collar',collar*1e3,true);
    }
   }
   if(a===at){
     assert(r.closest.outboard.v>40);
     assert(r.closest.skinGap.v>0);
     assert(r.closest.collar.v>0);
     assert(r.peak.wristHeld.v<55);
     assert(r.peak.handTurn.v<19);
     assert(r.peak.elbowStep.v<50);
   }
   console.log(JSON.stringify(r));
  }
}

function release(){
  const {abs,max,min}=Math;
  const report={evaSep,results:[],worst:{inherited:0,kick:0,atX:0,norm:0,replyError:0},links:0,fragments:0};
  const coast=flight(seed(),{end:-150});
  function check(k,err,limit){
    assert.ok(err<=limit,k+' residual '+err+' exceeds '+limit);
    report.worst[k]=max(report.worst[k],err);
  }
  function compare(a,b,velocity=true){
    const keys=['v','x','theta','phiIn',...(velocity?['u','e1','e2','e3']:[])];
    for(const name of keys){
      const x=[a[name]].flat(),y=[b[name]].flat();
      check('inherited',max(...x.map((v,i)=>abs(v-y[i]))),1e-8);
    }
  }
  assert.deepEqual(relativeV(false,true),[-6.8,-1.1,1.35]);
  assert.deepEqual(relativeV(true,true),[-4.6,-.7,.95]);
  assert.deepEqual(relativeV(false),[-2.35,-.42,.25]);
  assert.deepEqual(relativeV(true),[-1.25,-.2,.12]);
  for(const bad of [NaN,-1,Infinity,evaSep+1])assert.throws(()=>buildEvaOrbit({sep:bad}),RangeError);
  for(const [name,spin,startRs] of [['main',.9,6.25],['whirl',.9,10],['whirl',0,10],['whirl',.9,34],
    ['flyby',.9,10],['flyby',0,10],['critical',.9,10]]){
    const orbit=name==='main'?null:presetOrbit(name,{spin,startRs});
    const base=orbit&&solveOrbit(orbit),plan=orbit&&storyCheck(orbit);
    const incoming=t=>base?base.sample(plan.openTime+t):asEvent(coast.state(t-evaSep),t);
    for(const [sep,grab] of [[65,false],[84.963425,true],[115.5,false],[131,true]]){
      const burns=[-2,.25,.5,.75].map(d=>({time:sep+d,dir:[1,-1,0]}));
      const opts={orbit,sep,grab,burns,blast:true};
      const p=buildEvaOrbit(opts);
      assert.equal(p,buildEvaOrbit({...opts}));
      assert.equal(p.sep,sep);assert.equal(p.blast,true);
      assert.deepEqual(p.v0,relativeV(grab,true));
      assert.deepEqual(p.engines.map(e=>e.t),[.25,.75]);
      assert.ok(abs(p.dv(sep+.1)-2.4)<1e-9&&abs(p.dv(sep+2)-1.8)<1e-9);
      if(orbit){
        assert.equal(p.openTime,plan.openTime);
        assert.equal(p.sepTime,p.openTime+sep);
        assert.equal(p.story.sepTime,p.sepTime);
        compare(p.sample(-p.openTime),base.sample(0));
      }
      for(const t of [0,sep/3,sep-.0001]){
        compare(p.sample(t),incoming(t));
        compare(p.shipState(t),incoming(t));
        assert.equal(p.shipState(t).mass,shipMass);
      }
      const ship=p.shipState(sep),body=p.sample(sep),g=metricAt(body.x,body.theta,spin);
      compare(ship,incoming(sep));compare(ship,body,false);
      assert.ok(abs(p.shipState(sep+43).mass-shipMass+shipEngine.fuel)<1e-6);
      const kick=e=>[ship.e1,ship.e2,ship.e3].map(v=>-c0*inner(g,v,e.u)/inner(g,ship.u,e.u));
      kick(body).forEach((v,j)=>check('kick',abs(v-p.v0[j]),2e-6));
      assert.ok(body.x>10);
      assert.equal(p.ship(sep).status,'attached');
      assert.equal(p.debris(sep,2).status,'attached');
      const boundary=p.tH??p.tTurn;
      assert.ok(boundary>sep&&p.tCut>boundary);
      if(name==='flyby'){
        assert.equal(p.tH,null);assert.equal(p.outcome,'flyby');
        assert.ok(p.sample(p.tCut).u[1]>0&&abs(p.sample(p.tCut).x-p.sample(0).x)<1e-9);
        assert.ok(abs(p.sample(p.tTurn).u[1])<1e-7&&p.shipTurn>sep);
      }else{
        assert.ok(p.tH>sep&&abs(p.sample(p.tH).x-p.xH)<1e-9);
        assert.ok(abs(p.sample(p.tCut).x-p.xCut)<1e-8);
        if(!orbit){
          assert.ok(p.tTurn>sep&&p.periapsis>p.xH&&abs(p.shipState(p.tTurn).u[1])<1e-8);
          assert.equal(p.radio(p.tH+.2).reachable,false);
        }
      }
      for(const t of [0,sep*.67,sep,sep+1,(sep+evaSep)/2,boundary-6,boundary,
        ...(name==='flyby'?[boundary+70,p.tCut-12,p.tCut]:[p.tCut-2,p.tCut])]){
        const e=p.sample(t),branch=name==='flyby'&&t>p.tTurn?'out':'in';
        const back=p.atX(e.x,branch);assert.ok(back!=null);
        check('atX',abs(t-back),1e-6);
        check('norm',abs(inner(metricAt(e.x,e.theta,spin),e.u,e.u)+1),1e-6);
      }
      for(const t of [15.4,sep+1,sep+32.4]){
        const s=p.radio(t);
        assert.ok(s.reachable&&s.delay>0&&s.arrival>t&&s.reply>s.arrival);
        check('replyError',abs(p.ship(s.reply).emitTime-s.arrival),2e-7);
      }
      const probe=[p.tCut,sep+.5,boundary,sep+15,sep+220,boundary-40,p.tCut-.01];
      const cold=probe.map(t=>p.ship(t));
      let loops=0;
      while(!p.prewarm(0))assert.ok(++loops<5000);
      // The emitter's proper seconds can exceed the observer's recording end.
      const warm=opticalLink({...p,custom:!!orbit,until:Infinity});
      while(!warm.prewarm(.5)){}
      for(const [j,t] of probe.entries()){
        const q=cold[j],w=warm.ship(t);
        assert.ok(q.status==='received'&&q.delay>0&&q.g>0&&abs(q.closing)<c0);
        assert.equal(w.status,q.status);assert.equal(w.emitTime,q.emitTime);assert.equal(w.g,q.g);
        report.links++;
      }
      for(const i of [0,1,2,3,4]){
        const f=p.debrisState(sep,i);
        compare(f,ship,false);
        if(i===0)kick(f).forEach((v,j)=>check('kick',abs(v-p.v0[j]-[.17,.06,-.04][j]),2e-6));
        const d=p.debris(sep+2,i);
        assert.ok(d.active&&d.status==='received'&&d.g>0&&d.emitTime<sep+2&&d.distance>0);
        report.fragments++;
      }
      if(sep===65){
        const alt=buildEvaOrbit({...opts,blast:false});
        const later=buildEvaOrbit({...opts,sep:sep+2,burns:burns.map(b=>({...b,time:b.time+2}))});
        assert.notEqual(p,alt);assert.notEqual(p,later);
        assert.notEqual(p.sample(sep).E,alt.sample(sep).E);
        assert.notEqual(p.debrisState(sep,1).x,later.debrisState(sep+2,1).x);
        assert.notEqual(p.shipState(sep+8).mass,later.shipState(sep+8).mass);
      }
      const summary={name,spin,startRs,sep,grab,x:body.x,tH:p.tH,tTurn:p.tTurn,tCut:p.tCut,
        shipH:p.shipH,shipTurn:orbit?p.shipTurn:p.tTurn,prewarmSteps:loops};
      report.results.push(summary);
      console.log(name,spin,startRs,sep,grab,p.tH??p.tTurn,p.tCut);
    }
  }

  console.log('PASS',report.results.length,'runs,',report.links,'signals,',report.fragments,'fragments',report.worst);
}

function trace(){
  const hz=Number(process.env.EVA_TRACE_HZ)||60;
  const zones=[
    new Box3(V(-.15,-.652,-.156),V(.15,-.21,-.006)),
    new Box3(V(-.093,-.253,-.157),V(.093,-.18,-.079)),
    new Box3(V(-.03,-.19,-.089),V(.03,-.159,-.065))
  ];
  const distance=p=>{
    let m=Math.hypot(Math.max(0,Math.hypot(p.x,p.z-.078)-.16),Math.max(0,p.y+.145,-.75-p.y));
    for(const b of zones)m=Math.min(m,b.distanceToPoint(p));
    return m;
  };
  const report={hz,frames:0,peak:{},closest:{},windows:[]};
  const rows=['time,hand,action,wx,wy,wz,ex,ey,ez,sx,sy,sz,wristDeg,wristStep,elbowStep,shoulderStep,minSleeveGap,minPalmGap,minPadsGap,bendRoom'];
  const mm=x=>Math.round(x*1e6)/1000;
  const deg=x=>x*180/Math.PI;
  const steps=[],adjust=[createArticulation(-1),createArticulation(1)];
  function sweep(a,b,rate){
    report.windows.push([a,b,rate]);
    const last=[null,null];
    for(let i=0;i<=Math.floor((b-a)*rate);i++){
      const time=a+i/rate;
      const {left,right,e,shot}=evaFrame(time);
      report.frames++;
      let k=-1;
      for(const arm of [left,right]){
        const side=(++k)?1:-1;
        const ctx=()=>({time,side,action:e.action});
        function peak(name,value){
          assert(Number.isFinite(value));
          if(!report.peak[name]||value>report.peak[name].value)report.peak[name]={value,...ctx()};
        }
        function low(name,value){
          assert(Number.isFinite(value));
          if(!report.closest[name]||value<report.closest[name].value)report.closest[name]={value,...ctx()};
        }
        const {wrist:w,elbow:l,shoulder:d}=arm.ik,hand=arm.hand.quaternion;
        const prior=last[k];
        const dw=prior?w.distanceTo(prior.w):0,dl=prior?l.distanceTo(prior.l):0,ds=prior?d.distanceTo(prior.d):0;
        peak('upperErrorMM',mm(Math.abs(d.distanceTo(l)-joint.upper)));
        peak('forearmErrorMM',mm(Math.abs(w.distanceTo(l)-joint.forearm)));
        peak('wristDegrees',arm.bend);
        if(prior&&rate===hz){
          peak('wristStepMM',mm(dw));peak('elbowStepMM',mm(dl));peak('shoulderStepMM',mm(ds));
          const delta=deg(hand.angleTo(prior.hand));
          peak('turnStepDegrees',delta);
          if(dw>.086||dl>.086||delta>19)steps.push({...ctx(),dw:mm(dw),dl:mm(dl),delta});
        }
        last[k]={w,l,d,hand:hand.clone()};
        const marker=footPlacement(e,shot.qBody,side);
        peak('legLengthErrorMM',mm(Math.abs(marker.knee.distanceTo(marker.ankle)-.385)));
        peak('upperLegLengthErrorMM',mm(Math.abs(marker.knee.distanceTo(marker.hip)-.393)));
        if(marker.clamp>.001&&marker.down<.999)peak('looseBoot',1-marker.down);
        adjust[k].pose(w,arm.sleeve);
        const u=adjust[k].uniforms;
        const {x:back,y:front,z:elbowR,w:shoulderR}=u.setbacks.value;
        const gap=u.armLine.value.w-back-front;
        low('bendRoomMM',mm(gap));
        low('wristArcRoomMM',mm(joint.forearm-back));
        low('shoulderArcRoomMM',mm(joint.capX-joint.socketX-front));
        const cap=V(side*joint.capX,joint.capY,joint.capZ),seat=V(side*joint.socketX,joint.capY,joint.capZ);
        const f=l.clone().sub(w).normalize(),up=cap.clone().sub(l).normalize(),inward=V(-side,0,0);
        let sleeve=1,palm=1,fingers=1;
        function tube(p,h,tangent,da){
          const r=p.distanceTo(w)+h<.069?(side>0?.08:.088):.099;
          const dx=r*(Math.hypot(tangent.y,tangent.z)+da);
          sleeve=Math.min(sleeve,Math.max(distance(p)-r-h,Math.abs(p.x)-.16-dx-h));
        }
        function line(a,b,sample){
          const length=a.distanceTo(b),m=Math.max(1,Math.ceil(length/.013)),h=length/(2*m);
          const dir=b.clone().sub(a).normalize();
          for(let j=0;j<m;j++)sample(a.clone().lerp(b,(j+.5)/m),h,dir,0);
        }
        function arc(u,v,corner,r,cut){
          const inner=v.clone().addScaledVector(u,-v.dot(u)).normalize();
          const len=u.angleTo(v),m=Math.max(1,Math.ceil(len*r/.013));
          for(let j=0;j<m;j++){
            const a=(j+.5)*len/m;
            const p=corner.clone().addScaledVector(u,r*Math.sin(a)-cut).addScaledVector(inner,r*(1-Math.cos(a)));
            tube(p,r*len/(2*m),u.clone().multiplyScalar(Math.cos(a)).addScaledVector(inner,Math.sin(a)),len/(2*m));
          }
        }
        line(w,l.clone().addScaledVector(f,-back),tube);
        arc(f,up,l,elbowR,back);
        line(l.clone().addScaledVector(up,back),cap.clone().addScaledVector(up,-front),tube);
        arc(up,inward,cap,shoulderR,front);
        line(cap.clone().addScaledVector(inward,front),seat,tube);
        const matrix=arm.hand.matrixWorld;
        line(V(0,-.03,0).applyMatrix4(matrix),V(0,.11,0).applyMatrix4(matrix),
          (p,h)=>{palm=Math.min(palm,distance(p)-.076-h)});
        for(let digit=0;digit<5;digit++)for(let b=0;b<2;b++){
          const index=digit*3+b;
          line(arm.pads[index],arm.pads[index+1],(p,h)=>{
            fingers=Math.min(fingers,distance(p)-(digit===4?.038:.033)-h);
          });
        }
        low('sleeveGapMM',mm(sleeve));low('palmGapMM',mm(palm));low('padsGapMM',mm(fingers));
        low('wristSeparationMM',mm(left.ik.wrist.distanceTo(right.ik.wrist)-.164));
        low('elbowSeparationMM',mm(left.ik.elbow.distanceTo(right.ik.elbow)-.21));
        const all=[...w.toArray(),...l.toArray(),...d.toArray()].map(mm);
        rows.push([time.toFixed(5),side<0?'L':'R',e.action,...all,arm.bend.toFixed(3),mm(dw),mm(dl),mm(ds),
          mm(sleeve),mm(palm),mm(fingers),mm(gap)].join(','));
      }
    }
  }
  if(hz===60){sweep(0,166,hz);sweep(166,mode.tH-12,3);sweep(mode.tH-12,mode.tCut,hz)}
  else {
    sweep(0,207,hz);sweep(207,mode.tH-12,Math.min(hz,2));sweep(mode.tH-12,mode.tCut,hz);
  }
  report.stepsOver86mmOr19degrees=steps;
  fs.mkdirSync('frames/qa',{recursive:true});
  const out=hz===60?'frames/qa/pose':'frames/qa/trace-preview';
  fs.writeFileSync(out+'.json',JSON.stringify(report,null,2));
  if(hz===60)fs.writeFileSync(out+'.csv.gz',gzipSync(rows.join('\n'),{level:6}));
  else fs.writeFileSync(out+'.csv',rows.join('\n'));
  console.log({...report,stepsOver86mmOr19degrees:[steps.length,...steps.slice(0,5)]});
  if(hz===60){
    for(const [name,x] of Object.entries(report.closest))assert(x.value>0,name+' '+JSON.stringify(x));
    for(const k of ['upperErrorMM','forearmErrorMM','legLengthErrorMM','upperLegLengthErrorMM']){
      assert(report.peak[k].value<=.001,k);
    }
    assert(!report.peak.looseBoot);
    assert(report.peak.wristDegrees.value<90);
  }
}

function rail(){
  // Inspect actual CPU-skinned pad vertices against the moving 36 mm rail.
  // Report the old 0.52 mm target separately from geometric intersections.





  const report=[],v=evaRun();
  for(const [name,inputs] of [['director',v.inputs],['miss',v.inputs.slice(0,19)],['earliest',v.inputs.slice(0,19).concat({action:'grab',time:v.grabWindow[0]})],['latest',v.inputs.slice(0,19).concat({action:'grab',time:v.grabWindow[1]})]]){
   const replay={version:3,inputs};
   const zone={name,n:0,held:0,min:Infinity,surfaceMin:Infinity,impulse:[],meets052:0,at:null,wristStep:0,elbowStep:0};
   const prior={},first=name==='director'?-126:-9;
   for(let frame=first;frame<=315;frame++){
     const t=v.ignition+frame/60;
     const {left,right,e,shot}=evaFrame(t,{replay});
     for(const [side,a] of [['L',left],['R',right]]){
       if(prior[side]){
         zone.wristStep=Math.max(zone.wristStep,a.ik.wrist.distanceTo(prior[side].wrist)*1000);
         zone.elbowStep=Math.max(zone.elbowStep,a.ik.elbow.distanceTo(prior[side].elbow)*1000);
       }
       prior[side]=a.ik;
       if(a.ik.grip!=='rail')continue;
       const {reach,target,barAxis}=a.ik,gap=Array(6).fill(Infinity);
       // THREE CylinderGeometry around Y, rotated from +Y to +X. Its
       // circumference samples (y,z)=(-sin(theta),cos(theta)) in deck axes.
       const inv=e.hull.clone().invert().multiply(shot.qBody);
       const deckX=target.clone().applyQuaternion(inv).add(e.eye).x;
       const twist=deckX< -1.51||deckX>=4.97?0:(deckX<.65?1:deckX<2.81?-.61:.14)*.089*e.mech.damage;
       const undo=new Quaternion().setFromAxisAngle(new Vector3(1,0,0),-twist).multiply(inv);
       const part=Math.PI/11,faceR=.018*Math.cos(part*.5);
       for(const {k,p} of skin(a)){
         const d=p.sub(target).applyQuaternion(undo);
         const r=Math.hypot(d.y,d.z);
         if(r<.023){
           const phase=Math.atan2(-d.y,d.z)/part;
           const face=r*Math.cos((phase-Math.floor(phase)-.5)*part)-faceR;
           if(face*1000<zone.surfaceMin){
             zone.surfaceMin=face*1000;zone.closest={t,k,side,phase,reach};
           }
         }
         gap[k]=Math.min(gap[k],r-.018);
       }
       const fingerGap=gap.slice(1).map(x=>x*1000);
       zone.n++;
       const min=Math.min(...gap)*1000;
       if(min<zone.min){zone.min=min;zone.at={t,side,reach}}
       if(reach>.9999999){zone.held++;if(min<.52)zone.meets052++}
       if(!frame)zone.impulse.push({t,side,reach,fingerGap});
     }
   }
   report.push(zone);put('frames/qa/rail.json',report);
   console.log(zone.name,zone.n,zone.held,zone.min,zone.at,zone.surfaceMin,zone.closest,zone.wristStep,zone.elbowStep);
  }
  for(const row of report){
   assert.equal(row.impulse.length,2);
   assert.ok(row.impulse.every(a=>a.reach>.99999&&a.fingerGap.every(d=>d>0&&d<1)));
   assert.ok(row.surfaceMin>=0);
  }
}

if(process.argv.includes('--pose')){ trace(); rail(); }
else { timing(); airlock(); release(); }
