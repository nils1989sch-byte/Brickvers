// Rollovers (flip.js), the hut a new game begins in, the jeep in front of it.
const fs=require('fs'),vm=require('vm'),assert=require('assert'),THREE=require('../game/world/three.min.js');
const mock=()=>({querySelector:mock,style:{},firstElementChild:{style:{}},addEventListener(){},getContext(){return new Proxy({},{get:(o,k)=>o[k]??(()=>{}),set:(o,k,x)=>(o[k]=x,true)})},append(){},replaceChildren(){},dataset:{},classList:{add(){},toggle(){},remove(){}},focus(){},setAttribute(){}});
const nodes={},g={document:{querySelector:mock,getElementById:id=>nodes[id]??=mock(),createElement:mock,addEventListener(){}},addEventListener(){},
 GameAudio:class{play(){}pause(){}unlock(){}setMuted(){}},DriveAudio:class{update(){}},getComputedStyle:()=>({display:'none'}),
 innerWidth:1440,innerHeight:900,devicePixelRatio:1,Math,console,assert,performance,THREE,localStorage:{getItem(k){return this[k]},setItem(k,x){this[k]=x}},
 Daycycle:{time:12,days:0,set(h){this.time=h}}};
g.window=g;const context=vm.createContext(g);
for(const n of ['roads','terrain','actors','materials','flora','props','houses','interiors','wild','county','stairs','places','borders','mall','gamepad','input','deform','physics','fx','blaze','toss','parked','horde','gore','lake','climb','map','lurk','flip','play'])
 vm.runInContext(fs.readFileSync(require.resolve('../game/world/'+n+'.js'),'utf8').replace(/boot\(\);\s*$/,''),context,{filename:n+'.js'});
