// Sleepers of lurk.js and the dark, abandoned homes.
const fs=require('fs'),vm=require('vm'),assert=require('assert'),THREE=require('../game/world/three.min.js');
const mock=()=>({querySelector:mock,style:{},firstElementChild:{style:{}},addEventListener(){},getContext(){return new Proxy({},{get:(o,k)=>o[k]??(()=>{}),set:(o,k,x)=>(o[k]=x,true)})},append(){},replaceChildren(){},dataset:{},classList:{add(){},toggle(){},remove(){}},focus(){},setAttribute(){}});
const nodes={},g={document:{querySelector:mock,getElementById:id=>nodes[id]??=mock(),createElement:mock,addEventListener(){}},addEventListener(){},
 GameAudio:class{play(){}pause(){}unlock(){}setMuted(){}},DriveAudio:class{update(){}},getComputedStyle:()=>({display:'none'}),
 innerWidth:1440,innerHeight:900,devicePixelRatio:1,Math,console,assert,performance,THREE,localStorage:{getItem(k){return this[k]},setItem(k,x){this[k]=x}},
 Daycycle:{time:12,days:0,set(h){this.time=h}}};
g.window=g;const context=vm.createContext(g);
const t0=Date.now();
const list=['roads','terrain','actors','materials','flora','props','houses','interiors','wild','county','stairs','places','borders','mall','gamepad','input','deform','physics','fx','blaze','toss','parked','horde','gore','lake','climb','map','lurk','play'];
for(const n of list)
 vm.runInContext(fs.readFileSync(require.resolve('../game/world/'+n+'.js'),'utf8').replace(/boot\(\);\s*$/,''),context,{filename:n+'.js'});
