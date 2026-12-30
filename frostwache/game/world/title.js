'use strict';
// Start screen: the name on black, light snow, and the lists of the start and
// pause menu (arrow keys, mouse, controller, touch). Loading: a turning ring.
// Title.show(saved)  Title.hide()  Title.key(event) → true when used
const Title=(()=>{
 // Flakes in three depths, drifting; drawn only while the menu is open.
 let flakes=null,last=0,run=0;
 function snow(now){
  const c=$('flakes'),g=c?.getContext?.('2d');if(!g||$('menu').hidden){run=0;return;}
  run=requestAnimationFrame(snow);
  const k=Math.min(devicePixelRatio||1,2),w=innerWidth,h=innerHeight,dt=Math.min(.05,(now-last)/1000||0);last=now;
  if(c.width!==Math.round(w*k)||c.height!==Math.round(h*k)){c.width=Math.round(w*k);c.height=Math.round(h*k);}
  flakes??=Array.from({length:110},(_,i)=>({x:Math.random(),y:Math.random(),z:i%3,s:Math.random(),a:Math.random()*6.28}));
  g.setTransform(k,0,0,k,0,0);g.clearRect(0,0,w,h);g.fillStyle='#fff';
  const still=globalThis.matchMedia?.('(prefers-reduced-motion:reduce)').matches;
  for(const f of flakes){
   if(!still){f.y+=dt*(14+17*f.z+12*f.s)/h;f.x+=dt*(5+4*f.z+9*Math.sin(now/1900+f.a))/w;}
   if(f.y>1.02){f.y=-.02;f.x=Math.random();}if(f.x>1.02)f.x-=1.04;else if(f.x<-.02)f.x+=1.04;
   g.globalAlpha=(.16+.17*f.z)*(.6+.4*f.s);g.beginPath();g.arc(f.x*w,f.y*h,.7+.55*f.z+.5*f.s,0,6.29);g.fill();
  }
 }
 function show(saved){
  const tale=typeof Story!=='undefined'&&Story.saved(),going=tale&&!tale.done;
  if($('playTale')){$('playTale').textContent=going?'Story fortsetzen':'Story';$('taleNew').parentNode.hidden=!going;}
  $('menu').hidden=false;$('playStory').textContent='Freies Spiel';$('playNew').hidden=!saved;
  if(!run)run=requestAnimationFrame(snow);($('playTale')||$('playStory')).focus({preventScroll:true});
 }
 function hide(){$('menu').hidden=true;}
 const list=()=>mode==='menu'?$('menu'):['pause','dead'].includes(mode)&&!$('overlay').hidden?$('overlay'):null;
 function key(e){
  const box=list(),dir={ArrowDown:1,KeyS:1,ArrowUp:-1,KeyW:-1}[e.code];
  if(!box||!dir)return false;
  const all=[...box.querySelectorAll('.fw-list>button,.fw-list>.fw-tale>button')].filter(b=>b.offsetWidth),i=all.indexOf(document.activeElement);
  e.preventDefault();all[(i+dir+all.length)%all.length]?.focus({preventScroll:true});return true;
 }
 // The pointer moves the same highlight as keys and controller.
 const MENUS='#menu button,#overlay button,#settings button,#holo button',at=e=>e.target.closest?.(MENUS);
 // A list that opens or scrolls under a resting mouse keeps its own highlight.
 let spot='';
 document.addEventListener?.('pointerover',e=>{const p=e.screenX+' '+e.screenY;if(e.pointerType==='mouse'&&p!==spot)at(e)?.focus({preventScroll:true});});
 for(const type of ['pointermove','pointerdown'])document.addEventListener?.(type,e=>{spot=e.screenX+' '+e.screenY;},{capture:true,passive:true});
 // Browsers allow sound only after the first press; from then on every move
 // of the highlight ticks, by mouse, keys or controller.
 let quiet=0;
 for(const type of ['pointerdown','keydown'])document.addEventListener?.(type,()=>{if(['menu','pause','map','dead'].includes(mode))sound.unlock();},true);
 document.addEventListener?.('focusin',e=>{if(at(e)&&performance.now()>quiet)sound.ui?.('hover');});
 document.addEventListener?.('click',e=>{if(at(e)){quiet=performance.now()+150;sound.ui?.(['settingsBack','resume'].includes(at(e).id)?'back':'click');}},true);
 // Loading: the ring turns by CSS, so it keeps moving while a step blocks.
 function load(){
  $('loader').hidden=false;
  return new Promise(done=>setTimeout(done,40)); // let the browser paint it
 }
 function hints(){
  const row=pad.active?[['↕','Auswählen'],['✕','Bestätigen'],['○','Zurück']]:[['↑ ↓','Auswählen'],['Enter','Bestätigen'],['Esc','Zurück']];
  for(const p of document.querySelectorAll?.('.fw-hints')||[])p.innerHTML=row.slice(0,p.closest('#menu')?2:3).map(Glyph.row).join('');
 }
 return {show,hide,key,hints,load};
})();
