'use strict';
// The leaper: a pale infected of any model that comes running ahead of the
// others, screams and jumps at the player from full stride. The roll is the way
// out: he misses, tumbles through the snow (ragdoll with a drawn impulse, so
// never twice the same) and gets up from however he came to lie. If he
// lands, the player is on his back with him on top and holds him off with the
// weapon until enough quick presses kick him away.
//
// He stays in `enemies` all the time. While e.leap is set this file moves and
// poses him, and hostiles() and crowdLOD() in play.js leave him alone.
//
// Leaper.step(dt)    every tick, after hostiles() and the ragdolls
// Leaper.held        the player is pinned: walk, aim and shots rest
// Leaper.mash()      one press while pinned
// Leaper.pose(hero)  every frame, after the player's own animation
// Leaper.jump(e)     jump now (tests)   Leaper.clear()  on a restart
var Leaper=(()=>{
 const T=THREE,{sin,cos,min,max,abs,atan2,acos,hypot,PI}=Math,V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),cl=(x,a=0,b=1)=>min(b,max(a,x)),sm=(a,b,x)=>{x=cl((x-a)/(b-a));return x*x*(3-2*x);},mix=(a,b,k)=>a+(b-a)*k,R=Math.random;
 const UP=.20,DOWN=.90,END=1.01,RUN=4.2; // s: take-off, touch-down; m/s
 // ---------- the leap ----------
 // hz hy: hip; P: pelvis pitch; T: spine; N: gaze (world pitch); fl fr: feet z,y; hl hr: hands z,y; w: elbows and knees out; r: roll; y: twist
 const F=['hz','hy','P','T','N','flz','fly','frz','fry','hlz','hly','hrz','hry','w','r','y'];
 const KEYS=[ // t, values
  [0,   .00,.82,.14,.24,-.05,  .20,.0,-.28,.10, .30,.82,.05,.72, .20,0,0],
  [.11, .04,.70,.24,.44,-.12,  .06,.0,-.30,.30, .06,.62,-.12,.60,.30,0,.10],
  [.21, .30,.88,.46,.28,-.15,  -.22,.0,.52,.44, .78,1.36,.40,1.02,.24,.04,-.12],
  [.42, .34,.93,.72,.18,-.10,  -.50,.40,.20,.52,1.18,1.26,1.10,1.10,.26,.04,.0],
  [.68, .30,.90,.86,.14,.05,   -.40,.52,.0,.50, 1.28,1.00,1.20,.90, .30,.04,.0],
  [.82, .22,.76,.86,.36,.15,   -.20,.34,.02,.40,1.14,.48,1.02,.36, .34,0,0],
  [.90, .10,.54,.82,.68,.1,    -.18,.06,.04,.12, .92,.02,.78,.02, .42,-.04,-.05],
  [1.01,.06,.32,.62,.96,.25,   -.22,.0,.10,.0,   .72,.02,.56,.02, .60,-.10,-.16]];
 const key=t=>row(KEYS,cl(t,0,END));
 function row(K,t){
  let i=0;while(i<K.length-2&&K[i+1][0]<=t)i++;
  const a=K[i],b=K[i+1],p=K[max(0,i-1)],n=K[min(K.length-1,i+2)],h=b[0]-a[0],u=(t-a[0])/h,u2=u*u,u3=u2*u,o={};
  F.forEach((f,j)=>{j++;
   // Monotone tangents: no overshoot, no foot below the snow.
   const d0=(b[j]-a[j])/h,dl=i?(a[j]-p[j])/(a[0]-p[0]):d0,dr=i<K.length-2?(n[j]-b[j])/(n[0]-b[0]):d0;
   const m0=dl*d0<=0?0:2*dl*d0/(dl+d0),m1=dr*d0<=0?0:2*dr*d0/(dr+d0);
   o[f]=(2*u3-3*u2+1)*a[j]+(u3-2*u2+u)*h*m0+(3*u2-2*u3)*b[j]+(u3-u2)*h*m1;});
  return o;
 }
 // In the air he claws and kicks: each hand reaches out high, rakes down and
 // is torn back for the next grab, the legs keep running on nothing.
 function flail(o,t){
  const f=sm(.15,.28,t)*(1-sm(.70,.87,t));if(!f)return;
  const c=(t-UP)*2*PI*2.9,b=(t-UP)*2*PI*2.4+.5,Q=o.P+o.T,sz=o.hz+sin(Q)*.485,sy=o.hy+cos(Q)*.485,mix=(k,x)=>{o[k]+=(x-o[k])*f;};
  for(const [n,q] of [['l',0],['r',PI+.35]]){
   mix('h'+n+'z',sz+.37+.23*cos(c+q));mix('h'+n+'y',sy+.06-.30*sin(c+q));
   mix('f'+n+'z',o.hz-.36+.36*cos(b+q+PI));mix('f'+n+'y',o.hy-.56-.19*sin(b+q+PI));
  }
  o.y+=.34*f*cos(c);o.r+=.11*f*sin(c);o.N+=.06*f*sin(2*c);o.w+=.05*f*sin(c);
 }
 function apply(r,o){
  const {hip,torso,head,upper,legs,arms}=r;
  hip.position.set(0,o.hy,o.hz);hip.rotation.set(o.P,.35*o.y,o.r,'YXZ');
  torso.rotation.set(o.T,.65*o.y,-.4*o.r,'YXZ');head.rotation.set(o.N-(o.P+o.T)*.92,-.8*o.y,-1.3*o.r,'YXZ');
  const two=(l1,l2,dz,dy,s)=>{const d=cl(hypot(dz,dy),.16,l1+l2-.004),a=acos(cl((l1*l1+d*d-l2*l2)/(2*l1*d),-1,1)),k=PI-acos(cl((l1*l1+l2*l2-d*d)/(2*l1*l2),-1,1));return [atan2(-dz,dy)-s*a,s*k];};
  for(const l of legs){
   const L=l.s<0,z=L?o.flz:o.frz,y=L?o.fly:o.fry,l1=-l.shin.position.y,[a,k]=two(l1,.455,z-o.hz,o.hy-y,1);
   l.thigh.rotation.set(a-o.P,l.s*.9*o.w,l.s*.55*o.w,'YXZ');l.shin.rotation.set(k,0,-l.s*.35*o.w,'XYZ');
  }
  const Q=o.P+o.T,up=upper.position.y,sz=o.hz+sin(o.P)*0+sin(Q)*up,sy=o.hy+cos(Q)*up;
  for(const a of arms){
   const L=a.s<0,z=L?o.hlz:o.hrz,y=L?o.hly:o.hry,l1=-a.fore.position.y,[p,k]=two(l1,.42,z-sz,sy-y,-1);
   a.sleeve.rotation.set(p-Q,0,a.s*.75*o.w,'XYZ');a.fore.rotation.set(k,0,-a.s*.55*o.w,'XYZ');
  }
 }
 // The leap from a full run; run(z) lets the game pose the last strides.
 function leapPose(r,t,run,leap=4.5){
  const G=[r.hip,r.torso,r.head,...r.legs.flatMap(l=>[l.thigh,l.shin]),...r.arms.flatMap(a=>[a.sleeve,a.fore])];
  if(t<.13)run(t*RUN);
  const k=sm(0,.13,t),was=k<1?G.map(g=>g.quaternion.clone()):null,p=r.hip.position.clone();
  const o=key(t);flail(o,t);
  apply(r,o);
  if(was){G.forEach((g,i)=>g.quaternion.slerp(was[i],1-k));r.hip.position.lerp(p,1-k);}
  const u=cl((t-UP)/(DOWN-UP));return {z:RUN*min(t,UP)+leap*u,lift:4*u*(1-u)*.62,u};
 }
 // ---------- limbs that reach a point ----------
 const H=1/120,bm=new T.Matrix4(),X=V(),Y=V(),Z=V(),qi=new T.Quaternion(),qj=new T.Quaternion(),E=new T.Euler();
 function basis(y,ref,out){Y.copy(y).normalize();Z.copy(ref).addScaledVector(Y,-Y.dot(ref));if(Z.lengthSq()<1e-6)Z.set(.01,1,.02).addScaledVector(Y,-Y.dot(Z));Z.normalize();X.crossVectors(Y,Z);return out.setFromRotationMatrix(bm.makeBasis(X,Y,Z));}
 // Two bones A,B with rest vectors v1,v2 reach a world point, the joint towards `pole`.
 function reach(A,B,v1,v2,target,pole,front,w=1){
  A.updateWorldMatrix(true,false);const s=V().setFromMatrixScale(A.matrixWorld).x,o=V().setFromMatrixPosition(A.matrixWorld),d=target.clone().sub(o),l1=v1.length()*s,l2=v2.length()*s;
  const n=cl(d.length(),Math.abs(l1-l2)+.05,l1+l2-.003);d.normalize();const p=pole.clone().addScaledVector(d,-d.dot(pole)).normalize();
  const c=cl((l1*l1+n*n-l2*l2)/(2*l1*n),-1,1),a=d.clone().multiplyScalar(c).addScaledVector(p,Math.sqrt(1-c*c)),b=d.clone().multiplyScalar(n).addScaledVector(a,-l1).normalize();
  const rest=V(0,0,front),Qp=A.parent.getWorldQuaternion(new T.Quaternion());
  const qa=basis(a,p,new T.Quaternion()).multiply(basis(v1,rest,qi).invert()),pb=p.clone().addScaledVector(d,-.6),qb=basis(b,p.dot(b)>.96?pb.negate():p,new T.Quaternion()).multiply(basis(v2,rest,qi).invert());
  A.quaternion.slerp(Qp.clone().invert().multiply(qa),w);A.getWorldQuaternion(qj);B.quaternion.slerp(qj.clone().invert().multiply(qb),w);
 }
 const legs=(r,foot)=>r.legs.map(l=>({A:l.thigh,B:l.shin,v1:V(0,l.shin.position.y,0),v2:V(0,l.boot?l.boot.position.y:-.44,0),s:l.s,boot:l.boot}));
 const arms=r=>r.arms.map(a=>({A:a.sleeve,B:a.fore,v1:a.e?a.e.clone().sub(a.u):V(a.fore.position.x,a.fore.position.y,0),v2:a.h?a.h.clone().sub(a.e):V(a.s*.01,-.40,0),s:a.s}));
 const groups=r=>[r.hip,r.torso,r.head,r.upper,...r.legs.flatMap(l=>l.boot?[l.thigh,l.shin,l.boot]:[l.thigh,l.shin]),...r.arms.flatMap(a=>[a.sleeve,a.fore])];
 // ---------- the fall ----------
 // Physics decides how he tumbles. The impulse is drawn anew for every fall:
 // over the head, over one shoulder, sideways like a log or a flat slide.
 function fall(e,vel,over=5+5*R()){
  const m=e.m;e.x=m.position.x;e.z=m.position.z;e.yaw=m.rotation.y;
  if(e.rag||!Ragdoll.start(e))return null;
  const b=e.rag;b.splat=99;b.grip=.002;b.snow=new Float32Array(Ragdoll.N);const h=hypot(vel.x,vel.z)||1,u=vel.x/h,w=vel.z/h,side=R()<.5?-1:1;
  const log=side*(R()<.4?3+4*R():R()*2.2),twist=side*(R()*3.5);
  const wx=w*over+u*log,wy=twist,wz=-u*over+w*log,c=V(b.p[0],b.p[1],b.p[2]).lerp(V(b.p[3],b.p[4],b.p[5]),.5),keep=.82+.2*R();
  for(let i=0;i<Ragdoll.N;i++){const j=i*3,x=b.p[j]-c.x,y=b.p[j+1]-c.y,z=b.p[j+2]-c.z;
   b.o[j]=b.p[j]-(vel.x*keep+wy*z-wz*y)*H;b.o[j+1]=b.p[j+1]-(vel.y+wz*x-wx*z)*H;b.o[j+2]=b.p[j+2]-(vel.z*keep+wx*y-wy*x)*H;}
  return {e,b,t:0,trail:[],free:[e.x,e.z],lay:0,slide:.75+.45*R(),tuck:.6+.6*R(),hold:.45+.35*R(),axis:[wx,wy,wz],up:null,calm:0};
 }
 // Living muscles: while he rolls he pulls knees and arms in, then lets go.
 const PULL=[5,1,.52,.36,6,1,.52,.36,7,0,.40,.2,8,0,.44,.2,11,1,.32,.18,12,1,.34,.18,2,0,.62,.33];
 function muscles(f,dt){
  const {p,o}=f.b,k=f.tuck*(1-sm(f.hold,f.hold+.3,f.t))*34*dt*H;
  if(k>0)for(let i=0;i<PULL.length;i+=4){const a=PULL[i]*3,c=PULL[i+1]*3,dx=p[c]-p[a],dy=p[c+1]-p[a+1],dz=p[c+2]-p[a+2],l=hypot(dx,dy,dz)||1,q=(l-PULL[i+2])/l*k*2.2,back=PULL[i+3];if(l<PULL[i+2])continue;
   o[a]-=dx*q;o[a+1]-=dy*q;o[a+2]-=dz*q;o[c]+=dx*q*back;o[c+1]+=dy*q*back;o[c+2]+=dz*q*back;}
  // The momentum carries him on for a moment after the first contact.
  const g=(1-sm(.3,.8,f.t))*(f.assist??11)*dt*H;if(g>0){const cx=(p[0]+p[3])/2,cy=(p[1]+p[4])/2,cz=(p[2]+p[5])/2,[wx,wy,wz]=f.axis;
   for(let i=0;i<Ragdoll.N;i++){const j=i*3,x=p[j]-cx,y=p[j+1]-cy,z=p[j+2]-cz;o[j]-=(wy*z-wz*y)*g;o[j+1]-=(wz*x-wx*z)*g;o[j+2]-=(wx*y-wy*x)*g;}}
  // No part of him ever gets faster than the leap was.
  for(let i=0;i<Ragdoll.N;i++){const j=i*3,a=p[j]-o[j],b=p[j+1]-o[j+1],c=p[j+2]-o[j+2],n=hypot(a,b,c)/H,top=mix(8.5,2.5,sm(.6,1.3,f.t));if(n>top){const q=1-top/n;o[j]+=a*q;o[j+1]+=b*q;o[j+2]+=c*q;}}
  // Kicked off: tucking in and spinning must not eat up the throw.
  if(f.carry&&f.t<.55){let x=0,z=0;for(let i=0;i<Ragdoll.N;i++){x+=(p[i*3]-o[i*3])/Ragdoll.N;z+=(p[i*3+2]-o[i*3+2])/Ragdoll.N;}x=(f.carry[0]*H-x)*.3;z=(f.carry[1]*H-z)*.3;for(let i=0;i<Ragdoll.N;i++){o[i*3]-=x;o[i*3+2]-=z;}}
  // Snow swallows the bounce: after the first contact he does not hop again.
  if(f.t>.3){let up=0;for(const i of [0,1,3,4,9,10])up+=(p[i*3+1]-o[i*3+1])/6;const q=up-mix(1.7,.8,sm(.5,1.2,f.t))*H;if(q>0)for(let i=0;i<Ragdoll.N;i++)o[i*3+1]+=q;}
  f.b.grip=.002+.05*sm(.4,f.slide,f.t);f.t+=dt;const v=hypot(p[0]-o[0],p[1]-o[1],p[2]-o[2])/H;f.speed=v;f.calm=v<.7?f.calm+dt:0;
  return f.t>.7&&f.calm>.16||f.t>2.4;
 }
 // ---------- getting up ----------
 // Two ways up, chosen by how he came to lie: over hands and knees from the
 // belly, or sitting up from the back. t from 0 to 1.
 const K={
  belly:[[0,0,.17,1.42,.10,-.35,-.70,.03,-.62,.03,.62,.03,.52,.03,.55,0,0],[.30,-.10,.36,.95,.42,-.35,-.42,.02,-.34,.02,.52,.02,.46,.02,.45,.05,.08],[.52,-.12,.46,.62,.62,-.2,-.40,.02,.16,.02,.46,.02,.40,.05,.36,-.05,-.12],[.76,-.03,.68,.34,.62,-.1,-.24,.02,.16,.0,.42,.34,.34,.26,.28,0,.05],[1,0,.83,.13,.32,-.05,-.12,.0,.12,.0,.34,.62,.24,.58,.20,0,0]],
  back:[[0,0,.17,-1.40,.10,.3,.62,.03,.52,.03,-.30,.05,-.36,.05,.45,0,0],[.28,.02,.19,-.75,.62,.2,.46,.02,.38,.02,-.36,.03,-.30,.03,.40,.05,.12],[.50,.14,.30,-.05,.72,-.1,.34,.0,.26,.0,-.14,.03,.46,.16,.42,-.10,-.20],[.74,.10,.56,.42,.72,-.15,.24,.0,.02,.0,.42,.22,.44,.30,.32,.02,.05],[1,0,.83,.13,.32,-.05,.12,.0,-.12,.0,.34,.62,.24,.58,.20,0,0]]};
 function rise(f){
  const m=f.e.m,r=m.userData.rig,p=f.b.p;Ragdoll.sync();m.updateMatrixWorld(true);
  const q=r.hip.getWorldQuaternion(new T.Quaternion()),chest=V(0,0,1).applyQuaternion(q),spine=V(p[3]-p[0],0,p[5]-p[2]);
  const back=chest.y>0,yaw=Math.atan2(spine.x,spine.z)+(back?PI:0);
  Ragdoll.bodies.splice(Ragdoll.bodies.indexOf(f.b),1);f.e.rag=null;
  // Never up again inside a parked car.
  const [px,pz]=nearCar(p[0],p[2],null,.3)?f.free:[p[0],p[2]],y=county.walkY(px,pz)+f.b.snow[0];m.position.set(px,y,pz);m.rotation.set(0,yaw,0);m.updateMatrixWorld(true);
  r.hip.position.set(0,(p[1]-y)/m.scale.x,0);r.hip.quaternion.copy(m.getWorldQuaternion(new T.Quaternion()).invert().multiply(q));
  const G=groups(r);f.up={t:0,back,yaw,G,from:G.map(g=>g.quaternion.clone()),hip:r.hip.position.clone(),len:(back?1.25:1.1)*(.9+.25*R())};
 }
 const TOUCH=[['head',0,.12,0,.11],['torso',0,.5,-.02,.13],['torso',0,.25,0,.12],['hip',0,0,0,.12]];
 function getUp(f,dt,aim){
  const u=f.up,m=f.e.m,r=m.userData.rig;u.t+=dt;const k=cl(u.t/u.len);
  const o=row(K[u.back?'back':'belly'],k);apply(r,o);
  const w=sm(0,.42,u.t);if(w<1){u.G.forEach((g,i)=>g.quaternion.slerp(u.from[i],1-w));r.hip.position.lerp(u.hip,1-w);}
  // Turns towards the player as soon as the feet carry him.
  if(aim!=null)m.rotation.y=u.yaw+Math.atan2(sin(aim-u.yaw),cos(aim-u.yaw))*sm(.45,1,k);
  clamp0(m,r);return k>=1;
 }
 function clamp0(m,r){ // nothing below the ground
  m.updateMatrixWorld(true);let low=1e9;const p=V();
  for(const [g,x,y,z,q] of TOUCH)low=min(low,r[g].localToWorld(p.set(x,y,z)).y-q);
  for(const l of r.legs){low=min(low,l.shin.localToWorld(p.set(0,0,0)).y-.055,l.shin.localToWorld(p.set(0,-.42,.02)).y-.02);}
  for(const a of r.arms)low=min(low,a.fore.localToWorld(p.set(0,0,0)).y-.04,a.fore.localToWorld(p.set(0,-.38,0)).y-.02);
  const d=m.position.y-low;if(d>0){r.hip.position.y+=d/m.scale.x;m.updateMatrixWorld(true);}
 }
 // Without legs there is no getting up: back to crawling where he lies.
 function release(f){Ragdoll.bodies.splice(Ragdoll.bodies.indexOf(f.b),1);f.e.rag=null;}
 // ---------- the pin ----------
 // F: origin where the player's hip comes to lie, z along the leap. s: seconds
 // since the catch, push 0..1: how far the player has worked him off.
 const at=(F,x,y,z)=>V(x,y,z).applyMatrix4(F);
 const dir=(F,x,y,z)=>V(x,y,z).transformDirection(F);
 const setWorld=(g,x,y,z,yaw)=>{E.set(x,y,z,'YXZ');qi.setFromEuler(E);qj.setFromEuler(E.set(0,yaw,0,'YXZ'));const q=qj.clone().multiply(qi);g.quaternion.copy(g.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(q));g.updateMatrixWorld(true);};
 function pinZombie(m,F,yaw,s,push,jab,kick,start){
  const r=m.userData.rig,w=sm(0,.30,s),G=groups(r);
  if(start&&!start.q){start.q=G.map(g=>g.getWorldQuaternion(new T.Quaternion()));start.h=r.hip.getWorldPosition(V());}
  const claw=s*8.2,lean=.92-.42*push+.10*sin(s*9)-.30*kick+.20*jab,sway=.10*sin(s*6.1)+.06*sin(s*13.7);
  const hip=at(F,.05*sin(s*6.1),.47+.10*push+.03*sin(s*12)+.40*kick,-.16-.10*push-.08*kick);
  if(w<1)hip.lerp(start.h,1-w);
  const g=m.position.set(at(F,0,0,-.16).x,ground(m.position.x,m.position.z),at(F,0,0,-.16).z);m.rotation.set(0,yaw,0);m.updateMatrixWorld(true);
  r.hip.position.copy(m.worldToLocal(hip.clone()));r.hip.rotation.set(.35*lean,sway,.5*sway);r.torso.rotation.set(.65*lean,-1.4*sway,.6*sway);r.head.rotation.set(-.25+.55*jab-.2*push,.5*sway+.16*sin(s*17),1.2*sway);r.upper.quaternion.identity();m.updateMatrixWorld(true);
  for(const l of legs(r)){const a=l.s*.30;reach(l.A,l.B,l.v1,l.v2,at(F,a,.07+.22*kick,-.52-.12*kick),dir(F,l.s*.45,-.25,1),1);}
  for(const a of arms(r)){const c=sin(claw+(a.s>0?0:2.6)),up=max(0,cos(claw+(a.s>0?0:2.6)));
   reach(a.A,a.B,a.v1,a.v2,at(F,a.s*(.17+.05*c)+sway*.4,.46+.34*up+.12*push+.3*kick,.52+.13*c-.12*push-.2*kick),dir(F,a.s*1,.35,-.5),-1);}
  if(w<1){ // from the flight into the grip, in world space so nothing jumps
   m.updateMatrixWorld(true);const q=G.map(g=>g.getWorldQuaternion(new T.Quaternion()));
   G.forEach((g,i)=>{g.quaternion.copy(g.parent.getWorldQuaternion(qi).invert().multiply(q[i].slerp(start.q[i],1-w)));g.updateMatrixWorld(true);});
  }
 }
 // Where a gun's middle is and which way it is long, in its own frame.
 function measure(g){
  g.updateMatrixWorld(true);const inv=g.matrixWorld.clone().invert(),b=new T.Box3(),q=V(),can=v.hero.userData.silencer;
  g.traverse(o=>{const a=o.geometry?.attributes.position;if(a&&o.parent!==can)for(let i=0;i<a.count;i++)b.expandByPoint(q.fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld).applyMatrix4(inv));});
  const d=b.getSize(V());return {p:g.position.clone(),q:g.quaternion.clone(),mid:b.getCenter(V()),along:d.x>d.y&&d.x>d.z?V(1,0,0):d.y>d.z?V(0,1,0):V(0,0,1)};
 }
 // The player. down 0..1: falls on his back; up 0..1: gets back on his feet.
 function pinHero(root,F,yaw,s,push,kick,up,w){
  const r=root.userData.rig,G=groups(r),was=w<1?G.map(g=>g.quaternion.clone()):null,hipWas=r.hip.position.clone(),upWas=r.upper.position.clone();
  const d=sm(0,.30,s),drop=sm(.03,.33,s),q=(a,b,c,e)=>{const n=up*3;return n<1?mix(a,b,sm(0,1,n)):n<2?mix(b,c,sm(0,1,n-1)):mix(c,e,sm(0,1,n-2));};
  const str=.05*sin(s*11)*(1-up)*d,P=q(-1.34*d-.02,-.62,.42,.05),TT=q(.20*d+.10*push,.62,.62,.10),N=q(.42*d-.1*push,.2,-.3,0);
  const hy=q(mix(.90,.21,drop)+.02*push,.23,.50,.88),hz=q(0,-.02,-.34,-.46);
  r.hip.position.copy(root.worldToLocal(at(F,0,hy,hz)));r.hip.rotation.set(P,str,str*.6);r.torso.rotation.set(TT,-str,0);r.head.rotation.set(N,-.4*str,0);
  r.upper.position.set(0,.485,0);r.upper.rotation.set(0,0,0);root.updateMatrixWorld(true);
  const kickPose=kick,fly=sin(PI*cl(s/.42))*(1-up);
  for(const l of legs(r)){const R=l.s<0,kc=sin(s*7+(R?0:PI));
   let z=q(-.66-.05*kc,-.60,-.52,-.46+(R?.1:-.1)),y=q(.13+.05*max(0,kc)+.42*fly,.12,.12,.12),x=l.s*q(-.17,-.17,-.15,-.12);
   if(R&&kickPose>0){const c=cl(kickPose/.45),e=cl((kickPose-.45)/.55);const a=sm(0,1,c),b=sm(0,1,e);z=mix(mix(z,-.20,a),-.34,b);y=mix(mix(y,.40,a),1.02,b);x=mix(x,.03,a);}
   const t=at(F,x,y,z);reach(l.A,l.B,l.v1,l.v2,t,dir(F,-l.s*.18,1,-.55),1);
   // Sole: flat on the ground when standing, along the shin while kicking.
   l.boot.quaternion.identity();if(up>0){root.updateMatrixWorld(true);const g=root.getWorldQuaternion(qi).clone();l.boot.quaternion.slerp(l.B.getWorldQuaternion(qj).clone().invert().multiply(g),sm(0,.4,up));}
  }
  // The weapon as a bar against his chest; back to the ready while rising.
  const name=root.userData.guns?.[player.weapon]?player.weapon:'rifle',g=root.userData.guns?.[name],bar=sm(0,.16,s)*(1-sm(.35,.8,up)),ext=.40+.10*push+.10*kick+.02*sin(s*12);
  for(const a of r.arms){if(name==='axe'&&bar<1)continue;a.sleeve.quaternion.identity();a.fore.quaternion.identity();}
  if(g){
   const h=g.userData.bar||(g.userData.bar=measure(g));
   if(name==='axe'){h.p.copy(g.position);h.q.copy(g.quaternion);} // axeman() has just placed it
   qi.setFromUnitVectors(h.along,V(1,0,0)).premultiply(qj.setFromEuler(E.set(0,0,.10*sin(s*9))));
   g.position.lerpVectors(h.p,V(0,-.02,ext).sub(h.mid.clone().multiply(g.scale).applyQuaternion(qi)),bar);g.quaternion.copy(h.q).slerp(qi,bar);
  }
  root.updateMatrixWorld(true);
  if(bar>0)for(const a of arms(r)){const t=r.upper.localToWorld(V(a.s*.21,.0,ext-.02));reach(a.A,a.B,a.v1,a.v2,t,r.upper.localToWorld(V(a.s,-.6,0)).sub(r.upper.localToWorld(V())),-1,bar);}
  if(was){G.forEach((o,i)=>o.quaternion.slerp(was[i],1-w));r.hip.position.lerp(hipWas,1-w);r.upper.position.lerp(upWas,1-w);}
 }

 // ---------- the game ----------
 const PRESS=.15,EASE=.24,HURT=9; // share per press, lost per second, health per second
 const Fm=new T.Matrix4(),S={step,mash,pose,jump,clear,get held(){return !!grip;},get grip(){return grip;},list:[]};
 let grip=null,next=null,gap=.6,after=false,box=null;
 const away=(e,p=player)=>hypot(p.x-e.x,p.z-e.z);
 const flatCar=(x,z)=>nearCar(x,z,null,.3);
 // Someone he can jump at: on foot, outside, on the ground and not rolling.
 const prey=()=>!driving&&!player.hop&&!player.air&&!player.tower&&county.up==null&&player.hp>0&&!indoors();
 const fit=e=>e.hp>0&&!e.leap&&!e.rag&&!e.crawl&&!e.over&&!e.down&&!e.bash&&!(e.stagger>0)&&!(e.rest>played);
 function open(e){
  if(abs(county.walkY(e.x,e.z)-county.walkY(player.x,player.z))>.6||county.roomAt(e.x,e.z)||!county.clearPath(e,player))return false;
  const n=Math.ceil(away(e)/.5);for(let i=1;i<=n;i++)if(flatCar(mix(e.x,player.x,i/n),mix(e.z,player.z,i/n)))return false;
  return true;
 }
 function jump(e){
  const d=away(e),a=atan2(player.x-e.x,player.z-e.z);let over=0;
  Horde.neighbours(e,d,(o,x,z)=>{const l=-x*sin(a)-z*cos(a);if(!o.leap&&l>.4&&l<d-.6&&abs(x*cos(a)-z*sin(a))<.6)over=1;});
  e.leap={k:'fly',t:0,x:e.x,z:e.z,a,y:null,far:cl(d-.49,3.2,5.2),high:over*.6,at:e.gait?.progress||0,u:0};
  e.alert=true;e.pose=0;e.over=null;S.list.push(e);gap=1.4;next=null;return e;
 }
 // Let go: an ordinary infected again (or a body for the ragdoll).
 function drop(e){const i=S.list.indexOf(e);if(i>=0)S.list.splice(i,1);e.leap=null;e.pose=0;e.go=0;e.acc=0;e.best=null;e.jam=0;}
 // Elbows the others aside; they stumble but stay up.
 function shove(e,x,z,r,u,w){Horde.neighbours({x,z},r,(o,dx,dz,d2)=>{if(o===e||o.leap||o.over||Horde.TYPES[o.kind]?.heavy)return;const d=Math.sqrt(d2)||.01,k=r-d;county.move(o,(-dx/d*.7+u*.3)*k,(-dz/d*.7+w*.3)*k);if(o.stagger<.1)o.stagger=.3;});}
 function step(dt){
  gap-=dt;
  if(typeof Swarm!=='undefined'&&Swarm.on)return;
  if(!grip&&!S.list.some(e=>e.leap.k==='fly')&&prey())hunt();else if(!prey())next=null;
  for(const e of [...S.list]){
   const l=e.leap;if(!l){drop(e);continue;}
   l.t+=dt;
   if(e.hp<=0||!e.m.parent){fallen(e,l);continue;}
   if(l.k==='fly')flying(e,l,dt);
   else if(l.k==='fall')tumble(e,l,dt);
   else if(l.k==='rise'){const done=getUp(l.f,dt,atan2(player.x-e.m.position.x,player.z-e.m.position.z));e.yaw=e.m.rotation.y;if(done||e.crawl){e.rest=played+3+3*R();e.cool=.5;drop(e);}}
  }
  if(grip)wrestle(dt);
 }
 // One at a time: he hurries ahead, screams, and jumps once he is in reach.
 function hunt(){
  if(next&&(!fit(next)||away(next)>13||!enemies.includes(next)))next=null;
  if(!next&&gap<=0){let best=9.5;for(const e of enemies)if(e.kind==='leaper'&&e.alert&&fit(e)){const d=away(e);if(d<best&&d>4.2){best=d;next=e;}}if(next)next.cry=0;}
  // Whoever has to wait for his turn prowls out of reach.
  for(const e of enemies)if(e.kind==='leaper'&&e.alert&&e.hp>0&&!e.crawl){const d=away(e);e.speed=d>24?3.2:e!==next&&d>4&&d<8.5&&(gap>0||next)?1.1:RUN;}
  if(!next)return;
  const d=away(next);
  if(!next.cry&&d<8.4){next.cry=played;if(typeof Voices!=='undefined')Voices.say(next,'leap');}
  if(next.cry&&played-next.cry>.38&&d<5.5&&rolling()==null){if(d<3.4||!open(next)){next.rest=played+1.2;next=null;gap=.4;}else jump(next);}
 }
 // Shot or blown up on the way: the ragdoll keeps the speed he had.
 function fallen(e,l){
  if(l.k==='fly'&&e.rag){const p=e.rag,s=l.far/(DOWN-UP)*(l.t>UP?.7:.4);for(let i=0;i<Ragdoll.N;i++){p.o[i*3]-=sin(l.a)*s*H;p.o[i*3+2]-=cos(l.a)*s*H;}}
  if(e.rag){e.rag.grip=undefined;e.rag.splat=0;}
  if(grip?.e===e){grip.e=null;if(!grip.kick){grip.kick=1;grip.k1=grip.t;}}
  drop(e);
 }
 function flying(e,l,dt){
  const m=e.m,g=e.gait,u=sin(l.a),w=cos(l.a);
  const s=leapPose(m.userData.rig,l.t,z=>{if(g)g.progress=((l.at+z/g.stride)%1+1)%1;m.userData.animate(e.phase,1,0,0,clock,null,0);},l.far),x=l.x+u*s.z,z=l.z+w*s.z;
  const rest=county.walkY(x,z)+max(0,v.snow.surfaceAt?.(x,z)||0)-.05;l.y=l.y==null?m.position.y:l.y+(rest-l.y)*(1-Math.exp(-dt*13));
  m.position.set(x,l.y+s.lift+4*s.u*(1-s.u)*l.high,z);m.rotation.set(0,l.a,0);m.updateMatrixWorld(true);m.visible=true;
  e.x=x;e.z=z;e.yaw=l.a;l.u=s.u;
  if(!l.off&&l.t>UP-.02){l.off=true;v.spray(x,z,-u*2,-w*2,14);v.snow.press?.(x-u*.1,z-w*.1,.3);}
  if(s.u>0&&s.u<.4)shove(e,x+u*.4,z+w*.4,.75,u,w);
  if(!grip&&s.u>.4&&rolling()==null&&prey()&&hypot(player.x-x-u*.45,player.z-z-w*.45)<.72){seize(e,l);return;}
  if(l.t>=.8){const q=(l.t-UP)/(DOWN-UP),sp=l.far/(DOWN-UP);l.k='fall';l.t=0;l.f=fall(e,{x:u*sp,y:4*(.62+l.high)*(1-2*q)/(DOWN-UP),z:w*sp});gap=max(gap,1.2);if(!l.f)drop(e);else sound.play('hurt',0,.3);}
 }
 function tumble(e,l,dt){
  const f=l.f,b=f.b,p=b.p,L=b.snow;if(e.rag!==b){drop(e);return;}
  const end=muscles(f,dt),k=1-Math.exp(-dt*21),top=(i,x,z)=>min(.34,max(0,(v.snow.surfaceAt?.(x,z)||0)-(i<5?.05:.01)));
  for(let i=0;i<Ragdoll.N;i++)L[i]+=(top(i,p[i*3],p[i*3+2])-L[i])*k;
  e.x=p[0];e.z=p[2];if(!flatCar(e.x,e.z))f.free=[e.x,e.z];
  const vx=(p[0]-b.o[0])/H,vz=(p[2]-b.o[2])/H,low=i=>p[i*3+1]<county.walkY(p[i*3],p[i*3+2])+L[i]+.24;
  if((f.lay-=dt)<=0){
   f.lay=1/60;
   // The furrow closes in behind him: pressed where he was a moment ago.
   f.trail.push([p[0],p[2],low(0)]);if(f.trail.length>9){const [x,z,on]=f.trail.shift();if(on&&hypot(x-p[0],z-p[2])>.3&&!county.roomAt(x,z))v.snow.press?.(x,z,.27);}
   if(f.speed>1.4)for(const i of [0,1])if(low(i))v.spray(p[i*3],p[i*3+2],vx*.55,vz*.55,2);
   if(f.speed>2)shove(e,p[0],p[2],.8,vx/f.speed,vz/f.speed);
  }
  if(!end)return;
  if(e.crawl){release(f);drop(e);return;}
  rise(f);l.k='rise';l.t=0;e.x=e.m.position.x;e.z=e.m.position.z;
 }
 // ---------- the grip ----------
 function seize(e,l){
  const u=sin(l.a),w=cos(l.a);let room=0;
  // How far the two may slide: not into a wall, a tree or a car.
  while(room<.95&&county.valid(player.x+u*(room+.75),player.z+w*(room+.75),.3)&&!flatCar(player.x+u*(room+.75),player.z+w*(room+.75)))room+=.05;
  l.k='pin';grip={e,t:0,a:l.a,p0:[player.x,player.z],room,start:{},push:0,want:0,kick:0,up:0,press:-9,h:0};
  crouch(false);Object.assign(player,{swing:null,after:null,dodge:null,dash:0,vx:0,vz:0,run:0,pace:0,low:0});player.crouch=false;
  if(typeof Toss!=='undefined')Toss.cancel?.();if(typeof Wheel!=='undefined'&&Wheel.open)Wheel.close();
  v.spray(player.x,player.z,u*2,w*2,20);v.shake?.(.35);pad.rumble?.(.8,220);sound.play('hurt');hit=.39;action=played;
  if(typeof Voices!=='undefined')Voices.say(e,'bite');
 }
 function mash(){
  const c=grip;if(!c)return false;
  if(!c.kick&&c.t>.35&&c.t-c.press>.045){c.press=c.t;c.want=min(1.03,c.want+PRESS);v.trauma=min(.45,(v.trauma||0)+.15);pad.rumble?.(.3,50);sound.play('swing',0,.3);}
  return true;
 }
 function wrestle(dt){
  const c=grip,e=c.e,u=sin(c.a),w=cos(c.a);c.t+=dt;action=played;
  const s=c.t,ease=1-(1-min(1,s/.62))**2.4,ox=c.p0[0]+u*c.room*ease,oz=c.p0[1]+w*c.room*ease,gy=county.walkY(ox,oz)+c.h;c.x=ox;c.z=oz;c.y=gy;
  Fm.makeRotationY(c.a).setPosition(ox,gy,oz);
  if(s>.24&&s<.62){v.snow.press?.(ox+u*.35,oz+w*.35,.4);if(!c.dust||s>c.dust+.03){v.spray(ox+u*.6,oz+w*.6,u*1.6,w*1.6,c.dust?3:20);c.dust=s;}}
  if(!c.kick){
   c.want=max(0,c.want-dt*EASE);
   player.hp=max(0,player.hp-dt*HURT*sm(.3,.6,s)*(built('vest')?.5:1));player.calm=0;
   if(!player.hp){const l=e?.leap;clear();if(e&&l)e.leap=null;dialog('dead');sound.play('loss');return;}
   if(s>(c.bite||.9)){c.bite=s+.8;hit=max(hit,.22);if(e&&typeof Voices!=='undefined'&&R()<.6)Voices.say(e,'bite');}
  }
  c.push+=(c.want-c.push)*(1-Math.exp(-dt*16));
  if(c.push>.93&&!c.kick){c.kick=.001;c.k0=s;}
  if(c.kick&&c.k0!=null)c.kick=min(1,max(.001,(s-c.k0)/.36));
  if(c.kick>.5)c.k1??=s;
  if(e){
   const m=e.m;
   if(c.k1!=null&&s>c.k1+.13)throwOff(c,e,ox,oz);
   else{const jab=max(0,sin(s*7.3))**5*(1-c.kick)*(s>.4?1:0);m.updateMatrixWorld(true);pinZombie(m,Fm,c.a,s,c.push,jab,sm(.45,1,c.kick),c.start);m.visible=true;e.x=ox;e.z=oz;e.yaw=c.a;}
  }
  if(c.k1!=null&&s>c.k1+.38)c.up=min(1,(s-c.k1-.38)/.8);
  const b=-.46*sm(.35,1,c.up);Object.assign(player,{x:ox+u*b,z:oz+w*b,vx:0,vz:0,run:0,inv:max(player.inv,.3)});
  if(c.up<.6)player.yaw=player.heading=c.a+PI;
  c.h+=(min(.12,max(0,v.snow.surfaceAt?.(ox,oz)||0))-c.h)*(1-Math.exp(-dt*6));
  // The others close in around the two instead of piling on.
  for(const o of enemies){
   if(o.hp<=0||o===e||o.leap||o.over)continue;
   const x=o.x-ox,z=o.z-oz,d=hypot(x,z)||.01,ring=2.3+(o.id%5)*.28;
   if(d<ring){const k=min(ring-d,(2.6+max(0,o.speed-1.2))*dt);county.move(o,x/d*k,z/d*k);if(ring-d<.5)o.walk=0;}
   if(d<4)o.cool=max(o.cool,.35);
  }
  if(c.up>=1){grip=null;after=true;gap=5;player.inv=max(player.inv,.7);}
 }
 // Over the head, to one side, or where the stick points.
 function throwOff(c,e,x,z){
  const l=e.leap,m=controls(),n=hypot(m.x,m.z);let a=c.a+(R()<.5?-1:1)*(.2+1.1*R());
  if(n>.3)a=atan2(m.x,m.z);
  e.m.updateMatrixWorld(true);l.k='fall';l.t=0;l.f=fall(e,{x:sin(a)*4.6,y:3.5,z:cos(a)*4.6},3.5+4*R());c.e=null;if(l.f)l.f.carry=[sin(a)*4.3,cos(a)*4.3];else drop(e);
  e.hp=max(1,e.hp-1);Materials.hit?.(e.m);
  v.shake?.(.5);v.spray(x,z,sin(a),cos(a),14);pad.rumble?.(.9,150);sound.play('hit');sound.play('chop',0,.4);
  // The kick clears a little room: the nearest fall, the next ones reel.
  Horde.neighbours({x,z},3.6,(o,dx,dz,d2)=>{
   if(o===e||o.leap||o.over||o.crawl)return;const d=Math.sqrt(d2)||.01,heavy=Horde.TYPES[o.kind]?.heavy;
   if(d<2.9&&!heavy&&!o.down)InfectedActs.fall(o);o.stagger=max(o.stagger,.45);county.move(o,-dx/d*(heavy?.2:.7),-dz/d*(heavy?.2:.7));
  });
 }
 // ---------- the picture ----------
 function pose(hero){
  const c=grip;
  if(!c){if(after){after=false;for(const n in hero.userData.guns||{}){const g=hero.userData.guns[n],h=g.userData.bar;if(h&&n!=='axe'){g.position.copy(h.p);g.quaternion.copy(h.q);}g.userData.bar=null;}}if(box&&!box.hidden)box.hidden=true;return;}
  hero.updateMatrixWorld(true);after=true;
  pinHero(hero,Fm,c.a+PI,c.t,c.push,sm(0,1,c.kick)*(c.k1!=null?1-sm(.3,.6,c.t-c.k1):1),c.up,sm(0,.12,c.t)*(1-sm(.86,1,c.up)));
  prompt(c);
 }
 // A small ring that fills, with the key in it. Any other action key works too.
 function prompt(c){
  if(!box){
   box=document.createElement('div');box.id='mash';box.setAttribute?.('aria-label','Schnell drücken');
   box.innerHTML='<svg viewBox="0 0 54 54"><circle cx="27" cy="27" r="21" class="bed"/><circle cx="27" cy="27" r="21" class="arc" transform="rotate(-90 27 27)"/></svg><b></b>';
   document.getElementById('hud').append(box);
  }
  const kind=pad.active?'□':touchInput?'tap':'E';
  if(c.kind!==kind||box.dataset.xbox!==String(Glyph.xbox())){c.kind=kind;box.dataset.xbox=String(Glyph.xbox());box.querySelector('b').innerHTML=kind==='tap'?'<i></i>':kind==='E'?'E':Glyph.draw(kind);}
  box.hidden=false;box.style.opacity=sm(.3,.45,c.t)*(c.kick?1-sm(0,.3,c.kick):1);
  const P=V(c.x,c.y+1.85,c.z).project(v.camera);box.style.left=(P.x*.5+.5)*100+'%';box.style.top=(.5-P.y*.5)*100+'%';
  box.querySelector('.arc').setAttribute('stroke-dasharray',max(.01,min(1,c.push/.93))*132+' 200');
  box.querySelector('b').style.transform='scale('+(.84+.16*min(1,(c.t-c.press)/.11))+')';
 }
 function clear(){for(const e of S.list)e.leap=null;S.list.length=0;next=null;gap=.6;if(grip){grip=null;after=true;}if(box)box.hidden=true;}
 return S;
})();
