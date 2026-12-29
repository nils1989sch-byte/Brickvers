// Runs in the page after loading. FPS 24. D = director.
const FPS=24,D={ox:0,oy:0,oz:0,zoom:1,face:null,fire:false,move:{x:0,z:0},t:0,shot:null,look:null};
const lerp3=(a,b,t)=>a+(b-a)*t,ez=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);},ramp=(t,a,b)=>ez((t-a)/(b-a));
window.requestAnimationFrame=()=>0;
{let q=77;Math.random=()=>{q=q+0x6D2B79F5|0;let t=Math.imul(q^q>>>15,1|q);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
{const g=v.renderer,o=g.render.bind(g);g.render=(a,b)=>window.__skip?undefined:o(a,b);if(v.gpu){const p=v.gpu.present.bind(v.gpu);v.gpu.present=(...a)=>window.__skip?true:p(...a);}}
for(const k of ['focusPoint','roomPoint'])v[k]=new THREE.Vector3();
{const q=v.focusPoint,s=THREE.Vector3.prototype.set;q.set=function(x,y,z){return D.look?s.call(this,D.look.x+D.ox,ground(D.look.x,D.look.z)+.83+D.oy,D.look.z+D.oz):s.call(this,x+D.ox,y+D.oy,z+D.oz);};}
{let w=1;Object.defineProperty(v.focusInView,'w',{get:()=>D.nohole?.02:w,set:x=>{w=x;}});}
Materials.hit=()=>{};mode='play';Aim.ring=Aim.laser=false;say=()=>{};save=()=>{};steady=()=>{};showSupplies=()=>{for(const m of items)m.visible=false;};
Object.assign(Climate.STATES,{dunst:{...Climate.STATES.boden,label:'',fog:0,low:.36,dim:0,flakes:.1},klamm:{...Climate.STATES.boden,label:'',fog:0,low:.42,dim:0}});
controls=()=>({...D.move,analog:true});aim=()=>{if(D.face!=null)player.yaw=D.face;else if(D.move.x||D.move.z)player.yaw+=wrap(Math.atan2(D.move.x,D.move.z)-player.yaw)*.12;cursor.held=!!D.fire;return D.fire;};
D.clear=()=>{for(const e of enemies){v.scene.remove(e.m);}enemies.length=0;};
D.at=(x,z,yaw=0)=>{Object.assign(player,{x,z,yaw,heading:yaw,hop:null,air:null,hp:100,vx:0,vz:0});driving=false;county.perch=null;county.up=null;county.upRoom=null;county.openHouse=null;county.reveal(x,z,false);};
D.sky=(h,w)=>{Daycycle.paused=true;Daycycle.set(h);Climate.force(w,Daycycle.days*24+h,1e6);Climate.rush=0;Climate.fresh=true;};
D.hide=()=>{D.nohole=true;v.hero.visible=false;player.light=false;};
D.walk=(yaw,s=1)=>{D.move={x:Math.sin(yaw)*s,z:Math.cos(yaw)*s};};
D.mob=(n,x,z,r0,r1,kinds=['shambler'],f=()=>{},a0=0,a1=6.283)=>{const L=[];for(let i=0,k=0;i<n&&k<n*30;k++){const a=a0+(a1-a0)*Math.random(),r=Math.sqrt(r0*r0+(r1*r1-r0*r0)*Math.random()),e=spawn(x+Math.sin(a)*r,z+Math.cos(a)*r,kinds[i%kinds.length]);if(e){f(e,i);L.push(e);i++;}}return L;};
D.road=(name,x,z)=>{const p=Roads.list.find(r=>r.name===name).path;let b=0,m=1e9;p.forEach((q,i)=>{const d=Math.hypot(q[0]-x,q[1]-z);if(d<m){m=d;b=i;}});return {p,i:b};};
D.drive=(kind,road,x,z,dir,speed,side=1.7)=>{const s=fleet.find(q=>q.kind===kind)||fleet[0],R=D.road(road,x,z),a=R.p[R.i],b=R.p[R.i+dir],yaw=Math.atan2(b[0]-a[0],b[1]-a[1]);
 driving=false;if(s!==car)mount(s);Object.assign(car,{x:a[0]-Math.cos(yaw)*side,z:a[1]+Math.sin(yaw)*side,yaw,vx:Math.sin(yaw)*speed,vz:Math.cos(yaw)*speed,speed,spin:0,ax:0,ay:0,slip:0,snow:0,placed:false});
 county.up=null;county.openHouse=null;driving=true;player.light=true;D.R={...R,dir,speed,side};county.reveal(car.x,car.z,true);};
D.pilot=()=>{const {p,dir,speed,side}=D.R;let b=0,m=1e9;p.forEach((q,i)=>{const d=Math.hypot(q[0]-car.x,q[1]-car.z);if(d<m){m=d;b=i;}});let i=b,l=0;while(p[i+dir]&&l<9+speed*.35){l+=Math.hypot(p[i+dir][0]-p[i][0],p[i+dir][1]-p[i][1]);i+=dir;}
 const q=p[i],w=p[i-dir]||p[i],y=Math.atan2(q[0]-w[0],q[1]-w[1])||car.yaw,tx=q[0]-Math.cos(y)*side,tz=q[1]+Math.sin(y)*side,e=wrap(Math.atan2(tx-car.x,tz-car.z)-car.yaw);
 sticks.move.x=-Math.max(-1,Math.min(1,e*2.2+(D.R.swerve||0)));if(car.speed<speed)pressed.add('KeyW');else pressed.delete('KeyW');};
D.frame=(show)=>{const dt=1/FPS;D.t+=dt;clock+=dt;spawnTimer=1e9;Horde.state.timer=1e9;player.hp=100;notice=-1;hit=-1;D.shot.step?.(D.t,dt);if(driving)D.pilot();const sc=D.slow||1;for(let i=0;i<5;i++)tick(dt/5*sc);
 D.shot.cam?.(D.t,dt);v.zoom=D.zoom;window.__skip=!show;redraw(dt,D.snap||false);D.shot.after?.(D.t);D.snap=false;};
D.begin=name=>{const s=D.shot=SHOTS[name];D.clear();Object.assign(player,{light:true});Swarm.on||lurkers&&(lurkers=()=>{});s.init();D.t=0;s.cam?.(0,0);v.zoom=D.zoom;D.snap=true;window.__skip=true;
 for(let i=0;i<(s.pre||2)*FPS;i++){D.t=-(s.pre||2)+i/FPS;D.frame(false);}D.t=0;D.snap=true;D.zoomed=0;};
const POS=()=>({x:player.x,z:player.z});
const SHOTS={
 lamp:{dur:5,init(){D.sky(22,'boden');D.at(-28,1.2,-1.57);D.walk(-1.57,.42);},cam(t){D.zoom=lerp3(.95,.78,ez(t/5));D.ox=lerp3(-3,0,t/5);D.oz=lerp3(1,0,t/5);}},
 zeit:{dur:4.5,init(){{const h=v.sun.shadow;Object.assign(h.camera,{left:-62,right:62,top:62,bottom:-62,near:-60,far:190});h.camera.updateProjectionMatrix();h.mapSize.setScalar(4096);h.map?.dispose();h.map=null;h.bias=-.0003;}D.sky(7.6,'klar');D.at(-22,-1,0);D.hide();D.look={x:-26,z:-14};},step(t){Daycycle.set(lerp3(7.7,17.6,Math.max(0,t)/4.5));},cam(t){v.hero.visible=false;D.zoom=1.45;D.ox=lerp3(-4,4,t/4.5);D.oz=lerp3(4,-4,t/4.5);}},
 stau:{dur:5,init(){D.sky(17.3,'klamm');const R=D.road('Interstate 95',-742,-572),a=R.p[R.i];const b=R.p[R.i+1],y=Math.atan2(b[0]-a[0],b[1]-a[1]);D.Y=y;let B=[-1];for(let o=-16;o<=16;o+=.25)for(let q=-12;q<=12;q+=2){let l=0,x=a[0]+Math.cos(y)*o+Math.sin(y)*q,z=a[1]-Math.sin(y)*o+Math.cos(y)*q;while(l<16&&county.valid(x+Math.sin(y)*l,z+Math.cos(y)*l,.85))l+=.4;const n=l-Math.abs(Math.abs(o)-7.5)*.8;if(n>B[0])B=[n,x,z,o,l];}window.INFO=B;D.at(B[1],B[2],y);D.walk(y,.6);D.mob(22,a[0]+Math.sin(y)*12,a[1]+Math.cos(y)*12,6,20);},cam(t){D.zoom=lerp3(.92,.7,ez(t/5));D.ox=Math.sin(D.Y)*3;D.oz=Math.cos(D.Y)*3;}},
 gold:{dur:4.5,init(){D.sky(14.75,'klar');D.drive('pickup','Main Street',-440,6,-1,17);},cam(t){D.zoom=lerp3(.68,.9,t/4.5);D.ox=Math.sin(car.yaw)*2;D.oz=Math.cos(car.yaw)*2;}},
 nacht:{dur:5,init(){D.sky(21.5,'boden');D.drive('pickup','North Road',-560,-285,1,15);},step(t){if(!D.done&&t>=0){D.done=1;const a=car.yaw;D.mob(26,car.x+Math.sin(a)*42,car.z+Math.cos(a)*42,0,11,['shambler','runner'],e=>{e.alert=true;});}},cam(t){D.zoom=.82;const a=car.yaw;D.ox=Math.sin(a)*3;D.oz=Math.cos(a)*3;}},
 sturm:{dur:3.5,init(){D.sky(17.1,'sturm');D.drive('plow','River Street',90,200,1,10);},cam(t){D.zoom=.88;D.ox=Math.sin(car.yaw)*2;D.oz=Math.cos(car.yaw)*2;}},
 zug:{dur:3.5,init(){D.sky(17.0,'leicht');D.at(-1307,-36,2);D.walk(-2.4,.35);},cam(t){D.zoom=lerp3(1.05,.92,t/3.5);D.ox=-5;D.oz=-5;}},
 feuer:{dur:4,init(){D.sky(22.5,'leicht');D.at(18,1,1.57);D.move={x:0,z:0};D.face=1.57;player.frag=player.molotov=4;if(player.weapon!=='rifle')swap('rifle');D.mob(34,player.x+17,player.z,0,9,['shambler','runner','shambler'],e=>{if(Math.abs(e.z-1)>6)e.z=1+(e.z-1)*.6;e.alert=true;});},pre:.5,
  step(t){let b=null,m=99;for(const e of enemies)if(e.hp>0){const d=Math.hypot(e.x-player.x,e.z-player.z);if(d<m){m=d;b=e;}}if(b){const a=Math.atan2(b.x-player.x,b.z-player.z);D.face+=wrap(a-D.face)*.3;}D.fire=t>.1&&!(t>1.0&&t<1.5);player.mag=30;D.move=t>1.6?{x:-.35,z:0}:{x:0,z:0};
   if(t>1.1&&!D.th){D.th=1;Toss.throwAt({x:player.x+7.5,y:ground(player.x+7.5,player.z),z:player.z+.4},'molotov');}if(t>1.9&&!D.t2){D.t2=1;Toss.throwAt({x:player.x+10,y:ground(player.x+10,player.z),z:player.z-1.5},'frag');}},cam(t){D.zoom=lerp3(.62,.72,t/4);D.ox=5;}},
 sprung:{dur:2.6,pre:.6,init(){D.sky(22.5,'leicht');D.at(12,1,1.57);D.move={x:0,z:0};D.face=1.57;D.mob(8,player.x+19,player.z,0,5,['shambler','runner'],e=>{e.alert=true;});D.L=spawn(player.x+11,player.z+.3,'leaper');if(D.L)D.L.alert=true;},step(t){player.inv=0;const l=D.L?.leap;if(l&&!D.t0)D.t0=t;if(Leaper.held&&!D.t1)D.t1=t;window.INFO=[D.t0,D.t1,t];D.slow=l&&!Leaper.held?.45:1;},cam(t){D.zoom=lerp3(.55,.42,ez(t/2.4));D.ox=2.5;}},
 haus:{dur:4,init(){D.sky(21,'schnee');D.at(-1.6,-11.1,2);D.move={x:0,z:0};D.face=.6;player.light=false;D.mob(16,-1,0,2,9,['shambler'],e=>{e.alert=false;});county.reveal(player.x,player.z,false);},cam(t){D.zoom=lerp3(1.25,.95,ez(t/4));D.oz=2;}},
 allein:{dur:13,init(){Daycycle.paused=true;D.sky(18.2,'dunst');Swarm.adapt=false;Swarm.resize(1500);const A=Swarm._,C=Swarm.AT;let best=null,m=1e9;for(let x=C.x-26;x<=C.x+26;x+=4)for(let z=C.z-26;z<=C.z+26;z+=4){let n=0;for(let a=0;a<6.28;a+=.2)for(let r=0;r<34;r+=2){const c=A.cellOf(x+Math.sin(a)*r,z+Math.cos(a)*r);if(c<0||A.wallAt[c]||A.fixed[c]>ground(x+Math.sin(a)*r,z+Math.cos(a)*r)+.5)n+=r<9?20:1;}if(n<m){m=n;best=[x,z];}}
   D.O=best;D.at(best[0],best[1],.8);county.up=null;D.move={x:0,z:0};D.face=.8;window.INFO=[best,m,Swarm.count];D.goal=[];D.pace=[];D.held=true;
   for(let i=0;i<Swarm.count;i++){for(let k=0;k<30;k++){const a=Math.random()*6.283,r=Math.sqrt(15*15+(39*39-15*15)*Math.random()),x=best[0]+Math.sin(a)*r,z=best[1]+Math.cos(a)*r,c=A.cellOf(x,z);if(c<0||A.wallAt[c]||A.fixed[c]>ground(x,z)+.5)continue;A.px[i]=A.ox[i]=x;A.pz[i]=A.oz[i]=z;A.py[i]=A.oy[i]=A.base[c]||A.fixed[c];A.yaw[i]=Math.atan2(best[0]-x,best[1]-z);A.state[i]=0;const u=(r*r-225)/(1521-225);D.goal[i]=Math.sqrt(30+u*(22*22-30))+Math.random()*.7;A.speed[i]=0;D.pace[i]=(r-D.goal[i])/9.6*(.9+.25*Math.random());break;}}},
  step(t){const A=Swarm._;player.inv=9;for(let i=0;i<Swarm.count;i++){const d=Math.hypot(A.px[i]-player.x,A.pz[i]-player.z);A.speed[i]=t<0?0:d>D.goal[i]?D.pace[i]:0;}{let q=[0,0,0,0,0],far=0;for(let i=0;i<Swarm.count;i++){const d=Math.hypot(A.px[i]-player.x,A.pz[i]-player.z);q[A.state[i]]++;if(d>25)far++;}window.INFO=[q,far,Swarm.drawn?.()];}D.face=.8+(t<3?(t<0?0:-.0767*t*t+.04*t*t*t):.39)+Math.max(0,t-3)*.62;},cam(t){{const k=ez((t-2.6)/9);D.zoom=lerp3(.42,1.36,k);D.ox=-2.6*k;D.oz=2.6*k;}}},
};
