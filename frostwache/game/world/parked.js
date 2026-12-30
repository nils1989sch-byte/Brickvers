'use strict';
// Parked wrecks nobody can enter still have weight: vehicles push them,
// explosions throw them, they shove each other. Each one is an entry of
// Autos.Lot plus its colliders and roof; it takes the same road through
// play.js (overlap, bump, coast) as the drivable fleet.
// Parked.init(county)  Parked.list  Parked.near(x,z,r)  Parked.wake(s)
// Parked.step(dt)  Parked.draw()  Parked.reset()  Parked.save() / load(data)
const Parked=(()=>{
 const TONS={pickup:1.9,classic:1.4,merc:1.5,scarlet:1.4,wagon:1.6,suv:2.2,police:1.8,van:2.6,ambulance:3.2,humvee:3.2,army:7,plough:6.5,bus:8,semi:8,trailer:7};
 const P={list:[],awake:new Set(),init,near,wake,shift,step,draw,reset,save,load};
 let cells=new Map(),dirty=false,c0=null;
 const cell=(x,z)=>(floor(x/20)+100)*250+floor(z/20)+100;
 function file(s){
  const k=cell(s.x,s.z);if(k===s.cell)return;
  if(s.cell!==undefined){const a=cells.get(s.cell);a.splice(a.indexOf(s),1);}
  if(!cells.has(k))cells.set(k,[]);cells.get(k).push(s);s.cell=k;
 }
 function init(county){
  c0=county;P.list=[];P.awake.clear();cells=new Map();
  if(!county.lot)return;
  const roofs=new Map();
  for(const a of county.tops.values())for(const o of a)if(o.name)roofs.set(o.x+','+o.z,o);
  for(const q of county.lot.cars){
   const mass=TONS[q.name],d=Autos.D[q.name];
   if(!mass||abs(q.roll)>.35||abs(q.pitch)>.3||q.y>ground(q.x,q.z)+.45||county.roomAt(q.x,q.z)||!land(q.x,q.z))continue;
   const s={wreck:true,id:'w'+P.list.length,x:q.x,z:q.z,yaw:q.yaw,vx:0,vz:0,spin:0,damage:[0,0,0,0],q,home:{x:q.x,z:q.z,yaw:q.yaw,y:q.y,pitch:q.pitch,roll:q.roll,tint:q.tint,snow:q.snow},
    spec:{hl:d.hl,hw:d.hw,h:min(3.4,d.h),name:'Auto'},rules:{mass,armor:1},solids:null,roof:roofs.get(q.x+','+q.z)};
   s.char=()=>{q.tint=0x14110f;q.snow=0;dirty=true;};
   // Its colliders: everything whose middle lies inside the body.
   const own=new Set(),u=sin(q.yaw),w=cos(q.yaw),r=d.hl+1;
   for(let i=floor((q.x-r)/20);i<=floor((q.x+r)/20);i++)for(let j=floor((q.z-r)/20);j<=floor((q.z+r)/20);j++)
    for(const o of county.bucket(i*20,j*20,false)?.solid||[]){
     const dx=o.x-q.x,dz=o.z-q.z;
     if(!o.ride&&!o.low&&abs(dx*u+dz*w)<d.hl+.1&&abs(dx*w-dz*u)<d.hw*.8&&min(o.w,o.d)>=.4&&max(o.w,o.d)<=d.hl+.6)own.add(o);
    }
   if(!own.size)continue;
   for(const o of own)o.ride=s;
   s.solids=[...own];s.first=s.solids.map(o=>({o,x:o.x,z:o.z,w:o.w,d:o.d}));
   P.list.push(s);file(s);
  }
 }
 function near(x,z,r=12){
  const out=[];
  for(let i=floor((x-r)/20);i<=floor((x+r)/20);i++)for(let j=floor((z-r)/20);j<=floor((z+r)/20);j++){
   const a=cells.get((i+100)*250+j+100);if(a)for(const s of a)if(abs(s.x-x)<r&&abs(s.z-z)<r)out.push(s);
  }
  return out;
 }
 // Lift the colliders out of the grid, or file them again where they are now.
 function lift(list){for(const o of list)for(let i=floor((o.x-o.w)/20);i<=floor((o.x+o.w)/20);i++)for(let j=floor((o.z-o.d)/20);j<=floor((o.z+o.d)/20);j++){const a=c0.bucket(i*20,j*20,false)?.solid,k=a?a.indexOf(o):-1;if(k>=0)a.splice(k,1);}}
 const lay=o=>{for(let i=floor((o.x-o.w)/20);i<=floor((o.x+o.w)/20);i++)for(let j=floor((o.z-o.d)/20);j<=floor((o.z+o.d)/20);j++)c0.bucket(i*20,j*20,true).solid.push(o);};
 function wake(s){
  if(typeof Loot!=='undefined')Loot.touch(s);
  if(P.awake.has(s))return;
  P.awake.add(s);
  // Squares along the body from now on: they follow any direction.
  lift(s.solids);
  const {hl,hw}=s.spec,n=Math.ceil(2*hl/(1.5*hw));
  s.solids=Array.from({length:n},(_,i)=>({w:hw*.84,d:hw*.84,ride:s,t:(i/(n-1)-.5)*(2*hl-hw*1.7)}));
  place(s);s.solids.forEach(lay);
 }
 function place(s){for(const o of s.solids){o.x=s.x+sin(s.yaw)*o.t;o.z=s.z+cos(s.yaw)*o.t;}}
 // Colliders, roof and model follow the body; pitch and roll the ground.
 function follow(s){
  lift(s.solids);place(s);s.solids.forEach(lay);file(s);
  const {hl,hw}=s.spec,u=sin(s.yaw),w=cos(s.yaw),b=hl*.6,q=s.q;
  const f=ground(s.x+u*b,s.z+w*b),r=ground(s.x-u*b,s.z-w*b),l=ground(s.x+w*hw,s.z-u*hw),e=ground(s.x-w*hw,s.z+u*hw);
  q.x=s.x;q.z=s.z;q.yaw=s.yaw;q.y=(f+r)/2-.03;q.pitch=Math.atan2(r-f,2*b);q.roll=Math.atan2(l-e,2*hw);
  roof(s);s.moved=dirty=true;
 }
 // A new place for good, also after a restart (story.js).
 function shift(s,x,z,yaw){
  wake(s);P.awake.delete(s);Object.assign(s,{x,z,yaw,vx:0,vz:0,spin:0});follow(s);s.moved=false;const q=s.q;
  s.home={...s.home,x,z,yaw,y:q.y,pitch:q.pitch,roll:q.roll};s.first=s.solids.map(o=>({o,x:o.x,z:o.z,w:o.w,d:o.d}));
 }
 function roof(s){
  const o=s.roof;if(!o)return;
  for(const a of c0.tops.values()){const k=a.indexOf(o);if(k>=0)a.splice(k,1);}
  Object.assign(o,{x:s.q.x,z:s.q.z,y:s.q.y,yaw:s.q.yaw,pitch:s.q.pitch});c0.top(o);
 }
 function step(dt){
  for(const s of P.awake){
   const v0=hypot(s.vx,s.vz);
   if(v0<.03&&abs(s.spin)<.03){s.vx=s.vz=s.spin=0;s.idle=(s.idle||0)+dt;if(s.idle>.5){s.idle=0;P.awake.delete(s);follow(s);if(typeof Swarm!=='undefined'&&Swarm.on)Swarm.survey?.();}continue;}
   s.idle=0;
   // Locked wheels on snow: heavy, but it gives way.
   const k=max(0,1-5.2*dt/max(v0,.001));s.vx*=k;s.vz*=k;s.spin*=max(0,1-3.6*dt);
   const x=s.x+s.vx*dt,z=s.z+s.vz*dt,yaw=s.yaw+s.spin*dt;
   if(fits(x,z,yaw,s)){s.x=x;s.z=z;s.yaw=yaw;}
   else if(fits(x,z,s.yaw,s)){s.x=x;s.z=z;s.spin*=-.3;}
   else{if(v0>2.5)impact(v0*.6,-s.vx/v0,-s.vz/v0,0,s);s.vx*=-.15;s.vz*=-.15;s.spin*=.4;}
   for(const o of [...near(s.x,s.z,s.spec.hl+7),...fleet])if(o!==s&&!(o===car&&driving))shove(s,o);
   follow(s);
  }
 }
 // Two bodies without a driver: apart by their masses, momentum exchanged.
 function shove(a,b){
  if(abs(a.x-b.x)>14||abs(a.z-b.z)>14)return;
  const hit=overlap(a,b);if(!hit)return;
  const ma=handling(a).mass,mb=handling(b).mass,{nx,nz,depth}=hit,share=mb/(ma+mb);
  const go=(s,d)=>{const x=s.x+nx*d,z=s.z+nz*d;if(!fits(x,z,s.yaw,s))return;s.x=x;s.z=z;s.placed=false;};
  go(a,depth*share);go(b,-depth*(1-share));
  if(b.wreck)wake(b);
  const vn=(a.vx-(b.vx||0))*nx+(a.vz-(b.vz||0))*nz;
  if(vn<0){
   const J=-1.15*vn/(1/ma+1/mb),lever=(b.x-a.x)*nz-(b.z-a.z)*nx;
   a.vx+=J/ma*nx;a.vz+=J/ma*nz;b.vx=(b.vx||0)-J/mb*nx;b.vz=(b.vz||0)-J/mb*nz;
   b.spin=(b.spin||0)+clamp(lever*J/mb*.07,-1.6,1.6);a.spin-=clamp(lever*J/ma*.05,-1.2,1.2);
   if(vn<-2.2)impact(-vn*.7,-nx,-nz,0,b);
  }
  if(b.wreck)follow(b);
 }
 function draw(){if(!dirty)return;dirty=false;c0.lot.stream(c0.lotView||(()=>true));}
 function restore(s){
  P.awake.delete(s);lift(s.solids);
  s.solids=s.first.map(f=>{Object.assign(f.o,{x:f.x,z:f.z,w:f.w,d:f.d});lay(f.o);return f.o;});
  Object.assign(s,{x:s.home.x,z:s.home.z,yaw:s.home.yaw,vx:0,vz:0,spin:0,moved:false,blown:false});Object.assign(s.q,s.home);file(s);roof(s);dirty=true;
 }
 function reset(){for(const s of P.list)if(s.moved||s.blown||s.q.tint!==s.home.tint||P.awake.has(s)||s.q.snow!==s.home.snow)restore(s);}
 const round=n=>Math.round(n*100)/100;
 const save_=()=>P.list.filter(s=>s.moved||s.blown).map(s=>[+s.id.slice(1),round(s.x),round(s.z),round(s.yaw),s.blown?1:0]);
 function save(){return save_();}
 function load(data){
  for(const e of Array.isArray(data)?data:[]){
   const s=P.list[e?.[0]];if(!s||!e.slice(1,4).every(Number.isFinite)||!land(e[1],e[2]))continue;
   wake(s);Object.assign(s,{x:e[1],z:e[2],yaw:e[3]});if(e[4]){s.blown=true;s.char();}follow(s);P.awake.delete(s);
  }
 }
 return P;
})();
