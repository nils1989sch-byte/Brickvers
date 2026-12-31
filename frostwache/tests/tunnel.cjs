// Story mode, chapter 2 (tunnel.js, Swarm.corridor): the hall behind the edge of
// the map, a free way, the event, the chase on foot, the door, saves.
const fs=require('fs'),vm=require('vm'),assert=require('assert');
const src=fs.readFileSync(__dirname+'/story.cjs','utf8'),head=src.slice(0,src.indexOf('const free='));
const body=`
Story.start(0,2);
assert(Story.chapter===2&&!driving&&!Story.cut&&mode==='play');
const H=Tube.hall,P=player;assert(county.roomAt(P.x,P.z)===H&&county.openHouse===H,'stands in the hall');
const run=(s,f)=>{for(let n=Math.round(s*60);n--;){clock+=1/60;tick(1/60);Story.frame(1/60);if(f&&f())return true;}return false;};
// 1. One floor, walls all around, a free way to the door.
for(let d=0;d<600;d+=7)assert(abs(county.walkY(Tube.X(d),420)-H.floor)<1e-6);
assert(abs(ground(Tube.X(300),420)-ground(-1394,420))<.02,'level');
const from=(x,z,goal)=>{const q=[[x,z]],seen=new Map(),k=(x,z)=>Math.round(x*2.5)+','+Math.round(z*2.5);seen.set(k(x,z),null);
 for(let n=0;n<q.length;n++){const [x,z]=q[n];if(goal(x,z)){const way=[];let c=q[n];while(c){way.unshift(c);c=seen.get(k(...c));}return {way,n};}
  for(const [a,b] of [[-.4,0],[0,.4],[0,-.4],[.4,0]]){const c=k(x+a,z+b);if(!seen.has(c)&&Story.allowed(x+a,z+b,1.1)&&county.valid(x+a,z+b,.36)){seen.set(c,q[n]);q.push([x+a,z+b]);}}}return {way:null,n:q.length,far:min(...q.map(c=>c[0]))};};
const inside=from(P.x,P.z,(x,z)=>abs(x-Tube.ROOM.x)<.4&&z<Tube.ROOM.z+1);
assert(inside.way,'the door can be reached, got to d '+(Tube.X(0)-inside.far));
{const out=from(P.x,P.z,(x,z)=>x>Tube.X(-13)||x<Tube.X(Tube.EXIT+19)||z>428||z<404);assert(!out.way,'nobody leaves the tunnel '+out.way?.at(-1));}
for(const n of Story.NOTES.filter(n=>n.ch===2)){let ok=false;for(let a=0;a<TAU&&!ok;a+=.3)for(const r of [.7,1.1,1.5])if(county.valid(n.x+sin(a)*r,n.z+cos(a)*r,.33))ok=true;assert(ok,'can stand at '+n.id);}
// 2. The quiet half: small groups, seen late, all inside the hall.
let known=new Set(),met=0;const marks=[];let i=0;
while(i<inside.way.length&&!Story.cut){
 [P.x,P.z]=inside.way[i];i+=2;P.inv=9;P.hp=100;run(.1);
 for(const e of enemies)if(!known.has(e)){known.add(e);met++;assert(county.roomAt(e.x,e.z)===H&&dist(e,P)>14,'unseen '+dist(e,P));}
 if(marks.at(-1)!==Story.cp)marks.push(Story.cp);for(const e of enemies)if(dist(e,P)<9)kill(e);
}
console.log('met',met,'checkpoints',marks.join());assert(met>=17&&met<=24,'met '+met);assert.equal(marks.join(),'0,1,2,3');
// 3. The event: lights out, the crowd appears, control comes back.
assert.equal(Story.cut,'roar');let eyes=0;assert(run(9,()=>{eyes=max(eyes,(Story.eye()?.x??P.x)-P.x);return !Story.cut;}),'the event ends');
assert(Swarm.on&&Swarm.count>=1000&&eyes>20&&H.power==='off','crowd '+Swarm.count+' eye '+eyes);
let lead0=Swarm.lead();console.log('lead at the start',lead0.toFixed(1));assert(lead0>9&&lead0<34,"lead "+lead0);
let astray=0;Swarm.each((x,y,z,st)=>{if(st<2&&(z>428.2||z<411.9)){astray++;console.log("astray",x,z);}});assert.equal(astray,0,'crowd inside the walls');
// 4. Whoever keeps running reaches the door; whoever stands still does not live.
const chase=(speed)=>{const w=from(P.x,P.z,(x,z)=>abs(x-Tube.ROOM.x)<.4&&z<Tube.ROOM.z+1).way;let k=0,low=99,sky=0;P.inv=0;P.hp=100;
 const clear=(a,b)=>{const n=Math.ceil(hypot(a[0]-b[0],a[1]-b[1])/.25);for(let i=1;i<=n;i++)if(!county.valid(mix(a[0],b[0],i/n),mix(a[1],b[1],i/n),.33))return false;return true;};
 const T0=clock;let at=[P.x,P.z],log=[];
 while(k<w.length-1&&P.hp>0&&clock-T0<120){
  let j=min(w.length-1,k+34);while(j>k+1&&!clear(at,w[j]))j-=3;j=max(j,k+1);const g=w[j],l=hypot(g[0]-at[0],g[1]-at[1]),s=min(l,speed/60);
  if(l>.001)at=[at[0]+(g[0]-at[0])/l*s,at[1]+(g[1]-at[1])/l*s];if(l<.25)k=j;else while(k<j&&hypot(w[k+1][0]-at[0],w[k+1][1]-at[1])<hypot(w[k][0]-at[0],w[k][1]-at[1]))k++;
  [P.x,P.z]=at;P.pace=speed;clock+=1/60;tick(1/60);Story.frame(1/60);const q=Swarm.lead();low=min(low,q);sky=max(sky,Swarm.flying);if(!(log.n=(log.n||0)+1)||log.n%120===0)log.push(q.toFixed(0)+'/'+P.hp.toFixed(0));if(mode==='dead')break;}
 console.log(log.join(' '));
 return {hp:P.hp,low,sky,t:clock-T0,k:k/w.length};};
const r=chase(5.9);console.log('chase',JSON.stringify(r));assert(r.hp>25&&r.k>.99,'can be won '+JSON.stringify(r));assert(r.sky>40,'they leap over the cars '+r.sky);assert(r.low<13,'close behind '+r.low);
// 5. The door.
assert.equal(caseLabel(),'Zuziehen');enter();assert(run(2,()=>Tube.phase==='safe'),'shuts');
{let n=0;Swarm.each((x,y,z,st)=>{if(st<2&&z<412&&abs(x-Tube.ROOM.x)<2.4)n++;});assert.equal(n,0,'nobody in the cell');}
P.inv=0;P.hp=60;run(6);assert(P.hp>=60,'safe behind steel');assert(Swarm.on);
{let n=0;Swarm.each((x,y,z,st)=>{if(st<2&&hypot(x-Tube.X(Tube.EXIT),z-413)<6)n++;});console.log('at the door',n);assert(n>25,'they press against the door '+n);}
const N4=Story.NOTES[3];Object.assign(P,{x:N4.x,z:N4.z+.9});assert.equal(caseLabel(),'Lesen');enter();assert(Story.notes.includes('n4'));Story.close();mode='play';
Object.assign(P,{x:Tube.ROOM.x-.75,z:Tube.ROOM.z-Tube.ROOM.hd+.7});assert.equal(caseLabel(),'Weiter');enter();assert.equal(Story.cut,'end');assert(!Story.saved().done&&Story.saved().chapter===3&&Story.saved().cp===0);
// 6. Death in the chase: the last checkpoint, the crowd gone; standing still kills.
Story.start(3,2);assert(!Swarm.on&&Tube.phase==='quiet'&&H.power==='tired');player.x=Tube.X(Tube.EVENT+1);assert(run(12,()=>Tube.phase==='run'));
player.inv=0;run(30,()=>player.hp<=0);assert(player.hp<=0&&mode==='dead','standing still is no way out');
reset();assert(player.hp>0);assert(!Swarm.on&&Story.cp===3&&Story.chapter===2&&county.openHouse===H);
// 7. From the first chapter into the second, with an old save too.
localStorage.setItem(Story.KEY,JSON.stringify({version:1,chapter:1,cp:5,done:true,notes:['n1'],player:{hp:80,kills:9}}));
assert.equal(Story.saved().chapter,2);Story.start();assert(Story.chapter===2&&Story.cp===0&&player.kills===9&&Story.notes.includes('n1'));
Story.start(5,1);assert(Story.chapter===1&&!county.roomAt(player.x,player.z));{const q=Story.route.at(-2);Object.assign(player,{x:q.x,z:q.z});}
assert(run(6,()=>Story.chapter===2),'walks on into the tunnel');assert(!Story.cut&&Story.cp===0&&county.roomAt(player.x,player.z)===H&&Story.saved().chapter===2);
console.log('Tunnel: hall, event, chase, door and saves passed.');
}\`,context);`;
const code=head.replace("'flip','tunnel','shaft'","'flip','swarm','tunnel','shaft'")+body;
const M=require('module'),m=new M(__dirname+'/tunnel-run.cjs',module);m.filename=__dirname+'/tunnel-run.cjs';m.paths=module.paths;m._compile(code,m.filename);
