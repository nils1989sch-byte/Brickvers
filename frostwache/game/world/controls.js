'use strict';
// The controls page: a drawn PS5 or Xbox controller with a line from every
// button to what it does, on foot and at the wheel. Beside it the keyboard and,
// on phones, the touch buttons. Opened from the settings and the pause menu.
// Controls.show(picture)  picture: show a controller even if none is plugged in
// Controls.close()  Controls.key(event)  Controls.poll() per frame with a pad
// Controls.pad()    a pad was plugged in or put aside
// On upright phones the lines give way to a list under the picture.
const Controls=(()=>{
 const STORE='frostwache.controls';
 // Glyph name, text, small second line. Left out: the button does nothing there.
 const FOOT={L2:['Werfen','Halten: zielen'],L1:['Taschenlampe'],'↑':['Karte'],'↓':['Zoom'],L:['Laufen'],L3:['Ducken'],Touch:['Karte'],Options:['Pause'],
  R2:['Feuern'],R1:['Waffe wechseln','Halten: Waffenrad'],'△':['Springen, klettern'],'○':['Ausweichen'],'✕':['Tür, Auto, Durchsuchen'],'□':['Nachladen'],R:['Zielen'],R3:['Inventar']};
 const RIDE={L2:['Bremse, rückwärts'],'↑':['Karte'],'↓':['Zoom'],L:['Lenken'],Touch:['Karte'],Options:['Pause'],R2:['Gas'],'○':['Handbremse'],'✕':['Aussteigen'],R3:['Inventar']};
 const KEYS=[['WASD','Laufen, lenken'],['Umschalt','Sprinten'],['Linksklick','Feuern, zuschlagen'],['G','Werfen, halten: zielen'],['3 / 4','Granate, Molotow'],['1 / 2 / 5','Gewehr, Flinte, Axt'],['X','Waffenrad'],['R','Nachladen'],['F','Zielhilfe'],
  ['Leertaste','Springen, Handbremse'],['C','Ducken und schleichen'],['Q','Ausweichen'],['E','Tür, Auto, Durchsuchen'],['I','Inventar'],['T','Taschenlampe'],['M','Karte'],['Mausrad','Zoom'],['N','Uhrzeit'],['B','Wetter']];
 const TOUCH='Links bewegen oder lenken, rechts zielen und feuern. Neben dem Feuerstick: springen, ducken, ausweichen, nachladen, werfen. Tippe auf die Waffe, um zu wechseln. Vor Türen, Fahrzeugen, Zäunen und Leitern erscheint eine Taste zum Antippen. Die Lampe oben schaltet das Licht. Unter Einstellungen kannst du die Tasten verschieben.';
 const BUTTON={0:'✕',1:'○',2:'□',3:'△',4:'L1',5:'R1',6:'L2',7:'R2',8:'Touch',9:'Options',10:'L3',11:'R3',12:'↑',13:'↓',14:'←',15:'→',17:'Touch'};
 // Where things sit in the picture (1000 x 520) and how the lines run.
 const PS={pad:[388,208],L:[438,292],R:[562,292],face:[612,208],gap:27,menu:[562,158],view:[500,150],
  call:{L2:[[356,90],[262,62]],L1:[[344,136],[262,126]],pad:[[357,208],[262,208]],L:[[410,310],[352,400],[262,400]],
   R2:[[644,90],[738,62]],R1:[[656,136],[738,116]],'△':[[628,181],[668,168],[738,168]],'○':[[656,208],[738,214]],'✕':[[627,240],[650,260],[738,260]],'□':[[585,225],[585,248],[612,306],[738,306]],R:[[590,310],[648,400],[738,400]],Touch:[[470,150],[440,34]],Options:[[562,146],[562,34]]}};
 const XB={pad:[448,290],L:[390,208],R:[556,290],face:[612,208],gap:27,menu:[532,208],view:[468,208],
  call:{L2:[[356,90],[262,62]],L1:[[344,136],[262,126]],L:[[356,208],[262,208]],pad:[[428,308],[362,400],[262,400]],
   R2:[[644,90],[738,62]],R1:[[656,136],[738,116]],'△':[[628,181],[668,168],[738,168]],'○':[[656,208],[738,214]],'✕':[[627,240],[650,260],[738,260]],'□':[[585,225],[585,248],[612,306],[738,306]],R:[[584,308],[648,400],[738,400]],Touch:[[464,198],[440,150],[440,34]],Options:[[536,198],[562,150],[562,34]]}};
 let open=false,last=null,kind='ps',ride=false,lit='';
 const el=(t,a,b='')=>'<'+t+Object.entries(a).map(([k,x])=>' '+k+'="'+x+'"').join('')+'>'+b+'</'+t+'>';
 const part=(k,body)=>'<g class="part" data-k="'+k+'">'+body+'</g>';
 const at=(k,x,y,r,X)=>'<svg x="'+(x-r)+'" y="'+(y-r)+'" width="'+2*r+'" height="'+2*r+'" viewBox="0 0 24 24">'+Glyph.draw(k,X).replace(/^<svg[^>]*>|<\/svg>$/g,'')+'</svg>';
 const mirror=body=>body+'<g transform="matrix(-1 0 0 1 1000 0)">'+body+'</g>';
 function stick(k,[x,y],X){
  const rim=X?'#3b4249':'#0c0f13';
  return part(k,'<circle cx="'+x+'" cy="'+y+'" r="37" fill="'+rim+'"/><circle cx="'+x+'" cy="'+y+'" r="29" fill="#20262d" stroke="#59636d" stroke-width="2"/><circle cx="'+x+'" cy="'+y+'" r="19" fill="#161b20" stroke="#39424b" stroke-width="1.5"/>');
 }
 function cross([x,y],X){
  const d='M-9 -29h18a4 4 0 0 1 4 4v12h12a4 4 0 0 1 4 4v18a4 4 0 0 1 -4 4h-12v12a4 4 0 0 1 -4 4h-18a4 4 0 0 1 -4 -4v-12h-12a4 4 0 0 1 -4 -4v-18a4 4 0 0 1 4 -4h12v-12a4 4 0 0 1 4 -4z';
  const arrow=(k,a)=>part(k,'<path d="M0 -24l6.500 9h-13z" fill="'+(X?'#c9d0d6':'#7c8790')+'" transform="translate('+x+' '+y+') rotate('+a+')"/>');
  return '<path d="'+d+'" transform="translate('+x+' '+y+')" fill="'+(X?'#15191d':'#f5f7f9')+'" stroke="'+(X?'#4b545c':'#aeb7bf')+'" stroke-width="1.500"/>'+arrow('↑',0)+arrow('→',90)+arrow('↓',180)+arrow('←',270);
 }
 // The bodies are drawn as one half and mirrored.
 function body(X){
  const name=(t,x,y,c)=>'<text x="'+x+'" y="'+y+'" text-anchor="middle" font-size="15" font-weight="700" fill="'+c+'">'+t+'</text>';
  const shell=X?'M500 128 C468 128 452 122 430 118 C384 110 346 122 330 158 C306 214 288 292 286 352 C284 404 306 432 336 424 C366 416 380 372 412 352 C436 338 466 338 500 338':
   'M500 126 L424 126 C384 116 346 122 330 158 C306 218 286 300 284 362 C282 412 304 440 334 432 C362 424 372 380 398 350 C414 336 452 344 500 344';
  const L=k=>X?{L1:'LB',R1:'RB',L2:'LT',R2:'RT'}[k]:k,dark=X?'#2b3137':'#dfe4e8',ink=X?'#e8edf1':'#2a3138';
  const trig='M346 116 C346 88 356 72 384 72 C408 72 414 84 414 112 Z',bump='M334 144 C342 122 372 112 424 118 L424 134 C384 130 356 134 336 156 Z';
  let s='';
  for(const [k,side] of [['L',0],['R',1]]){
   const t=side?' transform="matrix(-1 0 0 1 1000 0)"':'',x=q=>side?1000-q:q;
   s+=part(k+'2','<path d="'+trig+'"'+t+' fill="'+dark+'" stroke="#8c97a1" stroke-width="1.500"/>'+name(L(k+'2'),x(382),100,ink));
   s+=part(k+'1','<path d="'+bump+'"'+t+' fill="'+dark+'" stroke="#8c97a1" stroke-width="1.500"/>');
  }
  s+=mirror('<path d="'+shell+'" fill="'+(X?'#1c2126':'#cfd6dc')+'"/><path d="'+shell+'" fill="none" stroke="'+(X?'#66717b':'#fff')+'" stroke-width="2"/>');
  s+='<rect x="498.500" y="129" width="3" height="208" fill="'+(X?'#1c2126':'#cfd6dc')+'"/>';
  if(X){
   s+='<circle cx="500" cy="164" r="17" fill="#e9eef2"/><path d="M490 155q10 5 20 18M510 155q-10 5 -20 18" fill="none" stroke="#1c2126" stroke-width="3"/>';
   s+=part('Touch','<circle cx="468" cy="208" r="10" fill="#0e1215" stroke="#66717b"/><path d="M463.500 204.500h6v5h-6zM466.500 207.500h6v5h-6z" fill="none" stroke="#dfe5ea" stroke-width="1.200"/>');
   s+=part('Options','<circle cx="532" cy="208" r="10" fill="#0e1215" stroke="#66717b"/><path d="M527.500 204.500h9M527.500 208h9M527.500 211.500h9" stroke="#dfe5ea" stroke-width="1.400"/>');
   s+='<circle cx="612" cy="208" r="52" fill="#15191d"/><circle cx="448" cy="290" r="37" fill="#262c32"/>';
  }else{
   // Black middle under the sticks, touch pad with its light strip above.
   s+=mirror('<path d="M500 214 L452 214 C424 216 398 250 396 292 C396 322 404 344 420 348 C452 350 470 344 500 344 Z" fill="#14181d"/>')+'<rect x="498.500" y="214" width="3" height="129" fill="#14181d"/>';
   s+=part('Touch','<path d="M440 130 H560 L550 200 Q548 210 538 210 H462 Q452 210 450 200 Z" fill="#e6ebef" stroke="#8fc4ff" stroke-width="2.500"/>');
   s+='<rect x="433" y="148" width="7" height="20" rx="3.500" fill="#aab4bd" transform="rotate(-8 436 158)"/>'+part('Options','<rect x="559" y="148" width="7" height="20" rx="3.500" fill="#7d8891" transform="rotate(8 562 158)"/>');
   s+='<circle cx="500" cy="262" r="8" fill="#39424b"/><circle cx="612" cy="208" r="52" fill="#b9c2ca"/><circle cx="388" cy="208" r="42" fill="#b9c2ca"/>';
  }
  return s;
 }
 function picture(X,map){
  const G=X?XB:PS,[fx,fy]=G.face,g=G.gap;
  let s=body(X)+cross(G.pad,X)+stick('L',G.L,X)+stick('R',G.R,X);
  for(const [k,x,y] of [['△',0,-g],['○',g,0],['✕',0,g],['□',-g,0]])s+=part(k,at(k,fx+x,fy+y,16,X));
  // One label for the pad's two arrows and for a stick and its press.
  const join={pad:['↑','↓'],L:['L','L3'],R:['R','R3']};
  for(const [id,path] of Object.entries(G.call)){
   const keys=(join[id]||[id]).filter(k=>map[k]);if(!keys.length)continue;
   const [ex,ey]=path.at(-1),top=ey<40,left=ex<500,x=top?ex:left?ex-10:ex+10,anchor=top?'middle':left?'end':'start';
   const main=map[keys[0]],lines=[];
   if(id==='pad')lines.push(['say','↑ '+map['↑'][0]],['sub','↓ '+map['↓'][0]]);
   else{lines.push(['say',main[0]]);if(main[1])lines.push(['sub',main[1]]);if(keys[1])lines.push(['sub','Drücken: '+map[keys[1]][0]]);}
   let y=top?ey-10:ey+8-(lines.length-1)*11;
   s+='<g class="call" data-k="'+keys.join(' ')+'"><path class="halo" d="M'+path.map(p=>p.join(' ')).join('L')+'"/><path class="wire" d="M'+path.map(p=>p.join(' ')).join('L')+'"/><circle class="dot" cx="'+path[0][0]+'" cy="'+path[0][1]+'" r="3.500"/>'+
    lines.map(([c,t],i)=>'<text class="'+c+'" x="'+x+'" y="'+(y+i*22)+'" text-anchor="'+anchor+'">'+t+'</text>').join('')+'</g>';
  }
  const upright=innerWidth<=700&&innerHeight>innerWidth;
  return '<svg viewBox="'+(upright?'270 60 460 390':'0 4 1000 446')+'" role="img" aria-label="'+(X?'Xbox':'PS5')+'-Controller">'+s+'</svg>';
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
