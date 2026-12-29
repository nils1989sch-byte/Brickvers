// Entwurf, noch nicht im Spiel: Springer in der laufenden Horde (braucht springer.js und umwerfen.js).
// Prototype, part three: leapers inside the running game. They are ordinary
// runners of `enemies` until they jump; while they fly, tumble, get up or kneel
// on the player they are taken out of the crowd and moved here.
window.Leapers=(()=>{
 const V3=THREE.Vector3,TK=Tackle,sm=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x);};
 const list=[],Fm=new THREE.Matrix4(),R=Math.random,H=1/120;let pin=null,pose=null,gap=0;const log=[];
 const anim=v.hero.userData.animate;v.hero.userData.animate=(...a)=>{anim(...a);pose?.();};
 const ui=document.createElement('div');ui.style.cssText='position:fixed;left:0;top:0;width:54px;height:54px;margin:-27px 0 0 -27px;opacity:0;filter:drop-shadow(0 1px 2px #0007);z-index:99;zoom:.8';document.body.append(ui);
 ui.innerHTML='<svg viewBox="0 0 54 54" width="54" style="position:absolute;inset:0"><circle cx="27" cy="27" r="21" fill="#0a121c66" stroke="#fff5" stroke-width="2"/><circle id="arc" cx="27" cy="27" r="21" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="0 200" transform="rotate(-90 27 27)"/></svg><div id="btn" style="position:absolute;left:14px;top:14px;width:26px;height:26px">'+Glyph.draw('□',false)+'</div>';
 const others=f=>{for(const e of enemies)if(e.hp>0)f(e);};
 const PLAN=['rolle','schuss','fang','rolle','schuss','rolle','schuss'];let turn=0;
 function jump(e){e.plan=PLAN[turn++%PLAN.length];
  enemies.splice(enemies.indexOf(e),1);const d=Math.hypot(player.x-e.x,player.z-e.z),a=Math.atan2(player.x-e.x,player.z-e.z);let block=0;
  others(o=>{const x=o.x-e.x,z=o.z-e.z,l=x*Math.sin(a)+z*Math.cos(a);if(l>.4&&l<d-.6&&Math.abs(x*Math.cos(a)-z*Math.sin(a))<.6)block++;});
  list.push({e,m:e.m,rig:e.m.userData.rig,t:0,x:e.x,z:e.z,a,y:null,leap:Math.min(5.2,Math.max(3.2,d-.84+.35)),high:block?.6:0,plan:e.plan,k0:e.gait.progress||0,seed:1+R()*1e6|0});
  e.m.visible=true;log.push(['sprung',+played.toFixed(2),e.plan,block]);gap=1.1;
 }
 function back(l){const e=l.e;e.x=l.m.position.x;e.z=l.m.position.z;e.yaw=l.m.rotation.y;e.pose=0;e.go=0;e.rest=2.5;e.jumped=1;e.cool=.6;list.splice(list.indexOf(l),1);enemies.push(e);}
 function shove(x,z,r,u,w){others(o=>{const a=o.x-x,b=o.z-z,d=Math.hypot(a,b)||.01;if(d<r){const k=(r-d);county.move(o,(a/d*.7+u*.3)*k,(b/d*.7+w*.3)*k);if(o.stagger<.1)o.stagger=.3;}});}
 function step(dt){
  gap-=dt;for(const e of enemies)if(e.rest>0)e.rest-=dt;
  if(gap<=0&&!pin)for(const e of enemies){if(!e.leaper||e.hp<=0||e.rest>0||e.stagger>0)continue;const d=Math.hypot(player.x-e.x,player.z-e.z);if(d<5.4&&d>3.9&&rolling()==null&&county.clearPath(e,player)){jump(e);break;}}
  for(const l of [...list]){
   const {m,rig}=l,U=Math.sin(l.a),W=Math.cos(l.a);l.t+=dt;
   if(!l.fall&&!l.pin){
    const g=l.e.gait,s=Leaper.pose(rig,l.t,z=>{g.progress=((l.k0+z/g.stride)%1+1)%1;m.userData.animate(0,1,0,0,clock,null,0);},l.leap),x=l.x+U*s.z,z=l.z+W*s.z;
    const rest=ground(x,z)+Math.max(0,v.snow.surfaceAt(x,z))-.05;l.y=l.y==null?m.position.y:l.y+(rest-l.y)*.2;
    m.position.set(x,l.y+s.lift+4*s.u*(1-s.u)*l.high,z);m.rotation.set(0,l.a,0);m.updateMatrixWorld(true);l.u=s.u;
    if(!l.off&&l.t>.18){l.off=1;v.spray(x,z,-U*2,-W*2,14);v.snow.press(x-U*.1,z-W*.1,.3);sound.play('growl',0,.8);}
    if(s.u>0&&s.u<.35)shove(x+U*.4,z+W*.4,.75,U,W);
    const dp=Math.hypot(player.x-x-U*.45,player.z-z-W*.45);
    if(l.shotdown){ // hit in the air: the game's own ragdoll takes him with all his speed
     const e=l.e;e.x=x;e.z=z;e.yaw=l.a;list.splice(list.indexOf(l),1);enemies.push(e);kill(e);const sx=player.x-x,sz=player.z-z,n=Math.hypot(sx,sz)||1;ragdoll(e,{x:U*4.4-sx/n*3.2,y:1.2,z:W*4.4-sz/n*3.2});
     Gore.shot({x,y:m.position.y+1.1,z,dx:-sx/n,dz:-sz/n,kill:true,indoor:false});log.push(['abgeschossen',+played.toFixed(2)]);continue;
    }
    if(s.u>.45&&dp<.7&&!pin&&rolling()==null&&l.plan==='fang'){l.pin=true;pin={l,t:0,a:l.a,p0:[player.x,player.z],hold:{},push:0,want:0,kick:0,up:0,press:-9,h:0};v.spray(player.x,player.z,U*2,W*2,20);log.push(['erwischt',+played.toFixed(2)]);continue;}
    if(l.t>=.8){const q=(l.t-.2)/.7,sp=(l.leap)/.7;l.fall=TK.fall(m,{x:U*sp,y:4*(.62+l.high)*(1-2*q)/.7,z:W*sp},l.seed);log.push(['daneben',+played.toFixed(2)]);}
   }
   if(l.fall){const f=l.fall;
    if(!f.up){
     const p=f.b.p,L=f.b.snow||(f.b.snow=new Float32Array(13));const end=TK.muscles(f,dt);for(let q=0;q<13;q++)L[q]+=(Math.min(.32,Math.max(0,v.snow.surfaceAt(p[q*3],p[q*3+2])-.05))-L[q])*.3;f.b.lift=L[0];
     (f.trail??=[]).push([p[0],p[2],p[1]<ground(p[0],p[2])+L[0]+.3]);if(f.trail.length>9){const [x,z,low]=f.trail.shift();if(low&&Math.hypot(x-p[0],z-p[2])>.3)v.snow.press(x,z,.27);}
     const vx=(p[0]-f.b.o[0])/H,vz=(p[2]-f.b.o[2])/H;
     if(f.speed>1.4)for(const k of [0,3])if(p[k+1]<ground(p[k],p[k+2])+L[k/3]+.22)v.spray(p[k],p[k+2],vx*.55,vz*.55,2);
     if(f.speed>2)shove(p[0],p[2],.8,vx/f.speed,vz/f.speed);
     if(end)TK.rise(f);
    }else{const a=Math.atan2(player.x-m.position.x,player.z-m.position.z);if(TK.getUp(f,dt,a))back(l);}
   }
  }
  if(pin){Aim.laser=false;held(dt);}else Aim.laser=true;
 }
 function held(dt){
  const c=pin,l=c.l,m=l.m,U=Math.sin(c.a),W=Math.cos(c.a);c.t+=dt;const s=c.t,ease=1-(1-Math.min(1,s/.62))**2.4,ox=c.p0[0]+U*.95*ease,oz=c.p0[1]+W*.95*ease,gy=ground(ox,oz)+c.h;
  Fm.makeRotationY(c.a).setPosition(ox,gy,oz);
  if(s>.24&&s<.62){v.snow.press(ox+U*.35,oz+W*.35,.4);v.spray(ox+U*.6,oz+W*.6,U*1.6,W*1.6,s<.27?20:2);}
  const T0=.62;if(s>T0&&!c.kick&&s>c.press+.15){c.press=s;c.want=Math.min(1.02,c.want+.15);v.trauma=Math.min(.5,(v.trauma||0)+.18);}
  if(!c.kick)c.want=Math.max(0,c.want-dt*.24);c.push+=(c.want-c.push)*(1-Math.exp(-dt*16));
  if(c.push>.93&&!c.kick){c.kick=.001;c.k0=s;}if(c.kick)c.kick=Math.min(1,Math.max(.001,(s-c.k0)/.36));if(c.kick>.5)c.k1??=s;
  if(l.pin){
   if(c.k1!=null&&s>c.k1+.13){const a=c.a+(R()<.5?-1:1)*(.3+.9*R());m.updateMatrixWorld(true);l.pin=false;l.fall=TK.fall(m,{x:Math.sin(a)*4.6,y:3.5,z:Math.cos(a)*4.6},l.seed,{over:3.5+4*R()});v.trauma=.75;v.spray(ox,oz,U,W,14);sound.play('hit');log.push(['weggetreten',+played.toFixed(2)]);}
   else{const jab=Math.max(0,Math.sin(s*7.3))**5*(1-c.kick)*(s>.4?1:0);m.updateMatrixWorld(true);TK.pinZombie(m,Fm,c.a,s,c.push,jab,sm(.45,1,c.kick),c.hold);}
  }
  if(c.k1!=null&&s>c.k1+.38)c.up=Math.min(1,(s-c.k1-.38)/.9);
  const w=sm(0,.12,s)*(1-sm(.86,1,c.up)),b=-.46*sm(.35,1,c.up);Object.assign(player,{x:ox+U*b,z:oz+W*b,run:0,inv:.5});if(!c.kick)player.hp=Math.max(30,player.hp-dt*9);player.calm=0;
  if(c.up<.6){player.yaw=player.heading=c.a+Math.PI;}
  c.h+=(Math.min(.12,Math.max(0,v.snow.surfaceAt(ox,oz)))-c.h)*.1;
  pose=()=>{v.hero.updateMatrixWorld(true);TK.pinHero(v.hero,Fm,c.a+Math.PI,s,c.push,sm(0,1,c.kick)*(c.k1!=null?1-sm(.3,.6,s-c.k1):1),c.up,w);};
  // The others wait around the two instead of piling on.
  others(e=>{const x=e.x-ox,z=e.z-oz,d=Math.hypot(x,z)||.01,ring=2.3+(e.id%5)*.28;if(d<ring){const k=Math.min(ring-d,2.4*dt);county.move(e,x/d*k,z/d*k);if(ring-d<.5)e.walk=0;}e.cool=Math.max(e.cool,.4);});
  const show=sm(T0-.25,T0-.1,s)*(c.kick?1-sm(0,.3,c.kick):1);ui.style.opacity=show;const P=new V3(ox,gy+1.85,oz).project(v.camera);ui.style.left=(P.x*.5+.5)*innerWidth/.8+'px';ui.style.top=(.5-P.y*.5)*innerHeight/.8+'px';
  document.getElementById('arc').setAttribute('stroke-dasharray',Math.max(.01,Math.min(1,c.push/.93))*132+' 200');document.getElementById('btn').style.transform='scale('+(.86+.14*Math.min(1,(s-c.press)/.12))+')';
  if(c.up>=1){pose=()=>{TK.pinHero(v.hero,Fm,0,s,0,0,1,0);pose=null;};pin=null;gap=1.5;player.inv=.6;}
 }
 return {step,list,log,get pin(){return pin;}};
})();
