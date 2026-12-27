// Ragdolls for zombies. Verlet particle skeleton with distance constraints,
// simple joint limits, ground friction, wall checks against county.valid and
// the pickup as a moving box. The zombie mesh from Actors.person() follows the
// particles: each limb group is oriented from its bone direction.
// Ragdoll.start(enemy,impulse) impulse={x,y,z,low} in m/s, takes over enemy.m
// Ragdoll.step(dt)             every simulation tick
// Ragdoll.sync()               every rendered frame, poses the meshes
// Ragdoll.car(x,z,yaw,vx,vz,dims) collider of the driven vehicle for this tick
var Ragdoll=(()=>{
 const H=1/120,ITER=7,GRAVITY=11.2,MAX_ACTIVE=8,SLEEP_TIME=.55;
 // 0 pelvis 1 chest 2 head 3/4 hip 5/6 knee 7/8 foot 9/10 shoulder 11/12 hand
 const N=13;
 const INV=new Float32Array([1/15,1/14,1/5,1/7,1/7,1/5,1/5,1/3,1/3,1/5,1/5,1/2.5,1/2.5]);
 const RADIUS=new Float32Array([.13,.15,.12,.1,.1,.075,.075,.065,.065,.09,.09,.06,.06]);
 // Rigid torso: every pair among pelvis, chest, hips and shoulders.
 const core=[0,1,3,4,9,10],links=[];
 for(let i=0;i<core.length;i++)for(let j=i+1;j<core.length;j++)links.push(core[i],core[j]);
 links.push(1,2,9,2,10,2,  3,5,5,7,4,6,6,8,  9,11,10,12);
 // Minimum distances as cheap joint limits [a,b,fraction of rest length].
 const limits=[2,0,.92, 7,3,.5,8,4,.5, 5,1,.62,6,1,.62, 5,6,.16, 7,8,.12, 11,0,.25,12,0,.25, 2,5,.55,2,6,.55];
 // Limb groups: [rig key, side, primary a->b, secondary c->d]
 const BONES=[['hip',0,0,1,3,4],['head',0,1,2,9,10],['arm',0,9,11,9,10],['arm',1,10,12,9,10],
  ['thigh',0,3,5,3,4],['thigh',1,4,6,3,4],['shin',0,5,7,3,4],['shin',1,6,8,3,4]];
 const bodies=[];
 const box={on:false,x:0,z:0,ax:0,az:1,vx:0,vz:0,hl:2.62,hw:1.02,h:1.28};
 const va=new THREE.Vector3(),vb=new THREE.Vector3(),vc=new THREE.Vector3(),
  basis=new THREE.Matrix4(),qa=new THREE.Quaternion(),qb=new THREE.Quaternion(),
  qHip=new THREE.Quaternion(),qTorso=new THREE.Quaternion(),qThigh=[new THREE.Quaternion(),new THREE.Quaternion()],
  qRoot=new THREE.Quaternion();
 // Orthonormal frame with y along a->b and x along c->d.
 function frame(p,a,b,c,d,out,keep){
  let yx=p[b*3]-p[a*3],yy=p[b*3+1]-p[a*3+1],yz=p[b*3+2]-p[a*3+2];
  let l=Math.hypot(yx,yy,yz)||1;yx/=l;yy/=l;yz/=l;
  let xx=p[d*3]-p[c*3],xy=p[d*3+1]-p[c*3+1],xz=p[d*3+2]-p[c*3+2];
  const k=xx*yx+xy*yy+xz*yz;xx-=k*yx;xy-=k*yy;xz-=k*yz;
  l=Math.hypot(xx,xy,xz);
  if(l<1e-4){xx=keep.x;xy=keep.y;xz=keep.z;l=1;}
  xx/=l;xy/=l;xz/=l;keep.set(xx,xy,xz);
  va.set(xx,xy,xz);vb.set(yx,yy,yz);vc.crossVectors(va,vb);
  out.setFromRotationMatrix(basis.makeBasis(va,vb,vc));
  return out;
 }
 function sample(rig){
  const pts=[[rig.hip,0,0,0],[rig.torso,0,.485,0],[rig.head,0,.17,.03]];
  for(const s of [0,1])pts.push([rig.legs[s].thigh,0,0,0]);
  for(const s of [0,1])pts.push([rig.legs[s].shin,0,0,0]);
  for(const s of [0,1])pts.push([rig.legs[s].shin,0,-.4,.03]);
  for(const s of [0,1])pts.push([rig.arms[s].sleeve,0,0,0]);
  for(const s of [0,1])pts.push([rig.arms[s].sleeve,.063*rig.arms[s].s,-.513,.249]);
  return pts;
 }
 function groupFor(rig,[key,side]){
  return key==='hip'?rig.hip:key==='head'?rig.head:key==='arm'?rig.arms[side].sleeve:
   key==='thigh'?rig.legs[side].thigh:rig.legs[side].shin;
 }
 function start(e,impulse={x:0,y:0,z:0}){
  const m=e.m,rig=m?.userData?.rig;
  if(!rig)return false;
  if(e.rag){wake(e.rag);push(e.rag,impulse);return true;}
  const y=typeof county!=='undefined'&&county?county.walkY(e.x,e.z):m.position.y;
  if(abs(m.position.x-e.x)>.3||abs(m.position.z-e.z)>.3)m.position.set(e.x,y,e.z);
  m.rotation.set(0,e.yaw??m.rotation.y,0);
  m.updateMatrixWorld(true);
  const p=new Float32Array(N*3),o=new Float32Array(N*3);
  sample(rig).forEach(([g,x,yy,z],i)=>{g.localToWorld(va.set(x,yy,z));p[i*3]=va.x;p[i*3+1]=va.y;p[i*3+2]=va.z;});
  const rest=new Float32Array(links.length/2);
  for(let i=0;i<links.length;i+=2)rest[i/2]=span(p,links[i],links[i+1]);
  const floor=new Float32Array(limits.length/3);
  for(let i=0;i<limits.length;i+=3)floor[i/3]=span(p,limits[i],limits[i+1])*limits[i+2];
  // Rotation from each bone frame to its mesh group, kept for the whole fall.
  const offset=[],keep=[];
  m.getWorldQuaternion(qRoot);
  const body={e,m,rig,p,o,rest,floor,offset,keep,root:qRoot.clone(),sleep:0,asleep:false,dirty:true,acc:0,age:0,splat:0,imprint:false};
  for(const bone of BONES){
   const k=new THREE.Vector3(1,0,0);keep.push(k);
   frame(p,bone[2],bone[3],bone[4],bone[5],qa,k);
   groupFor(rig,bone).getWorldQuaternion(qb);
   offset.push(qa.clone().invert().multiply(qb));
  }
  o.set(p);push(body,impulse);
  // Leave a fixed budget of simulated bodies; the oldest freezes where it lies.
  const awake=bodies.filter(b=>!b.asleep);
  if(awake.length>=MAX_ACTIVE)awake.sort((a,b)=>b.age-a.age)[0].asleep=true;
  bodies.push(body);e.rag=body;
  return true;
 }
 function span(p,a,b){return Math.hypot(p[a*3]-p[b*3],p[a*3+1]-p[b*3+1],p[a*3+2]-p[b*3+2])}
 // Impulse lands low (bumper) or high (bullet). Spin comes from the spread.
 function push(b,{x=0,y=0,z=0,low=false}){
  const scale=low?[1.05,.78,.62,1.15,1.15,1.28,1.28,1.36,1.36,.8,.8,.75,.75]:[.72,1.12,1.3,.6,.6,.38,.38,.22,.22,1.08,1.08,1,1];
  const lift=low?[1,1.1,1.25,.9,.9,.8,.8,.75,.75,1.1,1.1,1.2,1.2]:[.6,1,1.15,.5,.5,.3,.3,.15,.15,1,1,1,1];
  for(let i=0;i<N;i++){
   const j=i*3,r=.9+.2*((i*7919)%13)/13;
   b.o[j]-=x*scale[i]*r*H;b.o[j+1]-=y*lift[i]*H;b.o[j+2]-=z*scale[i]*r*H;
  }
 }
 function wake(b){b.asleep=false;b.sleep=0;}
 function simulate(b){
  const p=b.p,o=b.o;
  const ground=typeof county!=='undefined'&&county?county.walkY(p[0],p[2]):0;
  let motion=0,impact=0;
  for(let i=0;i<N;i++){
   const j=i*3;
   const vx=(p[j]-o[j])*.998,vy=(p[j+1]-o[j+1])*.998,vz=(p[j+2]-o[j+2])*.998;
   o[j]=p[j];o[j+1]=p[j+1];o[j+2]=p[j+2];
   p[j]+=vx;p[j+1]+=vy-GRAVITY*H*H;p[j+2]+=vz;
  }
  for(let it=0;it<ITER;it++){
   for(let k=0,n=links.length;k<n;k+=2){
    const a=links[k]*3,c=links[k+1]*3;
    const dx=p[c]-p[a],dy=p[c+1]-p[a+1],dz=p[c+2]-p[a+2];
    const l=Math.hypot(dx,dy,dz)||1e-6,wa=INV[links[k]],wc=INV[links[k+1]];
    const f=(l-b.rest[k/2])/(l*(wa+wc));
    p[a]+=dx*f*wa;p[a+1]+=dy*f*wa;p[a+2]+=dz*f*wa;
    p[c]-=dx*f*wc;p[c+1]-=dy*f*wc;p[c+2]-=dz*f*wc;
   }
   for(let k=0,n=limits.length;k<n;k+=3){
    const a=limits[k]*3,c=limits[k+1]*3;
    const dx=p[c]-p[a],dy=p[c+1]-p[a+1],dz=p[c+2]-p[a+2];
    const l=Math.hypot(dx,dy,dz)||1e-6,min=b.floor[k/3];
    if(l>=min)continue;
    const wa=INV[limits[k]],wc=INV[limits[k+1]],f=(l-min)/(l*(wa+wc));
    p[a]+=dx*f*wa;p[a+1]+=dy*f*wa;p[a+2]+=dz*f*wa;
    p[c]-=dx*f*wc;p[c+1]-=dy*f*wc;p[c+2]-=dz*f*wc;
   }
   knees(p);
   for(let i=0;i<N;i++){
    const j=i*3,floor=ground+RADIUS[i];
    if(p[j+1]<floor){
     const fall=o[j+1]-p[j+1];
     if(it===0&&(i<2)&&fall>impact)impact=fall;
     p[j+1]=floor;
     // Snow friction: bleed horizontal speed and kill most of the bounce.
     o[j]+=(p[j]-o[j])*.085;o[j+2]+=(p[j+2]-o[j+2])*.085;
     if(o[j+1]<p[j+1]-.0001)o[j+1]=p[j+1]+(p[j+1]-o[j+1])*.18;
    }
    if(box.on)vehicle(p,o,j,ground);
   }
  }
  // Walls: a particle that entered a solid falls back to its last position.
  if(typeof county!=='undefined'&&county)for(let i=0;i<N;i++){
   const j=i*3;
   if(!county.valid(p[j],p[j+2],.05)){p[j]=o[j]+(o[j]-p[j])*.2;p[j+2]=o[j+2]+(o[j+2]-p[j+2])*.2;if(!county.valid(p[j],p[j+2],.05)){p[j]=o[j];p[j+2]=o[j+2];}}
  }
  for(let j=0;j<N*3;j++){
   if(!Number.isFinite(p[j]))p[j]=o[j];
   const d=p[j]-o[j];motion=Math.max(motion,d*d);
  }
  b.dirty=true;
  if(impact/H>3.6&&b.splat<=0){
   const power=clamp((impact/H-3)/7);
   b.splat=.35;
   if(typeof Gore!=='undefined')Gore.splat(p[0],p[2],(p[0]-o[0])/H,(p[2]-o[2])/H,power);
   if(typeof v!=='undefined'&&v?.spray)v.spray(p[3],p[5],(p[3]-o[3])/H*.3,(p[5]-o[5])/H*.3,3+floor(power*8));
  }
  return Math.sqrt(motion)/H;
 }
 // Knees bend forward only: push a hyper-extended knee in front of the hip-foot line.
 function knees(p){
  const rx=p[12]-p[9],rz=p[14]-p[11],ry=p[13]-p[10];
  const ux=p[3]-p[0],uy=p[4]-p[1],uz=p[5]-p[2];
  let fx=ry*uz-rz*uy,fy=rz*ux-rx*uz,fz=rx*uy-ry*ux;
  const l=Math.hypot(fx,fy,fz)||1;fx/=l;fy/=l;fz/=l;
  for(const [h,k,f] of KNEES){
   const mx=(p[h*3]+p[f*3])*.5,my=(p[h*3+1]+p[f*3+1])*.5,mz=(p[h*3+2]+p[f*3+2])*.5;
   const d=(p[k*3]-mx)*fx+(p[k*3+1]-my)*fy+(p[k*3+2]-mz)*fz;
   if(d<.015){const c=.015-d;p[k*3]+=fx*c;p[k*3+1]+=fy*c;p[k*3+2]+=fz*c;}
  }
 }
 const KNEES=[[3,5,7],[4,6,8]];
 // Push particles out of the pickup and carry them with its velocity.
 function vehicle(p,o,j,ground){
  const dx=p[j]-box.x,dz=p[j+2]-box.z,top=ground+box.h;
  const lx=dx*box.ax+dz*box.az,ly=dx*box.az-dz*box.ax;
  if(abs(lx)>box.hl||abs(ly)>box.hw||p[j+1]>top)return;
  const front=box.hl-abs(lx),side=box.hw-abs(ly),up=top-p[j+1];
  if(up<front&&up<side){
   p[j+1]=top;
   o[j]+=(p[j]-o[j]-box.vx*H)*.3;o[j+2]+=(p[j+2]-o[j+2]-box.vz*H)*.3;
   return;
  }
  let nx,nz;
  if(front<side){const s=Math.sign(lx)||1;nx=box.ax*s;nz=box.az*s;p[j]+=nx*front;p[j+2]+=nz*front;}
  else{const s=Math.sign(ly)||1;nx=box.az*s;nz=-box.ax*s;p[j]+=nx*side;p[j+2]+=nz*side;}
  // Give the particle at least the pickup's normal velocity.
  const vn=((p[j]-o[j])*nx+(p[j+2]-o[j+2])*nz)/H,bn=box.vx*nx+box.vz*nz;
  if(vn<bn){const c=(bn-vn)*H;o[j]-=nx*c;o[j+2]-=nz*c;}
 }
 function step(dt){
  for(let i=bodies.length-1;i>=0;i--){
   const b=bodies[i];
   if(!b.m.parent||b.e.dead>=9.5){bodies.splice(i,1);if(b.e.rag===b)b.e.rag=null;continue;}
   b.age+=dt;b.splat-=dt;
   if(b.asleep){
    // A pickup rolling over a resting body wakes it again.
    if(box.on&&hypot(box.vx,box.vz)>1.5&&abs((b.p[0]-box.x)*box.ax+(b.p[2]-box.z)*box.az)<box.hl+.4&&abs((b.p[0]-box.x)*box.az-(b.p[2]-box.z)*box.ax)<box.hw+.4)wake(b);
    else continue;
   }
   b.acc=Math.min(b.acc+dt,H*4);
   while(b.acc>=H){
    b.acc-=H;
    const speed=simulate(b);
    b.sleep=speed<.09?b.sleep+H:0;
    if(b.sleep>SLEEP_TIME){b.asleep=true;imprint(b);break;}
   }
  }
 }
 function imprint(b){
  if(b.imprint||typeof v==='undefined'||!v?.snow?.stamp)return;
  b.imprint=true;
  const p=b.p,yaw=Math.atan2(p[3]-p[0],p[5]-p[2]);
  for(const i of [0,1,2])v.snow.stamp(p[i*3],p[i*3+2],yaw);
 }
 // Orient every limb group from its particles.
 function pose(b){
  const {p,rig,m,offset,keep}=b;
  m.position.set(p[0],p[1],p[2]);
  m.quaternion.copy(b.root);
  rig.hip.position.set(0,0,0);
  const worldBone=(i,out)=>frame(p,BONES[i][2],BONES[i][3],BONES[i][4],BONES[i][5],out,keep[i]).multiply(offset[i]);
  worldBone(0,qHip);
  rig.hip.quaternion.copy(qa.copy(b.root).invert().multiply(qHip));
  qTorso.copy(qHip).multiply(rig.torso.quaternion);
  worldBone(1,qb);rig.head.quaternion.copy(qa.copy(qTorso).invert().multiply(qb));
  qTorso.multiply(rig.upper.quaternion);
  for(const s of [0,1]){
   worldBone(2+s,qb);rig.arms[s].sleeve.quaternion.copy(qa.copy(qTorso).invert().multiply(qb));
  }
  for(const s of [0,1]){
   worldBone(4+s,qThigh[s]);rig.legs[s].thigh.quaternion.copy(qa.copy(qHip).invert().multiply(qThigh[s]));
   worldBone(6+s,qb);rig.legs[s].shin.quaternion.copy(qa.copy(qThigh[s]).invert().multiply(qb));
  }
  b.dirty=false;
 }
 function sync(){for(const b of bodies)if(b.dirty)pose(b);}
 return {
  bodies,links,N,
  start,step,sync,
  active(e){return e?!!e.rag:bodies.some(b=>!b.asleep)},
  car(x,z,yaw,vx=0,vz=0,dims=null){
   // dims {hl,hw,h}: collider of the driven vehicle class (defaults: pickup).
   box.hl=dims?.hl??2.62;box.hw=dims?.hw??1.02;box.h=dims?.h??1.28;
   box.on=true;box.x=x;box.z=z;box.ax=Math.sin(yaw);box.az=Math.cos(yaw);box.vx=vx;box.vz=vz;
  },
  clear(){for(const b of bodies)if(b.e.rag===b)b.e.rag=null;bodies.length=0;}
 };
})();

