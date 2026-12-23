import {
  BackSide, BoxGeometry, CubeCamera, CubeTexture, Data3DTexture, DataTexture,
  FloatType, GLSL3, LinearFilter, LinearMipmapLinearFilter, Mesh, NearestFilter,
  NoBlending, RawShaderMaterial, RepeatWrapping, RGBFormat, UnsignedInt101111Type,
  WebGLCubeRenderTarget
} from 'three';

// The far field is evaluated only at startup. A volume sampled on the unit
// sphere keeps the dust continuous across the poles and all six cube faces.
const skyBake = /* glsl */`
precision highp float;
precision highp int;
uniform highp sampler3D skyClouds;
uniform float skyEncoding;
in vec3 skyWorld;
out vec4 skyColor;

vec4 skyNoise(vec3 p) {
  return textureLod(skyClouds, p / 96.0, 0.0) * 2.0 - 1.0;
}

vec4 skyTurbulence(vec3 p) {
  const mat3 twist = mat3(0.0,0.8,0.6, -0.8,0.36,-0.48, -0.6,-0.48,0.64);
  vec4 a = vec4(0.);
  float amp = 1.;
  for(int k = 0; k < 7; ++k) {
    a += amp * skyNoise(p);
    p = 2.06 * (twist * p) + vec3(17.16,39.71,20.87);
    amp *= 0.627;
  }
  return a;
}

// Exponential stellar disc, dust lanes and a compact bulge, seen obliquely.
vec3 skyGalaxy(vec3 d, vec3 axis, float radius, float flatten, vec2 rotation, float winding) {
  vec3 c = normalize(axis);
  if(dot(c,d) < 1. - 3.2*radius*radius) return vec3(0.);
  vec3 x = normalize(cross(c,vec3(0,1,0)));
  vec2 uv = vec2(dot(x,d),dot(cross(x,c),d)) / radius;
  uv = mat2(rotation.x,-rotation.y,rotation.y,rotation.x)*uv;
  uv.y *= flatten;
  float r = length(uv);
  vec4 n = skyTurbulence(d*240.);
  float a = atan(uv.y,uv.x+1e-8) - winding*log(r+.1) + n.x*.72;
  float arms = pow(.5+.5*cos(2.*a),3.);
  float disk = exp(-3.15*r) * (1.-smoothstep(1.,2.4,r));
  float cloud = exp2(n.z*1.35);
  vec3 body = mix(vec3(.026,.026,.028),vec3(.051,.073,.10),arms) * disk * cloud;
  uv.y /= flatten*.69;
  float h = length(uv);
  body += vec3(1.,.76,.48) * (.16*exp(-12.*h)+.017*exp(-4.*h));
  body *= 1.-.61*pow(.5+.5*cos(2.*a-1.53),5.)*smoothstep(.06,.3,r);
  return body + vec3(.23,.211,.17)*exp(-37.*h);
}

// Independent sub-resolution stars. Correct texel count per steradian for
// the cube's area element so denser cube corners do not become brighter.
vec3 skyFaint(vec3 d, float density) {
  uvec3 q = floatBitsToUint(d);
  uint h = (q.x*2146131005u) ^ (q.y*2221713035u) ^ (q.z*2229131989u);
  h ^= h >> 16u;
  h *= 2246822519u;
  h ^= h >> 13u;
  vec3 v = vec3(h&65535u, (h>>16u)&255u, h>>24u) / vec3(65535.,255.,255.);
  float cosAxis = max(max(abs(d.x),abs(d.y)),abs(d.z));
  float jac = cosAxis*cosAxis*cosAxis;
  float p = density * jac;
  float lum = max(0., 1.-v.x/p);
  vec3 tint = mix(vec3(.56,.76,1.),vec3(1.,.76,.52), v.y*v.y);
  return tint * (.0018*lum+.044*pow(lum,7.)) / jac;
}

void main() {
  vec3 d = normalize(skyWorld);
  const vec3 pole = normalize(vec3(-.8,1.,.49));
  float latitude = dot(d, pole);
  float bulge = exp(5.5*(dot(d,normalize(vec3(-.89,-.21,-1.)))-1.));
  float outer = exp(8.*(dot(d,normalize(vec3(.25,-.29,1.)))-1.));
  vec3 p = d + .046*skyNoise(d*4.3).xyz + .009*skyNoise(d*20.4).yzx;
  vec4 vapor = skyTurbulence(p*5.9);
  vec4 cloud = skyTurbulence(p*21. + vec3(43.7,5.2,30.));
  vec4 knots = skyTurbulence(p*70. - .94*cloud.gba);

  // A thin layer of young blue stars embedded in an older, broader disc.
  float b = latitude + .028*vapor.b + .011*cloud.r;
  float thickness = .081 + .047*bulge + .024*outer + .022*vapor.r;
  float body = exp(-abs(b)/thickness);
  float arms = exp(-abs(b+.022*vapor.r)/.066);
  float clump = exp2(1.29*vapor.g + .75*cloud.b + .44*knots.a);
  float lane = latitude + .055*vapor.r + .021*cloud.a + .010*knots.b;
  float tau = exp(-abs(lane)/.052) * 2.75 + .42*body;
  tau *= exp2(1.41*vapor.a + 1.46*cloud.r + .8*knots.g);
  tau += exp(-abs(b)/.20) * .41*exp2(1.77*cloud.g + 1.31*knots.r);

  vec3 blue = vec3(.31,.638,1.);
  vec3 old = vec3(1.,.757,.513);
  vec3 stars = (blue*(1.+.31*outer)+old*bulge*.59) * body*.033;
  stars += blue*.040*arms*clump;
  stars += old*.021*bulge*exp(-abs(latitude+.017)/.149);
  stars *= exp2(.86*vapor.r + .51*cloud.a + .37*knots.g);
  vec3 trans = exp(-vec3(.79,.93,1.13)*tau);
  vec3 col = stars * trans;
  col += vec3(.29,.61,.99)*.0068*exp(-abs(b)/.204)*exp2(vapor.b+.71*cloud.b);
  col += vec3(.00042,.00068,.00122) * (.92+.29*vapor.g);
  col += skyFaint(d, .017+min(.69,10.3*col.g));

  col += .78*skyGalaxy(d, vec3(.375,.181,-1.), .043, 2.7, vec2(.857,-.515), 2.16);
  col += .38*skyGalaxy(d, vec3(-.29,-.44,-1.), .014, 1.6, vec2(.71,.704), -1.73);
  col += .66*skyGalaxy(d, vec3(-1.,.183,.086), .041, 1.73, vec2(.63,.777), 2.96);
  col += .57*skyGalaxy(d, vec3(-.357,.263,1.), .027, 4.2, vec2(.951,.309), -2.);
  col += .54*skyGalaxy(d, vec3(1.,-.051,.096), .023, 1.24, vec2(.962,-.273), 1.95);
  col += .55*skyGalaxy(d, vec3(.17,1.,.23), .038, 3.8, vec2(.792,.61), -1.9);
  if(skyEncoding > 0.) col = sqrt(col);
  skyColor = vec4(col,1.);
}
`;

