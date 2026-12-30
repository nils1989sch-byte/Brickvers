'use strict';
// Zombie variety, horde events and crowd helpers. Loaded before gore.js and
// play.js; it calls play.js globals (spawn, enemies, focus, player, county,
// sound, pad, v) only at run time.
//
// Horde.TYPES            per-kind parameters (hp, speed, bite, hearing, look)
// Horde.pick(night)      a kind for an ambient spawn
// Horde.dress(m,kind)    scale and tint an Actors.person() model in place
// Horde.build(list)      spatial grid of living zombies (2 m cells)
// Horde.separate(e)      push away from close neighbours, read from the grid
// Horde.neighbours(e,r,fn) visit living zombies within r metres
// Horde.update(dt,p,night) horde timer, spawn, march and end
// Horde.start(angle?)    force a horde now (angle: compass radians, 0 = north)
// Horde.banner()         text for #horde or ''
// Horde.marker()         {x,z,warn} for radar and map, or null
// Horde.reset()          calm state, new timer
var Horde=(()=>{
 const TYPES={
  // Slow, the bulk of every crowd.
  shambler:{hp:3,speed:[.75,1.45],march:[1.35,1.9],scale:[.94,1.06],bite:13,hear:1,heavy:0,tint:null},
  // Quick and fragile, hears further. Pale, a little smaller.
  runner:{hp:2,speed:[2.7,3.5],march:[2.7,3.4],scale:[.9,.97],bite:9,hear:1.35,heavy:0,tint:0xc4d2de},
  // Jumps at the player (leaper.js). Any model, but as pale as snow.
  leaper:{hp:2,speed:[3.2,3.7],march:[2.7,3.3],scale:[.95,1.02],bite:9,hear:1.35,heavy:0,tint:0xc9e4f2,glow:2.3},
  // Big and slow (switched off, see BIG), takes many hits, bites hard, shoves vehicles.
  brute:{hp:12,speed:[.85,1.15],march:[1.3,1.6],scale:[1.3,1.42],bite:22,hear:.85,heavy:1,tint:0x9a8676}
 };
 const NAMES=['NORDEN','NORDOSTEN','OSTEN','SÜDOSTEN','SÜDEN','SÜDWESTEN','WESTEN','NORDWESTEN'];
 // Timing in seconds of play. Night hordes come more often.
 // Members appear only off screen (play.js inSight), REACH metres out.
 const FIRST=[110,70],GAP=[[120,190],[70,115]],SIZE=[35,60],LIFE=180,REACH=60;
 const roll=(a,b)=>a+(b-a)*random();
 // Later days bring more runners and brutes.
 // BIG: share of brutes. 0 on the user's wish: no oversized zombies.
 const BIG=0;
 function pick(night){
  const r=random()/(1+.12*Math.min(6,typeof dayCount==='function'?dayCount():0));
  return night?(r<.3?'runner':r<.3+.13*BIG?'brute':'shambler'):(r<.18?'runner':r<.18+.09*BIG?'brute':'shambler');
 }
 // Tinted copies of the shared person materials, one per kind and material.
 const tinted=new Map();
 function dress(m,kind){
  const t=TYPES[kind]||TYPES.shambler;
  m.scale.multiplyScalar(roll(t.scale[0],t.scale[1]));
  if(!t.tint||kind==='brute'&&m.userData.skin)return m; // the giants have their own look
  m.traverse(o=>{
   if(!o.isMesh||!o.material)return;
   const id=kind+':'+o.material.uuid;
   if(!tinted.has(id)){const c=o.material.clone();c.color.setHex(t.tint);if(o.isSkinnedMesh)c.color.lerp(new THREE.Color(0xffffff),.6).multiplyScalar(t.glow||1);tinted.set(id,c);}
   o.material=tinted.get(id);
  });
  return m;
 }

 // ── Spatial grid (bin lattice): neighbour queries without O(n²) ─────────
 const CELL=2,grid=new Map(),cells=[];let used=0;
 const key=(i,j)=>(i+32768)*65536+(j+32768);
 function build(list){
  for(let i=0;i<used;i++)cells[i].length=0;
  grid.clear();used=0;
  for(const e of list){
   if(e.hp<=0)continue;
   const k=key(Math.floor(e.x/CELL),Math.floor(e.z/CELL));
   let c=grid.get(k);
   if(!c){c=cells[used]||(cells[used]=[]);used++;grid.set(k,c);}
   c.push(e);
  }
 }
 function neighbours(e,r,fn){
  const i0=Math.floor((e.x-r)/CELL),i1=Math.floor((e.x+r)/CELL),j0=Math.floor((e.z-r)/CELL),j1=Math.floor((e.z+r)/CELL);
  for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){
   const c=grid.get(key(i,j));if(!c)continue;
   for(const o of c){
    if(o===e||o.hp<=0)continue;
    const dx=e.x-o.x,dz=e.z-o.z,d2=dx*dx+dz*dz;
    if(d2<r*r)fn(o,dx,dz,d2);
   }
  }
 }
 const push={x:0,z:0};
 // Separation: keep about a body width between zombies.
 function separate(e,r=.95){
  push.x=push.z=0;
  neighbours(e,r,(o,dx,dz,d2)=>{
   const d=Math.sqrt(d2)||.01,w=(r-d)/r;
   push.x+=dx/d*w;push.z+=dz/d*w;
  });
  return push;
 }

 // ── Horde events ───────────────────────────────────────────────────────
 const state={phase:'calm',timer:FIRST[0],x:0,z:0,vx:0,vz:0,angle:0,size:0,members:[],killed:0,
  age:0,growl:0,label:'',show:0,count:0};
 const night=()=>typeof Daycycle!=='undefined'&&(Daycycle.time<6.5||Daycycle.time>19.5);
 function reset(){
  state.phase='calm';state.members=[];state.size=state.killed=state.age=0;state.label='';state.show=0;
  state.timer=FIRST[night()?1:0];
 }
 // Compass sector seen from p (north is -z on the county map).
 function compass(dx,dz){
  const a=Math.atan2(dx,-dz);
  return NAMES[((Math.round(a/(Math.PI/4))%8)+8)%8];
 }
 // Fraction of open, walkable ground around a point.
 function openness(x,z){
  let ok=0;
  for(let k=0;k<12;k++){
   const a=k/12*Math.PI*2,r=3+(k%3)*3,px=x+Math.sin(a)*r,pz=z+Math.cos(a)*r;
   if(land(px,pz)&&county.valid(px,pz,.4)&&!county.roomAt(px,pz))ok++;
  }
  return ok/12;
 }
 function start(angle){
  if(state.phase==='march')return false;
  const p=focus();
  const want=Number.isFinite(angle)?angle:random()*Math.PI*2;
  // Try the wanted side first, then turn until the ground is open (not sea, not a wall of houses).
  let best=null,score=-1;
  for(let k=0;k<16;k++){
   const a=want+(k%2?1:-1)*Math.ceil(k/2)*Math.PI/8;
   const x=p.x+Math.sin(a)*REACH,z=p.z-Math.cos(a)*REACH;
   // A centre on screen (very wide or tall windows) is a poor start.
   // An open line to the player (no house in the way) is preferred.
   const s=openness(x,z)-(typeof inSight==='function'&&inSight(x,z,6)?.5:0)+(county.clearPath({x,z},p)?.2:0);
   if(s>score){score=s;best={a,x,z};}
   if(s>.95)break;
  }
  if(!best||score<.25)return false;
  // Hordes grow with the days: a fifth more each, up to twice the size.
  const day=typeof dayCount==='function'?dayCount():0;
  const size=Math.min(typeof v!=='undefined'&&v?.low?60:96,Math.round(roll(SIZE[0],SIZE[1])*Math.min(2,1+.2*day)));
  const members=[],leapers=Math.min(7,4+day);
  for(let n=0,tries=0;n<size&&tries<size*6;tries++){
   // A loose blob, longer across the march than along it.
   const r=Math.sqrt(random())*8,t=random()*Math.PI*2;
   const ox=Math.sin(t)*r*1.3,oz=Math.cos(t)*r*.8;
   const ca=Math.cos(best.a),sa=Math.sin(best.a);
   const x=best.x+ox*ca-oz*sa,z=best.z+ox*sa+oz*ca;
   if(typeof inSight==='function'&&inSight(x,z))continue;
   const kind=n<leapers?'leaper':random()<.16?'runner':random()<.1*BIG?'brute':'shambler';
   const e=spawn(x,z,kind,true);
   if(!e)continue;
   e.horde=true;e.slot={x:x-best.x,z:z-best.z};members.push(e);n++;
  }
  if(members.length<12){for(const e of members){e.hp=0;e.dead=99;}return false;}
  Object.assign(state,{phase:'march',x:best.x,z:best.z,vx:0,vz:0,angle:best.a,size:members.length,members,
   killed:0,age:0,growl:0,label:'HORDE · '+compass(best.x-p.x,best.z-p.z),show:0});
  sound.play('distant',0,.8);sound.play('growl',0,.9);
  pad.rumble?.(.35,420);v.shake?.(.12);
  if(typeof say==='function')say('Eine Horde zieht heran',2.4);
  return true;
 }
 function finish(){
  const alive=state.members.filter(e=>e.hp>0);
  for(const e of alive){e.horde=false;e.slot=null;}
  const broken=state.killed>=state.size*.5;
  state.label=broken?'HORDE ZERSCHLAGEN':'HORDE ABGEHÄNGT';state.show=3.2;
  state.phase='calm';state.members=[];
  state.timer=roll(...GAP[night()?1:0]);
  if(broken&&typeof player!=='undefined'){player.hordes=(player.hordes|0)+1;sound.play('win',0,.5);}
 }
 function update(dt,p){
  if(state.show>0&&(state.show-=dt)<=0&&state.phase==='calm')state.label='';
  if(state.phase==='calm'){
   // The clock runs faster at night; a pending horde waits while the player is indoors.
   state.timer-=dt*(night()?1.5:1);
   if(state.timer<=0){
    // Also waits while the street is already full (keeps the crowd under ~110).
    let alive=0;
    if(typeof enemies!=='undefined')for(const e of enemies)if(e.hp>0)alive++;
    if(county.roomAt(p.x,p.z))state.timer=8;
    else if(alive>(typeof crowd==='function'?crowd(p)+15:55))state.timer=15;
    else if(!start())state.timer=20;
   }
   return;
  }
  state.age+=dt;
  // Members gone from the world (despawned) count as left behind; killed ones as killed.
  let alive=0,cx=0,cz=0;
  for(const e of state.members){
   if(e.hp>0&&e.m.parent){alive++;cx+=e.x;cz+=e.z;}
  }
  state.killed=state.members.filter(e=>e.hp<=0&&e.killed).length;
  if(alive<=state.size*.25||state.age>LIFE){finish();return;}
  cx/=alive;cz/=alive;
  // The horde's anchor walks towards the player at marching pace and stays
  // close to the members' centroid, so stragglers do not drag it away.
  const dx=p.x-state.x,dz=p.z-state.z,d=Math.hypot(dx,dz)||1,pace=1.5;
  state.vx+=(dx/d*pace-state.vx)*Math.min(1,dt*1.5);state.vz+=(dz/d*pace-state.vz)*Math.min(1,dt*1.5);
  state.x+=state.vx*dt;state.z+=state.vz*dt;
  state.x+=(cx-state.x)*Math.min(1,dt*.4);state.z+=(cz-state.z)*Math.min(1,dt*.4);
  state.label='HORDE · '+compass(cx-p.x,cz-p.z);
  state.count=alive;
  // Growls from the side the horde comes from, louder when close.
  if((state.growl-=dt)<=0){
   const gd=Math.hypot(cx-p.x,cz-p.z),side=Math.sin(Math.atan2(cx-p.x,cz-p.z)-(v.yaw||0)-Math.PI/2);
   state.growl=roll(.9,1.8);
   sound.play('growl',Math.max(-1,Math.min(1,-side)),Math.max(.15,Math.min(.9,1-gd/70)));
  }
 }
 // Where a member wants to be while the horde has not noticed the player.
 const goal={x:0,z:0};
 function slot(e){
  goal.x=state.x+e.slot.x*.8;goal.z=state.z+e.slot.z*.8;
  // Lead the anchor a little so the crowd keeps walking.
  goal.x+=state.vx*1.5;goal.z+=state.vz*1.5;
  return goal;
 }
 return {TYPES,state,pick,dress,build,neighbours,separate,start,update,finish,reset,slot,compass,
  busy:()=>state.phase==='march',
  banner:()=>state.label,
  marker:()=>state.phase==='march'?{x:state.x,z:state.z,count:state.count}:null};
})();
