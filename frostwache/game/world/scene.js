'use strict';
class Vista{
 constructor(canvas){
  const renderer=this.renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false});
  const gl=renderer.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info');
  this.soft=Boolean(info&&/swiftshader|llvmpipe/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)));
  const low=this.low=this.soft||matchMedia('(pointer:coarse)').matches;
  const scene=this.scene=new T.Scene();
  scene.background=new T.Color(0x111f34);
  const camera=this.camera=new T.OrthographicCamera(-16,16,10,-10,.1,135);
  this.yaw=Math.PI/4;this.frameHeight=19.5;this.target=new T.Vector3();camera.userData.subject=this.target;this.zoom=1;
  this.resize();
  scene.fog=new T.Fog(0x1b2b48,38,86);
  this.sun=new T.DirectionalLight(0x90b6ff,.136);this.sun.castShadow=true;
  const s=this.sun.shadow;
  s.mapSize.setScalar(low?1024:2048);Object.assign(s.camera,{left:-24,right:24,top:24,bottom:-24,near:1,far:135});s.camera.updateProjectionMatrix();s.normalBias=.026;s.bias=-.00016;s.radius=2;
  scene.add(this.sun,this.sun.target,new T.HemisphereLight(0x839dd9,0x536889,.09));
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const snow=this.snow=new Snowpack();
  this.land=makeTerrain(scene,snow,low);this.county=new County(scene,low);
  this.county.camera=camera;this.revealActor();
  this.truck=Actors.truck();this.hero=Actors.person(0);scene.add(this.truck,this.hero);
  this.settle(this.truck,1,1.6,Math.PI*.5,true);
  this.settle(this.hero,-2,3.55,2.15);

  this.flakes=new SnowGL(scene,low);
  this.powder();
  this.stash=[];
  this.torch=new T.PointLight(0xffac4d,0,6);scene.add(this.torch);
  this.beams=new Beams(scene,this.truck,this.county);
  this.localLights=new NightLights(scene,this.county,this.truck,low);
  this.atmosphere=new Atmosphere(renderer,low,this.beams);
  this.fill=new T.PointLight(0xc8dcff,2,4,2);scene.add(this.fill);
  this.trauma=0;this.shakeTime=0;
 }
 // Feedback for impacts, 0..1 accumulates and decays within half a second.
 shake(amount){this.trauma=clamp(this.trauma+amount,0,.85);}
 // Only foreground scenery can occlude the avatar in the fixed projection.
 // Fade a soft aperture in view space, following the actor even during camera lag.
 revealActor(){
  const center=this.focusInView=new T.Vector4();
  const cut=this.cutaway=new T.Vector4();
  const materials=new Set();
  for(const root of [...this.county.meshes,...this.county.batch]){
   if(root===this.county.batch[4])continue;
   root.traverse(m=>{if(m.isMesh)materials.add(m.material)});
  }
  for(const mat of materials){
   const compile=mat.onBeforeCompile;
   mat.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer);
    shader.uniforms.avatar={value:center};
    shader.uniforms.cutaway={value:cut};
    shader.vertexShader='varying vec3 obstacle;\n'+shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n obstacle=mvPosition.xyz;');
    shader.fragmentShader='varying vec3 obstacle; uniform vec4 avatar,cutaway;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
     #include <clipping_planes_fragment>
     if(cutaway.w>.5){
      // Project each exterior fragment onto the open floor along the
      // isometric view ray. Also clear the silhouettes of the high walls.
      vec3 local=(obstacle-cutaway.xyz)*mat3(viewMatrix);
      vec2 under=local.xz-local.y;
      float t=clamp(min(5.15-under.x,4.15-under.y),0.,2.65);
      if(local.y>-.08&&all(lessThanEqual(abs(under+t),vec2(5.16,4.16))))discard;
     }
     vec3 ahead=obstacle-avatar.xyz;
     if(ahead.z>.37){
      float d=length(ahead.xy)/avatar.w;
      float fade=(1.-smoothstep(.65,1.26,d))*smoothstep(.37,1.36,ahead.z);
      float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      if(fade>noise)discard;
     }`);
   };
  }
 }
 settle(m,x,z,yaw,car=false){
  const ridge=bridge(x,z)?0:.28*(1-smooth(0,1.15,abs(roadDist(x,z)-5.04)))*smooth(10,19,waterDist(x,z));
  const y=ground(x,z)+ridge*(car?.28:1),sink=this.snow.depth(x,z);
  const hard=!car&&(this.county.roomAt(x,z)||this.county.porchAt(x,z));
  m.position.set(x,hard?this.county.walkY(x,z):y-sink*(car?.2:.53)-(car?.048:.032),z);
  m.rotation.order='YXZ';m.rotation.y=yaw;
  if(car){
   const u=sin(yaw),v=cos(yaw);
   const get=(a,b)=>ground(x+u*a+v*b,z+v*a-u*b);
   m.rotation.x=Math.atan((get(-1.6,0)-get(1.6,0))/3.2);
   m.rotation.z=Math.atan((get(0,.92)-get(0,-.92))/1.84);
  }
 }
 frameCamera(){
  const c=this.camera,h=this.frameHeight*.5,w=h*(innerWidth/innerHeight);
  Object.assign(c,{left:-w,right:w,top:h,bottom:-h});c.updateProjectionMatrix();
 }
 resize(){
  let w=innerWidth,h=innerHeight;
  this.frameCamera();
  this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.75,Math.sqrt((this.soft?790000:this.low?1170000:2500000)/(w*h))));
  this.renderer.setSize(w,h,false);
 }

 powder(){
  this.motes=[];this.dustPos=new Float32Array(900);this.dustPos.fill(-1000);
  let geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(this.dustPos,3));
  this.puffs=new T.Points(geo,new T.PointsMaterial({color:0xe9f1ff,size:.068,transparent:true,opacity:.74,depthWrite:false}));
  this.puffs.frustumCulled=false;this.scene.add(this.puffs);
 }
 spray(x,z,dx,dz,count){
  for(let i=0;i<count&&this.motes.length<300;i++)this.motes.push({x,y:ground(x,z)+.045,z,dx:dx+range(-1.6,1.6),dz:dz+range(-1.6,1.6),dy:range(.35,2.66),t:range(.22,.6)});
 }
 paint(p,car,dt,time,driving=false,snap=false){
  const x=p.x,z=p.z,y=this.county.walkY(x,z);
  this.land.update(x,z,time);this.county.stream(x,z,this.land.uniforms);
  this.county.reveal(x,z,driving);
  const room=this.county.openHouse;
  this.land.contacts.update(this.county,x,z);
  this.land.uniforms.autoPos.value.set(car.x,car.z,sin(car.yaw),cos(car.yaw));

  for(let m of this.motes){m.t-=dt;m.x+=m.dx*dt;m.y+=m.dy*dt;m.z+=m.dz*dt;m.dy-=9.81*dt;}
  let live=0;
  for(const m of this.motes)if(m.t>0){
   this.motes[live]=m;this.dustPos[live*3]=m.x;this.dustPos[live*3+1]=m.y;this.dustPos[live*3+2]=m.z;live++;
  }
  this.motes.length=live;
  this.puffs.geometry.setDrawRange(0,this.motes.length);this.puffs.geometry.attributes.position.needsUpdate=true;
  // Snap the moon's projection to its own texel grid so small shadows
  // stay stable while the camera crosses a metre boundary.
  // The moon and camera never rotate: derive the shadow axes once.
  if(!this.lunar){
   const lunar=this.lunar=new T.Vector3(-44,43,-32);
   const direction=lunar.clone().normalize();
   this.moonRight=new T.Vector3().crossVectors(this.camera.up,direction).normalize();
   this.moonUp=new T.Vector3().crossVectors(direction,this.moonRight);
   this.focusPoint=new T.Vector3();this.roomPoint=new T.Vector3();
  }
  const lunar=this.lunar,right=this.moonRight,up=this.moonUp;
  const step=48/this.sun.shadow.mapSize.x;
  const anchor=this.sun.target.position.set(x,y,z);
  for(const axis of [right,up]){
   const d=axis.dot(anchor);anchor.addScaledVector(axis,Math.round(d/step)*step-d);
  }
  this.sun.position.copy(anchor).add(lunar);
  // Orthographic ISO: equal foreshortening on X, Y, Z. Only the scale can change.
  const c=this.camera,k=snap?1:1-Math.exp(-dt*11);
  const desired=(innerWidth<innerHeight?25.5:19.5)*this.zoom*(driving?1.19:room?.69:1);
  this.frameHeight=mix(this.frameHeight,desired,k);this.frameCamera();
  const focus=this.focusPoint.set(x,y+.83,z);
  if(room)focus.lerp(this.roomPoint.set(room.x,room.floor+.82,room.z),.64);
  this.target.lerp(focus,k);
  c.position.copy(this.target).addScalar(22);
  c.lookAt(this.target);
  // Impact shake: a decaying trauma value moves the view, never the subject.
  // Smooth sines in the image plane keep the isometric framing readable.
  if(this.trauma>0){
   this.trauma=max(0,this.trauma-dt*1.9);this.shakeTime+=dt;
   const s=this.trauma*this.trauma*.16,t=this.shakeTime*31,e=c.matrix.elements;
   const ox=s*sin(t*1.7)+s*.5*sin(t*3.1+1.3),oy=s*sin(t*2.3+.7)+s*.5*sin(t*3.7);
   c.position.x+=e[0]*ox+e[4]*oy;c.position.y+=e[1]*ox+e[5]*oy;c.position.z+=e[2]*ox+e[6]*oy;
  }
  c.updateMatrixWorld();
  this.focusInView.set(x,y+.9,z,1).applyMatrix4(c.matrixWorldInverse);
  this.focusInView.w=driving?3.7:1.75;
  if(room)this.cutaway.set(room.x,room.floor,room.z,1).applyMatrix4(c.matrixWorldInverse);
  else this.cutaway.w=0;
  this.fill.position.set(x,y+2.4,z+.62);this.fill.intensity=driving?.12:room?.96:.59;
  this.localLights.update(x,z,this.hero,!!this.lampOn);
  this.beams.update(x,z,time,this.localLights,this.land.uniforms.randMap.value);
  this.flakes.update(this,time,!!this.gpu);
  this.atmosphere.draw(this,time);
  if(this.gpu){
   const ok=this.gpu.present(this.renderer.domElement,time,c,this);
   this.gpu.canvas.hidden=!ok||!this.gpu.ready;
   if(!ok){this.gpu.canvas.remove();this.gpu=null;document.body.classList.remove("with-gpu");}
  }
 }
}
