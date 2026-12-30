// The larger county: road network, jam, landmarks, pressure by day.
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
// 1. Roads: gentle enough to drive, never in the water, all one network.
for(const r of Roads.list){
 let last=null,steep=0;
 Roads.walk(r,4,(x,z)=>{
  const h=ground(x,z);
  if(x>WORLD.x0&&abs(z)<996)assert(land(x,z),r.name+' under water at '+[x,z]);
  assert(roadDist(x,z)<=(r.cls===2?2.01:r.cls===3?1.21:.02),r.name+' centre');
  if(last!=null)steep=max(steep,abs(h-last)/4);last=h;
 });
 assert(steep<.28,r.name+' too steep: '+steep);
}
const bends=Roads.list.filter(r=>{let turn=0,p=null;Roads.walk(r,10,(x,z,yaw)=>{if(p!=null)turn+=abs(wrap(yaw-p));p=yaw;});return turn>.7;});
assert(bends.length>=20,'most roads wind: '+bends.length);
{ // flood over the network by touching distance
 const seen=new Set([0]),q=[0];
 for(const i of q)Roads.list.forEach((r,j)=>{
  if(seen.has(j))return;
  const a=Roads.list[i],touch=(s,t)=>[s.path[0],s.path[s.path.length-1]].some(([x,z])=>{const n=Roads.project(t,x,z);return hypot(n[0]-x,n[1]-z)<(s.cls===3&&t.cls===1?11:.6);});
  let cross=touch(a,r)||touch(r,a);
  if(!cross)Roads.walk(r,3,(x,z)=>{if(!cross){const n=Roads.project(a,x,z);if(hypot(n[0]-x,n[1]-z)<2.2)cross=true;}});
  if(cross){seen.add(j);q.push(j);}
 });
 assert.equal(seen.size,Roads.list.length,'every road is connected');
}
const scene=new T.Scene(),start=performance.now();
county=new County(scene,false);
console.log('County built in',Math.round(performance.now()-start),'ms ·',Roads.list.length,'roads,',Math.round(Roads.list.reduce((s,r)=>s+r.len,0)/100)/10,'km,',county.jamCars,'cars in the jam');
// 2. The jam is dense, yet a car gets through both carriageways.
assert(county.jamCars>250);
{
 const road=Roads.byName('Interstate 95'),rows=[];
 Roads.walk(road,.7,(x,z,yaw)=>{if(x>-1360&&z>-964&&z<WORLD.z1-6)rows.push([x,z,yaw]);},0,road.len);
 const W=18,free=(i,k)=>{const [x,z,yaw]=rows[i],o=(k-W)*.8;return county.valid(x+cos(yaw)*o,z-sin(yaw)*o,1.0);};
 const seen=new Set(),q=[];let far=0;
 for(let k=0;k<=2*W;k++)if(free(0,k)){seen.add(k);q.push([0,k]);}
 for(const [i,k] of q){far=max(far,i);
  for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){const n=i+a,m=k+b,id=n*64+m;if(n<0||n>=rows.length||m<0||m>2*W||seen.has(id)||!free(n,m))continue;seen.add(id);q.push([n,m]);}}
 assert(far>rows.length-3,'a car passes the whole jam, got to '+(far*.7|0)+' of '+(rows.length*.7|0)+' m near '+rows[far].slice(0,2).map(Math.round));
}
// 3. Landmarks stand clear of the lanes; every home has its door free.
assert.equal(county.halls.length,2);assert.equal(county.perches.length,1);
for(const h of county.houses)assert(roadDist(h.x,h.z)>9,'house on the road at '+[h.x,h.z]);
assert(county.items.every((d,i)=>d.id===i&&(d.roof||county.valid(d.x,d.z,.33))),'supplies free');
const far=county.items.filter(d=>d.x<-600||abs(d.z)>600).length;assert(far>60,'supplies in the new land '+far);
// 4. Pressure rises by the day and is capped.
v={hero:Actors.person(),truck:Actors.truck(),settle(){},motes:[],scene,spray(){},paint(){},torch:new T.PointLight(),snow:{clear(){},stamp(){}}};
reset();Daycycle.days=0;
const p={x:-200,z:60},c=[0,1,2,3,10].map(d=>{Daycycle.days=d;return crowd(p);});
console.log('Zombies around the player by day 1, 2, 3, 4, 11:',c.join(', '));
assert(c[0]<c[1]&&c[1]<c[2]&&c[2]<c[3]&&c[4]<=88);
// 5. The mall is occupied on the first visit and again the next morning.
Daycycle.days=0;fresh.clear();for(const e of enemies)scene.remove(e.m);enemies=[];
const mall=county.halls[0],by={x:mall.x,z:mall.z+60};lurkers(by);
const n=enemies.filter(e=>e.hall&&county.roomAt(e.x,e.z)===mall).length;assert(n>=20,'mall crowd '+n);
lurkers(by);assert.equal(enemies.filter(e=>e.hall).length,n,'only once a day');
Daycycle.days=1;lurkers(by);assert(enemies.filter(e=>e.hall).length>n+20);
// 6. Alerted zombies outside find a gate into the hall.
{
 for(const e of enemies)scene.remove(e.m);enemies=[];mode='play';driving=false;
 Object.assign(player,{x:mall.x,z:mall.z+6,hp:100,inv:99});county.reveal(player.x,player.z,false);
 const e=spawn(mall.x+9,mall.z+mall.hd+9,'runner');assert(e);e.alert=true;
 for(let i=0;i<60*40&&county.roomAt(e.x,e.z)!==mall;i++){Horde.build(enemies);stride(e,1/60,player,dist(e,player));}
 assert.equal(county.roomAt(e.x,e.z),mall,'reaches the inside, at '+[e.x-mall.x,e.z-mall.z]);
}
// 7. A pickup drives through the mall from gate to gate; get out and in inside.
{
 for(const e of enemies)scene.remove(e.m);enemies=[];spawnTimer=1e9;
 const s=fleet.find(o=>o.kind==='pickup');mount(s);driving=true;
 Object.assign(car,{x:mall.x+mall.hw+7,z:mall.z+1,yaw:-Math.PI/2,speed:7,vx:-7,vz:0,spin:0});
 pressed.add('KeyW');let i=0;
 for(;i<120*20&&car.x>mall.x+30;i++)drive(1/120);
 pressed.clear();for(let k=0;k<240;k++){pressed.add('Space');drive(1/120);}pressed.clear();
 assert.equal(county.roomAt(car.x,car.z),mall,'pickup is inside, at '+[car.x-mall.x,car.z-mall.z]);
 mode='play';enter();assert(!driving&&county.roomAt(player.x,player.z)===mall,'steps out inside');
 enter();assert(driving,'and back in');
}
console.log('World: roads, jam, landmarks, daily pressure and mall passed.');
`,context);
