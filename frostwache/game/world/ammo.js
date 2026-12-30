'use strict';
// Rounds in the story, where they are counted (player.ammo): now and then an
// infected leaves a box behind, and the shotgun lies at the army's last post.
// Walking over a box picks it up. In the free game nothing of this happens.
// Ammo.drop(x,z,chance)  after a kill    Ammo.put(kind,x,z,y)  a box anywhere
// Ammo.gun(x,z,y,yaw)    the shotgun     Ammo.step(dt) / Ammo.draw() / Ammo.reset()
const Ammo=(()=>{
 const KINDS={pistol:{model:'ammobox',scale:1.7,many:[6,10],name:'Pistolenmunition'},shotgun:{model:'shells',scale:1.6,many:[4,6],name:'Schrotpatronen'}},MOST=14;
 const A={list:[],drop,put,gun,step,draw,reset};
 let glint=null;
 const has=()=>!!player?.ammo;
 // How little he has decides how kind chance is: nobody runs dry for long.
 const left=k=>(player.ammo[k]|0)+(firearm()===k?player.mag:player.spare|0);
 function drop(x,z,chance=.3){
  if(!has())return null;
  const poor=left('pistol')<8;if(random()>(poor?min(.75,chance*2):chance))return null;
  const kind=owns('shotgun')&&left('pistol')>=8&&random()<.42?'shotgun':'pistol';
  return put(kind,x+range(-.35,.35),z+range(-.35,.35));
 }
 function put(kind,x,z,y=null){
  if(y==null){if(!county.valid(x,z,.15)||typeof land==='function'&&!land(x,z))for(let k=1;k<30;k++){const a=x+sin(k*2.4)*k*.08,b=z+cos(k*2.4)*k*.08;if(county.valid(a,b,.2)){x=a;z=b;break;}}y=county.walkY(x,z);}
  if(A.list.length>=MOST)remove(A.list.find(o=>!o.gun)||A.list[0]);
  const K=KINDS[kind],o={kind,x,z,y,t:0,n:floor(range(K.many[0],K.many[1]+.99)),m:null};body(o,K.model,K.scale);A.list.push(o);return o;
 }
 function gun(x,z,y,yaw=0){const o={gun:true,kind:'shotgun',x,z,y,t:0,n:0,m:null};body(o,'shotgun',1);if(o.m){o.m.rotation.set(0,yaw,Math.PI/2);o.m.position.y+=.03;}A.list.push(o);return o;}
 function body(o,model,k){
  if(!v?.scene?.add||typeof Autos==='undefined'||!Autos.on||!Autos.D[model])return;
  const m=o.m=Autos.solo(model);m.scale.setScalar(k);m.position.set(o.x,o.y,o.z);m.rotation.y=o.x*7%6.28;v.scene.add(m);
  if(!glint&&typeof document!=='undefined'){
   const c=document.createElement('canvas'),g=c.getContext?.('2d');if(!g?.createRadialGradient)return;c.width=c.height=64;const r=g.createRadialGradient(32,32,0,32,32,32);r.addColorStop(0,'rgba(255,205,130,1)');r.addColorStop(.35,'rgba(255,170,80,.35)');r.addColorStop(1,'rgba(255,150,60,0)');g.fillStyle=r;g.fillRect(0,0,64,64);
   glint=new T.SpriteMaterial({map:new T.CanvasTexture(c),blending:T.AdditiveBlending,depthWrite:false,transparent:true,opacity:.4});
  }
  if(glint){const s=o.s=new T.Sprite(glint);s.scale.setScalar(.42);s.position.set(o.x,o.y+.14,o.z);v.scene.add(s);}
 }
 function remove(o){if(!o)return;for(const m of [o.m,o.s])if(m)v.scene.remove(m);A.list.splice(A.list.indexOf(o),1);}
 function step(dt){
  if(!A.list.length)return;if(!has()){reset();return;}
  for(const o of [...A.list]){
   o.t+=dt;if(driving||player.hp<=0||hypot(o.x-player.x,o.z-player.z)>(o.gun?1.9:1.15)||abs(county.standY(player.x,player.z)-o.y)>1.5)continue;
   if(o.gun){if(!owns('shotgun'))player.guns.push('shotgun');if(firearm()==='shotgun')player.mag=WEAPONS.shotgun.mag;else player.spare=WEAPONS.shotgun.mag;player.ammo.shotgun=(player.ammo.shotgun|0)+8;say('Schrotflinte',2.6);if(typeof Pack!=='undefined')Pack.sync();}
   else{player.ammo[o.kind]=(player.ammo[o.kind]|0)+o.n;say('+'+o.n+' '+KINDS[o.kind].name,1.8);}
   action=played;sound.play('reload',0,.45);pad.rumble?.(.15,60);remove(o);
  }
 }
 function draw(){
  if(glint)glint.opacity=.2+.1*Math.sin(clock*3);
  for(const o of A.list){const near=hypot(o.x-player.x,o.z-player.z)<44;if(o.m)o.m.visible=near;if(o.s)o.s.visible=near;}
 }
 function reset(){for(const o of [...A.list])remove(o);}
 return A;
})();
