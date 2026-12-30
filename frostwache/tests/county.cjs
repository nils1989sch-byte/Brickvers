const fs=require('fs'),vm=require('vm'),assert=require('assert'),THREE=require('../game/world/three.min.js');
const sources=['roads','terrain','actors','materials','flora','props','houses','interiors','wild','county','stairs','places','borders','mall','gamepad','input','deform','physics','fx','blaze','toss','parked','horde','gore','lake','climb','map','play']
 .map(k=>fs.readFileSync(require.resolve('../game/world/'+k+'.js'),'utf8')).join('\n').replace(/boot\(\);\s*$/,'');
const events={},nodes={},listeners={};
function addEventListener(name,fn){
 (listeners[name]??=[]).push(fn);
 events[name]=event=>listeners[name].forEach(handler=>handler(event));
}
const mock=()=>({querySelector:mock,style:{},firstElementChild:{style:{}},addEventListener(key,fn){this[key]=fn},getContext(){return {fillRect(){},strokeRect(){},fillText(){}}},append(){},replaceChildren(){},dataset:{},classList:{add(){},toggle(){},remove(){}},focus(){},setAttribute(){},setPointerCapture(){}});
const globals={
 document:{querySelector:mock,getElementById(id){return nodes[id]??=mock()},createElement:mock,addEventListener},
 addEventListener,
 GameAudio:class {play(name){} pause(){}unlock(){}setMuted(){}},
 DriveAudio:class {update(){}},
 getComputedStyle(){return {display:'none'}},
 innerWidth:1440,innerHeight:900,devicePixelRatio:1,
 Math,console,assert,performance,THREE,localStorage:{getItem(k){return this[k]},setItem(k,v){this[k]=v}},
 events,nodes
};
globals.window=globals;
const tests=`
const scene=new T.Scene();
county=new County(scene,false);
v={hero:Actors.person(),truck:Actors.truck(),settle(){},motes:[],scene,spray(){},paint(){},torch:new T.PointLight(),snow:{clear(){},stamp(){}}};
bind();homeStart=false; // street start, as before the house start
const dt=1/120;
const press=code=>events.keydown({code,preventDefault(){}}),lift=code=>events.keyup({code});
const step=t=>{for(let i=0;i<Math.round(t/dt);i++)if(mode==='play')tick(dt)};
const summary=()=>({mode,driving,pos:[focus().x,focus().z],district:district(focus().x,focus().z),speed:car.speed,hp:player.hp,kills:player.kills});
reset();
console.log('Spawn',summary(),'entry distance',dist(player,car));
press('KeyE');lift('KeyE');assert(driving);
// A clear road: running somebody over nudges the car, and this drive holds no wheel.
const cruise=t=>{for(let i=0;i<t*4;i++){for(let k=enemies.length;k--;)if(Math.hypot(enemies[k].x-car.x,enemies[k].z-car.z)<30&&Math.abs(enemies[k].z-car.z)<3)enemies.splice(k,1);step(.25);}};
press('KeyW');cruise(9.75);console.log('Bridge',summary());assert(bridge(car.x,car.z));
press('KeyM');assert.equal(mode,'map');assert.equal(pressed.size,0);const val=car.x;step(5);assert.equal(car.x,val);press('Escape');assert.equal(mode,'play');
press('KeyW');cruise(14.5);console.log('Beach',summary());assert.equal(district(car.x,car.z),'Cape Haven');step(4);console.log('Water',summary());assert.equal(car.speed,0);lift('KeyW');
let atShore=car.x;press('KeyS');step(1.5);lift('KeyS');console.log('Back out',summary());assert(car.x<atShore-4);press('Space');step(1);lift('Space');press('KeyE');assert(!driving);
console.log('Walk',summary());save();let old=JSON.stringify(summary());reset(true);assert.equal(mode,'ready');begin();assert.equal(old,JSON.stringify(summary()));
console.log('Saved & resumed car + walk.');
reset();press('KeyE');press('KeyW');step(12);events.blur();assert.equal(mode,'pause');assert.equal(pressed.size,0);events.focus();
const beforePause={x:car.x,z:car.z,trip:car.trip};reset(true);assert(driving);assert.equal(mode,'ready');assert.equal(car.speed,0);for(const k in beforePause)assert.equal(car[k],beforePause[k]);
console.log('Save/load driving passed');
reset();press('KeyP');nodes.again.onclick();resume();press('KeyP');nodes.again.onclick();assert.equal(nodes.again.dataset.confirm,'yes');assert.equal(mode,'pause');
`;

