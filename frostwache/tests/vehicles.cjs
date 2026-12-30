'use strict';
// node tests/vehicles.cjs — drivable fleet: placement, entering every class,
// measurable handling differences, vehicle impacts, exit, save and load.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const THREE=require('../game/world/three.min.js');
const nodes={};
function element(){
 return {style:{},dataset:{},children:[],classList:{add(){},remove(){},toggle(){}},firstElementChild:{style:{}},
  querySelector:element,getContext(){return {fillRect(){},strokeRect(){},fillText(){}}},addEventListener(){},
  setAttribute(){},append(){},replaceChildren(){},focus(){}};
}
const context=vm.createContext({
 THREE,assert,console,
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
 bind();
 homeStart=false; // street start by the pickup; the house start is checked separately
 const dt=1/120;
 const kinds=['sedan','wagon','suv','police','plow','tractor','sled'];

 // 1. Placement: deterministic, on free ground, off the lanes, away from supplies.
 reset();
 const before=seed,first=JSON.stringify(parking());parkCache.delete(county);
 assert.equal(JSON.stringify(parking()),first,'placement is deterministic');
 assert.equal(seed,before,'placement leaves the world seed alone');
 assert.equal(car.kind,'pickup');assert.equal(car,fleet[0]);
 assert.ok(fleet.length>=20,'a fleet of parked vehicles');
 const ids=fleet.map(s=>s.id).join();
 reset();assert.equal(fleet.map(s=>s.id).join(),ids,'same places on every start');
 for(const k of kinds)assert.ok(fleet.some(s=>s.kind===k),'class '+k+' is parked somewhere');
 assert.equal(new Set(fleet.map(s=>s.id)).size,fleet.length,'unique ids');
 const loot=county.items.filter(d=>!d.home);
 for(const s of fleet.slice(1)){
  const S=Actors.VEHICLES[s.kind];
  assert.ok(fits(s.x,s.z,s.yaw,s),s.id+' stands on free ground');
  // Drivable cars in the jam and on the mall's car park stand on asphalt.
  if(!county.parked.some(p=>p.street&&p.x===s.x&&p.z===s.z))assert.ok(roadDist(s.x,s.z)>4.4+S.hw,s.id+' not on the lanes');
  assert.ok(!loot.some(d=>dist(d,s)<S.hl+1.5),s.id+' not on a supply');
  assert.ok(!county.roomAt(s.x,s.z),s.id+' not indoors');
  for(const o of fleet)if(o!==s)assert.ok(!overlap(s,o),s.id+' overlaps '+o.id);
  assert.ok(!('fuel' in s),'no fuel to manage');
 }
 const near=fleet.slice(1).filter(s=>dist(s,{x:0,z:0})<90).map(s=>s.kind);
 console.log('Fleet',fleet.length,'vehicles; within 90 m of the start:',near.join(', '));
 assert.ok(new Set(near).size>=4,'several classes close to the start');
 // At the spawn the pickup is the one in reach.
 assert.equal(reachable(),fleet[0]);

 // 2. Enter every class from the side, drive a little, stop and get out.
 const seat=s=>{
  const S=Actors.VEHICLES[s.kind];
  for(const off of [1,-1])for(const f of [0,.6,-.6]){
   const x=s.x+cos(s.yaw)*off*(S.hw+.9)+f*sin(s.yaw),z=s.z-sin(s.yaw)*off*(S.hw+.9)+f*cos(s.yaw);
   if(county.valid(x,z,.41)&&!nearCar(x,z))return {x,z};
  }
  return null;
 };
 for(const k of kinds){
  const s=fleet.find(o=>o.kind===k&&seat(o));
  assert.ok(s,'reachable '+k);
  if(driving)enter();
  Object.assign(player,seat(s));
  assert.equal(reachable(),s,'nearest is the '+k);
  assert.match(caseLabel(),/^Einsteigen/);
  enter();
  assert.ok(driving&&car===s,'entered '+k);
  assert.equal(v.truck.userData.kind,k,'rig carries the '+k);
  assert.equal(v.truck.userData.model,garage.get(s.id));
  const lamp=Actors.VEHICLES[k].lamp,p=new T.Vector3(.757,.99,2.677);
  v.truck.position.set(0,0,0);v.truck.rotation.set(0,0,0);v.truck.updateMatrixWorld(true);
  p.applyMatrix4(v.truck.matrixWorld);
  assert.ok(Math.abs(p.x-lamp[0])+Math.abs(p.y-lamp[1])+Math.abs(p.z-lamp[2])<1e-6,'headlamp frame follows the '+k);
  const start={x:car.x,z:car.z};
  pressed.add('KeyW');for(let i=0;i<120;i++)tick(dt);pressed.clear();
  pressed.add('Space');for(let i=0;i<360&&abs(car.speed)>.05;i++)tick(dt);pressed.clear();
  assert.ok(Number.isFinite(car.x+car.z+car.yaw));
  enter();
  assert.ok(!driving,'got out of the '+k);
  assert.ok(!nearCar(player.x,player.z),'exit beside, not inside');
  assert.ok(!('fuel' in car),'driving uses no fuel');
  console.log(k.padEnd(8),'moved',dist(car,start).toFixed(1),'m');
 }

 // 3. Handling per class on an open course (map collisions off, same ground).
 const valid=county.valid;county.valid=()=>true;
 const home=new Map(fleet.map(s=>[s,{x:s.x,z:s.z,yaw:s.yaw}]));
 const run=(k,setup,steps,input)=>{
  const s=fleet.find(o=>o.kind===k);mount(s);driving=true;
  Object.assign(car,{damage:[0,0,0,0],speed:0,vx:0,vz:0,spin:0,ax:0,ay:0,turn:0,roll:0,pitch:0,rollV:0,pitchV:0,slip:0},setup);
  car.vx=sin(car.yaw)*(setup.v||0);car.vz=cos(car.yaw)*(setup.v||0);
  pressed.clear();for(const c of input)pressed.add(c);
  let top=0,far=0,lateral=0,slide=0;const from={x:car.x,z:car.z},ax=sin(car.yaw),az=cos(car.yaw);
  for(let i=0;i<steps;i++){
   drive(dt);top=max(top,hypot(car.vx,car.vz));far=max(far,(car.x-from.x)*ax+(car.z-from.z)*az);
   if(i>=steps/2){lateral+=abs(car.ay)/(steps/2);slide+=car.slip/(steps/2);}
  }
  pressed.clear();
  const out={top,dist:far,lateral,slide,end:hypot(car.vx,car.vz)};
  // Back to its parking place so the next class has the course to itself.
  Object.assign(s,home.get(s),{vx:0,vz:0,spin:0});
  return out;
 };
 const stats={};
 // Snow field west of town, roads far away.
 let fx=0,fz=0;
 search:for(let x=-500;x<400;x+=20)for(let z=-500;z<500;z+=20){
  if(roadDist(x,z)<30||roadDist(x+70,z)<10||!land(x,z)||!land(x+70,z)||seaDist(x,z)<60||bank(x,z)<20)continue;
  if(fleet.some(s=>hypot(s.x-x-30,s.z-z)<90))continue;
  fx=x;fz=z;break search;
 }
 assert.ok(fx||fz,'open snow course');
 for(const k of ['pickup',...kinds]){
  const road=run(k,{x:-560,z:.48,yaw:Math.PI/2},120*14,['KeyW']).top;
  const snow=run(k,{x:fx,z:fz,yaw:Math.PI/2},120*7,['KeyW']).top;
  const stop=run(k,{x:fx,z:fz,yaw:Math.PI/2,v:12},120*6,['KeyS']).dist;
  // Constant-radius test: full lock at 9 m/s on snow, gas held; tighter
  // circle and more yaw rate means more usable grip.
  const turn=run(k,{x:fx,z:fz,yaw:0,v:9},120*3,['KeyW','KeyA']);
  stats[k]={road:+(road*3.6).toFixed(0),snow:+(snow*3.6).toFixed(0),brake:+stop.toFixed(1),
   lateral:+turn.lateral.toFixed(2),slide:+turn.slide.toFixed(2),end:+(turn.end*3.6).toFixed(0)};
 }
 county.valid=valid;
 console.table(stats);
 const S=stats;
 assert.ok(S.police.road>S.sedan.road&&S.sedan.road>S.wagon.road&&S.wagon.road>S.pickup.road,'road top speed police > sedan > wagon > pickup');
 assert.ok(S.tractor.road<S.plow.road&&S.plow.road<S.pickup.road,'work machines are slow');
 assert.ok(S.sled.snow>S.sled.road,'the snowmobile is faster on snow than on tarmac');
 assert.ok(S.sled.snow>S.sedan.snow&&S.suv.snow>S.sedan.snow,'snow speed: sled and 4x4 beat the saloon');
 assert.ok(S.sedan.snow<S.sedan.road*.5,'the saloon bogs down in snow');
 assert.ok(S.suv.brake<S.wagon.brake&&S.wagon.brake<S.sedan.brake,'snow braking: SUV shortest, saloon longest');
 assert.ok(S.suv.lateral>S.sedan.lateral,'the 4x4 corners harder on snow than the saloon');
 assert.ok(S.sedan.slide>S.wagon.slide+.04,'rear-driven saloon is a little livelier in snow than the front-driven wagon');
 for(const k in S)assert.ok(S[k].slide<.3,k+' holds its line at full lock and full throttle in snow');
 assert.ok(S.sled.lateral>S.sedan.lateral&&S.sled.slide<.3,'the snowmobile carves on snow');
 const spread=Object.values(S).map(x=>x.road);
 assert.ok(Math.max(...spread)/Math.min(...spread)>2.5,'classes cover a wide speed range');

 // 4. Vehicle against vehicle: momentum exchange by mass, dents on both.
 county.valid=()=>true;
 const sedan=fleet.find(o=>o.kind==='sedan'),suv=fleet.find(o=>o.kind==='suv'),plow=fleet.find(o=>o.kind==='plow');
 const crashTest=(hitter,target,speed)=>{
  mount(hitter);driving=true;
  for(const s of [hitter,target])Object.assign(s,{damage:[0,0,0,0],lights:[true,true],vx:0,vz:0,spin:0,speed:0});
  Object.assign(target,{x:fx+12,z:fz,yaw:0});
  Object.assign(car,{x:fx,z:fz,yaw:Math.PI/2,vx:speed,vz:0,ax:0,ay:0});
  pressed.clear();
  let worst=Infinity;
  for(let i=0;i<240;i++){
   drive(dt);coast(dt);
   const o=overlap(car,target);worst=min(worst,o?-o.depth:0);
  }
  return {target:target.x-(fx+12),self:hypot(car.vx,car.vz),dmg:[hitter.damage[0],target.damage[3]+target.damage[2]],worst};
 };
 const light=crashTest(sedan,plow,12),heavy=crashTest(plow,sedan,12);
 console.log('sedan → plough',JSON.stringify(light));console.log('plough → sedan',JSON.stringify(heavy));
 assert.ok(light.dmg[0]>0&&light.dmg[1]>0,'both vehicles dented');
 assert.ok(heavy.target>light.target+1,'a heavy plough shoves a saloon further than the reverse');
 assert.ok(light.worst>-.3&&heavy.worst>-.3,'bodies do not sink into each other');
 county.valid=valid;

 // 5. Running a zombie over with another class launches a ragdoll.
 county.valid=()=>true;
 mount(suv);driving=true;Object.assign(car,{x:fx,z:fz,yaw:Math.PI/2,vx:14,vz:0,spin:0,damage:[0,0,0,0]});
 for(const z of enemies)scene.remove(z.m);enemies.length=0;
 county.valid=valid;
 spawn(fx+8,fz);
 county.valid=()=>true;
 const victim=enemies.at(-1);assert.ok(victim,'zombie spawned');victim.speed=0;victim.alert=false;
 pressed.add('KeyW');for(let i=0;i<120&&victim.hp>0;i++)tick(dt);pressed.clear();
 county.valid=valid;
 assert.equal(victim.hp,0,'run over by the SUV');assert.ok(victim.rag,'ragdoll started');

 // 6. Save and load: the driven class, the others' poses and damage.
 reset();
 const wagon=fleet.find(o=>o.kind==='wagon');
 Object.assign(player,seat(wagon));enter();assert.equal(car,wagon);
 pressed.add('KeyW');for(let i=0;i<90;i++)tick(dt);pressed.clear();
 pressed.add('Space');for(let i=0;i<360&&abs(car.speed)>.05;i++)tick(dt);pressed.clear();
 wagon.damage=[.5,0,.2,0];wagon.lights=[false,true];
 const pick=fleet[0];pick.x+=3;pick.damage=[0,.4,0,0];const pickX=pick.x;
 const snap={x:wagon.x,z:wagon.z,yaw:wagon.yaw};
 save();reset(true);
 assert.ok(driving&&car.kind==='wagon'&&car.id===wagon.id,'still driving the wagon');
 for(const k in snap)assert.equal(car[k],snap[k]);
 assert.deepEqual(car.damage,[.5,0,.2,0]);assert.deepEqual(car.lights,[false,true]);
 assert.equal(fleet[0].x,pickX);assert.ok(!('fuel' in fleet[0]));assert.deepEqual(fleet[0].damage,[0,.4,0,0]);
 assert.equal(v.truck.userData.kind,'wagon');
 assert.ok(garage.get('pickup').parent===scene,'the parked pickup stands in the scene');
 // A save from before the fleet: car only, the pickup; everything else parked as new.
 const old=JSON.parse(localStorage['frostwache.maine.1']);
 old.car={x:5,z:.48,yaw:Math.PI/2,fuel:55,trip:3,speed:0,turn:0};delete old.fleet;delete old.active;old.driving=false;
 localStorage['frostwache.maine.1']=JSON.stringify(old);reset(true);
 // The old save's fuel is ignored.
 assert.equal(car.kind,'pickup');assert.equal(car.x,5);assert.ok(!('fuel' in car));assert.deepEqual(car.damage,[0,0,0,0]);
 assert.equal(v.truck.userData.kind,'pickup');
 assert.ok(fleet.slice(1).every(s=>s.damage.every(d=>d===0)),'others parked as new');
 console.log('Vehicles: placement, entering, handling, impacts, run-over and save/load passed.');
}
vm.runInContext('('+scenarios.toString()+')()',context,{filename:'vehicle-scenarios.js'});
