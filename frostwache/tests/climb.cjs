// Motorway with ramps, the jam, the staged scenes, and climbing.
const fs=require('fs'),vm=require('vm'),assert=require('assert'),THREE=require('../game/world/three.min.js');
const mock=()=>({querySelector:mock,style:{},firstElementChild:{style:{}},addEventListener(){},getContext(){return new Proxy({},{get:(o,k)=>o[k]??(()=>{}),set:(o,k,x)=>(o[k]=x,true)})},append(){},replaceChildren(){},dataset:{},classList:{add(){},toggle(){},remove(){}},focus(){},setAttribute(){}});
const nodes={},g={document:{querySelector:mock,getElementById:id=>nodes[id]??=mock(),createElement:mock,addEventListener(){}},addEventListener(){},
 GameAudio:class{play(){}pause(){}unlock(){}setMuted(){}},DriveAudio:class{update(){}},getComputedStyle:()=>({display:'none'}),
 innerWidth:1440,innerHeight:900,devicePixelRatio:1,Math,console,assert,performance,THREE,localStorage:{getItem(k){return this[k]},setItem(k,x){this[k]=x}},
 Daycycle:{time:12,days:0,set(h){this.time=h}}};
g.window=g;const context=vm.createContext(g);
const t0=Date.now();
for(const n of ['roads','terrain','actors','materials','flora','props','houses','interiors','wild','county','stairs','places','borders','mall','gamepad','input','deform','physics','fx','blaze','toss','parked','horde','gore','lake','climb','map','play'])
 vm.runInContext(fs.readFileSync(require.resolve('../game/world/'+n+'.js'),'utf8').replace(/boot\(\);\s*$/,''),context,{filename:n+'.js'});
