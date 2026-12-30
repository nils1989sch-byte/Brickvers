'use strict';
// node tests/fire.cjs — grenades, molotovs and how fire spreads, parked wrecks
// that give way to a vehicle, and the way the map finds along the roads.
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
 innerWidth:1440,innerHeight:900,getComputedStyle:()=>({display:'none'}),requestAnimationFrame(){},
 atob,setTimeout,Image:class{decode(){return Promise.resolve();}}
});
vm.runInContext('window=globalThis',context);
// Whether flames jump over is a matter of luck: the same luck in every run.
vm.runInContext('{let q=77;Math.random=()=>{q=q+0x6D2B79F5|0;let t=Math.imul(q^q>>>15,1|q);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}',context);
for(const name of ['autos-data','autos','roads','terrain','actors','materials','flora','props','houses','interiors','wild','county','stairs','places','borders','mall','gamepad','input','deform','physics','fx','blaze','toss','parked','horde','gore','lake','climb','map','play']){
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
 if(typeof homeStart!=='undefined')homeStart=false;
 Parked.init(county);Toss.init(county);bind();reset();
 const dt=1/60,quiet=()=>{for(const e of enemies)v.scene.remove(e.m);enemies.length=0;};
 const run=(n,f)=>{for(let i=0;i<n;i++){Toss.step(dt);Parked.step(dt);f?.(i);}};

 // 1. Boxes: standing free, beside the way, and walking into one fills the hand.
 assert.ok(Toss.caches.length>60,'enough boxes: '+Toss.caches.length);
 const box=Toss.caches.find(c=>!c.home&&abs(c.y-county.walkY(c.x,c.z))<.4&&land(c.x,c.z));
 const had=player[box.kind];quiet();player.x=box.x;player.z=box.z;player.yaw=0;run(1);
 assert.ok(player[box.kind]>had,'the box gives '+box.kind);
 const more=player[box.kind];run(5);assert.equal(player[box.kind],more,'a box is empty after that');

 // 2. A molotov: flies, breaks, runs over the snow, dies down again.
 const open=(()=>{for(let x=20;x<400;x+=7)for(let z=30;z<200;z+=7){let ok=true;for(let a=-11;a<=11&&ok;a+=2.2)for(let b=-11;b<=11&&ok;b+=2.2)ok=county.valid(x+a,z+b,.6)&&!(county.bucket(x+a,z+b,false)?.flora||[]).some(f=>isTree(f.type)&&hypot(f.x-x,f.z-z)<13);if(ok)return {x,z};}})();
 assert.ok(open,'an open field');
 Object.assign(player,{x:open.x-8,z:open.z,yaw:Math.PI/2,molotov:2,frag:2,hp:100,inv:0});county.up=null;
 Toss.throwAt({x:open.x,z:open.z,y:ground(open.x,open.z)},'molotov');
 assert.equal(player.molotov,1);
 let most=0,first=0,reach=0;
 run(150,i=>{if(Blaze.cells.length&&!first)first=Blaze.cells.length;most=max(most,Blaze.cells.length);});
 for(const c of Blaze.cells)reach=max(reach,hypot(c.x-open.x,c.z-open.z));
 console.log('Molotov: '+first+' burning cells at the impact, '+most+' after 2.5 s, reach '+reach.toFixed(1)+' m');
 assert.ok(first>0&&most>first*1.8,'the fire spreads');assert.ok(reach>1.6&&reach<5,'and stays a pool: '+reach);
 assert.ok(Blaze.hot(open.x,open.z,ground(open.x,open.z)),'the middle is hot');
 run(60*16);assert.equal(Blaze.cells.length,0,'the fire burns out');

 // 3. Trees and wrecks catch fire, a wreck blows up.
 const tree=[...county.blocks.values()].flatMap(b=>b.flora).find(f=>f.type===0&&county.valid(f.x+1.2,f.z,.3)&&roadDist(f.x,f.z)>9);
 player.x=tree.x+20;player.z=tree.z;
 Blaze.ignite(tree.x+.4,ground(tree.x,tree.z),tree.z,10);run(60*2);assert.ok(tree.burnt,'the tree burns');
 run(60*18);assert.ok(tree.tint<-1,'and is charred');Blaze.clear();
 const lone=Parked.list.find(s=>s.spec.hl<3&&Parked.near(s.x,s.z,14).length===1&&!fleet.some(f=>hypot(f.x-s.x,f.z-s.z)<20)&&county.valid(s.x+sin(s.yaw)*7,s.z+cos(s.yaw)*7,1.4)&&county.valid(s.x-sin(s.yaw)*7,s.z-cos(s.yaw)*7,1.4));
 assert.ok(lone,'a wreck standing alone');
 player.x=lone.x+18;player.z=lone.z;Blaze.ignite(lone.x+sin(lone.yaw)*(lone.spec.hl+.5),ground(lone.x,lone.z),lone.z+cos(lone.yaw)*(lone.spec.hl+.5));
 run(60*9);assert.ok(lone.blown,'the wreck explodes');Blaze.clear();

 // 4. The grenade bounces, waits for its fuse and clears a group.
 Object.assign(player,{x:open.x-9,z:open.z,yaw:Math.PI/2,hp:100});quiet();
 Toss.throwAt({x:open.x,z:open.z,y:ground(open.x,open.z)},'frag');const f=Toss.flying[0];
 run(30);assert.equal(Toss.flying.length,1,'still in the air');run(150);assert.equal(Toss.flying.length,0,'gone off');
 assert.ok(hypot(f.x-open.x,f.z-open.z)<3.4,'near the aim');assert.ok(player.hp===100,'nine metres is far enough');

 // 5. A parked car gives way, keeps its new place and its collider moves along.
 Parked.reset();
 const free=(s,k)=>{for(let d=4;d<13;d+=.8)if(!county.valid(s.x+sin(s.yaw)*d*k,s.z+cos(s.yaw)*d*k,1.5))return false;return true;};
 const s=Parked.list.find(s=>s.spec.hl<3&&Parked.near(s.x,s.z,16).length===1&&free(s,1)&&free(s,-1)&&abs(ground(s.x+sin(s.yaw)*12,s.z+cos(s.yaw)*12)-ground(s.x-sin(s.yaw)*12,s.z-cos(s.yaw)*12))<1.6);
 assert.ok(s,'a car to push');const at={x:s.x,z:s.z};
 assert.ok(!county.valid(at.x,at.z,.3),'it is solid for somebody walking');
 mount(fleet.find(o=>o.kind==='pickup'));driving=true;Object.assign(car,{x:s.x-sin(s.yaw)*10,z:s.z-cos(s.yaw)*10,yaw:s.yaw,vx:0,vz:0,spin:0,speed:0});
 pressed.add('KeyW');for(let i=0;i<240;i++){drive(dt);coast(dt);Parked.step(dt);}pressed.clear();
 const gone=hypot(s.x-at.x,s.z-at.z);console.log('Parked car pushed '+gone.toFixed(1)+' m, own speed '+hypot(car.vx,car.vz).toFixed(1)+' m/s');
 assert.ok(gone>2,'the wreck moves');assert.ok(!overlap(car,s)||overlap(car,s).depth<.35,'bodies stay apart');
 assert.ok(!county.valid(s.x,s.z,.3),'solid at its new place');if(gone>5)assert.ok(county.valid(at.x,at.z,.3)||overlap(car,{...s,...at}),'free where it stood');
 const kept=Parked.save();assert.ok(kept.length>=1);const now=[s.x,s.z];Parked.reset();assert.ok(hypot(s.x-at.x,s.z-at.z)<.01,'back in place for a new game');
 Parked.load(JSON.parse(JSON.stringify(kept)));assert.ok(hypot(s.x-now[0],s.z-now[1])<.02,'the save keeps it');Parked.reset();driving=false;

 // 6. The way follows the roads and offers others.
 const r=Route.find({x:8,z:11},{x:-756,z:300}),straight=hypot(764,289);
 console.log('Route to Millbrook: '+r.main.len.toFixed(0)+' m ('+straight.toFixed(0)+' m as the crow flies), others '+r.alts.map(a=>a.len.toFixed(0)));
 assert.ok(r.main.len>=straight&&r.main.len<straight*1.8);assert.ok(r.alts.length&&r.alts.every(a=>a.len>=r.main.len*.95));
 let off=0;for(const [x,z] of r.main.pts.slice(1,-1))if(roadDist(x,z)>1)off++;assert.equal(off,0,'every point lies on a road');
 for(const [n,x,z] of places){const w=Route.find({x:0,z:0},{x,z},false).main;assert.ok(w.len<hypot(x,z)*3.3+220,n+' '+w.len);}
 console.log('Fire: boxes, molotov, spreading, trees, wrecks, grenade, pushing and routes passed.');
}
vm.runInContext('('+scenarios.toString()+')()',context);
