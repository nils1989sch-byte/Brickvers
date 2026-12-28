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
 document.addEventListener?.('pointerover',e=>{if(e.pointerType==='mouse')e.target.closest?.('.fw-list>button')?.focus({preventScroll:true});});
 function hints(){
  const row=pad.active?[['↕','Auswählen'],['✕','Bestätigen'],['○','Zurück']]:[['↑ ↓','Auswählen'],['Enter','Bestätigen'],['Esc','Zurück']];
  for(const p of document.querySelectorAll?.('.fw-hints')||[])p.innerHTML=row.slice(0,p.closest('#menu')?2:3).map(([k,t])=>'<span><kbd>'+k+'</kbd>'+t+'</span>').join('');
 }
 return {show,hide,key,hints};
})();
