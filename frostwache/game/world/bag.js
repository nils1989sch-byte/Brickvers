'use strict';
// The inventory page: the survivor in 3D with the guns at hand beside him, the
// backpack as a fine grid (pack.js), and at the right edge a wheel with what can
// be built (loot.js PLANS); it slides in when it is touched or focused.
// While it is open the main canvas draws only this small stage, the world rests.
// Every tile shows a real model, photographed once by the same renderer.
// A slot: click, Enter or ✕ opens its menu (arm, move, turn, put down); dragging
// moves. R or □ turns what is being moved.
// Bag.picture(id,r)   a photo for a tile, r: turned     Bag.warm()  one photo ahead
// Bag.show() / close() / key(event) / move(dx,dy)     page and walking the tiles
// Bag.back()       ○: first closes the menu or stops moving, then the page
// Bag.draw(dt)     from frame() in play.js while open
// MODELS: own models replace the built ones: put a GLB through art/autos (gear)
// under the tile's id, e.g. 'metal', 'tape', 'tech', 'chem', 'silencer', 'drum'.
const Bag=(()=>{
 const T=THREE;let stage=null,open=false,direct=false,last=null,turn=.42,spin=0,now=0,held=null,menu=null,drag=null;
 const B={show,close,key,move,back,draw,picture,warm,turn:()=>twist(),get open(){return open;},get stage(){return stage;}};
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
  pack:mk(add=>{const C=M(0x4d523c,.92,0),D=M(0x363a2b,.92,0);add(box(.34,.42,.17),C,0,.23,0);add(rod(.085,.34).rotateZ(Math.PI/2),C,0,.44,0);add(box(.24,.17,.07),D,0,.15,.11);add(box(.25,.05,.075),C,0,.24,.112);for(const a of [-1,1]){add(box(.06,.2,.12),D,a*.195,.16,.01);add(box(.03,.4,.012),D,a*.09,.27,.09);}add(box(.12,.03,.03),D,0,.54,0);})};
 function gun(n){return typeof Autos!=='undefined'&&Autos.on&&Autos.D[n]?Autos.solo(n):mk(add=>add(box(.08,.1,.7),DARK))();}
 const own=id=>typeof Autos!=='undefined'&&Autos.on&&Autos.D[id]?Autos.solo(id):null;
 const model=id=>own(id)||(MODELS[id]?MODELS[id]():['frag','molotov'].includes(id)?Toss.model(id):gun(id));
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
  const figure=Wear.dress(Actors.person(0));scene.add(figure);
  // A second, empty studio for the small pictures.
  const studio=new T.Scene();studio.background=new T.Color(0x101519);const k2=new T.DirectionalLight(0xfff2e0,3);k2.position.set(-2,3.5,2.5);const r2=new T.DirectionalLight(0x9cc8ff,1.8);r2.position.set(2.5,1.5,-2);studio.add(k2,r2,new T.HemisphereLight(0xb8c8d8,0x3a342e,1.3));
  stage={scene,cam,figure,floor,studio,eye:new T.PerspectiveCamera(18,1.25,.05,30),shots:new Map()};
 }
 const canvas=()=>v.renderer.domElement;
 // Renders into a corner of the canvas and keeps that corner as a picture.
 function snap(id,scene,cam,shape=1.25){
  const r=v.renderer,q=r.getPixelRatio(),size=r.getSize(new T.Vector2()),W=min(280,floor(size.x*q)),H=floor(min(W/shape,size.y*q));
  cam.aspect=W/H;cam.updateProjectionMatrix();
  r.setViewport(0,0,W/q,H/q);r.setScissor(0,0,W/q,H/q);r.setScissorTest(true);r.render(scene,cam);r.setScissorTest(false);r.setViewport(0,0,size.x,size.y);
  let c=stage.shots.get(id);if(!c){c=document.createElement('canvas');c.setAttribute('aria-hidden','true');stage.shots.set(id,c);}
  c.width=W;c.height=H;c.getContext('2d').drawImage(canvas(),0,canvas().height-H,W,H,0,0,W,H);
  return c;
 }
 const box3=new T.Box3(),mid=new T.Vector3(),ext=new T.Vector3();
 const shapeOf=id=>{const K=Pack.KINDS[id];return K?K.w/K.h:1.25;};
 function photo(id){
  build();
  if(stage.shots.has(id))return stage.shots.get(id);
  const m=model(id),s=stage.studio,g=new T.Group();g.add(m);m.visible=true;box3.setFromObject(m);box3.getCenter(mid);box3.getSize(ext);m.position.sub(mid);
  // Long things lie across the tile, the rest stands a little turned.
  const long=ext.z>max(ext.x,ext.y)*1.5;if(long)g.rotation.set(0,-Math.PI/2+.22,0);else g.rotation.y=.5;
  if(long&&id!=='axe'&&id!=='blade')g.rotation.z=.12;if(id==='axe'||id==='blade')g.rotation.z=.3;
  const shape=shapeOf(id);
  s.add(g);const d=max((long?ext.z*1.02:hypot(ext.x,ext.z)*1.12)/shape,ext.y*1.3)*1.12/(2*Math.tan(stage.eye.fov*Math.PI/360));
  stage.eye.position.set(0,d*(long?.12:.36),d*.95);stage.eye.lookAt(0,0,0);
  const c=snap(id,s,stage.eye,shape);s.remove(g);return c;
 }
 function pose(dt){
  const f=stage.figure;f.userData.weapon?.(player.weapon||'rifle');if(f.userData.silencer)f.userData.silencer.visible=Loot.has('silencer');
  if(f.userData.flashlight)f.userData.flashlight.visible=false;
  f.userData.animate(0,0,0,0,{forward:1,side:0,time:now,pace:0,low:0,axe:player.weapon==='axe'?1:0,swing:null});
 }
 // ── The page ──
 const q=n=>$('bag').querySelector('[data-box='+n+']');
 // Free slots are only steps on the way while something is being moved.
 const list=()=>menu?[...menu.querySelectorAll('button')]:[...$('bag').querySelectorAll('button')].filter(b=>held||b.dataset.slot==null||b.dataset.tile);
 const plan=id=>Loot.PLANS.find(p=>p.id===id);
 const can=p=>!Loot.has(p.id)&&Object.entries(p.cost).every(([k,n])=>player.mats[k]>=n);
 function picture(id,turned){
  const a=photo(id),c=document.createElement('canvas'),x=c.getContext('2d');c.setAttribute('aria-hidden','true');
  c.width=turned?a.height:a.width;c.height=turned?a.width:a.height;
  if(turned){x.translate(0,c.height);x.rotate(-Math.PI/2);}x.drawImage(a,0,0);return c;
 }
 // One picture per call, so the first find of a session does not stutter.
 function warm(){for(const id in Pack.KINDS)if(!stage?.shots.has(id)){photo(id);return;}}
 function flash(b){if(!b)return;b.classList.remove('built');void b.offsetWidth;b.classList.add('built');}
 const slot=c=>q('pack').querySelector('[data-slot="'+(Pack.on(c)?.at??c)+'"]');
 const area=(at,w,h)=>(floor(at/Pack.WIDE)+1)+' / '+(at%Pack.WIDE+1)+' / span '+h+' / span '+w;
 const used=o=>(player.weapon||'rifle')===o.id||player.toss===o.id;
 // Guns at hand beside the figure: a press takes one up.
 const HANDS=[['shotgun','axe'],['rifle']];
 function hands(){
  HANDS.forEach((ids,side)=>{
   const col=q('hands').children[side];
   for(const id of ids){
    let b=col.querySelector('[data-gun='+id+']');
    if(!b){b=document.createElement('button');b.type='button';b.dataset.gun=id;b.append(picture(id),Object.assign(document.createElement('span'),{textContent:Pack.KINDS[id].name}));
     b.onclick=()=>{unmenu();held=null;mark();if((player.weapon||'rifle')!==id){arm(id);sound.play('reload',0,.3);}fill();b.focus({preventScroll:true});flash(b);};
     b.addEventListener('focus',()=>note(b));b.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'&&!menu&&!drag&&!held)note(b);});col.append(b);}
    b.dataset.state=(player.weapon||'rifle')===id?'on':'';
   }
  });
 }
 function fill(focusOn){
  const box=q('pack'),keep=focusOn??(box.contains(document.activeElement)?+document.activeElement.dataset.slot:null);
  box.textContent='';  $('bag').style.setProperty('--rows',Pack.rows());hands();
  for(let c=0;c<Pack.size();c++){
   const o=Pack.on(c);if(o&&o.at!==c)continue;
   const b=document.createElement('button'),K=o&&Pack.KINDS[o.id];b.type='button';b.dataset.slot=c;b.style.gridArea=area(c,...(o?Pack.span(o.id,o.r):[1,1]));
   if(o){
    b.dataset.tile=o.id;b.append(picture(o.id,o.r),Object.assign(document.createElement('span'),{textContent:K.name}));
    if(K.stack){const n=document.createElement('b');n.textContent=o.n;b.append(n);if(o.n===K.stack)b.dataset.full='';}
    if(used(o))b.dataset.state='on';if(K.fixed)b.classList.add('gun');if(o.r)b.classList.add('turned');
   }else b.setAttribute('aria-label','Freies Fach');
   if(o)b.setAttribute('aria-label',K.name+(K.stack?' '+o.n:''));
   if(held&&held===o)b.classList.add('held');
   b.addEventListener('focus',()=>note(b));b.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'&&!menu&&!drag)note(b);});
   b.onclick=()=>{if(b.dataset.dragged){delete b.dataset.dragged;return;}press(c);};
   b.addEventListener('pointerdown',e=>grab(e,b,o));
   box.append(b);
  }
  // What a bigger backpack would add.
  for(let c=Pack.size();c<Pack.WIDE*Pack.FULL;c++){const d=document.createElement('div');d.className='locked';box.append(d);}
  const plans=q('plans');
  for(const p of Loot.PLANS){
   let b=plans.querySelector('[data-plan='+p.id+']');
   if(!b){b=document.createElement('button');b.type='button';b.dataset.plan=p.id;b.append(picture(p.id),document.createElement('span'),document.createElement('b'));
    b.onclick=()=>{if(b.closest('.make').dataset.peek){delete b.closest('.make').dataset.peek;note(b);return;}unmenu();held=null;if(Loot.build(p.id)){fill();flash(b);note(b);}else{sound.play('empty',0,.35);note(b);}};
    b.addEventListener('focus',()=>note(b));b.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'&&!menu&&!drag)note(b);});plans.append(b);}
   const got=Loot.has(p.id);b.children[1].textContent=p.name;b.children[2].textContent=got?'Gebaut':can(p)?'Bauen':'';b.dataset.state=got?'own':can(p)?'ready':'short';b.setAttribute('aria-disabled',String(!can(p)));
  }
  if(keep!=null&&!menu)slot(min(keep,Pack.size()-1))?.focus({preventScroll:true});
 }
 // A press on slot c: put down what is being moved, or open the menu.
 function press(c){
  if(held){const o=held,t=way;held=null;mark();if(o.at===c&&t===(o.r||0)){fill(c);return;}shift(o,c,t);return;}
  const o=Pack.on(c);unmenu();if(!o)return;
  const K=Pack.KINDS[o.id],b=slot(c),act=[];
  if(K.fixed&&!used(o))act.push(['In die Hand',()=>{arm(o.id);sound.play('reload',0,.3);fill(o.at);flash(slot(o.at));}]);
  if((o.id==='frag'||o.id==='molotov')&&!used(o))act.push(['Bereithalten',()=>{player.toss=o.id;sound.play('empty',0,.35);fill(o.at);flash(slot(o.at));}]);
  act.push(['Verschieben',()=>{held=o;way=o.r||0;fill(o.at);note(slot(o.at));}]);
  if(K.w!==K.h)act.push(['Drehen',()=>{const ok=Pack.turn(o);sound.play(ok?'floor':'empty',0,.4);fill(o.at);if(ok)flash(slot(o.at));else $('bagNote').querySelector('span').textContent='Hier ist kein Platz zum Drehen';}]);
  if(!K.fixed)act.push(['Ablegen',()=>{if(Pack.drop(o)){sound.play('floor',0,.6);fill(c);}else{sound.play('empty',0,.4);fill(c);$('bagNote').querySelector('span').textContent='Geht nicht aus dem Fahrzeug heraus';}}]);
  menu=document.createElement('div');menu.className='slot-menu';
  for(const [name,run] of act){const m=document.createElement('button');m.type='button';m.textContent=name;m.onclick=e=>{e.stopPropagation();unmenu();run();};menu.append(m);}
  $('bag').querySelector('section').append(menu);
  const r=b.getBoundingClientRect(),w=menu.offsetWidth,h=menu.offsetHeight;
  menu.style.left=clamp(r.left+r.width/2-w/2,8,innerWidth-w-8)+'px';menu.style.top=(r.bottom+h+6<innerHeight?r.bottom+4:max(8,r.top-h-4))+'px';
  menu.dataset.slot=c;menu.firstChild.focus({preventScroll:true});sound.play('empty',0,.15);
 }
 function unmenu(){if(!menu)return false;const c=+menu.dataset.slot;menu.remove();menu=null;slot(c)?.focus({preventScroll:true});return true;}
 // Where the moved thing would lie: white where it fits, red where not.
 let way=0,over=null;
 function mark(o,at,t){
  q('pack').querySelector('.aim')?.remove();over=o?at:null;if(!o)return;
  const [w,h]=Pack.span(o.id,t),W=Pack.WIDE,a=document.createElement('div');a.className='aim'+(Pack.can(o,at,t)?'':' no');
  a.style.gridArea=area(max(0,min(floor(at/W),Pack.rows()-h))*W+max(0,min(at%W,W-w)),w,h);q('pack').append(a);
 }
 function twist(){
  const o=held||drag?.ghost&&drag.o;if(!o)return false;
  if(Pack.KINDS[o.id].w===Pack.KINDS[o.id].h)return true;
  way=way?0:1;sound.play('empty',0,.25);if(drag?.ghost)dress();if(over!=null)mark(o,over,way);return true;
 }
 function shift(o,c,t=o.r||0){const ok=Pack.move(o,c,t);sound.play(ok?'floor':'empty',0,.4);fill(c);if(ok)flash(slot(c));}
 // Dragging with mouse or finger; a short press stays a click.
 function grab(e,b,o){
  if(!o||held||e.button)return;
  drag={o,b,id:e.pointerId,x:e.clientX,y:e.clientY,ghost:null};
 }
 function dress(){
  drag.ghost?.remove();const g=drag.ghost=picture(drag.o.id,way),[w,h]=Pack.span(drag.o.id,way),c=q('pack').getBoundingClientRect().width/Pack.WIDE;
  g.className='ghost';g.style.width=w*c+'px';g.style.height=h*c+'px';document.body.append(g);place();
 }
 // The slot under the top left corner of the dragged thing, or null beside the grid.
 function below(){
  const r=q('pack').getBoundingClientRect(),W=Pack.WIDE,[w,h]=Pack.span(drag.o.id,way),x=(drag.at[0]-r.left)/r.width*W,y=(drag.at[1]-r.top)/r.width*W;
  if(x<0||x>=W||y<0||y>=Pack.rows())return null;
  return clamp(Math.round(y-h/2),0,Pack.rows()-h)*W+clamp(Math.round(x-w/2),0,W-w);
 }
 function place(){const g=drag.ghost,c=below();g.style.transform='translate('+(drag.at[0]-g.offsetWidth/2)+'px,'+(drag.at[1]-g.offsetHeight/2)+'px)';if(c==null)mark();else if(c!==over||!q('pack').querySelector('.aim'))mark(drag.o,c,way);}
 addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.id)return;drag.at=[e.clientX,e.clientY];
  if(!drag.ghost){
   if(hypot(e.clientX-drag.x,e.clientY-drag.y)<9)return;
   unmenu();way=drag.o.r||0;drag.b.classList.add('held');dress();
  }
  place();
 });
 for(const n of ['pointerup','pointercancel'])addEventListener(n,e=>{
  if(!drag||e.pointerId!==drag.id)return;const d=drag;drag=null;if(!d.ghost)return;
  drag=d;const c=below();drag=null;mark();
  d.ghost.remove();d.b.dataset.dragged='1';setTimeout(()=>delete d.b.dataset.dragged,0);
  if(n==='pointercancel'||!open||c==null)fill(d.o.at);else shift(d.o,c,way);
 });
 // Weapons change at once here, the world stands still.
 function arm(id){const m=mode;mode='play';try{swap(id);}finally{mode=m;}}
 const TEXT={rifle:()=>'Schnell und weit'+(Loot.has('silencer')?', mit Schalldämpfer':''),shotgun:()=>'Reißt aus der Nähe Glieder ab'+(Loot.has('dragon')?', setzt in Brand':''),axe:()=>'Leise, trifft alles dicht vor dir',
  frag:()=>'Aus Munitionskisten',molotov:()=>'Aus Munitionskisten',metal:()=>'Vor allem in Autos und Mülltonnen',tape:()=>'Vor allem in Kommoden und Betten',tech:()=>'Vor allem in Autos und Regalen',chem:()=>'Vor allem in Bad und Küche'};
 function note(b){
  const box=$('bagNote');let t='',n='',cost='';
  if(held){t=Pack.KINDS[held.id].name+' verschieben';n=pad.active?'✕ ablegen · □ drehen':isPhone()?'Ziel antippen':'Ziel wählen · R dreht';if(b.dataset.slot!=null)mark(held,+b.dataset.slot,way);}
  else if(b.dataset.plan){const p=plan(b.dataset.plan);t=p.name;n=p.text+(p.id==='pack'&&player.rows?' · '+player.rows+' von 2':'');cost=Loot.has(p.id)?'<em>Gebaut</em>':Object.entries(p.cost).map(([k,c])=>'<i class="'+(player.mats[k]>=c?'ok':'')+'" title="'+Loot.MATS[k].name+'">'+Loot.MATS[k].icon+player.mats[k]+' / '+c+'</i>').join('');}
  else if(b.dataset.gun){t=Pack.KINDS[b.dataset.gun].name;n=TEXT[b.dataset.gun]();}
  else if(b.dataset.tile){const o=Pack.on(+b.dataset.slot),K=Pack.KINDS[b.dataset.tile];t=K.name;n=TEXT[b.dataset.tile]();if(K.stack&&o)cost='<em>'+o.n+' / '+K.stack+'</em>';}
  else{t='Freies Fach';n='Was nicht passt, bleibt am Fundort liegen';}
  box.innerHTML='<strong>'+t+'</strong><span>'+n+'</span><p>'+cost+'</p>';
 }
 function show(){
  if(open||typeof Swarm!=='undefined'&&Swarm.on)return;
  if(mode==='play'||mode==='ready'){dialog('pause');direct=true;}else direct=false;
  if(mode!=='pause')return;
  build();open=true;last=document.activeElement;padRow=0;turn=.42;spin=0;held=menu=drag=null;
  Wear.apply();Pack.sync();fill();
  if(v.gpu)v.gpu.canvas.hidden=true;
  $('bag').hidden=false;document.body.classList.add('in-bag');
  const b=slot(0);b.focus({preventScroll:true});note(b);draw(0);
 }
 function close(){
  if(!open)return;unmenu();held=null;drag?.ghost?.remove();drag=null;mark();open=false;padRow=0;$('bag').hidden=true;document.body.classList.remove('in-bag');save();redraw(0,true);
  if(direct)resume();else{sound.ui?.('back');last?.focus?.({preventScroll:true});}
 }
 function back(){if(unmenu())return;if(held){const c=held.at;held=null;mark();fill(c);return;}close();}
 // The next tile in a direction, by what the eye sees.
 function move(dx,dy){
  const all=list(),at=document.activeElement,a=at&&at!==$('bag')&&$('bag').contains(at)?at.getBoundingClientRect():null;if(!a){all[0].focus();return;}
  // From edge to edge: a tile counts when it begins where this one ends.
  let best=null,score=1e9;
  for(const b of all){
   if(b===at)continue;
   const r=b.getBoundingClientRect(),go=dx>0?r.left-a.right:dx<0?a.left-r.right:dy>0?r.top-a.bottom:a.top-r.bottom;if(go<-4)continue;
   const off=dx?max(0,r.top-a.bottom,a.top-r.bottom):max(0,r.left-a.right,a.left-r.right);if(dx&&off>r.height*.6)continue;
   const start=dx?abs(r.top-a.top):abs(r.left-a.left),s=go+off*3+start*.05;if(s<score){score=s;best=b;}
  }
  if(best){best.focus({preventScroll:true});best.scrollIntoView({block:'nearest'});}
 }
 function key(e){
  if(!open)return false;
  const go={ArrowDown:[0,1],ArrowUp:[0,-1],ArrowLeft:[-1,0],ArrowRight:[1,0],KeyS:[0,1],KeyW:[0,-1],KeyA:[-1,0],KeyD:[1,0]}[e.code];
  if(e.code==='Escape'){e.preventDefault();back();}
  else if(e.code==='KeyR'){e.preventDefault();twist();}
  else if(['KeyP','KeyI','Tab'].includes(e.code)){e.preventDefault();close();}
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
  const tall=1.93,wide=1.2,span=max(tall*H/max(a.height,40),wide*H/max(a.width,40)),d=span/(2*Math.tan(c.fov*Math.PI/360));
  c.aspect=W/H;c.position.set(0,.93+d*.055,d);c.lookAt(0,.93,0);
  c.setViewOffset(W,H,W/2-(a.left+a.width/2),H/2-(a.top+a.height/2),W,H);
  r.render(s.scene,c);
 }
 if(typeof document!=='undefined'&&document.addEventListener&&typeof $==='function'&&$('bagFigure')){
  // The first tap on the wheel only brings it in, it builds nothing yet.
  const wheel=$('bag').querySelector('.make');
  wheel.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse'&&!wheel.contains(document.activeElement)&&getComputedStyle(wheel).position==='absolute')wheel.dataset.peek='1';else delete wheel.dataset.peek;});
  const f=$('bagFigure');let id=null,x=0,t=0;
  f.addEventListener('pointerdown',e=>{id=e.pointerId;x=e.clientX;t=e.timeStamp;spin=0;f.setPointerCapture?.(id);});
  f.addEventListener('pointermove',e=>{if(e.pointerId!==id)return;const k=(e.clientX-x)*.011;turn+=k;spin=k/max(.008,(e.timeStamp-t)/1000)*.5;x=e.clientX;t=e.timeStamp;});
  for(const n of ['pointerup','pointercancel'])f.addEventListener(n,()=>{id=null;});
 }
 return B;
})();
