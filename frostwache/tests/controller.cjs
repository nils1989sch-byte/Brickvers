'use strict';
// node tests/controller.cjs — simulate DualSense snapshots through the real frame loop.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const THREE=require('../game/world/three.min.js');
const nodes={},listeners={},sim={now:0};
const device={id:'DualSense Wireless Controller',connected:true,index:0,mapping:'standard',
 axes:[0,0,0,0],buttons:Array.from({length:18},()=>({pressed:false,value:0}))};
const addEventListener=(name,fn)=>(listeners[name]??=[]).push(fn);
const dispatch=name=>listeners[name].forEach(fn=>fn());
const context2D={
 fillRect(){},strokeRect(){},fillText(){},save(){},restore(){},translate(){},
 beginPath(){},arc(){},moveTo(){},lineTo(){},stroke(){}
};
function element(){
 return {
  style:{},dataset:{},children:[],classList:{add(){},remove(){},toggle(){}},firstElementChild:{style:{}},
  querySelector:element,getContext(){return context2D},addEventListener(){},setAttribute(k,v){this[k]=v},
  append(...children){this.children.push(...children)},replaceChildren(){this.children.length=0},
  get offsetWidth(){return this.hidden?0:100},focus(){document.activeElement=this},
  scrollIntoView(){},click(){this.onclick()}
 };
}
const document={hidden:false,addEventListener,createElement:element,querySelector:element,
 getElementById(id){return nodes[id]??=element()}};
document.getElementById('overlay').querySelectorAll=()=>[
 nodes.resume,nodes.again
];
const context=vm.createContext({
 THREE,assert,console,sim,device,document,addEventListener,dispatch,
 navigator:{getGamepads:()=>[device.connected?device:null]},performance:{now:()=>sim.now},
 localStorage:{getItem(k){return this[k]},setItem(k,v){this[k]=v}},
 GameAudio:class {play(){}pause(){}unlock(){}},DriveAudio:class {update(){}},
 innerWidth:1440,innerHeight:900,getComputedStyle:()=>({display:'none'}),requestAnimationFrame(){}
});
vm.runInContext('window=globalThis',context);
for(const name of ['roads','terrain','actors','materials','flora','props','houses','interiors','wild','county','stairs','places','borders','mall','gamepad','input','deform','physics','fx','blaze','toss','parked','horde','gore','lake','climb','map','play']){
 const filename=require.resolve('../game/world/'+name+'.js');
 const source=fs.readFileSync(filename,'utf8');
 vm.runInContext(name==='play'?source.replace(/boot\(\);\s*$/,''):source,context,{filename});
}

