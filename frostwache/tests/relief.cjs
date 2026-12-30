// Hills, the stairs of the fire lookout and the closed borders of the county.
const fs=require('fs'),vm=require('vm'),assert=require('assert'),THREE=require('../game/world/three.min.js');
const mock=()=>({querySelector:mock,style:{},firstElementChild:{style:{}},addEventListener(){},getContext(){return new Proxy({},{get:(o,k)=>o[k]??(()=>{}),set:(o,k,x)=>(o[k]=x,true)})},append(){},replaceChildren(){},dataset:{},classList:{add(){},toggle(){},remove(){}},focus(){},setAttribute(){}});
const nodes={},g={document:{querySelector:mock,getElementById:id=>nodes[id]??=mock(),createElement:mock,addEventListener(){}},addEventListener(){},
 GameAudio:class{play(){}pause(){}unlock(){}setMuted(){}},DriveAudio:class{update(){}},getComputedStyle:()=>({display:'none'}),
 innerWidth:1440,innerHeight:900,devicePixelRatio:1,Math,console,assert,performance,THREE,localStorage:{getItem(k){return this[k]},setItem(k,x){this[k]=x}},
 Daycycle:{time:12,days:0,set(h){this.time=h}}};
g.window=g;const context=vm.createContext(g);
const list=['roads','terrain','actors','materials','flora','props','houses','interiors','wild','county','stairs','places','borders','mall','gamepad','input','deform','physics','fx','blaze','toss','parked','horde','gore','lake','climb','map','lurk','play'];
for(const n of list)
 vm.runInContext(fs.readFileSync(require.resolve('../game/world/'+n+'.js'),'utf8').replace(/boot\(\);\s*$/,''),context,{filename:n+'.js'});
