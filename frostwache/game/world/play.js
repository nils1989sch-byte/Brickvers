'use strict';
const $=id=>document.getElementById(id);
const dist=(a,b)=>hypot(a.x-b.x,a.z-b.z);
const wrap=a=>Math.atan2(sin(a),cos(a));
const sound=new GameAudio(),engine=new DriveAudio(sound);
if(typeof Voices!=='undefined')Voices.init();
const pressed=new Set(),sticks={move:{x:0,y:0},fire:{x:0,y:0}},cursor={x:0,y:0,held:false,active:false};
const isPhone=()=>getComputedStyle($('touch')).display!=='none';
// Supply crates heal; no fuel, food or stamina to manage. Both guns have an
// endless reserve: mag rounds, reload seconds, rate seconds between shots.
// The shotgun hits everything in a cone (reach, spread) and hurts more up close.
const HEAL=35,REGEN={wait:4,rate:12},ROLL=.66,DODGE_COOL=.88; // the roll itself, and from one roll to the next
const WEAPONS={
 rifle:{name:'Sturmgewehr',mag:30,reload:1.6,rate:.112,sound:'shoot',low:8},
 pistol:{name:'Pistole',mag:15,reload:1.25,rate:.235,sound:'pistol',low:4,force:1.5},
 shotgun:{name:'Schrotflinte',mag:8,reload:2.1,rate:.72,sound:'shotgun',low:2,reach:17,spread:.17,most:7},
 axe:{name:'Feuerwehraxt',melee:true,rate:.5,reach:2.3,spread:.9,most:4,hurt:1}
};
const gun=()=>WEAPONS[player?.weapon]||WEAPONS.rifle;
// In the story he owns only what he found (player.guns) and counts his rounds
// (player.ammo); there the pistol takes the place of the rifle.
const mainGun=()=>player?.guns?'pistol':'rifle',owns=n=>player?.guns?player.guns.includes(n):n!=='pistol';
const reserve=()=>player?.ammo?player.ammo[firearm()]|0:Infinity;
// Full magazines as a gift, except where rounds are counted.
const topUp=()=>{if(player.ammo)return;player.mag=magSize();player.spare=magSize(otherGun());};
// With the axe in hand player.mag still belongs to the gun carried before it.
const firearm=()=>(player?.weapon==='axe'?player.last:player?.weapon)==='shotgun'?'shotgun':mainGun();
// The camera opens at its widest step (scene.js: frame height × zoom); V,
// ↓ and the mouse wheel change it afterwards.
// Finds in the wild (places.js gifts) upgrade both guns for good.
const magSize=(w=WEAPONS[firearm()])=>player?.gifts?.includes('drum')?w.mag*2:w.mag,reloadTime=()=>player?.gifts?.includes('quick')?gun().reload*.5:gun().reload;
const ZOOM_FAR=1.58,ZOOM_NEAR=.74;
// Logic tests may set this false to begin on the street by the pickup as
// before; a new game starts inside the house nearest the pickup.
let homeStart=true;
let v,county,player,car,driving,mode='loading',before='ready',items=[],enemies=[],target=null;
let clock=0,played=0,flash=0,notice=0,hit=0,wheel=0,spawnTimer=0,stashTimer=0,radarTimer=0;
let touchInput=false,activeShot=null,last=0,slowmo=0,rumbleTimer=0,smokeTimer=0;
// Crowd bookkeeping: grid rebuild timer, last hit-stop, last moment of action (calm HUD), frame counter for LOD.
let gridTimer=0,lastStop=-9,action=0,frameNo=0,killPop=0;
const debris=[];
const focus=()=>driving?car:player;
const key=(a,b)=>Number(pressed.has(a)||pressed.has(b));
// keep: the controls stay the same (a scripted moment is over), so whoever
// already holds a direction simply goes on walking.
const STEER=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft'];
function clear(keep=false){
 pad.rearm(keep);
 for(const k of [...pressed])if(!keep||!STEER.includes(k))pressed.delete(k);
 cursor.held=false;
 for(let k of ['move','fire']){
  if(keep&&k==='move')continue;
  sticks[k]={x:0,y:0};$(k).querySelector('i').style.transform='';
 }
 $('gas').classList.remove('held');$('brake').classList.remove('held');
}
function begin(){
 if(!['play','ready'].includes(mode))return false;
 sound.unlock();mode='play';return true;
}
function say(msg,d=2.2){notice=d;$('toast').textContent=msg;}
// Daycycle lives in scene.js, which the logic tests do not load.
const daycycle=()=>typeof Daycycle!=='undefined'?Daycycle:null;
const climate=()=>typeof Climate!=='undefined'?Climate:null;
let sky='leicht';
function clockText(){
 const h=daycycle()?.time??1,m=floor(h*60)%60;
 return String(floor(h)).padStart(2,'0')+':'+String(m).padStart(2,'0');
}
// The story keeps its own save and its own rules (story.js).
const inTale=()=>typeof Story!=='undefined'&&Story.on;
const otherGun=()=>firearm()==='shotgun'?WEAPONS[mainGun()]:WEAPONS.shotgun;
const StoryFiles=(()=>{
 const key='frostwache.maine.1',undoKey=key+'.beforeImport';
 let pending=null,undo=null,file=null,reading=0,volatile=false;
 const read=name=>{try{return localStorage.getItem(name)}catch{return null}};
 const snapshot=()=>!Swarm.on&&!inTale()&&player?.hp>0?JSON.stringify(storySnapshot()):read(key);
 function validate(raw){
  const check=ok=>{if(!ok)throw Error('Ungültiger Spielstand')};
  check(typeof raw==='string'&&raw.length<=3000000);
  const doc=JSON.parse(raw,(k,v)=>{
   check(!['__proto__','prototype','constructor'].includes(k));
   if(typeof v==='number')check(Number.isFinite(v)&&Math.abs(v)<1e10);
   return v;
  });
  const wrapped=Object.hasOwn(doc,'format');
  check(!wrapped||(doc.format==='Frostwache'&&doc.version===1));
  const d=wrapped?doc.world:doc;
  const num=Number.isFinite,arr=(v,n)=>Array.isArray(v)&&v.length<=n;
  const record=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
  const counts=v=>record(v)&&Object.entries(v).every(([k,n])=>['metal','tech','chem','tape','frag','molotov'].includes(k)&&Number.isInteger(n)&&n>=0&&n<=999);
  const pos=o=>o&&num(o.x)&&num(o.z)&&Math.abs(o.x)<2000&&Math.abs(o.z)<2000;
  const copy=(o,keys)=>Object.fromEntries(keys.split(' ').filter(k=>Object.hasOwn(o,k)).map(k=>[k,o[k]]));
  const p=d.player;
  check(pos(p)&&land(p.x,p.z)&&num(p.hp)&&p.hp>0&&p.hp<=100&&num(p.yaw)&&num(p.heading));
  check(num(d.played)&&d.played>=0&&typeof d.driving==='boolean'&&typeof p.weapon==='string'&&Object.hasOwn(WEAPONS,p.weapon));
  check(!d.target||pos(d.target));
  check(arr(d.collected,50000)&&d.collected.every(i=>Number.isInteger(i)&&i>=0));
  const out=copy(p,'x z yaw heading light hp kills found hordes shots phase weapon mag spare gifts seen tower high frag molotov toss last rows sackNo sacks pack looted left mats made');
  for(const name of ['phase','high'])check(out[name]==null||num(out[name]));
  for(const name of ['kills','found','hordes','shots','mag','spare','rows','sackNo','frag','molotov'])check(out[name]==null||Number.isInteger(out[name])&&out[name]>=0);
  for(const name of ['tower','light'])check(out[name]==null||typeof out[name]==='boolean');
  for(const name of ['seen','gifts','looted','made'])check(out[name]==null||arr(out[name],50000)&&out[name].every(t=>typeof t==='string'&&t.length<256));
  check(!out.pack||arr(out.pack,32)&&out.pack.every(q=>q&&typeof q.id==='string'&&Number.isInteger(q.at)&&Number.isInteger(q.n)));
  check(!out.sacks||arr(out.sacks,4096)&&out.sacks.every(q=>pos(q)&&num(q.y)&&typeof q.id==='string'&&
   (q.home==null||typeof q.home==='string')&&counts(q.items)));
  check(out.mats==null||counts(out.mats));
  check(out.left==null||record(out.left)&&Object.values(out.left).every(counts));
  if(!['rifle','shotgun'].includes(out.last))delete out.last;
  if(!['frag','molotov'].includes(out.toss))out.toss='frag';
  const carData=c=>{
   check(pos(c)&&num(c.yaw)&&typeof c.id==='string'&&typeof c.kind==='string');
   for(const name of ['snow','trip','rearTrip'])check(c[name]==null||num(c[name]));
   check(c.damage==null||arr(c.damage,4)&&c.damage.length===4&&c.damage.every(num));
   check(c.lights==null||arr(c.lights,2)&&c.lights.length===2&&c.lights.every(a=>typeof a==='boolean'));
   check(c.dents==null||arr(c.dents,24)&&c.dents.every(a=>arr(a,6)&&a.length===6&&a.every(n=>num(n)&&Math.abs(n)<100)));
   return slim(c);
  };
  const auto=carData(d.car);
  check(land(auto.x,auto.z)&&fleet.some(s=>s.id===auto.id&&s.kind===auto.kind));
  check(arr(d.fleet||[],1024)&&arr(d.moved||[],10000));
  const moved=(d.moved||[]).filter(a=>arr(a,5)&&a.length===5&&a.every(num)&&Number.isInteger(a[0])&&a[0]>=0);
  check(moved.length===(d.moved||[]).length);
  check(!d.day||num(d.day.time)&&d.day.time>=0&&d.day.time<=24&&Number.isInteger(d.day.days)&&d.day.days>=0);
  return {player:out,car:auto,driving:d.driving,target:d.target?copy(d.target,'x z'):null,played:d.played,
   moved,collected:d.collected,active:auto.id,fleet:(d.fleet||[]).map(carData),day:d.day?copy(d.day,'time days'):null};
 }
 const info=d=>'Tag '+((d.day?.days??0)+1)+' · '+Math.floor(d.played/60)+' Min. · '+Math.ceil(d.player.hp)+' LP · '+(d.player.kills||0)+' Abschüsse';
 function notice(s){$('saveNotice').textContent=s;}
 function review(raw){
  pending=null;
  try{pending=validate(raw)}catch{notice('Kein lesbarer Frostwache-Spielstand. Dein Stand bleibt erhalten.');return}
  $('saveMain').hidden=true;$('saveCheck').hidden=false;
  $('saveBack').textContent='Abbrechen';$('saveSummary').textContent=info(pending);
  notice('');$('saveBack').focus();
 }
 function main(){
  ++reading;pending=null;volatile=false;notice('');
  $('saveMain').hidden=false;$('saveCheck').hidden=true;$('saveBack').textContent='Zurück';
  let data;
  try{data=validate(snapshot())}catch{}
  $('saveInfo').textContent=data?info(data):'Kein exportierbarer Spielstand verfügbar.';
  if(Swarm.on||inTale())$('saveInfo').textContent+=' Zum Import zuerst ins Hauptmenü wechseln.';
  $('savePick').disabled=Swarm.on||inTale();
  $('saveUndo').hidden=Swarm.on||inTale()||!(undo||read(undoKey));
  file=null;
  if(data){
   const text=JSON.stringify({format:'Frostwache',version:1,world:data});
   file=new File([text],'Frostwache-Tag-'+((data.day?.days??0)+1)+'.json',{type:'application/json'});
  }
  $('saveFile').disabled=!file;
  $('saveShare').hidden=true;
  try{if(file&&navigator.share&&navigator.canShare?.({files:[file]}))$('saveShare').hidden=false}catch{}
 }
 function accept(){
  if(!pending||Swarm.on||inTale())return;
  const prior=snapshot(),next=pending;
  if(prior){
   try{localStorage.setItem(undoKey,prior)}catch{
    if(!volatile){volatile=true;notice('Gerätespeicher blockiert oder voll. Die Sicherung gilt nur bis zum Schließen. Zum Laden erneut bestätigen.');return}
   }
   undo=prior;
  }
  pending=null;
  try{
   $('transfer').close();Settings.close();Title.hide();
   v.snow.clear();reset(true,next);
   const saved=save();say(saved?'Spielstand geladen':'Geladen · zum Behalten bitte exportieren',4);
  }catch(err){
   console.warn('Spielstand konnte nicht geladen werden',err);
   if(prior)reset(true,JSON.parse(prior));
   say('Import abgebrochen. Bisheriger Spielstand wiederhergestellt.',4);
  }
 }
 function init(){
  const button=document.createElement('button');button.id='transferOpen';button.type='button';
  button.innerHTML='<span>Spielstand</span><b>Import / Export ›</b>';
  $('rows').append(button);
  const box=$('transfer'),input=$('saveInput');
  button.onclick=()=>{main();box.showModal()};
  box.onclose=()=>{++reading;file=pending=null;if(Settings.open)button.focus({preventScroll:true})};
  box.addEventListener('keydown',e=>e.stopPropagation());
  $('saveFile').onclick=()=>{
   if(!file)return;
   const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=file.name;
   document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
   notice('Export angefordert. Prüfe deinen Downloadordner.');
  };
  $('saveShare').onclick=async()=>{try{await navigator.share({files:[file]})}catch(e){if(e.name!=='AbortError')notice('Teilen ist hier nicht verfügbar. Verwende den Export.')}};
  $('savePick').onclick=()=>{input.value='';input.click()};
  input.onchange=async()=>{
   const f=input.files[0],ticket=++reading;if(!f)return;
   if(f.size>3000000){notice('Datei zu groß. Wähle eine Spielstanddatei im JSON-Format.');return}
   try{const raw=await f.text();if(ticket===reading&&box.open)review(raw)}catch{notice('Datei konnte nicht gelesen werden.')}
  };
  $('saveUndo').onclick=()=>review(undo||read(undoKey));
  $('saveBack').onclick=()=>{if(pending)main();else box.close()};
  $('saveAccept').onclick=accept;
 }
 return {init,validate};
})();

