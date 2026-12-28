'use strict';
// Climbing. Space (or E when nothing else is in reach) takes the player over a
// fence, up onto a car, up the side of a bus, across from roof to roof and
// down again. Surfaces come from county.top()/topAt(), low obstacles are the
// solids tagged with `low` (their height in metres).
// While up, county.up holds the height of the player's feet; player.hop is the
// jump in progress.
const Climb=(()=>{
 const REACH=3.35,STEP=.6;
 const feet=()=>county.standY(player.x,player.z);
 // Drivable vehicles move, so their roofs are looked up in the fleet.
 function roof(s,x,z){
  if(abs(x-s.x)>6||abs(z-s.z)>6)return -1;
  const S=spec(s),dx=x-s.x,dz=z-s.z,a=dx*sin(s.yaw)+dz*cos(s.yaw),b=dx*cos(s.yaw)-dz*sin(s.yaw);
  if(abs(a)>S.hl||abs(b)>S.hw||abs(s.speed||0)>1.5)return -1;
  const auto=typeof Autos!=='undefined'&&Autos.on&&Autos.KINDS[s.kind]?Autos.pick(s.kind,s.variant).name:null;
  const h=auto?Autos.height(auto,b,a):a>.5*S.hl||s.kind==='pickup'&&a<-.3*S.hl?S.h*.68:S.h;
  return h<.4?-1:ground(s.x,s.z)+h;
 }
 // Highest standable surface at a point, or -1.
 function surface(x,z){
  let y=county.topAt(x,z)?.y??-1;
  for(const s of fleet)y=max(y,roof(s,x,z));
  return y;
 }
 const free=(x,z)=>county.valid(x,z,.34)&&!nearCar(x,z);
 // What stands at a point: 'low' obstacles only (with height), something else, or nothing.
 function wall(x,z,r=.3){
  let low=0;
  for(let i=floor((x-r)/20);i<=floor((x+r)/20);i++)for(let j=floor((z-r)/20);j<=floor((z+r)/20);j++)
   for(const o of county.bucket(i*20,j*20,false)?.solid||[])if(abs(x-o.x)<o.w+r&&abs(z-o.z)<o.d+r){if(!o.low)return Infinity;low=max(low,o.low);}
  return low;
 }
 // The move open to the player towards an angle: {x,z,y,ground,h,label} or null.
 function find(angle){
  if(driving||player.tower||player.hop||county.roomAt(player.x,player.z))return null;
  const u=sin(angle),w=cos(angle),x=player.x,z=player.z,y0=feet(),up=county.up!=null;
  // Up onto something. The spot must carry the player a little further in too.
  for(let s=.3;s<(up?2.7:1.45);s+=.1){
   const px=x+u*s,pz=z+w*s,y=surface(px,pz);if(y<0)continue;
   const rise=y-y0;
   if(up&&s<1.6&&abs(rise)<=STEP&&walkable(x,z,px,pz,y0))continue; // simply walk there
   if(rise>REACH||rise<(up?-2.6:.35))continue;
   // Window sills and door openings give way to the roof behind them.
   let best=-1,at=0;
   for(let k=.1;k<.95;k+=.1){const q=surface(x+u*(s+k),z+w*(s+k));if(q<0)break;if(q-y0<=REACH&&q>best+.12){best=q;at=s+k;}}
   if(best<0)continue;
   if(surface(x+u*(at+.15),z+w*(at+.15))>best-.15)at+=.15;
   return {x:x+u*at,z:z+w*at,y:surface(x+u*at,z+w*at),h:max(0,best-y0),label:best-y0>1.9?'Hochziehen':up?'Springen':'Hochklettern'};
  }
  if(up){ // down to the ground ahead
   for(let s=.4;s<2.6;s+=.15){
    const px=x+u*s,pz=z+w*s;
    if(surface(px,pz)<0&&free(px,pz)&&land(px,pz))return {x:px,z:pz,y:county.walkY(px,pz),ground:true,h:0,label:'Hinunterspringen'};
   }
   return null;
  }
  // Over something low and thin.
  let low=0;
  for(let s=.1;s<2.7;s+=.1){
   const px=x+u*s,pz=z+w*s,k=wall(px,pz);
   if(k===Infinity||nearCar(px,pz)||!land(px,pz)||!low&&s>.75&&!k)return null;
   if(k){low=max(low,k);continue;}
   if(low&&free(px,pz)&&!county.roomAt(px,pz))return {x:px+u*.08,z:pz+w*.08,y:county.walkY(px,pz),ground:true,over:low,h:low,label:'Drüberklettern'};
  }
  return null;
 }
 // Is there an unbroken surface without high steps between two points?
 function walkable(ax,az,bx,bz,y){
  const n=Math.ceil(hypot(bx-ax,bz-az)/.12);
  for(let i=1;i<=n;i++){const q=surface(mix(ax,bx,i/n),mix(az,bz,i/n));if(q<0||q-y>STEP)return false;y=q;}
  return true;
 }
 function start(o){
  const y0=feet(),rise=o.y-y0,d=hypot(o.x-player.x,o.z-player.z),pull=!o.over&&rise>1.9;
  const T=pull?.75+.16*rise:o.over?.5:rise>.3?.34+.16*rise:.26+.1*d+.05*max(0,-rise);
  player.hop={x0:player.x,z0:player.z,y0,...o,t:0,T,pull,arc:o.over?o.over+.12:rise>.3?.25:.16+.13*d};
  player.yaw=player.heading=Math.atan2(o.x-player.x,o.z-player.z);
  player.inv=max(player.inv,T+.1);player.vx=player.vz=0;county.up=y0;action=played;
  sound.play('dodge',0,.7);pad.rumble?.(.12,50);
 }
 // Space: climb if there is something ahead. True when a move started.
 function go(){
  if(player.hop)return true;
  const m=controls(),o=find(hypot(m.x,m.z)<.2?player.yaw:Math.atan2(m.x,m.z));
  if(o)start(o);
  return !!o||county.up!=null;
 }
 // Advances the jump; the position is scripted, so nothing can be hit midway.
 function fly(dt){
  const h=player.hop,k=min(1,(h.t+=dt)/h.T),rise=h.y-h.y0;
  let go=k,y;
  if(h.pull){ // hang at the edge, heave up, roll over it
   go=k<.6?.3*smooth(0,.3,k):mix(.3,1,smooth(.6,1,k));
   y=h.y0+(rise+.1)*smooth(.06,.7,k)-.1*smooth(.75,1,k);
  }else y=mix(h.y0,h.y,rise>0?smooth(0,.75,k):k*k)+4*h.arc*k*(1-k)*(h.over?1:.8);
  player.x=mix(h.x0,h.x,go);player.z=mix(h.z0,h.z,go);county.up=y;player.pace=player.run=0;
  if(k<1)return;
  player.hop=null;
  const hard=!h.ground;county.up=hard?h.y:null;
  sound.play(hard?'floor':'step',0,.8);pad.rumble?.(.15,60);
  if(!hard&&!bridge(player.x,player.z)){v.snow.stamp(player.x,player.z,player.yaw);v.spray(player.x,player.z,0,0,6);}
 }
 // A step on top of something: follow the roof line, hop off or across at the
 // rim, stop at steps too high to walk.
 function walk(dx,dz){
  const y=county.up,to=surface(player.x+dx,player.z+dz);
  if(surface(player.x,player.z)<0){settle();return;}
  if(to>=0&&to-y<=STEP&&to-y>-.9){player.x+=dx;player.z+=dz;county.up=mix(y,to,min(1,.25+abs(to-y)));return;}
  if(to>=0&&to>y)return;
  const o=hypot(dx,dz)>.012&&find(Math.atan2(dx,dz));
  if(o&&o.h<=STEP&&hypot(o.x-player.x,o.z-player.z)<2.1)start(o);
 }
 // The surface went away (a car drove off): down to the nearest free ground.
 function settle(){
  for(let k=0;k<160;k++){
   const a=k*2.4,r=.12*Math.sqrt(k)*2,x=player.x+sin(a)*r,z=player.z+cos(a)*r;
   if(free(x,z)){Object.assign(player,{x,z});break;}
  }
  county.up=null;player.hop=null;
 }
 // After loading: still on the roof where the game was saved.
 function restore(){
  delete player.hop;county.up=null;
  if(driving||player.tower||county.valid(player.x,player.z,.3)&&!nearCar(player.x,player.z))return;
  const y=surface(player.x,player.z);
  if(y>=0)county.up=y;else settle();
 }
 const off=()=>{county.up=null;if(player)player.hop=null;};
 // Prompt, refreshed a few times a second.
 let next=0,label='';
 function prompt(){
  if(driving||!player){label='';return label;}
  if(player.hop)return '';
  if(played<next&&next-played<.2)return label;
  next=played+.1;
  const m=controls(),o=find(hypot(m.x,m.z)<.2?player.yaw:Math.atan2(m.x,m.z));
  label=o?o.label:'';return label;
 }
 // Height above the ground zombies would have to reach.
 const above=()=>county.up==null?0:county.up-ground(player.x,player.z);
 // Does a bullet at height y pass over whatever stands at (x,z)?
 function clears(x,z,y){
  const top=surface(x,z);if(top>=0)return y>top;
  return wall(x,z,.04)<y-ground(x,z);
 }
 return {find,go,start,fly,walk,restore,off,prompt,above,clears,surface};
})();
