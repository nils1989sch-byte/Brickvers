'use strict';
// node tests/horde.cjs — zombie kinds, crowd size, hordes (start, approach,
// flocking, end), spawning only outside the camera frustum, the house start,
// ploughing through a horde, reloading, health regeneration, old and new
// saves, and a rough timing of tick() with 50 and 80 zombies.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const THREE=require('../game/world/three.min.js');
const nodes={};
function element(){
 return {style:{},dataset:{},children:[],classList:{add(){},remove(){},toggle(){}},firstElementChild:{style:{}},
  querySelector:element,getContext(){return {fillRect(){},strokeRect(){},fillText(){}}},addEventListener(){},
  setAttribute(){},append(){},replaceChildren(){},focus(){}};
}
const sounds=[];
const context=vm.createContext({
 THREE,assert,console,sounds,
 document:{hidden:false,addEventListener(){},createElement:element,querySelector:element,getElementById(id){return nodes[id]??=element()}},
 addEventListener(){},navigator:{getGamepads:()=>[]},performance:{now:()=>Number(process.hrtime.bigint())/1e6},
 localStorage:{getItem(k){return this[k]},setItem(k,v){this[k]=v}},
 GameAudio:class {play(n){sounds.push(n)}pause(){}unlock(){}},DriveAudio:class {update(){}},
 innerWidth:1440,innerHeight:900,getComputedStyle:()=>({display:'none'}),requestAnimationFrame(){}
});
vm.runInContext('window=globalThis',context);
for(const name of ['roads','terrain','actors','materials','flora','props','houses','interiors','wild','county','stairs','places','borders','mall','gamepad','input','deform','physics','fx','blaze','toss','parked','horde','gore','lake','climb','map','play']){
 const filename=require.resolve('../game/world/'+name+'.js');
 const source=fs.readFileSync(filename,'utf8');
 vm.runInContext(name==='play'?source.replace(/boot\(\);\s*$/,''):source,context,{filename});
}