function save(){
 if(typeof Swarm!=='undefined'&&Swarm.on||inTale())return; // the horde mode is never saved, the story at its checkpoints
 if(!player||player.hp<=0)return;
 try{localStorage.setItem('frostwache.maine.1',JSON.stringify(storySnapshot()));return true}catch{return false}
}
function storySnapshot(){
 player.high=!driving&&county.up!=null&&!county.upRoom?county.up:undefined;
 // car is the vehicle driven last; fleet holds the others (older saves: car only, the pickup).
 const data={player,car,driving,target,played,moved:typeof Parked!=='undefined'?Parked.save():undefined,collected:county.items.filter(d=>d.collected).map(d=>d.id),
  active:car.id,fleet:fleet.filter(s=>s!==car).map(slim),day:daycycle()?{time:Daycycle.time,days:Daycycle.days}:undefined};
 return data;
}
function reset(load=false,imported=null){
 if(typeof Wild!=='undefined')Wild.reset();
 if(typeof Lurk!=='undefined')Lurk.reset();
 WinterContact.clear();
 player={x:-2.7,z:2.55,yaw:-1.78,heading:-1.78,light:true,vx:0,vz:0,pace:0,hp:100,kills:0,found:0,hordes:0,shots:0,phase:0,run:0,cool:0,inv:0,dash:0,rest:0,calm:0,crouch:false,low:0,swing:null,weapon:'rifle',mag:WEAPONS.rifle.mag,spare:WEAPONS.shotgun.mag,reload:0,gifts:[],seen:[]};
 if(inTale())Object.assign(player,Story.carry());
 if(county.perch)county.perch.top.visible=true;county.perch=null;fresh.clear();dawn=0;if(!load&&daycycle())Daycycle.days=0;
 let loaded=false;
 if(typeof Parked!=='undefined')Parked.reset();
 freshFleet();
 county.restorePosts();
 driving=false;target=null;clock=played=wheel=notice=flash=hit=stashTimer=radarTimer=gridTimer=action=0;spawnTimer=3;lastStop=-9;
 Horde.reset();if(typeof Lake!=='undefined')Lake.clear();
 if(!load){v.snow.clear();Gore.clear?.();}
 for(let d of county.items)d.collected=false;
 if(load)try{
  const data=imported||JSON.parse(localStorage.getItem('frostwache.maine.1'));
  if(data&&land(data.player.x,data.player.z)&&land(data.car.x,data.car.z)){
   Object.assign(player,data.player,{cool:0,inv:1,dash:0,rest:0,calm:0,crouch:false,low:0,swing:null,run:0,vx:0,vz:0,pace:0});
   // Older saves carry stamina, reserve and backpack: dropped. The magazine
   // is kept when it is a sane count; a reload in progress restarts empty-handed.
   player.gifts=Array.isArray(data.player.gifts)?data.player.gifts.slice():[];player.seen=Array.isArray(data.player.seen)?data.player.seen.slice():[];
   for(const k of ['sp','reserve','bag','reload','tired'])delete player[k];
   if(!WEAPONS[data.player.weapon])player.weapon='rifle';
   const sane=(n,w)=>Number.isInteger(n)&&n>=0&&n<=magSize(w)?n:magSize(w);
   player.mag=sane(player.mag,WEAPONS[firearm()]);player.spare=sane(data.player.spare,otherGun());player.reload=0;
   loaded=true;
   // Saved up on the fire lookout: still standing there.
   if(player.tower){const t=county.perches.find(q=>dist(q,player)<4.6);if(t)Object.assign(player,{x:t.x,z:t.z+t.r-.9,high:t.floor});}
   delete player.tower;
   for(const k of ['kills','found','hordes','shots'])if(!Number.isFinite(player[k]))player[k]=0;
   if(!Number.isFinite(player.hp)||player.hp<=0)player.hp=100;
   // Saves from before the fleet hold only the pickup as car; a vehicle no
   // longer parked in this world falls back to the pickup.
   const byId=id=>fleet.find(s=>s.id===id);
   const active=byId(data.active??data.car.id??'pickup')||fleet[0];
   for(const f of Array.isArray(data.fleet)?data.fleet:[]){
    const s=byId(f?.id);
    if(s&&s!==active&&s.kind===f.kind&&land(f.x,f.z))revive(s,f);
   }
   revive(active,data.car);mount(active);driving=data.driving;
   target=data.target;played=data.played;
   if(daycycle()&&data.day&&Number.isFinite(data.day.time)&&!/[?&]zeit=/.test(location.search)){Daycycle.set(data.day.time);Daycycle.days=data.day.days|0;dawn=Daycycle.days;}
   if(typeof Parked!=='undefined')Parked.load(data.moved);
   for(let id of data.collected)if(county.items[id])county.items[id].collected=true;
  }
 }catch(err){if(imported)throw err}
 if(imported&&!loaded)throw Error('Stand konnte nicht geladen werden');
 if(!loaded&&homeStart&&!inTale())moveIn();
 // Saves from before the jam grew: the vehicle may now stand inside a wreck.
 if(loaded&&!county.valid(car.x,car.z,.6))for(let k=1;k<900;k++){
  const x=car.x+sin(k*2.4)*Math.sqrt(k)*.7,z=car.z+cos(k*2.4)*Math.sqrt(k)*.7;
  if(land(x,z)&&fits(x,z,car.yaw)&&county.valid(x,z,1)&&!nearCar(x,z,car)){Object.assign(car,{x,z});break;}
 }
 Climb.restore();
 v.yaw=Math.PI/4;v.zoom=ZOOM_FAR;
 clear();cursor.active=false;mode='ready';$('overlay').hidden=true;$('hud').hidden=false;
 sound.pause(false);flash=0;v.torch.intensity=0;v.motes.length=0;
 if(activeShot)activeShot.visible=false;
 for(let e of enemies){v.scene.remove(e.m);Materials.release(e.m);}
 enemies=[];Ragdoll.clear();if(typeof Leaper!=='undefined')Leaper.clear();
 for(const d of debris)v.scene.remove(d.m);
 debris.length=0;for(const s of fleet)rebuildWreck(s);Shards.clear();Fx.clear();if(typeof Limbs!=='undefined')Limbs.clear();if(typeof Toss!=='undefined')Toss.reset();if(typeof Ammo!=='undefined')Ammo.reset();if(typeof Loot!=='undefined')Loot.reset();
 county.reveal(focus().x,focus().z,driving);
 // A few zombies already about, all beyond the edge of the (widest) view.
 if(!inTale())for(let n=0,k=0;n<8&&k<40;k++)if(spawnHidden(focus()))n++;
 if(!loaded&&!inTale()){
  // Footprints from the pickup's door to the porch (or the old street start).
  const from={x:car.x-1.7,z:car.z-.6},to=homeStart&&homeDoor?homeDoor:{x:-2.7-10*.47,z:2.55+10*.145};
  const n=max(2,Math.round(dist(from,to)/.72)),a=Math.atan2(to.x-from.x,to.z-from.z);
  for(let i=0;i<=n;i++){
   const x=mix(from.x,to.x,i/n)+(i%2?.12:-.12)*cos(a),z=mix(from.z,to.z,i/n)-(i%2?.12:-.12)*sin(a);
   if(!county.roomAt(x,z)&&!county.porchAt(x,z))v.snow.stamp(x,z,a,false);
  }
 }
 if(typeof Swarm!=='undefined'&&Swarm.on&&!inTale())Swarm.place();
 if(inTale()){Story.place();county.reveal(focus().x,focus().z,driving);}
 changeDash();redraw(.01,true);save();
}
// New game: indoors, in the hut west of Pinebrook (county.cabin), facing its
// front door; the jeep waits outside.
let homeDoor=null;
function moveIn(){
 homeDoor=null;
 // A hut of his own at the edge of town, the jeep in front of it.
 const jeep=fleet.find(s=>s.id==='jeep'),near=jeep&&county.hut||car;if(jeep)mount(jeep);
 const houses=county.houses.slice().sort((a,b)=>dist(a,near)-dist(b,near));
 for(const h of houses.slice(0,6))for(const d of [1.9,2.6,3.29])for(const a of [0,.8,-.8,1.6,-1.6]){
  const x=h.x+a,z=h.z+h.sign*d;
  if(county.roomAt(x,z)!==h||!county.valid(x,z,.34)||nearCar(x,z))continue;
  // Not on top of a supply crate: the first find should be a find.
  if(county.items.some(d=>d.home===h&&hypot(d.x-x,d.z-z)<2.4))continue;
  const yaw=h.sign>0?0:Math.PI;
  Object.assign(player,{x,z,yaw,heading:yaw});
  homeDoor={x:h.x,z:h.z+h.sign*6.6};
  return true;
 }
 return false;
}
function changeDash(){
 $('hud').classList.toggle('driving',driving);document.body?.classList?.toggle('at-wheel',driving);$('dash').hidden=!driving;v.hero.visible=!driving;
 $('light').hidden=driving;
 $('light').setAttribute('aria-pressed',String(player.light));
 controlHints();
}
// On his back below a leaper: only pushing helps.
const pinned=()=>typeof Leaper!=='undefined'&&!!Leaper.held;
// Out of the moving vehicle: he hits the snow with most of its speed, rolls it
// off sideways, and the vehicle races on alone (coast).
function bail(){
 const S=spec(car),vx=car.vx||0,vz=car.vz||0,v0=hypot(vx,vz),u=vx/(v0||1),w=vz/(v0||1);let spot=null;
 for(const s of [1,-1])for(const f of [0,-.6,.5,-1.2]){
  const x=car.x+cos(car.yaw)*s*(S.hw+.6)+f*S.hl*sin(car.yaw),z=car.z-sin(car.yaw)*s*(S.hw+.6)+f*S.hl*cos(car.yaw);
  if(!spot&&land(x,z)&&county.valid(x,z,.34)&&!nearCar(x,z,car,SQUEEZE)&&county.valid(x+u*1.2,z+w*1.2,.3))spot={x,z,s};
 }
 if(!spot){say('Kein Platz zum Abspringen');return;}
 let a=u+cos(car.yaw)*spot.s*.42,b=w-sin(car.yaw)*spot.s*.42;const l=hypot(a,b);a/=l;b/=l;
 car.loose=true;driving=false;clear(true);
 const n=v0>10?2:1,hurts=max(0,v0-9)*1.3*(built('vest')?.5:1);
 Object.assign(player,{x:spot.x,z:spot.z,yaw:Math.atan2(a,b),heading:Math.atan2(a,b),run:0,vx:a*v0*.7,vz:b*v0*.7,pace:0,low:0,swing:null,after:null,air:null,hop:null,
  dodge:{x:a,z:b},dash:ROLL,rest:ROLL*n+.25,inv:ROLL*n+.3,bail:{v:clamp(v0*.72,4.5,12),n},calm:0});
 player.crouch=false;if(hurts>1){player.hp=max(1,player.hp-min(28,hurts));hit=.3;}
 action=played;sound.play('door',0,.7);sound.play('dodge');pad.rumble?.(.7,240);v.shake?.(.3);
 if(seaDist(spot.x,spot.z)>12)v.spray(spot.x,spot.z,a*3,b*3,18);
 county.reveal(player.x,player.z,false);changeDash();save();
}
function enter(){
 if(!begin()||pinned()||typeof Trove!=='undefined'&&Trove.open)return;
 if(inTale()&&Story.enter())return;
 if(driving){
  if(car.flip&&!car.flip.rest)return;
  if(abs(car.speed)>2.6){bail();return;}
  let spot;
  const S=spec(car),side=S.hw+.93,len=S.hl/2.62;
  for(let off of [1,-1,1.34,-1.34])for(let f of [.15,-1,1.2]){
   let x=car.x+cos(car.yaw)*off*side+f*len*sin(car.yaw),z=car.z-sin(car.yaw)*off*side+f*len*cos(car.yaw);
   const room=county.roomAt(x,z);
   if(county.valid(x,z,.41)&&(!room||room.hall)&&!nearCar(x,z)&&!spot)spot={x,z};
  }
  if(!spot){say('Kein Platz zum Aussteigen');return;}
  Object.assign(player,spot,{yaw:car.yaw,inv:1.5,run:0,vx:0,vz:0,pace:0});
  Object.assign(car,{speed:0,vx:0,vz:0,spin:0,ax:0,ay:0,slip:0});driving=false;
  car.pitchV-=.35;sound.play('door',0,.5);pad.rumble(.12,50);
 }else{
  if(player.hop||player.air||rolling()!=null)return;
  if((Climb.ladder()||county.up!=null&&Climb.above()>2.6)&&Climb.go())return;
  const door=county.up==null&&county.doorAt(player.x,player.z);
  if(door){transitionDoor(door);return;}
  if(typeof Loot!=='undefined'){if(Loot.search)return;const o=Loot.here();if(o&&nearerThanSeat(o)){Loot.begin(o);return;}}
  const room=indoors();if(room&&!room.hall)return;
  const pick=county.up!=null&&Climb.above()>2.6?null:reachable();
  if(!pick&&Climb.go())return;
  if(!pick){say('Geh näher an ein Fahrzeug');return;}
  if(pick.flip){if(pick.flip.rest)Flip.right(pick);return;}
  if(pick!==car)mount(pick);
  Climb.off();driving=true;
  // Settle into the seat: the body dips on its springs.
  Object.assign(car,{vx:car.vx||0,vz:car.vz||0,spin:car.spin||0});car.pitchV+=.45;car.rollV+=.3;
  sound.play('door',0,.6);pad.rumble(.18,70);
  if(car.kind!=='pickup')say(spec(car).name,1.4);
  if(isPhone())say('Links lenken · Rechts Gas geben',2);
 }
 county.reveal(focus().x,focus().z,driving);clear(!driving);changeDash();save();
}
// ── The fire lookout ────────────────────────────────────────────────────────
// Stairs lead up to the deck (stairs.js); the wide view marks every landmark.
function outlook(){
 const p=county.up!=null&&!player.air?county.perches.find(p=>abs(p.x-player.x)<p.r&&abs(p.z-player.z)<p.r&&abs(county.up-p.floor)<.3)||null:null;
 if(p===county.perch)return;
 if(county.perch)county.perch.top.visible=true;
 county.perch=p;if(!p)return;
 const fresh=places.filter(([name])=>!player.seen.includes(name));
 for(const [name] of fresh)player.seen.push(name);
 say(fresh.length?'Weiter Blick · '+fresh.length+' Orte auf der Karte markiert':'Weiter Blick über Oak County',3);save();
}
// How steep it goes up (+) or down (-) ahead.
const grade=(x,z,u,w)=>(ground(x+u*.7,z+w*.7)-ground(x-u*.2,z-w*.2))/.9;
const uphill=g=>g>0?1/(1+1.15*max(0,g-.1)):1+.18*min(.5,-g);
// ── Vehicles ────────────────────────────────────────────────────────────────
// Every drivable vehicle has its own state (pose, damage, lamps) in
// `fleet`; `car` is the one currently driven or last driven. Models live in
// `garage`; the driven one is mounted in the rig v.truck (Actors.truck), which
// lighting.js, beams.js and weather.js follow for headlamps and beams.
let fleet=[];
const garage=new Map();
let garageRig=null;
// Handling per class, all used by the same two-axle tyre model in drive():
// power/brake/reverse m/s², top and topOff top speed on road and off road
// (m/s), back top reverse speed, offPower/roadPower thrust factors, lock max
// steer angle (rad), a/b CG to front/rear axle (m), h CG height, k2 yaw
// inertia/mass (m²), front share of drive force (0 RWD … 1 FWD), grip tyre
// factor [road, snow and ice], rear extra rear-axle grip (<1 tail-happy),
// drag coasting drag [road, snow], sink extra drag ploughing through snow
// under power, assist drift-assist rate, mass t (vehicle impacts), armor
// damage factor, thirst (unused since fuel was removed), wheels [along, lateral, wide] rear first,
// tc traction control (drive force capped at this share of axle grip).
// Winter vs. all-season vs. summer tyre grip on packed snow follows measured
// stopping distances (winter ~35 % shorter than all-season, ~50 % shorter than summer).
const CLASSES={
 pickup:{power:7.4,brake:13,reverse:6.2,back:7.5,top:25,topOff:14.5,offPower:.85,lock:.62,a:1.62,b:1.68,h:.74,k2:2.35,
  front:.5,grip:[1,1],rear:1,drag:[2.2,3.6],sink:0,assist:9,mass:2.2,armor:1,thirst:1,wheels:[[-1.65,.89],[1.65,.89]]},
 // Rear-driven saloon on all-season tyres: quick on the road, loose in snow.
 sedan:{power:8.6,brake:13,reverse:6,back:7,top:33,topOff:12.5,offPower:.7,lock:.6,a:1.35,b:1.5,h:.52,k2:2,
  front:.1,grip:[1.05,.78],rear:1.12,drag:[1.6,4.4],sink:.9,assist:8,mass:1.5,armor:1,thirst:.8,wheels:[[-1.38,.83],[1.42,.83]]},
 // Front-driven estate: forgiving, understeers, moderate in snow.
 wagon:{power:7.1,brake:12.5,reverse:6,back:7,top:28,topOff:13.5,offPower:.8,lock:.6,a:1.4,b:1.55,h:.58,k2:2.2,
  front:.9,grip:[1,.9],rear:1.08,drag:[1.9,4],sink:.6,assist:9,mass:1.6,armor:1,thirst:.85,wheels:[[-1.38,.83],[1.42,.83]]},
 // All-wheel drive on winter tyres: heavy, tall, the best grip of the cars.
 suv:{power:7.8,brake:12,reverse:6.4,back:8,top:27,topOff:19.5,offPower:1,lock:.58,a:1.38,b:1.42,h:.85,k2:2.15,
  front:.5,grip:[1,1.15],rear:1,drag:[2.2,2.6],sink:.15,assist:9,mass:2.3,armor:.9,thirst:1.2,wheels:[[-1.42,.9],[1.42,.9]]},
 // Police interceptor: strongest engine and top speed, rear-driven, light bar.
 police:{power:9.8,brake:14,reverse:6.4,back:8,top:37,topOff:14,offPower:.72,lock:.6,a:1.45,b:1.55,h:.55,k2:2.3,
  front:.1,grip:[1.08,.85],rear:1.15,tc:.6,drag:[1.6,4.2],sink:.8,assist:9,mass:1.8,armor:.95,thirst:1.1,wheels:[[-1.38,.83],[1.42,.83]]},
 // Plough truck with chains: slow, very heavy, clears a wide lane.
 plow:{power:5,brake:9.5,reverse:4.5,back:6,top:19,topOff:15.5,offPower:1,lock:.5,a:1.3,b:1.6,h:.95,k2:2.8,
  front:.5,grip:[.95,1.2],rear:1,drag:[2.8,1.6],sink:0,assist:10,mass:9,armor:.45,thirst:1.8,wheels:[[-1.6,.89],[1.23,.89]],plough:1.3},
 // Army lorry with canvas: three axles, pushes wrecks aside, needs room to turn.
 army:{power:5.6,brake:9.5,reverse:4.4,back:6,top:22,topOff:16,offPower:1,lock:.6,a:2.2,b:1.75,h:1.15,k2:5.6,
  front:.35,grip:[.95,1.12],rear:1.15,drag:[2.6,2.2],sink:0,assist:11,mass:10,armor:.35,thirst:2,wheels:[[-1.65,.95,1],[2.25,.95,1]]},
 // Humvee: goes anywhere, hard to dent.
 humvee:{power:7.6,brake:12,reverse:6,back:7.5,top:26,topOff:21,offPower:1,lock:.6,a:1.6,b:1.75,h:.85,k2:2.6,
  front:.5,grip:[1,1.2],rear:1.05,drag:[2.2,2.3],sink:0,assist:10,mass:3.6,armor:.5,thirst:1.4,wheels:[[-1.57,.82],[1.78,.82]]},
 // Farm tractor: crawls, lugged tyres bite in deep snow, tight turning.
 tractor:{power:4.4,brake:8,reverse:4,back:5,top:11,topOff:10.5,offPower:1,lock:.72,a:.95,b:1.3,h:.95,k2:1.5,
  front:.2,grip:[.85,1.3],rear:1.05,drag:[3.5,2.4],sink:0,assist:10,mass:4.5,armor:.6,thirst:1.2,wheels:[[-.8,.95,1],[1.36,.78]]},
 // Snowmobile: fast and agile on snow, skates on asphalt, fragile.
 // Delivery van: slow to turn, tall, shrugs off zombies.
 van:{power:6.2,brake:11,reverse:5,back:6.5,top:23,topOff:13,offPower:.85,lock:.55,a:1.75,b:1.95,h:1.05,k2:3.6,
  front:.1,grip:[.98,.88],rear:1.15,drag:[2.4,3.4],sink:.2,assist:10,mass:4.2,armor:.7,thirst:1.3,wheels:[[-1.86,.9],[1.93,.9]]},
 // City bus: a rolling ram. Long, heavy, needs room.
 bus:{power:4.6,brake:9,reverse:3.6,back:5,top:20,topOff:12,offPower:.95,lock:.66,a:2.5,b:3.1,h:1.1,k2:9,
  front:0,grip:[.98,.95],rear:1.2,drag:[2.4,2.6],sink:0,assist:11,mass:11,armor:.4,thirst:2,wheels:[[-2.59,.92],[3,.92]]},
 sled:{power:9.2,brake:8,reverse:3,back:4,top:15,topOff:23,offPower:1,roadPower:.6,lock:.5,a:.85,b:.9,h:.45,k2:.9,
  front:0,grip:[.6,1.25],rear:1.3,tc:.75,drag:[3.4,1.2],sink:0,assist:14,mass:.3,armor:1.4,thirst:.7,wheels:[[-.55,.2],[1.02,.48]]}
};
// Stability: yaw is bled off past `from` rad of body slip; `tc` is the default
// share of tyre grip the engine may use, the rest is kept for cornering.
const ASSIST={from:.14,rate:9,tc:.65};
const RIG=CLASSES.pickup; // legacy name for the pickup's handling
const spec=s=>s.spec||Actors.VEHICLES[s.kind]||Actors.VEHICLES.pickup;
const handling=s=>s.rules||CLASSES[s.kind]||RIG;
const built=id=>typeof Loot!=='undefined'&&Loot.has(id); // upgrades from the inventory (loot.js)
const armorOf=s=>handling(s).armor*(built('ram')&&s===car?.35:1);
// Collision probes along the body: three circles of radius r at -f, 0, f
// (pickup: 1.03 at ±1.76).
function probes(s){
 const S=spec(s),r=S.hw+.01,f=S.hl-.86*S.hw/1.02;
 // Long bodies get more circles so nothing slips in between.
 const n=s.kind==='van'||s.kind==='bus'||s.kind==='army'||S.hl>3?Math.ceil(2*f/(1.7*r))+1:3;
 return {r,f:n===3?[-f,0,f]:Array.from({length:n},(_,i)=>-f+2*f*i/(n-1))};
}
// Vehicles have no fuel: every one drives as long as it holds together.
function freshCar(kind='pickup',id='pickup',x=1.1,z=.48,yaw=Math.PI*.5){
 return {id,kind,x,z,yaw,speed:0,turn:0,trip:0,rearTrip:0,braking:false,
  vx:0,vz:0,spin:0,ax:0,ay:0,slip:0,roll:0,pitch:0,rollV:0,pitchV:0,damage:[0,0,0,0],lights:[true,true]};
}
// Parking places, fixed per county: driveways, police posts, gas station
// forecourts, farmyards and plough depots on the shoulders. A private hash
// keeps the world seed and every supply ID unchanged.
const parkCache=new WeakMap();
function parking(){
 if(parkCache.has(county))return parkCache.get(county);
 let state=77291;
 const hash=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
 const out=[],loot=county.items.filter(d=>!d.home);
 // Spawn and the lanes the start-up checks drive stay clear.
 const keep=[[1.1,.48],[-2.7,2.55],[-2,27],[9,-4],[7,4]];
 // Snowed-in cars County.dress() left drivable (Pinebrook, gas stations, checkpoints).
 // Those left on asphalt (jam, mall) only where no wreck ended up too close
 // and there is room to pull out forwards or backwards.
 const snowed=(county.parked||[]).filter((p,i,all)=>{
  if(!p.street)return true;
  const S=Actors.VEHICLES[p.kind],r=S.hw+.08,f=S.hl-S.hw*.8;
  for(let i=0;i<=6;i++){const t=-f+f*i/3;if(!county.valid(p.x+sin(p.yaw)*t,p.z+cos(p.yaw)*t,r))return false;}
  return [1,-1].some(d=>{
   for(let t=f+1;t<=f+8;t++){const x=p.x+sin(p.yaw)*t*d,z=p.z+cos(p.yaw)*t*d;if(!county.valid(x,z,r)||all.some(o=>o!==p&&hypot(o.x-x,o.z-z)<2.6))return false;}
   return true;
  });
 });
 const ok=(kind,x,z,yaw)=>{
  const S=Actors.VEHICLES[kind],ax=sin(yaw),az=cos(yaw),r=max(.8,S.hw+.15),f=S.hl-S.hw*.8;
  if(keep.some(([a,b])=>hypot(x-a,z-b)<34))return false;
  if(!land(x,z)||bridge(x,z)||seaDist(x,z)<10||bank(x,z)<3||roadDist(x,z)<4.6+S.hw)return false;
  for(const t of [-f,0,f]){
   const px=x+ax*t,pz=z+az*t;
   if(!land(px,pz)||!county.valid(px,pz,r)||county.roomAt(px,pz)||county.porchAt(px,pz)||roadDist(px,pz)<4.5)return false;
  }
  for(const h of county.houses){
   const u=(x-h.x)*h.sign,w=(z-h.z)*h.sign;
   if(abs(u)<2.7+S.hl&&w>3&&w<11)return false; // walk from the front door
  }
  if(loot.some(d=>hypot(d.x-x,d.z-z)<S.hl+1.8))return false;
  if(snowed.some(o=>hypot(o.x-x,o.z-z)<S.hl+Actors.VEHICLES[o.kind].hl+1))return false;
  return !out.some(o=>hypot(o.x-x,o.z-z)<S.hl+Actors.VEHICLES[o.kind].hl+1);
 };
 const place=(kind,x,z,yaw)=>{
  for(let ring=0;ring<=7;ring++)for(let k=0;k<(ring?8:1);k++){
   const a=k*Math.PI/4+ring*.4,px=x+sin(a)*ring*1.6,pz=z+cos(a)*ring*1.6;
   for(const turn of [0,Math.PI,Math.PI/2,-Math.PI/2]){
    const y=yaw+turn;
    if(!ok(kind,px,pz,y))continue;
    out.push({id:kind+'@'+Math.round(px)+','+Math.round(pz),kind,x:px,z:pz,yaw:y,variant:floor(hash()*4)});
    hash(); // the former fuel draw, kept so every later place and variant stays the same
    return true;
   }
  }
  return false;
 };
 // Driveways of the town houses nearest the start.
 const town=county.houses.slice(0,36).sort((a,b)=>hypot(a.x,a.z)-hypot(b.x,b.z));
 const cars=['sedan','wagon','suv','sedan','suv','wagon','sedan'];
 let n=0;
 for(const h of town){
  if(n>=cars.length)break;
  if(hash()<.45)continue;
  const face=h.sign>0?0:Math.PI;
  for(const sd of hash()<.5?[1,-1]:[-1,1])if(place(cars[n],h.x+h.sign*sd*7.6,h.z+h.sign*1.4,face)){n++;break;}
 }
 // Police: Main Street, the west checkpoint, the north road.
 for(const [x,z,yaw] of [[-46,-10,Math.PI/2],[-116,-9.5,Math.PI/2],[91,128,0]])place('police',x,z,yaw);
 // Gas station forecourts.
 for(const [x,z,s] of [[104,-17.5,1],[381,295,-1],[-386,-17,1]]){
  place(['sedan','suv','wagon'][floor(hash()*3)],x+8,z+s*6,Math.PI/2);
  place(['wagon','sedan','suv'][floor(hash()*3)],x-8,z+s*6,-Math.PI/2);
 }
 // Farms: a tractor at each, a plough truck and a snowmobile at some.
 farms.forEach(([x,z],i)=>{
  place('tractor',x+6,z-12,hash()*Math.PI*2);
  if(i%3===0)place('plow',x-10,z-14,0);
  if(i%4===1)place('sled',x-24,z+12,hash()*Math.PI*2);
 });
 // Plough trucks parked on the shoulders near town, a snowmobile by the woods.
 for(const [x,z,yaw] of [[-73,-62,0],[73,64,Math.PI],[-91,206,0]])place('plow',x,z,yaw);
 for(const [x,z] of [[22,-78],[-58,76]])place('sled',x,z,hash()*Math.PI*2);
 if(county.hut)out.push({id:'jeep',kind:'suv',x:county.hut.jeep[0],z:county.hut.jeep[1],yaw:county.hut.jeep[2],variant:0});
 for(const p of snowed){
  let id='snow:'+p.kind+'@'+Math.round(p.x)+','+Math.round(p.z);
  while(out.some(o=>o.id===id))id+="'";
  out.push({id,kind:p.kind,x:p.x,z:p.z,yaw:p.yaw,variant:p.paint||0,snow:p.snow});
 }
 parkCache.set(county,out);
 return out;
}
// Plan the models once per rig (scene); the pickup model is the one in v.truck.
// Parked models are built on first use (near the view, entered or hit), so a
// large fleet costs nothing until the player gets close.
const garagePlan=new Map();
function stockGarage(){
 if(garageRig===v.truck)return;
 garageRig=v.truck;garage.clear();garagePlan.clear();
 garage.set('pickup',v.truck.userData.model||v.truck);
 for(const p of parking())garagePlan.set(p.id,p);
}
garage.get=function(id){
 let m=Map.prototype.get.call(this,id);
 if(m||!garagePlan.has(id))return m;
 const p=garagePlan.get(id);
 m=Actors.vehicle(p.kind,p.variant);m.visible=false;v.scene.add(m);this.set(id,m);
 m.userData.power?.(false);
 const s=fleet.find(o=>o.id===id);
 if(s)rebuildWreck(s);
 return m;
};
function freshFleet(){
 stockGarage();
 fleet=[freshCar()].concat(parking().map(p=>Object.assign(freshCar(p.kind,p.id,p.x,p.z,p.yaw),p.snow?{snow:p.snow}:{})));
 mount(fleet[0]);
}
// Put a vehicle in the rig; every other model stands in the scene, lamps dark.
function mount(s){
 car=s;
 v.truck.userData.mount?.(garage.get(s.id));
 for(const o of fleet){
  if(o===s)continue;
  o.placed=false;
  if(!garage.has(o.id))continue;
  const m=garage.get(o.id);
  if(m.parent!==v.scene)v.scene.add(m);
  m.userData.power?.(false);o.placed=false;
 }
}
// Restore saved fields onto a state; saves from before the damage model or the
// fleet carry fewer fields, and those default.
function revive(s,data){
 const {id,kind}=s;
 Object.assign(s,data,{id,kind,flip:null,speed:0,turn:0,braking:false,vx:0,vz:0,spin:0,ax:0,ay:0,roll:0,pitch:0,rollV:0,pitchV:0,slip:0});
 delete s.fuel; // older saves
 if(!Number.isFinite(s.trip))s.trip=0;
 if(!Array.isArray(s.damage)||s.damage.length!==4||!s.damage.every(Number.isFinite))s.damage=[0,0,0,0];
 s.damage=s.damage.map(d=>clamp(d));
 if(!Array.isArray(s.lights)||s.lights.length!==2)s.lights=[true,true];
 if(!Number.isFinite(s.rearTrip))s.rearTrip=s.trip;
 if(!Array.isArray(s.dents))s.dents=[];
}
const slim=s=>({id:s.id,kind:s.kind,x:s.x,z:s.z,yaw:s.yaw,trip:s.trip,rearTrip:s.rearTrip,damage:s.damage,lights:s.lights,dents:s.dents,snow:s.snow});
// The vehicle within reach of the player, nearest body edge first (pickup: 5.35 m from its centre).
function reachable(){
 if(inTale())return null; // on foot from the accident on
 let best=null,score=Infinity;
 for(const s of fleet){
  const d=dist(player,s)-spec(s).hl;
  if(d<=2.73&&d<score){score=d;best=s;}
 }
 return best;
}
// Walkers get closer to a vehicle than its bumper zone (county.js SLIM).
const SQUEEZE=-.12;
function inside(s,x,z,pad=0){
 const S=spec(s),dx=x-s.x,dz=z-s.z,ax=sin(s.yaw),az=cos(s.yaw);
 return abs(dx*ax+dz*az)<S.hl+.24+pad&&abs(dx*az-dz*ax)<S.hw+.3+pad;
}
// Any vehicle body at (x,z), optionally ignoring one.
function nearCar(x,z,skip=null,pad=0){
 for(const s of fleet)if(s!==skip&&abs(x-s.x)<6&&abs(z-s.z)<6&&inside(s,x,z,pad))return s;
 return null;
}
// Between searching a wreck and getting into a vehicle the nearer one counts.
function nearerThanSeat(o){
 const s=county.up!=null&&Climb.above()>2.6?null:reachable();if(!s||indoors())return true;
 const gap=(b,hl,hw)=>{const u=sin(b.yaw||0),w=cos(b.yaw||0),x=player.x-b.x,z=player.z-b.z;return hypot(max(0,abs(x*u+z*w)-hl),max(0,abs(x*w-z*u)-hw));};
 return (o.car?gap(o.car,o.car.spec.hl,o.car.spec.hw):gap(o,o.d,o.w))<gap(s,spec(s).hl,spec(s).hw);
}
caseLabel=function(){
 if(inTale()&&(Story.cut||driving))return '';
 if(inTale()&&Story.here())return 'Lesen';
 if(inTale()&&Story.gate())return Story.GATES[Story.gate()];
 if(driving)return 'Aussteigen';
 if(player.hop)return '';
 if(Climb.ladder())return Climb.ladder().label;
 const door=county.up==null&&county.doorAt(player.x,player.z);
 if(door)return indoors()?'Haus verlassen':'Haus betreten';
 if(typeof Loot!=='undefined'){if(Loot.search)return '';const o=Loot.here();if(o&&nearerThanSeat(o))return Loot.label(o);}
 const s=county.up!=null&&Climb.above()>2.6?null:reachable();
 return !s?Climb.prompt():s.flip?s.flip.rest?'Aufrichten':'':s.kind==='pickup'?'Einsteigen':'Einsteigen · '+(s.kind==='van'&&typeof Autos!=='undefined'&&Autos.on&&Autos.pick(s.kind,s.variant).name==='ambulance'?'Krankenwagen':spec(s).name);
};
// Friction coefficient of the ground and the class's tyre factor for it.
function grip(x,z,s=null){
 let mu,hard=true;
 if(bridge(x,z))mu=.95; // glazed deck
 else if(roadDist(x,z)<4.4)mu=1.25;
 else{hard=false;mu=onIce(x,z)?.5:seaDist(x,z)<18||bank(x,z)<4?.66:.84;} // frozen shore, packed snow
 return s?mu*handling(s).grip[hard?0:1]:mu;
}
// Lateral tyre force over slip angle: linear, peak near .15 rad. The front
// falls off into a sliding plateau (understeer at the limit), the rear keeps
// its peak and a little more grip, so slides stay catchable.
const tyre=a=>Math.sin(1.45*Math.atan(11*a)),rearTyre=a=>1.1*Math.sin(1.1*Math.atan(9*a));
function fits(x,z,yaw,s=car){
 const ax=sin(yaw),az=cos(yaw),{r,f}=probes(s);
 // Parked wrecks give way (parked.js): bump() handles them as bodies.
 for(const t of f)if(!county.valid(x+ax*t,z+az*t,r,true)||Cliffs.at(x+ax*t,z+az*t)&&ground(x+ax*t,z+az*t)>ground(s.x,s.z)+.6)return false;
 return true;
}
function drive(dt){
 if(car.flip){Flip.drive(dt);return;}
 const C=handling(car);
 const steer=clamp(key('KeyA','ArrowLeft')-key('KeyD','ArrowRight')-sticks.move.x-pad.move.x,-1,1);
 const gas=max(key('KeyW','ArrowUp'),key('gas'),pad.r2),brake=max(key('KeyS','ArrowDown'),key('brake'),pad.l2);
 const park=pressed.has('Space')||pad.down(1);
 const road=roadDist(car.x,car.z)<4.4,mu=grip(car.x,car.z,car),wreck=car.damage;
 const ax=sin(car.yaw),az=cos(car.yaw);
 let u=car.vx*ax+car.vz*az,w=car.vx*az-car.vz*ax;
 // Engine damage (front) costs power and top speed, a bent axle (sides) pulls.
 const health=1-.45*wreck[0],limit=(road?C.top:C.topOff)*(1-.35*wreck[0]);
 const pull=(wreck[2]-wreck[3])*.1;
 car.turn=mix(car.turn,steer,1-Math.exp(-(steer?7.5:10)*dt));
 const delta=clamp(car.turn+pull*min(1,abs(u)/6),-1,1)*C.lock/(1+(u/12)**2);
 let push=0,stop=0;
 if(gas>0){
  if(u<-.5)stop=max(stop,gas*C.brake);
  else if(!park)push+=gas*C.power*health*(road?C.roadPower??1:C.offPower)*clamp(1-(max(0,u)/limit)**4);
 }
 if(brake>0){
  if(u>.5)stop=max(stop,brake*C.brake);
  else if(!park)push-=brake*C.reverse*health*clamp(1-(max(0,-u)/C.back)**4);
 }
 car.braking=Boolean(stop>0||park);
 // Weight moves to the front axle under braking and to the rear under power.
 const L=C.a+C.b,g=9.81;
 const nf=max(1.5,C.b/L*g-car.ax*C.h/L),nr=max(1.5,C.a/L*g+car.ax*C.h/L);
 const cf=mu*nf,cr=mu*nr*C.rear;
 let fxF=push*C.front,fxR=push*(1-C.front);
 if(stop){const s=Math.sign(u),k=min(stop,abs(u)/dt);fxF-=s*k*.64;fxR-=s*k*.36;}
 if(park&&abs(u)<5){const k=min(C.brake,abs(u)/dt);fxF-=Math.sign(u)*k*.64;}
 // Traction control keeps some of the driven tyres' grip for cornering.
 const tc=min(C.tc??1,ASSIST.tc);
 if(push){fxF=clamp(fxF,-cf*tc,cf*tc);fxR=clamp(fxR,-cr*tc,cr*tc);}
 fxF=clamp(fxF,-cf,cf);fxR=clamp(fxR,-cr,cr);
 const cd=cos(delta),sd=sin(delta);
 const vf=w+car.spin*C.a,along=u*cd+vf*sd,across=-u*sd+vf*cd;
 const capF=Math.sqrt(max(0,cf*cf-fxF*fxF));
 // A tyre never pushes harder than it takes to stop its own sideways slip.
 const fyF=clamp(-capF*tyre(Math.atan2(across,max(abs(along),2.5))),-abs(across)/dt*.5,abs(across)/dt*.5);
 const vr=w-car.spin*C.b;
 let fyR;
 if(park){
  // Locked rear wheels slide against their contact velocity.
  const sl=hypot(u,vr),k=cr*1.05;
  fxR=sl>.05?clamp(-u/sl*k,-abs(u)/dt*.5,abs(u)/dt*.5):0;
  fyR=sl>.05?clamp(-vr/sl*k,-abs(vr)/dt*.5,abs(vr)/dt*.5):0;
 }else{
  const capR=Math.sqrt(max(0,cr*cr-fxR*fxR));
  fyR=clamp(-capR*rearTyre(Math.atan2(vr,max(abs(u),2.5))),-abs(vr)/dt*.5,abs(vr)/dt*.5);
 }
 let au=fxF*cd-fyF*sd+fxR;
 const aw=fxF*sd+fyF*cd+fyR;
 // Rolling drag, engine braking in the snow and a soft limiter past top speed;
 // low cars also plough through the snow under power.
 // Snow deeper than the ground clearance drags on the body; ploughs, tractors and
 // sleds ride over or through it.
 let belly=0;
 if(!road&&!C.plough&&C.mass>.5&&v.snow.depthAt){
  const fx=sin(car.yaw),fz=cos(car.yaw),clear=C.mass>4?.5:.25;
  belly=max(0,v.snow.depthAt(car.x+fx*C.a,car.z+fz*C.a)-clear)+max(0,v.snow.depthAt(car.x-fx*C.b,car.z-fz*C.b)-clear);
  // Capped so a pickup can always rock itself out of a plough bank.
  belly=min(belly,.55);
 }
 // The hill pulls: slower up, faster down; gentle roads and the brake hold the car.
 const hill=(ground(car.x+ax*1.6,car.z+az*1.6)-ground(car.x-ax*1.6,car.z-az*1.6))/3.2;
 if(abs(hill)>.05&&!park&&(push||abs(u)>.4))au-=(hill-.05*Math.sign(hill))*9.81*.6;
 const drag=(push||stop?.25+(road?0:C.sink):road?C.drag[0]:C.drag[1])+.0012*u*u+(u>limit?4:0)+belly*9;
 au-=Math.sign(u)*min(abs(u)/dt,drag);
 car.spin+=(C.a*(fxF*sd+fyF*cd)-C.b*fyR)/C.k2*dt;
 // Drift assist: past ~8 degrees of body slip, bleed off yaw so the
 // car stays in line under power. Off while the handbrake is held.
 const beta=Math.atan2(w,max(abs(u),.1)),excess=abs(beta)-ASSIST.from;
 if(!park&&u>3&&excess>0)car.spin-=Math.sign(car.spin)*min(abs(car.spin),C.assist*2.5*excess*dt);
 car.vx+=(au*ax+aw*az)*dt;car.vz+=(au*az-aw*ax)*dt;
 if(!push&&hypot(car.vx,car.vz)<.25&&abs(car.spin)<.3){car.vx=car.vz=car.spin=0;}
 car.ax=mix(car.ax,au,1-Math.exp(-9*dt));car.ay=mix(car.ay,aw,1-Math.exp(-9*dt));
 // Body on springs: nose dives when braking, squats under power, leans out of turns.
 // A higher centre of gravity leans further.
 const lean=C.h/.74;
 const pitch=clamp(-car.ax*.0105*lean,-.075,.075),roll=clamp(car.ay*.011*lean,-.08*lean,.08*lean);
 car.pitchV+=((pitch-car.pitch)*95-car.pitchV*10)*dt;car.pitch+=car.pitchV*dt;
 car.rollV+=((roll-car.roll)*80-car.rollV*8)*dt;car.roll+=car.rollV*dt;
 move(dt);
 bump();if(typeof Flip!=='undefined')Flip.watch(car);
 u=car.vx*sin(car.yaw)+car.vz*cos(car.yaw);
 const size=hypot(car.vx,car.vz);
 car.speed=(u<0?-1:1)*size;
 car.slip=mix(car.slip,size>2?clamp(abs(car.vx*cos(car.yaw)-car.vz*sin(car.yaw)-car.spin*C.b)/size):0,1-Math.exp(-12*dt));
 if(car.slip>.22&&(rumbleTimer-=dt)<0){rumbleTimer=.12;pad.rumble(.08+car.slip*.35,90);}
 if(wreck[0]>.5&&(smokeTimer-=dt)<0){
  // Steam from a cracked radiator.
  smokeTimer=.3-.2*wreck[0];
  const nose=spec(car).hl*.73;
  v.spray(car.x+sin(car.yaw)*nose,car.z+cos(car.yaw)*nose,car.vx*.6,car.vz*.6,1+floor(wreck[0]*2));
 }
}
function move(dt){
 const yaw=car.yaw+car.spin*dt,x=car.x+car.vx*dt,z=car.z+car.vz*dt;
 sweep(x,z,yaw);
 if(fits(x,z,yaw)){travel(x,z,yaw,dt);return;}
 crash(x,z,yaw);
 const dx=car.vx*dt,dz=car.vz*dt;
 let free=false;
 for(const [mx,mz,turn,full] of [[dx,dz,car.spin*dt,1],[dx,dz,0,1],[dx,0,0,0],[0,dz,0,0]]){
  if(fits(car.x+mx,car.z+mz,car.yaw+turn)){travel(car.x+mx,car.z+mz,car.yaw+turn,dt);free=!!full;break;}
 }
 // Pinned against the obstacle: come to rest instead of creeping along it.
 if(!free&&hypot(car.vx,car.vz)<.35){car.vx=car.vz=0;car.spin*=.5;}
 if(abs(car.spin)<.05)car.spin=0;
}
// Collision against the solid map: impulse at the blocked probe with
// restitution, wall friction and a resulting yaw kick.
function crash(x,z,yaw){
 const C=handling(car),ax=sin(yaw),az=cos(yaw),{r,f}=probes(car);
 let nx=0,nz=0,at=0,hits=0,wet=false;
 for(const t of f){
  const px=x+ax*t,pz=z+az*t;
  if(county.valid(px,pz,r,true))continue;
  hits++;at+=t;wet||=!land(px,pz);
  for(let k=0;k<8;k++){
   const a=k*Math.PI/4,sx=sin(a),sz=cos(a);
   if(county.valid(px+sx*.45,pz+sz*.45,r,true)){nx+=sx;nz+=sz;}
  }
 }
 at/=max(1,hits);
 let n=hypot(nx,nz);
 if(n<.01){
  const s=hypot(car.vx,car.vz);
  if(s>.01){nx=-car.vx/s;nz=-car.vz/s;}else{nx=-ax*Math.sign(at||1);nz=-az*Math.sign(at||1);}
  n=1;
 }
 nx/=n;nz/=n;
 if(wet){
  // Shore ice and slush swallow the vehicle's momentum instead of bouncing it.
  const s=hypot(car.vx,car.vz);
  if(s>3){pad.rumble(min(1,.2+s*.03),160);sound.play('hurt',0,.2);shake(-nx,-nz,min(.4,s*.02));}
  car.vx=car.vz=car.spin=0;return;
 }
 const rx=ax*at,rz=az*at,px=rz,pz=-rx;
 const cx=car.vx+car.spin*px,cz=car.vz+car.spin*pz,vn=cx*nx+cz*nz;
 if(vn>=0)return;
 const e=vn<-4?.28:vn<-1.5?.12:0,arm=px*nx+pz*nz,k=1+arm*arm/C.k2;
 const J=-(1+e)*vn/k;
 car.vx+=J*nx;car.vz+=J*nz;car.spin+=J*arm/C.k2*.6;
 // Scrape along the wall: friction against the tangential slide.
 const tx=cx-vn*nx,tz=cz-vn*nz,tl=hypot(tx,tz);
 if(tl>.001){
  const jt=min(.32*J,tl/k),tarm=(px*tx+pz*tz)/tl;
  car.vx-=tx/tl*jt;car.vz-=tz/tl*jt;car.spin-=jt*tarm/C.k2*.6;
 }
 impact(-vn,nx,nz,at);
}
// Oriented boxes of two vehicles (separating axis test). Returns the push-out
// normal for a (pointing from b to a), the depth and a's contact offset along its axis.
function overlap(a,b){
 const A=spec(a),B=spec(b),dx=a.x-b.x,dz=a.z-b.z;
 const axes=[[sin(a.yaw),cos(a.yaw)],[cos(a.yaw),-sin(a.yaw)],[sin(b.yaw),cos(b.yaw)],[cos(b.yaw),-sin(b.yaw)]];
 const ext=(S,yaw,x,z)=>abs(sin(yaw)*x+cos(yaw)*z)*S.hl+abs(cos(yaw)*x-sin(yaw)*z)*S.hw;
 let depth=Infinity,nx=0,nz=0;
 for(const [x,z] of axes){
  const d=ext(A,a.yaw,x,z)+ext(B,b.yaw,x,z)-abs(dx*x+dz*z);
  if(d<=0)return null;
  if(d<depth){depth=d;const s=Math.sign(dx*x+dz*z)||1;nx=x*s;nz=z*s;}
 }
 const at=clamp(-(nx*sin(a.yaw)+nz*cos(a.yaw))*A.hl,-A.hl,A.hl);
 return {nx,nz,depth,at};
}
// Vehicle against vehicle: separate by mass ratio, exchange a momentum
// impulse with some restitution, dent both.
function bump(){
 const ma=handling(car).mass;
 for(const o of parkedNear(car)){
  if(o===car||abs(o.x-car.x)>9||abs(o.z-car.z)>9)continue;
  const hit=overlap(car,o);
  if(!hit)continue;
  if(o.wreck)Parked.wake(o);
  const back=overlap(o,car);
  const mb=handling(o).mass,{nx,nz,depth}=hit,share=mb/(ma+mb);
  const ox=o.x,oz=o.z;
  o.x-=nx*depth*(1-share);o.z-=nz*depth*(1-share);
  if(!fits(o.x,o.z,o.yaw,o)){o.x=ox;o.z=oz;}
  const pushed=hypot(o.x-ox,o.z-oz),rest=depth-pushed+.01;
  if(fits(car.x+nx*rest,car.z+nz*rest,car.yaw)){car.x+=nx*rest;car.z+=nz*rest;}
  o.placed=false;
  const vn=(car.vx-(o.vx||0))*nx+(car.vz-(o.vz||0))*nz;
  if(vn>=0)continue;
  const J=-(1.2*vn)/(1/ma+1/mb);
  car.vx+=J/ma*nx;car.vz+=J/ma*nz;
  o.vx=(o.vx||0)-J/mb*nx;o.vz=(o.vz||0)-J/mb*nz;
  // Off-centre hits twist both bodies.
  const lever=(o.x-car.x)*nz-(o.z-car.z)*nx;
  o.spin=(o.spin||0)+clamp(lever*J/mb*.08,-2,2);car.spin-=clamp(lever*J/ma*.05,-1.5,1.5);
  const speed=-vn;
  const h=min(spec(car).h,spec(o).h);
  impact(speed*clamp(2*share,.25,1.6),nx,nz,hit.at,car,h,o);
  if(back)impact(speed*clamp(2*(1-share),.25,1.6),back.nx,back.nz,back.at,o,h,car);
 }
}
// The fleet and the parked wrecks around a vehicle.
const parkedNear=s=>typeof Parked==='undefined'||!Parked.list.length?fleet:[...fleet,...Parked.near(s.x,s.z,12)];
// Vehicles knocked loose roll out against parking-brake friction.
function coast(dt){
 for(const o of fleet){
  if(o===car&&driving)continue;
  if(o.flip){if(!o.flip.rest)Flip.step(o,dt);continue;}
  const s=hypot(o.vx||0,o.vz||0),loose=o.loose&&o===car;
  if(s<.02&&abs(o.spin||0)<.02){o.vx=o.vz=o.spin=0;if(o.loose){o.loose=false;o.speed=0;}continue;}
  // Nobody at the wheel any more: it rolls on and mows down what stands there.
  if(loose){o.speed=s*Math.sign(o.vx*sin(o.yaw)+o.vz*cos(o.yaw)||1);if(s>3.2)for(const e of enemies)if(e.hp>0&&e.leap?.k!=='pin'&&abs(e.x-o.x)<7&&abs(e.z-o.z)<7&&inside(o,e.x,e.z))runOver(e);}
  const k=max(0,1-(loose?2.4:6)*dt/max(s,.001));
  o.vx*=k;o.vz*=k;o.spin=(o.spin||0)*max(0,1-4*dt);
  const x=o.x+o.vx*dt,z=o.z+o.vz*dt,yaw=o.yaw+o.spin*dt;
  if(fits(x,z,yaw,o)){o.x=x;o.z=z;o.yaw=yaw;o.placed=false;}
  else{
   if(s>3)impact(s*.6,-o.vx/s,-o.vz/s,0,o);
   o.vx=o.vz=o.spin=0;
  }
 }
}
// Crash event for other systems (e.g. lamp posts that should snap):
// crashHandlers.push((x,z,speed,normal)=>{...}); x,z is the contact point on
// the obstacle side, speed the closing speed in m/s, normal points from the
// obstacle towards the vehicle.
const crashHandlers=[];
// Street furniture in the path (county.loose, lamp posts): the plough and
// heavy vehicles from about 25 km/h knock it flying and drive on, light cars
// only cones, bins and sawhorses. Anything else stays and blocks (crash()).
function sweep(x,z,yaw,s=car){
 const C=handling(s),speed=hypot(s.vx,s.vz);
 if(speed<1)return;
 const tier=C.plough?(speed>1.5?2:0):C.mass>=2.2&&speed>=6.9?2:0;
 const {r,f}=probes(s),ax=sin(yaw),az=cos(yaw);
 const fell=county.sweep(f.map(t=>[x+ax*t,z+az*t]),r,tier,s.vx,s.vz,speed);
 for(const o of fell){
  // Momentum handed to the prop, capped so nothing stops the vehicle dead.
  const keep=1-min(.35,o.m/C.mass*1.3);
  s.vx*=keep;s.vz*=keep;
  const g=county.walkY(o.x,o.z),dx=s.vx/speed,dz=s.vz/speed;
  Shards.burst(o.x,g+.5,o.z,s.vx*.5,s.vz*.5,o.tier?14:7,true);
  if(o.post){Shards.burst(o.x,g+6.6,o.z,dx*3,dz*3,18,true);Shards.burst(o.x,g+6.4,o.z,dx*2,dz*2,10,'glass');}
  else if(o.tier)Shards.burst(o.x,g+.6,o.z,s.vx*.4,s.vz*.4,6);
  if(s===car){
   sound.play(o.tier?'hurt':'hit',0,o.tier?.35:.2);pad.rumble(o.tier?.45:.2,o.tier?140:70);
   if(o.tier)v.shake?.(o.post?.3:.12);
  }
  // A post or hydrant still dents the bumper of anything but the plough.
  if(o.tier&&!C.plough)impact(speed*.3,-dx,-dz,spec(s).hl*.9,s);
 }
}
// A hard hit snaps a street lamp: it falls away from the vehicle and the glass bursts.
crashHandlers.push((x,z,speed,n)=>{
 if(speed<4.5)return;
 const post=county.knock(x,z,-n.x,-n.z,speed);
 if(!post)return;
 const top=county.walkY(post.x,post.z)+6.6;
 Shards.burst(post.x,top,post.z,-n.x*3,-n.z*3,18,true);
 Shards.burst(post.x,county.walkY(post.x,post.z)+.6,post.z,-n.x*2,-n.z*2,10);
 sound.play('hurt',0,.5);v.shake?.(.35);
});
// Sparks fly where metal scrapes (physics.js Fx, lit by a Lights pool slot).
// Sparks only for fresh impacts: pushing against a tree must not spray forever.
let sparkAt=-9;
crashHandlers.push((x,z,speed,n)=>{if(speed>2.5&&clock-sparkAt>.35){sparkAt=clock;Fx.sparks(x,ground(x,z)+.55,z,n.x,n.z,speed);}});
function onCrash(x,z,speed,normal){
 for(const fn of crashHandlers){try{fn(x,z,speed,normal);}catch(err){console.error(err);}}
}
// Damage per zone from the impact speed, dents and feedback. s is the
// vehicle hit (default: the one driven); feedback only for the driven one.
function impact(speed,nx,nz,at,s=car,height,other=null){
 if(speed<1.4)return;
 if(s.wreck){
  // Nobody's car: glass, snow off the roof, a bang.
  const S=s.spec,y=ground(s.x,s.z);
  if(speed>3&&s.q.snow>.1){s.q.snow=0;Shards.burst(s.x,y+S.h*1.3,s.z,s.vx,s.vz,min(20,floor(4+speed)),true);}
  Shards.burst(s.x-nx*S.hw,y+.7,s.z-nz*S.hw,s.vx+nx*2,s.vz+nz*2,min(12,floor(2+speed*.8)),speed>6?'glass':false);
  if(speed>2.5)Fx.sparks(s.x-nx*S.hw,y+.5,s.z-nz*S.hw,nx,nz,speed*.6);
  if(dist(s,focus())<40)sound.play('hurt',0,min(.5,.1+speed*.03));
  return;
 }
 const S=spec(s),ax=sin(s.yaw),az=cos(s.yaw),own=s===car;
 const hx=s.x+ax*at-nx*S.hw*1.03,hz=s.z+az*at-nz*S.hw*1.03;
 // Locate the contact on the body before crash handlers move the obstacle (snapped posts).
 const spot=other?toward(s,S,other.x,other.z):own?touched(s,S):null;
 if(own)onCrash(hx,hz,speed,{x:nx,z:nz});
 const front=-(nx*ax+nz*az),left=-(nx*az-nz*ax);
 const zone=front>.55?0:front<-.55?1:left>0?2:3;
 const energy=speed*speed/380*(zone<2?1:1.2)*armorOf(s);
 s.damage[zone]=min(1,s.damage[zone]+energy);
 // Dent exactly where it struck (deform.js): contact and direction in body space.
 const hit=Deform.local(s,S,spot?spot.at:at,nx,nz,clamp(min(S.h,height??S.h)*.5,.42,1.05),spot?.side||0);
 crushAt(s,hit.x,hit.y,hit.z,hit.dx,hit.dz,energy);
 // A headlamp goes dark when the dent reaches it (same reach as the dent).
 const L=S.lamp,reach=(.45+.7*min(1,energy))*(S.dent||1);
 if(energy>.06)[1,-1].forEach((k,i)=>{if(hypot(hit.x-k*L[0],hit.z-L[2])<reach*.8)s.lights[i]=false;});
 // A hard knock shakes a snowed-in car's load off.
 if(s.snow&&energy>.2){s.snow=0;garage.get(s.id)?.userData.shedSnow?.(!(own&&driving));}
 refreshWreck(true,s);if(typeof Flip!=='undefined')Flip.struck(s,speed,nx,nz,other);
 // Splinters at the contact, snow shaken off the roof.
 const g=ground(s.x,s.z);
 Shards.burst(hx,g+.7,hz,(s.vx||0)+nx*speed*.3,(s.vz||0)+nz*speed*.3,min(26,floor(4+energy*45)));
 Shards.burst(s.x,g+S.h*1.45,s.z,s.vx||0,s.vz||0,min(22,floor(3+speed*1.1)),true);
 if(!own)return;
 // Feedback in tiers: a knock is sound and rumble, a crash adds camera
 // trauma, a smash a short hit-stop that grows with the closing speed.
 sound.play('hurt',0,min(.7,.18+speed*.03));pad.rumble(min(1,.25+speed*.05),min(400,90+speed*14));
 shake(-nx,-nz,min(.6,speed*.035));
 if(speed>5)v.shake?.(min(.5,(speed-5)*.04));
 if(speed>9)slowmo=max(slowmo,min(.12,.05+(speed-9)*.006));
 if(speed>7)say('Aufprall · '+S.name+' beschädigt',1.4);
}
// Apply zone state to a model; parts that come off become debris.
function refreshWreck(loose=false,s=car){
 const m=garage.get(s.id),wreck=m?.userData.wreck;
 if(!wreck)return;
 const shed=wreck(s.damage,s.lights);
 if(!loose)return;
 for(const name of shed){
  const d=m.userData.detach(name);v.scene.add(d);
  const ax=sin(s.yaw),az=cos(s.yaw),vx=s.vx||0,vz=s.vz||0;
  debris.push({m:d,vx:vx*.6+range(-1.5,1.5)+az*range(-1,1),vy:range(1.5,3.2),vz:vz*.6+range(-1.5,1.5)-ax*range(-1,1),
   sx:range(-6,6),sy:range(-4,4),sz:range(-6,6),rest:false});
  if(debris.length>14)v.scene.remove(debris.shift().m);
 }
}
// Where on the body a crash touched, in body space {side,at}: the other
// vehicle's centre seen from this one, or the blocked points just outside
// the body outline against the map.
function toward(s,S,x,z){
 const ax=sin(s.yaw),az=cos(s.yaw),dx=x-s.x,dz=z-s.z;
 return {side:clamp(dx*az-dz*ax,-S.hw*.8,S.hw*.8),at:clamp(dx*ax+dz*az,-S.hl,S.hl)};
}
function touched(s,S){
 const ax=sin(s.yaw),az=cos(s.yaw),W=S.hw+.22,L=S.hl+.22;
 let n=0,side=0,at=0;
 for(let i=0;i<44;i++){
  // Walk the outline: front, left, rear, right.
  const t=i/44*4,e=t%1,k=t|0;
  const u=k===0?mix(-W,W,e):k===1?W:k===2?mix(W,-W,e):-W,w=k===0?L:k===1?mix(L,-L,e):k===2?-L:mix(-L,L,e);
  if(county.valid(s.x+u*az+w*ax,s.z-u*ax+w*az,.28))continue;
  n++;side+=u;at+=w;
 }
 return n?{side:clamp(side/n,-S.hw*.85,S.hw*.85),at:clamp(at/n,-S.hl,S.hl)}:null;
}
// Dent a vehicle body at a local point and keep the hit for the save.
function crushAt(s,x,y,z,dx,dz,energy){
 const rec=garage.get(s.id)?.userData.crush?.(x,y,z,dx,dz,energy);
 if(!rec)return;
 (s.dents??=[]).push(rec);
 if(s.dents.length>24)s.dents.splice(s.dents.findIndex(h=>h[5]===min(...s.dents.map(d=>d[5]))),1);
}
// After loading or resetting, replay the recorded dents; saves from before
// local dents only carry zone damage, which dents the middle of each zone.
function rebuildWreck(s=car){
 if(!garage.has(s.id))return; // built later, on first use
 const ud=garage.get(s.id)?.userData;
 if(!ud?.restore)return;
 ud.restore();
 ud.snowCap?.(s.snow||0);
 if(Array.isArray(s.dents)&&s.dents.length){for(const h of s.dents)if(Array.isArray(h)&&h.length===6)ud.crush?.(...h,true);}
 else{
  const S=spec(s),len=S.hl*.973,wide=S.hw*.96,y=S.h*.5;
  const at=[[0,y,len,0,-1],[0,y,-len,0,1],[wide,y,.3,-1,0],[-wide,y,.3,1,0]];
  s.damage.forEach((d,i)=>{if(d>.02)ud.crush?.(...at[i],min(1,d*.8),true);});
 }
 refreshWreck(false,s);
}
function tumble(dt){
 for(const d of debris){
  if(d.rest)continue;
  const m=d.m,floor=ground(m.position.x,m.position.z)+.06;
  d.vy-=9.81*dt;
  m.position.x+=d.vx*dt;m.position.y+=d.vy*dt;m.position.z+=d.vz*dt;
  m.rotation.x+=d.sx*dt;m.rotation.y+=d.sy*dt;m.rotation.z+=d.sz*dt;
  if(m.position.y<floor){
   m.position.y=floor;d.vy=abs(d.vy)*.25;
   d.vx*=.8;d.vz*=.8;d.sx*=.7;d.sy*=.7;d.sz*=.7;
   if(hypot(d.vx,d.vz)<.2&&d.vy<.5){d.rest=true;m.rotation.x=Math.round(m.rotation.x/Math.PI)*Math.PI;m.rotation.z=Math.round(m.rotation.z/Math.PI)*Math.PI;}
  }
 }
}
// Advance along the resolved pose: odometer, tyre tracks and spray.
function travel(x,z,yaw,dt){
 const C=handling(car),dx=x-car.x,dz=z-car.z,ds=hypot(dx,dz);
 const ax=sin(yaw),az=cos(yaw),forward=dx*ax+dz*az;
 const road=roadDist(x,z)<4.4,park=pressed.has('Space')||pad.down(1);
 car.x=x;car.z=z;car.yaw=yaw;car.trip+=forward;
 if(!park)car.rearTrip=(car.rearTrip??car.trip)+forward;
 wheel+=ds;
 // Denser stamps while sliding so the swept tyre footprints form a wide drift track.
 if(wheel>(car.slip>.12?.035:.089)){
  const size=hypot(car.vx,car.vz);
  for(let i=0;i<2;i++)for(let side of [-1,1]){
   const [f,lat,wide]=C.wheels[i];
   for(const o of wide?[-.17,.17]:[0]){
    const wx=x+ax*f+az*(lat+o)*side,wz=z+az*f-ax*(lat+o)*side;
    v.snow.stamp(wx,wz,yaw,true);
   }
   const wx=x+ax*f+az*lat*side,wz=z+az*f-ax*lat*side;
   if(bridge(wx,wz)||seaDist(wx,wz)<=12)continue;
   const sliding=!i&&(car.slip>.12||park&&size>2);
   if(!i&&size>2||sliding){
    const turn=car.spin*f;
    const vx=car.vx+turn*az,vz=car.vz-turn*ax;
    v.spray(wx,wz,-vx*.18+az*side*car.slip*2.5,-vz*.18-ax*side*car.slip*2.5,sliding?2+Math.ceil(car.slip*7):2);
   }
  }
  // The plough blade presses a lane as wide as itself and throws a windrow to the right.
  if(C.plough&&forward>0){
   const f=spec(car).hl*.94;
   for(let k=-4;k<=4;k++){const o=k/4*C.plough;v.snow.stamp(x+ax*f+az*o,z+az*f-ax*o,yaw,true);}
   if(size>2&&!road)v.spray(x+ax*f-az*C.plough,z+az*f+ax*C.plough,-az*size*.35+car.vx*.3,ax*size*.35+car.vz*.3,2+floor(size*.25));
  }
  wheel=0;
 }
}
function controls(){
 let x=key('KeyD','ArrowRight')-key('KeyA','ArrowLeft'),
     y=key('KeyS','ArrowDown')-key('KeyW','ArrowUp');
 const keyboard=x||y;
 if(!keyboard){
  const stick=pad.active?typeof Trove!=='undefined'&&Trove.open?{x:0,y:0}:pad.move:sticks.move;x=stick.x;y=stick.y;
  if(!pad.active){
   const size=hypot(x,y),k=clamp((size-.075)/.925)/max(size,.001);
   x*=k;y*=k;
  }
 }
 const len=max(1,hypot(x,y));
 return {x:(x*cos(v.yaw)+y*sin(v.yaw))/len,z:(-x*sin(v.yaw)+y*cos(v.yaw))/len,analog:!keyboard};
}
// The room the player is in; none while up on its roof.
// On a car in the tunnel he is still in the tunnel; on the roof of a house outside.
const indoors=()=>{const r=county.roomAt(player.x,player.z);return county.up!=null&&!county.upRoom&&!r?.tube?undefined:r;};
// Crouched (C, L3, touch): slow and quiet. The infected notice the player far
// later and give up once he is out of their sight (hostiles).
function crouch(on=!player.crouch){
 if(!player||driving||pinned()||player.hop||player.air||on===player.crouch)return;
 player.crouch=on;$('crouch')?.setAttribute?.('aria-pressed',String(on));sound.play('dodge',0,.22);
}
function dodge(){
 if(driving||pinned()||player.hop||player.air||player.dash>0||player.rest>0)return;
 const m=controls(),n=hypot(m.x,m.z);
 player.dodge=n<.2?{x:sin(player.yaw),z:cos(player.yaw)}:{x:m.x/n,z:m.z/n};
 crouch(false);player.dash=ROLL;player.inv=max(player.inv,ROLL-.04);player.rest=DODGE_COOL;player.swing=null;player.after=null;
 action=played;sound.play('dodge');
}
// The dodge is a roll over the shoulder: 0 to 1 while it lasts, else null
// (the pose is somersault() in actors.js).
const rolling=()=>player.dash>0&&!player.hop&&!player.air&&!driving?1-player.dash/ROLL:null;
// Each tick of the roll: the thump, snow flying up, a broad furrow behind, and
// whoever stands in the way goes down, except the big ones.
function tumbled(k,dt){
 const {x:u,z:w}=player.dodge,x=player.x,z=player.z,was=k-dt/ROLL,at=q=>was<q&&k>=q;
 player.low=mix(player.low,.85*smooth(.6,.85,k),1-Math.exp(-dt*24)); // comes up crouched
 const hard=county.up!=null||county.roomAt(x,z)||county.porchAt(x,z)||bridge(x,z);
 if(at(.3)||at(.74)){sound.play(hard?'floor':'step',0,at(.3)?.85:.55);pad.rumble?.(.22,60);}
 if(!hard&&k>.2&&k<.8){
  if(floor(k*18)!==floor(was*18))v.snow.press?.(x,z);
  if(seaDist(x,z)>12&&floor(k*14)!==floor(was*14))v.spray(x-u*.2,z-w*.2,u*1.6,w*1.6,at(.3)||k<.36?9:4);
 }
 if(k<.12||k>.8)return;
 if(typeof Swarm!=='undefined'&&Swarm.on){if(Swarm.shove(x,z,u,w))shake(u,w,.06);return;}
 for(const e of enemies){
  const dx=e.x-x,dz=e.z-z;
  if(e.hp<=0||e.down||e.over||e.crawl||e.leap||dx*dx+dz*dz>.72||Horde.TYPES[e.kind]?.heavy||abs(feetY(e)-county.standY(x,z))>.7)continue;
  InfectedActs.fall(e);if(!e.down)continue;
  const s=dx*w-dz*u<0?-1:1;county.move(e,(u*.6+w*s)*.28,(w*.6-u*s)*.28);
  sound.play('hurt',0,.4);pad.rumble?.(.4,70);shake(u,w,.1);
 }
}
// A guard rail right ahead has room underneath: how far to its other side.
function beneath(u,w){
 let rail=false;
 for(let s=.1;s<1.7;s+=.1){
  const x=player.x+u*s,z=player.z+w*s;let hit=null;
  if(!land(x,z)||nearCar(x,z))return 0;
  for(let i=floor((x-.34)/20);i<=floor((x+.34)/20);i++)for(let j=floor((z-.34)/20);j<=floor((z+.34)/20);j++)
   for(const o of county.bucket(i*20,j*20,false)?.solid||[])if(abs(x-o.x)<o.w+.34&&abs(z-o.z)<o.d+.34){if(!o.gap)return 0;hit=o;}
  if(hit)rail=true;else if(rail)return s+.05;
 }
 return 0;
}
function walk(dt){
 if(player.through){const p=hypot(player.through.x,player.through.z)/WALK_IN;player.phase+=p*dt*2.1;player.pace=p;player.run=mix(player.run,.62,1-Math.exp(-dt*12));player.vx=player.vz=0;return;}
 if(player.hop){Climb.fly(dt);return;}
 if(typeof Stairs!=='undefined')Stairs.enter();outlook();
 const air=!!player.air,up=county.up!=null;player.land=max(0,(player.land||0)-dt);
 if(player.bail&&!(player.dash>0)){const b=player.bail;if(--b.n>0){b.v*=.62;player.dash=ROLL;}else player.bail=null;}
 const k=rolling(),dash=k!=null,m=dash?player.dodge:controls(),power=clamp(hypot(m.x,m.z));
 const onFloor=indoors();
 let sprint=m.analog?smooth(.72,1,power):Number(pressed.has('ShiftLeft'));
 if(sprint&&!m.analog&&power)crouch(false); // Shift gets up and runs
 player.low=mix(player.low||0,player.crouch&&!air&&!dash?1:0,1-Math.exp(-dt*11));
 if(dash)tumbled(k,dt);
 if(onFloor&&!onFloor.tube)sprint=0; // no stamina: sprint as long as you like
 // Deep powder slows the next step (measured ahead, so trodden furrows are quick again).
 const ahead=Math.atan2(m.x,m.z),pool=onFloor&&inTale()?Story.wet(player.x,player.z):0,deep=pool?pool*.75:onFloor||up||!power?0:v.snow.depthAt?.(player.x+sin(ahead)*.5,player.z+cos(ahead)*.5)||0;
 player.deep=mix(player.deep||0,deep,1-Math.exp(-dt*6));
 const rate=(dash&&player.bail?player.bail.v*(1-.38*k):dash?mix(onFloor?5.6:7.6,onFloor?3.4:4.3,smooth(.4,1,k)):player.crouch&&!air?2.1:onFloor&&!onFloor.tube?3.5:up&&!air?mix(3.5,5.6,sprint):mix(4.15,6.5,sprint))*(1-(dash?.25:.55)*smooth(.05,.6,player.deep));
 const ds0=hypot(player.vx,player.vz);let blend=dash?1:air?1-Math.exp(-dt*(power>0?2.6:.4)):1-Math.exp(-dt*(power>0?16:23));
 const pull=!up&&!onFloor&&!air&&power>0?rate*uphill(grade(player.x,player.z,m.x/(power||1),m.z/(power||1))):rate;
 // On the lake the feet find little hold: slow to start, slower to stop.
 const ice=!air&&!up&&!onFloor&&!dash&&onIce(player.x,player.z);if(ice){blend=1-Math.exp(-dt*(power>0?2.3:.85));if(ds0>2.5&&random()<dt*ds0*.6)v.spray(player.x,player.z,player.vx*.2,player.vz*.2,1);}
 player.vx=mix(player.vx,m.x*pull,blend);
 player.vz=mix(player.vz,m.z*pull,blend);
 if(abs(player.vx)<.008)player.vx=0;
 if(abs(player.vz)<.008)player.vz=0;
 const ox=player.x,oz=player.z;
 if(air)Climb.glide(player.vx*dt,player.vz*dt,dt);
 else if(up)Climb.walk(player.vx*dt,player.vz*dt);
 else{
  if(dash&&!player.under&&k<.7&&!county.valid(player.x+m.x*.12,player.z+m.z*.12,.33))player.under=beneath(m.x,m.z);
  if(player.under>0){ // flat below the rail
   const go=min(player.under,rate*dt);player.x+=m.x*go;player.z+=m.z*go;player.under-=go;
   if(player.under<.02)player.under=0;else player.dash=max(player.dash,ROLL*.3);
  }else county.move(player,player.vx*dt,player.vz*dt);
 }
 if(!up&&nearCar(player.x,player.z,null,SQUEEZE)){
  if(!nearCar(ox,player.z,null,SQUEEZE))player.x=ox;
  else if(!nearCar(player.x,oz,null,SQUEEZE))player.z=oz;
  else{player.x=ox;player.z=oz;}
 }
 if(player.hop)return;
 const dx=player.x-ox,dz=player.z-oz,ds=hypot(dx,dz),pace=min(6.5,ds/dt);
 if(dash)player.heading=Math.atan2(m.x,m.z);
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
  if(floor(old/Math.PI)!==step&&!player.air&&!dash){
   const lead=Actors.footLead(pace),offset=step%2?-.11:.11;
   const facing=cos(angle-player.yaw)<0?angle+Math.PI:angle;
   const fx=player.x+offset*cos(facing)+lead*sin(angle),fz=player.z-offset*sin(facing)+lead*cos(angle);
   const hard=up||county.roomAt(fx,fz)||county.porchAt(fx,fz);
   if(pool>.08)Shaft.splash(fx,fz,pace);
   else sound.play(hard?'floor':'step',offset,.25+.54*clamp(pace/4));
   if(!hard){
    v.snow.stamp(fx,fz,facing);
    if(pace>1.3&&!bridge(fx,fz)&&seaDist(fx,fz)>12)v.spray(fx,fz,-dx/dt*.16,-dz/dt*.16,Math.ceil(pace));
   }
  }
 }
 if(!!onFloor!==!!indoors())sound.play('door',0,.75);
 if(inTale())Story.wall(ox,oz);
 county.reveal(player.x,player.z,false);
 if(inTale())return;
 if(player.x<WORLD.x0+.3||player.z<WORLD.z0+.3||player.z>WORLD.z1-.3)say('Sperrgebiet · hier geht es nicht weiter');
}
// Reload: R, □ or the touch button, and by itself when the trigger is pulled
// on an empty magazine. Takes reloadTime() seconds (counted down in tick); the
// reserve never runs out. Sprinting and dodging do not interrupt it.
function reload(){
 if(!player||pinned()||gun().melee||player.reload>0||player.mag>=magSize()||!['play','ready'].includes(mode))return false;
 if(reserve()<=0){if(player.mag<=0)say(owns('axe')?'Keine Munition · Nimm die Axt':'Keine Munition',1.6);return false;}
 player.reload=reloadTime();action=played;
 sound.play('reload',0,.7);pad.rumble?.(.12,40);
 return true;
}
// Change weapons: 1, 2, 5, X, L1 or a tap on the gun. Every gun keeps its
// rounds; a reload in progress is dropped.
function swap(name){
 const all=[mainGun(),'shotgun','axe'].filter(owns);name??=all[(all.indexOf(player.weapon)+1)%all.length];
 if(name==='rifle')name=mainGun();if(!owns(name)){sound.play('empty',0,.25);return false;}
 if(!player||driving||pinned()||!WEAPONS[name]||name===player.weapon||!['play','ready'].includes(mode))return false;
 const held=firearm();
 if(name==='axe')player.last=held;else if(name!==held)[player.mag,player.spare]=[player.spare,player.mag];
 player.swing=null;
 player.weapon=name;player.reload=0;player.cool=max(player.cool,.22);action=played;
 sound.play('reload',0,.4);pad.rumble?.(.14,50);
 return true;
}
const ray=new T.Raycaster(),aimPlane=new T.Plane(new T.Vector3(0,1,0),0),aimPoint=new T.Vector3();
function aim(){
 if(typeof Wheel!=='undefined'&&Wheel.open)return null;
 const auto=pressed.has('KeyF')||sticks.fire.id!=null&&hypot(sticks.fire.x,sticks.fire.y)<.2;
 if(pad.active&&(pad.aim.x||pad.aim.y)){
  // Compensate for the isometric foreshortening of the ground plane.
  player.yaw=v.yaw+Math.atan2(pad.aim.x,pad.aim.y*Math.sqrt(3));
 }else if(!auto&&cursor.active){
  ray.setFromCamera(new T.Vector2(cursor.x/innerWidth*2-1,1-cursor.y/innerHeight*2),v.camera);
  // On a slope the ground under the cursor is higher or lower than here.
  let gy=county.up!=null?ground(player.x,player.z):county.walkY(player.x,player.z),hit=true;
  if(county.up!=null&&Climb.above()<3)gy=county.up;
  for(let i=0;i<5&&hit;i++){
   aimPlane.constant=-gy-1.04;hit=!!ray.ray.intersectPlane(aimPlane,aimPoint);
   if(county.openHouse||!hit)break;const y=ground(aimPoint.x,aimPoint.z);if(abs(y-gy)<.1)break;gy=mix(gy,y,.7);
  }
  if(hit)player.yaw=Math.atan2(aimPoint.x-player.x,aimPoint.z-player.z);
 }else if(!auto&&sticks.fire.id!=null){
  player.yaw=v.yaw+Math.atan2(sticks.fire.x,sticks.fire.y*Math.sqrt(3));
 }
 let best=null,score=Infinity;
 for(let e of enemies){
  if(e.hp<=0)continue;
  const d=dist(player,e),ang=Math.atan2(e.x-player.x,e.z-player.z);
  const a=abs(wrap(ang-player.yaw));
  if(auto&&d<(gun().melee?4:14)&&d<score&&county.clearPath(e,player)||!auto&&sticks.fire.id!=null&&a<.32&&a*18+d<score){
   score=auto?d:a*18+d;best=e;
  }
 }
 if(best)player.yaw=Math.atan2(best.x-player.x,best.z-player.z);
 return !auto||!!best;
}
// ── Zombies ─────────────────────────────────────────────────────────────────
// Kinds and hordes live in horde.js. Living zombies kept around the player:
// 26 by day, 40 at night, six more in Pinebrook; hordes come on top.
const isNight=()=>{const d=daycycle();return !!d&&(d.time<6.5||d.time>19.5);};
// Every day that passes brings a quarter more, up to two and a half times the
// first day's crowd; towns, the mall and the jammed interstate draw extra.
const dayCount=()=>daycycle()?.days|0;
const pressure=()=>min(2.5,1+.25*dayCount());
const HOT={'Pinebrook':6,'Millbrook':12,'Pine Ridge Mall':12,'Interstate 95':10,'Old Cemetery':12};
function crowd(p){const k=v.crowd||1;return Math.round(k*min(v.low?60:88,Math.round((isNight()?40:26)*pressure())+(HOT[district(p.x,p.z)]||0)));}
// Crowds that wait inside a hall, laid out the first time the player comes
// near on a given day. They stand among the shops until something wakes them.
const fresh=new Map();
let dawn=0;
function lurkers(p){
 for(const h of county.halls){
  if(!h.crowd||fresh.get(h)===dayCount()||hypot(h.x-p.x,h.z-p.z)>95)continue;
  if(county.roomAt(p.x,p.z)===h){fresh.set(h,dayCount());continue;}
  fresh.set(h,dayCount());
  const want=min(v.low?26:44,Math.round(h.crowd*pressure()));
  for(let n=0,k=0;n<want&&k<want*8;k++){
   const x=h.x+range(-h.hw+1,h.hw-1),z=h.z+range(-h.hd+1,h.hd-1);
   if(spawn(x,z,undefined,false,h))n++;
  }
 }
}
// First visits: name the place, remember it for the map.
function discover(p){
 const name=district(p.x,p.z);
 if(player.seen.includes(name)||!places.some(q=>q[0]===name))return;
 player.seen.push(name);say('Entdeckt · '+name,2.6);sound.play('win',0,.35);save();
}
// A new morning: the count goes up and so does the crowd.
function newDay(){
 const d=dayCount();if(d<=dawn)return;
 dawn=d;say('Tag '+(d+1)+' · Mehr Schnee, mehr Infizierte',3.4);sound.play('distant',0,.7);save();
}
// ── Line of sight of the camera ─────────────────────────────────────────────
// Zombies appear and are recycled only off screen. The orthographic camera
// sits at target + 22·(1,1,1) looking at the target (scene.js), so a world
// offset (dx,dy,dz) lands at x = (dx−dz)/√2, y = (2dy−dx−dz)/√6 in view
// space. The frame is the larger of the current one and the outdoor frame at
// the current zoom, so leaving a house or zooming out to the widest step does
// not reveal a fresh spawn. Both the camera's eased target and the subject
// are tested, with a margin (metres in the image plane) for a body's width.
const SQRT6=Math.sqrt(6),viewPoint=new T.Vector3();
function viewFrame(){
 const tall=typeof innerWidth!=='undefined'&&innerWidth<innerHeight;
 const h=max(v.frameHeight||0,(tall?25.5:19.5)*(v.zoom||1)*(driving?1.19:1))*.5;
 return {h,w:h*(typeof innerWidth!=='undefined'?innerWidth/innerHeight:16/9)};
}
function inSight(x,z,margin=3){
 const f=focus(),{h,w}=viewFrame(),y=county.walkY(x,z);
 const centres=[[f.x,county.standY(f.x,f.z)+.83,f.z]];
 if(v.target&&Number.isFinite(v.target.x))centres.push([v.target.x,v.target.y,v.target.z]);
 for(const [cx,cy,cz] of centres){
  const dx=x-cx,dz=z-cz;
  if(abs(dx-dz)/Math.SQRT2>w+margin)continue;
  // Feet and head: either inside the frame counts as seen.
  for(const top of [0,1.9])if(abs((2*(y+top-cy)-dx-dz)/SQRT6)<h+margin)return true;
 }
 // In the browser also ask the live camera (it may be shaking or easing).
 const c=v.camera;
 if(c&&c.matrixWorldInverse){
  for(const top of [0,1.9]){
   viewPoint.set(x,y+top,z).applyMatrix4(c.matrixWorldInverse);
   if(abs(viewPoint.x)<w+margin&&abs(viewPoint.y)<h+margin)return true;
  }
 }
 return false;
}
// An ambient zombie somewhere between rmin and rmax metres away, off screen,
// on open ground (spawn() rejects water, walls and house floors).
function spawnHidden(p,kind,rmin=24,rmax=62){
 for(let k=0;k<12;k++){
  const a=range(0,TAU),r=range(rmin,rmax),x=p.x+r*sin(a),z=p.z+r*cos(a);
  if(inSight(x,z))continue;
  const e=spawn(x,z,kind);
  if(e)return e;
 }
 return null;
}
function spawn(x,z,kind,marching=false,hall=null){
 if(!county.valid(x,z)||(county.roomAt(x,z)||null)!==hall||!land(x,z)||Cliffs.at(x,z))return null;
 // Now and then a runner on his own is a leaper, more often at night and from the second day on.
 if(!kind&&(kind=Horde.pick(isNight()))==='runner'&&!hall&&random()<(isNight()||dayCount()>0?.45:.22)&&typeof Leaper!=='undefined')kind='leaper';
 kind??='shambler';
 const K=Horde.TYPES[kind]||Horde.TYPES.shambler;
 const m=Horde.dress(Actors.person(1+floor(random()*4),typeof Zombie!=='undefined'&&Zombie.on?Zombie.pick(kind,random):undefined),kind);v.scene.add(m);
 const e={x,z,m,kind,yaw:Math.atan2(focus().x-x,focus().z-z),hp:K.hp,phase:range(0,TAU),speed:range(...(marching?K.march:K.speed)),
  gait:m.userData.animate.gait?.(kind==='leaper'?'runner':kind),cool:0,stagger:0,alert:false,walk:0,dead:0,think:random()*.3,acc:0,id:enemies.length+frameNo};
 if(hall){e.hall=true;e.yaw=range(0,TAU);}
 enemies.push(e);
 return e;
}
function kill(e){
 if(e.sleep)Lurk.died(e);
 if(typeof Ammo!=='undefined')Ammo.drop(e.x,e.z,.3);
 e.hp=0;e.killed=true;e.m.visible=true;player.kills++;killPop=.35;action=played;sound.play('hit',0,.45);e.walk=0;if(typeof Voices!=='undefined'&&random()<.4)Voices.say(e,'die');
}
// A ragdoll while the budget allows (physics.js simulates eight); past it the
// body simply topples and slides (see hostiles and redraw), which stays cheap
// when a vehicle ploughs through a horde.
function ragdoll(e,impulse){
 if(e.over){e.over=null;e.lift=0;} // shot off the bonnet
 // Without legs it only slides on where it lies.
 if(e.crawl){e.vx=impulse.x*.4;e.vz=impulse.z*.4;return false;}
 let awake=0;
 for(const b of Ragdoll.bodies)if(!b.asleep)awake++;
 if(awake<6&&Ragdoll.start(e,impulse))return true;
 e.vx=impulse.x*.55;e.vz=impulse.z*.55;e.yaw=Math.atan2(impulse.x,impulse.z);
 return false;
}
// Bumper hit: the body takes the vehicle's velocity plus a sideways deflection and
// a lift, the vehicle loses a little speed (a brute a lot). Juice: rumble,
// hit-stop (at most every .45 s, so a horde does not turn into slow motion), camera kick.
function runOver(e){
 const speed=max(.01,hypot(car.vx,car.vz)),ax=sin(car.yaw),az=cos(car.yaw),S=spec(car);
 const side=(e.x-car.x)*az-(e.z-car.z)*ax,along=(e.x-car.x)*ax+(e.z-car.z)*az,away=Math.sign(side)||1;
 const heavy=Horde.TYPES[e.kind]?.heavy||0;
 kill(e);
 ragdoll(e,{x:car.vx*1.05+az*away*speed*.2,y:1.4+speed*.14,z:car.vz*1.05-ax*away*speed*.2,low:true});
 const keep=1-(heavy?min(.3,.12+speed*.006):min(.06,.02+speed*.0015));
 car.vx*=keep;car.vz*=keep;car.spin-=away*min(.06,speed*.003)*(1+heavy)*Math.sign(along||1);
 const zone=along>S.hl*.57?0:along<-S.hl*.57?1:side>0?2:3;
 // Small dents per body, so a run through forty zombies scuffs but does not wreck the vehicle.
 car.damage[zone]=min(1,car.damage[zone]+(heavy?min(.08,.02+speed*.003):min(.012,.002+speed*.0005))*armorOf(car));
 if(zone<2)crushAt(car,clamp(side,-.8,.8)*S.hw/1.02,S.h*.5,(zone?-1:1)*S.hl*.973,0,zone?1:-1,.01+speed*.003);
 if(speed>11&&typeof Limbs!=='undefined'&&random()<.4)Limbs.blow(e,car.vx/speed,car.vz/speed,3+speed*.18,1,.3);
 Gore.splat(e.x,e.z,car.vx/speed,car.vz/speed,clamp(speed/18,.25,1));Gore.smear?.(v.truck,spec(car),car.speed<0?-1:1);
 sound.play('hurt',0,.32);pad.rumble(min(1,.45+speed*.025+heavy*.2),150);
 shake(car.vx/speed,car.vz/speed,min(.45,.12+speed*.012+heavy*.1));
 if(speed>7&&played-lastStop>.45){slowmo=max(slowmo,.055);lastStop=played;}
}
// Nudge the camera target; scene.js eases it back on its own.
function shake(dx,dz,amount){
 if(!v.target||v.still)return;
 v.target.x+=dx*amount;v.target.z+=dz*amount;v.target.y-=amount*.35;
}
// The home-made silencer sits on the rifle only.
const hush=()=>built('silencer')&&(player.weapon||'rifle')==='rifle';
// What a shot along (u,w) meets first: a zombie (victim), an obstacle or nothing
// within range. y is the height there. Used by fire() and the laser (aim.js).
const feetY=e=>e.stair?e.stair.y:county.walkY(e.x,e.z);
function threatY(e){
 if(e.sleep)return county.walkY(e.x,e.z)+Lurk.height(e)*e.m.scale.x;
 if(e.down){
  const k=e.down.k;
  return feetY(e)+(1.1-.83*smooth(0,.15,k)*(1-smooth(.34,.91,k)))*e.m.scale.x;
 }
 return e.over?e.over.y+.18*e.over.scale:feetY(e)+1.1;
}
// Whoever can see over something can shoot over it: a rail, a barrier, a sofa or
// a fence up to the chest does not stop a shot from the shoulder.
// Up to the shoulder, so the roof of a saloon is no wall either.
const OVER=.45;
function sight(u,w,range=0){
 const W=gun(),up=county.up!=null&&Climb.above()>.5,eye=county.standY(player.x,player.z)+gunY();
 if(typeof Swarm!=='undefined'&&Swarm.on)return Swarm.sight(player.x,eye,player.z,u,w,W.reach||62);
 let victim=null;range=W.reach||(county.perch?74:up?62:52);
 for(const e of enemies){
  const x=e.x-player.x,z=e.z-player.z,d=x*u+z*w;
  if(e.hp>0&&d>0&&d<range&&abs(x*w-z*u)<.52+d*.018){range=d;victim=e;}
 }
 // From the lookout the shot clears its own railing and the undergrowth.
 const aimY=victim?threatY(victim):eye;
 for(let d=county.perch&&!victim?.stair?range:.22;d<range;d+=.14)if((d>2&&ground(player.x+u*d,player.z+w*d)>mix(eye,aimY,d/range)+.3)||county.stops(player.x+u*d,player.z+w*d,mix(eye,aimY,d/range),.04,OVER)&&!(up&&d<9&&abs(Climb.surface(player.x+u*d,player.z+w*d)-county.up)<1.3||(up||victim?.over)&&Climb.clears(player.x+u*d,player.z+w*d,victim?mix(eye,threatY(victim),d/range):eye-.1*d))){range=d;victim=null;break;}
 return {range,victim,y:(victim?.over||victim?.down||victim?.sleep)?threatY(victim):county.walkY(player.x+u*range,player.z+w*range)+1};
}
// The axe: both hands swing it from alternating sides; the blade lands
// after BITE seconds and hits everybody close in front (chop).
const SWING=.54,BITE=.235,CHAIN=.55; // the next blow within CHAIN seconds continues the chain
// Right, left, then over the head with full force. From a jump: one heavy blow
// that lands with the feet and knocks down everybody around.
function swing(){
 if(player.air){
  if(player.swing?.leap)return;
  player.swing={t:0,T:.72,side:1,over:true,leap:true,hit:false};player.chain=0;player.cool=9;action=played;
  const u=sin(player.yaw),w=cos(player.yaw);player.vx=u*6;player.vz=w*6;player.heading=player.yaw;sound.play('swing',0,1);return;
 }
 const n=played<(player.chainEnd||0)?((player.chain||0)+1)%3:0,over=n===2,T=over?.7:SWING;
 player.swing={t:0,T,side:n===1?-1:1,over,hit:false};player.side=player.swing.side;player.chain=n;
 player.cool=over?.92:gun().rate;player.chainEnd=played+player.cool+CHAIN;action=played;sound.play('swing',0,over?1:.8);
}
function swinging(dt){
 const s=player.swing,bite=s.T*BITE/SWING;s.t+=dt;
 // In the air the axe waits above the head for the ground.
 if(s.leap&&!s.down){if(player.air)s.t=min(s.t,s.T*.34);else{s.down=true;s.t=max(s.t,s.T*.37);player.cool=.55;player.chainEnd=0;}}
 if(!s.hit&&s.t>=bite&&(!s.leap||s.down)){s.hit=true;chop(s);}
 if(s.t>=s.T)player.swing=null;
}
function chop(s={}){
 const G=gun(),W={...G,hurt:G.hurt+(s.leap?2:s.over?1:0)+(built('blade')?1:0),reach:s.leap?2.7:G.reach,most:s.leap?7:G.most},big=s.over,u=sin(player.yaw),w=cos(player.yaw),y=county.standY(player.x,player.z),hits=[];
 let n=0;
 if(typeof Swarm!=='undefined'&&Swarm.on)n=Swarm.chop(player.x,y+gunY(),player.z,u,w,W);
 else for(const e of enemies){
  const x=e.x-player.x,z=e.z-player.z,d=hypot(x,z);
  if(e.hp>0&&d<W.reach+(built('blade')?.35:0)&&(d<.5||(x*u+z*w)/d>(s.leap?-.35:.3))&&abs(feetY(e)-y)<1.7&&(county.up!=null||county.clearPath(e,player)))hits.push([d,e,x/(d||1),z/(d||1)]);
 }
 hits.sort((a,b)=>a[0]-b[0]);
 for(const [,e,x,z] of hits.slice(0,W.most)){
  const heavy=Horde.TYPES[e.kind]?.heavy||0,a=big?x:x*.7-w*player.side*.5,b=big?z:z*.7+u*player.side*.5;
  e.hp-=W.hurt;e.stagger=heavy?.2:.5;Materials.hit(e.m);n++;
  const dead=e.hp<=0;
  if(dead){kill(e);ragdoll(e,{x:a*4.6,y:big?1.2:1.9,z:b*4.6});if(typeof Limbs!=='undefined'&&random()<(built('blade')?1:big?.75:.45))Limbs.blow(e,a,b,3.4,built('blade')?2:1,.6);}
  else{
   wake(e);county.move(e,x*(big?.8:.4),z*(big?.8:.4));
   if(big&&!heavy)InfectedActs.fall(e);else if(typeof Hurt!=='undefined')Hurt.hit(e,player.side>0?'armB':'armA',a,b,1.25);
  }
  Gore.shot({x:e.x,y:feetY(e)+1.2,z:e.z,dx:a,dz:b,kill:dead,indoor:!!county.roomAt(e.x,e.z)});
 }
 if(s.leap){v.spray(player.x+u*.7,player.z+w*.7,u*1.5,w*1.5,18);shake(u,w,.22);pad.rumble(.8,150);if(county.up==null&&!county.roomAt(player.x,player.z))v.snow.press?.(player.x+u*.8,player.z+w*.8,.4);}
 if(n){sound.play('chop');pad.rumble(big?.95:.6,big?150:90);shake(u,w,big?.32:.16);slowmo=max(slowmo,big?.075:.035);return;}
 // A wall, tree or car in the way: chips or sparks.
 for(let d=.4;d<1.7;d+=.1)if(!county.valid(player.x+u*d,player.z+w*d,.04)&&county.up==null){strike(player.x+u*(d-.1),player.z+w*(d-.1),u,w,true);sound.play('hit',0,.5);pad.rumble(.4,60);break;}
}
// Height of the gun above the feet.
const gunY=()=>1.4-.33*(player.low||0);
// Endless ammunition: the fire rate is the only limit.
function fire(){
 if(driving||pinned()||player.reload>0)return;
 // A press just before the blow is over still counts: the chain flows on.
 if(player.cool>0){if(gun().melee&&player.cool<.2&&!player.air)player.queue=played+.22;return;}
 player.queue=0;
 if(rolling()<.86&&rolling()!=null){player.after='fire';return;} // as soon as he is up again
 if(gun().melee){swing();return;}
 if(player.mag<=0){player.cool=.3;sound.play('empty',0,.6);reload();return;}
 const W=gun();player.shots++;player.mag--;player.cool=W.rate;action=played;pad.rumble(W.reach?.7:.28,W.reach?130:65);sound.play(hush()?'hush':W.sound);if(!hush()&&typeof Wild!=='undefined')Wild.scare(player.x,player.z,60);
 const u=sin(player.yaw),w=cos(player.yaw);
 const eye=county.standY(player.x,player.z)+gunY();
 if(typeof Swarm!=='undefined'&&Swarm.on)return tracer(new T.Vector3(player.x+u*.6,eye,player.z+w*.6),...[].concat(W.reach?Swarm.scatter(player.x,eye,player.z,u,w,W):Swarm.shot(player.x,eye,player.z,u,w,62)));
 if(W.reach)return scatter(W,u,w,eye);
 const {range,victim,y:targetY}=sight(u,w);
 if(victim){
  const heavy=Horde.TYPES[victim.kind]?.heavy||0;
  const part=typeof Hurt!=='undefined'?Hurt.zone(victim,u,w,(victim.x-player.x)*w-(victim.z-player.z)*u,player.low||0):null;
  sound.play('hit');victim.stagger=heavy?.07:.17;wake(victim);Materials.hit(victim.m);
  const dead=(victim.hp-=W.force||1)<=0;
  if(dead){kill(victim);ragdoll(victim,{x:u*3.4,y:1.3,z:w*3.4});if(part)Hurt.fell(victim,part,u,w,.8);pad.rumble(.4,70);}
  else if(part)Hurt.hit(victim,part,u,w,.8);
  // The rifle's heavier round now and then takes off what it hits, one part at a time.
  if(typeof Limbs!=='undefined'){if(dead){if(random()<.3)Limbs.blow(victim,u,w,3,1,part==='head'?.8:.25);}else if(!heavy&&random()<.09)Limbs.maim(victim,u,w,2.6);}
  Gore.shot({x:victim.x,y:part&&!victim.over&&!victim.down&&!victim.leap&&!victim.crawl?targetY-1.1+Hurt.y(part)*victim.m.scale.x:targetY+.25,z:victim.z,dx:u,dz:w,kill:dead,indoor:!!county.roomAt(victim.x,victim.z)});
 }
 else strike(player.x+u*(range-.12),player.z+w*(range-.12),u,w,range<(W.reach||52));
 const muzzle=clamp(range-.19,.06,1);
 const to=new T.Vector3(player.x+u*range,0,player.z+w*range);to.y=targetY;
 tracer(new T.Vector3(player.x+u*muzzle,county.standY(player.x,player.z)+gunY(),player.z+w*muzzle),to);
}
// A load of buckshot: everybody in the cone with a clear line to the muzzle,
// nearest first, thrown back; full force up close, little at the far end.
function scatter(W,u,w,eye){
 const from=new T.Vector3(player.x+u*.6,eye,player.z+w*.6),up=county.up!=null&&Climb.above()>.5,hits=[];
 const open=(a,b,range,ty,raised=false)=>{
  for(let d=county.perch?range:.3;d<range;d+=.2){
   const x=player.x+a*d,z=player.z+b*d;
   if(county.stops(x,z,mix(eye,ty,d/range),.04,OVER)&&!(up&&d<9&&abs(Climb.surface(x,z)-county.up)<1.3||(up||raised)&&Climb.clears(x,z,mix(eye,ty,d/range))))return d;
  }
  return range;
 };
 for(const e of enemies){
  const x=e.x-player.x,z=e.z-player.z,d=x*u+z*w;
  if(e.hp>0&&d>0&&d<W.reach&&abs(x*w-z*u)<.55+d*W.spread)hits.push([hypot(x,z),e,x,z]);
 }
 hits.sort((a,b)=>a[0]-b[0]);
 const ends=[];
 for(const [d,e,x,z] of hits){
  if(ends.length>=W.most)break;
  const a=x/(d||1),b=z/(d||1),ty=threatY(e);
  if(open(a,b,d,ty,!!e.over)<d)continue;
  ends.push(new T.Vector3(e.x,ty,e.z));
  const heavy=Horde.TYPES[e.kind]?.heavy||0,force=clamp(1.15-d/W.reach);
  wake(e);Materials.hit(e.m);e.stagger=heavy?.14:.32;e.hp-=d<4.5?5:d<9?3:d<13?2:1;
  const dead=e.hp<=0;
  if(dead){
   kill(e);ragdoll(e,{x:a*(3+5*force),y:1.4+1.6*force,z:b*(3+5*force)});
   // Up close the load tears off several limbs, further out one at most; point
   // blank it sometimes bursts the whole body.
   if(typeof Limbs!=='undefined'&&d<5.5&&random()<(d<2.6?.42:.24)&&Limbs.burst(e,a,b,4+3*force))shake(a,b,.12);
   else if(typeof Limbs!=='undefined')Limbs.blow(e,a,b,2.6+3.6*force,d<4.5?2+floor(random()*3):d<9?1+floor(random()*2):random()<.6?1:0,d<4.5?.6:.45);
  }else{
   county.move(e,a*force*(heavy?.25:.8),b*force*(heavy?.25:.8));if(typeof Hurt!=='undefined')Hurt.hit(e,random()<.6?'chest':Hurt.zone(e,a,b),a,b,.8+1.1*force);
   if(typeof Limbs!=='undefined'&&d<13&&random()<(heavy?.2:.5))Limbs.maim(e,a,b,2.4+2.6*force);
  }
  if(d<10&&built('dragon'))Blaze.burn(e,dead?3:5);
  if(ends.length<5)Gore.shot({x:e.x,y:ty+.1,z:e.z,dx:a,dz:b,kill:dead,indoor:!!county.roomAt(e.x,e.z)});
 }
 if(ends.length)sound.play('hit');
 for(const k of [-.13,-.045,.045,.13]){
  const a=u+w*k,b=w-u*k,d=open(a,b,W.reach*.8,eye-.7);
  ends.push(new T.Vector3(player.x+a*d,mix(eye,county.walkY(player.x+a*d,player.z+b*d)+.7,d/W.reach),player.z+b*d));
  strike(player.x+a*(d-.1),player.z+b*(d-.1),a,b,d<W.reach*.79);
 }
 if(built('dragon'))for(let i=0;i<34;i++){
  // A jet of burning magnesium ahead of the muzzle.
  const k=range(-.17,.17),s=range(5,17),x=from.x+u*.5,z=from.z+w*.5;
  Fx.emit(i%3?'flame':'ember',x,eye,z,(u+w*k)*s,range(-.6,1.3),(w-u*k)*s,range(.2,.42),0,range(.2,.5));
 }
 shake(-u,-w,.16);tracer(from,...ends);
}
// What a missed shot throws up: sparks off metal, splinters off trees, snow.
function strike(x,z,u,w,solid){
 const g=county.walkY(x,z),y=g+(solid?1:.06);
 let what='snow';
 if(solid){
  if(typeof Loot!=='undefined')for(const s of Parked.near(x,z,5))if(inside(s,x+u*.35,z+w*.35,.1))Loot.touch(s);
  if(nearCar(x,z)||nearCar(x+u*.4,z+w*.4))what='metal';
  else for(const o of county.bucket(x+u*.3,z+w*.3,false)?.solid||[])if(abs(x+u*.3-o.x)<o.w+.15&&abs(z+w*.3-o.z)<o.d+.15){what=o.ride||o.hulk?'metal':'wood';break;}
 }
 Fx.hit(x,y,z,u,w,what);
}
function tracer(from,...ends){
 if(!activeShot){
  // Glowing streaks: a white-hot bolt that races ahead of a fading orange
  // trail. A ring of 48, so the last few shots of a burst overlap.
  const g=new T.BufferGeometry(),n=48*6,uv=new Float32Array(n*2);
  for(let i=0;i<48;i++)uv.set([0,-1,1,-1,1,1,0,-1,1,1,0,1],i*12);
  g.setAttribute('position',new T.BufferAttribute(new Float32Array(n*3),3));g.setAttribute('uv',new T.BufferAttribute(uv,2));
  g.setAttribute('shot',new T.BufferAttribute(new Float32Array(n*2).fill(-99),2));
  activeShot=new T.Mesh(g,new T.ShaderMaterial({uniforms:{now:{value:0}},transparent:true,depthWrite:false,toneMapped:false,side:T.DoubleSide,blending:T.AdditiveBlending,
   vertexShader:'attribute vec2 shot;varying vec2 q,s;void main(){q=uv;s=shot;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:`uniform float now;varying vec2 q,s;void main(){
    float age=now-s.x,len=s.y,x=q.x*len,e=abs(q.y),head=min(len,2.+age*260.),d=head-x;if(age<0.||age>.17||d<0.)discard;
    float core=exp(-e*e*130.),halo=exp(-e*e*9.)*(1.-e),left=1.-age/.17;
    float bolt=exp(-d*.42)*step(head,len-.01)+exp(-d*.3)*exp(-age*34.),trail=left*left*(.3+.7*exp(-d*.12));
    vec3 c=vec3(1.,.86,.55)*core*(bolt*13.+trail*2.6)+vec3(1.,.38,.07)*halo*(bolt*2.1+trail*.55);
    gl_FragColor=vec4(c*smoothstep(0.,.5,x),1.);}`}));
  activeShot.frustumCulled=false;activeShot.renderOrder=4;activeShot.userData.next=0;v.scene.add(activeShot);
 }
 const quiet=hush();
 v.torch.position.copy(from);flash=quiet?.03:.067;
 const attr=activeShot.geometry.attributes.position,shot=activeShot.geometry.attributes.shot,big=ends.length>1;
 const n=min(12,ends.length);
 for(let i=0;i<n;i++){
  // Width across the line as the camera (1,1,1) sees it.
  const j=activeShot.userData.next,e=ends[i],dx=e.x-from.x,dy=e.y-from.y,dz=e.z-from.z;
  activeShot.userData.next=(j+1)%48;
  let a=dy-dz,b=dz-dx,c=dx-dy;const l=(big?.16:.26)/(Math.hypot(a,b,c)||1),len=Math.hypot(dx,dy,dz);a*=l;b*=l;c*=l;
  [[from,-1],[e,-1],[e,1],[from,-1],[e,1],[from,1]].forEach(([p,s],k)=>{attr.setXYZ(6*j+k,p.x+a*s,p.y+b*s,p.z+c*s);shot.setXY(6*j+k,clock,len);});
 }
 attr.needsUpdate=shot.needsUpdate=true;activeShot.visible=true;activeShot.userData.at=clock;
 // The streak lights the snow it passes and flares up where it strikes.
 const to=ends[n>>1],far=Math.hypot(to.x-from.x,to.z-from.z);
 if(far>4&&!quiet)Fx.flare(mix(from.x,to.x,min(.5,5/far)),from.y,mix(from.z,to.z,min(.5,5/far)),0xffa24a,big?16:11,.09,9);
 Fx.flare(to.x,to.y+.2,to.z,0xffb25c,big?12:8,.12,6);
 if(!quiet)Fx.muzzle(from.x+sin(player.yaw)*.4,from.y,from.z+cos(player.yaw)*.4,sin(player.yaw),cos(player.yaw),big);
}
// A zombie that notices the player alerts its close neighbours too (one hop, from the grid).
function wake(e){
 if(e.alert)return;
 e.alert=true;InfectedActs.hear(e,focus());
 Horde.neighbours(e,5,o=>{if(!o.alert)InfectedActs.hear(o,e);o.alert=true;});
}
// Walk towards the goal: the player (and into an open house through its door),
// the zombie's place in a marching horde, or nowhere. Separation from the grid
// keeps a body width between zombies so a crowd reads as a mass, not a single file.
// Stuck at a car, a barrier or a fence with the player beyond it: clamber over.
// Straight on in the direction (gx,gz) to the first free spot; walls, trees and
// anything taller than a van still stop them. e.over carries the climb.
// Probe the actual crossing once. Keep the two edges and a short height
// profile in the vault, so posing the body needs no more scene queries.
function vault(e,gx,gz){
 let obstacle=false,first=Infinity,last=-Infinity,far=0,low=0,body=null;
 const x0=e.x,z0=e.z;
 for(let i=1;i<=44;i++){
  const d=i*.1,x=x0+gx*d,z=z0+gz*d;
  if(!land(x,z))return false;
  let ride=nearCar(x,z,null,SQUEEZE),blocked=!!ride;
  for(let a=floor((x-.32)/20);a<=floor((x+.32)/20);a++)for(let b=floor((z-.32)/20);b<=floor((z+.32)/20);b++){
   for(const wall of county.bucket(a*20,b*20,false)?.solid||[]){
    const dx=abs(x-wall.x)-wall.w,dz=abs(z-wall.z)-wall.d;
    if(dx>=.32||dz>=.32)continue;
    if(wall.ride){
     if(!inside(wall.ride,x,z,SQUEEZE))continue;
     if(ride&&ride!==wall.ride)return false;
     ride=wall.ride;
    }else{
     if(!wall.low||wall.low>1.45)return false;
     low=max(low,wall.low);
     if(max(dx,dz)<=.035){first=min(first,d);last=d;}
    }
    blocked=true;
   }
  }
  if(ride){
   const S=spec(ride);
   if(ride===car&&driving||S.h>2.3||hypot(ride.vx||0,ride.vz||0)>1.5||body&&ride!==body)return false;
   body=ride;
   const u=sin(ride.yaw),w=cos(ride.yaw),a=x-ride.x,b=z-ride.z;
   if(abs(a*u+b*w)<S.hl&&abs(a*w-b*u)<S.hw){first=min(first,d);last=d;}
  }
  if(blocked)obstacle=true;
  else if(obstacle){far=d+.14;break;}
  else if(d>1)return false;
 }
 if(!far||first>last||first>1.3)return false;
 const endX=x0+gx*far,endZ=z0+gz*far;
 if(!county.valid(endX,endZ,.34)||nearCar(endX,endZ,null,SQUEEZE))return false;
 const startY=county.walkY(x0,z0),endY=county.walkY(endX,endZ);
 const profile=[],left=max(.06,first-.05),right=last+.05,width=right-left;
 const scale=e.m.scale.x;
 for(let j=0;j<=10;j++){
  const d=mix(left,right,.09+.082*j),x=x0+gx*d,z=z0+gz*d;
  let y=ground(x,z)+low;
  if(body){
   const h=Climb.surface(x,z),g=ground(body.x,body.z);
   // Thin trim and gaps in a scanned car should not make a hand drop.
   y=max(y,h>g+.4?h:g+spec(body).h*.66);
   if(y>g+2.35)return false;
  }
  profile.push(y);
 }
 const top=max(...profile);
 if(!Number.isFinite(top)||top-startY>2.35||top-endY>2.55)return false;
 const small=width<1.17,runner=e.kind==='runner',heavy=e.kind==='brute';
 const duration=(.5+far*.55)*(runner?.8:heavy?1.18:1)*(small?.91:1);
 const side=e.gait?.limp?Math.sign(e.gait.limp):e.id%2?1:-1;
 e.over={x:x0,z:z0,gx,gz,far,startY,endY,scale,left,right,width,profile,small,runner,heavy,side,
  yaw:e.yaw,turn:wrap(Math.atan2(gx,gz)-e.yaw),t:0,k:0,T:duration};
 if(e.alert&&!small&&Math.random()<(runner?.11:heavy?.18:.26)){
  e.over.retry=true;e.over.T+=.68;
 }
 if(body)Object.assign(e.over,{vehicle:body,bx:body.x,bz:body.z});
 e.walk=0;e.lift=0;e.pose=0;
 clamber(e,0);return true;
}
// Close encounters in the normal world. Timers use simulation time, so pauses
// and slow motion stop the hands, hit events and recovery together.
const InfectedActs=(()=>{
 let nextDent=-1,lastTime=-1;
 function hear(e,p){
  if(e.hp<=0||e.crawl||e.down||e.over||e.bash||e.sleep)return;
  e.listen={x:p.x,z:p.z,t:0,side:e.id%2?1:-1};
 }
 function fall(e){
  if(e.hp<=0||e.down||e.crawl||e.over||e.sleep)return;
  e.down={t:0,k:0,side:e.id%2?1:-1,T:range(2.15,3.05)+(e.kind==='brute'?.48:0)};
  e.walk=0;e.bash=null;e.listen=null;e.acc=0;e.pose=0;
  e.tripAfter=played+range(7,12);e.wayT=0;e.jam=0;
 }
 function stumble(e,d){
  if(e.crawl||e.down||e.bash||e.over||d>23||!e.alert||e.walk<=.001||
     e.stagger>0||played<(e.tripAfter||0)||e.cool>1)return;
  e.tripAfter=played+.18;
  let risk=0;
  const u=sin(e.yaw),v=cos(e.yaw);
  Horde.neighbours(e,.82,(other,dx,dz,d2)=>{
   if(other.over||dx*u+dz*v>-.03)return;
   if(other.crawl||other.down)risk=max(risk,.43);
   else if(d2<.46&&e.speed>other.speed*.94)risk=max(risk,e.kind==='runner'?.19:.075);
  });
  if(risk){
   if(random()<risk)fall(e);
   else e.tripAfter=played+1.1;
  }
 }
 // The body hesitates at the lip, loses a foothold, then pulls again.
 function climb(o,dt){
  o.t+=dt;
  if(o.t>=o.T-1e-8){o.slip=0;return 1;}
  const duration=o.T-(o.retry?.68:0),normal=o.t/duration;
  if(!o.retry||normal<=.329)return clamp(normal);
  const a=o.t-.329*duration;
  if(a>=.68){o.slip=0;return clamp((o.t-.68)/duration);}
  o.slip=smooth(0,.17,a)*(1-smooth(.26,.68,a));
  return .329-.101*o.slip;
 }
 function dent(e,b){
  if(played<lastTime)nextDent=-1;
  lastTime=played;
  if(played<nextDent)return;
  nextDent=played+.16;
  const heavy=e.kind==='brute',power=armorOf(car),z=b.zone;
  const amount=(heavy?.029:.013)*power;
  car.damage[z]=min(1,car.damage[z]+amount);
  const glass=z>=2&&b.glass;
  // Deform.crush crazes glass above 0.09. Record it for the regular save.
  crushAt(car,b.x,b.y,b.z,b.dx,b.dz,(glass?.125:heavy?.091:.048)*min(1,power));
  refreshWreck(true,car);
  const u=sin(car.yaw),w=cos(car.yaw);
  const x=car.x+w*b.x+u*b.z,y=ground(car.x,car.z)+b.y,z0=car.z-u*b.x+w*b.z;
  if(glass&&power>.7){
   Shards.burst(x,y,z0,-b.dx*w,b.dx*u,4,'glass');
   sound.play('glass',0,.32);
  }else sound.play('hurt',0,.29);
  shake(0,0,.048);pad.rumble?.(.12,55);action=played;
 }
 function windowHit(e,dt,d){
  if(!driving||!e.alert||e.over||e.down||e.stagger>0||e.crawl||d>7||abs(car.speed)>1.65){
   e.bash=null;return;
  }
  const S=spec(car),u=sin(car.yaw),w=cos(car.yaw),rx=e.x-car.x,rz=e.z-car.z;
  const x=rx*w-rz*u,z=rx*u+rz*w,ax=abs(x)-S.hw,az=abs(z)-S.hl;
  if(max(ax,az)>.64||max(ax,az)<-.35){e.bash=null;return;}
  const door=ax>=az,s=Math.sign(door?x:z)||1;
  const zone=door?(s>0?2:3):(s>0?0:1);
  const dx=door?-s:0,dz=door?0:-s;
  if(!e.bash||e.bash.zone!==zone||e.bash.id!==car.id){
   e.bash={id:car.id,t:0,T:range(1.05,1.56),zone,dx,dz,side:e.id%2?1:-1};
  }
  const b=e.bash;
  b.glass=door&&abs(z)<S.hl*.64&&S.h>1.1&&S.h<2.6;
  b.x=door?s*S.hw*(b.glass?.88:.98):clamp(x,-S.hw*.92,S.hw*.92);
  b.z=door?clamp(z,-S.hl*.94,S.hl*.94):s*S.hl*.98;
  b.y=clamp(S.h*(b.glass?.76:.51),.72,1.5*e.m.scale.x);
  b.gap=clamp((door?abs(x-b.x):abs(z-b.z))/e.m.scale.x,.22,.71);
  e.walk=0;
  const turn=wrap(car.yaw+Math.atan2(dx,dz)-e.yaw);
  e.yaw+=turn*min(1,dt*12);
  b.age=(b.age||0)+dt;b.t+=dt;
  if(b.t>=.455&&!b.hit){b.hit=true;if(abs(turn)<.58)dent(e,b);}
  if(b.t>=b.T){b.t=0;b.hit=false;b.side*=-1;}
 }
 function tick(e,dt,d){
  if(e.listen&&(e.listen.t+=dt)>1.16)e.listen=null;
  if(e.down){
   const f=e.down;
   f.k=clamp((f.t+=dt)/f.T);
   if(f.k>=1||e.crawl){e.down=null;e.walk=0;e.pose=0;}
  }
  windowHit(e,dt,d);
  if(!e.down&&!e.bash)stumble(e,d);
 }
 function at(b,w,x,y,z){
  const r=b.rotation;
  r.set(mix(r.x,x,w),mix(r.y,y,w),mix(r.z,z,w));
 }
 function recovery(e,r){
  const {k,side:s}=e.down,{hip,torso,head,arms,legs}=r;
  const w=smooth(0,.15,k)*(1-smooth(.79,1,k));
  const catchSelf=smooth(0,.102,k)*(1-smooth(.112,.214,k));
  const plant=smooth(.29,.54,k),kneel=smooth(.36,.58,k),rise=smooth(.7,.961,k);
  const h=.192+.091*plant+.283*kneel+.254*rise+.013*sin(34*k)*plant;
  const pitch=1.443-.41*plant-.311*kneel-.326*rise;
  hip.position.x=mix(hip.position.x,.083*s*sin(10*k),w);
  hip.position.y=mix(hip.position.y,h,w);
  hip.position.z=mix(hip.position.z,-.128+.13*kneel,w);
  at(hip,w,0,0,.08*s*(1-kneel));
  at(torso,w,pitch,.15*s*(plant-kneel),-.12*s*(1-plant));
  at(head,w,-.16-.58*plant+.5*rise,.28*s*(1-plant),.11*s);
  for(const a of arms){
   const front=a.s===s;
   const press=smooth(front?.315:.317,front?.54:.55,k);
   at(a.sleeve,w,-2.37+1.65*press+.48*rise-.13*catchSelf,0,a.s*(.29+.23*catchSelf));
   if(a.fore)at(a.fore,w,-.62+.19*press+.11*catchSelf,0,0);
  }
  for(const l of legs){
   const front=l.s===s,pull=front?smooth(.43,.696,k):smooth(.318,.58,k);
   const thigh=front?1.47-2.6*pull+.56*rise:1.48-1.32*pull-.46*rise;
   at(l.thigh,w,thigh,0,l.s*(.17+.28*pull-.34*rise));
   at(l.shin,w,front?.1+2.03*pull-1.36*rise:.06+1.28*pull-.38*rise,0,0);
   l.shin.rotation.x+=.49*sin(Math.PI*w)*(1-rise);
  }
 }
 function strike(e,r){
  const b=e.bash,t=b.t,u=smooth(0,.14,b.age);
  const hit=smooth(.286,.455,t)*(1-smooth(.485,.78,t));
  const wind=smooth(0,.265,t)*(1-smooth(.277,.444,t));
  const lean=.18-.14*wind+.22*hit;
  const {hip,torso,head,arms}=r;
  const drop=clamp((b.y/e.m.scale.x-1.34)*1.8,-.77,.41);
  at(torso,u,lean,b.side*(.29*wind-.23*hit),-.09*b.side*wind);
  at(head,u,-.74*lean,.14*b.side*hit,.085*b.side);
  hip.position.z+=u*(clamp(b.gap-.62,-.13,.05)*hit-.034*wind);
  for(const a of arms){
   const active=a.s===b.side;
   const bend=clamp(1.65-1.6*b.gap,.28,1.23);
   const aim=-1.52-lean-drop+.54*bend,contact=active?1-wind:1;
   let pitch=active?aim-.91*wind+.23*(1-hit):aim+.43,flex=active?-bend-.8*wind:-1.18;
   // At impact solve the two arm segments to the window in the character's
   // local vertical plane, accounting for the torso lean and shoulder swing.
   if(contact&&a.fore){
    const l=-a.fore.position.y,q=.35,up=r.upper.position.y;
    const dy=b.y/e.m.scale.x-hip.position.y-up*cos(lean)+-.095*(1-hit)+(active?0:.058)*hit;
    const dz=max(.1,b.gap-hip.position.z-up*sin(lean)-(active?.038:-.044)*hit-.13*(1-hit));
    const angle=-Math.acos(clamp((dy*dy+dz*dz-l*l-q*q)/(2*l*q),-.73,.996));
    pitch=mix(pitch,Math.atan2(-dz,-dy)-Math.atan2(q*sin(angle),l+q*cos(angle))-lean,contact);
    flex=mix(flex,angle,contact);
   }
   at(a.sleeve,u,pitch,0,a.s*(.1+.36*wind*active));
   if(a.fore)at(a.fore,u,flex,0,0);
  }
 }
 function pose(e){
  const r=e.m.userData.rig;
  if(!r||e.hp<=0||e.crawl||e.over)return;
  if(e.down){recovery(e,r);return;}
  if(e.bash){strike(e,r);return;}
  const {head,torso,arms}=r;
  if(e.listen){
   const n=e.listen,t=n.t,w=smooth(0,.108,t)*(1-smooth(.44,1.16,t));
   const a=wrap(Math.atan2(n.x-e.x,n.z-e.z)-e.yaw);
   head.rotation.y=mix(head.rotation.y,clamp(a,-1.13,1.13)-.55*torso.rotation.y,w);
   head.rotation.x-=.21*w;head.rotation.z+=.14*n.side*w;
  }
  if(e.cool<.68||!e.biteStyle||e.stagger>0)return;
  const a=e.biteStyle,t=1.4-e.cool,s=a.side;
  const grab=smooth(0,.105,t)*(1-smooth(.31,.66,t));
  const snap=smooth(.056,.178,t)*(1-smooth(.196,.41,t));
  const pull=smooth(.194,.339,t)*(1-smooth(.35,.67,t));
  const wide=a.kind===0,hook=a.kind===1;
  torso.rotation.y+=s*((hook?.38:.164)*grab-.32*pull);
  torso.rotation.x+=(wide?.16:.09)*snap-.17*pull;
  head.rotation.x+=(hook?.34:.24)*snap-.21*pull;
  head.rotation.z+=s*(wide?.17:.38)*grab;
  head.rotation.y-=s*(hook?.42:.21)*snap;
  for(const arm of arms){
   const front=arm.s===s;
   const w=grab*(front||wide?1:hook?.6:.36);
   at(arm.sleeve,w,-1.55-torso.rotation.x+.46*pull,0,arm.s*((wide?.47:.27)*(1-snap)-.07*snap));
   if(arm.fore)at(arm.fore,w,-.26-.84*pull,0,-arm.s*(.12+.31*snap));
  }
 }
 return {hear,fall,climb,tick,pose,prone:recovery};
})();

const VaultPose=(()=>{
 // Contact keyframes in the reference space of a 1.90 m wide bonnet.
 // Map onto the measured width, with separate take-off and landing margins.
 const trunk=[[0,-1.42,.89,.29,-.13],[.085,-1.35,.76,.67,-.22],[.17,-1.30,.805,.89,-.40],
 [.235,-1.25,.905,1.06,-.58],[.32,-1.08,1.19,1.26,-.81],
 [.406,-.72,1.35,1.24,-.69],[.51,-.26,1.39,1.14,-.65],
 [.605,.18,1.55,.76,-.28],[.68,.56,1.62,.52,-.09],
 [.75,.93,1.55,.43,-.07],[.82,1.22,1.24,.36,-.03],
 [.876,1.35,.86,.54,-.22],[.913,1.39,.62,.97,-.43],[1,1.52,.865,.43,-.32]];
 const lead=[[0,-1.27,.14],[.17,-1.27,.17],[.25,-1.23,.35],[.33,-1.04,.92],[.39,-.81,1.14],[.46,-.34,1.16],[.52,-.13,1.165],[.57,-.13,1.12],[.64,.27,1.25],[.72,1.05,1.21],[.79,1.38,.88],[.876,1.56,.14],[.913,1.56,.18],[1,1.56,.16]];
 const trail=[[0,-1.58,.166],[.22,-1.58,.176],[.32,-1.53,.54],[.41,-1.27,.96],[.48,-.89,1.17],[.56,-.27,1.18],[.64,.4,1.17],[.71,.48,1.15],[.78,.73,1.16],[.837,1.12,.96],[.92,1.19,.25],[.965,1.32,.18],[1,1.32,.17]];
 const reach=[[0,-.8,1.12],[.083,-.59,1.17],[.145,-.57,.984],[.272,-.57,1.001],[.335,-.29,1.11],[.392,-.015,1.027],[.42,.02,1.031],[.48,.29,1.021],[.555,.33,1.01],[.645,.78,1.49],[.73,1.46,1.67],[.823,1.91,1.70],[.916,2.01,.92],[1,2.18,1.19]];
 const push=[[0,-.97,.91],[.12,-.64,1.11],[.204,-.49,.946],[.30,-.49,.96],[.362,-.425,.968],[.427,-.05,1.05],[.522,.47,.97],[.59,.52,.97],[.67,.66,1.36],[.755,.88,1.66],[.82,1.54,1.18],[.913,1.85,.56],[1,1.95,.79]];
 // Monotone cubic interpolation through the holds, with no foot overshoot.
 function tangent(keys,i,j){
  if(i<=0||i>=keys.length-1)return 0;
  const l=keys[i-1],m=keys[i],r=keys[i+1],u=(m[j]-l[j])/(m[0]-l[0]),w=(r[j]-m[j])/(r[0]-m[0]);
  return u*w<=0?0:2*u*w/(u+w);
 }
 function sample(keys,k,j){
  let i=0;while(i<keys.length-2&&k>keys[i+1][0])i++;
  const a=keys[i],b=keys[i+1],h=b[0]-a[0],x=clamp((k-a[0])/h);
  return mix(a[j],b[j],x*x*(3-2*x))+h*x*(1-x)*((1-x)*tangent(keys,i,j)-x*tangent(keys,i+1,j));
 }
 function distance(o,z){
  if(z<-.95)return o.left*(z+1.42)/.47;
  if(z>.95)return o.right+(o.far-o.right)*(z-.95)/.57;
  return o.left+o.width*(z+.95)/1.9;
 }
 function surface(o,z){
  const u=clamp((z+.779)/1.558)*10,i=min(9,floor(u));
  return mix(o.profile[i],o.profile[i+1],u-i);
 }
 function advance(e,o,k){
  const s=o.scale,z=sample(trunk,k,1),y=sample(trunk,k,2);
  // A narrow rail has no room for a crawling step. Keep the weight
  // moving forward over it instead of pausing on top of it.
  const d=o.small?mix(distance(o,z),o.far*smooth(.16,.88,k),.76):distance(o,z);
  const a=smooth(.12,.40,k),b=smooth(.73,.88,k),w=a*(1-b);
  const H=surface(o,z),rise=(H-o.startY)/s-.96;
  // A tall roof takes a jump to catch the lip. For a low barrier the
  // hips stay clear of the rail while the legs swing across together.
  const catchUp=max(0,rise-.19)*smooth(.085,.245,k)*(1-a);
  const style=(o.small?.12:0)+(o.runner?.055:0)-(o.heavy?.06:0);
  // Bend back on approach if the previous step ended tight to the car.
  o.setback=max(0,(o.small?.57:.48)*s-o.left)*smooth(0,.15,k)*(1-smooth(.2,.41,k));
  o.k=k;o.refZ=z;o.d=d-o.setback;o.weight=smooth(0,.122,k)*(1-smooth(.92,1,k));
  o.y=mix(mix(o.startY,o.endY,b),H-.96*s,w)+(y+catchUp+style*w)*s;
  o.pitch=sample(trunk,k,3)+(o.heavy?.09:o.runner?-.07:0)*w-.4*clamp(rise,-.2,1)*smooth(.05,.16,k)*(1-a);
  e.x=o.x+o.gx*d;e.z=o.z+o.gz*d;e.yaw=o.yaw+o.turn*smooth(0,.12,k);
  e.lift=max(0,o.y-.9*s-mix(o.startY,o.endY,d/o.far));
 }
 const prev=new T.Quaternion(),joint=new T.Quaternion(),axis=new T.Vector3(),rot=new T.Euler();
 function set(b,w,x,y,z,order='XYZ',extra=null){
  prev.copy(b.quaternion);
  b.quaternion.setFromEuler(rot.set(x,y,z,order));
  if(extra)b.quaternion.premultiply(extra);
  if(w<1)b.quaternion.slerp(prev,1-w);
 }
 function chain(a,b,l,r,dz,dy,sign,angle,roll,twist,w){
  // Keep a small bend at full extension. Very close targets (notably
  // the trailing boot on a high drop) must not reverse the knee.
  const length=hypot(dy,dz),full=l+r;
  const soften=max(0,.054-abs(full-length));
  const d=clamp(min(length,full)-soften*soften/.216,sign===1?.26:.17,full-.002);
  const flex=sign*Math.acos(clamp((d*d-l*l-r*r)/(2*l*r),-1,1));
  const pitch=Math.atan2(-dz,-dy)-Math.atan2(r*sin(flex),l+r*cos(flex));
  if(twist)joint.setFromAxisAngle(axis.set(0,dy*cos(angle)+dz*sin(angle),dz*cos(angle)-dy*sin(angle)).normalize(),twist);
  set(a,w,sign===1?clamp(pitch,-2.36,.62):pitch-angle,0,roll,'XZY',twist?joint:null);
  set(b,w,flex,0,0);
 }
 function apply(e){
  const m=e.m,o=e.over,rig=m.userData.rig;
  if(!rig){m.position.y+=e.lift;return;}
  const {hip,torso,head,arms,legs,upper}=rig;
  const {k,scale:s,weight:w,pitch:p}=o;
  m.position.y=mix(m.position.y,o.y-.9*s,w);
  m.rotation.x*=1-w;
  hip.position.x*=1-w;hip.position.y=mix(hip.position.y,.9,w);hip.position.z=mix(hip.position.z,-o.setback/s,w);
  set(hip,w,0,0,0);
  set(torso,w,p,0,0);
  set(head,w,sample(trunk,k,4),.07*sin(9*k)*o.side,-.14*o.side,'YXZ');
  if(o.slip){
   head.rotation.x+=.26*o.slip;head.rotation.z+=.14*o.side*o.slip;
   hip.rotation.z-=.09*o.side*o.slip;
  }
  const end=mix(o.startY,o.endY,smooth(.74,.87,k));
  for(const leg of legs){
   const front=leg.s===o.side,keys=front?lead:trail;
   const u=sample(keys,k,1),tuck=front?smooth(.22,.33,k)*(1-smooth(.73,.84,k)):smooth(.31,.43,k)*(1-smooth(.735,.88,k));
   const groundY=mix(o.startY,o.endY,smooth(.55,.78,k));
   const y=groundY+s*sample(keys,k,2)+tuck*(surface(o,u)-groundY-.96*s);
   const roll=leg.s*(.03+(front?.52:.16)*smooth(.17,.34,k)*(1-smooth(.36,.66,k))+(o.small?.18:0)*tuck);
   const along=(distance(o,u)-o.d)/s+(o.small?(front?.21:-.16)*tuck:0);
   chain(leg.thigh,leg.shin,-leg.shin.position.y,.37,along,min(-.16,(y-o.y)/s),1,0,roll,0,w);
  }
  for(const arm of arms){
   const first=arm.s!==o.side,keys=first?reach:push;
   const u=sample(keys,k,1),v=sample(keys,k,2),contact=smooth(.025,.137,k)*(1-smooth(.54,.79,k));
   const handY=mix(end+s*v,surface(o,u)+s*(v-.96),contact);
   // Outside the hold, keep the free arm clear of the shoulder even
   // when the landing margin is very short or the obstacle unusually thin.
   const dy=(handY-o.y)/s-upper.position.y*cos(p);
   const free=smooth(.55,.78,k),along=mix((distance(o,u)-o.d)/s,u-o.refZ,free);
   const forward=along-upper.position.y*sin(p);
   const dz=max(forward,.18-.8*abs(dy));
   const twist=arm.s*(.18+1.12*smooth(.01,.14,k)*(1-smooth(.19,.36,k))+.18*smooth(.29,.38,k)*(1-smooth(.5,.71,k)));
   chain(arm.sleeve,arm.fore,-arm.fore.position.y,.384,dz,dy,-1,p,0,twist,w);
  }
 }
 return {advance,apply};
})();
function clamber(e,dt){
 const o=e.over,k=InfectedActs.climb(o,dt);
 VaultPose.advance(e,o,k);
 if(k>=1){
  e.x=o.x+o.gx*o.far;e.z=o.z+o.gz*o.far;
  e.over=null;e.lift=0;e.stuck=0;e.wayT=0;e.jam=0;e.best=undefined;e.pose=0;
 }
}
// Nobody in sight: it wanders about without aim, stops, looks around and
// shuffles on, never far from where it started and never through a wall.
function roam(e,dt){
 if(e.roam){
  if((e.roam.t-=dt)>0&&hypot(e.roam.x-e.x,e.roam.z-e.z)>.5)return e.roam;
  e.roam=null;e.rest=random()<.3?0:range(.5,4.5);
 }
 e.rest??=range(0,3);e.home??={x:e.x,z:e.z};
 if((e.rest-=dt)>0){
  e.walk=0;if(e.look==null||random()<dt*.5)e.look=e.yaw+range(-1.3,1.3);
  e.yaw+=wrap(e.look-e.yaw)*min(1,dt*1.4);return null;
 }
 e.look=null;const room=county.roomAt(e.x,e.z)||null;
 for(let k=0;k<4;k++){
  // Mostly onwards, now and then back; home pulls once it has strayed.
  const far=hypot(e.x-e.home.x,e.z-e.home.z)>18,a=far?Math.atan2(e.home.x-e.x,e.home.z-e.z)+range(-.8,.8):e.yaw+range(-1.9,1.9),r=range(2.5,room?6:12),t={x:e.x+sin(a)*r,z:e.z+cos(a)*r,t:r/(e.speed*.58)+2};
  if(county.valid(t.x,t.z)&&land(t.x,t.z)&&(county.roomAt(t.x,t.z)||null)===room&&county.clearPath(e,t))return e.roam=t;
 }
 e.walk=0;e.rest=range(.4,1.5);e.yaw+=range(-.6,.6);return null;
}
// Upstairs with the player in sight below: some simply go over the rail.
function leapRail(e,p){
 const y=county.walkY(e.x,e.z);if(y-county.walkY(p.x,p.z)<2.5||hypot(p.x-e.x,p.z-e.z)>13||e.crawl)return false;
 const a=Math.atan2(p.x-e.x,p.z-e.z),u=sin(a),w=cos(a);let rail=false;
 for(let s=.3;s<1.9;s+=.15){
  const x=e.x+u*s,z=e.z+w*s,o=(county.bucket(x,z,false)?.solid||[]).find(q=>abs(x-q.x)<q.w+.1&&abs(z-q.z)<q.d+.1);
  if(o){if(!o.rail)return false;rail=true;continue;}
  if(rail&&y-county.walkY(x,z)>2.5&&county.valid(x,z,.33)){e.fall={x0:e.x,z0:e.z,y0:y,x:x+u*.2,z:z+w*.2,y:county.walkY(x,z),t:0};if(!county.valid(e.fall.x,e.fall.z,.33)){e.fall.x=x;e.fall.z=z;}e.yaw=a;return true;}
 }
 return false;
}
function plunge(e,dt){
 const f=e.fall,T=.42;f.t+=dt;const k=min(1,f.t/T),q=max(0,(f.t-T)/.62);
 e.x=mix(f.x0,f.x,min(1,k*.6+min(1,q)*.4));e.z=mix(f.z0,f.z,min(1,k*.6+min(1,q)*.4));e.walk=0;
 const y=q>0?mix(f.y0+.75,f.y,min(1,q*q)):f.y0+.75*sin(k*Math.PI/2);e.lift=y-county.walkY(e.x,e.z);
 if(q<1)return;
 e.x=f.x;e.z=f.z;e.fall=null;e.lift=0;e.open=false;sound.play('floor',0,.9);Gore.stain(e.x,e.z,0,1,.8,.4,1,.3);
 InfectedActs.fall?.(e);
}
function stride(e,dt,p,d){
 if(e.over){clamber(e,dt);return;}
 if(e.fall){plunge(e,dt);return;}
 let goal=null;
 if(e.alert){
  e.roam=e.home=null;
  if(d<=1.06){e.walk=0;return;}
  goal=p;
  const house=county.openHouse,n=e.noise;
  if(n&&d>3.6){
   const l=hypot(n.x-e.x,n.z-e.z);
   if(l<n.near+(e.id%5)*.35){e.walk=0;e.yaw+=wrap(Math.atan2(n.x-e.x,n.z-e.z)-e.yaw)*min(1,dt*6);return;}
   goal=n;
  }else if(house?.hall){
   // Into a hall through the nearest gate, then straight on.
   if(county.roomAt(e.x,e.z)!==house){
    let best=1e9;
    for(const [u,w,nx,nz] of house.doors){
     const gx=house.x+u,gz=house.z+w,out=(e.x-gx)*nx+(e.z-gz)*nz,side=abs((e.x-gx)*nz-(e.z-gz)*nx),len=hypot(e.x-gx,e.z-gz)+.6*hypot(p.x-gx,p.z-gz);
     if(len<best){best=len;const k=side>1.6||out<0?2.6:-2.5;goal={x:gx+nx*k,z:gz+nz*k};}
    }
   }else if(house.paths&&goal===p&&d>1.8){
    // Straight at the player where nothing is between, else down the field of
    // distances: up the escalators, round the shelves.
    if((e.look2=(e.look2||0)-dt)<=0){e.look2=.25+.1*random();e.open=abs(county.walkY(e.x,e.z)-county.walkY(p.x,p.z))<1&&d<14&&county.clearPath(e,p);}
    if(!e.open){house.paths.aim(p.x,p.z);const n=house.paths.next(e.x,e.z,e.step??={});if(n){goal=n;if(e.id%4===0&&leapRail(e,p))return;}}
   }
  }else if(house&&!county.roomAt(e.x,e.z)){
   const local=(e.z-house.z)*house.sign;
   if(local<4.2&&abs(e.x-house.x)>4.95||local< -4){
    goal={x:house.x+Math.sign(e.x-house.x||1)*5.85,z:house.z+house.sign*6.28};
   }else if(abs(e.x-house.x)>.46&&local>4.12)goal={x:house.x,z:house.z+house.sign*6.24};
   else goal={x:house.x,z:house.z+house.sign*3.51};
  }
 }else if(e.horde&&e.slot)goal=Horde.slot(e);
 else if(!(goal=roam(e,dt)))return;
 if(!goal){e.walk=0;return;}
 let gx=goal.x-e.x,gz=goal.z-e.z;
 const gl=hypot(gx,gz);
 if(gl<.35&&!e.alert){e.walk=0;return;}
 gx/=gl||1;gz/=gl||1;
 // A way round what stopped it (see below), kept for a moment.
 if(e.wayT>0){e.wayT-=dt;const c=cos(e.way),s=sin(e.way),a=gx*c+gz*s;gz=gz*c-gx*s;gx=a;}
 const push=Horde.separate(e);
 gx+=push.x*1.4;gz+=push.z*1.4;
 e.yaw+=wrap(Math.atan2(gx,gz)-e.yaw)*min(1,dt*10);
 // Stragglers hurry to their place in the horde.
 const hurry=e.alert?1:e.horde?gl>4?1.35:1:.58;
 // A limp and a lurch show in the pace and the line as well.
 const g=e.gait,x=e.x,z=e.z,step=e.speed*hurry*(e.lame>played?.55:1)*uphill(grade(e.x,e.z,sin(e.yaw),cos(e.yaw)))*dt*(g?1+g.surge*sin(e.phase*(g.limp?1:2)):1);
 if(g?.weave&&gl>2.5)e.yaw+=g.weave*sin(clock*1.3+g.o)*dt;
 county.move(e,step*sin(e.yaw),step*cos(e.yaw));
 if(nearCar(e.x,e.z,driving?car:null,SQUEEZE)){e.x=x;e.z=z;}
 // Blocked (a house, a fence): step sideways. Each zombie keeps its own side
 // and swaps it only after being stuck a while (a corner), so a crowd splits
 // around a house instead of piling up against its back wall.
 if(hypot(e.x-x,e.z-z)<step*.22){
  if(goal===e.roam)e.roam=null; // something in the way: somewhere else then
  if(!e.crawl&&e.alert&&goal===p&&d<21&&d>1.8&&(!driving||d>5)&&played>=(e.probeAt||0)){
   e.probeAt=played+.7;
   const a=Math.atan2(p.x-e.x,p.z-e.z);
   if(abs(wrap(a-e.yaw))<.64&&(e.kind==='runner'||e.id%3!==0)&&vault(e,sin(a),cos(a)))return;
  }
  e.side??=random()<.5?1:-1;
  county.move(e,e.side*step*cos(e.yaw),-e.side*step*sin(e.yaw));
  // Look for the nearest open direction, its own side first: this is how they
  // find the gaps between cars.
  if(!(e.wayT>0)&&e.alert)look:for(const a of [.5,1,1.5,2])for(const s of [e.side,-e.side]){
   const u=Math.atan2(goal.x-e.x,goal.z-e.z)+a*s,open=d=>county.valid(e.x+sin(u)*d,e.z+cos(u)*d)&&Cliffs.open(e.x,e.z,sin(u)*d,cos(u)*d)&&!nearCar(e.x+sin(u)*d,e.z+cos(u)*d,null,SQUEEZE);
   if(!open(.3)||!open(.65)||!open(1))continue;
   e.way=a*s;e.wayT=.3+.35*a;e.side=s;break look;
  }
  if(hypot(e.x-x,e.z-z)<step*.22&&(e.stuck=(e.stuck||0)+dt)>1.2){e.side=-e.side;e.stuck=0;}
 }else if(e.stuck)e.stuck=max(0,e.stuck-dt);
 // No nearer for a good second: over the top, straight or a little to one side.
 if(e.alert&&(goal===p&&d<30||goal===e.noise)){
  const l=hypot(goal.x-e.x,goal.z-e.z);
  if(l<(e.best??1e9)-.3||l>e.best+3){e.best=l;e.jam=0;}
  else if((e.jam=(e.jam||0)+dt)>1.2+(e.id%7)*.13){
   e.jam-=.35;
   if(!e.crawl)for(const a of [0,.5,-.5,.95,-.95]){const u=Math.atan2(goal.x-e.x,goal.z-e.z)+a;if(vault(e,sin(u),cos(u))){e.jam=0;return;}}
  }
 }
 if(e.crawl&&(e.smear=(e.smear||0)+hypot(e.x-x,e.z-z))>.4){e.smear=0;Gore.stain(e.x-.5*sin(e.yaw),e.z-.5*cos(e.yaw),sin(e.yaw),cos(e.yaw),.62,range(.16,.26),1,.1);}
 e.walk=hypot(e.x-x,e.z-z);
 if(g&&!e.crawl){g.progress=((g.progress??e.phase/TAU)+e.walk/g.stride)%1;}
 e.phase+=e.walk*5.8*(g?g.rate:1);
 if(e.phase>TAU){e.phase-=TAU;if(d<(v.low&&!e.alert?22:40)&&!e.crawl&&!county.roomAt(e.x,e.z))v.snow.stamp(e.x,e.z,e.yaw);}
}
// Per tick: spawning, senses and movement staggered by distance (near every
// tick, mid at 30 Hz, far at 12 Hz), contact with the vehicle and bites every tick.
function hostiles(dt){
 if(typeof Swarm!=='undefined'&&Swarm.on)return Swarm.step(dt);
 const p=focus();if(inTale()&&Story.cut)return;
 spawnTimer-=dt;
 if(spawnTimer<=0){
  lurkers(p);if(typeof Lurk!=='undefined')Lurk.scan(p);discover(p);newDay();
  let alive=0;
  for(const e of enemies)if(e.hp>0&&!e.horde&&!e.sleep)alive++;
  // Refill quickly while far below the crowd size, then trickle.
  const short=crowd(p)-alive;
  spawnTimer=(driving?.6:1.2)*(short>10?.5:1);
  if(short>0&&!Horde.busy())spawnHidden(p);
 }
 Horde.update(dt,p);
 if((gridTimer-=dt)<=0){gridTimer=1/30;Horde.build(enemies);}
 // Fog and storm muffle steps and hide the torch.
 const veil=climate()?1-.4*max(Climate.now.fog,Climate.now.gale):1;
 const heard=veil*(!driving&&inTale()&&Story.wet(p.x,p.z)>.08&&!player.crouch?1.25:1)*(driving?21:player.crouch&&player.low>.5?2.2:player.pace>4.4?15:player.pace>2.2?9:4.7);
 for(const e of enemies){
  if(e.hp<=0){
   e.dead+=dt;
   // Toppled bodies (no ragdoll) slide out on the snow.
   if(e.vx||e.vz){
    e.x+=e.vx*dt;e.z+=e.vz*dt;const k=max(0,1-4*dt);e.vx*=k;e.vz*=k;
    if(abs(e.vx)+abs(e.vz)<.05)e.vx=e.vz=0;
   }
   continue;
  }
  e.cool-=dt;e.stagger-=dt;e.think-=dt;
  if(e.leap){if(driving&&e.leap.k!=='pin'&&abs(car.speed)>3.2&&inside(car,e.x,e.z))runOver(e);continue;}
  const d=dist(e,p),K=Horde.TYPES[e.kind]||Horde.TYPES.shambler;
  // Collapsed, feeding, frozen ...: lurk.js has him until he is on his feet.
  if(e.sleep&&Lurk.tick(e,dt,d,heard)){if(driving&&abs(car.speed)>3.2&&abs(e.x-car.x)<7&&abs(e.z-car.z)<7&&inside(car,e.x,e.z))runOver(e);continue;}
  if(flash>0&&d<(hush()?6.5:29))wake(e);
  // A noise nearby (car alarm, screamer) draws it away from the player.
  // Noise draws it, but whoever sees the player hunts the player: checked with
  // every thought and kept for a few seconds after it lost sight.
  if(typeof Loot!=='undefined'){
   if(Loot.sounds.length&&e.think<=0&&d<(!driving&&player.crouch&&player.low>.5?6:22*veil)&&(d<6||sin(e.yaw)*(p.x-e.x)+cos(e.yaw)*(p.z-e.z)>-.25*d)&&county.clearPath(e,p))e.eye=played+4;
   const n=e.eye>played?null:Loot.noise(e,d);if(n&&n!==e.noise)InfectedActs.hear(e,n);if(n&&!e.alert&&!e.horde)e.alert=e.drawn=true;else if(!n&&e.drawn){e.drawn=false;if(d>heard*1.7&&!(e.eye>played))e.alert=false;}e.noise=n;}
  const hides=!driving&&player.crouch&&player.low>.5&&flash<=0;
  if(e.think<=0){
   e.think=d<20?.15:d<45?.4:.8;
   if(!e.alert&&(d<heard*K.hear||e.horde&&d<(hides?11:26)||!driving&&player.light&&d<(hides?5:11)*veil&&county.clearPath(e,p)))wake(e);
   // Out of sight and quiet for a few seconds: they lose the trail.
   else if(e.alert&&hides&&d>5&&(d>17||!county.clearPath(e,p))){if((e.lost=(e.lost||0)+e.think)>3){e.alert=false;e.lost=0;}}
   else e.lost=0;
  }
  InfectedActs.tick(e,dt,d);
  if(e.stagger>0||e.down||e.bash||e.listen?.t<.14)e.acc=0;
  else{
   e.acc+=dt;
   if(e.acc>=(d<24?0:d<45?1/30:1/12)){const s=typeof Stairs!=='undefined'&&Stairs.hunt(e,e.acc,p);if(!s)stride(e,e.acc,e.foot&&e.alert&&county.up!=null?e.foot:p,e.foot?9:d);if(county.up==null)e.foot=null;e.acc=0;}
  }
  if(driving){
   if(abs(e.x-car.x)<7&&abs(e.z-car.z)<7&&inside(car,e.x,e.z)){
    if(abs(car.speed)>3.2){runOver(e);continue;}
    const len=max(.01,d);county.move(e,(e.x-p.x)*dt*3/len,(e.z-p.z)*dt*3/len);
   }
  }else if(!e.down&&!e.over&&e.stagger<=0&&d<(county.up!=null&&!player.air?1.75:1.38)&&e.cool<0&&player.inv<=0&&(e.stair?Stairs.reaches(e):player.air?Climb.above()<.55&&county.clearPath(e,player):county.up!=null?Climb.above()<1.75:county.clearPath(e,player))){
   pad.rumble(.83,180);
   const last=e.biteStyle;
   e.biteStyle={kind:last?(last.kind+1)%3:e.id%3,side:last?-last.side:e.id%2?1:-1};
   sound.play('grunt');e.cool=1.4;player.inv=.65;player.hp=max(0,player.hp-K.bite*(built('vest')?.5:1)*(e.crawl?.5:e.torn?.length?.7:1));if(typeof Voices!=='undefined')Voices.say(e,'bite');player.calm=0;hit=.39;action=played;sound.play('hurt');
   if(!player.hp){dialog('dead');sound.play('loss');return;}
  }
  if(e.alert&&d<15)action=played;
  if(typeof Voices==='undefined'&&d<9&&random()<.09*dt)sound.play('growl',0,.38);
 }
 // Many bodies on the ground: clear them sooner.
 const many=enemies.length>40,span=many?4:7;
 enemies=enemies.filter(e=>{
  // Fresh snow closes over a corpse, then the mound settles into the ground.
  // Indoors there is none: bodies stay until nobody looks.
  // Far ones are recycled only while off screen.
  const inside=e.dead>0&&(e.inside??=!!county.roomAt(e.x,e.z)),rot=inside?(e.dead>9&&!inSight(e.x,e.z,1)?0:60):many?8:14;
  if(e.dead<rot&&(dist(p,e)<(e.horde||e.hall?100:67)||e.hp>0&&inSight(e.x,e.z,1))){
   if(e.dead>rot-span){
    const k=(e.dead-rot+span)/span;e.sink=.62*smooth(.22,.62,k);if(!inside){e.bury=k;if(k>.64)e.m.visible=false;}
    if(!inside)Materials.bury(e.m,k/.4);if(e.stumps)Limbs.fade(e,k);
    if(e.rag){e.rag.asleep=true;e.m.position.y=e.rag.p[1]-e.sink;}
   }
   return true;
  }
  v.scene.remove(e.m);Materials.release(e.m);return false;
 });
}
// Supply crates heal (+35) and count towards the crates found; collected ones
// stay marked in the save, so every crate is a one-off.
function collect(){
 if(driving)return;
 for(const g of county.gifts||[]){
  if(player.gifts.includes(g.id)||dist(player,g)>1.6||indoors()!==g.home)continue;
  player.gifts.push(g.id);topUp();player.reload=0;player.hp=100;
  say(g.text,4);sound.play('win',0,.7);pad.rumble?.(.5,200);save();
 }
 for(let d of county.items){
  if(!d.collected&&dist(player,d)<1.72&&abs(county.standY(player.x,player.z)-d.y)<1.9&&(!d.home||indoors()===d.home)&&(d.roof||county.clearPath(player,d))){
   d.collected=true;player.found++;
   const gain=min(HEAL,100-player.hp);player.hp=min(100,player.hp+HEAL);
   say((gain>=1?'+'+Math.round(gain)+' Gesundheit · ':'')+'Kiste '+player.found+' / '+county.items.length);sound.play('pickup');save();
  }
 }
}
function showSupplies(){
 let i=0;
 const extra=(county.gifts||[]).filter(g=>!player.gifts.includes(g.id));
 for(const d of [...extra,...county.items]){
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
  let box=items[i++];box.position.set(d.x,d.y,d.z);box.visible=true;box.scale.setScalar(d.text?1.45:1);
  box.userData.jewel.position.y=1+.1*sin(clock*2.7);box.userData.jewel.rotation.y=clock*2;
 }
 for(;i<items.length;i++)items[i].visible=false;
}
function tick(dt){
 played+=dt;stashTimer+=dt;notice-=dt;flash-=dt;hit-=dt;
 player.inv-=dt;player.cool-=dt;player.dash-=dt;player.rest-=dt;player.calm+=dt;killPop-=dt;
 if(player.reload>0&&(player.reload-=dt)<=0){player.reload=0;{const n=min(magSize()-player.mag,reserve());player.mag+=n;if(player.ammo)player.ammo[firearm()]-=n;}player.cool=max(player.cool,.08);pad.rumble?.(.18,45);}
 // Health comes back quickly after a few seconds without a bite.
 if(player.calm>REGEN.wait&&player.hp>0&&player.hp<100)player.hp=min(100,player.hp+REGEN.rate*dt);
 if(player.swing)swinging(dt);
 if(driving){action=played;player.crouch=false;player.low=0;player.swing=null;}

 if(inTale()&&Story.step(dt));
 else if(driving)drive(dt);
 else if(pinned())action=played;
 else{
  walk(dt);
  if(player.after&&!(rolling()<.86&&rolling()!=null)){const what=player.after;player.after=null;if(what==='fire')fire();else Climb.press();}
  const canFire=aim();if(canFire&&(player.queue>played||cursor.held||pad.down(7)||pressed.has('KeyF')||sticks.fire.id!=null))fire();collect();
 }
 hostiles(dt);
 Ragdoll.car(car.x,car.z,car.yaw,car.vx||0,car.vz||0,spec(car));Ragdoll.step(dt);Shards.step(dt);if(typeof Loot!=='undefined')Loot.step(dt);if(typeof Ammo!=='undefined')Ammo.step(dt);if(typeof Limbs!=='undefined')Limbs.step(dt);if(typeof Leaper!=='undefined')Leaper.step(dt);
 coast(dt);if(typeof Parked!=='undefined')Parked.step(dt);if(typeof Toss!=='undefined')Toss.step(dt);tumble(dt);if(typeof Lake!=='undefined')Lake.step(dt);
 if(target&&dist(focus(),target)<5){target=null;if(!inTale())say('Ziel erreicht');}
 if(stashTimer>4){stashTimer=0;save();}
}
function atlas(){
 Atlas.draw();
 $('removeTarget').hidden=!target;
 if(!pad.active)$('mapHint').textContent=target?'Klick auf das Ziel löscht es':'Klick setzt ein Ziel · Ziehen verschiebt · Mausrad zoomt';
}
const minutes=s=>{const m=floor(s/60);return m<1?'weniger als einer Minute':m===1?'einer Minute':m+' Minuten';};
function dialog(type,flat=false){
 // Pause, map and the end screen; the backpack is gone (older bindings still ask for 'bag').
 if(!['play','ready'].includes(mode)||!['pause','map','dead'].includes(type))return;
 delete $('again').dataset.confirm;if(typeof Wheel!=='undefined')Wheel.close();
 before=mode;mode=type;clear();padRow=repeatDirection=0;mapCursor=null;delete $('county').dataset.cursor;sound.pause(mode!=='dead');save();
 $('hud').hidden=true;$('loader').hidden=true;
 if(type==='map'&&!flat&&typeof Holo!=='undefined'&&Holo.on){Holo.show();return;}
 $('overlay').hidden=false;
 $('outcome').textContent={pause:'PAUSE',map:'KARTE',dead:'ÜBERRANNT'}[mode];$('outcome').classList?.toggle('long',mode==='dead');
 $('pauseInfo').hidden=mode==='map';$('atlas').hidden=mode!=='map';
 if($('inventory'))$('inventory').hidden=true;
 document.querySelector('#overlay section').classList.toggle('mapPanel',mode==='map');
 $('resume').hidden=mode==='dead';$('again').hidden=!['pause','dead'].includes(mode);$('again').textContent='NEU STARTEN';
 $('objective').textContent=mode==='dead'?'Nach '+minutes(played)+'.':
  typeof Swarm!=='undefined'&&Swarm.on?'Halte das Dach, solange du kannst. Rote Fässer explodieren.':'Fahr, erkunde, halte Horden stand. Goldene Kisten heilen.';
 $('stats').textContent=typeof Swarm!=='undefined'&&Swarm.on?player.kills+' ERLEDIGT · '+Swarm.count+' AUF EINMAL':player.kills+' ERLEDIGT · '+(player.hordes|0)+' HORDEN · '+player.found+'/'+county.items.length+' KISTEN';
 if(inTale()){const q=Story.texts();$('objective').textContent=q.objective;$('stats').textContent=q.stats;$('again').textContent=q.again;}
 if($('pauseNotes'))$('pauseNotes').hidden=!inTale()||mode!=='pause'||!Story.notes.length;
 controlHints();
 if(mode==='map'){Atlas.open();atlas();}
 if($('pauseBag'))$('pauseBag').hidden=mode==='dead'||typeof Swarm!=='undefined'&&Swarm.on;
 if(!pad.active)$(mode==='dead'?'again':'resume').focus?.({preventScroll:true});
}
// Start screen: the game itself or the horde mode (?start=spiel|horde skips it).
let hordeSize=1500,taleFrom=null,tale2=1; // taleFrom 0: the story from its beginning
function showMenu(){
 mode='menu';padRow=0;$('hud').hidden=true;sound.pause(true);Title.show(played>5);
}
function choose(what){
 Title.hide();$('hud').hidden=false;mode='ready';sound.pause(false);sound.unlock();
 if(what!=='horde'&&what!=='story'){last=performance.now();redraw(.01,true);return;}
 // Let the browser paint the notice before the arena is built.
 mode='loading';
 const step=typeof Title!=='undefined'?Title.load:async()=>{};
 step().then(()=>{if(what==='story')Story.start(taleFrom,tale2);else Swarm.start(hordeSize);$('loader').hidden=true;last=performance.now();});
}
function resume(){
 if(mode==='menu'||mode==='dead'||mode==='loading'||mode==='play'||mode==='ready')return;
 mode=before;clear();sound.pause(false);if(typeof Holo!=='undefined')Holo.close();$('overlay').hidden=true;$('hud').hidden=false;
 last=performance.now();save();redraw(.01,true);
}
function changeZoom(){
 // Steps: widest (start) → normal → close → widest.
 v.zoom=v.zoom>1.17?1:v.zoom>.86?ZOOM_NEAR:ZOOM_FAR;
}
function bind(){
 window.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey||e.repeat)return;
  pad.deactivate();
  const code=e.code;
  if(typeof Controls!=='undefined'&&Controls.key(e))return;
  if(inTale()&&!(typeof Settings!=='undefined'&&Settings.open)&&Story.key(e))return;
  if(typeof Settings!=='undefined'&&Settings.key(e))return;
  if(typeof Loot!=='undefined'){if(Trove.key(e)||Loot.key(e))return;if(code==='KeyI'&&(mode==='play'||mode==='ready')){Loot.show();return;}}
  if(typeof Title!=='undefined'&&Title.key(e))return;
  if(code==='KeyT'){toggleLight();return;}
  if(code==='Escape'&&typeof Wheel!=='undefined'&&Wheel.open){Wheel.close();return;}
  if(['Escape','KeyP','KeyM'].includes(code)){
   if(mode==='ready'||mode==='play')dialog(code==='KeyM'?'map':'pause');
   else resume();
   return;
  }
  if(code==='KeyV'&&(mode==='play'||mode==='ready')){changeZoom();return;}
  // Pinned by a leaper: the arrows aim the kick, every other key pushes.
  if(pinned()&&mode==='play'&&!/^(Key[WASD]|Arrow|Shift|F\d)/.test(code)){e.preventDefault();Leaper.mash();return;}
  if(code==='KeyC'&&(mode==='play'||mode==='ready')){if(begin())crouch();return;}
  if(code==='KeyR'&&(mode==='play'||mode==='ready')){if(begin())reload();return;}
  if(typeof Wheel!=='undefined'){
   if(code==='KeyX'&&(mode==='play'||mode==='ready')){Wheel.press();return;}
   if(Wheel.open&&['Digit1','Digit2','Digit3','Digit4','Digit5'].includes(code))Wheel.close();
  }
   if(typeof Toss!=='undefined'){
   if(code==='KeyG'){if(mode==='play'||mode==='ready')Toss.press();return;}
   {const kind={Digit3:'frag',Digit4:'molotov'}[code];if(kind){if((mode==='play'||mode==='ready')&&begin())Toss.pick(kind);return;}}
  }
  const slot={Digit1:'rifle',Digit2:'shotgun',Digit5:'axe',KeyX:undefined};
  if(code in slot&&(mode==='play'||mode==='ready')){if(begin())swap(slot[code]);return;}
 // N skips an hour ahead, Shift+N one back.
 if(code==='KeyN'&&daycycle()&&(mode==='play'||mode==='ready')){Daycycle.set((Daycycle.time+(e.shiftKey?23:1))%24);say(clockText());climate()?.update(Daycycle.days*24+Daycycle.time,0);if(climate())Climate.rush=4;return;}
 // B turns to the next weather.
 if(code==='KeyB'&&climate()&&(mode==='play'||mode==='ready')){Climate.next(Daycycle.days*24+Daycycle.time);sky=Climate.held;say('Wetter: '+Climate.STATES[sky].label);return;}
  if(!['KeyW','KeyS','KeyA','KeyD','ArrowLeft','ArrowUp','ArrowDown','ArrowRight','KeyF','Space','ShiftLeft','KeyE','KeyQ'].includes(code)||!begin())return;
  e.preventDefault();pressed.add(code);
  if(code==='KeyE')enter();
  if(code==='Space'&&!e.repeat){if(!driving)Climb.press();}
  if(code==='KeyQ')dodge();
 });
 window.addEventListener('keyup',e=>{pressed.delete(e.code);if(e.code==='KeyX'&&typeof Wheel!=='undefined')Wheel.lift();if(e.code==='KeyG'&&typeof Toss!=='undefined')Toss.lift();});
 const field=$('field');

 window.addEventListener('pointerdown',e=>{
  pad.deactivate();touchInput=e.pointerType==='touch';
  if(pinned()&&mode==='play'&&!e.target?.closest?.('#move,#pause')){e.preventDefault();e.stopPropagation();Leaper.mash();}
  // A click beside the find closes it and does nothing else.
  else if(typeof Trove!=='undefined'&&Trove.open&&mode==='play'&&!e.target?.closest?.('#trove,#move,#pause')){e.preventDefault();e.stopPropagation();Trove.close();}
 },true);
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
 field.addEventListener('wheel',e=>{e.preventDefault();v.zoom=clamp(v.zoom+e.deltaY*.001,.74,typeof Swarm!=='undefined'&&Swarm.on?2.2:1.58);},{passive:false});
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
 if($('evade'))$('evade').onpointerdown=()=>{if(begin())dodge();};
 if($('crouch'))$('crouch').onpointerdown=e=>{e.preventDefault?.();if(begin())crouch();};
 if($('jump')){$('jump').onpointerdown=()=>{if(begin()){sticks.jump=true;Climb.press();}};$('jump').onpointerup=$('jump').onpointercancel=()=>{sticks.jump=false;};}
 if($('reload'))$('reload').onpointerdown=e=>{e.preventDefault?.();if(begin())reload();};
 if($('mag'))$('mag').onpointerdown=e=>{e.preventDefault?.();if(typeof Wheel!=='undefined')Wheel.toggle();else if(begin())swap();};
 if($('toss')&&typeof Toss!=='undefined'){const b=$('toss');b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture?.(e.pointerId);cursor.active=false;Toss.press();};b.onpointerup=()=>Toss.lift();b.onpointercancel=()=>Toss.cancel();b.oncontextmenu=e=>e.preventDefault();}
 $('sound').onclick=()=>{
  sound.setMuted(!sound.muted);$('sound').querySelector('use').setAttribute('href',sound.muted?'#soundOff':'#soundOn');
  $('sound').title=sound.muted?'Ton einschalten':'Ton ausschalten';$('sound').setAttribute('aria-label',$('sound').title);
 };
 $('pause').onclick=()=>dialog('pause');$('resume').onclick=resume;
 $('again').onclick=()=>{if(mode==='dead'||$('again').dataset.confirm==='yes'){delete $('again').dataset.confirm;if(inTale()&&mode!=='dead')Story.rewind();reset();}
 else{$('again').dataset.confirm='yes';$('again').textContent='WIRKLICH NEU?';}};
 if($('toMenu'))$('toMenu').onclick=()=>{save();const u=location.href.replace(/([?&])start=[^&#]*/,'$1');if(u===location.href)location.reload();else location.href=u;};
 if($('pauseGuide'))$('pauseGuide').onclick=()=>Controls.show();
 if($('playNew'))$('playNew').onclick=()=>{const b=$('playNew');if(b.dataset.confirm){delete b.dataset.confirm;reset();choose('spiel');}else{b.dataset.confirm='yes';b.textContent='Wirklich neu?';}};
 if($('playTale')){$('playTale').onclick=()=>{taleFrom=null;choose('story');};$('taleNew').onclick=()=>{taleFrom=0;tale2=1;choose('story');};}
 if($('note')){$('noteClose').onclick=()=>Story.close();$('noteNext').onclick=()=>Story.next();$('note').onpointerdown=e=>{if(e.target===$('note'))Story.close();};$('taleSkip').onclick=()=>Story.skip();$('taleHome').onclick=()=>$('toMenu').onclick();$('pauseNotes').onclick=()=>Story.journal();}
 if($('playStory'))$('playStory').onclick=()=>choose('spiel');
 if($('playHorde'))$('playHorde').onclick=()=>choose('horde');
 for(const b of document.querySelectorAll?.('#menu [data-n]')||[])b.onclick=()=>{hordeSize=+b.dataset.n;for(const o of document.querySelectorAll('#menu [data-n]'))o.setAttribute('aria-pressed',String(o===b));};
 $('radar').onclick=$('openMap').onclick=()=>dialog('map');
 $('removeTarget').onclick=()=>{target=null;atlas();};
 window.addEventListener('resize',()=>{v.resize();redraw(.01,true);});
 window.addEventListener('blur',()=>{if(!touchInput&&!isPhone()&&mode==='play')dialog('pause');});
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){clear();save();}
  sound.pause(document.hidden||!['play','ready'].includes(mode));last=performance.now();
 });
 window.addEventListener('pagehide',save);
}
// What E would do now, in one word, and the spot in the world where it hangs:
// small, at the thing itself and only from close by. null: nothing to do.
const hintAt=new T.Vector3();
function hint(){
 const label=caseLabel();if(!label||typeof Toss!=='undefined'&&Toss.aiming||mode!=='play'&&mode!=='ready')return null;
 const y=driving?0:county.standY(player.x,player.z),at=(text,x,z,up)=>({text,x,y:y+up,z});
 // Over the near half of a vehicle, just above its roof.
 const over=(s,S,text)=>({text,x:mix(player.x,s.x,.6),y:ground(s.x,s.z)+S.h+.35,z:mix(player.z,s.z,.6)});
 if(driving&&abs(car.speed)>2.6&&isPhone())return {text:'Abspringen',x:car.x,y:ground(car.x,car.z)+spec(car).h+.9,z:car.z};
 if(driving)return abs(car.speed)>1?null:{text:label,x:car.x,y:ground(car.x,car.z)+spec(car).h+.5,z:car.z};
 if(inTale()&&Story.gate()&&label===Story.GATES[Story.gate()])return {text:label,...Story.spot()};
 if(label==='Lesen'){const n=Story.here();return {text:label,x:n.x,y:(n.y0??ground(n.x,n.z))+n.y+.55,z:n.z};}
 const l=Climb.ladder();if(l)return at(/hinauf/.test(label)?'Hinauf':'Runter',player.x,player.z,2.5);
 const door=county.up==null&&county.doorAt(player.x,player.z);
 if(door)return at(indoors()?'Verlassen':'Betreten',door.x,door.z,2.5);
 const o=typeof Loot!=='undefined'&&Loot.here();
 if(o&&label===Loot.label(o))return o.car?over(o.car,o.car.spec,'Durchsuchen'):at(o.sack?'Aufheben':'Durchsuchen',o.x,o.z,o.sack?.7:1.35);
 const s=county.up!=null&&Climb.above()>2.6?null:reachable();
 if(s){
  const u=sin(s.yaw),w=cos(s.yaw),x=player.x-s.x,z=player.z-s.z,S=spec(s);
  return hypot(max(0,abs(x*u+z*w)-S.hl),max(0,abs(x*w-z*u)-S.hw))<1.5?over(s,S,'Einsteigen'):null;
 }
 return at({Hinunterspringen:'Runter',Drüberklettern:'Klettern'}[label]||label,player.x+sin(player.yaw)*.5,player.z+cos(player.yaw)*.5,2.35);
}
function hud(force=false){
 if(typeof TouchLayout!=='undefined')TouchLayout.tick(driving,player.rest,DODGE_COOL);
 // Tolerant of missing elements, so older and newer HUD markup both work.
 const p=focus(),txt=(id,value)=>{const el=$(id);if(el&&el.textContent!==String(value))el.textContent=value;};
 txt('district',district(p.x,p.z));txt('target',target?'◆ '+Math.round(dist(p,target))+' m':'');
 const hp=Math.ceil(player.hp);
 txt('hp',hp);txt('kills',player.kills);
 if($('hpBar'))$('hpBar').style.width=hp+'%';document.documentElement?.style?.setProperty('--hp',(hp/100).toFixed(3));
 $('kills')?.classList.toggle('pop',killPop>0);
 const banner=$('horde');
 if(banner){const label=inTale()?'':typeof Swarm!=='undefined'&&Swarm.on?Swarm.banner():Horde.banner();txt('horde',label);banner.classList.toggle('on',!!label);}
 // Nothing going on for a while: the HUD may fade back.
 $('hud').classList.toggle('calm',played-action>8&&!Horde.busy()&&player.hp>=100);
 if($('toast'))$('toast').style.opacity=notice>0&&!(typeof Trove!=='undefined'&&Trove.open)?'1':'0';
 // Key hints: with a controller always, otherwise for the first seconds (Settings 'keys').
 if($('help')){$('help').style.opacity=document.body?.dataset?.help==='1'?'1':'0';}
 const h=hint(),act=$('enter'),line=act.querySelector('span');act.hidden=!h;
 if(h){
  if(line.textContent!==h.text)line.textContent=h.text;act.classList?.toggle('faint',driving&&abs(car.speed)>2.6);
  if(v.camera){
   hintAt.set(h.x,h.y,h.z).project(v.camera);
   act.style.setProperty('--x',clamp((hintAt.x+1)*innerWidth/2,70,innerWidth-70).toFixed(1)+'px');act.style.setProperty('--y',clamp((1-hintAt.y)*innerHeight/2,50,innerHeight-50).toFixed(1)+'px');
  }
 }
 txt('region',((county.perch?'AUF DEM TURM':county.roomAt(p.x,p.z)?.name||(county.roomAt(p.x,p.z)?'IM HAUS':innerWidth<600?'':'MAINE · USA'))+' · TAG '+(dayCount()+1)+' · '+clockText()+(climate()&&!v.buried?' · '+Climate.label:'')).replace(/^ · /,''));
 if(climate()){sound.setWind?.(typeof Tube!=='undefined'&&(Tube.on||typeof Shaft!=='undefined'&&Shaft.on)?0:Climate.now.gale);if(Climate.state!==sky){sky=Climate.state;if(notice<=0)say(Climate.note(),2.8);}}
 if($('glass'))$('glass').style.boxShadow=hit>0?'inset 0 0 90px rgba(255,32,12,'+hit*1.6+')':'none';
 if(driving){
  txt('velocity',Math.round(abs(car.speed)*3.6));
 }
 // Magazine: count and a hairline; while reloading the line refills in ember.
 const mag=$('mag');
 if(mag){
  const loading=player.reload>0;
  txt('ammo',gun().melee?'':player.mag+(player.ammo?' / '+reserve():''));txt('gun',gun().name);if(mag.dataset&&mag.dataset.gun!==player.weapon)mag.dataset.gun=player.weapon;
  const bar=$('magBar');
  if(bar)bar.style.width=((loading?clamp(1-player.reload/reloadTime()):player.mag/magSize())*100).toFixed(1)+'%';
  mag.classList.toggle('loading',loading);
  mag.classList.toggle('low',!loading&&!gun().melee&&player.mag>0&&player.mag<=gun().low);
  mag.classList.toggle('empty',!loading&&!gun().melee&&player.mag<=0);
  if(player.ammo&&!loading&&player.mag<=0&&reserve()<=0)mag.classList.toggle('empty',false),mag.classList.toggle('out',!gun().melee);else mag.classList.toggle('out',false);
  mag.classList.toggle('lack',!owns('shotgun'));
 }
 if($('toss')?.dataset&&typeof Toss!=='undefined')for(const k in Toss.KINDS){txt(k+'Count',player[k]);if(player.toss===k&&$('toss').dataset.kind!==k)$('toss').dataset.kind=k;}
 if(clock>radarTimer||force){if(typeof Radar!=='undefined')Radar.draw($('radar'),v.yaw);radarTimer=clock+.066;}
}
// Zombie level of detail: off-screen ones are hidden and not posed, distant
// ones are posed every second or fourth frame, and only those within 25 m (18 m in a crowd of over 50)
// cast shadows (each shadow map renders every caster again).
const viewBox=new T.Frustum(),viewMatrix=new T.Matrix4(),viewSphere=new T.Sphere(new T.Vector3(),1.4);
// Snow contact remains cosmetic. Use the actual cap geometry (including the
// instanced wreck's pitch/roll) to project the hand onto the visible surface.
const WinterContact=(()=>{
 const marks=[],flakes=[],shape=new T.PlaneGeometry(.225,.285),ray=new T.Raycaster();
 const point=new T.Vector3(),forward=new T.Vector3(),right=new T.Vector3(),up=new T.Vector3();
 const basis=new T.Matrix4(),dummy=new T.Object3D(),cap=new T.Mesh(undefined,new T.MeshBasicMaterial({side:T.DoubleSide}));
 cap.matrixAutoUpdate=false;
 let ink,clumps,lastHop,stampCount=0,world=null;
 function texture(){
  if(ink)return ink;
  const c=document.createElement('canvas');c.width=128;c.height=160;
  const g=c.getContext('2d');
  // The ridge at the rim catches light. A soft blue hollow remains inside.
  for(const [color,pad,dy] of [['#f5fbff',3,4],['#526a82',0,0],['#253e53',-2,0]]){
   g.fillStyle=g.strokeStyle=color;g.lineCap='round';
   g.beginPath();g.ellipse(66,102+dy,33+pad,37+pad,.08,0,Math.PI*2);g.fill();
   for(const [x,y,a,b,w] of [[37,100,15,74,15],[43,81,35,28,12],[59,77,57,14,13],[75,78,79,20,12],[90,83,101,43,11]]){
    g.beginPath();g.lineWidth=w+pad;g.moveTo(x,y+dy);g.lineTo(a,b+dy);g.stroke();
   }
  }
  ink=new T.CanvasTexture(c);ink.colorSpace=T.SRGBColorSpace;return ink;
 }
 function snow(s){return s.wreck?(s.q.snow+freshSnow*1.4):s.snow||0}
 function sheet(s){
  if(!s||snow(s)<=(s.wreck?.12:.05))return null;
  if(s.wreck){
   const q=s.q;
   dummy.position.set(q.x,q.y,q.z);dummy.rotation.set(q.pitch,q.yaw,q.roll,'YXZ');dummy.updateMatrix();
   cap.geometry=Autos.cap(q.name,snow(s)>.75?.19:.07);
   cap.matrixWorld.copy(dummy.matrix);return cap;
  }
  const m=garage.get(s.id)?.userData.snowSheet?.();
  if(!m||!m.parent?.visible)return null;
  m.updateWorldMatrix(true,false);return m;
 }
 function print(s,x,z,yaw,side){
  const m=sheet(s);if(!m)return;
  ray.ray.origin.set(x,ground(x,z)+4,z);ray.ray.direction.set(0,-1,0);
  const hit=ray.intersectObject(m,false)[0];if(!hit)return;
  up.copy(hit.face.normal).transformDirection(m.matrixWorld);
  if(up.y<0)up.negate();if(up.y<.56)return;
  forward.set(sin(yaw),0,cos(yaw));right.crossVectors(forward,up).normalize();
  forward.crossVectors(up,right);basis.makeBasis(right,forward,up);
  const mark=marks.length<24?new T.Mesh(shape,new T.MeshBasicMaterial({map:texture(),transparent:true,opacity:.81,
   depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2})):marks.shift();
  mark.position.copy(hit.point).addScaledVector(up,.01);mark.quaternion.setFromRotationMatrix(basis);
  mark.scale.set(side,1,1);mark.renderOrder=2;
  mark.userData={s,x:s.x,z:s.z,a:s.yaw,t:played,load:snow(s)};
  if(!mark.parent)v.scene.add(mark);
  marks.push(mark);
  powder(hit.point.x,hit.point.y,hit.point.z,0,0,7,false);
 }
 function powder(x,y,z,dx,dz,count,edge){
  for(let i=0;i<count&&v.motes.length<300;i++){
   const k=.48+Math.random();
   v.motes.push({x,y,z,dx:k*dx+Math.random()-.5,dz:k*dz+Math.random()-.5,
    dy:.3+Math.random()*(edge?1.18:.82),t:edge?.7:.32});
  }
  if(!edge)return;
  if(!clumps){
   clumps=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshLambertMaterial({color:0xe6f4ff}),36);
   clumps.count=0;clumps.frustumCulled=false;clumps.receiveShadow=true;v.scene.add(clumps);
  }
  for(let j=0;j<6&&flakes.length<36;j++){
   const u=Math.random()-.5;
   flakes.push({x:x+dz*u*.4,y,z:z-dx*u*.4,vx:dx*(.6+Math.random())+u,vy:Math.random()*.96,vz:dz*(.6+Math.random())-u,
    r:.034+.039*Math.random(),spin:Math.random()*5,t:0});
  }
 }
 function spill(s,x,z,u,w){
  if(!sheet(s))return;
  const y=Climb.surface(x,z);
  powder(x,y>0?y+.095:ground(x,z)+spec(s).h*.75,z,u,w,15,true);
 }
 function climb(e,o){
  const s=o.vehicle;
  if(!s||!snow(s)||abs(s.x-o.bx)+abs(s.z-o.bz)>.28)return;
  const k=o.k;
  // Cap the number of hand contacts even if the actor retries the ledge.
  for(const arm of e.m.userData.rig?.arms||[]){
   const first=arm.s!==o.side,bit=first?1:2;
   if(k<(first?.165:.22)||k>.43||(o.traces&bit))continue;
   o.traces=(o.traces||0)|bit;
   point.set(0,-.335,0);arm.fore.localToWorld(point);
   print(s,point.x,point.z,e.yaw+arm.s*.14,arm.s);
  }
  for(const step of [0,1]){
   const bit=step?8:4;
   if(k<(step?.733:.315)||(o.traces&bit))continue;
   o.traces=(o.traces||0)|bit;
   const d=step?o.right-.15:o.left+.15,n=step?1:-1;
   spill(s,o.x+o.gx*d,o.z+o.gz*d,o.gx*n,o.gz*n);
  }
 }
 function track(e,d){
  if(d>21||e.hp<=0||e.down||typeof Swarm!=='undefined'&&Swarm.on)return;
  if(e.over){climb(e,e.over);e.dragLast=null;return}
  const bad=e.crawl||e.gait?.limp||e.hp<(Horde.TYPES[e.kind]?.hp||1);
  if(!bad||e.walk<=.001||stampCount>=14)return;
  const sign=Math.sign(e.gait?.limp||0)||(e.id%2?1:-1),u=sin(e.yaw),w=cos(e.yaw);
  const side=e.crawl?0:sign*.135,back=e.crawl?.64:.29;
  const x=e.x+side*w-back*u,z=e.z-side*u-back*w;
  const prev=e.dragLast,ds=prev?hypot(x-prev.x,z-prev.z):0;
  if(prev&&ds<.115)return;
  e.dragLast={x,z};
  if(!prev||ds>.94||county.roomAt(x,z)||county.porchAt(x,z)||bridge(x,z)||seaDist(x,z)<13||bank(x,z)<.06)return;
  // Continuous compressed centre and a pair of softer banks on the same
  // snow map as tyre tracks. Its normal snowfall pass fills them back in.
  const n=Math.ceil(ds/.064),width=e.crawl?3.5:1.55;
  for(let i=1;i<=n;i++){
   const a=mix(prev.x,x,i/n)*16,b=mix(prev.z,z,i/n)*16,r=e.crawl?5:3;
   for(let p=Math.round(a)-r;p<=a+r;p++)for(let q=Math.round(b)-r;q<=b+r;q++){
    const t=((p-a)**2+(q-b)**2)/(width*width);if(t>2.25)continue;
    const c=v.snow.cell(p,q),j=((q&127)*128+(p&127))*4,force=1-smooth(.2,1.35,t);
    c[j]=max(c[j],force*(e.crawl?147:111));c[j+1]=max(c[j+1],71*(1-smooth(0,.82,abs(t-1.42))))*(1-force);
    c[j+2]=max(c[j+2],force*166);v.snow.mark(p,q);
   }
  }
  stampCount++;
 }
 function draw(dt){
  stampCount=0;
  const h=player.hop;
  if(h&&h!==lastHop&&!h.ladder&&!h.ground&&h.gripAt&&h.t>=h.T*.17){
   lastHop=h;
   const a=Math.atan2(h.x-h.x0,h.z-h.z0),u=sin(a),w=cos(a),x=h.x0+u*(h.gripAt+.15),z=h.z0+w*(h.gripAt+.15);
   const s=nearCar(x,z)||Parked.near(x,z,5).find(q=>inside(q,x,z,-.19));
   if(s)spill(s,x,z,-u,-w);
  }
  for(let i=marks.length-1;i>=0;i--){
   const m=marks[i],a=m.userData,s=a.s,age=played-a.t;
   if(age>45||age<0||abs(s.x-a.x)+abs(s.z-a.z)>.06||abs(s.yaw-a.a)>.04||!snow(s)||s.blown){
    v.scene.remove(m);m.material.dispose();marks.splice(i,1);continue;
   }
   m.visible=dist(focus(),m.position)<29;m.material.opacity=.83*(1-smooth(22,45,age));
  }
  if(!clumps)return;
  let live=0;
  for(const f of flakes){
   f.t+=dt;f.vy-=9.81*dt;f.x+=f.vx*dt;f.y+=f.vy*dt;f.z+=f.vz*dt;
   if(f.t>1.3||f.y<=ground(f.x,f.z)+.03)continue;
   dummy.position.set(f.x,f.y,f.z);dummy.scale.set(f.r,f.r*.58,f.r*.84);dummy.rotation.set(f.spin+f.t*7,f.t*4,0);dummy.updateMatrix();
   clumps.setMatrixAt(live,dummy.matrix);flakes[live++]=f;
  }
  dummy.scale.setScalar(1);flakes.length=clumps.count=live;if(live)clumps.instanceMatrix.needsUpdate=true;
 }
 function clear(){
  for(const m of marks){m.removeFromParent();m.material.dispose()}
  marks.length=flakes.length=stampCount=0;lastHop=null;
  if(clumps)clumps.count=0;
 }
 return {track,draw,clear};
})();

function crowdLOD(f){
 frameNo++;if(typeof Lurk!=='undefined')Lurk.show();
 const cam=v.camera;
 if(cam){cam.updateMatrixWorld();viewBox.setFromProjectionMatrix(viewMatrix.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));}
 for(const e of enemies){
  if(e.leap&&!e.rag)continue; // leaper.js poses him
  if(e.rag){if(e.m.userData.skin)e.m.userData.skin.frustumCulled=false;continue;} // its limbs leave the root
  const d=dist(e,f);
  if(cam){
   viewSphere.center.set(e.x,e.over?e.over.y:feetY(e)+.9,e.z); // not m.position: that is stale while hidden
   const seen=viewSphere.center.y===viewSphere.center.y&&viewBox.intersectsSphere(viewSphere)&&!(e.sleep&&Lurk.hidden(e));
   if(e.m.visible!==seen)e.m.visible=seen;
   if(!seen){e.pose=0;continue;}
  }
  // A big crowd keeps fewer shadow casters (each one is drawn again per shadow map).
  const cast=d<(enemies.length>50?18:25);
  if(e.cast!==cast){e.cast=cast;e.m.traverse(o=>{if(o.isMesh)o.castShadow=cast;});}
  v.settle(e.m,e.x,e.z,e.yaw);
  const every=e.over||e.hp<=0||e.hurt||d<18?1:d<32?2:4;
  if(e.sleep&&e.hp>0){Lurk.draw(e,d,(frameNo+e.id)%every===0);continue;}
  if(!e.pose||(frameNo+e.id)%every===0){e.go=mix(e.go??0,e.walk>.001?1:0,.22*every);e.m.userData.animate(e.phase,e.go,e.cool>1?1:0,0,clock,e,d);if(e.crawl)Limbs.pose(e);else InfectedActs.pose(e);if(e.hurt)Hurt.pose(e);e.pose=1;}
  e.m.rotation.x=e.hp<=0?min(1.48,e.dead*6):0;
  if(e.crawl){e.prone=min(1,e.prone+.05);const k=e.prone;e.m.rotation.x=1.44*k*k;e.m.position.y+=.17*k;e.m.position.x-=.85*k*sin(e.yaw);e.m.position.z-=.85*k*cos(e.yaw);}
  else if(e.hp<=0)e.m.position.y+=.17-(e.sink||0);
  if(e.stair&&e.hp>0)e.m.position.y=e.stair.y;
  if(e.over&&e.hp>0)VaultPose.apply(e);
  if(e.fall&&e.hp>0){e.m.position.y+=e.lift;e.m.rotation.x=min(1.2,e.fall.t*1.9);}
  WinterContact.track(e,d);
 }
}
// The support plane is sampled just once per frame, in world space.
const soleGrade={x:0,z:0};
function bootGrade(dt,reset){
  if(driving||county.up!=null||county.roomAt(player.x,player.z)){
    soleGrade.x=soleGrade.z=0;return null;
  }
  const {x,z}=player,r=.275;
  const floor=(a,b)=>ground(a,b)+(v.snow?.floorAt?.(a,b)||0);
  const k=reset?1:1-Math.exp(-dt*21);
  soleGrade.x+=k*(clamp((floor(x+r,z)-floor(x-r,z))/(2*r),-.37,.37)-soleGrade.x);
  soleGrade.z+=k*(clamp((floor(x,z+r)-floor(x,z-r))/(2*r),-.37,.37)-soleGrade.z);
  return soleGrade;
}
function castGesture(){
  if(typeof Toss==='undefined'||driving||player.hop)return null;
  const f=Toss.release,held=Toss.aiming;
  if(!held&&!f)return null;
  const age=held?0:played-f.at,hold=held?played-Toss.heldAt:f.held;
  const sweep=smooth(0,.089,age)*(1-smooth(.129,.403,age));
  const wind=smooth(0,.214,hold+age*3.1)*(1-smooth(.005,.089,age));
  return {held,kind:held?player.toss:f.kind,wind,sweep};
}
const strideNow={run:0,pace:0};
// Through a front door he counts as inside at once; the picture shows the steps.
function stepIn(dt,snap){
 const w=player.through;if(!w)return;
 w.t+=dt/WALK_IN;if(w.t>=1||snap||driving){player.through=null;return;}
 const k=1-w.t,x=player.x+w.x*k,z=player.z+w.z*k,m=v.hero;
 m.position.x=x;m.position.z=z;m.position.y=county.walkY(x,z)-.032;
}
const WALK_IN=.62;
function redraw(dt,snap=false){
 // In a roll the body turns to where it goes and back to the aim at the end.
 const roll=rolling(),face=roll==null?player.yaw:player.yaw+wrap(Math.atan2(player.dodge.x,player.dodge.z)-player.yaw)*smooth(0,.24,roll)*(1-smooth(.78,1,roll));
 v.settle(v.hero,player.x,player.z,face);
 stepIn(dt,snap);
 // He rolls over deep snow, he does not wade through it.
 if(roll!=null&&v.snow.surfaceAt&&county.up==null&&!county.roomAt(player.x,player.z)&&!county.porchAt(player.x,player.z))
  v.hero.position.y+=max(0,v.snow.surfaceAt(player.x,player.z)-v.snow.floorAt(player.x,player.z)-.03)*smooth(.1,.32,roll)*(1-smooth(.6,.86,roll));
 const drift=player.heading-face;
 const h=player.hop,air=player.air,l=h?.ladder,melee=gun().melee;
 const age=activeShot?clock-activeShot.userData.at:Infinity,scatter=player.weapon==='shotgun';
 const reloadK=player.reload>0?clamp(1-player.reload/reloadTime()):0;
 const loading=roll!=null?0:reloadK?sin(Math.PI*reloadK):typeof Loot!=='undefined'&&Loot.search?.75:0;
 const recoil=melee||age<0?0:(scatter?1.32:.76)*(1-smooth(.021,scatter?.32:.145,age));
 const k=h?h.t/h.T:0,ladderBase=l?ground(l.x,l.z):0;
 const crouched=player.low||0;
 const liveShot=roll==null&&age>=0&&age<(scatter?.36:.18);
 const onTarget=roll==null&&(liveShot||cursor.active||sticks.fire.id!=null||pressed.has('KeyF')||pad.active&&(pad.l2>.1||pad.r2>.1||pad.aim.x||pad.aim.y));
 const climb=h?{k,rail:!!l,rise:h.y-h.y0,over:!!h.over,up:county.up-h.y0,
  handY:(h.gripY??h.y)-county.up,handZ:(h.gripAt??.5)-hypot(player.x-h.x0,player.z-h.z0),
  toward:wrap((l?l.yaw:Math.atan2(h.x-h.x0,h.z-h.z0))-player.yaw),
  rungY:county.up-ladderBase,railH:l?l.y-ladderBase+.7:0,
  onRail:l?1-smooth(1-.35/h.T,1,l&&h.ground?1-k:k):0}:null;
 // Into a roll the legs keep the stride they had: no leg kicks up from standing.
 if(roll==null){strideNow.run=player.run;strideNow.pace=player.pace;}
 else{const e=1-Math.exp(-dt*4);strideNow.run=mix(strideNow.run,player.run,e);strideNow.pace=mix(strideNow.pace,player.pace,e);}
 v.hero.userData.animate(player.phase,strideNow.run,recoil,loading,
  {forward:cos(drift),side:sin(drift),time:clock,pace:strideNow.pace,low:crouched,axe:melee?1:0,pistol:player.weapon==='pistol',
   yaw:face,reset:snap||driving,dt,depth:player.deep||0,scatter,reloadK:roll==null?reloadK:0,
   cold:!driving&&!indoors()&&player.hp>0,wind:typeof Climate!=='undefined'?Climate.now.gale:0,
   grade:bootGrade(dt,snap),cast:roll==null?castGesture():null,
   hit:hit>0?hit:0,hurt:1-smooth(15,55,player.hp),aiming:!!onTarget,firing:liveShot,
   roll,
   land:!air&&!h&&player.land>0?1-player.land/.275:0,drop:player.landDrop||0,
   jump:air?{t:air.t,vy:air.vy}:null,climb,
   swing:player.swing?{k:player.swing.t/player.swing.T,side:player.swing.side,over:player.swing.over}:null});
 if(climb&&!liveShot&&!player.swing&&!loading){
   const face=smooth(0,.15,k)*(1-smooth(.76,1,k));
   v.hero.rotation.y+=climb.toward*face;
 }
 v.hero.userData.weapon?.(player.weapon);
 if(typeof Leaper!=='undefined')Leaper.pose(v.hero);if(typeof Ammo!=='undefined')Ammo.draw();
 if(v.hero.userData.silencer)v.hero.userData.silencer.visible=built('silencer')&&!player.guns;
 v.lampOn=player.light&&!driving;
 v.settle(v.truck,car.x,car.z,car.yaw,true);
 // A snowed-in car sheds its load once it gets going.
 if(car.snow&&driving&&abs(car.speed)>1.2){car.snow=0;v.truck.userData.shedSnow?.();}
 v.truck.userData.animate(car.trip,car.turn,car.braking,car.roll||0,car.pitch||0,car.rearTrip??car.trip,clock,driving);if(car.flip)Flip.pose(car,v.truck);
 // Parked vehicles: only those near the view are drawn; re-seat them when moved.
 const f=focus();
 for(const s of fleet){
  if(s===car)continue;
  const near=abs(s.x-f.x)<80&&abs(s.z-f.z)<80;
  if(!near&&!garage.has(s.id))continue;
  const m=garage.get(s.id);
  m.visible=near;
  if(near&&!s.placed){v.settle(m,s.x,s.z,s.yaw,true);if(s.flip)Flip.pose(s,m);m.userData.animate(s.trip||0,0,false,0,0,s.rearTrip??s.trip??0);s.placed=true;}
 }
 crowdLOD(f);WinterContact.draw(dt);if(typeof Swarm!=='undefined')Swarm.draw(dt);
 Ragdoll.sync();Shards.sync();county.topple(dt);if(typeof Mounds!=='undefined'&&v.scene)Mounds.draw();
 showSupplies();Gore.update(dt,focus());if(typeof Aim!=='undefined')Aim.update();
 if(typeof Parked!=='undefined')Parked.draw();if(typeof Toss!=='undefined'){Toss.draw();Blaze.glow();}
 v.torch.intensity=max(0,flash)*230;if(activeShot){activeShot.visible=clock-activeShot.userData.at<.17;activeShot.material.uniforms.now.value=clock;}
 if(typeof Loot!=='undefined')Loot.draw(dt);
 if(inTale())Story.frame(dt);
 if(typeof Voices!=='undefined')Voices.update(dt);
 sound.setIndoors?.(!driving&&!!indoors()&&!(typeof Tube!=='undefined'&&Tube.loud?.()));
 engine.update(car.speed,driving,clamp(1-waterDist(focus().x,focus().z)/26));
 v.paint(inTale()&&Story.eye()||focus(),car,dt,clock,driving,snap,()=>{if(typeof Holo!=='undefined')Holo.update(dt);});if(typeof Trove!=='undefined')Trove.draw();if(typeof Wheel!=='undefined')Wheel.update();hud(snap);
}
function frame(now){
 if(typeof Settings!=='undefined'&&Settings.values.profile===1&&now-last<32){requestAnimationFrame(frame);return;}
 const before=last,dt=clamp((now-last)/1000,0,.135);last=now;
 pollController(dt,now);
 if(!document.hidden&&(mode==='play'||mode==='ready'||mode==='map'&&typeof Holo!=='undefined'&&Holo.open)){
  clock+=dt;
  if(mode==='play'){
   // Brief hit-stop on hard impacts: simulated time crawls, real time runs on.
   const scale=typeof Wheel!=='undefined'&&Wheel.open?.12:slowmo>0?.2:1;slowmo-=dt;
   const n=Math.ceil(dt*120);for(let i=0;i<n&&mode==='play';i++)tick(dt/n*scale);
  }else notice-=dt;
  redraw(dt);steady((now-before)/1000);if(typeof Settings!=='undefined')Settings.count(now);
 }else if(!document.hidden&&typeof Bag!=='undefined'&&Bag.open)Bag.draw(dt);
 requestAnimationFrame(frame);
}
// Shows every zombie model once behind the loading screen, also mid-hit: their
// shaders, buffers and textures reach the graphics card now, not as a hitch in
// the first fight.
async function rehearse(){
 if(typeof Zombie==='undefined'||!Zombie.on)return;
 await Zombie.ready();if(typeof Skin!=='undefined')await Skin.ready();
 const cast=Zombie.names.map((n,w)=>Horde.dress(Actors.person(1+w%4,w),['shambler','runner','brute'][w%3]));
 for(const m of cast){m.userData.skin.frustumCulled=false;m.position.set(player.x,-60,player.z);v.scene.add(m);}
 if(typeof Limbs!=='undefined'){for(let i=0;i<3;i++)Limbs.fling(i,'head',player.x,-60,player.z,0,1,1,0,0);for(const f of Limbs.flying)f.m.frustumCulled=false;}
 redraw(.01,true);if(typeof Limbs!=='undefined'){for(const f of Limbs.flying)f.m.frustumCulled=true;Limbs.clear();}for(const m of cast)Materials.hit(m,.01);redraw(.01,true);
 for(const m of cast){v.scene.remove(m);Materials.release(m);}
}
// Keeps the game fluid: when frames stay slow the picture is drawn a little
// coarser, and finer again (at most twice) after a long smooth stretch.
const SHARP=[1,.86,.74,.63];let sharp=0,pulse=0,beats=0,calm=0,retries=2;
function fixSharpness(k){v.fixed=k>0&&k<=1;v.best=k>1?k:1; // Ultra steps down by itself when the frames get slow
 v.lean=k>0&&k<.7;sharp=0;calm=pulse=beats=0;retries=2;v.sharp=k||1;v.resize();}
function steady(dt){
 if(v.soft||v.fixed||mode!=='play'||dt>.13)return;
 pulse+=dt;beats++;
 if(pulse<1.5)return;
 const fps=beats/pulse;pulse=beats=0;
 calm=fps>56?calm+1:0;
 if(fps<48&&sharp<SHARP.length-1)sharp++;
 else if(fps<40&&!v.lean){ // coarser alone was not enough: fewer shadow updates, less grass, no bounced light
  v.lean=true;const s=v.sun.shadow;if(s.mapSize.x>2048){s.mapSize.setScalar(2048);s.map?.dispose();s.map=null;}return;
 }
 else if(calm>=14&&sharp&&retries){sharp--;retries--;calm=0;}
 else return;
 v.sharp=(v.best||1)*SHARP[sharp];v.resize();
}
async function boot(){
 const step=typeof Title!=='undefined'?Title.load:async()=>{};
 try{
  await step();await step();
  v=new Vista($('field'));
  await step();
  const display=document.createElement('canvas');
  display.hidden=true;display.id='cinematic';$('field').after(display);
  v.gpu=window.CinemaGPU?await CinemaGPU.create(display):null;
  if(!v.gpu)display.remove();else document.body.classList.add("with-gpu");
  await step();
  county=v.county;Atlas.init(county);if(typeof Lurk!=='undefined')Lurk.init();if(typeof Parked!=='undefined')Parked.init(county);if(typeof Loot!=='undefined')Loot.init(county);if(typeof Toss!=='undefined')Toss.init(county);Gore.init(v);Aim.init(v);Holo.init(v);Wheel.init(v);bind();reset(true);if(typeof Settings!=='undefined')Settings.init();StoryFiles.init();
  await step();await rehearse();await step();
  $('loader').hidden=true;last=performance.now();
  const start=/[?&]start=(\w+)/.exec(location.search)?.[1];
  if(start==='story'){const cp=/[?&]cp=(\d)/.exec(location.search)?.[1];taleFrom=cp==null?null:+cp;tale2=+(/[?&]ch=([23])/.exec(location.search)?.[1]||1);choose('story');}
  else if(start==='horde'){hordeSize=clamp(+(/[?&]n=(\d+)/.exec(location.search)?.[1])||1500,50,1600);choose('horde');}
  else if(start!=='spiel'&&$('menu')){mode='menu';$('hud').hidden=true;if(typeof Studio!=='undefined'){mode='loading';await Studio.play();last=performance.now();}showMenu();}
  requestAnimationFrame(frame);
 }catch(e){
  console.error(e);$('loader').innerHTML='<div>3D-START FEHLGESCHLAGEN</div><small>Grafikbeschleunigung im Browser prüfen</small><a href="kreuzung.html">Zur klassischen Version</a>';
 }
}
boot();
