'use strict';
// Jumping and ladders. Space takes the player over a fence, up onto a car, across
// from roof to roof and down again; E climbs a ladder. Nothing is pulled up:
// what a jump does not reach stays out of reach. Surfaces come from county.top()/topAt(), low obstacles are the
// solids tagged with `low` (their height in metres).
// While up, county.up holds the height of the player's feet; player.hop is the
// jump in progress.
const Climb=(()=>{
 const REACH=1.75,STEP=.6;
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
 // On the stairs of a tower (stairs.js) nobody jumps.
 // In a house nobody climbs about; the tunnel is a road with cars on it.
 const inside=()=>{const r=indoors();return r&&!r.tube?r:null;};
 const treads=()=>typeof Stairs!=='undefined'&&!!Stairs.on();
 const free=(x,z)=>county.valid(x,z,.34)&&!nearCar(x,z);
 // What stands at a point: 'low' obstacles only (with height), something else, or nothing.
 function wall(x,z,r=.3){
  let low=0;
  for(let i=floor((x-r)/20);i<=floor((x+r)/20);i++)for(let j=floor((z-r)/20);j<=floor((z+r)/20);j++)
   for(const o of county.bucket(i*20,j*20,false)?.solid||[])if(abs(x-o.x)<o.w+r&&abs(z-o.z)<o.d+r){if(!o.low)return Infinity;low=max(low,o.low);}
  return low;
 }
 // The move open to the player towards an angle: {x,z,y,ground,h,label} or null.
 // In story mode nothing leads over the invisible edge.
 function find(angle,flying=false){const r=seek(angle,flying);return r&&typeof Story!=='undefined'&&Story.on&&!Story.allowed(r.x,r.z,.9)?null:r;}
 function seek(angle,flying){
  if(driving||player.hop||player.air&&!flying||inside()||treads())return null;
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
   return {x:x+u*at,z:z+w*at,y:surface(x+u*at,z+w*at),h:max(0,best-y0),gripAt:s+.045,gripY:y,label:'Springen'};
  }
  if(up){ // down to the ground ahead
   for(let s=.4;s<2.6;s+=.15){
    const px=x+u*s,pz=z+w*s;
    if(surface(px,pz)<0&&free(px,pz)&&land(px,pz))return {x:px,z:pz,y:county.walkY(px,pz),ground:true,h:0,label:'Hinunterspringen'};
   }
   return null;
  }
  // Over something low and thin.
  let low=0,gripAt=0;
  for(let s=.1;s<2.7;s+=.1){
   const px=x+u*s,pz=z+w*s,k=wall(px,pz);
   if(k===Infinity||nearCar(px,pz)||!land(px,pz)||!low&&s>.75&&!k)return null;
   if(k){if(!low)gripAt=s+.27;low=max(low,k);continue;}
   if(low&&free(px,pz)&&(!county.roomAt(px,pz)||county.roomAt(px,pz).tube))return {x:px+u*.08,z:pz+w*.08,y:county.walkY(px,pz),ground:true,over:low,h:low,gripAt,gripY:y0+low,label:'Drüberklettern'};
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
  const y0=feet(),rise=o.y-y0,d=hypot(o.x-player.x,o.z-player.z),up=!o.over&&!o.ladder&&rise>.3;
  const T=o.ladder?.35+.24*abs(rise):o.over?.5+.07*max(0,-rise):up?.4+.1*rise:.26+.1*d+.05*max(0,-rise);
  player.hop={x0:player.x,z0:player.z,y0,...o,t:0,T,arc:o.over?o.over+.12:up?.55:.16+.13*d};
  player.yaw=player.heading=o.ladder?o.ladder.yaw:Math.atan2(o.x-player.x,o.z-player.z);
  player.inv=max(player.inv,T+.1);player.vx=player.vz=0;county.up=y0;county.upRoom=o.room||null;action=played;
  sound.play('dodge',0,.7);pad.rumble?.(.12,50);
 }
 // A ladder at the player's feet (or at the roof edge beside it).
 function ladder(){
  if(driving||player.hop||player.air||treads())return null;
  const up=county.up!=null;
  for(const l of county.ladders||[]){
   const [x,z]=up?[l.tx,l.tz]:[l.x,l.z];
   if(hypot(x-player.x,z-player.z)>1.35||up&&abs(l.y-county.up)>1)continue;
   if(!up&&(county.roomAt(player.x,player.z)||!free(l.x,l.z)))continue;
   return up?{x:l.x,z:l.z,y:county.walkY(l.x,l.z),ground:true,ladder:l,h:0,label:'Leiter hinab'}:{x:l.tx,z:l.tz,y:l.y,ladder:l,h:l.y,label:'Leiter hinauf'};
  }
  return null;
 }
 // Over the rail of a gallery, down to the floor below.
 function rail(angle){
  const room=!driving&&!player.hop&&!player.air&&indoors();if(!room?.level)return null;
  const u=sin(angle),w=cos(angle),y0=feet();let at=0;
  for(let s=.1;s<2.2;s+=.1){
   const x=player.x+u*s,z=player.z+w*s,o=(county.bucket(x,z,false)?.solid||[]).find(q=>abs(x-q.x)<q.w+.05&&abs(z-q.z)<q.d+.05);
   if(o){if(!o.rail)return null;at||=s;}
   else if(at&&free(x,z)){const y=county.walkY(x,z);return y0-y>1.2?{x:x+u*.15,z:z+w*.15,y,ground:true,over:1.08,h:1.08,room,gripAt:at+.1,gripY:y0+1.08,label:'Hinunterspringen'}:null;}
   else if(!at&&s>.9)return null;
  }
  return null;
 }
 const fence=()=>{if(county.up!=null)return null;if(indoors()?.level)return rail(wish());const o=find(wish());return o?.over?o:null;};
 const wish=()=>{const m=controls();return hypot(m.x,m.z)<.2?player.yaw:Math.atan2(m.x,m.z);};
 // E: a ladder, or the fence ahead. True when a move started.
 function go(){
  if(player.hop||player.air)return true;
  const o=ladder()||fence();
  if(o)start(o);
  return !!o;
 }
 // ── Jumping ──
 // Space: up a wall, a car or over a fence when one is right ahead, otherwise
 // a real jump. Holding the key jumps higher; a press just before landing
 // still counts, as does one just after running off a low edge.
 const RISE=5.7,FALL=15;
 let early=-9;
 function press(){
  if(driving||player.hop||treads())return;
  if(player.air){early=clock;return;}
  if(typeof rolling==='function'&&rolling()<.86&&rolling()!=null){player.after='jump';return;}
  const o=find(wish())||rail(wish());
  if(o&&(o.over||o.h>STEP)){start(o);return;}
  jump();
 }
 function jump(){
  const room=inside()||null,y=feet();
  player.air={vy:room?3.7:RISE,t:0,y0:y,room:!!room,top:y};county.up=y;county.upRoom=room;
  player.dash=0;action=played;sound.play('dodge',0,.45);
 }
 const held=()=>pressed.has('Space')||pad.active&&pad.down(3)||sticks.jump;
 // Highest surface within a hand's breadth: the body of a car or house whose
 // collider reaches a little past its roof line.
 function near(x,z){
  let y=surface(x,z);
  for(let i=0;i<8;i++)y=max(y,surface(x+sin(i*TAU/8)*.4,z+cos(i*TAU/8)*.4));
  return y;
 }
 // May the airborne player be at (x,z) with the feet at height y?
 function passes(x,z,y){
  if(!land(x,z)||Cliffs.at(x,z)&&y<ground(x,z)+.9)return false;
  if(player.air.room&&county.roomAt(x,z))return county.valid(x,z,.33);
  const c=nearCar(x,z);
  if(c&&y<ground(c.x,c.z)+spec(c).h-.45&&y<near(x,z)-.35)return false;
  const w=wall(x,z,.25);
  if(!w)return true;
  if(w<Infinity)return y-ground(x,z)>w-.2;
  const top=near(x,z);return top>=0&&y>=top-.35;
 }
 function glide(dx,dz,dt){
  const a=player.air,old=county.up;
  a.t+=dt;a.vy-=(a.vy>0&&!held()&&a.t>.09?27:FALL)*dt;
  let y=old+a.vy*dt;
  if(passes(player.x+dx,player.z+dz,y)){player.x+=dx;player.z+=dz;}
  else{
   // Feet a hand's breadth below a hood or roof line still make it.
   const o=a.vy<2.6&&hypot(dx,dz)>.004&&!a.room&&find(Math.atan2(dx,dz),true);
   if(o&&!o.over&&!o.ground&&o.y-y<=.45&&o.y>y&&hypot(o.x-player.x,o.z-player.z)<1.5){player.air=null;county.upRoom=null;county.up=y;start(o);return;}
   if(passes(player.x+dx,player.z,y))player.x+=dx;else player.vx=0;
   if(passes(player.x,player.z+dz,y))player.z+=dz;else player.vz=0;
  }
  county.up=y;a.top=max(a.top,y);
  if(a.vy>0)return;
  const s=a.room&&county.roomAt(player.x,player.z)?-1:surface(player.x,player.z),g=county.walkY(player.x,player.z);
  if(s>=0&&y<=s&&old>=s-.4){touch(s,a);return;}
  if(y<=g){
   if(!free(player.x,player.z)&&!indoorsAt()){settle();}
   touch(null,a);
  }
 }
 const indoorsAt=()=>county.roomAt(player.x,player.z)&&county.valid(player.x,player.z,.3);
 function touch(s,a){
  const hard=s!=null||!!county.roomAt(player.x,player.z)||bridge(player.x,player.z)||roadDist(player.x,player.z)<4.4,drop=a.top-(s??county.walkY(player.x,player.z));
  player.air=null;county.up=s;county.upRoom=null;player.land=.275;player.landDrop=drop;
  sound.play(hard?'floor':'step',0,min(1,.5+.12*drop));pad.rumble?.(min(.5,.1+.06*drop),70);
  if(s==null&&!hard){v.snow.stamp(player.x,player.z,player.yaw);v.spray(player.x,player.z,0,0,Math.ceil(5+4*drop));}
  if(drop>3.5)v.shake?.(.25);
  if(clock-early<.15){early=-9;jump();}
 }
 // Advances the jump; the position is scripted, so nothing can be hit midway.
 function fly(dt){
  const h=player.hop,k=min(1,(h.t+=dt)/h.T),rise=h.y-h.y0;
  let go=k,y;
  if(h.ladder){ // hand over hand, then a step across the edge
   const l=h.ladder,b=.35/h.T,q=h.ground?1-k:k,e=smooth(1-b,1,q);
   y=mix(county.walkY(l.x,l.z),l.y,min(1,q/(1-b)));
   const f=h.ground?smooth(0,.5*b,k):smooth(0,.1,k),X=mix(l.x,l.tx,e),Z=mix(l.z,l.tz,e);
   player.x=mix(h.x0,X,f);player.z=mix(h.z0,Z,f);
   const rung=floor(y/.32);if(rung!==h.rung){h.rung=rung;sound.play('floor',rung%2?-.1:.1,.22);}
  }else y=mix(h.y0,h.y,rise>0?1-(1-min(1,k/.7))**2:k*k)+4*h.arc*k*(1-k)*(h.over?1:.8);
  if(!h.ladder){player.x=mix(h.x0,h.x,go);player.z=mix(h.z0,h.z,go);}
  county.up=y;player.pace=player.run=0;
  if(k<1)return;
  player.hop=null;
  const hard=!h.ground;county.up=hard?h.y:null;county.upRoom=null;
  player.land=.275;player.landDrop=h.ladder?.04:Math.max(.18,h.y0-h.y+.33+(h.over||0));
  sound.play(hard?'floor':'step',0,.8);pad.rumble?.(.15,60);
  if(h.room){if(h.y0-h.y>3)v.shake?.(.3);}
  else if(!hard&&!bridge(player.x,player.z)){v.snow.stamp(player.x,player.z,player.yaw);v.spray(player.x,player.z,0,0,6);}
 }
 // A step on top of something: follow the roof line, hop off or across at the
 // rim, stop at steps too high to walk.
 function walk(dx,dz){
  if(typeof Stairs!=='undefined'&&Stairs.walk(dx,dz))return;
  const y=county.up,to=surface(player.x+dx,player.z+dz);
  if(surface(player.x,player.z)<0){settle();return;}
  if(to>=0&&to-y<=STEP&&to-y>-.9){player.x+=dx;player.z+=dz;county.up=mix(y,to,min(1,.25+abs(to-y)));return;}
  if(to>=0&&to>y)return;
  const o=!(player.dash>0)&&hypot(dx,dz)>.012&&find(Math.atan2(dx,dz));
  // Off a high roof only with a jump, never by accident.
  if(o&&o.h<=STEP&&y-o.y<2.7&&hypot(o.x-player.x,o.z-player.z)<2.1)start(o);
 }
 // The surface went away (a car drove off): down to the nearest free ground.
 function settle(){
  for(let k=0;k<160;k++){
   const a=k*2.4,r=.12*Math.sqrt(k)*2,x=player.x+sin(a)*r,z=player.z+cos(a)*r;
   if(free(x,z)){Object.assign(player,{x,z});break;}
  }
  county.up=null;county.upRoom=null;player.hop=player.air=null;
 }
 // After loading: still on the roof where the game was saved.
 function restore(){
  const high=player.high;
  delete player.hop;delete player.air;delete player.high;county.up=county.upRoom=null;
  if(!driving&&high!=null&&typeof Stairs!=='undefined'){const y=Stairs.at(player.x,player.z,high);if(y!=null){county.up=y;return;}}
  if(!driving&&high!=null&&abs(surface(player.x,player.z)-high)<1.2){county.up=surface(player.x,player.z);return;}
  if(driving||county.roomAt(player.x,player.z)||county.valid(player.x,player.z,.3)&&!nearCar(player.x,player.z))return;
  const y=surface(player.x,player.z);
  if(y>=0)county.up=y;else settle();
 }
 const off=()=>{county.up=county.upRoom=null;if(player)player.hop=player.air=null;};
 // Prompt, refreshed a few times a second.
 let next=0,label='';
 function prompt(){
  if(driving||!player){label='';return label;}
  if(player.hop)return '';
  if(played<next&&next-played<.2)return label;
  next=played+.1;
  if(player.air)return label='';
  const o=ladder()||fence();
  label=o?o.label:'';return label;
 }
 // Height above the ground zombies would have to reach.
 const above=()=>county.up==null?0:county.up-(county.upRoom?.level?county.walkY(player.x,player.z):ground(player.x,player.z));
 // Does a bullet at height y pass over whatever stands at (x,z)?
 function clears(x,z,y){
  const top=surface(x,z);if(top>=0)return y>top;
  return wall(x,z,.04)<y-ground(x,z);
 }
 return {press,jump,glide,ladder,find,go,start,fly,walk,restore,off,prompt,above,clears,surface};
})();
