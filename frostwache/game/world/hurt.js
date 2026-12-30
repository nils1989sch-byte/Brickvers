'use strict';
// Where a hit lands and what it does to the body: the head snaps back, a
// shoulder spins him round, a belly shot folds him, a leg gives way under him.
// Damped springs carry the blow, so a burst shakes him and nothing looks twice
// the same. The game's own walk goes on underneath.
// Hurt.zone(e,u,w,off)          'head' | 'chest' | 'belly' | 'armA/B' | 'legA/B'
//                               for a shot along (u,w), off metres beside his middle
// Hurt.hit(e,zone,u,w,force)    a survivor reels       Hurt.y(zone) height above the feet
// Hurt.fell(e,zone,u,w,force)   the same blow on the ragdoll of a dead one
// Hurt.pose(e)                  every posed frame, after his own animation
const Hurt=(()=>{
 const H=1/120,HEIGHT={head:1.62,chest:1.32,belly:1.02,armA:1.36,armB:1.36,legA:.5,legB:.5},side=z=>z.endsWith('A')?-1:1;
 const F=['tx','ty','tz','hx','hy','hz','a','b'],LIMIT=[.95,.95,.7,.95,.8,.7,1.5,1.5];
 function zone(e,u,w,off=0,low=0){
  if(e.crawl||e.down||e.over||e.leap||e.sleep)return 'chest';
  if(abs(off)>.17){
   // The hit is beside his middle, on (w,-u): which shoulder is that?
   const x=-off*(w*cos(e.yaw)+u*sin(e.yaw));return x<0?'armA':'armB';
  }
  const r=random()+low*.25;return r<.2?'head':r<.48?'chest':r<.72?'belly':random()<.5?'legA':'legB';
 }
 function hit(e,z,u,w,force=1){
  if(e.crawl||e.down||e.over||e.leap||e.sleep||e.hp<=0)return;
  const h=e.hurt??={tx:0,ty:0,tz:0,hx:0,hy:0,hz:0,a:0,b:0,v:[0,0,0,0,0,0,0,0],knee:0,kv:0,leg:1,at:clock},V=h.v,j=()=>.75+.5*random();
  if(clock-h.at>.3)h.at=clock;
  // The blow in his own frame: f pushes him forwards, r to his +x side.
  const c=cos(e.yaw),s=sin(e.yaw),f=(u*s+w*c)*force,r=(u*c-w*s)*force,heavy=Horde.TYPES[e.kind]?.heavy?.45:1,k=heavy*j();
  if(z==='head'){V[3]+=13*f*k;V[5]-=11*r*k;V[4]+=(random()-.5)*9*k*force;V[0]+=4.5*f*k;V[2]-=3*r*k;V[6]-=3*k;V[7]-=3*k;e.stagger=max(e.stagger,.34*heavy);}
  else if(z.startsWith('arm')){const q=side(z);V[1]-=q*11*f*k;V[0]+=2.4*f*k;V[2]-=4*r*k;V[4]+=q*6*f*k;V[q<0?6:7]+=12*f*k;e.stagger=max(e.stagger,.28*heavy);}
  else if(z==='belly'){V[0]+=8.5*force*k;V[3]+=4*force*k;V[2]-=2.5*r*k;V[6]-=5*k*force;V[7]-=5*k*force;h.kv+=2.2*k;h.leg=0;e.stagger=max(e.stagger,.32*heavy);}
  else if(z.startsWith('leg')){
   h.leg=side(z);h.kv+=7.5*k*min(1.3,force);V[0]+=4*k;V[2]-=h.leg*4.5*k;V[6]+=4*k;V[7]+=4*k;e.stagger=max(e.stagger,.55*heavy);e.lame=played+range(2.5,4.5);
   // At a run there is no catching oneself.
   if(heavy===1&&e.speed>2.4&&e.walk>.001&&random()<.6)InfectedActs.fall(e);
  }else{V[0]+=8*f*k;V[2]-=6.5*r*k;V[3]-=4*f*k;V[1]+=(random()-.5)*6*k*force;V[6]-=4*f*k;V[7]-=4*f*k;}
 }
 function pose(e){
  const h=e.hurt;if(!h)return;
  const r=e.m.userData.rig;let dt=min(.1,max(0,clock-h.at));h.at=clock;
  if(!r||e.hp<=0||e.crawl||e.down||e.over){e.hurt=null;return;}
  let live=0;
  for(;dt>1e-4;dt-=H){const q=min(dt,H);
   F.forEach((n,i)=>{const stiff=i<3?120:i<6?190:90;h.v[i]+=(-stiff*h[n]-(i<6?11:9)*h.v[i])*q;h[n]=clamp(h[n]+h.v[i]*q,-LIMIT[i],LIMIT[i]);});
   h.kv+=(-62*h.knee-11.5*h.kv)*q;h.knee=clamp(h.knee+h.kv*q,0,1);
  }
  F.forEach((n,i)=>{live+=abs(h[n])+abs(h.v[i])*.1;});
  r.torso.rotation.x+=h.tx;r.torso.rotation.y+=h.ty;r.torso.rotation.z+=h.tz;
  r.head.rotation.x+=h.hx;r.head.rotation.y+=h.hy;r.head.rotation.z+=h.hz;
  for(const a of r.arms){const n=a.s<0?h.a:h.b;a.sleeve.rotation.x+=n;if(a.fore)a.fore.rotation.x-=.5*abs(n);a.sleeve.rotation.z+=a.s*.3*abs(n);}
  // A knee gives way: the hips sink, both legs fold, the hit one further back.
  const lame=e.lame>played&&e.walk>.0005?.14*max(0,sin(e.phase)):0,knee=max(h.knee,lame);
  if(knee>.004){
   const D=.4*knee;r.hip.position.y-=D;r.torso.rotation.x+=.35*knee;
   for(const l of r.legs){
    const a=-l.shin.position.y,b=.44,d=a+b-.01-D,A=Math.acos(clamp((a*a+d*d-b*b)/(2*a*d),-1,1)),K=Math.PI-Math.acos(clamp((a*a+b*b-d*d)/(2*a*b),-1,1)),back=l.s===h.leg?.75*knee:0;
    l.thigh.rotation.x+=back-A;l.shin.rotation.x+=K+back*.25;
   }
  }
  if(live+h.knee<.01&&!(e.lame>played))e.hurt=null;
 }
 // Particles of physics.js: 0 pelvis 1 chest 2 head 5/6 knee 7/8 foot 9/10 shoulder 11/12 hand
 function fell(e,z,u,w,force=1){
  const b=e.rag;if(!b)return;
  const kick=(i,k,y=0)=>{b.o[i*3]-=u*k*force*H;b.o[i*3+1]-=y*force*H;b.o[i*3+2]-=w*k*force*H;},q=side(z)<0?0:1;
  if(z==='head'){kick(2,8.5,1.4);kick(1,3,.4);kick(7,-1.8);kick(8,-1.8);}
  else if(z.startsWith('arm')){kick(9+q,8,.8);kick(11+q,7,1.5);kick(10-q,-3.5);kick(2,2);}
  else if(z.startsWith('leg')){kick(5+q,5.5);kick(7+q,7,.6);kick(1,-2.2);kick(2,-3);}
  else if(z==='belly'){kick(0,5,.3);kick(1,-1.5);kick(2,-3,-.5);kick(11,-2);kick(12,-2);}
  else{kick(1,5,.8);kick(9,3);kick(10,3);kick(2,-1);}
 }
 return {zone,hit,fell,pose,y:z=>HEIGHT[z]};
})();

