// Two guns: switching, magazines, buckshot cone, cover, saving, horde mode.
const fs=require('fs'),vm=require('vm'),assert=require('assert'),THREE=require('../game/world/three.min.js');
const mock=()=>({querySelector:mock,style:{},firstElementChild:{style:{}},addEventListener(){},getContext(){return new Proxy({},{get:(o,k)=>o[k]??(()=>{}),set:(o,k,x)=>(o[k]=x,true)})},append(){},replaceChildren(){},dataset:{},classList:{add(){},toggle(){},remove(){}},focus(){},setAttribute(){}});
const nodes={},g={document:{querySelector:mock,getElementById:id=>nodes[id]??=mock(),createElement:mock,addEventListener(){}},addEventListener(){},
 GameAudio:class{play(n){(this.log??=[]).push(n);}pause(){}unlock(){}setMuted(){}},DriveAudio:class{update(){}},getComputedStyle:()=>({display:'none'}),
 innerWidth:1440,innerHeight:900,devicePixelRatio:1,Math,console,assert,performance,THREE,localStorage:{getItem(k){return this[k]},setItem(k,x){this[k]=x}},
 Daycycle:{time:12,days:0,set(h){this.time=h}}};
g.location={search:''};g.window=g;const context=vm.createContext(g);
for(const n of ['roads','terrain','actors','materials','flora','props','houses','interiors','wild','county','stairs','places','borders','mall','gamepad','input','deform','physics','fx','blaze','toss','parked','horde','gore','lake','climb','swarm','play'])
 vm.runInContext(fs.readFileSync(require.resolve('../game/world/'+n+'.js'),'utf8').replace(/boot\(\);\s*$/,''),context,{filename:n+'.js'});
