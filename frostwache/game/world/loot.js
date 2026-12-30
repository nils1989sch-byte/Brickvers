'use strict';
// Searching and building. Wrecks, cupboards, beds, shelves and bins hold four
// materials; every search finds something. In the inventory they become
// permanent upgrades. What was found floats above the place (trove.js) and is
// taken piece by piece; the rest stays there. Some wrecks have an alarm that draws the infected.
// Loot.init(county)  Loot.reset()        spots; sanitise the save
// Loot.here()   what E would search now  Loot.begin(spot)  Loot.step(dt)
// Loot.has(id)  is this upgrade built?   Loot.build(id)
// Loot.touch(s) a wreck was hit          Loot.ring(x,z,r,t,near) a noise
// Loot.noise(e,d) the noise a zombie follows, or null
// Loot.show() / close() / key(event)     the inventory page (bag.js)
const Loot=(()=>{
 const T=THREE,svg=d=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">'+d+'</svg>';
 const MATS={
  metal:{name:'Schrott',icon:svg('<circle cx="12" cy="12" r="3.1"/><path d="M10.4 3h3.200l.5 2.600 2 .9 2.200-1.500 2.200 2.300-1.500 2.200.8 1.900 2.600.5v.2l-2.600.6-.9 2.100 1.500 2.200-2.300 2.200-2.100-1.500-2 .9-.5 2.500h-3.200l-.5-2.600-2-.8-2.200 1.500-2.200-2.300 1.500-2.200-.8-2-2.600-.5V11l2.600-.6.9-2-1.500-2.200 2.300-2.200 2.100 1.500 2-.9z"/>')},
  tape:{name:'Klebeband',icon:svg('<ellipse cx="10.500" cy="12" rx="7" ry="8.200"/><ellipse cx="10.500" cy="12" rx="3" ry="3.600"/><path d="M10.500 20.200H21v-3.400h-5.400"/>')},
  tech:{name:'Elektronik',icon:svg('<rect x="6.500" y="6.500" width="11" height="11"/><path d="M10 10h4v4h-4zM9.500 6.500V3M14.500 6.500V3M9.500 21v-3.500M14.500 21v-3.500M6.500 9.500H3M6.500 14.500H3M21 9.500h-3.500M21 14.500h-3.500"/>')},
  chem:{name:'Chemikalien',icon:svg('<path d="M9.500 3h5M10.300 3v6.200L4.800 19a1.400 1.400 0 0 0 1.200 2h12a1.400 1.400 0 0 0 1.200-2l-5.500-9.800V3M7.300 15h9.400"/>')}};
 // What can be built. cost in materials; times: how often (else once).
 const PLANS=[
  {id:'silencer',name:'Schalldämpfer',text:'Gewehrschüsse hört nur, wer ganz nah steht',cost:{metal:5,tape:3}},
  {id:'drum',name:'Große Magazine',text:'Doppelt so viele Schuss in beiden Waffen',cost:{metal:8,tape:4,tech:1}},
  {id:'quick',name:'Schnelllader',text:'Nachladen geht fast doppelt so schnell',cost:{metal:3,tape:5,tech:3}},
  {id:'dragon',name:'Drachenatem',text:'Die Schrotflinte setzt Zombies in Brand',cost:{metal:4,tape:2,chem:7}},
  {id:'blade',name:'Geschliffene Axt',text:'Härter, weiter und jeder Hieb trennt etwas ab',cost:{metal:5,chem:2}},
  {id:'vest',name:'Schutzweste',text:'Bisse tun nur noch halb so weh',cost:{metal:5,tape:6}},
  {id:'ram',name:'Rammbügel',text:'Dein Fahrzeug steckt viel mehr weg',cost:{metal:12,tech:2}},
  {id:'pack',name:'Größerer Rucksack',text:'Zwei Reihen Fächer mehr, zweimal baubar',cost:{metal:2,tape:6},times:2}];
 // What a place holds: weights of the materials, how many pieces.
 const HOLDS={
  car:{metal:4,tape:2,tech:3,chem:2,n:[3,5]},kitchen:{metal:1,tape:2,tech:1,chem:4,n:[2,4]},
  cloth:{metal:1,tape:5,tech:1,chem:0,n:[2,4]},shelf:{metal:2,tape:2,tech:3,chem:2,n:[2,4]},
  bath:{metal:0,tape:2,tech:0,chem:5,n:[2,3]},bin:{metal:4,tape:2,tech:1,chem:1,n:[1,3]},crate:{metal:4,tape:3,tech:2,chem:2,n:[3,5]}};
 const L={MATS,PLANS,spots:[],search:null,sounds:[],init,reset,here,begin,step,has,build,touch,ring,noise,label,ready:p=>ready(p),settle,alarmed,armed,full,draw,show:()=>Bag.show(),close:()=>Bag.close(),key:e=>typeof Bag!=='undefined'&&Bag.key(e),get open(){return typeof Bag!=='undefined'&&Bag.open;}};
 let c0=null,cells=new Map(),done=new Set(),lamps=null,led=null,beat=0;
 const cell=(x,z)=>(floor(x/10)+400)*1000+floor(z/10)+400;
 const inHorde=()=>typeof Swarm!=='undefined'&&Swarm.on;
 function spot(o){const k=cell(o.x,o.z);if(!cells.has(k))cells.set(k,[]);cells.get(k).push(o);L.spots.push(o);}
 function init(county){
  c0=county;cells=new Map();L.spots=[];
  // Furniture and shelves report themselves as the rooms are built.
  county.finds?.forEach(f=>spot({...f,id:'f'+Math.round(f.x*10)+','+Math.round(f.z*10)}));
  for(const o of county.loose)if(o.kind==='can')spot({id:'b'+Math.round(o.x*10)+','+Math.round(o.z*10),x:o.x,z:o.z,w:.36,d:.36,kind:'bin',name:'Mülltonne',prop:o});
 }
 // About every thirteenth wreck still has a battery and an alarm.
 function armed(s){if(typeof inTale==='function'&&inTale())return !!Story.alarms?.has(s.id)&&!s.blown;const n=+s.id.slice(1);return (n*7919+13)%13===0&&!s.blown;}
 // Most wrecks were emptied long ago: about a third still holds something.
 function full(s){return armed(s)||(Math.imul(+s.id.slice(1)+7,2654435761)>>>0)%100<30;}
 const sane=n=>Number.isFinite(n)&&n>0?Math.min(999,floor(n)):0;
 function reset(){
  L.search=null;Trove.close(true);L.sounds.length=0;
  const m=player.mats&&typeof player.mats==='object'?player.mats:{};
  player.mats=Object.fromEntries(Object.keys(MATS).map(k=>[k,sane(m[k])]));
  player.made=(Array.isArray(player.made)?player.made:[]).filter(id=>PLANS.some(p=>p.id===id&&!p.times));
  const back=$('bagBack'),entry=$('pauseBag');
  if(back)back.onclick=L.close;if(entry){entry.onclick=L.show;entry.hidden=false;}
  Pack.reset();if(typeof Wear!=='undefined')Wear.apply();
  done=new Set((Array.isArray(player.looted)?player.looted:[]).filter(s=>typeof s==='string'));player.looted=[...done];
  for(const s of typeof Parked!=='undefined'?Parked.list:[])s.rang=false;
  if(lamps)lamps.visible=false;if(led)led.visible=false;
 }
 // drum and quick can also be found ready made (places.js gifts).
 function has(id){if(id==='pack')return (player?.rows|0)>=2;return !inHorde()&&!!(player?.made?.includes(id)||(id==='drum'||id==='quick')&&player?.gifts?.includes(id));}
 const bodyGap=s=>{const u=sin(s.yaw),w=cos(s.yaw),x=player.x-s.x,z=player.z-s.z,S=spec(s);return hypot(max(0,abs(x*u+z*w)-S.hl),max(0,abs(x*w-z*u)-S.hw));};
 function here(){
  if(driving||inHorde()||Trove.open||player.tower||player.hop||player.air||player.hp<=0)return null;
  const room=indoors()||null;let best=null,gap=.95;
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(const o of cells.get(cell(player.x+i*10,player.z+j*10))||[]){
   if(done.has(o.id)||(o.home||null)!==room||o.prop?.down)continue;
   const g=hypot(max(0,abs(player.x-o.x)-o.w),max(0,abs(player.z-o.z)-o.d));if(g<gap){gap=g;best=o;}
  }
  for(const s of player.sacks){
   if((s.home??null)!==Pack.place(room)||abs(county.standY(player.x,player.z)-s.y)>1.3)continue;
   const g=dist(s,player)-.2;if(g<min(gap,.95)){gap=g;best={id:s.id,x:s.x,z:s.z,kind:'crate',name:'Beutel',sack:s};}
  }
  if(!room&&!(typeof inTale==='function'&&inTale())&&typeof Parked!=='undefined'&&(county.up==null||Climb.above()<2))for(const s of Parked.near(player.x,player.z,9)){
   if(s.blown||!full(s)||done.has(s.id)||hypot(s.vx,s.vz)>.3)continue;
   const g=bodyGap(s);if(g<min(gap,.9)){gap=g;best={id:s.id,x:s.x,z:s.z,kind:'car',name:s.spec.hl>3.6?'Laderaum':'Auto',car:s};}
  }
  return best;
 }
 function label(o){return o.name+' durchsuchen';}
 function begin(o){
  if(L.search||!o||Trove.open)return false;
  L.search={o,t:0,T:player.left[o.id]||o.sack?.35:o.car?1.25:.95,x:player.x,z:player.z,hp:player.hp,shots:player.shots,next:0};
  player.yaw=Math.atan2(o.x-player.x,o.z-player.z);action=played;
  if(o.car&&armed(o.car))touch(o.car);
  return true;
 }
 function step(dt){
  Trove.step(dt);
  // In the story a few cars along the way go off as soon as somebody passes.
  if(typeof inTale==='function'&&inTale()&&!driving&&!Story.cut&&Story.alarms?.size)for(const s of Parked.near(player.x,player.z,9))if(!s.rang&&Story.alarms.has(s.id)&&bodyGap(s)<2.1)touch(s);
  const s=L.search;
  if(s){
   if(driving||hypot(player.x-s.x,player.z-s.z)>.3||player.hp<s.hp||player.shots!==s.shots||player.swing||player.reload>0)L.search=null;
   else{
    s.t+=dt;if((s.next-=dt)<=0){s.next=.33;sound.play(s.o.car?'empty':'floor',0,.35);}
    Bag.warm();
    if(s.t>=s.T){L.search=null;finish(s.o);}
   }
  }
  for(let i=L.sounds.length-1;i>=0;i--){
   const n=L.sounds[i];n.t-=dt;n.beat-=dt;
   if(n.car){n.x=n.car.x;n.z=n.car.z;if(n.car.blown)n.t=0;}
   if(n.t<=0){L.sounds.splice(i,1);continue;}
   if(n.beat<=0){
    n.beat=.92;const p=focus(),d=hypot(n.x-p.x,n.z-p.z),k=clamp(1.06-d/80);
    if(k>0)sound.play('alarm',clamp((n.x-p.x-n.z+p.z)/26,-.85,.85),.55*k*k);
   }
  }
 }
 function draws(kind,n){
  const H=HOLDS[kind]||HOLDS.crate,out={},keys=Object.keys(MATS),sum=keys.reduce((a,k)=>a+H[k],0);
  for(let i=0;i<n;i++){let r=random()*sum;for(const k of keys)if((r-=H[k])<0){out[k]=(out[k]||0)+1;break;}}
  return out;
 }
 const ready=p=>!has(p.id)&&Object.entries(p.cost).every(([k,n])=>player.mats[k]>=n);
 function finish(o){
  const H=HOLDS[o.kind]||HOLDS.crate,rich=o.car&&armed(o.car);
  // What was left behind last time, else something new.
  let got=o.sack?.items||player.left[o.id];
  if(!got){
   got=draws(o.kind,(H.n[0]+floor(random()*(H.n[1]-H.n[0]+1)))*(rich?2:1));
   if(random()<(rich?.6:.14))got[random()<.5?'frag':'molotov']=1;
   got=Trove.fit(got,o);player.left[o.id]=got;
  }
  Trove.show(o,got);
 }
 // The panel was changed: what is left there, or nothing any more.
 function settle(o,items){
  const left=Object.keys(items).length;
  if(o.sack){o.sack.items=items;if(!left)player.sacks=player.sacks.filter(q=>q!==o.sack);}
  else if(left)player.left[o.id]=items;
  else{delete player.left[o.id];done.add(o.id);if(!player.looted.includes(o.id))player.looted.push(o.id);}
  save();
 }
 function build(id){
  const p=PLANS.find(q=>q.id===id);if(!p||!ready(p))return false;
  for(const [k,n] of Object.entries(p.cost))Pack.take(k,n);
  if(id==='pack')player.rows=(player.rows|0)+1;
  else if(id==='drum'||id==='quick'){player.gifts.push(id);topUp();player.reload=0;}
  else player.made.push(id);
  Wear.apply();sound.play('reload',0,.7);save();return true;
 }
 // ── Noise ──
 function ring(x,z,r,t,near=1.6,car=null){L.sounds.push({x,z,r,t,near,car,beat:0});}
 function touch(s){
  if(!s?.wreck||s.rang||!armed(s)||inHorde()||mode!=='play')return false;
  s.rang=true;ring(s.x,s.z,60,14,s.spec.hl+.9,s);
  if(dist(s,focus())<45){say('Alarmanlage! Das hören alle',2.4);pad.rumble?.(.5,220);}
  // Some come from beyond the edge of the picture.
  for(let i=0;i<5;i++)spawnHidden(focus());
  return true;
 }
 function alarmed(s){return L.sounds.some(n=>n.car===s);}
 function noise(e,d){
  if(!L.sounds.length||d<3.6)return null;
  let best=null,b=1e9;for(const n of L.sounds){const l=hypot(n.x-e.x,n.z-e.z);if(l<n.r&&l<b){b=l;best=n;}}
  return best;
 }
 // Hazard lights of a screaming car, and the small red diode that gives an
 // armed one away from close by.
function draw(dt){
  Pack.draw();
  if(!v?.scene||typeof Parked==='undefined')return;
  if(!lamps){
   const geo=new T.BoxGeometry(.2,.11,.07),mat=new T.MeshBasicMaterial({color:new T.Color(5,1.7,.12),toneMapped:false});
   lamps=new T.InstancedMesh(geo,mat,16);lamps.frustumCulled=false;lamps.visible=false;v.scene.add(lamps);
   led=new T.InstancedMesh(new T.SphereGeometry(.03,6,5),new T.MeshBasicMaterial({color:new T.Color(6,.12,.06),toneMapped:false}),8);led.frustumCulled=false;led.visible=false;v.scene.add(led);
  }
  beat+=dt;
  const m=new T.Matrix4(),q=new T.Quaternion(),up=new T.Vector3(0,1,0),one=new T.Vector3(1,1,1),at=new T.Vector3();let n=0,k=0;
  if(L.sounds.length&&beat%.46<.24)for(const s of L.sounds){
   if(!s.car||n>12)continue;
   const c=s.car,S=c.spec,u=sin(c.yaw),w=cos(c.yaw),y=c.q.y+S.h*.44;q.setFromAxisAngle(up,c.yaw);
   for(const a of [-1,1])for(const b of [-1,1]){lamps.setMatrixAt(n++,m.compose(at.set(c.x+u*S.hl*a*.985+w*S.hw*b*.76,y,c.z+w*S.hl*a*.985-u*S.hw*b*.76),q,one));}
   if(typeof Lights!=='undefined')for(const a of [-1,1])Lights.request(c.x+u*(S.hl+.7)*a,y+.3,c.z+w*(S.hl+.7)*a,0xff8a24,14,9,4);
  }
  lamps.count=n;lamps.visible=n>0;if(n)lamps.instanceMatrix.needsUpdate=true;
  if(!driving&&!inHorde()&&beat%1.3<.14)for(const s of Parked.near(player.x,player.z,11)){
   if(k>=8||s.rang||!armed(s)||done.has(s.id))continue;
   const S=s.spec;at.set(s.x+sin(s.yaw)*S.hl*.3,s.q.y+S.h*.7,s.z+cos(s.yaw)*S.hl*.3);
   at.x+=.3;at.y+=.3;at.z+=.3;led.setMatrixAt(k++,m.compose(at,q.identity(),one)); // towards the camera, clear of the glass
  }
  led.count=k;led.visible=k>0;if(k)led.instanceMatrix.needsUpdate=true;
 }
 return L;
})();