// A drift over every body the snow takes: it swells while the body sinks away
// beneath it, then the wind smooths it out. One instanced mesh, posed per frame.
const Mounds=(()=>{
 const MAX=48,M=new THREE.Matrix4(),Q=new THREE.Quaternion(),UP=new THREE.Vector3(0,1,0),P=new THREE.Vector3(),Z=new THREE.Vector3();
 let mesh=null;
 function build(){
  // A soft dome of radius 1 whose edge runs out flat, a little lumpy.
  const pos=[0,1,0],col=[1,1,1],idx=[],R=9,A=26;
  for(let r=1;r<=R;r++)for(let a=0;a<A;a++){
   const q=r/R,t=a/A*TAU,edge=1+.09*sin(2*t+1)+.06*sin(5*t+2.3),x=cos(t)*q*edge,z=sin(t)*q*edge;
   pos.push(x,Math.pow(1-q*q,1.6)*(1+.2*sin(4.1*x+1.2)*cos(5.3*z))-(r===R?.35:.02*q),z);col.push(1,1,1);
  }
  for(let a=0;a<A;a++)idx.push(0,1+(a+1)%A,1+a);
  for(let r=0;r<R-1;r++)for(let a=0;a<A;a++){const i=1+r*A+a,j=1+r*A+(a+1)%A;idx.push(i,j,i+A,j,j+A,i+A);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.setIndex(idx);g.computeVertexNormals();
  mesh=new THREE.InstancedMesh(g,Props.snowMat,MAX);mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.receiveShadow=true;mesh.frustumCulled=false;mesh.count=0;v.scene.add(mesh);
 }
 function draw(){
  let n=0;
  for(const e of enemies){
   const k=e.bury;if(!(k>0)||n>=MAX||e.inside)continue;
   if(!mesh)build();
   const b=e.rag?.p,up=smooth(0,.55,k),flat=1-smooth(.62,1,k);
   if(b){e.moundAt=[(b[0]+b[3]+b[21]*.5+b[24]*.5)/3,(b[2]+b[5]+b[23]*.5+b[26]*.5)/3,Math.atan2(b[6]-b[0],b[8]-b[2])];}
   const [x,z,yaw]=e.moundAt||[e.x,e.z,e.yaw],y=v.snow?.surfaceAt?max(ground(x,z),v.snow.surfaceAt(x,z)):ground(x,z);
   M.compose(P.set(x,y-.02,z),Q.setFromAxisAngle(UP,yaw),Z.set(.66+.12*(1-flat),max(.001,(.05+.33*up)*flat),1.2+.14*(1-flat)));
   mesh.setMatrixAt(n++,M);
  }
  if(mesh){mesh.count=n;mesh.visible=n>0;if(n)mesh.instanceMatrix.needsUpdate=true;}
 }
 return {draw};
})();
