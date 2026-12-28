'use strict';
// Title screen: looping film, the name as slowly appearing strokes, and the
// lists of the start and pause menu (arrow keys, mouse, controller, touch).
// Title.show(saved)  Title.hide()  Title.key(event) → true when used
const Title=(()=>{
 // Letters 56 x 100, one stroke per entry; they fade in one by one.
 const L={
  S:['M53 24C50 10 41 3.5 28 3.5C13 3.5 4 12 4 25C4 38 14 44 28 49','M28 49C43 54 53 60 53 75C53 89 43 96.5 28 96.5C13 96.5 4 89 2 75'],
  T:['M0 3.5H56','M28 3.5V100'],I:['M28 0V100'],L:['M6 0V100','M6 96.5H52'],H:['M4 0V100','M52 0V100','M4 49H52'],
  E:['M6 0V100','M6 3.5H52','M6 49H46','M6 96.5H52'],R:['M6 0V100','M6 3.5H30C46 3.5 52 13 52 26C52 39 46 49 30 49H6','M30 49L53 100']};
 let built=false,film=null,url='';
 function build(){
  if(built)return;built=true;
  const order=[5,14,1,18,9,3,21,12,7,16,0,20,10,4,23,13,8,17,2,22,11,6,19,15];let n=0;
  $('logo').innerHTML=['STILL','HERE'].map(w=>'<svg viewBox="0 0 '+(w.length*125-69)+' 100" aria-hidden="true">'+[...w].map((c,i)=>L[c].map(d=>'<path transform="translate('+i*125+')" d="'+d+'" style="--at:'+(.4+order[n++%24]*.14).toFixed(2)+'s"/>').join('')).join('')+'</svg>').join('');
  film=$('film');const src=film?.dataset.src;
  if(!src)return;
  // The single file carries the film as text; Safari only plays it as a blob.
  if(src.startsWith('data:')){const b=atob(src.slice(src.indexOf(',')+1)),a=new Uint8Array(b.length);for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);url=URL.createObjectURL(new Blob([a],{type:'video/mp4'}));film.src=url;film.dataset.src='';}
  else film.src=src;
  film.onplaying=()=>film.classList.add('on'); // until then, or without a decoder: the still
 }
 function show(saved){
  build();$('menu').hidden=false;$('playStory').textContent=saved?'Weiterspielen':'Spielen';$('playNew').hidden=!saved;
  film?.play?.()?.catch?.(()=>{});$('playStory').focus({preventScroll:true});
 }
 function hide(){$('menu').hidden=true;film?.pause?.();}
 const list=()=>mode==='menu'?$('menu'):['pause','dead'].includes(mode)&&!$('overlay').hidden?$('overlay'):null;
 function key(e){
  const box=list(),dir={ArrowDown:1,KeyS:1,ArrowUp:-1,KeyW:-1}[e.code];
  if(!box||!dir)return false;
  const all=[...box.querySelectorAll('.fw-list>button')].filter(b=>b.offsetWidth),i=all.indexOf(document.activeElement);
  e.preventDefault();all[(i+dir+all.length)%all.length]?.focus({preventScroll:true});return true;
 }
 // The pointer moves the same highlight as keys and controller.
 const MENUS='#menu button,#overlay button,#settings button,#holo button',at=e=>e.target.closest?.(MENUS);
 document.addEventListener?.('pointerover',e=>{if(e.pointerType==='mouse')at(e)?.focus({preventScroll:true});});
 // Browsers allow sound only after the first press; from then on every move
 // of the highlight ticks, by mouse, keys or controller.
 let quiet=0;
 for(const type of ['pointerdown','keydown'])document.addEventListener?.(type,()=>{if(['menu','pause','map','dead'].includes(mode))sound.unlock();},true);
 document.addEventListener?.('focusin',e=>{if(at(e)&&performance.now()>quiet)sound.ui?.('hover');});
 document.addEventListener?.('click',e=>{if(at(e)){quiet=performance.now()+150;sound.ui?.(['settingsBack','resume'].includes(at(e).id)?'back':'click');}},true);
 // Loading screen. The bar glides by CSS, so it keeps moving while a step blocks.
 const TIPS=['Schwere Wagen räumen die Straße: Der Schneepflug schiebt Schnee und Infizierte beiseite.','Flache Dächer sind sicher. Mit der Leertaste kletterst du über Zäune und an Kanten hoch.','Goldene Kisten heilen dich sofort.','Mit gedrückter Umschalttaste rennst du den meisten Infizierten davon.','Rote Fässer explodieren. Am besten, wenn viele danebenstehen.','Halte X für das Waffenrad. Die Zeit läuft dabei langsamer.','M wirft die Karte als Hologramm in den Schnee.','Halte G zum Zielen, lass los zum Werfen. Feuer frisst sich durch den Schnee und springt auf Bäume und Autos über.','Grüne Kisten: Granaten und Molotows.','Geparkte Autos kannst du mit deinem Wagen beiseiteschieben.','Auf dem Eis rutscht jeder Wagen. Früh bremsen.'];
 function load(percent,text,first){
  const box=$('loader'),bar=box?.querySelector?.('.fw-bar i');if(!bar)return Promise.resolve();
  if(first){bar.style.transition='none';bar.style.transform='scaleX(0)';void bar.offsetWidth;bar.style.transition='';$('loadTip').textContent=TIPS[Math.floor(Math.random()*TIPS.length)];}
  bar.style.transform='scaleX('+percent/100+')';$('loadPercent').textContent=Math.round(percent);$('loadStep').textContent=text;box.hidden=false;
  return new Promise(done=>setTimeout(done,40)); // let the browser paint it
 }
 function hints(){
  const row=pad.active?[['↕','Auswählen'],['✕','Bestätigen'],['○','Zurück']]:[['↑ ↓','Auswählen'],['Enter','Bestätigen'],['Esc','Zurück']];
  for(const p of document.querySelectorAll?.('.fw-hints')||[])p.innerHTML=row.slice(0,p.closest('#menu')?2:3).map(([k,t])=>'<span><kbd>'+k+'</kbd>'+t+'</span>').join('');
 }
 return {show,hide,key,hints,load};
})();
