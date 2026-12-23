import {Group,Mesh,CylinderGeometry,PlaneGeometry,DataTexture,CanvasTexture,RawShaderMaterial,
  Vector3,Float32BufferAttribute,GLSL3,LinearFilter,LinearMipMapLinearFilter,NoBlending} from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Five-column dot matrix. All labelling is in-device, with deterministic
// metrics even if an offline browser has no usable fonts or canvas support.
const glyph={
  '0':'3e5149453e','1':'00427f4000','2':'4261514946','3':'2145495131',
  '4':'1814127f10','5':'2745454539','6':'3c4a494930','7':'0171090503',
  '8':'3649494936','9':'064949291e','+':'08083e0808','-':'0808080808',
  '.':'0060600000',':':'0036360000','/':'2010080402','!':'00005f0000',
  A:'7e1111117e',B:'7f49494936',C:'3e41414122',D:'7f4141221c',E:'7f49494941',
  F:'7f09090901',G:'3e41495172',H:'7f0808087f',I:'00417f4100',J:'204040403f',
  K:'7f08142241',L:'7f40404040',M:'7f020c027f',N:'7f0408107f',O:'3e4141413e',
  P:'7f09090906',Q:'3e4151215e',R:'7f09192946',S:'2649494932',T:'01017f0101',
  U:'3f4040403f',V:'1f2040201f',W:'3f4038403f',X:'6314081463',Y:'0304780403',
  Z:'6151494543','^':'60504c5060',m:'7c04180478',s:'4854545424',k:'7f10284400'
};
const ink=[212,239,255],amber=[255,148,43],cyan=[42,188,219],red=[255,48,19],mint=[49,245,140];
const W=96,H=48;
const fill=n=>String(n).padStart(2,'0');
const clock=t=>fill(Math.floor(t/60))+':'+fill(Math.floor(t)%60);
function reading(x,speed=false) {
  if(!Number.isFinite(x))return '--';
  const a=Math.abs(x),unit=a<1000?'m':a<1e6?'km':a<1e9?'Mm':a<1e12?'Gm':'Tm';
  const scale={m:1,km:1e3,Mm:1e6,Gm:1e9,Tm:1e12}[unit];
  const v=a/scale;
  return (speed?(x<0?'-':'+'):'')+v.toFixed(v<100?1:0)+unit+(speed?'/s':'');
}
export function evaReadout(e) {
  const t=e.time,free=t>=e.sep,deadline=e.deadline??(e.sep-16);
  const fault=e.failed||e.error;
  const main=free?clock(t):clock(Math.max(0,(e.complete?e.sep:deadline)-t));
  const lines=free?[
    ['R',reading(e.distance),ink],['C',reading(e.closing,true),e.closing<0?amber:mint],
    ['^V',Number.isFinite(e.dv)?e.dv.toFixed(2)+'m/s':'--',e.dv<.31?amber:mint]
  ]:[
    ['EVA',clock(t),ink],['BUS',e.failed?'MISS':e.step>=17?'ONLINE':'OPEN',e.step>=17?mint:amber],
    ['^V',(e.dv??2.4).toFixed(2)+'m/s',mint]
  ];
  return {head:fault?'HOLD':free?'EVA':e.complete?'ARM':'T-',main,lines,
    alert:!!fault||(!free&&!e.complete&&deadline-t<20),
    ticks:Math.max(0,Math.min(8,Math.round((e.dv??2.4)/.3))),lit:e.lamp||e.flash>0};
}
function matrix(){
  const data=new Uint8Array(W*H*4);
  const tex=new DataTexture(data,W,H);
  tex.generateMipmaps=true;tex.minFilter=LinearMipMapLinearFilter;tex.magFilter=LinearFilter;
  const plot=(x,y,color)=>{
    if(x<0||x>=W||y<0||y>=H)return;
    const j=4*(x+(H-y-1)*W);
    data[j]=color[0];data[j+1]=color[1];data[j+2]=color[2];data[j+3]=255;
  };
  const draw=(str,x,y,color)=>{
    for(const c of str){
      const font=glyph[c];
      if(font)for(let j=0;j<5;j++){
        const byte=parseInt(font.slice(2*j,2*j+2),16);
        for(let k=0;k<7;k++)if(byte&(1<<k))plot(x+j,y+k,color);
      }
      x+=6;
    }
  };
  let key;
  return {tex,refresh(e){
    const v=evaReadout(e);
    const next=JSON.stringify(v);
    if(next===key)return;
    key=next;
    data.fill(0);
    draw(v.head,2,2,v.alert?red:cyan);
    draw(v.main,31,2,v.alert?red:ink);
    for(let i=0;i<8;i++)for(let x=0;x<2;x++)for(let y=0;y<6;y++)
      plot(68+i*3+x,2+y,i<v.ticks?(v.ticks<2?amber:mint):[10,22,30]);
    for(let x=1;x<W-1;x++)plot(x,11,v.alert?[81,7,2]:[5,41,57]);
    for(const [j,[label,val,color]] of v.lines.entries()){
      draw(label,2,14+11*j,cyan);
      draw(val,94-val.length*6,14+11*j,color);
    }
    tex.needsUpdate=true;
  }};
}
// Render the actual instrument readings in the local surface of the LCD.
// The old matrix remains a font-independent fallback for headless rig tests.
function instrument(){
  if(typeof document==='undefined')return matrix();
  const board=document.createElement('canvas');board.width=640;board.height=320;
  const ctx=board.getContext('2d',{alpha:false});
  if(!ctx)return matrix();
  const tex=new CanvasTexture(board);
  tex.generateMipmaps=true;tex.minFilter=LinearMipMapLinearFilter;tex.anisotropy=4;
  let previous;
  const paint=c=>'rgb('+c.join(',')+')';
  const rule=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h)};
  function text(v,x,y,size,col,align='left',weight=500,max=300){
    ctx.font=weight+' '+size+'px "Segoe UI", Arial, sans-serif';
    ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillStyle=paint(col);
    ctx.fillText(v,x,y,max);
  }
  const labels={'^V':'ΔV',BUS:'BUS',EVA:'EVA',R:'RANGE',C:'CLOSING'};
  return {tex,refresh(e){
    const v=evaReadout(e),key=JSON.stringify(v);
    if(key===previous)return;
    previous=key;
    const stripe=v.alert?red:cyan;
    rule(0,0,640,320,'#030911');
    rule(0,0,640,92,v.alert?'#230b06':'#041825');
    rule(0,0,8,92,paint(stripe));
    text(v.head==='T-'?'T−':v.head,29,44,41,stripe,'left',600,124);
    text(v.main,176,41,69,v.alert?red:ink,'left',600,216);
    for(let j=0;j<8;j++){
      const c=j<v.ticks?(v.ticks<2?amber:mint):[13,32,42];
      rule(436+j*22,31,16,30,paint(c));
    }
    for(const [i,[label,val,col]] of v.lines.entries()){
      const y=129+72*i;
      rule(22,y-37,590,2,i===0?'#27506b':'#102531');
      text(labels[label]||label,28,y,38,cyan,'left',500,195);
      text(val.replace(/([0-9])([kMmGT])/,'$1 $2'),609,y-1,55,col,'right',600,360);
    }
    tex.needsUpdate=true;
  }};
}
export function makeEvaWatch(materials){
  const shell=new Group(),casework=new Group();
  shell.name='EVA · forearm navigation terminal';
  shell.position.set(0,-.123,0);shell.rotation.y=-.62;
  shell.add(casework);
  casework.position.z=.096;
  casework.rotation.z=.797;
  const body=new Map();
  function add(parent,id,g,x,y,z){
    const k=id+(parent===shell?'strap':'face');
    if(!body.has(k))body.set(k,{id,parent,parts:[]});
    body.get(k).parts.push(g.translate(x,y,z));
  }
  const box=(id,x,y,z,w,h,d,r,parent=casework)=>{
    const stock=Math.max(d,2.11*r);
    const g=new RoundedBoxGeometry(w,h,stock,r>3?4:2,r);
    add(parent,id,g.scale(1,1,d/stock),x,y,z);
  };
  const pin=(id,x,y,z,r,h,n=14)=>add(casework,id,
    new CylinderGeometry(r,r,h,n).rotateX(Math.PI/2).toNonIndexed(),x,y,z);
  // Contoured rubber saddle. Two folded lugs sit on the restraint below.
  box('dark',0,0,76,69,83,30,10,shell);
  for(const s of [-1,1]){
    box('seal',s*37,0,70,17,54,28,6,shell);
    box('metal',s*37,0,79,16,32,19,4,shell);
    box('copper',s*43,0,78,7,20,15,2,shell);
  }
  box('seal',0,0,-6.8,122,78,15,9);
  box('metal',0,0,-2.1,124,80,9.2,9.3);
  box('porcelain',0,0,.23,122.8,78.4,7.85,8.9);
  box('edge',0,0,.056,110,64,8.98,5.48);
  box('dark',0,0,1.2,108,62,7.8,5);
  box('seal',0,0,3.6,105,59,4,1.85);
  box('gray',0,0,5.2,102,56,1.6,.73);
  box('seal',0,0,5.97,100,54,1.5,.69);
  for(const s of [-1,1]){
    for(const x of [-54,54]){
      pin('metal',x,31*s,4.41,4.17,1.72,24);
      pin('edge',x,31*s,5.31,3.01,1.06);
      pin('seal',x,31*s,5.91,1.75,.33,6);
    }
    for(let i=-4;i<5;i++)box(i===0?'copper':'gray',s*57.2,i*5.11,4.28,3.22,.88,.7,.36);
    box('metal',s*38,34.4,4.4,12,2.9,1.34,.55);
    box('dark',s*39,-34.4,4.6,9,1.42,.92,.41);
  }
  box('red',-17,-34.4,4.43,24,3.6,1.3,.46);
  for(let i=0;i<8;i++)box('dark',-2+4.5*i,-34.4,4.54,1.46,2.54,.96,.44);
  for(let i=-2;i<=2;i++)box('metal',12*i,38,-1.1,9,6,6,2);
  for(const {id,parent,parts} of body.values()){
    const g=mergeGeometries(parts);
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++)g.attributes.uv.setXY(i,p.getX(i)*.01,p.getY(i)*.01);
    g.scale(.001,.001,.001);parent.add(new Mesh(g,materials[id]));
  }
  // Sintered lettering on the watch bezel, held clear of the edge radius.
  const strip=new PlaneGeometry(.053,.0058);
  strip.setAttribute('grades',new Float32BufferAttribute([12,1,12,1,12,1,12,1],2));
  const badge=new Mesh(strip,materials.porcelain);
  badge.position.set(0,.0349,.00425);
  casework.add(badge);
  const {tex,refresh}=instrument();
  const uniforms={screen:{value:tex},key:{value:new Vector3()},drive:{value:0}};
  const g=new PlaneGeometry(.096,.048);
  const display=new Mesh(g,new RawShaderMaterial({glslVersion:GLSL3,uniforms,blending:NoBlending,
    vertexShader:`precision highp float; in vec3 position; in vec2 uv;
      uniform mat4 modelViewMatrix,projectionMatrix; uniform mat3 normalMatrix;
      out vec2 st; out vec3 P,N;
      void main(){st=uv;P=(modelViewMatrix*vec4(position,1.)).xyz;
      N=normalMatrix*vec3(0.,0.,1.);gl_Position=projectionMatrix*vec4(P,1.);}`,
    fragmentShader:`precision highp float; uniform sampler2D screen;
      uniform vec3 key;uniform float drive;in vec2 st;in vec3 P,N;out vec4 frag;
      void main(){
        vec3 v=normalize(-P),n=normalize(N),l=normalize(key);
        vec2 gridSize=vec2(textureSize(screen,0)),pixel=st*gridSize;
        vec2 span=clamp(fwidth(pixel),vec2(.081),vec2(1.));
        vec2 core=(floor(pixel)+.5+clamp((fract(pixel)-.5)/span,-.5,.5))/gridSize;
        vec3 em=textureGrad(screen,mix(core,st,span*span),dFdx(st),dFdy(st)).rgb;
        float face=clamp(dot(v,n),0.,1.);
        vec2 q=fract(pixel)-.5;
        float grid=1.-.24*smoothstep(.34,.49,max(abs(q.x),abs(q.y)))*
          (1.-smoothstep(.16,.49,fwidth(st.y)*gridSize.y));
        float glare=pow(max(0.,dot(reflect(-l,n),v)),22.);
        vec3 led=pow(em,vec3(1.25))*grid*(.8+.2*face);
        // Reflect a narrow strip from the visor and darken under the lip
        // of the raised frame.
        vec3 ray=reflect(-v,n);
        float strip=1.-smoothstep(.01,.16,abs(ray.y-.125-.313*ray.x));
        float border=min(1.-abs(st.x*2.-1.),.5-abs(st.y-.5));
        float ao=.46+.54*smoothstep(0.,.038,border);
        vec3 glass=vec3(.009,.018,.029)*strip*(.69+.31*face)*drive;
        frag=vec4(ao*(led*1.37+vec3(.0021,.007,.011)+glass)+
          (glare*.054+.021*pow(1.-face,3.))*vec3(1.,.67,.41)*drive,1.);
      }`}));
  display.name='Relative navigation';
  display.position.z=.00692;
  casework.add(display);
  return {shell,update(e,light){
    refresh(e);
    uniforms.key.value.copy(light.hot.value);
    uniforms.drive.value=light.flux.value;
  }};
}