vm.runInContext(`{
const scene=new T.Scene();county=new County(scene,false);
v={hero:Actors.person(),truck:Actors.truck(),settle(m,x,z,yaw){m.position.set(x,county.walkY(x,z),z);m.rotation.set(0,yaw,0);},motes:[],scene,spray(){},paint(){},torch:new T.PointLight(),snow:{clear(){},stamp(){}}};
reset();Daycycle.days=0;mode='play';driving=false;
// 1. Every scene has its places, each on free ground, the same in every game.
const t0=performance.now(),S=Lurk.sites;console.log('Places found in',Math.round(performance.now()-t0),'ms');
const n={};for(const s of S)n[s.kind]=(n[s.kind]||0)+1;console.log(JSON.stringify(n));
for(const [k,m] of [['slump',18],['table',6],['pound',8],['feed',40],['dark',8],['ice',120]])assert(n[k]>=m,k+' '+n[k]);
for(const s of S){
 const [x,z]=s.exit||[s.x,s.z];assert(county.valid(x,z,.3),s.kind+' stands free at '+[x,z]);
 assert.equal(county.roomAt(x,z)||null,s.home||s.hall||null,s.kind+' in the right room');
 if(s.kind==='slump')assert(s.gap>0&&s.gap<.5);
 if(s.kind==='ice')assert(roadDist(s.x,s.z)>6);
}
assert(new Set(S.filter(s=>s.home).map(s=>s.home)).size===S.filter(s=>s.home).length,'one scene per home');
assert(!S.some(s=>s.home===county.houses[0]),'the first house is safe');
assert(!S.some(s=>s.home===county.hut.home),'the hut is safe');
// 2. No home has light: neither lamps, glow nor lit panes.
for(const h of county.houses){assert.equal(h.power,'dark');assert.equal(h.glow.length,0);h.outside.traverse(m=>assert(!m.isMesh||m.material!==Buildings.litMat));}
assert(!county.lamps.some(l=>county.houses.some(h=>hypot(l.x-h.x,l.z-h.z)<7)),'no porch lamp');
// 3. How each of them wakes.
const calm=()=>{for(const e of enemies)scene.remove(e.m);enemies=[];Horde.build(enemies);Lurk.reset();spawnTimer=1e9;Horde.state.timer=1e9;flash=0;player.inv=99;player.hp=100;player.crouch=true;player.low=1;player.pace=0;player.light=false;};
const put=(s,d)=>{ // the player d metres from the place, in the same room
 const r=s.home||s.hall||null;for(let k=0;k<600;k++){const a=k*.61,q=d+k*.002,x=s.x+q*sin(a),z=s.z+q*cos(a);
  if(county.valid(x,z,.3)&&(county.roomAt(x,z)||null)===r&&county.clearPath({x,z},{x:s.exit?s.exit[0]:s.x,z:s.exit?s.exit[1]:s.z})){Object.assign(player,{x,z});county.reveal(-9e3,-9e3,false);county.reveal(x,z,false);return true;}}return false;};
const run=t=>{for(let i=0;i<t*60;i++){clock+=1/60;played+=1/60;hostiles(1/60);}};
const pick=(k,d,f=()=>true)=>{for(const s of S)if(s.kind===k&&f(s)){calm();if(put(s,d)&&Lurk.place(s))return s.e;}assert(0,'no place for '+k);};
for(const k of ['slump','feed','pound']){
 const e=pick(k,4.5,s=>!s.home&&!s.hall);run(3);
 assert(e.sleep&&!e.alert&&!e.sleep.up,k+' does not notice somebody who sneaks');
 const x=e.x,z=e.z;player.crouch=false;player.low=0;player.pace=6;run(.1);
 assert(e.sleep.up>0,k+' hears a runner');player.crouch=true;player.pace=0;run(2.5);
 assert(!e.sleep&&e.alert,k+' is awake');run(1);assert(hypot(e.x-x,e.z-z)>.3||dist(e,player)<1.3,k+' comes');
}
{ // under the table: noise leaves him cold, a step too close does not
 const e=pick('table',3.2);player.crouch=false;player.low=0;player.pace=6;run(1.5);assert(e.sleep&&!e.sleep.up,'plays dead');
 const y=threatY(e);assert(y<county.walkY(e.x,e.z)+.4,'aim low');
 e.hp-=.01;run(.05);assert(e.sleep.up>0);run(1.2);assert(!e.sleep&&e.down,'gets up like one who fell');assert(county.valid(e.x,e.z,.3),'out from under it');run(3);assert(!e.down);
}
{ // out of the back room some moments after the player came in
 const e=pick('dark',3);county.reveal(player.x,player.z,false);run(.3);assert(e.sleep);run(3);assert(!e.sleep&&e.alert);
}
{ // frozen: only some still live, a shot wakes or breaks them, noise does not
 let e=pick('ice',6,s=>!s.live);player.crouch=false;player.low=0;player.pace=6;run(2);assert(e.sleep&&!e.sleep.up);
 assert(put(e.sleep.site,1.6));run(3);assert(e.sleep&&!e.sleep.up,'dead for good');
 kill(e);assert(!e.sleep&&e.hp===0);
 e=pick('ice',1.6,s=>s.live);run(.3);assert(!e.sleep.up);run(2.5);assert(!e.sleep&&e.alert,'thaws');
}
// 4. Coming and going: off screen, once a day, not part of the crowd.
{
 calm();const s=S.find(s=>s.kind==='ice');Object.assign(player,{x:s.x+45,z:s.z});county.reveal(player.x,player.z,false);Lurk.scan(player);
 assert(s.e&&enemies.includes(s.e),'in place while far');const c=enemies.length;Lurk.scan(player);assert.equal(enemies.length,c,'only once');
 assert(c<=12&&enemies.every(e=>e.sleep));
 enemies=[];Lurk.scan(player);assert(s.e,'left alone he stays for the next visit');
 s.e.sleep=null;enemies=enemies.filter(e=>e!==s.e);Lurk.scan(player);assert(!s.e,'woken: not again today');
 enemies=[];Daycycle.days=1;Lurk.scan(player);assert(s.e,'but tomorrow');Daycycle.days=0;
 calm();Object.assign(player,{x:s.x+8,z:s.z});Lurk.scan(player);assert(!s.e,'never in front of the camera');
}
{ // a car runs a sleeper over
 const e=pick('ice',8);driving=true;Object.assign(car,{x:e.x,z:e.z,yaw:0,vx:0,vz:9,speed:9});run(.05);assert(e.hp<=0&&!e.sleep,'run over');driving=false;
}
reset();assert(S.every(s=>!s.e&&!s.body));
console.log('OK lurk');
}`,context);
