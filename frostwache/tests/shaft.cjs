// Story mode, chapter 3 (shaft.js): the way through the passages, steam and
// valve, water, sleepers, the fan and its fight, the last room, the door, saves.
const fs=require('fs'),assert=require('assert');
const src=fs.readFileSync(__dirname+'/story.cjs','utf8'),head=src.slice(0,src.indexOf('const free='));
const body=`
Story.start(0,3);
assert(Story.chapter===3&&!driving&&!Story.cut&&mode==='play');
const H=Shaft.hall,X=Shaft.X,Z=Shaft.Z;assert(county.roomAt(player.x,player.z)===H&&county.openHouse===H,'stands in the hall');
const run=(s,f)=>{for(let n=Math.round(s*60);n--;){clock+=1/60;tick(1/60);Story.frame(1/60);if(f&&f())return true;}return false;};
const to=(u,v)=>Object.assign(player,{x:X(u),z:Z(v),vx:0,vz:0,hop:null,air:null});
const flood=(goal=()=>false,ok=()=>true)=>{const k=(x,z)=>Math.round(x*2.5)+','+Math.round(z*2.5),q=[[player.x,player.z]],seen=new Map([[k(player.x,player.z),null]]);
 for(let n=0;n<q.length;n++){const [x,z]=q[n];if(goal(x,z)){const way=[];let c=q[n];while(c){way.unshift(c);c=seen.get(k(...c));}return {way,seen,k};}
  for(const [a,b] of [[-.4,0],[0,.4],[0,-.4],[.4,0]]){const c=k(x+a,z+b);if(!seen.has(c)&&ok(x+a,z+b)&&county.valid(x+a,z+b,.36)){seen.set(c,q[n]);q.push([x+a,z+b]);}}}return {way:null,seen,k};};
const near=(u,v,r=1.3)=>(x,z)=>hypot(x-X(u),z-Z(v))<r;
// 1. The plan: level ground, closed walls, the way ends at the fan until it stands.
assert(Shaft.length>180&&Shaft.length<260,'length '+Shaft.length);
for(const [n,a,b,c,d] of Shaft.PLAN)assert(abs(ground(X((a+b)/2),Z((c+d)/2))-10)<1e-6,n);
const all=flood();
for(const c of all.seen.keys()){const [a,b]=c.split(',').map(q=>q/2.5),u=-1500-a,v=b-600;assert(Shaft.PLAN.some(([,p,q,r,s])=>u>p-.3&&u<q+.3&&v>r-.3&&v<s+.3),'leaks out at '+u+' '+v);}
const got=(u,v)=>{for(let a=0;a<TAU;a+=.3)for(const r of [.3,.8,1.2])if(all.seen.has(all.k(X(u)+sin(a)*r,Z(v)+cos(a)*r)))return true;return false;};
assert(got(Shaft.VALVE.u,Shaft.VALVE.v)&&got(Shaft.LEVER.u,Shaft.LEVER.v),'valve and lever');assert(!got(90,-87)&&!got(56,-92.5)&&!got(73.5,-105),'shut');
for(const n of Story.NOTES.filter(n=>n.ch===3&&n.id==='n5'))assert(got(n.u,n.v),n.id);
// 2. Steam bars the way, and says why; the valve stops it.
to(26,-20.5);player.inv=0;player.hp=100;run(.6);assert(player.hp<=87&&player.hp>50,'steam hurts '+player.hp);assert(!Story.gate());
to(Shaft.VALVE.u,-26.2);assert.equal(caseLabel(),'Zudrehen');enter();assert(!Shaft.steam&&!Story.gate());
to(26,-20.5);player.hp=100;player.inv=0;for(const e of [...enemies])if(dist(e,player)<20)kill(e);run(1.2);assert.equal(player.hp,100,'steam is off');
// 3. Way to the fan hall: checkpoints, sleepers lie still, water slows.
Story.start(0,3);const S0=enemies.filter(e=>e.sleep).length;console.log('asleep',S0);assert(S0>=8,'sleepers '+S0);
assert(enemies.every(e=>county.roomAt(e.x,e.z)===H));
to(Shaft.VALVE.u,-26.2);enter();to(1.5,3);
assert(Shaft.wet(X(40),Z(-50))>.4&&!Shaft.wet(X(60),Z(-50))&&!Shaft.wet(X(32.5),Z(-35)));
const walk=flood(near(73.5,-79));assert(walk.way,'a way to the fan hall');
let step0=0,marks=[],known=new Set(enemies),i=0;let y=county.walkY(player.x,player.z);
while(i<walk.way.length){[player.x,player.z]=walk.way[i++];player.inv=9;player.hp=100;const w=county.walkY(player.x,player.z);step0=max(step0,abs(w-y));y=w;run(.1);
 for(const e of enemies)if(!known.has(e)){known.add(e);assert(county.roomAt(e.x,e.z)===H,'in the hall');}if(marks.at(-1)!==Story.cp)marks.push(Story.cp);for(const e of enemies)if(dist(e,player)<5)kill(e);}
console.log('met',known.size,'checkpoints',marks.join(),'step',step0.toFixed(2));assert.equal(marks.join(),'0,1,2,3');assert(step0<.25);assert(known.size>=12&&known.size<=20);
// 4. Mains on: they come, find the way, the fan stops, the way is free.
Story.start(3,3);assert(Shaft.phase==='way'&&H.power==='off');
{player.inv=9;for(const e of [...enemies])if(hypot(e.x-X(74),e.z-Z(-87))<20)kill(e);const e=spawn(X(82),Z(-87),'shambler',false,H);to(76,-87);e.alert=true;e.x=X(83.4);run(.2);assert(e.hp<=0,'the fan takes them');}
player.hp=100;player.inv=0;to(83.5,-87);run(.3);assert(player.hp<100&&player.hp>30&&player.x>X(83.4),'the fan throws him back '+player.hp);
to(Shaft.LEVER.u,-96.7);assert.equal(caseLabel(),'Strom einschalten');enter();assert(Shaft.phase==='fight'&&H.power==='on'&&!Story.gate());
let most=0,came=new Set(),close=0,gone=0;const T0=clock;
assert(run(70,()=>{player.inv=9;player.hp=100;for(const e of enemies)if(e.hp>0){if(!came.has(e)){came.add(e);}if(dist(e,player)<2.6&&!e.near){e.near=1;close++;if(close%3)kill(e);}}most=max(most,enemies.filter(e=>e.hp>0).length);return Shaft.phase==='free';}),'the fan stops');
console.log('fight',(clock-T0).toFixed(0)+'s','came',came.size,'reached him',close,'at most',most);assert(came.size>=18&&close>=12&&most<=30);
for(const e of [...enemies])kill(e);const on=flood(near(95.5,-111));assert(on.way,'through the fan and up the stairs');
// 5. Up the stairs; the camera finds them; quiet there; note; the door.
y=county.walkY(player.x,player.z);step0=0;let seen=false;for(const c of on.way){[player.x,player.z]=c;const w=county.walkY(player.x,player.z);step0=max(step0,abs(w-y));y=w;run(.05);if(Story.cut==='find'){seen=true;break;}}
assert(seen&&step0<.25,'find '+step0);assert(abs(county.walkY(player.x,player.z)-H.floor-Shaft.hall.level(X(95),Z(-112)))<.05&&Shaft.hall.level(X(95),Z(-112))>3);
assert(!Story.gate());{let e=0;assert(run(12,()=>{const q=Story.eye();if(q)e=max(e,hypot(q.x-player.x,q.z-player.z));return !Story.cut;}),'control comes back');assert(e>1.5,'looks at them '+e);}
assert.equal(Story.cp,4);assert(!enemies.some(e=>e.hp>0&&hypot(e.x-player.x,e.z-player.z)<18),'nobody there');
const last=flood();for(const n of Story.NOTES.filter(n=>n.id==='n6')){let ok=null;for(let a=0;a<TAU&&!ok;a+=.2)for(const r of [.7,1.1,1.5])if(last.seen.has(last.k(n.x+sin(a)*r,n.z+cos(a)*r)))ok=[n.x+sin(a)*r,n.z+cos(a)*r];assert(ok,'note');to(-1500-ok[0],ok[1]-600);assert.equal(caseLabel(),'Lesen');enter();assert(Story.notes.includes('n6'));Story.close();mode='play';}
to(Shaft.EXIT.u,-118);assert(last.seen.has(last.k(player.x,player.z))||county.valid(player.x,player.z,.33));assert.equal(caseLabel(),'Tür öffnen');enter();assert.equal(Story.cut,'open');assert(run(8,()=>Story.cut==='end'),'ends');
{const s=Story.saved();assert(s.done&&s.chapter===3);}run(3);assert(Story.chapter===3&&!Story.turn);
// 6. Every checkpoint starts in a sound place; death goes back to it.
for(let c=0;c<5;c++){Story.start(c,3);assert(!Story.cut&&county.valid(player.x,player.z,.33)&&county.roomAt(player.x,player.z)===H,'cp '+c);assert.equal(Shaft.phase,c===4?'free':'way');assert.equal(Shaft.steam,c===0);run(.5);assert(player.hp===100||player.hp>60);}
Story.start(3,3);to(Shaft.LEVER.u,-96.7);enter();player.inv=0;run(60,()=>player.hp<=0);assert(player.hp<=0&&mode==='dead','standing still is no way out');reset();
assert(player.hp>0&&Shaft.phase==='way'&&H.power==='off'&&Story.cp===3&&!H.alarm);
// 7. On from the second chapter, with an old save too; back leaves nothing behind.
localStorage.setItem(Story.KEY,JSON.stringify({version:1,chapter:2,cp:3,done:true,notes:['n1'],player:{hp:80,kills:9}}));
assert.equal(Story.saved().chapter,3);Story.start();assert(Story.chapter===3&&Story.cp===0&&player.kills===9&&Story.notes.includes('n1'));
Story.start(3,2);assert(Tube.on&&!Shaft.on);Story.finish();assert(run(6,()=>Story.chapter===3),'walks on');assert(!Story.cut&&Shaft.on&&!Tube.on&&county.roomAt(player.x,player.z)===H);
console.log('Shaft: way, steam, water, fan, last room and saves passed.');
}\`,context);`;
const code=head.replace("'flip','tunnel','shaft'","'flip','swarm','tunnel','shaft'")+body;
const M=require('module'),m=new M(__dirname+'/shaft-run.cjs',module);m.filename=__dirname+'/shaft-run.cjs';m.paths=module.paths;m._compile(code,m.filename);