// Pooled crash fragments: dark splinters of trim and glass, and clumps of
// roof snow. One instanced mesh, fixed pool, no allocations per frame.
// Shards.burst(x,y,z,vx,vz,count,snow) spawn (snow: true for roof snow,
// 'glass' for lamp and window glass), Shards.step(dt) simulate,
// Shards.sync() upload matrices.
var Shards=(()=>{
 const MAX=180,LIFE=7;
 const s=new Float32Array(MAX*10); // x y z vx vy vz spin age size kind
 let mesh=null,next=0,live=0,dirty=false;
 const m4=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler(),pos=new THREE.Vector3(),scl=new THREE.Vector3();
 const dark=new THREE.Color(0x1b1d21),white=new THREE.Color(0xe8f1f8),paint=new THREE.Color(0x7a2419),glass=new THREE.Color(0xc8e2f0);
 function ensure(){
  if(mesh||typeof v==='undefined'||!v?.scene)return !!mesh;
  mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({roughness:.8}),MAX);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.castShadow=true;mesh.frustumCulled=false;mesh.count=MAX;
  m4.makeScale(0,0,0);
  for(let i=0;i<MAX;i++){mesh.setMatrixAt(i,m4);mesh.setColorAt(i,dark);s[i*10+7]=LIFE;}
  v.scene.add(mesh);
  return true;
 }
 function burst(x,y,z,vx,vz,count,snow=false){
  if(!ensure())return;
  if(snow==='glass'){
   // Pale, flat, quick chips that spray low and glint on the snow.
   for(let n=0;n<count;n++){
    const i=next,j=i*10;next=(next+1)%MAX;
    const a=Math.random()*Math.PI*2,r=.6+Math.random()*2.2;
    s[j]=x+(Math.random()-.5)*.3;s[j+1]=y;s[j+2]=z+(Math.random()-.5)*.3;
    s[j+3]=vx*.4+Math.sin(a)*r;s[j+4]=.8+Math.random()*2.2;s[j+5]=vz*.4+Math.cos(a)*r;
    s[j+6]=(Math.random()-.5)*22;s[j+7]=0;s[j+8]=.025+Math.random()*.045;s[j+9]=3;
    mesh.setColorAt(i,glass);
   }
   mesh.instanceColor.needsUpdate=true;live=LIFE;dirty=true;return;
  }
  for(let n=0;n<count;n++){
   const i=next,j=i*10;next=(next+1)%MAX;
   const a=Math.random()*Math.PI*2,r=Math.random()*(snow?1.2:2.6);
   s[j]=x+(Math.random()-.5)*.6;s[j+1]=y;s[j+2]=z+(Math.random()-.5)*.6;
   s[j+3]=vx*(snow?.35:.5)+Math.sin(a)*r;s[j+4]=(snow?.6:1.4)+Math.random()*(snow?1.6:3.2);s[j+5]=vz*(snow?.35:.5)+Math.cos(a)*r;
   s[j+6]=(Math.random()-.5)*16;s[j+7]=0;s[j+8]=snow?.09+Math.random()*.13:.03+Math.random()*.07;s[j+9]=snow?1:Math.random()<.3?2:0;
   mesh.setColorAt(i,snow?white:s[j+9]===2?paint:dark);
  }
  mesh.instanceColor.needsUpdate=true;live=LIFE;dirty=true;
 }
 function step(dt){
  if(!mesh||live<=0)return;
  live-=dt;
  for(let i=0;i<MAX;i++){
   const j=i*10;if(s[j+7]>=LIFE)continue;
   s[j+7]+=dt;
   const floor=(typeof ground==='function'?ground(s[j],s[j+2]):0)+s[j+8]*.4;
   if(s[j+1]>floor||s[j+4]>0){
    s[j+4]-=9.81*dt;s[j]+=s[j+3]*dt;s[j+1]+=s[j+4]*dt;s[j+2]+=s[j+5]*dt;
    if(s[j+1]<floor){s[j+1]=floor;s[j+4]=s[j+9]===1?0:-s[j+4]*.25;s[j+3]*=.5;s[j+5]*=.5;s[j+6]*=.4;}
   }
  }
  dirty=true;
 }
 function sync(){
  if(!mesh||!dirty)return;
  for(let i=0;i<MAX;i++){
   const j=i*10,age=s[j+7];
   if(age>=LIFE){m4.makeScale(0,0,0);mesh.setMatrixAt(i,m4);continue;}
   const k=s[j+8]*(age>LIFE-1.2?(LIFE-age)/1.2:1),spin=s[j+6]*Math.min(age,.9);
   q.setFromEuler(e.set(spin,spin*.7,spin*.3));
   m4.compose(pos.set(s[j],s[j+1],s[j+2]),q,scl.set(k*(s[j+9]===1?1.2:1.6),k*(s[j+9]===1?.7:.35),k));
   mesh.setMatrixAt(i,m4);
  }
  mesh.instanceMatrix.needsUpdate=true;dirty=live>0;
 }
 function clear(){if(!mesh)return;for(let i=0;i<MAX;i++)s[i*10+7]=LIFE;live=0;dirty=true;sync();}
 return {burst,step,sync,clear};
})();