const houseChecks=`
reset();
const legacyCount=171,counts=[0,0,0,0];
const oldHouses=36+farms.length,oldItems=legacyCount+oldHouses*3;
assert(county.houses.length>=oldHouses+14,'Millbrook has homes: '+(county.houses.length-oldHouses));
assert(county.items.slice(0,legacyCount).every(d=>!d.home)&&county.items.slice(legacyCount,oldItems).every(d=>d.home),'old supply IDs keep their meaning');
const outdoors=county.items.filter(d=>!d.home&&!d.roof).length;assert(outdoors>legacyCount+20);
let healed=false;
for(const [id,d] of county.items.entries()){
 assert.equal(d.id,id);
 if(d.roof)continue; // roofs: tests/roofs.cjs
 assert(county.valid(d.x,d.z,.33),'Blocked supply '+id);
 counts[d.kind]++;
 if(!d.home){
  player.x=d.x;player.z=d.z;
  if(!healed){player.hp=40;collect();assert.equal(player.hp,75,'a crate heals 35');healed=true;}
  else collect();
  assert(d.collected,'Cannot pick up supply '+id);
 }
}
assert.equal(player.found,outdoors);
// Load an outdoor-only save from before the flashlight and gait changes.
save();
const saveKey='frostwache.maine.1',legacy=JSON.parse(localStorage.getItem(saveKey));
for(const field of ['heading','light','pace','vx','vz'])delete legacy.player[field];
localStorage.setItem(saveKey,JSON.stringify(legacy));
reset(true);
assert(player.light&&Number.isFinite(player.heading));
assert(county.items.every(d=>d.collected===(!d.home&&!d.roof)));

// Flood the actual collision map from the entrance at 10 cm resolution.
// Each reached point links back to the doorway for replay via County.move.
function floorPaths(h){
 const queue=[],seen=new Map();
 function visit(i,j,prev){
  const key=i+101*j;
  if(abs(i)>50||abs(j)>40||seen.has(key))return;
  const x=h.x+i/10,z=h.z+j/10;
  if(!county.valid(x,z,.33))return;
  const p={i,j,x,z,prev};
  seen.set(key,p);queue.push(p);
 }
 visit(0,h.sign*33,null);
 for(const p of queue){
  visit(p.i+1,p.j,p);visit(p.i-1,p.j,p);
  visit(p.i,p.j+1,p);visit(p.i,p.j-1,p);
 }
 for(let i=-45;i<=45;i++)for(let j=-35;j<=35;j++){
  if(!seen.has(i+101*j))assert(!county.valid(h.x+i/10,h.z+j/10,.33),'Isolated floor at '+[h.x,h.z,i,j]);
 }
 return d=>{
  const key=Math.round((d.x-h.x)*10)+101*Math.round((d.z-h.z)*10);
  const path=[];
  for(let p=seen.get(key);p;p=p.prev)path.push(p);
  assert(path.length,'No path to supply '+d.id);
  return path.reverse();
 };
}
function follow(path){
 for(const p of path){
  assert(dist(player,p)<.15);
  county.move(player,p.x-player.x,p.z-player.z);
  assert(dist(player,p)<1e-6,'Collision on route to '+[p.x,p.z]);
 }
}
function throughDoor(h,inward){
 // In the fixed isometric view W+D points due north, S+A due south.
 const dir=inward?-h.sign:h.sign,keys=dir<0?['KeyW','KeyD']:['KeyS','KeyA'];
 keys.forEach(press);
 const dest=h.z+h.sign*(inward?3.3:6.25);
 for(let i=0;i<180&&(dest-player.z)*dir>0;i++)walk(dt);
 keys.forEach(lift);
 assert(abs(player.z-dest)<.05,'Cannot cross doorway of '+[h.x,h.z]);
 assert.equal(county.openHouse===h,inward);
 assert.equal(h.inside.visible,inward);
 assert.equal(h.outside.visible,!inward);
}
for(const h of county.houses){
 const doorZ=h.z+4*h.sign,approach=h.z+6.25*h.sign;
 const supplies=county.items.filter(d=>d.home===h);
 assert.equal(supplies.length,3);
 assert(h.inside.position.equals(h.outside.position));
 assert.equal(h.inside.rotation.y,h.outside.rotation.y);
 assert.equal(h.floor,ground(h.x,h.z)+.55);
 assert.equal(county.walkY(h.x,doorZ),h.floor);
 assert.equal(county.walkY(h.x,approach),ground(h.x,approach));
 assert(!county.valid(h.x,doorZ,1.03),'Truck fits in door');
 assert(!county.valid(h.x+3,doorZ,.33),'Missing front wall');
 assert(!county.clearPath({x:h.x,z:h.z-3*h.sign},{x:h.x,z:h.z-5*h.sign}));
 assert(county.valid(h.x,approach,.33));
 Object.assign(player,{x:h.x,z:approach,vx:0,vz:0});
 county.reveal(player.x,player.z,false);
 showSupplies();
 assert(!items.some(box=>box.visible&&!county.items.some(d=>d.roof&&d.x===box.position.x&&d.z===box.position.z)),'Hidden supplies visible from outside');
 throughDoor(h,true);
 throughDoor(h,false);

 // Repeat with the interact action, then leave via the same door after looting.
 press('KeyE');lift('KeyE');
 assert(!driving&&county.openHouse===h&&h.inside.visible&&!h.outside.visible);
 assert(county.roomAt(player.x,player.z)===h);
 showSupplies();
 const pathTo=floorPaths(h);
 for(const [i,d] of supplies.entries()){
  const [x,z]=h.loot[i],point=h.outside.localToWorld(new T.Vector3(x,.55,z));
  assert(dist(point,d)<1e-6&&abs(point.y-d.y)<1e-6,'Misplaced supply '+d.id);
  assert(county.roomAt(d.x,d.z)===h&&county.walkY(d.x,d.z)===d.y);
  assert(items.some(box=>box.visible&&dist(box.position,d)<1e-6&&box.position.y===d.y));
  const route=pathTo(d);
  follow(route);collect();
  assert(d.collected,'Cannot pick up indoor supply '+d.id);
  follow(route.reverse());
 }
 if(h===county.houses[0]){
  save();reset(true);
  assert(county.openHouse===h&&h.inside.visible&&supplies.every(d=>d.collected));
 }
 press('KeyE');lift('KeyE');
 assert(!driving&&!county.openHouse&&!h.inside.visible&&h.outside.visible);
 assert(!county.roomAt(player.x,player.z)&&county.valid(player.x,player.z,.33));
}
// Halls (mall, bunker): walk in from outside, reach every crate and the find.
for(const h of county.halls){
 const [u,w,nx,nz]=h.doors[0],seen=new Set(),queue=[[h.x+u+nx*2.4,h.z+w+nz*2.4]];
 assert(!county.roomAt(...queue[0])&&county.valid(...queue[0],.33),'open ground before '+h.name);
 const at=(x,z)=>Math.round((x-h.x)*5)+','+Math.round((z-h.z)*5);seen.add(at(...queue[0]));
 for(const [x,z] of queue)for(const [a,b] of [[.2,0],[-.2,0],[0,.2],[0,-.2]]){
  const p=[x+a,z+b],k=at(...p);
  if(seen.has(k)||abs(p[0]-h.x)>h.hw+3||abs(p[1]-h.z)>h.hd+3||!county.valid(...p,.33))continue;
  seen.add(k);queue.push(p);
 }
 const goals=[...county.items.filter(d=>d.home===h),...county.gifts.filter(d=>d.home===h)];
 assert(goals.length>=4);
 for(const d of goals){
  const near=queue.find(p=>hypot(p[0]-d.x,p[1]-d.z)<1.2&&county.clearPath({x:p[0],z:p[1]},d));
  assert(near,'Unreachable in '+h.name+': '+[d.x-h.x,d.z-h.z]);
  Object.assign(player,{x:near[0],z:near[1]});county.reveal(...near,false);
  assert(county.openHouse===h&&h.inside.visible&&!h.outside.visible);
  collect();assert(d.collected||player.gifts.includes(d.id),'Cannot take '+[h.name,d.id]);
 }
}
assert.equal(player.gifts.length,2);assert.equal(magSize(),60);assert.equal(reloadTime(),WEAPONS.rifle.reload/2);
assert.equal(player.found,county.items.filter(d=>!d.roof).length);
// No ammunition to collect, no fuel or food: every crate is a heal kit and a
// count. The magazine reloads from an endless reserve.
assert(!('reserve' in player)&&!('bag' in player)&&!('sp' in player)&&player.mag===magSize());
save();reset(true);
assert.equal(player.gifts.length,2,'finds are saved');
assert.equal(player.found,county.items.filter(d=>!d.roof).length);
assert(county.items.every(d=>d.collected||d.roof));
// Fire lookout: saves from the time of the ladder still stand on the deck.
{
 const p=county.perches[0];Object.assign(player,{x:p.x,z:p.z+1.2,tower:true});save();reset(true);begin();
 assert(!player.tower&&abs(county.standY(player.x,player.z)-p.floor)<.01,'up on the deck');walk(dt);assert(county.perch===p&&player.seen.length>=5);
 save();reset(true);assert(abs(county.up-p.floor)<.01,'saved up there');begin();Object.assign(player,{x:p.x+9,z:p.z+9});county.up=null;walk(dt);assert(!county.perch&&p.top.visible);
}
console.log('Walked into and out of',county.houses.length,'houses. Reached, collected and restored',player.found,'supplies.');
`;


