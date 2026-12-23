// Run npm run test:disk with desktop Chrome installed.
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {pathToFileURL} from 'node:url';
import {presetOrbit,solveOrbit} from './labOrbit.js';
import {traceRay} from './kerrReference.js';

const [file='INFALL.html']=process.argv.slice(2);
const innerX=6.2, outerX=40;
const failures=[];
let total=0, maxRadiusError=0;

const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu']});
try{
  const page=await browser.newPage({offline:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(pathToFileURL(file).href+'#studio');
  await page.waitForFunction(()=>window.studio?.ready);
  const probe=o=>page.evaluate(args=>studio.probe(args),o);
  async function test(spin,mu,x,cases){
    const orbit=presetOrbit('radial',{
      spin,startRs:x>20?34:10,i:Math.asin(Math.abs(mu)),w:mu<0?Math.PI:0
    });
    const path=solveOrbit(orbit), event=path.sample(path.atX(x));
    assert.ok(event.L===0 && Math.abs(event.x-x)<1e-8 && Math.abs(Math.cos(event.theta)-mu)<1e-8);
    const directions=cases.map(c=>c.n);
    // The independent CPU tracer counts midplane intersections only.
    // A ray in the equator or grazing the atmosphere can absorb without one.
    const reference=directions.map(n=>traceRay(event,n,spin,{step:.02,innerX,outerX}));
    for(const layers of [5,14]){
      const rays=await probe({modeId:'orbit-lab',replay:{orbit},x,directions,layers,radiative:true});
      assert.equal(rays.length,cases.length);
      cases.forEach(({name,status,absorb,crossings},j)=>{
        total++;
        const cpu=reference[j], gpu=rays[j], T=gpu.transmission;
        const label=`spin=${spin} mu=${mu} x=${x} layers=${layers} ${name}`;
        const errors=[];
        if(cpu.status!==status || gpu.status!==status)
          errors.push(`expected ${status}, CPU ${cpu.status}, GPU ${gpu.status}`);
        if(!(T>=0 && T<=1 && (absorb ? T<1 : T===1)))
          errors.push(`expected ${absorb?'absorption':'clear path'}, T=${T}`);
        if(crossings!==undefined){
          if(cpu.hits.length!==crossings || gpu.crossings!==crossings || gpu.hits.length!==crossings)
            errors.push(`expected ${crossings} midplane hits, CPU ${cpu.hits.length}, GPU ${gpu.crossings} (${gpu.hits.length} recorded)`);
          if(crossings && cpu.hits.length && gpu.hits.length){
            const r=cpu.hits[0].x, g=gpu.hits[0].x, error=Math.abs(g-r);
            maxRadiusError=Math.max(maxRadiusError,error);
            if(!(g>=innerX && g<=outerX && error<.001))
              errors.push(`midplane radius CPU ${r}, GPU ${g}`);
          }
        }
        if(errors.length)failures.push(`${label} — ${errors.join(', ')}`);
      });
    }
  }

  for(const spin of [0,.9]){
    const horizon=1+Math.sqrt(1-spin*spin);
    // A past-directed ray from inside the horizon can still receive disk light.
    for(const x of [1,.99,.99*horizon,20,41])
      await test(spin,0,x,[{name:'outward',n:[0,0,1],status:'sky',absorb:x<outerX}]);
    for(const x of [6.1,7])
      await test(spin,0,x,[{name:'inward',n:[0,0,-1],status:'noSky',absorb:x>innerX}]);

    for(const side of [-1,1]){
      const mu=side*.05;
      await test(spin,mu,12,[
        {name:'shadow',n:[0,0,-1],status:'noSky',absorb:false,crossings:0},
        {name:'grazing',n:[0,-side*.03,-1],status:'noSky',absorb:true,crossings:0},
        {name:'foreground',n:[0,-side*.1,-1],status:'noSky',absorb:true,crossings:1}
      ]);
      // Both rays initially point away from the disk. The second bends back.
      const away=deg=>[0,side*Math.sin(deg*Math.PI/180),-Math.cos(deg*Math.PI/180)];
      await test(spin,mu,4,[
        {name:'cavity 30°',n:away(30),status:'noSky',absorb:false,crossings:0},
        {name:'secondary 36°',n:away(36),status:'sky',absorb:true,crossings:1}
      ]);
    }
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
console.log(`Disk occultation: ${total-failures.length}/${total} passed, max midplane radius error ${maxRadiusError.toExponential(3)}`);
assert.equal(failures.length,0,failures.join('\n'));