vm.runInContext(`
v={hero:Actors.person(),truck:Actors.truck(),settle(){},motes:[],scene:new T.Scene(),spray(){},paint(){},torch:new T.PointLight(),snow:{clear(){},stamp(){}}};
county=new County(v.scene,false);redraw=()=>{};reset();
assert.equal(player.weapon,'rifle');mode='play';
// Open ground: a spot with free lines in every direction.
let at=null;for(let i=0;i<4000&&!at;i++){const x=-600+(i%80)*9,z=-300+floor(i/80)*11;let ok=true;for(let a=0;ok&&a<24;a++)for(let d=0;ok&&d<19;d+=.5)ok=county.valid(x+sin(a*TAU/24)*d,z+cos(a*TAU/24)*d,.3);if(ok)at={x,z};}
assert(at,'open ground');
const scene=(list)=>{enemies.length=0;Object.assign(player,at,{yaw:0,cool:0,tower:false});county.up=null;return list.map(([x,z,kind='shambler',hp])=>{const n=enemies.length;spawn(at.x+x,at.z+z,kind,false);const e=enemies[n];assert(e,'spawned');Object.assign(e,{x:at.x+x,z:at.z+z});if(hp)e.hp=hp;return e;});};
// Switching keeps both magazines and drops a reload.
player.mag=12;assert(swap('shotgun'));assert.equal(player.weapon,'shotgun');assert.equal(player.mag,8);assert(!swap('shotgun'),'already in hand');
player.mag=3;assert(reload());assert(swap());assert.equal(player.reload,0);assert.equal(player.weapon,'axe');assert(!reload(),'an axe has no magazine');
assert(swap());assert.equal(player.weapon,'rifle');assert.equal(player.mag,12);assert(swap());assert.equal(player.mag,3);
assert(swap('axe'));assert(swap('shotgun'));assert.equal(player.mag,3);assert(swap('axe'));assert(swap('rifle'));assert.deepEqual([player.mag,player.spare],[12,3]);
// The axe between the guns survives saving; the held rounds stay with their gun.
swap('axe');save();reset(true);assert.deepEqual([player.weapon,firearm(),player.mag,player.spare],['axe','rifle',12,3]);mode='play';
{ // One blow: silent, everybody close in front, nobody behind or out of reach; it lands late.
 const e=scene([[0,1.4],[.7,1.3],[0,-1.4],[0,4]]),hp=e.map(q=>q.hp);for(const q of e)q.alert=false;const n=sound.log.length;fire();
 assert(player.swing&&e[0].hp===hp[0],'winding up');const first=player.swing.side;for(let i=0;i<20;i++){player.x=at.x;player.z=at.z;player.yaw=0;player.inv=9;tick(1/60);player.yaw=0;}
 assert(e[0].hp<hp[0]&&e[1].hp<hp[1],'both in front hit');assert.deepEqual([e[2].hp,e[3].hp],[hp[2],hp[3]]);assert(!sound.log.slice(n).includes('rifle')&&sound.log.includes('chop'));
 assert.equal(player.mag,12);player.cool=0;player.swing=null;fire();assert.notEqual(player.swing.side,first,'from the other side');player.swing=null;}
{ // Crouched: slow, heard late, and the trail is lost out of sight.
 const wakes=(low,d)=>{const [q]=scene([[0,d]]);Object.assign(q,{alert:false,think:0,horde:false});Object.assign(player,{crouch:low,low:low?1:0,light:false,pace:low?2:4});flash=0;for(let i=0;i<20;i++){q.x=at.x;q.z=at.z+d;hostiles(1/60);}return q.alert;};
 assert(wakes(false,6)&&!wakes(true,6)&&wakes(true,1.5),'hearing');
 const [q]=scene([[0,18]]);Object.assign(q,{alert:true,horde:false});Object.assign(player,{crouch:true,low:1});for(let i=0;i<60*6&&q.alert;i++){q.x=at.x;q.z=at.z+18;hostiles(1/60);}assert(!q.alert,'lost him');
 enemies.length=0;Object.assign(player,{crouch:false,low:0});crouch();assert(player.crouch);pressed.add('KeyS');for(let i=0;i<60;i++)walk(1/60);assert(player.pace>1&&player.pace<2.4,'sneaking '+player.pace);
 pressed.add('ShiftLeft');for(let i=0;i<30;i++)walk(1/60);pressed.clear();assert(!player.crouch,'running gets up');Object.assign(player,at,{light:true});}
swap('shotgun');assert.equal(player.mag,3);
driving=true;assert(!swap(),'not at the wheel');driving=false;
// One load hits the whole cone, nobody behind or beside it.
player.mag=8;let e=scene([[0,3],[.5,4],[-.6,5],[.8,8],[0,-3],[6,4],[0,20]]);const hp=e.map(q=>q.hp);fire();
assert.equal(player.mag,7);assert.equal(sound.log.at(-2)==='shotgun'||sound.log.includes('shotgun'),true);assert(player.cool>.6,'slow pump');
assert(e.slice(0,3).every(q=>q.hp<=0),'close ones fall: '+e.map(q=>q.hp));assert(e[3].hp<hp[3],'the fourth is hit');
assert.deepEqual(e.slice(4).map(q=>q.hp),hp.slice(4),'behind, beside and far away stay unharmed');
// Force falls off with distance; a giant takes several loads.
const hurt=z=>{const [q]=scene([[0,z,'brute',50]]);fire();return 50-q.hp;};const near=hurt(3),mid=hurt(8),far=hurt(15);
assert(near>mid&&mid>far&&far>0,'damage '+[near,mid,far]);
{const [q]=scene([[0,4,'brute']]);let n=0;while(q.hp>0&&n<20){player.cool=0;player.mag=8;q.x=at.x;q.z=at.z+4;fire();n++;}assert(n>=2&&n<=5,'loads for a brute '+n);}
// Walls stop buckshot.
{const [q]=scene([[0,6]]),h=q.hp,b=county.solid(at.x,at.z+3,4,.4);fire();assert.equal(q.hp,h,'cover');b.x=b.z=1e9;}
// Empty: reloads by itself; the drum doubles both guns, saves keep them.
enemies.length=0;player.mag=0;player.cool=0;fire();assert(player.reload>0);for(let i=0;i<60*2.3;i++)tick(1/60);assert.equal(player.mag,8);
player.gifts.push('drum');assert.equal(magSize(),16);assert.equal(magSize(WEAPONS.rifle),60);player.mag=5;player.spare=44;save();reset(true);
assert.deepEqual([player.weapon,player.mag,player.spare],['shotgun',5,44]);
{const d=JSON.parse(localStorage.getItem('frostwache.maine.1'));delete d.player.weapon;delete d.player.spare;d.player.mag=9;localStorage.setItem('frostwache.maine.1',JSON.stringify(d));reset(true);assert.deepEqual([player.weapon,player.mag],['rifle',9],'older saves');assert.equal(player.spare,16);}
// Horde mode: a load into the mass takes several at once.
Swarm.adapt=false;Swarm.start(900);mode='play';for(let i=0;i<30*12;i++){Swarm.step(1/30);player.hp=100;}
swap('shotgun');let most=0;for(let i=0;i<24;i++){player.yaw=i*TAU/24;player.cool=0;player.mag=8;const k=player.kills;fire();most=Math.max(most,player.kills-k);}
assert(most>=3,'one load, several down: '+most);
swap('axe');let cut=0;for(let i=0;i<30*9;i++){Swarm.step(1/30);player.hp=100;}for(let i=0;i<24;i++){player.yaw=i*TAU/24;const k=player.kills;chop();cut=Math.max(cut,player.kills-k);Swarm.step(1/30);player.hp=100;}assert(cut>=1,'the axe in the crowd: '+cut);
console.log('Weapons: switching, cone, falloff '+[near,mid,far]+', cover, reload, saves and horde ('+most+' with one load) passed.');
`,context);