function scenarios(){
 const scene=new T.Scene();
 county=new County(scene,false);
 v={hero:Actors.person(),truck:Actors.truck(),scene,torch:new T.PointLight(),snow:new Snowpack(),
  settle(m,x,z,yaw){m.position.set(x,county.walkY(x,z),z);m.rotation.y=yaw},
  motes:[],spray(){},paint(){}};
 const animate=v.hero.userData.animate;
 let gait;
 v.hero.userData.animate=function(...args){gait=args[4];return animate.apply(this,args)};
 bind();
 homeStart=false; // street start by the pickup; the house start is checked separately

 const cross=0,circle=1,square=2,triangle=3,R1=5,L2=6,R2=7,options=9,up=12,down=13;
 function frames(n=1){for(let i=0;i<n;i++)frame(sim.now+=1000/60)}
 function button(i,value=1){device.buttons[i]={pressed:value>=.5,value}}
 function tap(i){button(i);frames();button(i,0);frames()}
 function start(){
  device.axes.fill(0);
  device.buttons.forEach((_,i)=>button(i,0));
  reset();frames();
 }
 start();
 device.axes[0]=.1;frames(4);
 assert.equal(mode,'ready','stick drift must not start play');

 // Same time and direction, different stick deflections.
 function strafe(amount){
  start();
  const origin={x:player.x,z:player.z};
  device.axes=[-amount,0,0,-1];frames(30);
  assert.equal(mode,'play');
  assert.ok(player.x<origin.x&&player.z>origin.z);
  assert.ok(abs(wrap(player.yaw-v.yaw-Math.PI))<.001,'right stick should point up-screen');
  assert.ok(abs(gait.forward)<.01&&abs(gait.side)>.99,'sideways gait while aiming');
  assert.equal(gait.pace,player.pace);
  assert.equal(player.shots,0,'aim alone must not fire');
  return {distance:dist(origin,player),speed:player.pace,phase:player.phase};
 }
 const slow=strafe(.25),walk=strafe(.57),run=strafe(1);
 for(const k of ['distance','speed','phase'])assert.ok(slow[k]<walk[k]&&walk[k]<run[k],k);
 assert.ok(slow.speed>0&&walk.speed>1.8&&walk.speed<2.3&&run.speed>6);
 // No stamina: a long sprint keeps its pace.
 device.axes=[-1,0,0,-1];
 for(let i=0;i<10;i++){player.x=-2.7;player.z=2.55;frames(60);assert.ok(player.pace>6,'sprint without end '+i+' '+player.pace+' '+player.deep+' '+mode);}
 device.axes.fill(0);frames();
 console.log('Strafe speed (m/s):',...[slow,walk,run].map(s=>s.speed.toFixed(2)));
 button(L2);device.axes[3]=0;const yaw=player.yaw;frames(4);
 assert.equal(player.yaw,yaw,'L2 holds aim while moving');
 button(L2,0);frames(4);assert.notEqual(player.yaw,yaw);

 start();
 assert.ok(v.lampOn);
 button(R1);frames(10);
 assert.equal(player.light,false);assert.equal(v.lampOn,false);
 assert.equal($('light')['aria-pressed'],'false');
 button(R1,0);frames();tap(R1);assert.ok(v.lampOn);
 device.axes[2]=1;button(R2,.15);frames(4);
 assert.equal(player.shots,0,'light trigger pressure');
 button(R2);frames();assert.equal(player.shots,1);assert.ok(activeShot.visible);
 frames(10);assert.ok(player.shots>1,'sustained fire');
 // Held fire empties the 30-round magazine, then a reload starts by itself
 // (1.6 s, no shots meanwhile) and fire resumes with a full magazine.
 frames(240);
 assert.equal(player.shots,WEAPONS.rifle.mag,'one magazine of sustained fire');
 assert.ok(player.reload>0||player.mag===WEAPONS.rifle.mag,'auto reload on an empty magazine');
 const reloaded=player.shots;
 frames(60);
 assert.equal(player.shots,reloaded,'no shots while reloading');
 frames(60);
 assert.ok(player.shots>reloaded&&player.mag<WEAPONS.rifle.mag,'fire resumes after the reload');
 button(R2,0);device.axes[2]=0;frames();
 // Square reloads a partly spent magazine; the reserve is endless.
 const left=player.mag;assert.ok(left>0&&left<WEAPONS.rifle.mag);
 tap(square);assert.ok(player.reload>0,'square starts a reload');assert.equal(player.mag,left);
 frames(100);assert.equal(player.mag,WEAPONS.rifle.mag);assert.equal(player.reload,0);
 tap(square);assert.equal(player.reload,0,'a full magazine does not reload');
 assert.ok(!('reserve' in player),'no reserve to manage');
 assert.match($('keys').innerHTML,/□<\/kbd>Nachladen/);
 // Down steps the zoom from the widest start in.
 assert.equal(v.zoom,ZOOM_FAR);tap(down);assert.equal(v.zoom,1);tap(down);assert.equal(v.zoom,ZOOM_NEAR);tap(down);assert.equal(v.zoom,ZOOM_FAR);

 tap(options);assert.equal(mode,'pause');assert.equal(document.activeElement,$('resume'));
 tap(down);assert.equal(document.activeElement,$('again'));
 tap(up);assert.equal(document.activeElement,$('resume'));
 button(cross);frames(5);assert.equal(mode,'play');assert.ok(!driving,'resume is not enter');
 button(cross,0);frames();
 // No backpack: △ does nothing; health returns on its own after four quiet seconds.
 for(const e of enemies)scene.remove(e.m);enemies.length=0;spawnTimer=99;Horde.state.timer=999;
 player.hp=42;player.calm=0;
 tap(triangle);assert.equal(mode,'play');
 frames(180);assert.equal(player.hp,42,'no regeneration while hurt recently');
 frames(120);assert.ok(player.hp>42&&player.hp<100,'regeneration started');
 frames(600);assert.equal(player.hp,100,'back to full health');
 tap(circle);assert.equal(mode,'play');assert.ok(player.dash>0||player.rest>0,'circle dodges');
 frames(60);assert.ok(player.dash<=0);
 tap(up);assert.equal(mode,'map');
 const x=player.x;
 device.axes[0]=.65;frames(10);device.axes[0]=0;
 tap(cross);assert.ok(target.x>x+25);assert.equal(player.x,x);
 tap(square);assert.equal(target,null);tap(circle);assert.equal(mode,'play');

 start();
 const house=county.houses.find(h=>h.x===0&&h.z===-13);
 player.x=house.x;player.z=house.z+6.19*house.sign;
 frames();assert.equal(caseLabel(),'Haus betreten');
 button(cross);frames(8);assert.equal(county.roomAt(player.x,player.z),house);
 assert.equal(county.openHouse,house);assert.ok(house.inside.visible&&!house.outside.visible);
 button(cross,0);frames();tap(cross);
 assert.ok(!county.roomAt(player.x,player.z)&&!house.inside.visible&&house.outside.visible);

 function driveForHalfSecond(pressure){
  start();tap(cross);
  assert.ok(driving&&!v.hero.visible&&!v.lampOn&&$('light').hidden);
  button(R2,pressure);frames(30);
  assert.equal(player.shots,0);assert.ok(car.trip>0);
  return car.speed;
 }
 const half=driveForHalfSecond(.52),full=driveForHalfSecond(1);
 assert.ok(full>3&&abs(half/full-.5)<.05,'analogue throttle');
 const heading=car.yaw;
 device.axes[0]=.75;frames(6);assert.ok(car.yaw<heading);
 device.axes[0]=0;button(R2,0);{
  // ✕ at speed jumps out: he rolls aside and the car runs on. Then back to the wheel.
  const was={...car};tap(cross);assert.ok(!driving&&player.dash>0&&car.loose,'jumped out');const z=car.z,x=car.x;frames(30);assert.ok(hypot(car.x-x,car.z-z)>1,'the car runs on');
  driving=true;Object.assign(car,{x:was.x,z:was.z,yaw:was.yaw,vx:was.vx,vz:was.vz,speed:was.speed,spin:0,loose:false});Object.assign(player,{dash:0,bail:null,hp:100,cool:0});frames();
 }
 button(L2);frames(8);assert.ok(car.braking&&car.speed<full);
 frames(20);assert.ok(car.speed<0,'reverse after braking');
 button(L2,0);button(circle);frames(22);assert.equal(abs(car.speed),0);
 button(circle,0);frames();tap(cross);
 assert.ok(!driving&&v.hero.visible&&v.lampOn&&county.valid(player.x,player.z,.34));

 // Input held through a disconnect or a focus change must be released first.
 device.connected=false;frames();assert.equal(mode,'pause');
 device.connected=true;button(R2);frames(4);assert.equal(mode,'pause');
 tap(options);frames(10);assert.equal(mode,'play');assert.equal(player.shots,0);
 button(R2,0);frames();button(R2);frames();assert.equal(player.shots,1);
 dispatch('blur');assert.equal(mode,'pause');dispatch('focus');frames();
 tap(circle);frames(10);assert.equal(mode,'play');assert.equal(player.shots,1);
 console.log('Controller integration passed: movement, aim, light, combat, menus, doors, pickup, reconnect and focus.');
}
vm.runInContext('('+scenarios.toString()+')()',context,{filename:'controller-scenarios.js'});
