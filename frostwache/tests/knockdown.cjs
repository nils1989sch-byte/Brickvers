'use strict';
// node tests/knockdown.cjs — plough banks in the deep-snow field and street
// furniture that the plough and heavy vehicles knock over.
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
 if(typeof homeStart!=='undefined')homeStart=false;
 const dt=1/120;
 reset();
 const quiet=()=>{for(const e of enemies)v.scene.remove(e.m);enemies.length=0;};

 // 1. Plough banks are snow: tall beside the town lanes, nothing on them.
 let banked=0,checked=0,tallest=0;
 for(let x=-80;x<=80;x+=2)for(const s of [-1,1]){
  if(Math.hypot(x-1.1,s*7-.48)<13)continue;
  let top=0;for(let d=4.5;d<=10;d+=.25)top=max(top,v.snow.cover(x,s*d));
  checked++;if(top>.5)banked++;tallest=max(tallest,top);
  for(let d=0;d<=4.4;d+=.2)assert.ok(v.snow.cover(x,s*d)<.03,'snow on the lane at '+x+','+d);
 }
 console.log('Town banks: '+banked+' of '+checked+' kerb samples above 0.5 m, tallest '+tallest.toFixed(2)+' m');
 assert.ok(banked/checked>.6,'banks line the town kerbs');
 assert.ok(tallest>1&&tallest<1.9,'bank height '+tallest);
 // Banks are not solid: walkers and cars enter them, a boot sinks to half a metre.
 const spot=(()=>{for(let x=20;x<80;x+=.5){const d=[...Array(25)].map((_,i)=>5+i*.2).find(d=>v.snow.cover(x,d)>.9);if(d)return {x,z:d};}})();
 assert.ok(spot,'a deep bank south of the main street');
 assert.ok(county.valid(spot.x,spot.z,.33),'bank does not block');
 const cover=v.snow.cover(spot.x,spot.z);
 assert.ok(Math.abs(v.snow.floorAt(spot.x,spot.z)-(cover-.5))<1e-9,'boot sinks into the bank');

 // 2. Vehicles: helpers.
 const vehicle=(kind,x,z,yaw,speed)=>{
  const s=fleet.find(o=>o.kind===kind);mount(s);driving=true;
  Object.assign(car,{damage:[0,0,0,0],lights:[true,true],x,z,yaw,speed,vx:sin(yaw)*speed,vz:cos(yaw)*speed,spin:0,ax:0,ay:0,turn:0,roll:0,pitch:0,rollV:0,pitchV:0,slip:0});
  return car;
 };
 const pick=(kind,test=()=>true)=>county.loose.find(o=>o.kind===kind&&abs(o.x)<160&&min(abs(o.z),abs(abs(o.x)-82))<9&&test(o));
 // Bins stand beside the houses where no car fits; carry one to the kerb
 // (a free spot in front of a lot) for the test.
 const kerb=o=>{
  for(let x=-70;x<70;x+=.5){
   const z=7.2;
   if(!county.valid(x,z,1.4)||!county.valid(x,z-4,1.4))continue;
   o.x=x;o.z=z;o.rects=[{x,z,w:.36,d:.36}];o.y=ground(x,z);
   for(const b of o.blocks){Object.assign(b,{x,z,w:.36,d:.36});b.orig={x,z,w:.36,d:.36};}
   o.obj.position.set(x,o.y,z);
   for(const k of county.loose)if(k!==o&&k.blocks.some(b=>o.blocks.includes(b)))k.blocks=[];
   return o;
  }
 };
 // Drive straight at a prop from the lane, throttle held. Returns the speed
 // just before and after the frame it fell.
 const ram=(kind,o,speed,steps=480,gas=true)=>{
  county.restorePosts();quiet();
  const s=Math.sign(o.z),yaw=s>0?0:Math.PI;
  vehicle(kind,o.x,o.z-s*(spec(fleet.find(q=>q.kind===kind)).hl+3.2),yaw,speed);
  pressed.clear();if(gas)pressed.add('KeyW');
  let before=hypot(car.vx,car.vz),after=null,minSpeed=before;
  for(let i=0;i<steps;i++){
   const was=hypot(car.vx,car.vz);
   drive(dt);county.topple(dt);
   minSpeed=min(minSpeed,hypot(car.vx,car.vz));
   if(o.down&&after===null){before=was;after=hypot(car.vx,car.vz);}
   if(after!==null&&i>60)break;
  }
  pressed.clear();
  return {before,after,minSpeed};
 };

 // 3. The plough drives through a stop sign, a hydrant and a bin.
 for(const kind of ['stop','hydrant','can']){
  const o=kind==='can'?kerb(county.loose.find(o=>o.kind==='can')):pick(kind);assert.ok(o,'a '+kind+' in town');
  const {before,after}=ram('plow',o,6);
  assert.ok(o.down,'plough knocks over the '+kind);
  const loss=(before-after)/before;
  console.log('Plough through '+kind.padEnd(7)+' at '+(before*3.6).toFixed(0)+' km/h loses '+(loss*100).toFixed(1)+' %');
  assert.ok(loss<.1,kind+' must not stop the plough ('+loss+')');
  for(const b of o.blocks)assert.ok(b.x>1e8||b.w<=.4,kind+' collider released');
  // It tumbles and comes to rest lying down, away from its base.
  for(let i=0;i<120*6&&o.body;i++)county.topple(dt);
  assert.equal(o.body,null,kind+' settles');
  const up=new T.Vector3(0,1,0).applyQuaternion(o.obj.quaternion).y;
  const moved=hypot(o.obj.position.x-o.x,o.obj.position.z-o.z);
  console.log('  '+kind+' lies '+moved.toFixed(1)+' m away, tilt '+(Math.acos(clamp(up,-1,1))*180/Math.PI).toFixed(0)+'°');
  assert.ok(moved>.5,kind+' thrown aside');
  assert.ok(up<.6||moved>1.5,kind+' toppled or thrown');
  assert.ok(o.obj.position.y>ground(o.obj.position.x,o.obj.position.z)-1.2&&Number.isFinite(o.obj.position.y),kind+' above ground');
 }
 // A lamp post goes down in front of the plough as well.
 {
  const p=county.posts.find(p=>abs(p.x)<80&&abs(p.z)<7);
  county.restorePosts();
  vehicle('plow',p.x,p.z-Math.sign(p.z)*6,p.z>0?0:Math.PI,6);pressed.add('KeyW');
  const s=Math.sign(p.z),hl=spec(car).hl;
  let min0=6;for(let i=0;i<240&&car.z*s<p.z*s-hl+1.5;i++){drive(dt);county.topple(dt);min0=min(min0,hypot(car.vx,car.vz));}
  pressed.clear();
  assert.ok(p.t>=0,'plough snaps the lamp post');assert.ok(min0>4,'and keeps going '+min0);
 }

 // 4. A light car bounces off a hydrant but sweeps cones and bins aside.
 {
  const o=pick('hydrant');
  const {minSpeed}=ram('sedan',o,9,240);
  assert.ok(!o.down,'a sedan does not knock over a hydrant');
  assert.ok(minSpeed<1,'the sedan is stopped by the hydrant ('+minSpeed+')');
  console.log('Sedan into hydrant at 32 km/h: hydrant stands, sedan stopped (min '+minSpeed.toFixed(2)+' m/s)');
  const can=county.loose.find(o=>o.kind==='can'&&o.x===o.rects[0].x&&abs(o.z-7.2)<1e-9);
  ram('sedan',can,7);
  assert.ok(can.down,'a sedan knocks a bin over');
  const cone=pick('cone');
  ram('sedan',cone,7);
  assert.ok(cone.down,'a sedan knocks a cone over');
 }
 // 5. Heavy vehicles: a pickup needs about 25 km/h for a hydrant.
 {
  // One with a clear run-up: no parked car or bank across the bonnet's path.
  const o=pick('hydrant',o=>{const s=Math.sign(o.z);for(let k=2;k<8;k+=.5)if(!county.valid(o.x,o.z-s*k,1.04)||nearCar(o.x,o.z-s*k)||v.snow.depthAt(o.x,o.z-s*k)>.25)return false;return true;});
  ram('pickup',o,5,240,false);
  assert.ok(!o.down,'slow pickup does not topple the hydrant');
  const {before,after}=ram('pickup',o,12);
  assert.ok(o.down,'a fast pickup topples the hydrant');
  console.log('Pickup through hydrant at '+(before*3.6).toFixed(0)+' km/h loses '+((before-after)/before*100).toFixed(1)+' %');
  assert.ok(after>before*.7,'the pickup carries on');
 }
 // 6. Mailboxes, yard fences and road signs belong to tier 1.
 for(const kind of ['mailbox','fence','sign','sawhorse','cone'])assert.ok(county.loose.some(o=>o.kind===kind),kind+' is knockable');

 // 7. The plough clears a bank: drive along it, the snow is gone behind the blade.
 {
  county.restorePosts();quiet();
  const z=spot.z,x0=spot.x-12;
  let deep=0;for(let x=x0+4;x<x0+10;x+=.5)deep+=v.snow.depthAt(x,z);
  vehicle('plow',x0,z,Math.PI/2,4);pressed.add('KeyW');
  for(let i=0;i<120*5;i++){drive(dt);county.topple(dt);}
  pressed.clear();
  assert.ok(car.x>x0+12,'plough runs along the bank ('+car.x.toFixed(1)+')');
  let left=0;for(let x=x0+4;x<x0+10;x+=.5)left+=v.snow.depthAt(x,z);
  console.log('Bank under the blade: '+(deep/12).toFixed(2)+' m before, '+(left/12).toFixed(2)+' m after the plough');
  assert.ok(deep/12>.5&&left/12<.15,'plough clears the bank');
 }

 // 8. Everything stands again on a new game.
 reset();
 assert.ok(county.loose.every(o=>!o.down&&!o.body),'all props restored');
 assert.ok(county.loose.every(o=>o.blocks.every(b=>b.x===b.orig.x&&b.w===b.orig.w)),'colliders restored');
 assert.ok(!county.valid(pick('hydrant').x,pick('hydrant').z,.33),'hydrant solid again');
 console.log('Knockdown: banks, plough, hydrant, signs, bins, lamps and restore passed.');
}
vm.runInContext('('+scenarios.toString()+')()',context);
