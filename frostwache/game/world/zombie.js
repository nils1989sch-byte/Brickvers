'use strict';
// The user's player and zombie models (zombie-data.js, made by art/zombie/prep.py) in three
// levels of detail. Zombie.mesh(root,bones,who) skins one onto the limb groups
// of Actors.person(); Zombie.crowd(who,i) is the plain geometry for swarm.js,
// whose vertex shader poses the limbs itself. Zombie.pick(kind) chooses a model. Without data (Node tests) Zombie.on is
// false and the figures built from primitives stay in use.
var Zombie=(()=>{
 const T=THREE,D=typeof ZOMBIE_DATA!=='undefined'?ZOMBIE_DATA:null,HERO=typeof HERO_DATA!=='undefined'?HERO_DATA:null,geos={},maps={},mats=[];
 const bin=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer;
 // Bones: 0 hip 1 torso 2 head 3/4 upper arm (-x,+x) 5/6 forearm 7/8 thigh 9/10 shin
 // The player is number -1 and has 11/12, the boots, as well.
 const data=who=>who<0?HERO:D[who];
 // Heights of knee, hip, elbow, shoulder and neck; the giants have their own.
 const rig=who=>{const [,k,h,,e,s,n]=data(who).rig||[0,.48,.9,0,1.15,1.4,1.5];return [k,h,e,s,n];};
 const LIMB=[10,0,1,2,4,3,5,6,8,7,9]; // numbering of the shader in swarm.js
 function geometry(who,i){
  const id=who*3+i;if(geos[id])return geos[id];
  const d=data(who).lods[i],g=new T.BufferGeometry(),b=new Uint8Array(bin(d.b)),w=new Uint8Array(bin(d.w)),n=w.length;
  g.setAttribute('position',new T.BufferAttribute(Float32Array.from(new Int16Array(bin(d.p)),v=>v/8000),3));
  g.setAttribute('normal',new T.BufferAttribute(Float32Array.from(new Int8Array(bin(d.n)),v=>v/127),3));
  g.setAttribute('uv',new T.BufferAttribute(new Uint16Array(bin(d.u)),2,true));
  g.setIndex(new T.BufferAttribute(new Uint16Array(bin(d.i)),1));
  if(i===0){
   const I=new Uint8Array(n*4),W=new Float32Array(n*4);
   for(let k=0;k<n;k++){I[k*4]=b[k*2];I[k*4+1]=b[k*2+1];W[k*4]=w[k]/255;W[k*4+1]=1-w[k]/255;}
   g.setAttribute('skinIndex',new T.BufferAttribute(I,4));g.setAttribute('skinWeight',new T.BufferAttribute(W,4));
  }else{
   const L=new Float32Array(n*3);for(let k=0;k<n;k++){L[k*3]=LIMB[b[k*2]];L[k*3+1]=LIMB[b[k*2+1]];L[k*3+2]=w[k]/255;}
   g.setAttribute('limb',new T.BufferAttribute(L,3));
  }
  g.boundingSphere=new T.Sphere(new T.Vector3(0,.9,0),1.4);
  return geos[id]=g;
 }
 function texture(who,i){
  const id=who*3+i;if(maps[id])return maps[id];
  const t=maps[id]=new T.Texture();t.colorSpace=T.SRGBColorSpace;t.flipY=false;t.anisotropy=4;
  if(typeof Image!=='undefined'){
   const im=new Image();im.src=data(who).lods[i].tex;
   t.userData.ready=im.decode().catch(()=>{}).then(()=>{t.image=im;t.needsUpdate=true;});
  }
  return t;
 }
 const material=who=>mats[who]??=new T.MeshStandardMaterial({map:texture(who,0),roughness:.86,side:T.DoubleSide});
 const NAMES=D?D.map(d=>d.name):[],at=n=>NAMES.indexOf(n);
 // Shares for a crowd; build and clothes fit the kind of zombie.
 const SHARE={walker:2,flannel:3,leather:2,prisoner:2,teen:3,heavy:1,tank:2,officer:1,infantry:2.5,camo:2.5};
 // Models left out of the data at the moment (art/zombie/prep.py OFF).
 const GIANT={hazmat:1,colossus:1};
 const MIX={shambler:{...SHARE},runner:{teen:4,tank:4,prisoner:1,leather:1},brute:{heavy:5,officer:1,tank:1}};
 const deck=o=>Object.entries(o).flatMap(([n,k])=>Array(at(n)<0?0:Math.round(k*2)).fill(at(n)));
 const crew=deck(SHARE),decks=Object.fromEntries(Object.entries(MIX).map(([k,o])=>[k,deck(o)]));
 let last=-1;
 // Never the same one twice in a row.
 function pick(kind,roll=Math.random){
  const d=decks[kind]||decks.shambler;let w=d[Math.floor(roll()*d.length)];
  if(w===last)w=d[Math.floor(roll()*d.length)];
  return last=w;
 }
 const inverse=new Map();
 // bones: the eleven groups in rest pose (no rotation), root unscaled.
 function mesh(root,bones,who){
  const m=new T.SkinnedMesh(geometry(who,0),material(who));
  if(!inverse.has(who)){root.updateMatrixWorld(true);inverse.set(who,bones.map(b=>b.matrixWorld.clone().invert()));}
  m.bind(new T.Skeleton(bones,inverse.get(who)),new T.Matrix4());
  m.castShadow=m.receiveShadow=true;root.add(m);
  // A fixed sphere: lights that do not reach the body skip it in their shadow map.
  m.boundingSphere=new T.Sphere(new T.Vector3(0,.95,.1),1.5);return m;
 }
 return {on:!!D,hero:!!HERO,rig,giant:who=>!!GIANT[NAMES[who]],mesh,crowd:geometry,texture,pick,crew,names:NAMES,size:who=>D[who].h,
  // Decodes the close-up textures ahead of the first encounter.
  ready:()=>Promise.all([...NAMES.map((n,w)=>w),...(HERO?[-1]:[])].map(w=>texture(w,0).userData.ready))};
})();