function skyRandom() {
  let seed = 0x6ab515da;
  return () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  };
}

// Each lookup texel holds a nearby star's exact unit vector, flux and colour
// index, rather than a rasterized spot. The lensed image can resolve these
// stars even at extreme magnification. Project across adjacent faces too.
function skyCatalog(size, count, bright, random, catalog) {
  const faces = Array.from({length: 6}, () => new DataTexture(new Float32Array(size*size*4),size,size));
  const half = size*.5;
  const scale = bright ? .022 : .004;
  for(let k = 0; k < count; k++) {
    const y = random()*2-1;
    const angle = Math.PI*2*random();
    const r = Math.sqrt(1-y*y), x = r*Math.cos(angle), z = r*Math.sin(angle);
    const temp = Math.floor(127*random());
    const power = bright ? .087+.91*Math.pow(random(),10) : .015+.97*Math.pow(random(),7);
    if(catalog)catalog.push({id:k,temp,power,direction:[x,y,z].map(Math.fround)});
    for(let f=0; f<6; f++) {
      const h = f===0 ? x : f===1 ? -x : f===2 ? y : f===3 ? -y : f===4 ? z : -z;
      if(h<.54) continue;
      const a = f===0 ? -z : f===1 ? z : f===5 ? -x : x;
      const b = f===2 ? z : f===3 ? -z : -y;
      const u = (a/h+1)*half, v = (b/h+1)*half;
      const rad = scale*half/(h*h);
      const data = faces[f].image.data;
      for(let j=Math.max(0,Math.floor(v-rad)); j<=Math.min(size-1,Math.floor(v+rad)); j++) {
        for(let i=Math.max(0,Math.floor(u-rad)); i<=Math.min(size-1,Math.floor(u+rad)); i++) {
          const t = 4*(i+j*size);
          if(data[t+3] !== 0) {
            const ax = (i+.5)/half-1, ay = (j+.5)/half-1;
            const dx = x-data[t], dy = y-data[t+1], dz = z-data[t+2];
            const dot = f===0 ? dx-ay*dy-ax*dz : f===1 ? -dx-ay*dy+ax*dz :
              f===2 ? ax*dx+dy+ay*dz : f===3 ? ax*dx-dy-ay*dz :
              f===4 ? ax*dx-ay*dy+dz : -ax*dx-ay*dy-dz;
            if(dot < 0) continue;
          }
          data[t] = x;
          data[t+1] = y;
          data[t+2] = z;
          data[t+3] = temp+power;
        }
      }
    }
  }
  const cube = new CubeTexture(faces);
  cube.type = FloatType;
  cube.minFilter = cube.magFilter = NearestFilter;
  cube.generateMipmaps = false;
  cube.needsUpdate = true;
  return cube;
}

