'use strict';
// Clothes. The survivor is one scanned model with one picture, so colours are
// dyed in the shader: every garment is found by its colour and its height on
// the resting body. Hard things (helmet, goggles, vest) are pieces on the bones.
// Wear.SLOTS             six places, each with its choices; first = as scanned
// Wear.dress(figure)     hangs the hard pieces on a figure of Actors.person(0)
// Wear.reset()           sanitise the save     Wear.step(slot,d)  next owned one
// Wear.find()            something not owned yet from a cupboard, or null
// A model of its own for a hard piece: Autos.D[id] (art/autos/pack.py gear).
const Wear=(()=>{
 const T=THREE;
 // free: owned from the start. a,b: colours, b as camouflage patches.
 const SLOTS=[
  {id:'hat',name:'Kopf',list:[
   {id:'hat-red',name:'Rote Mütze',free:true},{id:'hat-black',name:'Schwarze Mütze',a:0x1c1e21,free:true},
   {id:'hat-orange',name:'Jägermütze',a:0xd9600f},{id:'hat-green',name:'Grüne Mütze',a:0x3d5a34},{id:'helmet',name:'Schutzhelm',a:0x23262a}]},
  {id:'face',name:'Gesicht',list:[
   {id:'face-none',name:'Frei',free:true},{id:'goggles',name:'Skibrille',free:true},{id:'mask',name:'Sturmhaube'},{id:'mask-goggles',name:'Haube und Brille'}]},
  {id:'coat',name:'Jacke',list:[
   {id:'coat-blue',name:'Jeansjacke',free:true},{id:'coat-black',name:'Schwarze Jacke',a:0x23262b,free:true},{id:'coat-red',name:'Rote Jacke',a:0x8a1f1c},
   {id:'coat-olive',name:'Feldjacke',a:0x4e5434},{id:'coat-violet',name:'Violette Jacke',a:0x4a3c7c},{id:'coat-snow',name:'Schneetarnjacke',a:0xb9c0c4,b:0x4d565c}]},
  {id:'legs',name:'Hose',list:[
   {id:'legs-grey',name:'Graue Hose',free:true},{id:'legs-black',name:'Schwarze Hose',a:0x25272a,free:true},{id:'legs-sand',name:'Sandhose',a:0x8d7a58},
   {id:'legs-blue',name:'Blaue Jeans',a:0x34486a},{id:'legs-camo',name:'Tarnhose',a:0x5c6040,b:0x2b2d1f}]},
  {id:'pack',name:'Rucksack',list:[
   {id:'pack-olive',name:'Oliver Rucksack',free:true},{id:'pack-black',name:'Schwarzer Rucksack',a:0x222326},{id:'pack-red',name:'Roter Rucksack',a:0x8f2a1e},{id:'pack-blue',name:'Blauer Rucksack',a:0x284f7d}]},
  {id:'band',name:'Armbinde',list:[
   {id:'band-none',name:'Ohne',free:true},{id:'band-orange',name:'Orange Armbinde',a:0xff5a10,free:true},{id:'band-white',name:'Weiße Armbinde',a:0xe4e6e8},{id:'band-blue',name:'Blaue Armbinde',a:0x1d63c8}]}];
 const slot=id=>SLOTS.find(s=>s.id===id),every=SLOTS.flatMap(s=>s.list.map(o=>o.id));
 const dye=['hat','coat','legs','pack','band'];
 const U={wearA:{value:dye.map(()=>new T.Color(0))},wearB:{value:dye.map(()=>new T.Color(0))},wearOn:{value:dye.map(()=>new T.Vector2())},wearMask:{value:0}};
 const hero=typeof Zombie!=='undefined'&&Zombie.hero;
 if(hero){
  const m=Zombie.material(-1);
  m.onBeforeCompile=s=>{
   Object.assign(s.uniforms,U);
   s.vertexShader='varying vec3 vRest;varying float vArm;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvRest=position;vArm=dot(vec4(1.)-step(vec4(.5),abs(skinIndex-4.)),skinWeight);');
   s.fragmentShader=`varying vec3 vRest;varying float vArm;uniform vec3 wearA[5],wearB[5];uniform vec2 wearOn[5];uniform float wearMask;
    float wh(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
    float wn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
     return mix(mix(mix(wh(i),wh(i+vec3(1,0,0)),f.x),mix(wh(i+vec3(0,1,0)),wh(i+vec3(1,1,0)),f.x),f.y),mix(mix(wh(i+vec3(0,0,1)),wh(i+vec3(1,0,1)),f.x),mix(wh(i+vec3(0,1,1)),wh(i+vec3(1,1,1)),f.x),f.y),f.z);}
    // Cloth keeps its folds: only the colour under its light and dark changes.
    void wear(inout vec3 c,int k,float m,float mid){
     if(wearOn[k].x<.5||m<.01)return;
     float l=dot(c,vec3(.25,.6,.15));vec3 t=wearA[k];
     if(wearOn[k].y>.5)t=mix(t,wearB[k],smoothstep(.49,.53,wn(vRest*13.)*.65+wn(vRest*29.+5.)*.35));
     c=mix(c,t*clamp(l/mid,.3,1.9),m);
    }\n`+s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
    {vec3 c=diffuseColor.rgb,o=c;vec3 p=vRest;float hi=max(o.r,max(o.g,o.b)),lo=min(o.r,min(o.g,o.b)),sat=(hi-lo)/max(hi,.004);
     float red=smoothstep(2.2,3.4,o.r/max(o.g,.003))*step(1.3,p.y);
     float blue=smoothstep(1.04,1.24,o.b/max(o.r,.003))*step(.72,p.y);
     float leg=(1.-smoothstep(.93,.97,p.y))*smoothstep(.17,.23,p.y)*(1.-smoothstep(.42,.6,sat))*(1.-blue)*smoothstep(.03,.07,o.r);
     float back=(1.-smoothstep(-.17,-.12,p.z))*step(.9,p.y)*(1.-step(1.53,p.y))*(1.-red)*(1.-blue)*smoothstep(.012,.03,o.r);
     float skin=smoothstep(1.5,1.51,p.y)*step(-.05,p.z)*step(abs(p.x),mix(.085,.105,smoothstep(1.52,1.58,p.y)))*step(p.y,1.72)*(1.-red);
     wear(c,0,red,.045);wear(c,1,blue,.075);wear(c,2,leg,.115);wear(c,3,back,.075);
     vec3 a=vec3(.2,1.395,0.),d=vec3(0.,-.215,.17);float h=dot(p-a,d)/dot(d,d);
     float arm=smoothstep(.8,.9,vArm)*smoothstep(.3,.33,h)*(1.-smoothstep(.72,.75,h))*(1.-smoothstep(.12,.13,length(p-a-d*h)));
     wear(c,4,arm,max(.02,dot(o,vec3(.25,.6,.15))*.45+.05));
     c=mix(c,vec3(.017,.018,.021)*(.6+wn(p*210.)*.9),skin*wearMask);
     diffuseColor.rgb=c;}`);
  };
  m.customProgramCacheKey=()=>'fw-wear';
 }
 const mat=(c,r=.7,m=.1,more={})=>new T.MeshStandardMaterial({color:c,roughness:r,metalness:m,...more});
 const figures=[];
 function mesh(parent,geo,m,x=0,y=0,z=0){const o=new T.Mesh(geo,m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;parent.add(o);return o;}
 function own(id){return typeof Autos!=='undefined'&&Autos.on&&Autos.D[id]?Autos.solo(id):null;}
 function helmet(){
  const g=new T.Group(),m=own('helmet');if(m){g.add(m);return g;}
  const shell=new T.SphereGeometry(1,28,14,0,TAU,0,1.72),P=shell.attributes.position;
  // Lower at the ears and the neck, higher over the eyes.
  for(let i=0;i<P.count;i++){const y=P.getY(i),z=P.getZ(i);if(y<.35)P.setY(i,y+(z>0?.3*z*(1-y/.35):-.22*(1-y/.35)));}
  shell.computeVertexNormals();const cloth=mat(0x2a2e31,.82,.05,{side:T.DoubleSide}),dark=mat(0x121315,.6,.3);
  const s=mesh(g,shell,cloth);s.scale.set(.128,.125,.146);
  mesh(g,new T.BoxGeometry(.045,.04,.02),dark,0,.055,.135).rotation.x=-.42;
  for(const a of [-1,1])mesh(g,new T.BoxGeometry(.012,.022,.12),dark,a*.129,.012,.005);
  return g;
 }
 function goggles(){
  const g=new T.Group(),m=own('goggles');if(m){g.add(m);return g;}
  const arc=(r,h,w)=>new T.CylinderGeometry(r,r,h,20,1,true,-w/2,w);
  mesh(g,arc(.098,.062,1.9),mat(0x15171a,.6,.1,{side:T.DoubleSide}));
  mesh(g,arc(.1,.046,1.62),mat(0xff8a2a,.12,.55,{side:T.DoubleSide,emissive:0x4a1c04}));
  mesh(g,new T.CylinderGeometry(.106,.106,.026,24,1,true,.9,TAU-1.8),mat(0x1b1d20,.9,0,{side:T.DoubleSide})).scale.set(1,1,1.1);
  return g;
 }
 // The vest grows from the body itself: the chest, pushed out along its normals.
 function vest(figure){
  const skin=figure.userData.skin;if(!skin?.skeleton)return null;
  const g=skin.geometry,P=g.attributes.position,N=g.attributes.normal,X=g.index.array,I=g.attributes.skinIndex,W=g.attributes.skinWeight,p=[],n=[],si=[],sw=[],list=[],map=new Map();
  const inside=k=>{const b=W.getX(k)>=.5?I.getX(k):I.getY(k),y=P.getY(k),x=abs(P.getX(k));return b===1&&y>1.02&&y<1.4&&P.getZ(k)>-.03&&x<.2;};
  for(let k=0;k<X.length;k+=3){
   if(!(inside(X[k])&&inside(X[k+1])&&inside(X[k+2])))continue;
   for(let q=0;q<3;q++){const a=X[k+q];if(!map.has(a)){map.set(a,p.length/3);const d=.017;p.push(P.getX(a)+N.getX(a)*d,P.getY(a)+N.getY(a)*d,P.getZ(a)+N.getZ(a)*d);n.push(N.getX(a),N.getY(a),N.getZ(a));for(let c=0;c<4;c++){si.push(I.getComponent(a,c));sw.push(W.getComponent(a,c));}}list.push(map.get(a));}
  }
  if(!list.length)return null;
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(p,3));geo.setAttribute('normal',new T.Float32BufferAttribute(n,3));geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(si,4));geo.setAttribute('skinWeight',new T.Float32BufferAttribute(sw,4));geo.setIndex(list);
  const m=new T.SkinnedMesh(geo,mat(0x202427,.88,.04,{side:T.DoubleSide}));m.bind(skin.skeleton,skin.bindMatrix);m.castShadow=m.receiveShadow=true;m.boundingSphere=skin.boundingSphere;skin.parent.add(m);
  return m;
 }
 function dress(figure){
  const rig=figure.userData.rig;if(!hero||!rig?.head)return figure;
  const h=helmet(),g=goggles();h.position.set(0,.142,-.008);g.position.set(0,.112,.006);g.scale.setScalar(.95);rig.head.add(h,g);
  figures.push({h,g,vest:vest(figure)});apply();return figure;
 }
 const worn=id=>{const s=slot(id);return s.list.find(o=>o.id===player?.wear?.[id])||s.list[0];};
 const has=o=>o.free||player.closet.includes(o.id);
 const owned=id=>slot(id).list.filter(has);
 function apply(){
  if(!player)return;
  dye.forEach((id,i)=>{const o=worn(id);U.wearA.value[i].set(o.a??0);U.wearB.value[i].set(o.b??0);U.wearOn.value[i].set(o.a!=null?1:0,o.b!=null?1:0);});
  const face=worn('face').id;U.wearMask.value=/mask/.test(face)?1:0;
  for(const f of figures){f.h.visible=worn('hat').id==='helmet';f.g.visible=/goggles/.test(face);if(f.vest)f.vest.visible=typeof Loot!=='undefined'&&Loot.has('vest');}
 }
 function reset(){
  player.closet=[...new Set((Array.isArray(player.closet)?player.closet:[]).filter(id=>every.includes(id)))];
  const w=player.wear&&typeof player.wear==='object'?player.wear:{};player.wear={};
  for(const s of SLOTS){const o=s.list.find(q=>q.id===w[s.id]);player.wear[s.id]=o&&has(o)?o.id:s.list[0].id;}
  apply();
 }
 function step(id,d=1){const l=owned(id),i=l.indexOf(worn(id));player.wear[id]=l[(i+d+l.length)%l.length].id;apply();return player.wear[id];}
 function put(id){const s=SLOTS.find(q=>q.list.some(o=>o.id===id));if(s&&has(s.list.find(o=>o.id===id))){player.wear[s.id]=id;apply();}}
 function find(){
  const l=SLOTS.flatMap(s=>s.list).filter(o=>!has(o));if(!l.length)return null;
  const o=l[floor(random()*l.length)];player.closet.push(o.id);return o;
 }
 return {SLOTS,dress,reset,apply,step,put,find,worn,owned};
})();
