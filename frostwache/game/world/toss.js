'use strict';
// Grenades and molotov cocktails: found in ammunition boxes all over the
// county, thrown with G (hold to aim, let go to throw).
// Toss.init(county)  Toss.reset()  Toss.press() / Toss.lift() / Toss.cancel()
// Toss.pick('frag'|'molotov')  Toss.step(dt) simulation  Toss.draw() per frame
const Toss=(()=>{
 const KINDS={
  frag:{name:'Granate',many:'Granaten',give:3,max:12,scale:2.5},
  molotov:{name:'Molotow',many:'Molotows',give:2,max:12,scale:1.75},
  lure:{name:'Lockwecker',many:'Lockwecker',give:3,max:12,scale:1}}; // built in the inventory (loot.js)
 const G=13.5,REACH=23,BACK=240;
 const S={KINDS,aiming:false,flying:[],caches:[],init,reset,press,lift,cancel,pick,step,draw,throwAt,goal,give,model};
 let boxes=[],arc=null,ring=null,since=0,models={};
 const other=k=>Object.keys(KINDS).find(q=>q!==k&&player[q]>0)||k;
 const ready=()=>!driving&&!player.tower&&!player.hop&&player.hp>0&&['play','ready'].includes(mode);
 function init(c){
  S.caches=[];
  const put=(x,z,y,kind,home)=>S.caches.push({x,z,y,kind,home,back:0});
  c.items.forEach((d,i)=>{
   if(i%2||d.roof)return;
   for(let k=0;k<14;k++){
    const a=i*2.4+k*.9,r=1.9+k*.07,x=d.x+sin(a)*r,z=d.z+cos(a)*r;
    if(!c.valid(x,z,.42)||(c.roomAt(x,z)||undefined)!==(d.home||undefined)||!c.clearPath(d,{x,z})||!d.home&&roadDist(x,z)<4.2)continue;
    put(x,z,d.y,i%4?'molotov':'frag',d.home);break;
   }
  });
  // Two boxes to begin with, a few steps from the first car.
  for(const [i,kind] of ['frag','molotov'].entries())for(let k=0;k<60;k++){
   const a=i*2.6+k*2.4,r=4.5+k*.12,x=1.1+sin(a)*r,z=.48+cos(a)*r;
   if(c.valid(x,z,.6)&&!c.roomAt(x,z)&&!c.porchAt(x,z)){put(x,z,ground(x,z),kind);break;}
  }
 }
 function reset(){
  for(const c of S.caches)c.back=0;
  for(const f of S.flying)v.scene.remove(f.obj);S.flying.length=0;cancel();Blaze.clear();
  if(!KINDS[player.toss])player.toss='frag';
  for(const k in KINDS)if(!Number.isInteger(player[k])||player[k]<0)player[k]=1;
 }
 function model(kind){
  if(typeof Autos!=='undefined'&&Autos.on&&Autos.D[kind])return Autos.solo(kind);
  const g=new T.Group();
  if(kind==='lure'){
   // Alarm clock with two bells on a taped battery.
   piece(g,0,.1,0,.2,.2,.1,0xb8322a);piece(g,0,.1,.055,.15,.15,.01,0xf0ead8);piece(g,0,.1,.062,.012,.06,.006,0x1a1a1a);
   for(const s of [-1,1])piece(g,s*.065,.235,0,.075,.06,.075,0xc9a54a);piece(g,0,.02,-.09,.17,.09,.08,0x2c3138);piece(g,0,.27,0,.02,.05,.02,0x3a3a3a);
   return g;
  }
  if(kind==='frag')piece(g,0,.05,0,.07,.1,.07,0x4c5a3a);else{piece(g,0,.1,0,.08,.2,.08,0x5a7a4a);piece(g,0,.24,0,.03,.1,.03,0xd8c8a0);}
  return g;
 }
 function give(kind,n=KINDS[kind].give){player[kind]=min(KINDS[kind].max,player[kind]+n);if(!player[player.toss])player.toss=kind;}
 function pick(kind){player.toss=kind;sound.play('empty',0,.3);say(player[kind]?KINDS[kind].name+' · '+(pad.active?'L2':'G')+' werfen':'Keine '+KINDS[kind].many+(kind==='lure'?' · Bau welche im Inventar':' · Such nach den Munitionskisten'));}
 function press(){
  if(!ready()||S.aiming||player.dash>0||!begin())return;
  if(!player[player.toss]&&player[other(player.toss)])player.toss=other(player.toss);
  if(!player[player.toss]){say('Nichts zu werfen · Such nach Munitionskisten');sound.play('empty',0,.5);return;}
  S.aiming=true;since=clock;sound.play('pin',0,.5);
 }
 function cancel(){S.aiming=false;if(arc)arc.visible=ring.visible=false;}
 function lift(){
  if(!S.aiming)return;const to=goal();cancel();
  if(ready())throwAt(to);
 }
 // Where the throw goes: the cursor, or with a controller and touch the
 // nearest zombie ahead, else eleven metres in front.
 const beam=new T.Raycaster(),plane=new T.Plane(new T.Vector3(0,1,0),0),spot=new T.Vector3();
 function goal(){
  let x,z;
  if(cursor.active&&!pad.active){
   beam.setFromCamera(new T.Vector2(cursor.x/innerWidth*2-1,1-cursor.y/innerHeight*2),v.camera);
   let y=county.standY(player.x,player.z);
   for(let i=0;i<3;i++){plane.constant=-y;if(!beam.ray.intersectPlane(plane,spot))break;y=rest(spot.x,spot.z);}
   x=spot.x;z=spot.z;player.yaw=Math.atan2(x-player.x,z-player.z);
  }else{
   let best=null,score=1e9;const u=sin(player.yaw),w=cos(player.yaw);
   for(const e of typeof Swarm!=='undefined'&&Swarm.on?Swarm.blips:enemies){
    const dx=e.x-player.x,dz=e.z-player.z,d=hypot(dx,dz);if(e.hp<=0||d<4||d>20||(dx*u+dz*w)/d<.86)continue;
    if(d<score){score=d;best=e;}
   }
   x=best?best.x:player.x+u*11;z=best?best.z:player.z+w*11;
  }
  const dx=x-player.x,dz=z-player.z,d=hypot(dx,dz)||1,k=min(REACH,d)/d;x=player.x+dx*k;z=player.z+dz*k;
  return {x,z,y:rest(x,z)};
 }
 const rest=(x,z)=>{const t=county.topAt?.(x,z),w=county.walkY(x,z);return t&&t.y>w&&!county.roomAt(x,z)?t.y:w;};
 function launch(to){
  const a=Math.atan2(to.x-player.x,to.z-player.z),x=player.x+sin(a)*.45+cos(a)*-.2,z=player.z+cos(a)*.45+sin(a)*.2,y=county.standY(player.x,player.z)+1.55;
  const d=hypot(to.x-x,to.z-z),t=.34+d*.043;
  return {x,y,z,vx:(to.x-x)/t,vy:(to.y+.05-y)/t+G*t/2,vz:(to.z-z)/t,t};
 }
 function throwAt(to,kind=player.toss){
  if(!player[kind])return null;
  player[kind]--;action=played;const L=launch(to),obj=model(kind);obj.scale?.setScalar(1.55);v.scene.add(obj);
  const f={kind,obj,x:L.x,y:L.y,z:L.z,vx:L.vx,vy:L.vy,vz:L.vz,age:0,fuse:kind==='frag'?max(1.35,L.t+.55):kind==='lure'?13:9,sx:0,sw:9,rest:false};
  S.flying.push(f);player.cool=max(player.cool,.28);sound.play('toss',0,.7);pad.rumble?.(.25,80);
  if(!player[kind]&&player[other(kind)])player.toss=other(kind);
  return f;
 }
 // Anything solid at this height? Low things (fences, cars) are cleared.
 function wall(x,y,z){
  const b=county.bucket(x,z,false);if(!b)return false;
  for(const o of b.solid)if(abs(x-o.x)<o.w+.05&&abs(z-o.z)<o.d+.05){
   const h=o.ride?spec(o.ride).h:o.low||(min(o.w,o.d)<.45&&!county.roomAt(x,z)?2.6:3.6);
   if(y<ground(o.x,o.z)+h&&!(county.topAt?.(x,z)?.y<y+.1))return true;
  }
  return false;
 }
 function step(dt){
  Blaze.step(dt);
  for(let i=S.flying.length-1;i>=0;i--){
   const f=S.flying[i];f.age+=dt;
   if(!f.rest){
    f.vy-=G*dt;
    const nx=f.x+f.vx*dt,ny=f.y+f.vy*dt,nz=f.z+f.vz*dt;
    if(wall(nx,ny,nz)&&!wall(f.x,f.y,f.z)){
     if(f.kind==='molotov'){smash(f);S.flying.splice(i,1);continue;}
     if(wall(nx,ny,f.z))f.vx*=-.35;else if(wall(f.x,ny,nz))f.vz*=-.35;else{f.vx*=-.35;f.vz*=-.35;}
     sound.play('empty',0,.45);
    }else{f.x=nx;f.z=nz;}
    f.y=ny;f.sx+=dt*f.sw;
    const t=county.topAt?.(f.x,f.z),lie=max(t&&t.y<f.y+.55?t.y:-99,county.walkY(f.x,f.z))+.04;
    if(f.kind==='molotov'&&f.y<lie+2)for(const e of typeof Swarm!=='undefined'&&Swarm.on?[]:enemies)if(e.hp>0&&abs(e.x-f.x)<.5&&abs(e.z-f.z)<.5){Blaze.burn(e);f.y=lie;break;}
    if(f.y<=lie){
     f.y=lie;
     if(!land(f.x,f.z)&&!county.topAt?.(f.x,f.z)){for(let k=0;k<10;k++)Fx.emit('mist',f.x,f.y,f.z,Math.random()-.5,2+Math.random()*2,Math.random()-.5,.4);v.scene.remove(f.obj);S.flying.splice(i,1);continue;}
     if(f.kind==='molotov'){smash(f);S.flying.splice(i,1);continue;}
     if(f.vy<-1.6){sound.play('step',0,.6);Fx.hit(f.x,f.y,f.z,0,0);}
     f.vy=f.vy<-1.2?-f.vy*.3:0;f.vx*=f.vy?.5:max(0,1-5*dt);f.vz*=f.vy?.5:max(0,1-5*dt);f.sw=hypot(f.vx,f.vz)*7;
    }
   }
   if(f.kind==='molotov'){
    // The rag burns ahead of the bottle's tail.
    if(Math.random()<dt*46)Fx.emit('flame',f.x,f.y+.12,f.z,-f.vx*.06,.5,-f.vz*.06,.26,0,.28);
    if(Math.random()<dt*14)Fx.emit('ember',f.x,f.y+.1,f.z,0,.4,0,.05);
   }else if(f.kind==='lure'){
    if(f.rung==null&&f.vy===0&&f.y<=lieAt(f)+.05){f.rung=true;f.obj.rotation?.set(0,0,0);if(typeof Loot!=='undefined')Loot.ring(f.x,f.z,42,11);}
    if(f.rung)f.obj.position?.set(f.x+sin(f.age*70)*.018,f.y,f.z);
    if(f.age>f.fuse){Shards.burst(f.x,f.y+.1,f.z,0,0,6);v.scene.remove(f.obj);S.flying.splice(i,1);continue;}
   }else if(f.age>f.fuse){v.scene.remove(f.obj);S.flying.splice(i,1);Blaze.blast(f.x,f.y+.25,f.z);continue;}
   if(f.age>9&&f.kind!=='lure'){v.scene.remove(f.obj);S.flying.splice(i,1);}
  }
  if(driving||player.tower)return;
  for(const c of S.caches){
   if(c.back>played||abs(c.x-player.x)>1.5||abs(c.z-player.z)>1.5||c.home&&indoors()!==c.home||abs(county.standY(player.x,player.z)-c.y)>1.3||player[c.kind]>=KINDS[c.kind].max)continue;
   c.back=played+BACK;give(c.kind);const K=KINDS[c.kind];
   say('+'+K.give+' '+K.many+' · '+(pad.active?'L2':isPhone?.()?'Wurfknopf':'G')+' halten zum Zielen',3);sound.play('pickup');pad.rumble?.(.3,80);save();
  }
 }
 const lieAt=f=>{const t=county.topAt?.(f.x,f.z);return max(t&&t.y<f.y+.55?t.y:-99,county.walkY(f.x,f.z))+.04;};
 function smash(f){
  v.scene.remove(f.obj);sound.play('glass',0,.9);Shards.burst(f.x,f.y+.2,f.z,f.vx*.2,f.vz*.2,9,'glass');
  Blaze.ignite(f.x,f.y,f.z);
 }
 function aimArt(){
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(new Float32Array(66*3),3));g.setAttribute('k',new T.BufferAttribute(new Float32Array(66).map((_,i)=>i/65),1));
  const uniforms={tone:{value:new T.Color(1,.62,.25)},scale:{value:30}};
  arc=new T.Points(g,new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,depthTest:false,toneMapped:false,
   vertexShader:'attribute float k;uniform float scale;varying float a;void main(){a=smoothstep(0.,.12,k);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=scale*mix(.07,.13,k);}',
   fragmentShader:'uniform vec3 tone;varying float a;void main(){float r=length(gl_PointCoord*2.-1.);gl_FragColor=vec4(mix(vec3(1.),tone,.35)*1.3,a*.9*(1.-smoothstep(.55,1.,r)));}'}));
  const p=new T.PlaneGeometry(2,2);p.rotateX(-Math.PI/2);
  ring=new T.Mesh(p,new T.ShaderMaterial({uniforms:{...uniforms,time:{value:0}},transparent:true,depthWrite:false,toneMapped:false,
   vertexShader:'varying vec2 q;void main(){q=position.xz;vec4 m=modelViewMatrix*vec4(position,1.);m.z+=.8;gl_Position=projectionMatrix*m;}',
   fragmentShader:'uniform vec3 tone;uniform float time;varying vec2 q;void main(){float r=length(q),w=fwidth(r)*1.4,a=atan(q.y,q.x)+time*.6;float line=1.-smoothstep(w,2.2*w,abs(r-.94));line*=step(.22,fract(a*1.9099));float dot_=1.-smoothstep(.05,.05+w,r);gl_FragColor=vec4(tone*1.5,max(max(line,dot_),(1.-smoothstep(.2,.94,r))*.0+smoothstep(.3,.94,r)*step(r,.94)*.16));if(gl_FragColor.a<.01)discard;}'}));
  arc.frustumCulled=ring.frustumCulled=false;arc.renderOrder=6;ring.renderOrder=2;v.scene.add(arc,ring);
 }
 function draw(){
  if(S.aiming){
   if(!ready()||mode!=='play'||typeof Wheel!=='undefined'&&Wheel.open)cancel();
   else{
    if(!arc)aimArt();
    const to=goal(),L=launch(to),p=arc.geometry.attributes.position,frag=player.toss==='frag';
    for(let i=0;i<66;i++){const t=L.t*i/65;p.setXYZ(i,L.x+L.vx*t,L.y+L.vy*t-G*t*t/2,L.z+L.vz*t);}
    p.needsUpdate=true;const U=arc.material.uniforms;U.tone.value.setRGB(1,frag?.36:.6,frag?.24:.18);
    const cam=v.camera||{top:12,bottom:-12};U.scale.value=(v.renderer?v.renderer.getContext().drawingBufferHeight:900)/((cam.top-cam.bottom)/(cam.zoom||1));
    ring.material.uniforms.time.value=clock;ring.position.set(to.x,to.y+.08,to.z);ring.scale.setScalar(frag?4.2:3.1);arc.visible=ring.visible=true;
   }
  }
  for(const f of S.flying){f.obj.position.set(f.x,f.y,f.z);f.obj.rotation.set(f.sx,Math.atan2(f.vx,f.vz),0,'YXZ');}
  let i=0;const at=focus();
  for(const c of S.caches){
   if(c.back>played||abs(c.x-at.x)>30||abs(c.z-at.z)>30||c.home&&county.openHouse!==c.home)continue;
   let b=boxes[i];
   if(!b){
    b=boxes[i]=new T.Group();
    piece(b,0,.13,0,.62,.26,.36,0x3f4a33);piece(b,0,.275,0,.66,.05,.4,0x55623f);for(const s of [-1,1])piece(b,.33*s,.17,0,.04,.05,.2,0x23271f);piece(b,0,.14,.185,.3,.1,.012,0xd9c27a);
    b.userData.show={};for(const k in KINDS){const m=model(k);m.scale?.setScalar(KINDS[k].scale);b.add(m);b.userData.show[k]=m;}
    v.scene.add(b);
   }
   b.visible=true;b.position.set(c.x,c.y+(c.home?0:max(0,min(.3,v.snow?.surfaceAt?.(c.x,c.z)||0))),c.z);b.rotation.y=c.x*3.1;
   for(const k in KINDS){const m=b.userData.show[k];m.visible=k===c.kind;if(m.visible){m.position.y=.5+.05*sin(clock*2.4);m.rotation.y=clock*1.3;}}
   if(typeof Lights!=='undefined'&&i<1&&hypot(c.x-at.x,c.z-at.z)<9)Lights.request(c.x,c.y+.9,c.z,0xffc890,1.5,3.4,1);
   i++;
  }
  for(;i<boxes.length;i++)boxes[i].visible=false;
 }
 return S;
})();
