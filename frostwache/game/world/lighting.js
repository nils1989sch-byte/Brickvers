'use strict';
// Shadow-casting light sources follow the fixtures, not the camera. The two
// nearest street lamps and both headlights plus the hand lamp have independent depth maps.
class NightLights {
 constructor(scene,county,truck,low){
  const spot=(color,distance,angle,penumbra,decay,size,near)=>{
   const l=new T.SpotLight(color,0,distance,angle,penumbra,decay);
   l.castShadow=true;
   const s=l.shadow;s.mapSize.setScalar(size);
   s.camera.near=near;s.normalBias=.018;s.bias=-.00023;
   scene.add(l,l.target);
   return l;
  };
  this.county=county;this.truck=truck;this.low=low;
  this.poles=[0,1].map(()=>spot(0xffcd86,14.2,1.034,.79,2,low?512:1024,.6));
  this.heads=[-1,1].map(()=>spot(0xe4efff,21,.37,.81,1.32,low?384:768,.23));
  this.hand=spot(0xfff1dc,16,.412,.81,1.42,low?768:2048,.065);
  this.hand.shadow.normalBias=.006;
  this.finishTruck();
  this.windows=Array.from({length:3},()=>{
   const p=new T.PointLight(0xffaf5c,0,7.5,2);
   scene.add(p);return p;
  });
  // Cull distant vegetation in the small shadow frusta. The visible batch
  // is sorted by distance to the player when it is streamed.
  for(const m of county.batch){
   if(!m.castShadow)continue;
   let saved=0;
   m.onBeforeShadow=(renderer,mesh,camera,shadowCamera)=>{
    saved=mesh.count;
    if(!shadowCamera.isPerspectiveCamera)return;
    const dist=shadowCamera.position.distanceTo(camera.userData.subject);
    const radius=dist+shadowCamera.far+7;
    const a=mesh.instanceMatrix.array;
    while(mesh.count>0){
     const n=mesh.count*16;
     const dx=a[n-4]-county.last.x,dz=a[n-2]-county.last.z;
     if(dx*dx+dz*dz<radius*radius)break;
     mesh.count--;
    }
   };
   m.onAfterShadow=(renderer,mesh)=>mesh.count=saved;
  }
 }
 // Vehicle paint sees a cold horizon and moving reflections of the two nearest
 // fixtures. The shader lives in materials.js (per-vehicle clearcoat paint);
 // this class only feeds it the bulb positions and the Daycycle sky colours.
 finishTruck(){
  const U=Materials.uniforms;
  Materials.bulbs(this.poles.map(l=>l.position));
  this.paintSky={low:U.fwSkyLow,high:U.fwSkyHigh,frost:U.fwSkyFrost,bulbs:U.fwBulbPower};
 }
 // A lamp's shadow map is drawn again only when something in its light moves
 // (then in turn, every second frame), else six times less often for the wind.
 due(l,i,dt,busy){
  const p=l.position,t=l.target.position,k=p.x+p.y*3.1+p.z*7.3+t.x*1.7+t.y*2.3+t.z*.9;
  const jump=abs(k-(l.seenAt??1e9));
  // The headlights of a moving car: on phones each in every fourth frame.
  if(this.low&&i>1&&l.shadow.map&&jump>.002&&jump<30){if(this.turn%4!==(i-2)*2+1)return false;l.seenAt=k;return true;}
  if(!l.shadow.map||jump>.002){l.seenAt=k;return true;}
  // Phones: one of the four lamps at a time, never in the frame of the sky's
  // map. The slower the picture the less there is to do, not the more.
  if(this.low)return this.turn%(v?.lean?16:8)===i*2+1&&(busy||this.turn%3===0);
  const f=this.turn+i*3;
  return busy?dt>1/45||f%2===0:f%6===0;
 }
 stir(x,z,r){
  const near=o=>abs(o.x-x)<r&&abs(o.z-z)<r;
  if(near(focus())||near(car)&&hypot(car.vx||0,car.vz||0)>.05)return true;
  if(typeof Swarm!=='undefined'&&Swarm.on)return true;
  for(const e of enemies)if(e.m.visible&&near(e))return true;
  return typeof Parked!=='undefined'&&Parked.awake.size>0;
 }
 update(x,z,hero,on,dt=1,driving=false,frame){
  this.turn=frame??(this.turn||0)+1;
  // Use the animated lens, backed up towards the player if the gun crosses
  // a solid prop. The spotlight and scattering share the same shadow map.
  const hand=this.hand,lens=hero.userData.flashlight,room=this.county.openHouse;
  const shade=this.county.roomAt(x,z);
  lens.visible=on;
  lens.getWorldPosition(hand.position);
  const yaw=hero.rotation.y,u=sin(yaw),v=cos(yaw);
  if(on){
   const ax=hand.position.x-x,az=hand.position.z-z;
   for(let i=1;i<=12;i++){
    if(!this.county.valid(x+ax*i/12,z+az*i/12,.05)){
     const f=max(0,(i-2)/12);
     hand.position.x=x+ax*f;hand.position.z=z+az*f;
     lens.visible=false;
     break;
    }
   }
  }
  hand.target.position.copy(hand.position).add(new T.Vector3(u*10,-1.85,v*10));
  const D=window.Daycycle,adapt=D?D.exposure:1;
  // Artificial light is authored for night eyes; by day the same lamps read weaker.
  const gone=this.county.fade?this.county.fade.k:shade?1:0,home=shade||this.county.fade?.h;
  hand.intensity=on?mix(43*Math.max(adapt,.3),(home?.hall?26:14)*Math.max(adapt,.6),gone):0;
  hand.shadow.autoUpdate=on||!hand.shadow.map;
  const all=this.county.lamps,truck=this.truck;
  let pole=0,porch=0;
  for(const p of all){
   const d=hypot(x-p.x,z-p.z),floor=ground(p.x,p.z);
   if(p.y>1&&pole<this.poles.length){
    const l=this.poles[pole++];
    l.position.set(p.x,floor+6.42,p.z);
    l.target.position.set(p.x+p.lean[0],floor,p.z+p.lean[1]);
    // Photocells switch each lamp on between ~3° and 5.5° solar elevation.
    const lit=D?D.lampOn(p.x,p.z):1;
    l.intensity=105*(1-smooth(17,30,d))*(p.dim??1)*lit*Math.max(adapt,.5);
    this.paintSky.bulbs.value.setComponent(pole-1,lit*(p.dim??1)*adapt);
    l.shadow.autoUpdate=!l.shadow.map||l.intensity>0&&this.due(l,pole-1,dt,this.stir(p.x,p.z,13));
   }else if(p.y<1&&porch<this.windows.length){
    const l=this.windows[porch++];
    const barn=p.y>.7;
    l.position.set(p.x,floor+(barn?4.7:2.33),p.z);
    l.color.setHex(0xffaf5c);l.distance=barn?11:7.8;
    l.intensity=(barn?31:6.7)*(1-smooth(16,25,d))*Math.max(adapt,.3);
   }
   if(pole===2&&porch===3)break;
  }
  if(room){
   const mains=room.power?Glow.U.mlMains.value:1;
   const near=room.hall?room.lamps.slice().sort((a,b)=>hypot(a.x-x,a.z-z)-hypot(b.x-x,b.z-z)):room.lamps;
   for(let i=0;i<3;i++){
    const l=this.windows[i];
    l.position.copy(near[i]);
    l.color.setHex(room.hall?near[i].tint||0xffc07a:[0xffae5f,0xffcf96,0xb6cfff][i]);
    l.distance=room.small?14:room.tube?24:room.hall?[15,14,13][i]:[5.7,4.7,4.2][i];
    l.intensity=(room.small?[17,13,9]:room.tube?[34,30,24]:room.hall?room.glow?[11,8,6]:[26,20,15]:[2.8,2.5,1.9])[i]*Math.max(adapt,.6)*(near[i].own?near[i].tint===0xff2a14?Glow.U.mlOn.value.z:1:mains)*(this.county.fade?this.county.fade.k:1);
    if(room.power==='red'){l.intensity=i?0:2.2*Glow.U.mlOn.value.z;l.color.setHex(0xff2a14);l.position.set(room.x+.1,room.floor+2.1,room.z-.6);}
   }
  }
  if(D){
   const e=this.paintSky;e.low.value.setRGB(...D.reflectLow);e.high.value.setRGB(...D.reflectHigh);e.frost.value.setRGB(...D.reflectFrost);
  }
  truck.updateMatrixWorld(true);
  const fade=1-smooth(31,51,hypot(truck.position.x-x,truck.position.z-z));
  for(let i=0;i<2;i++){
   const l=this.heads[i],sign=i*2-1;
   l.position.set(.757*sign,.99,2.707).applyMatrix4(truck.matrixWorld);
   l.target.position.set(1.37*sign,-.22,14.25).applyMatrix4(truck.matrixWorld);
   const on=truck.userData.lights?truck.userData.lights[1-i]:true;
   l.intensity=on?fade*78*Math.max(adapt,.22):0;
   l.shadow.autoUpdate=!l.shadow.map||l.intensity>0&&this.due(l,i+2,dt,driving||this.stir(l.position.x,l.position.z,21));
  }
 }
}
