// Pine Ridge Mall: two floors, escalators, the way through for the infected.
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
let q0=mulberry(7);function mulberry(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
county=new County(new T.Scene(),false);
const mall=county.halls.find(h=>h.level),at=(u,w)=>[mall.x+u,mall.z+w],HF=mall.level(mall.x,mall.z-30);
v={yaw:Math.PI/4,low:true,settle(){},scene:{add(){},remove(){}},snow:{stamp(){},surfaceAt(){return 0}},spray(){},shake(){},addTrack(){}};
mode='play';driving=false;enemies=[];player={x:mall.x,z:mall.z+10,yaw:0,heading:0,hp:100,inv:99,pace:0,seen:[],gifts:[],kills:0,mag:30,built:[],weapon:'rifle'};
// 1. Heights: gallery, ground floor, a slope on the escalators and the stairs.
assert(HF>4&&HF<4.5);assert.equal(mall.level(...at(0,0)),0);
{const a=mall.level(...at(7,-15.8)),b=mall.level(...at(7,-11.7)),c=mall.level(...at(7,-7.5));assert(a>b&&b>c&&a>4&&c<.2,'escalator slopes');}
{const a=mall.level(...at(-31.8,10)),b=mall.level(...at(-24.8,10));assert(a>4&&b<.3,'stairs slope');}
assert(abs(county.walkY(...at(0,-18))-mall.floor-HF)<1e-6);
// 2. Every shop is open: walk from the south gate to one point in each, with
// no step higher than a stair.
{
 const c=.2,nx=Math.ceil(2*mall.hw/c),nz=Math.ceil(2*mall.hd/c),P=i=>[mall.x-mall.hw+(i%nx+.5)*c,mall.z-mall.hd+(floor(i/nx)+.5)*c],seen=new Uint8Array(nx*nz);
 const I=(u,w)=>floor((w+mall.hd)/c)*nx+floor((u+mall.hw)/c),q=[I(0,33.5)];seen[q[0]]=1;
 while(q.length){const i=q.pop(),a=i%nx;for(const d of [1,-1,nx,-nx]){const j=i+d;if(j<0||j>=nx*nz||seen[j]||d===1&&a===nx-1||d===-1&&!a||!county.valid(...P(j),.33)||abs(mall.level(...P(i))-mall.level(...P(j)))>.6)continue;seen[j]=1;q.push(j);}}
 for(const [n,u,w] of [['cinema',-40.5,-23],['fashion',-21,-22],['books',-5.5,-22],['guns',8,-20.8],['toys',27,-21.6],['security',37,-24],['food court',-39,1],['staff',-38.5,20],['electronics',-22,22],['pharmacy',20,24],['camp',40,30],['arcade',42,-5],['home',43,10.5],['east gate',49,1]]){
  let ok=false;for(let a=-4;a<=4;a++)for(let b=-4;b<=4;b++)ok||=!!seen[I(u+a*.3,w+b*.3)];assert(ok,'reach '+n);}
}
// 3. An infected in the atrium finds its way up to the player.
const chase=(from,to,T,kind='runner')=>{
 enemies=[];Object.assign(player,{x:to[0],z:to[1]});county.up=null;county.reveal(...to,false);assert.equal(county.openHouse,mall);
 const e=spawn(...from,kind,false,mall);assert(e,'spawn');e.alert=true;e.id=1;let t=0;
 for(;t<T&&hypot(e.x-to[0],e.z-to[1])>1.4;t+=1/60){played+=1/60;Horde.build(enemies);stride(e,1/60,player,dist(e,player));assert(e.fall||e.over||county.valid(e.x,e.z,.25),'inside a wall');}
 return [t,e];
};
{const [t,e]=chase(at(-14,3),at(0,-18),60);assert(t<60,'up the escalator, stopped at '+[e.x-mall.x,e.z-mall.z]);assert(abs(county.walkY(e.x,e.z)-mall.floor-HF)<.1);console.log('up',t.toFixed(1),'s');}
{const [t,e]=chase(at(-40.5,-24),at(20,26),90);assert(t<90,'down from the cinema, stopped at '+[e.x-mall.x,e.z-mall.z]);console.log('down',t.toFixed(1),'s');}
// 4. Some go over the rail instead and land on the floor below.
{
 enemies=[];const to=at(0,-10);Object.assign(player,{x:to[0],z:to[1]});const e=spawn(...at(0,-16.9),'shambler',false,mall);assert(e);e.id=4;e.alert=true;
 assert(leapRail(e,player),'over the rail');let top=0;for(let i=0;i<120&&e.fall;i++){played+=1/60;stride(e,1/60,player,dist(e,player));top=max(top,e.lift+county.walkY(e.x,e.z));}
 assert(!e.fall&&mall.level(e.x,e.z)===0&&e.down,'lands and lies');assert(top>mall.floor+HF+.5);
}
// 5. Shots: from the gallery down into the hall and back, not through its floor.
{
 enemies=[];const [x,z]=at(-14,-16.7);Object.assign(player,{x,z});county.up=null;const e=spawn(...at(-14,-6),'shambler',false,mall);assert(e);
 assert.equal(sight(0,1).victim,e,'down over the rail');
 e.x=at(0,-29)[0];e.z=at(0,-29)[1];Object.assign(player,{x:at(0,-15.2)[0],z:at(0,-15.2)[1]});assert.equal(sight(0,-1).victim,null,'the storey stops it');
}
// 6. The player jumps over the rail, down to the ground floor.
{
 enemies=[];const [x,z]=at(-14,-16.7);Object.assign(player,{x,z,yaw:0,hop:null,air:null});pressed.clear();county.up=null;county.reveal(x,z,false);
 played+=1;assert.equal(Climb.prompt(),'Hinunterspringen');assert(Climb.go());assert.equal(county.upRoom,mall);for(let i=0;i<200&&player.hop;i++)Climb.fly(1/60);
 assert(county.up==null&&!county.upRoom&&mall.level(player.x,player.z)===0,'down on the ground floor');
}
// 7. A car cannot get upstairs.
for(const [u,w] of [[7,-8],[10.2,-8],[-25,10],[-25,8]])assert(!county.valid(...at(u,w),.95),'no car on the stairs');
// 8. Finds upstairs lie upstairs.
assert(county.items.filter(d=>d.home===mall&&d.y>mall.floor+4).length>=10);
console.log('Mall: two floors, escalators, rails, shots and paths passed.');
`,context);
