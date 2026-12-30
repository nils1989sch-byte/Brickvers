// Jumping, walkable roofs, Moose Lake, the train wreck and the growing snow.
const fs=require('fs'),vm=require('vm'),assert=require('assert'),THREE=require('../game/world/three.min.js');
const mock=()=>({querySelector:mock,style:{},firstElementChild:{style:{}},addEventListener(){},getContext(){return new Proxy({},{get:(o,k)=>o[k]??(()=>{}),set:(o,k,x)=>(o[k]=x,true)})},append(){},replaceChildren(){},dataset:{},classList:{add(){},toggle(){},remove(){}},focus(){},setAttribute(){}});
const nodes={},g={document:{querySelector:mock,getElementById:id=>nodes[id]??=mock(),createElement:mock,addEventListener(){}},addEventListener(){},
 GameAudio:class{play(){}pause(){}unlock(){}setMuted(){}},DriveAudio:class{update(){}},getComputedStyle:()=>({display:'none'}),
 innerWidth:1440,innerHeight:900,devicePixelRatio:1,Math,console,assert,performance,THREE,localStorage:{getItem(k){return this[k]},setItem(k,x){this[k]=x}},
 Daycycle:{time:12,days:0,set(h){this.time=h}}};
g.location={search:''};g.window=g;const context=vm.createContext(g);
const t0=Date.now();
for(const n of ['roads','terrain','actors','materials','flora','props','houses','interiors','wild','county','stairs','places','borders','mall','gamepad','input','deform','physics','fx','blaze','toss','parked','horde','gore','lake','climb','map','play'])
 vm.runInContext(fs.readFileSync(require.resolve('../game/world/'+n+'.js'),'utf8').replace(/boot\(\);\s*$/,''),context,{filename:n+'.js'});
