'use strict';
// Searching and building. Wrecks, cupboards, beds, shelves and bins hold four
// materials; every search finds something. In the inventory they become
// permanent upgrades: nothing wears out and nothing has to be managed.
// Some wrecks have an alarm that draws the infected, and so does the
// screamer (toss.js 'lure').
// Loot.init(county)  Loot.reset()        spots; sanitise the save
// Loot.here()   what E would search now  Loot.begin(spot)  Loot.step(dt)
// Loot.has(id)  is this upgrade built?   Loot.build(id)
// Loot.touch(s) a wreck was hit          Loot.ring(x,z,r,t,near) a noise
// Loot.noise(e,d) the noise a zombie follows, or null
// Loot.show() / close() / key(event)     the inventory page
const Loot=(()=>{
 const T=THREE,svg=d=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">'+d+'</svg>';
 const MATS={
  metal:{name:'Schrott',icon:svg('<circle cx="12" cy="12" r="3.1"/><path d="M10.4 3h3.200l.5 2.600 2 .9 2.200-1.500 2.200 2.300-1.500 2.200.8 1.900 2.600.5v.2l-2.600.6-.9 2.100 1.500 2.200-2.300 2.200-2.100-1.500-2 .9-.5 2.500h-3.200l-.5-2.600-2-.8-2.200 1.500-2.200-2.300 1.500-2.200-.8-2-2.600-.5V11l2.600-.6.9-2-1.500-2.200 2.300-2.200 2.100 1.500 2-.9z"/>')},
  tape:{name:'Klebeband',icon:svg('<ellipse cx="10.500" cy="12" rx="7" ry="8.200"/><ellipse cx="10.500" cy="12" rx="3" ry="3.600"/><path d="M10.500 20.200H21v-3.400h-5.400"/>')},
  tech:{name:'Elektronik',icon:svg('<rect x="6.500" y="6.500" width="11" height="11"/><path d="M10 10h4v4h-4zM9.500 6.500V3M14.500 6.500V3M9.500 21v-3.500M14.500 21v-3.500M6.500 9.500H3M6.500 14.500H3M21 9.500h-3.500M21 14.500h-3.500"/>')},
  chem:{name:'Chemikalien',icon:svg('<path d="M9.500 3h5M10.300 3v6.200L4.800 19a1.400 1.400 0 0 0 1.200 2h12a1.400 1.400 0 0 0 1.200-2l-5.500-9.800V3M7.300 15h9.400"/>')}};
 // What can be built. cost in materials; many: can be built again and again.
 const PLANS=[
  {id:'silencer',name:'Schalldämpfer',text:'Gewehrschüsse hört nur, wer ganz nah steht',cost:{metal:5,tape:3}},
  {id:'drum',name:'Große Magazine',text:'Doppelt so viele Schuss in beiden Waffen',cost:{metal:8,tape:4,tech:1}},
  {id:'quick',name:'Schnelllader',text:'Nachladen geht fast doppelt so schnell',cost:{metal:3,tape:5,tech:3}},
  {id:'dragon',name:'Drachenatem',text:'Die Schrotflinte setzt Zombies in Brand',cost:{metal:4,tape:2,chem:7}},
  {id:'blade',name:'Geschliffene Axt',text:'Härter, weiter und jeder Hieb trennt etwas ab',cost:{metal:5,chem:2}},
  {id:'vest',name:'Schutzweste',text:'Bisse tun nur noch halb so weh',cost:{metal:5,tape:6}},
  {id:'ram',name:'Rammbügel',text:'Dein Fahrzeug steckt viel mehr weg',cost:{metal:12,tech:2}},
  {id:'lure',name:'3 Lockwecker',text:'Werfen, klingeln lassen, weglaufen',cost:{tape:1,tech:2},many:true}];
 // What a place holds: weights of the materials, how many pieces.
 const HOLDS={
  car:{metal:4,tape:2,tech:3,chem:2,n:[3,5]},kitchen:{metal:1,tape:2,tech:1,chem:4,n:[2,4]},
  cloth:{metal:1,tape:5,tech:1,chem:0,n:[2,4]},shelf:{metal:2,tape:2,tech:3,chem:2,n:[2,4]},
  bath:{metal:0,tape:2,tech:0,chem:5,n:[2,3]},bin:{metal:4,tape:2,tech:1,chem:1,n:[1,3]},crate:{metal:4,tape:3,tech:2,chem:2,n:[3,5]}};
 const L={MATS,PLANS,spots:[],search:null,sounds:[],init,reset,here,begin,step,has,build,touch,ring,noise,show,close,key,label,alarmed,armed,draw,get open(){return open;}};
 let c0=null,cells=new Map(),done=new Set(),open=false,direct=false,last=null,lamps=null,led=null,beat=0;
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
 function armed(s){const n=+s.id.slice(1);return (n*7919+13)%13===0&&!s.blown;}
 const sane=n=>Number.isFinite(n)&&n>0?Math.min(999,floor(n)):0;
 function reset(){
  L.search=null;L.sounds.length=0;
  const m=player.mats&&typeof player.mats==='object'?player.mats:{};
  player.mats=Object.fromEntries(Object.keys(MATS).map(k=>[k,sane(m[k])]));
  player.made=(Array.isArray(player.made)?player.made:[]).filter(id=>PLANS.some(p=>p.id===id&&!p.many));
  const back=$('bagBack'),entry=$('pauseBag');
  if(back)back.onclick=close;if(entry){entry.onclick=show;entry.hidden=false;}
  done=new Set((Array.isArray(player.looted)?player.looted:[]).filter(s=>typeof s==='string'));player.looted=[...done];
  for(const s of typeof Parked!=='undefined'?Parked.list:[])s.rang=false;
  if(lamps)lamps.visible=false;if(led)led.visible=false;
 }
 // drum and quick can also be found ready made (places.js gifts).
 function has(id){return !inHorde()&&!!(player?.made?.includes(id)||(id==='drum'||id==='quick')&&player?.gifts?.includes(id));}
 const bodyGap=s=>{const u=sin(s.yaw),w=cos(s.yaw),x=player.x-s.x,z=player.z-s.z,S=spec(s);return hypot(max(0,abs(x*u+z*w)-S.hl),max(0,abs(x*w-z*u)-S.hw));};
 function here(){
  if(driving||inHorde()||player.tower||player.hop||player.air||player.hp<=0)return null;
  const room=indoors()||null;let best=null,gap=.95;
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(const o of cells.get(cell(player.x+i*10,player.z+j*10))||[]){
   if(done.has(o.id)||(o.home||null)!==room||o.prop?.down)continue;
   const g=hypot(max(0,abs(player.x-o.x)-o.w),max(0,abs(player.z-o.z)-o.d));if(g<gap){gap=g;best=o;}
  }
  if(!room&&typeof Parked!=='undefined'&&(county.up==null||Climb.above()<2))for(const s of Parked.near(player.x,player.z,9)){
   if(s.blown||done.has(s.id)||hypot(s.vx,s.vz)>.3)continue;
   const g=bodyGap(s);if(g<min(gap,.9)){gap=g;best={id:s.id,x:s.x,z:s.z,kind:'car',name:s.spec.hl>3.6?'Laderaum':'Auto',car:s};}
  }
  return best;
 }
 function label(o){return o.name+' durchsuchen';}
 function begin(o){
  if(L.search||!o)return false;
  L.search={o,t:0,T:o.car?1.25:.95,x:player.x,z:player.z,hp:player.hp,shots:player.shots,next:0};
  player.yaw=Math.atan2(o.x-player.x,o.z-player.z);action=played;
  if(o.car&&armed(o.car))touch(o.car);
  return true;
 }
 function step(dt){
  const s=L.search;
  if(s){
   if(driving||hypot(player.x-s.x,player.z-s.z)>.3||player.hp<s.hp||player.shots!==s.shots||player.swing||player.reload>0)L.search=null;
   else{
    s.t+=dt;if((s.next-=dt)<=0){s.next=.33;sound.play(s.o.car?'empty':'floor',0,.35);}
    if(s.t>=s.T){L.search=null;finish(s.o);}
   }
  }
  for(let i=L.sounds.length-1;i>=0;i--){
   const n=L.sounds[i];n.t-=dt;n.beat-=dt;
   if(n.car){n.x=n.car.x;n.z=n.car.z;if(n.car.blown)n.t=0;}
   if(n.t<=0){L.sounds.splice(i,1);continue;}
   if(n.beat<=0){
    n.beat=n.car?.92:.62;const p=focus(),d=hypot(n.x-p.x,n.z-p.z),k=clamp(1.06-d/80);
    if(k>0)sound.play(n.car?'alarm':'bell',clamp((n.x-p.x-n.z+p.z)/26,-.85,.85),(n.car?.55:.6)*k*k);
   }
  }
 }
 function draws(kind,n){
  const H=HOLDS[kind]||HOLDS.crate,out={},keys=Object.keys(MATS),sum=keys.reduce((a,k)=>a+H[k],0);
  for(let i=0;i<n;i++){let r=random()*sum;for(const k of keys)if((r-=H[k])<0){out[k]=(out[k]||0)+1;break;}}
  return out;
 }
 const ready=p=>!(has(p.id)&&!p.many)&&Object.entries(p.cost).every(([k,n])=>player.mats[k]>=n);
 function finish(o){
  const H=HOLDS[o.kind]||HOLDS.crate,rich=o.car&&armed(o.car),before=PLANS.filter(ready).length;
  const got=draws(o.kind,(H.n[0]+floor(random()*(H.n[1]-H.n[0]+1)))*(rich?2:1)),text=[];
  for(const [k,n] of Object.entries(got)){player.mats[k]=min(999,player.mats[k]+n);text.push('+'+n+' '+MATS[k].name);}
  if(typeof Toss!=='undefined'&&random()<(rich?.6:.14)){const k=random()<.5?'frag':'molotov';if(player[k]<Toss.KINDS[k].max){Toss.give(k,1);text.push('+1 '+Toss.KINDS[k].name);}}
  done.add(o.id);player.looted.push(o.id);
  sound.play('pickup');pad.rumble?.(.25,70);
  const fresh=PLANS.filter(ready);
  say(text.join(' · ')+(fresh.length>before?' — '+fresh[fresh.length-1].name+' herstellbar ('+(pad.active?'R3':isPhone?.()?'Pause › Inventar':'I')+')':''),fresh.length>before?5:2.6);
  save();
 }
 function build(id){
  const p=PLANS.find(q=>q.id===id);if(!p||!ready(p))return false;
  for(const [k,n] of Object.entries(p.cost))player.mats[k]-=n;
  if(p.many)Toss.give('lure',3);
  else if(id==='drum'||id==='quick'){player.gifts.push(id);player.mag=magSize();player.spare=magSize(otherGun());player.reload=0;}
  else player.made.push(id);
  sound.play('reload',0,.7);save();return true;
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
 // ── The page ──
 function fill(){
  const page=$('bag');
  page.querySelector('.mats').innerHTML=Object.entries(MATS).map(([k,m])=>'<span data-mat="'+k+'">'+m.icon+'<b>'+player.mats[k]+'</b><small>'+m.name+'</small></span>').join('');
  const box=page.querySelector('.plans');
  if(!box.children.length)for(const p of PLANS){
   const b=document.createElement('button');b.type='button';b.dataset.plan=p.id;
   b.onclick=()=>{if(build(p.id)){fill();b.classList.remove('built');void b.offsetWidth;b.classList.add('built');}else sound.play('empty',0,.35);};
   box.append(b);
  }
  for(const b of box.children){
   const p=PLANS.find(q=>q.id===b.dataset.plan),own=has(p.id)&&!p.many;
   b.dataset.state=own?'own':ready(p)?'ready':'short';b.setAttribute('aria-disabled',String(!ready(p)));
   b.innerHTML='<span>'+p.name+'</span><em>'+(own?'<b>Gebaut</b>':Object.entries(p.cost).map(([k,n])=>'<i class="'+(player.mats[k]>=n?'ok':'')+'" title="'+MATS[k].name+'">'+MATS[k].icon+n+'</i>').join(''))+'</em><small>'+p.text+(p.many&&player[p.id]?' · '+player[p.id]+' dabei':'')+'</small>';
  }
 }
 function show(){
  if(open||inHorde())return;
  if(mode==='play'||mode==='ready'){dialog('pause');direct=true;}else direct=false;
  if(mode!=='pause')return;
  open=true;last=document.activeElement;padRow=0;fill();$('bag').hidden=false;document.body.classList.add('in-bag');
  const all=buttons();(all.find(b=>b.dataset.state==='ready')||all[0]).focus({preventScroll:true});padRow=max(0,all.indexOf(document.activeElement));
 }
 const buttons=()=>[...$('bag').querySelectorAll('button')];
 function close(){
  if(!open)return;open=false;padRow=0;$('bag').hidden=true;document.body.classList.remove('in-bag');
  if(direct)resume();else{sound.ui?.('back');last?.focus?.({preventScroll:true});}
 }
 function key(e){
  if(!open)return false;
  const all=buttons(),i=all.indexOf(document.activeElement),go={ArrowDown:1,ArrowUp:-1,KeyS:1,KeyW:-1}[e.code];
  if(['Escape','KeyP','KeyI','Tab'].includes(e.code)){e.preventDefault();close();}
  else if(go){e.preventDefault();const b=all[(i+go+all.length)%all.length];b.focus({preventScroll:true});b.scrollIntoView({block:'nearest'});}
  return true;
 }
 return L;
})();
