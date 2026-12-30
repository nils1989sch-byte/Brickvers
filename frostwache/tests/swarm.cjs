// Horde mode: a crowd of 1500, piling up against the wall, weapons, car, save.
const fs=require('fs'),vm=require('vm'),assert=require('assert'),THREE=require('../game/world/three.min.js');
const mock=()=>({querySelector:mock,style:{},firstElementChild:{style:{}},addEventListener(){},getContext(){return new Proxy({},{get:(o,k)=>o[k]??(()=>{}),set:(o,k,x)=>(o[k]=x,true)})},append(){},replaceChildren(){},dataset:{},classList:{add(){},toggle(){},remove(){}},focus(){},setAttribute(){}});
const nodes={},g={document:{querySelector:mock,getElementById:id=>nodes[id]??=mock(),createElement:mock,addEventListener(){}},addEventListener(){},
 GameAudio:class{play(){}pause(){}unlock(){}setMuted(){}},DriveAudio:class{update(){}},getComputedStyle:()=>({display:'none'}),
 innerWidth:1440,innerHeight:900,devicePixelRatio:1,Math,console,assert,performance,THREE,localStorage:{getItem(k){return this[k]},setItem(k,x){this[k]=x}},
 Daycycle:{time:12,days:0,set(h){this.time=h}}};
g.location={search:''};g.window=g;const context=vm.createContext(g);
const t0=Date.now();
for(const n of ['roads','terrain','actors','materials','flora','props','houses','interiors','wild','county','stairs','places','borders','mall','gamepad','input','deform','physics','fx','blaze','toss','parked','horde','gore','lake','climb','swarm','play'])
 vm.runInContext(fs.readFileSync(require.resolve('../game/world/'+n+'.js'),'utf8').replace(/boot\(\);\s*$/,''),context,{filename:n+'.js'});
vm.runInContext(`
const dt=1/60;
v={hero:Actors.person(),truck:Actors.truck(),settle(){},motes:[],scene:new T.Scene(),spray(){},paint(){},torch:new T.PointLight(),snow:{clear(){},stamp(){}}};
county=new County(v.scene,false);reset();
redraw=()=>{};
save();const kept=localStorage.getItem('frostwache.maine.1');
let t0=performance.now();Swarm.adapt=false;Swarm.start(1500);console.log('Arena in',Math.round(performance.now()-t0),'ms, barrels',Swarm.barrels.length,'ladders near',county.ladders.filter(l=>hypot(l.x-Swarm.AT.x,l.z-Swarm.AT.z)<30).length);
assert.equal(Swarm.count,1500);assert(county.up>ground(player.x,player.z)+4,'the player starts on the roof');mode='play';
// 1. They come, they pile up, they reach the roof.
let reached=0,worst=0,total=0,n=0;const roof=county.up;
for(let i=0;i<60*75&&!reached;i++){
 player.hp=100;const a=performance.now();Swarm.step(dt);const m=performance.now()-a;worst=max(worst,m);total+=m;n++;
 if(i%600===599)console.log('  '+(i+1)/60+' s: piled',Swarm.piled,'tallest',Swarm.tallest(),'mean ms/frame',(total/n).toFixed(2),'worst',worst.toFixed(1));
 if(i%30===0)Swarm.each((x,y,z,s)=>{if(s===0&&y>roof-.2&&abs(x-player.x)<8&&abs(z-player.z)<6)reached=reached||i/60;});
}
console.log('First one on the roof after',reached,'s with',Swarm.piled,'in the heaps');
assert(reached>8&&reached<70,'they climb onto the roof '+reached);assert(Swarm.tallest()>=6);
// Nobody inside walls, everybody finite.
let bad=0;Swarm.each((x,y,z,s)=>{if(!Number.isFinite(x+y+z)||s<2&&y<ground(x,z)-.3)bad++;});assert.equal(bad,0);
for(let i=0;i<60*12;i++){player.hp=100;player.inv=0;Swarm.step(dt);}
{let up=0;Swarm.each((x,y,z,s)=>{if(s===0&&y>roof-.2)up++;});console.log('On the roof 12 s later:',up);assert(up>=8);player.inv=0;player.hp=100;for(let i=0;i<60&&player.hp===100;i++)Swarm.step(dt);assert(player.hp<100,'they bite up there');}
// 2. Bullets go through several bodies, barrels tear holes.
{const k=player.kills;player.hp=100;for(let i=0;i<40;i++){player.yaw=i*.157;player.cool=0;player.reload=0;player.mag=30;fire();}console.log('40 shots:',player.kills-k,'kills');assert(player.kills>k+25);
 const c=player.kills,p0=Swarm.piled;let m=0,at=null;Swarm.each((x,y,z,s)=>{if(s===1&&y>ground(x,z)+2)at=[x,y,z];});assert(at);Swarm.blast(...at);assert(player.kills-c>=15,'blast '+(player.kills-c));assert(Swarm.piled<p0-15);}
// 3. Down from the roof the heap comes apart and the crowd follows.
{const d=[Swarm.AT.x+30,Swarm.AT.z+22];Climb.off();Object.assign(player,{x:d[0],z:d[1]});const p0=Swarm.near(Swarm.AT.x,Swarm.AT.z,13);for(let i=0;i<60*14;i++){player.hp=100;Swarm.step(dt);}
 let near=0;Swarm.each((x,y,z,s)=>{if(s===0&&hypot(x-d[0],z-d[1])<9)near++;});console.log('Heap',p0,'→',Swarm.near(Swarm.AT.x,Swarm.AT.z,13),'· around the player',near);assert(Swarm.near(Swarm.AT.x,Swarm.AT.z,13)<p0*.35);assert(near>70);}
// 4. A vehicle ploughs through.
{const s=fleet.find(s=>s.kind==='plow');mount(s);driving=true;const k=player.kills;let x=Swarm.AT.x+30,z=Swarm.AT.z+34;Object.assign(car,{x,z,yaw:Math.PI,vx:0,vz:-9,speed:9});for(let i=0;i<60;i++){car.x+=car.vx*dt;car.z+=car.vz*dt;Swarm.step(dt);}console.log('Plough:',player.kills-k,'run over, speed left',hypot(car.vx,car.vz).toFixed(1));assert(player.kills-k>15);driving=false;}
// 5. The save game is untouched; restarting brings everybody back.
save();assert.equal(localStorage.getItem('frostwache.maine.1'),kept);
reset();assert(Swarm.count===1500&&player.kills===0&&player.hp===100&&county.up!=null);
console.log('Horde mode passed.');
`,context);
