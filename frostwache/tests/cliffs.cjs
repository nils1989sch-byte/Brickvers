// Cliffs stop everybody, crates and boulders are solid, the lake is slippery,
// and how often guns take a body apart.
const fs=require('fs'),vm=require('vm'),assert=require('assert'),THREE=require('../game/world/three.min.js');
const mock=()=>({querySelector:mock,style:{},firstElementChild:{style:{}},addEventListener(){},getContext(){return new Proxy({},{get:(o,k)=>o[k]??(()=>{}),set:(o,k,x)=>(o[k]=x,true)})},append(){},replaceChildren(){},dataset:{},classList:{add(){},toggle(){},remove(){}},focus(){},setAttribute(){}});
const nodes={},g={document:{querySelector:mock,getElementById:id=>nodes[id]??=mock(),createElement:mock,addEventListener(){}},addEventListener(){},
 GameAudio:class{play(n){(this.log??=[]).push(n);}pause(){}unlock(){}setMuted(){}},DriveAudio:class{update(){}},getComputedStyle:()=>({display:'none'}),
 innerWidth:1440,innerHeight:900,devicePixelRatio:1,Math,console,assert,performance,THREE,localStorage:{getItem(k){return this[k]},setItem(k,x){this[k]=x}},
 Daycycle:{time:12,days:0,set(h){this.time=h}}};
g.location={search:''};g.window=g;const context=vm.createContext(g);
for(const n of ['roads','terrain','actors','materials','flora','props','houses','interiors','wild','county','stairs','places','borders','mall','gamepad','input','deform','physics','fx','blaze','toss','parked','horde','gore','lake','climb','leaper','swarm','play'])
 vm.runInContext(fs.readFileSync(require.resolve('../game/world/'+n+'.js'),'utf8').replace(/boot\(\);\s*$/,''),context,{filename:n+'.js'});
vm.runInContext(`
v={hero:Actors.person(),truck:Actors.truck(),settle(){},motes:[],scene:new T.Scene(),spray(){},paint(){},torch:new T.PointLight(),snow:{clear(){},stamp(){}}};
county=new County(v.scene,false);redraw=()=>{};reset();mode='play';
// The mask as makeTerrain() builds it from the height map.
const n=2048,a=new Uint8Array(n*n*4);for(let j=0;j<n;j++)for(let i=0;i<n;i++){const o=4*(i+n*j),h=Math.round((baseY(i+WORLD.fx,j+WORLD.fz)+3)*1024);a[o]=h>>8;a[o+1]=h&255;}
Cliffs.build(a,n);
let edges=0,held=0,cliffs=0;
for(let i=0;i<60000;i++){const x=WORLD.fx+60+random()*1880,z=WORLD.fz+60+random()*1930;
 if(!Cliffs.at(x,z))continue;cliffs++;assert(roadDist(x,z)>6,'no cliff on a road');
 for(const [u,w] of [[1,0],[-1,0],[0,1],[0,-1]]){let k=0;while(k<8&&Cliffs.at(x+u*k,z+w*k))k+=.5;const p={x:x+u*k,z:z+w*k};if(k>=8||!county.valid(p.x,p.z))continue;
  if(ground(x,z)-ground(p.x,p.z)<1)continue;edges++;const y=ground(p.x,p.z);for(let s=0;s<40;s++)county.move(p,-u*.12,-w*.12);if(ground(p.x,p.z)-y<1.6)held++;break;}}
assert(cliffs>100&&edges>30,'cliffs found '+[cliffs,edges]);assert(held>=edges*.97,'walls hold '+held+'/'+edges);
// Crates without a collider of their own got one; so did the big boulders.
assert(county.crated>=8,'crates '+county.crated);
let big=0,open=0;for(const q of county.blocks.values())for(const f of q.flora)if(f.type===6&&f.s>.9){big++;if(county.valid(f.x,f.z,.02))open++;}
assert(big>50&&open<big*.04,'boulders '+open+'/'+big);
// On the ice it takes longer to stop than on snow.
const glide=(x,z)=>{enemies.length=0;Object.assign(player,{x,z,vx:4,vz:0,roll:null,air:null});county.up=null;let d=0;for(let i=0;i<90;i++){const q=player.x;tick(1/60);enemies.length=0;d+=Math.abs(player.x-q);}return d;};
let ice=null;for(let i=0;i<4000&&!ice;i++){const x=LAKE.x+(random()-.5)*LAKE.rx,z=LAKE.z+(random()-.5)*LAKE.rz;let ok=true;for(let d=-1;ok&&d<7;d+=.5)ok=onIce(x+d,z)&&county.valid(x+d,z,.4);if(ok)ice={x,z};}
let dry=null;for(let i=0;i<4000&&!dry;i++){const x=-600+(i%80)*9,z=-300+floor(i/80)*11;let ok=true;for(let d=-2;ok&&d<9;d+=.5)ok=county.valid(x+d,z,.4)&&!onIce(x+d,z)&&!Cliffs.at(x+d,z);if(ok)dry={x,z};}
assert(ice&&dry);const A=glide(ice.x,ice.z),B=glide(dry.x,dry.z);assert(A>B*3&&A>1.5&&A<7,'slides '+[A,B]);
// More leapers, still a minority.
let leap=0,all=0;enemies.length=0;for(let i=0;i<1500;i++){enemies.length=0;spawn(dry.x,dry.z,null,false);if(enemies[0]){all++;if(enemies[0].kind==='leaper')leap++;}}
assert(all>1000&&leap>all*.015&&leap<all*.25,'leapers '+leap+'/'+all);
console.log('cliffs ok: '+held+'/'+edges+' walls hold, '+county.crated+' crates, '+big+' boulders, slide '+A.toFixed(1)+' m on ice, '+B.toFixed(1)+' m on snow, leapers '+(100*leap/all).toFixed(1)+' %');
`,context);
