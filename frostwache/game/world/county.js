'use strict';
const boxGeo=new T.BoxGeometry(),mats=new Map();
function piece(root,x,y,z,w,h,d,color,lit=false){
 const key=lit?'lit'+color:color;
 if(!mats.has(key))mats.set(key,lit?new T.MeshBasicMaterial({color}):new T.MeshLambertMaterial({color}));
 const m=new T.Mesh(boxGeo,mats.get(key));m.scale.set(w,h,d);m.position.set(x,y,z);
 m.castShadow=!lit;m.receiveShadow=true;root.add(m);return m;
}
function makeBridge(){
 const b=new T.Group();
 piece(b,0,-.31,0,45,.58,10,0x596275);piece(b,0,-.025,0,45,.05,9.95,0xb7c4d2);
 for(let side of [-1,1]){
  for(let i=-21;i<=21;i+=3)piece(b,i,.48,side*4.74,.22,1.12,.28,0x48515b);
  for(let y of [.36,.93])piece(b,0,y,side*4.74,42,.14,.15,0x47505c);
  piece(b,0,1.04,side*4.74,42,.12,.19,0xe5edff);
  for(let j of [-7,7])piece(b,j,-2.14,side*3.86,1.05,4,1.4,0x555261);
 }
 return b;
}
function roadSign(name,second){
 const g=new T.Group(),c=document.createElement('canvas');c.width=512;c.height=192;
 const ctx=c.getContext('2d');ctx.fillStyle='#135c46';ctx.fillRect(0,0,512,192);
 ctx.strokeStyle='#e2edeb';ctx.lineWidth=7;ctx.strokeRect(8,8,496,176);ctx.fillStyle='#fff';
 ctx.font='bold 54px Arial';ctx.textAlign='center';ctx.fillText(name,256,77);ctx.fillText(second,256,151);
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
 const face=new T.Mesh(new T.PlaneGeometry(3,1.12),new T.MeshBasicMaterial({map:tex}));face.position.set(0,2.1,.051);g.add(face);
 piece(g,0,2.1,0,3,1.12,.1,0x687678);piece(g,0,2.69,0,3.04,.1,.17,0xe6ecff);
 for(let x of [-1,1])piece(g,x,1,0,.1,2.3,.1,0x474542);
 return g;
}
// Grass shares one instanced draw. Displace tips in world coordinates first,
// then rotate the result back so neighbouring clumps bend in the same gust.
function grassMaterial(base,{elapsed,focusPos,autoPos,packMap,packOrigin}){
 const material=base.clone();
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{elapsed,focusPos,autoPos,packMap,packOrigin});
  shader.vertexShader=`
   uniform float elapsed;
   uniform vec2 focusPos,packOrigin;
   uniform sampler2D packMap;
   uniform vec4 autoPos;
  `+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   if(position.y>0.){
    vec2 p=(instanceMatrix*vec4(position,1.)).xz;
    float gust=.39+.56*sin(dot(p,vec2(.63,.35))-elapsed*1.72)
                 +.26*sin(dot(p,vec2(.84,-2.61))-elapsed*3.47);
    vec2 push=p-focusPos;
    vec2 truck=p-autoPos.xy;
    truck-=autoPos.zw*clamp(dot(truck,autoPos.zw),-1.82,1.82);
    float dp=length(push),dt=length(truck);
    float foot=1.-smoothstep(.21,.98,dp);
    float wheel=1.-smoothstep(.88,1.63,dt);
    vec2 uvMark=(p-packOrigin+.03125)/48.;
    float laidDown=texture2D(packMap,uvMark).b*(1.-smoothstep(.405,.495,max(abs(uvMark.x-.5),abs(uvMark.y-.5))));
    float pressure=max(max(foot*.67,wheel),laidDown);
    vec2 force=push*(foot*.58/max(.15,dp))+truck*(wheel*.45/max(.31,dt));
    force+=vec2(.177,.112)*gust*(1.-pressure);
    mat2 basis=mat2(instanceMatrix[0].xz,instanceMatrix[2].xz);
    float h=min(1.,position.y);
    transformed.xz+=(force*basis)*(h*h/sqrt(dot(basis[0],basis[0])));
    transformed.y*=1.-pressure*.84-.034*gust*gust*h;
   }
  `);
 };
 return material;
}
class County{
 constructor(scene,low){
  this.scene=scene;this.low=low;this.blocks=new Map();this.meshes=[];this.items=[];this.homes=[];this.lamps=[];this.batch=[];
  this.houses=[];this.openHouse=null;this.last={x:9999,z:9999};this.worldSeed=473;seed=this.worldSeed;
  const proto=[Flora.tree(0),Flora.tree(1),Flora.tree(2),Flora.tree(3),Flora.grass(),Flora.bush(),Flora.rock()];
  for(let i=0;i<proto.length;i++){
   const p=proto[i],g=new T.InstancedMesh(p.geometry,p.material,i===4?(low?2400:3800):230);
   g.count=0;g.castShadow=i<4||i===6;g.receiveShadow=true;g.frustumCulled=false;g.instanceMatrix.setUsage(T.DynamicDrawUsage);
   scene.add(g);this.batch.push(g);
  }
  for(const z of roadsZ){
   const x=river(z);this.put(makeBridge(),x,z,0,2.72).userData.bridge=true;
   for(let s of [-1,1])this.solid(x,z+s*4.76,21,.14);
   this.sign('ELK RIVER','Cape Haven →',x-27,-5.7+z,-.95);
  }
  for(let s of [-1,1])for(let row=0;row<2;row++)for(let j=-4;j<=4;j++){
   const x=j*17+2*(row?1:0),z=(13+row*34+(s>0?6:0))*s,angle=s<0?0:Math.PI;
   this.home(x,z,angle,Math.abs((j+row*2+(s>0?2:0)+4)%4));
   this.put(Buildings.mailbox(),x-3.6,z-s*6.86,angle);this.solid(x-3.6,z-s*7.05,.17,.3);
   this.put(Buildings.fence(5),x+4.4,z-s*6.32);
   this.solid(x+4.4,z-s*6.32,2.5,.1);
   this.plant(pick([0,2,3]),x+6.6,z-s*4.8,range(.72,1.2));
   this.plant(1,x-6.63,z+2,range(.74,1.14));
   if(!row&&j%2===0){
    this.put(Buildings.streetLamp(),x-7.5+(s>0?2:0),s*6.4,angle);
    this.lamps.push(new T.Vector3(x-7.5+(s>0?2:0),1.22,s*4.697));this.solid(x-7.5+(s>0?2:0),s*6.4,.23,.23);
   }
   for(let i=0;i<7;i++)this.plant(pick([4,4,5]),x+range(1.7,6),z-s*range(4.4,6.2),range(.5,.91));
   this.item(x+range(-1.1,1.1),z-s*6.8);
  }
  for(let i=-21;i<=18;i++){
   if(abs(i)<4)continue;
   const side=i%2?1:-1,x=i*24;
   if(roadDist(x,8)<3||abs(x-river(0))<26)continue;
   this.put(Buildings.streetLamp(),x,side*6.4,side<0?0:Math.PI);
   this.lamps.push(new T.Vector3(x,1.22,side*4.697));this.solid(x,side*6.4,.23,.23);
  }
  for(let z of [-280,0,280]){
   this.sign('Cape Haven →','← Oak Farms',87,z-6.9,-.35);
   this.sign('PINEBROOK','Main Street ↑',-90,z+6.4,Math.PI*.69);
   this.sign('Ocean Beach →','← Pinebrook',474,z-6.7,-.31);
   for(let x of [-410,-298,-138,114,275,432,500])this.item(x,z+6);
  }
  for(let [x,z] of farms){
   this.put(Buildings.barn(),x,z);this.lamps.push(new T.Vector3(x,.79,z+8.64));this.solid(x,z,6.2,7.76);this.homes.push([x,z,12,15,true]);
   this.put(Buildings.silo(),x+10,z-3);this.solid(x+10,z-3,2,2);
   this.home(x-17,z+1,0,1);
   for(let i=0;i<4;i++){this.item(x-5+i*4,z+10+range(0,3),i);this.plant(1,x-25,z-9+i*6,.96);}
   for(let side of [-1,1])for(let f=0;f<3;f++){
    this.put(Buildings.fence(6),x+side*(10+f*6),z+17);this.solid(x+side*(10+f*6),z+17,3,.12);
   }
  }
  // Tree belts alternate with extensive clearings of dormant grass.
  for(let i=0;i<17500;i++){
   const x=range(-620,550),z=range(-620,620),r=roadDist(x,z);
   if(r<6.4||bank(x,z)<.85||seaDist(x,z)<23||(abs(x)<88&&abs(z)<60)||this.nearFarm(x,z,27))continue;
   const dense=sin(x*.029+z*.019)+sin(z*.054)*cos(.023*x)+sin(x*.081-z*.022)*.44;
   if(dense<.37&&abs(z)<437&&abs(x)<480&&random()>.034)continue;
   if(x>446&&x<497||abs(z)>477||dense>.4||random()<.58)this.plant(pick([0,0,1,1,2,3]),x,z,range(.66,1.48));
  }
  for(let j=0;j<1250;j++){
   const z=range(-590,590),s=pick([-1,1]),x=river(z)+s*(widthRiver(z)+range(.6,9));
   if(roadDist(x,z)>6.6)this.plant(pick([3,5,6,6]),x,z,range(.5,1.66));
  }
  for(let i=0;i<350;i++){
   const z=range(-591,591),x=east(z)-range(-1,30);
   if(roadDist(x,z)>6)this.plant(pick([6,5,6]),x,z,range(.55,1.6));
  }
  for(let i=0;i<70;i++){
   const x=pick(roadsX)+pick([-7,7]),z=range(-510,510);
   if(land(x,z))this.item(x,z);
  }
  // Append interior stashes after all legacy IDs so old saves remain valid.
  for(const [index,h] of this.houses.entries()){
   for(const [i,[u,v]] of h.loot.entries()){
    const x=h.x+h.sign*u,z=h.z+h.sign*v;
    this.item(x,z,((index*3+i*5+1)%4));
    const item=this.items[this.items.length-1];item.home=h;item.y=h.floor;
   }
  }
  this.grass=this.batch[4];
 }
 nearFarm(x,z,r){return farms.some(([a,b])=>abs(x-a)<r&&abs(b-z)<r)}
 sign(name,second,x,z,yaw){
  this.put(roadSign(name,second),x,z,yaw);
  // Follow the rotated face without blocking the road beside the sign.
  for(let i=-4;i<=4;i++)this.solid(x+i*.33*cos(yaw),z-i*.33*sin(yaw),.17,.17);
 }
 home(x,z,yaw,style){
  const outside=this.put(Buildings.house(style),x,z,yaw);
  const sign=cos(yaw),interior=Interiors.make(style,sign<0);
  const inside=interior.mesh;
  inside.position.copy(outside.position);inside.rotation.y=yaw;inside.visible=false;this.scene.add(inside);
  const h={x,z,sign,style,outside,inside,loot:interior.loot,floor:ground(x,z)+.55,
   lamps:interior.lamps.map(([u,y,v])=>new T.Vector3(x+sign*u,ground(x,z)+y,z+sign*v))};
  this.houses.push(h);
  for(const [u,v,w,d] of interior.blocks)this.solid(x+sign*u,z+sign*v,w,d);
  this.homes.push([x,z,10,8,false]);this.lamps.push(new T.Vector3(x,.66,z+sign*5.8));
 }
 roomAt(x,z){
  return this.houses.find(h=>abs(h.x-x)<5.05&&abs(h.z-z)<4.12);
 }
 porchAt(x,z){
  return this.houses.find(h=>{
   const d=(z-h.z)*h.sign;
   return d>3.9&&d<=6&&abs(h.x-x)<(d>5.2?.98:[1.99,4.6165,1.254,3.356][h.style]);
  });
 }
 doorAt(x,z){
  return this.houses.find(h=>abs(x-h.x)<1.76&&(z-h.z)*h.sign>2.42&&(z-h.z)*h.sign<7.56);
 }
 walkY(x,z){
  const room=this.roomAt(x,z);if(room)return room.floor;
  const porch=this.porchAt(x,z);
  if(porch)return mix(porch.floor,ground(x,z),smooth(5.2,5.98,abs(z-porch.z)));
  return ground(x,z);
 }
 reveal(x,z,driving){
  const old=this.openHouse;
  let next=null;
  if(!driving){
   next=this.roomAt(x,z);
   const p=this.porchAt(x,z);
   if(p&&abs(p.x-x)<1.95&&abs(p.z-z)<(old===p?5.83:5.35))next=p;
  }
  if(old&&old!==next){old.inside.visible=false;old.outside.visible=true;}
  this.openHouse=next;
  if(next){next.inside.visible=true;next.outside.visible=false;}
 }
 clearPath(a,b){
  const n=Math.ceil(hypot(a.x-b.x,a.z-b.z)/.15);
  for(let i=1;i<n;i++)if(!this.valid(mix(a.x,b.x,i/n),mix(a.z,b.z,i/n),.035))return false;
  return true;
 }
 put(mesh,x,z,yaw=0,y=ground(x,z)){
  mesh.position.set(x,y,z);mesh.rotation.y=yaw;mesh.visible=false;
  this.scene.add(mesh);this.meshes.push(mesh);return mesh;
 }
 item(x,z,kind=floor(random()*4)){
  this.items.push({x,z,kind,id:this.items.length,y:ground(x,z),collected:false});
 }
 bucket(x,z,create){
  let key=(floor(x/20)+100)*250+floor(z/20)+100;
  if(create&&!this.blocks.has(key))this.blocks.set(key,{solid:[],flora:[]});
  return this.blocks.get(key);
 }
 solid(x,z,w,d){
  const block={x,z,w,d};
  for(let i=floor((x-w)/20);i<=floor((x+w)/20);i++)for(let j=floor((z-d)/20);j<=floor((z+d)/20);j++)
   this.bucket(i*20,j*20,true).solid.push(block);
 }
 plant(type,x,z,s){
  this.bucket(x,z,true).flora.push({x,z,y:ground(x,z)-.08,type,s,ang:range(0,TAU)});
  if(type<4)this.solid(x,z,.15*s,.15*s);
  if(type===6&&s>1.3)this.solid(x,z,.37*s,.34*s);
 }
 valid(x,z,r=.32){
  if(!land(x,z)||r>.78&&this.houses.some(h=>abs(h.x-x)<5+r&&abs(h.z-z)<4.25+r))return false;
  for(let i=floor((x-r)/20);i<=floor((x+r)/20);i++)for(let j=floor((z-r)/20);j<=floor((z+r)/20);j++){
   let b=this.bucket(i*20,j*20,false);if(!b)continue;
   for(let o of b.solid)if(abs(x-o.x)<o.w+r&&abs(z-o.z)<o.d+r)return false;
  }
  return true;
 }
 move(a,dx,dz,r=.33){
  if(this.valid(a.x+dx,a.z,r))a.x+=dx;
  if(this.valid(a.x,a.z+dz,r))a.z+=dz;
 }
 stream(x,z,uniforms,force=false){
  const w=this.camera?.right??22,h=this.camera?.top??13;
  if(!force&&hypot(x-this.last.x,z-this.last.z)<2.7&&abs(w-this.last.w)<1.5&&abs(h-this.last.h)<1.5)return;
  if(!this.last.w)this.grass.material=grassMaterial(this.grass.material,uniforms);
  this.last={x,z,w,h};
  const radius=max(this.low?43:64,hypot(w,h*1.732)+18);
  for(let m of this.meshes)m.visible=hypot(m.position.x-x,m.position.z-z)<radius+(m.userData.bridge?20:0);
  const lights=uniforms.lightsPos.value;
  this.lamps.sort((a,b)=>((a.x-x)**2+(a.z-z)**2)-((b.x-x)**2+(b.z-z)**2));
  for(let i=0;i<lights.length;i++)lights[i].copy(this.lamps[i]);
  // The orthographic view lets us cheaply reject instances outside the frame.
  // Allow for camera lag, the next stream step, tree crowns and cast shadows.
  const y=ground(x,z)+.83;
  const inView=(a,b,c,margin)=>{
   const dx=a-x,dz=c-z;
   return abs(dx-dz)*.7071<w+margin&&abs((dx+dz-2*(b-y))*.40825)<h+margin;
  };
  let entries=[],dummy=new T.Object3D();
  const span=Math.ceil((radius+15)/20);
  for(let i=-span;i<=span;i++)for(let j=-span;j<=span;j++){
   let b=this.bucket(x+i*20,z+j*20);if(b)for(let f of b.flora){
    if(inView(f.x,f.y,f.z,f.type<4?7+6.6*f.s:7))entries.push([hypot(x-f.x,z-f.z),f]);
   }
  }
  entries.sort((a,b)=>a[0]-b[0]);for(let m of this.batch)m.count=0;
  let trees=0;
  const add=(type,x,y,z,s,ang)=>{
   const m=this.batch[type];if(m.count===m.instanceMatrix.count)return;
   dummy.position.set(x,y,z);dummy.scale.setScalar(s);dummy.rotation.y=ang;dummy.updateMatrix();m.setMatrixAt(m.count++,dummy.matrix);
  };
  for(let [d,f] of entries){
   if(f.type<4&&++trees>(this.low?67:145))continue;
   add(f.type,f.x,f.y,f.z,f.s,f.ang);
  }
  // Seed grass by cell rather than camera position so it stays rooted when streamed.
  const saved=seed,visibleCells=[];
  const grassRadius=min(radius,hypot(w+6,(h+6)*1.732)+3),cells=Math.ceil(grassRadius/3);
  for(let i=-cells;i<=cells;i++)for(let j=-cells;j<=cells;j++){
   const cx=(floor(x/3)+i)*3,cz=(floor(z/3)+j)*3;
   if(hypot(cx+1.5-x,cz+1.5-z)>grassRadius||seaDist(cx,cz)<8||bank(cx,cz)<-.8)continue;
   const cy=ground(cx+1.5,cz+1.5);
   if(!inView(cx+1.5,cy,cz+1.5,8))continue;
   const dx=cx+1.5-x,dz=cz+1.5-z;
   visibleCells.push([cx,cz,max(abs(dx-dz)*.7071/w,abs(dx+dz-2*(cy-y))*.40825/h)]);
  }
  // Keep the viewport filled before spending the instance budget on its margins.
  visibleCells.sort((a,b)=>a[2]-b[2]);
  for(const [cx,cz] of visibleCells){
   if(this.grass.count===this.grass.instanceMatrix.count)break;
   seed=(Math.imul(cx/3,2371743)^Math.imul(cz/3,4712111))>>>0;
   const field=abs(cz)>58||abs(cx)>96;
   let density=field?(1.5+sin(cx*.26+cz*.17)*.72+sin(cz*.44)*.42):.36;
   for(let k=0;k<density*(this.low?.86:1.55);k++){
    const a=cx+range(0,3),b=cz+range(0,3);
    if(roadDist(a,b)<5.55||seaDist(a,b)<9||bank(a,b)<.06||!this.valid(a,b,.12))continue;
    if(this.roomAt(a,b)||this.porchAt(a,b))continue;
    if(!field&&abs(b)<54&&random()<.62)continue;
    let s=field?range(.53,1.39):range(.29,.64);
    add(random()<.956?4:5,a,ground(a,b)-.08,b,s,range(0,TAU));
   }
  }
  seed=saved;
  for(const m of this.batch)if(m.count){
   m.instanceMatrix.clearUpdateRanges();
   m.instanceMatrix.addUpdateRange(0,m.count*16);
   m.instanceMatrix.needsUpdate=true;
  }
 }
}
