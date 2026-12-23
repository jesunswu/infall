// Tile size 80 mm. Bake the relief of the woven fibres separately from the
// uneven backing so minified gloves keep the soft creases, not a moiré grid.
import {CanvasTexture,DataTexture,RepeatWrapping,LinearMipMapLinearFilter,LinearFilter} from 'three';

export function thermalWeave(){
  const N=512,mask=N-1;
  const height=new Float32Array(N*N),pixels=new Uint8Array(4*N*N);
  const {floor,cos,abs,min,max,PI}=Math;
  const byte=x=>min(255,max(0,x*255+.5));
  let seed=593;
  function rand(){
    seed=Math.imul(seed,1664525)+1013904223|0;
    return seed/4294967296;
  }
  function field(width,rows){
    const values=Float32Array.from({length:width*rows},rand);
    return (x,y)=>{
      const u=x*width/N,v=y*rows/N;
      const i=floor(u),j=floor(v),a=u-i,b=v-j;
      const s=a*a*(3-2*a),t=b*b*(3-2*b);
      const x0=i&(width-1),x1=(i+1)&(width-1);
      const y0=(j&(rows-1))*width,y1=((j+1)&(rows-1))*width;
      return (1-t)*((1-s)*values[x0+y0]+s*values[x1+y0])+t*((1-s)*values[x0+y1]+s*values[x1+y1]);
    };
  }
  const p=field(4,8),q=field(16,8),r=field(8,32),fine=field(64,64),pile=field(128,128);
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    const i=y*N+x,j=i*4;
    const a=p(x,y),b=q(x,y),c=r(x,y+31*a+12*b),d=fine(x,y);
    const lint=rand(),tuft=pile(x,y);
    // Stagger each successive weft by one warp; crimp in opposite phases
    // where the two systems pass over and under each other.
    const u=PI*(x*80/N+.81*b+.32*a+.094*d);
    const v=PI*(y*92/N+.94*a+.36*c+.092*d);
    const over=.5+.48*cos(.5*(u-v));
    const woven=over*cos(2*u)+(1-over)*cos(2*v);
    const line=abs(c+.13*b+.07*d);
    const fold=1/(1+line*line*110);
    height[i]=3.6*a+2.58*b+1.08*c-.67*fold+.26*d+.068*tuft+.062*lint+.128*woven;
    pixels[j+2]=byte(.53+.067*b+.027*a+.082*c+.106*d+.14*tuft+.18*lint+.113*woven-.091*fold);
    pixels[j+3]=byte(.53+.14*b+.16*c-.20*fold+.056*d);
  }
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    const j=4*(y*N+x);
    const u=height[y*N+((x-1)&mask)]-height[y*N+((x+1)&mask)];
    const v=height[((y-1)&mask)*N+x]-height[((y+1)&mask)*N+x];
    pixels[j]=byte(.5+.85*u);
    pixels[j+1]=byte(.5+.85*v);
  }
  const tex=new DataTexture(pixels,N,N);
  tex.generateMipmaps=true;
  tex.minFilter=LinearMipMapLinearFilter;
  tex.magFilter=LinearFilter;
  tex.wrapS=tex.wrapT=RepeatWrapping;
  tex.anisotropy=4;
  tex.needsUpdate=true;
  return tex;
}

// White-on-black masks. The ink is shaded with the underlying tape, paint
// or alloy. The Node rig verifier does not allocate a browser canvas.
export function suitTransfers(){
  if(typeof document==='undefined')return null;
  const c=document.createElement('canvas');
  c.width=1024;c.height=512;
  const g=c.getContext('2d');
  g.fillStyle='#000';g.fillRect(0,0,1024,512);
  g.fillStyle='#fff';
  g.textBaseline='middle';
  for(let i=0;i<2;i++){
    const y=128*i;
    g.font='bold 92px Arial';
    g.fillText(i?'R':'L',34,y+69);
    g.fillRect(130,y+24,4,80);
    g.font='bold 68px Arial';
    g.fillText('EVA   02',172,y+68);
    let x=570;
    for(let k=0;k<43;k++){
      const w=2+((k*k+27*k+11+i)%11);
      g.fillRect(x,y+28,w,72);x+=w+4;
    }
  }
  g.font='bold 72px Arial';g.textAlign='center';
  g.fillText('LOCK',509,323);
  g.beginPath();
  for(const [x,y] of [[0,-6],[131,-6],[131,-32],[222,0],[131,32],[131,6],[0,6]])
    g.lineTo(676+x,320+y);
  g.fill();
  for(const x of [128,160,192])g.fillRect(x,291,15,58);
  g.font='bold 84px Arial';
  g.fillText('EVA   /   NAV   02',512,451);
  const tex=new CanvasTexture(c);
  tex.anisotropy=4;
  return tex;
}
