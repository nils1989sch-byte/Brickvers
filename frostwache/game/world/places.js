'use strict';
/* Landmarks of the larger county: the interstate and its traffic jam, the
   mall, Millbrook with its HELP roofs, the fire lookout, the hunter's bunker,
   the cemetery and the crash site. Adds methods to County; called from its
   constructor. Everything is an original low-poly build on Props.Yard.
   Halls are walk-in rooms of any size: {x,z,hw,hd,floor,inside,outside,lamps}. */
// Burning barrels and camp fires: {x,y,z,s}.
const hearths=[];
(()=>{
 const PI=Math.PI,P=County.prototype;
 const snow=0xf2f8ff,steel=0x3b4249,concrete=0x8b8e90,dark=0x24282c,brick=0x7a4436,cream=0xd9d2c0,red=0xc4231c,warm=0xffc27a,wood=0x6a4a36;
 let state=5417;
 const rnd=(a=0,b=1)=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return a+(b-a)*state/4294967296;};
 const choose=a=>a[floor(rnd()*a.length)];
 const insideMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.82,metalness:0});
 // Rooftop paint: outdoors, but swept clear of snow. (Exterior materials get the
 // cut-away shader in scene.js, so it must not be shared with the interiors.)
 const paintMat=insideMat.clone(),insideLit=Props.litMat.clone();
 const unseen=new T.MeshBasicMaterial({colorWrite:false,depthWrite:false});

 // ---------- Shared builders ----------
 // Painted or taped letters from flat bars; local +x reads right, -z is up.
 const STROKES={
  H:[[-.26,0,.14,1],[.26,0,.14,1],[0,0,.5,.14]],
  E:[[-.24,0,.14,1],[.03,.43,.5,.14],[0,0,.42,.14],[.03,-.43,.5,.14]],
  L:[[-.24,0,.14,1],[.03,-.43,.5,.14]],
  P:[[-.24,0,.14,1],[.03,.43,.46,.14],[.03,0,.46,.14],[.25,.215,.14,.5]],
  S:[[0,.43,.6,.14],[-.23,.22,.14,.4],[0,0,.6,.14],[.23,-.22,.14,.4],[0,-.43,.6,.14]],
  O:[[-.24,0,.14,1],[.24,0,.14,1],[0,.43,.4,.14],[0,-.43,.4,.14]]
 };
 function letters(y,word,cx,h,cz,size,pitch=0,col=red){
  const n=word.length,adv=size*.84,s=sin(pitch),c=cos(pitch);
  for(let i=0;i<n;i++)for(const [u,v,w,d] of STROKES[word[i]]){
   const a=-v*size;
   y.box(cx+(i-(n-1)/2)*adv+u*size,h-a*s,cz+a*c,w*size,.07,d*size,col,{pitch,yaw:0});
  }
 }
 const signs=new Map();
 function textPlane(text,w,h,{fg='#fff',bg='#1b2024',size=.62,glow=1}={}){
  const key=[text,w,h,fg,bg,glow].join('|');
  if(!signs.has(key)){
   const c=document.createElement('canvas');c.height=128;c.width=Math.round(128*w/h);
   const g=c.getContext('2d');g.fillStyle=bg;g.fillRect(0,0,c.width,128);
   g.fillStyle=fg;g.font='bold '+Math.round(128*size)+'px Arial';g.textAlign='center';g.textBaseline='middle';
   g.fillText(text,c.width/2,68,c.width*.92);
   const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
   const m=new T.MeshBasicMaterial({map});m.color.setScalar(glow);
   signs.set(key,[new T.PlaneGeometry(w,h),m]);
  }
  return new T.Mesh(...signs.get(key));
 }
 // Bake a one-off yard drawn in local coordinates into a group.
 function bake(draw,interior=false){ // interior: no settled snow on top
  const y=new Props.Yard(8192),g=new T.Group();
  // Any point works: the single 8 km chunk is moved back to the origin.
  y.at(1,0,1);y.root.identity();draw(y);
  for(const m of y.meshes()){
   m.geometry.translate(m.position.x,0,m.position.z);m.position.set(0,0,0);
   if(interior&&m.material!==Props.litMat)m.material=interior==='paint'?paintMat:insideMat;
   if(m.material===Props.litMat){m.castShadow=false;if(interior===true)m.material=insideLit;}
   g.add(m);
  }
  return g;
 }
 // Boxes that only throw shadows: the cut-away walls and roof of a hall.
 function shade(g,x,y,z,w,h,d){
  const m=new T.Mesh(boxGeo,unseen);m.scale.set(w,h,d);m.position.set(x,y,z);m.castShadow=true;g.add(m);
 }
 P.hall=function(o,outside,inside,solids,lamps,loot=[]){
  const y=ground(o.x,o.z);
  this.put(outside,o.x,o.z,0,y).userData.reach=o.hw+34;
  inside.position.set(o.x,y,o.z);inside.visible=false;this.scene.add(inside);
  const h={sign:1,hall:true,floor:y+.06,outside,inside,...o,lamps:lamps.map(([a,b,c])=>new T.Vector3(o.x+a,y+b,o.z+c))};
  this.halls.push(h);
  for(const [a,b,w,d,name,kind] of solids){
   this.solid(o.x+a,o.z+b,w,d);
   // Shelves, counters and crates can be searched; walls and pillars not.
   if(name)this.finds.push({x:o.x+a,z:o.z+b,w,d,home:h,name,kind});
   else if(name!==''&&min(w,d)>.19&&max(w,d)<2.6&&!(w===d&&w<.3)&&w*d>.1)this.finds.push({x:o.x+a,z:o.z+b,w,d,home:h,...o.open?{name:'Regal',kind:'shelf'}:{name:'Kiste',kind:'crate'}});
  }
  for(const [a,b] of loot)this.stash(o.x+a,o.z+b,h);
  this.homes.push([o.x,o.z,o.hw*2,o.hd*2,false]);
  return h;
 };
 P.stash=function(x,z,home=null){
  this.item(x,z);
  const d=this.items[this.items.length-1];
  if(home){d.home=home;d.y=home.floor;}
  return d;
 };
 const block=(c,x,z,yaw,len,half)=>{
  const ax=abs(sin(yaw)),az=abs(cos(yaw));
  if(ax<.08||az<.08)return [c.solid(x,z,ax<.08?half:len/2,ax<.08?len/2:half)];
  const n=Math.ceil(len/(1.5*half)),out=[];
  for(let i=0;i<n;i++){const t=(i/max(1,n-1)-.5)*(len-half*1.7);out.push(c.solid(x+sin(yaw)*t,z+cos(yaw)*t,half*.86,half*.86));}
  return out;
 };

 // ---------- Vehicles that only stand around ----------
 function lorry(y,col=0xb9bec2,cab=0x7c2a24){
  y.box(0,2.25,-1.6,2.5,2.7,9.6,col);
  for(let i=0;i<9;i++)for(const s of [-1,1])y.box(s*1.26,2.25,-5.9+i*1.08,.03,2.6,.07,col,{shade:.8});
  y.box(0,.8,-1.6,1.1,.25,9.4,dark);
  y.box(0,1.75,5,2.35,2.1,2,cab);y.box(0,1.15,6.2,2.3,1,1,cab,{shade:.92});
  y.box(0,2.25,6.02,2.1,.8,.06,0x142030);for(const s of [-1,1])y.box(s*1.19,2.2,5.1,.04,.7,.9,0x142030);
  for(const s of [-1,1]){y.box(s*.8,1,6.72,.36,.2,.05,0xd8d6c8);y.box(s*1,1.2,-6.42,.3,.2,.04,0x6e1717);}
  for(const z of [5.9,3.6,-4.2,-5.4])for(const s of [-1,1])y.tube([s*.95,.5,z],[s*1.27,.5,z],.5,.5,0x1b1c1f,10);
  y.lump(0,3.55,-1.6,1.42,.42,5.2,1);y.lump(0,2.76,4.9,1.25,.28,1.1,2);y.lump(0,1.6,6.2,1.2,.2,.55,0);
  for(const s of [-1,1])y.lump(s*1.3,-.1,-1.5,.55,.45,5,2);
 }
 function bus(y,col=0xd79a1e){
  y.box(0,1.72,0,2.45,2.1,9.6,col);y.box(0,1.1,5.2,2.3,1,1.1,col);
  y.box(0,1.15,0,2.5,.1,9.62,dark);
  for(const s of [-1,1])for(let i=0;i<8;i++)y.box(s*1.235,2.15,-4.1+i*1.15,.03,.72,.86,0x142030);
  y.box(0,2.2,4.82,2,.8,.04,0x142030);y.box(0,2.2,-4.82,1.6,.7,.04,0x142030);
  for(const s of [-1,1]){y.box(s*.8,2.72,4.84,.24,.16,.05,0x8a2a14);y.box(s*.8,1.1,5.77,.3,.2,.04,0xd8d6c8);}
  for(const z of [4.3,-2.9])for(const s of [-1,1])y.tube([s*.95,.5,z],[s*1.26,.5,z],.5,.5,0x1b1c1f,10);
  y.lump(0,2.72,-.1,1.42,.4,5.1,1);y.lump(0,1.58,5.2,1.2,.2,.6,2);
  for(const s of [-1,1])y.lump(s*1.28,-.1,-.6,.5,.42,4.4,0);
 }
 function barrier(y,len=3.6){
  y.box(0,.14,0,.62,.28,len,concrete);y.box(0,.5,0,.3,.52,len,concrete,{shade:1.08});
  y.lump(0,.74,0,.26,.13,len*.5,1);
 }
 function tent(y,col=0x4d5a42){
  y.box(0,.55,0,4.6,1.1,6.2,col,{shade:.86});
  for(const s of [-1,1]){y.box(s*1.2,1.78,0,2.9,.1,6.5,col,{roll:-s*.55});y.box(s*1.2,1.9,0,2.75,.12,6.4,snow,{roll:-s*.55});}
  y.box(0,.95,3.12,1.3,1.8,.04,0x1a1c18);
  y.box(0,1.25,3.15,.5,.5,.03,0xc7d0c2);y.box(0,1.25,3.17,.36,.12,.02,red);y.box(0,1.25,3.17,.12,.36,.02,red);
 }
 // Drawn is only the barrel with its embers; fx.js lights every entry of
 // `hearths` near the camera. o: origin of the group when y is local to one.
 function fire(y,s=1,o=null){
  const e=y.root.elements;hearths.push({x:e[12]+(o?.x||0),y:e[13]+.7*s+(o?.y||0),z:e[14]+(o?.z||0),s});
  y.cyl(0,0,0,.32*s,.36*s,.72*s,0x4a3a30,10);
  y.cyl(0,.69*s,0,.29*s,.24*s,.05*s,0xff6a1a,10,{lit:true,shade:1.5});y.cyl(.05,.72*s,.04,.14*s,.08*s,.05*s,0xffb04a,6,{lit:true,shade:2});
 }
 function pine(y,h,lit){
  y.cyl(0,0,0,.14,.1,h*.2,wood,7);
  for(let i=0;i<6;i++)y.cyl(0,h*(.12+i*.14),0,h*(.31-.045*i),h*(.09-.016*i),h*.22,0x2f5a40,12,{shade:.8+.07*i,yaw:i*.4});
  if(lit)for(let i=0;i<64;i++){
   const t=i/64,a=i*2.4,r=h*(.36-.27*t);
   y.box(cos(a)*r,h*(.15+.78*t),sin(a)*r,.15,.15,.15,[0xffc35a,0xff5a3a,0x6ac8ff,0x8dff8a][i%4],{lit:true,shade:1.9});
  }
  y.box(0,h*1.06,0,.3,.3,.3,0xffe08a,{lit:lit,shade:2});
 }

 // ---------- Woods beyond the old county line ----------
 P.wildwood=function(){
  // Lots of Millbrook, chosen once: along the streets, facing the nearer road.
  this.townPlan=planTown();
  this.townLots=this.townPlan.map(l=>[l.x,l.z,l.shop?10:8.4,l.shop?9:9.4]);
  for(let i=0;i<36000;i++){
   const x=range(-1418,512),z=range(-1018,1018);
   if(x>-620&&abs(z)<620)continue;
   const r=roadDist(x,z);
   if(r<6.6||bank(x,z)<.85||seaDist(x,z)<23||this.onSite(x,z))continue;
   const town=hypot(x+756,(z-426)*1.15)<150;
   if(town&&random()>.13)continue;
   const hunter=hypot(x+1180,z+600)<190,look=hypot(x+236,z-940)<150;
   const dense=sin(x*.019+z*.013)+sin(z*.034)*cos(.017*x)+sin(x*.061-z*.022)*.44;
   if(!hunter&&!look&&dense<.12&&random()>.1)continue;
   this.plant(pick(look||hunter?[0,0,0,1,1,2]:[0,0,1,1,2,3]),x,z,range(.7,look||hunter?1.75:1.55));
  }
 };
 function planTown(){
  const out=[],c=site('town');
  const spots=[];
  for(let x=c.x-140;x<=c.x+140;x+=3)for(let z=c.z-124;z<=c.z+124;z+=3){
   const d=roadDist(x,z);if(d<11.5||d>15)continue;
   if(max(abs(x-c.x)-c.hw,abs(z-c.z)-c.hd)>14)continue;
   const south=roadDist(x,z+11),north=roadDist(x,z-11);
   if(min(south,north)>5)continue; // the door must face a street
   spots.push({x,z,sign:south<north?1:-1,k:hypot(x-c.x,z-c.z)});
  }
  spots.sort((a,b)=>a.k-b.k);
  const clear=(s,w,d)=>{for(const i of [-1,-.5,0,.5,1])for(const j of [-1,0,1])if(roadDist(s.x+i*w,s.z+j*d)<5.7)return false;return true;};
  for(const s of spots){
   const shop=out.filter(o=>o.shop).length<4&&out.length%3===0;
   const w=shop?8.6:6.6,d=shop?6.6:6;
   if(!clear(s,w,d)||out.some(o=>abs(o.x-s.x)<w+(o.shop?8.6:6.6)+1&&abs(o.z-s.z)<d+(o.shop?6.6:6)+3))continue;
   out.push({x:s.x,z:s.z,sign:s.sign,shop});
   if(out.length>=22)break;
  }
  return out;
 }

 // ---------- Landmarks ----------
 P.landmarks=function(){
  const yard=new Props.Yard(40);
  const at=(x,z,yaw=0,dy=0)=>yard.at(x,ground(x,z)+dy,z,yaw);
  this.places={yard,at};this.parked=[];
  this.town(at);this.mall(at);this.bunker();this.lookout();this.cemetery(at);this.crash(at);
  // Supplies along the outer roads, a reason to leave the car.
  for(const road of Roads.list){
   if(road.len<200||road.cls===1)continue;
   Roads.walk(road,()=>rnd(190,330),(x,z,yaw)=>{
    const s=choose([-1,1])*rnd(8,12),a=x+cos(yaw)*s,b=z-sin(yaw)*s;
    if((a<-600||abs(b)>600)&&land(a,b)&&roadDist(a,b)>6&&!this.roomAt(a,b))this.stash(a,b);
   },rnd(60,160));
  }
  for(const m of yard.meshes()){m.visible=false;this.scene.add(m);this.meshes.push(m);}
 };

 // A flat-roofed shop, i picks name, colour and height.
 P.shop=function(l,i){
  const names=['DINER','SHERIFF','MARKET','MOTEL'],cols=[brick,0x8d8a7c,0x5d6b74,0x9a6a4a];
  const {x,z,sign}=l,h=i%2?6.6:4.4,w=16,d=11,front=sign>0?0:PI;
  const g=bake(y=>{
   y.root.makeRotationY(front);
   y.box(0,h/2,0,w,h,d,cols[i]);y.box(0,h+.3,0,w+.3,.6,d+.3,cols[i],{shade:.72});y.box(0,h+.62,0,w-.5,.06,d-.5,0x3a3c3f);
   y.box(0,.2,0,w+.2,.4,d+.2,concrete);
   // Shop front: lit windows, some boarded up, a recessed door.
   for(const u of [-5.7,-2.9,2.9,5.7]){
    y.box(u,1.55,d/2+.02,2.3,1.9,.05,(u+i)%2>0?warm:0x1a2836,{lit:(u+i)%2>0,shade:1.2});
    if(rnd()<.5)for(let q=0;q<3;q++)y.box(u+rnd(-.1,.1),1+q*.55,d/2+.1,2.5,.24,.06,wood,{roll:rnd(-.12,.12)});
   }
   y.box(0,1.35,d/2+.04,1.4,2.3,.06,0x2e2622);
   y.box(0,2.75,d/2+.7,w-1,.12,1.4,red,{pitch:.18});y.lump(0,2.8,d/2+.7,w*.46,.16,.7,i);
   if(h>5)for(const s of [-1,1])for(const u of [-5.2,-1.8,1.8,5.2])y.box(u,4.9,s*(d/2+.02),1.2,1.4,.05,rnd()<.35?warm:0x1a2836,{lit:rnd()<.35,shade:1.1});
   for(const s of [-1,1])for(const v of [-3,0,3])y.box(s*(w/2+.02),1.8,v,.05,1.2,1.1,rnd()<.3?warm:0x1a2836,{lit:true,shade:.9});
   for(const s of [-1,1])y.lump(s*(w/2+.2),-.05,0,.8,.7,d*.5,i+1);
  });
  // Roof scene in world orientation, so the letters read from the camera.
  const top=bake(y=>{
   for(const [a,b] of [[-6.6,3.6],[5.6,-4.6]])y.lump(a,h+.6,b,1.2,.35,.8,i);
   if(i%2===0){y.root.makeTranslation(5.4,h+.65,3.4);fire(y,1,{x,y:ground(x,z),z});y.root.identity();
    for(const [a,b] of [[3.9,3.2],[5.1,4.6]]){y.box(a,h+.95,b,.45,.06,.45,0x2f6d8a);y.box(a-.2,h+1.2,b,.05,.5,.45,0x2f6d8a);}}
   else{y.box(-5,h+1.2,3.2,2.2,1.1,2,0xc77a2a,{pitch:.0});y.box(-5,h+1.8,3.2,2.3,.1,2.1,snow);}
   y.box(-1.2,h+1.05,4.2,1.8,.8,1,0x9aa0a4);y.lump(-1.2,h+1.42,4.2,.9,.2,.5,2);
  });
  for(const m of bake(y=>{y.box(0,h+.66,-.6,13.4,.05,5.4,0x34373a);letters(y,'HELP',0,h+.72,-.6,4.2);},'paint').children.slice())g.add(m);
  const label=textPlane(names[i],5.4,1.15,{bg:'#20262b',fg:'#ffd9a0',glow:1.15});label.position.set(0,3.55,sign*(d/2+.1));label.rotation.y=front;
  g.add(label);for(const m of top.children.slice())g.add(m);
  this.put(g,x,z).userData.reach=34;
  this.roofs.push({x,z,hw:w/2,hd:d/2});this.top({x,z,yaw:0,hl:d/2+.12,hw:w/2+.12,h:h+.65});
  this.solid(x,z,w/2,d/2);this.homes.push([x,z,w,d,false]);
  this.lamps.push(new T.Vector3(x,.66,z+sign*(d/2+1.4)));
  this.stash(x+7.2,z+sign*(d/2+1.6));
 };
 P.town=function(at){
  let n=0,k=0,roofs=0;
  for(const l of this.townPlan){
   if(l.shop){
    this.shop(l,n++);
    continue;
   }
   // Homes with the same walk-in floor plans as Pinebrook.
   const style=k%3===0?1:[0,2,3,1][k%4],yaw=l.sign>0?0:PI;k++;
   this.home(l.x,l.z,yaw,style,this.look(l.x,l.z,.45));
   const h=this.houses[this.houses.length-1];
   if(style===1&&roofs<5){
    roofs++;
    // Bed sheets and paint across the roof half that faces the camera.
    const mark=bake(y=>{y.root.makeRotationY(l.sign<0?PI:0);const p=Math.atan2(2.27,4);y.box(0,6.24+2.27*.5+.36,2.05,9,.05,3.1,0xd8d2c4,{pitch:p});letters(y,'HELP',0,6.24+2.27*.5+.42,2.05,2.6,p);},'paint');
    for(const m of mark.children.slice())h.outside.add(m);
   }
   for(const [i,[u,v]] of h.loot.entries())if(i<3)this.stash(h.x+h.sign*u,h.z+h.sign*v,h);
  }
  // Street lamps along the ring and the inner streets.
  for(const name of ['Millbrook Ring','Elm Street','Chapel Street'])
   Roads.walk(Roads.byName(name),29,(x,z,yaw,t)=>{
    const s=(t/29|0)%2?1:-1,a=x+cos(yaw)*6.4*s,b=z-sin(yaw)*6.4*s;
    if(roadDist(a,b)>5.6&&this.valid(a,b,.6))this.post(a,b,yaw-s*PI/2);
   },9);
  this.sign('MILLBROOK','Pop. 1,204',-632,352,-.5);
  // Water tower on the green.
  const [wx,wz]=[-700,372];
  if(roadDist(wx,wz)>5)for(let i=0,x=wx,z=wz;i<40;i++,x=wx+sin(i*2.4)*i*1.2,z=wz+cos(i*2.4)*i*1.2){
   if(roadDist(x,z)<8||!this.valid(x,z,4))continue;
   const y=at(x,z);
   for(const a of [-1,1])for(const b of [-1,1]){y.tube([a*2.3,0,b*2.3],[a*1.7,9,b*1.7],.16,.14,steel,6);this.solid(x+a*2.3,z+b*2.3,.25,.25);}
   for(const h of [3,6]){for(const s of [-1,1]){y.box(0,h,s*2.1,4.2,.1,.1,steel);y.box(s*2.1,h,0,.1,.1,4.2,steel);}}
   y.cyl(0,9,0,2.5,2.9,.8,0xa9b7bd,16);y.cyl(0,9.8,0,2.9,2.9,3.2,0xb7c5cb,16);y.cyl(0,13,0,3,.3,1.5,0x8d3b30,16);y.lump(0,13.05,0,2.7,1.3,2.7,1);
   y.box(0,11.4,2.92,3.2,.5,.08,red);y.ball(0,14.7,0,.16,.16,.16,0xff4030,{lit:true,shade:2});
   break;
  }
  // A barricade that did not hold, on the way out of town.
  const by=[-652,404];
  for(let i=0;i<4;i++){const x=by[0]+rnd(-3,3),z=by[1]+i*2.2;if(roadDist(x,z)>4.6&&this.valid(x,z,.9)){Props.sawhorse(at(x,z,rnd(-.4,.4)));}}
 };

 P.mall=function(at){
  const X=-720,Z=-434,W=33,D=21,H=5.4,solids=[],loot=[],lamps=[];
  const S=(...a)=>solids.push(a); // u,v, half sizes, name and kind if it can be searched ('' never)
  // The user's furniture and shop fittings: [model,u,y,v,yaw,scale,tilt].
  const things=[],put=(n,u,v,yaw=0,y=.06,k=1,tilt=0)=>things.push([n,u,y,v,yaw,k,tilt]);
  // Outer walls with a south portal and drive-in side gates (6 m).
  S(0,-D,W,.35);
  for(const s of [-1,1]){S(s*(W+3.6)/2,D,(W-3.6)/2,.35);for(const [v,d] of [[-11.5,9.5],[12.5,8.5]])S(s*W,v,.35,d);}
  const facade=0xb9ada0,band=0x8b3a30;
  const outside=bake(y=>{
   y.box(0,H/2,-D,W*2+.7,H,.7,facade);
   for(const s of [-1,1]){
    y.box(s*(W+3.6)/2,H/2,D,W-3.6,H,.7,facade);
    for(const [v,d] of [[-11.5,19],[12.5,17]])y.box(s*W,H/2,v,.7,H,d,facade);
    y.box(s*W,H-.6,1,.7,1.2,6,facade);y.box(s*(W+.4),3.4,1,.1,.5,6.4,band);
   }
   y.box(0,H-.35,D+.38,W*2+.8,.7,.1,band);y.box(0,.35,D+.38,W*2+.8,.7,.1,0x6d665e);
   for(const s of [-1,1])y.box(s*(W+.38),H-.35,0,.1,.7,D*2,band);
   // Roof with parapet, skylight over the concourse, plant and a cry for help.
   y.box(0,H+.1,0,W*2+.4,.24,D*2+.4,0x4a4d50);
   for(const s of [-1,1]){y.box(0,H+.5,s*D,W*2+.7,.8,.5,facade,{shade:.9});y.box(s*W,H+.5,0,.5,.8,D*2,facade,{shade:.9});y.box(0,H+.95,s*D,W*2+.8,.12,.62,snow);y.box(s*W,H+.95,0,.62,.12,D*2,snow);}
   y.box(0,H+.7,1,W*1.55,.9,5.2,0x6f7a80);
   for(let i=-8;i<=8;i++)y.box(i*3,H+1.2,1,2.6,.08,4.6,i%5===2?0x1a2836:0xe6a95c,{lit:true,shade:i%5===2?.7:.5});
   for(const [a,b,k] of [[-26,-14,0],[-14,-15,1],[22,-13,2],[27,14,1],[-25,14,2]]){
    y.box(a,H+1,b,3.4,1.6,2.6,0x8e969b);y.cyl(a,H+1.8,b,.9,.9,.25,0x5c6469,12);y.lump(a,H+1.75,b+.4,1.7,.4,1,k);}
   for(const [a,b,r] of [[-30,-5,2.4],[14,-18,3],[-8,17,3],[30,7,2],[10,14,2.2]])y.lump(a,H+.2,b,r*1.4,.4,r,1);
   // Portal: glass front between brick piers, canopy and lit name board.
   for(const s of [-1,1]){y.box(s*4.4,3.8,D+1,1.6,7.6,2.4,brick);y.lump(s*4.4,7.55,D+1,.95,.3,1.3,1);}
   y.box(0,6.1,D+.8,8,2.6,1.4,brick,{shade:.9});y.box(0,3.9,D+2,10.4,.3,3.6,dark);y.lump(0,4,D+2,5.4,.32,1.9,2);
   for(let i=-2;i<=2;i++)y.box(i*1.7,3.72,D+2.4,.5,.04,.5,0xffe2b0,{lit:true,shade:1.8});
   for(const s of [-1,1])for(let i=0;i<5;i++){
    const u=s*(8.5+i*5);
    y.box(u,1.95,D+.4,3.6,2.5,.08,i%3===1?warm:0x1a2836,{lit:true,shade:i%3===1?1:.8});
    if(i%2===0)for(let q=0;q<4;q++)y.box(u,1.1+q*.55,D+.5,3.9,.26,.07,wood,{roll:rnd(-.08,.08)});
   }
   for(const [u,r] of [[-28,2.6],[-13,3],[15,2.7],[29,2.4]])y.lump(u,-.05,D+1.2,r,.6,1,1);
  });
  for(const m of bake(y=>{y.box(2,H+.25,-12.2,26,.05,9,0x3a3d40);letters(y,'HELP',2,H+.32,-12.2,7.4);},'paint').children.slice())outside.add(m);
  const board=textPlane('PINE RIDGE MALL',9.4,1.9,{bg:'#5e1712',fg:'#ffe9c4',glow:1.35,size:.6});board.position.set(0,6.15,D+1.56);outside.add(board);
  for(const [t,u,bg] of [['CINEMA 4',-22,'#1f2f52'],['FOOD COURT',22,'#29482f']]){const p=textPlane(t,7,1.1,{bg,fg:'#ffe9c4',glow:1.1});p.position.set(u,4.05,D+.48);outside.add(p);}

  const L=[[-26.4,'TOYS','#7a2c6d'],[-13.2,'SPORT & GUNS','#3a4a2c'],[0,'CINEMA','#1f2f52'],[13.2,'FASHION','#6d2c3a'],[26.4,'BOOKS','#5a4326']];
  const inside=bake(y=>{
   const F=.06;
   y.box(0,-.2,0,W*2,.5,D*2,0xb9b0a2);
   // Terrazzo: large checks in the concourse, own floor in every shop.
   for(let i=-16;i<16;i++)for(let j=-4;j<5;j++)if((i+j)%2===0)y.box(i*2+1,F-.005,j*1.78+1,1.98,.02,1.76,0x8f8577);
   const floors=[0x4d7ba0,0x6b5b45,0x3a2230,0xc7b7a6,0x7a5636,0xb5493a,0xdfe8e4,0x59616b,0x77736a];
   for(let i=0;i<5;i++)y.box((i-2)*13.2,F-.004,-14,13,.02,13.8,floors[i]);
   for(const [i,u] of [[5,-26.4],[6,-13.2],[7,13.2],[8,26.4]])y.box(u,F-.004,15,13,.02,11.8,floors[i]);
   // Full height far walls, cut near walls.
   const wall=(x,z,w,d,h,c=cream)=>{y.box(x,h/2,z,w,h,d,c);y.box(x,h+.03,z,w+.06,.08,d+.06,h<2?0x55483f:0x8b3a30);};
   wall(0,-D+.1,W*2,.4,4.6);wall(-W+.1,-11.5,.4,19,4.6);wall(-W+.1,12.5,.4,17,4.6);
   for(const s of [-1,1])wall(s*(W+3.6)/2,D,W-3.6,.4,.55);wall(W,-11.5,.4,19,.55);wall(W,12.5,.4,17,.55);
   for(const u of [-19.8,-6.6,6.6,19.8]){wall(u,-14,.3,14,1.15);S(u,-14,.15,7);y.box(u,1.6,-7,.55,3.2,.55,0x9a8f80);y.box(u,3.25,-7,.7,.16,.7,band);}
   for(const u of [-19.8,-6.6,6.6,19.8]){wall(u,15,.3,12,1.15);S(u,15,.15,6);y.box(u,1.2,9,.55,2.4,.55,0x9a8f80);y.box(u,2.45,9,.7,.16,.7,band);S(u,9,.28,.28);S(u,-7,.28,.28);}
   // Shop fronts: counters and grilles, half raised, leave wide openings.
   for(let i=0;i<5;i++)for(const s of [-1,1]){const u=(i-2)*13.2+s*4.6;y.box(u,.42,-7,3.2,.84,.28,0x6d665e);y.box(u,.88,-7,3.3,.08,.4,0xd8cfbd);S(u,-7,1.6,.2);}
   for(const u of [-26.4,-13.2,13.2,26.4])for(const s of [-1,1]){y.box(u+s*4.6,.42,9,3.2,.84,.28,0x6d665e);y.box(u+s*4.6,.88,9,3.3,.08,.4,0xd8cfbd);S(u+s*4.6,9,1.6,.2);}
   const shelf=(x,z,w,d,h,cs)=>{
    y.box(x,h/2,z,w,h,d,0x6b6258);S(x,z,w/2,d/2);
    const long=w>d,n=Math.max(2,Math.round((long?w:d)/.5));
    for(let r=0;r*.5+.35<h+.2;r++)for(let i=0;i<n;i++){if(rnd()<.28)continue;const t=((i+.5)/n-.5)*(long?w:d)*.96;
     y.box(x+(long?t:0),r*.5+.34,z+(long?0:t),long?.36:d+.1,rnd(.18,.34),long?d+.1:.36,choose(cs));}
   };
   const bright=[0xd9423a,0x3a7fd9,0xf0c23a,0x4fae5a,0xe07ab8,0xf0ece0],paper=[0x8c3b32,0x35566e,0xb99b54,0x4f6b4a,0xd9d0ba];
   // Toys.
   for(const v of [-17,-13.4])for(const u of [-29.6,-23.4])shelf(u,v,4,.7,1.25,bright);
   y.ball(-26.4,1.1,-18.8,.75,.95,.7,0xa8703f);y.ball(-26.4,2.25,-18.7,.55,.55,.5,0xa8703f);for(const s of [-1,1])y.ball(-26.4+s*.42,2.65,-18.8,.2,.2,.14,0x8a5a32);S(-26.4,-18.8,.8,.7);
   // Sport & guns: rack on the far wall, glass counter.
   for(let i=0;i<9;i++){y.box(-17.4+i*1.05,2.3,-20.6,.12,1.5,.1,0x2a2c2e,{roll:.12});y.box(-17.4+i*1.05,1.45,-20.58,.16,.5,.12,wood,{roll:.12});}
   y.box(-13.2,2.3,-20.75,10.6,2.2,.08,0x5b4a38);
   y.box(-13.2,.5,-17.2,7,1,.8,0x4a5a63);y.box(-13.2,1.03,-17.2,7,.06,.8,0x9fc4d6);S(-13.2,-17.2,3.5,.4);
   shelf(-17.8,-11.5,.7,3.4,1.2,[0x4d5a42,0x6b5b45,0xc7662a]);
   // Cinema: rows of seats before a glowing screen.
   y.box(0,2.75,-20.7,9.6,3,.06,0xbfd6ea,{lit:true,shade:.75});y.box(0,2.75,-20.74,10.2,3.5,.05,dark);
   for(let r=0;r<4;r++)for(let i=-4;i<=4;i++){if(i===0)continue;const u=i*1.12,v=-16.6+r*2;y.box(u,.35,v,.8,.45,.7,0x7d1f27);y.box(u,.85,v+.36,.8,.8,.16,0x8f2a30);}
   for(let r=0;r<4;r++)for(const s of [-1,1])S(s*2.8,-16.5+r*2,2.1,.42);
   // Fashion: racks and mannequins that look like more visitors.
   for(const [u,v] of [[9.4,-17],[16.8,-17],[9.4,-12],[16.8,-12]]){y.box(u,1.35,v,2.6,.06,.06,steel);for(const s of [-1,1])y.box(u+s*1.25,.7,v,.06,1.4,.5,steel);for(let i=0;i<9;i++)y.box(u-1.05+i*.26,.95,v,.09,.75,.5,choose([0x3a4a5e,0x7d2f3a,0xb9a98c,0x2f4d3a,0x26262a]));S(u,v,1.35,.3);}
   for(const [u,v] of [[12.2,-9.2],[14.3,-9.4],[13.2,-14.6]]){y.cyl(u,.1,v,.32,.32,.12,0xe8e2d6,10);y.cyl(u,.2,v,.12,.14,.75,0xe2d3c0,7);y.cyl(u,.92,v,.2,.26,.62,choose([0x7d2f3a,0x2b4a6a,0xc4a24a]),8);y.ball(u,1.75,v,.14,.18,.15,0xe2d3c0);S(u,v,.3,.3);}
   // Books.
   for(const u of [22.4,25,27.6,30.2])shelf(u,-14.6,.7,6,1.35,paper);
   // Diner, pharmacy, electronics, and the camp of the last survivors.
   for(const [u,v] of [[-29.6,13],[-25,13],[-29.6,17.4],[-25,17.4]]){y.cyl(u,.05,v,.1,.1,.75,steel,6);y.cyl(u,.78,v,.8,.8,.07,0xd8cfbd,12);for(const s of [-1,1])put('chair',u+s*1.12,v+s*.08,-s*(PI/2-.2));S(u,v,1.5,.6);}
   for(const v of [13,17])shelf(-13.2,v,7,.7,1.1,[0xf0f0ec,0x6fb58a,0xd85a52,0x7fb0d8]);
   y.box(-9.6,1.5,20.3,1.2,.36,.06,0x44d07a,{lit:true,shade:1.6});y.box(-9.6,1.5,20.3,.36,1.2,.06,0x44d07a,{lit:true,shade:1.6});
   for(const v of [12.6,16.6])for(let i=0;i<5;i++){const u=9.4+i*1.8;y.box(u,.4,v,1.4,.8,.6,0x4b4f55);y.box(u,1.2,v-.1,1.3,.8,.1,dark);y.box(u,1.2,v-.04,1.16,.66,.03,choose([0x6fa8d8,0x9ab7c8,0x26323c]),{lit:true,shade:rnd(.4,1.4)});}
   for(const v of [12.6,16.6])S(13,v,4.3,.35);
   for(let i=0;i<4;i++){const u=22.6+i*2.4;y.box(u,.18,18.6,1.1,.3,2.1,0x8c8f86);y.box(u,.38,18.2,1.05,.12,1.4,choose([0x3d5a78,0x7a3b32,0x4c6b4e]));y.box(u,.4,19.4,.8,.16,.4,0xe8e6dc);}
   y.box(30.2,.6,12,1.6,1.2,2.4,0x4d5a42);S(30.2,12,.8,1.2);
   y.root.makeTranslation(24.6,.05,13.8);fire(y,.8,{x:X,y:ground(X,Z),z:Z});y.root.identity();S(24.6,13.8,.35,.35);
   letters(y,'HELP',26.4,.09,10.9,1.5);
   // Concourse: dry fountain with the tree nobody took down, benches, kiosks.
   y.cyl(0,0,1,3.4,3.4,.55,0xa79c8c,22);y.cyl(0,.5,1,3,3,.08,0x54707e,22);y.cyl(0,.5,1,1.3,1.1,.5,0xa79c8c,14);
   y.root.makeTranslation(0,.95,1);pine(y,5.4,true);y.root.identity();S(0,1,3.1,2.4);S(0,1,2.4,3.1);
   for(const u of [-24,-14,14,24]){
    y.box(u,.4,1,2.6,.8,1.4,0x8a7a66);for(let i=0;i<5;i++)rnd();put('palm',u-.62,1,u,.8,.9);put(u<0?'pepper':'aloe',u+.15,1.1,1,.8,.95);put('palm',u+.75,.95,u+2,.8,.72);S(u,1,1.3,.7);
    for(const s of [-1,1]){y.box(u,.45,1+s*1.35,2.2,.1,.5,wood);y.box(u,.22,1+s*1.35,1.8,.4,.1,steel);}S(u,1,1.1,1.6);
   }
   for(const [u,v,c] of [[-8.6,5.2,0x2f5a6e],[8.8,-3.6,0x8f3a2e]]){y.box(u,.5,v,2.6,1,1.8,c);y.box(u,1.04,v,2.8,.08,2,0xe4dccb);for(const a of [-1,1])for(const b of [-1,1])y.box(u+a*1.2,1.6,v+b*.8,.07,1.1,.07,steel);S(u,v,1.35,.95);}
   // Shopping trolleys pushed into a barricade at the south door.
   for(const [u,v,a] of [[-3,18.4,.3],[-1.9,18.9,-.5],[2.6,18.3,1.2],[3.1,16.8,.2],[-3.2,16.6,-.9]]){
    put('cart',u,v,a+PI/2);S(u,v,.42,.42);
   }
   // More trolleys, dropped where people ran; one on its side.
   for(const [u,v,a] of [[-7.4,-4.6,.5],[10.6,5.4,2.2],[-19.4,-5.2,1.3],[22.2,6.6,-.7],[-29.2,-9.9,2.8]]){put('cart',u,v,a);S(u,v,.42,.42,'');}
   put('cart',-10.4,7.2,.8,.36,1,-PI/2);S(-10.4,7.2,.5,.5,'');
   // Tills inside the shops.
   for(const [u,v,a] of [[-30.4,-9.1,0],[17.3,-9,0],[30.3,-9,0],[-9.3,11,PI]]){put('checkout',u,v,a);S(u,v,1.3,.6,'Kasse','kitchen');}
   // Ticket machines before the cinema.
   for(const u of [-5.3,-4.2,4.2,5.3]){put('ticket',u,-6.32);S(u,-6.32,.36,.46,u<0?'Automat':'','shelf');}
   // Two places to sit in the concourse, with what is left of the plants.
   put('sectional',-19,1.1);S(-19,.62,1.4,.42,'Sofa','cloth');S(-17.95,1.45,.42,.5,'');
   put('cozy',19,.5);S(19,.5,1.1,.5,'Sofa','cloth');put('beige',17.1,2.1,PI/2-.3);S(17.1,2.1,.45,.45,'');put('lounge',20.9,2.1,-PI/2+.3);S(20.9,2.1,.42,.42,'');
   put('twigs',-16.9,.3,.4);put('bouquet',21,.5,-.4);
   // A corner to read in, a chair to try shoes on, the survivors' own living room.
   put('wing',24.2,-18.9,.35);put('beige',26.6,-19,-.3);put('bouquet',25.4,-19.7);S(24.2,-18.9,.44,.44,'');S(26.6,-19,.5,.4,'');
   put('lounge',10.2,-9.2,.3);S(10.2,-9.2,.4,.4,'');
   put('leather',24.6,11.7,.06);S(24.6,11.7,1.1,.46,'Sofa','cloth');put('wing',27.1,13.4,-PI/2-.2);S(27.1,13.4,.44,.44,'');
   // Blood, paper and fallen panels: something happened here.
   for(let i=0;i<46;i++)y.box(rnd(-31,31),F+.012,rnd(-6,8),rnd(.2,.45),.01,rnd(.25,.4),choose([0xe9e4d8,0xcfc8b8,0xb8b0a0]),{yaw:rnd(0,6)});
   for(let i=0;i<14;i++){const u=rnd(-30,30),v=rnd(-6,18);y.cyl(u,F+.008,v,rnd(.3,.95),rnd(.3,.9),.012,0x4d0e0c,9);}
   // Festoon lights along the concourse.
   for(const v of [-6.4,8.4])for(let i=-15;i<=15;i++)y.ball(i*2.1,2.9+.22*abs(sin(i*1.6)),v,.075,.075,.075,i%6===3?0x3a3027:0xffc76a,{lit:true,shade:i%6===3?1:1.9});
  },true);
  for(const [u,t,bg] of L){const p=textPlane(t,t.length>8?7.4:5,1,{bg,fg:'#fff1d2',glow:1.4});p.position.set(u,t==='CINEMA'?4.85:3.95,-D+.36);inside.add(p);}
  for(const [u,t,bg] of [[-26.4,'DINER','#7a231c'],[-13.2,'PHARMACY','#1f5a3c'],[13.2,'ELECTRONICS','#28384e'],[26.4,'STORAGE','#4a463c']]){
   const p=textPlane(t,5.2,1,{bg,fg:'#fff1d2',glow:.9});p.rotation.x=-PI/2;p.position.set(u,.085,7.6);inside.add(p);}
  if(typeof Autos!=='undefined'&&Autos.on)for(const m of Autos.set(things))inside.add(m);
  // Shadow casters: near walls and a roof with the skylight left open.
  for(const s of [-1,1])shade(inside,s*(W+3.6)/2,2.4,D,W-3.6,4.8,.4);
  shade(inside,W,2.4,-11.5,.4,4.8,19);shade(inside,W,2.4,12.5,.4,4.8,17);
  shade(inside,0,5,-12,W*2,.2,18);shade(inside,0,5,13,W*2,.2,16);
  for(const u of [-24,-14,0,14,24])lamps.push([u,u?3:4.6,u?1:4.4]);
  for(const u of [-26.4,-13.2,0,13.2,26.4])lamps.push([u,2.8,-13]);
  for(const u of [-26.4,-13.2,13.2,26.4])lamps.push([u,2.6,14.6]);
  loot.push([-26.4,-11],[-10,-19],[0,-9],[13.2,-19],[31.4,-18],[-31.6,19.4],[-17.4,15],[17.8,14.6],[28.6,14.6],[22,15.6],[-28,4.6],[28,-3.6]);
  const hall=this.hall({x:X,z:Z,hw:W,hd:D,name:'PINE RIDGE MALL',open:true,crowd:26,
   doors:[[0,D,0,1],[-W,1,-1,0],[W,1,1,0]]},outside,inside,solids,lamps,loot);
  this.gifts=[{id:'quick',x:X-13.2,z:Z-15.4,home:hall,y:hall.floor,name:'SCHNELLLADER',text:'Schnelllader gefunden · Nachladen doppelt so schnell'}];
  // Car park: lamps, trolley bays and rows of cars nobody came back for.
  for(const [x,z] of [[-752,-384],[-752,-352],[-688,-384],[-688,-352]]){this.post(x,z,x<-720?PI/2:-PI/2);}
  for(let j=-1;j<=2;j++)for(let i=-18;i<=18;i++)for(const s of [-1,1]){
   const u=i*2.9,v=-8.5+j*17+s*2.7;
   if(abs(u)<7||abs(u)>50||v<-31||v>32||rnd()<.6)continue;
   const x=-720+u,z=-379+v,yaw=(s>0?0:PI)+(rnd()<.14?rnd(-.5,.5):rnd(-.04,.04));
   if(!this.valid(x,z,1.6))continue;
   const kind=choose([0,0,1,1,2,4]),paint=choose(Props.carColors),deep=rnd(.35,1.25),open=rnd()<.12;
   if([[-698,-371,8],[-757,-362,5.6],[-757,-352,5.6],[-664,-368,8]].some(([a,b,r])=>hypot(x-a,z-b)<r))continue; // the buses and the van
   if(this.spare(x,z,yaw,kind,paint,deep,.16))continue;
   this.wreckCar(at,x,z,yaw,-.04,kind,paint,deep,open);
   block(this,x,z,yaw,4.4,.95);
  }
  for(const [x,z] of [[-734,-368],[-706,-394]]){const y=at(x,z);y.box(0,1.1,0,2.4,.06,5,0x4b6a7a);for(const a of [-1,1])for(const b of [-1,1])y.box(a*1.1,.55,b*2.3,.07,1.1,.07,steel);for(let i=0;i<4;i++)rnd();if(this.lot&&Autos.D.cart)for(const s of [-1,1])for(let i=0;i<(s<0?5:3);i++)this.lot.add('cart',x+s*.55,z-1.7+i*.42,PI/2,{snow:0,pose:{top:false}});y.lump(0,1.12,0,1.3,.2,2.6,1);this.solid(x,z,1.2,2.5);}
  if(this.lot)this.lot.add('bus',-698,-371,1.2,{snow:1});else bus(at(-698,-371,1.2));
  // Two big ones with the keys in them.
  this.parked.push({kind:'van',x:-757,z:-362,yaw:0,paint:0,snow:.6,street:true},{kind:'bus',x:-664,z:-368,yaw:PI,paint:0,snow:.5,street:true});
  block(this,-698,-371,1.2,10.4,1.25);
  this.sign('PINE RIDGE MALL','← Eingang',-711,-335,-.4);
 };

 // Hidden under a mound in the hunter woods. No road sign, no lit window.
 P.bunker=function(){
  const s=site('bunker'),W=5,D=4,solids=[];
  const outside=bake(y=>{
   y.lump(0,-.6,-1.9,9.4,4.5,6.2,1);y.lump(-4.6,-.3,.9,3.6,3,3.6,2);y.lump(4.8,-.3,.7,3.4,2.8,3.7,0);
   for(const [a,b,r] of [[-7,-4,2.2],[7.4,-3.6,2],[-8,1.6,1.7],[8,2.4,1.6],[-4,4.8,1.3],[4.4,4.9,1.2]])y.lump(a,-.2,b,r*1.3,r*.62,r,1);
   for(const [a,b,c] of [[-6.4,3.4,.9],[6.6,-5.6,1.2],[2.9,5.7,.6]])y.ball(a,.3,b,c,c*.7,c*.8,0x6d7277);
   // Concrete mouth with a steel blast door, half open.
   for(const k of [-1,1]){y.box(k*1.6,1.35,5,.5,2.7,3.4,concrete);y.lump(k*1.6,2.65,5,.4,.25,1.8,1);}
   y.box(0,2.6,4.6,3.6,.45,2.8,concrete);y.lump(0,2.75,4.4,1.9,.35,1.5,2);
   y.box(-.95,1.2,6,.14,2.2,1.5,0x4d5a42);y.cyl(-.8,1.1,6.4,.2,.2,.1,0x9a3a2c,8);
   y.box(0,1.2,3.6,2.4,2.4,.1,0x0b0d0e);
   y.box(.95,1.75,6.72,.42,.3,.04,0xb98a2c);
   for(const [a,b] of [[-3,-2.4],[2.6,-1.6]]){y.cyl(a,2.6,b,.16,.16,1.6,steel,8);y.cyl(a,4.15,b,.3,.12,.24,steel,8);}
   y.tube([3.8,2,-2.8],[3.8,8.4,-2.8],.04,.02,steel,5);y.ball(3.8,8.4,-2.8,.07,.07,.07,0xff3020,{lit:true,shade:1.6});
  });
  const S=(a,b,w,d)=>solids.push([a,b,w,d]);
  S(0,-D-1,W+2,1);S(-W-1,0,1,D+.4);S(W+1,0,1,D+.4);for(const k of [-1,1])S(k*3.9,D+.9,2.75,.9);for(const k of [-1,1])S(k*1.6,5.2,.25,1.6);
  const cans=[0xb0402f,0xc9a14a,0x5f7f58,0x9aa3a8,0x3f617d];
  const inside=bake(y=>{
   y.box(0,-.2,0,W*2,.5,D*2+.4,0x5d6163);
   for(let i=-4;i<5;i++)y.box(i*1.1,.052,0,.03,.01,D*2,0x4a4e50);
   y.box(0,1.25,-D+.1,W*2,2.5,.3,0x868c8c);y.box(-W+.1,1.25,0,.3,2.5,D*2,0x868c8c);
   y.box(0,1.05,-D+.27,W*2-.4,.12,.03,0x4d5a42);y.box(-W+.27,1.05,0,.03,.12,D*2-.4,0x4d5a42);
   y.box(W-.1,.25,0,.3,.5,D*2,0x868c8c);for(const k of [-1,1])y.box(k*3,.25,D,4,.5,.3,0x868c8c);
   // Bunks, tins to the ceiling, a radio that still hums, rifles, a county map.
   for(const h of [.45,1.45]){y.box(3.4,h,-3.1,2.4,.12,1.2,steel);y.box(3.4,h+.14,-3.1,2.3,.16,1.1,0x59664c);y.box(4.3,h+.27,-3.1,.45,.14,.8,0xd9d4c4);}
   for(const a of [2.25,4.55])for(const b of [-2.55,-3.65])y.box(a,.9,b,.07,1.8,.07,steel);S(3.4,-3.1,1.25,.65);
   y.box(-4.45,1.05,.4,.55,2.1,5,0x4a4038);S(-4.45,.4,.35,2.5);
   for(let r=0;r<4;r++)for(let i=0;i<14;i++)if(rnd()<.85)y.cyl(-4.25+rnd(-.05,.05),.28+r*.5,-1.9+i*.35,.13,.13,.26,choose(cans),7);
   y.box(-1.2,.75,-3.3,2.6,.08,.95,wood);for(const a of [-2.35,-.05])y.box(a,.36,-3.3,.08,.72,.8,wood);S(-1.2,-3.3,1.35,.5);
   y.box(-1.7,1.02,-3.45,.9,.44,.4,0x39423c);y.box(-1.85,1.06,-3.24,.36,.16,.02,0xffb35a,{lit:true,shade:1.5});y.cyl(-1.45,1,-3.24,.05,.05,.06,0xd8d8d0,6);
   y.box(-.6,1.75,-3.72,1.5,1,.03,0xcfc4a2);for(const [a,b] of [[-1,1.9],[-.4,1.6],[-.2,2]])y.box(a,b,-3.7,.07,.07,.02,red);
   for(let i=0;i<4;i++){y.box(1+i*.26,1.55,-3.7,.07,1.1,.07,dark,{roll:.05});y.box(1+i*.26,1.02,-3.69,.1,.3,.08,wood);}
   for(let i=0;i<5;i++){const a=3.6+(i%3)*.62,b=1.9+floor(i/3)*.7;y.box(a,.25+(i>3?.5:0),b,.56,.42,.6,0x5a6a3e);y.box(a,.25+(i>3?.5:0),b+.31,.3,.1,.01,0xd8c87a);}S(4.1,2.2,.95,.75);
   y.box(0,2.3,-3.66,1.6,.08,.12,0xffe2b0,{lit:true,shade:1.6});
   y.cyl(1.2,.05,1.2,.28,.28,.5,0x8a3a2c,8);y.box(1.2,.62,1.2,.7,.06,.7,wood);S(1.2,1.2,.34,.34);
  },true);
  for(const [x,z,w,d] of [[W,0,.3,D*2],[-3,D,4,.3],[3,D,4,.3]])shade(inside,x,1.25,z,w,2.5,d);shade(inside,0,2.6,0,W*2,.2,D*2);
  const h=this.hall({x:s.x,z:s.z,hw:W,hd:D+.15,name:'BUNKER',doors:[[0,D,0,1]]},outside,inside,solids,[[0,2.1,-3.2],[-1.8,1.2,-2.8],[2.4,1.9,1]],[[-2.6,-1.2],[-3,2.6],[2.8,-.9],[2.4,3]]);
  this.gifts.push({id:'drum',x:s.x+.2,z:s.z-1.6,home:h,y:h.floor,name:'TROMMELMAGAZIN',text:'Trommelmagazin gefunden · 60 Schuss statt 30'});
  // Clues for those who leave the trail: a chair, tins on a wire, stacked wood.
  const y=this.places.at;
  const bins=this.lot&&Autos.D.bin?[]:[[-9,9,Props.trashCans,2]];if(!bins.length)for(const k of [0,1])this.lot.add('bin',s.x-9+k*.8,s.z+9,k*2,{snow:.8,pose:{top:false}});
  for(const [a,b,fn,...r] of [[9,8,Props.woodpile,2.2],...bins])if(this.valid(s.x+a,s.z+b,1.2)){fn(y(s.x+a,s.z+b,rnd(0,6)),...r);this.solid(s.x+a,s.z+b,.9,.6);}
 };

 P.lookout=function(){
  const s=site('tower'),H=11.2,x=s.x,z=s.z,y0=ground(x,z);
  const g=bake(y=>{
   for(const a of [-1,1])for(const b of [-1,1]){y.tube([a*3,0,b*3],[a*2.1,H,b*2.1],.2,.17,wood,6);y.cyl(a*3,0,b*3,.42,.4,.3,concrete,8);}
   for(let k=0;k<3;k++){
    const h0=.4+k*3.6,h1=h0+3.5,r0=3-.9*h0/H,r1=3-.9*h1/H;
    for(const q of [-1,1]){
     y.tube([-r0,h0,q*r0],[r1,h1,q*r1],.07,.07,wood,5);y.tube([r0,h0,q*r0],[-r1,h1,q*r1],.07,.07,wood,5);
     y.tube([q*r0,h0,-r0],[q*r1,h1,r1],.07,.07,wood,5);y.tube([q*r0,h0,r0],[q*r1,h1,-r1],.07,.07,wood,5);
     y.box(0,h1,q*r1,r1*2,.14,.14,wood);y.box(q*r1,h1,0,.14,.14,r1*2,wood);
    }
   }
   // Zigzag stairs inside the frame.
   for(let k=0;k<3;k++)for(let i=0;i<13;i++){
    const t=i/12,d=k%2?-1:1;
    y.box((t-.5)*3*d,.3+k*3.65+t*3.5,k%2?.8:-.8,.3,.07,1.1,0x7d5b42);
   }
   // Deck with railing and the low half of the cabin.
   y.box(0,H,0,6.4,.22,6.4,0x7d5b42);for(let i=-7;i<=7;i++)y.box(i*.42,H+.115,0,.38,.03,6.3,0x8a674c,{shade:.85+.1*((i*7)%3)});
   for(const q of [-1,1]){for(const h of [.55,1]){y.box(0,H+h,q*3.1,6.3,.07,.08,wood);y.box(q*3.1,H+h,0,.08,.07,6.3,wood);}for(let i=-3;i<=3;i++){y.box(i,H+.55,q*3.1,.09,1,.09,wood);y.box(q*3.1,H+.55,i,.09,1,.09,wood);}
    y.lump(q*2.9,H+.05,rnd(-1,1),.4,.2,1.6,1);}
   y.box(-1.9,H+.55,-2.2,1.5,.08,.7,wood);y.box(-1.9,H+.75,-2.2,.4,.3,.3,0x39423c);y.cyl(-1.4,H+.6,-2.2,.18,.18,.07,0xc9a14a,10);
   y.box(2,H+.3,-2.2,.9,.4,.9,0x5a6a3e);
  });
  // Roof and window band: hidden while the player stands up here.
  const top=bake(y=>{
   for(const a of [-1,1])for(const b of [-1,1])y.box(a*2.2,H+1.5,b*2.2,.16,2.8,.16,wood);
   for(const q of [-1,1]){
    y.box(0,H+.7,q*2.2,4.4,1.1,.1,0x5f7466);y.box(q*2.2,H+.7,0,.1,1.1,4.4,0x5f7466);
    y.box(0,H+1.8,q*2.2,4.2,1,.05,q>0?warm:0x1a2836,{lit:q>0,shade:1.2});y.box(q*2.2,H+1.8,0,.05,1,4.2,q>0?warm:0x1a2836,{lit:q>0,shade:1.2});
    for(let i=-1;i<=1;i++){y.box(i*1.1,H+1.8,q*2.24,.07,1.1,.07,wood);y.box(q*2.24,H+1.8,i*1.1,.07,1.1,.07,wood);}
   }
   y.box(0,H+2.95,0,5.8,.16,5.8,0x3b3533);
   y.root.makeRotationY(PI/4);y.cyl(0,H+3,0,4.1,.15,1.5,0x3b3533,4);y.cyl(0,H+3.14,0,3.9,.2,1.5,snow,4);y.root.identity();
   y.tube([0,H+4.4,0],[0,H+6.6,0],.04,.03,steel,5);y.ball(0,H+6.6,0,.1,.1,.1,0xff3020,{lit:true,shade:2});
  });
  this.put(g,x,z,0,y0).userData.reach=30;this.put(top,x,z,0,y0).userData.reach=30;
  for(const a of [-1,1])for(const b of [-1,1])this.solid(x+a*3,z+b*3,.35,.35);
  this.perches.push({x,z,r:2.75,floor:y0+H+.13,top,name:'Lookout Hill'});
  this.homes.push([x,z,7,7,false]);
  this.lamps.push(new T.Vector3(x,.66,z+4.6));
  // Ranger's cabin at the foot, and a crate by the stove.
  this.sign('FIRE LOOKOUT','Lookout Trail',-256,762,-.6);
  this.stash(x-5.4,z+1);this.stash(x+5,z-4);
  const at=this.places.at;
  if(this.valid(x+9,z+3,1.6)){Props.shed(at(x+9,z+3,-.4),0x5e4a38);this.solid(x+9,z+3,1.6,1.4);}
  if(this.valid(x-8,z+4,1.4)){Props.picnic(at(x-8,z+4,.3));this.solid(x-8,z+4,1,.9);}
 };

 P.cemetery=function(at){
  const s=site('church'),x=s.x-13,z=s.z-3,y0=ground(x,z);
  const g=bake(y=>{
   const w=9,d=16,h=5;
   y.box(0,.25,0,w+.5,.5,d+.5,0x6b6863);y.box(0,h/2+.4,0,w,h,d,0xd9d6cc);
   for(let i=0;i<14;i++)for(const k of [-1,1])y.box(k*(w/2+.01),.8+i*.34,0,.02,.03,d,0xb8b4a8);
   for(const k of [-1,1]){y.box(k*2.55,h+2.05,0,6.2,.2,d+.7,0x3a3634,{roll:-k*.72});y.box(k*2.55,h+2.2,0,6.05,.2,d+.6,snow,{roll:-k*.72});}
   for(const e of [-1,1])for(let i=0;i<8;i++)y.box(0,h+.6+i*.45,e*(d/2-.06),w*(1-i/8.6),.46,.12,0xd9d6cc);
   for(const k of [-1,1])for(const v of [-5,-1.7,1.7,5]){y.box(k*(w/2+.03),2.7,v,.05,2.2,.95,0xff9d4a,{lit:true,shade:v===1.7?.25:1});y.box(k*(w/2+.06),2.7,v,.05,2.2,.07,dark);y.box(k*(w/2+.06),2.9,v,.05,.07,.95,dark);}
   // Steeple over the south porch, its bell gone quiet.
   y.box(0,4.2,d/2+1.4,3.4,8.4,3.2,0xd9d6cc);y.box(0,8.5,d/2+1.4,3.8,.25,3.6,0xb8b4a8);
   for(const a of [-1,1])for(const b of [-1,1])y.box(a*1.4,9.7,d/2+1.4+b*1.3,.3,2.3,.3,0xd9d6cc);
   y.cyl(0,9.2,d/2+1.4,.55,.25,.8,0x8a6a2c,10);
   y.root.makeRotationY(PI/4).setPosition(0,0,d/2+1.4);y.cyl(0,10.8,0,2.5,.08,4.6,0x3a3634,4);y.cyl(0,10.95,0,2.3,.06,4.3,snow,4);y.root.identity();
   y.box(0,15.9,d/2+1.4,.1,1.3,.1,dark);y.box(0,16.1,d/2+1.4,.7,.1,.1,dark);
   y.box(0,1.7,d/2+3.02,1.7,2.6,.08,0x5a2a20);y.box(0,1.7,d/2+3.07,.05,2.6,.03,dark);
   y.box(0,.25,d/2+3.7,3,.4,1.3,0x8b8e90);y.lump(-3.4,0,d/2+1.6,1.8,.7,1.6,1);y.lump(3.2,0,d/2+1.6,1.6,.6,1.6,2);
  });
  this.put(g,x,z,0,y0).userData.reach=36;this.solid(x,z,4.7,8.2);this.solid(x,z+9.5,1.8,1.7);
  this.homes.push([x,z,9,18,false]);this.lamps.push(new T.Vector3(x,.66,z+12));
  // Graves in loose rows; some lie open.
  for(let i=0;i<8;i++)for(let j=0;j<6;j++){
   const a=s.x+1+i*3.3+rnd(-.3,.3),b=s.z-14+j*5.2+rnd(-.3,.3);
   if(rnd()<.14||!this.valid(a,b,.8))continue;
   const y=at(a,b,rnd(-.1,.1)),k=floor(rnd(0,4)),c=choose([0x7b7f83,0x90938f,0x686d70]);
   if(k===3){y.box(0,.75,0,.14,1.5,.12,c);y.box(0,1,0,.8,.14,.12,c);}
   else{y.box(0,.45,0,.8,.9,.18,c,{pitch:rnd(-.14,.1)});if(k)y.cyl(0,.75,0,.4,.36,.2,c,8);y.lump(0,.88,0,.42,.13,.16,k);}
   if(rnd()<.18){y.box(0,.03,1.6,1.1,.06,2.1,0x1c1511);y.lump(1,-.05,1.6,.5,.5,1,k);for(const q of [-1,1])y.box(q*.6,.08,1.6,.12,.16,2.2,0x3a2a1e);}
   else y.lump(0,-.05,1.5,.55,.24,1,k);
   this.solid(a,b,.42,.16).low=.9;
  }
  for(let i=-9;i<=9;i++)for(const q of [-1,1]){
   const a=s.x+12+i*1.75,b=s.z+q*17.6;if(q>0&&abs(i)<2||!this.valid(a,b,.2))continue;
   const y=at(a,b);y.box(0,1.05,0,1.75,.06,.06,dark);y.box(0,.35,0,1.75,.06,.06,dark);for(let e=0;e<6;e++)y.box(-.75+e*.3,.65,0,.05,1.3,.05,dark);this.solid(a,b,.87,.08).low=1.3;
  }
  this.stash(s.x+4,s.z+9);this.stash(s.x+22,s.z-11);this.stash(x+7,z-6);
 };

 // Belly landing: sunk so far that the cabin floor lies level with the snow.
 // The wings are flat enough to climb; from there the player can drop into the
 // cabin where the roof is torn open (local z 1 to 7, +z = nose).
 P.airliner=function(s,yaw,P2,at){
  const SINK=.7,y0=ground(s.x,s.z)-SINK;
  this.clearWoods(s.x,s.z,27);
  this.lot.add('plane',s.x,s.z,yaw,{snow:0,pose:{y:y0,pitch:0,roll:0,top:false}});
  const wall=(u,w,h)=>{const [a,b]=P2(u,w);this.solid(a,b,h,h);};
  for(let w=8.8;w<18;w+=2.2)wall(0,w,1.5);wall(0,19.3,.8);
  for(let w=-1.1;w>-15;w-=2.2)wall(0,w,1.5);for(const w of [-16.2,-17.8,-19.4])wall(0,w,1);
  // Wing strips: distance from the axis, middle and half of the chord, height.
  for(const k of [-1,1])for(const [u,w,half,h] of [[3.1,2.2,4.4,2.6],[5,1.2,4.4,2.85],[7,-.4,3.6,3],[9,-1.4,2.9,3],[11,-2.6,2.5,3.05],[13,-3.6,2.2,3.1],[15,-4.7,1.9,3.2],[17,-5.9,1.6,3.4],[19,-7.2,1.3,3.6]]){
   const [a,b]=P2(k*u,w);this.top({x:a,z:b,yaw,hl:half,hw:1.1,h,y:y0});
   const n=Math.max(1,Math.round(half/.95));for(let i=0;i<n;i++)wall(k*u,w+(n>1?(i/(n-1)*2-1)*(half-.95):0),.82);
  }
  // Seats, luggage and a crate in the open cabin.
  const y=at(s.x,s.z,yaw);
  for(const w of [2.1,3.3,5.7])for(const u of w<3?[-1.1]:[-1.1,1.1]){y.box(u,.38,w,.95,.16,.5,0x27435c);y.box(u,.78,w-.24,.95,.72,.13,0x27435c,{pitch:-.15});y.box(u,1.08,w-.27,.5,.16,.14,0xb9c0c4,{pitch:-.15});}
  this.stash(...P2(.2,4.4));
  // The furrow it ploughed behind the tail.
  for(let i=0;i<26;i++){const w=-22-i*.9,q=i%2?1:-1,[a,b]=P2(q*rnd(2,3.4),w);if(this.valid(a,b,.4)&&roadDist(a,b)>9)at(a,b,rnd(0,6)).lump(0,-.15,0,rnd(.8,1.7),rnd(.35,.85),rnd(.8,1.5),i%4?0:2);}
 };
 // A small airliner that did not make it to Bangor.
 P.crash=function(at){
  const s=site('plane'),white=0xdfe3e6,stripe=0x2f5f8a,yaw=PI/2-.32;
  const P2=(u,w)=>[s.x+u*cos(yaw)+w*sin(yaw),s.z-u*sin(yaw)+w*cos(yaw)];
  const big=this.lot&&Autos.D.plane; // the scanned airliner, 42 m long
  if(big)this.airliner(s,yaw,P2,at);else{
  const y=at(s.x,s.z,yaw);
  y.tube([0,1.5,-1],[0,1.35,9.4],1.55,1.5,white,14);y.tube([0,1.35,9.4],[0,.9,12.6],1.5,.35,white,14);
  y.box(0,2.2,10.4,1.7,.5,.5,0x142030,{pitch:.5});
  for(const k of [-1,1]){y.box(k*1.5,1.75,4,.06,.22,9,stripe);for(let i=0;i<9;i++)y.box(k*1.53,2,-.4+i*1.05,.04,.3,.32,i===3||i===6?0xffa64a:0x142030,{lit:i===3||i===6,shade:1.2});}
  y.box(5.6,1.25,3.4,8.6,.24,2.5,white,{roll:.09,yaw:.24});y.tube([5,.7,3],[5,.7,5.4],.55,.5,0x8e969b,10);
  y.box(-3.6,1.05,3,4.4,.24,2.4,white,{roll:-.2,yaw:-.3});
  y.lump(0,2.85,5,1.1,.35,4.6,1);y.lump(5.6,1.35,3.4,3.6,.25,1,0);y.lump(0,-.2,12.4,2.6,1.3,2,2);
  // Broken ring where the tail tore off.
  y.tube([0,1.5,-1.05],[0,1.5,-.98],1.3,1.3,0x17191b,14);
  for(let i=0;i<9;i++)y.box(sin(i*.7)*1.5,1.5+cos(i*.7)*1.5,-1.2,.3,.12,rnd(.4,1),white,{roll:-i*.7,shade:.8});
  const [tx,tz]=P2(3.4,-9.5),t=at(tx,tz,yaw+.5);
  t.tube([0,1.2,2],[0,1.7,-5],1.45,.6,white,12);t.tube([0,1.2,2.05],[0,1.2,2],1.25,1.25,0x17191b,12);
  t.box(0,4,-4.3,.2,4,1.9,stripe,{pitch:-.35});t.box(0,2.2,-4.6,5.4,.16,1.3,white);t.lump(0,2.6,-1,.9,.3,2.6,1);
  for(const [u,w,l] of [[0,1,1.5],[0,4,1.5],[0,7,1.5],[0,10,1.4],[3.4,-8.5,1.4],[2.2,-12,1.3],[5.2,3.6,1.3],[8.6,4.4,1.1],[-3.8,3,1.2]]){const [a,b]=P2(u,w);this.solid(a,b,l*.92,l*.92);}
  }
  for(let i=0;i<(big?60:34);i++){
   const [a,b]=big?P2(rnd(-17,17),rnd(-34,20)):P2(rnd(-9,11),rnd(-24,14));if(!this.valid(a,b,.5))continue;
   const q=at(a,b,rnd(0,6)),c=choose([white,stripe,0x8e969b,0x5a3a2c,0x2a4a5e]);
   if(rnd()<.35){q.box(0,.25,0,.5,.4,.75,c);q.lump(0,.42,0,.3,.12,.4,1);}else q.box(0,.12,0,rnd(.4,1.6),.06,rnd(.3,1.1),c,{roll:rnd(-.3,.3),pitch:rnd(-.3,.3)});
  }
  const [fx,fz]=big?P2(5.2,-9):P2(-3.4,-4.5);fire(at(fx,fz),1.3);
  this.lamps.push(new T.Vector3(fx,.66,fz));
  this.wreckSmoke=[fx,ground(fx,fz)+1.6,fz,.3];
  this.homes.push(big?[s.x,s.z,40,5,false]:[s.x,s.z,16,5,false]);
  for(const [u,w] of big?[[-6,-9],[8,8],[-4.5,14]]:[[-5,-7],[6,-3.4],[-3,13]])this.stash(...P2(u,w));
 };

 // Leave a wreck drivable now and then (play.js parking() turns it into a
 // fleet vehicle), if the car has clear road ahead or behind.
 P.spare=function(x,z,yaw,kind,paint,snow,chance){
  if(Autos_hash(x,z)>chance)return false;
  const cls=['sedan','suv','pickup','police','wagon'][kind],V=Actors.VEHICLES[cls],s=sin(yaw),c=cos(yaw);
  for(const t of [-V.hl,0,V.hl])if(!this.valid(x+s*t*.8,z+c*t*.8,V.hw+.06))return false;
  if(this.parked.some(o=>hypot(o.x-x,o.z-z)<V.hl+Actors.VEHICLES[o.kind].hl+.6))return false;
  this.parked.push({kind:cls,x,z,yaw,paint:kind===3?0:paint,snow:min(1,snow),street:true});return true;
 };
 const Autos_hash=(x,z)=>{const s=sin(x*12.9898+z*78.233)*43758.5453;return s-Math.floor(s);};

 // ---------- Interstate 95 ----------
 // Bumper to bumper on all four lanes. Only the hard shoulders stay passable;
 // here and there a car broke down on them. The median opens at each exit.
 P.jam=function(){
  const road=Roads.byName('Interstate 95'),H=Roads.HWY,yard=new Props.Yard(36);
  const at=(x,z,yaw=0,dy=-.03)=>yard.at(x,ground(x,z)+dy,z,yaw);
  const spot=(t,off)=>{const p=Roads.pointAt(road,t);return [p.x+cos(p.yaw)*off,p.z-sin(p.yaw)*off,p.yaw];};
  const gate=(t,r)=>Roads.interchanges.some(e=>abs(e.t-t)<r);
  // Forest track junctions: the only roads that still end at the lanes.
  const track=(x,z)=>Roads.list.some(r=>r.cls===2&&hypot(r.path[0][0]-x,r.path[0][1]-z)<9);
  const fits=(x,z,yaw,hl,hw)=>{
   for(let i=-3;i<=3;i++)if(!this.valid(x+sin(yaw)*(hl-hw+.1)*i/3,z+cos(yaw)*(hl-hw+.1)*i/3,hw))return false;
   return true;
  };
  this.jamCars=0;
  Roads.walk(road,3.6,(x,z,yaw,t)=>{
   if(gate(t,6)||track(x,z)||t>road.len-30||rnd()<.03||!this.valid(x,z,.9))return;
   barrier(at(x,z,yaw),3.6);
   for(const b of block(this,x,z,yaw,3.6,.34))b.low=.85;
  },8);
  // Guard rails on the crest of the embankment, open where ramps join.
  Roads.walk(road,4,(x,z,yaw,t)=>{
   if(floor(t/90)%5===4||bridge(x,z))return;
   for(const s of [-1,1]){
    const [a,b]=[x+cos(yaw)*s*15.4,z-sin(yaw)*s*15.4];
    if(Roads.at(a,b)?.road!==road||!this.valid(a,b,.9)||bank(a,b)<4)continue;
    const y=at(a,b,yaw);y.box(0,.62,0,.07,.3,4.05,0x9aa3a8);y.box(-s*.05,.62,0,.05,.08,4.05,0x6d767c);y.box(0,.8,0,.12,.06,4.05,snow);
    for(const k of [-1,1])y.box(s*.1,.36,k,.12,.74,.14,0x6d767c);
    for(const o of block(this,a,b,yaw,4,.12)){o.low=.8;o.gap=true;}
   }
  },6);
  // One vehicle at the head of a queue. Returns its half length.
  const wreck=(x,z,dir,name,snowy,extra={})=>{
   const hl=Autos.D[name].hl,hw=Autos.D[name].hw;
   const q=this.lot.add(name,x,z,dir,{variant:floor(rnd()*60),snow:snowy,...extra});
   block(this,x,z,dir,2*hl-.25,hw);this.jamCars++;return q;
  };
  const names=['sedan','sedan','sedan','sedan','suv','wagon','wagon','pickup','pickup'];
  for(const s of [-1,1])for(const lane of [0,1]){
   let t=24+rnd(0,3);
   while(t<road.len-34){
    const k=rnd(),kind=k<.045?'semi':k<.075?'trailer':k<.1?'bus':k<.17?'van':k<.185?'police':choose(names);
    const V=Actors.VEHICLES[kind],name=this.lot?kind in Autos.KINDS?choose(Autos.KINDS[kind]):kind:null;
    const hl=name?Autos.D[name].hl:V?V.hl:6.6,hw=name?Autos.D[name].hw:V?V.hw:1.25;
    const snowy=rnd()<.12?0:rnd(.3,1.2),skew=rnd()<.1&&hl<3?rnd(-.16,.16):rnd(-.025,.025),off=s*(H.lanes[lane]+rnd(-.22,.22));
    const [x,z,yaw]=spot(t+hl,off),dir=yaw+(s>0?PI:0)+skew;
    // A slot across the lanes at each exit keeps the crossing in the median usable.
    if(gate(t+hl,hl+3)||track(x,z)||rnd()<.008||!fits(x,z,dir,hl,hw)){t+=.6;continue;}
    if(name)wreck(x,z,dir,name,snowy);
    else{
     if(hl>4)lorry(at(x,z,dir));else Props.car(at(x,z,dir),['sedan','suv','pickup','police','wagon'].indexOf(kind)|0,choose(Props.carColors),snowy,false);
     block(this,x,z,dir,2*hl-.2,hw);this.top({x,z,yaw:dir,hl,hw,h:hl>4?3.4:1.45});this.jamCars++;
    }
    rnd(); // once chose cars with hazard lights; kept so the jam stays the same
    // Luggage people dropped between the lanes.
    if(lane===0&&rnd()<.08){const [a,b]=spot(t+hl+rnd(-2,2),s*6.6),q=at(a,b,rnd(0,6));q.box(0,.22,0,.6,.44,.32,choose([0x7a3b32,0x35566e,0x4a4038]));q.box(.5,.16,.3,.42,.3,.28,choose([0x8a6a3a,0x3d5d46]));}
    t+=2*hl+rnd(.3,1.05);
   }
  }
  // Breakdowns on the shoulder; some still start, and there is room to leave.
  for(const s of [-1,1])for(let t=70+rnd(0,60);t<road.len-60;t+=rnd(75,170)){
   const [x,z,yaw]=spot(t,s*11),dir=yaw+(s>0?PI:0)+rnd(-.05,.05),kind=choose([0,0,1,2,4]);
   if(gate(t,60)||[370,1150,1830,2470].some(k=>abs(k-t)<14)||bridge(x,z)||!fits(x,z,dir,2.6,1.05))continue;
   if(this.spare(x,z,dir,kind,choose(Props.carColors),rnd(.2,1),.5)){this.jamCars++;continue;}
   this.wreckCar(at,x,z,dir,-.03,kind,choose(Props.carColors),rnd(.3,1.1),true);block(this,x,z,dir,4.7,.95);this.jamCars++;
  }
  // Queues on the ramps, keeping to the right.
  for(const e of Roads.interchanges)for(const r of e.ramps){
   const side=r.on?-1.45:1.45;let left=0;
   Roads.walk(r,1,(x,z,yaw,t)=>{
    if((left-=1)>0||rnd()<(r.on?.35:.75))return;
    const kind=choose([0,0,1,2,4]),V=Actors.VEHICLES[['sedan','suv','pickup','police','wagon'][kind]],a=x+cos(yaw)*side,b=z-sin(yaw)*side,dir=yaw+(r.on?0:PI)+rnd(-.05,.05);
    if(!fits(a,b,dir,V.hl,1))return;
    this.wreckCar(at,a,b,dir,-.03,kind,choose(Props.carColors),rnd(.3,1.2),rnd()<.2);block(this,a,b,dir,2*V.hl-.2,.95);this.jamCars++;left=2*V.hl+rnd(.8,3);
   },6,r.len-34);
   // Light and an arrow board at the fork.
   Roads.walk(r,1e9,(x,z,yaw)=>{for(const k of [1,-1]){const a=x+cos(yaw)*k*4.6,b=z-sin(yaw)*k*4.6;if(roadDist(a,b)>5.4&&this.valid(a,b,.5)){this.post(a,b,yaw-k*PI/2);return;}}},r.len*.4);
  }
  Roads.interchanges.forEach((e,i)=>{
   const [jx,jz]=e.J,ux=sin(e.yaw),uz=cos(e.yaw),x=jx+ux*15,z=jz+uz*15,name=e.road.name;
   if(roadDist(x,z)>4.6&&this.valid(x,z,1.7))this.sign('INTERSTATE 95',e.side<0?'← South   North →':'← North   South →',x,z,e.yaw+PI);
   const y=at(jx+ux*11.5,jz+uz*11.5,e.yaw+PI);
   if(this.valid(jx+ux*11.5,jz+uz*11.5,.8)&&roadDist(jx+ux*11.5,jz+uz*11.5)>4.5)for(let k=-2;k<=2;k++)y.box(k*.42,.75,.1*abs(k),.3,.5,.05,k%2?0xe0a92a:0x22262a);
   const d=e.side<0?-1:1,[sx,sz,sy]=spot(e.t+d*74,e.side*16.6);
   if(roadDist(sx,sz)>4.8&&this.valid(sx,sz,1.7))this.sign('EXIT '+(i+4),name,sx,sz,sy+(d<0?PI:0));
  });
  // Fires someone kept going below the embankment.
  Roads.walk(road,()=>rnd(110,190),(x,z,yaw)=>{
   const s=choose([-1,1])*18.5,a=x+cos(yaw)*s,b=z-sin(yaw)*s;
   if(roadDist(a,b)<4.9||!this.valid(a,b,.8))return;
   fire(at(a,b),1.1);this.solid(a,b,.4,.4);this.lamps.push(new T.Vector3(a,.66,b));
   for(const q of [-1,1]){const c=a+sin(yaw)*q*1.7,d=b+cos(yaw)*q*1.7;if(this.valid(c,d,.5)){const y=at(c,d,yaw+q);y.box(0,.4,0,.5,.07,.5,0x2f6d8a);y.box(0,.7,-.22,.5,.5,.06,0x2f6d8a);}}
  },140);
  // Overhead signs.
  for(const [t,a,b] of [[370,'PORTLAND · 128 mi','EVACUATION ROUTE'],[1150,'EXIT 12 · MILLBROOK','PINE RIDGE MALL'],[1830,'BANGOR · 61 mi','ALL LANES CLOSED'],[2470,'CAPE HAVEN','ROAD CLOSED AHEAD']]){
   const [x,z,yaw]=spot(t,0),y=at(x,z,yaw);
   for(const s of [-1,1]){const px=x+cos(yaw)*s*15.1,pz=z-sin(yaw)*s*15.1;y.box(s*15.1,3.4,0,.4,7.2,.4,0x8d9499);this.solid(px,pz,.3,.3);}
   for(const h of [6.5,7.1])y.box(0,h,0,30.2,.12,.12,0x8d9499);y.box(0,7.22,0,30.2,.1,.35,snow);
   const g=new T.Group();
   for(const [u,txt,bg] of [[-7,a,'#135c46'],[7,b,b.includes('CLOSED')||b.includes('EVAC')?'#7a3c10':'#135c46']])
    for(const f of [0,PI]){const p=textPlane(txt,9,1.9,{bg,fg:'#fff',size:.44,glow:.7});p.position.set(u,6.8,f?-.12:.12);p.rotation.y=f;g.add(p);}
   this.put(g,x,z,yaw).userData.reach=30;
  }
  // Army roadblock below the Main Street exit: overrun.
  {
   const [x,z,yaw]=spot(640,0);
   for(const [u,w,r] of [[22,6,.2],[22.4,-6,-.1],[-22,2,PI]]){
    const px=x+cos(yaw)*u+sin(yaw)*w,pz=z-sin(yaw)*u+cos(yaw)*w;
    if(roadDist(px,pz)<5||!this.valid(px,pz,2.6))continue;
    tent(at(px,pz,yaw+r+PI/2));this.solid(px,pz,3,3);
   }
   this.stash(x+cos(yaw)*19+sin(yaw)*11,z-sin(yaw)*19+cos(yaw)*11);this.post={x,z,yaw};
  }
  for(const m of yard.meshes()){m.visible=false;this.scene.add(m);this.meshes.push(m);}
  this.jamTris=yard.tris;
 };

 // ---------- Scenes along the way ----------
 // Small stories told with the car models: tipped over, stacked, hanging over
 // the river. Placed before dress(), so everything later keeps clear.
 P.clearWoods=function(x,z,r){
  for(let i=floor((x-r)/20);i<=floor((x+r)/20);i++)for(let j=floor((z-r)/20);j<=floor((z+r)/20);j++){
   const b=this.bucket(i*20,j*20,false);if(!b)continue;
   const gone=new Set();
   b.flora=b.flora.filter(f=>{if(hypot(f.x-x,f.z-z)>r)return true;gone.add(f.x+','+f.z);return false;});
   b.solid=b.solid.filter(o=>!gone.has(o.x+','+o.z));
  }
 };
 // Solid along a yawed body that players can climb.
 P.hulk=function(x,z,yaw,hl,hw,h,y){for(const b of block(this,x,z,yaw,2*hl-.2,hw))b.hulk=true;this.top({x,z,yaw,hl,hw,h,y});};
 // A vehicle on its side (+1 left, -1 right) or on its roof (0).
 // paint(yard) adds details in the vehicle's own frame.
 P.tip=function(name,x,z,yaw,side,{tint,paint}={}){
  const D=this.lot?Autos.D[name]:{hl:3.2,hw:1.15,h:3},h=name==='van'||name==='ambulance'?D.h-.05:D.h;
  const roll=side?side*PI/2:PI,lift=side?D.hw:h,shift=side*h/2;
  const px=x+cos(yaw)*shift,pz=z-sin(yaw)*shift,y=ground(x,z)+lift-.06;
  if(this.lot)this.lot.add(name,px,pz,yaw,{snow:0,tint,pose:{y,pitch:.012,roll}});
  if(paint){const g=bake(paint);this.put(g,px,pz,yaw,y);g.rotation.set(.012,yaw,roll,'YXZ');g.userData.reach=14;}
  this.hulk(x,z,yaw,D.hl,side?h/2:D.hw,side?2*D.hw:h*.93);
 };
 // Nearest open meadow to (x,z) with radius r.
 P.meadow=function(x,z,r){
  for(let i=0;i<500;i++){
   const d=Math.sqrt(i)*7,a=x+sin(i*2.4)*d,b=z+cos(i*2.4)*d;
   let ok=roadDist(a,b)>min(21,r+5)&&!this.onSite(a,b)&&!this.nearFarm(a,b,34)&&!this.houses.some(h=>hypot(h.x-a,h.z-b)<r+9);
   for(let k=0;ok&&k<12;k++){const u=a+sin(k*TAU/12)*r,w=b+cos(k*TAU/12)*r;ok=land(u,w)&&roadDist(u,w)>5.4&&bank(u,w)>4&&seaDist(u,w)>20&&abs(ground(u,w)-ground(a,b))<1.6;}
   if(ok){this.clearWoods(a,b,r+1);return [a,b];}
  }
  return null;
 };
 P.scenes=function(){
  const yard=new Props.Yard(36),at=(x,z,yaw=0,dy=-.03)=>yard.at(x,ground(x,z)+dy,z,yaw);
  const blood=0x5a0d0d,white=0xe9ecec;
  this.blinkers=[];
  const glow=(x,y,z,col,phase)=>{
   const m=new T.Mesh(new T.SphereGeometry(.13,8,6),new T.MeshBasicMaterial({color:new T.Color(col).multiplyScalar(2.2)}));
   m.scale.set(1.5,1,1);const g=new T.Group();g.add(m);this.put(g,x,z,0,y);this.blinkers.push([m,phase]);
  };
  const along=(name,t,off=0)=>{const p=Roads.pointAt(Roads.byName(name),t);return [p.x+cos(p.yaw)*off,p.z-sin(p.yaw)*off,p.yaw];};
  const solid=(x,z,w,low)=>{this.solid(x,z,w,w).low=low;};

  // 1. The ambulance that never made it, west of Pinebrook.
  {
   const main=Roads.byName('Main Street'),[x,z,ry]=along('Main Street',Roads.along(main,-168,0),1.7),yaw=ry+.42;
   this.clearWoods(x,z,9);
   const real=this.lot&&Autos.D.ambulance;
   if(real){this.lot.add('ambulance',x,z,yaw,{snow:.1});for(const b of block(this,x,z,yaw,6.2,1.15))b.hulk=true;}
   else this.tip('van',x,z,yaw,-1,{tint:0xe6e9ea,paint:y=>{
    for(const s of [-1,1]){
     y.box(s*1.165,1.18,-.95,.03,.34,4.3,0xc8281e,{lit:true,shade:.6});y.box(s*1.165,1.5,-.95,.03,.07,4.3,0x24406e,{lit:true,shade:.6});
     for(let i=0;i<3;i++)y.box(s*1.17,2.25,-.9,.03,1,.26,0x2a5fae,{pitch:i*PI/3,lit:true,shade:.6});
     y.box(s*.55,1.75,-3.21,.9,2,.03,white);y.box(s*.55,1.2,-3.23,.9,.3,.02,0xc8281e);
    }
    y.box(0,3.2,-1,.4,.04,1.5,0xc8281e,{lit:true,shade:.6});y.box(0,3.2,-1,1.5,.04,.4,0xc8281e,{lit:true,shade:.6});y.box(0,2.5,1.75,1.5,.16,.34,0x22262a);
   }});
   const f=[sin(yaw),cos(yaw)],r=[cos(yaw),-sin(yaw)],P=(a,b)=>[x+f[0]*a+r[0]*b,z+f[1]*a+r[1]*b];
   const g0=ground(x,z);
   if(real){for(const [q,col,ph] of [[-.8,0xff2414,0],[.8,0x2a66ff,.5]]){const [a,b]=P(.98,q);glow(a,g0+2.4,b,col,ph);}const [a,b]=P(4.6,0);this.lamps.push(new T.Vector3(a,.66,b));}
   else{ const [a,b]=P(1.75,-1.0);glow(a,g0+.7,b,0xff2414,0);const [c,d]=P(1.75,-1.05);glow(c,g0+1.65,d,0x2a66ff,.5);this.lamps.push(new T.Vector3(a-r[0]*1.5,.66,b-r[1]*1.5)); }
   { const [a,b]=P(-5.6,.4),y=at(a,b,yaw+.5); // stretcher
    y.box(0,.62,0,.62,.1,1.95,0xd6dadb);y.box(0,.72,.1,.56,.1,1.5,0xe8b23a);y.box(0,.74,.75,.5,.12,.35,white);y.box(.05,.785,-.1,.32,.01,.6,blood,{lit:true,shade:.6});
    for(const s of [-1,1])for(const k of [-1,1]){y.tube([s*.26,.6,k*.8],[s*.26,.1,k*.5],.025,.025,0x9aa3a8);y.box(s*.26,.07,k*.5,.06,.14,.14,dark);}
    this.solid(a,b,.7,.7).low=.8; }
   for(const [a,b,c] of [[-4,-1.2,0xc8281e],[-4.6,2.1,0xe07a1e],[-6.8,-.9,0x2a5fae]]){const [u,w]=P(a,b),y=at(u,w,a);y.box(0,.17,0,.55,.34,.34,c);y.box(0,.35,0,.14,.02,.14,white);}
   for(let i=0;i<7;i++){const [u,w]=P(-6.4-i*.8,.7+sin(i)*.6);at(u,w,i).cyl(0,.0,0,.16+.1*rnd(),.1,.05,blood,8,{lit:true,shade:.55});}
   for(const [a,b] of [[-9,0],[7.5,1],[8.5,-2]]){const [u,w]=P(a,b),y=at(u,w,a);y.box(0,.08,0,.05,.05,.34,0xc8281e);y.box(0,.09,.2,.07,.07,.1,0xff5a2a,{lit:true,shade:2.4});}
   this.stash(...P(-6.6,2.6));
  }
  // 2. City bus through the railing of the Farm Road bridge.
  {
   const bz=280,x=river(bz)-6,z=bz+5.4,yaw=.16,y0=2.72+.12,pitch=.2;
   if(this.lot)this.lot.add('bus',x,z,yaw,{snow:.7,pose:{y:y0,pitch,roll:.05}});
   for(let k=0;k<5;k++)this.solid(x-sin(yaw)*(4.6-k*1.3),z-cos(yaw)*(4.6-k*1.3),1.2,.75);
   this.top({x,z,yaw,hl:5.3,hw:1.2,h:2.75,y:y0,pitch});
   for(const k of [-1,1]){const y=yard.at(x+k*1.9,2.72,bz+4.75,k*.5);y.box(k*.5,.62,.25,1.6,.12,.12,0x47505c,{yaw:.4*k,pitch:.1});y.box(k*.3,.3,.4,1.4,.1,.1,0x47505c,{yaw:.8*k});}
   glow(x-1,3.4,z-5.5,0xffa024,0);glow(x+.8,3.4,z-5.6,0xffa024,0);
  }
  // 3. Overturned lorry on the interstate, its load across both lanes.
  {
   const [x,z,ry]=along('Interstate 95',905,-6.7),yaw=ry+.1;
   this.clearWoods(x,z,13);
   if(this.lot)this.tip('trailer',x,z,yaw,-1);else this.hulk(x,z,yaw,6,1.7,2.5);
   for(let i=0;i<13;i++){const a=-6.8-rnd(0,5.4),b=rnd(-3,3),u=x+sin(yaw)*a+cos(yaw)*b,w=z+cos(yaw)*a-sin(yaw)*b;if(!this.valid(u,w,.5))continue;
    const s=rnd(.6,1.05),y=at(u,w,rnd(0,3));y.box(0,s/2,0,s,s,s,choose([0x9a7748,0x86663c,0xb08d5a]));y.box(0,s+.03,0,s*.98,.07,s*.98,snow);if(s>.8)solid(u,w,s/2,s);}
   const [cx,cz,cy]=along('Interstate 95',888,-10);
   if(this.lot&&this.valid(cx,cz,1.6)){const n=this.lot.add('scarlet',cx,cz,cy+1.1,{snow:0,tint:0x1a1817});block(this,cx,cz,cy+1.1,4.5,.95);
    at(cx+1.8,cz+.8).cyl(0,.6,0,.5,.06,1.1,0xff8a2a,7,{lit:true,shade:1.7});yard.cyl(.1,.7,.1,.3,.03,.8,0xffd36a,6,{lit:true,shade:2});this.lamps.push(new T.Vector3(cx+2.6,.66,cz+1.4));}
  }
  // 4. Last stand of the state police on the road to the mall.
  {
   const r=Roads.byName('Mall Drive'),[x,z,ry]=along('Mall Drive',r.len*.5);
   this.clearWoods(x,z,11);
   for(const [u,w,a] of [[-2.1,0,.95],[2.5,.6,-.95],[7.2,-1.4,-.5]]){
    const px=x+cos(ry)*u+sin(ry)*w,pz=z-sin(ry)*u+cos(ry)*w,yaw=ry+a;
    if(this.lot)this.lot.add('police',px,pz,yaw,{snow:.3});block(this,px,pz,yaw,4.8,.95);if(!this.lot)this.top({x:px,z:pz,yaw,hl:2.5,hw:.95,h:1.5});
    for(const k of [-1,1])glow(px+cos(yaw)*k*.34,ground(px,pz)+1.84,pz-sin(yaw)*k*.34,k>0?0xff2414:0x2a66ff,k>0?0:.5);
   }
   for(let i=0;i<4;i++){const u=-5.6+(i%2)*11.6,w=4+floor(i/2)*1.9,px=x+cos(ry)*u+sin(ry)*w,pz=z-sin(ry)*u+cos(ry)*w,y=at(px,pz,ry);
    for(let k=0;k<2;k++)for(let q=0;q<3;q++)y.lump(-.6+q*.6,k*.3,0,.42,.32,.36,q+k);y.box(0,.32,0,1.8,.62,.55,0x8a7d5e);for(const b of block(this,px,pz,ry+PI/2,1.8,.35))b.low=.8;}
   for(let i=0;i<9;i++){const u=rnd(-4,4),w=rnd(5,12),px=x+cos(ry)*u+sin(ry)*w,pz=z-sin(ry)*u+cos(ry)*w;at(px,pz,i).cyl(0,0,0,rnd(.15,.4),.1,.05,blood,8,{lit:true,shade:.55});}
   this.stash(x+cos(ry)*7+sin(ry)*4,z-sin(ry)*7+cos(ry)*4);
  }
  // 5. Pile-up on Route 9: one on its roof, one on top of another.
  {
   const [x,z,ry]=along('Route 9',430,-2.6),v3=(a,b)=>[x+sin(ry)*a+cos(ry)*b,z+cos(ry)*a-sin(ry)*b];this.clearWoods(x,z,12);
   if(this.lot){
    this.lot.add('merc',x,z,ry+.15,{snow:.2});block(this,x,z,ry+.15,4.7,.95);
    const [a,b]=v3(2.3,.25);this.lot.add('classic',a,b,ry+.5,{snow:.15,variant:2,pose:{y:ground(a,b)+.92,pitch:.26,roll:.08}});this.top({x:a,z:b,yaw:ry+.5,hl:2.2,hw:.85,h:2.25});
    block(this,...v3(4.2,.6),ry+.5,1.6,.8);
    const [c,d]=v3(-5.6,-.7);this.tip('scarlet',c,d,ry-.7,0,{tint:0xc98a2b});
    const [e,f]=v3(8.4,-2.7);this.tip('wagon',e,f,ry+.9,-1);
   }
   for(let i=0;i<10;i++){const [a,b]=v3(rnd(-7,9),rnd(-2,3));if(this.valid(a,b,.2))at(a,b,rnd(0,6)).box(0,.05,0,rnd(.2,.6),.06,rnd(.1,.4),choose([dark,0x7a2a22,0x9aa3a8]));}
  }
  // 6. Wagon fort: vans and pickups in a ring round a fire. The only way in is
  // over the roofs, and that is where the supplies are.
  {
   const m=this.meadow(-228,40,12.5);
   if(m){
    const [x,z]=m,n=9,R=8.7;spots.push(['Wagenburg',x,z,15]);
    for(let i=0;i<n;i++){
     const a=i*TAU/n,px=x+sin(a)*R,pz=z+cos(a)*R,yaw=a+PI/2+(i%2?PI:0),name=['van','pickup','suv'][i%3],hl=this.lot?Autos.D[name].hl:2.7,hw=this.lot?Autos.D[name].hw:1;
     if(this.lot)this.lot.add(name,px,pz,yaw,{variant:i,snow:rnd(.4,1)});else this.top({x:px,z:pz,yaw,hl,hw,h:1.5});
     block(this,px,pz,yaw,2*hl,hw);
     // Planks and tyres close the gaps.
     const b=a+PI/n,u=x+sin(b)*(R+.2),w=z+cos(b)*(R+.2),y=at(u,w,b);
     for(let k=0;k<3;k++)y.box(0,.35+k*.42,.05*k,1.9,.3,.07,k%2?0x7a5f43:0x6a4f36,{roll:rnd(-.08,.08)});y.lump(0,1.3,.04,.9,.08,.1,1);
     this.solid(u,w,.62,.62).low=1.35;
    }
    fire(at(x,z),1.5);this.solid(x,z,.55,.55);this.lamps.push(new T.Vector3(x,.66,z));
    for(const a of [.7,2.6,4.4]){const y=at(x+sin(a)*2.6,z+cos(a)*2.6,a);y.box(0,.38,0,.55,.07,.55,0x2f6d8a);y.box(0,.7,.25,.55,.55,.06,0x2f6d8a);}
    {const y=at(x-3.6,z+3.1,.8);y.box(0,.6,0,2.3,1.1,2,0x4d5a42,{shade:.9});y.box(0,1.2,0,2.4,.12,2.1,snow);this.solid(x-3.6,z+3.1,1.1,1.1);}
    for(const a of [1.7,3.4,5.2])this.stash(x+sin(a)*4.4,z+cos(a)*4.4);
   }
  }
  // 7. Evacuation point: buses that never left, tents, luggage.
  {
   const m=this.meadow(-560,300,17)||this.meadow(-250,-420,17);
   if(m){
    const [x,z]=m;spots.push(['Evakuierungspunkt',x,z,20]);this.evac={x,z};
    for(const [u,w,a] of [[-5.4,-5,PI/2+.05],[7.4,-8.6,PI/2-.04],[2,-1.2,PI/2]]){const px=x+u,pz=z+w;if(this.lot)this.lot.add('bus',px,pz,a,{snow:1});block(this,px,pz,a,10.6,1.25);if(!this.lot)this.top({x:px,z:pz,yaw:a,hl:5.4,hw:1.25,h:2.7});}
    for(const [u,w,r] of [[-8,8,0],[0,10,.1]]){tent(at(x+u,z+w,PI+r));this.solid(x+u,z+w,2.5,3.3);}
    for(let i=0;i<34;i++){const a=x+rnd(-11,11),b=z+rnd(1.2,6);if(!this.valid(a,b,.35))continue;const s=rnd(.35,.6),y=at(a,b,rnd(0,6));y.box(0,s*.5,0,s*1.2,s,s*.6,choose([0x7a3b32,0x35566e,0x4a4038,0x8a6a3a,0x3d5d46,0x6d3f64]));y.box(0,s+.03,0,s*1.15,.06,s*.55,snow);}
    for(let i=0;i<6;i++){const a=x+5+i*1.95,b=z+7.4;if(!this.valid(a,b,.8))continue;Props.sawhorse(at(a,b,0));this.solid(a,b,.9,.15).low=1;}
    const g=new T.Group();for(const f of [0,PI]){const p=textPlane('EVACUATION POINT',6,1,{bg:'#7a3c10',fg:'#fff',size:.5,glow:.8});p.position.set(0,3.4,f?-.06:.06);p.rotation.y=f;g.add(p);}
    this.put(g,x+8,z+10.5,0);{const y=at(x+8,z+10.5);for(const s of [-1,1])y.box(s*2.9,1.95,0,.12,3.9,.12,0x8d9499);y.box(0,3.95,0,6.1,.1,.2,snow);}
    for(const s of [-1,1])this.solid(x+8+s*2.9,z+10.5,.15,.15);
    this.lamps.push(new T.Vector3(x-8,.66,z+4.2));this.stash(x-4,z+3.4);this.stash(x+11,z+3);
   }
  }
  // 8. Wrapped round a pine on Oak Lane, engine still smoking.
  {
   const [x,z,ry]=along('Oak Lane',120,7.6),yaw=ry+1.05;this.clearWoods(x,z,5);
   if(this.lot)this.lot.add('scarlet',x,z,yaw,{snow:.1,variant:1});block(this,x,z,yaw,4.5,.95);if(!this.lot)this.top({x,z,yaw,hl:2.3,hw:.95,h:1.45});
   this.plant(0,x+sin(yaw)*2.55,z+cos(yaw)*2.55,1.35);
   for(let k=0;k<2;k++)glow(x+sin(yaw)*2.35+cos(yaw)*(k-.5)*1.4,ground(x,z)+.72,z+cos(yaw)*2.35-sin(yaw)*(k-.5)*1.4,0xffd9a0,2);
  }
  for(const m of yard.meshes()){m.visible=false;this.scene.add(m);this.meshes.push(m);}
 };
 // ---------- Roofs ----------
 // A ladder from the ground at (x,z) to the edge point (tx,tz) at height y.
 P.ladder=function(yard,x,z,tx,tz,y){
  const yaw=Math.atan2(tx-x,tz-z),g=ground(x,z),q=yard.at(x,g,z,yaw),h=y-g+.7,lean=.2;
  for(const s of [-1,1])q.tube([s*.26,-.1,.12],[s*.26,h,.12+lean],.035,.035,0xb08a3c,5);
  for(let i=1;i*.32<h;i++)q.box(0,i*.32,.12+lean*i*.32/h,.5,.045,.045,0xc9a251);
  const l={x,z,tx,tz,y,yaw};this.ladders.push(l);return l;
 };
 // Supplies on a roof or the like: they stay where they are put.
 P.cache=function(x,z,y){
  const d={x,z,kind:this.items.length%4,id:this.items.length,y,roof:true,collected:false};this.items.push(d);return d;
 };
 // Only flat roofs can be reached: every shop in Millbrook gets a ladder, and
 // those who painted HELP left their stores up there.
 P.rooftops=function(yard){
  const high=(x,z)=>this.topAt(x,z)?.y??-1;
  const attach=r=>{
   for(const u of [-.62,.62,-.3,.3,0,-.85,.85])for(const [nx,nz] of [[1,0],[0,1],[-1,0],[0,-1]]){
    const x=r.x+(nx?nx*(r.hw+.62):u*r.hw),z=r.z+(nz?nz*(r.hd+.62):u*r.hd),tx=x-nx*1.35,tz=z-nz*1.35,y=high(tx,tz);
    if(y<0||!this.valid(x,z,.36)||!this.valid(x+nx*.8,z+nz*.8,.36)||this.porchAt(x,z)||this.porchAt(x+nx,z+nz)||roadDist(x,z)<4.7||(this.parked||[]).some(p=>hypot(p.x-x,p.z-z)<3.4))continue;
    this.ladder(yard,x,z,tx,tz,y);return;
   }
  };
  this.attachLadder=attach;
  for(const r of this.roofs){
   attach(r);
   for(const [u,w] of [[4.4,-2.6],[-3.4,-3.8]]){const x=r.x+u,z=r.z+w,y=high(x,z);if(y>0)this.cache(x,z,y);}
  }
 };
 // The mall's flat roof: parapet, plant, skylight and the last camp.
 P.mallRoof=function(yard){
  const X=-720,Z=-434,W=33,D=21,y=ground(X,Z)+5.62,T1=(u,v,hw,hl,h)=>this.top({x:X+u,z:Z+v,yaw:0,hw,hl,h,y:y-.6});
  T1(0,0,W,D,.6);for(const s of [-1,1]){T1(0,s*D,W+.35,.3,1.4);T1(s*W,0,.3,D,1.4);}
  T1(0,1,25.6,2.7,1.32);for(const [a,b] of [[-26,-14],[-14,-15],[22,-13],[27,14],[-25,14]])T1(a,b,1.7,1.3,2.2);
  this.ladder(yard,X+W+1.05,Z-12,X+W-.75,Z-12,y);
  this.ladder(yard,X-W-1.05,Z-15,X-W+.75,Z-15,y);
  const at=(u,v,a=0)=>yard.at(X+u,y,Z+v,a);
  if(this.lot&&Autos.D.tent){
   for(const [n,u,v,a,r] of [['dome',13,11,.2,1.3],['tent',9.6,13.4,2.6,1.2],['camp',-9,-10.5,1.4,1.2],['dome',-13.2,-9,.7,1.3]]){
    this.lot.add(n,X+u,Z+v,a,{snow:.7,pose:{y,pitch:0,roll:0,top:false}});T1(u,v,r,r,1.5);}
  }else{tent(at(13,10.5,.2),0x6b5b3a);T1(13,10.5,2.2,3,1.8);tent(at(-9,-10.5,1.4));T1(-9,-10.5,3,2.2,1.8);}
  fire(at(6.6,9.4),1.1);
  for(const [u,v,a] of [[5,8.4,.6],[7.8,8,-.5],[5.4,11.2,2.4]]){const q=at(u,v,a);q.box(0,.4,0,.55,.07,.55,0x2f6d8a);q.box(0,.7,-.25,.55,.55,.06,0x2f6d8a);}
  for(let i=0;i<9;i++){const q=at(17.4+(i%3)*.75,14.4+floor(i/3)*.8,.1*i);q.box(0,.3,0,.6,.6,.6,choose([0x8a6a3a,0x6b5b45,0x4d5a42]));}
  const s=at(-20,8,.4);for(const k of [-1,1])s.tube([k*.9,0,0],[0,2.6,0],.05,.05,steel,5);s.tube([0,0,1.2],[0,2.6,0],.05,.05,steel,5);s.dome?.(0,2.6,0,.7,.35,.7,0xb8c2c8);s.ball(0,3.1,0,.1,.1,.1,0xff4030,{lit:true,shade:2.2});
  for(const [u,v] of [[10,14.5],[-12.5,-6.5],[24,-4],[-28,3]])this.cache(X+u,Z+v,y);
 };

 // ---------- Moose Lake ----------
 P.mooseLake=function(yard){
  const L=LAKE,at=(x,z,yaw=0,dy=0)=>yard.at(x,ground(x,z)+dy,z,yaw);
  // Fishing huts with their holes, one still lit.
  const huts=[[-1318,590,.4,0x8f3a2e],[-1328,601,-.5,0x3f6076],[-1312,604,1.2,0x6a6f3f],[-1359,560,.2,0xb58a3a],[-1351,574,2.3,0x54606a]];
  huts.forEach(([x,z,a,col],i)=>{
   if(lakeDist(x,z)>-4)return;
   const y=at(x,z,a);
   for(const s of [-1,1])y.box(s*.8,.1,0,.14,.18,2.9,0x4a3a2c);
   y.box(0,1.2,0,2.2,2,2.4,col);for(let k=0;k<6;k++)y.box(0,.4+k*.32,1.21,2.2,.03,.02,col,{shade:.7});
   y.box(0,2.27,0,2.5,.12,2.75,0x39332d,{pitch:.05});y.lump(0,2.32,0,1.15,.16,1.25,i%3);
   y.box(.35,1.05,1.22,.8,1.6,.04,0x4a3a2c);y.box(-.6,1.45,1.23,.5,.45,.03,i===1?0xffc46a:0x1a2836,{lit:true,shade:i===1?1.6:.8});
   y.tube([-.7,2.2,-.7],[-.7,3.1,-.7],.08,.08,dark,6);
   this.hulk(x,z,a,1.25,1.1,2.42,ground(x,z));
   if(i===1)this.lamps.push(new T.Vector3(x+sin(a)*1.6,.66,z+cos(a)*1.6));
   const hx=x+sin(a)*2.9+cos(a)*.9,hz=z+cos(a)*2.9-sin(a)*.9,q=at(hx,hz,a,.03);
   q.cyl(0,0,0,.34,.34,.03,0x051820,14);for(let k=0;k<9;k++)q.lump(sin(k*.7)*.5,0,cos(k*.7)*.5,.17,.1,.17,k%3);
   q.box(0,.34,1,.42,.68,.42,choose([0xd9d4c4,0x7a3b32,0x35566e]));q.tube([.2,.1,.65],[0,.75,.05],.02,.012,wood,4);
  });
  this.stash(-1322,597.5);this.stash(-1355,566);
  // Hockey rink nobody finished playing on.
  {const x=-1346,z=590,y=at(x,z,.12,.04);
   for(const s of [-1,1]){y.box(0,.02,s*9,8.6,.02,.09,0xa82a24);
    for(const k of [-1,1])y.tube([k*.9,0,s*9],[k*.9,1.15,s*9],.045,.045,0xc4342a,6);y.tube([-.9,1.15,s*9],[.9,1.15,s*9],.045,.045,0xc4342a,6);
    for(const k of [-1,1])y.tube([k*.9,1.15,s*9],[k*.75,0,s*9.9],.03,.03,0xd8dcde,5);for(let k=-3;k<=3;k++)y.tube([k*.26,1.12,s*9.02],[k*.22,0,s*9.88],.01,.01,0xd8dcde,3);}
   y.box(0,.02,0,8.6,.02,.09,0x2a4f8a);y.cyl(1.3,.02,2.2,.09,.09,.05,dark,8);
   for(const [a,b,r] of [[1.9,2.6,.7],[-2.2,-4,2.1],[3.2,-6.4,1.2]]){y.box(a,.05,b,.05,.04,1.3,wood,{yaw:r});y.box(a+sin(r)*.7,.05,b+cos(r)*.7,.3,.05,.06,dark,{yaw:r});}
  }
  // Jetty and boats on the east shore, beside the track from Lake Road.
  {let x=-1290;while(lakeDist(x,642)>-5&&x>-1320)x-=.5;const y0=L.y+.75,y=yard.at(x+4.5,y0,642);
   y.box(0,0,0,11,.12,2,wood);for(let i=-9;i<=9;i++)y.box(i*.57,.08,0,.5,.05,2.05,i%3?0x7a5f43:0x6a4f36);
   for(const a of [-5,-1.7,1.7,5])for(const s of [-1,1])y.tube([a,-1.2,s*.95],[a,.75,s*.95],.09,.09,0x4a3a2c,6);y.lump(1,.08,.2,3.4,.12,.7,1);
   this.hulk(x+4.5,642,PI/2,5.5,1,.87,L.y);
   const q=at(x+13.5,646.5,-1.2);q.box(0,1.5,0,1.9,1,.06,0xd8b23a);q.box(0,.6,0,.1,1.3,.08,wood);
   const p=textPlane('DANGER · THIN ICE',1.8,.9,{bg:'#e0b63a',fg:'#1c1a16',size:.17,glow:.8}),g=new T.Group();p.position.set(0,1.5,.05);g.add(p);this.put(g,x+13.5,646.5,-1.2+.0);
  }
  for(const [x,z,a,c] of [[-1283,652,.5,0x2a5f86],[-1281,633,1.9,0xb8392b]])if(this.valid(x,z,1.4)){Props.rowboat(at(x,z,a),c);this.solid(x,z,1.2,1.2).low=.9;}
  // The island: worth the walk across.
  for(const [a,r,s] of [[.3,5,1.2],[1.7,5.6,1],[2.9,4.6,1.35],[4.2,5.4,.95],[5.3,5,1.1]])this.plant(0,L.ix+sin(a)*r,L.iz+cos(a)*r,s);
  if(!this.pitch('tent',L.ix-.6,L.iz-.8,.9,1.3)){tent(at(L.ix-.6,L.iz-.8,.5),0x7a4a2a);this.solid(L.ix-.6,L.iz-.8,2.3,2.8);}
  fire(at(L.ix+2.6,L.iz+2.4),1);this.solid(L.ix+2.6,L.iz+2.4,.35,.35);this.lamps.push(new T.Vector3(L.ix+2.6,.66,L.iz+2.4));
  for(const [a,b] of [[3.8,-1.6],[-1,3.6],[1.4,4.4]])this.stash(L.ix+a,L.iz+b);
  // The snowmobile: light enough for the ice.
  this.parked.push({kind:'sled',x:-1276,z:628,yaw:-1.7,paint:0,snow:0,street:true});
 };

 // ---------- Derailed freight train ----------
 P.derail=function(yard){
  const GAUGE=.75;
  // Track: sleepers through the snow, rails, a torn gap at the wreck.
  RAIL.forEach((p,i)=>{
   const n=RAIL[i+1];if(!n||p.x<WORLD.x0-6||p.z<WORLD.z0-8)return;
   const torn=p.z>-70&&p.z<-10,g=yard.at(p.x,p.y,p.z,p.yaw),l=hypot(n.x-p.x,n.z-p.z),pitch=-Math.atan2(n.y-p.y,l),dy=(n.y-p.y)/2;
   for(let k=0;k<5;k++){if(torn&&rnd()<.35)continue;g.box(torn?rnd(-.4,.4):0,.04+dy*k/2.5,k*l/5,2.5,.16,.26,0x4a3b2f,{yaw:torn?rnd(-.5,.5):0});}
   if(torn&&(p.z>-58&&p.z<-24))return;
   for(const s of [-1,1]){g.box(s*GAUGE,.2+dy,l/2,.09,.16,l+.06,0x6b5a4e,{pitch});g.box(s*GAUGE,.285+dy,l/2,.07,.03,l+.06,0xaab2b6,{pitch});}
   if(i%3===0)g.lump(rnd(-.3,.3),.02,l/2,.62,.12,1.7,i%3);
  });
  for(const [x,z,a] of [[-1320,-47,.7],[-1315,-40,-.4],[-1322.5,-33,.25]]){const g=yard.at(x,ground(x,z)+.4,z,a);g.tube([0,.1,-4],[.6,1.1,0],.06,.06,0x7a6a5e,5);g.tube([.6,1.1,0],[-.4,.3,4.4],.06,.06,0x7a6a5e,5);}
  const under=(y,L)=>{
   y.box(0,1,0,2.5,.3,L,0x2c2e30);y.box(0,.75,0,.5,.4,L*.5,0x26282a);
   for(const e of [-1,1]){y.box(0,.62,e*(L/2-1.9),1.9,.32,2.5,0x232527);for(const q of [-.85,.85])for(const s of [-1,1])y.tube([s*.62,.5,e*(L/2-1.9)+q],[s*.8,.5,e*(L/2-1.9)+q],.46,.46,0x4a3f38,12);y.box(0,.95,e*(L/2+.25),.3,.28,.6,0x232527);}
  };
  const box=(col,open)=>y=>{
   under(y,12);y.box(0,2.62,0,2.9,2.95,12,col);y.box(0,4.14,0,3,.12,12.1,col,{shade:.75});
   for(const s of [-1,1]){for(let i=-7;i<=7;i++)if(abs(i)>1)y.box(s*1.47,2.6,i*.8,.05,2.9,.09,col,{shade:.78});
    y.box(s*1.48,2.5,open===s?1.9:0,.07,2.5,2.1,col,{shade:1.18});if(open===s)y.box(s*1.46,2.5,0,.06,2.4,1.9,0x15110e);
    for(let i=0;i<8;i++)y.box(s*1.1,1.2+i*.4,6.06,.45,.05,.06,steel);}
   y.lump(0,4.18,0,1.35,.2,5.8,1);
  };
  const tank=col=>y=>{under(y,11.6);y.tube([0,2.45,-5.3],[0,2.45,5.3],1.35,1.35,col,18);for(const e of [-1,1])y.ball(0,2.45,e*5.3,1.33,1.33,.5,col);y.cyl(0,3.6,0,.55,.5,.6,col,12);y.box(0,3.82,0,.6,.06,9,steel);for(const e of [-3.4,3.4])y.tube([0,2.45,e-.1],[0,2.45,e+.1],1.38,1.38,0x2c2e30,18);y.box(1.32,2.5,0,.06,.7,3,0xc8281e);y.lump(0,3.72,2.6,.8,.16,2,1);y.lump(0,3.72,-2.6,.8,.16,2,0);};
  const flat=y=>{under(y,13);y.box(0,1.22,0,2.8,.16,13,0x5d4a36);y.box(0,2.6,-2.9,2.45,2.6,6.1,0x2f6f86);for(const s of [-1,1])for(let i=0;i<9;i++)y.box(s*1.24,2.6,-5.6+i*.67,.04,2.4,.1,0x2f6f86,{shade:.8});y.lump(0,3.88,-2.9,1.15,.2,2.9,2);y.lump(0,1.28,3.4,1.2,.16,2.7,1);};
  const hopper=y=>{under(y,11.4);for(const s of [-1,1])y.box(s*1.3,2.4,0,.14,2.2,11.2,0x54606a);for(const e of [-1,1])y.box(0,2.4,e*5.55,2.7,2.2,.14,0x54606a);y.box(0,2.5,0,2.5,1.6,11,0x1d1d20);for(let i=0;i<7;i++)y.lump(rnd(-.4,.4),3.1,-4.5+i*1.5,1,.45,1,i%3);};
  const loco=y=>{
   under(y,14.5);const c=0x1f4f3a,k=0xd8a62e;
   y.box(0,1.28,0,3,.24,14.4,0x26282a);y.box(0,2.6,-1.4,2.3,2.5,9.6,c);y.box(0,2.75,4.6,2.95,2.9,2.7,c);y.box(0,2,6.4,2.5,1.4,1.4,c);y.box(0,4.25,4.6,3.05,.16,2.9,c,{shade:.8});
   y.box(0,3.45,5.98,2.3,.75,.06,0x142030);for(const s of [-1,1]){y.box(s*1.49,3.45,4.6,.05,.75,1.6,0x142030);y.box(s*1.17,2.1,-1.4,.03,.4,9.6,k);y.box(s*1.27,1.9,6.4,.03,.4,1.4,k);for(let i=0;i<9;i++)y.box(s*1.17,3,-5.6+i*.95,.04,.9,.6,dark);y.tube([s*1.45,1.4,-6.6],[s*1.45,2.35,-6.6],.03,.03,k,4);y.tube([s*1.45,2.35,-6.6],[s*1.45,2.35,3.2],.03,.03,k,4);}
   y.box(0,1.9,7.12,2.5,.4,.04,k);y.box(0,2.95,7.0,.7,.3,.2,0xffe2a0,{lit:true,shade:2});for(const q of [-4.4,-1.6])y.cyl(0,3.84,q,.62,.62,.2,0x26282a,14);
   y.lump(0,3.86,-2.4,1.05,.2,4.4,1);y.lump(0,4.32,4.6,1.4,.2,1.3,2);
  };
  const climbs=[];
  const track=z=>{const p=RAIL.reduce((a,b)=>abs(b.z-z)<abs(a.z-z)?b:a);return p;};
  const set=(draw,hl,x,z,yaw,{pitch=0,roll=0,lift=0,h=4.2,hw=1.45,up=true,shift=0}={})=>{
   const y0=ground(x,z)+lift;
   if(typeof draw==='string')this.lot.add(draw,x+cos(yaw)*shift,z-sin(yaw)*shift,yaw,{snow:.9,pose:{y:y0,pitch,roll,top:false}});
   else{const g=bake(draw);this.put(g,x+cos(yaw)*shift,z-sin(yaw)*shift,yaw,y0);g.rotation.set(pitch,yaw,roll,'YXZ');g.userData.reach=20;}
   this.hulk(x,z,yaw,hl,hw,h,y0);
   if(!up)return;
   climbs.push([x,z,yaw,hl,hw,y0+h]);
  };
  const scan=this.lot&&Autos.D.coach;
  for(const [m,hl,z,h] of scan?[['tanker',5.8,-130,3.9],['coach',7.85,-115.8,4.2],['coach',7.85,-99.6,4.2]]:[[hopper,5.7,-126,3.4],[box(0x7a3a2a),6,-112.6,4.2],[box(0x35566e,1),6,-99,4.2]]){const p=track(z);set(m,hl,p.x,p.z,p.yaw,{h,lift:.28,up:z>-120});}
  {const p=track(-84.6);set(flat,6.5,p.x+.4,p.z,p.yaw+.07,{h:1.32,lift:.2,up:false});
   this.top({x:p.x+.4-sin(p.yaw+.07)*2.9,z:p.z-cos(p.yaw+.07)*2.9,yaw:p.yaw+.07,hl:3.05,hw:1.22,h:3.95,y:ground(p.x,p.z)+.2});}
  set(box(0x6d5a34),6,-1313.4,-71.5,.8,{roll:-.05});
  set(scan?'tanker':tank(0xb9bfc2),5.7,-1322.5,-59.5,-.55,{roll:PI/2,lift:1.45,h:1.35,hw:1.6,up:false,shift:-2.3});
  if(scan)set('coach',7.85,-1313.6,-46,1.15,{roll:.07,pitch:.02,h:4.2});else set(box(0x7f8a52,-1),6,-1314.5,-45,1.2,{roll:.07,pitch:.02});
  if(!scan)set(tank(0x2f3a42),5.7,-1324.5,-40,.3,{roll:-.12,h:3.75,up:false});
  if(scan)set('railcar',10.4,-1319,-29.5,-.62,{roll:.1,pitch:-.02,lift:-.25,h:4.1,up:false});else set(box(0x8a4a2e),6,-1316.5,-27.5,-.75,{roll:PI/2*.97,lift:1.5,h:1.45,hw:2,up:false,shift:-2.6});
  if(scan)set('loco',8.5,-1323.5,-8,.34,{roll:.13,pitch:.05,lift:-.2,h:4.1,up:false});else set(loco,7.2,-1323,-12,.32,{roll:.16,pitch:.05,lift:-.2,h:3.85});
  // Ploughed-up earth, spilled cargo, coal, barrels.
  for(let i=0;i<26;i++){const x=-1318+rnd(-10,10),z=rnd(-76,-2);if(!this.valid(x,z,.7))continue;
   const g=yard.at(x,ground(x,z),z,rnd(0,6)),k=i%4;
   if(k===0){g.box(0,.4,0,.85,.8,.85,choose([0x9a7748,0x86663c]));g.box(0,.83,0,.83,.07,.83,snow);this.solid(x,z,.43,.43).low=.85;}
   else if(k===1){g.tube([-.45,.32,0],[.45,.32,0],.31,.31,choose([0xb0392c,0x2f6d8a,0x6d6f3a]),10);}
   else if(k===2)g.lump(0,-.1,0,rnd(.8,1.6),rnd(.4,.8),rnd(.8,1.4),0);
   else g.box(0,.07,0,rnd(1,2.6),.1,.22,0x4a3b2f,{roll:rnd(-.1,.1)});}
  for(const [x,z,s] of [[-1323,-47,1.5],[-1319.5,-50,1],[-1326,-52,.9]]){if(!this.valid(x,z,.3))continue;fire(yard.at(x,ground(x,z),z),s);this.solid(x,z,.45,.45);}
  this.lamps.push(new T.Vector3(-1321,.66,-49));
  for(const [x,z] of [[-1310.5,-56],[-1319,-34],[-1312,-15],[-1314.6,-98]])this.stash(x,z);
  this.cache(-1313.4,-71.5,ground(-1313.4,-71.5)+4.2);
  // Side ladders wherever there is room to stand once everything lies in place.
  for(const [x,z,yaw,hl,hw,y] of climbs)search:for(const e of [1,-1,.6,-.6])for(const s of [1,-1]){
   const a=e*(hl-.9),at=w=>[x+sin(yaw)*a+cos(yaw)*s*w,z+cos(yaw)*a-sin(yaw)*s*w],[bx,bz]=at(hw+.6),[qx,qz]=at(hw+1.4),[tx,tz]=at(hw-.6);
   if(this.valid(bx,bz,.36)&&this.valid(qx,qz,.36)&&abs((this.topAt(tx,tz)?.y??-9)-y)<.3){this.ladder(yard,bx,bz,tx,tz,y);break search;}
  }
  // Signal that still says stop.
  {const p=track(4),x=p.x+3,z=p.z,g=yard.at(x,ground(x,z),z,PI);g.tube([0,0,0],[0,5,0],.09,.07,steel,7);g.box(0,4.6,.12,.5,1.3,.18,dark);this.solid(x,z,.15,.15);
   const m=new T.Mesh(new T.SphereGeometry(.15,8,6),new T.MeshBasicMaterial({color:new T.Color(0xff2414).multiplyScalar(2.2)})),q=new T.Group();q.add(m);this.put(q,x,z-.24,0,ground(x,z)+4.9);this.blinkers.push([m,0]);}
 };
 P.outposts=function(){
  const yard=new Props.Yard(36);
  this.mooseLake(yard);this.derail(yard);this.rooftops(yard);this.mallRoof(yard);this.garrison(yard);
  for(const m of yard.meshes()){m.visible=false;this.scene.add(m);this.meshes.push(m);}
 };
 // ---------- Army, camps and rubbish (gear-data.js) ----------
 // A camping tent as model; false without the data.
 P.pitch=function(name,x,z,yaw,r=1.2,snow=.8){
  if(!this.lot||!Autos.D[name])return false;
  this.lot.add(name,x,z,yaw,{snow,pose:{top:false}});this.solid(x,z,r,r).low=1.5;return true;
 };
 P.garrison=function(yard){
  if(!this.lot||!Autos.D.army)return;
  const at=(x,z,yaw=0)=>yard.at(x,ground(x,z),z,yaw);
  const room=(hl,hw,x,z,yaw,r=hw+.15)=>{for(let k=-3;k<=3;k++)if(!this.valid(x+sin(yaw)*(hl-hw)*k/3,z+cos(yaw)*(hl-hw)*k/3,r))return false;return !this.parked.some(p=>hypot(p.x-x,p.z-z)<hl+3);};
  // Nearest free place around (x,z), a wreck for the scenery or one to drive.
  const put=(name,x,z,yaw,{ride=false,snow=.7,road=5,reach=9}={})=>{
   const D=Autos.D[name];
   for(let i=0;i<60;i++){
    const d=reach*Math.sqrt(i/60),a=x+sin(i*2.4)*d,b=z+cos(i*2.4)*d;
    if(roadDist(a,b)<road+D.hw||!land(a,b)||!room(D.hl,D.hw,a,b,yaw)||abs(ground(a+sin(yaw)*D.hl,b+cos(yaw)*D.hl)-ground(a-sin(yaw)*D.hl,b-cos(yaw)*D.hl))>1.2)continue;
    if(ride&&![1,-1].some(s=>[1,2,3,4,5,6,7,8].every(t=>{const r=(D.hl-D.hw*.8+t)*s;return this.valid(a+sin(yaw)*r,b+cos(yaw)*r,D.hw+.12);})))continue;
    if(ride)this.parked.push({kind:name,x:a,z:b,yaw,paint:0,snow,street:true});
    else{this.lot.add(name,a,b,yaw,{snow});block(this,a,b,yaw,2*D.hl-.2,D.hw);}
    return [a,b];
   }
   return null;
  };
  // Roadblock: lorry and Humvee stand behind the barriers as they were left.
  const p=this.post;
  if(p){
   const q=(u,w)=>[p.x+cos(p.yaw)*u+sin(p.yaw)*w,p.z-sin(p.yaw)*u+cos(p.yaw)*w];
   put('army',...q(16,20),p.yaw+.12,{snow:.9});put('humvee',...q(-14,14),p.yaw-.5);put('humvee',...q(15,-20),p.yaw+2.7,{ride:true,snow:.5,reach:18});
  }
  // Bunker: the hunter had friends in the army.
  const b=site('bunker');
  put('humvee',b.x-15,b.z+12,.5,{ride:true,snow:.8,reach:16});put('army',b.x+18,b.z+13,-.4,{snow:1,reach:16});
  // Evacuation point: a lorry with the keys in it, one that never left, tents
  // of those who waited.
  const e=this.evac;
  if(e){
   put('army',e.x+15,e.z-1,2.9,{snow:1});put('humvee',e.x+3,e.z+15,1.4);
   [['dome',-2.6,13.2,.4],['camp',5.4,13.6,2.7],['tent',9.6,2.6,-1],['dome',-12.5,-9,1.9]].forEach(([n,u,w,a])=>{if(this.valid(e.x+u,e.z+w,1.5))this.pitch(n,e.x+u,e.z+w,a);});
   put('army',e.x-14,e.z+2,.15,{ride:true,snow:.6,reach:28});
  }
  // Campsite in the woods: whoever fled from the towns.
  const m=this.meadow(-930,-260,11)||this.meadow(-300,560,11);
  if(m){
   const [x,z]=m;this.camp=m;
   [['dome',0],['tent',1.15],['camp',2.3],['dome',3.5],['tent',4.75]].forEach(([n,a],i)=>{const u=x+sin(a)*6.4,w=z+cos(a)*6.4;this.pitch(n,u,w,a+PI+(i%2?.25:-.2));});
   fire(at(x,z),1.15);this.solid(x,z,.42,.42);this.lamps.push(new T.Vector3(x,.66,z));
   for(const a of [.6,1.8,3,4.2,5.5])at(x+sin(a)*2.5,z+cos(a)*2.5,a+PI/2).tube([-.75,.24,0],[.75,.24,0],.22,.2,wood,8);
   put('humvee',x+12,z+6,2.2,{ride:true,snow:.9,reach:12});
   this.stash(x+3.4,z-3.1);this.stash(x-3.6,z+2.9);
   for(let i=0;i<4;i++)this.lot.add('bag',x+9.4+(i%2)*.6,z-2+i*.5,i*1.7,{snow:.6,pose:{top:false}});
   spots.push(['Zeltplatz',x,z,14]);
  }
  // Skips with bags behind the shops, along the mall and by the petrol stations.
  const skip=(x,z,yaw)=>{
   const D=Autos.D.dumpster;
   if(!room(1.3,.95,x,z,yaw+PI/2,.98)||roadDist(x,z)<6||this.ladders.some(l=>hypot(l.x-x,l.z-z)<3)||this.items.some(d=>hypot(d.x-x,d.z-z)<2.2))return false;
   this.lot.add('dumpster',x,z,yaw,{snow:.8});block(this,x,z,yaw+PI/2,2*D.hw,D.hl);
   for(let i=0;i<4;i++){const u=(i%2?1:-1)*(1.75+.3*(i>>1)),w=.35-.6*(i>>1);const a=x+cos(yaw)*u+sin(yaw)*w,b=z-sin(yaw)*u+cos(yaw)*w;if(this.valid(a,b,.2))this.lot.add('bag',a,b,i*1.9,{snow:.6,pose:{top:false}});}
   return true;
  };
  for(const r of this.roofs)search:for(const [nx,nz] of [[0,-1],[0,1],[1,0],[-1,0]])for(const u of [.45,-.45,0,.75,-.75]){
   const x=r.x+(nx?nx*(r.hw+1.35):u*r.hw),z=r.z+(nz?nz*(r.hd+1.35):u*r.hd);
   if(this.valid(x+nx*2.6,z+nz*2.6,.5)&&skip(x,z,Math.atan2(nx,nz)))break search;
  }
  for(const [x,z,a] of [[-720+34.6,-426,PI/2],[-720+34.6,-450,PI/2],[-720-34.6,-428,-PI/2],[-730,-456.6,PI],[-700,-456.6,PI]])skip(x,z,a);
 };
 // ---------- Horde mode ----------
 // Test ground on an empty meadow, built only when the mode is chosen: a shop
 // with a flat roof, two homes, cars, a bus and red barrels.
 P.arena=function(X,Z){
  this.clearWoods(X,Z,78);
  const yard=new Props.Yard(36),at=(x,z,yaw=0)=>yard.at(x,ground(x,z),z,yaw);
  this.shop({x:X,z:Z,sign:1},0);const r=this.arenaRoof=this.roofs[this.roofs.length-1];
  this.home(X-27,Z-9,0,3,this.look(X-27,Z-9,1));this.home(X+27,Z-15,0,1,this.look(X+27,Z-15,1));
  const car=(name,dx,dz,yaw,hl,hw,snow=.8)=>{const x=X+dx,z=Z+dz;if(this.lot)this.lot.add(name,x,z,yaw,{variant:floor(rnd()*60),snow});else this.top({x,z,yaw,hl,hw,h:1.45});block(this,x,z,yaw,2*hl-.25,hw);};
  car('bus',-15,16,1.9,5.3,1.25,1);car('classic',20,14,.4,2.4,.95);car('suv',23,8,2.2,2.4,.98);car('wagon',-9,24,.9,2.4,.95);car('pickup',10,-22,1.2,2.6,1);car('merc',-24,-24,2.7,2.4,.95);
  for(const [a,b,w] of [[-19,2,4],[14,20,5],[-4,-19,5]])for(let i=0;i<w;i++){const x=X+a+i*1.15,z=Z+b,y=at(x,z);y.box(0,.35,0,1.1,.7,.6,0x9a8f78);y.lump(0,.68,0,.5,.12,.28,i%3);this.solid(x,z,.55,.3).low=.8;this.top({x,z,yaw:0,hl:.3,hw:.55,h:.74});}
  for(const [a,b] of [[11,9],[-12,8.6]]){fire(at(X+a,Z+b),1.2);this.solid(X+a,Z+b,.4,.4);this.lamps.push(new T.Vector3(X+a,.66,Z+b));}
  // Supplies on the roof.
  for(const [a,b] of [[4.4,-2.6],[-3.4,-3.8]])this.cache(X+a,Z+b,this.topAt(X+a,Z+b).y);
  this.attachLadder(r);
  for(const m of yard.meshes()){m.visible=false;this.scene.add(m);this.meshes.push(m);}
  this.lot?.ready();
  const barrels=[],mat=new T.MeshStandardMaterial({color:0xc4261c,roughness:.5}),band=new T.MeshStandardMaterial({color:0xe9e2d2,roughness:.6}),g=new T.CylinderGeometry(.33,.33,.95,14),b2=new T.CylinderGeometry(.34,.34,.16,14),cap=new T.CylinderGeometry(.3,.33,.05,14);
  for(const [a,b] of [[3,9.4],[-6,10.5],[11.6,-2],[-11.5,-3],[1,-9.5],[-8,-10],[9,-10.5],[17,3],[-20,10],[4,19],[24,-3],[-3,27],[-30,4]]){
   const x=X+a,z=Z+b;if(!this.valid(x,z,.6))continue;
   const m=new T.Group(),y=ground(x,z);for(const [q,o,n] of [[g,.475,mat],[b2,.52,band],[cap,.97,band]]){const e=new T.Mesh(q,n);e.position.y=o;e.castShadow=e.receiveShadow=true;m.add(e);}
   m.position.set(x,y,z);this.scene.add(m);barrels.push({x,z,y,mesh:m,live:true,t:0});
  }
  this.last.x=9999;return barrels;
 };
})();
