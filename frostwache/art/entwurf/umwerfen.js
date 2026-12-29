// Entwurf, noch nicht im Spiel. Braucht in physics.js je Koerper b.grip (statt .085) und b.snow[i] (Schneehoehe je Punkt).
// Prototype, part two: the missed leap (physics, then getting up) and the
// caught player (thrown on his back, holds the zombie off, kicks it away).
window.Tackle=(()=>{
 const T=THREE,{sin,cos,min,max,hypot,PI}=Math,V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),cl=(x,a=0,b=1)=>min(b,max(a,x)),sm=(a,b,x)=>{x=cl((x-a)/(b-a));return x*x*(3-2*x);},mix=(a,b,k)=>a+(b-a)*k;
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
 const rng=a=>()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
 // ---------- the fall ----------
 // Physics decides how he tumbles. The impulse is drawn anew for every fall:
 // over the head, over one shoulder, sideways like a log or a flat slide.
 function fall(m,vel,seed,opt={}){
  const R=rng(seed*7919+13);R();R();const m0=0,e={m,x:m.position.x,z:m.position.z,yaw:m.rotation.y};
  Ragdoll.start(e);const b=e.rag;b.splat=99;b.grip=.002;const h=hypot(vel.x,vel.z)||1,u=vel.x/h,w=vel.z/h,side=R()<.5?-1:1;
  const over=opt.over??5+5*R(),log=side*(R()<.4?3+4*R():R()*2.2),twist=side*(R()*3.5);
  const wx=w*over+u*log,wy=twist,wz=-u*over+w*log,c=V(b.p[0],b.p[1],b.p[2]).lerp(V(b.p[3],b.p[4],b.p[5]),.5),keep=.82+.2*R();
  for(let i=0;i<Ragdoll.N;i++){const j=i*3,x=b.p[j]-c.x,y=b.p[j+1]-c.y,z=b.p[j+2]-c.z;
   b.o[j]=b.p[j]-(vel.x*keep+wy*z-wz*y)*H;b.o[j+1]=b.p[j+1]-(vel.y+wz*x-wx*z)*H;b.o[j+2]=b.p[j+2]-(vel.z*keep+wx*y-wy*x)*H;}
  return {e,b,t:0,slide:.75+.45*R(),tuck:.6+.6*R(),hold:.45+.35*R(),R,seed,axis:[wx,wy,wz],up:null,calm:0};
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
  const y=ground(p[0],p[2])+(f.b.lift||0);m.position.set(p[0],y,p[2]);m.rotation.set(0,yaw,0);m.updateMatrixWorld(true);
  r.hip.position.set(0,(p[1]-y)/m.scale.x,0);r.hip.quaternion.copy(m.getWorldQuaternion(new T.Quaternion()).invert().multiply(q));
  const G=groups(r);f.up={t:0,back,yaw,G,from:G.map(g=>g.quaternion.clone()),hip:r.hip.position.clone(),len:(back?1.25:1.1)*(.9+.25*f.R())};
 }
 const TOUCH=[['head',0,.12,0,.11],['torso',0,.5,-.02,.13],['torso',0,.25,0,.12],['hip',0,0,0,.12]];
 function getUp(f,dt,aim){
  const u=f.up,m=f.e.m,r=m.userData.rig;u.t+=dt;const k=cl(u.t/u.len);
  const o=Leaper.row(K[u.back?'back':'belly'],k);Leaper.apply(r,o);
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
  // The rifle as a bar against his chest; back to the ready while rising.
  const g=root.userData.guns.rifle,bar=sm(0,.16,s)*(1-sm(.35,.8,up)),ext=.40+.10*push+.10*kick+.02*sin(s*12);
  if(!g.userData.home){ // the middle of the gun in its own frame
   g.userData.home=[g.position.clone(),g.quaternion.clone()];g.updateMatrixWorld(true);const inv=g.matrixWorld.clone().invert(),b=new T.Box3(),q=V();
   g.traverse(o=>{const a=o.geometry?.attributes.position;if(a&&!o.userData.can)for(let i=0;i<a.count;i++)b.expandByPoint(q.fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld).applyMatrix4(inv));});g.userData.mid=b.getCenter(V());g.userData.box=b;}
  const mid=g.userData.mid.clone().multiply(g.scale);
  const [hp,hq]=g.userData.home;g.position.lerpVectors(hp,V(-mid.z,-.02-mid.y,ext),bar);g.quaternion.copy(hq).slerp(qi.setFromEuler(E.set(0,PI/2,.10*sin(s*9),'YXZ')).multiply(hq),bar);
  for(const a of r.arms){a.sleeve.quaternion.identity();a.fore.quaternion.identity();}root.updateMatrixWorld(true);
  if(bar>0)for(const a of arms(r)){const t=r.upper.localToWorld(V(a.s*.21,.0,ext-.02));reach(a.A,a.B,a.v1,a.v2,t,r.upper.localToWorld(V(a.s,-.6,0)).sub(r.upper.localToWorld(V())),-1,bar);}
  if(was){G.forEach((o,i)=>o.quaternion.slerp(was[i],1-w));r.hip.position.lerp(hipWas,1-w);r.upper.position.lerp(upWas,1-w);if(w<=0){g.position.copy(hp);g.quaternion.copy(hq);}}
 }
 return {fall,muscles,rise,getUp,pinZombie,pinHero,rng};
})();
