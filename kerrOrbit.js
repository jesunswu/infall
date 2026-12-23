// All 4-vectors use ingoing (v, x, theta, psi). Velocities are per d(tau/tg).
// The only quantities in seconds here are the arguments to sample and event times.
const { sin, cos, sqrt, exp, log, PI } = Math;
export const tg = 19.70196379056507;
const ell = 1.16, x0 = 68, xCut = .8;

// Symmetric metric and its two nonzero partial derivatives in row-major order.
function geometry(x, theta, a, g, dx, dt, gi) {
  const s = sin(theta), c = cos(theta), ss = s*s, dst = 2*s*c;
  const aa = a*a, b = x*x + aa, sigma = x*x + aa*c*c;
  const H = 2*x/sigma, Hx = (2 - 2*x*H)/sigma, Ht = H*aa*dst/sigma;
  g[0] = H-1; g[1] = g[4] = 1; g[3] = g[12] = -a*H*ss;
  g[7] = g[13] = -a*ss; g[10] = sigma; g[15] = ss*(b + aa*H*ss);
  if (!dx) return;
  dx[0] = Hx; dx[3] = dx[12] = -a*Hx*ss;
  dx[10] = 2*x; dx[15] = ss*(2*x + aa*Hx*ss);
  dt[0] = Ht; dt[3] = dt[12] = -a*(Ht*ss + H*dst);
  dt[7] = dt[13] = -a*dst; dt[10] = -aa*dst;
  dt[15] = dst*(b + 2*aa*H*ss) + aa*Ht*ss*ss;
  gi[0] = aa*ss/sigma; gi[1] = gi[4] = b/sigma;
  gi[3] = gi[12] = gi[7] = gi[13] = a/sigma;
  gi[5] = (b - 2*x)/sigma; gi[10] = 1/sigma; gi[15] = 1/(sigma*ss);
}

export function metricAt(x, theta, spin = .9) {
  const g = new Float64Array(16);
  geometry(x, theta, spin, g);
  return g;
}

export function inner(g, a, b) {
  let d = 0;
  for (let i = 0; i < 4; ++i) {
    let k = i << 2;
    d += a[i]*(g[k]*b[0] + g[k+1]*b[1] + g[k+2]*b[2] + g[k+3]*b[3]);
  }
  return d;
}

// dE/ds = -Gamma(X', E), evaluated using first metric derivatives without a
// coordinate singularity at Delta=0. 'start' indexes E in the full RK state.
function transport(X, E, start, out, dx, dt, gi, t) {
  let rx = 0, rt = 0;
  for (let i = 0; i < 4; ++i) {
    let A = 0, B = 0, C = 0, D = 0;
    for (let j = 0; j < 4; ++j) {
      const k = 4*i+j;
      A += dx[k]*E[start+j]; B += dt[k]*E[start+j];
      C += dx[k]*X[j]; D += dt[k]*X[j];
    }
    rx += X[i]*A; rt += X[i]*B;
    t[i] = X[1]*A + X[2]*B + E[start+1]*C + E[start+2]*D;
  }
  t[1] -= rx; t[2] -= rt;
  for (let i = 0; i < 4; ++i) {
    const j = i << 2;
    out[start+i] = -.5*(gi[j]*t[0] + gi[j+1]*t[1] + gi[j+2]*t[2] + gi[j+3]*t[3]);
  }
}

export function parallelDerivative(event, E, spin = event.spin ?? .9) {
  const [g, dx, dt, gi] = Array.from({length:4}, () => new Float64Array(16));
  geometry(event.x, event.theta, spin, g, dx, dt, gi);
  const result = [];
  transport(event.u, E, 0, result, dx, dt, gi, []);
  return result;
}

function orthogonalize(g, u, e1, e2, e3) {
  // Fix the radial axis first, then the spin pole, then the right-handed
  // azimuthal axis. At later times use precisely the transported vectors.
  const axes = [u, e3, e2, e1];
  for (let i = 1; i < 4; ++i) {
    const e = axes[i];
    for (let j = 0; j < i; ++j) {
      const p = axes[j], c = (j === 0 ? -1 : 1)*inner(g, e, p);
      for (let k = 0; k < 4; ++k) e[k] -= c*p[k];
    }
    const scale = 1/sqrt(inner(g, e, e));
    for (let k = 0; k < 4; ++k) e[k] *= scale;
  }
}

