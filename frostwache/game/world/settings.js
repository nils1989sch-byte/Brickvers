'use strict';
// Settings: opened from the start screen and the pause menu, kept in the
// browser. Every row is one button that steps through its choices, so mouse,
// touch, keyboard and controller all work the same way.
// Settings.init()        read, build the rows, apply everything
// Settings.show()/close()   Settings.step(button,±1)   Settings.values
// Settings.key(event)    true: the open panel has used the key press
// Settings.count(now)    one frame drawn (frame rate display)

const TouchLayout=(()=>{
 const key='frostwache.touch.v1',media=matchMedia('(pointer:coarse),(max-width:680px)');
 const names={move:'Laufen',fire:'Feuern',evade:'Rolle',reload:'Laden',crouch:'Ducken',jump:'Sprung',toss:'Werfen',mag:'Waffe',enter:'Aktion',brake:'Bremse',gas:'Gas'};
 let saved={},draft=null,car=false,inCar=false,ready=false,drag=null,progress=-1;
 const bound=(n,min,max)=>Math.max(min,Math.min(max,n));
 function place(el,p){
  for(const name of ['x','y','w','h','f'])el.style.setProperty('--p'+name,p[name]+'px');
 }
 function layout(){
  if(!ready)return;
  const editing=!!draft,drive=editing?car:inCar;
  if(!media.matches&&!editing)return;
  const rect=$('touchSafe').getBoundingClientRect(),W=rect.width,H=rect.height;
  const wide=innerWidth>=innerHeight,k=Settings.values.touchSize;
  const view=(wide?'wide':'high')+(drive?'Car':'Foot');
  const custom=(draft||saved)[view]||{};
  const out={},gap=8;
  // Positions relative to the safe space. The same geometry drives preview and HUD.
  const S=Math.max(44,Math.min(Math.round(52*k),W/5.15,H*.22));
  const D=Math.min(Math.round(123*k),W*.335,H*.41);
  const F=S/3.65,MW=1.6*S,EW=Math.min(2.85*S,W*.42);
  const B=Math.min(12,W*.025);
  const put=(id,x,b,w=S,h=S,f=F)=>{
   const p=custom[id],minY=rect.top+(editing?$('touchArrange').querySelector('nav').offsetHeight+6:0);
   if(Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)){x=p[0]*W-w/2;b=p[1]*H-h/2;}
   out[id]={w,h,f,x:rect.left+bound(x,0,W-w),y:bound(rect.bottom-b-h,minY,rect.bottom-h)};
  };
  put('move',B,0,D,D);
  if(drive){
   const P=Math.min(1.54*S,(W-D-2*B-2*gap)/2);
   put('gas',W-B-P,0,P,P*1.22,P/5.3);put('brake',W-B-2*P-gap,0,P,P*1.22,P/5.3);
   put('enter',(W-EW)/2,Math.max(D,1.22*P)+gap,EW);
   if(!editing)$('hud').style.setProperty('--touchSpeedY',(innerHeight-rect.bottom+P*1.22+gap)+'px');
  }else{
   const right=W-B-D;
   put('fire',right,0,D,D);
   if(!wide){
    const row=(W-3*S-MW)/5,y=Math.max(D,S*2+gap)+gap;
    put('evade',(W-S)/2,0);put('reload',(W-S)/2,S+gap);
    put('crouch',row,y);put('toss',row*2+S,y);put('jump',row*3+S*2,y);put('mag',row*4+S*3,y,MW);
    put('enter',(W-EW)/2,y+S+gap,EW);
   }else{
    const x=right-S-gap,x2=x-S-gap;
    put('evade',x,0);put('reload',x,S+gap);put('jump',x,2*(S+gap));
    put('toss',x2,S+gap);put('crouch',x2,2*(S+gap));
    put('mag',right+(D-MW)/2,D+gap,MW);
    const m=Math.min(EW,x-B-D-gap*2);
    put('enter',bound((W-m)/2,B+D+gap,x-m-gap),0,m,S,Math.min(F,m/8));
   }
  }
  if(editing)preview(out,view,rect);
  else{
   $('hud').style.setProperty('--touchAlpha',Settings.values.touchOpacity);
   for(const [id,p] of Object.entries(out)){const el=$(id);el.classList.add('fw-free');place(el,p);}
  }
 }
 function preview(out,view,rect){
  drag=null;
  $('touchFoot').setAttribute('aria-pressed',String(!car));$('touchDrive').setAttribute('aria-pressed',String(car));
  $('touchPads').replaceChildren();
  const top=$('touchArrange').querySelector('nav').getBoundingClientRect().bottom+6;
  for(const [id,p] of Object.entries(out)){
   const b=document.createElement('button');b.dataset.control=id;
   const stick=id==='move'||id==='fire';
   b.className=stick?'stick':p.w!==p.h?'wide':'';
   const icon=$(id).querySelector('svg');
   if(icon&&!stick)b.append(icon.cloneNode(true));
   b.append(car&&id==='move'?'Lenken':car&&id==='enter'?'Aussteigen':names[id]);
   place(b,p);$('touchPads').append(b);
   b.onpointerdown=e=>{
    if(drag||e.button!==0)return;
    e.preventDefault();b.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX-p.x,y:e.clientY-p.y};b.classList.add('drag');
   };
   b.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    p.x=bound(e.clientX-drag.x,rect.left,rect.right-p.w);
    p.y=bound(e.clientY-drag.y,top,rect.bottom-p.h);
    place(b,p);
    (draft[view]??={})[id]=[(p.x+p.w/2-rect.left)/rect.width,(rect.bottom-p.y-p.h/2)/rect.height];
   };
   b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>{
    if(drag?.id===e.pointerId){drag=null;b.classList.remove('drag');}
   };
  }
  $('touchArrangeReset').onclick=()=>{delete draft[view];layout();};
 }
 function finish(commit){
  if(commit){
   saved=draft;
   try{localStorage.setItem(key,JSON.stringify(saved));}catch{alert('Dein Layout gilt nur bis zum Schließen des Spiels. Der Gerätespeicher ist nicht verfügbar.');}
  }
  draft=drag=null;$('touchArrange').hidden=true;$('settings').inert=false;
  layout();$('touchArrangeStart').focus({preventScroll:true});
 }
 function init(box){
  try{
   const data=JSON.parse(localStorage.getItem(key));
   for(const name of ['wideCar','highCar','wideFoot','highFoot']){
    const v=data?.[name];if(v&&typeof v==='object'&&!Array.isArray(v))saved[name]=v;
   }
  }catch{}
  const b=document.createElement('button');b.id='touchArrangeStart';
  b.innerHTML='<span>Tasten anordnen</span><b>Öffnen ›</b>';
  box.insertBefore(b,box.querySelector('[data-set="touchSize"]'));
  b.onclick=()=>{
   car=inCar;draft=JSON.parse(JSON.stringify(saved));
   $('settings').inert=true;$('touchArrange').hidden=false;layout();$('touchArrangeSave').focus({preventScroll:true});
  };
  $('touchFoot').onclick=()=>{car=false;layout();};
  $('touchDrive').onclick=()=>{car=true;layout();};
  $('touchArrangeSave').onclick=()=>finish(true);$('touchArrangeCancel').onclick=()=>finish(false);
  const refresh=()=>{
   for(const el of box.querySelectorAll('#touchArrangeStart,[data-set="touchSize"],[data-set="touchOpacity"]'))el.hidden=!media.matches;
   layout();
  };
  ready=true;addEventListener('resize',refresh);media.addEventListener?.('change',refresh);refresh();
 }
 function tick(driving,rest,cool){
  if(driving!==inCar){inCar=driving;layout();}
  if(!ready||!media.matches)return;
  const n=Math.max(0,Math.ceil(rest*100/cool));
  if(n!==progress){
   progress=n;const el=$('evade');el.classList.toggle('cooling',n>0);
   el.style.setProperty('--recover',(100-n)+'%');
  }
 }
 return {init,layout,tick,get editing(){return !!draft;},cancel:()=>finish(false)};
})();
const Settings=(()=>{
 const STORE='frostwache.settings',ON=[['Aus',0],['An',1]];
 // id, label, choices [text, value], default value, effect
 const ROWS=[
  ['volume','Lautstärke',[0,25,50,75,100].map(n=>[n?n+' %':'Aus',n/100]),1,k=>sound.setLevel?.(k)],
  ['profile','Grafikprofil',[['Akkusparen',1],['Ausgewogen',2],['Maximal',3],...(typeof v!=='undefined'&&v?.low||/Android|iPhone|iPad|Mobile/.test(navigator.userAgent)?[]:[['Ultra',4]])],2,()=>{}],
  ['touchSize','Tastengröße',[['Klein',.86],['Normal',1],['Groß',1.13],['Sehr groß',1.25]],1,()=>TouchLayout.layout()],
  ['touchOpacity','Deckkraft',[['40 %',.4],['60 %',.6],['80 %',.8],['100 %',1]],1,()=>TouchLayout.layout()],
  ['quality','Auflösung',[['Automatisch',0],['Ultra',1.2],['Hoch',1],['Mittel',.8],['Niedrig',.62]],0,k=>fixSharpness(k)],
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
  ['help','Tastenleiste',ON,0,k=>{document.body.dataset.help=k;}],
  ['fps','Bildrate',ON,0,k=>{$('fps').hidden=!k;}]
 ];
 const values={};let open=false,last=null,frames=0,since=0;
 function shadows(k){
  const sun=v.sun,s=sun.shadow,full=v.low?1024:4096,size=k>1?full:full/2;
  sun.castShadow=k>0;
  if(s.mapSize.x!==size){s.mapSize.setScalar(size);s.map?.dispose();s.map=null;}
 }
 const row=id=>ROWS.find(r=>r[0]===id);
 const index=r=>Math.max(0,r[2].findIndex(c=>c[1]===values[r[0]]));
 function label(b){
  const r=row(b.dataset.set);if(!r)return;
  const i=index(r);
  const custom=r[0]==='profile'&&!(values.profile===1&&values.quality===.62&&values.shadows===0||values.profile===2&&values.quality===0&&values.shadows===2||values.profile===3&&values.quality===1&&values.shadows===2||values.profile===4&&values.quality===1.2&&values.shadows===2);
  b.querySelector('b').textContent=custom?'Eigene':r[2][i][0];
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
  const n=r[2].length;set(r[0],r[2][(index(r)+dir+n)%n][1]);
  if(r[0]==='profile'){
   set('quality',[0,.62,0,1,1.2][values.profile]);set('shadows',values.profile===1?0:2);
  }
  for(const el of $('rows').children)label(el);
  store();sound.ui?.('click');
 }
 function init(){
  let saved={};try{saved=JSON.parse(localStorage.getItem(STORE))||{};if(saved.quality===1.4)saved.quality=1.2;}catch{}
  if(saved.blood===0)saved.gore??=0; // the older on/off switch
  if(saved.aim!=null&&saved.cross==null){saved.cross=saved.aim===1?0:1;saved.laser=saved.aim?1:0;} // one row until version 21
  const box=$('rows');box.innerHTML='';
  for(const r of ROWS){
   const b=document.createElement('button');b.type='button';b.dataset.set=r[0];
   b.innerHTML='<span>'+r[1]+'</span><b></b><em>'+r[2].map(()=>'<i></i>').join('')+'</em>';
   b.onclick=()=>step(b);box.append(b);set(r[0],saved[r[0]]);label(b);
  }
  const help=document.createElement('button');help.type='button';help.id='controlsOpen';help.innerHTML='<span>Steuerung</span><b>Anzeigen ›</b>';
  help.onclick=()=>Controls.show(true);box.prepend(help);
  TouchLayout.init(box);label(box.querySelector('[data-set="profile"]'));
  $('settingsBack').onclick=close;
  $('settingsReset').onclick=()=>{for(const r of ROWS)set(r[0],r[3]);for(const b of box.children)label(b);store();};
  for(const id of ['menuSettings','pauseSettings'])$(id).onclick=show;
 }
 const buttons=()=>[...$('settings').querySelectorAll('button')].filter(el=>!el.hidden);
 function show(){
  if(open)return;
  open=true;last=document.activeElement;padRow=0;$('settings').hidden=false;document.body.classList.add('in-settings');$('rows').scrollTop=0;buttons()[0].focus({preventScroll:true});
 }
 function close(){if(!open)return;open=false;padRow=0;$('settings').hidden=true;document.body.classList.remove('in-settings');sound.ui?.('back');last?.focus?.({preventScroll:true});}
 function key(e){
  if(!open)return false;
  if(TouchLayout.editing){if(e.code==='Escape'||e.code==='KeyP')TouchLayout.cancel();return true;}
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
