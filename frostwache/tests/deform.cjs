'use strict';
// node tests/deform.cjs — localised body deformation (deform.js): dents where
// the hit lands, bounded depth, accumulation, lamps and glass, vehicle against
// vehicle (parked ones too), save and load replay, snowed-in cars.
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
 // Offsets of every registered vertex from its rest position.
 const offsets=st=>{
  const out=[];
  for(const p of st.list){
   const a=p.m.geometry.attributes.position.array;
   for(let i=0;i<a.length;i+=3)out.push({x:p.rest[i],y:p.rest[i+1],z:p.rest[i+2],dx:a[i]-p.rest[i],dy:a[i+1]-p.rest[i+1],dz:a[i+2]-p.rest[i+2],kind:p.kind[i/3],lamp:p.lamp,m:p.m});
  }
  return out;
 };
 const moved=o=>Math.hypot(o.dx,o.dy,o.dz);
 const mean=(list,f)=>list.reduce((s,o)=>s+f(o),0)/Math.max(1,list.length);

 // 1. A front-left hit dents the front left, not the rear right.
 for(const kind of ['sedan','wagon','suv','police','pickup']){
  const m=Actors.vehicle(kind,0),st=m.userData.deform,S=Actors.VEHICLES[kind];
  assert.ok(st&&!st.ready&&st.meshes.length>=4,kind+' registers its body with deform.js');
  const hit=Deform.contact(S,S.hl,0,-1,S.h*.5,S.hw*.6);
  assert.ok(hit.z>S.hl*.9&&hit.x>S.hw*.5,kind+' contact on the front-left corner');
  m.userData.crush(hit.x,hit.y,hit.z,hit.dx,hit.dz,.5);
  const all=offsets(st);
  assert.ok(all.every(o=>Number.isFinite(o.dx+o.dy+o.dz)),kind+' no NaN');
  const fl=all.filter(o=>o.z>S.hl*.6&&o.x>S.hw*.3),rr=all.filter(o=>o.z<-S.hl*.6&&o.x<-S.hw*.3),fr=all.filter(o=>o.z>S.hl*.6&&o.x<-S.hw*.5);
  const a=mean(fl,moved),b=mean(rr,moved),c=mean(fr,moved);
  console.log(kind.padEnd(7),'front-left',a.toFixed(3),'front-right',c.toFixed(3),'rear-right',b.toFixed(3));
  assert.ok(a>.05,kind+' front left is visibly dented');
  assert.ok(b<1e-6,kind+' rear right untouched');
  assert.ok(a>3*c,kind+' the struck corner moves more than the other front corner');
  // Pushed backwards (into the body), on average.
  assert.ok(mean(fl.filter(o=>moved(o)>.02),o=>-o.dz)>.03,kind+' pushed into the body');
  // The left headlamp lens is smashed (dark), the right one is not.
  const lamps=all.filter(o=>o.lamp&&o.z>0);
  const dark=o=>{const c=o.m.geometry.attributes.color.array;const i=all.filter(q=>q.m===o.m).indexOf(o)*3;return c[i]+c[i+1]+c[i+2]<.4;};
  assert.ok(lamps.some(o=>o.x>0&&dark(o)),kind+' left headlamp broken');
  assert.ok(!lamps.some(o=>o.x<-S.hw*.3&&dark(o)),kind+' right headlamp intact');
 }

 // 2. Depth is bounded, hits accumulate, nothing passes through the cabin.
 {
  const m=Actors.vehicle('sedan',1),st=m.userData.deform,S=Actors.VEHICLES.sedan;
  const side=Deform.contact(S,0,-1,0,S.h*.5);
  m.userData.crush(side.x,side.y,side.z,side.dx,side.dz,.12);
  const one=Math.max(...offsets(st).map(moved));
  m.userData.crush(side.x,side.y,side.z,side.dx,side.dz,.12);
  const two=Math.max(...offsets(st).map(moved));
  assert.ok(two>one*1.3,'a second hit on the same spot dents deeper ('+one.toFixed(3)+' → '+two.toFixed(3)+')');
  for(let i=0;i<40;i++)m.userData.crush(side.x,side.y+(i%3-1)*.1,side.z+(i%5-2)*.2,side.dx,side.dz,1.2);
  const cap=.33*S.dent;
  const all=offsets(st);
  assert.ok(all.every(o=>Number.isFinite(o.dx+o.dy+o.dz)),'no NaN after 40 hard hits');
  const deepest=Math.max(...all.map(o=>-o.dx));
  console.log('side: first',one.toFixed(3),'second',two.toFixed(3),'after 42 hits',deepest.toFixed(3),'cap',cap.toFixed(3));
  assert.ok(deepest<=cap+1e-4,'inward depth capped');
  assert.ok(Math.max(...all.map(moved))<=cap*1.2+1e-4,'total offset capped');
  // The struck (+x) side never crosses the car's centre line.
  assert.ok(all.filter(o=>o.x>.3).every(o=>o.x+o.dx>0),'no vertex pushed through the cabin');
  // Side windows crack on the struck side.
  assert.ok(st.cracks.length>0,'side window cracks');
  assert.ok(st.cracks.every(c=>{const a=c.geometry.attributes.position.array;let x=0;for(let i=0;i<a.length;i+=3)x+=a[i];return x>0;}),'cracks on the struck side');
  m.userData.restore();
  assert.ok(offsets(st).every(o=>moved(o)===0)&&st.cracks.length===0,'restore returns the pristine body');
 }

 // 3. In the game: drive into a parked car; both bodies dent at the contact.
 const scene=new T.Scene();
 county=new County(scene,false);
 v={hero:Actors.person(),truck:Actors.truck(),scene,torch:new T.PointLight(),snow:new Snowpack(),
  settle(m,x,z,yaw){m.position.set(x,county.walkY(x,z),z);m.rotation.y=yaw},
  motes:[],spray(){},paint(){},target:new T.Vector3(),shake(){}};
 bind();
 homeStart=false; // street start by the pickup; the house start is checked separately
 const dt=1/120;
 reset();
 // Snowed-in cars from the decoration are now part of the fleet.
 const snowed=fleet.filter(s=>s.id.startsWith('snow:'));
 console.log('Snowed-in drivable cars',snowed.length,snowed.map(s=>s.kind).join(','));
 assert.ok(snowed.length>=15,'snowed-in cars in Pinebrook, at gas stations and checkpoints are drivable');
 assert.ok(snowed.filter(s=>abs(s.x)<99&&abs(s.z)<82).length>=10,'Pinebrook driveways');
 assert.ok(snowed.some(s=>s.kind==='police'),'checkpoint cruisers');
 // A few cars in the jam on the interstate broke down after the last snowfall.
 assert.ok(snowed.every(s=>s.snow>0||county.parked.some(p=>p.street&&p.x===s.x&&p.z===s.z)),'they carry snow');
 assert.ok(!garage.has(snowed.at(-1).id)||abs(snowed.at(-1).x)<99,'far models are not built up front');
 const valid=county.valid;county.valid=()=>true;
 const target=fleet.find(s=>s.kind==='wagon'),hitter=fleet.find(s=>s.kind==='suv'&&s!==target);
 mount(hitter);driving=true;
 const fx=-500,fz=-300;
 Object.assign(target,{x:fx+12,z:fz,yaw:0,vx:0,vz:0,spin:0,damage:[0,0,0,0],dents:[]});
 Object.assign(car,{x:fx,z:fz+.9,yaw:Math.PI/2,vx:13,vz:0,spin:0,ax:0,ay:0,damage:[0,0,0,0],dents:[]});
 garage.get(target.id).userData.restore();garage.get(car.id).userData.restore();
 for(let i=0;i<240;i++){drive(dt);coast(dt);}
 county.valid=valid;
 assert.ok(target.dents.length>0&&car.dents.length>0,'both vehicles recorded dents');
 const tst=garage.get(target.id).userData.deform,cst=garage.get(car.id).userData.deform;
 // The SUV came from -x (the wagon's right side, local -x) near the wagon's front half (+z, local).
 const tOff=offsets(tst),right=tOff.filter(o=>o.x<-.4),left=tOff.filter(o=>o.x>.4);
 console.log('parked wagon: right side',mean(right,moved).toFixed(4),'left side',mean(left,moved).toFixed(4),'dent',JSON.stringify(target.dents[0]));
 assert.ok(mean(right,moved)>5*mean(left,moved)+1e-4,'the parked wagon is dented on the side it was hit');
 const cOff=offsets(cst),nose=cOff.filter(o=>o.z>Actors.VEHICLES.suv.hl*.6),tail=cOff.filter(o=>o.z<-Actors.VEHICLES.suv.hl*.6);
 assert.ok(mean(nose,moved)>.003&&mean(tail,moved)<1e-6,'the SUV is dented at the nose, not the tail');

 // 4. Save and load replay the exact deformation.
 const shape=st=>st.list.map(p=>Array.from(p.m.geometry.attributes.position.array));
 const before=[shape(tst),shape(cst)];
 save();
 garage.get(target.id).userData.restore();garage.get(car.id).userData.restore();
 reset(true);
 const after=[shape(garage.get(target.id).userData.deform),shape(garage.get(hitter.id).userData.deform)];
 let worst=0;
 for(let k=0;k<2;k++)before[k].forEach((a,i)=>a.forEach((x,j)=>{worst=max(worst,abs(x-after[k][i][j]));}));
 console.log('replay deviation',worst);
 assert.ok(worst<.003,'load replays the dents');
 assert.ok(fleet.find(s=>s.id===target.id).dents.length===target.dents.length,'dents saved');
 // Old saves without dent records fall back to zone damage dents.
 const old=JSON.parse(localStorage['frostwache.maine.1']);
 for(const f of old.fleet)delete f.dents;delete old.car.dents;
 const w=old.fleet.find(f=>f.id===target.id);w.damage=[0,0,0,.6];
 localStorage['frostwache.maine.1']=JSON.stringify(old);reset(true);
 const legacy=offsets(garage.get(target.id).userData.deform);
 assert.ok(mean(legacy.filter(o=>o.x<-.4),moved)>mean(legacy.filter(o=>o.x>.4),moved),'old save: zone damage dents the right side');

 // 5. Crash into a post off-centre: the dent lands on the nose, on the post's side.
 reset();
 for(const off of [.55,-.55]){
  const s=fleet[0];mount(s);driving=true;
  let px=0,pz=0;
  search:for(let x=-300;x<300;x+=7)for(let z=-300;z<300;z+=7){
   let ok=true;for(let u=-1;u<=12&&ok;u+=1)for(const w of [-2,0,2])ok&&=county.valid(x+u,z+w,1.2);
   if(ok&&!fleet.some(o=>hypot(o.x-x,o.z-z)<20)){px=x;pz=z;break search;}
  }
  assert.ok(px||pz,'open ground for the post');
  const block=county.solid(px,pz,.2,.2);
  garage.get(s.id).userData.restore();s.dents=[];
  // Heading -x: local +x (the left) points to world +z.
  Object.assign(car,{x:px+5,z:pz-off,yaw:-Math.PI/2,vx:-11,vz:0,spin:0,ax:0,ay:0,damage:[0,0,0,0],lights:[true,true]});
  for(let i=0;i<120;i++)drive(dt);
  for(const blk of county.blocks.values())blk.solid=blk.solid.filter(o=>o!==block);
  assert.ok(s.dents.length>0,'the post dented the pickup');
  const h=s.dents[0];
  console.log('post',off>0?'left ':'right','of centre → dent',JSON.stringify(h));
  assert.ok(h[2]>2.2,'front of the body');
  assert.ok(Math.sign(h[0])===Math.sign(off)&&abs(h[0])>.25,'on the side the post stood');
 }

 // 6. Snowed-in car: the load slides off once it is driven.
 {
  const s=snowed[0];mount(s);driving=true;
  const m=garage.get(s.id);
  const cap=m.children[0].children[0].children.find(c=>c.type==='Group'&&c.children.length&&c.children[0].geometry);
  assert.ok(s.snow>0,'starts snowed in');
  Object.assign(car,{speed:3});redraw(.01);
  assert.equal(car.snow,0,'driving off sheds the snow');
  for(let i=0;i<40;i++){clock+=.05;v.truck.userData.animate(car.trip,0,false,0,0,car.trip,clock,true);}
  save();reset(true);
  assert.ok(!fleet.find(o=>o.id===s.id).snow,'shed snow stays off after loading');
 }
 console.log('Deformation: local dents, bounds, accumulation, lamps, glass, vehicle impacts, save/load and snowed-in cars passed.');
}
vm.runInContext('('+scenarios.toString()+')()',context,{filename:'deform-scenarios.js'});
