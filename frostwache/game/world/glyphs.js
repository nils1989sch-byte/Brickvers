'use strict';
// Pictures of controller buttons and mouse keys for hints, prompts and the HUD.
// Glyph.key('△')      <kbd> with the drawn button, or the plain text for a key
// Glyph.line('L …')   a sentence in which the button names become pictures
// Glyph.draw('△',true) its picture, the second value forces PlayStation or Xbox
// Glyph.badges()      small buttons beside the HUD elements while a pad is used
// Names are those of the DualSense; an Xbox pad gets its own letters.
const Glyph=(()=>{
 const INK='#10161e',WHITE='#fff',RED='#e2574c';
 const svg=(name,body,w=24)=>'<svg viewBox="0 0 '+w+' 24" role="img" aria-label="'+name+'">'+body+'</svg>';
 const text=(t,x,y,size,fill)=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+fill+'" text-anchor="middle">'+t+'</text>';
 const line=(d,c)=>'<path d="'+d+'" fill="none" stroke="'+c+'" stroke-width="2.3" stroke-linejoin="round" stroke-linecap="round"/>';
 const FACE={'□':['#fff',c=>line('M7.700 7.700h8.600v8.600H7.700z',c)],'△':['#fff',c=>line('M12 6.600l5.400 9.300H6.600z',c)],
  '✕':['#fff',c=>line('M7.800 7.800l8.400 8.400M16.200 7.800l-8.400 8.400',c)],'○':['#fff',c=>'<circle cx="12" cy="12" r="4.900" fill="none" stroke="'+c+'" stroke-width="2.300"/>']};
 const XBOX={'□':['X','#fff'],'△':['Y','#fff'],'✕':['A','#fff'],'○':['B','#fff'],L1:'LB',R1:'RB',L2:'LT',R2:'RT',Options:'Menü'};
 const round=body=>'<circle cx="12" cy="12" r="10.800" fill="'+INK+'" stroke="#fff" stroke-width="1.300"/>'+body;
 const shoulder=t=>'<path d="M3 5h20a1.500 1.500 0 0 1 1.500 1.500V13a6 6 0 0 1-6 6h-11a6 6 0 0 1-6-6V6.500A1.500 1.500 0 0 1 3 5z" fill="#fff"/>'+text(t,13,16.4,12,INK);
 const trigger=t=>'<path d="M8.500 2.500h9c3.200 0 4.700 2 5.300 5l2 11.500a2 2 0 0 1-2 2.300H3.200a2 2 0 0 1-2-2.300l2-11.500c.6-3 2.100-5 5.300-5z" fill="#fff"/>'+text(t,13,17,12,INK);
 const CROSS={'↑':'M9 2.500h6V8l-3 3-3-3z','↓':'M9 21.500h6V16l-3-3-3 3z','←':'M2.500 9v6H8l3-3-3-3z','→':'M21.500 9v6H16l-3-3 3-3z'};
 const cross=on=>Object.entries(CROSS).map(([k,d])=>'<path d="'+d+'" fill="#fff" fill-opacity="'+(on.includes(k)?1:.32)+'" stroke="'+INK+'" stroke-width=".8" stroke-linejoin="round"/>').join('');
 const mouse=(part='')=>{
  const hot=n=>part===n?RED:WHITE;
  return '<path d="M11.300 2A6.300 6.300 0 0 0 5 8.300V10h6.300z" fill="'+hot('left')+'"/><path d="M12.700 2A6.300 6.300 0 0 1 19 8.300V10h-6.300z" fill="'+hot('right')+'"/><path d="M5 11.300h14V15a7 7 0 0 1-14 0z" fill="#fff"/><rect x="10.200" y="4" width="3.600" height="5.400" rx="1.800" fill="'+hot('wheel')+'" stroke="'+INK+'" stroke-width="1.100"/>';
 };
 const xbox=()=>/xbox|xinput|045e/i.test(pad._device?.id||'');
 function draw(k,x=xbox()){
  const X=x?XBOX[k]:null;
  if(FACE[k])return X?svg(X[0],round(text(X[0],12,16.8,13.5,X[1]))):svg(k,round(FACE[k][1](FACE[k][0])));
  if(k==='L1'||k==='R1')return svg(X||k,shoulder(X||k),26);
  if(k==='L2'||k==='R2')return svg(X||k,trigger(X||k),26);
  if(k==='L3'||k==='R3')return svg(k,round(text(k,12,16,10.5,WHITE)));
  if(k==='L'||k==='R')return svg('Stick '+k,'<circle cx="12" cy="12" r="10.800" fill="#fff"/><circle cx="12" cy="12" r="8" fill="none" stroke="'+INK+'" stroke-width="1.300"/>'+text(k,12,16.2,11.5,INK));
  if(CROSS[k])return svg('Steuerkreuz '+k,cross(k));
  if(k==='↕')return svg('Steuerkreuz',cross('↑↓'));
  if(k==='Touch')return x?svg('Ansicht','<circle cx="12" cy="12" r="10.800" fill="#fff"/><path d="M7 8h6.500v5H7zM10.500 11H17v5h-6.500z" fill="#fff" stroke="'+INK+'" stroke-width="1.500"/>'):svg('Touchpad','<path d="M3 5h24l-2 12.500a2 2 0 0 1-2 1.500H7a2 2 0 0 1-2-1.500z" fill="#fff"/>',30);
  if(k==='Options')return svg(X||k,'<rect x="1" y="4.500" width="28" height="15" rx="7.500" fill="#fff"/><path d="M10.500 9h9M10.500 12h9M10.500 15h9" stroke="'+INK+'" stroke-width="1.600" stroke-linecap="round"/>',30);
  return {Maus:svg('Maus',mouse()),Linksklick:svg('Linke Maustaste',mouse('left')),Mausrad:svg('Mausrad',mouse('wheel'))}[k]||'';
 }
 const key=k=>{
  const s=!pad.active&&k.length===1?'':draw(k); // R on the keyboard is a letter, not a stick
  return s?'<kbd class="glyph" data-key="'+k+'">'+s+'</kbd>':'<kbd>'+k+'</kbd>';};
 const row=([k,t])=>'<span>'+(Array.isArray(k)?k.map(key).join(''):key(k))+t+'</span>';
 const sentence=s=>s.replace(/(^|\s)([□△✕○↑↓]|[LR][123]?)(?=\s)/g,(m,a,k)=>a+key(k));
 // What each part of the HUD answers to.
 const HUD={light:'R1',mag:'L1',toss:'L2',pause:'Options',openMap:'↑',camera:'↓'};
 function badges(){
  document.body.classList.toggle('pad',pad.active);
  for(const [id,k] of Object.entries(HUD)){
   const box=document.getElementById(id);if(!box)continue;
   let b=box.querySelector('.pad-key');
   if(!b){b=document.createElement('i');b.className='pad-key';b.setAttribute('aria-hidden','true');box.append(b);}
   if(pad.active)b.innerHTML=draw(k);
  }
 }
 return {key,row,line:sentence,badges,draw,xbox};
})();
