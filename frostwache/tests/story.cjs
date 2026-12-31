// Story mode (story.js), chapter 1 from the radio message to the tunnel: the
// ride, the accident, the way on foot, its fences, notes, groups and saves.
const fs=require('fs'),vm=require('vm'),assert=require('assert'),THREE=require('../game/world/three.min.js');
const mock=()=>({querySelector:mock,style:{},firstElementChild:{style:{}},addEventListener(){},getContext(){return new Proxy({},{get:(o,k)=>o[k]??(()=>{}),set:(o,k,x)=>(o[k]=x,true)})},append(){},replaceChildren(){},dataset:{},classList:{add(){},toggle(){},remove(){}},focus(){},setAttribute(){}});
const nodes={},g={document:{querySelector:mock,getElementById:id=>nodes[id]??=mock(),createElement:mock,addEventListener(){}},addEventListener(){},
 GameAudio:class{play(){}pause(){}unlock(){}setMuted(){}},DriveAudio:class{update(){}},getComputedStyle:()=>({display:'none'}),
 innerWidth:1440,innerHeight:900,devicePixelRatio:1,Math,console,assert,performance,THREE,localStorage:{getItem(k){return this[k]},setItem(k,x){this[k]=x}},
 Daycycle:{time:12,days:0,set(h){this.time=h}}};
g.window=g;const context=vm.createContext(g);
for(const n of ['roads','terrain','actors','materials','flora','props','houses','interiors','wild','county','stairs','places','borders','mall','gamepad','input','deform','physics','fx','blaze','toss','parked','horde','gore','lake','climb','map','lurk','shaft-skin','flip','tunnel','shaft','story','play'])
 vm.runInContext(fs.readFileSync(require.resolve('../game/world/'+n+'.js'),'utf8').replace(/boot\(\);\s*$/,''),context,{filename:n+'.js'});
