import {vitals} from './vitals.js';

// One deterministic stereo master drives both Web Audio and the movie export.
// Each second is independently addressable, including the resonators' pre-roll.
const RATE = 48000, LENGTH = 80, PARTS = 77;

// Self-contained so the bundled, offline HTML can also run this in a Blob worker.
function renderSecond(second, rate, bodyAt) {
  const tau = 2 * Math.PI, block = 120, left = new Float32Array(rate), right = new Float32Array(rate);
  const s = Math.sin, T = 36.7081; // D1
  function step(a, b, t) {
    const x = Math.min(1, Math.max(0, (t - a) / (b - a)));
    return x*x*(3-2*x);
  }
  function bell(x) { return Math.exp(-x*x); }

  // Absolute phase in cycles, gain per ear. Interpolate only over 2.5 ms.
  // Arc of each sleeve, onset, duration, side (left negative) and pressure.
  const pulls = bodyAt ? [
    [23.24,.27,-1,.62],[23.91,.17,-1,.85],[24.52,.09,-1,.46],[25.62,.31,-1,.54],[26.67,.24,-1,.79],
    [37.41,.18,1,.82],[37.98,.28,1,1],[38.74,.12,1,.53],[39.24,.23,1,.93],[40.64,.24,1,.84],
    [46.24,.23,-1,.85],[46.65,.18,1,.93],[47.16,.24,-1,.66],[47.96,.15,1,.9],[48.24,.36,-1,.72],
    [48.99,.17,1,.86],[49.77,.19,-1,.67],[50.32,.3,1,.67],[50.82,.24,-1,.46],
    [55.42,.32,-1,.46],[56.04,.23,1,.48],[58.45,.19,-1,.28],
    [65.32,.23,1,.83],[65.83,.14,-1,.94],[66.86,.27,1,.77],[67.21,.12,-1,.79],
    [68.24,.25,-1,.82],[69.17,.28,1,.69],[70.55,.38,-1,.53]
  ] : null;
  let from = new Float64Array(512), to = new Float64Array(512), mouthStart, mouthEnd, nf, end;
  function controls(t, out, includeTones) {
    // The original score has neither a body signal nor any gain reduction.
    const body = bodyAt?.(t);
    const hold = body ? step(55.78,56.19,t)*(1-step(58.21,59.27,t)) : 0;
    const bed = body ? (0.78-0.27*body.panic+0.18*step(72,76.8,t))*(1-0.23*(body.inhale+body.exhale))*(1-0.63*hold) : 1;
    let j = 0, bus = bed;
    function voice(phase, gain, pan = 0) {
      gain *= bus;
      out[j++] = phase;
      out[j++] = gain * Math.sqrt(1-pan);
      out[j++] = gain * Math.sqrt(1+pan);
    }
    function band(stream, hz, damping, gain, pan = 0) {
      const f = 2*s(Math.PI*hz/rate);
      out[j++] = stream;
      out[j++] = damping;
      voice(f, gain*Math.sqrt(2*damping/f), pan);
    }
    const capture = step(13, 34, t), disc = step(31, 47, t), ring = step(50, 65, t);
    const inside = step(68, 76.9, t), crush = step(74, 76.9, t);
    const tide = 0.55*s(0.82*t+0.55*s(0.53*t)) + 0.45*s(0.49*t+1.1);
    const swell = 0.85 + 0.15*tide;
    const depth = 0.012 + 0.075*capture + 0.047*disc + 0.04*ring + 0.049*inside + 0.125*crush;
    const pressure = step(52, 60, t) * (1 - 0.52*step(66.4, 72, t) + 0.58*crush);
    const aperture = (1 - 0.16*bell((t-69)/1.9))*(1 - 0.56*inside);
    const air = (0.0009 + 0.004*capture + 0.011*disc + 0.009*ring) * aperture;

    // Hyperbolic distance gives a continuous Doppler shift and a moving shadow.
    const arcs = [[39,1.42,1,106,0.72], [46.45,1.34,-1,151,1.22], [51.5,0.67,1,127,0.84], [54.7,0.47,-1,198,0.63]];
    let fly = 0, lean = 0, bend = 0;
    for (const [at, w, dir, , weight] of arcs) {
      const x = t-at, d = Math.sqrt(x*x+w*w), env = weight*(w/d)**3;
      fly += env;
      lean += env*dir*x/d;
      bend += env*x/d;
    }
    lean /= fly+0.0001;
    bend /= fly+0.0001;
    // Correlated sub-bass, diffuse midrange, then turbulent upper air.
    band(0, 44+6*tide+9*ring, 1.1, depth*0.41*swell);
    band(0, 119+13*tide+27*inside, 0.88, depth*0.2);
    band(1, 196+45*s(0.37*t), 0.74, depth*0.1, -0.81);
    band(2, 212+53*s(0.31*t+1), 0.82, depth*0.1, 0.81);
    band(1, 596+164*s(0.72*t), 1.05, air*0.71, -0.92);
    band(2, 625+177*s(0.93*t+1), 1.05, air*0.71, 0.92);
    band(2, 2460+607*tide, 0.91, air*0.29, -0.93);
    band(1, 3110-721*tide, 0.9, air*0.26, 0.93);
    band(0, 615-347*bend, 0.52, fly*0.037, 0.9*lean);
    band(1, 2070-1190*bend, 0.65, fly*0.019, 0.89*lean);
    band(2, 3770-1400*bend, 0.88, fly*0.007, 0.92*lean);
    nf = j;
    if (body) {
      const {panic,breath,inhale,exhale,beat,beatPhase,cycle,gasp,age,outAge,beatAge} = body;
      bus = 1;

      // The same lung motion drives the camera and the air column. Articulation
      // changes on every turn of the breath, including the catch at 55.72 s.
      const colour = 0.5+0.5*s(cycle*27.73+1.93), speed = 0.5+0.5*s(cycle*11.91+0.45);
      const outflow = outAge>=0, x = outflow ? outAge : age;
      const flow = inhale + exhale;
      const swallow = bell((t-56.092)/0.025) + 0.45*bell((t-56.183)/0.017)
                   + 0.28*bell((t-57.05)/0.033) + 0.75*bell((t-58.226)/0.03);
      const hitch = gasp*bell((age-0.083-0.058*speed)/0.019)
                  + 0.86*bell((t-58.424)/0.028) + 0.72*bell((t-59.198)/0.026);
      const tremor = 0.91 + (0.49+0.51*panic)*(0.097*s(47.1*t+2*s(17.2*t))
                   + 0.084*s(81.6*t+0.8*s(21.8*t)) + 0.057*s(151*t+2.4*s(39*t)));
      const choke = bell((x-0.162-0.136*speed)/0.036)*(0.54+0.38*s(14.9*cycle+1));
      const falter = 1-panic*choke*(outflow?0.86:0.41);
      const effort = 0.94+0.11*s(13.8*t+0.87*s(23.2*t))+0.071*s(21.2*t+0.61*s(5.7*t));
      const force = effort*tremor*(1-0.65*hitch)*(0.88+0.23*speed)*falter;
      const inAir = force*inhale*(0.016+0.068*panic+0.063*gasp);
      // Relaxing the jaw spreads the returning air over a wider frequency
      // range. Some exhalations escape almost silently at the next gasp.
      const release = (0.91+0.18*s(5.11*cycle)+0.095*s(8.4*cycle))*(1.07-0.33*step(0.11,0.72,x));
      const outAir = force*exhale*release*(0.012+0.059*panic+0.043*bell((t-58.41)/0.27));
      const open = 0.43*flow+0.27*panic+0.23*gasp+0.16*breath;
      const shift = 0.925+0.13*colour+0.029*s(12.4*t)+0.011*s(69.1*t);
      const jaw = 1-Math.exp(-x/(0.061+0.051*colour));
      const f1 = shift*((outflow?292:366)+285*open+114*inhale+122*jaw-82*speed);
      const f2 = shift*((outflow?1170:1490)+264*open-302*breath+251*colour-173*speed+122*(1-jaw));
      const strain = 0.7*bell((t-56.028)/0.12)+0.9*bell((t-58.396)/0.136)+0.44*bell((t-68.404)/0.144);
      const crack = bell((x-0.09-0.12*colour)/(0.068+0.09*speed));
      // A slightly unstable glottal pulse train excites the air resonators.
      // The last four slots are independent of the band and harmonic lists.
      const sob = 0.59*bell((t-39.21)/0.105) + 0.66*bell((t-46.501)/0.079)
                + 0.99*bell((t-55.966)/0.126) + 0.9*bell((t-58.402)/0.118)
                + 0.58*bell((t-59.23)/0.097) + 0.82*bell((t-68.389)/0.094)
                + 0.78*bell((t-69.266)/0.142) + 0.86*bell((t-76.522)/0.074);
      const f0 = (outflow?78:118) + panic*(outflow?36:56) + 31*colour;
      out[509] = f0*x + (outflow?5.2:-2.1)*(1-Math.exp(-x/0.081))
               + 0.38*s(19.9*t+0.72*s(8*t)) + 0.11*s(43*t+1.26*s(16*t))
               + 0.072*s(116*t+0.65*s(39*t)) + 0.029*s(259*t)
               + (outflow?4:8)*panic*step(0.035,0.273,x);
      const rasp = 0.72+0.19*s(63*t+0.94*s(25*t))+0.09*s(139*t);
      out[508] = sob*flow*rasp*(1-0.84*hitch);
      out[510] = step(0,0.013,x)*flow*rasp*falter*(0.56+0.44*panic)*(0.04 + 0.11*panic
               + crack*(0.19+0.86*panic)*(outflow?0.42+1.08*speed:0.39) + 0.94*gasp + 1.34*strain);
      out[511] = 0.15+0.11*panic+0.32*crack+0.37*gasp;
      mouthStart = j;
      band(3, 202+41*open, 0.83, inAir*0.19+outAir*0.28);
      band(3, f1, 0.22+0.13*(1-open)+(outflow?0.17:0), inAir*0.59+outAir*0.44);
      band(3, f2, 0.16+0.12*colour+(outflow?0.14:0), inAir*0.53+outAir*0.32);
      band(3, 2360+326*open+143*s(8.52*t), 0.21, inAir*0.29+outAir*0.15);
      band(3, 3550+448*inhale-363*breath, 0.28, inAir*0.19+outAir*0.092);
      band(4, 4960+649*colour-380*open, 0.49, inAir*0.15+outAir*0.066);
      band(4, 314+102*open, 1.05, outAir*0.34+inAir*0.12);
      // Tongue and throat closures, with a short wet release after the hold.
      const click = (0.085+0.68*panic)*bell((x-0.028-0.019*speed)/0.009)
                  + 0.47*hitch + swallow;
      band(4, 550+315*click+102*s(44*t), 0.31, 0.019*click+0.013*swallow);
      band(4, 1890+611*s(68*t)+475*swallow, 0.18, 0.009*click);
      band(4, 307+106*swallow, 0.42, 0.036*swallow);
      mouthEnd = j;

      // Fabric and wrist seals transmitted into the helmet on the matching side.
      let rub = 0, side = 0, snap = 0;
      for (const [at, width, dir, amount] of pulls) {
        const z = (t-at)/width;
        if (Math.abs(z)>3.5) continue;
        const r = amount*bell(z)*(0.58+0.23*s(61*t+1.7*s(43*t))+0.19*s(118*t));
        rub += r;
        side += dir*r;
        snap += amount*bell((z-0.67)/0.112);
      }
      const wrist = 0.83*side/(rub+0.0001);
      band(2, 452+161*s(24*t), 0.95, 0.021*rub+0.012*snap, wrist);
      band(1, 1790+560*s(39*t), 0.86, 0.019*rub+0.007*snap, wrist);
      band(4, 3920+978*s(53*t), 0.76, 0.012*rub, wrist);

      const pulseGain = 0.019+0.088*panic+0.056*hold;
      band(0, 129+36*beat, 0.74, pulseGain*0.28*beat, -0.12);
      nf = j;
      if (!includeTones) return;

      // The two valve transients share the pulse used for the POV micro-motions.
      const period = beatPhase>0.00001 ? beatAge/beatPhase : 0.55;
      for (const [delay, pitch, level] of [[0.16,45,1],[0.48,59,0.62]]) {
        const d = beatAge-delay*period;
        const u = Math.max(0,d+0.019);
        const amp = pulseGain*level*step(0,0.016,u)*Math.exp(-Math.max(0,d)/0.044)*(1-step(0.082,0.144,d));
        const phase = pitch*u + 1.14*(1-Math.exp(-u/0.023));
        voice(phase, amp, -0.08);
        voice(phase*1.72+0.16, amp*0.46, -0.14);
        voice(phase*2.89-0.2, amp*0.23, 0.05);
      }
      bus = bed;
    }
    if (!includeTones) return;

    // Slow beating and bowed upper partials let the bass read on small speakers.
    const root = T*t + 0.21*s(0.83*t) + 0.11*s(1.26*t+0.33);
    const bass = depth*(0.94 + 0.06*tide);
    voice(0.5*root + 0.13, bass*0.26);
    voice(root, bass*0.87);
    voice(root + 0.081*t + 0.31, bass*0.22, 0.09);
    voice(root*1.5 + 0.095*s(0.54*t), bass*0.25, -0.07);
    voice(root*2 + 0.15, bass*0.39);
    voice(root*3 + 0.25 + 0.14*s(0.27*t), bass*0.29, 0.15);
    voice(root*4 + 0.12*s(0.39*t), bass*0.18, -0.19);
    voice(root*6 + 0.32 + 0.19*s(1.67*t), bass*0.115, 0.24);

    // Suspended D, A and E. The stereo pairs drift apart towards the horizon.
    const choir = (0.003 + 0.012*capture + 0.014*disc + 0.009*ring + 0.023*inside + 0.021*crush)*swell;
    let n = 0;
    for (const [ratio, weight] of [[4,0.7],[6,0.59],[8,0.56],[9,0.52],[12,0.35],[18,0.17],[27,0.09]]) {
      n++;
      const breath = 0.6 + 0.4*s(t*(0.23+0.033*n)+n*4.02 + 0.4*tide);
      const tone = choir*weight*breath;
      const phase = T*ratio*t + 0.24*s(t*0.62+n) + n*0.53;
      voice(phase - (0.062+0.071*n)*t, tone, -0.77);
      voice(phase + (0.081+0.084*n)*t + 0.17*s(t+n), tone, 0.77);
      voice(phase*1.0017 + n*0.43, tone*0.68, 0.44*s(t*0.28+n));
    }
    // A slow divergence from the root as the orbit first tightens.
    const drift = 2400*(1-Math.exp(-0.031*(t-17)));
    const bow = step(16,29,t)*(1-step(30,40,t));
    voice(drift, 0.024*bow);
    voice(drift*2.03, 0.013*bow, -0.32);
    voice(drift*3.01+0.13*s(0.97*t), 0.011*bow, 0.54);
    voice(drift*4.99+0.21*s(0.85*t), 0.007*bow, -0.65);
    for (const [at, w, dir, f, weight] of arcs) {
      const x = t-at, d = Math.sqrt(x*x+w*w), env = weight*(w/d)**2;
      const phase = (x-0.48*d)*f, pan = 0.92*dir*x/d;
      voice(phase, 0.047*env, pan);
      voice(phase*2.018, 0.021*env, pan);
      voice(phase*4.11, 0.009*env, pan);
      voice((x-0.26*Math.sqrt((x-0.7)**2+4*w*w))*f*1.49, 0.014*w/d*step(30,37,t), -0.6*pan);
    }

    // Accelerating Shepard glissando. f ~ (89-t)^-4.1, so the exact phase
    // integral is f*(89-t)/3.1. New octaves emerge below the audible window.
    const remaining = 89-t;
    const octave = 4.1*Math.log2(36/remaining);
    for (let k=-8; k<=5; k++) {
      const p = k+octave, f = 68*2**p;
      const window = bell((p-1.04)/1.94)*step(25,57,f)*(1-step(1120,2200,f));
      const a = 0.054*pressure*window, pan = 0.58*s(1.91*p+0.31*t);
      const phase = f*remaining/3.1;
      voice(phase+k*0.34, a, pan);
      voice(phase*1.0043+k*0.75, a*0.62, -pan);
    }
    // One deep, slowly descending resonance folds through the crossing.
    const fall = 1950*(1-Math.exp(-0.054*(t-55)));
    const arc = step(55,65,t)*(1-step(74,77,t));
    voice(fall, 0.043*arc);
    voice(2.02*fall, 0.021*arc, 0.44*s(0.54*t));
    voice(4.04*fall, 0.012*arc, -0.5*s(0.57*t));
    end = j;
  }

  const low = new Float64Array(32), mid = new Float64Array(32);
  const cutoff = bodyAt ? [0.14,0.38,0.49,0.58,0.68] : [0.14,0.38,0.49];
  const noise = cutoff.map(()=>new Float32Array(block));
  const smooth1 = new Float64Array(cutoff.length), smooth2 = new Float64Array(cutoff.length);
  const pre = rate/4, mouth = bodyAt ? new Float32Array(rate+pre) : null;
  let glottis = 0;
  controls(second-pre/rate, from, false);
  for (let start=-pre; start<rate; start+=block) {
    controls(second+(start+block)/rate, to, start+block>=0);
    for (let c=0; c<noise.length; c++) {
      for (let i=0; i<block; i++) {
        // Counter-based white noise, independent of render order.
        let x = second*rate+start+i+79193111*c;
        x = Math.imul(x ^ (x>>>16), 0x7feb352d);
        x = Math.imul(x ^ (x>>>15), 0x846ca68b);
        const white = (x ^ (x>>>16)) * 8.06549e-10;
        smooth1[c] += cutoff[c]*(white-smooth1[c]);
        smooth2[c] += cutoff[c]*(smooth1[c]-smooth2[c]);
        noise[c][i] = smooth2[c];
      }
    }
    if (mouth) {
      let sob = from[508], phase = from[509], sound = from[510], rough = from[511];
      const du = (to[508]-sob)/block;
      const dp = (to[509]-phase)/block, ds = (to[510]-sound)/block, dr = (to[511]-rough)/block;
      for (let i=0; i<block; i++) {
        const p = phase-Math.floor(phase);
        const closure = Math.exp(-p*10.7)-0.09346;
        const open = s(tau*p);
        glottis += 0.43*(0.42*open-0.93*closure-glottis);
        noise[3][i] = noise[3][i]*(1+rough*(0.59*open+closure)) + (sound*0.64+sob*0.88)*glottis;
        mouth[pre+start+i] = (sound*0.086+sob*0.215)*glottis;
        phase += dp; sound += ds; rough += dr; sob += du;
      }
    }
    for (let j=0, k=0; j<nf; j+=5,k++) {
      const src = noise[from[j]], damp = from[j+1];
      const internal = mouth && j>=mouthStart && j<mouthEnd;
      let l = low[k], b = mid[k], f = from[j+2], gl = from[j+3], gr = from[j+4];
      const df = (to[j+2]-f)/block, dl = (to[j+3]-gl)/block, dr = (to[j+4]-gr)/block;
      for (let i=0; i<block; i++) {
        l += f*b;
        b += f*(src[i]-l-damp*b);
        if (internal) {
          mouth[pre+start+i] += gl*b;
        } else if (start>=0) {
          left[start+i] += gl*b;
          right[start+i] += gr*b;
        }
        f += df; gl += dl; gr += dr;
      }
      low[k] = l; mid[k] = b;
    }
    if (start>=0) {
      for (let j=nf; j<end; j+=3) {
        let gl = from[j+1], gr = from[j+2];
        if (gl+gr+to[j+1]+to[j+2]<1e-8) continue;
        const dl = (to[j+1]-gl)/block, dr = (to[j+2]-gr)/block;
        const phase = tau*from[j], delta = tau*(to[j]-from[j])/block;
        const coef = 2*Math.cos(delta);
        let y = s(phase), prev = s(phase-delta);
        for (let i=start; i<start+block; i++) {
          left[i] += gl*y;
          right[i] += gr*y;
          const next = coef*y-prev;
          prev = y; y = next;
          gl += dl; gr += dr;
        }
      }
    }
    const swap = from; from = to; to = swap;
  }
  for (let i=0; i<rate; i++) {
    const t = second + i/rate;
    const gate = step(0,mouth?0.7:2.1,t) * (1-step(76.888,76.9,t));
    if (!mouth) {
      left[i] = gate * 0.91*Math.tanh(left[i]*1.16);
      right[i] = gate * 0.91*Math.tanh(right[i]*1.16);
      continue;
    }
    // Visor, collar, cheek pads and the far shell. Pre-roll also covers
    // all these short paths, so seeking never changes their phase.
    const q = pre+i;
    const near = mouth[q] + 0.12*mouth[q-16] - 0.09*mouth[q-35] + 0.067*mouth[q-95];
    const l = near + 0.12*mouth[q-47] - 0.095*mouth[q-83] + 0.074*mouth[q-156] + 0.04*mouth[q-292];
    const r = near + 0.11*mouth[q-52] - 0.098*mouth[q-76] + 0.068*mouth[q-143] + 0.043*mouth[q-310];
    left[i] = gate * 0.91*Math.tanh((left[i]+l)*1.16);
    right[i] = gate * 0.91*Math.tanh((right[i]+r)*1.16);
  }
  return [left, right];
}