// Small pooled effects for Materials/Lights (materials.js): flames, embers and
// sparks (additive, HDR) and exhaust or fire smoke (alpha blended). Three
// draws at most, nothing allocated per frame, hidden while empty.
// Fx.emit(kind,x,y,z,vx,vy,vz) kind 'flame'|'ember'|'smoke'|'soot';
// Fx.fire(x,y,z,dt) a burning engine bay; Fx.sparks(x,y,z,nx,nz,speed);
// Fx.update(dt,vista) simulate, upload and request the spark light.
var Fx=(()=>{
 const T=THREE;
 const sys={};let ready=false,flashLeft=0,flashAt=[0,0,0],flashPow=0;
 function points(max,additive){
  const g=new T.BufferGeometry();
  const pos=new Float32Array(max*3),tint=new Float32Array(max*4),size=new Float32Array(max);
  g.setAttribute('position',new T.BufferAttribute(pos,3).setUsage(T.DynamicDrawUsage));
  g.setAttribute('tint',new T.BufferAttribute(tint,4).setUsage(T.DynamicDrawUsage));
  g.setAttribute('size',new T.BufferAttribute(size,1).setUsage(T.DynamicDrawUsage));
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,toneMapped:false,
   blending:additive?T.AdditiveBlending:T.NormalBlending,uniforms:{scale:{value:30}},
   vertexShader:`attribute vec4 tint;attribute float size;uniform float scale;varying vec4 vTint;
    void main(){vTint=tint;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=max(1.,size*scale);}`,
   fragmentShader:`varying vec4 vTint;
    void main(){vec2 c=gl_PointCoord*2.-1.;float r=dot(c,c);if(r>1.)discard;float a=1.-r;a*=a;
     ${additive?'gl_FragColor=vec4(vTint.rgb*a*vTint.a,1.);':'gl_FragColor=vec4(vTint.rgb,a*vTint.a);'}}`});
  const mesh=new T.Points(g,m);mesh.frustumCulled=false;mesh.renderOrder=3;mesh.visible=false;
  // x y z vx vy vz age life size kind
  return {mesh,max,s:new Float32Array(max*10).fill(0).map((v,i)=>i%10===6?9:v),next:0,live:0,pos,tint,size};
 }
 function ensure(){
  if(ready)return true;
  if(typeof v==='undefined'||!v?.scene)return false;
  sys.glow=points(260,true);sys.smoke=points(220,false);
  const g=new T.BufferGeometry(),MAXS=90;
  g.setAttribute('position',new T.BufferAttribute(new Float32Array(MAXS*6),3).setUsage(T.DynamicDrawUsage));
  g.setAttribute('color',new T.BufferAttribute(new Float32Array(MAXS*6),3).setUsage(T.DynamicDrawUsage));
  const lines=new T.LineSegments(g,new T.LineBasicMaterial({vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false}));
  lines.frustumCulled=false;lines.visible=false;lines.renderOrder=3;
  sys.spark={mesh:lines,max:MAXS,s:new Float32Array(MAXS*10).fill(0).map((x,i)=>i%10===6?9:x),next:0,live:0};
  for(const k in sys)v.scene.add(sys[k].mesh);
  ready=true;return true;
 }
 const R=(a,b)=>a+(b-a)*Math.random();
 const KIND={flame:0,ember:1,smoke:2,soot:3,spark:4};
 function emit(kind,x,y,z,vx=0,vy=0,vz=0,size=0){
  if(!ensure())return;
  const k=KIND[kind],p=k===4?sys.spark:k>=2?sys.smoke:sys.glow,j=p.next*10;
  p.next=(p.next+1)%p.max;
  const s=p.s;s[j]=x;s[j+1]=y;s[j+2]=z;s[j+3]=vx;s[j+4]=vy;s[j+5]=vz;s[j+6]=0;
  s[j+7]=k===0?R(.35,.6):k===1?R(1,2.2):k===2?R(1.3,2.1):k===3?R(2.2,3.4):R(.25,.6);
  s[j+8]=k===0?R(.5,.85):k===1?R(.04,.07):k===2?R(.22,.36):k===3?R(.4,.7):1;
  if(size>0)s[j+8]=size;
  s[j+9]=k;p.live=Math.max(p.live,s[j+7]);
 }
 function fire(x,y,z,dt){
  if(!ensure())return;
  const n=Math.floor(dt*50+Math.random());
  for(let i=0;i<n;i++)emit('flame',x+R(-.35,.35),y+R(-.05,.1),z+R(-.35,.35),R(-.15,.15),R(.9,1.6),R(-.15,.15));
  if(Math.random()<dt*9)emit('ember',x+R(-.3,.3),y+.2,z+R(-.3,.3),R(-.4,.4)+.4,R(1.5,2.8),R(-.4,.4));
  if(Math.random()<dt*7)emit('soot',x+R(-.2,.2),y+.5,z+R(-.2,.2),.35,R(.8,1.2),.06);
 }
 function sparks(x,y,z,nx,nz,speed){
  if(!ensure())return;
  const n=Math.min(40,8+Math.floor(speed*2.2));
  for(let i=0;i<n;i++){
   const a=R(-1.3,1.3),c=Math.cos(a),s=Math.sin(a),sp=R(2,4.5+speed*.35);
   emit('spark',x,y+R(-.2,.25),z,(nx*c-nz*s)*sp,R(.8,3.2),(nz*c+nx*s)*sp);
   if(i%2===0)emit('ember',x,y,z,(nx*c-nz*s)*sp*.8,R(1,3),(nz*c+nx*s)*sp*.8,R(.08,.14));
  }
  flashLeft=.16;flashAt=[x,y+.4,z];flashPow=Math.min(14,4+speed*.7);
 }
 const glowCol=(k,t)=>k===0?[3.4-1.6*t,1.5-1.1*t,.35-.28*t]:[3,1.05,.25];
 function update(dt,vista){
  if(!ready)return;
  const D=typeof Daycycle!=='undefined'?Daycycle:null,day=D?D.daylight:0;
  const wind=typeof Materials!=='undefined'?Materials.uniforms.fwWind.value:{x:.985,y:.6,z:.17};
  const cam=vista&&vista.camera,rd=vista&&vista.renderer;
  const scale=cam&&rd?rd.getContext().drawingBufferHeight/((cam.top-cam.bottom)/(cam.zoom||1)):30;
  for(const key of ['glow','smoke']){
   const p=sys[key];
   if(p.live<=0){p.mesh.visible=false;continue;}
   p.live-=dt;p.mesh.visible=true;p.mesh.material.uniforms.scale.value=scale;
   const s=p.s;
   for(let i=0;i<p.max;i++){
    const j=i*10,age=s[j+6];
    if(age>=s[j+7]){p.size[i]=0;p.tint[i*4+3]=0;continue;}
    s[j+6]=age+dt;const k=s[j+9],t=age/s[j+7];
    // Smoke and flames lean downwind; embers wander.
    const push=k===1?.35:k>=2?.55*wind.y:.25;
    s[j+3]+=(wind.x*push-s[j+3]*.6)*dt;s[j+5]+=(wind.z*push-s[j+5]*.6)*dt;
    s[j+4]+=(k===1?-.4:k>=2?.15:.6)*dt;
    if(k===1){s[j+3]+=Math.sin(age*9+i)*1.5*dt;s[j+5]+=Math.cos(age*7+i)*1.5*dt;}
    s[j]+=s[j+3]*dt;s[j+1]+=s[j+4]*dt;s[j+2]+=s[j+5]*dt;
    p.pos[i*3]=s[j];p.pos[i*3+1]=s[j+1];p.pos[i*3+2]=s[j+2];
    let r,g,b,a,sz;
    if(k===0){[r,g,b]=glowCol(0,t);a=Math.sin(Math.PI*Math.min(1,t*1.4+.1));sz=s[j+8]*(1-.55*t);}
    else if(k===1){[r,g,b]=glowCol(1,t);a=(1-t)*(.6+.4*Math.sin(age*25+i));sz=s[j+8];}
    else{
     // Lit by the sky by day, a cold grey at night; soot is darker.
     const base=k===3?.14:.62,lit=.05+base*(.08+.92*day);
     r=lit*.95;g=lit;b=lit*1.08;a=(k===3?.55:.42)*Math.sin(Math.PI*Math.min(1,t*1.2+.05))*(1-t*.3);sz=s[j+8]*(1+t*2.2);
    }
    p.tint[i*4]=r;p.tint[i*4+1]=g;p.tint[i*4+2]=b;p.tint[i*4+3]=Math.max(0,a);p.size[i]=sz;
   }
   const g=p.mesh.geometry;
   g.attributes.position.needsUpdate=g.attributes.tint.needsUpdate=g.attributes.size.needsUpdate=true;
  }
  const p=sys.spark;
  if(p.live>0){
   p.live-=dt;p.mesh.visible=true;
   const s=p.s,pos=p.mesh.geometry.attributes.position.array,col=p.mesh.geometry.attributes.color.array;
   for(let i=0;i<p.max;i++){
    const j=i*10,age=s[j+6],o=i*6;
    if(age>=s[j+7]){pos.fill(0,o,o+6);col.fill(0,o,o+6);continue;}
    s[j+6]=age+dt;s[j+4]-=9.81*dt;
    const floor=typeof ground==='function'?ground(s[j],s[j+2]):-99;
    s[j]+=s[j+3]*dt;s[j+1]+=s[j+4]*dt;s[j+2]+=s[j+5]*dt;
    if(s[j+1]<floor){s[j+1]=floor;s[j+4]*=-.3;s[j+3]*=.5;s[j+5]*=.5;}
    const t=age/s[j+7],h=(1-t)*6;
    // A short streak along the velocity: hot head, cooler tail.
    pos[o]=s[j];pos[o+1]=s[j+1];pos[o+2]=s[j+2];
    pos[o+3]=s[j]-s[j+3]*.06;pos[o+4]=s[j+1]-s[j+4]*.06;pos[o+5]=s[j+2]-s[j+5]*.06;
    col[o]=h*1.2;col[o+1]=h*.85;col[o+2]=h*.45;col[o+3]=h*.6;col[o+4]=h*.2;col[o+5]=0;
   }
   p.mesh.geometry.attributes.position.needsUpdate=p.mesh.geometry.attributes.color.needsUpdate=true;
  }else p.mesh.visible=false;
  if(flashLeft>0&&typeof Lights!=='undefined'){
   flashLeft-=dt;Lights.request(flashAt[0],flashAt[1],flashAt[2],0xffc27a,flashPow*Math.max(0,flashLeft/.16),7,4);
  }
 }
 function clear(){if(!ready)return;for(const k in sys){const p=sys[k];for(let i=0;i<p.max;i++)p.s[i*10+6]=9;p.live=0;p.mesh.visible=false;}}
 return {emit,fire,sparks,update,clear};
})();