vm.runInContext(`
const dt=1/60;
v={hero:Actors.person(),truck:Actors.truck(),settle(){},motes:[],scene:new T.Scene(),spray(){},paint(){},torch:new T.PointLight(),snow:{clear(){},stamp(){}}};
county=new County(v.scene,false);reset();
for(const e of enemies)v.scene.remove(e.m);enemies=[];spawnTimer=1e9;mode='play';
const place=(x,z,yaw=0)=>{Climb.off();Object.assign(player,{x,z,yaw,heading:yaw,vx:0,vz:0,tower:false,hp:100,inv:0,dash:0,rest:0});driving=false;};
const keys=k=>{pressed.clear();for(const q of k)pressed.add(q);};
// Runs the player towards a point, which is how a stick would do it.
const run=(n,to,fast=true,each)=>{const old=controls;for(let i=0;i<n;i++){let x=0,z=0;if(to){x=to[0]-player.x;z=to[1]-player.z;const l=hypot(x,z)||1;x/=l;z/=l;}controls=()=>({x,z,sprint:fast});walk(dt);each?.(i);}controls=old;};
const idle=n=>run(n,null);
const open=(()=>{for(let x=-300;x<-100;x+=3)for(let z=150;z<400;z+=3){let ok=roadDist(x,z)>7;for(let a=0;a<26&&ok;a++)ok=county.valid(x+sin(a)*a*.35,z+cos(a)*a*.35,.6);if(ok)return [x,z];}})();
assert(open);
{ // 1. On open ground: up, down, back on the ground; holding jumps higher.
 const leap=hold=>{place(...open);pressed.clear();if(hold)pressed.add('Space');Climb.press();assert(player.air);let top=0,n=0;while(player.air&&n++<200){top=max(top,county.up-ground(player.x,player.z));idle(1);}pressed.clear();assert(county.up==null&&n<70);return top;};
 const small=leap(false),tall=leap(true);
 console.log('Jump:',small.toFixed(2),'m tapped,',tall.toFixed(2),'m held');
 assert(tall>.9&&tall<1.3&&small<tall-.2&&small>.4);
 // A running start carries.
 place(...open);run(30,[open[0]+99,open[1]]);const x=player.x;pressed.add('Space');Climb.press();let n=0;while(player.air&&n++<200)run(1,[open[0]+99,open[1]]);pressed.clear();
 console.log('Running jump',(player.x-x).toFixed(1),'m');assert(player.x-x>2.4);
 save();assert(JSON.parse(localStorage.getItem('frostwache.maine.1')).player);Climb.jump();save();idle(80); // saving midair is fine
}
{ // 2. Indoors: a small hop that stays in the room.
 const h=county.houses[0];place(h.x,h.z);const spot=[];for(let a=0;a<60&&!spot.length;a++){const x=h.x+sin(a)*a*.06,z=h.z+cos(a)*a*.06;if(county.valid(x,z,.4)&&county.roomAt(x,z)===h)spot.push(x,z);}
 place(...spot);assert(indoors()===h);Climb.press();assert(player.air&&indoors()===h);idle(80);assert(!player.air&&county.up==null&&indoors()===h);
}
{ // 3. Every ladder leads up and back down.
 let n=0;
 assert(county.ladders.length>=8,'ladders '+county.ladders.length);
 for(const l of county.ladders){
  assert(county.valid(l.x,l.z,.34),'foot of the ladder is free '+[l.x,l.z]);
  if(nearCar(l.x,l.z))continue;
  place(l.x,l.z,l.yaw);played+=1;assert.equal(Climb.prompt(),'Leiter hinauf');enter();assert(player.hop?.ladder);let i=0;while(player.hop&&i++<400)idle(1);
  assert(abs(county.up-l.y)<.1&&Climb.surface(player.x,player.z)>0,'up '+[l.x,l.z]);assert(!indoors());
  played+=1;assert.equal(Climb.prompt(),'Leiter hinab');enter();i=0;while(player.hop&&i++<400)idle(1);assert(county.up==null&&free1(),'down '+[l.x,l.z]);n++;
 }
 function free1(){return county.valid(player.x,player.z,.3);}
 console.log(n,'ladders climbed both ways');
}
{ // 4. Flat roofs only: each shop has its ladder, a gabled house offers no way up.
 assert.equal(county.roofs.length,4);
 for(const r of county.roofs)assert(county.ladders.some(l=>abs(l.x-r.x)<r.hw+1&&abs(l.z-r.z)<r.hd+1),'ladder at the shop '+[r.x,r.z]);
 for(const h of county.houses)assert(!county.topAt(h.x,h.z),'house roof at '+[h.x,h.z]);
 const h=county.houses[0];
 for(let a=0;a<24;a++){const x=h.x+sin(a*.262)*7.5,z=h.z+cos(a*.262)*6.5;if(!county.valid(x,z,.34)||nearCar(x,z))continue;place(x,z,Math.atan2(h.x-x,h.z-z));for(let k=0;k<4;k++){Climb.press();run(50,[h.x,h.z]);}assert(Climb.above()<2.7);}
}
{ // 5. A high roof edge holds the player back; a jump goes over it. Every roof can be walked.
 const l=county.ladders.find(l=>hypot(l.x+720,l.z+434)<80&&l.x>-720);place(l.tx,l.tz);county.up=Climb.surface(l.tx,l.tz);
 run(60,[l.tx,l.tz+4.5],false);run(400,[l.tx-20,l.tz+4.5],true);assert(county.up>5&&player.x<l.tx-15,'across the mall roof');
 run(500,[l.tx+30,l.tz],true);assert(county.up!=null&&Climb.above()>4,'held at the edge');
 let n=0;while(county.up!=null&&n++<6){Climb.press();for(let i=0;i<150&&(player.air||player.hop);i++)run(1,[player.x+9,player.z]);}
 assert(county.up==null&&county.valid(player.x,player.z,.3)&&player.x>l.tx,'jumped down '+[player.x-l.tx,county.up]);
 // Random parkour around the roofs of Millbrook never gets stuck.
 let seed=11,up=0;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;const L=county.ladders.filter(l=>l.x<-600&&l.x>-900),up2=l=>{place(l.tx,l.tz);county.up=Climb.surface(l.tx,l.tz);};up2(L[0]);
 for(let k=0;k<500;k++){
  const a=rnd()*TAU,to=[player.x+sin(a)*50,player.z+cos(a)*50];
  run(30,to,rnd()<.6,i=>{player.dash-=dt;player.rest-=dt;if(i===5&&rnd()<.5)Climb.press();if(i===15&&rnd()<.1)dodge();});
  if(county.up!=null)up++;else if(rnd()<.12)up2(L[floor(rnd()*L.length)]);
  assert(Number.isFinite(player.x+player.z)&&land(player.x,player.z));
  if(!player.hop&&!player.air){if(county.up==null)assert(county.valid(player.x,player.z,.28)&&!nearCar(player.x,player.z,null,SQUEEZE),'stuck at '+[player.x,player.z,k]);else assert(abs(Climb.surface(player.x,player.z)-county.up)<1.2,'height '+[player.x,player.z,county.up,Climb.surface(player.x,player.z)]);}
 }
 console.log('Parkour: up for',up,'of 500');assert(up>120);
}
{ // 6. Supplies on a roof are out of reach from the ground and collected up there; saved on the roof.
 const d=county.items.find(d=>d.roof&&d.x<-600&&d.x>-900&&d.z>300);assert(d);
 place(d.x,d.z);collect();assert(!d.collected);
 county.up=Climb.surface(d.x,d.z);collect();assert(d.collected);
 county.reveal(player.x,player.z,false);assert(!county.openHouse,'the house below stays closed');
 save();const at=[player.x,player.z];reset(true);assert(hypot(player.x-at[0],player.z-at[1])<.01&&county.up>ground(...at)+3,'loaded on the roof');mode='play';
 assert(county.items[d.id].collected);
}
// 7. Moose Lake: flat ice, reachable, too thin for a parked car.
{
 let lo=99,hi=-99;for(let x=-1380;x<-1280;x+=3)for(let z=535;z<710;z+=3)if(lakeDist(x,z)<-1&&hypot(x-LAKE.ix,z-LAKE.iz)>LAKE.ir+2){const h=ground(x,z);lo=min(lo,h);hi=max(hi,h);}
 assert(hi-lo<.02,'flat ice');assert.equal(district(-1340,610),'Moose Lake');
 const bay=(()=>{for(let x=-1350;x<-1290;x+=2)for(let z=540;z<700;z+=2)if(lakeDist(x,z)<-9&&county.valid(x,z,7))return [x,z];})();assert(bay);
 const sled=fleet.find(s=>s.kind==='sled'&&hypot(s.x+1276,s.z-628)<3);assert(sled,'snowmobile by the lake');
 car=sled;Object.assign(sled,{x:bay[0],z:bay[1],speed:0});driving=true;for(let i=0;i<60*20;i++)Lake.step(dt);assert.equal(Lake.strain,0,'the sled is light');
 const s=fleet.find(s=>s.kind==='sedan'||s.kind==='pickup'),home=[s.x,s.z];car=s;player.hp=100;
 Object.assign(s,{x:bay[0],z:bay[1],speed:14});for(let i=0;i<60*6;i++)Lake.step(dt);assert(driving&&!iceHoles.length,'crossing at speed is possible');
 s.speed=0;let t=0;while(driving&&t<30){Lake.step(dt);t+=dt;}
 console.log('Parked on the ice: through after',t.toFixed(1),'s');assert(!driving&&t<8&&t>1);
 assert(iceHoles.length===1&&!land(...bay)&&player.hp===70);assert(county.valid(player.x,player.z,.3)&&onIce(player.x,player.z));
 assert(!onIce(s.x,s.z),'the vehicle is found again on land');
 Daycycle.days++;Lake.step(dt);assert(!iceHoles.length&&land(...bay),'frozen over next morning');Daycycle.days=0;
}
// 8. The wreck: burning, climbable, the line stays clear of roads and houses.
{
 assert.equal(district(-1316,-40),'Train Wreck');
 assert(county.ladders.filter(l=>l.x<-1290&&l.z<0&&l.z>-140).length>=2,'ladders on the train');
 for(const h of county.houses)assert(railAt(h.x,h.z).d>12);
 for(const r of Roads.list)if(r.cls<2)Roads.walk(r,4,(x,z)=>assert(railAt(x,z).d>8,r.name));
}
// 9. More snow every day, levelling off; roads stay drivable.
{
 let last=-1;const D=[0,1,2,4,8,20].map(d=>{setFreshSnow(snowfallBy(12+24*d));const h=driftDepth(-300,300);assert(h>last&&h<1.5);last=h;return h.toFixed(2);});
 console.log('Snow on open ground, day 1, 2, 3, 5, 9, 21:',D.join(', '),'m');
 assert(+D[4]>+D[0]+.35);assert.equal(driftDepth(...Object.values(Roads.pointAt(Roads.byName('Lake Road'),200)).slice(0,2)),0);setFreshSnow(0);
}
console.log('Jumping, roofs, lake, train and snow passed.');
`,context);
