'use strict';
// Moose Lake. The ice carries people, zombies and the snowmobile. Anything
// heavier strains it: slowly while it keeps moving, fast once it stops. Three
// warnings, then the vehicle goes through; the driver gets out on the edge and
// the vehicle turns up again where it was first found.
const Lake=(()=>{
 let strain=0,stage=0,marks=[],sinking=null,night=0;
 const white=new T.MeshBasicMaterial({color:0xcfe4ea,transparent:true,opacity:.62,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}),
  deep=new T.MeshPhongMaterial({color:0x04141b,specular:0x6f8d99,shininess:90,polygonOffset:true,polygonOffsetFactor:-3}),
  floe=new T.MeshLambertMaterial({color:0xb9d5de});
 const level=(x,z)=>LAKE.y+.05+(v.snow.cover?.(x,z)||0);
 // Jagged cracks running out from a point.
 function crack(x,z,size,arms=7){
  const P=[],I=[],turn=random()*TAU;
  const strip=(ax,az,bx,bz,w0,w1)=>{const l=hypot(bx-ax,bz-az)||1,nx=(bz-az)/l,nz=-(bx-ax)/l,o=P.length/3;P.push(ax+nx*w0,0,az+nz*w0,ax-nx*w0,0,az-nz*w0,bx+nx*w1,0,bz+nz*w1,bx-nx*w1,0,bz-nz*w1);I.push(o,o+1,o+2,o+1,o+3,o+2);};
  for(let k=0;k<arms;k++){
   let a=turn+k*TAU/arms+range(-.25,.25),px=0,pz=0;const n=6;
   for(let i=0;i<n;i++){
    a+=range(-.45,.45);const l=size/n*range(.7,1.3),qx=px+sin(a)*l,qz=pz+cos(a)*l,w=.05*(1-i/n)+.008;
    strip(px,pz,qx,qz,w,w*.7);
    if(random()<.45){const b=a+(random()<.5?-1:1)*range(.6,1.1),m=l*range(.6,1.2);strip(qx,qz,qx+sin(b)*m,qz+cos(b)*m,w*.6,.006);}
    px=qx;pz=qz;
   }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setIndex(I);g.computeVertexNormals();
  const m=new T.Mesh(g,white);white.side=T.DoubleSide;m.position.set(x,level(x,z),z);v.scene.add(m);marks.push(m);
 }
 function hole(x,z,r){
  const n=22,P=[0,0,0],I=[],G=new T.Group();
  for(let i=0;i<n;i++){const a=i*TAU/n,q=r*(1+.16*sin(i*2.7)+range(-.08,.08));P.push(sin(a)*q,0,cos(a)*q);I.push(0,i+1,(i+1)%n+1);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setIndex(I);g.computeVertexNormals();
  G.add(new T.Mesh(g,deep));
  for(let i=0;i<15;i++){
   const a=i*TAU/15+range(-.1,.1),q=i%3?r*range(.88,1.06):r*range(.2,.7),s=new T.Mesh(new T.CylinderGeometry(range(.4,.85),range(.4,.8),.2,5),floe);
   s.position.set(sin(a)*q,range(-.02,.1),cos(a)*q);s.rotation.set(range(-.34,.34),a,range(-.34,.34));s.castShadow=s.receiveShadow=true;G.add(s);
  }
  G.position.set(x,level(x,z)+.01,z);v.scene.add(G);marks.push(G);iceHoles.push({x,z,r:r*.95});
 }
 function clear(){
  for(const m of marks){v?.scene?.remove(m);m.traverse?.(o=>o.geometry?.dispose());}
  marks=[];iceHoles.length=0;strain=stage=0;sinking=null;night=typeof dayCount==='function'?dayCount():0;
 }
 // The vehicle tips and slides under, nose first.
 function sink(s){
  const V=spec(s),auto=typeof Autos!=='undefined'&&Autos.on&&Autos.KINDS[s.kind]?Autos.pick(s.kind,s.variant):null;
  if(!auto||!county.lot)return;
  const t=county.lot.type(auto.name),m=new T.InstancedMesh(t.body.geometry,t.body.material,1);
  m.setMatrixAt(0,new T.Matrix4());m.instanceColor=new T.InstancedBufferAttribute(new Float32Array(auto.tint==null?[-1,-1,-1]:new T.Color(auto.tint).toArray()),3);
  m.castShadow=true;m.frustumCulled=false;m.rotation.order='YXZ';m.position.set(s.x,LAKE.y,s.z);m.rotation.y=s.yaw;
  v.scene.add(m);marks.push(m);sinking={m,t:0,h:V.h,hl:V.hl};
 }
 function through(){
  const s=car,{x,z}=s,r=spec(s).hl+.9;
  sink(s);hole(x,z,r);crack(x,z,r*2.7,13);
  if(typeof Fx!=='undefined')for(let i=0;i<26;i++)Fx.emit?.('mist',x+range(-2,2),LAKE.y+.4,z+range(-2,2),range(-2,2),range(2,5),range(-2,2));
  v.spray(x,z,0,0,40);v.shake?.(.8);sound.play('ice',0,1);sound.play('distant',0,.6);pad.rumble?.(1,500);
  // Out on the edge, away from the hole.
  driving=false;
  for(let k=0;k<200;k++){
   const a=s.yaw+PI2+k*2.4,d=r+.6+k*.05,px=x+sin(a)*d,pz=z+cos(a)*d;
   if(county.valid(px,pz,.4)&&!nearCar(px,pz,s)){Object.assign(player,{x:px,z:pz,yaw:a,vx:0,vz:0,pace:0,run:0,inv:2.5});break;}
  }
  player.hp=max(5,player.hp-30);player.calm=0;hit=.5;
  for(const e of enemies)if(e.hp>0&&hypot(e.x-x,e.z-z)<r){e.hp=0;kill(e);e.dead=99;}
  // The vehicle is found again, whole, at its first place.
  const home=parking().find(q=>q.id===s.id)||freshCar();
  Object.assign(s,{x:home.x,z:home.z,yaw:home.yaw,speed:0,vx:0,vz:0,spin:0,slip:0,damage:[0,0,0,0],lights:[true,true],dents:[],placed:false});
  rebuildWreck(s);strain=stage=0;
  say('Eingebrochen! Der Wagen liegt im See',3.4);clearInput();save();
 }
 const PI2=Math.PI/2,clearInput=()=>{pressed.clear();if(typeof changeDash==='function')changeDash();};
 function step(dt){
  if(sinking){
   const k=min(1,(sinking.t+=dt)/3.6),m=sinking.m;
   m.rotation.x=1.05*smooth(0,.55,k);m.rotation.z=.16*smooth(.1,.6,k);
   m.position.y=LAKE.y-(sinking.hl*.55)*smooth(0,.6,k)-(sinking.hl*1.35)*smooth(.55,1,k);
   if(k>=1){m.visible=false;sinking=null;}
  }
  if(iceHoles.length&&dayCount()>night)clear(); // frozen over by morning
  night=dayCount();
  if(!driving||!onIce(car.x,car.z)||lakeDist(car.x,car.z)>-3){strain=max(0,strain-dt*.07);if(strain<.1)stage=0;return;}
  const load=max(0,handling(car).mass-.6)/1.6;
  if(!load)return;
  strain+=dt*load*mix(.3,.045,smooth(2,10,abs(car.speed)));
  const next=[.2,.5,.78][stage];
  if(strain>=1)through();
  else if(next&&strain>=next){
   stage++;crack(car.x,car.z,3+stage*2.4,5+stage*2);v.shake?.(.12+.1*stage);sound.play('ice',0,.45+.2*stage);pad.rumble?.(.2*stage,200);
   say(['Das Eis knackt · Nicht anhalten','Risse im Eis · Runter vom See!','Das Eis gibt nach!'][stage-1],2);
  }
 }
 return {step,clear,crack,through,get strain(){return strain;}};
})();
