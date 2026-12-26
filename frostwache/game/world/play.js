'use strict';
const $=id=>document.getElementById(id);
const dist=(a,b)=>hypot(a.x-b.x,a.z-b.z);
const wrap=a=>Math.atan2(sin(a),cos(a));
const sound=new GameAudio(),engine=new DriveAudio(sound);
const pressed=new Set(),sticks={move:{x:0,y:0},fire:{x:0,y:0}},cursor={x:0,y:0,held:false,active:false};
const isPhone=()=>getComputedStyle($('touch')).display!=='none';
const lootNames=['Verbandskasten','Munition','Benzin','Proviant'];
let v,county,map,player,car,driving,mode='loading',before='ready',items=[],enemies=[],target=null;
let clock=0,played=0,flash=0,notice=0,hit=0,wheel=0,spawnTimer=0,stashTimer=0,radarTimer=0;
let touchInput=false,activeShot=null,last=0;
const focus=()=>driving?car:player;
const key=(a,b)=>Number(pressed.has(a)||pressed.has(b));
function clear(){
 pad.rearm();
 pressed.clear();cursor.held=false;
 for(let k of ['move','fire']){
  sticks[k]={x:0,y:0};$(k).querySelector('i').style.transform='';
 }
 $('gas').classList.remove('held');$('brake').classList.remove('held');
}
function begin(){
 if(!['play','ready'].includes(mode))return false;
 sound.unlock();mode='play';return true;
}
function say(msg,d=2.2){notice=d;$('toast').textContent=msg;}
function save(){
 if(!player||player.hp<=0)return;
 const data={player,car,driving,target,played,collected:county.items.filter(d=>d.collected).map(d=>d.id)};
 try{localStorage.setItem('frostwache.maine.1',JSON.stringify(data));}catch{}
}
function reset(load=false){
 player={x:-2.7,z:2.55,yaw:-1.78,heading:-1.78,light:true,vx:0,vz:0,pace:0,hp:100,sp:100,mag:30,reserve:90,bag:[0,0,0,0],kills:0,found:0,phase:0,run:0,cool:0,reload:0,inv:0,dash:0};
 car={x:1.1,z:.48,yaw:Math.PI*.5,speed:0,fuel:100,turn:0,trip:0,braking:false};
 driving=false;target=null;clock=played=wheel=notice=flash=hit=stashTimer=radarTimer=0;spawnTimer=6;
 if(!load){v.snow.tiles.clear();v.snow.data.fill(0);v.snow.time=v.snow.next=0;v.snow.tex.needsUpdate=true;}
 for(let d of county.items)d.collected=false;
 if(load)try{
  const data=JSON.parse(localStorage.getItem('frostwache.maine.1'));
  if(data&&land(data.player.x,data.player.z)&&land(data.car.x,data.car.z)){
   Object.assign(player,data.player,{cool:0,reload:0,inv:1,dash:0,run:0,vx:0,vz:0,pace:0});
   Object.assign(car,data.car,{speed:0,turn:0,braking:false});driving=data.driving;
   target=data.target;played=data.played;
   for(let id of data.collected)if(county.items[id])county.items[id].collected=true;
  }
 }catch{}
 v.yaw=Math.PI/4;v.zoom=1;
 clear();cursor.active=false;mode='ready';$('overlay').hidden=true;$('hud').hidden=false;
 sound.pause(false);flash=0;v.torch.intensity=0;v.motes.length=0;
 if(activeShot)activeShot.visible=false;
 for(let e of enemies)v.scene.remove(e.m);
 enemies=[];
 for(const [x,z] of [[-13,-.7],[15,3],[24,-3],[-32,4],[4,-23]])if(hypot(focus().x-x,focus().z-z)>8)spawn(x,z);
 for(let i=0;i<11;i++)v.snow.stamp(-2.7-i*.47,2.55+i*.145+(i%2?.13:-.13),1.87,false);
 county.reveal(focus().x,focus().z,driving);
 changeDash();redraw(.01,true);save();
}
function changeDash(){
 $('hud').classList.toggle('driving',driving);$('dash').hidden=!driving;v.hero.visible=!driving;
 $('light').hidden=driving;
 $('light').setAttribute('aria-pressed',String(player.light));
 controlHints();
}
function enter(){
 if(!begin())return;
 if(driving){
  if(abs(car.speed)>2.6){say('Zum Aussteigen bremsen');return;}
  let spot;
  for(let off of [1,-1,1.34,-1.34])for(let f of [.15,-1,1.2]){
   let x=car.x+cos(car.yaw)*off*1.95+f*sin(car.yaw),z=car.z-sin(car.yaw)*off*1.95+f*cos(car.yaw);
   if(county.valid(x,z,.41)&&!county.roomAt(x,z)&&!spot)spot={x,z};
  }
  if(!spot){say('Kein Platz zum Aussteigen');return;}
  Object.assign(player,spot,{yaw:car.yaw,inv:1.5,run:0,vx:0,vz:0,pace:0});car.speed=0;driving=false;
 }else{
  const door=county.doorAt(player.x,player.z);
  if(door){transitionDoor(door);return;}
  if(county.roomAt(player.x,player.z))return;
  if(dist(player,car)>5.35){say('Geh näher an den Pickup');return;}
  driving=true;player.reload=0;
  if(isPhone())say('Links lenken · Rechts Gas geben',2);
 }
 county.reveal(focus().x,focus().z,driving);clear();changeDash();save();
}
function nearCar(x,z){
 const dx=x-car.x,dz=z-car.z,ax=sin(car.yaw),az=cos(car.yaw);
 return abs(dx*ax+dz*az)<2.86&&abs(dx*az-dz*ax)<1.32;
}
function drive(dt){
 const steer=clamp(key('KeyA','ArrowLeft')-key('KeyD','ArrowRight')-sticks.move.x-pad.move.x,-1,1);
 const gas=key('KeyW','ArrowUp')||key('gas')||pad.r2,brake=key('KeyS','ArrowDown')||key('brake')||pad.l2;
 const throttle=gas-brake,old=car.speed;
 const road=roadDist(car.x,car.z)<4.4;
 const limit=road?25:14;
 car.turn=mix(car.turn,steer,1-Math.exp(-7*dt));
 const park=pressed.has('Space')||pad.down(1);
 car.braking=Boolean(brake||park);
 if(car.fuel>0&&throttle&&!park){
  car.speed+=throttle*(old*throttle<0?14:road?7.2:5.4)*dt;
  car.speed=clamp(car.speed,-8,max(limit,old-dt*7));
 }else car.speed=Math.sign(old)*max(0,abs(old)-dt*(park?16:road?3.9:6));
 if(car.fuel<=0&&gas)say('Tank leer · Benzin im Rucksack nutzen');
 const da=car.turn*clamp(car.speed/4,-1,1)*dt*(1.68-.041*abs(car.speed));
 const yaw=car.yaw+da,ax=sin(yaw),az=cos(yaw),ds=car.speed*dt;
 const x=car.x+ax*ds,z=car.z+az*ds;
 let blocked=false;
 for(const f of [-1.76,0,1.76])if(!county.valid(x+ax*f,z+az*f,1.03))blocked=true;
 if(blocked){
  if(abs(car.speed)>4){sound.play('hurt',0,.38);say('Hindernis · Zurücksetzen');}
  car.speed=0;
  // Allow the wheels to steer away from a wall rather than trapping the truck.
  return;
 }
 car.x=x;car.z=z;car.yaw=yaw;car.trip+=ds;car.fuel=max(0,car.fuel-abs(ds)*(road?.025:.034));
 wheel+=abs(ds);
 if(wheel>.089){
  for(let i=0;i<2;i++)for(let side of [-1,1]){
   const f=i?1.65:-1.65;
   const wx=x+ax*f+az*.89*side,wz=z+az*f-ax*.89*side;
   v.snow.stamp(wx,wz,yaw,true);
   if(!i&&abs(car.speed)>2&&!bridge(wx,wz)&&seaDist(wx,wz)>12)v.spray(wx,wz,-ax*car.speed*.18,-az*car.speed*.18,2);
  }
  wheel=0;
 }
}
function controls(){
 let x=key('KeyD','ArrowRight')-key('KeyA','ArrowLeft'),
     y=key('KeyS','ArrowDown')-key('KeyW','ArrowUp');
 const keyboard=x||y;
 if(!keyboard){
  const stick=pad.active?pad.move:sticks.move;x=stick.x;y=stick.y;
  if(!pad.active){
   const size=hypot(x,y),k=clamp((size-.075)/.925)/max(size,.001);
   x*=k;y*=k;
  }
 }
 const len=max(1,hypot(x,y));
 return {x:(x*cos(v.yaw)+y*sin(v.yaw))/len,z:(-x*sin(v.yaw)+y*cos(v.yaw))/len,analog:!keyboard};
}
function dodge(){
 if(player.sp<32||driving||player.dash>0)return;
 const m=controls(),n=hypot(m.x,m.z);
 player.dodge=n<.2?{x:sin(player.yaw),z:cos(player.yaw)}:{x:m.x/n,z:m.z/n};
 player.dash=.215;player.inv=.42;player.sp-=32;sound.play('dodge');
}
function walk(dt){
 const dash=player.dash>0,m=dash?player.dodge:controls(),power=clamp(hypot(m.x,m.z));
 const onFloor=county.roomAt(player.x,player.z);
 let sprint=m.analog?smooth(.72,1,power):Number(pressed.has('ShiftLeft'));
 if(player.sp<1)player.tired=true;
 if(player.sp>28)player.tired=false;
 if(player.tired||onFloor)sprint=0;
 const rate=dash?12:onFloor?3.5:mix(4.15,6.5,sprint);
 const blend=dash?1:1-Math.exp(-dt*(power>0?16:23));
 player.vx=mix(player.vx,m.x*rate,blend);
 player.vz=mix(player.vz,m.z*rate,blend);
 if(abs(player.vx)<.008)player.vx=0;
 if(abs(player.vz)<.008)player.vz=0;
 const ox=player.x,oz=player.z;
 county.move(player,player.vx*dt,player.vz*dt);
 if(nearCar(player.x,player.z)){
  if(!nearCar(ox,player.z))player.x=ox;
  else if(!nearCar(player.x,oz))player.z=oz;
  else{player.x=ox;player.z=oz;}
 }
 const dx=player.x-ox,dz=player.z-oz,ds=hypot(dx,dz),pace=min(6.5,ds/dt);
 if(dx===0)player.vx=0;
 if(dz===0)player.vz=0;
 player.pace=pace;
 player.run=mix(player.run,clamp(pace/4.15),1-Math.exp(-dt*17));
 if(ds>.00005){
  const angle=Math.atan2(dx,dz);
  player.heading=angle;
  const aiming=cursor.active||sticks.fire.id!=null||pressed.has('KeyF')||pad.active&&(pad.l2>.1||pad.r2>.1||pad.aim.x||pad.aim.y);
  if(!aiming)player.yaw+=wrap(angle-player.yaw)*(1-Math.exp(-dt*20));
  const old=player.phase;
  player.phase+=Math.PI*ds/Actors.stepLength(pace);
  const step=floor(player.phase/Math.PI);
  if(floor(old/Math.PI)!==step){
   const lead=Actors.footLead(pace),offset=step%2?-.11:.11;
   const facing=cos(angle-player.yaw)<0?angle+Math.PI:angle;
   const fx=player.x+offset*cos(facing)+lead*sin(angle),fz=player.z-offset*sin(facing)+lead*cos(angle);
   const hard=county.roomAt(fx,fz)||county.porchAt(fx,fz);
   sound.play(hard?'floor':'step',offset,.25+.54*clamp(pace/4));
   if(!hard){
    v.snow.stamp(fx,fz,facing);
    if(pace>1.3&&!bridge(fx,fz)&&seaDist(fx,fz)>12)v.spray(fx,fz,-dx/dt*.16,-dz/dt*.16,Math.ceil(pace));
   }
  }
 }
 if(!dash)player.sp=clamp(player.sp+dt*(pace>2.9&&sprint>0?-22*sprint:13),0,100);
 if(!!onFloor!==!!county.roomAt(player.x,player.z))sound.play('door',0,.75);
 county.reveal(player.x,player.z,false);
 if(abs(player.x+597)<.25||abs(player.z)>596.8)say('Grenze von Oak County');
}
function reload(){
 if(driving||player.mag>=30||player.reload)return;
 if(!player.reserve){say('Keine Munition · Suche Vorräte');return;}
 player.reload=1.36;sound.play('reload');
}
const ray=new T.Raycaster(),aimPlane=new T.Plane(new T.Vector3(0,1,0),0),aimPoint=new T.Vector3();
function aim(){
 const auto=pressed.has('KeyF')||sticks.fire.id!=null&&hypot(sticks.fire.x,sticks.fire.y)<.2;
 if(pad.active&&(pad.aim.x||pad.aim.y)){
  // Compensate for the isometric foreshortening of the ground plane.
  player.yaw=v.yaw+Math.atan2(pad.aim.x,pad.aim.y*Math.sqrt(3));
 }else if(!auto&&cursor.active){
  ray.setFromCamera(new T.Vector2(cursor.x/innerWidth*2-1,1-cursor.y/innerHeight*2),v.camera);
  aimPlane.constant=-county.walkY(player.x,player.z)-1.04;
  if(ray.ray.intersectPlane(aimPlane,aimPoint))player.yaw=Math.atan2(aimPoint.x-player.x,aimPoint.z-player.z);
 }else if(!auto&&sticks.fire.id!=null){
  player.yaw=v.yaw+Math.atan2(sticks.fire.x,sticks.fire.y*Math.sqrt(3));
 }
 let best=null,score=Infinity;
 for(let e of enemies){
  if(e.hp<=0)continue;
  const d=dist(player,e),ang=Math.atan2(e.x-player.x,e.z-player.z);
  const a=abs(wrap(ang-player.yaw));
  if(auto&&d<14&&d<score&&county.clearPath(e,player)||!auto&&sticks.fire.id!=null&&a<.32&&a*18+d<score){
   score=auto?d:a*18+d;best=e;
  }
 }
 if(best)player.yaw=Math.atan2(best.x-player.x,best.z-player.z);
 return !auto||!!best;
}
function spawn(x,z){
 if(!county.valid(x,z)||county.roomAt(x,z))return;
 let m=Actors.person(1+floor(random()*4));v.scene.add(m);
 enemies.push({x,z,m,yaw:Math.atan2(focus().x-x,focus().z-z),hp:3,phase:range(0,TAU),speed:range(.84,1.71),cool:0,stagger:0,alert:false,walk:0,dead:0});
}
function kill(e){
 e.hp=0;player.kills++;sound.play('hit',0,.45);e.walk=0;
}
function fire(){
 if(driving||player.cool>0||player.reload>0)return;
 if(player.mag===0){reload();player.cool=.3;return;}
 player.mag--;player.cool=.112;pad.rumble(.28,65);sound.play('shoot');
 const u=sin(player.yaw),w=cos(player.yaw);
 let range=52,victim=null;
 for(const e of enemies){
  const x=e.x-player.x,z=e.z-player.z,d=x*u+z*w;
  if(e.hp>0&&d>0&&d<range&&abs(x*w-z*u)<.52+d*.018){range=d;victim=e;}
 }
 for(let d=.22;d<range;d+=.14)if(!county.valid(player.x+u*d,player.z+w*d,.04)){range=d;victim=null;break;}
 if(victim){
  sound.play('hit');victim.stagger=.17;victim.alert=true;
  const dead=--victim.hp===0;
  if(dead)kill(victim);
  Gore.shot({x:victim.x,y:county.walkY(victim.x,victim.z)+1.25,z:victim.z,dx:u,dz:w,kill:dead,indoor:!!county.roomAt(victim.x,victim.z)});
 }
 if(!activeShot){
  activeShot=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:0xffe59d,transparent:true,opacity:.68}));
  activeShot.frustumCulled=false;v.scene.add(activeShot);
 }
 const muzzle=clamp(range-.19,.06,1);
 const from=new T.Vector3(player.x+u*muzzle,county.walkY(player.x,player.z)+1.4,player.z+w*muzzle);
 v.torch.position.copy(from);flash=.067;
 const to=new T.Vector3(player.x+u*range,0,player.z+w*range);to.y=county.walkY(to.x,to.z)+1;
 const attr=activeShot.geometry.attributes.position;
 if(!attr)activeShot.geometry.setFromPoints([from,to]);
 else{attr.setXYZ(0,from.x,from.y,from.z);attr.setXYZ(1,to.x,to.y,to.z);attr.needsUpdate=true;}
 if(!player.mag)reload();
}
function hostiles(dt){
 const p=focus();
 spawnTimer-=dt;
 if(spawnTimer<=0){
  spawnTimer=driving?1.5:4;
  if(enemies.length<7){
   const a=range(0,TAU),r=range(19,38);
   spawn(p.x+r*sin(a),p.z+r*cos(a));
  }
 }
 for(const e of enemies){
  if(e.hp<=0){e.dead+=dt;continue;}
  e.cool-=dt;e.stagger-=dt;
  const d=dist(e,p);const hears=driving?21:player.pace>4.4?15:player.pace>2.2?9:4.7;
  if(d<hears||flash>0&&d<29||!driving&&player.light&&d<11&&county.clearPath(e,p))e.alert=true;
  if(e.stagger>0)continue;
  if(e.alert&&d>1.06){
   const house=county.openHouse;
   let goal=p;
   if(house&&!county.roomAt(e.x,e.z)){
    const local=(e.z-house.z)*house.sign;
    if(local<4.2&&abs(e.x-house.x)>4.95||local< -4){
     goal={x:house.x+Math.sign(e.x-house.x||1)*5.85,z:house.z+house.sign*6.28};
    }else if(abs(e.x-house.x)>.46&&local>4.12)goal={x:house.x,z:house.z+house.sign*6.24};
    else goal={x:house.x,z:house.z+house.sign*3.51};
   }
   e.yaw=Math.atan2(goal.x-e.x,goal.z-e.z);const x=e.x,z=e.z;
   const step=e.speed*dt;
   county.move(e,step*sin(e.yaw),step*cos(e.yaw));
   if(!driving&&nearCar(e.x,e.z)){e.x=x;e.z=z;}
   if(hypot(e.x-x,e.z-z)<step*.22)county.move(e,step*cos(e.yaw),-step*sin(e.yaw));
   e.walk=hypot(e.x-x,e.z-z);e.phase+=e.walk*5.8;
   if(e.phase>TAU){e.phase-=TAU;if(!county.roomAt(e.x,e.z))v.snow.stamp(e.x,e.z,e.yaw);}
  }else e.walk=0;
  if(driving&&nearCar(e.x,e.z)){
   if(abs(car.speed)>3.2)kill(e);
   else{const len=max(.01,dist(e,p));county.move(e,(e.x-p.x)*dt*3/len,(e.z-p.z)*dt*3/len);}
  }else if(!driving&&d<1.38&&e.cool<0&&player.inv<=0&&county.clearPath(e,player)){
   pad.rumble(.83,180);
   e.cool=1.4;player.inv=.65;player.hp=max(0,player.hp-13);hit=.39;sound.play('hurt');
   if(!player.hp){dialog('dead');sound.play('loss');return;}
  }
  if(d<9&&random()<.09*dt)sound.play('growl',0,.38);
 }
 enemies=enemies.filter(e=>{
  if(e.dead<9&&dist(p,e)<67)return true;
  v.scene.remove(e.m);return false;
 });
}
function collect(){
 if(driving)return;
 for(let d of county.items){
  if(!d.collected&&dist(player,d)<1.72&&(!d.home||county.roomAt(player.x,player.z)===d.home)&&county.clearPath(player,d)){
   d.collected=true;player.found++;player.bag[d.kind]++;
   if(d.kind===1){player.reserve+=30;player.bag[1]--;if(!player.mag)reload();}
   say(d.kind===1?'+30 Patronen':'+1 '+lootNames[d.kind]);sound.play('pickup');save();
  }
 }
}
function showSupplies(){
 let i=0;
 for(const d of county.items){
  if(d.collected||d.home&&county.openHouse!==d.home||dist(focus(),d)>31)continue;
  if(!items[i]){
   const box=new T.Group();
   piece(box,0,.24,0,.79,.48,.54,0x684528);
   piece(box,0,.49,0,.84,.092,.59,0x917456);
   for(const s of [-1,1])piece(box,.26*s,.26,0,.063,.52,.57,0x2b3237);
   piece(box,0,.23,.275,.26,.18,.018,0xf5c671);
   const jewel=new T.Mesh(new T.OctahedronGeometry(.15),new T.MeshBasicMaterial({color:0xffb539}));
   box.add(jewel);box.userData.jewel=jewel;v.scene.add(box);items.push(box);
  }
  let box=items[i++];box.position.set(d.x,d.y,d.z);box.visible=true;
  box.userData.jewel.position.y=1+.1*sin(clock*2.7);box.userData.jewel.rotation.y=clock*2;
 }
 for(;i<items.length;i++)items[i].visible=false;
}
function tick(dt){
 played+=dt;stashTimer+=dt;notice-=dt;flash-=dt;hit-=dt;
 player.inv-=dt;player.cool-=dt;player.dash-=dt;
 if(player.reload>0){
  player.reload=max(0,player.reload-dt);
  if(player.reload===0){
   const n=min(player.reserve,30-player.mag);player.reserve-=n;player.mag+=n;
  }
 }
 if(driving)player.sp=min(100,player.sp+dt*13);

 if(driving)drive(dt);
 else{
  walk(dt);const canFire=aim();if(canFire&&(cursor.held||pad.down(7)||pressed.has('KeyF')||sticks.fire.id!=null))fire();collect();
 }
 hostiles(dt);
 if(target&&dist(focus(),target)<5){target=null;say('Ziel erreicht');}
 if(stashTimer>4){stashTimer=0;save();}
}
function inventory(){
 $('items').replaceChildren();
 for(let [i,label] of lootNames.entries()){
  let row=document.createElement('div');row.className='stock';
  let name=document.createElement('span');name.textContent=label+'  × '+(i===1?player.reserve:player.bag[i]);row.append(name);
  let btn=document.createElement('button');btn.textContent=['Heilen','Nachladen','Tanken','Essen'][i];
  btn.disabled=i===1?!player.reserve||player.mag===30||driving||player.reload>0:!player.bag[i];row.append(btn);
  btn.onclick=()=>{
   let msg='';
   if(i===1){reload();resume();return;}
   if(i===0&&player.hp>=100)msg='Du bist bereits gesund.';
   else if(i===2&&!driving&&dist(car,player)>5.35)msg='Geh zum Pickup, um zu tanken.';
   else if(i===2&&car.fuel>=99.95)msg='Der Tank ist voll.';
   else if(i===3&&player.hp>=100&&player.sp>=100)msg='Gesundheit und Ausdauer sind voll.';
   if(!msg){
    if(i===0)player.hp=min(100,player.hp+50);
    if(i===2)car.fuel=min(100,car.fuel+42);
    if(i===3){player.hp=min(100,player.hp+16);player.sp=100;}
    player.bag[i]--;save();inventory();return;
   }
   $('feedback').textContent=msg;
  };
  $('items').append(row);
 }
 $('feedback').textContent='Gesundheit '+player.hp+' % · Tank '+Math.round(car.fuel)+' %';
}
function atlas(){
 map.draw($('county'),focus(),car,enemies,v.yaw,true,target);
 $('removeTarget').hidden=!target;
 $('mapHint').textContent=target?'Wegpunkt · '+Math.round(dist(focus(),target))+' m':'Auf die Karte tippen, um ein Ziel zu markieren.';
}
function dialog(type){
 if(!['play','ready'].includes(mode))return;
 delete $('again').dataset.confirm;
 before=mode;mode=type;clear();padRow=repeatDirection=0;mapCursor=null;delete $('county').dataset.cursor;sound.pause(mode!=='dead');save();
 $('overlay').hidden=false;$('hud').hidden=true;$('loader').hidden=true;
 $('outcome').textContent={pause:'PAUSE',bag:'RUCKSACK',map:'KARTE',dead:'ÜBERRANNT'}[mode];
 $('pauseInfo').hidden=mode==='map'||mode==='bag';$('inventory').hidden=mode!=='bag';$('atlas').hidden=mode!=='map';
 document.querySelector('#overlay section').classList.toggle('mapPanel',mode==='map');
 $('resume').hidden=mode==='dead';$('again').hidden=!['pause','dead'].includes(mode);$('again').textContent='NEU STARTEN';
 $('objective').textContent=mode==='dead'?'Dein Streifzug ist zu Ende.':'Erkunde Oak County. Sammle die Vorräte an den goldenen Markierungen zu Fuß ein.';
 $('stats').textContent=player.found+' VORRÄTE · '+player.kills+' ERLEDIGT';
 controlHints();
 if(mode==='bag')inventory();if(mode==='map')atlas();
 const name=v.gpu?'WebGPU + Three.js':'Three.js · WebGL';
 document.querySelector('.eyebrow').textContent='FROSTWACHE   /   '+name;
}
function resume(){
 if(mode==='dead'||mode==='loading'||mode==='play'||mode==='ready')return;
 mode=before;clear();sound.pause(false);$('overlay').hidden=true;$('hud').hidden=false;
 last=performance.now();save();redraw(.01,true);
}
function changeZoom(){
 v.zoom=v.zoom>.86&&v.zoom<1.17?.74:v.zoom<=.86?1.37:1;
}
function bind(){
 window.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey||e.repeat)return;
  pad.deactivate();
  const code=e.code;
  if(code==='KeyT'){toggleLight();return;}
  if(['Escape','KeyP','KeyM','KeyB'].includes(code)){
   if(mode==='ready'||mode==='play')dialog(code==='KeyM'?'map':code==='KeyB'?'bag':'pause');
   else resume();
   return;
  }
  if(code==='KeyV'&&(mode==='play'||mode==='ready')){changeZoom();return;}
  if(!['KeyW','KeyS','KeyA','KeyD','ArrowLeft','ArrowUp','ArrowDown','ArrowRight','KeyF','Space','KeyR','ShiftLeft','KeyE'].includes(code)||!begin())return;
  e.preventDefault();pressed.add(code);
  if(code==='KeyE')enter();
  if(code==='KeyR')reload();
  if(code==='Space')dodge();
 });
 window.addEventListener('keyup',e=>pressed.delete(e.code));
 const field=$('field');

 window.addEventListener('pointerdown',e=>{pad.deactivate();touchInput=e.pointerType==='touch';},true);
 field.addEventListener('pointerdown',e=>{
  e.preventDefault();if(!begin())return;
  field.setPointerCapture(e.pointerId);
  if(e.button!==0||driving)return;
  cursor.x=e.clientX;cursor.y=e.clientY;cursor.active=cursor.held=true;aim();fire();
 });
 field.addEventListener('pointermove',e=>{

  if((e.movementX||e.movementY)&&e.pointerType==='mouse')pad.deactivate();
  if(!pad.active&&(!touchInput||cursor.held)){cursor.x=e.clientX;cursor.y=e.clientY;cursor.active=true;}
 });
 for(const type of ['pointerup','pointercancel','lostpointercapture'])field.addEventListener(type,()=>{cursor.held=false;});
 field.addEventListener('contextmenu',e=>e.preventDefault());
 field.addEventListener('wheel',e=>{e.preventDefault();v.zoom=clamp(v.zoom+e.deltaY*.001,.74,1.58);},{passive:false});
 for(const id of ['move','fire']){
  let pad=$(id),knob=pad.querySelector('i');
  const drag=e=>{
   if(sticks[id].id!==e.pointerId)return;
   const box=pad.getBoundingClientRect(),r=box.width*.34;
   const x=e.clientX-box.left-box.width/2,y=e.clientY-box.top-box.height/2;
   let k=Math.min(1,r/Math.max(.01,hypot(x,y)));
   sticks[id]={id:e.pointerId,x:x*k/r,y:y*k/r};knob.style.transform='translate('+x*k+'px,'+y*k+'px)';
  };
  pad.addEventListener('pointerdown',e=>{
   if(sticks[id].id!=null||!begin())return;
   e.preventDefault();cursor.active=false;pad.setPointerCapture(e.pointerId);sticks[id].id=e.pointerId;drag(e);
   if(id==='fire'&&aim())fire();
  });
  pad.addEventListener('pointermove',drag);
  for(const type of ['pointerup','pointercancel','lostpointercapture'])pad.addEventListener(type,e=>{
   if(sticks[id].id!==e.pointerId)return;
   sticks[id]={x:0,y:0};knob.style.transform='';
  });
  pad.addEventListener('contextmenu',e=>e.preventDefault());
 }
 for(const id of ['gas','brake']){
  let btn=$(id);
  btn.onpointerdown=e=>{if(begin()){e.preventDefault();btn.setPointerCapture(e.pointerId);pressed.add(id);btn.classList.add('held');}};
  btn.onlostpointercapture=btn.onpointercancel=btn.onpointerup=()=>{pressed.delete(id);btn.classList.remove('held');};
 }
 $('light').onclick=toggleLight;$('enter').onclick=enter;$('camera').onclick=changeZoom;
 $('evade').onpointerdown=()=>{if(begin())dodge();};$('reload').onpointerdown=()=>{if(begin())reload();};
 $('sound').onclick=()=>{
  sound.setMuted(!sound.muted);$('sound').querySelector('use').setAttribute('href',sound.muted?'#soundOff':'#soundOn');
  $('sound').title=sound.muted?'Ton einschalten':'Ton ausschalten';$('sound').setAttribute('aria-label',$('sound').title);
 };
 $('pause').onclick=()=>dialog('pause');$('resume').onclick=resume;
 $('again').onclick=()=>{if(mode==='dead'||$('again').dataset.confirm==='yes'){delete $('again').dataset.confirm;reset();}
 else{$('again').dataset.confirm='yes';$('again').textContent='SPIELSTAND ZURÜCKSETZEN?';}};
 $('bag').onclick=()=>dialog('bag');$('radar').onclick=$('openMap').onclick=()=>dialog('map');
 $('county').onclick=e=>{
  let rect=$('county').getBoundingClientRect();
  target={x:1240*((e.clientX-rect.left)/rect.width-.5),z:1240*((e.clientY-rect.top)/rect.height-.5)};atlas();
 };
 $('removeTarget').onclick=()=>{target=null;atlas();};
 window.addEventListener('resize',()=>{v.resize();redraw(.01,true);});
 window.addEventListener('blur',()=>{if(!touchInput&&!isPhone()&&mode==='play')dialog('pause');});
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){clear();save();}
  sound.pause(document.hidden||!['play','ready'].includes(mode));last=performance.now();
 });
 window.addEventListener('pagehide',save);
}
function hud(force=false){
 const p=focus(),txt=(id,value)=>{if($(id).textContent!==String(value))$(id).textContent=value;};
 txt('district',district(p.x,p.z));txt('target',target?'◆ '+Math.round(dist(p,target))+' m':'');
 txt('hp',player.hp);txt('sp',Math.ceil(player.sp));txt('mag',player.mag);txt('reserve',player.reserve);txt('loot',player.bag.reduce((n,x)=>n+x,0));
 $('hpBar').style.width=player.hp+'%';$('spBar').style.width=player.sp+'%';$('shells').firstElementChild.style.width=player.mag/30*100+'%';
 $('reloadbar').hidden=!player.reload;$('reloadbar').firstElementChild.style.width=(1-player.reload/1.36)*100+'%';
 $('toast').style.opacity=notice>0?'1':'0';
 $('help').style.opacity=played<9?'1':'0';
 const label=caseLabel();$('enter').hidden=!label||driving&&abs(car.speed)>2.6;
 const prompt=$('enter').querySelector('span');if(prompt.textContent!==label)prompt.textContent=label;
 txt('region',county.roomAt(p.x,p.z)?'IM HAUS':'MAINE · USA');
 $('glass').style.boxShadow=hit>0?'inset 0 0 90px rgba(255,32,12,'+hit*1.6+')':'none';
 if(driving){
  txt('velocity',Math.round(abs(car.speed)*3.6));txt('fuel','Tank '+Math.ceil(car.fuel)+' %');document.querySelector('.fuel i').style.width=car.fuel+'%';
 }
 if(clock>radarTimer||force){map.draw($('radar'),p,car,enemies,v.yaw,false,target);radarTimer=clock+.085;}
}
function redraw(dt,snap=false){
 v.settle(v.hero,player.x,player.z,player.yaw);
 const drift=player.heading-player.yaw;
 v.hero.userData.animate(player.phase,player.run,flash>0?1:0,player.reload>0?sin(player.reload/1.36*Math.PI):0,
  {forward:cos(drift),side:sin(drift),time:clock,pace:player.pace});
 v.lampOn=player.light&&!driving;
 v.settle(v.truck,car.x,car.z,car.yaw,true);v.truck.userData.animate(car.trip,car.turn,car.braking);
 for(let e of enemies){
  v.settle(e.m,e.x,e.z,e.yaw);
  e.m.userData.animate(e.phase,e.walk>.001?1:0,e.cool>1?1:0,0);
  e.m.rotation.x=e.hp<=0?min(1.48,e.dead*6):e.stagger>0?-.3:0;
  if(e.hp<=0)e.m.position.y+=.17;
 }
 showSupplies();Gore.update(dt,focus());
 v.torch.intensity=max(0,flash)*85;if(activeShot)activeShot.visible=flash>.019;
 sound.setIndoors?.(!driving&&!!county.roomAt(player.x,player.z));
 engine.update(car.speed,driving,clamp(1-waterDist(focus().x,focus().z)/26));
 v.paint(focus(),car,dt,clock,driving,snap);hud(snap);
}
function frame(now){
 const dt=clamp((now-last)/1000,0,.135);last=now;
 pollController(dt,now);
 if(!document.hidden&&(mode==='play'||mode==='ready')){
  clock+=dt;
  if(mode==='play'){
   const n=Math.ceil(dt*120);for(let i=0;i<n&&mode==='play';i++)tick(dt/n);
  }else notice-=dt;
  redraw(dt);
 }
 requestAnimationFrame(frame);
}
async function boot(){
 try{
  v=new Vista($('field'));
  const display=document.createElement('canvas');
  display.hidden=true;display.id='cinematic';$('field').after(display);
  v.gpu=window.CinemaGPU?await CinemaGPU.create(display):null;
  if(!v.gpu)display.remove();else document.body.classList.add("with-gpu");
  county=v.county;map=new CountyMap(county);Gore.init(v);bind();reset(true);
  $('loader').hidden=true;last=performance.now();requestAnimationFrame(frame);
 }catch(e){
  console.error(e);$('loader').innerHTML='<div>3D-START FEHLGESCHLAGEN</div><small>Grafikbeschleunigung im Browser prüfen</small><a href="kreuzung.html">Zur klassischen Version</a>';
 }
}
boot();
