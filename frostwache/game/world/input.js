'use strict';
// Left and right sticks are independent. Menus consume edges once per frame,
// while motion and analogue triggers remain readable during fixed physics ticks.
const pad=new DualPad();
let gunHold=0,tossPull=false,padUI=false,padRow=0,padNext=0,repeatDirection=0,mapCursor=null;
function controlHints(){
 if(typeof Title!=='undefined')Title.hints();
 const foot=pad.active?[['L','Bewegen'],['R','Zielen'],['R2','Feuern'],['□','Nachladen'],['△','Springen'],['L3','Ducken'],['○','Rolle']]:
  [['WASD','Laufen'],['Linksklick','Feuern'],['G','Werfen'],['X','Waffenrad'],['R','Nachladen'],['Leertaste','Springen'],['C','Ducken'],['I','Inventar'],['M','Karte']];
 const ride=pad.active?[['R2','Gas'],['L2','Bremse'],['L','Lenken'],['✕','Aussteigen'],['↑','Karte']]:
  [['W/S','Gas & Bremse'],['A/D','Lenken'],['Leertaste','Handbremse'],['E','Aussteigen'],['M','Karte']];
 const row=typeof Glyph!=='undefined'?Glyph.row:([code,text])=>'<span><kbd>'+code+'</kbd>'+text+'</span>';
 if(typeof Glyph!=='undefined')Glyph.badges();
 $('keys').innerHTML=(driving?ride:foot).map(row).join('');
 const act=$('enter').querySelector('kbd');act.textContent=pad.active?'✕':'E';
 if(typeof Glyph!=='undefined'){act.className=pad.active?'glyph':'';if(pad.active)act.innerHTML=Glyph.draw('✕');}
 $('controller').hidden=!pad.active;
 if(typeof Controls!=='undefined')Controls.pad();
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
  if(county.smooth)player.through={x:player.x-x,z:player.z-z,t:0};
  Object.assign(player,{x,z,yaw:(leave?door.sign:-door.sign)>0?0:Math.PI,inv:.65,run:0,dash:0,vx:0,vz:0});
  cursor.active=false;clear(true);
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
 const zoom=pad.aim.y+(pad.l2||0)-(pad.r2||0);if(zoom)Atlas.zoom(Math.exp(-zoom*dt*1.6));
 mapCursor.x=clamp(mapCursor.x+dx*dt*420/Atlas.k,WORLD.fx,WORLD.fx+WORLD.size);
 mapCursor.z=clamp(mapCursor.z+dz*dt*420/Atlas.k,WORLD.fz,WORLD.fz+WORLD.size);
 if(pad.hit(0)){target={...mapCursor};save();}
 if(pad.hit(2)){target=null;save();}
 if(!dx&&!dz&&!pad.hit(0)&&!pad.hit(2)&&$('county').dataset.cursor==='on')return;
 atlas();
 {const say='L Bewegen · R Zoomen · ✕ Ziel setzen · □ Löschen · ○ Zurück';if(typeof Glyph!=='undefined')$('mapHint').innerHTML=Glyph.line(say);else $('mapHint').textContent=say;}
 // The sheet follows the cursor near its edges.
 const p={x:(mapCursor.x-Atlas.x)*Atlas.k,y:(mapCursor.z-Atlas.z)*Atlas.k},w=innerWidth*.36,h=innerHeight*.34;
 Atlas.pan((p.x-clamp(p.x,-w,w))/Atlas.k,(p.y-clamp(p.y,-h,h))/Atlas.k);
 $('county').dataset.cursor='on';Atlas.cursor=mapCursor;Atlas.draw();
}
function pollController(dt,now){
 if(typeof TouchLayout!=='undefined'&&TouchLayout.editing)return;
 const was=padUI;
 pad.poll();padUI=pad.active;
 if(padUI!==was){
  controlHints();
  if(padUI){cursor.active=cursor.held=false;pressed.clear();}
  else if(mode==='map'&&!(typeof Holo!=='undefined'&&Holo.open))atlas();
 }
 if(pad.justDisconnected&&was&&mode==='play'){dialog('pause');return;}
 if(!padUI||document.hidden)return;
 if(typeof Controls!=='undefined'&&Controls.open){Controls.poll();return;}
 if(typeof Story!=='undefined'&&Story.poll())return;
 if(mode==='play'||mode==='ready'){
  if(pad.hit(9)){dialog('pause');return;}
  if(typeof Leaper!=='undefined'&&Leaper.held){for(const b of [0,1,2,3,4,5,6,7])if(pad.hit(b))Leaper.mash();return;}
  if(typeof Trove!=='undefined'&&Trove.poll(dt))return;
  if(pad.hit(12)||pad.hit(17)||pad.hit(8)){dialog('map');return;}
  if(pad.hit(13))changeZoom();
  if(pad.hit(11)&&typeof Loot!=='undefined'){Loot.show();return;}
  if(pad.hit(5))toggleLight();
  if(pad.hit(0)){enter();return;}
  const moving=pad.move.x||pad.move.y||pad.aim.x||pad.aim.y;
  if(mode==='ready'&&(moving||pad.r2||pad.l2||pad.hit(2)||pad.hit(1)||pad.hit(4)))begin();
  if(!driving&&mode==='play'){
   if(pad.hit(1))dodge();
   if(pad.hit(10))crouch();
   if(pad.hit(3))Climb.press();
   if(pad.hit(2))reload();
   // L2: hold to aim a throw, let go to throw.
   if(typeof Toss!=='undefined'){const pull=(pad.l2||0)>.3;if(pull&&!tossPull)Toss.press();else if(!pull&&tossPull)Toss.lift();tossPull=pull;}
   // L1: a tap changes guns, held it opens the wheel for the right stick.
   if(typeof Wheel==='undefined'){if(pad.hit(4))swap();}
   else if(pad.down(4)){gunHold+=dt;if(gunHold>.2&&!Wheel.open&&gunHold<9){Wheel.show();gunHold=9;}if(Wheel.open)Wheel.point(pad.aim.x,pad.aim.y);}
   else if(gunHold){if(Wheel.open)Wheel.close(true);else if(gunHold<9)swap();gunHold=0;}
  }
  return;
 }
 if($('transfer')?.open){
  if(pad.hit(1)||pad.hit(9))$('saveBack').click();
  else if(pad.hit(0))document.activeElement?.click();
  else if(pad.hit(12)||pad.hit(13)){
   const list=[...$('transfer').querySelectorAll('button')].filter(q=>q.offsetWidth&&!q.disabled);
   list[(list.indexOf(document.activeElement)+(pad.hit(12)?-1:1)+list.length)%list.length]?.focus();
  }
  return;
 }
 const tune=typeof Settings!=='undefined'&&Settings.open,bag=typeof Loot!=='undefined'&&Loot.open;
 if(bag&&pad.hit(1)){Bag.back();return;}
 if(bag&&pad.hit(2)&&Bag.turn())return;
 if(bag&&(pad.hit(9)||pad.hit(11))){Loot.close();return;}
 if(tune&&(pad.hit(1)||pad.hit(9))){Settings.close();return;}
 if(!tune&&mode!=='menu'&&(pad.hit(1)||pad.hit(9))||mode==='map'&&(pad.hit(17)||pad.hit(8))){resume();return;}
 if(mode==='map'){controllerMap(dt);return;}
 const choices=[...$(tune?'settings':bag?'bag':mode==='menu'?'menu':'overlay').querySelectorAll('button')].filter(b=>b.offsetWidth&&!b.disabled);
 if(!choices.length)return;
 if(bag){
  const x=pad.down(15)||pad.move.x>.53?1:pad.down(14)||pad.move.x<-.53?-1:0,y=x?0:pad.down(13)||pad.move.y>.53?1:pad.down(12)||pad.move.y<-.53?-1:0,way=x*2+y;
  if(way&&(repeatDirection!==way||now>=padNext)){Bag.move(x,y);padNext=now+(repeatDirection===way?165:360);}
  repeatDirection=way;if(pad.hit(0)&&choices.includes(document.activeElement))document.activeElement.click();
  return;
 }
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
