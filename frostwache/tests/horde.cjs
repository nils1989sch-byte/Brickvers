'use strict';
// node tests/horde.cjs — zombie kinds, crowd size, hordes (start, approach,
// flocking, end), ploughing through a horde, health regeneration, old and new
// saves, and a rough timing of tick() with 50 zombies.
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
for(const name of ['terrain','actors','materials','flora','props','houses','interiors','county','gamepad','input','deform','physics','horde','gore','play']){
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
 map={draw(){}};
 bind();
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
 for(const kind of ['shambler','runner','brute']){
  const e=spawn(fx,fz,kind);assert.ok(e,'spawn '+kind);
  assert.equal(e.kind,kind);assert.equal(e.hp,K[kind].hp);
  kinds[kind]=e.m.scale.x;
 }
 assert.ok(kinds.brute>kinds.shambler*1.1&&kinds.runner<kinds.shambler,'sizes '+JSON.stringify(kinds));
 const brute=enemies.find(e=>e.kind==='brute');
 const material=m=>{let out=null;m.traverse(o=>{if(o.isMesh&&!out)out=o.material;});return out;};
 assert.notEqual(material(brute.m),material(Actors.person(1)),'brutes are tinted');
 assert.ok(material(brute.m).color.getHex()!==0xffffff);
 const mix={shambler:0,runner:0,brute:0};
 for(let i=0;i<600;i++)mix[Horde.pick(false)]++;
 assert.ok(mix.shambler>mix.runner&&mix.runner>mix.brute&&mix.brute>20,'kind mix '+JSON.stringify(mix));
 console.log('Kinds',JSON.stringify(kinds),'day mix',JSON.stringify(mix));

 // 2. More zombies: the ambient crowd fills up to 14-24.
 reset();begin();clearZombies();Horde.state.timer=1e9;
 run(70);
 const ambient=living().length;
 console.log('Ambient crowd after 70 s by day:',ambient,'at',district(player.x,player.z));
 assert.ok(ambient>=14&&ambient<=24,'ambient crowd '+ambient);

 // 3. A horde: starts on command, announced, approaches as a flock, ends.
 reset();begin();clearZombies();
 assert.equal(Horde.state.phase,'calm');assert.ok(Horde.state.timer>60,'first horde not right away');
 sounds.length=0;
 assert.ok(Horde.start(Math.PI/2),'horde starts');
 const H=Horde.state;
 assert.equal(H.phase,'march');
 assert.ok(H.size>=25&&H.size<=45,'horde size '+H.size);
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
 player.x+=150;run(.5);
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

 // 7. Endless ammunition, no stamina, health regeneration.
 reset();begin();clearZombies();spawnTimer=1e9;H.timer=1e9;
 for(let i=0;i<400;i++){player.cool=0;fire();}
 assert.equal(player.shots,400);assert.ok(!('mag' in player)&&!('reserve' in player));
 player.hp=30;player.calm=0;
 run(3.9);assert.equal(player.hp,30,'waits after a bite');
 run(3);assert.ok(player.hp>60,'heals quickly');
 run(5);assert.equal(player.hp,100);
 pressed.add('KeyW');pressed.add('ShiftLeft');run(.5);
 for(let i=0;i<10;i++){player.x=-2.7;player.z=2.55;run(1);assert.ok(player.pace>6,'sprint holds');}
 pressed.clear();
 dodge();assert.ok(player.dash>0);const second=player.dash;player.dash=0;dodge();assert.equal(player.dash,0,'dodge cooldown');
 run(.7);dodge();assert.ok(player.dash>0,'dodge again after the cooldown');

 // 8. Saves: an old one with stamina, ammunition, backpack and fuel; a new one round trip.
 reset();
 const old=JSON.parse(localStorage['frostwache.maine.1']);
 Object.assign(old.player,{sp:12,mag:3,reserve:60,bag:[1,2,3,4],reload:.5,hp:64,kills:17,found:5});
 delete old.player.hordes;delete old.player.shots;
 old.car.fuel=7;for(const f of old.fleet)f.fuel=3;
 localStorage['frostwache.maine.1']=JSON.stringify(old);
 reset(true);
 for(const k of ['sp','mag','reserve','bag','reload'])assert.ok(!(k in player),'old field '+k+' dropped');
 assert.equal(player.hp,64);assert.equal(player.kills,17);assert.equal(player.hordes,0);
 assert.ok(fleet.every(s=>!('fuel' in s)),'old fuel ignored');
 player.hordes=3;player.kills=40;save();reset(true);
 assert.equal(player.hordes,3);assert.equal(player.kills,40);
 assert.ok(!/"fuel"|"mag"|"bag"/.test(localStorage['frostwache.maine.1']),'new saves carry none of it');

 // 9. Timing: 50 zombies chasing the player plus a horde grid, through tick().
 reset();begin();clearZombies();spawnTimer=1e9;H.timer=1e9;
 player.x=-20;player.z=-30;
 for(let i=0;enemies.length<50&&i<400;i++){
  const a=i*2.4,r=6+(i%9)*5;
  const e=spawn(player.x+sin(a)*r,player.z+cos(a)*r,i%7?'shambler':'runner',true);
  if(e){e.alert=true;e.horde=i%2===0;e.slot={x:0,z:0};}
 }
 assert.equal(enemies.length,50);
 for(let i=0;i<120;i++){player.inv=9;tick(dt);}
 const t0=performance.now(),N=1200;
 for(let i=0;i<N;i++){player.inv=9;player.hp=100;tick(dt);if(enemies.length<50)break;}
 const per=(performance.now()-t0)/N;
 console.log('tick() with',enemies.length,'zombies:',(per*1000).toFixed(0),'µs per 1/120 s step,',(per*2).toFixed(2),'ms per 60 Hz frame');
 assert.ok(per<2,'tick under 2 ms');
 console.log('Horde: kinds, crowd, start, approach, flocking, end, plough, regeneration, saves and timing passed.');
}
vm.runInContext('('+scenarios.toString()+')()',context,{filename:'horde-scenarios.js'});
