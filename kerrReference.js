// Independent double-precision ray reference in Cartesian ingoing Kerr-Schild
// coordinates. This kernel does not use the shader's separated potentials,
// turning-point integration, Mino time or angular coordinates to propagate rays.
// Our Hamiltonian momentum p is FUTURE-directed. The affine step points into
// the past. Cartesian KS time t = v - r and the spin pole is +Y.
import { inner, metricAt } from './kerrOrbit.js';
const { sin, cos, sqrt, abs, atan2, acos, max, min } = Math;
const norm = v => sqrt(v[0]*v[0]+v[1]*v[1]+v[2]*v[2]);

export function localSight(event, k, spin = event.spin ?? .9) {
  const g = metricAt(event.x,event.theta,spin), omega = -inner(g,event.u,k);
  const n = [event.e1,event.e2,event.e3].map(e => -inner(g,k,e)/omega);
  return { n, omega };
}

export function progradeISCO(spin) {
  const a = abs(spin);
  const z = 1 + Math.cbrt(1-a*a)*(Math.cbrt(1+a)+Math.cbrt(1-a));
  const w = sqrt(3*a*a + z*z);
  return 3 + w - sqrt((3-z)*(3+z+2*w));
}

// Solve the oblate spheroidal radius equation. The second form avoids
// cancellation when the Cartesian radius drops below a inside the horizon.
function radius(y, aa) {
  const d = y[0]*y[0]+y[1]*y[1]+y[2]*y[2]-aa;
  const b = sqrt(d*d+4*aa*y[1]*y[1]);
  return sqrt(d < 0 ? 2*aa*y[1]*y[1]/(b-d) : .5*(d+b));
}

// y = (X,Y,Z, p_X,p_Y,p_Z, v). l is the future ingoing Kerr-Schild
// covector (1, sin(theta) sin(psi), cos(theta), sin(theta) cos(psi)).
// 2 H = p.p - E^2 - F (E + l.p)^2, F = 2r/Sigma. Since p_t=-E is
// conserved, its Hamilton equation is omitted. v evolves along the ray.
function deriv(y, d, a, E) {
  const aa = a*a, x = y[0], z = y[2], px = y[3], py = y[4], pz = y[5];
  const r = radius(y,aa), b = r*r+aa, c = y[1]/r, sig = r*r+aa*c*c;
  const lx = (r*x-a*z)/b, lz = (r*z+a*x)/b;
  const A = E+lx*px+c*py+lz*pz, F = 2*r/sig, FA = F*A;
  const X = FA*lx-px, Y = FA*c-py, Z = FA*lz-pz;
  const rx = r*x/sig, ry = b*c/sig, rz = r*z/sig;
  d[0] = X; d[1] = Y; d[2] = Z;
  const Ar = ((x-2*r*lx)*px + (z-2*r*lz)*pz)/b - c*py/r;
  const h = A*A/(sig*sig), D = -(3*aa*c*c-r*r)*h - FA*Ar;
  d[3] = D*rx - FA*(r*px+a*pz)/b;
  d[4] = D*ry - FA*py/r + 2*aa*c*h;
  d[5] = D*rz - FA*(r*pz-a*px)/b;
  d[6] = rx*X + ry*Y + rz*Z - E-FA;
}

// Fifth-order Dormand-Prince step. Refine by halving the dimensionless step
// cap (in units of the local radius / momentum scale). No sign choices occur
// at radial/latitude extrema or when changing hemispheres.
function advance(y, h, result, a, E, scratch) {
  const k1 = scratch[0], k2 = scratch[1], k3 = scratch[2];
  const k4 = scratch[3], k5 = scratch[4], k6 = scratch[5], v = scratch[6];
  for(let i=0;i<7;++i) v[i] = y[i] + h*.2*k1[i];
  deriv(v,k2,a,E);
  for(let i=0;i<7;++i) v[i] = y[i] + h*(.075*k1[i]+.225*k2[i]);
  deriv(v,k3,a,E);
  for(let i=0;i<7;++i) v[i] = y[i] + h*(44/45*k1[i]-56/15*k2[i]+32/9*k3[i]);
  deriv(v,k4,a,E);
  for(let i=0;i<7;++i) v[i] = y[i] + h*(19372/6561*k1[i]-25360/2187*k2[i]+64448/6561*k3[i]-212/729*k4[i]);
  deriv(v,k5,a,E);
  for(let i=0;i<7;++i) v[i] = y[i] + h*(9017/3168*k1[i]-355/33*k2[i]+46732/5247*k3[i]+49/176*k4[i]-5103/18656*k5[i]);
  deriv(v,k6,a,E);
  for(let i=0;i<7;++i) result[i] = y[i] + h*(35/384*k1[i]+500/1113*k3[i]+125/192*k4[i]-2187/6784*k5[i]+11/84*k6[i]);
}

