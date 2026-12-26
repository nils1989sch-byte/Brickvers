'use strict';
// Left and right sticks are independent. Menus consume edges once per frame,
// while motion and analogue triggers remain readable during fixed physics ticks.
const pad=new DualPad();
let padUI=false,padRow=0,padNext=0,repeatDirection=0,mapCursor=null;
function controlHints(){
 const foot=pad.active?[['L','Bewegen'],['R','Zielen'],['R2','Feuern'],['L1','Licht'],['△','Rucksack'],['↑','Karte']]:
  [['WASD','Laufen'],['F','Feuern'],['T','Licht'],['B','Rucksack'],['M','Karte']];
 const ride=pad.active?[['R2','Gas'],['L2','Bremse'],['L','Lenken'],['✕','Aussteigen'],['↑','Karte']]:
  [['W/S','Gas & Bremse'],['A/D','Lenken'],['V','Zoom'],['M','Karte']];
 $('keys').innerHTML=(driving?ride:foot).map(([code,text])=>'<span><kbd>'+code+'</kbd>'+text+'</span>').join('');
 $('enter').querySelector('kbd').textContent=pad.active?'✕':'E';
 $('controller').hidden=!pad.active;
 $('guide').innerHTML=pad.active?
  'Linker Stick · Schleichen bis Sprinten<br>Rechter Stick · Zielen &nbsp; R2 · Feuern<br>L2 · Blick halten &nbsp; L1 · Taschenlampe<br>✕ · Tür oder Fahrzeug &nbsp; ○ · Ausweichen<br>□ · Nachladen &nbsp; △ · Rucksack<br>↑ · Karte &nbsp; ↓ · Zoom &nbsp; Options · Pause<br>Im Fahrzeug &nbsp; R2 · Gas &nbsp; L2 · Bremsen / Zurück':
  isPhone()?'Links bewegen oder lenken. Rechts zielen und feuern. Vor der Haustür und am Fahrzeug die Aktion antippen. Die Lampe oben schaltet das Licht um.':
  'WASD · Laufen &nbsp; Umschalt · Sprinten<br>Maus · Zielen und feuern &nbsp; F · Zielhilfe<br>E · Haustür oder Fahrzeug &nbsp; T · Taschenlampe<br>R · Nachladen &nbsp; Leertaste · Ausweichen / Bremsen<br>B · Rucksack &nbsp; M · Karte &nbsp; V · Zoom &nbsp; N · Uhrzeit<br>DualSense · Eine Taste drücken und loslassen';
}
function toggleLight(){
 if(driving||!['play','ready'].includes(mode))return;
 player.light=!player.light;
 $('light').setAttribute('aria-pressed',String(player.light));
 sound.play('empty',0,.34);pad.rumble(.1,36);save();
}
function caseLabel(){
 if(driving)return 'Aussteigen';
 const door=county.doorAt(player.x,player.z);
 if(door)return county.roomAt(player.x,player.z)?'Haus verlassen':'Haus betreten';
 return dist(player,car)<=5.35?'Einsteigen':'';
}
function transitionDoor(door){
 const leave=!!county.roomAt(player.x,player.z);
 const options=leave?[6.19,6.53,5.65]:[3.29,3.04,2.77];
 for(const d of options)for(const a of [0,.38,-.38]){
  const x=door.x+a,z=door.z+door.sign*d;
  if(!county.valid(x,z,.34)||nearCar(x,z))continue;
  Object.assign(player,{x,z,yaw:(leave?door.sign:-door.sign)>0?0:Math.PI,inv:.65,run:0,dash:0,vx:0,vz:0});
  cursor.active=false;clear();
  county.reveal(x,z,false);
  sound.play('door',0,.75);pad.rumble(.2,72);save();return;
 }
 say('Eingang versperrt');
}
function controllerMap(dt){
 if(!mapCursor)mapCursor={x:focus().x,z:focus().z};
 const dx=pad.move.x+Number(pad.down(15))-Number(pad.down(14));
 const dz=pad.move.y+Number(pad.down(13))-Number(pad.down(12));
 mapCursor.x=clamp(mapCursor.x+dx*dt*455,-610,610);
 mapCursor.z=clamp(mapCursor.z+dz*dt*455,-610,610);
 if(pad.hit(0)){target={...mapCursor};save();}
 if(pad.hit(2)){target=null;save();}
 if(!dx&&!dz&&!pad.hit(0)&&!pad.hit(2)&&$('county').dataset.cursor==='on')return;
 atlas();
 $('mapHint').textContent='Linker Stick · Bewegen    ✕ · Ziel setzen    □ · Löschen    ○ · Zurück';
 const canvas=$('county'),ctx=canvas.getContext('2d');
 canvas.dataset.cursor='on';ctx.save();
 ctx.translate((mapCursor.x/1240+.5)*canvas.width,(mapCursor.z/1240+.5)*canvas.height);
 ctx.beginPath();ctx.arc(0,0,14,0,TAU);
 ctx.moveTo(-26,0);ctx.lineTo(26,0);ctx.moveTo(0,-26);ctx.lineTo(0,26);
 ctx.lineWidth=7;ctx.strokeStyle='#071321';ctx.stroke();ctx.lineWidth=3.5;ctx.strokeStyle='white';ctx.stroke();ctx.restore();
}
function pollController(dt,now){
 const was=padUI;
 pad.poll();padUI=pad.active;
 if(padUI!==was){
  controlHints();
  if(padUI){cursor.active=cursor.held=false;pressed.clear();}
  else if(mode==='map')atlas();
 }
 if(pad.justDisconnected&&was&&mode==='play'){dialog('pause');return;}
 if(!padUI||document.hidden)return;
 if(mode==='play'||mode==='ready'){
  if(pad.hit(9)){dialog('pause');return;}
  if(pad.hit(12)||pad.hit(17)||pad.hit(8)){dialog('map');return;}
  if(pad.hit(3)){dialog('bag');return;}
  if(pad.hit(13)||pad.hit(11))changeZoom();
  if(pad.hit(4))toggleLight();
  if(pad.hit(0)){enter();return;}
  const moving=pad.move.x||pad.move.y||pad.aim.x||pad.aim.y;
  if(mode==='ready'&&(moving||pad.r2||pad.l2||pad.hit(2)||pad.hit(1)))begin();
  if(!driving&&mode==='play'){
   if(pad.hit(2))reload();
   if(pad.hit(1))dodge();
  }
  return;
 }
 if(pad.hit(1)||pad.hit(9)||mode==='bag'&&pad.hit(3)||mode==='map'&&(pad.hit(17)||pad.hit(8))){resume();return;}
 if(mode==='map'){controllerMap(dt);return;}
 const choices=[...$('overlay').querySelectorAll('button')].filter(b=>b.offsetWidth&&!b.disabled);
 if(!choices.length)return;
 const dir=pad.down(13)||pad.move.y>.53?1:pad.down(12)||pad.move.y<-.53?-1:0;
 if(dir&&(repeatDirection!==dir||now>=padNext)){
  padRow+=dir;padNext=now+(repeatDirection===dir?165:360);
 }
 repeatDirection=dir;padRow=(padRow+choices.length)%choices.length;
 const focus=choices[padRow];
 if(document.activeElement!==focus){focus.focus({preventScroll:true});focus.scrollIntoView({block:'nearest'});}
 if(pad.hit(0))focus.click();
}
