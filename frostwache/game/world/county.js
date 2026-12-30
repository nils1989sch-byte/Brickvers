'use strict';
const boxGeo=new T.BoxGeometry(),mats=new Map();
function piece(root,x,y,z,w,h,d,color,lit=false){
 const key=lit?'lit'+color:color;
 if(!mats.has(key)){
  const m=lit?new T.MeshBasicMaterial({color}):new T.MeshStandardMaterial({color,roughness:.8});
  if(!lit&&typeof Materials!=='undefined')Materials.snowify(m,{detail:'stone',layer:typeof Props!=='undefined'?Props.earthOf(color):0});
  mats.set(key,m);
 }
 const m=new T.Mesh(boxGeo,mats.get(key));m.scale.set(w,h,d);m.position.set(x,y,z);
 m.castShadow=!lit;m.receiveShadow=true;root.add(m);return m;
}
const isTree=type=>type<4||type===7;
function makeBridge(hw=4.9){
 const b=new T.Group(),k=hw-.16;
 piece(b,0,-.31,0,45,.58,hw*2+.2,0x596275);piece(b,0,-.025,0,45,.05,hw*2+.15,0xb7c4d2);
 for(let side of [-1,1]){
  for(let i=-21;i<=21;i+=3)piece(b,i,.48,side*k,.22,1.12,.28,0x48515b);
  for(let y of [.36,.93])piece(b,0,y,side*k,42,.14,.15,0x47505c);
  piece(b,0,1.04,side*k,42,.12,.19,0xe5edff);
  for(let j of [-7,7])piece(b,j,-2.14,side*(k-.88),1.05,4,1.4,0x555261);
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
function grassMaterial(base,{elapsed,focusPos,autoPos,packMap,packSpan}){
 const material=base.clone();
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{elapsed,focusPos,autoPos,packMap,packSpan});
  shader.vertexShader=`
   uniform float elapsed;
   uniform vec2 focusPos;uniform float packSpan;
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
    float laidDown=texture2D(packMap,(p+.03125)/packSpan).b*(1.-smoothstep(packSpan*.5-14.,packSpan*.5-4.4,length(p-focusPos)));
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
// Street furniture a vehicle can knock over (see County.sweep and play.js
// sweep): tier 0 gives way to any vehicle, tiers 1 and 2 only to the plough
// or a heavy vehicle at speed. m is the mass in tonnes, for the momentum the
// vehicle loses.
const LOOSE={cone:{tier:0,m:.004},can:{tier:0,m:.03},sawhorse:{tier:0,m:.02},mailbox:{tier:1,m:.03},stop:{tier:1,m:.05},
 fence:{tier:1,m:.1},sign:{tier:1,m:.12},hydrant:{tier:2,m:.3}};
const SLIM=.4;
const _box=new T.Box3();
const _postAxis=new T.Vector3(),_postUp=new T.Vector3(0,1,0),_postYaw=new T.Quaternion(),_postDark=new T.MeshBasicMaterial({color:0x2a2722});
const HUT={x:-98,z:29}; // the first shelter, see County.cabin
class County{
 constructor(scene,low){
  this.scene=scene;this.low=low;this.blocks=new Map();this.meshes=[];this.items=[];this.homes=[];this.finds=[];this.lamps=[];this.posts=[];this.batch=[];
  this.tops=new Map();this.roofs=[];this.ladders=[];this.up=null;
  this.lot=typeof Autos!=='undefined'&&Autos.on?new Autos.Lot(scene,low):null;
  if(this.lot)this.lot.onAdd=q=>this.top({x:q.x,z:q.z,yaw:q.yaw,hl:Autos.D[q.name].hl,hw:Autos.D[q.name].hw,name:q.name,y:q.y,pitch:q.pitch});
  this.loose=[];this.looseCells=new Map();this.looseParts=new Map();
  this.houses=[];this.halls=[];this.perches=[];this.openHouse=null;this.last={x:9999,z:9999};this.worldSeed=473;seed=this.worldSeed;
  // Batch types: 0-3 trees, 4 grass, 5 bush, 6 rock, 7 spruce, 8 snowy shrub, 9 fallen trunk, 10 branch.
  const proto=[Flora.tree(0),Flora.tree(1),Flora.tree(2),Flora.tree(3),Flora.grass(),Flora.bush(),Flora.rock(),Flora.tree(7),Flora.shrub(),Flora.log(),Flora.branch()];
  for(let i=0;i<proto.length;i++){
   const p=proto[i],cap=i===4?(low?2400:3800):i===8?320:i===9?90:i===10?140:230,g=new T.InstancedMesh(p.geometry,p.material,cap);
   g.count=0;g.castShadow=isTree(i)||i===6||i===8||i===9;
   // Swaying trees cast swaying shadows.
   if(p.material.userData.fwWind&&g.castShadow&&typeof Materials!=='undefined')g.customDepthMaterial=(this.windDepth??=Materials.windDepth());g.receiveShadow=true;g.frustumCulled=false;g.instanceMatrix.setUsage(T.DynamicDrawUsage);
   // Per-instance tint keeps repeated species from reading as copies.
   g.instanceColor=new T.InstancedBufferAttribute(new Float32Array(cap*3).fill(1),3);g.instanceColor.setUsage(T.DynamicDrawUsage);
   scene.add(g);this.batch.push(g);
  }
  for(const {z,hw} of bridges){
   const x=river(z);this.put(makeBridge(hw),x,z,0,2.72).userData.bridge=true;
   for(let s of [-1,1])this.solid(x,z+s*(hw-.14),21,.14);
   this.sign('ELK RIVER','Cape Haven →',x-27,z-hw-.8,-.95);
  }
  for(let s of [-1,1])for(let row=0;row<2;row++)for(let j=-4;j<=4;j++){
   const x=j*17+2*(row?1:0),z=(13+row*34+(s>0?6:0))*s,angle=s<0?0:Math.PI;
   this.home(x,z,angle,Math.abs((j+row*2+(s>0?2:0)+4)%4),this.look(x,z,x===0&&z===-13?0:.72));
   this.loosen('mailbox',this.put(Buildings.mailbox(),x-3.6,z-s*6.86,angle),[this.solid(x-3.6,z-s*7.05,.17,.3)]);
   this.loosen('fence',this.put(Buildings.fence(5),x+4.4,z-s*6.32),[Object.assign(this.solid(x+4.4,z-s*6.32,2.5,.1),{low:1.35})]);
   this.plant(pick([0,2,3]),x+6.6,z-s*4.8,range(.72,1.2));
   this.plant(1,x-6.63,z+2,range(.74,1.14));
   if(!row&&j%2===0){
    this.post(x-7.5+(s>0?2:0),s*6.4,angle);
   }
   for(let i=0;i<7;i++)this.plant(pick([4,4,5]),x+range(1.7,6),z-s*range(4.4,6.2),range(.5,.91));
   this.item(x+range(-1.1,1.1),z-s*6.8);
  }
  for(let i=-21;i<=18;i++){
   if(abs(i)<4)continue;
   const side=i%2?1:-1,x=i*24;
   if(roadDist(x,8)<3||abs(x-river(0))<26)continue;
   this.post(x,side*6.4,side<0?0:Math.PI);
  }
  for(let z of [-280,0,280]){
   this.sign('Cape Haven →','← Oak Farms',87,z-6.9,-.35);
   this.sign('PINEBROOK','Main Street ↑',-90,z+6.4,Math.PI*.69);
   this.sign('Ocean Beach →','← Pinebrook',474,z-6.7,-.31);
   for(let x of [-410,-298,-138,114,275,432,500])this.item(x,z+6);
  }
  for(let [x,z] of farms){
   this.put(Buildings.barn(),x,z);this.solid(x,z,6.2,7.76);this.homes.push([x,z,12,15,true]);
   this.put(Buildings.silo(),x+10,z-3);this.solid(x+10,z-3,2,2);
   this.home(x-17,z+1,0,1,this.look(x,z,.5));
   for(let i=0;i<4;i++){this.item(x-5+i*4,z+10+range(0,3),i);this.plant(1,x-25,z-9+i*6,.96);}
   for(let side of [-1,1])for(let f=0;f<3;f++){
    this.put(Buildings.fence(6),x+side*(10+f*6),z+17);this.solid(x+side*(10+f*6),z+17,3,.12).low=1.35;
   }
  }
  // Tree belts alternate with extensive clearings of dormant grass.
  for(let i=0;i<17500;i++){
   const x=range(-620,550),z=range(-620,620),r=roadDist(x,z);
   if(r<6.4||this.onSite(x,z)||bank(x,z)<.85||seaDist(x,z)<23||(abs(x)<88&&abs(z)<60)||this.nearFarm(x,z,27))continue;
   const dense=sin(x*.029+z*.019)+sin(z*.054)*cos(.023*x)+sin(x*.081-z*.022)*.44;
   if(dense<.37&&abs(z)<437&&abs(x)<480&&random()>.034)continue;
   if(x>446&&x<497||abs(z)>477||dense>.4||random()<.58)this.plant(pick([0,0,1,1,2,3]),x,z,range(.66,1.48));
  }
  for(let j=0;j<2000;j++){
   const z=range(-990,990),s=pick([-1,1]),x=river(z)+s*(widthRiver(z)+range(.6,9));
   if(roadDist(x,z)>6.6)this.plant(pick([3,5,6,6]),x,z,range(.5,1.66));
  }
  for(let i=0;i<580;i++){
   const z=range(-990,990),x=east(z)-range(-1,30);
   if(roadDist(x,z)>6)this.plant(pick([6,5,6]),x,z,range(.55,1.6));
  }
  for(let i=0;i<70;i++){
   const x=pick([-370,-82,82,365,466])+pick([-7,7]),z=range(-510,510);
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
  this.wildwood();
  this.grass=this.batch[4];
  this.landmarks();
  this.scenes();
  this.dress();
  this.jam();
  this.outposts();
  this.mallPiers?.();
  this.cabin();
  this.crated=this.crates(this.boxed||[]);this.boxed=null;
  // From here on vehicles also stop at porches: with the yard fences
  // knockable a nose could otherwise wedge into the gap between the steps.
  // (Not during dress(), so every placement stays where it was.)
  this.porches=true;
 }
 // Where a new game begins: one log hut in a clearing west of Pinebrook, its
 // drive leading down to the road. Built last, so no older ID or place moves.
 cabin(){
  const x=HUT.x,z=HUT.z;
  this.home(x,z,0,0,0,true);
  const h=this.houses[this.houses.length-1];
  for(const [i,[u,v]] of h.loot.entries()){this.item(x+u,z+v,(i*3+1)%4);const d=this.items[this.items.length-1];d.home=h;d.y=h.floor;}
  this.hut={x,z,jeep:[x+9.6,z+6.2,TAU*.25-.12],home:h};
  // Firewood under the eaves, the chopping block, a bin.
  this.solid(x+6.05,z-.4,.5,2.1).low=1.3;this.solid(x-3.4,z+7.6,.32,.32).low=.5;
  for(const [k,a,b,s] of [[0,-9,-3,1.25],[7,-7.5,-7.5,1.1],[0,1,-8.5,1.32],[7,8.5,-6.5,1.18],[1,-9.5,5.5,1.05],[7,-7,10.5,.8],[1,7.4,-9.6,.95],[5,5.9,5.2,.7],[4,-5.8,6.4,.8],[4,4.6,8.4,.7],[8,-6.6,3.2,.8]])
   if(roadDist(x+a,z+b)>7)this.plant(k,x+a,z+b,s,(a*7+b*3)%TAU);
 }
 // Siding palette and holiday decoration for a home, hashed from its lot.
 // The first house keeps its original colours and red door.
 look(x,z,decorated){
  const h=Props.hash(x*.37,z*.53),k=Props.hash(z*.11,x*.29);
  const palette=decorated===0?0:floor(h*Buildings.palettes)%Buildings.palettes;
  const deco=decorated===0?1:k<decorated?1+floor(Props.hash(x,z+7)*3):0;
  return palette+Buildings.palettes*deco;
 }
 // Street furniture, abandoned cars, yard and farm props. Uses a private
 // generator so the shared seed, and with it every supply ID, is unchanged.
 dress(){
  const yard=new Props.Yard(40);yard.boxes=this.boxed||(this.boxed=[]);
  let state=90217;
  const rnd=(a=0,b=1)=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return a+(b-a)*state/4294967296};
  const choose=a=>a[floor(rnd()*a.length)];
  const loot=this.items.filter(d=>!d.home);
  const free=(x,z,r,road=6.9,item=2.1)=>{
   if(!land(x,z)||roadDist(x,z)<road||seaDist(x,z)<7||bank(x,z)<3||x<-1240&&this.onSite(x,z))return false;
   // Keep the spawn clear so the pickup can turn freely at the start.
   if(hypot(x-1.1,z-.48)<20+r)return false;
   for(const h of this.houses){
    const u=(x-h.x)*h.sign,v=(z-h.z)*h.sign;
    // Footprint, and a clear walk from the front door out to the street.
    if(abs(u)<5.4+r&&abs(v)<4.4+r||abs(u)<2.7+r&&v>3&&v<10)return false;
   }
   if(this.porchAt(x,z)||this.halls.some(h=>abs(h.x-x)<h.hw+3&&abs(h.z-z)<h.hd+6)||farms.some(([a,b])=>abs(x-a)<6.8+r&&abs(z-b)<8.6+r||hypot(x-a-10,z-b+3)<2.6+r))return false;
   if(loot.some(d=>abs(d.x-x)<item+r&&abs(d.z-z)<item+r))return false;
   return this.valid(x,z,r+.2);
  };
  // A footprint along a heading: free at both ends and the middle.
  const freeAlong=(x,z,yaw,len,half,road)=>{
   for(const t of [-.5,0,.5])if(!free(x+sin(yaw)*t*(len-half),z+cos(yaw)*t*(len-half),half,road))return false;
   return true;
  };
  const blockAlong=(x,z,yaw,len,half,out=null)=>{
   const ax=abs(sin(yaw)),az=abs(cos(yaw));
   if(ax<.08||az<.08){const b=this.solid(x,z,ax<.08?half:len/2,ax<.08?len/2:half);out?.push(b);return;}
   const n=Math.ceil(len/(1.6*half));
   for(let i=0;i<n;i++){const t=(i/(n-1)-.5)*(len-half);const b=this.solid(x+sin(yaw)*t,z+cos(yaw)*t,half,half);out?.push(b);}
  };
  const at=(x,z,yaw=0,dy=0)=>yard.at(x,ground(x,z)+dy,z,yaw);
  // Snowed-in cars in Pinebrook, at the gas stations and the checkpoints are
  // real, drivable vehicles (play.js parking() adds them to the fleet). They
  // block the ground while the rest is dressed, so every later prop lands
  // exactly where it did before, and are released from the map afterwards:
  // the fleet's own collision takes over. The draw order of rnd() is unchanged.
  const parked=this.parked,held=[];
  const CLASS=['sedan','suv','suv','police','wagon'];
  const gas=[[104,-17.5],[381,295],[-386,-17]],posts=[[-108,0],[150,0],[-82,-120]];
  const drivable=(x,z)=>abs(x)<99&&abs(z)<82||hypot(x+756,z-426)<150||gas.some(([a,b])=>hypot(x-a,z-b)<48)||posts.some(([a,b])=>hypot(x-a,z-b)<16);
  const parkCar=(x,z,yaw,road=6.6,kind=choose([0,0,0,1,1,2,4]),color=choose(Props.carColors))=>{
   const len=kind===2?5.2:4.6;
   if(!freeAlong(x,z,yaw,len,1,road))return false;
   const snowy=rnd()<.22?rnd(1.25,1.7):rnd(.6,1.15),open=rnd()<.15;
   const cls=CLASS[kind],V=Actors.VEHICLES[cls];
   if(drivable(x,z)&&freeAlong(x,z,yaw,2*(V.hl-.86*V.hw)+V.hw,V.hw,max(road,5.6))){ // the body probes of play.js fits()
    parked.push({kind:cls,x,z,yaw,paint:kind===3?0:color,snow:min(1,snowy)});
    blockAlong(x,z,yaw,max(len-.2,2*V.hl+.1),max(.95,V.hw),held);return true;
   }
   this.wreckCar(at,x,z,yaw,-.06,kind,color,snowy,open);
   blockAlong(x,z,yaw,len-.2,.95);return true;
  };
  const prop=(fn,x,z,yaw,r,road,solid=true,...args)=>{
   if(!free(x,z,r,road))return false;
   fn(at(x,z,yaw),...args);if(solid){const b=this.solid(x,z,r,r);if(fn===Props.bale)b.low=1.5;else{const q=fn===Props.picnic?.9:fn===Props.woodpile?1.2:fn===Props.propane?1.2:fn===Props.mound?.8:0;if(q)b.over=q;}}return true;
  };
  // Same footprint and collider as prop(), but built as its own object that
  // a vehicle can knock over. A row of bins shares the one collider.
  const loose=(kind,fn,x,z,yaw,r,road,solid=true,...args)=>{
   if(!free(x,z,r,road))return false;
   const block=solid?this.solid(x,z,r,r):null,blocks=block?[block]:[];
   if(block&&(kind==='sawhorse'||kind==='can'||kind==='hydrant'))block.low=1;
   if(fn===Props.trashCans){
    for(let i=0;i<args[0];i++){
     const lx=i*.72-(args[0]-1)*.36,cx=x+lx*cos(yaw),cz=z-lx*sin(yaw);
     this.loosen(kind,this.bin(cx,cz,yaw+i*2.1,i%2?0x2f4d3a:0x3a3f45),blocks,[{x:cx,z:cz,w:.36,d:.36}]);
    }
    // Rubbish nobody collects any more (no draw from rnd(): the world stays as it was).
    if(this.lot&&Autos.D.bag)for(let i=0;i<1+floor(3*Props.hash(x*.7,z*.3));i++){
     const lx=args[0]*.36+.42+i*.5,lz=(i%2)*.3-.1;this.lot.add('bag',x+lx*cos(yaw)+lz*sin(yaw),z-lx*sin(yaw)+lz*cos(yaw),yaw+i*2.3,{snow:.5,pose:{top:false}});
    }
   }else this.loosen(kind,this.looseProp(kind,fn,x,z,yaw,...args),blocks,[{x,z,w:max(r,.2),d:max(r,.2)}]);
   return true;
  };

  // Yards: driveways with snowed-in cars, bins, backyard clutter, shrubs.
  const smoke=this.wreckSmoke?[this.wreckSmoke]:[];
  smoke.push([HUT.x-5.45,ground(HUT.x,HUT.z)+7.5,HUT.z-.6,.35,.55]);
  smoke.push([-1326,ground(-1326,-52)+1.2,-52,.6,2.4],[-1323,ground(-1323,-47)+1.6,-47,.1,2.4]); // burning tank car (outposts)
  for(const [index,h] of this.houses.entries()){
   const {x,z,sign}=h,W=(u,v)=>[x+sign*u,z+sign*v],face=sign>0?0:Math.PI;
   const farm=index>=36&&index<36+farms.length,side=rnd()<.5?-1:1;
   if(rnd()<(farm?.75:.5)){
    const kind=choose(farm?[1,2,2,4]:[0,0,1,2,4]),turn=face+rnd(-.08,.08);
    for(const sd of [side,-side]){
     const [cx,cz]=W(sd*7.6,1.4);
     if(!parkCar(cx,cz,turn,6,kind))continue;
     // Shovelled heap where the driveway meets the street.
     prop(Props.mound,...W(sd*(7.6+choose([-1.9,1.9])),5.6),rnd(0,1),.1,5.8,false,1.1,.7,1.3);
     break;
    }
   }
   if(rnd()<.75)loose('can',Props.trashCans,...W(-side*6.05,rnd(-1.5,1.5)),face+Math.PI/2*side,.55,6.5,true,choose([1,2,2]));
   if(rnd()<.55)prop(Props.propane,...W(side*rnd(-3,3),-5.4),face,.8,6.5);
   const back=[[Props.shed,1.7,choose([0x7a2f28,0x5e6a58,0xb9b2a0,0x51606e])],[Props.woodpile,1.3,rnd(1.8,3)],[Props.swingSet,1.4],[Props.picnic,1.1],[Props.snowman,.38,rnd()<.6]];
   for(let k=0;k<2;k++){
    const [fn,r,arg]=choose(back);
    for(let tries=0;tries<4;tries++)if(prop(fn,...W(rnd(-5,5),rnd(-7,-11)),face+choose([0,Math.PI/2,Math.PI,-Math.PI/2])+rnd(-.15,.15),r,6.5,true,arg))break;
   }
   if(rnd()<.28)for(let tries=0;tries<4;tries++)if(prop(Props.snowman,...W(rnd(-5,5)*1.1,rnd(5.4,7.2)),face+rnd(-.6,.6),.38,7.2,true,rnd()<.7))break;
   if(h.look>=2*Buildings.palettes&&rnd()<.6)for(let tries=0;tries<4;tries++)if(prop(Props.lightTree,...W(choose([-1,1])*rnd(3.4,5),rnd(5.2,6.6)),0,.5,7,true,rnd(1.3,2.1),h.look>=3*Buildings.palettes))break;
   // Snow-laden foundation shrubs.
   for(let k=0;k<5;k++){
    const [a,b]=W(choose([-1,1])*rnd(5.4,5.9),rnd(-3.4,3.4));
    if(free(a,b,0,6,1)&&!this.porchAt(a,b))this.plant(8,a,b,rnd(.7,1.15),rnd(0,TAU));
   }
   for(let k=0;k<3;k++){
    const [a,b]=W(choose([-1,1])*rnd(2.9,4.6),rnd(4.4,4.8));
    if(!this.porchAt(a,b)&&free(a,b,0,6,1))this.plant(8,a,b,rnd(.6,.9),rnd(0,TAU));
   }
   if(rnd()<(farm?.8:.55))rnd(); // no fire burns in any of these homes
  }

  // Utility poles carry sagging lines along every road; skip junctions and water.
  const line=points=>{
   let prev=null;
   for(const [x,z,yaw] of points){
    const ox=cos(yaw),oz=-sin(yaw);
    const ok=prop(Props.pole,x,z,yaw,.2,7.6,true,8.6);
    const top=[x,ground(x,z)+8.25,z,ox,oz];
    if(ok&&prev&&hypot(prev[0]-x,prev[2]-z)<40){
     const mx=(prev[0]+x)/2,mz=(prev[2]+z)/2;
     Props.wires(yard.at(mx,0,mz),[prev[0]-mx,prev[1],prev[2]-mz,prev[3],prev[4]],[x-mx,top[1],z-mz,ox,oz]);
    }
    prev=ok?top:null;
   }
  };
  for(const road of Roads.list){
   if(road.cls===2||road.cls===3||road.len<220)continue;
   const pts=[],off=road.cls===1?17.6:8.6;
   Roads.walk(road,34,(x,z,yaw)=>pts.push([x+cos(yaw)*off,z-sin(yaw)*off,yaw]),17);
   line(pts);
  }
  // Hydrants and stop signs in town.
  for(let x=-76;x<=76;x+=19)for(const s of [-1,1])loose('hydrant',Props.hydrant,x+rnd(-2,2),s*7.3,s<0?0:Math.PI,.22,7,true);
  for(const rx of [-82,82])for(const [dx,dz] of [[-1,-1],[1,1]]){
   loose('stop',Props.stopSign,rx+dx*7.2,dz*7.3,dx<0?Math.PI/2:-Math.PI/2,.15,7,true);
   loose('stop',Props.stopSign,rx-dx*7.2,dz*7.4,dz<0?0:Math.PI,.15,7,true);
  }

  // Bare street maples between the town lots; their twigs throw long
  // shadows under the lamps.
  for(let j=-5;j<=4;j++)for(const [z,off] of [[-8.7,0],[11.2,0],[-41,0],[45,2]]){
   const x=j*17+8.5+off+rnd(-1.2,1.2),zz=z+rnd(-.4,.4);
   if(free(x,zz,.4,6.5,1.6))this.plant(2,x,zz,rnd(.62,.86),rnd(0,TAU));
  }
  // Roadside businesses and shelters with dark windows at the junctions.
  const scratch=new Props.Yard(24);
  this.kiosks=[]; // shop windows: {x,z,yaw} on the glass
  const building=(fn,x,z,yaw,pane,...args)=>{
   const c=cos(yaw),sn=sin(yaw),rects=fn(scratch.at(0,0,0),...args);scratch.meshes();
   const world=rects.map(([u,v,hw,hd])=>[x+u*c+v*sn,z+v*c-u*sn,abs(sn)>.5?hd:hw,abs(sn)>.5?hw:hd]);
   // Fell the woods on the lot first; put them back if the lot is unusable.
   const lot=world.reduce((m,[a,b,hw,hd])=>[min(m[0],a-hw-1.5),min(m[1],b-hd-1.5),max(m[2],a+hw+1.5),max(m[3],b+hd+1.5)],[1e9,1e9,-1e9,-1e9]);
   const felled=[];
   for(let i=floor(lot[0]/20)-1;i<=floor(lot[2]/20)+1;i++)for(let j=floor(lot[1]/20)-1;j<=floor(lot[3]/20)+1;j++){
    const blk=this.bucket(i*20,j*20,false);if(!blk)continue;
    const inLot=o=>o.x>lot[0]&&o.x<lot[2]&&o.z>lot[1]&&o.z<lot[3];
    const trees=blk.flora.filter(inLot),spots=new Set(trees.map(f=>f.x+','+f.z));
    const stems=blk.solid.filter(o=>o.w<.6&&spots.has(o.x+','+o.z));
    if(!trees.length&&!stems.length)continue;
    felled.push([blk,blk.flora,blk.solid]);
    blk.flora=blk.flora.filter(f=>!inLot(f));blk.solid=blk.solid.filter(o=>!stems.includes(o));
   }
   const restore=()=>{for(const [blk,f,sol] of felled){blk.flora=f;blk.solid=sol;}return false;};
   for(const [a,b,hw,hd] of world)for(let i=-hw;i<=hw+.01;i+=max(.5,hw/3))for(let k=-hd;k<=hd+.01;k+=max(.5,hd/3))
    if(!free(a+i,b+k,.15,6.4,1.5))return restore();
   fn(at(x,z,yaw),...args);
   for(const [a,b,hw,hd] of world)this.solid(a,b,hw,hd);
   if(pane){const [u,v,a=0]=pane;this.kiosks.push({x:x+u*c+v*sn,z:z+v*c-u*sn,yaw:yaw+a});}
   return true;
  };
  building(Props.gasStation,104,-17.5,0,[-.9,-2.13]);
  building(Props.gasStation,381,295,Math.PI,[-2.55,-4,-Math.PI/2]);
  building(Props.gasStation,-386,-17,0,[-.9,-2.13]);
  building(Props.snackShack,-99,15.5,Math.PI,[-1.75,.2,-Math.PI/2],0x8f3a2e);
  building(Props.snackShack,350,-14,0,[0,0,2.2],0x2f5a6e);
  building(Props.snackShack,-354,267,0,[0,0,2.2],0x6f6a3a);
  for(const [x,z,yaw] of [[-30,-8.9,0],[46,9.3,Math.PI],[-60,9.3,Math.PI],[-379,30,Math.PI/2],[96,-160,-Math.PI/2],[-130,-9,0],[260,9.3,Math.PI],[-200,-271,0],[120,289,Math.PI],[475,-120,-Math.PI/2]])
   building(Props.busStop,x,z,yaw,null);
  // Abandoned traffic: cars left on the shoulders, some nosed into the ditch.
  for(const road of Roads.list){
   if(road.cls)continue;
   Roads.walk(road,()=>rnd(45,110),(x,z,yaw)=>{
    const s=choose([-1,1]),ditch=rnd()<.25,off=s*(ditch?9.2:7.6);
    parkCar(x+cos(yaw)*off,z-sin(yaw)*off,yaw+(rnd()<.5?0:Math.PI)+(ditch?s*rnd(.4,.8):rnd(-.12,.12)));
   },rnd(10,60));
  }
  // Checkpoints: a cruiser, sawhorses and cones on the shoulders, lane open.
  for(const [x,z,s] of [[-108,0,1],[-108,0,-1],[150,0,-1],[150,0,1],[-82,-120,1],[82,140,-1]]){
   const alongX=z===0;
   const P=(a,b)=>alongX?[x+a,z+s*b]:[x+s*b,z+a];
   const yaw=alongX?0:Math.PI/2;
   if(s>0)parkCar(...P(-6,7.8),alongX?Math.PI/2:0,6.6,3,0);
   for(let i=0;i<3;i++)loose('sawhorse',Props.sawhorse,...P(i*2.3,6.3),yaw,.35,5.6,true,i!==1);
   for(let i=0;i<4;i++)loose('cone',Props.cone,...P(-1.5+i*2.6,5.6),rnd(0,TAU),.15,5.3,false);
  }
  // Fallen trees and stumps where the woods meet the road.
  for(let i=0;i<560;i++){
   const road=choose(Roads.list),off=choose([-1,1])*rnd(9,18)*(road.cls===1?1.75:1),t=rnd(5,road.len-5);
   let x,z;Roads.walk(road,1e9,(a,b,dir)=>{x=a+cos(dir)*off;z=b-sin(dir)*off;},t);
   const yaw=rnd(0,TAU),len=rnd(4.5,8);
   if(abs(x)<100&&abs(z)<70)continue;
   if(i%3){prop(Props.stump,x,z,yaw,.3,8,true,rnd(.22,.38));continue;}
   if(!freeAlong(x,z,yaw,len,.45,8))continue;
   Props.log(at(x,z,yaw,-.05),len,rnd(.22,.34));blockAlong(x,z,yaw,len,.38);
  }
  // Farms: hay bales, a tractor, a water trough, firewood and a farm truck.
  for(const [x,z] of farms){
   for(let i=0;i<7;i++)for(let tries=0;tries<3;tries++)
    if(prop(Props.bale,x+rnd(13,24),z+rnd(-12,10),rnd(0,TAU),.85,7,true,rnd()<.7))break;
   for(const [fn,r,a,b] of [[Props.tractor,1.3,8.8,-10],[Props.trough,1.25,-8.5,-6],[Props.woodpile,1.4,-23,-4]])
    for(let tries=0;tries<5;tries++)if(prop(fn,x+a+rnd(-2,2),z+b+rnd(-2,2),rnd(0,TAU),r,7,true))break;
   for(let tries=0;tries<4;tries++)if(parkCar(x+rnd(-14,-6),z+rnd(-12,-6),rnd(0,TAU),7,2))break;
  }
  // Cape Haven: lobster traps and upturned skiffs above the tide line.
  for(let z=-980;z<980;z+=rnd(26,60)){
   if(abs(z-0)<35)continue;
   const x=east(z)-rnd(15,26),yaw=rnd(-.5,.5)+Math.PI/2;
   if(rnd()<.55)prop(Props.traps,x,z,yaw,1.6,6.5,true,choose([3,6,6]));
   else prop(Props.rowboat,x,z,yaw+rnd(-.4,.4),1.5,6.5,true,choose([0x2a5f86,0xb8392b,0x3d6b4f,0xd9d4c4]));
  }
  // Plow banks: a continuous, uneven wall along the town curbs, broken
  // stretches out in the county. They are raised into the deep-snow field
  // (terrain.js Berms): walkers wade, cars drag their bellies, the plough
  // clears them. Not solid. The rnd() draw stays as before so every later
  // placement is unchanged.
  const plowBank=(x,z,yaw,len,h,depth)=>{
   if(free(x,z,.55,5.9,1.3))rnd(0,97);
   // Banks bury posts and hydrants but leave gaps for front walks, porches,
   // supplies and junctions.
   if(!land(x,z)||roadDist(x,z)<5.9||seaDist(x,z)<7||bank(x,z)<3||this.porchAt(x,z)||hypot(x-1.1,z-.48)<11)return;
   if(this.houses.some(h=>{const u=(x-h.x)*h.sign,v=(z-h.z)*h.sign;return abs(u)<5.4&&abs(v)<4.4||abs(u)<2.2+len/2&&v>3&&v<10;}))return;
   if(loot.some(d=>abs(d.x-x)<1.4+len/2&&abs(d.z-z)<2))return;
   // Nor over shelters, kiosks, rocks and parked cars (thin fences get buried).
   const hx=abs(sin(yaw))*(len/2-1.2)+2.2,hz=abs(cos(yaw))*(len/2-1.2)+2.2;
   for(let i=floor((x-hx-3)/20);i<=floor((x+hx+3)/20);i++)for(let j=floor((z-hz-3)/20);j<=floor((z+hz+3)/20);j++)
    if(this.bucket(i*20,j*20,false)?.solid.some(o=>min(o.w,o.d)>=.3&&max(o.w,o.d)>=.45&&abs(o.x-x)<o.w+hx&&abs(o.z-z)<o.d+hz))return;
   Berms.paint(x,z,yaw,len,h*1.05+.05,roadDist(x,z)-.15,depth);
  };
  for(const s of [-1,1])for(let x=-88;x<=88;x+=2.7)plowBank(x+rnd(-.3,.3),s*rnd(6.5,7.1),Math.PI/2,2.8,rnd(.75,1.25),rnd(1.1,1.5));
  for(const road of Roads.list){
   if(road.cls===2)continue;
   const wide=road.cls===1?8.6:road.cls===3?-1.2:0;
   for(const s of [-1,1]){
    let on=rnd()<.3;
    Roads.walk(road,3.2,(x,z,yaw)=>{
     if(rnd()<(on?.12:.05))on=!on;
     if(!on||abs(x)<92&&abs(z)<8)return;
     const off=s*(wide+rnd(6.6,7.3)),a=x+cos(yaw)*off,b=z-sin(yaw)*off;
     // Junction mouths stay open: only where this road is the nearest one.
     const hit=Roads.at(a,b);if(hit&&hit.road!==road)return;
     plowBank(a,b,yaw,3.2,rnd(.55,1),rnd(.9,1.3));
    });
   }
  }
  for(const b of held)for(const blk of this.blocks.values())if(blk.solid.includes(b))blk.solid=blk.solid.filter(o=>o!==b);
  for(const m of [...yard.meshes(),...(typeof Wild!=='undefined'?Wild.wires(yard):[])]){m.visible=false;this.scene.add(m);this.meshes.push(m);}
  this.spans=yard.spans;
  this.smoke=new Props.Smoke(this.scene,smoke,this.low);
  this.props=yard.tris;
 }
 onSite(x,z){
  if(x<-1240){const l=lakeDist(x,z);if(l<4&&hypot(x-LAKE.ix,z-LAKE.iz)>LAKE.ir+1||railAt(x,z).d<5||abs(x+1317)<19&&z>-84&&z<6)return true;}
  return sites.some(s=>s.id!=='town'&&abs(x-s.x)<s.hw+1&&abs(z-s.z)<s.hd+1)||this.townLots?.some(([a,b,w,d])=>abs(x-a)<w&&abs(z-b)<d);
 }
 nearFarm(x,z,r){return farms.some(([a,b])=>abs(x-a)<r&&abs(b-z)<r)}
 sign(name,second,x,z,yaw){
  const g=this.put(roadSign(name,second),x,z,yaw),blocks=[];
  // Follow the rotated face without blocking the road beside the sign.
  for(let i=-4;i<=4;i++)blocks.push(this.solid(x+i*.33*cos(yaw),z-i*.33*sin(yaw),.17,.17));
  this.loosen('sign',g,blocks);
 }
 // Register a knockable object; rects are its hit areas (default: copies of
 // its colliders, which are released while it lies on the ground).
 loosen(kind,obj,blocks,rects=blocks.map(({x,z,w,d})=>({x,z,w,d}))){
  const o={kind,...LOOSE[kind],obj,blocks,rects,x:obj.position.x,z:obj.position.z,yaw:obj.rotation.y,y:obj.position.y,down:false,body:null};
  for(const b of blocks)b.orig??={x:b.x,z:b.z,w:b.w,d:b.d};
  this.loose.push(o);
  const key=this.cellKey(o.x,o.z);
  if(!this.looseCells.has(key))this.looseCells.set(key,[]);
  this.looseCells.get(key).push(o);
  return o;
 }
 cellKey(x,z){return (floor(x/20)+100)*250+floor(z/20)+100}
 // A dustbin: the model with its own snow, else the drawn one.
 bin(x,z,yaw,color){
  if(!this.lot||!Autos.D.bin)return this.looseProp('can',Props.trashCan,x,z,yaw,color);
  const g=new T.Group();g.add(Autos.solo('bin',true));return this.put(g,x,z,yaw);
 }
 // A prop from props.js as a standalone object; one geometry per variant.
 looseProp(kind,fn,x,z,yaw,...args){
  const key=kind+':'+args.join(',');
  let parts=this.looseParts.get(key);
  if(!parts){
   const yard=new Props.Yard(4096);fn(yard.at(0,0,0,0),...args);
   parts=yard.meshes();
   for(const m of parts){m.geometry.translate(m.position.x,0,m.position.z);m.position.set(0,0,0);}
   this.looseParts.set(key,parts);
  }
  const g=new T.Group();
  for(const m of parts){const c=new T.Mesh(m.geometry,m.material);c.castShadow=m.castShadow;c.receiveShadow=true;g.add(c);}
  return this.put(g,x,z,yaw);
 }
 // Knock over what the vehicle's probe circles (points, radius r) touch, up
 // to the given tier, plus lamp posts from tier 2. Returns what fell.
 sweep(points,r,tier,vx,vz,speed){
  const out=[],[cx,cz]=points[points.length>>1];
  const touch=o=>points.some(([px,pz])=>abs(px-o.x)<o.w+r&&abs(pz-o.z)<o.d+r);
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
   const list=this.looseCells.get(this.cellKey(cx+i*20,cz+j*20));
   if(list)for(const o of list){
    if(o.down||o.tier>tier||!o.rects.some(touch))continue;
    this.fell(o,vx,vz,speed,cx,cz);out.push(o);
   }
  }
  if(tier>=2)for(const p of this.posts){
   if(p.t>=0||abs(p.x-cx)>8||abs(p.z-cz)>8||!touch({x:p.x,z:p.z,w:.23,d:.23}))continue;
   if(this.knock(p.x,p.z,vx,vz,speed)===p)out.push({kind:'lamp',tier:2,m:.4,x:p.x,z:p.z,post:p});
  }
  return out;
 }
 // Launch a loose prop: it flies off ahead and to the side of the vehicle,
 // tipping over forward, and frees its collider.
 fell(o,vx,vz,speed,cx,cz){
  o.down=true;
  for(const b of o.blocks){
   const rest=this.loose.filter(k=>!k.down&&k.blocks.includes(b));
   if(!rest.length){b.x=b.z=1e9;continue;}
   const r=rest.flatMap(k=>k.rects),x0=min(...r.map(q=>q.x-q.w)),x1=max(...r.map(q=>q.x+q.w)),z0=min(...r.map(q=>q.z-q.d)),z1=max(...r.map(q=>q.z+q.d));
   Object.assign(b,{x:(x0+x1)/2,z:(z0+z1)/2,w:(x1-x0)/2,d:(z1-z0)/2});
  }
  const obj=o.obj;
  if(!o.box){
   const p=obj.position.clone(),q=obj.quaternion.clone();
   obj.position.set(0,0,0);obj.quaternion.identity();obj.updateMatrixWorld(true);
   o.box=_box.setFromObject(obj).clone();
   obj.position.copy(p);obj.quaternion.copy(q);obj.updateMatrixWorld(true);
  }
  const s=max(.1,hypot(vx,vz)),dx=vx/s,dz=vz/s,side=(o.x-cx)*dz-(o.z-cz)*dx;
  // Faster than the vehicle so the blade does not run it over again.
  const k=[1.15,1.1,1.05][o.tier],lat=Math.sign(side||1)*speed*(o.tier?.3:.4)*(.6+.4*Math.random());
  const up=min(6,o.tier?.6+speed*.08:1.2+speed*.22)*(.8+.4*Math.random());
  const h=max(.4,o.box.max.y-o.box.min.y),tip=min(7,speed/h*(o.tier?.7:1.1));
  o.body=Tumble.start(obj,o.box,{x:dx*speed*k+dz*lat,y:up,z:dz*speed*k-dx*lat},
   {x:dz*tip+(Math.random()-.5)*2,y:(Math.random()-.5)*(o.tier?2:7),z:-dx*tip+(Math.random()-.5)*2});
  obj.visible=true;
 }
 // Stand every knocked prop back up (new game or reload; not saved).
 restoreLoose(){
  for(const o of this.loose){
   if(!o.down)continue;
   o.down=false;o.body=null;
   o.obj.position.set(o.x,o.y,o.z);o.obj.quaternion.setFromAxisAngle(_postUp,o.yaw);
   for(const b of o.blocks)Object.assign(b,b.orig);
  }
 }
 home(x,z,yaw,style,look=0,log=false){
  const outside=this.put(log?Buildings.cabin():Buildings.house(style,look),x,z,yaw);
  const sign=cos(yaw),interior=Interiors.make(style,sign<0,this.houses.length,log);
  const inside=interior.mesh;
  inside.position.copy(outside.position);inside.rotation.y=yaw;inside.visible=false;this.scene.add(inside);
  const h={x,z,sign,style,look,log,outside,inside,loot:interior.loot,floor:ground(x,z)+.55,
   lamps:interior.lamps.map(([u,y,v])=>new T.Vector3(x+sign*u,ground(x,z)+y,z+sign*v))};
  // The town is abandoned: no home has power, only sky light and the torch.
  h.power='dark';h.glow=[];
  h.panes=[];for(const s of [-1,1])h.panes.push({x:x-4.75,y:h.floor+1.5,z:z+s*2.16,w:1.05,h:1.3,yaw:Math.PI/2,n:[-1,0],floor:h.floor+.03},{x:x+s*3.06,y:h.floor+1.5,z:z-3.75,w:1.35,h:1.3,yaw:0,n:[0,-1],floor:h.floor+.03});
  h.sky=h.panes.map(q=>({x:q.x+(q.n[0]?1.3:.3),z:q.z+(q.n[1]?1.3:.3),r:2.6,s:.8}));h.dim=1;
  this.houses.push(h);
  for(const [u,v,w,d,name,kind,h2] of interior.blocks){const b=this.solid(x+sign*u,z+sign*v,w,d);if(h2)b.over=h2;if(name)this.finds.push({x:x+sign*u,z:z+sign*v,w,d,name,kind,home:h});}
  this.homes.push([x,z,10,8,false]);
 }
 roomAt(x,z){
  return this.houses.find(h=>abs(h.x-x)<5.05&&abs(h.z-z)<4.12)||this.halls.find(h=>abs(h.x-x)<h.hw&&abs(h.z-z)<h.hd);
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
 // A roof, hood or hulk the player can stand on. y: height of its base
 // (default the ground), h: flat height, or name: measured car model.
 top(o){
  o.y??=ground(o.x,o.z);o.s=sin(o.yaw);o.c=cos(o.yaw);const r=hypot(o.hl,o.hw);
  for(let i=floor((o.x-r)/20);i<=floor((o.x+r)/20);i++)for(let j=floor((o.z-r)/20);j<=floor((o.z+r)/20);j++){
   const k=this.cellKey(i*20,j*20);if(!this.tops.has(k))this.tops.set(k,[]);this.tops.get(k).push(o);
  }
  return o;
 }
 // Height of one surface at (x,z), or -1 beside it.
 topY(o,x,z){
  const dx=x-o.x,dz=z-o.z,a=dx*o.s+dz*o.c,b=dx*o.c-dz*o.s;
  if(abs(a)>o.hl||abs(b)>o.hw)return -1;
  const h=o.name?Autos.height(o.name,b,a):o.h;
  return h<.4?-1:o.y+h-(o.pitch||0)*a;
 }
 // Highest standable surface at (x,z): {y,o} or null.
 topAt(x,z){
  let best=null;const list=this.tops.get(this.cellKey(x,z));
  if(list)for(const o of list){const y=this.topY(o,x,z);if(y>0&&(!best||y>best.y))best={y,o};}
  return best;
 }
 // Where the player stands: the lookout deck while up there, a car roof or
 // the middle of a jump (climb.js sets `up`), else walkY().
 standY(x,z){
  if(this.up!=null)return this.up;
  const up=this.perch;
  return up&&abs(x-up.x)<3.3&&abs(z-up.z)<3.3?up.floor:this.walkY(x,z);
 }
 walkY(x,z){
  const room=this.roomAt(x,z);if(room)return room.level?room.floor+room.level(x,z):room.floor;
  const porch=this.porchAt(x,z);
  if(porch)return mix(porch.floor,ground(x,z),smooth(5.2,5.98,abs(z-porch.z)));
  return ground(x,z);
 }
 reveal(x,z,driving){
  const old=this.openHouse;
  let next=null;
  const aloft=this.up!=null&&!this.upRoom&&!this.roomAt(x,z)?.tube; // standing on the roof, not inside
  // Cars may roll into a hall (the mall), never into a home.
  if(driving)next=this.halls.find(h=>abs(h.x-x)<h.hw&&abs(h.z-z)<h.hd)||null;
  else if(!aloft){
   next=this.roomAt(x,z);
   const p=this.porchAt(x,z);
   if(p&&abs(p.x-x)<1.95&&abs(p.z-z)<(old===p?5.83:5.35))next=p;
  }
  next||=null;
  if(old&&old!==next){old.inside.visible=false;old.outside.visible=true;}
  // In the running game the front dissolves instead (ease).
  if(next!==old&&this.smooth){
   const h=next||old,f=this.fade;if(f&&f.h!==h)this.settled(f);
   this.fade={h,k:f?.h===h?f.k:next?0:1,to:next?1:0};this.glide=1;
   h.outside.traverse(m=>{if(m.isMesh){m.userData.casts??=m.castShadow;m.castShadow=!next&&m.userData.casts;}});
  }
  this.openHouse=next;
  for(const p of this.perches)if(p===this.perch)p.top.visible=false;
  if(next){if(next!==old&&typeof Room!=='undefined')Room.furnish(next.inside);next.inside.visible=true;next.outside.visible=false;}
  if(this.fade)this.fade.h.inside.visible=this.fade.h.outside.visible=true;
  if(next!==old){
   // Street lamps that would hang in the picture of the open room: a lamp at
   // height h covers the ground h metres behind it.
   for(const p of this.posts){const a=p.lamp.x-6.4,b=p.lamp.z-6.4;p.lamp.veiled=!!next&&abs(a-next.x)<(next.hw||5)+2.6&&abs(b-next.z)<(next.hd||4)+2.6;if(p.lamp.veiled)p.mesh.traverse(m=>{if(m.isSprite)m.visible=false;});else if(p.t<0)p.dayOn=undefined;}
   next?.raise?.(true);if(typeof Glow!=='undefined')Glow.open(next);}
 }
 // How far the open room shows, 0..1: the front dissolves from the roof down
 // while the camera glides in (scene.js), and closes again behind the player.
 ease(dt,snap){
  this.glide=snap?0:max(0,(this.glide||0)-dt/1.15);
  const f=this.fade;if(!f)return this.openHouse?1:0;
  f.k=snap?f.to:clamp(f.k+(f.to?1:-1)*dt/.7);
  if(f.k!==f.to)return smooth(0,1,f.k);
  this.settled(f);this.fade=null;return f.to;
 }
 settled(f){const open=f.h===this.openHouse;f.h.inside.visible=open;f.h.outside.visible=!open;}
 // Large halls are furnished shop by shop while the player is still on the way.
 approach(x,z){
  // A home is furnished, and drawn once behind its walls, before its door opens.
  if(this.warm){if(this.warm!==this.openHouse&&this.warm!==this.fade?.h)this.warm.inside.visible=false;this.warm=null;}
  else if(!this.openHouse){const h=this.houses.find(h=>abs(h.x-x)<8&&abs(h.z+h.sign*5-z)<9);if(h&&h!==this.warmed&&typeof Room!=='undefined'){this.warmed=h;Room.furnish(h.inside);h.inside.visible=true;this.warm=h;}}
  for(const h of this.halls)if(h.raise&&!h.done&&hypot(h.x-x,h.z-z)<150){h.done=h.raise();if(h.done&&typeof Glow!=='undefined')Glow.prepare(h);return;}
 }
 // Is a bullet at height y stopped at (x,z)? Rails are open; from a gallery
 // the shot passes over low things on the floor below.
 // Things with a known height (`low`, `over`, the roof line of a car) let through
 // what goes above them; lift: how much above the line still counts as over.
 stops(x,z,y,r=.04,lift=0){
  const room=this.roomAt(x,z),level=!!room?.level;if(!room&&!land(x,z))return false;
  const base=room?room.floor+(level?room.level(x,z):0):ground(x,z);if(level&&y<base-.15)return true;
  let roof=null;
  for(let i=floor((x-r)/20);i<=floor((x+r)/20);i++)for(let j=floor((z-r)/20);j<=floor((z+r)/20);j++)
   for(const o of this.bucket(i*20,j*20,false)?.solid||[]){
    if(o.rail||abs(x-o.x)>=o.w+r||abs(z-o.z)>=o.d+r)continue;
    if(o.tall)return true;
    const h=o.low??o.over;if(h!=null){if(y+lift<base+h)return true;continue;}
    roof??=this.topAt(x,z)?.y??-1;
    if(roof>=0){if(y+lift<roof)return true;continue;}
    if(o.ride||o.hulk)continue; // the rim of a car, a little wider than its roof
    if(!level||y<base+1.5)return true;
   }
  return false;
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
  // Trees and bends may have claimed the spot: step aside in a spiral.
  if(!this.roomAt(x,z))for(let k=1,a=x,b=z;k<120&&!this.valid(x,z,.45);k++){x=a+sin(k*2.4)*.25*k;z=b+cos(k*2.4)*.25*k;}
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

  return block;
 }
 // Street lamp that a pickup can snap: mesh, light record and collider.
 post(x,z,yaw){
  const mesh=this.put(Buildings.streetLamp(),x,z,yaw),lamp=new T.Vector3(x+sin(yaw)*1.703,1.22,z+cos(yaw)*1.703);
  lamp.lean=[sin(yaw)*.73,cos(yaw)*.73];
  this.lamps.push(lamp);
  this.posts.push({mesh,lamp,block:this.solid(x,z,.23,.23),x,z,yaw,t:-1,angle:0,spin:0,ax:0,az:0});
 }
 knock(x,z,dx,dz,speed){
  let post=null,best=1.7;
  for(const p of this.posts){const d=hypot(p.x-x,p.z-z);if(p.t<0&&d<best){best=d;post=p;}}
  if(!post)return null;
  const n=max(1e-4,hypot(dx,dz));
  Object.assign(post,{t:0,ax:dz/n,az:-dx/n,spin:min(2.4,.35+speed*.07)});
  post.block.x=post.block.z=1e9;post.lamp.dim=1;
  return post;
 }
 // Stand every snapped lamp back up (new game or reload; snapped lamps are not saved).
 restorePosts(){
  for(const p of this.posts){
   if(p.t<0)continue;
   Object.assign(p,{t:-1,angle:0,spin:0});
   p.block.x=p.x;p.block.z=p.z;
   delete p.lamp.dim;delete p.lamp.broken;
   if(!this.lamps.includes(p.lamp))this.lamps.push(p.lamp);
   p.mesh.quaternion.setFromAxisAngle(_postUp,p.yaw);
   p.mesh.traverse(m=>{if(m.isSprite)m.visible=true;else if(m.userData.lit)m.material=m.userData.lit;});
  }
  this.restoreLoose();
 }
 // Animate snapped lamp posts: fall about the base, bounce, flicker, go dark.
 topple(dt){
  if(dt>0)for(const o of this.loose)if(o.body&&!Tumble.step(o.body,min(dt,1/30),this.floorAt))o.body=null;
  for(const p of this.posts){
   if(p.t<0||p.t>4)continue;
   p.t+=dt;
   p.spin+=dt*(1.2+5.5*Math.sin(p.angle));
   p.angle+=p.spin*dt;
   if(p.angle>1.47){p.angle=1.47;p.spin=abs(p.spin)>.6?-p.spin*.22:0;}
   const lamp=p.lamp;
   if(lamp.dim>0){
    lamp.dim=p.t<.75?(Math.sin(p.t*97)*Math.sin(p.t*41)>-.1?1:.08)*(1-p.t*.6):0;
    if(!lamp.dim){
     const i=this.lamps.indexOf(lamp);if(i>=0)this.lamps.splice(i,1);
     lamp.broken=true;
     p.mesh.traverse(m=>{
      if(m.isSprite)m.visible=false;
      else if(m.isMesh&&!m.castShadow){m.userData.lit??=m.material;m.material=_postDark;}
     });
    }
   }
   p.mesh.quaternion.setFromAxisAngle(_postAxis.set(p.ax,0,p.az),p.angle).multiply(_postYaw.setFromAxisAngle(_postUp,p.yaw));
  }
 }
 // Height a tumbling prop rests at: ground plus the snow surface, sunk in a little.
 floorAt(x,z){
  const snow=typeof v!=='undefined'&&v?.snow?.surfaceAt?v.snow.surfaceAt(x,z):0;
  return ground(x,z)+max(0,snow)*.8;
 }
 plant(type,x,z,s,ang=range(0,TAU)){
  // Some tall pines become spruce, hashed so the shared seed is untouched.
  if(type===0&&Props.hash(x*.71,z*.43)<.34)type=7;
  // Out in the woods some dead trees have fallen; a trunk lies along x or z.
  const bare=type===2||type===3,far=bare?roadDist(x,z):0;
  if(bare&&far>13&&Props.hash(x*.53,z*.97)<.2){
   const q=floor(Props.hash(z*.37,x*.59)*4),k=min(s,1.15);
   this.bucket(x,z,true).flora.push({x,z,y:ground(x,z)-.05,type:9,s:k,ang:q*Math.PI/2,tint:.5});
   this.solid(x,z,q%2?.36*k:2.45*k,q%2?2.45*k:.36*k).low=.75*k;return;
  }
  if(bare&&far>8&&Props.hash(x*.91,z*.23)<.45){
   const a=Props.hash(z*.61,x*.17)*TAU,bx=x+cos(a)*1.9,bz=z+sin(a)*1.9;
   this.bucket(bx,bz,true).flora.push({x:bx,z:bz,y:ground(bx,bz)+.06,type:10,s:.8+.5*Props.hash(bx,bz),ang:a*3,tint:.5});
  }
  this.bucket(x,z,true).flora.push({x,z,y:ground(x,z)-.08,type,s,ang,tint:Props.hash(z*.93,x*.61)});
  if(isTree(type)){const r=type===2?.3*s:.16*s;this.solid(x,z,r,r);}
  if(type===6&&s>.62){const o=this.solid(x,z,.56*s,.46*s);if(s<1.5)o.low=.62*s;}
 }
 // free: ignore the colliders of parked vehicles, which can be pushed.
 valid(x,z,r=.32,free=false){
  if(!land(x,z)||r>.78&&this.houses.some(h=>abs(h.x-x)<5+r&&(abs(h.z-z)<4.25+r||this.porches&&abs(h.x-x)<2.2+r&&(z-h.z)*h.sign>0&&(z-h.z)*h.sign<6.1+r)))return false;
  for(let i=floor((x-r)/20);i<=floor((x+r)/20);i++)for(let j=floor((z-r)/20);j<=floor((z+r)/20);j++){
   let b=this.bucket(i*20,j*20,false);if(!b)continue;
   for(let o of b.solid)if(abs(x-o.x)<o.w+r&&abs(z-o.z)<o.d+r&&!(free&&o.ride)){
    // People turn sideways between parked cars: measured along the body, not
    // with its axis-parallel boxes, and with narrow shoulders.
    if(o.ride&&r<.4){const s=o.ride,u=sin(s.yaw),w=cos(s.yaw),a=x-s.x,c=z-s.z,k=r*SLIM;if(abs(a*u+c*w)>=s.spec.hl+k||abs(a*w-c*u)>=s.spec.hw+k)continue;}
    return false;
   }
  }
  return true;
 }
 // Every crate, box and block that nobody gave a collider. Runs last, so
 // no placement changes; doorsteps and finds keep their way free.
 crates(list){
  let n=0;
  for(const [x,z,yaw,hw,hd,top] of list){
   if(!this.valid(x,z,.02)||!land(x,z)||roadDist(x,z)<1||this.porchAt(x,z)||this.items.some(d=>abs(d.x-x)<hw+.5&&abs(d.z-z)<hd+.5))continue;
   if(this.houses.some(h=>{const u=(x-h.x)*h.sign,v=(z-h.z)*h.sign;return abs(u)<2&&v>3&&v<9;})||this.ladders.some(l=>hypot(l.x-x,l.z-z)<1.2))continue;
   const c=abs(cos(yaw)),s=abs(sin(yaw)),k=c>.97||s>.97?1:.84,b=this.solid(x,z,(c*hw+s*hd)*k,(s*hw+c*hd)*k);if(top<1.6)b.low=top;n++;
  }
  return n;
 }
 move(a,dx,dz,r=.33){
  if(this.valid(a.x+dx,a.z,r)&&Cliffs.open(a.x,a.z,dx,0))a.x+=dx;
  if(this.valid(a.x,a.z+dz,r)&&Cliffs.open(a.x,a.z,0,dz))a.z+=dz;
 }
 // A car nobody will drive again: an instance of a textured model, or the
 // merged boxes of props.js where the models are not loaded.
 wreckCar(at,x,z,yaw,dy,kind,color,snowy,open){
  if(!this.lot){this.top({x,z,yaw,hl:2.4,hw:.95,h:1.45});return void Props.car(at(x,z,yaw,dy),kind,color,snowy,open);}
  this.lot.add(Autos.model(kind,x,z),x,z,yaw,{variant:floor(Autos.hash(z,x)*60),snow:snowy});
  if(snowy>1.05){const y=at(x,z,yaw,dy);for(const s of [-1,1])y.lump(s*.95,-.08,0,.55,.42,2.2,s+1);}
 }
 stream(x,z,uniforms,force=false){
  if(this.smoke)this.smoke.update(x,z,uniforms.elapsed?.value??performance.now()/1000);
  const w=this.camera?.right??22,h=this.camera?.top??13;
  if(!force&&hypot(x-this.last.x,z-this.last.z)<2.7&&abs(w-this.last.w)<1.5&&abs(h-this.last.h)<1.5)return;
  if(!this.last.w)this.grass.material=grassMaterial(this.grass.material,uniforms);
  this.last={x,z,w,h};
  const radius=min(150,max(this.low?43:64,hypot(w,h*1.732)+18));
  for(let m of this.meshes)m.visible=hypot(m.position.x-x,m.position.z-z)<radius+(m.userData.reach??(m.userData.bridge?20:m.userData.props?29:0));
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
  this.lotView=inView;this.lot?.stream(inView);
  if(this.buried){for(const m of this.meshes)m.visible=false;for(const m of this.batch)m.count=0;return;} // in the tunnel
  let entries=[],dummy=new T.Object3D();
  const span=Math.ceil((radius+15)/20);
  for(let i=-span;i<=span;i++)for(let j=-span;j<=span;j++){
   let b=this.bucket(x+i*20,z+j*20);if(b)for(let f of b.flora){
    if(inView(f.x,f.y,f.z,isTree(f.type)?7+6.6*f.s:7))entries.push([hypot(x-f.x,z-f.z),f]);
   }
  }
  entries.sort((a,b)=>a[0]-b[0]);for(let m of this.batch)m.count=0;
  let trees=0;
  const tint=new T.Color();
  const add=(type,x,y,z,s,ang,k=.5)=>{
   const m=this.batch[type];if(m.count===m.instanceMatrix.count)return;
   dummy.position.set(x,y,z);dummy.scale.setScalar(s);dummy.rotation.y=ang;dummy.updateMatrix();
   // Conifers drift between yellow-green and blue-green, others only in value.
   const v=.84+.3*k;
   if(type<2||type===7)tint.setRGB(v*(.94+.12*k),v,v*(1.08-.14*k));else tint.setRGB(v,v,v);
   m.setColorAt(m.count,tint);m.setMatrixAt(m.count++,dummy.matrix);
  };
  for(let [d,f] of entries){
   if(isTree(f.type)&&++trees>(w>32?430:this.low?67:145))continue;
   add(f.type,f.x,f.y,f.z,f.s,f.ang,f.tint);
  }
  // Seed grass by cell rather than camera position so it stays rooted when streamed.
  // A cell keeps its tufts: only the new rim is worked out while walking.
  const lean=!!(this.low&&typeof v!=='undefined'&&v?.lean);
  if(force||!this.tuftCells||this.tuftCells.size>9000||this.tuftLean!==lean){this.tuftCells=new Map();this.tuftLean=lean;}
  const saved=seed,visibleCells=[],meadow=this.tuftCells;
  const grassRadius=min(radius,hypot(w+6,(h+6)*1.732)+3),cells=Math.ceil(grassRadius/3);
  for(let i=-cells;i<=cells;i++)for(let j=-cells;j<=cells;j++){
   const cx=(floor(x/3)+i)*3,cz=(floor(z/3)+j)*3;
   if(hypot(cx+1.5-x,cz+1.5-z)>grassRadius)continue;
   const key=(cx/3+2000)*4000+cz/3+2000;let cell=meadow.get(key);
   if(!cell){
    const cy=ground(cx+1.5,cz+1.5);
    // No grass in the water, on the tracks, on trodden ground and on rock faces.
    const bare=seaDist(cx,cz)<8||bank(cx,cz)<-.8||onIce(cx,cz)||cx<-1285&&railAt(cx,cz).d<3.4||this.trodden?.some(q=>hypot(cx+1.5-q[0],cz+1.5-q[1])<q[2])||abs(ground(cx+3,cz+1.5)-cy)+abs(ground(cx+1.5,cz+3)-cy)>1.05;
    meadow.set(key,cell={cx,cz,cy,bare,tufts:null});
   }
   const cy=cell.cy;if(cell.bare||!inView(cx+1.5,cy,cz+1.5,8))continue;
   const dx=cx+1.5-x,dz=cz+1.5-z;
   visibleCells.push([cell,0,max(abs(dx-dz)*.7071/w,abs(dx+dz-2*(cy-y))*.40825/h)]);
  }
  // Keep the viewport filled before spending the instance budget on its margins.
  visibleCells.sort((a,b)=>a[2]-b[2]);
  for(const [cell] of visibleCells){
   if(this.grass.count===this.grass.instanceMatrix.count)break;
   if(cell.tufts){for(const t of cell.tufts)add(...t);continue;}
   const {cx,cz}=cell,tufts=cell.tufts=[];
   seed=(Math.imul(cx/3,2371743)^Math.imul(cz/3,4712111))>>>0;
   const field=abs(cz)>58||abs(cx)>96;
   let density=field?(1.5+sin(cx*.26+cz*.17)*.72+sin(cz*.44)*.42):.36;
   for(let k=0;k<density*(this.low?lean?.45:.86:1.55);k++){
    const a=cx+range(0,3),b=cz+range(0,3);
    if(roadDist(a,b)<5.55||seaDist(a,b)<9||bank(a,b)<.06||!this.valid(a,b,.12))continue;
    if(this.roomAt(a,b)||this.porchAt(a,b))continue;
    if(!field&&abs(b)<54&&random()<.62)continue;
    let s=field?range(.53,1.39):range(.29,.64);
    const t=[random()<.956?4:5,a,ground(a,b)-.08,b,s,range(0,TAU),Props.hash(a,b)];tufts.push(t);add(...t);
   }
  }
  seed=saved;
  for(const m of this.batch)if(m.count){
   m.instanceMatrix.clearUpdateRanges();
   m.instanceMatrix.addUpdateRange(0,m.count*16);
   m.instanceMatrix.needsUpdate=true;
   if(m.instanceColor){m.instanceColor.clearUpdateRanges();m.instanceColor.addUpdateRange(0,m.count*3);m.instanceColor.needsUpdate=true;}
  }
 }
}
