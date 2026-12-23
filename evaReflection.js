// The probe uses the same comoving frame and integration as the main image.
// Mips filter the reflection lobe, not the direct astronomical image.
export const reflection=/* glsl */`
uniform highp sampler2D celestialMirror;
vec3 stellarReflection(vec3 dir,float width){
 vec2 uv=vec2(atan(dir.x,-dir.z)*.159154943,asin(clamp(dir.y,-1.,1.))*.318309886)+.5;
 float rho=float(textureSize(celestialMirror,0).x)*.159154943;
 float lod=log2(max(1.,rho*width));
 vec3 e=textureLod(celestialMirror,uv,lod).rgb;
 return e/(1.+.057*max(e.r,max(e.g,e.b)));
}`;
