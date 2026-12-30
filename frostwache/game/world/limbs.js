'use strict';
// Dismemberment: buckshot, the axe and explosions tear off heads, arms and
// legs. The limb's bone shrinks to a point under a red stump, and the same part
// of the model flies off as a tumbling body, bleeds and stays in the snow.
// Who loses a leg and lives crawls on; without an arm it bites weaker.
// Limbs.blow(e,dx,dz,force,n,head)   tear n parts off a zombie of play.js
// Limbs.burst(e,dx,dz,force)         the whole body flies apart in a cloud of blood
// Limbs.maim(e,dx,dz,force)          one arm or leg of a survivor
// Limbs.fling(who,key,x,y,z,yaw,size,dx,dz,force)   a part alone (swarm.js)
// Limbs.step(dt)  Limbs.pose(e)  Limbs.fade(e,k)  Limbs.clear()  Limbs.on
const Limbs=(()=>{
 const T=THREE,MAX=48,LIFE=12;
 // Bones of zombie.js; A is the side of -x. r: thickness of the stump.
 const PART={head:{b:[2],r:.068},armA:{b:[3,5],r:.066},armB:{b:[4,6],r:.066},foreA:{b:[5],r:.046},foreB:{b:[6],r:.046},
  legA:{b:[7,9],r:.092},legB:{b:[8,10],r:.092},shinA:{b:[9],r:.064},shinB:{b:[10],r:.064}};
 const WHOLE={foreA:'armA',foreB:'armB',shinA:'legA',shinB:'legB'},LIMB=['armA','armB','foreA','foreB','legA','legB','shinA','shinB'];
 const flying=[],pool=[],wounds=[],m4=new T.Matrix4(),at=new T.Vector3(),spinQ=new T.Quaternion(),big=new T.Vector3();
 const L={on:true,PART,flying,blow,burst,maim,fling,step,pose,fade,clear,sever};
 let ball=null,flesh=null;
 const R=(a,b)=>a+(b-a)*Math.random();
 const ready=()=>L.on&&typeof Zombie!=='undefined'&&Zombie.on&&!!v?.scene;
 function stump(r){
  ball??=new T.SphereGeometry(1,10,7);
  flesh??=(m=>typeof Room!=='undefined'&&Room.wrap?Room.wrap(m,'leather',{size:.12,depth:1.6}):m)(new T.MeshStandardMaterial({color:0x5c0a0a,roughness:.34,metalness:0}));
  const m=new T.Mesh(ball,flesh);m.scale.setScalar(r);m.castShadow=false;m.receiveShadow=true;return m;
 }
 const bone=(e,key)=>{
  const g=e.m.userData.rig,s=key.endsWith('A')?-1:1,arm=g.arms.find(a=>a.s===s),leg=g.legs.find(a=>a.s===s);
  return key==='head'?[g.head,g.torso]:key.startsWith('arm')?[arm.sleeve,g.upper]:key.startsWith('fore')?[arm.fore,arm.sleeve]:key.startsWith('leg')?[leg.thigh,g.hip]:[leg.shin,leg.thigh];
 };
 function launch(who,key,matrix,dx,dz,force){
  const P=Zombie.part(who,PART[key].b);if(!P)return null;
  let f=pool.pop();
  if(!f&&flying.length>=MAX){f=flying.shift();v.scene.remove(f.m);}
  f??={m:new T.Mesh(),cap:null};
  const m=f.m;m.geometry=P.geo;m.material=Zombie.material(who);m.castShadow=m.receiveShadow=true;m.visible=true;
  if(!f.cap)m.add(f.cap=stump(1));
  m4.copy(matrix).multiply(new T.Matrix4().makeTranslation(P.at.x,P.at.y,P.at.z)).decompose(m.position,m.quaternion,big);m.scale.copy(big);
  f.cap.visible=true;f.cap.position.copy(P.joint);f.cap.scale.setScalar(PART[key].r);
  const box=P.geo.boundingBox.clone();box.min.multiplyScalar(big.x);box.max.multiplyScalar(big.x);
  // Ahead with the shot, each one a little differently, and up.
  const a=R(-.55,.55),c=cos(a),s=sin(a),k=force*R(.75,1.25)*(key==='head'?1.05:.9),x=dx*c-dz*s,z=dz*c+dx*s;
  f.body=Tumble.start(m,box,{x:x*k,y:R(1.9,3.1)+force*.3+(key==='head'?.8:0),z:z*k},{x:z*R(3,9)+R(-3,3),y:R(-5,5),z:-x*R(3,9)+R(-3,3)});
  f.dx=x;f.dz=z;f.age=0;f.drip=0;f.landed=false;f.rest=false;f.size=big.x;
  v.scene.add(m);flying.push(f);return f;
 }
 function sever(e,key,dx,dz,force=4){
  const lost=e.torn??=[];if(lost.includes(key)||lost.includes(WHOLE[key])||lost.some(k=>WHOLE[k]===key))return false;
  const rig=e.m?.userData?.rig,who=e.m?.userData?.who;if(!rig||who==null)return false;
  const [g,parent]=bone(e,key);
  e.m.updateMatrixWorld(true);
  launch(who,key,m4.multiplyMatrices(g.matrixWorld,Zombie.rest(who,PART[key].b[0])).clone(),dx,dz,force);
  const s=stump(PART[key].r);s.position.copy(g.position);parent.add(s);(e.stumps??=[]).push(s);
  g.scale.setScalar(.001);lost.push(key);
  g.getWorldPosition(at);wounds.push({s,t:R(.7,1.3),n:0,dx,dz});
  Gore.spray?.(at.x,at.y,at.z,dx,dz,Math.round(16*Gore.level),3.4,.7,1.6,false);
  return true;
 }
 function blow(e,dx,dz,force=4,n=1,head=.5){
  if(!ready()||n<1)return 0;
  const l=hypot(dx,dz)||1;dx/=l;dz/=l;let k=0;
  if(e.hp<=0&&Math.random()<head&&sever(e,'head',dx,dz,force))k++;
  for(let i=0;i<8&&k<n;i++)if(sever(e,LIMB[Math.random()*8|0],dx,dz,force))k++;
  if(k)sound.play('chop',0,.55);
  return k;
 }
 // Point-blank buckshot: nothing is left but limbs, lumps and a lot of blood.
 function burst(e,dx,dz,force=5){
  if(!ready()||e.hp>0||e.gone||(typeof Horde!=='undefined'&&Horde.TYPES[e.kind]?.heavy))return false;
  const l=hypot(dx,dz)||1;dx/=l;dz/=l;
  const g=e.m?.userData?.rig;if(!g||e.m.userData.who==null)return false;
  e.m.updateMatrixWorld(true);g.torso.getWorldPosition(at);const x=at.x,y=at.y+.15,z=at.z,b=Gore.level;
  for(const k of ['head','armA','armB','legA','legB']){const a=R(-1.1,1.1),c=cos(a),s=sin(a);sever(e,k,dx*c-dz*s,dz*c+dx*s,force*R(.22,.55));}
  for(let i=0;i<9;i++)lump(x,y,z,dx,dz,force);
  e.gone=true;g.hip.scale.setScalar(.001);g.torso.scale.setScalar(.001);
  if(b>0){
   for(let i=0;i<6;i++){const a=i*1.047+R(-.3,.3);Gore.spray?.(x,y,z,sin(a),cos(a),Math.round(22*b),R(2,4),.9,2.6,false);}
   Gore.spray?.(x,y,z,dx,dz,Math.round(60*b),6.5,.7,1.8,false);
   Gore.puff?.(x,y,z,dx,dz,1.1,Math.round(9*min(b,2)));
   Gore.stain(x,z,dx,dz,R(1.5,1.9),R(1.3,1.6),0,.5);Gore.stain(x+dx*.9,z+dz*.9,dx,dz,R(1.6,2.1),R(.9,1.2),1,.1);
   for(let i=0;i<11;i++){const a=i*.571+R(-.3,.3),q=R(.7,1.9),u=sin(a),w=cos(a),n=R(.9,1.8);Gore.stain(x+u*q+dx*.6,z+w*q+dz*.6,u,w,n,n*R(.35,.55),1,.06);}
  }
  sound.play('chop',0,1);sound.play('hit',0,.8);return true;
 }
 // A ragged piece of flesh.
 function lump(x,y,z,dx,dz,force){
  let f=pool.pop();if(!f&&flying.length>=MAX){f=flying.shift();v.scene.remove(f.m);}
  f??={m:new T.Mesh(),cap:null};if(!ball)stump(1);
  const m=f.m,a=R(-1.5,1.5),c=cos(a),s=sin(a),u=dx*c-dz*s,w=dz*c+dx*s,k=force*R(.35,.95),r=R(.045,.11);
  m.geometry=ball;m.material=flesh;m.castShadow=m.receiveShadow=true;m.visible=true;if(f.cap)f.cap.visible=false;
  m.position.set(x+R(-.12,.12),y+R(-.2,.2),z+R(-.12,.12));m.rotation.set(R(0,6),R(0,6),0);m.scale.set(r*R(.8,1.6),r*R(.5,.8),r);
  const box=new T.Box3(new T.Vector3(-r,-r*.6,-r),new T.Vector3(r,r*.6,r));
  f.body=Tumble.start(m,box,{x:u*k,y:R(2,4.6),z:w*k},{x:R(-9,9),y:R(-6,6),z:R(-9,9)});
  f.dx=u;f.dz=w;f.age=R(0,3);f.drip=0;f.landed=f.rest=false;f.size=1;v.scene.add(m);flying.push(f);
 }
 function maim(e,dx,dz,force=3){
  if(!ready()||e.over||e.crawl&&Math.random()<.5)return false;
  const l=hypot(dx,dz)||1,leg=!e.crawl&&!e.torn?.length&&Math.random()<.5,key=(leg?['legA','legB','shinA','shinB']:['armA','armB','foreA','foreB'])[Math.random()*4|0];
  if(!sever(e,key,dx/l,dz/l,force))return false;
  if(leg){e.crawl=true;e.prone=0;e.speed=R(.5,.8);e.stagger=.55;}
  sound.play('chop',0,.55);return true;
 }
 function fling(who,key,x,y,z,yaw,size,dx,dz,force){
  if(!ready())return;
  const l=hypot(dx,dz)||1;
  launch(who,key,new T.Matrix4().compose(at.set(x,y,z),spinQ.setFromAxisAngle(new T.Vector3(0,1,0),yaw),big.set(size,size,size)).clone(),dx/l,dz/l,force);
 }
 // On the belly: arms reach out in turn and drag the body along. Called after
 // the usual animation; play.js tips the figure over by e.prone.
 function pose(e){
  const g=e.m.userData.rig,k=e.prone,ph=e.phase;
  g.hip.rotation.z=.12*sin(ph)*k;g.torso.rotation.set(-.3*k,.16*sin(ph)*k,0);g.head.rotation.x=-.95*k;
  for(const a of g.arms){const w=sin(ph)*a.s;a.sleeve.rotation.x=mix(a.sleeve.rotation.x,-2.15-.62*w,k);a.sleeve.rotation.z=.24*a.s*k;a.fore.rotation.x=-.35-.4*max(0,-w);}
  for(const l of g.legs){l.thigh.rotation.x=.12*sin(ph)*l.s;l.thigh.rotation.z=.1*l.s;l.shin.rotation.x=.1+.16*max(0,sin(ph)*l.s);}
 }
 function fade(e,k){for(const s of e.stumps||[])s.visible=k<.62;}
 const floor=(x,z)=>county.walkY(x,z)+.015;
 function step(dt){
  for(let i=wounds.length-1;i>=0;i--){
   const w=wounds[i];w.t-=dt;w.n-=dt;
   if(w.t<=0||!w.s.parent){wounds.splice(i,1);continue;}
   if(w.n<=0){w.n=.07;w.s.getWorldPosition(at);Gore.spray?.(at.x,at.y,at.z,R(-1,1),R(-1,1),Math.ceil(3*Gore.level*w.t),1.1,.8,1.5*w.t,false);}
  }
  for(let i=flying.length-1;i>=0;i--){
   const f=flying[i],m=f.m;f.age+=dt;
   if(!f.rest){
    f.rest=!Tumble.step(f.body,dt,floor);
    const p=f.body.p;
    if(!f.landed){
     f.drip-=dt;if(f.drip<=0){f.drip=.035;Gore.spray?.(p.x,p.y,p.z,f.dx,f.dz,Math.ceil(2*Gore.level),.8,.6,.3,false);}
     // A wall or a car stops it, and it drops there.
     if(!county.valid(p.x,p.z,.02)&&p.y<county.walkY(p.x,p.z)+1.5){f.body.v.x*=-.25;f.body.v.z*=-.25;p.x-=f.dx*.12;p.z-=f.dz*.12;}
     if(p.y<floor(p.x,p.z)+.16){f.landed=true;Gore.stain(p.x,p.z,f.dx,f.dz,R(.5,.8),R(.25,.4),1,.08);Gore.stain(p.x+f.dx*.15,p.z+f.dz*.15,f.dx,f.dz,R(.35,.55),R(.3,.45),0,3);}
    }
   }
   if(f.age>LIFE-2.5&&f.rest)m.position.y-=dt*.13; // the snow takes it
   if(f.age>=LIFE){v.scene.remove(m);flying.splice(i,1);pool.push(f);}
  }
 }
 function clear(){for(const f of flying){f.m.parent?.remove(f.m);pool.push(f);}flying.length=wounds.length=0;}
 return L;
})();
