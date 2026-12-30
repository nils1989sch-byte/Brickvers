'use strict';
// Spreading fire and explosions.
// Blaze.ignite(x,y,z,cells)  pour burning fuel: it runs outwards, melts the
//   snow and jumps over to zombies, trees and vehicles standing in it
// Blaze.blast(x,y,z,power)   explosion for grenades and burning vehicles
// Blaze.step(dt)  Blaze.clear()  Blaze.hot(x,z,y)  is this spot on fire?
const Blaze=(()=>{
 const CELL=.72,MAX=120,B={cells:[],trees:[],wrecks:[],ignite,blast,step,clear,hot,burn};
 const map=new Map(),key=(x,z)=>Math.round(x/CELL)*8192+Math.round(z/CELL);
 let pools=[],beat=0,ouch=0,loud=0;
 const R=(a,b)=>a+(b-a)*Math.random();
 // The surface something thrown would lie on, seen from height y.
 function floor(x,z,y=1e9){
  const t=county.topAt?.(x,z);
  return t&&t.y<y+.5?t.y:county.walkY(x,z);
 }
 function hot(x,z,y){
  const c=map.get(key(x,z));return c&&(y===undefined||abs(c.y-y)<1.3)?c:null;
 }
 function add(pool,x,z,y0,life){
  if(B.cells.length>=MAX||map.has(key(x,z)))return null;
  const y=floor(x,z,y0+.7);
  if(abs(y-y0)>.75||!land(x,z))return null;
  const c={x,z,y,t:0,life,size:R(.75,1.15),pool,tries:3};
  B.cells.push(c);map.set(key(x,z),c);pool.cells++;
  if(abs(y-ground(x,z))<.4)v.snow?.scorch?.(x,z,.62);
  for(const f of county.bucket(x,z,false)?.flora||[])if(isTree(f.type)&&hypot(f.x-x,f.z-z)<.95)kindle(f,0);
  return c;
 }
 function ignite(x,y,z,cells=26){
  const pool={x,y,z,left:cells,wait:0,cells:0};pools.push(pool);
  const at=floor(x,z,y);
  add(pool,x,z,at,R(8.5,10.5));
  for(let i=0;i<6;i++)add(pool,x+Math.sin(i*1.05)*CELL,z+Math.cos(i*1.05)*CELL,at,R(7.5,10));
  Fx.scorch(x,z,3.1,at);Fx.flare(x,at+1,z,0xff8a35,34,.5,15);
  for(let i=0;i<20;i++){const a=R(0,6.28),s=R(.5,3.6);Fx.emit('flame',x,at+.2,z,Math.sin(a)*s,R(.6,2.6),Math.cos(a)*s,R(.5,1),0,R(.35,.7));}
  sound.play('ignite',0,.9);
  return pool;
 }
 // Trees burn from the root up and pass the fire on to close neighbours.
 function kindle(f,depth){
  if(f.burnt||B.trees.length>=10)return;
  f.burnt=true;B.trees.push({f,t:0,life:R(11,15),depth,spread:R(2.5,4.5)});
 }
 // A vehicle in the flames: catches fire, burns, blows up.
 function heat(s,dt){
  if(s.blown||s===car&&driving&&B.wrecks.length)return;
  let w=B.wrecks.find(q=>q.s===s);
  if(!w){if(B.wrecks.length>=6)return;w={s,heat:0,t:-1,fuse:R(4,6.5)};B.wrecks.push(w);}
  w.heat+=dt;if(w.heat>1.1&&w.t<0){w.t=0;sound.play('ignite',0,.5);}
 }
 function burn(e,time=5){if(e.hp>0&&!(e.burn>0)){wake(e);e.scald=.35;}e.burn=max(e.burn||0,time);}
 const flank=(s,k)=>{const S=spec(s);return [s.x+sin(s.yaw)*S.hl*k,s.z+cos(s.yaw)*S.hl*k,S];};
 function step(dt){
  if(!B.cells.length&&!B.trees.length&&!B.wrecks.length&&!B.lit&&!loud)return;
  beat+=dt;const slow=beat>=.1,h=beat;if(slow)beat=0;
  for(const p of pools){
   p.wait-=dt;
   if(p.left<=0||p.wait>0)continue;
   p.wait=.055+.004*p.cells;
   // Run on from a random burning cell of this pool, mostly away from the middle.
   const own=B.cells.filter(c=>c.pool===p&&c.tries>0);if(!own.length){p.left=0;continue;}
   const c=own[floorOf(Math.random()*own.length)],out=Math.atan2(c.x-p.x,c.z-p.z),a=c.x===p.x?R(0,6.28):out+R(-1.35,1.35);
   const x=c.x+Math.sin(a)*CELL,z=c.z+Math.cos(a)*CELL,far=hypot(x-p.x,z-p.z);
   if(far<4.4&&(county.valid(x,z,.05,true)||county.topAt?.(x,z))&&add(p,x,z,c.y,R(8,10.5)-far*.75))p.left--;else c.tries--;
  }
  pools=pools.filter(p=>p.left>0||B.cells.some(c=>c.pool===p));
  const crowded=B.cells.length>50?50/B.cells.length:1;
  for(let i=B.cells.length-1;i>=0;i--){
   const c=B.cells[i];c.t+=dt;
   if(c.t>c.life){map.delete(key(c.x,c.z));B.cells.splice(i,1);Fx.emit('smoke',c.x,c.y+.1,c.z,0,.5,0,.4);continue;}
   const k=clamp(c.t*4)*clamp((c.life-c.t)/2.2);
   Fx.fire(c.x,c.y,c.z,dt*(.35+.65*k)*crowded,c.size*(.45+.55*k),.35);
  }
  for(const p of pools){
   let n=0,x=0,z=0,y=0;for(const c of B.cells)if(c.pool===p){const k=clamp((c.life-c.t)/2.2);n+=k;x+=c.x*k;z+=c.z*k;y+=c.y*k;}
   if(n>.2&&typeof Lights!=='undefined'&&slow!==undefined){const t=played*1.0,f=.82+.12*Math.sin(t*13.7+p.x)+.09*Math.sin(t*29.3+p.z);p.light=[x/n,y/n+1.1,z/n,min(46,10+n*2.2)*f,9+min(7,n*.4)];}else p.light=null;
  }
  for(let i=B.trees.length-1;i>=0;i--){
   const q=B.trees[i],f=q.f;q.t+=dt;
   const tall=(f.type===2||f.type===3?4.6:5.2)*f.s,k=clamp(q.t/3.2)*clamp((q.life-q.t)/3),up=tall*clamp(q.t/3.5),wide=(isBare(f.type)?.5:1.5)*f.s;
   for(let n=0;n<2;n++){const u=Math.random();Fx.fire(f.x+R(-.5,.5)*wide*(1-u),f.y+up*u*.9,f.z+R(-.5,.5)*wide*(1-u),dt*k*1.6,.95*(1.15-.5*u),.6);}
   if(q.t>q.spread&&q.depth<3){q.spread=1e9;
    for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(const o of county.bucket(f.x+a*20,f.z+b*20,false)?.flora||[])if(isTree(o.type)&&!o.burnt&&hypot(o.x-f.x,o.z-f.z)<3.6&&Math.random()<.6)kindle(o,q.depth+1);}
   if(q.t>q.life){f.tint=-1.75;B.trees.splice(i,1);county.last.x=1e9;}
  }
  for(let i=B.wrecks.length-1;i>=0;i--){
   const w=B.wrecks[i],[x,z,S]=flank(w.s,.55);
   if(w.t<0){if(slow&&!nearFire(w.s))w.heat-=h*.5;if(w.heat<=0)B.wrecks.splice(i,1);continue;}
   w.t+=dt;const y=ground(x,z)+S.h*.62,k=clamp(w.t/1.5);
   Fx.fire(x,y,z,dt,(.7+.7*k)*min(1.3,S.hw),1.2);
   if(w.s.blown){if(w.t>w.fuse+14)B.wrecks.splice(i,1);continue;}
   if(w.t>w.fuse&&!(w.s===car&&driving)){w.s.blown=true;blast(w.s.x,ground(w.s.x,w.s.z)+.6,w.s.z,1.15,w.s);
    if(w.s.wreck)w.s.char?.();else if(w.s.damage){w.s.damage=[1,1,1,1];w.s.lights=[false,false];refreshWreck(true,w.s);w.s.blown=false;}}
  }
  if(slow){
   ouch-=h;
   let lit=0;
   if(typeof Swarm!=='undefined'&&Swarm.on)lit=Swarm.scorch(hot,h);
   else for(const e of enemies){
    if(e.hp<=0)continue;
    if(abs(e.x-focus().x)<60&&hot(e.x,e.z,county.walkY(e.x,e.z)))burn(e);
    if(!(e.burn>0))continue;
    lit++;e.burn-=h;e.scald-=h;
    if(e.scald<=0){e.scald=.5;e.hp--;Materials.hit(e.m);
     if(e.hp<=0){kill(e);ragdoll(e,{x:R(-1,1),y:.6,z:R(-1,1)});}}
    else if(Math.random()<h*.8)Horde.neighbours(e,.95,o=>{if(o.hp>0)burn(o,4);});
   }
   B.lit=lit;
   for(const s of [...fleet,...(typeof Parked!=='undefined'?Parked.list:[])])if(abs(s.x-focus().x)<50&&abs(s.z-focus().z)<50&&nearFire(s))heat(s,h);
   if(!driving&&hot(player.x,player.z,county.standY(player.x,player.z))&&player.inv<=0){
    player.hp=max(0,player.hp-15*h);player.calm=0;
    if(ouch<=0){ouch=.55;hit=.3;action=played;pad.rumble?.(.5,120);sound.play('hurt',0,.5);}
    if(!player.hp){dialog('dead');sound.play('loss');return;}
   }
   const f=focus();let near=0;
   for(const c of B.cells)near=max(near,1-hypot(c.x-f.x,c.z-f.z)/26);
   for(const t of B.trees)near=max(near,1-hypot(t.f.x-f.x,t.f.z-f.z)/30);
   for(const w of B.wrecks)if(w.t>=0)near=max(near,1-hypot(w.s.x-f.x,w.s.z-f.z)/28);
   loud=near;sound.fire?.(near);
  }
  if(!(typeof Swarm!=='undefined'&&Swarm.on)){
   let k=0;for(const e of enemies)if(e.burn>0&&(e.hp>0||e.dead<2.2)&&!e.rag&&k++<16){if(e.hp<=0)e.burn-=dt;Fx.fire(e.x+R(-.1,.1),county.walkY(e.x,e.z)+(e.hp>0?R(.35,1.35):.15),e.z+R(-.1,.1),dt*.8,.62,.5);}
  }
 }
 // Lights are collected once per drawn frame (materials.js flush empties them).
 B.glow=()=>{
  if(typeof Lights==='undefined')return;
  for(const p of pools)if(p.light)Lights.request(p.light[0],p.light[1],p.light[2],0xff7a2c,p.light[3],p.light[4],5);
  for(const q of B.trees)Lights.request(q.f.x,q.f.y+2.2,q.f.z,0xff7a2c,26*clamp(q.t/3)*clamp((q.life-q.t)/3)*(.85+.15*Math.sin(played*17+q.f.x)),15,4);
  for(const w of B.wrecks)if(w.t>=0){const [x,z]=flank(w.s,.55);Lights.request(x,ground(x,z)+1.9,z,0xff7a2c,18*clamp(w.t)*(.85+.15*Math.sin(played*19)),12,4);}
 };
 const floorOf=Math.floor,isBare=t=>t===2||t===3;
 function nearFire(s){
  if(!B.cells.length)return false;
  const [,,S]=flank(s,0);
  for(const k of [-.8,-.3,.3,.8])for(const w of [-1,1])if(hot(s.x+sin(s.yaw)*S.hl*k+cos(s.yaw)*S.hw*w,s.z+cos(s.yaw)*S.hl*k-sin(s.yaw)*S.hw*w))return true;
  return false;
 }
 function blast(x,y,z,power=1,from=null){
  const f=focus(),d0=hypot(f.x-x,f.z-z);
  if(typeof Wild!=='undefined')Wild.scare(x,z,90);
  if(typeof Swarm!=='undefined'&&Swarm.on)Swarm.blast(x,y,z);
  else{
   Fx.explode(x,y,z,power);
   for(const e of enemies){
    if(e.hp<=0)continue;
    const dx=e.x-x,dz=e.z-z,d=hypot(dx,dz)+.01,k=1-d/(7.5*power);
    if(d<30)wake(e);
    if(k<=0||abs(county.walkY(e.x,e.z)-y)>3.4)continue;
    const heavy=Horde.TYPES[e.kind]?.heavy||0;
    e.hp-=k>.42?6:k>.18?2:1;e.stagger=.5;Materials.hit(e.m);
    if(e.hp<=0){kill(e);ragdoll(e,{x:dx/d*(4+12*k),y:3+7*k*Math.random(),z:dz/d*(4+12*k)});if(k>.3&&typeof Limbs!=='undefined')Limbs.blow(e,dx/d,dz/d,3+4*k,k>.6?2+(Math.random()*3|0):1,.5);if(k>.55&&Math.random()<.3)e.burn=2.2;
     Gore.shot({x:e.x,y:county.walkY(e.x,e.z)+1,z:e.z,dx:dx/d,dz:dz/d,kill:true,indoor:!!county.roomAt(e.x,e.z)});}
    else county.move(e,dx/d*k*(heavy?.6:2),dz/d*k*(heavy?.6:2));
   }
   if(d0<30){v.shake?.(.75*(1-d0/34));pad.rumble?.(1-d0/40,350);if(d0<16)slowmo=max(slowmo,.05);}
   sound.play('blast',0,clamp(1.1-d0/60));
  }
  // Player: hurt but never killed outright by the own grenade.
  if(!driving&&!(typeof Swarm!=='undefined'&&Swarm.on)&&d0<5&&abs(county.standY(player.x,player.z)-y)<3){player.hp=max(1,player.hp-45*(1-d0/5));player.calm=0;hit=.39;action=played;sound.play('hurt');}
  for(const s of [...fleet,...(typeof Parked!=='undefined'?Parked.near(x,z,9):[])]){
   if(s===from)continue;
   const dx=s.x-x,dz=s.z-z,d=hypot(dx,dz)||1,k=1-max(0,d-1.5)/(6.5*power);if(k<=0||s===car&&driving&&d<.5)continue;
   const j=k*9/handling(s).mass;
   s.vx=(s.vx||0)+dx/d*j;s.vz=(s.vz||0)+dz/d*j;s.spin=(s.spin||0)+R(-1,1)*j*.35;
   if(typeof Parked!=='undefined'&&s.wreck)Parked.wake(s);else{impact(k*9,dx/d,dz/d,0,s);if(typeof Flip!=='undefined')Flip.struck(s,k*9,dx/d,dz/d,null,true);}
   if(k>.45&&Math.random()<.5&&from===null)for(let n=0;n<3;n++)heat(s,.4);
  }
  // Fences, bins and signs fly; lamp posts snap.
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(const o of county.looseCells.get(county.cellKey(x+i*20,z+j*20))||[]){
   const dx=o.x-x,dz=o.z-z,d=hypot(dx,dz);if(o.down||d>4.6*power||o.tier>1&&d>3)continue;
   const s=(1-d/6)*(o.tier?7:11);county.fell(o,dx/(d||1)*s,dz/(d||1)*s,s,x,z);
  }
  for(let n=0;n<2;n++){const p=county.knock(x,z,R(-1,1),R(-1,1),9);if(!p)break;}
  Shards.burst(x,y+.4,z,0,0,16,true);
  if(abs(y-ground(x,z))<1.6)for(let i=0;i<9;i++){const a=i*.7,r=i?1.05*(1+(i&1)*.5):0;v.snow?.scorch?.(x+Math.sin(a)*r,z+Math.cos(a)*r,1);}
 }
 function clear(){B.cells.length=B.trees.length=B.wrecks.length=0;pools=[];map.clear();B.lit=loud=0;sound.fire?.(0);}
 return B;
})();
