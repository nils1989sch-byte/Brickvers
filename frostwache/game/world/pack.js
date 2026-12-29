'use strict';
// The backpack: a grid of slots, four wide. What the player owns is counted in
// player.frag, .molotov and .mats; player.pack only says in which slot each
// stack lies, and sync() brings the two together after every change.
// Pack.reset()          sanitise the save       Pack.room(id)  how many more fit
// Pack.add(id,n)        returns what did not fit
// Pack.move(item,slot)  swap, merge or put      Pack.drop(item) into a sack
// Pack.take(id,n)       after building or throwing: counts are lowered here
// player.sacks          sacks on the ground, searched like a cupboard (loot.js)
const Pack=(()=>{
 const WIDE=4,ROWS=4,EXTRA=2;
 const KINDS={rifle:{name:'Sturmgewehr',wide:2,fixed:true},shotgun:{name:'Schrotflinte',wide:2,fixed:true},axe:{name:'Feuerwehraxt',wide:2,fixed:true},
  frag:{name:'Granate',stack:4},molotov:{name:'Molotow',stack:4},metal:{name:'Schrott',stack:6},tape:{name:'Klebeband',stack:6},tech:{name:'Elektronik',stack:4},chem:{name:'Chemikalien',stack:4}};
 const free=()=>typeof Swarm!=='undefined'&&Swarm.on; // the horde mode has no backpack
 const rows=()=>ROWS+(player.rows|0),size=()=>WIDE*rows();
 const loose=id=>id==='frag'||id==='molotov',count=id=>KINDS[id].fixed?1:loose(id)?player[id]|0:player.mats[id]|0;
 const write=(id,n)=>{if(loose(id))player[id]=n;else if(!KINDS[id].fixed)player.mats[id]=n;};
 const place=r=>r?Math.round(r.x)+','+Math.round(r.z):null; // names a room in the save
 const cells=(q,at=q.at)=>KINDS[q.id].wide===2?[at,at+1]:[at];
 const fits=(id,at)=>at>=0&&at<size()&&(KINDS[id].wide!==2||at%WIDE<WIDE-1);
 const on=c=>player.pack.find(q=>cells(q).includes(c));
 const gap=id=>{for(let c=0;c<size();c++)if(fits(id,c)&&cells({id,at:c}).every(k=>!on(k)))return c;return -1;};
 function sync(){
  if(free()||!player?.pack)return;
  for(const id in KINDS){
   const K=KINDS[id],mine=player.pack.filter(q=>q.id===id);let more=count(id)-mine.reduce((a,q)=>a+q.n,0);
   for(const q of mine.sort((a,b)=>a.n-b.n)){if(more>=0)break;const k=min(q.n,-more);q.n-=k;more+=k;}
   for(const q of mine){if(more<=0||K.fixed)break;const k=max(0,min(K.stack-q.n,more));q.n+=k;more-=k;}
   while(more>0){const at=gap(id);if(at<0)break;const n=min(more,K.stack||1);player.pack.push({id,n,at});more-=n;}
   player.pack=player.pack.filter(q=>q.n>0);
   if(more>0)write(id,count(id)-more);
  }
 }
 function room(id){
  if(free())return 1e6;const K=KINDS[id];let n=0,used=new Set();
  for(const q of player.pack){for(const c of cells(q))used.add(c);if(q.id===id)n+=K.stack-q.n;}
  return n+(size()-used.size)*K.stack;
 }
 function add(id,n){const k=min(n,room(id));write(id,count(id)+k);sync();return n-k;}
 function take(id,n){write(id,max(0,count(id)-n));sync();}
 function move(q,at){
  if(!fits(q.id,at)){at--;if(!fits(q.id,at))return false;}
  if(at===q.at)return false;
  const there=[...new Set(cells(q,at).map(on))].filter(o=>o&&o!==q),K=KINDS[q.id];
  if(there.length===1&&there[0].id===q.id&&K.stack&&there[0].n<K.stack){const o=there[0],k=min(q.n,K.stack-o.n);o.n+=k;q.n-=k;player.pack=player.pack.filter(i=>i.n>0);return true;}
  // What lies there moves to where this came from, or into any gap.
  const old=q.at,was=there.map(o=>o.at);q.at=at;for(const o of there)o.at=-9;
  for(const o of there){
   const spots=KINDS[o.id].wide===2?[old,old-1]:[old,old+1];let c=spots.find(s=>fits(o.id,s)&&cells(o,s).every(k=>!on(k)));
   if(KINDS[q.id].wide!==2&&c===old+1)c=undefined;
   o.at=c??gap(o.id);
   if(o.at<0){q.at=old;there.forEach((t,i)=>{t.at=was[i];});return false;}
  }
  return true;
 }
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
  const seen=new Set();player.pack=(Array.isArray(player.pack)?player.pack:[]).filter(q=>{
   if(!q||!Object.hasOwn(KINDS,q.id)||!Number.isInteger(q.at)||!fits(q.id,q.at)||!(q.n>0))return false;
   const c=cells(q);if(c.some(k=>seen.has(k)))return false;q.n=min(floor(q.n),KINDS[q.id].stack||1);c.forEach(k=>seen.add(k));return true;}).map(({id,n,at})=>({id,n,at}));
  const things=o=>Object.fromEntries(Object.entries(o&&typeof o==='object'?o:{}).filter(([k,n])=>Object.hasOwn(KINDS,k)&&!KINDS[k].fixed&&n>0).map(([k,n])=>[k,min(999,floor(n))]));
  player.sacks=(Array.isArray(player.sacks)?player.sacks:[]).filter(s=>s&&[s.x,s.z,s.y].every(Number.isFinite)&&typeof s.id==='string').map(s=>({id:s.id,x:s.x,z:s.z,y:s.y,home:s.home??null,items:things(s.items)}));
  player.left=Object.fromEntries(Object.entries(player.left&&typeof player.left==='object'?player.left:{}).map(([k,o])=>[k,things(o)]));
  sync();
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
 return {WIDE,place,EXTRA,KINDS,rows,size,count,room,add,take,sync,move,drop,reset,draw,on,cells,fits,get used(){return player.pack.reduce((a,q)=>a+cells(q).length,0);}};
})();
