'use strict';
// The inventory page: the survivor in 3D on the left, tiles on the right.
// While it is open the main canvas draws only this small stage, the world rests.
// Every tile shows a real model, photographed once by the same renderer.
// Bag.show() / close() / key(event) / move(dx,dy)     page and walking the tiles
// Bag.draw(dt)     from frame() in play.js while open
// MODELS: own models replace the built ones: put a GLB through art/autos (gear)
// under the tile's id, e.g. 'metal', 'tape', 'tech', 'chem', 'silencer', 'drum'.
const Bag=(()=>{
 const T=THREE;let stage=null,open=false,direct=false,last=null,turn=.42,spin=0,now=0,tip=null;
 const B={show,close,key,move,draw,get open(){return open;},get stage(){return stage;}};
 const M=(c,r=.6,m=.15,more={})=>new T.MeshStandardMaterial({color:c,roughness:r,metalness:m,...more});
 const STEEL=M(0x8b9197,.38,.75),RUST=M(0x7c4a2c,.85,.3),DARK=M(0x3d4248,.5,.3),TAPE=M(0xa9adb0,.45,.25),CARD=M(0xb08a5a,.9,0),GREEN=M(0x1d5a34,.55,.1),GOLD=M(0xd0a03c,.35,.7),RED=M(0xa82a20,.5,.05);
 const mk=f=>()=>{const g=new T.Group(),add=(geo,m,x=0,y=0,z=0,rx=0,ry=0,rz=0)=>{const o=new T.Mesh(geo,m);o.position.set(x,y,z);o.rotation.set(rx,ry,rz);g.add(o);return o;};f(add);return g;};
 const box=(w,h,d)=>new T.BoxGeometry(w,h,d),rod=(r,h,n=20,r2=r)=>new T.CylinderGeometry(r2,r,h,n),ring=(r,t,n=28)=>new T.TorusGeometry(r,t,10,n);
 const bottle=(add,c,x,z,k=1)=>{add(rod(.1*k,.24*k),M(c,.35,.05),x,.12*k,z);add(rod(.1*k,.06*k,20,.045*k),M(c,.35,.05),x,.27*k,z);add(rod(.05*k,.05*k),M(0xe8e4da,.6,0),x,.32*k,z);add(rod(.102*k,.11*k),M(0xe9e2cc,.8,0),x,.12*k,z);};
 const shells=(add,c,n)=>{for(let i=0;i<n;i++){const x=(i-(n-1)/2)*.13;add(rod(.05,.2),M(c,.5,.02),x,.16,0);add(rod(.053,.07),GOLD,x,.035,0);}};
 const MODELS={
  metal:mk(add=>{add(ring(.15,.045,8),STEEL,-.06,.05,.06,Math.PI/2);add(rod(.035,.42),RUST,.1,.13,-.08,.5,.4,1.25);add(box(.3,.02,.2),RUST,.02,.01,-.05,.12,.5,.06);for(const [x,z] of [[.2,.12],[-.24,-.08],[.05,.2]]){add(rod(.05,.045,6),STEEL,x,.03,z);add(rod(.024,.13,12),STEEL,x,.09,z);}}),
  tape:mk(add=>{const s=new T.Shape();s.absarc(0,0,.2,0,TAU);const h=new T.Path();h.absarc(0,0,.115,0,TAU,true);s.holes.push(h);const g=new T.ExtrudeGeometry(s,{depth:.13,bevelEnabled:true,bevelSize:.006,bevelThickness:.006,curveSegments:36});add(g,TAPE,0,.2,-.06);add(rod(.118,.135,32).rotateX(Math.PI/2),M(0xb08a5a,.9,0,{side:T.DoubleSide}),0,.2,.004).scale.set(1,1,1);add(rod(.1,.15,32).rotateX(Math.PI/2),M(0x0a0c0e,1,0),0,.2,.004);add(box(.17,.006,.13),TAPE,.1,.004,.005);}),
  tech:mk(add=>{add(box(.46,.022,.34),GREEN,0,.03,0);add(box(.13,.035,.13),DARK,-.05,.055,0);for(const [x,z,w,d] of [[.14,.09,.07,.05],[.15,-.08,.05,.1],[-.17,-.1,.06,.06]])add(box(w,.03,d),DARK,x,.053,z);for(const [x,z] of [[.05,.12],[.1,.13],[-.18,.09]]){add(rod(.022,.08),M(0x2b4c9a,.4,.2),x,.08,z);}for(let i=0;i<9;i++)add(box(.028,.006,.04),GOLD,-.18+i*.045,.044,.155);add(rod(.03,.05),GOLD,-.18,.065,.02);}),
  chem:mk(add=>{bottle(add,0x2f6fb8,-.1,0,1.15);bottle(add,0xc7651a,.13,.05,.9);}),
  silencer:mk(add=>{add(rod(.075,.46,28).rotateZ(Math.PI/2),DARK,0,.12,0);for(const x of [-.17,-.02,.13])add(rod(.08,.05,28).rotateZ(Math.PI/2),TAPE,x,.12,0);add(rod(.03,.02).rotateZ(Math.PI/2),M(0x050505,1,0),.235,.12,0);}),
  drum:mk(add=>{for(const [x,r] of [[-.09,0],[.09,0]])for(let i=0;i<5;i++)add(box(.12,.105,.075),DARK,x+0*r,.06+i*.1,i*i*.007,.06*i);add(box(.33,.06,.1),TAPE,0,.2,.02,.1);for(const x of [-.09,.09])add(rod(.02,.09),GOLD,x,.55,.14,1.35);}),
  quick:mk(add=>{shells(add,0x2e7a3a,4);add(box(.6,.05,.13),DARK,0,.13,-.01);}),
  dragon:mk(add=>{shells(add,0xc8281a,3);for(const x of [-.13,0,.13])add(new T.ConeGeometry(.045,.15,16),M(0xff8a1e,.6,0,{emissive:0xff5a08,emissiveIntensity:1.6}),x,.34,0);}),
  blade:()=>gun('axe'),
  vest:mk(add=>{add(box(.36,.4,.09),DARK,0,.22,0);for(const s of [-1,1]){add(box(.08,.17,.07),DARK,s*.13,.48,-.01,0,0,s*-.12);add(box(.1,.15,.05),M(0x3a4035,.9,0),s*.115,.12,.07);}add(box(.1,.15,.05),M(0x3a4035,.9,0),0,.12,.07);add(box(.26,.12,.02),M(0x3a4035,.9,0),0,.31,.05);}),
  ram:mk(add=>{for(const y of [.06,.26])add(rod(.032,.66).rotateZ(Math.PI/2),STEEL,0,y,.05);for(const x of [-.33,-.13,.13,.33])add(rod(.028,.36),STEEL,x,.17,.05);for(const x of [-.2,.2])add(box(.05,.1,.16),DARK,x,.14,-.05);}),
  lure:()=>Toss.model('lure')};
 function gun(n){return typeof Autos!=='undefined'&&Autos.on&&Autos.D[n]?Autos.solo(n):mk(add=>add(box(.08,.1,.7),DARK))();}
 const own=id=>typeof Autos!=='undefined'&&Autos.on&&Autos.D[id]?Autos.solo(id):null;
 const model=id=>own(id)||(MODELS[id]?MODELS[id]():['frag','molotov'].includes(id)?Toss.model(id):gun(id));
 // Where the camera looks for a tile of clothing: height, width of the view, turn.
 const CROP={hat:[1.625,.38,.5],face:[1.55,.34,.25],coat:[1.22,.72,-.35],legs:[.52,1.12,.35],pack:[1.2,.72,Math.PI+.5],band:[1.27,.5,-1.2]};
 const GUNS=[['rifle','Sturmgewehr'],['shotgun','Schrotflinte'],['axe','Feuerwehraxt']];
 function build(){
  if(stage)return;
  const scene=new T.Scene();scene.background=new T.Color(0x06090c);
  const cam=new T.PerspectiveCamera(20,1,.1,40);
  const key=new T.DirectionalLight(0xfff0dc,2.6);key.position.set(-2.4,3.6,3.6);key.target.position.set(0,.9,0);
  key.castShadow=true;key.shadow.mapSize.setScalar(1024);Object.assign(key.shadow.camera,{left:-1.2,right:1.2,top:1.3,bottom:-1.3,near:.5,far:9});key.shadow.normalBias=.012;key.shadow.radius=3;
  const rim=new T.DirectionalLight(0x8fc4ff,2.4);rim.position.set(3,2.6,-3);
  const fill=new T.HemisphereLight(0x9db4cc,0x2a241f,.85);
  scene.add(key,key.target,rim,fill);
  const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d'),gr=x.createRadialGradient(64,64,4,64,64,64);gr.addColorStop(0,'#fff');gr.addColorStop(.55,'#777');gr.addColorStop(1,'#000');x.fillStyle=gr;x.fillRect(0,0,128,128);
  const floor=new T.Mesh(new T.CircleGeometry(1.5,48).rotateX(-Math.PI/2),new T.MeshStandardMaterial({color:0x39434d,roughness:.95,alphaMap:new T.CanvasTexture(c),transparent:true}));floor.receiveShadow=true;scene.add(floor);
  const figure=Actors.person(0);if(typeof Wear!=='undefined')Wear.dress(figure);scene.add(figure);
  // A second, empty studio for the small pictures.
  const studio=new T.Scene();studio.background=new T.Color(0x101519);const k2=new T.DirectionalLight(0xfff2e0,3);k2.position.set(-2,3.5,2.5);const r2=new T.DirectionalLight(0x9cc8ff,1.8);r2.position.set(2.5,1.5,-2);studio.add(k2,r2,new T.HemisphereLight(0xb8c8d8,0x3a342e,1.3));
  stage={scene,cam,figure,floor,studio,eye:new T.PerspectiveCamera(18,1.25,.05,30),shots:new Map()};
 }
 const canvas=()=>v.renderer.domElement;
 // Renders into a corner of the canvas and keeps that corner as a picture.
 function snap(id,scene,cam){
  const r=v.renderer,q=r.getPixelRatio(),size=r.getSize(new T.Vector2()),W=min(280,floor(size.x*q)),H=floor(min(W/1.25,size.y*q));
  cam.aspect=W/H;cam.updateProjectionMatrix();
  r.setViewport(0,0,W/q,H/q);r.setScissor(0,0,W/q,H/q);r.setScissorTest(true);r.render(scene,cam);r.setScissorTest(false);r.setViewport(0,0,size.x,size.y);
  let c=stage.shots.get(id);if(!c){c=document.createElement('canvas');c.setAttribute('aria-hidden','true');stage.shots.set(id,c);}
  c.width=W;c.height=H;c.getContext('2d').drawImage(canvas(),0,canvas().height-H,W,H,0,0,W,H);
  return c;
 }
 const box3=new T.Box3(),mid=new T.Vector3(),ext=new T.Vector3();
 function photo(id){
  if(stage.shots.has(id))return stage.shots.get(id);
  const m=model(id),s=stage.studio,g=new T.Group();g.add(m);m.visible=true;box3.setFromObject(m);box3.getCenter(mid);box3.getSize(ext);m.position.sub(mid);
  // Long things lie across the tile, the rest stands a little turned.
  const long=ext.z>max(ext.x,ext.y)*1.5;if(long)g.rotation.set(0,-Math.PI/2+.22,0);else g.rotation.y=.5;
  if(long&&id!=='axe'&&id!=='blade')g.rotation.z=.12;if(id==='axe'||id==='blade')g.rotation.z=.3;
  s.add(g);const d=max(long?ext.z*.86:hypot(ext.x,ext.z)*.98,ext.y*1.3)*1.12/(2*Math.tan(stage.eye.fov*Math.PI/360));
  stage.eye.position.set(0,d*(long?.12:.36),d*.95);stage.eye.lookAt(0,0,0);
  const c=snap(id,s,stage.eye);s.remove(g);return c;
 }
 function pose(dt){
  const f=stage.figure;f.userData.weapon?.(player.weapon||'rifle');if(f.userData.silencer)f.userData.silencer.visible=Loot.has('silencer');
  if(f.userData.flashlight)f.userData.flashlight.visible=false;
  f.userData.animate(0,0,0,0,{forward:1,side:0,time:now,pace:0,low:0,axe:player.weapon==='axe'?1:0,swing:null});
 }
 function wearShots(ids=Wear.SLOTS.map(s=>s.id)){
  const f=stage.figure,y=f.rotation.y,e=stage.eye,gun=player.weapon;stage.floor.visible=false;pose(0);f.userData.weapon?.('');
  for(const id of ids){const [h,w,a]=CROP[id];f.rotation.y=a;f.updateMatrixWorld(true);const d=w/(1.25*2*Math.tan(e.fov*Math.PI/360))*1.02;e.position.set(0,h+d*.06,d);e.lookAt(0,h,0);snap('wear-'+id,stage.scene,e);}
  f.rotation.y=y;stage.floor.visible=true;pose(0);
 }
 // ── The page ──
 const list=()=>[...$('bag').querySelectorAll('button')];
 function tile(box,id,shot,click){
  let b=box.querySelector('[data-tile="'+id+'"]');
  if(!b){b=document.createElement('button');b.type='button';b.dataset.tile=id;b.append(shot,Object.assign(document.createElement('span')),Object.assign(document.createElement('b')));b.onclick=()=>click(b);b.addEventListener('pointerenter',()=>note(id));b.addEventListener('focus',()=>note(id));box.append(b);}
  return b;
 }
 const set=(b,name,mark,state='')=>{b.children[1].textContent=name;b.children[2].textContent=mark;b.dataset.state=state;};
 const plan=id=>Loot.PLANS.find(p=>p.id===id);
 const can=p=>!(Loot.has(p.id)&&!p.many)&&Object.entries(p.cost).every(([k,n])=>player.mats[k]>=n);
 function flash(b){b.classList.remove('built');void b.offsetWidth;b.classList.add('built');}
 function fill(){
  const q=s=>$('bag').querySelector('[data-box='+s+']'),guns=q('guns'),mats=q('mats'),plans=q('plans'),wear=q('wear');
  for(const [id,name] of GUNS){const b=tile(guns,id,photo(id),()=>{if((player.weapon||'rifle')!==id){arm(id);flash(b);}fill();});set(b,name,(player.weapon||'rifle')===id?'In der Hand':'',(player.weapon||'rifle')===id?'on':'');}
  for(const id of ['frag','molotov','lure']){const b=tile(guns,id,photo(id),()=>{if(player[id]){player.toss=id;sound.play('empty',0,.35);flash(b);}else sound.play('empty',0,.2);fill();});set(b,Toss.KINDS[id].name,String(player[id]|0),player[id]?player.toss===id?'on':'':'none');}
  for(const id in Loot.MATS){const b=tile(mats,id,photo(id),()=>{});set(b,Loot.MATS[id].name,String(player.mats[id]),player.mats[id]?'':'none');}
  for(const p of Loot.PLANS){
   const b=tile(plans,'plan-'+p.id,photo(p.id==='lure'?'lure':p.id).cloneNode(),()=>{if(Loot.build(p.id)){if(p.id==='vest')Wear.apply();fill();flash(b);note('plan-'+p.id);}else sound.play('empty',0,.35);});
   if(!b.dataset.plan){b.dataset.plan=p.id;b.firstChild.getContext('2d').drawImage(photo(p.id),0,0);}
   const got=Loot.has(p.id)&&!p.many;set(b,p.name,got?'Gebaut':can(p)?'Bauen':'',got?'own':can(p)?'ready':'short');b.setAttribute('aria-disabled',String(!can(p)));
  }
  for(const s of Wear.SLOTS){const b=tile(wear,'wear-'+s.id,stage.shots.get('wear-'+s.id),()=>{if(Wear.owned(s.id).length<2){sound.play('empty',0,.3);return;}Wear.step(s.id);wearShots([s.id]);sound.play('floor',0,.4);fill();flash(b);note('wear-'+s.id);});const l=Wear.owned(s.id);set(b,s.name,(l.indexOf(Wear.worn(s.id))+1)+' / '+l.length);}
 }
 // Weapons change at once here, the world stands still.
 function arm(id){const m=mode;mode='play';try{swap(id);}finally{mode=m;}}
 function note(id){
  tip=id;const box=$('bagNote');let t='',n='',cost='';
  if(id?.startsWith('plan-')){const p=plan(id.slice(5)),got=Loot.has(p.id)&&!p.many;t=p.name;n=p.text;cost=got?'<em>Gebaut</em>':Object.entries(p.cost).map(([k,c])=>'<i class="'+(player.mats[k]>=c?'ok':'')+'" title="'+Loot.MATS[k].name+'">'+Loot.MATS[k].icon+min(player.mats[k],999)+' / '+c+'</i>').join('');}
  else if(id?.startsWith('wear-')){const s=Wear.SLOTS.find(q=>q.id===id.slice(5)),l=Wear.owned(s.id).length;t=Wear.worn(s.id).name;n=l<s.list.length?'Noch '+(s.list.length-l)+' zu finden: Kommoden, Betten und Autos':'Alles gefunden';}
  else if(Loot.MATS[id]){t=Loot.MATS[id].name;n={metal:'Vor allem in Autos und Mülltonnen',tape:'Vor allem in Kommoden und Betten',tech:'Vor allem in Autos und Regalen',chem:'Vor allem in Bad und Küche'}[id];}
  else if(GUNS.some(g=>g[0]===id)){t=GUNS.find(g=>g[0]===id)[1];n=id==='axe'?'Leise, trifft alles dicht vor dir':id==='rifle'?'Schnell und weit'+(Loot.has('silencer')?', mit Schalldämpfer':''):'Reißt aus der Nähe Glieder ab'+(Loot.has('dragon')?', setzt in Brand':'');}
  else if(id){t=Toss.KINDS[id].name;n={frag:'Aus Munitionskisten',molotov:'Aus Munitionskisten',lure:'Klingelt und zieht Zombies weg'}[id];}
  box.innerHTML='<strong>'+t+'</strong><span>'+n+'</span><p>'+cost+'</p>';
 }
 function show(){
  if(open||typeof Swarm!=='undefined'&&Swarm.on)return;
  if(mode==='play'||mode==='ready'){dialog('pause');direct=true;}else direct=false;
  if(mode!=='pause')return;
  build();open=true;last=document.activeElement;padRow=0;turn=.42;spin=0;
  Wear.apply();wearShots();fill();
  if(v.gpu)v.gpu.canvas.hidden=true;
  $('bag').hidden=false;document.body.classList.add('in-bag');$('bag').querySelector('.tiles').scrollTop=0;
  const all=list(),box=$('bag').querySelector('.tiles'),b=box.scrollHeight<=box.clientHeight+2&&all.find(b=>b.dataset.state==='ready')||all[0];b.focus({preventScroll:true});note(b.dataset.tile);draw(0);
 }
 function close(){
  if(!open)return;open=false;padRow=0;$('bag').hidden=true;document.body.classList.remove('in-bag');save();redraw(0,true);
  if(direct)resume();else{sound.ui?.('back');last?.focus?.({preventScroll:true});}
 }
 // The next tile in a direction, by what the eye sees.
 function move(dx,dy){
  const all=list(),at=document.activeElement,a=all.includes(at)?at.getBoundingClientRect():null;if(!a){all[0].focus();return;}
  let best=null,score=1e9;const x=a.left+a.width/2,y=a.top+a.height/2;
  for(const b of all){if(b===at)continue;const r=b.getBoundingClientRect(),u=r.left+r.width/2-x,w=r.top+r.height/2-y,go=u*dx+w*dy,off=abs(u*dy)+abs(w*dx);if(go<8||dx&&off>r.height*.6)continue;const s=go+off*(dx?3:.6);if(s<score){score=s;best=b;}}
  if(best){best.focus({preventScroll:true});best.scrollIntoView({block:'nearest'});}
 }
 function key(e){
  if(!open)return false;
  const go={ArrowDown:[0,1],ArrowUp:[0,-1],ArrowLeft:[-1,0],ArrowRight:[1,0],KeyS:[0,1],KeyW:[0,-1],KeyA:[-1,0],KeyD:[1,0]}[e.code];
  if(['Escape','KeyP','KeyI','Tab'].includes(e.code)){e.preventDefault();close();}
  else if(go){e.preventDefault();move(...go);}
  return true;
 }
 function draw(dt){
  if(!open)return;now+=dt;
  if(pad.active&&abs(pad.aim?.x||0)>.2)turn+=pad.aim.x*dt*3;
  turn+=spin*dt;spin*=Math.exp(-dt*5);
  const s=stage,r=v.renderer,W=innerWidth,H=innerHeight,a=$('bagFigure').getBoundingClientRect(),c=s.cam;
  s.figure.rotation.y=turn;pose(dt);
  // The whole figure fits the free space at the left, whatever the screen.
  const tall=1.93,wide=1.2,span=max(tall*H/a.height,wide*H/a.width),d=span/(2*Math.tan(c.fov*Math.PI/360));
  c.aspect=W/H;c.position.set(0,.93+d*.055,d);c.lookAt(0,.93,0);
  c.setViewOffset(W,H,W/2-(a.left+a.width/2),H/2-(a.top+a.height/2),W,H);
  r.render(s.scene,c);
 }
 if(typeof document!=='undefined'&&document.addEventListener&&typeof $==='function'&&$('bagFigure')){
  const f=$('bagFigure');let id=null,x=0,t=0;
  f.addEventListener('pointerdown',e=>{id=e.pointerId;x=e.clientX;t=e.timeStamp;spin=0;f.setPointerCapture?.(id);});
  f.addEventListener('pointermove',e=>{if(e.pointerId!==id)return;const k=(e.clientX-x)*.011;turn+=k;spin=k/max(.008,(e.timeStamp-t)/1000)*.5;x=e.clientX;t=e.timeStamp;});
  for(const n of ['pointerup','pointercancel'])f.addEventListener(n,()=>{id=null;});
 }
 return B;
})();
