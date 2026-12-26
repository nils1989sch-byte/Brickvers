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
  this.county=county;this.truck=truck;
  this.poles=[0,1].map(()=>spot(0xffcd86,14.2,1.034,.79,2,low?512:1024,.6));
  this.heads=[-1,1].map(()=>spot(0xe4efff,21,.37,.81,1.32,low?384:768,.23));
  this.hand=spot(0xfff1dc,16,.412,.81,1.42,low?512:1024,.065);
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
 // The pickup sees a cold horizon and two moving reflections of nearby fixtures.
 // Evaluate the reflections in world space so they move over rotating panels.
 finishTruck(){
  const fixture={value:this.poles.map(l=>l.position)};
  // Sky and horizon seen in the paint follow the Daycycle; bulbs reflect only when lit.
  const env=this.paintSky={low:{value:new T.Color()},high:{value:new T.Color()},frost:{value:new T.Color()},bulbs:{value:new T.Vector2(1,1)}};
  this.truck.traverse(m=>{
   const mat=m.material;
   if(!mat||(!mat.isMeshPhongMaterial&&!mat.metalness))return;
   const chrome=mat.isMeshPhongMaterial;
   mat.onBeforeCompile=shader=>{
    shader.uniforms.streetBulbs=fixture;
    shader.uniforms.skyLow=env.low;shader.uniforms.skyHigh=env.high;shader.uniforms.skyFrost=env.frost;shader.uniforms.bulbPower=env.bulbs;
    shader.vertexShader='varying vec3 panelPosition;\n'+shader.vertexShader.replace(
     '#include <project_vertex>','#include <project_vertex>\n panelPosition=(modelMatrix*vec4(transformed,1.)).xyz;');
    shader.fragmentShader='varying vec3 panelPosition;uniform vec3 streetBulbs[2];uniform mat4 modelMatrix;uniform vec3 skyLow,skyHigh,skyFrost;uniform vec2 bulbPower;\n'+shader.fragmentShader
     .replace('#include <opaque_fragment>',`
      vec3 panelNormal=normalize((vec4(normal,0.)*viewMatrix).xyz);
      vec3 eyeRay=normalize(vec3(1.));
      vec3 R=reflect(-eyeRay,panelNormal);
      float rim=pow(1.-clamp(dot(eyeRay,panelNormal),0.,1.),4.);
      float frost=exp(-19.*abs(R.y-.06));
      vec3 sky=mix(skyLow,skyHigh,smoothstep(-.19,.4,R.y));
      sky+=skyFrost*frost;
      vec3 body=(vec4(panelPosition-modelMatrix[3].xyz,0.)*modelMatrix).xyz;
      float horizon=sin(9.*R.x+2.6*R.z+body.x*.69+body.z*.48+1.6*body.y);
      sky*=.86+.14*horizon;
      float gloss=${chrome?'mix(.22,.31,smoothstep(.001,.027,diffuseColor.b-diffuseColor.r)) * smoothstep(.68,1.93,body.y)':'.058'};
      for(int i=0;i<2;i++){
       vec3 L=streetBulbs[i]-panelPosition;
       float d2=max(dot(L,L),.01);
       float facing=clamp(dot(R,L*inversesqrt(d2)),0.,1.);
       sky+=vec3(1.,.73,.39)*(.045*pow(facing,4.)+1.6*pow(facing,67.))*(95./(11.+d2))*bulbPower[i];
      }
      outgoingLight+=sky*(gloss+.47*rim);
      #include <opaque_fragment>
     `);
   };
  });
 }
 update(x,z,hero,on){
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
  hand.intensity=on?(shade?14:43)*Math.max(adapt,shade?.6:.3):0;
  hand.shadow.autoUpdate=on||!hand.shadow.map;
  const all=this.county.lamps,truck=this.truck;
  let pole=0,porch=0;
  for(const p of all){
   const d=hypot(x-p.x,z-p.z),floor=ground(p.x,p.z);
   if(p.y>1&&pole<this.poles.length){
    const l=this.poles[pole++];
    l.position.set(p.x,floor+6.42,p.z);
    l.target.position.set(p.x,floor,p.z-Math.sign(p.z)*.73);
    // Photocells switch each lamp on between ~3° and 5.5° solar elevation.
    const lit=D?D.lampOn(p.x,p.z):1;
    l.intensity=105*(1-smooth(17,30,d))*(p.dim??1)*lit*Math.max(adapt,.5);
    this.paintSky.bulbs.value.setComponent(pole-1,lit*(p.dim??1)*adapt);
    l.shadow.autoUpdate=l.intensity>0||!l.shadow.map;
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
   for(let i=0;i<3;i++){
    const l=this.windows[i];
    l.position.copy(room.lamps[i]);
    l.color.setHex([0xffae5f,0xffcf96,0xb6cfff][i]);
    l.distance=[5.7,4.7,4.2][i];
    l.intensity=[4.2,3.8,2.8][i]*Math.max(adapt,.6);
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
   l.shadow.autoUpdate=fade>0||!l.shadow.map;
  }
 }
}