// Rigid tumbling of knocked-over street furniture (county.js loose props):
// one box of mass 1 with its inertia, gravity and impulse contacts at the
// eight corners against a floor function, Coulomb friction, sleep at rest.
// Tumble.start(obj,box,vel,spin) where box={min,max} local bounds of obj
// (origin at the base), vel/spin {x,y,z}; Tumble.step(body,dt,floor) moves
// obj and returns false once it lies still.
var Tumble=(()=>{
 const T=THREE,r=new T.Vector3(),vp=new T.Vector3(),tmp=new T.Vector3(),tt=new T.Vector3(),jw=new T.Vector3(),dq=new T.Quaternion(),inv=new T.Quaternion();
 const corners=[];for(let i=0;i<8;i++)corners.push([i&1,i>>1&1,i>>2&1]);
 function start(obj,box,vel,spin){
  const min=box.min,max=box.max,c=new T.Vector3().addVectors(min,max).multiplyScalar(.5);
  const sx=max.x-min.x,sy=max.y-min.y,sz=max.z-min.z;
  // Solid box inertia, padded so thin plates do not spin unrealistically fast.
  const I=new T.Vector3((sy*sy+sz*sz)/12+.02,(sx*sx+sz*sz)/12+.02,(sx*sx+sy*sy)/12+.02);
  const q=obj.quaternion.clone(),p=c.clone().applyQuaternion(q).add(obj.position);
  const pts=corners.map(([a,b,d])=>new T.Vector3(a?max.x:min.x,b?max.y:min.y,d?max.z:min.z).sub(c));
  return {obj,c,q,p,v:new T.Vector3(vel.x,vel.y,vel.z),w:new T.Vector3(spin.x,spin.y,spin.z),I,pts,still:0,age:0};
 }
 // World-space inverse inertia applied to a vector.
 function applyInv(b,vec){
  inv.copy(b.q).invert();vec.applyQuaternion(inv);
  vec.set(vec.x/b.I.x,vec.y/b.I.y,vec.z/b.I.z);
  return vec.applyQuaternion(b.q);
 }
 function sub(b,dt,floor){
  b.v.y-=9.81*dt;
  b.p.addScaledVector(b.v,dt);
  dq.set(b.w.x*dt*.5,b.w.y*dt*.5,b.w.z*dt*.5,0).multiply(b.q);
  b.q.set(b.q.x+dq.x,b.q.y+dq.y,b.q.z+dq.z,b.q.w+dq.w).normalize();
  let lift=0,touch=0;
  for(const k of b.pts){
   r.copy(k).applyQuaternion(b.q);
   const x=b.p.x+r.x,y=b.p.y+r.y,z=b.p.z+r.z,g=floor(x,z),pen=g-y;
   if(pen<=0)continue;
   touch++;lift=Math.max(lift,pen);
   vp.crossVectors(b.w,r).add(b.v);
   if(vp.y>=0)continue;
   // Normal impulse with a little bounce; K = 1/m + n·((I⁻¹(r×n))×r).
   jw.set(-r.z,0,r.x); // r × (0,1,0)
   tmp.copy(jw);applyInv(b,tmp);
   const K=1+tt.crossVectors(tmp,r).y,e=vp.y<-2?.22:0;
   const j=-(1+e)*vp.y/K;
   b.v.y+=j;b.w.addScaledVector(tmp,j);
   // Friction against the sliding contact, snow is grabby.
   const tx=vp.x,tz=vp.z,tl=Math.hypot(tx,tz);
   if(tl>1e-4){
    const jt=Math.min(.55*j,tl/(K+.5)),ux=-tx/tl*jt,uz=-tz/tl*jt;
    b.v.x+=ux;b.v.z+=uz;
    jw.set(0,0,0).crossVectors(r,tmp.set(ux,0,uz));applyInv(b,jw);b.w.add(jw);
   }
  }
  if(lift)b.p.y+=lift*.8;
  if(touch){b.w.multiplyScalar(Math.exp(-1.6*dt));b.v.x*=Math.exp(-.8*dt);b.v.z*=Math.exp(-.8*dt);}
  return touch;
 }
 function step(b,dt,floor){
  b.age+=dt;
  const n=dt>1/50?3:2,h=dt/n;let touch=0;
  for(let i=0;i<n;i++)touch+=sub(b,h,floor);
  b.obj.quaternion.copy(b.q);
  b.obj.position.copy(b.c).applyQuaternion(b.q).negate().add(b.p);
  const calm=touch&&b.v.lengthSq()<.04&&b.w.lengthSq()<.09;
  b.still=calm?b.still+dt:0;
  if(b.still>.5||b.age>12||b.p.y<-40){b.v.set(0,0,0);b.w.set(0,0,0);return false;}
  return true;
 }
 return {start,step};
})();