vm.runInContext(`
const dt=1/60,I=Roads.byName('Interstate 95');
// 1. Every street that used to end at the interstate now has ramps to it.
assert(Roads.interchanges.length>=13);
for(const e of Roads.interchanges){
 assert(e.ramps.length>=1,'ramp at '+e.road.name);
 for(const r of e.ramps){
  assert(hypot(r.path[0][0]-e.J[0],r.path[0][1]-e.J[1])<.01,'fork');
  const [x,z]=r.path[r.path.length-1],n=Roads.project(I,x,z);
  assert(abs(hypot(n[0]-x,n[1]-z)-10.4)<1.2,r.name+' merges at the shoulder');
  let last=null;Roads.walk(r,2,(a,b,yaw)=>{if(last!=null)assert(abs(wrap(yaw-last))<.6,r.name+' kink');last=yaw;});
 }
}
assert(Roads.rise(...Object.values(Roads.pointAt(I,900)).slice(0,2))>1.9,'embankment');
v={hero:Actors.person(),truck:Actors.truck(),settle(){},motes:[],scene:new T.Scene(),spray(){},paint(){},torch:new T.PointLight(),snow:{clear(){},stamp(){}}};
county=new County(v.scene,false);reset();
// 2. The jam: each lane is filled for most of its length.
assert(county.jamCars>900,'jam '+county.jamCars);
for(const off of [-8.45,-4.75,4.75,8.45]){
 let full=0,n=0;
 Roads.walk(I,2,(x,z,yaw)=>{n++;if(!county.valid(x+cos(yaw)*off,z-sin(yaw)*off,.9))full++;},60,I.len-60);
 assert(full/n>.8,'lane '+off+' filled '+(full/n).toFixed(2));
}
for(const [name,x,z] of spots)assert.equal(district(x,z),name);
assert.equal(spots.filter(s=>!/Tunnel|sperre/.test(s[0])).length,typeof Wild==='undefined'?2:5,'camps found their meadow');
// 3. Climbing.
const place=(x,z,yaw=0)=>{Climb.off();Object.assign(player,{x,z,yaw,vx:0,vz:0,tower:false,hp:100,inv:0,dash:0,rest:0});driving=false;mode='play';};
const settleHop=()=>{let i=0;while(player.hop&&i++<300)walk(dt);assert(!player.hop,'the move ends');};
for(const e of enemies)v.scene.remove(e.m);enemies=[];spawnTimer=1e9;
{ // over a yard fence and back
 const f=county.loose.find(o=>o.kind==='fence'&&o.z>0&&county.valid(o.x,o.z+.8,.34)&&county.valid(o.x,o.z-.8,.34)&&!nearCar(o.x,o.z-.8));assert(f);
 place(f.x,f.z-.75,0);county.move(player,0,.6);assert(player.z<f.z,'the fence still blocks walking');
 played+=1;assert.equal(Climb.prompt(),'Drüberklettern');
 Climb.press();assert(player.hop?.over);settleHop();
 assert(player.z>f.z+.3&&county.up==null&&county.valid(player.x,player.z,.33),'on the other side');
}
const approach=(o,yaw)=>{ // stand beside a surface and look at it
 for(const s of [1,-1])for(const a of [0,.3,-.3]){
  const x=o.x+o.c*s*(o.hw+.75)+o.s*a*o.hl,z=o.z-o.s*s*(o.hw+.75)+o.c*a*o.hl;
  if(county.valid(x,z,.34)&&!nearCar(x,z))return place(x,z,Math.atan2(-o.c*s,o.s*s)),true;
 }
 return false;
};
const all=[...new Set([...county.tops.values()].flat())];
const low=all.find(o=>o.h<1.6&&o.h>1.1&&abs(o.y-ground(o.x,o.z))<.3&&approach(o)),big=all.find(o=>o.h>2.6&&o.h<3.2&&!o.pitch&&abs(o.y-ground(o.x,o.z))<.3&&approach(o));
assert(low&&big);
{ // up onto a car, walk about, down again
 approach(low);Climb.press();settleHop();
 assert(county.up>ground(player.x,player.z)+1,'on the roof');assert(!county.valid(player.x,player.z,.3));
 pressed.add('KeyW');for(let i=0;i<200;i++)walk(dt);pressed.clear();settleHop();
 if(county.up==null)assert(county.valid(player.x,player.z,.3)&&!nearCar(player.x,player.z),'down on free ground');
}
{ // a bus is out of reach: no prompt, no pulling up, a jump ends on the ground
 approach(big);played+=1;assert.equal(Climb.prompt(),'');Climb.press();pressed.add('KeyW');for(let i=0;i<120&&(player.air||player.hop);i++)walk(dt);pressed.clear();
 assert(county.up==null||Climb.above()<2,'not up on the bus');
 approach(low);played+=1;assert.equal(Climb.prompt(),'','a car needs no key: jump');assert(!Climb.go());
 // Nothing bites up there, on a car it does.
 place(big.x,big.z);county.up=Climb.surface(big.x,big.z);
 assert(Climb.above()>2.3,'up at '+Climb.above());
 const bite=()=>{const e=spawn(player.x+2,player.z,'shambler')||spawn(player.x,player.z+3,'shambler');assert(e);Object.assign(e,{x:player.x+1.2,z:player.z,alert:true,cool:-1,stagger:0});player.inv=0;player.hp=100;hostiles(1/600);const hp=player.hp;for(const q of enemies)v.scene.remove(q.m);enemies=[];return hp;};
 assert.equal(bite(),100);
 // Saved and loaded on the roof.
 save();const at=[player.x,player.z];reset(true);
 assert(hypot(player.x-at[0],player.z-at[1])<.01&&county.up!=null,'still up after loading');
 mode='play';approach(low);Climb.press();settleHop();assert(bite()<100,'hands reach a car roof');
}
{ // random scrambling along the jam never leaves the player stuck inside something
 let ups=0,seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
 const p=Roads.pointAt(I,1300);let s=0;for(;s<40&&!county.valid(p.x+s*.4,p.z,.34);s++);place(p.x+s*.4,p.z);
 for(let k=0;k<400;k++){
  pressed.clear();pressed.add(['KeyW','KeyA','KeyS','KeyD'][floor(rnd()*4)]);
  for(let i=0;i<30;i++){player.dash-=dt;player.rest-=dt;if(i===4&&rnd()<.6)Climb.press();walk(dt);}
  if(county.up!=null)ups++;
  if(!player.hop&&!player.air){if(county.up==null)assert(county.valid(player.x,player.z,.3)&&!nearCar(player.x,player.z),'stuck at '+[player.x,player.z,k]);else assert(Climb.surface(player.x,player.z)>0&&abs(Climb.surface(player.x,player.z)-county.up)<1,'height '+[player.x,player.z,county.up]);}
 }
 pressed.clear();assert(ups>40,'time spent up: '+ups);console.log('Scrambling: up for',ups,'of 400 half seconds');
}
console.log('Climb: ramps, jam ('+county.jamCars+' cars), scenes and climbing passed.');
`,context);