function check(y, r, a, E, L, Q, audit, step) {
  const aa = a*a, b = r*r+aa, c = y[1]/r, sig = r*r+aa*c*c;
  const lx = (r*y[0]-a*y[2])/b, lz = (r*y[2]+a*y[0])/b;
  const s = sqrt(lx*lx+lz*lz), sp = s ? lx/s : 0, cp = s ? lz/s : 1;
  const px = y[3], py = y[4], pz = y[5];
  const lp = lx*px+c*py+lz*pz, F = 2*r/sig;
  const p2 = px*px+py*py+pz*pz, metricTerm = F*(E+lp)**2;
  const qx = r*sp+a*cp, qz = r*cp-a*sp;
  const polar = c*(qx*px+qz*pz)-r*s*py;
  const axial = qz*px-qx*pz;
  // Independent future root of the null constraint, rather than reporting
  // the input E itself. Q is reconstructed from the full Cartesian momentum.
  const est = (sqrt(max(0,(1+F)*p2-F*lp*lp))-F*lp)/(1+F);
  const carter = polar*polar + c*c*(axial*axial-aa*est*est);
  const values = [
    abs(p2-E*E-metricTerm)/max(1e-30,p2+E*E+metricTerm),
    abs(E-est)/max(1,abs(E)), abs(y[2]*px-y[0]*pz-L)/max(1,abs(L)),
    abs(carter-Q)/max(1,abs(Q))
  ];
  for(let i=0;i<4;i++) if(values[i]>audit.max[i]){
    audit.max[i]=values[i]; audit.at[i]={step,x:r};
  }
  audit.minSinTheta = min(audit.minSinTheta,s);
}

function diskCrossing(y, next, h, a, E, L, scratch, event, innerX, outerX) {
  // Safeguarded Newton on Y(lambda)=0, with a fresh RK step from the knot.
  const z = scratch[7], slope = scratch[8];
  let lo = 0, hi = h, t = h*y[1]/(y[1]-next[1]);
  for(let j=0;j<18;j++){
    advance(y,t,z,a,E,scratch);
    if(abs(z[1]) <= 4e-14*max(1,abs(y[1]))) break;
    if ((z[1]>0)===(y[1]>0)) lo=t; else hi=t;
    deriv(z,slope,a,E);
    const t1 = t-z[1]/slope[1];
    t = (t1>lo && t1<hi) ? t1 : .5*(hi+lo);
  }
  const x = radius(z,a*a);
  if(x < innerX || x > outerX) return null;
  const phiIn = atan2(x*z[0]-a*z[2],x*z[2]+a*z[0]);
  const omega0 = (a < 0 ? -1 : 1)/(x*sqrt(x));
  const g = sqrt(1-3/x+2*a*omega0)/((1+a*omega0)*E-omega0*L);
  return {x,phiIn,v:z[6],g,delay:event.v-z[6]};
}

