'use strict';
// The controls page: a PS5 or Xbox controller in white outlines with a line from
// every button to its symbol and what it does, on foot and at the wheel. Beside it the keyboard and,
// on phones, the touch buttons. Opened from the settings and the pause menu.
// Controls.show(picture)  picture: show a controller even if none is plugged in
// Controls.close()  Controls.key(event)  Controls.poll() per frame with a pad
// Controls.pad()    a pad was plugged in or put aside
// On upright phones the lines give way to a list under the picture.
const Controls=(()=>{
 const STORE='frostwache.controls';
 // Glyph name, text, small second line. Left out: the button does nothing there.
 const FOOT={L2:['Werfen','Halten: zielen'],L1:['Waffe wechseln','Halten: Waffenrad'],'↑':['Karte'],'↓':['Zoom'],L:['Laufen'],L3:['Ducken'],Touch:['Karte'],Options:['Pause'],
  R2:['Feuern'],R1:['Taschenlampe'],'△':['Springen, klettern'],'○':['Ausweichen'],'✕':['Tür, Auto, Durchsuchen'],'□':['Nachladen'],R:['Zielen'],R3:['Inventar']};
 const RIDE={L2:['Bremse, rückwärts'],'↑':['Karte'],'↓':['Zoom'],L:['Lenken'],Touch:['Karte'],Options:['Pause'],R2:['Gas'],'○':['Handbremse'],'✕':['Aussteigen'],R3:['Inventar']};
 const KEYS=[['WASD','Laufen, lenken'],['Umschalt','Sprinten'],['Linksklick','Feuern, zuschlagen'],['G','Werfen, halten: zielen'],['3 / 4','Granate, Molotow'],['1 / 2 / 5','Gewehr, Flinte, Axt'],['X','Waffenrad'],['R','Nachladen'],['F','Zielhilfe'],
  ['Leertaste','Springen, Handbremse'],['C','Ducken und schleichen'],['Q','Ausweichen'],['E','Tür, Auto, Durchsuchen'],['I','Inventar'],['T','Taschenlampe'],['M','Karte'],['Mausrad','Zoom'],['N','Uhrzeit'],['B','Wetter']];
 const TOUCH='Links bewegen oder lenken, rechts zielen und feuern. Neben dem Feuerstick: springen, ducken, ausweichen, nachladen, werfen. Tippe auf die Waffe, um zu wechseln. Vor Türen, Fahrzeugen, Zäunen und Leitern erscheint eine Taste zum Antippen. Die Lampe oben schaltet das Licht. Unter Einstellungen kannst du die Tasten verschieben.';
 const BUTTON={0:'✕',1:'○',2:'□',3:'△',4:'L1',5:'R1',6:'L2',7:'R2',8:'Touch',9:'Options',10:'L3',11:'R3',12:'↑',13:'↓',14:'←',15:'→',17:'Touch'};
 // Where things sit in the picture (1000 x 430). call: the line from a button to
 // its row; every row ends at x 282 or 718, all slants are 45 degrees.
 const TOP={L2:[[374,88],[366,80],[282,80]],L1:[[348,122],[340,130],[282,130]],R2:[[626,88],[638,76],[718,76]],R1:[[652,122],[718,122]]};
 const PS={pad:[382,190],L:[440,242],R:[560,242],face:[620,190],gap:26,
  call:{...TOP,Touch:[[462,130],[462,60],[432,30],[282,30]],'↑':[[374,172],[366,180],[282,180]],'↓':[[374,212],[356,230],[282,230]],L:[[422,260],[402,280],[282,280]],L3:[[440,270],[380,330],[282,330]],
   Options:[[585,124],[585,50],[605,30],[718,30]],'△':[[635,164],[639,168],[718,168]],'○':[[661,190],[685,214],[718,214]],'✕':[[631,227],[664,260],[718,260]],'□':[[594,205],[594,236],[664,306],[718,306]],R:[[580,262],[670,352],[718,352]],R3:[[560,270],[688,398],[718,398]]}};
 const XB={pad:[449,247],L:[398,181],R:[553,242],face:[602,183],gap:28,
  call:{...TOP,Touch:[[470,171],[470,70],[430,30],[282,30]],L:[[367,180],[282,180]],L3:[[376,204],[350,230],[282,230]],'↑':[[447,231],[398,280],[282,280]],'↓':[[447,267],[384,330],[282,330]],
   Options:[[530,171],[530,70],[570,30],[718,30]],'△':[[617,155],[630,168],[718,168]],'○':[[645,183],[676,214],[718,214]],'✕':[[613,222],[651,260],[718,260]],'□':[[574,198],[574,206],[674,306],[718,306]],R:[[575,264],[663,352],[718,352]],R3:[[553,273],[678,398],[718,398]]}};
 let open=false,last=null,kind='ps',ride=false,lit='';
 const part=(k,body)=>'<g class="part" data-k="'+k+'">'+body+'</g>',path=(d,c='')=>'<path'+(c&&' class="'+c+'"')+' d="'+d+'"/>',ring=(x,y,r,c='')=>'<circle'+(c&&' class="'+c+'"')+' cx="'+x+'" cy="'+y+'" r="'+r+'"/>';
 const flip=b=>'<g transform="matrix(-1 0 0 1 1000 0)">'+b+'</g>',both=b=>b+flip(b);
 // Everything is line work: shells as one half and mirrored, no fills.
 function body(X){
  const trig=X?'M352 112 C354 94 364 86 382 86 C398 86 408 94 412 107':'M356 109 C357 92 366 85 383 85 C399 85 407 91 409 105',
   bump=X?'M343 142 C346 122 360 110 384 108 C402 106 420 108 432 114':'M339 134 C344 116 360 108 384 106 C400 105 412 107 421 112';
  let s=part('L2',path(trig))+part('R2',flip(path(trig)))+part('L1',path(bump))+part('R1',flip(path(bump)));
  if(X){
   s+=both(path('M500 115 H436 C400 111 374 115 360 130 C343 150 332 186 324 222 C314 266 304 312 305 344 C306 372 322 384 342 380 C362 374 374 350 388 332 C404 312 420 304 446 303 H500')+path('M312 336 C326 336 340 330 352 316','thin'));
   s+=ring(500,143,17)+path('M489 132 C495 134 506 146 511 156 M511 132 C505 134 494 146 489 156 M489 131 Q500 134 500 138 Q500 134 511 131');
   s+=part('Touch',ring(470,181,9)+path('M466 178h5v4h-5zM469 180.500h5v4h-5z','thin'))+part('Options',ring(530,181,9)+path('M526 177.500h8M526 181h8M526 184.500h8','thin'));
   s+='<rect class="thin" x="491" y="199" width="18" height="11" rx="5.500"/>'+path('M500 202v4M497 204.500l3-3 3 3','thin');
  }else{
   s+=both(path('M429 119 C414 111 398 111 384 113 C354 117 339 129 333 150 C317 206 303 280 299 338 C296 376 304 392 321 392 C342 392 355 372 367 344 C376 322 384 304 404 300 C432 296 470 296 500 296')+path('M437 186 C414 200 400 220 400 246 C400 270 406 288 420 298','thin'));
   s+=part('Touch',path('M436 118 H564 Q573 118 572 127 L564 184 Q562 194 552 194 H448 Q438 194 436 184 L428 127 Q427 118 436 118 Z'));
   s+='<rect class="thin" x="412" y="127" width="6" height="15" rx="3" transform="rotate(-8 415 134)"/>'+part('Options','<rect x="582" y="127" width="6" height="15" rx="3" transform="rotate(8 585 134)"/>');
   for(let r=0;r<2;r++)for(let i=0;i<6-r;i++)s+=ring(485+r*3+i*6,207+r*6,1.3,'dotted');
   s+=ring(500,240,9)+path('M498.500 246v-11q5 0 5 3.500t-5 3M494 243.500l3-1M503 244l3-1','thin')+'<rect class="thin" x="492" y="262" width="16" height="4" rx="2"/>';
  }
  return s;
 }
 const stick=(k,[x,y],X)=>part(k,ring(x,y,X?31:28)+ring(x,y,X?22:20)+ring(x,y,X?18:16,'thin'));
 function cross([x,y],X){
  const arm=(k,a)=>part(k,'<g transform="translate('+x+' '+y+') rotate('+a+')">'+path(X?'M-7 -7 V-24 Q-7 -26 -5 -26 H5 Q7 -26 7 -24 V-7':'M0 -5 L-9 -13 V-25 Q-9 -28 -6 -28 H6 Q9 -28 9 -25 V-13 Z')+(X?'':path('M0 -24l3.500 5h-7z','thin'))+'</g>');
  return (X?ring(x,y,31,'thin'):'')+arm('↑',0)+arm('→',90)+arm('↓',180)+arm('←',270);
 }
 const SIGN={'△':'M0 -7.500L7 5H-7z','○':'M-6.500 0a6.500 6.500 0 1 0 13 0a6.500 6.500 0 1 0 -13 0','✕':'M-5.500 -5.500L5.500 5.500M5.500 -5.500L-5.500 5.500','□':'M-5.500 -5.500h11v11h-11z'};
 const LETTER={'△':'Y','○':'B','✕':'A','□':'X'};
 function picture(X,map){
  const G=X?XB:PS,[fx,fy]=G.face,g=G.gap;
  let s=body(X)+cross(G.pad,X)+stick('L',G.L,X)+stick('R',G.R,X);
  for(const [k,x,y] of [['△',0,-g],['○',g,0],['✕',0,g],['□',-g,0]])
   s+=part(k,ring(fx+x,fy+y,15)+(X?'<text class="letter" x="'+(fx+x)+'" y="'+(fy+y+6.5)+'" text-anchor="middle">'+LETTER[k]+'</text>':'<g transform="translate('+(fx+x)+' '+(fy+y)+')">'+path(SIGN[k])+'</g>'));
  s='<g class="lines">'+s+'</g>';
  for(const [k,way] of Object.entries(G.call)){
   if(!map[k])continue;
   const [ex,y]=way.at(-1),left=ex<500,[main,more]=map[k],x=left?230:770,anchor=left?'end':'start';
   s+='<g class="call" data-k="'+k+'"><path class="wire" d="M'+way.map(p=>p.join(' ')).join('L')+'"/>'+
    Glyph.draw(k,X).replace('<svg','<svg x="'+(left?240:724)+'" y="'+(y-14)+'" width="36" height="28"')+
    '<text class="say" x="'+x+'" y="'+(y+(more?0:7))+'" text-anchor="'+anchor+'">'+main+'</text>'+(more?'<text class="sub" x="'+x+'" y="'+(y+17)+'" text-anchor="'+anchor+'">'+more+'</text>':'')+'</g>';
  }
  const upright=innerWidth<=700&&innerHeight>innerWidth;
  return '<svg viewBox="'+(upright?'290 76 420 326':'0 6 1000 420')+'" role="img" aria-label="'+(X?'Xbox':'PS5')+'-Controller">'+s+'</svg>';
 }
 function draw(){
  const phone=typeof isPhone==='function'&&isPhone(),pads=kind==='ps'||kind==='xbox',X=kind==='xbox',map=ride?RIDE:FOOT;
  tabs('kind',[['ps','PS5'],['xbox','Xbox'],phone?['touch','Touch']:['keys','Tastatur']],kind,k=>{kind=k;keep();});
  tabs('ride',[['','Zu Fuß'],['1','Im Auto']],ride?'1':'',k=>{ride=!!k;});
  $('controls').querySelector('[data-group=ride]').hidden=!pads;
  const list=(rows,c='')=>'<div class="key-list '+c+'">'+rows.join('')+'</div>';
  $('controlsView').innerHTML=pads?picture(X,map)+list(Object.entries(map).filter(([k])=>k!=='Touch').map(([k,[a,b]])=>'<span data-k="'+k+'"><kbd class="glyph">'+Glyph.draw(k,X)+'</kbd>'+a+(b?' · '+b:'')+'</span>'),'pads'):
   kind==='touch'?'<p>'+TOUCH+'</p>':list(KEYS.map(([k,t])=>'<span><kbd>'+k+'</kbd>'+t+'</span>'));
  $('controlsView').scrollTop=0;lit='';
 }
 function tabs(group,items,on,pick){
  const box=$('controls').querySelector('[data-group='+group+']'),had=box.contains(document.activeElement);box.textContent='';
  for(const [k,t] of items){
   const b=document.createElement('button');b.type='button';b.textContent=t;b.dataset.k=k;b.setAttribute('aria-pressed',String(k===on));
   b.onclick=()=>{pick(k);sound.ui?.('click');draw();};box.append(b);if(had&&k===on)b.focus({preventScroll:true});
  }
 }
 const keep=()=>{try{localStorage.setItem(STORE,kind);}catch{}};
 function show(drawn=false){
  if(open)return;
  let was='ps';try{if(localStorage.getItem(STORE)==='xbox')was='xbox';}catch{}
  kind=pad.active?(Glyph.xbox()?'xbox':'ps'):drawn?was:isPhone()?'touch':'keys';
  open=true;ride=typeof driving!=='undefined'&&driving&&mode==='pause';last=document.activeElement;
  $('controls').hidden=false;draw();$('controls').querySelector('[data-group=kind] [aria-pressed=true]').focus({preventScroll:true});
  $('controlsBack').onclick=close;
 }
 function close(){if(!open)return;open=false;$('controls').hidden=true;sound.ui?.('back');last?.focus?.({preventScroll:true});}
 function key(e){
  if(!open)return false;
  const all=[...$('controls').querySelectorAll('button')].filter(b=>b.offsetWidth),i=all.indexOf(document.activeElement),go={ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1}[e.code];
  if(e.code==='Escape'||e.code==='KeyP'){e.preventDefault?.();close();}
  else if(go){e.preventDefault();all[(i+go+all.length)%all.length].focus({preventScroll:true});}
  return true;
 }
 // With a pad in hand every button lights up its own label; ○ or Options goes
 // back, left and right on the cross change between walking and driving.
 function poll(){
  if(pad.hit(1)||pad.hit(9)){close();return;}
  if(kind!=='ps'&&kind!=='xbox')return;
  if(pad.hit(14)||pad.hit(15)){ride=!ride;sound.ui?.('click');draw();}
  const on=Object.entries(BUTTON).filter(([i])=>pad.down(+i)).map(([,k])=>k);
  if(pad.move.x||pad.move.y||on.includes('L3'))on.push('L');if(pad.aim.x||pad.aim.y||on.includes('R3'))on.push('R');
  const now=on.join(' ');if(now===lit)return;lit=now;
  for(const g of $('controlsView').querySelectorAll('[data-k]'))g.classList.toggle('lit',g.dataset.k.split(' ').some(k=>on.includes(k)));
 }
 function changed(){if(open&&pad.active){const k=Glyph.xbox()?'xbox':'ps';if(k!==kind){kind=k;draw();}}}
 return {show,close,key,poll,pad:changed,get open(){return open;}};
})();
