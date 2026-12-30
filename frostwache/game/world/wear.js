'use strict';
// The home-made vest on the survivor's body: the chest of the scanned model,
// pushed out along its normals and moved by the same bones.
// Wear.dress(figure)   once per figure of Actors.person(0)
// Wear.apply()         after a load or a build
const Wear=(()=>{
 const T=THREE,vests=[];
 function dress(figure){
  const skin=figure.userData.skin;if(!skin?.skeleton)return figure;
  const g=skin.geometry,P=g.attributes.position,N=g.attributes.normal,X=g.index.array,I=g.attributes.skinIndex,W=g.attributes.skinWeight,p=[],n=[],si=[],sw=[],list=[],map=new Map();
  const inside=k=>{const b=W.getX(k)>=.5?I.getX(k):I.getY(k),y=P.getY(k),x=abs(P.getX(k));return b===1&&y>1.02&&y<1.4&&P.getZ(k)>-.03&&x<.2;};
  for(let k=0;k<X.length;k+=3){
   if(!(inside(X[k])&&inside(X[k+1])&&inside(X[k+2])))continue;
   for(let q=0;q<3;q++){const a=X[k+q];if(!map.has(a)){map.set(a,p.length/3);const d=.017;p.push(P.getX(a)+N.getX(a)*d,P.getY(a)+N.getY(a)*d,P.getZ(a)+N.getZ(a)*d);n.push(N.getX(a),N.getY(a),N.getZ(a));for(let c=0;c<4;c++){si.push(I.getComponent(a,c));sw.push(W.getComponent(a,c));}}list.push(map.get(a));}
  }
  if(!list.length)return figure;
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(p,3));geo.setAttribute('normal',new T.Float32BufferAttribute(n,3));geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(si,4));geo.setAttribute('skinWeight',new T.Float32BufferAttribute(sw,4));geo.setIndex(list);
  const m=new T.SkinnedMesh(geo,new T.MeshStandardMaterial({color:0x202427,roughness:.88,metalness:.04,side:T.DoubleSide}));m.bind(skin.skeleton,skin.bindMatrix);m.castShadow=m.receiveShadow=true;m.boundingSphere=skin.boundingSphere;m.visible=false;skin.parent.add(m);
  if(typeof Room!=='undefined'&&Room.wrap)Room.wrap(m.material,'linen',{size:.16,depth:1.4});vests.push(m);return figure;
 }
 function apply(){const on=!!player&&typeof Loot!=='undefined'&&Loot.has('vest');for(const m of vests)m.visible=on;}
 return {dress,apply};
})();