export function traceRay(event, n, spin = event.spin ?? .9, options = {}) {
  const a = spin, aa = a*a, s = sin(event.theta), c = cos(event.theta);
  const r0 = event.x, sp = sin(event.phiIn), cp = cos(event.phiIn);
  const unit = 1/norm(n), step = options.step ?? .04;
  const maxSteps = options.maxSteps ?? 6144, boundary = options.boundary ?? 16384;
  const innerX = options.innerX ?? progradeISCO(a), outerX = options.outerX ?? 40;
  const disk = options.disk !== false;
  if (!(r0>0 && aa<1 && Number.isFinite(unit) && unit>0 && step>0 && step<=.25 && boundary>max(r0,outerX))) {
    return {status:'invalid',reason:'parameters',direction:null,g:null,hits:[],steps:0};
  }
  const k = event.u.map((v,i)=>v-unit*(event.e1[i]*n[0]+event.e2[i]*n[1]+event.e3[i]*n[2]));
  const sig = r0*r0+aa*c*c, A = k[0]-a*s*s*k[3], F = 2*r0/sig;
  const E = k[0]-k[1]-F*A, b = r0*r0+aa;
  const L = s*s*(b*k[3]-a*(k[1]+F*A)), pTheta = sig*k[2];
  const Q = pTheta*pTheta + c*c*((L/s)**2-aa*E*E), K = Q + (L-a*E)**2;
  const xH = 1+sqrt(1-aa), PH = 2*xH*E-a*L;
  const hits = [], audit = options.audit ? {max:[0,0,0,0],at:[null,null,null,null],minSinTheta:1} : null;
  let steps = 0, radialTurns = 0, polarTurns = 0, r = r0, prevDr = 0, prevMu = 0;
  const result = (status,reason,direction=null) => ({status,reason,E,L,Q,K,direction,
    g:status==='sky'?1/E:null,hits,steps,radialTurns,polarTurns,xEnd:r,audit});
  if(!Number.isFinite(E+L+Q+K+event.v+sp)) return result('invalid','initial data');
  // Only this asymptotic exterior supplies background. Between the horizons,
  // PH <= 0 approaches the past boundary at v -> -infinity. No disk is inside H.
  if (r <= xH+1e-12 && PH <= 1e-13) return result('noSky','past horizon');
  if (E <= 0 && (!disk || innerX >= 2)) return result('noSky','nonpositive E');
  const ax = r*sp+a*cp, az = r*cp-a*sp;
  const V = k[1]+F*A;
  let y = new Float64Array([s*ax,r*c,s*az,
    V*s*sp + c*ax*k[2] + s*az*k[3], V*c-r*s*k[2],
    V*s*cp + c*az*k[2] - s*ax*k[3], event.v]);
  let next = new Float64Array(7);
  const scratch = Array.from({length:9}, () => new Float64Array(7));
  const d = scratch[0];
  // No outside-to-outside radial minimum is possible inside the innermost
  // spherical photon orbit. Stop the *inward past* branch only after the
  // last possible disk contact. Never use this termination inside H.
  const minOrbit = 2*(1+cos(2*acos(-abs(a))/3));
  const stop = min(minOrbit,innerX);
  // A ray on an inner allowed island cannot reach either light source if
  // the radial potential is negative at a separating radius. This also
  // avoids integrating an unbounded momentum towards the past horizon.
  if(r < stop && (E*(stop*stop+aa)-a*L)**2 < (stop*stop-2*stop+aa)*K){
    return result('noSky','radial barrier');
  }
  while(steps <= maxSteps) {
    r = radius(y,aa);
    deriv(y,d,a,E);
    const mu = y[1]/r, sigma = r*r+aa*mu*mu;
    const dr = (r*(y[0]*d[0]+y[2]*d[2]) + (r*r+aa)*mu*d[1])/sigma;
    const dMu = d[1]-mu*dr;
    if(!Number.isFinite(dr+dMu+y[6])) return result('invalid','nonfinite derivative');
    if(abs(dr)>1e-12){
      if (prevDr*dr < 0) radialTurns++;
      prevDr=dr;
    }
    if(abs(r*dMu)>1e-10){
      if (prevMu*dMu < 0) polarTurns++;
      prevMu=dMu;
    }
    if (audit) check(y,r,a,E,L,Q,audit,steps);
    if(r > xH && r < stop && dr < 0) return result('noSky','captured');
    if(r >= boundary && dr > 0 && E > 0) {
      // For a future incoming photon Cartesian KS momentum becomes constant
      // as r -> infinity. Continue the outer segment ballistically. Repeating
      // with a larger boundary measures the remaining deflection directly.
      const q = -1/sqrt(y[3]*y[3]+y[4]*y[4]+y[5]*y[5]);
      return result('sky','infinity',[q*y[3],q*y[4],q*y[5]]);
    }
    if(steps===maxSteps) break;
    const momentum = sqrt(y[3]*y[3]+y[4]*y[4]+y[5]*y[5]);
    const h = step*r/max(momentum,abs(E),sqrt(d[0]*d[0]+d[1]*d[1]+d[2]*d[2]));
    advance(y,h,next,a,E,scratch);
    if (disk && ((y[1] > 0 && next[1] <= 0) || (y[1] < 0 && next[1] >= 0))) {
      const hit = diskCrossing(y,next,h,a,E,L,scratch,event,innerX,outerX);
      if (hit) hits.push(hit);
    }
    const old = y; y = next; next = old;
    steps++;
  }
  return result('unresolved','step budget');
}
