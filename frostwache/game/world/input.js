'use strict';
// Left and right sticks are independent. Menus consume edges once per frame,
// while motion and analogue triggers remain readable during fixed physics ticks.
const pad=new DualPad();
let gunHold=0,padUI=false,padRow=0,padNext=0,repeatDirection=0,mapCursor=null;
function controlHints(){
 if(typeof Title!=='undefined')Title.hints();
 const foot=pad.active?[['L','Bewegen'],['R','Zielen'],['R2','Feuern'],['R1','Waffenrad'],['□','Nachladen'],['△','Springen'],['○','Ausweichen'],['L1','Licht'],['↑','Karte']]:
  [['WASD','Laufen'],['Maus','Feuern'],['X','Waffenrad'],['R','Nachladen'],['Leertaste','Springen'],['Q','Ausweichen'],['T','Licht'],['M','Karte']];
 const ride=pad.active?[['R2','Gas'],['L2','Bremse'],['L','Lenken'],['✕','Aussteigen'],['↑','Karte']]:
  [['W/S','Gas & Bremse'],['A/D','Lenken'],['Leertaste','Handbremse'],['E','Aussteigen'],['M','Karte']];
 const row=([code,text])=>'<span><kbd>'+code+'</kbd>'+text+'</span>';
 $('keys').innerHTML=(driving?ride:foot).map(row).join('');
 $('enter').querySelector('kbd').textContent=pad.active?'✕':'E';
 $('controller').hidden=!pad.active;
 const phone=!pad.active&&isPhone();
 $('guide').classList.toggle('prose',phone);
 $('guide').innerHTML=phone?
  'Links bewegen oder lenken, rechts zielen und feuern. Neben dem Feuerstick: springen und klettern, ausweichen, nachladen. Tippe auf die Waffe, um zu wechseln. Vor Türen, Fahrzeugen und Kletterstellen erscheint eine Taste zum Antippen. Die Lampe oben schaltet das Licht.':
  (pad.active?[['L','Schleichen bis Sprinten'],['R','Zielen'],['R2','Feuern'],['R1','Waffe wechseln · halten: Rad'],['□','Nachladen'],['△','Springen · Klettern'],['○','Ausweichen'],['✕','Tür oder Fahrzeug'],['L1','Taschenlampe'],['L2','Blick halten'],['↑','Karte'],['↓','Zoom'],['Options','Pause'],['R2 · L2','Gas · Bremse']]:
   [['WASD','Laufen'],['Umschalt','Sprinten'],['Maus','Zielen und feuern'],['X · 1/2','Waffenrad · Direktwahl'],['R','Nachladen'],['F','Zielhilfe'],['Leertaste','Springen · Klettern'],['Q','Ausweichen'],['E','Tür oder Fahrzeug'],['T','Taschenlampe'],['M','Karte'],['V','Zoom'],['N','Uhrzeit'],['B','Wetter']]).map(row).join('');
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
 if(door)return indoors()?'Haus verlassen':'Haus betreten';
 return dist(player,car)<=5.35?'Einsteigen':'';
}
function transitionDoor(door){
 const leave=!!indoors();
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
 if(typeof Holo!=='undefined'&&Holo.open){Holo.pad(dt);return;}
 if(!mapCursor)mapCursor={x:focus().x,z:focus().z};
 const dx=pad.move.x+Number(pad.down(15))-Number(pad.down(14));
 const dz=pad.move.y+Number(pad.down(13))-Number(pad.down(12));
 mapCursor.x=clamp(mapCursor.x+dx*dt*760,WORLD.fx,WORLD.fx+WORLD.size);
 mapCursor.z=clamp(mapCursor.z+dz*dt*760,WORLD.fz,WORLD.fz+WORLD.size);
 if(pad.hit(0)){target={...mapCursor};save();}
 if(pad.hit(2)){target=null;save();}
 if(!dx&&!dz&&!pad.hit(0)&&!pad.hit(2)&&$('county').dataset.cursor==='on')return;
 atlas();
 $('mapHint').textContent='Linker Stick · Bewegen    ✕ · Ziel setzen    □ · Löschen    ○ · Zurück';
 const canvas=$('county'),ctx=canvas.getContext('2d');
 canvas.dataset.cursor='on';ctx.save();
 ctx.translate((mapCursor.x-WORLD.fx)/WORLD.size*canvas.width,(mapCursor.z-WORLD.fz)/WORLD.size*canvas.height);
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
  else if(mode==='map'&&!(typeof Holo!=='undefined'&&Holo.open))atlas();
 }
 if(pad.justDisconnected&&was&&mode==='play'){dialog('pause');return;}
 if(!padUI||document.hidden)return;
 if(mode==='play'||mode==='ready'){
  if(pad.hit(9)){dialog('pause');return;}
  if(pad.hit(12)||pad.hit(17)||pad.hit(8)){dialog('map');return;}
  if(pad.hit(13)||pad.hit(11))changeZoom();
  if(pad.hit(4))toggleLight();
  if(pad.hit(0)){enter();return;}
  const moving=pad.move.x||pad.move.y||pad.aim.x||pad.aim.y;
  if(mode==='ready'&&(moving||pad.r2||pad.l2||pad.hit(2)||pad.hit(1)||pad.hit(5)))begin();
  if(!driving&&mode==='play'){
   if(pad.hit(1))dodge();
   if(pad.hit(3))Climb.press();
   if(pad.hit(2))reload();
   // R1: a tap changes guns, held it opens the wheel for the right stick.
   if(typeof Wheel==='undefined'){if(pad.hit(5))swap();}
   else if(pad.down(5)){gunHold+=dt;if(gunHold>.2&&!Wheel.open&&gunHold<9){Wheel.show();gunHold=9;}if(Wheel.open)Wheel.point(pad.aim.x,pad.aim.y);}
   else if(gunHold){if(Wheel.open)Wheel.close(true);else if(gunHold<9)swap();gunHold=0;}
  }
  return;
 }
 const tune=typeof Settings!=='undefined'&&Settings.open;
 if(tune&&(pad.hit(1)||pad.hit(9))){Settings.close();return;}
 if(!tune&&mode!=='menu'&&(pad.hit(1)||pad.hit(9))||mode==='map'&&(pad.hit(17)||pad.hit(8))){resume();return;}
 if(mode==='map'){controllerMap(dt);return;}
 const choices=[...$(tune?'settings':mode==='menu'?'menu':'overlay').querySelectorAll('button')].filter(b=>b.offsetWidth&&!b.disabled);
 if(!choices.length)return;
 const dir=pad.down(13)||pad.move.y>.53?1:pad.down(12)||pad.move.y<-.53?-1:0;
 if(dir&&(repeatDirection!==dir||now>=padNext)){
  padRow+=dir;padNext=now+(repeatDirection===dir?165:360);
 }
 repeatDirection=dir;padRow=(padRow+choices.length)%choices.length;
 const focus=choices[padRow];
 if(document.activeElement!==focus){focus.focus({preventScroll:true});focus.scrollIntoView({block:'nearest'});}
 if(tune&&(pad.hit(14)||pad.hit(15)))Settings.step(focus,pad.hit(15)?1:-1);
 if(pad.hit(0))focus.click();
}
