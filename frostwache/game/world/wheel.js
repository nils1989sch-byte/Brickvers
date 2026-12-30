'use strict';
// Weapon wheel around the player: X (tap or hold), L1 held, or a tap on the gun.
// Time crawls while it is open (play.js frame). Point at a field and click, let
// go of the key, or press the number. SLOTS is all there is to extend.
// Wheel.init(vista)  Wheel.open  Wheel.toggle()  Wheel.close(take)  Wheel.update()
// Wheel.press() / Wheel.lift()   key or button down / up;  Wheel.point(dx,dy)
const Wheel=(()=>{
 const gunIcon=n=>'<svg viewBox="0 0 64 20">'+document.querySelector('#mag svg.'+n).innerHTML+'</svg>';
 const tossIcon=n=>'<svg class="small" viewBox="0 0 24 24">'+document.querySelector('#toss svg.'+n).innerHTML+'</svg>';
 const icon=d=>'<svg class="small" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+d+'</svg>';
 const SLOTS=[ // clockwise from the top
  {id:'light',name:'Taschenlampe',wide:48,icon:()=>icon('<path d="M8 3h8l-1.6 5v12.5h-4.8V8zM8 3h8M12 11v2.5"/>'),info:()=>player.light?'An':'Aus',run:()=>toggleLight()},
  {id:'shotgun',name:'Schrotflinte',key:'2',wide:88,icon:()=>gunIcon('shotgun'),info:()=>rounds('shotgun'),run:()=>swap('shotgun')},
  {id:'frag',name:'Granate',key:'3',wide:36,icon:()=>tossIcon('frag'),info:()=>player.frag|0,run:()=>Toss.pick('frag')},
  {id:'reload',name:'Nachladen',wide:36,icon:()=>icon('<path d="M19 12a7 7 0 1 1-2.05-4.95M19.5 3.5v4.2h-4.2"/>'),info:()=>'R',run:()=>reload()},
  {id:'molotov',name:'Molotow',key:'4',wide:36,icon:()=>tossIcon('molotov'),info:()=>player.molotov|0,run:()=>Toss.pick('molotov')},
  {id:'rifle',name:'Sturmgewehr',key:'1',wide:68,icon:()=>gunIcon('rifle'),info:()=>rounds('rifle'),run:()=>swap('rifle')},
  {id:'axe',name:'Feuerwehraxt',key:'5',wide:48,icon:()=>gunIcon('axe'),info:()=>'',run:()=>swap('axe')}
 ];
 const W={open:false,init,toggle,show,close,update,press,lift,point,pick:null,SLOTS};
 let v=null,box=null,mid=null,since=0;
 // In the story the pistol lies where the rifle is, and what he has not found is dim.
 const real=s=>s.id==='rifle'&&typeof mainGun==='function'?mainGun():s.id;
 const rounds=n=>{n=n==='rifle'&&typeof mainGun==='function'?mainGun():n;if(typeof owns==='function'&&!owns(n))return '';return (firearm()===n?player.mag:player.spare)+(player.ammo?' / '+(player.ammo[n]|0):'');};
 const spot=(a,r)=>[(Math.sin(a)*r).toFixed(1),(-Math.cos(a)*r).toFixed(1)];
 const IN=62,OUT=148;
 function init(vista){
  v=vista;box=document.createElement('div');box.id='wheel';box.hidden=true;
  let at=-SLOTS[0].wide/2,art='';
  for(const s of SLOTS){
   const g=1.3,a=(at+g)*TAU/360,b=(at+s.wide-g)*TAU/360,big=s.wide>180?1:0,q=.8*TAU/360;s.from=at;s.mid=(at+s.wide/2)*TAU/360;at+=s.wide;
   art+='<path data-id="'+s.id+'" d="M'+spot(a+q,IN)+'A'+IN+' '+IN+' 0 '+big+' 1 '+spot(b-q,IN)+'L'+spot(b,OUT)+'A'+OUT+' '+OUT+' 0 '+big+' 0 '+spot(a,OUT)+'Z"/>';
  }
  box.innerHTML='<div class="wheel-ring"><svg viewBox="-160 -160 320 320">'+art+'<circle r="'+(IN-5)+'"/></svg>'+SLOTS.map(s=>{const [x,y]=spot(s.mid,105);return '<span data-id="'+s.id+'" style="left:'+(50+x/3.2)+'%;top:'+(50+y/3.2)+'%">'+s.icon()+'<b></b></span>';}).join('')+'<strong></strong></div>';
  document.body.append(box);mid=box.querySelector('strong');
  const follow=e=>{const r=box.firstChild.getBoundingClientRect();point(e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2,r.width*.12);};
  box.addEventListener('pointermove',follow);
  box.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();W.pick=null;follow(e);close(true);});
  box.addEventListener('contextmenu',e=>e.preventDefault());
 }
 function point(x,y,dead=.35){
  if(hypot(x,y)<dead){if(dead>1)choose(null);return;}
  let a=Math.atan2(x,-y)*360/TAU;if(a<SLOTS[0].from)a+=360;
  choose((SLOTS.find(s=>a>=s.from&&a<s.from+s.wide)||SLOTS[0]).id);
 }
 function choose(id){
  if(id===W.pick)return;W.pick=id;if(id&&W.open)sound.play?.('empty',0,.12);
  for(const el of box.querySelectorAll('[data-id]'))el.classList.toggle('on',el.dataset.id===id);
  const s=SLOTS.find(q=>q.id===(id||(player.weapon==='pistol'?'rifle':player.weapon)||'rifle'));mid.textContent=real(s)==='pistol'?'Pistole':s.name;
 }
 function show(){
  if(W.open||!box||driving||player.hp<=0||!['play','ready'].includes(mode)||!begin())return false;
  W.open=true;W.pick='';choose(null);cursor.held=false;
  for(const el of box.querySelectorAll('span')){const s=SLOTS.find(q=>q.id===el.dataset.id);el.querySelector('b').textContent=s.info();if(s.id==='rifle'&&el.dataset.gun!==real(s)){el.dataset.gun=real(s);el.querySelector('svg').outerHTML=gunIcon(real(s));}el.classList.toggle('none',!!WEAPONS[real(s)]&&typeof owns==='function'&&!owns(real(s)));el.classList.toggle('now',real(s)===(player.weapon||'rifle')||s.id===player.toss);}
  box.hidden=false;update();sound.play?.('reload',0,.18);return true;
 }
 // take: use the field pointed at.
 function close(take=false){
  if(!W.open)return;W.open=false;box.hidden=true;since=0;
  const s=take&&SLOTS.find(q=>q.id===W.pick);if(s)s.run();
 }
 function toggle(){if(W.open)close(true);else show();}
 function press(){if(W.open){close(true);return;}if(show())since=performance.now();}
 // A held key chooses on release; after a tap, or with nothing pointed at, the wheel stays.
 function lift(){if(W.open&&W.pick&&since&&performance.now()-since>280)close(true);since=0;}
 const P=new T.Vector3();
 function update(){
  if(!W.open)return;
  if(driving||player.hp<=0||mode!=='play'){close();return;}
  P.copy(v.hero.position);P.y+=.9;P.project(v.camera);
  box.firstChild.style.left=clamp((P.x+1)*innerWidth/2,0,innerWidth)+'px';box.firstChild.style.top=clamp((1-P.y)*innerHeight/2,0,innerHeight)+'px';
 }
 return W;
})();
