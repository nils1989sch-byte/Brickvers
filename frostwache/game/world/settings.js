'use strict';
// Settings: opened from the start screen and the pause menu, kept in the
// browser. Every row is one button that steps through its choices, so mouse,
// touch, keyboard and controller all work the same way.
// Settings.init()        read, build the rows, apply everything
// Settings.show()/close()   Settings.step(button,±1)   Settings.values
// Settings.key(event)    true: the open panel has used the key press
// Settings.count(now)    one frame drawn (frame rate display)
const Settings=(()=>{
 const STORE='frostwache.settings',ON=[['Aus',0],['An',1]];
 // id, label, choices [text, value], default value, effect
 const ROWS=[
  ['volume','Lautstärke',[0,25,50,75,100].map(n=>[n?n+' %':'Aus',n/100]),1,k=>sound.setLevel?.(k)],
  ['quality','Grafik',[['Automatisch',0],['Hoch',1],['Mittel',.8],['Niedrig',.62]],0,k=>fixSharpness(k)],
  ['shadows','Schatten',[['Aus',0],['Einfach',1],['Hoch',2]],2,shadows],
  ['crowd','Zombies',[['Wenige',.6],['Normal',1],['Viele',1.4]],1,k=>{v.crowd=k;}],
  ['voices','Zombie-Laute',[['Aus',0],['Leise',.5],['Normal',1],['Laut',1.6]],1,k=>{Voices.level=k;}],
  ['gore','Blut',[['Aus',0],['Wenig',.5],['Normal',1],['Viel',2],['Extrem',3.5]],2,k=>{Gore.level=k;}],
  ['limbs','Körperteile',ON,1,k=>{Limbs.on=!!k;}],
  ['cross','Visier',[['Aus',0],['Kreuz',1],['Kreis mit Punkt',2],['Punkt',3]],0,k=>{document.body.dataset.cross=k;}],
  ['laser','Laser',ON,1,k=>{Aim.laser=!!k;}],
  ['hue','Laserfarbe',[['Rot',0xff1408],['Grün',0x18ff30],['Blau',0x2a7bff]],0xff1408,k=>Aim.tint(k)],
  ['map','Karte mit M',[['Flach',0],['Hologramm',1]],1,k=>{Holo.on=!!k;}],
  ['ring','Richtungskreis',[['Aus',0],['25 %',.25],['50 %',.5],['75 %',.75],['100 %',1]],1,k=>{Aim.ring=k>0;Aim.power=k;}],
  ['shake','Kamerawackeln',ON,1,k=>{v.still=!k;}],
  ['rumble','Vibration',ON,1,k=>{pad.quiet=!k;}],
  ['size','Anzeigen',[['Klein',.85],['Normal',1],['Groß',1.25]],1,k=>document.documentElement.style.setProperty('--hud',k)],
  ['keys','Tastenhilfe',[['Automatisch',0],['Aus',1],['Immer',2]],0,k=>{document.body.dataset.keys=k;}],
  ['fps','Bildrate',ON,0,k=>{$('fps').hidden=!k;}]
 ];
 const values={};let open=false,last=null,frames=0,since=0;
 function shadows(k){
  const sun=v.sun,s=sun.shadow,full=v.low?1024:2048,size=k>1?full:full/2;
  sun.castShadow=k>0;
  if(s.mapSize.x!==size){s.mapSize.setScalar(size);s.map?.dispose();s.map=null;}
 }
 const row=id=>ROWS.find(r=>r[0]===id);
 const index=r=>Math.max(0,r[2].findIndex(c=>c[1]===values[r[0]]));
 function label(b){
  const r=row(b.dataset.set),i=index(r);
  b.querySelector('b').textContent=r[2][i][0];
  [...b.querySelectorAll('i')].forEach((e,k)=>e.classList.toggle('on',k===i));
 }
 function set(id,value){
  const r=row(id);if(!r)return;
  values[id]=r[2].some(c=>c[1]===value)?value:r[3];
  try{r[4](values[id]);}catch(e){console.warn('Einstellung '+id,e);}
 }
 function store(){try{localStorage.setItem(STORE,JSON.stringify(values));}catch{}}
 function step(b,dir=1){
  const r=row(b?.dataset?.set);if(!r)return;
  const n=r[2].length;set(r[0],r[2][(index(r)+dir+n)%n][1]);label(b);store();sound.ui?.('click');
 }
 function init(){
  let saved={};try{saved=JSON.parse(localStorage.getItem(STORE))||{};}catch{}
  if(saved.blood===0)saved.gore??=0; // the older on/off switch
  if(saved.aim!=null&&saved.cross==null){saved.cross=saved.aim===1?0:1;saved.laser=saved.aim?1:0;} // one row until version 21
  const box=$('rows');box.innerHTML='';
  for(const r of ROWS){
   const b=document.createElement('button');b.type='button';b.dataset.set=r[0];
   b.innerHTML='<span>'+r[1]+'</span><b></b><em>'+r[2].map(()=>'<i></i>').join('')+'</em>';
   b.onclick=()=>step(b);box.append(b);set(r[0],saved[r[0]]);label(b);
  }
  $('settingsBack').onclick=close;
  $('settingsReset').onclick=()=>{for(const r of ROWS)set(r[0],r[3]);for(const b of box.children)label(b);store();};
  for(const id of ['menuSettings','pauseSettings'])$(id).onclick=show;
 }
 const buttons=()=>[...$('settings').querySelectorAll('button')];
 function show(){
  if(open)return;
  open=true;last=document.activeElement;padRow=0;$('settings').hidden=false;document.body.classList.add('in-settings');$('rows').scrollTop=0;buttons()[0].focus({preventScroll:true});
 }
 function close(){if(!open)return;open=false;padRow=0;$('settings').hidden=true;document.body.classList.remove('in-settings');sound.ui?.('back');last?.focus?.({preventScroll:true});}
 function key(e){
  if(!open)return false;
  const all=buttons(),i=all.indexOf(document.activeElement),go={ArrowDown:1,ArrowUp:-1}[e.code],turn={ArrowRight:1,ArrowLeft:-1}[e.code];
  if(e.code==='Escape'||e.code==='KeyP')close();
  else if(go){e.preventDefault();const b=all[(i+go+all.length)%all.length];b.focus({preventScroll:true});b.scrollIntoView({block:'nearest'});}
  else if(turn){e.preventDefault();step(all[i],turn);}
  return true;
 }
 function count(now){
  if(!values.fps)return;
  frames++;if(now-since<500)return;
  $('fps').textContent=Math.round(frames*1000/(now-since))+' FPS';frames=0;since=now;
 }
 return {init,show,close,step,key,count,set,values,get open(){return open;}};
})();
