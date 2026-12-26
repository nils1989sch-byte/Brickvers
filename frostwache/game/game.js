'use strict';
const $=id=>document.getElementById(id);
const field=$('field'), ctx=field.getContext('2d',{alpha:false});
const audio=new GameAudio(), tau=Math.PI*2;
const rand=(a,b)=>a+Math.random()*(b-a), clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const waves=[8,12,16,20,25], starts=[[680,55],[790,55],[1510,145],[1510,235],[1050,990],[880,990],[680,990],[500,990],[28,630],[28,695]];
const positions=[[552,408,1],[851,287,3],[1080,406,2],[1028,706,1],[459,690,4],[694,249,2],[1226,294,5],[287,769,3]];
const pressed=new Set(),sticks={move:{x:0,y:0},fire:{x:0,y:0}};
let mode='loading',prior='ready',hero,enemies,drops,effects,corpses,beam,cross,
    time=0,clock=0,level=0,kills=0,pending=0,interlude=0,shake=0,spawnTimer=0,toastTimer=0,hitMarker=0,hurt=0;
let width,height,scale,dpr,view={x:0,y:0},touch=false;
const pointer={x:0,y:0,active:false,held:false};
let small=false,fit=1;
const mobile=()=>small;
function zoom(){return 1+(width>height? .18:.025)*(1-Math.exp(-time*1.65));}
function camera(snap=false,dt=.016){
 scale=fit*zoom();
 const w=width/scale,h=height/scale;
 const x=clamp(hero.x-w*.5,0,Math.max(0,1536-w)),y=clamp(hero.y-44-h*.5,0,Math.max(0,1024-h));
 const k=snap?1:1-Math.exp(-dt*9);
 view.x+=(x-view.x)*k;view.y+=(y-view.y)*k;
}
function resize(){
 width=innerWidth;height=innerHeight;dpr=Math.min(devicePixelRatio,2,2200/width);
 field.width=width*dpr;field.height=height*dpr;
 small=getComputedStyle($('touch')).display!=='none';
 fit=Math.max(width/1536,height/1024);
 scale=fit*zoom();
 if(hero)camera(true);
}
function enemy(x,y,type){
 const e={x,y,type,angle:Math.atan2((hero.y-y)/.63,hero.x-x),hp:level>2&&type===5?4:(type===4?2:3),
  speed:(rand(46,66)+level*9)*(type===4?1.34:1),cool:0,stagger:0,phase:rand(0,12),walked:0,step:1,attack:0,seed:rand(0,tau)};
 enemies.push(e);return e;
}
function reset(){
 hero={x:768,y:535,hp:100,sp:100,mag:30,reserve:120,angle:-.66,phase:0,walked:0,step:1,type:0,cool:0,reload:0,immune:0,dash:0,move:false};
 level=time=kills=interlude=shake=pending=hurt=hitMarker=spawnTimer=0;
 corpses=[];enemies=[];drops=[];effects=[];beam=null;cross={x:990,y:364};
 positions.forEach(([x,y,t],i)=>{let e=enemy(x,y,t);e.phase=[1,4,10,6,9,3,5,0][i];});
 clearInput();pointer.active=false;mode='ready';toastTimer=0;
 $('overlay').hidden=true;$('hud').hidden=false;$('help').style.opacity=1;
 audio.pause(false);resize();resetSnow();aim();hud();
}
function begin(){
 if(mode==='loading'||mode==='pause'||mode==='lost'||mode==='won')return false;
 audio.unlock();
 if(mode==='ready')mode='play';
 return true;
}
function clearInput(){
 pressed.clear();pointer.held=false;
 for(const id of ['move','fire']){
  sticks[id]={x:0,y:0};$(id).querySelector('i').style.transform='';
 }
}
function dialog(state){
 if(mode==='loading')return;
 prior=mode;mode=state;clearInput();
 const pause=state==='pause',won=state==='won';
 audio.pause(pause);$('overlay').hidden=false;$('hud').hidden=true;
 $('outcome').textContent=pause?'PAUSE':won?'SEKTOR GESICHERT':'ÜBERRANNT';
 $('objective').textContent=pause?'Verteidige die Kreuzung, bis alle fünf Wellen überstanden sind.':won?'Die Kreuzung ist frei. Der Rettungswagen kann durch.':'Die Infizierten haben die Kreuzung überrannt.';
 $('stats').textContent='WELLE '+(level+1)+' / 5   ·   '+kills+(kills===1?' ABSCHUSS':' ABSCHÜSSE');
 $('guide').innerHTML=mobile()?'Links bewegen, rechts zielen und schießen. Für automatisches Feuer im Nahbereich die rechte Mitte gedrückt halten.':'WASD oder Pfeiltasten zum Bewegen<br>Maus zum Zielen · Linksklick zum Schießen<br>F für automatisches Feuer im Nahbereich<br>R zum Nachladen · Leertaste zum Ausweichen';
 $('guide').innerHTML+='<br>Laufe über Vorräte, um sie einzusammeln.';
 $('resume').hidden=!pause;$('again').className=pause?'':'primary';
 $(pause?'resume':'again').focus({preventScroll:true});
}
function pause(){
 if(mode==='pause'){
  mode=prior;$('overlay').hidden=true;$('hud').hidden=false;audio.pause(false);
 }else if(mode==='ready'||mode==='play')dialog('pause');
}
function mute(){
 audio.setMuted(!audio.muted);
 $('sound').querySelector('use').setAttribute('href',audio.muted?'#soundOff':'#soundOn');
 const title=audio.muted?'Ton einschalten':'Ton ausschalten';
 $('sound').title=title+' (M)';$('sound').setAttribute('aria-label',title);
}
function toast(msg,ttl=1.6){
 $('toast').textContent=msg;toastTimer=ttl;
}
function aim(){
 const x=hero.x,y=hero.y-58;
 if(pointer.active&&!touch&&!pressed.has('KeyF')){cross.x=view.x+pointer.x/scale;cross.y=view.y+pointer.y/scale;}
 else if(touch||mode==='play'){
  let stick=sticks.fire,manual=Math.hypot(stick.x,stick.y)>.26;
  const dir=Math.atan2(stick.y,stick.x);
  let nearest=Infinity,best;
  for(let e of enemies){
   const dx=e.x-x,dy=e.y-45-y,d=Math.hypot(dx,dy);
   const dot=(Math.cos(dir)*dx+Math.sin(dir)*dy)/(d||1);
   const score=manual?d+500*(1-dot):d;
   if(score<nearest&&(!manual||dot>.88)){nearest=score;best=e;}
  }
  if(best){cross.x=best.x;cross.y=best.y-45;}
  else if(manual){cross.x=x+Math.cos(dir)*180;cross.y=y+Math.sin(dir)*180;}
 }
 hero.angle=Math.atan2((cross.y-y)/.60,cross.x-x);
}
function reload(){
 if(hero.reload||hero.mag>=30)return;
 if(hero.reserve<=0){toast('Suche Munition');return;}
 hero.reload=1.4;audio.play('reload');
}
function dodge(){
 if(hero.sp<34||hero.dash>0)return;
 const m=motion();
 hero.dx=m.x||m.y?m.x:Math.cos(hero.angle);
 hero.dy=m.x||m.y?m.y:Math.sin(hero.angle);
 hero.sp-=34;hero.dash=.215;hero.immune=.34;audio.play('dodge');
}
function motion(){
 let x=sticks.move.x+Number(pressed.has('KeyD')||pressed.has('ArrowRight'))-Number(pressed.has('KeyA')||pressed.has('ArrowLeft'));
 let y=sticks.move.y+Number(pressed.has('KeyS')||pressed.has('ArrowDown'))-Number(pressed.has('KeyW')||pressed.has('ArrowUp'));
 const k=Math.max(1,Math.hypot(x,y));
 return {x:x/k,y:y/k};
}
function burst(x,y,n,kind,ax=0,ay=0){
 for(let i=0;i<n;i++){
  const life=rand(.14,.46);
  effects.push({x,y,vx:rand(-94,94)+ax,vy:rand(-104,35)+ay,life,max:life,r:rand(1,kind==='snow'?3.5:2.5),kind});
 }
}
function shoot(){
 if(!enemies.length)return;
 const assisted=pressed.has('KeyF')||sticks.fire.id!=null&&Math.hypot(sticks.fire.x,sticks.fire.y)<=.26;
 if(assisted&&!enemies.some(e=>Math.hypot(e.x-hero.x,e.y-hero.y+13)<235))return;
 if(hero.cool>0||hero.reload>0)return;
 if(hero.mag===0){audio.play('empty');hero.cool=.25;reload();return;}
 hero.mag--;hero.cool=.109;audio.play('shoot');shake=Math.max(3,shake);
 const x=hero.x,y=hero.y-58;
 let angle=Math.atan2(cross.y-y,cross.x-x)+rand(-.013,.013);
 let dx=Math.cos(angle),dy=Math.sin(angle);
 let victim,near=2000;
 for(const e of enemies){
  const u=e.x-x,v=e.y-44-y;
  // Intersect the ray with a vertical capsule along each torso.
  const forward=u*dx+v*dy,side=Math.abs(v*dx-u*dy);
  if(forward>-8&&forward<near&&side<20+Math.abs(dx)*15){
   victim=e;near=forward;
  }
 }
 const barrel=Math.hypot(59*Math.cos(hero.angle),35*Math.sin(hero.angle));
 const bx=x+dx*barrel,by=y+dy*barrel;
 beam={x:bx,y:by,tx:x+near*dx,ty:y+near*dy,angle,life:.084};
 burst(bx,by,4,'spark',dx*70,dy*70);
 if(victim){
  const v=victim;v.hp--;v.stagger=.115;hitMarker=.115;
  nav.move(v,dx*5,dy*4);audio.play('hit',clamp((v.x-hero.x)/410,-1,1));
  burst(v.x,v.y-42,9,'blood',dx*87,dy*57);
  blood(v.x+dx*28,v.y+dy*18,v.hp<=0?1:.4);
  if(v.hp<=0){
   enemies.splice(enemies.indexOf(v),1);kills++;hitMarker=.195;
   corpses.push({...v,angle:Math.atan2(-dy/.6,-dx),dead:time});
   if(corpses.length>16)corpses.shift();
   if(kills%5===0||kills%7===0)drops.push({x:v.x,y:v.y,med:kills%7===0});
  }
 }
 if(!hero.mag&&hero.reserve)reload();
}
function walk(a,x,y){
 const ds=Math.hypot(a.x-x,(a.y-y)/.72);
 if(ds<.001)return;
 const backwards=a===hero&&(a.x-x)*Math.cos(a.angle)+(a.y-y)*Math.sin(a.angle)<0;
 a.phase=(a.phase+12+(backwards?-ds:ds)/(a===hero?6.6:5.7))%12;
 a.walked+=ds;
 if(a.walked>=(a===hero?37:33)){
  a.walked=0;
  let dir=Math.atan2((a.y-y)/.72,a.x-x);
  footprint(a.x,a.y,dir,a.step,a===hero);a.step*=-1;
  if(a===hero){audio.play('step');burst(x,y,hero.dash>0?12:5,'snow');}
 }
}
function update(dt){
 time+=dt;shake*=Math.exp(-23*dt);hurt=Math.max(0,hurt-dt);hitMarker-=dt;toastTimer-=dt;
 let m=motion(),x=hero.x,y=hero.y;
 hero.cool-=dt;hero.immune-=dt;hero.dash-=dt;
 hero.sp=Math.min(100,hero.sp+(hero.dash<=0?dt*18:0));
 if(hero.reload){
  hero.reload=Math.max(0,hero.reload-dt);
  if(hero.reload===0){
   let n=Math.min(30-hero.mag,hero.reserve);hero.mag+=n;hero.reserve-=n;
  }
 }
 if(hero.dash>0)nav.move(hero,hero.dx*dt*802,hero.dy*dt*580);
 else nav.move(hero,m.x*dt*200,m.y*dt*145);
 // Allow room for the character and the reticle next to the map edges.
 const gutter=clamp(72/scale,64,96);
 if(hero.x<gutter||hero.x>1536-gutter||hero.y<145||hero.y>955)
  nav.move(hero,clamp(hero.x,gutter,1536-gutter)-hero.x,clamp(hero.y,145,955)-hero.y);
 hero.move=distance(hero,{x,y})>.01;
 walk(hero,x,y);camera(false,dt);aim();
 if(pointer.held||pressed.has('KeyF')||sticks.fire.id!=null)shoot();
 if(beam)beam.life-=dt;
 if(hero.mag+hero.reserve===0&&!drops.some(d=>!d.med)){
  drops.push({x:768,y:535,med:false});toast('Munition auf der Kreuzung',2.2);
 }
 for(let i=drops.length-1;i>=0;i--){
  const d=drops[i];if(distance(d,hero)>(d.y<145||d.y>955||d.x<96||d.x>1440?115:56)||d.med&&hero.hp>=100)continue;
  drops.splice(i,1);audio.play('pickup');
  if(d.med){hero.hp=Math.min(100,hero.hp+30);toast('Erste Hilfe');}
  else {hero.reserve+=30;toast('+30 Patronen');if(!hero.mag)reload();}
 }
 for(let i=0;i<enemies.length;i++){
  const e=enemies[i],d=distance(e,hero);
  e.cool-=dt;e.attack-=dt;e.stagger-=dt;
  if(e.stagger>0)continue;
  const p=nav.steer(e,hero);
  e.angle=Math.atan2(p.y/.64,p.x);
  if(d<48&&e.cool<=0){
   e.attack=.29;e.cool=1.05;audio.play('growl',0,.65);
  }
  if(e.attack>0&&e.attack<=.14&&e.attack+dt>.14&&d<62&&hero.immune<=0){
   hero.hp=Math.max(0,hero.hp-14-level);hero.immune=.49;hurt=.42;shake=8;
   audio.play('hurt');blood(hero.x,hero.y,.36);
   if(hero.hp<=0){dialog('lost');audio.play('loss');return;}
  }
  if(d>33&&e.attack<=0){
   const ox=e.x,oy=e.y;
   let speed=e.speed*(1-.18*Math.abs(p.y));
   nav.move(e,p.x*speed*dt,p.y*speed*dt);
   walk(e,ox,oy);
  }
  if(Math.random()<dt*.065&&d<490)audio.play('growl',clamp((e.x-hero.x)/390,-1,1),.18+.36*(1-d/500));
  for(let j=0;j<i;j++){
   let f=enemies[j],dist=distance(e,f);
   if(dist>36||dist<.0001)continue;
   let k=(36-dist)*.49/dist,dx=(e.x-f.x)*k,dy=(e.y-f.y)*k;
   nav.move(e,dx,dy);nav.move(f,-dx,-dy);
  }
 }
 if(pending>0){
  spawnTimer-=dt;
  if(spawnTimer<=0){
   let choices=starts.filter(([x,y])=>distance(hero,{x,y})>460);
   const [x,y]=choices[Math.floor(Math.random()*choices.length)];
   enemy(x,y,Math.floor(rand(1,6)));pending--;spawnTimer=rand(.48,1)*(1-level*.16);
  }
 }else if(!enemies.length){
  if(level===waves.length-1){dialog('won');audio.play('win');return;}
  if(!interlude){
   interlude=4.5;hero.reserve+=45;hero.hp=Math.min(100,hero.hp+15);hero.sp=100;
   toast('Welle überstanden   ·   +45 Patronen',2);audio.play('pickup');
  }
  interlude-=dt;
  if(interlude<=0){
   interlude=0;level++;pending=waves[level];spawnTimer=0;
   toast('Welle '+(level+1));audio.play('wave');
  }
 }
 for(const p of effects){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=305*dt;p.life-=dt;}
 effects=effects.filter(p=>p.life>0);
}
function hud(){
 const val=(id,value)=>{if($(id).textContent!==String(value))$(id).textContent=value;};
 val('hp',hero.hp);val('sp',Math.ceil(hero.sp));val('mag',hero.mag);val('reserve',hero.reserve);
 $('hpBar').style.width=hero.hp+'%';$('spBar').style.width=hero.sp+'%';
 $('shells').firstElementChild.style.width=(hero.mag/30*100)+'%';
 $('mag').style.color=hero.mag<7?'var(--accent)':'';
 val('wave','0'+(level+1));
 let n=enemies.length+pending;
 val('remain',interlude?'WEITER IN '+Math.ceil(interlude)+' S':n+(n===1?' INFIZIERTER':' INFIZIERTE'));
 const hx=(hero.x-view.x)*scale,hy=(hero.y-view.y-40)*scale;
 const bottom=hy>height-176,top=hy<134;
 const fade=(selector,low)=>{const el=document.querySelector(selector);if(el)el.style.opacity=low?'.28':'1';};
 fade('.radar',hx<225&&(small?hy<240:bottom));
 fade('.weapon',hx>width-325&&hy>height-(small?260:140));
 fade('.battle',top&&Math.abs(hx-width/2)<155);
 fade('.vitals',top&&hx<305);
 fade('.actions',top&&hx>width-160);
 $('help').style.opacity=time>4||bottom?'0':'1';$('toast').style.opacity=toastTimer>0?'1':'0';
}
function bind(){
 $('pause').onclick=$('resume').onclick=pause;$('again').onclick=reset;$('sound').onclick=mute;
 let touchInput=false;
 window.addEventListener('pointerdown',e=>{touchInput=e.pointerType==='touch';},true);
 const touchGame=()=>touchInput||mobile();
 window.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey||e.repeat)return;
  if(e.code==='Escape'||e.code==='KeyP'){pause();return;}
  if(e.code==='KeyM'){mute();return;}
  if(!['KeyW','KeyS','KeyA','KeyD','ArrowLeft','ArrowUp','ArrowDown','ArrowRight','KeyF','Space','KeyR'].includes(e.code))return;
  if(!begin())return;
  e.preventDefault();pressed.add(e.code);
  if(e.code==='KeyR')reload();if(e.code==='Space')dodge();
 });
 window.addEventListener('keyup',e=>pressed.delete(e.code));
 const mouse=e=>{pointer.active=true;pointer.x=e.clientX;pointer.y=e.clientY;touch=false;};
 field.addEventListener('pointermove',e=>{if(e.pointerType!=='touch')mouse(e);});
 field.addEventListener('pointerdown',e=>{
  if(e.button!==0||!begin())return;
  if(e.pointerType==='touch')e.preventDefault();
  field.setPointerCapture(e.pointerId);mouse(e);pointer.held=true;aim();shoot();
 });
 field.addEventListener('lostpointercapture',()=>pointer.held=false);
 field.addEventListener('contextmenu',e=>e.preventDefault());
 for(const key of ['move','fire']){
  const pad=$(key);
  function drag(e){
   if(sticks[key].id!==e.pointerId)return;
   const box=pad.getBoundingClientRect(),r=box.width*.34;
   const x=e.clientX-box.left-box.width/2,y=e.clientY-box.top-box.height/2;
   let k=Math.min(1,r/Math.max(.01,Math.hypot(x,y)));
   sticks[key]={id:e.pointerId,x:x*k/r,y:y*k/r};
   pad.querySelector('i').style.transform='translate('+x*k+'px,'+y*k+'px)';
  }
  pad.addEventListener('pointerdown',e=>{
   if(sticks[key].id!=null||!begin())return;
   e.preventDefault();
   touch=true;pad.setPointerCapture(e.pointerId);sticks[key].id=e.pointerId;drag(e);
   if(key==='fire'){aim();shoot();}
  });
  pad.addEventListener('pointermove',drag);
  function release(e){
   if(sticks[key].id!==e.pointerId)return;
   sticks[key]={x:0,y:0};pad.querySelector('i').style.transform='';
  }
  for(const event of ['pointerup','pointercancel','lostpointercapture'])pad.addEventListener(event,release);
  pad.addEventListener('contextmenu',e=>e.preventDefault());
 }
 $('evade').onpointerdown=()=>{if(begin())dodge();};
 $('reload').onpointerdown=()=>{if(begin())reload();};
 window.addEventListener('resize',resize);
 // A mobile web view can lose focus briefly while both thumbs are still down.
 // Keep pointer capture alive until release, cancellation or an actual app switch.
 window.addEventListener('blur',()=>{
  if(touchGame())return;
  if(mode==='play')pause();else clearInput();
 });
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){
   if(!touchGame()&&mode==='play')pause();
   else clearInput();
  }
  audio.pause(document.hidden||mode==='pause');
 });
}
