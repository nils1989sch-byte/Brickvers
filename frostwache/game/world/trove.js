'use strict';
// What a search has found: the backpack's tiles in a small panel above the car or
// cupboard, as big as the place. The things turn up one after the other and fly to
// the player when taken. The game goes on behind it. A click, E or ✕
// takes a thing, R or □ all; walking off, a click elsewhere, Esc or ○ closes it.
// What stays there is kept in player.left (or in the sack) and found again.
// Trove.fit(items,o)    only what the place has room for
// Trove.show(o,items)   Trove.close()   Trove.take(i)   Trove.all()
// Trove.key(event)  Trove.poll(dt)  Trove.step(dt)  Trove.draw()
const Trove=(()=>{
 const SHAPE={6:[3,2],9:[3,3],12:[4,3],16:[4,4],24:[6,4]},SIZE={bin:6,bath:6,cloth:9,kitchen:12,shelf:12,crate:16};
 const X={fit,show,close,take,all,key,poll,step,draw,size,get open(){return !!now;},get list(){return now?.list||[];},get at(){return pick;}};
 let now=null,box=null,pick=0,ends=0,wait=0,way='',hands='';
 // Small cars hold 3 × 2, most 3 × 3, vans 4 × 4, lorries and buses 6 × 4.
 function size(o){
  if(o.sack)return 24;if(!o.car)return SIZE[o.kind]||9;
  const l=o.car.spec.hl;return l<2.4?6:l<3?9:l<3.6?16:24;
 }
 const stack=id=>Pack.KINDS[id].stack||1;
 // Lays the things out, big ones first; `rest` is what found no room.
 function lay(items,o){
  const [W,H]=SHAPE[size(o)],list=[],rest={},area=id=>Pack.KINDS[id].w*Pack.KINDS[id].h;
  for(const [id,n] of Object.entries(items).sort((a,b)=>area(b[0])-area(a[0])))for(let left=n;left>0;){
   const k=min(left,stack(id)),spot=Pack.gapIn(list,id,W,H);
   if(!spot){rest[id]=left;break;}
   list.push({id,n:k,...spot});left-=k;
  }
  return {W,H,list,rest};
 }
 function fit(items,o){
  const out={};for(const q of lay(items,o).list)out[q.id]=(out[q.id]||0)+q.n;
  if(!Object.keys(out).length)out.tape=2; // never nothing
  return out;
 }
 function show(o,items){
  const l=lay(items,o),s=o.car;
  now={o,...l,x:player.x,z:player.z,hp:player.hp,shots:player.shots,
   // Above the near half of it, as the hints are.
   at:s?[mix(player.x,s.x,.6),ground(s.x,s.z)+s.spec.h+.25,mix(player.z,s.z,.6)]:[o.x,(o.sack?.y??county.standY(player.x,player.z))+(o.sack?.4:1.15),o.z]};
  pick=0;ends=0;cursor.held=false;build(true);sound.play('pickup',0,.35);pad.rumble?.(.15,40);
 }
 function build(fresh){
  if(!now)return;
  if(!box){
   box=document.createElement('div');box.id='trove';box.setAttribute?.('role','group');
   box.innerHTML='<div class="tiles"></div><p></p><div class="stem"></div>';$('hud').append(box);
  }
  const grid=box.querySelector('.tiles');box.hidden=false;grid.textContent='';
  box.setAttribute?.('aria-label',now.o.name);
  box.classList.toggle('fresh',!!fresh);if(fresh){box.style.animation='none';void box.offsetWidth;box.style.animation='';}box.style.setProperty('--w',now.W);box.style.setProperty('--h',now.H);
  const taken=new Set(now.list.flatMap(q=>{const [w,h]=Pack.span(q.id,q.r),c=[];for(let y=0;y<h;y++)for(let x=0;x<w;x++)c.push(q.at+y*now.W+x);return c;}));
  for(let c=0;c<now.W*now.H;c++)if(!taken.has(c)){const e=document.createElement('i');e.style.gridArea=(floor(c/now.W)+1)+' / '+(c%now.W+1);grid.append(e);}
  now.list.forEach((q,i)=>{
   const [w,h]=Pack.span(q.id,q.r),b=document.createElement('button');b.type='button';b.tabIndex=-1;b.dataset.i=i;b.dataset.id=q.id;b.style.setProperty('--tint',Bag.tint(q.id));b.style.setProperty('--i',i);
   b.style.gridArea=(floor(q.at/now.W)+1)+' / '+(q.at%now.W+1)+' / span '+h+' / span '+w;b.setAttribute('aria-label',Pack.KINDS[q.id].name+' '+q.n+' nehmen');
   b.append(Bag.picture(q.id,q.r));if(q.n>1)b.append(Object.assign(document.createElement('b'),{textContent:q.n}));
   b.onclick=e=>{e.preventDefault();take(i);};b.onpointerenter=e=>{if(e.pointerType==='mouse')aim(i);};
   grid.append(b);
  });
  hands='';aim(min(pick,now.list.length-1));
 }
 // Words stand in the panel itself while it is open.
 function tell(text){if(now?.list.length)now.word={text,until:clock+1.8};else say(text,3);}
 function aim(i){
  pick=max(0,i);
  for(const b of box.querySelectorAll('button'))b.classList.toggle('on',+b.dataset.i===pick);
  const word=now.word?.until>clock?now.word.text:'',q=now.list[pick],kind=pad.active?'pad'+Glyph.xbox():touchInput?'touch':'keys',text=word+(q?q.id+q.n:'')+kind;if(text===hands)return;hands=text;
  const k=(s,t)=>'<kbd>'+(pad.active?Glyph.draw(s):t)+'</kbd>';
  box.querySelector('p').innerHTML=word?'<b>'+word+'</b>':q?'<b>'+Pack.KINDS[q.id].name+'</b>'+(q.n>1?' <em>×'+q.n+'</em>':'')+(kind==='touch'?'':'<br><span>'+k('✕','E')+'Nehmen</span><span>'+k('□','R')+'Alles</span>'):'<b>Leer</b>';
 }
 function store(){
  const items={...now.rest};for(const q of now.list)items[q.id]=(items[q.id]||0)+q.n;
  Loot.settle(now.o,items);
 }
 // The taken thing flies into the backpack.
 function fly(i){
  const c=box?.querySelector('[data-i="'+i+'"] canvas');if(!c?.animate||!v.camera||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
  const a=c.getBoundingClientRect(),g=document.createElement('canvas');g.width=c.width;g.height=c.height;g.getContext('2d').drawImage(c,0,0);g.className='loot-fly';g.style.cssText='left:'+a.left+'px;top:'+a.top+'px;width:'+a.width+'px;height:'+a.height+'px';document.body.append(g);
  P.set(player.x,county.standY(player.x,player.z)+1.2,player.z).project(v.camera);const x=(P.x+1)*innerWidth/2-a.left-a.width/2,y=(1-P.y)*innerHeight/2-a.top-a.height/2;
  g.animate([{transform:'none',opacity:1},{transform:'translate('+x*.35+'px,'+(y*.35-26)+'px) scale(.95)',opacity:1,offset:.4},{transform:'translate('+x+'px,'+y+'px) scale(.22)',opacity:.1}],{duration:380,delay:min(i,6)*22,fill:'backwards',easing:'cubic-bezier(.45,0,.7,.6)'}).onfinish=()=>g.remove();
 }
 function take(i,quiet){
  const q=now?.list[i];if(!q)return false;
  const before=Loot.PLANS.filter(Loot.ready).length,over=Pack.add(q.id,q.n);
  if(over===q.n){
   const b=box.querySelector('[data-i="'+i+'"]');b?.classList.remove('no');void b?.offsetWidth;b?.classList.add('no');
   if(!quiet){sound.play('empty',0,.5);tell('Kein Platz im Rucksack');}return false;
  }
  fly(i);if(over)q.n=over;else now.list.splice(i,1);
  action=played;if(!quiet){sound.play('pickup');pad.rumble?.(.2,50);}
  store();
  const fresh=Loot.PLANS.filter(Loot.ready);if(fresh.length>before)tell(fresh[fresh.length-1].name+' herstellbar'+(isPhone()?'':' · '+(pad.active?'R3':'I')));
  if(!now.list.length)ends=.28;
  build();return true;
 }
 function all(){
  if(!now)return;let n=0;
  for(let i=now.list.length-1;i>=0;i--)if(take(i,true))n++;
  if(n){sound.play('pickup');pad.rumble?.(.3,80);}else{sound.play('empty',0,.5);}
  if(now?.list.length)tell('Der Rucksack ist voll');
 }
 function close(quiet){if(!now)return false;now=null;if(box)box.hidden=true;if(quiet!==true)sound.play('empty',0,.2);return true;}
 // The next thing in a direction, from edge to edge.
 function go(dx,dy){
  if(!now?.list.length)return;const box=q=>{const [w,h]=Pack.span(q.id,q.r),x=q.at%now.W,y=floor(q.at/now.W);return [x,y,x+w,y+h];},a=box(now.list[pick]);let best=-1,score=1e9;
  now.list.forEach((q,i)=>{
   const b=box(q),f=dx>0?b[0]-a[2]:dx<0?a[0]-b[2]:dy>0?b[1]-a[3]:a[1]-b[3];if(i===pick||f<0)return;
   const s=f+3*(dx?max(0,b[1]-a[3]+1,a[1]-b[3]+1):max(0,b[0]-a[2]+1,a[0]-b[2]+1))+.1*(dx?abs(b[1]-a[1]):abs(b[0]-a[0]));if(s<score){score=s;best=i;}
  });
  if(best>=0){aim(best);sound.play('empty',0,.12);}
 }
 function key(e){
  if(!now||mode!=='play')return false;
  const to={ArrowDown:[0,1],ArrowUp:[0,-1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.code];
  if(to)go(...to);else if(e.code==='KeyE'||e.code==='Enter')take(pick);else if(e.code==='KeyR')all();else if(e.code==='Escape')close();
  else{if(e.code==='KeyI')close(true);return false;}
  e.preventDefault();return true;
 }
 function poll(dt){
  if(!now)return false;
  const x=pad.down(15)||pad.move.x>.55?1:pad.down(14)||pad.move.x<-.55?-1:0,y=x?0:pad.down(13)||pad.move.y>.55?1:pad.down(12)||pad.move.y<-.55?-1:0,to=x+','+y;
  wait-=dt;if((x||y)&&(to!==way||wait<=0)){go(x,y);wait=to===way?.17:.36;}way=to;
  if(pad.hit(0))take(pick);else if(pad.hit(2))all();else if(pad.hit(1))close();
  return true;
 }
 function step(dt){
  if(!now)return;const n=now,o=n.o;
  if(ends>0&&(ends-=dt)<=0||driving||player.hop||player.air||player.swing||player.dash>0||player.hp<n.hp||player.shots!==n.shots||hypot(player.x-n.x,player.z-n.z)>.35||o.car&&(o.car.blown||hypot(o.car.vx,o.car.vz)>.4))close(ends<=0&&!n.list.length);
 }
 const P=new THREE.Vector3();
 function draw(){
  if(!now||!v.camera)return;aim(pick);
  P.set(...now.at).project(v.camera);const w=max(box.offsetWidth,box.querySelector('p').offsetWidth)/2+10,h=box.offsetHeight;
  box.style.left=clamp((P.x+1)*innerWidth/2,w,innerWidth-w).toFixed(1)+'px';box.style.top=clamp((1-P.y)*innerHeight/2,h+40,innerHeight-12).toFixed(1)+'px';
 }
 return X;
})();
