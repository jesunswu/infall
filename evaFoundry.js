// Repeated flight fittings. Dimensions here and in the assembly drawings
// are metres. Local +Z is the exposed, instrumented side of a part.
import {Float32BufferAttribute,SRGBColorSpace} from 'three';
import {V,Q,aim,rad} from './evaMotion.js';
import {Kit,P,lettering,lit} from './evaKit.js';
export const rx=a=>aim(0,a),ry=a=>aim(-a),rz=a=>aim(0,0,a),eye=Q();
export const PI=Math.PI;
export const darkInk='#263745',softInk='#687985',paper='#ecefeb',saffron='#d48527';
export function stencil(c,s,x,y,h,color=darkInk,align='left',weight=600,width=9999,spacing=0){
 c.fillStyle=color;c.font=weight+' '+h+'px Arial';c.textAlign=align;c.textBaseline='middle';
 c.letterSpacing=spacing+'px';c.fillText(s,x,y,width);c.letterSpacing='0px';
}
export function rule(c,x,y,w,h,color=softInk){c.fillStyle=color;c.fillRect(x,y,w,h)}
export function barcode(c,x,y,w,h,color=darkInk){
 const code='1011010001100111110101000101000011100101011010111101101011010101010001110010001110101101';
 for(let i=0;i<code.length;i++)if(code[i]==='1')rule(c,x+i*w/code.length,y,w/code.length+.05,h,color);
}
export function arrow(c,x,y,width,h,sgn=1,color=darkInk){
 c.save();c.translate(x,y);c.scale(width*sgn,h);c.fillStyle=color;
 c.beginPath();c.moveTo(-.5,-.077);c.lineTo(.128,-.077);c.lineTo(.128,-.5);c.lineTo(.5,0);c.lineTo(.128,.5);
 c.lineTo(.128,.077);c.lineTo(-.5,.077);c.closePath();c.fill();c.restore();
}
// Decals receive the same depth, incident light and brush response as
// the parent shell. The texture only provides local pigment coverage.
export function mark(root,surf,p,w,h,draw,paint='white',q=eye){
 const tag=lettering(root,p,w,h,draw,darkInk,0,q),map=tag.material.map;
 if(!surf.stamp)return tag;
 map.colorSpace=SRGBColorSpace;
 const skin=typeof paint==='string'?P[paint]:paint;
 tag.geometry.setAttribute('finish',new Float32BufferAttribute(Array.from({length:4},()=>skin).flat(),4));
 tag.material.dispose();tag.material=surf.stamp(map);
 tag.userData.ink=true;return tag;
}
export function badge(root,surf,p,w,h,top,bottom,q=eye){
 return mark(root,surf,p,w,h,(c,X,Y)=>{
    rule(c,0,0,X,Y,'#19242d');
    rule(c,0,0,X*.027,Y,'#db8b31');
    stencil(c,top,.075*X,.345*Y,.458*Y,paper,'left',700,X*.879,.014*X);
    stencil(c,bottom,.075*X,.793*Y,.189*Y,'#bfcad1','left',600,X*.88,.008*X);
 },'enamel',q);
}
export function flange(b,x,y,z,r,bolts=12,n=48){
 const a=(r0,h,r1,t,c)=>b.turn([x,y,z],[[r0*r,h*r],[r0*r,(h+t)*r],[r1*r,(h+t)*r],[r1*r,h*r],[r0*r,h*r]],c,eye,n);
 a(1,-.063,.718,.139,'blackMetal');
 a(.982,.051,.818,.067,'satin');
 a(.805,.052,.752,.065,'ink');
 b.ring([x,y,z+.097*r],.97*r,.023*r,'inox',eye,n,6);
 b.ring([x,y,z+.119*r],.795*r,.018*r,'inox',eye,n,6);
 for(let j=0;j<bolts;j++){
   const a=2*PI*(j+.5)/bolts;
   b.bolt(x+.896*r*Math.cos(a),y+.896*r*Math.sin(a),z+.118*r,.043*r);
 }
}
export function indicator(b,lamps,x,y,z,r,hue){
 b.disc(x,y,z,r*1.38,r*.47,'dark',24).disc(x,y,z+r*.21,r*1.2,r*.31,'ink',24);
 b.ring([x,y,z+r*.32],r*1.12,.101*r,'inox',eye,24,6);
 lamps.ball([x,y,z+r*.37],[r,r,r*.22],lit(...hue),18);
}
export function recess(b,p,w,h,t,r,skin='porous',metal='blackMetal',q=eye){
 const off=(z)=>V(0,0,z).applyQuaternion(q).add(Array.isArray(p)?V(...p):p);
 const rim=Math.min(w*.11,h*.11,r*.71);
 b.bezel(p,[w,h,t],metal,r,t*.23,rim,q,4);
 b.panel(off(-t*.27),[w-rim,h-rim,t*.38],skin,r-rim*.5,t*.08,q,4);
}
export function handHold(b,x,y,z,length,r=.012){
 const h=length*.5,z0=z-.057;
 for(const a of [-1,1]){
   b.panel([x,y+a*h,z0],[.047,.037,.018],'dark',.012,.003,eye,3);
   b.line([x,y+a*h,z0],[x,y+a*h,z-.012],r*1.14,'satin',16);
   b.ball([x,y+a*h,z-.009],r*1.159,'inox',12);
 }
 b.line([x,y-h,z-.009],[x,y+h,z-.009],r,'inox',18);
 b.line([x,y-h+.014,z-.009],[x,y+h-.014,z-.009],r*1.073,'ochre',20);
 for(let a of [-1,1])for(let j=0;j<2;j++){
   const k=y+a*(h-.014-j*.008);
   b.line([x,k-.002,z-.009],[x,k+.002,z-.009],r*1.094,'graphite',14);
 }
}