export function createSky(renderer) {
  const random = skyRandom();
  const grid = new Uint8Array(96*96*96*4);
  const words = new Uint32Array(grid.buffer);
  for(let i=0;i<words.length;i++) words[i] = random()*4294967296;
  const volume = new Data3DTexture(grid,96,96,96);
  volume.minFilter = volume.magFilter = LinearFilter;
  volume.wrapS = volume.wrapT = volume.wrapR = RepeatWrapping;
  volume.needsUpdate = true;

  const hdr = renderer.extensions.has('EXT_color_buffer_float');
  const size = Math.min(1536,renderer.capabilities.maxCubemapSize);
  const target = new WebGLCubeRenderTarget(size, {
    ...(hdr ? {format: RGBFormat, type: UnsignedInt101111Type} : {}),
    depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter
  });
  const encoding = {value: hdr ? 0 : 1};
  const geometry = new BoxGeometry(2,2,2);
  const material = new RawShaderMaterial({
    glslVersion: GLSL3, side: BackSide, depthWrite:false, depthTest:false, blending:NoBlending,
    uniforms: {skyClouds:{value:volume},skyEncoding:encoding},
    vertexShader: /* glsl */`
      precision highp float;
      uniform mat4 projectionMatrix,modelViewMatrix;
      in vec3 position;
      out vec3 skyWorld;
      void main() {
        skyWorld = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }
    `,
    fragmentShader: skyBake
  });
  const camera = new CubeCamera(.1,5,target);
  try {
    camera.update(renderer,new Mesh(geometry,material));
  } finally {
    geometry.dispose();
    material.dispose();
    volume.dispose();
  }
  const faint = skyCatalog(256, 34700, false, random);
  const catalog=[],bright = skyCatalog(96, 880, true, random,catalog);
  return {catalog,
    uniforms: {
      skyField: {value:target.texture}, skyEncoding:encoding, skySide:{value:size},
      skyPoints:{value:faint},skyBeacons:{value:bright}
    },
    dispose() {
      target.dispose();
      faint.dispose();
      bright.dispose();
    }
  };
}

export const skyGLSL = /* glsl */`
uniform highp samplerCube skyField, skyPoints, skyBeacons;
uniform float skyEncoding, skySide;

vec3 skyTemperature(float t) {
  t = floor(t) / 126.;
  return t < .62 ? mix(vec3(.39,.663,1.),vec3(.91,.947,1.),t/.62) :
                   mix(vec3(.91,.947,1.),vec3(1.,.554,.226),(t-.62)/.38);
}

// Analytically broaden the PSF by the ray footprint, conserving flux. Work
// in milliradians to retain precision beside critical curves of the lens.
vec3 skyRadiance(vec3 dir, vec3 observerPos, float pixelAngle) {
  float axis = max(max(abs(dir.x),abs(dir.y)),abs(dir.z));
  float footprint = max(.00001,pixelAngle);
  float lod = log2(footprint * (.46*skySide) / (axis*axis));
  vec3 radiance = textureLod(skyField,dir,max(0.,lod)).rgb;
  if(skyEncoding > 0.) radiance *= radiance;
  float pixelVar = 360.*footprint;
  pixelVar *= pixelVar;
  vec3 mid = normalize(dir + observerPos/29500.);
  vec4 star = textureLod(skyPoints,mid,0.);
  vec3 delta = 1000.*(mid-star.xyz);
  float r2 = dot(delta,delta);
  float light = fract(star.w);
  float sigma2 = .062+.086*light;
  float spread = sigma2 + pixelVar;
  radiance += skyTemperature(star.w) * (.025+.64*light)
              * (sigma2/spread) * exp(-.5*r2/spread);

  vec3 nearDir = normalize(dir + observerPos/6300.);
  star = textureLod(skyBeacons,nearDir,0.);
  delta = 1000.*(nearDir-star.xyz);
  r2 = dot(delta,delta);
  if(r2 < 420.) {
    light = fract(star.w);
    sigma2 = .14+.20*light;
    spread = sigma2 + pixelVar;
    float glow = (sigma2/spread)*exp(-.5*r2/spread) + .031/(1.+.49*r2+pixelVar);
    if(light > .51) {
      vec3 axisX = normalize(cross(star.xyz,vec3(0.,1.,0.)));
      vec2 p = abs(vec2(dot(axisX,delta),dot(cross(star.xyz,axisX),delta)));
      float width = min(p.x,p.y);
      float streak = exp(-.65*width*width/(.037+pixelVar) - .283*sqrt(r2));
      glow += .035 * streak * smoothstep(.51,1.,light) / sqrt(1.+8.*pixelVar);
    }
    radiance += skyTemperature(star.w)*(light*9.*glow*(1.-smoothstep(178.,420.,r2)));
  }
  return radiance;
}
`;