vm.runInContext(`{
const scene=new T.Scene();county=new County(scene,false);
v={hero:Actors.person(),truck:Actors.truck(),settle(m,x,z,yaw){m.position.set(x,county.walkY(x,z),z);m.rotation.set(0,yaw,0);},motes:[],scene,spray(){},paint(){},shake(){},torch:new T.PointLight(),snow:{clear(){},stamp(){},depth:()=>0}};
reset();mode='play';
// 1. A new game: in the hut at the edge of town, the jeep outside, a free way to it.
const hut=county.roomAt(player.x,player.z);
assert(hut&&hut===county.hut.home&&hut.log,'starts in the hut');
assert(car.id==='jeep'&&spec(car).name==='Jeep'&&dist(player,car)<16,'the jeep waits outside');
assert(county.houses.every(h=>h===hut||hypot(h.x-hut.x,h.z-hut.z)>25),'it stands alone');
assert(fits(car.x,car.z,car.yaw),'the jeep stands free');
assert(!Lurk.sites?.some(s=>s.home===hut),'nobody sleeps in there');
{ // out through the door and on foot to the jeep
 Object.assign(player,{x:hut.x,z:hut.z+3.4});assert.equal(caseLabel(),'Haus verlassen');enter();assert(!indoors());
 const q=[[player.x,player.z]],seen=new Set();let ok=false;
 while(q.length){const [x,z]=q.shift();if(hypot(x-car.x,z-car.z)<3.4){ok=true;break;}for(const [a,b] of [[.4,0],[-.4,0],[0,.4],[0,-.4]]){const k=Math.round((x+a)*5)+','+Math.round((z+b)*5);if(!seen.has(k)&&county.valid(x+a,z+b,.34)&&hypot(x-hut.x,z-hut.z)<25){seen.add(k);q.push([x+a,z+b]);}}}
 assert(ok,'a way to the jeep');
}
{ // the drive down to the road, straight ahead
 let x=car.x,z=car.z,n=0;while(roadDist(x,z)>4&&n++<60){assert(fits(x,z,car.yaw),'drive blocked at '+[x,z]);x+=sin(car.yaw)*.5;z+=cos(car.yaw)*.5;}
 assert(roadDist(x,z)<=4,'the drive reaches the road');
}
// 2. Thrown vehicles tumble, stay above ground and come to rest.
enemies=[];spawnTimer=1e9;
const free=[];for(let x=-560;x<560&&free.length<30;x+=17)for(let z=-420;z<420;z+=23){if(free.length<30&&land(x,z)&&roadDist(x,z)>25&&county.valid(x,z,14)&&!nearCar(x,z))free.push([x,z]);}
assert(free.length>5,'open ground '+free.length);
const ends={};let turns=0,n=0;
for(const kind of ['pickup','sedan','suv','van','humvee','wagon','police'].filter(k=>fleet.some(o=>o.kind===k)))for(const lat of [5,9,14])for(const w of [2.2,4,6]){
 const s=fleet.find(o=>o.kind===kind),[x,z]=free[n++%free.length];
 Object.assign(s,{x,z,yaw:n*.7,flip:null,vx:0,vz:0,spin:0,damage:[0,0,0,0],dents:[]});
 s.vx=cos(s.yaw)*lat;s.vz=-sin(s.yaw)*lat;
 assert(Flip.start(s,-w,1.5),'starts');let t=0,most=0;
 for(;s.flip&&!s.flip.rest&&t<14;t+=1/60){Flip.step(s,1/60);if(s.flip){most=max(most,abs(s.flip.a));assert(s.flip.y>.25&&s.flip.y<7&&Number.isFinite(s.x+s.z+s.flip.a),kind+' height '+s.flip.y);}}
 assert(t<14,kind+' comes to rest '+JSON.stringify(s.flip));
 const end=!s.flip?'wheels':cos(s.flip.a)<-.5?'roof':'side';ends[end]=(ends[end]||0)+1;turns=max(turns,most/TAU);
 if(s.flip){Flip.right(s);let k=0;for(;s.flip&&k<360;k++)Flip.step(s,1/60);assert(!s.flip,kind+' back on its wheels from the '+end);}
}
console.log('came to rest on',JSON.stringify(ends),'most turns',turns.toFixed(2));
assert(ends.wheels&&ends.roof&&turns>.9,'all kinds of endings');
// 3. The same at every frame rate, roughly.
{const s=fleet.find(o=>o.kind==='suv');const a=[30,60,144].map(f=>{Object.assign(s,{x:free[0][0],z:free[0][1],yaw:0,flip:null,vx:10,vz:0,spin:0});Flip.start(s,-4,1.5);for(let t=0;t<1&&s.flip;t+=1/f)Flip.step(s,1/f);return s.flip?s.flip.a:0;});assert(max(...a)-min(...a)<1.2,'frame rate '+a);}
// 4. At the wheel: sliding sideways into deep snow trips the car, a normal bend does not.
{const s=fleet.find(o=>o.id==='jeep');mount(s);driving=true;const [x,z]=free[1];
 Object.assign(car,{x,z,yaw:0,flip:null,vx:4,vz:14,spin:0});Flip.watch(car);assert(!car.flip,'a drift stays on its wheels');
 player.hp=100;Object.assign(car,{vx:13,vz:6});Flip.watch(car);assert(car.flip,'sideways it goes over');
 let t=0;while(car.flip&&!car.flip.rest&&t++<900)drive(1/60);
 if(car.flip){enter();assert(!driving&&county.valid(player.x,player.z,.3),'out of the wreck');assert.equal(caseLabel(),'Aufrichten');enter();assert(car.flip.help,'pushed');
  for(let k=0;k<400&&car.flip;k++)coast(1/60);assert(!car.flip,'upright');enter();assert(driving,'and back in');}
 assert(player.hp>=80,'he survives');
 // On the roof steering rights it.
 driving=true;Object.assign(car,{x,z,vx:0,vz:0});Flip.start(car,0,0);car.flip.a=Math.PI;let k=0;while(!car.flip.rest&&k++<200)drive(1/60);assert(car.flip.rest,'rests on the roof');
 pressed.add('KeyA');k=0;while(car.flip&&k++<400)drive(1/60);pressed.clear();assert(!car.flip,'rights itself');driving=false;
}
// 5. A ram in the flank turns the other car over, a nudge does not; saves hold no roll.
{const o=fleet.find(q=>q.kind==='sedan');Object.assign(o,{flip:null,yaw:0});Flip.struck(o,3,1,0,car);assert(!o.flip);Flip.struck(o,15,1,0,car);assert(o.flip&&o.flip.w<0,'rolls away from the blow');
 Flip.start(car,3,2);save();assert(car.flip);reset(true);assert(fleet.every(s=>!s.flip),'loaded on their wheels');}
console.log('Hut, jeep, rollovers and righting passed.');
}`,context);
