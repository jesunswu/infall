// Kilometres of the pressure hull can share a single sheet of maintenance
// stencils. Project the ink onto the actual curved panels, using their own
// triangulation so it cannot float across the spaces between blankets.
import {BufferGeometry,Float32BufferAttribute,Mesh,SRGBColorSpace} from 'three';
import {tex,seeded} from './evaKit.js';
import {stencil,rule,barcode,arrow} from './evaFoundry.js';

const ink='#273843',red='#a33820',metal='#68747b',orange='#c77726';
function paint(c){
 const random=seeded(57869);
 for(let i=0;i<16;i++){
   const f=i%4;
   c.save();
   c.translate((i%4)*512,Math.floor(i/4)*512);
   c.beginPath(); c.rect(0,0,512,512);c.clip();
   // Recessed stainless captive screws wear their own small rings into
   // each seam. Handles and the central servicing area are left clear.
   for(const side of [1,-1]){
     c.save();
     if(side<0){c.translate(512,512);c.rotate(Math.PI)}
     rule(c,19,18,474,2,'#425059');
     rule(c,19,20,474,2,'#e0e0dc');
     rule(c,18,19,1.6,472,'#556068');
     for(let k=0;k<7;k++){
       const x=32+k*74.5;
       rule(c,x-2,22,5,10,'#818586');
       rule(c,x-1,24,3,6,ink);
       if(k%2===1)rule(c,x+8,26,11,2,'#656869');
     }
     if(f===0||side===1&&f===2){
       rule(c,49,38,87,16,i%3===0?red:ink);
       stencil(c,'NO STEP',92,47,14,'#e1ded1','center',600,71,1);
       rule(c,49,57,56,3,metal);
       rule(c,110,57,26,3,metal);
       arrow(c,151,46,16,18,1,ink);
     }else if(f===1&&side<0){
       barcode(c,310,32,89,22);
       stencil(c,'E'+(82+i),409,45,20,ink,'left',700,44);
     }else if(f===3){
       rule(c,23,82,24,149,i%3===0?red:orange);
       rule(c,23,242,24,21,ink);
       rule(c,23,273,24,11,ink);
     }
     if(i%3===1){
       rule(c,442,73,39,3,metal);
       rule(c,476,73,5,47,metal);
       rule(c,466,85,5,17,metal);
     }
     if(i%2===0){
       rule(c,23,122,4,266,'#666f70');
       for(let k=0;k<4;k++)rule(c,31,130+k*79,3,23,ink);
     }
     c.restore();
   }
   // Localized rub marks around the fasteners and inspection boundaries.
   for(let k=0;k<150;k++){
     const x=random()*476+18,y=random()**3*58+20;
     c.globalAlpha=.17+random()*.21;
     rule(c,x,k%2?y:512-y,random()*2+.65,random()*8+.9,metal);
   }
   c.restore();
 }
}

export function servicePrint(parent,surf){
 const xyz=[],norm=[],uv=[],finish=[],indices=[];
 return {
   plate(mesh,first,id){
     if(!surf.stamp)return;
     const n=(mesh.xyz.length/3-first)/3,start=first+n*2;
     for(let i=0;i<n;i++){
       const j=i+start,base=xyz.length/3;
       for(let k=0;k<3;k++){
         const m=mesh.N[j*3+k];
         xyz.push(mesh.xyz[j*3+k]+m*.012);norm.push(m);
       }
       finish.push(.69,.702,.706,0);
       const u=(mesh.uv[2*j+1]-.4)*5,v=1-mesh.uv[2*j];
       uv.push(((id%4)+u)*.25,1-(Math.floor(id/4)+1-v)*.25);
       if(i>=2&&i%2===0)indices.push(base-2,base,base-1,base,base+1,base-1);
     }
   },
   apply(){
     if(!indices.length)return;
     const ink=tex(2048,2048,paint);ink.colorSpace=SRGBColorSpace;
     const geometry=new BufferGeometry();
     for(const [name,data,n] of [['position',xyz,3],['normal',norm,3],['uv',uv,2],['finish',finish,4]])
        geometry.setAttribute(name,new Float32BufferAttribute(data,n));
     geometry.setIndex(indices);
     const skin=new Mesh(geometry,surf.stamp(ink));
     skin.userData.ink=true;parent.add(skin);
   }
 };
}