vm.runInContext(`{
const scene=new T.Scene();county=new County(scene,false);
v={hero:Actors.person(),truck:Actors.truck(),settle(m,x,z,yaw){m.position.set(x,county.walkY(x,z),z);m.rotation.set(0,yaw,0);},motes:[],scene,spray(){},paint(){},shake(){},torch:new T.PointLight(),snow:{clear(){},stamp(){},depth:()=>0}};

const free='frostwache.maine.1';localStorage.setItem(free,'untouched');
// 1. The opening runs by itself: ride, man on the road, swerve, roll. No jerks.
Story.start(0);
const R=Story.route;assert(R.length>500&&Story.length>700&&Story.length<900,'length '+Story.length);
assert(Story.cut==='drive'&&driving&&car.id==='jeep'&&mode==='play');
const run=(s,f)=>{for(let n=Math.round(s*60);n--;){clock+=1/60;tick(1/60);Story.frame(1/60);if(f&&f())return true;}return false;};
const d=()=>Story.along(focus().x,focus().z).d,d0=d();
enter();assert(driving,'E right away does not throw him out');
let off=0,jump=0,twist=0,last=null;
assert(run(60,()=>{if(Story.cut!=='drive')return true;off=max(off,roadDist(car.x,car.z));
 const now=[car.x,car.z,car.yaw];if(last){jump=max(jump,hypot(now[0]-last[0],now[1]-last[1]));twist=max(twist,abs(wrap(now[2]-last[2])));}last=now;}),'the ride ends');
assert.equal(Story.cut,'swerve','the ride goes over into the swerve without the player');
console.log('ride',(d()-d0).toFixed(0),'m, longest step',jump.toFixed(3),'turn',twist.toFixed(4));
assert(off<3.4,'stays on the road '+off);assert(d()-d0>300,'rides '+(d()-d0));assert(jump<.3&&twist<.02,'smooth '+jump+' '+twist);
assert(player.hp===100);
const man=enemies.find(e=>e.tale);assert(man&&man.hp>0);let near=9,high=0;
assert(run(8,()=>{near=min(near,hypot(car.x-man.x,car.z-man.z));if(car.flip)high=max(high,abs(car.flip.a));return Story.cut==='roll'&&car.flip?.rest;}),'comes to rest');
assert(near>1.7,'misses him by '+near);assert(high>TAU,'goes right over '+high);
assert(abs(cos(car.flip.a))<.25,'lies on its side '+car.flip.a);assert(Story.allowed(car.x,car.z,-2),'on the road');
assert(run(8,()=>!Story.cut),'climbs out');
assert(!driving&&Story.cp===1&&player.hp>40&&county.valid(player.x,player.z,.33)&&!nearCar(player.x,player.z,null,SQUEEZE));
assert.equal(reachable(),null);assert.equal(caseLabel(),'');enter();assert(!driving&&car.flip,'the jeep stays where it is');
assert(man.hp>0&&man.alert&&dist(man,player)<40&&dist(man,player)>7,'he comes after him '+dist(man,player));
// 3. No way out at the sides, a free way to the tunnel.
{const q=[[player.x,player.z,0]],seen=new Map(),k=(x,z)=>Math.round(x*2.5)+','+Math.round(z*2.5);let end=null,n=0,out=0;
 while(q.length&&n<600000){const [x,z,i]=q[n++]||[];if(x===undefined)break;if(!Story.allowed(x,z,1.1)){out++;continue;}const p=Story.along(x,z);if(p.d>Story.length-6){end=[x,z];break;}
  for(const [a,b] of [[.4,0],[-.4,0],[0,.4],[0,-.4]]){const c=k(x+a,z+b);if(!seen.has(c)&&county.valid(x+a,z+b,.33)&&Cliffs.open(x,z,a,b)&&!nearCar(x+a,z+b,null,SQUEEZE)){seen.set(c,[x,z]);q.push([x+a,z+b]);}}}
 console.log('cells walked',n,'left the way at',out);
 assert(end,'the tunnel can be reached');
 globalThis.way=[];let c=end;while(c){way.unshift(c);c=seen.get(k(...c));if(way.length>9000||c&&hypot(c[0]-player.x,c[1]-player.z)<.5)break;}
}
for(const n of Story.NOTES.filter(n=>n.ch===1)){assert(Number.isFinite(n.x),'note placed');let ok=false;for(let a=0;a<TAU&&!ok;a+=.3)for(const r of [.9,1.3,1.6])if(county.valid(n.x+sin(a)*r,n.z+cos(a)*r,.33)&&Story.allowed(n.x+sin(a)*r,n.z+cos(a)*r,0))ok=true;assert(ok,'can stand at '+n.id);}
// The edge cannot be seen and not be crossed, wherever he pushes against it.
{let n=0;for(let i=20;i<R.length-20;i+=3)for(const side of [-1,1]){const p=R[i];if(p.d<12||!county.valid(p.x,p.z,.33))continue;
  let x=p.x,z=p.z;for(let k=0;k<160;k++){const ox=x,oz=z;player.x=x+cos(p.yaw)*side*.2;player.z=z-sin(p.yaw)*side*.2;Story.wall(ox,oz);x=player.x;z=player.z;}
  assert(Story.allowed(x,z,1.15),'held back at '+p.d);n++;}
 assert(n>60,"edge tried "+n);const q=way[0];player.x=q[0];player.z=q[1];}
assert(Story.drums.length>=6,'fires on the way '+Story.drums.length);
// 4. The way on foot: crowds towards the middle, checkpoints, unseen arrivals.
player.low=0;player.crouch=false;let most=0,met=0,known=new Set(enemies),i=0;const marks=[];
while(i<way.length&&!Story.cut){
 [player.x,player.z]=way[i];i+=2;player.inv=9;player.hp=100;run(.1);
 for(const e of enemies)if(!known.has(e)){known.add(e);met++;assert(dist(e,player)>15,'appears too close '+dist(e,player));}
 let together=0;for(const e of enemies)if(e.hp>0&&dist(e,player)<30)together++;most=max(most,together);
 if(marks.at(-1)!==Story.cp)marks.push(Story.cp);
 for(const e of enemies)if(dist(e,player)<9)kill(e); // a good shot
}
console.log('met',met,'most at once',most,'checkpoints',marks.join(),'length',Story.length.toFixed(0));
assert(met>=60&&met<=80,'met '+met);assert(most>=6&&most<=16,'at once '+most);
assert.deepEqual([...marks],[1,2,3,4,5]);assert.equal(Story.cut,'end');{const q=JSON.parse(localStorage.getItem(Story.KEY));assert(q.done&&q.chapter===1);}
// 5. Death and saves: back to the checkpoint, the free game untouched.
Story.start(3);assert(!Story.cut&&!driving&&abs(d()-Story.STOPS[3])<8,'checkpoint '+d());assert(car.flip?.rest&&Story.allowed(player.x,player.z));
Object.assign(player,{x:Story.NOTES[0].x+.9,z:Story.NOTES[0].z});assert.equal(caseLabel(),'Lesen');enter();assert(Story.notes.includes('n1'));
player.kills=7;Story.save();player.hp=0;reset();assert(player.hp>=60&&player.kills===7&&Story.cp===3&&Story.notes.includes('n1'),'death keeps the checkpoint');
Story.start();assert(Story.cp===3,'continue');save();assert.equal(localStorage.getItem(free),'untouched');
Story.start(0);assert(Story.cut==='drive'&&player.kills===0&&!Story.notes.length,'from the beginning');
run(1);enter();assert(run(6,()=>!Story.cut)&&!driving&&Story.cp===1&&abs(d())<40,'the opening can be skipped');
console.log('Story: opening, accident, way and saves passed.');
}`,context);
