'use strict';
// The backpack: a fine grid, twelve slots wide. Every thing has its own shape and can
// be turned. What the player owns is counted in player.frag, .molotov and .mats;
// player.pack only says where each stack lies ({id,n,at,r}: at its top left slot,
// r turned), and sync() brings the two together after every change.
// Pack.reset()          sanitise the save       Pack.room(id)  how many more fit
// Pack.add(id,n)        returns what did not fit
// Pack.move(item,slot,r)  swap, merge or put    Pack.drop(item) into a sack
// Pack.can(item,slot,r)   would it go there?    Pack.turn(item) on the spot
// Pack.gapIn(list,id,W,H)  a free place in any grid (trove.js uses it too)
// Pack.take(id,n)       after building or throwing: counts are lowered here
// player.sacks          sacks on the ground, searched like a cupboard (loot.js)
const Pack=(()=>{
 const WIDE=12,ROWS=8,EXTRA=2,MORE=2,FULL=ROWS+EXTRA*MORE; // each bigger backpack adds two rows
 // w × h in slots, as it lies unturned.
 const KINDS={rifle:{name:'Sturmgewehr',w:4,h:2,fixed:true},shotgun:{name:'Schrotflinte',w:4,h:2,fixed:true},pistol:{name:'Pistole',w:2,h:2,fixed:true},axe:{name:'Feuerwehraxt',w:4,h:2,fixed:true},
  frag:{name:'Granate',w:1,h:1,stack:2},molotov:{name:'Molotow',w:1,h:2,stack:2},metal:{name:'Schrott',w:2,h:2,stack:4},tape:{name:'Klebeband',w:1,h:1,stack:3},tech:{name:'Elektronik',w:2,h:1,stack:3},chem:{name:'Chemikalien',w:1,h:2,stack:3}};
 const free=()=>typeof Swarm!=='undefined'&&Swarm.on; // the horde mode has no backpack
 const rows=()=>ROWS+MORE*(player.rows|0),size=()=>WIDE*rows();
 const loose=id=>id==='frag'||id==='molotov',count=id=>KINDS[id].fixed?Number(owns(id)):loose(id)?player[id]|0:player.mats[id]|0;
 const write=(id,n)=>{if(loose(id))player[id]=n;else if(!KINDS[id].fixed)player.mats[id]=n;};
 const place=r=>r?Math.round(r.x)+','+Math.round(r.z):null; // names a room in the save
 const span=(id,turned)=>{const K=KINDS[id];return turned?[K.h,K.w]:[K.w,K.h];};
 const covers=(id,at,turned,W)=>{const [w,h]=span(id,turned),out=[];for(let y=0;y<h;y++)for(let x=0;x<w;x++)out.push(at+y*W+x);return out;};
 const inside=(id,at,turned,W,H)=>{const [w,h]=span(id,turned);return Number.isInteger(at)&&at>=0&&at%W+w<=W&&floor(at/W)+h<=H;};
 const cells=q=>covers(q.id,q.at,q.r,WIDE);
 const on=c=>player.pack.find(q=>cells(q).includes(c));
 function gapIn(list,id,W,H,first=0){
  const used=new Set(list.flatMap(q=>covers(q.id,q.at,q.r,W)));
  for(const t of KINDS[id].w===KINDS[id].h?[0]:[first,1-first])for(let at=0;at<W*H;at++)if(inside(id,at,t,W,H)&&!covers(id,at,t,W).some(c=>used.has(c)))return {at,r:t};
  return null;
 }
 function sync(){
  if(free()||!player?.pack)return;
  for(const id in KINDS){
   const K=KINDS[id],mine=player.pack.filter(q=>q.id===id);let more=count(id)-mine.reduce((a,q)=>a+q.n,0);
   for(const q of mine.sort((a,b)=>a.n-b.n)){if(more>=0)break;const k=min(q.n,-more);q.n-=k;more+=k;}
   for(const q of mine){if(more<=0||K.fixed)break;const k=max(0,min(K.stack-q.n,more));q.n+=k;more-=k;}
   while(more>0){const spot=gapIn(player.pack,id,WIDE,rows());if(!spot)break;const n=min(more,K.stack||1);player.pack.push({id,n,...spot});more-=n;}
   player.pack=player.pack.filter(q=>q.n>0);
   if(more>0)write(id,count(id)-more);
  }
 }
 function room(id){
  if(free())return 1e6;const K=KINDS[id],list=[...player.pack];let n=0;
  for(const q of list)if(q.id===id)n+=K.stack-q.n;
  for(let spot;spot=gapIn(list,id,WIDE,rows());n+=K.stack)list.push({id,...spot});
  return n;
 }
 function add(id,n){const k=min(n,room(id));write(id,count(id)+k);sync();return n-k;}
 function take(id,n){write(id,max(0,count(id)-n));sync();}
 // What has to happen so that q lies at slot `at`: a merge, or new places for
 // it and everything in its way. null: impossible.
 function plan(q,at,turned=q.r||0){
  const [w,h]=span(q.id,turned),H=rows();if(w>WIDE||h>H||at<0||at>=size())return null;
  const under=on(at),K=KINDS[q.id];
  if(under&&under!==q&&under.id===q.id&&K.stack&&under.n<K.stack)return {into:under};
  at=min(floor(at/WIDE),H-h)*WIDE+min(at%WIDE,WIDE-w);
  const want=covers(q.id,at,turned,WIDE),there=player.pack.filter(o=>o!==q&&cells(o).some(c=>want.includes(c)));
  const list=[...player.pack.filter(o=>o!==q&&!there.includes(o)),{id:q.id,at,r:turned}],put=[[q,{at,r:turned}]];
  for(const o of there.sort((a,b)=>KINDS[b.id].w*KINDS[b.id].h-KINDS[a.id].w*KINDS[a.id].h)){
   const used=new Set(list.flatMap(e=>covers(e.id,e.at,e.r,WIDE))),home=inside(o.id,q.at,o.r,WIDE,H)&&!covers(o.id,q.at,o.r,WIDE).some(c=>used.has(c))?{at:q.at,r:o.r}:gapIn(list,o.id,WIDE,H,o.r||0);
   if(!home)return null;
   list.push({id:o.id,...home});put.push([o,home]);
  }
  return {put};
 }
 const can=(q,at,turned)=>!!plan(q,at,turned);
 function move(q,at,turned=q.r||0){
  if(at===q.at&&turned===(q.r||0))return false;
  const p=plan(q,at,turned);if(!p)return false;
  if(p.into){const k=min(q.n,KINDS[q.id].stack-p.into.n);p.into.n+=k;q.n-=k;player.pack=player.pack.filter(i=>i.n>0);}
  else for(const [o,to] of p.put)Object.assign(o,to);
  return true;
 }
 const turn=q=>move(q,q.at,q.r?0:1);
 function drop(q){
  if(KINDS[q.id].fixed||driving)return false;
  let s=player.sacks.find(o=>dist(o,player)<1.6&&(o.home||null)===(place(indoors())));
  if(!s){
   let x=player.x,z=player.z;
   for(let k=0;k<12;k++){const a=player.yaw+k*.55*(k%2?1:-1),u=player.x+sin(a)*.8,w=player.z+cos(a)*.8;if(county.valid(u,w,.2)&&place(indoors())===place(county.roomAt(u,w))){x=u;z=w;break;}}
   s={id:'s'+(player.sackNo=(player.sackNo|0)+1),x,z,y:county.standY(x,z),home:place(indoors()),items:{}};player.sacks.push(s);
  }
  s.items[q.id]=(s.items[q.id]||0)+q.n;const n=q.n;player.pack=player.pack.filter(o=>o!==q);write(q.id,count(q.id)-n);sync();return true;
 }
 function reset(){
  player.rows=clamp(floor(+player.rows||0),0,EXTRA);
  // Saves with another grid: everything is packed anew.
  const old=player.shapes!==2;player.shapes=2;
  const seen=new Set();player.pack=(Array.isArray(player.pack)&&!old?player.pack:[]).filter(q=>{
   if(!q||!Object.hasOwn(KINDS,q.id)||!(q.n>0))return false;
   q.r=q.r?1:0;if(!inside(q.id,q.at,q.r,WIDE,rows()))return false;
   const c=cells(q);if(c.some(k=>seen.has(k)))return false;q.n=min(floor(q.n),KINDS[q.id].stack||1);c.forEach(k=>seen.add(k));return true;}).map(({id,n,at,r})=>({id,n,at,r}));
  const things=o=>Object.fromEntries(Object.entries(o&&typeof o==='object'?o:{}).filter(([k,n])=>Object.hasOwn(KINDS,k)&&!KINDS[k].fixed&&n>0).map(([k,n])=>[k,min(999,floor(n))]));
  player.sacks=(Array.isArray(player.sacks)?player.sacks:[]).filter(s=>s&&[s.x,s.z,s.y].every(Number.isFinite)&&typeof s.id==='string').map(s=>({id:s.id,x:s.x,z:s.z,y:s.y,home:s.home??null,items:things(s.items)}));
  player.left=Object.fromEntries(Object.entries(player.left&&typeof player.left==='object'?player.left:{}).map(([k,o])=>[k,things(o)]));
  const had=old&&Object.keys(KINDS).filter(k=>!KINDS[k].fixed).map(k=>[k,count(k)]);
  sync();
  if(old){ // what no longer fits lies in a sack at his feet
   const items=Object.fromEntries(had.map(([k,n])=>[k,n-count(k)]).filter(e=>e[1]>0));
   if(Object.keys(items).length)player.sacks.push({id:'s'+(player.sackNo=(player.sackNo|0)+1),x:player.x,z:player.z,y:ground(player.x,player.z),home:null,items});
  }
 }
 // The sacks near the player as models on the ground.
 const bodies=new Map();
 function draw(){
  if(!v?.scene||!player?.sacks)return;
  for(const [id,m] of bodies)if(!player.sacks.some(s=>s.id===id)||free()){v.scene.remove(m);bodies.delete(id);}
  if(!free())for(const s of player.sacks){
   let m=bodies.get(s.id);
   if(!m){m=typeof Autos!=='undefined'&&Autos.on&&Autos.D.bag?Autos.solo('bag'):new THREE.Mesh(new THREE.SphereGeometry(.28,10,8),new THREE.MeshLambertMaterial({color:0x2c3138}));m.scale.setScalar(.8);m.position.set(s.x,s.y,s.z);m.rotation.y=s.x*3;v.scene.add(m);bodies.set(s.id,m);}
   m.visible=dist(s,player)<40&&(s.home==null||place(indoors())===s.home);
  }
 }
 return {WIDE,FULL,place,EXTRA,KINDS,rows,size,count,room,add,take,sync,move,can,turn,span,gapIn,drop,reset,draw,on,cells,get used(){return player.pack.reduce((a,q)=>a+cells(q).length,0);}};
})();
