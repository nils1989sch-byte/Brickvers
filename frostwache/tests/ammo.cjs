// Version 49: counted rounds in the story, what shots pass over, the
// door of the tunnel, jumping in the tunnel and walking on after a scene.
const fs=require('fs');
const src=fs.readFileSync(__dirname+'/story.cjs','utf8'),head=src.slice(0,src.indexOf('const free='));
const body=`
globalThis.Trove??=new Proxy({},{get:(o,k)=>k==='open'?false:()=>{}});
const run=(s,f)=>{for(let n=Math.round(s*60);n--;){clock+=1/60;tick(1/60);Story.frame(1/60);if(f&&f())return true;}return false;};
// 1. An axe and a pistol, fifteen rounds.
Story.start(1);const calm=()=>{for(const e of enemies)e.hp=0;enemies.length=0;};calm();
assert.equal(player.guns.join(),'pistol,axe');assert(player.weapon==='pistol'&&player.mag===15&&!player.ammo.pistol&&!player.frag&&!player.molotov);
swap();assert.equal(player.weapon,'axe');swap();assert.equal(player.weapon,'pistol');swap('shotgun');assert.equal(player.weapon,'pistol','not found yet');swap('rifle');assert.equal(player.weapon,'pistol');
assert(!Loot.here()||Loot.here().kind!=='car');
let shots=0;player.inv=9;for(let i=0;i<400&&player.mag>0;i++){const m=player.mag;fire();if(player.mag<m)shots++;run(.05);}assert.equal(shots,15);
reload();run(2);assert.equal(player.mag,0,'nothing left to load');
Ammo.put('pistol',player.x,player.z);const n=Ammo.list.at(-1).n;run(.1);assert.equal(player.ammo.pistol,n,'picked up');reload();run(2);assert(player.mag===n&&player.ammo.pistol===0,'loaded '+player.mag);
let got=0;for(let i=0;i<300;i++)if(Ammo.drop(player.x+9,player.z,.3))got++;player.ammo.pistol=30;let less=0;for(let i=0;i<300;i++)if(Ammo.drop(player.x+9,player.z,.3))less++;
console.log('drops of 300: poor',got,'rich',less);assert(got>130&&got<230&&less>55&&less<130&&Ammo.list.length<=14);
// 2. The shotgun at the army's post, kept at the next checkpoint and after death.
const g=Ammo.list.find(o=>o.gun);{Story.start(1);calm();const q=Ammo.list.find(o=>o.gun);assert(q,'lies there');assert(!player.guns.includes('shotgun'));
 let ok=false;for(let a=0;a<TAU&&!ok;a+=.2)for(const r of [.8,1.2,1.6])if(county.valid(q.x+sin(a)*r,q.z+cos(a)*r,.33)&&Story.allowed(q.x+sin(a)*r,q.z+cos(a)*r)){Object.assign(player,{x:q.x+sin(a)*r,z:q.z+cos(a)*r});ok=true;break;}
 assert(ok,'can be reached');run(.1);assert(player.guns.includes('shotgun')&&player.ammo.shotgun===8&&player.spare===8,'found');swap('shotgun');run(.6);assert(player.weapon==='shotgun'&&player.mag===8&&player.spare===15);}
// (Alarms and cars need the models: tests/story_cars_browser.py)
// 4. What one can see over does not stop a shot.
{ for(const b of county.cells?.values?.()??[])for(const s of b.solid||[]){if(s.rail&&!o)o=s;if(!s.rail&&s.low>.6&&s.low<1.15&&!s.ride&&!r)r=s;}
 const f=county.solid(3.3,300.2,.4,3);const y=ground(3.3,300.2);assert(county.stops(3.3,300.2,y+1.2,.04,.32),'a wall stops');f.over=.9;assert(!county.stops(3.3,300.2,y+1.2,.04,.32)&&county.stops(3.3,300.2,y+.4,.04,.32),'a table does not');f.over=undefined;f.low=1.2;assert(!county.stops(3.3,300.2,y+1.4,.04,.32),'over a barrier');assert(county.stops(3.3,300.2,y+.7,.04,.32),'not through it');}
// 5. Walking on after a scene: the key stays down, jumping works in the tunnel.
Story.start(3,2);calm();assert.equal(player.guns.join(),'pistol,axe,shotgun');
{let up=0,tries=0;for(let d=60;d<290&&up<3;d+=4)for(const z of [416,420,424]){const x=Tube.X(d);if(!county.valid(x,z,.34))continue;for(const a of [0,1.57,3.14,-1.57]){Object.assign(player,{x,z,yaw:a,heading:a,vx:0,vz:0,air:null,hop:null,inv:9});county.up=null;const u=sin(a),w=cos(a);if(county.valid(x+u*1.2,z+w*1.2,.34))continue;tries++;Climb.press();let top=0;run(1.2,()=>{top=max(top,(county.up??Tube.hall.floor)-Tube.hall.floor);return false;});if(top>.6&&county.up!=null&&!player.air){up++;assert(indoors()===Tube.hall&&county.openHouse===Tube.hall,'still in the tunnel up there');}county.up=null;if(up>=3)break;}}
 console.log('onto cars in the tunnel',up,'of',tries);assert(up>=3);}
Object.assign(player,{air:null,hop:null});county.up=null;county.reveal(player.x,player.z,false);
// Shots pass over the cars of the jam as they do outside.
{let over=0,cars=0;for(const a of county.tops.values())for(const o of a)if(county.roomAt(o.x,o.z)===Tube.hall&&o.h<=1.6&&!o.seen){o.seen=true;cars++;if(!county.stops(o.x,o.z,Tube.hall.floor+1.4,.04,OVER)&&county.stops(o.x,o.z,Tube.hall.floor+.6,.04,OVER))over++;}
 console.log('over cars in the tunnel',over,'of',cars);assert(cars>40&&over>cars*.97);}
{let d=Tube.EVENT+1;player.x=Tube.X(d);pressed.add('KeyW');run(.3);assert.equal(Story.cut,'roar');run(12,()=>!Story.cut);assert(pressed.has('KeyW'),'the key is still down');const x=player.x,z=player.z;run(.5);assert(hypot(player.x-x,player.z-z)>.8,'and he runs '+hypot(player.x-x,player.z-z));pressed.clear();}
// 6. Nobody walks back through the shut door.
Object.assign(player,{x:Tube.ROOM.x+.2,z:Tube.ROOM.z+.5,inv:99});run(.1);enter();run(2,()=>Tube.phase==='safe');assert.equal(Tube.phase,'safe');
for(let x=-1.2;x<1.3;x+=.2)assert(!county.valid(Tube.X(Tube.EXIT)+x,412.2,.33),'shut at '+x);
{let low=1e9;for(const k of ['KeyS','KeyA','KeyD','KeyW','ArrowDown']){pressed.clear();pressed.add(k);run(1.5,()=>{low=max(low===1e9?-1e9:low,player.z);return false;});}pressed.clear();console.log('stays in the cell up to z',low.toFixed(2));assert(low<411.9,'inside');}
assert(Tube.air.tube[2]>.99,'the tunnel is dark');
console.log('Ammo: rounds, finds, alarms, shots over things, tunnel passed.');
}\`,context);`;
const code=head.replace("'flip','tunnel'","'flip','pack','bag','loot','ammo','swarm','tunnel'")+body;
const M=require('module'),m=new M(__dirname+'/ammo-run.cjs',module);m.filename=__dirname+'/ammo-run.cjs';m.paths=module.paths;m._compile(code,m.filename);
