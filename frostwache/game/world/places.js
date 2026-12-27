'use strict';
/* Landmarks of the larger county: the interstate and its traffic jam, the
   mall, Millbrook with its HELP roofs, the fire lookout, the hunter's bunker,
   the cemetery and the crash site. Adds methods to County; called from its
   constructor. Everything is an original low-poly build on Props.Yard.
   Halls are walk-in rooms of any size: {x,z,hw,hd,floor,inside,outside,lamps}. */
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
  for(const [a,b,w,d] of solids)this.solid(o.x+a,o.z+b,w,d);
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
  if(ax<.08||az<.08)return void c.solid(x,z,ax<.08?half:len/2,ax<.08?len/2:half);
  const n=Math.ceil(len/(1.5*half));
  for(let i=0;i<n;i++){const t=(i/(n-1)-.5)*(len-half*1.7);c.solid(x+sin(yaw)*t,z+cos(yaw)*t,half*.86,half*.86);}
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
 function fire(y,s=1){
  y.cyl(0,0,0,.32*s,.36*s,.72*s,0x4a3a30,10);
  y.cyl(0,.66*s,0,.27*s,.06,.62*s,0xff8a2a,6,{lit:true,shade:1.7});
  y.cyl(.05,.66*s,.04,.16*s,.03,.4*s,0xffd36a,5,{lit:true,shade:2});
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

 P.town=function(at){
  const names=['DINER','SHERIFF','MARKET','MOTEL'],cols=[brick,0x8d8a7c,0x5d6b74,0x9a6a4a];
  let n=0,k=0,roofs=0;
  for(const l of this.townPlan){
   if(l.shop){
    const {x,z,sign}=l,i=n++,h=i%2?6.6:4.4,w=16,d=11,front=sign>0?0:PI;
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
     if(i%2===0){y.root.makeTranslation(5.4,h+.65,3.4);fire(y);y.root.identity();
      for(const [a,b] of [[3.9,3.2],[5.1,4.6]]){y.box(a,h+.95,b,.45,.06,.45,0x2f6d8a);y.box(a-.2,h+1.2,b,.05,.5,.45,0x2f6d8a);}}
     else{y.box(-5,h+1.2,3.2,2.2,1.1,2,0xc77a2a,{pitch:.0});y.box(-5,h+1.8,3.2,2.3,.1,2.1,snow);}
     y.box(-1.2,h+1.05,4.2,1.8,.8,1,0x9aa0a4);y.lump(-1.2,h+1.42,4.2,.9,.2,.5,2);
    });
    for(const m of bake(y=>{y.box(0,h+.66,-.6,13.4,.05,5.4,0x34373a);letters(y,'HELP',0,h+.72,-.6,4.2);},'paint').children.slice())g.add(m);
    const label=textPlane(names[i],5.4,1.15,{bg:'#20262b',fg:'#ffd9a0',glow:1.15});label.position.set(0,3.55,sign*(d/2+.1));label.rotation.y=front;
    g.add(label);for(const m of top.children.slice())g.add(m);
    this.put(g,x,z).userData.reach=34;
    this.solid(x,z,w/2,d/2);this.homes.push([x,z,w,d,false]);
    this.lamps.push(new T.Vector3(x,.66,z+sign*(d/2+1.4)));
    this.stash(x+7.2,z+sign*(d/2+1.6));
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
  const S=(u,v,w,d)=>solids.push([u,v,w,d]);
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
   for(const [u,v] of [[-29.6,13],[-25,13],[-29.6,17.4],[-25,17.4]]){y.cyl(u,.05,v,.1,.1,.75,steel,6);y.cyl(u,.78,v,.8,.8,.07,0xd8cfbd,12);for(const s of [-1,1]){y.box(u+s*1.25,.45,v,.5,.1,.9,red);y.box(u+s*1.5,.85,v,.1,.8,.9,red);}S(u,v,1.5,.6);}
   for(const v of [13,17])shelf(-13.2,v,7,.7,1.1,[0xf0f0ec,0x6fb58a,0xd85a52,0x7fb0d8]);
   y.box(-9.6,1.5,20.3,1.2,.36,.06,0x44d07a,{lit:true,shade:1.6});y.box(-9.6,1.5,20.3,.36,1.2,.06,0x44d07a,{lit:true,shade:1.6});
   for(const v of [12.6,16.6])for(let i=0;i<5;i++){const u=9.4+i*1.8;y.box(u,.4,v,1.4,.8,.6,0x4b4f55);y.box(u,1.2,v-.1,1.3,.8,.1,dark);y.box(u,1.2,v-.04,1.16,.66,.03,choose([0x6fa8d8,0x9ab7c8,0x26323c]),{lit:true,shade:rnd(.4,1.4)});}
   for(const v of [12.6,16.6])S(13,v,4.3,.35);
   for(let i=0;i<4;i++){const u=22.6+i*2.4;y.box(u,.18,18.6,1.1,.3,2.1,0x8c8f86);y.box(u,.38,18.2,1.05,.12,1.4,choose([0x3d5a78,0x7a3b32,0x4c6b4e]));y.box(u,.4,19.4,.8,.16,.4,0xe8e6dc);}
   y.box(30.2,.6,12,1.6,1.2,2.4,0x4d5a42);S(30.2,12,.8,1.2);
   y.root.makeTranslation(24.6,.05,13.8);fire(y,.8);y.root.identity();S(24.6,13.8,.35,.35);
   letters(y,'HELP',26.4,.09,10.9,1.5);
   // Concourse: dry fountain with the tree nobody took down, benches, kiosks.
   y.cyl(0,0,1,3.4,3.4,.55,0xa79c8c,22);y.cyl(0,.5,1,3,3,.08,0x54707e,22);y.cyl(0,.5,1,1.3,1.1,.5,0xa79c8c,14);
   y.root.makeTranslation(0,.95,1);pine(y,5.4,true);y.root.identity();S(0,1,3.1,2.4);S(0,1,2.4,3.1);
   for(const u of [-24,-14,14,24]){
    y.box(u,.4,1,2.6,.8,1.4,0x8a7a66);for(let i=0;i<5;i++)y.ball(u-.9+i*.45,1.1+.15*(i%2),1+rnd(-.3,.3),.42,.55,.42,i%2?0x3a5f41:0x4f7a4c);S(u,1,1.3,.7);
    for(const s of [-1,1]){y.box(u,.45,1+s*1.35,2.2,.1,.5,wood);y.box(u,.22,1+s*1.35,1.8,.4,.1,steel);}S(u,1,1.1,1.6);
   }
   for(const [u,v,c] of [[-8.6,5.2,0x2f5a6e],[8.8,-3.6,0x8f3a2e]]){y.box(u,.5,v,2.6,1,1.8,c);y.box(u,1.04,v,2.8,.08,2,0xe4dccb);for(const a of [-1,1])for(const b of [-1,1])y.box(u+a*1.2,1.6,v+b*.8,.07,1.1,.07,steel);S(u,v,1.35,.95);}
   // Shopping trolleys pushed into a barricade at the south door.
   for(const [u,v,a] of [[-3,18.4,.3],[-1.9,18.9,-.5],[2.6,18.3,1.2],[3.1,16.8,.2],[-3.2,16.6,-.9]]){
    y.root.makeRotationY(a).setPosition(u,0,v);y.box(0,.75,0,.6,.45,.95,0xaab2b6,{shade:.9});y.box(0,.77,0,.5,.44,.85,0x3b4145);y.box(0,1.05,-.6,.62,.05,.06,red);for(const s of [-1,1])for(const e of [-1,1])y.box(s*.25,.25,e*.4,.05,.5,.05,steel);y.root.identity();S(u,v,.42,.42);
   }
   // Blood, paper and fallen panels: something happened here.
   for(let i=0;i<46;i++)y.box(rnd(-31,31),F+.012,rnd(-6,8),rnd(.2,.45),.01,rnd(.25,.4),choose([0xe9e4d8,0xcfc8b8,0xb8b0a0]),{yaw:rnd(0,6)});
   for(let i=0;i<14;i++){const u=rnd(-30,30),v=rnd(-6,18);y.cyl(u,F+.008,v,rnd(.3,.95),rnd(.3,.9),.012,0x4d0e0c,9);}
   // Festoon lights along the concourse.
   for(const v of [-6.4,8.4])for(let i=-15;i<=15;i++)y.ball(i*2.1,2.9+.22*abs(sin(i*1.6)),v,.075,.075,.075,i%6===3?0x3a3027:0xffc76a,{lit:true,shade:i%6===3?1:1.9});
  },true);
  for(const [u,t,bg] of L){const p=textPlane(t,t.length>8?7.4:5,1,{bg,fg:'#fff1d2',glow:1.4});p.position.set(u,t==='CINEMA'?4.85:3.95,-D+.36);inside.add(p);}
  for(const [u,t,bg] of [[-26.4,'DINER','#7a231c'],[-13.2,'PHARMACY','#1f5a3c'],[13.2,'ELECTRONICS','#28384e'],[26.4,'STORAGE','#4a463c']]){
   const p=textPlane(t,5.2,1,{bg,fg:'#fff1d2',glow:.9});p.rotation.x=-PI/2;p.position.set(u,.085,7.6);inside.add(p);}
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
  for(const [x,z] of [[-734,-368],[-706,-394]]){const y=at(x,z);y.box(0,1.1,0,2.4,.06,5,0x4b6a7a);for(const a of [-1,1])for(const b of [-1,1])y.box(a*1.1,.55,b*2.3,.07,1.1,.07,steel);for(let i=0;i<4;i++)y.box(rnd(-.2,.2),.7,-1.7+i*1.1,.6,.45,.95,0xaab2b6);y.lump(0,1.12,0,1.3,.2,2.6,1);this.solid(x,z,1.2,2.5);}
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
  for(const [a,b,fn,...r] of [[9,8,Props.woodpile,2.2],[-9,9,Props.trashCans,2]])if(this.valid(s.x+a,s.z+b,1.2)){fn(y(s.x+a,s.z+b,rnd(0,6)),...r);this.solid(s.x+a,s.z+b,.9,.6);}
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
   this.solid(a,b,.42,.16);
  }
  for(let i=-9;i<=9;i++)for(const q of [-1,1]){
   const a=s.x+12+i*1.75,b=s.z+q*17.6;if(q>0&&abs(i)<2||!this.valid(a,b,.2))continue;
   const y=at(a,b);y.box(0,1.05,0,1.75,.06,.06,dark);y.box(0,.35,0,1.75,.06,.06,dark);for(let e=0;e<6;e++)y.box(-.75+e*.3,.65,0,.05,1.3,.05,dark);this.solid(a,b,.87,.08);
  }
  this.stash(s.x+4,s.z+9);this.stash(s.x+22,s.z-11);this.stash(x+7,z-6);
 };

 // A small airliner that did not make it to Bangor.
 P.crash=function(at){
  const s=site('plane'),white=0xdfe3e6,stripe=0x2f5f8a,yaw=PI/2-.32;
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
  const P2=(u,w)=>[s.x+u*cos(yaw)+w*sin(yaw),s.z-u*sin(yaw)+w*cos(yaw)];
  const [tx,tz]=P2(3.4,-9.5),t=at(tx,tz,yaw+.5);
  t.tube([0,1.2,2],[0,1.7,-5],1.45,.6,white,12);t.tube([0,1.2,2.05],[0,1.2,2],1.25,1.25,0x17191b,12);
  t.box(0,4,-4.3,.2,4,1.9,stripe,{pitch:-.35});t.box(0,2.2,-4.6,5.4,.16,1.3,white);t.lump(0,2.6,-1,.9,.3,2.6,1);
  for(const [u,w,l] of [[0,1,1.5],[0,4,1.5],[0,7,1.5],[0,10,1.4],[3.4,-8.5,1.4],[2.2,-12,1.3],[5.2,3.6,1.3],[8.6,4.4,1.1],[-3.8,3,1.2]]){const [a,b]=P2(u,w);this.solid(a,b,l*.92,l*.92);}
  for(let i=0;i<34;i++){
   const [a,b]=P2(rnd(-9,11),rnd(-24,14));if(!this.valid(a,b,.5))continue;
   const q=at(a,b,rnd(0,6)),c=choose([white,stripe,0x8e969b,0x5a3a2c,0x2a4a5e]);
   if(rnd()<.35){q.box(0,.25,0,.5,.4,.75,c);q.lump(0,.42,0,.3,.12,.4,1);}else q.box(0,.12,0,rnd(.4,1.6),.06,rnd(.3,1.1),c,{roll:rnd(-.3,.3),pitch:rnd(-.3,.3)});
  }
  const [fx,fz]=P2(-3.4,-4.5);fire(at(fx,fz),1.3);
  this.lamps.push(new T.Vector3(fx,.66,fz));
  this.wreckSmoke=[fx,ground(fx,fz)+1.6,fz,.3];
  this.homes.push([s.x,s.z,16,5,false]);
  for(const [u,w] of [[-5,-7],[6,-3.4],[-3,13]])this.stash(...P2(u,w));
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
 // Both carriageways are choked. In every row one lane or the shoulder stays
 // open and wanders, so there is always a way through at walking pace, and
 // stretches of open road between the pile-ups to pick up speed.
 P.jam=function(){
  const road=Roads.byName('Interstate 95'),yard=new Props.Yard(36);
  const at=(x,z,yaw=0,dy=-.03)=>yard.at(x,ground(x,z)+dy,z,yaw);
  const cross=(x,z)=>{ // near a junction another road comes close
   for(const r of Roads.list)if(r!==road&&r.cls!==1){const q=r.path[0],e=r.path[r.path.length-1];if(hypot(q[0]-x,q[1]-z)<17||hypot(e[0]-x,e[1]-z)<17)return true;}
   return false;
  };
  const pileups=[[90,600],[690,1190],[1270,1740],[1850,2250],[2330,2720]];
  this.jamCars=0;
  Roads.walk(road,3.6,(x,z,yaw,t)=>{
   if(cross(x,z)||t>road.len-30||rnd()<.05)return;
   barrier(at(x,z,yaw),3.6);
   block(this,x,z,yaw,3.6,.34);
  },8);
  const lanes=[2.85,6.65],open={'-1':1,'1':0};
  let gap={'-1':0,'1':0};
  Roads.walk(road,6.7,(x,z,yaw,t)=>{
   const heavy=pileups.some(([a,b])=>t>a&&t<b);
   if(cross(x,z)||bridge(x,z)&&rnd()<.4)return;
   for(const s of [-1,1]){
    if(gap[s]>0){gap[s]--;continue;}
    if(rnd()<.1){open[s]=1-open[s];gap[s]=1;continue;}
    const lane=1-open[s];
    if(rnd()>(heavy?.9:.28))continue;
    const off=s*(lanes[lane]+(lane?.35:-.2)),px=x+cos(yaw)*off+sin(yaw)*rnd(-.8,.8),pz=z-sin(yaw)*off+cos(yaw)*rnd(-.8,.8);
    const dir=yaw+(s>0?PI:0)+(rnd()<.16?rnd(-.3,.3):rnd(-.05,.05)),k=rnd();
    // Long vehicles start behind the previous car instead of on top of it.
    const ahead=hl=>[px+sin(yaw)*(hl-2.3),pz+cos(yaw)*(hl-2.3)];
    if(k<.07&&heavy){const a=choose([0xb9bec2,0x8a4a3a,0x4a6a80,0xd8d4c8]),b=choose([0x7c2a24,0x2c4a66,0x3c4a3c]);
     if(!this.lot){lorry(at(px,pz,dir),a,b);block(this,px,pz,dir,13,1.25);}
     else{const big=['semi','trailer','semi'][floor(rnd()*3)],hl=Autos.D[big].hl,[a,b]=ahead(hl);this.lot.add(big,a,b,dir,{variant:floor(rnd()*60),snow:rnd(.3,1.2)});block(this,a,b,dir,2*hl-.3,1.25);}
     gap[s]=this.lot?2:1;}
    else if(k<.1&&heavy){if(this.lot){const [a,b]=ahead(5.4);this.lot.add('bus',a,b,dir,{snow:rnd(.3,1.2)});block(this,a,b,dir,10.6,1.25);}else{bus(at(px,pz,dir));block(this,px,pz,dir,10.6,1.25);}gap[s]=1;}
    else if(k<.17&&this.lot){const [a,b]=ahead(3.2);this.lot.add('van',a,b,dir,{variant:floor(rnd()*60),snow:rnd(.2,1.2)});block(this,a,b,dir,6.3,1.15);}
    else{
     const kind=choose([0,0,0,1,1,2,4]),paint=choose(Props.carColors),snow=rnd()<.2?0:rnd(.35,1.15),open=rnd()<.2;
     if(this.spare(px,pz,dir,kind,paint,snow,.1)){this.jamCars++;continue;}
     this.wreckCar(at,px,pz,dir,-.03,kind,paint,snow,open);
     block(this,px,pz,dir,4.5,.95);
     // Some still blink their hazards or light the lane ahead.
     if(rnd()<.16){const q=at(px,pz,dir);for(const a of [-1,1])for(const b of [-1,1])q.box(a*.72,.72,b*2.36,.26,.13,.06,0xffa024,{lit:true,shade:2.2});}
     if(rnd()<.12){const q=at(px+cos(yaw)*1.6*s,pz-sin(yaw)*1.6*s,dir);q.box(0,.3,-1.4,.5,.42,.75,choose([0x7a3b32,0x35566e,0x4a4038]));}
    }
    this.jamCars++;
   }
  },20);
  // Fires someone kept going on the verge.
  Roads.walk(road,()=>rnd(110,190),(x,z,yaw)=>{
   const s=choose([-1,1])*11.4,a=x+cos(yaw)*s,b=z-sin(yaw)*s;
   if(roadDist(a,b)<4.9||!this.valid(a,b,.8))return;
   fire(at(a,b),1.1);this.solid(a,b,.4,.4);this.lamps.push(new T.Vector3(a,.66,b));
   for(const q of [-1,1]){const c=a+sin(yaw)*q*1.7,d=b+cos(yaw)*q*1.7;if(this.valid(c,d,.5)){const y=at(c,d,yaw+q);y.box(0,.4,0,.5,.07,.5,0x2f6d8a);y.box(0,.7,-.22,.5,.5,.06,0x2f6d8a);}}
  },140);
  // Overhead signs.
  for(const [t,a,b] of [[300,'PORTLAND · 128 mi','EVACUATION ROUTE'],[1010,'EXIT 12 · MILLBROOK','PINE RIDGE MALL'],[1800,'BANGOR · 61 mi','ALL LANES CLOSED'],[2420,'CAPE HAVEN','ROAD CLOSED AHEAD']])
   Roads.walk(road,1e9,(x,z,yaw)=>{
    const y=at(x,z,yaw);
    for(const s of [-1,1]){const px=x+cos(yaw)*s*11,pz=z-sin(yaw)*s*11;y.box(s*11,3.2,0,.35,6.4,.35,0x8d9499);this.solid(px,pz,.3,.3);}
    for(const h of [5.9,6.5])y.box(0,h,0,22,.12,.12,0x8d9499);y.box(0,6.62,0,22,.1,.35,snow);
    const g=new T.Group();
    for(const [u,txt,bg] of [[-5,a,'#135c46'],[5.2,b,b.includes('CLOSED')||b.includes('EVAC')?'#7a3c10':'#135c46']])
     for(const f of [0,PI]){const p=textPlane(txt,8,1.7,{bg,fg:'#fff',size:.44,glow:.7});p.position.set(u,6.2,f?-.12:.12);p.rotation.y=f;g.add(p);}
    this.put(g,x,z,yaw).userData.reach=26;
   },t);
  // Army roadblock where Main Street meets the interstate: overrun.
  Roads.walk(road,1e9,(x,z,yaw)=>{
   for(const [u,w,r] of [[15.5,6,.2],[15.8,-6,-.1],[-15.5,2,PI]]){
    const px=x+cos(yaw)*u+sin(yaw)*w,pz=z-sin(yaw)*u+cos(yaw)*w;
    if(roadDist(px,pz)<5||!this.valid(px,pz,2.6))continue;
    tent(at(px,pz,yaw+r+PI/2));this.solid(px,pz,3,3);
   }
   for(let i=0;i<9;i++){const u=-9+i*2.1,px=x+cos(yaw)*u+sin(yaw)*13,pz=z-sin(yaw)*u+cos(yaw)*13;if(abs(u)<1||i===2||i===6||!this.valid(px,pz,.7))continue;
    const y=at(px,pz,yaw);for(let k=0;k<2;k++)for(let q=0;q<3;q++)y.lump(-.6+q*.6,k*.3,0,.42,.32,.36,q+k);y.box(0,.32,0,1.8,.62,.55,0x8a7d5e);this.solid(px,pz,.95,.35);}
   this.stash(x+cos(yaw)*13+sin(yaw)*11,z-sin(yaw)*13+cos(yaw)*11);
  },585);
  for(const m of yard.meshes()){m.visible=false;this.scene.add(m);this.meshes.push(m);}
  this.jamTris=yard.tris;
 };
})();
