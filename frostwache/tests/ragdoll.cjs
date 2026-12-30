'use strict';
// node tests/ragdoll.cjs — ragdoll settling, limb lengths, run-over and pickup wall impacts.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const THREE=require('../game/world/three.min.js');
const nodes={},splats=[];
function element(){
 return {style:{},dataset:{},children:[],classList:{add(){},remove(){},toggle(){}},firstElementChild:{style:{}},
  querySelector:element,getContext(){return {fillRect(){},strokeRect(){},fillText(){}}},addEventListener(){},
  setAttribute(){},append(){},replaceChildren(){},focus(){}};
}
const context=vm.createContext({
 THREE,assert,console,splats,
 document:{hidden:false,addEventListener(){},createElement:element,querySelector:element,getElementById(id){return nodes[id]??=element()}},
 addEventListener(){},navigator:{getGamepads:()=>[]},performance:{now:()=>0},
 localStorage:{getItem(k){return this[k]},setItem(k,v){this[k]=v}},
 GameAudio:class {play(){}pause(){}unlock(){}},DriveAudio:class {update(){}},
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
  motes:[],spray(){},paint(){},target:new T.Vector3()};
 Gore.splat=(...a)=>splats.push(a);
 bind();homeStart=false; // street start by the pickup
 reset();
 const dt=1/120;
 const finite=b=>b.p.every(Number.isFinite);
 const lengths=b=>Array.from({length:b.rest.length},(_,i)=>Math.hypot(
  b.p[Ragdoll.links[2*i]*3]-b.p[Ragdoll.links[2*i+1]*3],
  b.p[Ragdoll.links[2*i]*3+1]-b.p[Ragdoll.links[2*i+1]*3+1],
  b.p[Ragdoll.links[2*i]*3+2]-b.p[Ragdoll.links[2*i+1]*3+2]));
 function check(b,label){
  assert.ok(finite(b),label+': NaN in ragdoll');
  lengths(b).forEach((l,i)=>assert.ok(abs(l/b.rest[i]-1)<.1,label+': limb '+i+' length '+(l/b.rest[i]).toFixed(3)));
 }

 // 1. A zombie shot in an open field falls, settles and keeps its proportions.
 const fx=-20,fz=-30;
 assert.ok(county.valid(fx,fz,.6),'open test field');
 spawn(fx,fz);const e=enemies.at(-1);
 e.hp=1;kill(e);assert.ok(Ragdoll.start(e,{x:3.4,y:1.3,z:0}));
 const ground=county.walkY(fx,fz);
 let minY=Infinity;
 for(let i=0;i<120*6;i++){Ragdoll.step(dt);if(i%30===0)check(e.rag,'shot');minY=min(minY,...[0,1,2].map(k=>e.rag.p[k*3+1]));}
 check(e.rag,'shot');
 assert.ok(e.rag.asleep,'ragdoll comes to rest');
 for(let k=0;k<Ragdoll.N;k++)assert.ok(e.rag.p[k*3+1]>ground-.02&&e.rag.p[k*3+1]<ground+.6,'particle '+k+' lies on the ground');
 assert.ok(e.rag.p[0]>fx+.2,'pushed along the shot');
 assert.ok(minY>ground-.05,'never sinks into the ground');
 Ragdoll.sync();e.m.updateMatrixWorld(true);
 const head=e.m.userData.rig.head.getWorldPosition(new T.Vector3());
 assert.ok(head.y<ground+.5&&Number.isFinite(head.x),'mesh follows the particles');
 console.log('Shot ragdoll rests at',e.rag.p[0].toFixed(2),e.rag.p[2].toFixed(2),'after',e.rag.age.toFixed(2),'s');

 // 2. Running a zombie over at speed launches a ragdoll, costs speed and spills blood.
 reset();for(const z of enemies)scene.remove(z.m);enemies.length=0;
 enter();assert.ok(driving);
 Object.assign(car,{x:30,z:.48,yaw:Math.PI/2,vx:16,vz:0,speed:16});
 spawn(38,.48);const victim=enemies.at(-1);victim.alert=false;victim.speed=0;
 pressed.add('KeyW');
 let before=0;
 for(let i=0;i<120&&victim.hp>0;i++){before=hypot(car.vx,car.vz);tick(dt);}
 assert.equal(victim.hp,0,'run over');assert.ok(victim.rag,'ragdoll started');
 assert.ok(hypot(car.vx,car.vz)<before,'pickup loses speed');
 assert.ok(splats.length>0,'Gore.splat on impact');
 const launch=victim.rag.p[1]-victim.rag.o[1];
 assert.ok(launch>0,'thrown upward');
 pressed.clear();
 for(let i=0;i<120*5;i++)tick(dt);
 check(victim.rag,'run over');
 assert.ok(victim.rag.p[0]>38+2,'thrown ahead of the pickup');
 console.log('Run-over ragdoll landed at',victim.rag.p[0].toFixed(2),victim.rag.p[2].toFixed(2),'damage',car.damage.map(d=>d.toFixed(3)).join(' '));

 // 3. Only a handful of ragdolls simulate at once.
 for(let i=0;i<11;i++){spawn(-20+i*1.5,-34);const z=enemies.at(-1);kill(z);Ragdoll.start(z,{x:0,y:2,z:2});}
 assert.ok(Ragdoll.bodies.filter(b=>!b.asleep).length<=8,'active budget');

 // 4. The pickup bounces off a house without tunnelling and keeps a valid pose.
 reset();enter();
 const house=county.houses.find(h=>h.x===0&&h.z===-13);
 const wall=house.z+4.25;
 for(const speed of [6,14,24]){
  car.damage=[0,0,0,0];car.lights=[true,true];
  Object.assign(car,{x:0,z:-1,yaw:Math.PI,vx:0,vz:-speed,spin:0,speed});
  assert.ok(fits(car.x,car.z,car.yaw));
  let closest=Infinity,bounced=false;
  for(let i=0;i<240;i++){
   drive(dt);
   assert.ok(fits(car.x,car.z,car.yaw),'never inside a solid');
   closest=min(closest,car.z);
   if(car.vz>.2)bounced=true;
  }
  assert.ok(closest>wall,'no tunnelling at '+speed);
  if(speed>8)assert.ok(bounced,'bounces back at '+speed);
  assert.ok(car.damage[0]>0,'front damage');
  console.log('Wall at',speed,'m/s: closest',closest.toFixed(2),'front damage',car.damage[0].toFixed(2),'lights',car.lights.join(','));
 }
 assert.ok(car.damage[0]>.5&&!car.lights.every(Boolean),'hard hit wrecks the front');
 assert.ok(Number.isFinite(car.x+car.z+car.yaw+car.speed));

 // 5. A glancing hit scrapes along a long wall instead of stopping dead.
 let site=null;
 for(let x=-80;x<80&&!site;x+=4)for(let z=-80;z<80&&!site;z+=4){
  let ok=roadDist(x,z)>10;
  for(let i=-10;i<=10&&ok;i+=2)for(let j=-6;j<=6&&ok;j+=2)ok=county.valid(x+i,z+j,1.1);
  if(ok)site={x,z};
 }
 assert.ok(site,'open field for the wall test');
 county.solid(site.x,site.z-2,10,.25);
 car.damage=[0,0,0,0];
 const yaw=Math.PI/2+.36;
 Object.assign(car,{x:site.x-7,z:site.z+1.6,yaw,spin:0,vx:sin(yaw)*15,vz:cos(yaw)*15});
 assert.ok(fits(car.x,car.z,car.yaw));
 const from={x:car.x,z:car.z};let touched=false;
 for(let i=0;i<90;i++){
  drive(dt);touched||=car.damage.some(d=>d>0);
  assert.ok(fits(car.x,car.z,car.yaw)&&car.z>site.z-2,'stays on its side of the wall');
 }
 console.log('Glancing hit: moved',dist(car,from).toFixed(2),'m, speed',hypot(car.vx,car.vz).toFixed(2),'damage',car.damage.map(d=>d.toFixed(2)).join(' '));
 assert.ok(touched,'touched the wall');
 assert.ok(dist(car,from)>6&&hypot(car.vx,car.vz)>4,'slides along');

 // 6. Damage survives save and load; old saves without damage still load.
 car.damage=[.6,.1,0,.3];car.lights=[false,true];driving=true;save();
 reset(true);assert.deepEqual(car.damage,[.6,.1,0,.3]);assert.deepEqual(car.lights,[false,true]);
 const old=JSON.parse(localStorage['frostwache.maine.1']);delete old.car.damage;delete old.car.lights;delete old.car.vx;
 localStorage['frostwache.maine.1']=JSON.stringify(old);reset(true);
 assert.deepEqual(car.damage,[0,0,0,0]);assert.deepEqual(car.lights,[true,true]);assert.equal(car.vx,0);
 console.log('Ragdoll, run-over, wall impact and damage persistence passed.');
}
vm.runInContext('('+scenarios.toString()+')()',context,{filename:'ragdoll-scenarios.js'});