vm.runInContext(`{
const scene=new T.Scene();county=new County(scene,false);
v={hero:Actors.person(),truck:Actors.truck(),settle(m,x,z,yaw){m.position.set(x,county.walkY(x,z),z);m.rotation.set(0,yaw,0);},motes:[],scene,spray(){},paint(){},torch:new T.PointLight(),snow:{clear(){},stamp(){}}};
reset();Daycycle.days=0;mode='play';driving=false;const dt=1/60;
// 1. Real hills, but nothing that hides the player behind the ground.
let lo=1e9,hi=-1e9,n=0,steep=0,hide=0;
for(let x=WORLD.x0+30;x<480;x+=9)for(let z=WORLD.z0+30;z<WORLD.z1-30;z+=9){
 const y=ground(x,z),gx=(ground(x+2,z)-ground(x-2,z))/4,gz=(ground(x,z+2)-ground(x,z-2))/4;assert(Number.isFinite(y));
 lo=min(lo,y);hi=max(hi,y);n++;if(hypot(gx,gz)>.6)steep++;if((gx+gz)/1.4142>.68)hide++;
}
console.log('Heights',lo.toFixed(1),hi.toFixed(1),'steep',(100*steep/n).toFixed(1)+' %','hidden',hide);
assert(hi-lo>40&&hi<61&&steep/n>.005&&hide/n<.0015);
// 2. Up the fire lookout on foot, once round every flight, and down again.
const s=Stairs.list[0],p=county.perches[0];assert(p.stairs===s&&s.top-s.base>18);
const go=(t,sprint)=>{const q=Stairs.along(s,t);let k=0;
 while(hypot(q.x-player.x,q.z-player.z)>.25&&k++<300){const a=q.x-player.x,b=q.z-player.z,l=hypot(a,b);const m={x:a/l,z:b/l};Object.assign(player,{x:player.x,z:player.z});Stairs.enter();if(!Stairs.walk(m.x*3*dt,m.z*3*dt)){player.x+=m.x*3*dt;player.z+=m.z*3*dt;}outlook();}
 return k<300;};
Object.assign(player,{x:s.way[0].x+1.4,z:s.way[0].z,hp:100});county.up=null;
let last=-1e9;for(let t=0;t<=s.len;t+=.8){assert(go(t),'stuck at '+t.toFixed(1));const y=county.up??ground(player.x,player.z);assert(y>last-.35&&y<last+1.6||t===0,'jump at '+t+' '+last+' '+y);last=y;}
assert(go(s.len));assert(abs(county.up-s.top)<.2,'on the deck');player.z-=0;
for(let i=0;i<90;i++)Stairs.walk(-2*dt,0);outlook();assert(county.perch===p,'wide view');assert.equal(player.seen.length,places.length);
// Railings, walls and the opening hold.
for(const [u,w] of [[1,0],[-1,0],[0,1],[0,-1]]){for(let i=0;i<240;i++)Stairs.walk(u*4*dt,w*4*dt);assert(abs(player.x-s.x)<s.half&&abs(player.z-s.z)<s.half&&Stairs.on()===s);}
// 3. The dead come after the player, one behind the other, and reach the deck.
Object.assign(player,{x:s.x-3.2,z:s.z+3.2});county.up=s.top;enemies.length=0;
for(let i=0;i<4;i++){const e=spawn(s.x+9+i,s.z+9,'shambler');assert(e);Object.assign(e,{x:s.way[0].x+2+i*.9,z:s.way[0].z+.4*i,alert:true,over:null,crawl:false,down:0,stagger:0,speed:3});}
let onDeck=0;for(let i=0;i<60*70&&!onDeck;i++){played+=dt;for(const e of enemies){if(!Stairs.hunt(e,dt,player)&&e.foot){const a=e.foot.x-e.x,b=e.foot.z-e.z,l=hypot(a,b)||1;e.x+=a/l*2*dt;e.z+=b/l*2*dt;}
  if(e.stair&&!e.stair.deck)for(const o of enemies)if(o!==e&&o.stair&&!o.stair.deck)assert(abs(o.stair.t-e.stair.t)>.4,'single file');}
 onDeck=enemies.some(e=>e.stair?.deck&&Stairs.reaches(e)&&hypot(e.x-player.x,e.z-player.z)<1.2);}
assert(onDeck,'they reach the player');enemies.length=0;
// 4. Down again.
for(let t=s.len;t>=0;t-=.8)assert(go(max(0,t)),'stuck on the way down');for(let i=0;i<60&&county.up!=null;i++)Stairs.walk(2*dt,0);
assert(county.up==null&&!Stairs.on());outlook();assert(!county.perch&&p.top.visible);
// 5. Both motorway tunnels are shut at the mouth; the queue stands right up to it.
for(const [x,z,u,w] of [[404,-967.5,1,0],[-1364.6,420,0,1]]){
 for(let k=-14;k<=14;k+=.5)assert(!county.valid(x+u*k-w*1.5,z+w*k-u*1.5,.33),'shut at '+k);
 assert(county.lot?county.lot.cars.filter(c=>hypot(c.x-x,c.z-z)<22).length>=4:true);
}
// 6. Route 9 is shut in the south, and nobody walks out of the county.
const q=county.southPost;assert(q);let shut=0;for(let u=-7;u<=7;u+=.25)if(!county.valid(q.x+u*cos(q.yaw)+13*sin(q.yaw),q.z-u*sin(q.yaw)+13*cos(q.yaw),.33))shut++;
assert(shut>52,'container wall '+shut);
for(const [x,z] of [[WORLD.x0+.5,-300],[-600,WORLD.z0+.5],[-600,WORLD.z1-.5]])assert(!county.valid(x,z,1.5)||x<=WORLD.x0+1||z<=WORLD.z0+1||z>=WORLD.z1-1);
assert(county.boulders>500);
// 7. Walking uphill is slower than downhill.
let a=null;for(let x=-1200;x<400&&!a;x+=7)for(let z=-800;z<900;z+=7){const g=grade(x,z,0,-1);if(g>.32&&g<.4&&county.valid(x,z,1)){a=g;break;}}
assert(a&&uphill(a)<.85&&uphill(-a)>1);
console.log('Relief, stairs and borders passed');
}`,context);