function scenarios(){
 const scene=new T.Scene();
 county=new County(scene,false);
 v={hero:Actors.person(),truck:Actors.truck(),scene,torch:new T.PointLight(),snow:new Snowpack(),
  settle(m,x,z,yaw){m.position.set(x,county.walkY(x,z),z);m.rotation.y=yaw},
  motes:[],spray(){},paint(){},target:new T.Vector3(),shake(){}};
 bind();
 homeStart=false; // street start by the pickup; the house start is checked separately
 const dt=1/120;
 const living=()=>enemies.filter(e=>e.hp>0);
 const clearZombies=()=>{for(const e of enemies)scene.remove(e.m);enemies.length=0;Ragdoll.clear();};
 // Run the simulation with an untouchable player (the tests are about the crowd, not about dying).
 const run=(seconds,each)=>{for(let i=0;i<seconds/dt;i++){player.inv=9;tick(dt);each?.(i);}};

 // 1. Kinds: shambler, runner, brute differ in toughness, pace and size.
 reset();begin();
 const K=Horde.TYPES;
 assert.ok(K.brute.hp>K.shambler.hp&&K.shambler.hp>K.runner.hp,'toughness');
 assert.ok(K.runner.speed[0]>K.shambler.speed[1],'runners outpace shamblers');
 assert.ok(K.brute.bite>K.shambler.bite,'brutes bite harder');
 const fx=-20,fz=-30;
 const kinds={};
 // Mean of several, so one random draw per kind cannot flip the order.
 for(const kind of ['shambler','runner','brute']){
  kinds[kind]=0;
  for(let i=0;i<8;i++){
   const e=spawn(fx,fz,kind);assert.ok(e,'spawn '+kind);
   assert.equal(e.kind,kind);assert.equal(e.hp,K[kind].hp);
   kinds[kind]+=e.m.scale.x/8;
  }
 }
 assert.ok(kinds.brute>kinds.shambler*1.1&&kinds.runner<kinds.shambler,'sizes '+JSON.stringify(kinds));
 const brute=enemies.find(e=>e.kind==='brute');
 const material=m=>{let out=null;m.traverse(o=>{if(o.isMesh&&!out)out=o.material;});return out;};
 assert.notEqual(material(brute.m),material(Actors.person(1)),'brutes are tinted');
 assert.ok(material(brute.m).color.getHex()!==0xffffff);
 const mix={shambler:0,runner:0,brute:0};
 for(let i=0;i<600;i++)mix[Horde.pick(false)]++;
 assert.ok(mix.shambler>mix.runner&&mix.runner>60&&mix.brute===0,'kind mix '+JSON.stringify(mix));
 console.log('Kinds',JSON.stringify(kinds),'day mix',JSON.stringify(mix));

 // 2. More zombies: the ambient crowd fills up to 26 by day (32 in Pinebrook).
 reset();begin();clearZombies();Horde.state.timer=1e9;
 run(70);
 const ambient=living().length;
 console.log('Ambient crowd after 70 s by day:',ambient,'at',district(player.x,player.z));
 assert.ok(ambient>=24&&ambient<=crowd(player)+1,'ambient crowd '+ambient);

 // 3. A horde: starts on command, announced, approaches as a flock, ends.
 reset();begin();clearZombies();
 assert.equal(Horde.state.phase,'calm');assert.ok(Horde.state.timer>60,'first horde not right away');
 sounds.length=0;
 assert.ok(Horde.start(Math.PI/2),'horde starts');
 const H=Horde.state;
 assert.equal(H.phase,'march');
 assert.ok(H.size>=30&&H.size<=60,'horde size '+H.size);
 assert.ok(H.members.every(e=>e.horde&&e.hp>0));
 assert.match(Horde.banner(),/^HORDE · (NORD|SÜD)?OSTEN$|^HORDE · \S+$/);
 assert.ok(sounds.includes('growl'),'announced with a growl');
 assert.ok(Horde.marker()&&Number.isFinite(Horde.marker().x),'radar marker');
 const centre=()=>{let x=0,z=0,n=0;for(const e of H.members)if(e.hp>0){x+=e.x;z+=e.z;n++;}return {x:x/n,z:z/n,n};};
 const far=dist(centre(),player);
 console.log('Horde of',H.size,Horde.banner(),'at',far.toFixed(1),'m');
 assert.ok(far>40&&far<70,'spawns out of view');
 run(12);
 const near=dist(centre(),player);
 console.log('After 12 s the horde centre is',near.toFixed(1),'m away');
 assert.ok(near<far-12,'the horde comes closer');
 // Separation keeps a body width between neighbours: a mass, not a pile.
 const alive=H.members.filter(e=>e.hp>0);
 let gap=0;
 for(const e of alive){let best=Infinity;for(const o of alive)if(o!==e)best=min(best,dist(e,o));gap+=best;}
 gap/=alive.length;
 console.log('Mean nearest-neighbour distance',gap.toFixed(2),'m');
 assert.ok(gap>.5&&gap<4,'flock spacing '+gap);
 // Kill most of it: the horde is broken and counted.
 for(const e of alive.slice(0,Math.ceil(alive.length*.8)))kill(e);
 run(.2);
 assert.equal(H.phase,'calm');assert.equal(Horde.banner(),'HORDE ZERSCHLAGEN');assert.equal(player.hordes,1);
 assert.ok(H.timer>60,'next horde scheduled');
 run(4);assert.equal(Horde.banner(),'','banner clears');
 assert.ok(living().every(e=>!e.horde),'survivors become ordinary zombies');

 // 4. Left behind: drive far away and the horde ends without a fight.
 reset();begin();clearZombies();
 assert.ok(Horde.start());
 player.x+=210;run(.5); // well past the 90 m a horde member is kept
 assert.equal(H.phase,'calm');assert.equal(Horde.banner(),'HORDE ABGEHÄNGT');assert.equal(player.hordes|0,0);

 // 5. The timer starts hordes by itself, sooner at night.
 reset();begin();clearZombies();
 const dayWait=H.timer;
 globalThis.Daycycle={time:23,days:0,set(h){this.time=h}};
 reset();begin();clearZombies();
 assert.ok(H.timer<dayWait,'night hordes come sooner');
 H.timer=1;run(1.2);
 assert.equal(H.phase,'march','timer starts a horde');
 delete globalThis.Daycycle;

 // 6. Ploughing through a horde: many kills, few active ragdolls, the vehicle survives.
 reset();clearZombies();
 enter();assert.ok(driving);
 const lane={x:30,z:.48};
 let made=0;
 for(let i=0;i<40;i++){const e=spawn(lane.x+8+(i%20)*1.1,lane.z+(i<20?-.6:.6),'shambler',true);if(e){e.horde=true;made++;}}
 Object.assign(car,{x:lane.x,z:lane.z,yaw:Math.PI/2,vx:15,vz:0,speed:15});
 pressed.add('KeyW');
 let awake=0;
 const kills=player.kills;
 run(3,()=>{awake=max(awake,Ragdoll.bodies.filter(b=>!b.asleep).length);});
 pressed.clear();
 const flattened=player.kills-kills;
 console.log('Ploughed',flattened,'of',made,'zombies; most awake ragdolls',awake,'damage',car.damage.map(d=>d.toFixed(2)).join(' '));
 assert.ok(flattened>=25,'a vehicle clears a horde');
 assert.ok(awake<=8,'ragdoll budget');
 assert.ok(max(...car.damage)<.7,'scuffed, not wrecked');

 // 7. Reloading (30 rounds, 1.6 s, endless reserve), no stamina, health regeneration.
 reset();begin();clearZombies();spawnTimer=1e9;H.timer=1e9;
 assert.equal(player.mag,WEAPONS.rifle.mag);
 for(let i=0;i<400;i++){player.cool=0;fire();}
 assert.equal(player.shots,WEAPONS.rifle.mag,'the magazine runs dry after 30 shots');
 assert.equal(player.mag,0);assert.ok(player.reload>0,'pulling the trigger on empty reloads');
 assert.ok(sounds.includes('reload'));
 run(1.2);for(let i=0;i<20;i++){player.cool=0;fire();}
 assert.equal(player.shots,WEAPONS.rifle.mag,'no shots while reloading');assert.equal(player.mag,0);
 run(.5);assert.equal(player.mag,WEAPONS.rifle.mag,'full after 1.6 s');assert.equal(player.reload,0);
 dodge();run(.1);player.cool=0;fire();assert.equal(player.mag,WEAPONS.rifle.mag,'a shot waits for the end of the roll');run(.6);assert.equal(player.mag,WEAPONS.rifle.mag-1);
 reload();assert.ok(player.reload>0,'manual reload of a part-spent magazine');
 dodge();run(1);assert.ok(player.reload>0,'a dodge does not cancel the reload');
 run(.7);assert.equal(player.mag,WEAPONS.rifle.mag);
 assert.ok(!('reserve' in player),'no reserve to manage');
 player.mag=7;save();reset(true);assert.equal(player.mag,7,'the save keeps the magazine');
 player.mag=WEAPONS.rifle.mag;
 player.hp=30;player.calm=0;
 run(3.9);assert.equal(player.hp,30,'waits after a bite');
 run(3);assert.ok(player.hp>60,'heals quickly');
 run(5);assert.equal(player.hp,100);
 pressed.add('KeyW');pressed.add('ShiftLeft');run(.5);
 for(let i=0;i<10;i++){player.x=-2.7;player.z=2.55;run(1);assert.ok(player.pace>6,'sprint holds');}
 pressed.clear();
 dodge();assert.ok(player.dash>0);const second=player.dash;player.dash=0;dodge();assert.equal(player.dash,0,'dodge cooldown');
 run(.95);dodge();assert.ok(player.dash>0,'dodge again after the cooldown');

 // 8. Saves: an old one with stamina, ammunition, backpack and fuel; a new one round trip.
 reset();
 const old=JSON.parse(localStorage['frostwache.maine.1']);
 Object.assign(old.player,{sp:12,mag:3,reserve:60,bag:[1,2,3,4],reload:.5,hp:64,kills:17,found:5});
 delete old.player.hordes;delete old.player.shots;
 old.car.fuel=7;for(const f of old.fleet)f.fuel=3;
 localStorage['frostwache.maine.1']=JSON.stringify(old);
 reset(true);
 for(const k of ['sp','reserve','bag'])assert.ok(!(k in player),'old field '+k+' dropped');
 assert.equal(player.mag,3,'an old magazine count is kept');assert.equal(player.reload,0,'a reload in progress is not');
 assert.equal(player.hp,64);assert.equal(player.kills,17);assert.equal(player.hordes,0);
 assert.ok(fleet.every(s=>!('fuel' in s)),'old fuel ignored');
 player.hordes=3;player.kills=40;save();reset(true);
 assert.equal(player.hordes,3);assert.equal(player.kills,40);
 assert.ok(!/"fuel"|"reserve"|"bag"/.test(localStorage['frostwache.maine.1']),'new saves carry none of it');
 assert.ok(/"mag":\d+/.test(localStorage['frostwache.maine.1']),'new saves carry the magazine');

 // 9. Timing: 50 and 80 zombies chasing the player plus a horde grid, through tick().
 for(const count of [50,80]){
  reset();begin();clearZombies();spawnTimer=1e9;H.timer=1e9;
  player.x=-20;player.z=-30;
  for(let i=0;enemies.length<count&&i<800;i++){
   const a=i*2.4,r=6+(i%11)*5;
   const e=spawn(player.x+sin(a)*r,player.z+cos(a)*r,i%7?'shambler':'runner',true);
   if(e){e.alert=true;e.horde=i%2===0;e.slot={x:0,z:0};}
  }
  assert.equal(enemies.length,count);
  for(let i=0;i<120;i++){player.inv=9;tick(dt);}
  const t0=performance.now(),N=1200;
  let n=0;
  for(;n<N;n++){player.inv=9;player.hp=100;player.mag=WEAPONS.rifle.mag;tick(dt);if(enemies.length<count)break;}
  const per=(performance.now()-t0)/max(1,n);
  console.log('tick() with',enemies.length,'zombies:',(per*1000).toFixed(0),'µs per 1/120 s step,',(per*2).toFixed(2),'ms per 60 Hz frame');
  assert.ok(per<(count>50?3:2),'tick under 2-3 ms');
 }
 // 10. Off screen: every spawn lies outside Three's own orthographic frustum,
 // set up as scene.js does (target + 22·(1,1,1), frame height × zoom), over
 // many random places, zoom steps, walking and driving, wide and tall windows.
 const cam=new T.OrthographicCamera(-1,1,1,-1,.1,300);
 const aim=()=>{
  const {h,w}=viewFrame(),f=focus();
  Object.assign(cam,{left:-w,right:w,top:h,bottom:-h});cam.updateProjectionMatrix();
  v.target.set(f.x,county.walkY(f.x,f.z)+.83,f.z);cam.position.copy(v.target).addScalar(22);cam.lookAt(v.target);cam.updateMatrixWorld();
 };
 const seen=(e,m=0)=>{
  // Normalised device coordinates of feet and head, margin in metres.
  for(const top of [0,1.9]){
   const q=new T.Vector3(e.x,county.walkY(e.x,e.z)+top,e.z).project(cam);
   if(abs(q.x)<1+m/cam.right&&abs(q.y)<1+m/cam.top)return true;
  }
  return false;
 };
 const screens=[[1440,900],[390,844],[2560,1080]];
 let cases=0,spawned=0,closest=Infinity,hordeMembers=0;
 homeStart=true;
 for(let i=0;i<240;i++){
  const [W,Hh]=screens[i%3];globalThis.innerWidth=W;globalThis.innerHeight=Hh;
  const zoomStep=[ZOOM_FAR,1,ZOOM_NEAR][i%5%3];
  let x,z;do{x=range(-560,560);z=range(-560,560);}while(!land(x,z)||!county.valid(x,z,.4));
  clearZombies();driving=i%4===0;
  if(driving)Object.assign(car,{x,z});else Object.assign(player,{x,z});
  v.zoom=zoomStep;v.frameHeight=undefined;aim();cases++;
  for(let k=0;k<6;k++){
   const e=spawnHidden(focus());if(!e)continue;spawned++;
   const d=dist(e,focus());closest=min(closest,d);
   assert.ok(!seen(e,2.9),'spawn on screen at '+d.toFixed(1)+' m');
   assert.ok(d>=24&&county.valid(e.x,e.z)&&land(e.x,e.z)&&!county.roomAt(e.x,e.z),'spawn place');
  }
  if(i%20===0){
   Horde.reset();
   if(Horde.start()){for(const e of H.members){hordeMembers++;assert.ok(!seen(e,2.9),'horde member on screen');}}
   Horde.reset();
  }
 }
 driving=false;globalThis.innerWidth=1440;globalThis.innerHeight=900;
 console.log('Off-screen spawns:',spawned,'in',cases,'random views,',hordeMembers,'horde members; closest',closest.toFixed(1),'m');
 assert.ok(spawned>cases*3,'spawns found off screen');
 // Recycling far zombies waits until they are off screen.
 reset();begin();clearZombies();spawnTimer=1e9;H.timer=1e9;
 const distant=spawn(player.x+75,player.z-75,'shambler')||spawn(player.x-75,player.z+75,'shambler');
 assert.ok(distant,'far zombie');
 v.frameHeight=400;run(.1);assert.ok(enemies.includes(distant),'kept while in view');
 v.frameHeight=undefined;v.zoom=1;run(.1);assert.ok(!enemies.includes(distant),'recycled out of view');

 // 11. A new game starts indoors, in the hut by the jeep, at the widest zoom, with no zombie in view.
 delete localStorage['frostwache.maine.1'];
 for(const load of [false,true]){
  v.zoom=1;reset(load);
  const home=county.roomAt(player.x,player.z);
  assert.ok(home&&home===county.hut.home,'starts in the hut');
  assert.equal(county.openHouse,home);assert.ok(home.inside.visible&&!home.outside.visible);
  assert.ok(!driving&&dist(player,car)<16&&car.id==='jeep','the jeep waits outside');
  assert.equal(v.zoom,ZOOM_FAR,'widest zoom at the start');
  assert.ok(enemies.length>=4,'a few zombies about');
  aim();
  for(const e of enemies){assert.ok(dist(e,player)>=24&&!seen(e,2.9),'no zombie in view at the start');}
  assert.equal(caseLabel(),'');
 }
 // Out through the front door: the jeep is a few steps away.
 Object.assign(player,{x:county.hut.x,z:county.hut.z+3.4});assert.equal(caseLabel(),'Haus verlassen');
 enter();assert.ok(!county.roomAt(player.x,player.z)&&dist(player,car)<12,'outside by the jeep');
 run(.05);
 for(let i=0;i<120&&!reachable();i++){player.x+=(car.x-player.x)*.05;player.z+=(car.z-player.z)*.05;}
 assert.ok(reachable()===car);
 // A save from the middle of the county loads where it was, zoomed out.
 Object.assign(player,{x:-20,z:-30});v.zoom=ZOOM_NEAR;save();reset(true);
 assert.ok(abs(player.x+20)<.01&&abs(player.z+30)<.01&&!county.roomAt(player.x,player.z),'mid-world save loads in place');
 assert.equal(v.zoom,ZOOM_FAR);
 // Death and a new game: back in the house.
 player.hp=0;reset();assert.ok(county.roomAt(player.x,player.z),'restart in the house');
 homeStart=false;
 console.log('Horde: kinds, crowd, start, approach, flocking, end, plough, reload, regeneration, saves, timing, off-screen spawns and house start passed.');
}
vm.runInContext('('+scenarios.toString()+')()',context,{filename:'horde-scenarios.js'});
