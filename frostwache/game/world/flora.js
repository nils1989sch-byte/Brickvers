/* Winter foliage. A deterministic seed makes the same species shareable by
   every instance, with one shared atlas (art/trees.py), no scene nodes or per-frame tessellation. */
(() => {
 'use strict';
 const T=THREE, V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z), tau=Math.PI*2;
 const radial=(a,r,y=0)=>V(Math.cos(a)*r,y,Math.sin(a)*r);
 const add=(a,b,k=1)=>a.clone().addScaledVector(b,k);
 const mix=(a,b,t)=>a.clone().lerp(b,t);
 const rgb=(hex,k=1)=>new T.Color(hex).multiplyScalar(k);
 const tint=(color,k)=>color.clone().multiplyScalar(k);
 const cached=new Map();
 // Atlas quarters: fir bough, spruce bough / snow pad, bark. WHITE is the opaque
 // middle of the pad, for parts without a texture.
 const WHITE=[.25,.75],atlas=new T.Texture();
 atlas.colorSpace=T.SRGBColorSpace;atlas.flipY=false;atlas.anisotropy=4;
 if(typeof Image!=='undefined'){const im=new Image();im.onload=()=>{atlas.image=im;atlas.needsUpdate=true;};im.src='assets/textures/fir.webp';}
 const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,map:atlas,alphaTest:.42});
 // Needles are thin: raise alpha in small mip levels or distant firs go bald.
 mat.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
  {vec2 fx=dFdx(vMapUv)*1024.,fy=dFdy(vMapUv)*1024.;diffuseColor.a*=1.+.38*max(0.,.5*log2(max(dot(fx,fx),dot(fy,fy))));}`);};
 // Branches sway in the wind (materials.js); rocks share the snow layer only.
 const stillMat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
 if(typeof Materials!=='undefined'){Materials.snowify(mat,{wind:true,amount:'fwSnowCover*.55',modelled:'tinted'});Materials.snowify(stillMat);}
 let seed,pos,norm,col,idx,tex;
 function rnd(a=0,b=1) {
   seed=(Math.imul(seed,1664525)+1013904223)>>>0;
   return a+(b-a)*seed/4294967296;
 }
 function vertex(p,n,c,u=WHITE[0],v=WHITE[1]) {
   pos.push(p.x,p.y,p.z);norm.push(n.x,n.y,n.z);col.push(c.r,c.g,c.b);tex.push(u,v);
   return pos.length/3-1;
 }
 function tri(a,b,c,ca,cb=ca,cc=ca) {
   const n=b.clone().sub(a).cross(c.clone().sub(a)).normalize();
   idx.push(vertex(a,n,ca),vertex(b,n,cb),vertex(c,n,cc));
 }
 function quad(a,b,c,d){idx.push(a,b,c,b,d,c);}
 function tube(a,b,r,s,color,sides=5,snow=0) {
   const axis=b.clone().sub(a).normalize();
   const side=Math.abs(axis.y)>.99999?V(1):V(axis.z,0,-axis.x).normalize();
   const upper=axis.clone().cross(side);
   const p=[],q=[],phase=rnd(0,tau),len=a.distanceTo(b),v0=.53+(pos.length%97)/97*.2,dv=Math.min(.24,len*.16),bark2=sides>3?2.3:1;
   for(let j=0;j<sides;j++){
     const angle=phase+j*tau/sides;
     const n=side.clone().multiplyScalar(Math.cos(angle)).addScaledVector(upper,Math.sin(angle));
     const bark=tint(color,rnd(.67,1.17)*bark2),u=.52+.44*Math.abs(2*j/sides-1),uv=sides>3?w=>[u,v0+w]:()=>WHITE;
     if(snow>0&&n.y>.16)bark.lerp(rgb(0xf1f6ff),Math.min(1,(n.y-.16)*snow));
     p.push(vertex(add(a,n,r),n,bark,...uv(0)));
     q.push(vertex(add(b,n,s),n,tint(bark,1.04),...uv(dv)));
   }
   for(let j=0;j<sides;j++){
     const k=(j+1)%sides;
     if(s>0)quad(p[j],p[k],q[j],q[k]);
     else idx.push(p[j],p[k],q[j]);
   }
 }
 // Irregular ellipsoid, parametrised from the snow line towards the crown.
 function drift(center,rx,ry,rz,base,top,sides=7,jitter=.15){
   const radii=Array.from({length:sides},()=>rnd(1-jitter,1+jitter));
   const phase=rnd(0,tau),rows=[];
   for(const t of [-1.12,-.14,.27,.68,1.25]){
     const row=[];
     for(let j=0;j<sides;j++){
       const a=phase+j*tau/sides, h=t+rnd(-jitter,jitter);
       const n=radial(a,Math.cos(h),Math.sin(h));
       const p=V(n.x*rx*radii[j],n.y*ry,n.z*rz*radii[j]).add(center);
       // Slightly fractured surfaces on the exposed faces of stone.
       if(sides===10){
         p.y+=.16*p.x+.045*Math.sin(j*3.1+t);
         n.z+=Math.sin(a*4+t*8)*.21;
       }
       n.set(n.x/rx,n.y/ry,n.z/rz).normalize();
       const c=t<=.27?tint(base,rnd(.68,1.14)):tint(top,t<1?.85:1.04);
       row.push(vertex(p,n,c));
     }
     if(rows.length){
       const prev=rows[rows.length-1];
       for(let j=0;j<sides;j++){
         const k=(j+1)%sides;
         quad(prev[k],prev[j],row[k],row[j]);
       }
     }
     rows.push(row);
   }
   const head=vertex(add(center,V(0,ry,0)),V(0,1),top);
   for(let j=0;j<sides;j++)idx.push(rows[4][(j+1)%sides],rows[4][j],head);
 }
 // One bough: a drooping sheet of needles, a second one hanging below the stem
 // for depth, and a cushion of snow on top. uv: quarter of the atlas.
 function bough(y,az,length,rise,fall,spruce,load,shade){
   const D=radial(az,1),S=radial(az+Math.PI/2,1),half=length*(spruce?.5:.54),q=spruce?.5:0,flip=rnd()<.5?-1:1;
   const at=(u,v,h=0)=>{const x=.04+length*u;return D.clone().multiplyScalar(x).addScaledVector(S,v*half).add(V(0,y+rise*u-fall*u*u-Math.abs(v)*half*(.16+.34*u)+h,0));};
   const up=(u,v)=>{const n=D.clone().multiplyScalar(.3+.35*u).addScaledVector(S,v*.75);n.y=1;return n.normalize();};
   const sheet=(rows,cols,point,normal,color,uv)=>{
     const base=[];
     for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){const u=i/rows,v=2*j/cols-1;base.push(vertex(point(u,v),normal(u,v),color(u,v),...uv(u,v)));}
     for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){const k=i*(cols+1)+j;quad(base[k],base[k+1],base[k+cols+1],base[k+cols+2]);}
   };
   const needles=(u,v)=>rgb(spruce?0xdcf0ff:0xffffff,shade*(.5+.62*u)*(1-.12*Math.abs(v)));
   sheet(3,2,(u,v)=>at(u,v),up,needles,(u,v)=>[q+.5*Math.min(.995,Math.max(.005,u)),.25+.245*v*flip]);
   sheet(2,1,(u,v)=>at(u,0,-(v+1)*.5*half*.8*(1-.45*u)),(u,v)=>{const n=up(u,0);n.y=.45;return n.normalize();},(u,v)=>rgb(0xbfd0c8,shade*(.42+.35*u)),(u,v)=>[q+.5*Math.min(.995,Math.max(.005,u)),.25+.22*(v+1)*.5]);
   if(load>.12){
     const w=.5+.42*load,thick=half*(.1+.26*load);
     const mound=(u,v)=>(1-v*v*.96)*Math.min(1,u*5+.25)*Math.min(1,(1-u)*4.5+.12);
     sheet(4,4,(u,v)=>at(.06+u*.9*w,v*.93,mound(u,v)*thick+.012),(u,v)=>{const n=up(u,v*1.5);n.addScaledVector(D,(u-.45)*.7);return n.normalize();},
       (u,v)=>rgb(0xffffff,.86+.14*mound(u,v)),(u,v)=>[.5*Math.min(.99,.01+u),.75+.245*v*flip]);
   }
 }
 // kind: false = tall fir, true = short bushy fir, 2 = narrow blue-green spruce.
 function pine(short){
   const spruce=short===2,height=spruce?9.6:short?6.1:8.3,width=spruce?1.5:short?1.95:2.3,trunk=spruce?.17:short?.15:.2;
   tube(V(0,-.45),V(0,height-.3),trunk,.02,rgb(0x5a4436),8);
   const levels=spruce?17:short?11:14,low=spruce?.55:short?.5:1.05;
   for(let l=0;l<levels;l++){
     const f=l/(levels-1),y=low+(height-.42-low)*(1-Math.pow(1-f,1.12)),count=f<.55?6:f<.85?5:4;
     for(let j=0;j<count;j++){
       const az=l*2.39+j*tau/count+rnd(-.24,.24),length=(width*Math.pow(1-f,.78)+.3)*rnd(.8,1.14);
       const top=f>.72,load=rnd()<.3?0:rnd(.25,1);
       bough(y+rnd(-.13,.13),az,length,length*(top?.5:.16)*rnd(.7,1.2),length*(top?.42:.56)*rnd(.8,1.2),spruce,load,rnd(.78,1.12)*(.8+.3*f));
     }
   }
   for(let j=0;j<4;j++)bough(height-.42,j*tau/4+.4,.42,.5,.12,spruce,j%2?.7:0,1.1);
   tube(V(0,height-.4),V(0,height+.12),.03,0,rgb(0x3f5a3a),4,1.4);
 }
 function hardwood(birch){
   const height=birch?6:7, trunk=birch?.105:.19;
   const bark=rgb(birch?0xc0bfb4:0x503b32), twigs=rgb(birch?0x584d45:0x493b37);
   function fork(root,angle,len,r,rise,depth){
     const tilt=radial(angle,Math.cos(rise));
     tilt.y=Math.sin(rise);
     const mid=add(root,tilt,len*.52);
     const tip=add(mid,radial(angle+rnd(-.39,.39),len*.45*Math.cos(rise),len*.48*Math.sin(rise+.26)));
     const c=depth===2?bark:twigs;
     tube(root,mid,r,r*.65,c,depth===2?5:3,depth===2?1.5:.34);
     tube(mid,tip,r*.65,r*.24,c,depth===2?4:3,depth===2?1.1:0);
     if(depth===1){
       for(let i=0;i<4;i++){
         const p=mix(mid,tip,rnd(.01,1)),a=angle+(i%2?1:-1)*rnd(.33,1.34);
         const end=add(p,radial(a,len*rnd(.18,.39),len*rnd(.16,.54)));
         tube(p,end,r*.38,0,twigs,3);
       }
       return;
     }
     for(let i=0;i<4;i++){
       const p=i===0?tip:i===1?mid:mix(mid,tip,rnd(.12,.82));
       fork(p,angle+(i%2?1:-1)*rnd(.35,1.3),len*rnd(.37,.58),r*rnd(.27,.44),rnd(.38,1.43),depth-1);
     }
   }
   let p=V(0,-.45),radius=trunk*1.55;
   const count=birch?14:18;
   for(let i=0;i<count;i++){
     const f=i/count,y=height*(.26+.73*f),a=i*2.4+rnd(-.23,.23);
     const q=add(p,radial(a+rnd(-.97,.97),rnd(.035,.21)));
     q.y=y;
     const endRadius=trunk*Math.pow(1-f,.93);
     tube(p,q,radius,endRadius,bark,7);
     if(birch){
       for(let j=0;j<(i===0?18:4);j++){
         const along=rnd(),c=mix(p,q,along),r=radius*(1-along)+endRadius*along;
         const angle=rnd(0,tau);
         tri(add(c,radial(angle-.46,r*1.04)),add(c,radial(angle+.43,r*1.04,.015)),add(c,radial(angle,r*1.04,.032)),twigs);
       }
     }
     const size=(birch?1.52:2.33)*rnd(.69,1.11)*Math.pow(1-f,.5);
     fork(q,a,size,Math.max(.016,endRadius*.56),rnd(.21,.82)+f*.51,2);
     p=q;radius=endRadius;
   }
   tube(p,add(p,V(.11,.38,.08)),radius,0,twigs,4);
   for(let i=0;i<5;i++)tube(V(0,.32),radial(i*2.4,trunk*3,-.08),trunk*.64,.03,bark,4);
 }
 function bush(){
   const bark=rgb(0x614936),twig=rgb(0x795b43);
   for(let i=0;i<11;i++){
     const a=i*2.4,l=rnd(.16,.57);
     const p=radial(a,.07,-.12),q=radial(a,l*.57,rnd(.16,.37)),r=radial(a,l,rnd(.51,.81)-l*.3);
     tube(p,q,.017,.013,bark,3);
     tube(q,r,.013,.005,twig,3);
     for(let j=0;j<3;j++){
       const mid=mix(q,r,rnd(.15,.83));
       tube(mid,add(mid,radial(a+(j%2?1:-1)*rnd(.5,1.5),rnd(.086,.17),rnd(.09,.24))),.009,0,twig,3);
     }
     if(i%2===0)drift(mix(q,r,.75),rnd(.14,.28),.125,rnd(.13,.25),rgb(0x455141),rgb(0xe4eff7),5);
   }
 }
 // Bare street maple: a vase of limbs dividing into many fine twigs, so
 // lamp light throws long, lacy shadows across the snow.
 function streetTree(){
   const bark=rgb(0x4a3a33),twig=rgb(0x3e332f);
   function limb(p,dir,len,r,depth){
     const bend=dir.clone().add(V(rnd(-.18,.18),rnd(-.05,.12),rnd(-.18,.18))).normalize();
     const mid=add(p,dir,len*.5),tip=add(mid,bend,len*.5);
     const sides=depth>2?6:depth>1?4:3;
     tube(p,mid,r,r*.82,depth>1?bark:twig,sides,depth>1?1.4:.5);
     tube(mid,tip,r*.82,depth?r*.62:0,depth>1?bark:twig,sides,depth>1?1.2:0);
     if(!depth)return;
     const kids=depth===1?4:3;
     for(let i=0;i<kids;i++){
       const from=i===0?tip:mix(mid,tip,rnd(.1,.9));
       const side=V(rnd(-1,1),0,rnd(-1,1)).normalize();
       const d=bend.clone().addScaledVector(side,rnd(.45,1.05)).add(V(0,rnd(.05,.45),0)).normalize();
       limb(from,d,len*rnd(.52,.7),r*rnd(.5,.62),depth-1);
     }
   }
   tube(V(0,-.45),V(0,2.5),.27,.21,bark,8);
   for(let i=0;i<5;i++)tube(V(0,.25),radial(i*1.26+rnd(-.2,.2),.62,-.12),.16,.04,bark,4);
   for(let i=0;i<5;i++){
     const a=i*tau/5+rnd(-.3,.3);
     const d=radial(a,rnd(.42,.62),1).normalize();
     limb(V(0,2.3+rnd(-.2,.4)),d,rnd(2.6,3.4),.15,3);
   }
 }
 // Snow-laden evergreen shrub (yew or juniper) for foundation plantings.
 function shrub(){
   const green=rgb(0x2c4a36),white=rgb(0xeef5ff);
   for(let i=0;i<5;i++){
     const a=i*2.4+rnd(-.3,.3),r=i?rnd(.25,.5):0;
     drift(radial(a,r,rnd(.15,.3)),rnd(.32,.5),rnd(.3,.45),rnd(.3,.46),tint(green,rnd(.75,1.15)),tint(white,rnd(.9,1.02)),7,.2);
   }
   for(let i=0;i<9;i++){
     const a=rnd(0,tau),p=radial(a,rnd(.35,.62),rnd(.05,.3));
     tube(p,add(p,radial(a,rnd(.1,.22),rnd(.05,.2))),.03,0,tint(green,.8),3);
   }
 }
 function grass(){
   for(let i=0;i<28;i++){
     const a=i*2.4,wind=rnd(.04,.21),l=rnd(.29,.88),d=radial(a,rnd(.08,.27));
     const root=radial(a+rnd(-1,1),rnd(.08,.58),-.064);
     const mid=add(root,d,.28);mid.x+=wind*.3;mid.y=l*.64;
     const tip=add(root,d);tip.x+=wind;tip.y=l;
     const w=radial(a+1.57,rnd(.017,.039));
     const base=rgb(0x685039),stem=rgb(0xc69b65,rnd(.62,1.25)),head=rgb(i%4===0?0xf9fcff:0xf6d8a1,rnd(.78,1.28));
     const left=add(mid,w,-.76),right=add(mid,w,.76);
     tri(add(root,w,-1),add(root,w),left,base,base,stem);
     tri(left,add(root,w),right,stem,base,stem);
     tri(left,right,tip,stem,stem,head);
     if(i%5===0){
       const top=add(tip,V(wind*.4,.155,.03));
       const c=mix(tip,top,.48);
       tri(tip,add(c,w,-1.24),top,stem,head,head);
       tri(tip,add(c,w,1.24),top,stem,head,head);
     }
   }
 }
 function create(key,build){
   if(!cached.has(key)){
     seed=184071+key*761;
     pos=[];norm=[];col=[];idx=[];tex=[];
     build();
     const g=new T.BufferGeometry();
     g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
     g.setAttribute('normal',new T.Float32BufferAttribute(norm,3));
     g.setAttribute('color',new T.Float32BufferAttribute(col,3));
     g.setAttribute('uv',new T.Float32BufferAttribute(tex,2));
     g.setIndex(idx);g.computeBoundingSphere();g.computeBoundingBox();
     cached.set(key,g);
     pos=norm=col=idx=tex=null;
   }
   const m=new T.Mesh(cached.get(key),key===6?stillMat:mat);
   m.castShadow=key!==4;m.receiveShadow=true;
   return m;
 }
 window.Flora={
   tree:(type=0)=>type===7?create(7,()=>pine(2)):create(type,()=>type<2?pine(type===1):hardwood(type===3)),
   shrub:()=>create(8,shrub),street:()=>create(9,streetTree),
   grass:()=>create(4,grass),bush:()=>create(5,bush),
   rock:()=>create(6,()=>drift(V(0,.11),.72,.56,.58,rgb(0x706d6d),rgb(0xeaf0f9),10,.194))
 };
})();