function workerMain(render, rate, parts, bodyAt) {
  const done = new Uint8Array(parts);
  let next = 0, busy = false, remaining = parts;
  function pump() {
    if (!remaining) return;
    while (done[next]) next = (next+1)%parts;
    const channels = render(next, rate, bodyAt);
    done[next] = 1;
    remaining--;
    self.postMessage({index: next, channels}, channels.map(c=>c.buffer));
    if (remaining) setTimeout(pump, 0);
  }
  self.onmessage = ({data}) => {
    next = data;
    if (!busy) { busy = true; pump(); }
  };
}

export class Score {
  constructor(view = 'astronaut') {
    this.bodyAt = view === 'original' ? null : vitals;
    this.volume = 0.75;
    this.position = 0;
    this.parts = new Array(PARTS);
    this.ready = new Promise(resolve => { this.resolve = resolve; });
    this.count = 0;
  }
  prepare(index = 0) {
    if (this.disposed || this.count === PARTS) return;
    this.next = index;
    if (this.worker) { this.worker.postMessage(index); return; }
    if (this.fallback) return;
    const receive = ({index, channels}) => {
      if (this.disposed || this.parts[index]) return;
      if (typeof AudioBuffer === 'function') {
        const buf = new AudioBuffer({numberOfChannels: 2, length: RATE, sampleRate: RATE});
        buf.copyToChannel(channels[0], 0);
        buf.copyToChannel(channels[1], 1);
        this.parts[index] = buf;
      } else this.parts[index] = channels;
      if (this.run?.gate) this.schedule(index);
      if (++this.count === PARTS) {
        this.worker?.terminate();
        this.worker = null;
        this.resolve();
      }
    };
    const fallback = () => {
      this.worker?.terminate();
      this.worker = null;
      if (this.disposed || this.fallback) return;
      this.fallback = true;
      const pump = () => {
        if (this.disposed || this.count === PARTS) return;
        while (this.parts[this.next]) this.next = (this.next+1)%PARTS;
        receive({index: this.next, channels: renderSecond(this.next, RATE, this.bodyAt)});
        if (this.count < PARTS) setTimeout(pump, 0);
      };
      setTimeout(pump, 0);
    };
    try {
      const js = `(${workerMain})(${renderSecond},${RATE},${PARTS},${this.bodyAt})`;
      const url = URL.createObjectURL(new Blob([js], {type:'text/javascript'}));
      try { this.worker = new Worker(url); }
      finally { URL.revokeObjectURL(url); }
      this.worker.onmessage = ({data}) => receive(data);
      this.worker.onerror = fallback;
      this.worker.postMessage(index);
    } catch { fallback(); }
  }
  schedule(index) {
    const {ctx, run} = this;
    const start = run.origin+index/run.rate, now = ctx.currentTime;
    if (now>=start+1/run.rate) return;
    const source = ctx.createBufferSource();
    source.buffer = this.parts[index];
    source.playbackRate.value = run.rate;
    source.connect(run.gate);
    const when = Math.max(start, now);
    if (when < run.first) {
      run.first = when;
      run.gate.gain.cancelScheduledValues(now);
      run.gate.gain.setValueAtTime(0, when);
      run.gate.gain.linearRampToValueAtTime(1, when+0.008);
    }
    // Web Audio takes an offset in the source buffer's own seconds.
    source.start(when, (when-start)*run.rate);
    run.sources.add(source);
    source.onended = () => {
      run.sources.delete(source);
      if (this.run!==run && !run.sources.size) run.gate.disconnect();
    };
  }
  time() {
    const r = this.run;
    if (!r || r.origin===null) return this.position;
    const now = this.ctx ? this.ctx.currentTime : performance.now()/1000;
    return Math.max(this.position, (now-r.origin)*r.rate);
  }
  async play(t = 0, rate = 1) {
    this.pause();
    t = Math.round(Math.max(0, Number(t)||0)*RATE)/RATE;
    this.position = t;
    const run = {rate, origin: null, first: Infinity, sources: new Set()};
    this.run = run;
    if (!this.ctx) {
      const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Context) {
        run.origin = performance.now()/1000-t/rate;
        return true;
      }
      try { this.ctx = new Context({sampleRate: RATE, latencyHint: 'interactive'}); }
      catch { this.ctx = new Context(); }
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);
    }
    const ctx = this.ctx;
    if (ctx.state !== 'running') await ctx.resume();
    if (this.run!==run) return false;
    // Continue the same clock through the final silent hold.
    run.origin = ctx.currentTime-t/rate;
    if (t>=PARTS) return true;
    this.prepare(Math.floor(t));
    run.gate = ctx.createGain();
    run.gate.connect(this.master);
    for (let n=Math.floor(t); n<PARTS; n++) if (this.parts[n]) this.schedule(n);
    return true;
  }
  pause() {
    if (!this.run) return;
    this.position = this.time();
    const {gate, sources} = this.run;
    this.run = null;
    if (!gate) return;
    const now = this.ctx.currentTime;
    if (!sources.size) { gate.disconnect(); return; }
    gate.gain.cancelScheduledValues(now);
    gate.gain.setTargetAtTime(0, now, 0.00085);
    for (const source of sources) source.stop(now+0.006);
  }
  setVolume(value) {
    this.volume = Math.max(0, Math.min(1, value));
    if (this.master) this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.009);
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.pause();
    this.worker?.terminate();
    this.worker = null;
    this.parts.length = 0;
    if (this.ctx) setTimeout(() => this.ctx.close().catch(() => {}), 18);
  }
  async wav() {
    if (!this.run?.gate) this.prepare(0);
    await this.ready;
    // Always export the original master. The user's listening level is local.
    const bytes = RATE*LENGTH*4;
    const data = new DataView(new ArrayBuffer(44+bytes));
    const write = (offset, s) => {
      for (let i=0; i<s.length; i++) data.setUint8(offset+i, s.charCodeAt(i));
    };
    write(0,'RIFF'); data.setUint32(4,36+bytes,true); write(8,'WAVEfmt ');
    data.setUint32(16,16,true); data.setUint16(20,1,true); data.setUint16(22,2,true);
    data.setUint32(24,RATE,true); data.setUint32(28,RATE*4,true);
    data.setUint16(32,4,true); data.setUint16(34,16,true);
    write(36,'data'); data.setUint32(40,bytes,true);
    let offset = 44;
    for (let n=0; n<PARTS; n++) {
      const buf = this.parts[n];
      const [l,r] = Array.isArray(buf) ? buf : [buf.getChannelData(0), buf.getChannelData(1)];
      for (let i=0; i<RATE; i++) {
        data.setInt16(offset, Math.round(32767*l[i]), true);
        data.setInt16(offset+2, Math.round(32767*r[i]), true);
        offset += 4;
      }
      if (n%12===11) await new Promise(resolve => setTimeout(resolve,0));
    }
    return new Blob([data.buffer], {type:'audio/wav'});
  }
}
