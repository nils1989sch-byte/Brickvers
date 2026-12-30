'use strict';
// Cars that roll over. A vehicle that trips (sideways into deep snow, off a
// steep bank, rammed in the flank, thrown by a blast) becomes a body in the
// plane across its length: height, roll angle, spin and sideways speed, with
// eight contact points at the tyres, sills and roof edges. Where it comes to
// rest follows from the contacts: on its wheels, its side or its roof.
// Flip.trip(s)          sideways speed (m/s) from which this class goes over
// Flip.start(s,w,vy)    throw it: roll speed (rad/s, + lifts its left side)
// Flip.watch(s)         after drive(): does the driven car trip?
// Flip.struck(...)      from impact(): blows that turn a vehicle over
// Flip.step(s,dt)       physics, also for vehicles without a driver
// Flip.drive(dt)        at the wheel: any pedal or steering rights the car
// Flip.right(s,dir)     push it back onto its wheels
// Flip.pose(s,m)        after v.settle(): the model in its attitude
const Flip=(()=>{
 const G=11.5,F={trip,start,watch,struck,step,drive,right,pose,down,tumble,lay};
 const side=s=>[cos(s.yaw),-sin(s.yaw)]; // the body's +x in the world
 const lateral=s=>{const [x,z]=side(s);return (s.vx||0)*x+(s.vz||0)*z;};
 function shape(s){
  const S=spec(s),h=min(handling(s).h,S.h*.55),w=S.hw,H=S.h;
  return {S,h,k2:(w*w*1.15+H*H*.32)/2.6+.22,
   p:[[w*.9,-h],[-w*.9,-h],[w,H*.34-h],[-w,H*.34-h],[w*.97,H*.62-h],[-w*.97,H*.62-h],[w*.74,H-h],[-w*.74,H-h]]};
 }
 function trip(s){const S=spec(s);return 7.4*Math.sqrt(S.hw*.9/handling(s).h);}
 const can=s=>s&&!s.wreck&&!s.flip&&s.kind!=='sled'&&!county.roomAt(s.x,s.z);
 function start(s,w,vy=0){
  if(!can(s))return false;
  const q=shape(s);s.flip={a:s.roll||0,w,y:q.h+.02,vy,t:0,still:0,rest:false,dents:0,hurt:false,help:0};
  if(s.snow){s.snow=0;garage.get(s.id)?.userData.shedSnow?.(!(s===car&&driving));}
  if(s===car&&driving){v.shake?.(.35);pad.rumble?.(.8,350);sound.play('hurt',0,.5);}
  return true;
 }
 // Only what really trips a car: driving fast in curves on the road never does.
 function watch(s){
  if(s.flip||handling(s).mass>8)return;
  const l=lateral(s),[x,z]=side(s),v0=hypot(s.vx,s.vz);
  if(v0<4)return;
  const road=roadDist(s.x,s.z)<4.6,bank=(ground(s.x+x*1.1,s.z+z*1.1)-ground(s.x-x*1.1,s.z-z*1.1))/2.2;
  if(!road&&!onIce(s.x,s.z)&&abs(l)>trip(s))start(s,-Math.sign(l)*(1.5+abs(l)*.16),1.1);
  else if(abs(bank)>.6&&v0>7)start(s,Math.sign(bank)*1.7,.8);
 }
 // n points from what was hit towards the vehicle, `at` along its length.
 function struck(s,speed,nx,nz,other,blast=false){
  if(!can(s))return;
  const m=handling(s).mass,[x,z]=side(s),n=nx*x+nz*z,front=-(nx*sin(s.yaw)+nz*cos(s.yaw));
  if(blast){if(m<5&&speed>4.6)start(s,-(Math.sign(n)||1)*(1.9+speed*.22),2.2+speed*.24);return;}
  if(m>8)return;
  if(other&&abs(n)>.72&&speed>trip(s)*1.05)start(s,-Math.sign(n)*(1.9+speed*.12),1.5+speed*.06);
  // Nose first and off-centre at high speed: one side climbs up the obstacle.
  else if(front>.6&&speed>14.5&&abs(n)>.16){
   const d=Math.sign(n);if(start(s,-d*(3.1+(speed-14)*.12),2.7+(speed-14)*.1)){s.vx+=x*d*2.6;s.vz+=z*d*2.6;}
  }
 }
 function hurt(s,q,f,hard,px){
  // Roof edges and sills buckle where they strike.
  const own=s===car&&driving;
  if(f.dents<5&&hard>2.4){
   f.dents++;const sd=Math.sign(px)||1,z=(f.dents%3-1)*q.S.hl*.42;
   s.damage[sd>0?2:3]=min(1,s.damage[sd>0?2:3]+.07);
   crushAt(s,sd*q.S.hw*.9,q.S.h*.86,z,-sd,0,min(.32,.05+hard*.03));refreshWreck(true,s);
  }
  if(dist(s,focus())<45){
   const g=ground(s.x,s.z);
   Shards.burst(s.x,g+.4,s.z,(s.vx||0)*.4,(s.vz||0)*.4,min(18,floor(5+hard*3)),f.dents<3?'glass':true);
   if(roadDist(s.x,s.z)<4.6)Fx.sparks?.(s.x,g+.2,s.z,0,0,hard*2);
   v.spray?.(s.x,s.z,s.vx||0,s.vz||0,14);sound.play('hurt',0,min(.6,.15+hard*.08));
  }
  if(own){
   v.shake?.(min(.45,hard*.08));pad.rumble?.(min(1,.3+hard*.12),200);
   if(!f.hurt&&hard>2.4){f.hurt=true;player.hp=max(1,player.hp-(built('vest')?4:9));player.calm=0;hit=.3;}
  }
 }
 function step(s,dt){
  const f=s.flip;if(!f)return;
  if(f.stage){staged(s,dt);return;}
  const q=shape(s),[x,z]=side(s),ax=sin(s.yaw),az=cos(s.yaw),n=max(1,Math.ceil(dt/.004)),h=dt/n;
  let l=lateral(s),u=(s.vx||0)*ax+(s.vz||0)*az,touch=0,moved=0;f.t+=dt;
  const slick=roadDist(s.x,s.z)<4.4?.7:.62;
  for(let i=0;i<n;i++){
   f.vy-=G*h;
   if(f.help){f.w+=(f.help*2.7-f.w)*min(1,9*h);if(cos(f.a)>.9){f.help=0;f.w*=.5;}}
   f.y+=f.vy*h;f.a+=f.w*h;moved+=l*h;
   const c=cos(f.a),e=sin(f.a);let deep=0;touch=0;
   for(let k=0;k<8;k++){
    const [px,py]=q.p[k],rx=px*c-py*e,ry=px*e+py*c,gap=f.y+ry;
    if(gap>.012)continue;
    touch++;deep=max(deep,-gap);
    const vn=f.vy+f.w*rx;if(vn>=0)continue;
    const j=-(vn<-1.2?1.16:1)*vn/(1+rx*rx/q.k2);f.vy+=j;f.w+=rx*j/q.k2;
    const vt=l-f.w*ry,t=clamp(-vt/(1+ry*ry/q.k2),-slick*j,slick*j);if(!f.help)l+=t;f.w-=ry*t/q.k2;
    if(k>1&&vn<-1.6)hurt(s,q,f,-vn,px);
   }
   f.y+=deep*.6;
   if(touch){f.w*=1-1.1*h;u-=Math.sign(u)*min(abs(u),slick*4.2*h);}
  }
  s.spin=(s.spin||0)*max(0,1-1.6*dt);
  s.vx=ax*u+x*l;s.vz=az*u+z*l;
  const a=s.x+ax*u*dt+x*moved,b=s.z+az*u*dt+z*moved,yaw=s.yaw+s.spin*dt;
  if(fits(a,b,yaw,s)&&land(a,b)){s.x=a;s.z=b;s.yaw=yaw;}
  else{s.vx*=-.15;s.vz*=-.15;s.spin=0;}
  s.speed=hypot(s.vx,s.vz);s.placed=false;s.roll=s.pitch=s.rollV=s.pitchV=0;
  if(f.t>9)f.w*=1-min(1,2*dt);
  const calm=touch>0&&abs(f.w)<.22&&abs(f.vy)<.3&&!f.help;
  f.still=calm?f.still+dt:0;
  if(f.still<.22)return;
  if(cos(f.a)>.93){s.flip=null;s.rollV=clamp(f.w*2,-1,1);s.speed=0;return;}
  if(!f.rest){
   f.rest=true;s.vx=s.vz=s.spin=s.speed=0;
   if(s===car&&driving)say(cos(f.a)<-.5?'Auf dem Dach · Lenken richtet den Wagen auf':'Auf der Seite · Lenken richtet den Wagen auf',2.6);
  }
 }
 // Staged for the story: over `turns` full rolls onto its leading side, along
 // (x,z) for `dist` metres in T seconds. Same picture every time.
 const lowest=(q,a)=>{let y=1e9;for(const [px,py] of q.p)y=min(y,px*sin(a)+py*cos(a));return y;};
 // The roll angle at which its flank lies flat; d 1: on its left (+x), -1: on its right.
 function flat(q,d){const [,y2]=q.p[2],[x4,y4]=q.p[4];return -d*(Math.PI/2+Math.atan((x4-q.p[2][0])/(y4-y2)));}
 function tumble(s,{x,z,dist,T,turns=1,spin=0}){
  const q=shape(s),[a,b]=side(s),d=Math.sign(x*a+z*b)||1;
  s.flip={a:s.roll||0,w:0,y:q.h,vy:0,t:0,still:0,rest:false,dents:0,hurt:false,help:0,stage:{x:s.x,z:s.z,dx:x,dz:z,dist,T,yaw:s.yaw,a0:s.roll||0,to:flat(q,d)-d*TAU*turns,hits:0,spin:spin*T}};
 }
 function staged(s,dt){
  const f=s.flip,g=f.stage,q=shape(s);f.t+=dt;
  const k=min(1,f.t/g.T),e=1-(1-k)**2.1,r=1-(1-k)**2.1*(1+2.1*k*(1-k)**2),a=g.a0+(g.to-g.a0)*r,rock=sin(k*21)*.09*smooth(.55,.8,k)*(1-k)*2;
  s.x=g.x+g.dx*g.dist*e;s.z=g.z+g.dz*g.dist*e;s.yaw=g.yaw+g.spin*(1-(1-k)**4)/4+.16*(1-cos(k*2.4))*.5;const u=g.dist*2.1*(1-k)**1.1/g.T;s.vx=g.dx*u;s.vz=g.dz*u;s.speed=u;
  f.a=a+rock;f.y=-lowest(q,f.a)+abs(sin(2*a))*.42*(1-k)*smooth(0,.1,k);s.placed=false;s.roll=s.pitch=0;
  const n=floor(abs(a)/(Math.PI/2)+.12);if(n>g.hits){g.hits=n;hurt(s,q,f,7*(1-k)+2,-Math.sign(a));}
  if(k>=1){f.stage=null;f.rest=true;s.vx=s.vz=s.speed=s.spin=0;}
 }
 function lay(s,d=1){const q=shape(s),a=flat(q,d);s.flip={a,w:0,y:-lowest(q,a),vy:0,t:0,still:1,rest:true,dents:5,hurt:true,help:0};s.placed=false;return s.flip;}
 // The way back over the nearer edge, unless one is asked for.
 function right(s,dir=0){
  const f=s.flip;if(!f)return false;
  f.help=dir||(sin(f.a)>0?-1:1);f.rest=false;f.still=0;f.t=0;f.vy=max(f.vy,1.4);s.placed=false;
  if(dist(s,focus())<30)sound.play('hit',0,.4);
  return true;
 }
 function drive(dt){
  const steer=clamp(key('KeyA','ArrowLeft')-key('KeyD','ArrowRight')-sticks.move.x-pad.move.x,-1,1);
  const pedal=max(key('KeyW','ArrowUp'),key('gas'),pad.r2,key('KeyS','ArrowDown'),key('brake'),pad.l2);
  if(car.flip.rest&&(abs(steer)>.4||pedal>.4))right(car,cos(car.flip.a)<-.5&&abs(steer)>.4?Math.sign(steer):0);
  step(car,dt);
 }
 // What shows when the wheels point at the sky: frame, axles, engine, gearbox,
 // drive shaft, tank and exhaust. Built for a vehicle when it first goes over.
 let steel=null;
 function under(s){
  const m=garage.get(s.id);if(!m||m.userData.under)return;m.userData.under=true;
  if(!steel){steel=new T.MeshStandardMaterial({vertexColors:true,roughness:.8,metalness:.25});if(typeof Room!=='undefined')Room.wrap(steel,'metal',{size:.7,depth:1.4});}
  const S=spec(s),L=S.hl,w=S.hw,W=handling(s).wheels,back=W[0][0],front=W[W.length-1][0],P=[],N=[],C=[],col=new T.Color(),M=new T.Matrix4(),R=new T.Matrix3(),p=new T.Vector3();
  const add=(g,x,y,z,a,b,c,hex,rx=0,rz=0)=>{
   g=g.index?g.toNonIndexed():g;M.compose(new T.Vector3(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(rx,0,rz)),new T.Vector3(a,b,c));R.getNormalMatrix(M);col.setHex(hex);
   for(let i=0;i<g.attributes.position.count;i++){p.fromBufferAttribute(g.attributes.position,i).applyMatrix4(M);P.push(p.x,p.y,p.z);p.fromBufferAttribute(g.attributes.normal,i).applyMatrix3(R).normalize();N.push(p.x,p.y,p.z);const k=.8+.4*Math.abs(Math.sin(i*1.7+x*9));C.push(col.r*k,col.g*k,col.b*k);}
  };
  const box=new T.BoxGeometry(),rod=new T.CylinderGeometry(1,1,1,9),y=(S.ride||.4)*.72,rust=0x6b4a38,iron=0x4b4f53,pale=0x7d8285;
  for(const k of [-1,1])add(box,k*w*.46,y,0,.13,.14,L*1.72,0x3a3d40);
  for(let i=-3;i<=3;i++)add(box,0,y+.02,i*L*.27,w*.95,.09,.1,0x3a3d40);
  add(box,w*.02,y+.01,0,w*1.7,.03,L*1.6,0x26282a); // floor pan
  for(const z of [back,front]){add(rod,0,y-.05,z,.055,w*1.6,.055,iron,0,Math.PI/2);add(new T.SphereGeometry(1,10,8),z===back?0:w*.18,y-.05,z,.17,.15,.19,pale);
   for(const k of [-1,1]){add(box,k*w*.62,y-.02,z,.08,.05,1.05,rust);add(rod,k*w*.56,y+.02,z+.18,.035,.42,.035,0xa8862e,.5);}}
  add(rod,0,y-.03,(back+front)/2,.045,abs(front-back)-.3,.045,pale,Math.PI/2);
  add(box,0,y-.04,front*.92,w*.55,.2,.62,0x5b5f62);add(box,0,y-.05,front*.42,w*.34,.17,.7,pale);
  add(box,-w*.34,y-.04,back*.55,w*.5,.2,.85,0x33373a);
  add(rod,w*.3,y-.06,0,.035,L*1.5,.035,rust,Math.PI/2);add(rod,w*.3,y-.07,back*.4,.1,.75,.075,rust,Math.PI/2);
  const g=new T.BufferGeometry();for(const [k,a] of [['position',P],['normal',N],['color',C]])g.setAttribute(k,new T.Float32BufferAttribute(a,3));
  const mesh=new T.Mesh(g,steel);mesh.castShadow=false;mesh.receiveShadow=true;m.add(mesh);
 }
 function pose(s,m){
  const f=s.flip;if(!f)return;under(s);
  const load=garage.get(s.id)?.userData.fwPaint?.fwLoad;if(load)load.value=0; // the snow on it is gone
  const h=shape(s).h,[x,z]=side(s),e=h*sin(f.a);
  m.position.x+=x*e;m.position.z+=z*e;m.position.y+=f.y-h*cos(f.a);m.rotation.z+=f.a;
 }
 function down(s){return !!s?.flip?.rest;}
 return F;
})();
