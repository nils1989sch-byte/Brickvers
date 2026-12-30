'use strict';
// Infected that nobody notices at first. Six scenes, each at a fixed place:
//   slump   sits collapsed against a wall          feed   crouches over a body
//   table   lies as if dead under a dining table   dark   comes out of the back room
//   pound   beats on a shop window                 ice    stands frozen in the snow
// A sleeper is a normal entry of `enemies` with e.sleep={kind,site,t,up}: play.js
// hands it over to this file until it is awake, then it is a zombie like any other.
// Lurk.init()           finds the places (while loading)
// Lurk.scan(p)          puts sleepers in place, off screen or in closed homes
// Lurk.tick(e,dt,d,ear) true while asleep or getting up (nothing else may move it)
// Lurk.draw(e,d,due)    his pose        Lurk.height(e)  aim height above the floor
// Lurk.place(s) fills one place now   Lurk.died(e)  Lurk.hidden(e)  Lurk.reset()
const Lurk=(()=>{
 const T=THREE,PI=Math.PI,rnd0=s=>{let h=s>>>0;return ()=>{h=h+0x6d2b79f5>>>0;let q=Math.imul(h^h>>>15,h|1);q^=q+Math.imul(q^q>>>7,q|61);return ((q^q>>>14)>>>0)/4294967296;};};
 let sites=null,smears=null,gnaw=0;
 const UP={slump:1.75,feed:1.25,pound:.35,ice:1.25,dark:.01,table:1};

 // ---------- Places ----------
 // From a free spot towards a wall: where a back can lean, or null.
 function seat(x,z,dx,dz){
  let at=null;
  for(let i=0;i<60;i++){
   const a=x+dx*i*.05,b=z+dz*i*.05;
   if(county.valid(a,b,.33)){at=[a,b,i];continue;}
   if(!at)return null;
   for(let k=at[2];k<at[2]+14;k++)if(!county.valid(x+dx*k*.05,z+dz*k*.05,.01))return {x:at[0],z:at[1],gap:(k-at[2])*.05,yaw:Math.atan2(-dx,-dz)};
   return null;
  }
  return null;
 }
 const clearAll=(x,z,r)=>{for(let i=0;i<8;i++)if(!county.valid(x+r*sin(i*.785),z+r*cos(i*.785),.12))return false;return county.valid(x,z,.33);};
 function plan(){
  sites=[];const R=rnd0(40417),r=(a,b)=>a+(b-a)*R(),pick=a=>a[a.length*R()|0];
  const add=(kind,x,z,yaw,more={})=>{sites.push({kind,x,z,yaw,k:R(),...more});};
  const start=county.houses[0]||{x:0,z:0},hut=county.hut||start,far=(x,z,d)=>hypot(x-start.x,z-start.z)>d&&hypot(x-hut.x,z-hut.z)>d;
  // In the homes: at most one scene each, a good third stays empty.
  county.houses.forEach((h,i)=>{
   if(!i||h.log)return;
   const home=h,roll=R(),side=R();
   const list=[];for(let a=-4.4;a<=4.4;a+=.4)for(let b=-3.4;b<=3.4;b+=.4)if(county.valid(h.x+a,h.z+b,.34))list.push([h.x+a,h.z+b]);
   const depth=p=>-(p[1]-h.z)*h.sign; // how far behind the front door
   if(roll<.2){
    // The two high walls face the camera.
    const s=[];for(const [x,z] of list){const q=x<h.x-3.6?seat(x,z,-1,0):z<h.z-2.6?seat(x,z,0,-1):null;if(q&&q.gap<.5)s.push(q);}
    if(s.length){const q=pick(s);add('slump',q.x,q.z,q.yaw,{gap:q.gap,home});}
   }else if(roll<.38&&h.style<2){
    // Dining table of interiors.js: he lies with his legs towards the camera.
    const t=h.table||table(h);if(t){const out=[[0,1],[0,-1]].map(([a,b])=>({x:t.x,z:t.z+b*1.2,b})).find(o=>county.valid(o.x,o.z,.33));
     if(out)add('table',t.x,t.z+out.b*.6,out.b>0?PI:0,{home,exit:[out.x,out.z]});}
   }else if(roll<.5){
    const s=list.filter(([x,z])=>clearAll(x,z,.75));if(s.length){const [x,z]=pick(s),a=pick([0,1,2,3])*PI/2+.6;add('feed',x-.3*sin(a),z-.3*cos(a),a,{home});}
   }else if(roll<.76){
    const s=list.filter(p=>depth(p)>1&&!county.clearPath({x:h.x,z:h.z+h.sign*3.2},{x:p[0],z:p[1]})),q=(s.length?s:list.filter(p=>depth(p)>1)).sort((a,b)=>depth(b)-depth(a));
    if(q.length){const [x,z]=q[(q.length*.4*R())|0];add('dark',x,z,Math.atan2(h.x-x,h.z+h.sign*3-z),{home});}
   }
   // Outside, against the side wall or the gable that the camera sees.
   if(side<.24){const w=R()<.5,q=w?seat(h.x+6.9,h.z+r(-2.6,2.6),-1,0):seat(h.x+r(-3.8,3.8),h.z+6.3,0,-1);if(q&&q.gap<.5&&!county.porchAt(q.x,q.z)&&roadDist(q.x,q.z)>4)add('slump',q.x,q.z,q.yaw,{gap:q.gap});}
  });
  // Barns, church, shops.
  for(const [x,z,w,d] of county.homes)if((w!==10||d!==8)&&!county.roomAt(x,z)&&far(x,z,30)&&R()<.7){
   const q=R()<.5?seat(x+w/2+2.3,z+r(-.3,.3)*d,-1,0):seat(x+r(-.3,.3)*w,z+d/2+2.3,0,-1);
   if(q&&q.gap<.5&&land(q.x,q.z)&&!county.roomAt(q.x,q.z))add('slump',q.x,q.z,q.yaw,{gap:q.gap});
  }
  // Shop windows; gas stations and the snack shack hand in theirs (county.js).
  const panes=(county.kiosks||[]).slice();
  // A front that faces away from the camera: the side windows instead.
  for(const l of county.townPlan||[])if(l.shop)for(const u of [-3,3])panes.push(l.sign>0?{x:l.x+u*.967,z:l.z+5.55,yaw:0}:{x:l.x+8.05,z:l.z+u,yaw:PI/2});
  for(const p of panes){
   if(R()<.25)continue;
   for(const n of R()<.35?[-.42,.42]:[r(-.3,.3)]){
    const x=p.x+n*cos(p.yaw)+.5*sin(p.yaw),z=p.z-n*sin(p.yaw)+.5*cos(p.yaw);
    if(county.valid(x,z,.33))add('pound',x,z,p.yaw+PI,{pane:[x-.46*sin(p.yaw),z-.46*cos(p.yaw),p.yaw],gap:.44});
   }
  }
  // Along the roads: frozen ones out in the snow, here and there one that feeds.
  const open=(x,z,m)=>land(x,z)&&county.valid(x,z,m)&&!county.roomAt(x,z)&&!county.porchAt(x,z)&&far(x,z,26);
  for(const road of Roads.list){
   if(road.len<90)continue;
   Roads.walk(road,()=>r(58,140),(x,z,yaw)=>{
    const s=pick([-1,1])*r(8.5,20),a=x+cos(yaw)*s,b=z-sin(yaw)*s;
    if(roadDist(a,b)<7||!open(a,b,.5))return;
    const n=R()<.22?3:1,turn=r(0,TAU);
    for(let i=0;i<n;i++){const u=a+(i?r(-2.6,2.6):0),w=b+(i?r(-2.6,2.6):0);if(open(u,w,.45)&&roadDist(u,w)>6.5)add('ice',u,w,turn+r(-.5,.5),{live:R()<.6,sink:R()<.3?r(.35,.75):r(0,.12)});}
   },r(20,80));
   Roads.walk(road,()=>r(210,420),(x,z,yaw)=>{
    const s=pick([-1,1])*r(1.5,9),a=x+cos(yaw)*s,b=z-sin(yaw)*s;
    if(!bridge(a,b)&&clearAll(a,b,.9)&&open(a,b,.5))add('feed',a,b,r(0,TAU));
   },r(60,200));
  }
  // Halls (the mall): along walls that hide the view, and on the open floor.
  for(const h of county.halls){
   let a=0,b=0;
   for(let i=0;i<500&&(a<7||b<4);i++){
    const x=h.x+r(-h.hw+1,h.hw-1),z=h.z+r(-h.hd+1,h.hd-1);if(!county.valid(x,z,.34)||county.roomAt(x,z)!==h)continue;
    if(b<4&&i%3===0&&clearAll(x,z,.9)){add('feed',x,z,r(0,TAU),{hall:h});b++;continue;}
    if(a<7){const q=i%2?seat(x,z,-1,0):seat(x,z,0,-1);if(!q||q.gap>.5)continue;
     const wx=q.x-sin(q.yaw)*(q.gap+.15),wz=q.z-cos(q.yaw)*(q.gap+.15);
     if((county.bucket(wx,wz,false)?.solid||[]).some(o=>o.tall&&abs(wx-o.x)<=o.w&&abs(wz-o.z)<=o.d)){add('slump',q.x,q.z,q.yaw,{gap:q.gap,hall:h});a++;}}
   }
  }
  paint();
 }
 const table=h=>{ // the block of interiors.js that belongs to the table (2.05 x 1.02)
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(const o of county.bucket(h.x+i*5,h.z+j*4,false)?.solid||[])if(abs(o.w-1.025)<.01&&abs(o.d-.51)<.01&&abs(o.x-h.x)<4&&abs(o.z-h.z)<3)return o;
  return null;
 };
 // Bloody hands on the panes they beat on.
 function paint(){
  const list=sites.filter(s=>s.pane);if(smears||!list.length||typeof document==='undefined'||!v.scene?.isScene)return;
  const c=document.createElement('canvas');if(!c.getContext)return;c.width=c.height=256;const g=c.getContext('2d');if(!g?.createRadialGradient)return;
  const R=rnd0(7);
  for(let i=0;i<9;i++){
   const x=55+R()*146,y=50+R()*110,a=(R()-.5)*1.1,k=.7+R()*.5;
   g.save();g.translate(x,y);g.rotate(a);g.scale(k,k);g.fillStyle=`rgba(${70+R()*40|0},6,5,${.45+R()*.45})`;g.strokeStyle=g.fillStyle;g.lineCap='round';
   g.beginPath();g.ellipse(0,0,10,12,0,0,7);g.fill();g.lineWidth=5.4;
   for(let f=0;f<5;f++){const b=-1.25+f*.5,l=f===0?17:25-abs(f-2.4)*3;g.beginPath();g.moveTo(sin(b)*9,-cos(b)*9);g.lineTo(sin(b)*l,-cos(b)*l);g.stroke();}
   // dragged downwards
   for(let f=0;f<4;f++){g.globalAlpha=.16+.2*R();g.lineWidth=2+R()*4;g.beginPath();g.moveTo(-9+f*6,4);g.lineTo(-9+f*6+R()*5,24+R()*48);g.stroke();}
   g.restore();
  }
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  smears=new T.InstancedMesh(new T.PlaneGeometry(1.25,1.25),new T.MeshStandardMaterial({map,transparent:true,depthWrite:false,roughness:.35,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}),list.length);
  const o=new T.Object3D();list.forEach((s,i)=>{const [x,z,yaw]=s.pane;o.position.set(x,ground(x,z)+1.5,z);o.rotation.set(0,yaw,0);o.scale.set(i%2?-1:1,1,1);if(i%2)o.rotation.y=yaw;o.updateMatrix();smears.setMatrixAt(i,o.matrix);});
  smears.material.side=T.DoubleSide;smears.frustumCulled=false;v.scene.add(smears);
 }

 // ---------- Coming and going ----------
 function drop(s){if(s.body){v.scene.remove(s.body);Materials.release(s.body);s.body=null;}}
 function scan(p){
  if(!sites)plan();
  const day=dayCount();let n=0;const near=[];
  for(const s of sites){
   const d=hypot(s.x-p.x,s.z-p.z);
   if(s.e){
    if(enemies.includes(s.e)){if(s.e.sleep)n++;continue;}
    // Driven past him: he is still there next time. Woken or killed: not today.
    if(!s.e.sleep)s.day=day;
    s.e=null;
   }
   if(s.body&&d>70)drop(s);
   if(d<(s.home?42:58)&&s.day!==day&&!s.body)near.push([d,s]);
  }
  near.sort((a,b)=>a[0]-b[0]);const most=v.low?6:12;
  for(const [,s] of near){
   if(n>=most)break;
   if(s.home?county.openHouse===s.home||county.roomAt(p.x,p.z)===s.home:inSight(s.x,s.z))continue;
   if(settle(s))n++;
  }
 }
 function settle(s){
  const [x,z]=s.exit||[s.x,s.z],e=!nearCar(x,z,null,.35)&&spawn(x,z,s.kind==='ice'||s.k<.8?'shambler':'runner',false,s.home||s.hall||null);if(!e)return false;
  e.x=s.x;e.z=s.z;e.yaw=s.yaw;e.alert=false;s.e=e;
  e.sleep={kind:s.kind,site:s,t:0,up:0,lit:0,hp:e.hp,side:s.k<.5?-1:1,wait:.6+1.9*s.k};
  if(s.kind==='pound')e.bash={id:-1,t:s.k,T:1.15+.5*s.k,age:1,zone:0,side:e.sleep.side,glass:true,y:1.48,gap:s.gap,dx:0,dz:1};
  if(s.kind==='ice'){e.hp=e.sleep.hp=min(e.hp,2);Materials.bury(e.m,.5);}
  if(s.kind==='feed')corpse(s);
  if(s.kind==='slump')s.lift??=drift(s);
  return true;
 }
 // Snow blown up against the wall: he sits on it, not in it.
 const ray=new T.Raycaster(),down=new T.Vector3(0,-1,0);
 function drift(s){
  if(s.home||s.hall||!v.camera)return 0;
  const x=s.x-(s.gap-.2)*sin(s.yaw),z=s.z-(s.gap-.2)*cos(s.yaw),y=county.walkY(x,z);
  ray.set(new T.Vector3(x,y+1.1,z),down);ray.far=1.1;ray.camera=v.camera;
  const near=county.meshes.filter(m=>hypot(m.position.x-x,m.position.z-z)<14);near.forEach(m=>m.updateMatrixWorld(true));
  const hit=ray.intersectObjects(near,true)[0];return hit?clamp(1.1-hit.distance-.1,0,.8):0;
 }
 // Somebody who did not make it, on his back across the feeding one's knees.
 function corpse(s){
  if(s.body)return;
  const m=Actors.person(1+(s.k*4|0),typeof Zombie!=='undefined'&&Zombie.on?Zombie.pick('shambler',()=>s.k):undefined),r=m.userData.rig,yaw=s.yaw+PI/2;
  const x=s.x+.62*sin(s.yaw)-.12*sin(yaw),z=s.z+.62*cos(s.yaw)-.12*cos(yaw);
  v.scene.add(m);v.settle(m,x,z,yaw);
  if(r){
   r.hip.position.y=.13;r.torso.rotation.set(-1.52,0,.05);r.head.rotation.set(.05,.7,.2);
   for(const a of r.arms){a.sleeve.rotation.set(.1,0,a.s*(a.s>0?1.25:.5));if(a.fore)a.fore.rotation.set(-.12,0,a.s*.35);}
   for(const l of r.legs){l.thigh.rotation.set(-1.5,0,l.s*.17);l.shin.rotation.set(l.s>0?.06:.02,0,0);}
  }
  m.userData.at=[x,z];s.body=m;if(!s.home&&!s.hall)Materials.bury(m,.22);
  if(typeof Gore!=='undefined'){Gore.stain?.(x,z,sin(yaw),cos(yaw),1.5,1.15,0,.2);Gore.stain?.(x+.3,z+.2,cos(yaw),sin(yaw),.8,.6,0,.2);}
 }
 function show(){ // bodies in closed homes and far away are not drawn
  if(sites)for(const s of sites)if(s.body)s.body.visible=!hidden({sleep:{site:s}})&&dist(s,focus())<44;
 }
 function reset(){if(!sites)return;for(const s of sites){drop(s);s.e=null;s.day=undefined;}}
 const hidden=e=>{const h=e.sleep.site.home;return !!h&&county.openHouse!==h;};

 // ---------- Senses ----------
 const pan=e=>clamp(((e.x-focus().x)-(e.z-focus().z))/34,-.8,.8);
 function noise(name,e,vol,reach){const d=dist(e,focus());if(d<reach&&typeof sound!=='undefined')sound.play(name,pan(e),vol*(1-d/reach)**1.3);}
 // Wakes him for good. The others around hear it.
 function rouse(e){
  const s=e.sleep;if(s.up)return;s.up=1e-4;e.alert=true;e.pose=0;
  if(s.kind==='ice'){noise('glass',e,.5,26);if(typeof Shards!=='undefined')Shards.burst(e.x,county.walkY(e.x,e.z)+1.1,e.z,0,0,14,'glass');}
  else if(typeof Voices!=='undefined')Voices.say(e,'hunt');
 }
 function free(e){const s=e.sleep;e.sleep=null;e.bash=null;e.alert=true;e.pose=0;e.go=0;e.acc=0;e.think=0;if(s.kind==='dark'||s.kind==='ice'||s.kind==='slump')e.lame=played+(s.kind==='ice'?6:2.6);Materials.bury(e.m,0);}
 function tick(e,dt,d,ear){
  const s=e.sleep,k=s.kind,p=focus();
  if(e.crawl||e.leap||e.over){free(e);return false;}
  s.t+=dt;e.walk=0;e.acc=0;
  if(!s.up){
   const hurt=e.hp<s.hp||e.burn>0,home=s.site.home||s.site.hall,same=!home||county.roomAt(p.x,p.z)===home;
   const low=!driving&&player.crouch&&player.low>.5,loud=flash>0&&d<(hush()?6.5:27)||e.alert;
   // The torch on his face for a moment wakes those who only doze.
   const a=(e.x-player.x)*sin(player.yaw)+(e.z-player.z)*cos(player.yaw);
   s.lit=!driving&&player.light&&d<6.5&&a>.9*d&&same?s.lit+dt:max(0,s.lit-dt);
   let up=hurt;
   if(same&&!up){
    if(k==='dark')up=county.openHouse===home&&!driving&&(s.seen=(s.seen||0)+dt)>s.wait||loud;
    else if(k==='table'){ // plays dead until somebody is close, or has just passed
     if(d<2.5)s.near=true;up=d<(low?.9:1.45)||s.near&&d>2.7||loud&&d<7;
    }else if(k==='ice'){if(s.site.live&&d<2.5&&!driving)s.near=(s.near||0)+dt;up=s.near>.45;}
    else up=d<ear*(k==='slump'?.55:.85)||s.lit>(k==='feed'?.7:1.3)||loud||!low&&d<1.6;
    if(up&&!hurt&&!loud&&d>1.6&&k!=='dark'&&k!=='ice'&&!county.clearPath(e,p)&&!driving)up=false;
    if(!up&&k!=='ice'&&k!=='table'&&typeof Loot!=='undefined'&&Loot.sounds.length&&Loot.noise(e,d))up=true;
   }
   e.alert=false;
   if(up)rouse(e);
   else if(k==='pound'){
    const b=e.bash;b.t+=dt;
    if(b.t>=.455&&!b.hit){b.hit=true;noise('pound',e,.62,38);}
    if(b.t>=b.T){b.t=0;b.hit=false;b.side*=-1;b.T=random()<.22?range(1.9,3):range(.95,1.5);}
   }else if(k==='feed'&&d<15&&(gnaw-=dt)<0){gnaw=range(.9,2.4);noise('gnaw',e,.5,15);}
   return true;
  }
  s.up+=dt;
  // Turns to what woke him while getting up.
  if(k!=='table'&&s.up>.4*UP[k])e.yaw+=wrap(Math.atan2(p.x-e.x,p.z-e.z)-e.yaw)*min(1,dt*3);
  if(k==='table'){
   // Drags himself out from under the table first.
   const q=smooth(.2,1,s.up/UP.table),[x,z]=s.site.exit;e.x=mix(s.site.x,x,q);e.z=mix(s.site.z,z,q);
   if(s.up>=UP.table){free(e);const T=2.3;e.down={t:LIE*T,k:LIE,side:s.side,T};e.tripAfter=played+9;return true;}
  }else if(s.up>=UP[k]){free(e);return false;}
  return true;
 }
 function died(e){
  const s=e.sleep;if(s.kind==='ice'){noise('glass',e,.6,30);if(typeof Shards!=='undefined')Shards.burst(e.x,county.walkY(e.x,e.z)+1,e.z,0,0,22,'glass');}
  e.bash=null;e.sleep=null;s.site.day=dayCount();
 }
 const LOW={slump:.5,table:.2,feed:.55};
 const height=e=>{const s=e.sleep,h=LOW[s.kind]??1.1;return s.up?mix(h,1.1,s.kind==='table'?0:smooth(.3,.9,s.up/UP[s.kind])):h;};

 // ---------- Poses ----------
 const LIE=.155;
 const at=(b,w,x,y,z)=>{const r=b.rotation;r.set(mix(r.x,x,w),mix(r.y,y,w),mix(r.z,z,w));};
 // One leg from the hip (height h) to a boot `fz` ahead on the floor, knee up.
 function leg(l,w,h,fz,out,foot=.075){
  const a=-l.shin.position.y,b=.4,dy=foot-h,d=clamp(hypot(dy,fz),.16,a+b-.004),A=Math.acos(clamp((a*a+d*d-b*b)/(2*a*d),-1,1)),K=PI-Math.acos(clamp((a*a+b*b-d*d)/(2*a*b),-1,1));
  at(l.thigh,w,Math.atan2(-fz,-dy)-A,0,l.s*out);at(l.shin,w,K,0,0);
 }
 function slump(e,r,s){
  const k=s.up/UP.slump,go=smooth(.12,.8,k),w=1-smooth(.72,1,k),stir=s.up?smooth(0,.18,k)*(1-smooth(.2,.4,k)):0,breath=sin(s.t*1.1+s.side)*.012;
  const h=.15+.72*go,bend=.75*sin(PI*smooth(.1,.95,k));
  r.hip.position.y=mix(r.hip.position.y,h,w);r.hip.position.z=mix(r.hip.position.z,-(s.site.gap-.17)*(1-go),w);
  at(r.hip,w,0,0,0);at(r.torso,w,-.13*(1-go)+bend+breath,.1*s.side*(1-go),.13*s.side*(1-go));
  at(r.head,w,.62*(1-go)-.55*stir-.3*bend,.22*s.side,.3*s.side*(1-go));
  for(const l of r.legs){const f=l.s===s.side;leg(l,w,h,mix(f?.8:.5,f?.02:.1,smooth(.05,.62,k)),.13+.1*(1-go));}
  for(const a of r.arms){const f=a.s===s.side;at(a.sleeve,w,mix(f?-.12:-.42,-.5,go)-.35*bend,0,a.s*mix(.24,.12,go));if(a.fore)at(a.fore,w,mix(f?-.22:-.75,-.5,go),0,0);}
 }
 function feed(e,r,s){
  const k=s.up/UP.feed,look=s.up?smooth(0,.16,k):0,go=smooth(.34,.94,k),w=1-smooth(.8,1,k),t=s.t*(1-look),q=s.t*3.4+s.side;
  const eat=1-look,tear=eat*max(0,sin(s.t*.9+s.side*2))**6;
  const thigh=mix(-.95,0,go),shin=mix(2.45,.02,go),a=-r.legs[0].shin.position.y,b=.4;
  const h=max(a*cos(thigh)+.07,a*cos(thigh)+b*cos(thigh+shin)+.075);
  r.hip.position.y=mix(r.hip.position.y,h,w);at(r.hip,w,0,0,0);
  at(r.torso,w,(1.16+.07*sin(q)*eat-.3*tear)*(1-.55*look)*(1-go)+.15*go,.12*sin(q*.5)*eat,.05*sin(q*.7)*eat);
  at(r.head,w,(.34+.16*sin(q*1.3))*eat-.5*tear-.35*look*(1-go),.3*sin(s.t*9)*tear+.15*sin(t)*eat,.1*s.side*look);
  for(const l of r.legs){const f=l.s===s.side?.1:-.06;at(l.thigh,w,thigh+f*(1-go),0,l.s*.16);at(l.shin,w,shin-f*(1-go),0,0);}
  for(const m of r.arms){const u=sin(q+m.s*1.4);at(m.sleeve,w,mix(-1.35-.22*u*eat+.5*tear,-.35,look*.5+go*.5),0,m.s*(.05+.05*u));if(m.fore)at(m.fore,w,mix(-.45+.3*u*eat-.6*tear,-.4,go),0,-m.s*.18*eat);}
 }
 function draw(e,d,due){
  const s=e.sleep,k=s.kind,m=e.m,r=m.userData.rig,on=d<13||s.up?true:due;
  if(k==='ice'){
   // Caught in the middle of a step, arms out; only the thaw moves him.
   const q=s.up?smooth(0,1,s.up/UP.ice):0,site=s.site;
   if(!e.pose||s.up){
    m.userData.animate(site.k*TAU,1,0,0,site.k*40);
    if(r){for(const a of r.arms){const f=a.s===s.side;at(a.sleeve,1,f?-1.25-.5*site.k:-.55,0,a.s*(f?.12:.3));if(a.fore)at(a.fore,1,-.3-.5*site.k,0,0);}r.head.rotation.x-=.15;r.head.rotation.z+=.3*s.side;}
    Materials.bury(m,.5*(1-q));e.pose=1;
   }
   m.position.y-=site.sink*(1-q);m.rotation.z=(1-q)*.05*s.side+(s.up?.03*sin(s.up*75)*(1-q):0);return;
  }
  if(!on&&e.pose)return;
  m.userData.animate(e.phase,0,0,0,clock,null,d);e.pose=1;
  if(!r)return;
  if(k==='slump'){slump(e,r,s);s.rise=(s.site.lift||0)*(1-smooth(.3,.9,s.up/UP.slump))/m.scale.x;r.hip.position.y+=s.rise;}
  else if(k==='feed')feed(e,r,s);
  else if(k==='table'){InfectedActs.prone({down:{k:LIE,side:s.side}},r);if(s.up){const u=s.up*9;for(const a of r.arms)a.sleeve.rotation.x+=.35*sin(u+a.s);r.head.rotation.x-=.35;r.torso.rotation.y+=.12*sin(u);}}
  else if(k==='pound')InfectedActs.pose(e);
  else{r.head.rotation.x+=.5;r.torso.rotation.x+=.16;r.torso.rotation.z+=.05*sin(s.t*.9);for(const a of r.arms)a.sleeve.rotation.x*=.4;}
 }
 return {init:plan,place:settle,scan,tick,draw,died,height,hidden,show,reset,get sites(){if(!sites)plan();return sites;}};
})();
