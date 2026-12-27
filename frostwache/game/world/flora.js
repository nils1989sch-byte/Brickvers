/* Winter foliage. A deterministic seed makes the same species shareable by
   every instance, with no textures, scene nodes or per-frame tessellation. */
(() => {
 'use strict';
 const T=THREE, V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z), tau=Math.PI*2;
 const radial=(a,r,y=0)=>V(Math.cos(a)*r,y,Math.sin(a)*r);
 const add=(a,b,k=1)=>a.clone().addScaledVector(b,k);
 const mix=(a,b,t)=>a.clone().lerp(b,t);
 const rgb=(hex,k=1)=>new T.Color(hex).multiplyScalar(k);
 const tint=(color,k)=>color.clone().multiplyScalar(k);
 const cached=new Map();
 const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
 // Branches sway in the wind (materials.js); rocks share the snow layer only.
 const stillMat=mat.clone();
 if(typeof Materials!=='undefined'){Materials.snowify(mat,{wind:true,amount:'fwSnowCover*.5'});Materials.snowify(stillMat);}
 let seed,pos,norm,col,idx;
 function rnd(a=0,b=1) {
   seed=(Math.imul(seed,1664525)+1013904223)>>>0;
   return a+(b-a)*seed/4294967296;
 }
 function vertex(p,n,c) {
   pos.push(p.x,p.y,p.z);norm.push(n.x,n.y,n.z);col.push(c.r,c.g,c.b);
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
   const p=[],q=[],phase=rnd(0,tau);
   for(let j=0;j<sides;j++){
     const angle=phase+j*tau/sides;
     const n=side.clone().multiplyScalar(Math.cos(angle)).addScaledVector(upper,Math.sin(angle));
     const bark=tint(color,rnd(.67,1.17));
     if(snow>0&&n.y>.16)bark.lerp(rgb(0xf1f6ff),Math.min(1,(n.y-.16)*snow));
     p.push(vertex(add(a,n,r),n,bark));
     q.push(vertex(add(b,n,s),n,tint(bark,1.04)));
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
 // kind: false = tall pine, true = short pine, 2 = narrow blue-green spruce.
 function pine(short){
   const spruce=short===2;
   const height=spruce?9.4:short?6:8, width=spruce?1.38:short?1.64:1.96, trunk=spruce?.19:short?.16:.208;
   const dark=rgb(spruce?0x1a3a3c:short?0x264f45:0x173b38);
   const needle=rgb(spruce?0x3b5a5c:short?0x456358:0x33554d);
   const levels=spruce?13:short?10:11, low=spruce?.7:short?1.12:1.56;
   tube(V(0,-.45),V(0,height-.15),trunk,.021,rgb(0x513a2f),9);
   for(let l=0;l<levels;l++) {
     const f=l/levels, y=low+(height-low)*(1-Math.pow(1-f,1.14));
     const count=l<levels-4?6:l<levels-2?5:4;
     const offset=l*2.39+rnd(0,.27);
     for(let j=0;j<count;j++){
       const az=offset+j*tau/count+rnd(-.19,.19);
       const D=radial(az,1),S=radial(az+Math.PI/2,1);
       const length=width*Math.pow(1-f,.64)*rnd(.79,1.16);
       const breadth=length*rnd(.18,.275)+.125;
       const start=y+rnd(-.17,.17);
       const fall=length*rnd(.26,.65)-f*.12;
       const sweep=rnd(-.18,.18),snowWeight=rnd();
       const white=rgb(0xeff6ff,rnd(.79,1.04));
       const blue=rgb(0x95acbe,rnd(.76,1));
       const density=.62+.38*f;
       const bough=(u,v,h)=>D.clone().multiplyScalar(length*u)
          .addScaledVector(S,breadth*v+sweep*length*u*u)
          .add(V(0,start-fall*u+.24*length*u*(u-1)+h,0));
       const rows=[], skirts=[], depths=[];
       for(let i=0;i<5;i++){
         const u=i*.25,w=[.18,.79,1,.77,.235][i]*rnd(.69,1.23);
         const row=[], skirt=[];
         const peak=breadth*(.11+.42*w)*rnd(.55,1.25);
         for(let p=-2;p<=2;p++){
           const v=p*.5,edge=Math.abs(v), cap=peak*(1-1.23*edge**2);
           const loc=bough(u+edge*rnd(-.092,.092),w*v*rnd(.72,1.21),cap+rnd(-.115,.115)*breadth);
           const n=S.clone().multiplyScalar(v*1.5).addScaledVector(D,fall/length+.4*(u-.5));
           n.y=1.08-edge*.84;n.addScaledVector(D,rnd(-.27,.27));n.normalize();
           const snow=snowWeight>(spruce?.1:short?.28:.19)||l>levels-4;
           const c=snow?mix(white,blue,edge**3):mix(needle,dark,edge);
           c.multiplyScalar((.54+.46*Math.min(1,u*2.2))*density*rnd(.67,1.15));
           row.push(vertex(loc,n,c));
           if(edge===1)skirt.push(loc);
         }
         if(i)for(let k=0;k<4;k++)quad(rows[i-1][k],rows[i-1][k+1],row[k],row[k+1]);
         rows.push(row);skirts.push(skirt);
         depths.push(bough(u,0,-(.2+.42*w)*breadth));
       }
       // Drooping branchlets under the cushions form a serrated, open edge.
       for(let i=0;i<4;i++)for(let side=0;side<2;side++){
         const sign=side?1:-1;
         const a=skirts[i][side],b=skirts[i+1][side],c=depths[i],e=depths[i+1];
         const tip=add(mix(a,b,.78),S,sign*rnd(.15,.43)*breadth);
         tip.addScaledVector(D,rnd(.07,.41)*breadth);tip.y-=breadth*rnd(.24,.56);
         const inside=tint(dark,.6+.5*f);
         tri(a,b,c,needle,dark,inside);tri(c,b,e,inside,dark,inside);
         tri(a,b,tip,needle,needle,snowWeight>.16?blue:needle);
         const tail=add(mix(b,e,.44),D,breadth*rnd(.21,.56));
         tail.y-=breadth*rnd(.12,.43);
         tri(b,c,tail,needle,inside,tint(needle,.82));
       }
     }
   }
   // The leader projects above the youngest radial branches.
   tube(V(0,height-.83),V(0,height),.125,0,dark,6);
   drift(V(0,height-.24),.108,.225,.086,needle,rgb(0xf0f6ff),6);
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
     pos=[];norm=[];col=[];idx=[];
     build();
     const g=new T.BufferGeometry();
     g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
     g.setAttribute('normal',new T.Float32BufferAttribute(norm,3));
     g.setAttribute('color',new T.Float32BufferAttribute(col,3));
     g.setIndex(idx);g.computeBoundingSphere();g.computeBoundingBox();
     cached.set(key,g);
     pos=norm=col=idx=null;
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