export function buildOrbit(spin = .9, options = {}) {
  if (!(Math.abs(spin) < 1)) throw RangeError('Expected subextremal Kerr spin');
  const a = spin, aa = a*a, xH = 1 + sqrt(1-aa), xInner = 2-xH;
  const sign = (options.mirror ?? (a < 0)) ? -1 : 1;
  const Lz = sign*ell*cos(.094)*cos(.105), Q = ell*ell - Lz*Lz;
  // Only the matched Schwarzschild benchmark requests the legacy polar sign.
  const theta0 = PI/2 - .094, p0 = (options.legacyInclination ? 1 : -1)*ell*sin(.105);
  // Integrate in s = log(x0/x). Save function and first derivative at each
  // knot for cubic Hermite inversion, never interpolate a table of cue times.
  const span = log(x0/xCut), N = Math.ceil((options.resolution ?? 768)*span);
  if (!Number.isSafeInteger(N) || N < 2) throw RangeError('Orbit resolution');
  const h = span/N, size = 17, row = 2*size;
  const table = new Float64Array((N+1)*row);
  const [g, dx, dt, gi] = Array.from({length:4}, () => new Float64Array(16));
  const X = new Float64Array(4), tmp = new Float64Array(4);
  function velocity(x, th, p, u) {
    const s = sin(th), c = cos(th), ss = s*s, sigma = x*x + aa*c*c;
    const b = x*x + aa, P = b - a*Lz, D = x*x + (Lz-a)**2 + Q;
    // Expand P^2-Delta*D to avoid subtracting terms of order x^4 at entry.
    const R = 2*x*x*x - ell*ell*x*x + 2*x*((Lz-a)**2 + Q) - aa*Q;
    const dr = sqrt(R), W = D/(P+dr), B = Lz-a*ss;
    u[0] = (a*B+b*W)/sigma; u[1] = -dr/sigma;
    u[2] = p/sigma; u[3] = (B/ss + a*W)/sigma;
    return x/dr;
  }
  // State = [proper seconds, theta, p_theta, v, psi, e1, e2, e3].
  function slope(s, z, d) {
    const x = x0*exp(-s), theta = z[1], p = z[2];
    geometry(x, theta, a, g, dx, dt, gi);
    const dl = velocity(x, theta, p, X), scale = dl*g[10];
    for (let j = 0; j < 4; ++j) X[j] *= scale;
    d[0] = tg*scale; d[1] = X[2]; d[2] = dl*Lz*Lz*cos(theta)/sin(theta)**3;
    d[3] = X[0]; d[4] = X[3];
    for (let j = 5; j < size; j += 4) transport(X, z, j, d, dx, dt, gi, tmp);
  }

  // At fixed Kerr-Schild time v-x, use the outgoing coordinate radial
  // (1,1,0,0). Project +Y in its meridian and +psi (+X at entry) into the
  // same local rest space. The subsequent transport is free of camera roll.
  const u0 = [], e3 = [1,1,0,0], e2 = [cos(theta0),cos(theta0),-sin(theta0)/x0,0], e1 = [0,0,0,1];
  geometry(x0, theta0, a, g);
  velocity(x0, theta0, p0, u0);
  orthogonalize(g, u0, e1, e2, e3);
  const z = new Float64Array([0,theta0,p0,0,0,...e1,...e2,...e3]);
  const [a1,a2,a3,a4,y,err] = Array.from({length:6}, () => new Float64Array(size));
  for (let i = 0; i <= N; ++i) {
    const s = i*h;
    slope(s, z, a1);
    table.set(z, row*i); table.set(a1, row*i+size);
    if (i === N) break;
    for (let j = 0; j < size; ++j) y[j] = z[j] + .5*h*a1[j];
    slope(s + .5*h, y, a2);
    for (let j = 0; j < size; ++j) y[j] = z[j] + .5*h*a2[j];
    slope(s + .5*h, y, a3);
    for (let j = 0; j < size; ++j) y[j] = z[j] + h*a3[j];
    slope(s+h, y, a4);
    for (let j = 0; j < size; ++j) {
      const d = h*(a1[j] + 2*(a2[j]+a3[j]) + a4[j])/6 - err[j], sum = z[j]+d;
      err[j] = sum-z[j]-d; z[j] = sum;
    }
  }
  function evalAt(k, f) {
    return table[k] + f*f*(3-2*f)*(table[k+row]-table[k])
      + h*f*(1-f)*((1-f)*table[k+size] - f*table[k+row+size]);
  }
  function atX(x) {
    if (!(x >= xCut && x <= x0)) throw RangeError('Radius outside recorded worldline');
    const i = log(x0/x)/h, l = Math.min(N-1,Math.floor(i));
    return evalAt(l*row,i-l);
  }
  const tCut = table[row*N];
  function sample(globalSec, raw = false) {
    if (!Number.isFinite(globalSec)) throw TypeError('Expected finite proper seconds');
    globalSec = Math.max(0, Math.min(globalSec, tCut));
    let lo = 0, hi = N;
    while (hi-lo > 1) {
      const i = (lo+hi) >>> 1;
      if (table[row*i] > globalSec) hi = i; else lo = i;
    }
    const k = lo*row, dT = table[k+row]-table[k];
    let f = (globalSec-table[k])/dT;
    for (let i = 0; i < 2; ++i) {
      const d = 6*f*(1-f)*dT + h*((1-f)*(1-3*f)*table[k+size] + f*(3*f-2)*table[k+row+size]);
      f -= (evalAt(k,f)-globalSec)/d;
    }
    const x = globalSec === tCut ? xCut : x0*exp(-h*(lo+f));
    const theta = evalAt(k+1,f), pTheta = evalAt(k+2,f);
    const v = evalAt(k+3,f), phiIn = evalAt(k+4,f);
    const axis = i => [evalAt(k+i,f),evalAt(k+i+1,f),evalAt(k+i+2,f),evalAt(k+i+3,f)];
    const u = [], e1 = axis(5), e2 = axis(9), e3 = axis(13);
    velocity(x, theta, pTheta, u);
    if (!raw) {
      geometry(x, theta, a, g);
      orthogonalize(g, u, e1, e2, e3);
    }
    return {globalSec, x, theta, pTheta, v, phiIn, spin, u, e1, e2, e3};
  }
  let lo = xH, hi = 2;
  for (let i = 0; i < 45; i++) {
    const x = (lo+hi)/2, theta = sample(atX(x)).theta;
    if (x > 1+sqrt(1-aa*cos(theta)**2)) hi=x; else lo=x;
  }
  const xErgo = (lo+hi)/2;
  return Object.freeze({spin, Lz, Q, xH, xInner, xCut, xErgo, atX, sample, size:N+1,
    offset:atX(20), tErgo:atX(xErgo), tH:atX(xH), tInside:atX(1), tCut});
}

export const kerrOrbit = buildOrbit();
