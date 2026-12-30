'use strict';
/* Stairs around a square tower: flights with landings at the corners, stacked
   above each other, and the deck they end on. Heights depend on where the feet
   already are, so this is a layer of its own beside county.top().
   While on them county.up holds the height of the feet, as on a roof.
   Stairs.add(s)  Stairs.at(x,z,y)  Stairs.on()  Stairs.enter()  Stairs.walk(dx,dz)
   Stairs.hunt(e,dt,p)  zombies climb after the player;  Stairs.feet(e) */
const Stairs=(()=>{
 const list=[],REACH=.8;
 // s: {x,z,base,r,w,rise,flights,half,cabin,blocks}. The first flight leaves the
 // south-east corner westward; r: middle line, w: width.
 function add(s){
  s.top=s.base+s.flights*s.rise;s.way=[];
  const C=[[1,1],[-1,1],[-1,-1],[1,-1]];
  for(let i=0;i<=s.flights;i++){const [a,b]=C[i%4];s.way.push({x:s.x+a*s.r,z:s.z+b*s.r,y:s.base+i*s.rise});}
  s.len=s.flights*2*s.r;list.push(s);return s;
 }
 const near=(x,z,m=0)=>list.find(s=>abs(x-s.x)<s.half+m&&abs(z-s.z)<s.half+m);
 // Height of the tread under (x,z) closest to y, or null.
 function at(x,z,y,s=near(x,z)){
  if(!s||y<s.base-1.2)return null;
  const u=x-s.x,v=z-s.z,h=s.w/2,inner=s.r-h,m=h-.16;let best=null;
  const offer=q=>{if(abs(q-y)<=REACH&&(best==null||abs(q-y)<abs(best-y)))best=q;};
  const cu=abs(abs(u)-s.r)<=h,cv=abs(abs(v)-s.r)<=h;
  if(cu&&cv&&abs(u)<=s.r+m&&abs(v)<=s.r+m){ // a landing
   const c=u>0?(v>0?0:3):(v>0?1:2);
   for(let i=c;i<=s.flights;i+=4)offer(s.base+i*s.rise);
  }
  const side=abs(v-s.r)<=m&&abs(u)<inner?0:abs(u+s.r)<=m&&abs(v)<inner?1:abs(v+s.r)<=m&&abs(u)<inner?2:abs(u-s.r)<=m&&abs(v)<inner?3:-1;
  if(side>=0){
   const t=[inner-u,inner-v,u+inner,v+inner][side]/(2*inner);
   for(let i=side;i<s.flights;i+=4)offer(s.base+(i+t)*s.rise);
  }
  if(abs(y-s.top)<=REACH&&abs(u)<=s.half-.3&&abs(v)<=s.half-.3){ // the deck, open above the last flight
   const last=(s.flights-1)%4,hole=last===3&&u>inner-.1&&abs(v)<inner;
   if(!hole&&!s.blocks.some(([a,b,w,d])=>abs(u-a)<w+.24&&abs(v-b)<d+.24))offer(s.top);
  }
  return best;
 }
 const on=()=>county.up!=null&&!player.air&&at(player.x,player.z,county.up)!=null&&near(player.x,player.z)||null;
 // From the snow onto the first step.
 function enter(){
  if(county.up!=null||player.air||player.hop||driving)return false;
  const s=near(player.x,player.z),g=ground(player.x,player.z),y=s&&at(player.x,player.z,g,s);
  if(y==null||y-s.base<.05)return false;
  county.up=y;county.upRoom=null;return true;
 }
 function step(s,x,z){
  const y=at(x,z,county.up,s);
  if(y==null){
   if(county.up-s.base<.55&&county.valid(x,z,.3)&&!nearCar(x,z)){player.x=x;player.z=z;county.up=null;return true;}
   return false;
  }
  player.x=x;player.z=z;
  if(y-s.base<.03&&at(x,z,s.base,s)!=null){county.up=null;return true;}
  county.up=y;return true;
 }
 // True when the stairs took care of the move.
 function walk(dx,dz){
  const s=on();if(!s)return false;
  if(!step(s,player.x+dx,player.z+dz)&&!step(s,player.x+dx,player.z)&&county.up!=null)step(s,player.x,player.z+dz);
  s.up=county.up;return true;
 }
 // Point on the way up, t metres (measured flat) from the foot.
 function along(s,t){
  const l=2*s.r,i=min(s.flights-1,max(0,floor(t/l))),k=clamp(t/l-i),a=s.way[i],b=s.way[i+1],e=clamp((k*l-s.w/2)/(l-s.w));
  return {x:mix(a.x,b.x,k),z:mix(a.z,b.z,k),y:mix(a.y,b.y,e),yaw:Math.atan2(b.x-a.x,b.z-a.z)};
 }
 function where(s,x,z,y){ // t of a point on the stairs or the deck
  if(y>s.top-.4)return s.len+1;
  let best=0,d=1e9;for(let t=0;t<=s.len;t+=.3){const p=along(s,t),q=hypot(p.x-x,p.z-z)+2*abs(p.y-y);if(q<d){d=q;best=t;}}
  return best;
 }
 let prey=0,preyAt=-9;
 // Zombies: to the foot of the stairs, up in single file, then across the deck.
 function hunt(e,dt,p){
  const c=e.stair;
  if(!c){
   if(driving||!e.alert||e.crawl||e.over||e.fall||e.down||e.stagger>0||county.up==null)return false;
   const s=on();if(!s||county.up-s.base<1)return false;
   const f=s.way[0],d=hypot(e.x-f.x,e.z-f.z);if(d>26)return false;
   if(d<1&&enemies.filter(o=>o.stair?.s===s&&o.stair.t<1).length<1&&enemies.filter(o=>o.stair?.s===s).length<9){e.stair={s,t:0,y:s.base};e.wayT=0;return true;}
   e.foot={x:f.x+.2*sin(e.id),z:f.z+.2*cos(e.id)};return false;
  }
  if(e.hp<=0)return false;
  if(e.down||e.stagger>0||e.bash)return true;
  const s=c.s,mine=on()===s;
  if(played-preyAt>.1||played<preyAt){preyAt=played;prey=mine?where(s,player.x,player.z,county.up):-5;}
  const slow=e.speed*.62*dt,x=e.x,z=e.z;
  if(c.deck){
   const goal=mine&&prey>s.len?player:s.way[s.flights],a=Math.atan2(goal.x-e.x,goal.z-e.z),l=hypot(goal.x-e.x,goal.z-e.z);
   e.yaw+=wrap(a-e.yaw)*min(1,dt*9);
   if(goal!==player&&l<.3){c.deck=false;c.t=s.len;}
   else if(l>(goal===player?.95:.1)){
    let moved=false;
    for(const o of [0,.6,-.6,1.2,-1.2,1.7,-1.7]){const u=e.x+sin(a+o)*slow*1.4,w=e.z+cos(a+o)*slow*1.4;if(at(u,w,s.top,s)===s.top&&!enemies.some(q=>q!==e&&q.stair?.deck&&q.hp>0&&hypot(q.x-u,q.z-w)<.5&&hypot(q.x-u,q.z-w)<hypot(q.x-e.x,q.z-e.z))){e.x=u;e.z=w;moved=true;break;}}
    if(!moved)e.walk=0;
   }
   c.y=s.top;
  }else{
   const up=mine?Math.sign(prey-c.t):-1,ahead=enemies.some(q=>q!==e&&q.stair?.s===s&&!q.stair.deck&&q.hp>0&&(q.stair.t-c.t)*up>0&&(q.stair.t-c.t)*up<.75);
   if(!ahead&&!(mine&&abs(prey-c.t)<.85))c.t+=up*slow;
   if(c.t<0){e.stair=null;e.foot=null;return true;}
   if(c.t>=s.len){c.t=s.len;c.deck=true;}
   const q=along(s,c.t);e.x=q.x;e.z=q.z;c.y=q.y;e.yaw+=wrap(q.yaw+(up<0?PI_:0)-e.yaw)*min(1,dt*8);
  }
  e.walk=hypot(e.x-x,e.z-z);
  if(e.gait)e.gait.progress=((e.gait.progress??0)+e.walk/e.gait.stride)%1;
  e.phase=(e.phase+e.walk*5.8)%TAU;
  return true;
 }
 const PI_=Math.PI;
 // Close enough to bite: same height as the player.
 const reaches=e=>!!e.stair&&county.up!=null&&abs(e.stair.y-county.up)<.9;
 const feet=e=>e.stair?e.stair.y:county.walkY(e.x,e.z);
 return {add,at,on,enter,walk,hunt,reaches,feet,along,list,near};
})();