const collisionChecks=`
let n=0,stuck=0,out=[],skate=0,buried=0,clipped=0,fail=[],exitBlocked=0;
reset();enter();let init={...car};
const validCar=(x,z,a)=>{
  const ax=sin(a),az=cos(a);
  for(const f of [-1.76,0,1.76])if(!county.valid(x+ax*f,z+az*f,1.03))return false;
  return true;
};
for(const [x,z] of [[1.1,.48],[-2,27],[9,-4],[7,4],[523,.48],[202,0],[220,1],[190,0],[210,1.7],[210,3.55],[432,0]]){
 for(let heading=0;heading<360;heading+=7.5)for(let turns of [-1,0,1]){
  const yaw=heading*Math.PI/180;
  if(!validCar(x,z,yaw))continue;
  Object.assign(car,init,{x,z,yaw});pressed.clear();pressed.add("KeyW");if(turns)pressed.add(turns>0?"KeyA":"KeyD");
  for(let i=0;i<420;i++){
   drive(dt);if(!car.speed)break;
  }
  if(car.speed)continue;n++;
  const at={...car};
  if(!validCar(car.x,car.z,car.yaw))buried++;
  enter();if(driving)exitBlocked++;else enter();
  const reverse=steer=>{
   Object.assign(car,at);pressed.clear();pressed.add("KeyS");
   if(steer)pressed.add(steer>0?"KeyA":"KeyD");
   for(let j=0;j<90;j++)drive(dt);
   return dist(car,at);
  };
  if(reverse(0)<.1){
   stuck++;
   const ds=max(reverse(-1),reverse(1));
   if(ds<.1){fail.push([x,z,heading,turns,at.x,at.z,at.yaw]);}
  }
 }
}
assert.equal(fail.length+buried+exitBlocked,0,JSON.stringify({fail,buried,exitBlocked}));
// Lamp posts snap on a hard hit, stop blocking, go dark and stand again on a new game.
county.restorePosts();assert(!county.valid(-5.5,6.4,.33));
{const lit=county.lamps.length,post=county.knock(-5.5,6.4,1,0,15);assert(post);assert(county.valid(-5.5,6.4,.33));
 for(let i=0;i<240;i++)county.topple(1/120);assert(post.angle>1.3&&county.lamps.length===lit-1&&post.lamp.broken);
 county.restorePosts();assert(!county.valid(-5.5,6.4,.33)&&county.lamps.length===lit&&post.angle===0);}
assert(!county.valid(-5.5,6.4,.33));assert(!county.valid(87,-6.9,.33));console.log({n,stuck,danger:fail.length,buried,exitBlocked,first:fail.slice(0,5)});
console.log("lamp base solid? ", !county.valid(-5.5,6.4,.33), "sign solid? ",!county.valid(87,-6.9,.33),"mailbox solid? ", !county.valid(-3.6,-6.14,.33));
`;
vm.runInNewContext(sources+tests+houseChecks+collisionChecks,globals);
