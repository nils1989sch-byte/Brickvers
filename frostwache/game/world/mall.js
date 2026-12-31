/* Pine Ridge Mall: two floors around an atrium with a broken glass dome.

   The world knows one height per point, so the upper floor does not lie above
   walkable ground: it runs as a gallery with shops along the two far sides,
   over closed shop fronts. The fixed camera sees both floors at once.
     u -50..50, v -34..34 around the middle; the camera looks from +u +v
     gallery: v < -16 (north) and u < -32 (west), HF above the ground floor
     hall.level(x,z): height of the floor there, sloping on the escalators
   Every shop is a zone with a draw function in its own coordinates. It runs
   once dry when the world is made (walls, finds, lamps) and once for real
   when the player comes near, one zone per frame. */
(()=>{
 'use strict';
 const P=County.prototype,PI=Math.PI,X=-720,Z=-447,W=50,D=34,HF=4.2,F=.06,GN=-16,GW=-32;
 const {bake,insideMat,shade,textPlane,letters,fire,block,pine}=Places;
 const iron=0x24262a,cream=0xd9d2c0,red=0xb3231f,dark=0x24282c,steel=0x3b4249,brick=0x7d4a3a,brass=0xb59a62;
 const R=typeof Room!=='undefined'?Room:null,G=typeof Glow!=='undefined'?Glow:null;
 let state=1;const rnd=(a=0,b=1)=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return a+(b-a)*state/4294967296;},choose=a=>a[floor(rnd()*a.length)];
 const ESC=[7,10.2],STAIR=[7,13],LOW=-7.4,FOOT=-24.6; // escalators run north, the stairs west
 function level(x,z){
  const u=x-X,v=z-Z;
  if(v<GN||u<GW)return HF;
  if(v<LOW)for(const e of ESC)if(abs(u-e)<.9)return HF*(LOW-v)/(LOW-GN);
  if(u<FOOT&&v>STAIR[0]&&v<STAIR[1])return HF*(FOOT-u)/(FOOT-GW);
  return 0;
 }
 // ---------- Pictures: posters and lettering ----------
 const sheets=new Map();
 function poster(i){
  if(sheets.has(i))return sheets.get(i);
  const c=document.createElement('canvas');c.width=128;c.height=192;const g=c.getContext('2d');
  const [a,b,big,small,ink]=[['#7a1620','#2a060c','WINTER','SALE −70%','#ffe7c0'],['#17375c','#08121f','CINEMA 4','THE LONG NIGHT','#dfe9ff'],['#d8cfb4','#b9ac88','MISSING','HAVE YOU SEEN HER?','#38241c'],['#a9511c','#3f1a0a','PINE BURGER','2 FOR 1','#ffeccc'],
   ['#1f5a46','#0a2119','SKI MAINE','OPEN ALL YEAR','#e9fff2'],['#c9b13a','#8a761d','EVACUATION','GATE EAST · 6 AM','#20180a'],['#52306b','#170c22','ARCADE','NEW MACHINES','#ffd9ff'],['#8f9498','#4d5357','STAFF ONLY','NO ENTRY','#1a1c1e']][i%8];
  const s=g.createLinearGradient(0,0,0,192);s.addColorStop(0,a);s.addColorStop(1,b);g.fillStyle=s;g.fillRect(0,0,128,192);
  g.fillStyle=ink;g.globalAlpha=.9;
  if(i%8===0)for(let k=0;k<9;k++){g.fillRect(63,48,2,56);g.translate(64,76);g.rotate(PI/4.5);g.translate(-64,-76);}
  else if(i%8===1){g.beginPath();g.arc(64,70,30,0,7);g.fill();g.fillStyle=b;g.beginPath();g.arc(76,62,28,0,7);g.fill();g.fillStyle=ink;for(let k=0;k<7;k++){g.beginPath();g.moveTo(k*20,130);g.lineTo(10+k*20,96-(k*7)%16);g.lineTo(20+k*20,130);g.fill();}}
  else if(i%8===2){g.fillRect(34,34,60,70);g.fillStyle=a;g.beginPath();g.arc(64,62,15,0,7);g.fill();g.fillRect(44,80,40,24);g.fillStyle=ink;}
  else if(i%8===3){for(const [q,w] of [[52,40],[70,46],[84,46],[96,40]])g.fillRect(64-w,q,w*2,9);}
  else if(i%8===4){g.beginPath();g.moveTo(6,112);g.lineTo(52,40);g.lineTo(72,74);g.lineTo(86,56);g.lineTo(122,112);g.fill();}
  else if(i%8===5){g.beginPath();g.moveTo(30,84);g.lineTo(76,84);g.lineTo(76,62);g.lineTo(108,92);g.lineTo(76,122);g.lineTo(76,100);g.lineTo(30,100);g.fill();}
  else if(i%8===6){for(const [q,w] of [[34,50],[54,34],[84,34],[34,84],[84,84],[54,100],[64,64]])g.fillRect(q,w,16,14);}
  else{g.lineWidth=9;g.strokeStyle=ink;g.beginPath();g.arc(64,76,30,0,7);g.moveTo(43,55);g.lineTo(85,97);g.stroke();}
  g.globalAlpha=1;g.fillStyle=ink;g.textAlign='center';g.font='bold 19px Arial';g.fillText(big,64,148,118);g.font='bold 11px Arial';g.fillText(small,64,168,118);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  const m=new T.MeshStandardMaterial({map,roughness:.6,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.035});G?.lit(m);
  sheets.set(i,m);return m;
 }
 // ---------- The tools a zone draws with ----------
 const empty=(()=>{const y=new Proxy({},{get:(o,k)=>k==='root'?y0:k==='chunks'||k==='fine'?undefined:()=>y}),y0=new T.Matrix4();return y;})();
 function tools(z,y,real,out){
  const [ox,oy,oz]=z.o,kit=out.kit,goods=out.goods,at=(l,q)=>l.push(q);
  const c={y,F,H:oy,use:(...a)=>y.use(...a),soft:(...a)=>y.geo(R?R.pillow:boxGeo,...a),puffy:(...a)=>y.geo(R?R.stuffed:boxGeo,...a)};
  c.S=(u,v,w,d,name,kind)=>{const o=[ox+u,oz+v,w,d,name,kind];if(!real)z.hall.solids.push(o);return o;};
  c.wallS=(u,v,w,d)=>{c.S(u,v,w,d,'').tall=true;}; // blocks light as well
  c.th=(n,u,h,v,yaw=0,k=1,...r)=>at(kit,[n,ox+u,oy+h,oz+v,yaw,k,...r]);
  c.good=(n,u,h,v,yaw=0,k=1,...r)=>at(goods,[n,ox+u,oy+h,oz+v,yaw,k,...r]);
  c.put=(n,u,v,yaw=0,h=F,k=1,tilt=0)=>at(out.things,[n,ox+u,oy+h,oz+v,yaw,k,tilt]);
  c.mark=(k,u,v,s,yaw=rnd(0,6.28))=>at(out.marks,[k,ox+u,oy+.085+(out.marks.length%24)*.0006,oz+v,s,yaw]);
  c.screen=(k,u,h,v,w,t,yaw=0)=>at(out.screens,[k,ox+u,oy+h,oz+v,w,t,yaw]);
  c.lamp=(u,v,h,r,s,col,k=0)=>{if(!real)z.hall.glow.push({x:X+ox+u,z:Z+oz+v,y:oy+h,r,s,c:col,k});};
  c.spot=(u,v,h,tint)=>{if(!real)z.hall.lamps.push([ox+u,oy+h,oz+v,tint]);}; // one of the few real lights
  c.loot=(u,v)=>{if(!real)z.hall.loot.push([ox+u,oz+v]);};
  c.size=n=>R?.bounds(n)||[-.2,0,-.2,.2,.4,.2];c.tall=n=>c.size(n)[4];
  // A lettered light box: faces +v, or +u with yaw. glow 0: dead, k 1: tired.
  c.sign=(t,u,h,v,w,bg,{glow=1.4,k=0,yaw=0,tall=1,fg='#fff1d2',mirror=false,pitch=0}={})=>{if(real)out.signs.push({t,at:[ox+u,oy+h,oz+v],w,tall,bg,fg,glow,k,yaw,mirror,pitch});};
  c.poster=(i,u,h,v,w=1.1,yaw=0)=>{if(real){const m=new T.Mesh(new T.PlaneGeometry(w,w*1.5),poster(i));m.position.set(ox+u,oy+h,oz+v);m.rotation.y=yaw;m.receiveShadow=true;out.meshes.push(m);}};
  c.cone=(u,h,v,s=1)=>{if(real)out.cones.push({x:ox+u,y:oy+h,z:oz+v,s});};
  c.globe=(u,h,v)=>at(out.globes,[ox+u,oy+h,oz+v]);
  c.tube=(u,h,v,l,k=0,along='x')=>{const g=k===2?0xff2a18:0xdff1ff;(k===1?out.weak:k===2?out.alarm:out.lit).push([ox+u,oy+h,oz+v,along==='x'?l:.07,.07,along==='x'?.07:l,g]);use('metal');y.box(u,h+.06,v,along==='x'?l+.1:.13,.05,along==='x'?.13:l+.1,iron);};
  const use=c.use,th=c.th;
  // ---- shared pieces, as in the houses ----
  c.planks=(u,v,w,d,col)=>{use('wood',0);for(let i=0;i<d/.26;i++)for(let k=0,l=-w/2;l<w/2;k++){const e=min(w/2,l+(k?3.1:1+(i*7%5)*.45));y.box(u+(l+e)/2,F-.004,v-d/2+(i+.5)*.26,e-l-.012,.02,.248,col,{plain:true,shade:.82+.3*abs(sin(i*21.7+k*5.6))});l=e;}};
  c.slab=(u,v,w,d,col,f)=>{use(f);y.box(u,F-.004,v,w,.02,d,col,{plain:true});};
  c.tiles=(u,v,w,d,s,f,col)=>{use(f);const n=Math.round(w/s),m=Math.round(d/s),a=w/n,b=d/m;for(let i=0;i<n;i++)for(let j=0;j<m;j++)y.box(u-w/2+(i+.5)*a,F-.004,v-d/2+(j+.5)*b,a-.014,.02,b-.014,col(i,j),{plain:true,shade:.92+.12*rnd()});};
  c.wall=(u,v,w,d,h,col=cream)=>{use('plaster');y.box(u,h/2,v,w,h,d,col);use('metal');y.box(u,h+.03,v,w+.06,.08,d+.06,0x4c433d);use('stone');if(h>1)y.box(u,.15,v,w+.04,.2,d+.04,0x4a4038);};
  c.shelf=(x,z2,w,d,h,pick,style='metal',tone=0x8d8f8c,chaos=.2)=>{
   c.S(x,z2,w/2,d/2);const long=w>d,l=long?w:d,t=long?d:w,B=(a,b,e,p,q,r,col,o)=>long?y.box(x+a,b,z2+e,p,q,r,col,o):y.box(x+e,b,z2+a,r,q,p,col,o);
   use(style);B(0,.09,0,l,.1,t,iron);B(0,h/2,-.03,l-.04,h,.04,tone,{shade:.8});
   for(const s of [-1,1])B(s*(l/2-.02),h/2,0,.04,h,t,tone);
   const rows=max(1,Math.round((h-.15)/.42)),gap=(h-.1)/rows;
   for(let r=0;r<=rows;r++){const f=.15+r*gap;if(r)use(style),B(0,f-.02,0,l-.06,.035,t,tone);
    if(r===rows&&h>1.3&&style!=='metal')break;
    for(let a=-l/2+.12;a<l/2-.1;){
     if(rnd()<chaos){a+=rnd(.15,.5+chaos);continue;}
     const g=pick(r),top=r===rows,deep=top?rnd(-.08,.08):t*.25;
     if(typeof g[0]==='string'){const b=c.size(g[0]),k=g[1],wide=(b[3]-b[0])*k;if(b[4]*k>gap-.06&&!top){a+=.05;continue;}
      if(a+wide>l/2-.05)break;c.good(g[0],x+(long?a+wide/2:deep),f,z2+(long?deep:-(a+wide/2)),(long?0:PI/2)+rnd(-.2,.2),k,0,0,g[2]??0xffffff);a+=wide+.05;}
     else{const [gw,gh,gd,c1,c2]=g,tip=rnd()<.06+chaos*.2;use('glaze');B(a+gw/2,f+(tip?gd:gh)/2,deep,gw,tip?gd:gh,tip?gh:gd,c1,{plain:true,yaw:rnd(-.08,.08)});if(!tip)B(a+gw/2,f+gh*.55,deep+(gd/2+.003),gw*.8,gh*.34,.006,c2,{plain:true});a+=gw+rnd(.01,.05);}
    }
   }
   use();
  };
  c.carton=cs=>()=>[rnd(.12,.26),rnd(.14,.3),rnd(.12,.2),choose(cs),choose([0xf0ead8,0x2a2c30,0xe8c14a])];
  c.mix2=(a,b,p)=>r=>rnd()<p?a(r):b(r);c.of=l=>()=>choose(l);
  // Goods swept off the shelves.
  c.spill=(u,v,r,n,pick)=>{for(let i=0;i<n;i++){const a=u+rnd(-r,r),b=v+rnd(-r,r),g=pick(0);if(typeof g[0]==='string')c.good(g[0],a,F+.02,b,rnd(0,6.28),g[1],rnd()<.5?PI/2:0,0,g[2]??0xffffff);else{use('glaze');y.box(a,F+g[2]/2,b,g[0],g[2],g[1],g[3],{plain:true,yaw:rnd(0,6)});}}use();};
  // Shop window: sill, broken panes left in the frame, glass on the floor.
  c.front=(u,v,w=3.2,yaw=0,side=1)=>{
   const keep=y.root.clone?.();if(yaw&&real)y.root.multiply(new T.Matrix4().makeRotationY(yaw).setPosition(u,0,v));const a=yaw?0:u,b=yaw?0:v;
   use('stone');y.box(a,.3,b,w,.5,.3,0x7a7066);use('metal');y.box(a,.57,b,w+.1,.06,.38,0xb8ad9a);
   for(const s of [-1,1])y.box(a+s*w/2,.78,b,.05,.42,.06,iron);y.box(a,.98,b,w+.04,.045,.06,iron);
   for(let i=0;i<w/.46;i++)if(rnd()<.75){const h=rnd(.08,.36);y.box(a-w/2+.2+i*.46,.6+h/2,b,rnd(.16,.4),h,.016,0x8fa9b2,{roll:rnd(-.3,.3)});}
   if(yaw&&real)y.root.copy(keep);
   use();c.mark('glass',yaw?u+side*.7:u+rnd(-.6,.6),yaw?v+rnd(-.6,.6):v+side*rnd(.5,.8),1.8);if(yaw)c.S(u,v,.2,w/2);else c.S(u,v,w/2,.2);
  };
  // Roller shutter hanging in an opening, down to height `open`.
  c.shutter=(u,v,w,h,open,torn=false)=>{use('metal');y.box(u,h+.12,v,w+.1,.26,.24,0x5f6468);for(let f=h-.07,i=0;f>open;f-=.15,i++)y.box(u+(torn&&f<open+.7?rnd(-.05,.05):0),f,v,w,.135,.03,i%2?0x8b9094:0x7b8084,{plain:true,roll:torn&&f<open+.7?rnd(-.05,.05):0,pitch:torn&&f<open+.5?.35:0});y.box(u,open,v,w,.07,.06,0x43474a);use();};
  c.man=(u,v,yaw,top,low,lying=false)=>{
   if(!real)return;const keep=y.root.clone(),skin=0xd9cbbb,m=new T.Matrix4().makeRotationY(yaw).setPosition(u,lying?.2:0,v);if(lying)m.multiply(new T.Matrix4().makeRotationX(-PI/2));y.root.multiply(m);
   use('metal');if(!lying)y.cyl(0,F,0,.3,.29,.03,0xa8adb0,20);use('linen');
   for(const s of [-1,1]){y.tube([s*.1,.1,s*.04],[s*.11,.95,0],.062,.095,low,10);use('glaze');y.box(s*.1,.1,s*.04+.05,.1,.08,.24,0x1d1a18);use('linen');}
   y.geo(R?R.lathe([[0,0],[.19,0],[.2,.1],[.165,.3],[.21,.52],[.215,.6],[.12,.68],[.07,.7],[0,.7]],16):boxGeo,0,.86,0,1,1,.66,top);
   for(const s of [-1,1]){y.tube([s*.21,1.46,0],[s*.29,1.14,.02],.062,.05,top,8);y.tube([s*.29,1.14,.02],[s*.27,.88,.13],.05,.036,top,8);}
   use('glaze');y.cyl(0,1.54,0,.05,.05,.12,skin,10);y.ball(0,1.75,.01,.095,.13,.11,skin);for(const s of [-1,1])y.ball(s*.27,.84,.14,.035,.06,.045,skin);
   y.root.copy(keep);use();
  };
  c.exit=(u,h,v,yaw=0)=>{c.sign('EXIT',u,h,v,.95,'#0c3d24',{glow:1.5,yaw,tall:.42,fg:'#b9ffd2'});c.lamp(u+(yaw?.6:0),v+(yaw?0:.6),h,3.4,.35,[.15,1,.45]);};
  return c;
 }
 const zones=[],zone=(name,o,fn)=>zones.push({name,o,fn});
 const cloths=[0x3a4a5e,0x7d2f3a,0xb9a98c,0x2f4d3a,0x26262a,0x8c5a34,0x9aa0a4,0x5e3a55],bright=[0xd9423a,0x3a7fd9,0xf0c23a,0x4fae5a,0xe07ab8,0xf0ece0],paper=[0x7c352c,0x35566e,0xb09450,0x4f6b4a,0xcfc5ae,0x2c2f3a,0x8a5a34,0x5b3550];
 const WARM=[1,.68,.36],COOL=[.72,.88,1],AMBER=[1,.52,.2],BLUE=[.3,.5,1],PINK=[1,.35,.7];
 const Q=new T.Matrix4();
 // A row of upper shops shares its back wall at -20.7 and its front at -7,
 // the coordinates every shop below is drawn in.
 const backWall=(c,w,col,wins=[])=>{ // windows: [u,width] at sill 1.5 .. 3.5
  const {y,use}=c,h=4.6,T0=1.5,T1=3.5;let a=-w/2;use('plaster');
  const seg=(p,q,b,t)=>{if(q-p>.02)y.box((p+q)/2,(b+t)/2,-20.9,q-p,t-b,.4,col,{plain:true});};
  for(const [u,l] of [...wins].sort((p,q)=>p[0]-q[0])){seg(a,u-l/2,0,h);seg(u-l/2,u+l/2,0,T0);seg(u-l/2,u+l/2,T1,h);a=u+l/2;
   use('metal');for(const s of [-1,0,1])y.box(u+s*l/2,(T0+T1)/2,-20.9,.07,T1-T0,.1,0x3a4046);for(const q of [T0,(T0+T1)/2,T1])y.box(u,q,-20.9,l,.07,.1,0x3a4046);
   use('glaze');for(let k=0;k<4;k++)if(rnd()<.6)y.box(u-l/2+(k+.5)*l/4,T0+.3+rnd(0,.4),-20.95,l/4,.5+rnd(0,.7),.02,0x54707e,{plain:true});use('stone');y.box(u,T0-.05,-20.62,l+.2,.08,.24,0xb8ad9a);use('plaster');
   if(c.window)c.window(u,l);}
  seg(a,w/2,0,h);use('metal');y.box(0,h+.03,-20.9,w,.1,.5,0x4c433d);use('stone');y.box(0,.17,-20.66,w,.24,.05,0x4a4038);use();
 };

 // ================= Upper floor, north =================
 zone('cinema',[-40.5,HF,-13],c=>{const {y,use,S,puffy,th,good,mark,screen,put}=c;
  c.slab(0,-13.9,19,13.8,0x4a2630,'carpet');backWall(c,19,0x3a2730);
  c.tiles(-.5,-5,18.2,4,1.98,'terrazzo',(i,j)=>(i+j)%2?0x5a2a30:0x8f7f70);use('plaster');y.box(-9.3,2.3,-12,.4,4.6,18,0x3a2730,{plain:true});use('metal');y.box(-9.3,4.63,-12,.5,.1,18,0x4c433d);use('stone');y.box(-9.07,.17,-12,.05,.24,18,0x4a4038);for(const [i,v] of [[1,-5.6],[6,-4.1]])c.poster(i,-9.08,1.9,v,1.1,PI/2);c.lamp(-8.4,-4.8,2.6,5,.7,AMBER);
  use();y.box(0,2.75,-20.64,12.2,3.7,.05,dark);screen('film',0,2.75,-20.58,11.6,3.3);c.lamp(0,-18.6,2.4,8,1.1,[.62,.74,1]);c.sign('CINEMA 4',0,5.05,-20.5,6,'#1f2f52');
  use('velvet');for(const s of [-1,1])for(let i=0;i<9;i++)y.box(s*(6.25+i*.16),2.35,-20.5+.07*(i%2),.17,4.3,.14,0x6d1a20,{shade:i%2?1.1:.7});y.box(0,4.5,-20.45,15,.42,.2,0x7d1f27);
  use('wood',0);y.box(0,.2,-20.1,14.4,.3,1,0x3a2a20);
  // Rows on carpeted steps, more seats than the old hall, a few thrown over.
  let k=0;const seat=(u,v)=>{const col=k%3?0x8a1f28:0x7b1b24,torn=k%11===6;use('velvet');
   if(k%7===3)puffy(u,.66,v+.1,.72,.62,.2,col,{pitch:.2});else puffy(u,.45,v-.02,.74,.25,.68,torn?0xb79a62:col);
   puffy(u,.93,v+.36,.76,.92,.24,col,{pitch:torn?.6:.17});if(!torn)puffy(u,1.32,v+.42,.6,.24,.22,col,{pitch:.17,shade:.85});
   use('metal');for(const s of [-1,1])y.box(u+s*.45,.36,v+.08,.05,.62,.5,iron);y.box(u,.24,v+.1,.8,.06,.3,iron);use('worn',2);for(const s of [-1,1])y.box(u+s*.45,.69,v,.1,.05,.58,0x3a2418);
   if(k%4===1){use();y.cyl(u+.45,.71,v-.16,.05,.065,.16,k%8===1?red:0xe6dfce,10);}k++;};
  for(let r=0;r<4;r++){for(let i=-6;i<=6;i++)if(abs(i)>0&&!(r===3&&i>4))seat(i*1.12,-16.6+r*2);for(const s of [-1,1])S(s*3.92,-16.5+r*2,3.2,.42);}
  for(let r=0;r<5;r++)for(const s of [-1,1])y.box(s*.52,F+.03,-17.4+r*2,.05,.03,.3,0xffb45a,{lit:true,shade:1.1});
  for(const v of [-18,-14.5,-11])c.cone(-9,2.12,v,1);
  for(const v of [-18,-14.5,-11])for(const s of [-1,1]){c.lamp(s*8.2,v,2,3.4,.5,AMBER);if(s<0){use('metal');y.box(-9.22,1.9,v,.12,.34,.2,brass);y.ball(-9.1,2.12,v,.08,.1,.1,0xffb060,{lit:true,shade:1.5});}}
  // The projector still throws its cone over the seats.
  use('metal');y.box(3,1.7,-7.55,.9,.5,.6,iron);y.cyl(3,1.62,-7.95,.11,.11,.2,0x6a7074,12,{pitch:-PI/2});y.box(3,.85,-7.5,.12,1.7,.12,iron);S(3,-7.5,.45,.3,'');
  c.projector=[3,1.75,-8.1];
  use('glaze');y.cyl(-3.2,F,-8.3,.16,.22,.34,red,14,{roll:1.4});for(let i=0;i<60;i++)y.ball(-3+rnd(-.5,1.5),F+.03,-8.2+rnd(-.7,.7),.03,.025,.03,0xf2e2b0);
  // Foyer: popcorn machine and counter, ticket machines, posters.
  const pv=-4.4;use('worn');y.box(-6.6,.5,pv,3.4,.9,.8,0x6a2320);use('stone');y.box(-6.6,.98,pv,3.6,.07,.95,0xd3cbbb);S(-6.6,pv,1.75,.45,'Theke','kitchen');
  use('metal');for(const a of [-1,1])for(const b of [-1,1])y.box(-7.4+a*.36,1.5,pv+b*.26,.04,1,.04,0xc24a34);y.box(-7.4,2.05,pv,.86,.2,.66,0xb3231f);y.box(-7.4,1.04,pv,.8,.06,.6,0xc9a24a);for(let i=0;i<70;i++)y.ball(-7.4+rnd(-.33,.33),1.1+rnd(0,.24),pv+rnd(-.23,.23),.035,.03,.035,0xf4e3ad);y.box(-7.4,1.92,pv,.5,.04,.3,0xffd890,{lit:true,shade:1.6});c.lamp(-7,-3.4,1.8,3.6,.8,WARM);
  th('register',-5.4,1.02,pv,0,.8);for(let i=0;i<4;i++){use();y.cyl(-6.6+i*.16,1.02,pv+.2,.05,.07,.17,i%2?red:0xe9e2d2,10);}
  for(const u of [4,5.1,7.2])put('ticket',u,-4.6),S(u,-4.6,.36,.46,u<5?'Automat':'','shelf');
  c.sign('NOW SHOWING',-6.6,3.35,-6.85,4,'#101318',{glow:1.1,tall:.6});
  c.wall(-5.6,-7,7.8,.3,1.15);c.wall(6.2,-7,6.6,.3,1.15);c.wallS(-5.6,-7,3.9,.15);c.wallS(6.2,-7,3.3,.15);c.exit(8.4,2.5,-20.5);
  // More ushers' rope than visitors.
  use('metal');for(const [u,v] of [[-1.6,-5.4],[-1.6,-4],[1.4,-5.2],[1.9,-3.9]]){y.cyl(u,F,v,.16,.14,.04,brass,14);y.cyl(u,F,v,.025,.025,.95,brass,8);y.ball(u,1.02,v,.045,.045,.045,brass);}
  use('velvet');for(const [a,b] of [[[-1.6,.92,-5.4],[-1.6,.6,-4.7]],[[-1.6,.6,-4.7],[-1.6,.92,-4]],[[1.4,.92,-5.2],[1.65,.1,-4.5]]])y.tube(a,b,.03,.03,0x8a1f28,6);
  mark('pool',0,-12.9,1.6);mark('drag',.3,-10.6,2.4,PI/2);mark('papers',-2,-4,1.2);mark('dirt',5,-10,3);mark('drops',2.4,-6.6,1.4);
  c.loot(0,-9);c.loot(8.2,-19.2);c.spot(-6.6,-3.4,2.2);c.spot(0,-17.4,2.4,0xa8c0ff);
 });
 zone('fashion',[-21.5,HF,-13],c=>{const {y,use,S,soft,puffy,th,put,mark}=c;
  c.window=(u)=>c.sky?.(u);c.slab(0,-14,19,13.8,0xa8917c,'carpet');backWall(c,19,0xb79f92,[[-7.2,3],[7.2,3]]);c.sign('FASHION',0,3.95,-20.6,5,'#6d2c3a');
  for(const u of [-3.6,-1.8,0,1.8,3.6]){th('cubes',u,F,-20.4,-PI/2,1.12);use('linen');for(let r=0;r<3;r++)for(let q=-1;q<2;q++)if(rnd()<.7)for(let i=0;i<3;i++)soft(u+q*.38,.68+r*.42+i*.065,-20.35,.28,.075,.26,choose(cloths));}
  for(const [u,v] of [[-6,-16.6],[1,-16.6],[-6,-12],[1,-12],[6.4,-12]]){
   use('metal');y.tube([u-1.3,1.5,v],[u+1.3,1.5,v],.022,.022,0x9ca3a6,8);for(const s of [-1,1]){y.tube([u+s*1.25,.05,v],[u+s*1.25,1.5,v],.022,.022,0x9ca3a6,8);y.box(u+s*1.25,.07,v,.05,.05,.62,0x9ca3a6);}
   for(let i=0;i<13;i++){if(rnd()<.2)continue;const a=u-1.12+i*.185,l=rnd(.72,.98);use('linen');y.geo(R?R.garment:boxGeo,a,1.43-l/2,v,.105,l,.52,choose(cloths),{yaw:rnd(-.16,.16)});}
   S(u,v,1.35,.3);
   for(let i=0;i<4;i++)y.geo(R?R.quilt:boxGeo,u+rnd(-1.5,1.5),F+.06,v+rnd(.5,1.4),rnd(.45,.8),.09,rnd(.4,.6),choose(cloths),{yaw:rnd(0,6)});
  }
  for(const [u,v,a,p,q] of [[-2.8,-8.6,.5,0x7d2f3a,0x24282e],[-1.2,-8.9,.9,0x2b4a6a,0x4a3a2c],[3.4,-14.3,.2,0xc4a24a,0x26262a],[-8.3,-9,.3,0x3e5b46,0x2a2a30]]){c.man(u,v,a,p,q);S(u,v,.3,.3);}
  c.man(4.4,-9.4,1.2,0x9a8a78,0x33363c,true);
  // Changing rooms: three cabins, curtains half drawn, one from the inside.
  for(let i=0;i<3;i++){const u=5.3+i*1.55,v=-17.2;use('worn',1);y.box(u-.78,.95,v,.05,1.8,1.5,0x8f765c);use('metal');y.tube([u-.78,1.9,v+.75],[u+.78,1.9,v+.75],.018,.018,brass,6);use('velvet');const n=[7,3,8][i];for(let q=0;q<n;q++)y.box(u-.7+q*.17,1,v+.75+.035*(q%2),.17,1.72,.05,0x5b2433,{shade:q%2?1.1:.75});use('worn',0);y.box(u,.45,v-.55,1.3,.06,.35,0x7a5a3c);c.good('mirror',u+.1,1,v-.72,0,1.2);}
  use('worn',1);y.box(9.15,.95,-17.2,.05,1.8,1.5,0x8f765c);S(7.4,-17.3,2.3,.8,'Umkleide','cloth');mark('drops',7.2,-15.8,1.6);mark('pool',8.2,-15.6,1.2);
  put('checkout',-7.2,-9.2,0);S(-7.2,-9.2,1.3,.6,'Kasse','kitchen');put('lounge',7.6,-9.4,-.4);S(7.6,-9.4,.4,.4,'');
  for(const [n,u,v,a,k] of [['suitcase',8.6,-19.9,.2,.9],['suitcase',7.6,-19.7,-.3,.75],['hat',4.8,-19.8,.4,1.1],['boots',-8.4,-14.4,0,.9]])th(n,u,F,v,a,k);
  use('stone');y.cyl(4,F,-19.6,.5,.44,.6,0x8f8474,16);puffy(4,.72,-19.6,.9,.18,.9,0x6d2c3a);S(4,-19.6,.45,.45,'');
  c.wall(9.5,-13.8,.3,13.8,1.15);c.wallS(9.5,-13.8,.15,6.9);c.wall(-9.5,-13.8,.3,13.8,1.15);c.wallS(-9.5,-13.8,.15,6.9);
  for(const s of [-1,1])c.front(s*6.2,-7,5.6);
  c.tube(-6,3.4,-20.55,2.4,0);c.lamp(-5,-17,2.6,8,1.1,WARM);c.lamp(4,-11,2.6,7,.8,WARM,1);c.spot(0,-13,2.8);c.loot(0,-18.8);c.loot(-8.4,-18);
  mark('papers',.4,-9.8,1.2);mark('dirt',-3,-14,2.6);
 });
 zone('books',[-4.5,HF,-13],c=>{const {y,use,S,th,put,mark}=c;
  c.planks(0,-14,15,13.8,0x7a5236);backWall(c,15,0x86654a,[[-5.4,2.6],[5.4,2.6]]);c.sign('BOOKS',0,3.95,-20.6,4.2,'#5a4326');
  for(const u of [-5.2,-2.4,.4,3.2]){
   S(u,-14.4,.35,3);use('worn',1);const w=0x6d4a30;
   for(const s of [-1,0,1])y.box(u,.72,-14.4+s*2.97,.7,1.36,.06,w);y.box(u-.02,.72,-14.4,.04,1.36,5.9,w,{shade:.7});use('worn',2);
   for(let r=0;r<4;r++)y.box(u,.09+r*.44,-14.4,.7,.045,5.94,w);
   use('linen');for(let r=0;r<3;r++)for(let a=-2.88;a<2.86;){if(abs(a)<.07){a=.08;continue;}if(rnd()<.05){a+=rnd(.1,.5);continue;}const w2=rnd(.035,.085),h=rnd(.24,.35),lean=rnd()<.05?.22:0;y.box(u+.2+rnd(-.03,.02),.115+r*.44+h/2,-14.4+a+w2/2,.2,h,w2,choose(paper),{plain:true,pitch:lean,shade:rnd(.8,1.15)});a+=w2+.004+lean*.4;}
   for(let i=0;i<7;i++){const a=rnd(-2.6,2.6);for(let q=0;q<1+i%4;q++)y.box(u+rnd(-.15,.15),1.45+q*.05,-14.4+a,.2,.045,.27,choose(paper),{plain:true,yaw:rnd(-.4,.4)});}
  }
  use('linen');for(let i=0;i<46;i++){const u=i<18?6+rnd(-1.1,1.1):rnd(-7,7),v=i<18?-12.6+rnd(-1,1):rnd(-20,-8);if([-5.2,-2.4,.4,3.2].some(q=>abs(u-q)<.5)&&v<-11.2&&v>-17.6)continue;y.box(u,F+.025+(i<9?i*.012:0),v,.2,.045,.28,choose(paper),{plain:true,yaw:rnd(0,6)});}
  // A case that fell against the wall.
  th('bookcase',6.3,F+.2,-15.6,-PI/2,1,0,.42);S(6.2,-15.6,.75,.8);
  th('oakchair',-5.8,F,-19.2,.4,1);S(-5.8,-19.2,.4,.45,'');th('side',-4.8,F,-19.6,.1,.95);c.good('tea',-4.8,F+c.tall('side')*.95,-19.6,.4,.6);
  put('wing',4.8,-19,-.35);S(4.8,-19,.44,.44,'');put('beige',2.6,-19.2,.3);S(2.6,-19.2,.5,.4,'');put('bouquet',3.7,-19.8);th('chalkboard',5.6,F,-8.6,.3,.8);S(5.6,-8.6,.35,.3,'');
  put('checkout',-4.6,-8.9,0);S(-4.6,-8.9,1.3,.6,'Kasse','kitchen');
  c.wall(7.5,-13.8,.3,13.8,1.15);c.wallS(7.5,-13.8,.15,6.9);for(const s of [-1,1])c.front(s*4.9,-7,4.4);
  use('metal');y.cyl(-1,2.2,-20.4,.05,.05,.5,brass,8);c.lamp(-5.4,-18.8,2,5.4,1.2,AMBER);c.lamp(2,-12,2.4,6,.5,WARM,1);c.spot(-4,-18.6,2.3);
  c.loot(5.4,-17.8);mark('pool',-2.6,-9.4,1.6);mark('drag',-1.9,-10.8,2.2,1.9);mark('papers',2,-10,1.4);mark('dirt',-5,-11,2);
 });
 zone('guns',[10.5,HF,-13],c=>{const {y,use,S,th,good,mark}=c;
  c.planks(0,-14,15,13.8,0x8a6a48);backWall(c,15,0x6f6a58);c.sign('SPORT & GUNS',0,4,-20.55,6.6,'#3a4a2c');
  use('worn',0);y.box(0,2.2,-20.6,11.6,2.3,.06,0x9a8262);for(let i=0;i<9;i++)y.box(0,1.2+i*.25,-20.56,11.6,.03,.03,0x5b4632,{plain:true});
  for(let i=0;i<8;i++)if(i!==3&&i!==6)th('hunting',-4.6+i*1.3,1.5+(i%2)*.62,-20.48,0,1.35,0,.06);th('dartboard',-.7,2.3,-20.5,0,1.3);for(const u of [4.6,5.3])th('lifejacket',u,1.4,-20.5,0,1);th('ladder',-6.6,F,-20.2,0,1,-.12);
  // Smashed cabinet: every second pane gone, pistols and cartridge boxes left.
  use('worn');y.box(-.4,.3,-17.2,7,.5,.78,0x4a3526);use('metal');for(const s of [-1,-.33,.33,1])for(const t of [-1,1])y.box(-.4+s*3.48,.77,-17.2+t*.38,.045,.46,.045,iron);for(const s of [-1,1])y.box(-.4,1,-17.2+s*.39,7.04,.045,.045,0x77797a);
  use('glaze');y.box(-.4,.57,-17.2,6.9,.03,.72,0x3c4a50);for(const [u,w] of [[-2.7,2.2]])y.box(u,1,-17.2,w,.014,.74,0x7f9aa3);for(let i=0;i<9;i++)y.box(-1.3+rnd(-.2,4.2),.6+rnd(0,.03),-17.2+rnd(-.3,.3),rnd(.1,.3),.012,rnd(.08,.2),0x9fb8c0,{plain:true,yaw:rnd(0,3)});
  S(-.4,-17.2,3.5,.4,'Vitrine','crate');for(let i=0;i<4;i++)good('pistol',-3+i*1.5,.6,-17.2,rnd(-.3,.3),1,-PI/2);th('register',3.9,1.0,-16.2,.6,.8);
  const amm=[0x4d5a42,0x6b5b45,0xc7662a,0x9b2f24];use('glaze');for(let i=0;i<34;i++)y.box(rnd(-3.6,3),F+.04,-15.9+rnd(-.5,1.4),.14,.07,.1,choose(amm),{plain:true,yaw:rnd(0,6)});use('metal');for(let i=0;i<50;i++)y.cyl(rnd(-3.6,3),F+.012,-15.6+rnd(-.6,1.2),.008,.008,.05,brass,5,{pitch:PI/2,yaw:rnd(0,6)});
  mark('glass',0,-16.2,2);mark('glass',2.4,-16.3,1.7);
  c.shelf(-6.4,-13,.7,4.6,1.2,c.mix2(c.of([['ammo',1],['jerrycan',.75],['medbox',.55],['boots',.6],['hat',1]]),c.carton(amm),.4),'metal',0x4b5148);
  c.shelf(-2.6,-12.2,3.6,.7,1.2,c.mix2(c.of([['football',.7],['amfootball',.8],['baseball',1.4],['boots',.6]]),c.carton([0x35506b,0x8a3b2a,0x4d5a42]),.6),'metal',0x4b5148);
  c.put('dome',4.3,-12.4,.5,F,.62);S(4.3,-12.4,.95,.95,'');th('campstool',2.4,F,-10.6,.4,1);th('campstool',5.6,F,-10.2,2.2,1);
  use('metal');y.cyl(1.2,F,-9.2,.27,.29,.6,0x5b6468,14);for(let i=0;i<5;i++)th('bat',1.2+rnd(-.1,.1),F+.12,-9.2+rnd(-.1,.1),i*1.3,1,.12);S(1.2,-9.2,.28,.28,'');
  th('armycrate',5.6,F,-19.4,.1,1);S(5.6,-19.4,.7,.35);th('jerrycan',6.6,F,-17.9,.5,1);
  // A shutter somebody cut open.
  c.wall(7.5,-13.8,.3,13.8,1.15);c.wallS(7.5,-13.8,.15,6.9);for(const s of [-1,1])c.front(s*4.9,-7,4.4);
  c.lamp(0,-18.6,2.5,8,1.1,COOL,1);c.lamp(4,-11,2.4,5,.7,AMBER);c.spot(0,-17,2.8);c.tube(-4,3.35,-20.5,2.2,1);c.tube(4,3.35,-20.5,2.2,1);
  c.loot(4.2,-18.9);mark('dirt',0,-10,3);mark('pool',2.6,-14.4,1.5);mark('steps',1.4,-12.7,2.2,.4);
 });
 zone('toys',[25.5,HF,-13],c=>{const {y,use,S,th,good,mark,put}=c;
  c.tiles(0,-14,15,13.8,.985,'stone',(i,j)=>[0x5d86a6,0xc9b25e,0xb7624e,0xcfc7b4][(i*3+j*5+(i*j)%3)%4]);backWall(c,15,0x7f9fb8,[[5.4,2.6]]);c.sign('TOYS',-.6,3.95,-20.6,4.2,'#7a2c6d',{k:1});
  const toys=c.mix2(c.of([['duck',.9],['duck',.6],['elephant',2],['football',.6],['gnome',.55],['console',.9],['cassette',1.2],['chess',.7],['amfootball',.8]]),c.carton(bright),.36);
  for(const [u,v] of [[-4,-17],[2.6,-17],[-4,-13.2]])c.shelf(u,v,4,.7,1.25,toys,'metal',0xb8483c);
  // This one was pushed over.
  use('metal');y.box(3.4,.42,-12.4,4,.06,1.25,0xb8483c,{roll:0,pitch:.34});y.box(1.42,.36,-12.4,.05,.7,1.25,0xb8483c,{pitch:.34});y.box(5.38,.36,-12.4,.05,.7,1.25,0xb8483c,{pitch:.34});S(3.4,-12.4,2,.55);c.spill(3.4,-11.1,1.5,26,toys);
  // Teddies: one giant, a family of small ones.
  const bear=(u,h0,v,s,fur,pale,turn=0)=>{if(!y.root.clone)return;const keep=y.root.clone();y.root.multiply(new T.Matrix4().compose(new T.Vector3(u,h0,v),new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),turn),new T.Vector3(s,s,s)));
   const b=(a,q,d,r,p,k,col=fur)=>y.ball(a,q,d,r,p,k,col);use('velvet');b(0,.95,0,.68,.85,.62);b(0,.9,.3,.46,.6,.42,pale);b(0,2.05,.06,.52,.48,.48);b(0,1.93,.46,.24,.19,.2,pale);
   for(const k of [-1,1]){b(k*.4,2.45,.02,.19,.19,.12);b(k*.4,2.45,.1,.11,.11,.07,pale);b(k*.72,1.25,.22,.22,.5,.24);b(k*.42,.28,.55,.27,.26,.5);b(k*.42,.3,1.03,.18,.19,.07,pale);}
   use('glaze');for(const k of [-1,1])b(k*.19,2.14,.47,.05,.055,.04,0x14100e);b(0,2.01,.65,.07,.05,.05,0x14100e);use('velvet');y.box(0,1.62,.5,.5,.12,.1,red);y.ball(0,1.62,.56,.08,.08,.06,red);y.root.copy(keep);use();};
  if(y.fine!==undefined&&y.chunks)bear(-.6,0,-19,1,0x9a6a3c,0xc79a68);S(-.6,-19,.8,.7);
  use('worn',0);y.box(5.4,.45,-18.2,2.6,.8,1.1,0x3f6f9a);S(5.4,-18.2,1.3,.55,'Kuscheltiere','cloth');
  if(y.chunks)for(let i=0;i<8;i++)bear(4.4+(i%4)*.66,.85,-18.45+(i>3?.55:0),.25,[0x9a6a3c,0xd9d2c4,0x6b4a34,0xc08a9a][i%4],[0xc79a68,0xf0ece0,0x9a7a5a,0xe6b8c4][i%4],rnd(-.4,.4));
  if(y.chunks)for(const [u,v,s,a] of [[-1.4,-10.4,.3,1.2],[5.6,-9,.26,-.6]])bear(u,0,v,s,0xd9d2c4,0xf0ece0,a);
  // Model cars on a road mat, building blocks, a train that ran off its rails.
  use('carpet');y.box(-1.2,F+.006,-9.4,2.6,.014,1.8,0x44654a,{plain:true});y.box(-1.2,F+.012,-9.4,2.4,.012,.32,0x33363a,{plain:true});
  const auto=(u,v,a,col)=>{if(!y.chunks)return;const keep=y.root.clone();y.root.multiply(new T.Matrix4().makeRotationY(a).setPosition(u,F+.02,v));use('glaze');y.box(0,.07,0,.13,.06,.3,col);y.box(0,.115,-.015,.11,.05,.15,0x1a2230);use('metal');for(const s of [-1,1])for(const t of [-1,1])y.cyl(s*.065+.01,.035,t*.09,.032,.032,.02,0x15161a,8,{roll:PI/2});y.root.copy(keep);};
  for(let i=0;i<9;i++)auto(-2.2+rnd(0,2.2),-9.4+rnd(-.8,.8),rnd(0,6),choose(bright));for(let i=0;i<6;i++)auto(6.2,-15+i*.42,PI/2+rnd(-.2,.2),bright[i]);
  use('glaze');for(let i=0;i<18;i++)y.box(-4.4+rnd(-1,1),F+.09+(i>12?.16:0),-10.2+rnd(-.8,.8),.16,.16,.16,choose(bright),{yaw:rnd(0,1.5)});
  for(const [n,u,v,k] of [['elephant',.6,-10.8,3],['chess',-5.8,-11.4,1],['gnome',-6.6,-20,1.2],['gnome',-6,-20.1,1],['duck',1.6,-9.2,1.2]])good(n,u,F,v,rnd(0,6),k);
  put('checkout',-5.4,-8.6,0);S(-5.4,-8.6,1.3,.6,'Kasse','kitchen');
  c.wall(7.5,-13.8,.3,13.8,1.15);c.wallS(7.5,-13.8,.15,6.9);for(const s of [-1,1])c.front(s*4.9,-7,4.4);
  c.lamp(-3,-15,2.5,7,.9,WARM);c.lamp(4,-17,2.5,6,.9,PINK,1);c.spot(-.6,-16.6,2.6,0xffb0d0);c.loot(1,-19.6);c.loot(6.4,-11);mark('drops',1.4,-10,1.5);mark('dirt',-2,-15,2.4);mark('drag',5.4,-10.4,1.8,.3);
 });
 zone('security',[41.5,HF,-13],c=>{const {y,use,S,th,good,mark,screen}=c;
  c.slab(0,-14,17,13.8,0x565c60,'concrete');backWall(c,17,0x5e666a);c.sign('SECURITY',-3.4,4.05,-20.55,4,'#20303a',{glow:1});
  // Wall of monitors over a desk.
  use('metal');y.box(-3.4,2.35,-20.55,6.2,2.2,.14,0x1c1f23);for(let r=0;r<2;r++)for(let i=0;i<5;i++)screen(['noise','film','noise','alert','off','film','noise','off','film','blue'][r*5+i],-5.8+i*1.2,2.85-r*.95,-20.46,1.06,.78);
  use('worn',0);y.box(-3.4,.76,-19.6,6.2,.06,1,0x5a5f63);use('metal');for(const s of [-1,0,1])y.box(-3.4+s*3,.4,-19.6,.06,.72,.9,iron);S(-3.4,-19.6,3.1,.5,'Funkgerät','kitchen');
  use('metal');for(let i=0;i<3;i++){y.box(-5.4+i*2,.84,-19.45,.7,.05,.24,0x2a2d31);y.box(-4.7+i*2,.88,-19.6,.12,.16,.1,0x15171a);y.cyl(-4.72+i*2,.96,-19.6,.012,.008,.2,0x15171a,5);}
  th('radio',-1,.79,-19.6,-.3,.9);good('laptop',-3.2,.79,-19.6,.2,.8);use();for(const [u,v] of [[-4.2,-19.3],[-2.4,-19.2]])y.cyl(u,.79,v,.045,.04,.1,0xe6dfce,10);
  for(const [u,v,a] of [[-4.6,-18.2,.3],[-1.8,-18,-.8]]){use('metal');y.cyl(u,F,v,.28,.26,.04,iron,12);y.cyl(u,F,v,.035,.035,.42,steel,8);use('leather');y.geo(R?R.pillow:boxGeo,u,.5,v,.5,.12,.5,0x25282c);y.geo(R?R.pillow:boxGeo,u+sin(a)*.22,.84,v+cos(a)*.22,.48,.5,.1,0x25282c,{yaw:a});}
  // Key board, lockers, first aid, an evidence shelf.
  use('worn');y.box(.6,1.9,-20.56,1.3,1,.06,0x6b5038);use('metal');for(let r=0;r<3;r++)for(let i=0;i<7;i++){if(rnd()<.3)continue;y.box(.1+i*.17,2.2-r*.3,-20.5,.02,.03,.03,brass);y.box(.1+i*.17,2.1-r*.3,-20.5,.035,.12,.012,i%3?0xc9a24a:0xb9bec2);}
  for(let i=0;i<5;i++){use('metal');y.box(3+i*.66,1,-20.3,.63,1.9,.55,0x4b5a63);y.box(3+i*.66+(i===2?.28:0),1,-20,(i===2?.05:.58),1.8,i===2?.5:.03,0x5d6f79);for(let k=0;k<3;k++)if(i!==2)y.box(3+i*.66,1.6+k*.06,-19.98,.3,.02,.02,iron);}S(4.3,-20.2,1.7,.35,'Spind','cloth');
  // Partition: the corridor for staff, red light only.
  c.wall(7,-16.4,.2,8.6,1.15,0x6a7074);c.wallS(7,-16.4,.1,4.3);c.wall(1.6,-12,5.4,.2,1.15,0x6a7074);c.wallS(1.6,-12,2.7,.1);
  c.shelf(3.6,-13,3.4,.7,1.9,c.mix2(c.of([['toolbox',.8],['bleach',.9],['jug',.9],['medbox',.6]]),c.carton([0x8a6a3a,0x9b8257]),.4),'metal',0x59636a,.35);
  th('extinguisher',7.6,F,-20.2,0,1);th('handtruck',7.7,F,-14,.6,1);S(7.7,-14,.4,.4,'');th('trashbag',7.6,F,-17,.4,1);
  c.lamp(7.6,-17,2,5,.9,[1,0,0],2);c.lamp(7.6,-10,2,5,.8,[1,0,0],2);c.tube(7.9,2.4,-20.6,.6,2);c.lamp(-3.4,-18.6,1.8,6.4,.9,[.5,.7,1]);c.lamp(-3,-11,2.4,6,.7,COOL,1);c.spot(-3.2,-18.4,2.1,0x9cc4ff);c.spot(7.6,-14,2,0xff3018);
  use('metal');y.box(-4,2.5,-8.2,1.2,.05,.3,0xdff1ff,{lit:true,shade:.6});
  c.wall(-4.8,-7,7.2,.3,1.15,0x6a7074);c.wallS(-4.8,-7,3.6,.15);c.wall(5.2,-7,6.6,.3,1.15,0x6a7074);c.wallS(5.2,-7,3.3,.15);c.poster(7,-2.6,1.4,-6.82,.8);
  c.loot(-6.4,-14);c.loot(5,-18.4);mark('pool',-5.6,-12.6,1.8);mark('drag',-4.2,-11.2,2.4,.7);mark('papers',-2.4,-16,1.3);mark('drops',1,-9,1.6);mark('dirt',4,-9.6,2.6);
 });
 // ================= Upper floor, west: food court and staff rooms =================
 zone('food',[-43.25,HF,-1],c=>{const {y,use,S,puffy,th,good,mark}=c; // u ±6.75, v ±15
  c.tiles(0,0,13.4,30,.8,'glaze',(i,j)=>(i+j)%2?0xd9d2c2:0x8e2f28);
  // West wall with a row of tall windows.
  const wins=[-11.6,-7.2,7.2,11.6];use('plaster');let a=-15;const seg=(p,q,b,t)=>y.box(-6.55,(b+t)/2,(p+q)/2,.4,t-b,q-p,0xcbb79c,{plain:true});
  for(const v of wins){seg(a,v-1.6,0,4.6);seg(v-1.6,v+1.6,0,1.2);seg(v-1.6,v+1.6,3.7,4.6);a=v+1.6;use('metal');for(const s of [-1,0,1])y.box(-6.55,2.45,v+s*1.6,.1,2.5,.07,0x3a4046);for(const q of [1.2,2.45,3.7])y.box(-6.55,q,v,.1,.07,3.2,0x3a4046);use('glaze');for(let k=0;k<3;k++)if(rnd()<.7)y.box(-6.6,1.6+rnd(0,.5),v-1+k,.02,.8+rnd(0,.8),.9,0x54707e,{plain:true});use('plaster');}
  seg(a,15,0,4.6);use('metal');y.box(-6.55,4.63,0,.5,.1,30,0x4c433d);use('stone');y.box(-6.32,.17,0,.05,.24,30,0x4a4038);
  // Kitchen block in the middle of the wall: DINER.
  use('metal');for(let i=0;i<30;i++)y.box(-3.92,.52,-4.35+i*.3,.03,.8,.2,i%2?0xb4babc:0x9a2c25);use('stone');y.box(-4.25,.98,0,.86,.07,9.2,0xd3cbbb);use('metal');y.box(-3.82,.98,0,.03,.08,9.22,0xb4babc);use('worn');y.box(-4.35,.5,0,.6,.9,9,0x4a3526);S(-4.25,0,.44,4.6,'Theke','kitchen');
  c.sign('PINE DINER',-6.3,3.5,0,5,'#7a231c',{yaw:PI/2});c.lamp(-4.6,0,2.6,6.5,1.2,WARM);
  use('metal');y.box(-6,.55,-2.4,.7,1,2,0x9aa1a5);y.box(-6,2.1,-2.4,.8,.3,2.2,0x8b9296);th('stove',-6,F,.2,PI/2,1.15);y.box(-6,.55,2.6,.7,1,2.6,0x9aa1a5);y.box(-6.2,1.7,2.6,.4,.05,2.6,0x9aa1a5);good('pot',-6,1.05,-2.8,1,1.2);good('pan',-6,1.05,-2,.4,1.2);good('kettle',-6,1.05,2,1,1);for(let i=0;i<4;i++)good(choose(['pot','cookware']),-6.2,1.73,1.8+i*.5,i,.9);S(-6,.2,.4,3.6,'Herd','kitchen');
  for(let i=0;i<4;i++){const v=-3.6+i*2.3;use('metal');y.cyl(-3,F,v,.24,.22,.04,0x9ca3a6,14);y.cyl(-3,F,v,.035,.035,.66,0x9ca3a6,8);if(i!==2){use('leather');puffy(-3,.75,v,.42,.14,.42,0x9b2a24);}}
  th('register',-4.25,1.02,-3.8,PI/2,.8);good('cake',-4.25,1.02,-1.8,0,1.1);good('croissant',-4.2,1.02,-.9,.4,1.1);good('croissant',-4.3,1.02,-.7,1.2,1.1);good('microwave',-4.4,1.02,3.8,PI/2,.55);
  const tray=(u,h,v,yaw=0)=>{use('glaze');y.box(u,h+.012,v,.44,.024,.32,choose([0x7a3b2a,0x35506b,0x4d5a42]),{yaw});use();y.cyl(u+.12,h+.02,v-.05,.035,.048,.14,choose([0xc23a2c,0xe9e2d2,0x3a7fa9]),10);if(rnd()<.7)good(choose(['buns','cake','croissant']),u-.08,h+.026,v+.02,rnd(0,3),.8);use('glaze');y.box(u+.02,h+.03,v+.1,.1,.012,.07,0xf0ece0,{plain:true,yaw:rnd(0,2)});};
  // Two booths by the windows, round tables with pushed back chairs elsewhere.
  for(const v of [-12.6,12.6])for(const u of [-3.4]){use('metal');y.cyl(u,F,v,.28,.26,.04,0x9ca3a6,18);y.cyl(u,.1,v,.05,.05,.68,0x9ca3a6,12);use('stone');y.box(u,.79,v,1.2,.05,.78,0xd3cbbb);
   for(const s of [-1,1]){use('metal');y.box(u+s*1.15,.17,v,.62,.22,1.16,iron);use('leather');puffy(u+s*1.1,.4,v,.62,.26,1.2,0x9b2a24);for(let i=0;i<4;i++)puffy(u+s*1.42,.86,v-.45+i*.3,.2,.84,.32,i%2?0xa22c26:0x92271f,{roll:-s*.1});}S(u,v,1.5,.6);tray(u-.2,.815,v);}
  const chair=(u,v,yaw,fallen)=>{if(!y.chunks)return;const keep=y.root.clone(),m=new T.Matrix4().makeRotationY(yaw).setPosition(u,fallen?.24:F,v);if(fallen)m.multiply(new T.Matrix4().makeRotationX(-PI/2));y.root.multiply(m);const w=(u*7+v*3|0)%3?0xc7742c:0x3c7f86;use('metal');for(const s of [-1,1])for(const t of [-1,1])y.tube([s*.19,0,t*.19],[s*.16,.44,t*.16],.013,.013,0x9ca3a6,6);use('glaze');y.box(0,.45,0,.42,.035,.42,w);y.box(0,.72,-.2,.4,.34,.03,w,{pitch:-.12});y.root.copy(keep);};
  let n=0;for(const [u,v] of [[.6,-12.4],[4,-10.6],[.4,-7.6],[4.2,-5.4],[1,5.6],[4.4,7.8],[.6,10.6],[4,13]]){const tip=n===3;
   use('metal');if(tip){y.cyl(u,.62,v,.62,.62,.04,0xe2dccd,20,{roll:PI/2-.12});y.tube([u+.05,.6,v],[u+.75,.4,v],.04,.04,0x9ca3a6,8);S(u+.3,v,.5,.6,'');}
   else{y.cyl(u,F,v,.3,.28,.04,0x9ca3a6,16);y.cyl(u,F,v,.04,.04,.7,0x9ca3a6,8);use('stone');y.cyl(u,.76,v,.62,.62,.04,n%2?0xe2dccd:0xc9b89a,22);S(u,v,.45,.45);tray(u-.2,.8,v+.1,rnd(0,1));if(n%2)tray(u+.22,.8,v-.2,rnd(0,2));}
   for(let k=0;k<4;k++){const g=k*PI/2+rnd(-.5,.5),r=rnd(.75,1.25);if(rnd()<.85)chair(u+sin(g)*r,v+cos(g)*r,g+PI+rnd(-.7,.7),rnd()<.3);}n++;}
  for(let i=0;i<9;i++){const u=rnd(-2,6),v=rnd(-14,14);use();y.cyl(u,F+.04,v,.035,.048,.14,choose([0xc23a2c,0xe9e2d2,0x3a7fa9]),9,{roll:PI/2,yaw:rnd(0,6)});}
  for(const v of [-15.4+1.1,14.2]){th('cans2',-1,F,v,0,.9);S(-1,v,.8,.26,'');}
  for(const v of [-9.6,9.6]){use('metal');y.box(-6.28,2.4,v,.08,.5,.14,brass);y.ball(-6.15,2.6,v,.09,.12,.09,0xffb060,{lit:true,shade:1.5});c.lamp(-5.2,v,2.4,5.6,.9,AMBER);c.cone(-6.1,2.6,v,1.2);}
  c.lamp(3,-8,2.8,6.5,.7,WARM,1);c.lamp(3,8,2.8,6.5,.8,WARM);c.spot(-2.6,-1,2.8);c.spot(2.6,8.6,2.8);
  c.loot(-1.2,6.8);c.loot(5.6,-13.2);mark('pool',2.4,2.6,2);mark('drag',3.9,1.7,2.6,.3);mark('steps',5.2,.4,2,.6);for(const [u,v] of [[1,-9],[3,-3],[-1.4,8.6],[2.4,12]])mark('dirt',u,v,2.4);mark('papers',4,3.4,1.3);mark('drops',-1.6,-6,1.5);
 });
 zone('staff',[-43.25,HF,24],c=>{const {y,use,S,th,good,mark}=c; // u ±6.75, v ±10: no daylight, red light only
  c.slab(0,0,13.4,20,0x4c5053,'concrete');use('concrete');y.box(-6.55,2.3,0,.4,4.6,20,0x565b5e,{plain:true});use('metal');y.box(-6.55,4.63,0,.5,.1,20,0x3a3d40);
  c.wall(0,-10,13.4,.3,1.15,0x6a7074);c.wallS(-1.6,-10,5.1,.15);
  c.wall(6.6,-1.4,.3,16.9,1.15,0x6a7074);c.wallS(6.6,-1.4,.15,8.45);c.wall(6.6,9.6,.3,.9,1.15,0x6a7074);c.wallS(6.6,9.6,.15,.4);c.wall(0,9.85,13.4,.3,.55,0x6a7074);
  c.poster(7,6.79,1,-7,.7,PI/2);
  const box=c.mix2(c.of([['carton',1],['carton',.8],['bleach',.9],['crate2',1]]),c.carton([0x8a6a3a,0x9b8257,0x7a6848]),.6);
  for(const v of [-7,-3.6])c.shelf(-2.6,v,5.6,.8,1.9,box,'metal',0x4b5a63,.3);c.shelf(-2.6,1,5.6,.8,1.9,box,'metal',0x4b5a63,.45);
  // Pallets, one stack collapsed over the aisle.
  const pallet=(u,v)=>{use('worn',0);for(let i=0;i<5;i++)y.box(u,F+.13,v-.5+i*.25,1.2,.025,.16,0x9a7a52);for(let i=0;i<3;i++)y.box(u-.5+i*.5,F+.06,v,.1,.1,1.1,0x7a5c3c);};
  for(const [u,v] of [[3,-7],[3.2,2.4],[-4.4,6]]){pallet(u,v);for(let r=0;r<3;r++)for(let i=0;i<2;i++)for(let j=0;j<2;j++)if(r<2||rnd()<.5)c.good('carton',u-.26+i*.52,F+.15+r*.36,v-.27+j*.54,rnd(-.06,.06),1.05);S(u,v,.62,.58);}
  for(let i=0;i<7;i++)good('carton',1+rnd(-1.2,1.2),F+(i>4?.3:0),5.6+rnd(-1,1),rnd(0,6),rnd(.8,1.1),i%3?0:PI/2);S(1,5.6,.9,.8);
  th('rack3',-5.4,F,8.8,0,.9);S(-5.4,8.8,1.1,.35);th('handtruck',4.6,F,-2.2,.7,1);S(4.6,-2.2,.4,.35,'');th('ladder',5.9,F,5,PI/2,1,-.2);th('toolbox',4.8,F,6.8,.4,1);th('generator',-5.2,F,3.6,.3,1);S(-5.2,3.6,.45,.35);
  // Pipes and a fuse box that sparks no more.
  use('metal');for(const h of [3.4,3.7,3.95])y.tube([-6.2,h,-9.8],[-6.2,h,9.8],.06,.06,h>3.8?0x8b3a30:0x7d868b,8);y.box(-6.26,1.7,-1.6,.14,1.1,.8,0x7d868b);y.box(-6.1,1.7,-2.2,.03,1.05,.75,0x6d767b,{yaw:.9});for(let i=0;i<8;i++)y.box(-6.17,1.4+(i>>1)*.18,-1.75+(i%2)*.3,.03,.07,.12,i===3?red:0x1c1f23);
  for(const v of [-6,2.6,8]){c.lamp(-5.4,v,2.6,5.4,1,[1,0,0],2);c.tube(-6.25,2.9,v,.7,2,'z');}c.lamp(5,-8.6,2.2,4,.5,[1,0,0],2);c.exit(-6.3,3.2,5.4,PI/2);
  c.loot(-5.6,-9);c.loot(5,8.4);c.spot(-5.2,2.6,2.4,0xff3018);c.spot(-5.2,-6,2.4,0xff3018);
  mark('pool',3.6,-4.4,2);mark('drag',4.6,-6.4,2.8,1.4);mark('drag',3.4,-.6,2.6,1.7);mark('drops',2.4,-3,1.8);mark('pool',.4,8.4,1.6);mark('dirt',0,-1,4);mark('dirt',3,6,3);mark('papers',1.6,-8.8,1.1);
 });
 // ================= Ground floor =================
 zone('electronics',[-22,0,12],c=>{const {y,use,S,th,good,mark,screen}=c; // u ±10, v 8..22
  c.slab(0,15,20,14,0x3d4650,'carpet');
  const table=(u,v,k)=>{use('worn',0);y.box(u,.6,v,1.7,.05,.72,0x8a6a4a);use('metal');for(const s of [-1,1])for(const t of [-1,1])y.box(u+s*.8,.32,v+t*.31,.045,.54,.045,iron);use('worn',0);y.box(u,.22,v,1.6,.03,.62,0x5b4634);
   const on=['noise','blue','noise','off','alert','film','noise','off','blue','noise'][k%10];
   if(k%5===4||k===1){th(k%2?'tv1':'tv2',u-.1,.625,v,.1,1.35);good('cassette',u+.62,.625,v,.3,1);}
   else{use('metal');y.box(u,.64,v-.05,.5,.03,.24,iron);y.box(u,.72,v-.07,.08,.16,.05,iron);y.box(u,1.17,v-.08,1.3,.78,.05,0x15171a);y.box(u,.8,v-.05,1.3,.025,.03,0x3a3d42);screen(on,u,1.18,v-.048,1.22,.69);if(on!=='off')c.lamp(u,v+.9,1,2.6,.75,on==='alert'?[1,.4,.2]:[.45,.65,1]);}
   good(choose(['console','boombox','carton','laptop','cassette']),u+rnd(-.3,.3),.24,v+.05,rnd(-.3,.3),.75);};
  for(const [v,n] of [[12.4,6],[16.4,5]]){for(let i=0;i<n;i++)table(-7.6+i*1.8,v,i+(v>14?5:0));S(-7.6+(n-1)*.9,v,n*.9,.35,'Fernseher','electro');}
  // The third row went over: sets face down, cables everywhere.
  for(let i=0;i<4;i++){const u=3.6+i*1.5,v=16.6+rnd(-.5,.7);use('metal');y.box(u,F+.16,v,1.3,.05,.78,0x15171a,{pitch:rnd(-.3,.1),yaw:rnd(-.7,.7)});}
  use('worn',0);y.box(5.4,.42,17.6,1.7,.05,.72,0x8a6a4a,{pitch:.9});S(5.4,17,1.8,.7);
  use('plain');for(let i=0;i<16;i++){let p=[rnd(-7,8),F+.02,rnd(10,20)];const col=choose([0x16181b,0x16181b,0x7a2320,0x2b4a6a]);let a=rnd(0,6);for(let k=0;k<7;k++){a+=rnd(-1,1);const q=[p[0]+cos(a)*.24,F+.02,p[2]+sin(a)*.24];y.tube(p,q,.012,.012,col,4);p=q;}}
  screen('noise',6.6,F+.32,13.6,.95,.55,.5);use('metal');y.box(6.57,F+.32,13.54,1.05,.64,.06,0x15171a,{yaw:.5});c.lamp(6.9,14.4,.5,2.6,.8,[.45,.65,1]);
  c.shelf(-9.2,15.2,.7,5.4,1.2,c.mix2(c.of([['console',.9],['boombox',.7],['cassette',1.2],['laptop',.6]]),c.carton([0x2a3038,0x35506b,0xd9d6cc,0x7a2c6d]),.4),'metal',0x59636a);
  c.put('checkout',7.4,10.4,PI);S(7.4,10.4,1.3,.6,'Kasse','kitchen');for(const [n,u,f,v,a,k] of [['boombox',-4,F,19.6,.4,1],['laptop',2.4,F,19,2,.8],['carton',8.6,F,19.6,.3,1.2],['carton',8.7,F+.41,19.5,.8,1],['carton',8.1,F,20.3,1,1],['handtruck',9.1,F,17,-.6,1]])th(n,u,f,v,a,k);S(8.5,19.8,.5,.6,'');
  c.wall(10,15,.3,14,1.15);c.wallS(10,15,.15,7);for(const s of [-1,1])c.front(s*6.6,8,6,0,-1);
  c.lamp(0,14,2.6,8,.8,COOL,1);c.spot(-3,14.4,2.4,0x90b0ff);c.spot(5,15,1.6,0x90b0ff);c.loot(8.4,14.2);c.loot(-9,20.4);mark('pool',.4,14.4,1.8);mark('drag',2,14,2.4,.2);mark('glass',4.6,15.4,1.7);mark('dirt',-4,18.6,3);mark('papers',-1,10,1.2);
  c.sign('ELECTRONICS',0,2.95,8,6,'#28384e',{glow:1.3,k:1,tall:.8});use('metal');for(const s of [-1,1])y.box(s*3.05,1.7,8,.09,3.4,.09,iron);S(-3.05,8,.1,.1,'');S(3.05,8,.1,.1,'');
 });
 zone('entrance',[0,0,12],c=>{const {y,use,S,th,put,mark}=c; // u ±12, v 8..22, doors at v=22
  c.tiles(0,15,24,14,1.87,'terrazzo',(i,j)=>(i+j)%2?0xbcb09e:0x8f8475);
  use('carpet');y.box(0,F+.008,19.4,6.4,.02,3.6,0x4c4844,{plain:true});for(let i=0;i<11;i++)y.box(-2.9+i*.58,F+.02,19.4,.05,.012,3.5,0x4a4644,{plain:true});
  // Inner doors: a frame, two wings, one torn off.
  use('metal');for(const u of [-3.6,-1.2,1.2,3.6])y.box(u,1.35,21.4,.1,2.7,.1,iron);y.box(0,2.72,21.4,7.4,.16,.16,iron);
  for(const [u,a] of [[-2.9,.9],[2.9,-1.2]]){y.box(u+sin(a)*.2,1.25,21+cos(a)*.1,.06,2.2,1.05,iron,{yaw:a});y.box(u+sin(a)*.2,1.25,21+cos(a)*.1,.02,2.05,.92,0x5f7a84,{yaw:a});}y.box(1.4,F+.05,17,1.1,.06,2.2,iron,{yaw:.5});y.box(1.4,F+.09,17,.9,.02,1.9,0x7f9aa3,{yaw:.5});mark('glass',1.2,18.4,2);mark('glass',-1.4,20.6,2);
  // Trolleys pushed into a barricade, sandbags, a rack of leaflets.
  for(const [u,v,a] of [[-4.6,18.4,.3],[-3.7,19,-.5],[4.4,18.3,1.2],[5,16.8,.2],[-5,16.8,-.9],[-9.6,12,.4]]){put('cart',u,v,a+PI/2);S(u,v,.42,.42,'');}
  put('cart',7.6,11.6,.8,.36,1,-PI/2);S(7.6,11.6,.5,.5,'');
  for(let i=0;i<3;i++)for(let k=0;k<6-i;k++){use('linen');y.geo(R?R.pillow:boxGeo,-10+k*.62+i*.3,F+.13+i*.2,19.4+rnd(-.04,.04),.66,.24,.36,0x8f8261,{yaw:rnd(-.08,.08)});}S(-8.5,19.4,1.9,.25,'');
  // Mall directory: a lit plan with a crowd of arrows.
  use('metal');y.box(7,1.1,15.6,1.9,2.1,.22,0x2a2f35);S(7,15.6,1,.2,'');c.sign('YOU ARE HERE',7,1.95,15.73,1.6,'#16344a',{glow:1.2,tall:.26});use();for(const [a,b,w,h,q] of [[-.5,1.3,.5,.5,0x7a2c6d],[.1,1.45,.5,.24,0x3a6b4c],[.6,1.3,.36,.5,0x8a5a2c],[-.1,.95,1.1,.2,0x35506b],[.1,1.18,.5,.2,0xb8a13a]])y.box(7+a,b,15.72,w,h,.02,q,{lit:true,shade:.55});c.lamp(7,16.6,1.6,3.6,.8,[.6,.8,1]);
  for(const [n,u,v,a,k] of [['seating',-8,14.6,PI,.95],['planter',-11.4,17.6,PI/2,1.2],['planter',11.4,17.6,PI/2,1.2],['suitcase',2.6,14.2,.3,.85],['suitcase',3.6,14.8,1.7,.7],['cans2',10.9,12,PI/2,.8],['wetfloor',-2.6,13,.5,1],['trashbag',10.6,20.4,.2,1],['trashbag',11.2,20,1.4,1.1]])th(n,u,F,v,a,k);S(-8,14.6,2,.36,'');S(-11.4,17.6,.25,.7,'');S(11.4,17.6,.25,.7,'');S(10.9,12,.26,.7,'');
  for(const [u,i] of [[-11.6,0],[11.6,4]]){use('metal');}
  c.exit(0,3.05,21.4);c.lamp(0,20,2.6,6,.5,[1,0,0],2);c.lamp(0,12,3,7,.7,COOL,1);c.spot(0,13,3);
  mark('leaves',-.6,19.6,3);mark('dirt',0,18.6,5);mark('pool',-2.2,14.2,2.1);mark('drag',-1.4,11.8,3,1.7);mark('steps',1.6,13,2.4,1.2);mark('papers',4.6,13.4,1.4);mark('leaves',4,20,2.2);
  c.loot(-10.4,20.6);
 });
 zone('pharmacy',[21.5,0,12],c=>{const {y,use,S,th,good,mark}=c; // u ±9.5
  c.tiles(0,15,19,14,1.2,'glaze',(i,j)=>(i+j)%2?0xc4cdc8:0xb3bdb9);
  const pills=()=>[rnd(.07,.16),rnd(.08,.2),rnd(.07,.12),0xeeeee8,choose([0x3f9f6a,0xc9463e,0x4a8fc0,0xe08a3a])],care=c.of([['bleach',.8],['cleaner',.8],['jug',.8],['medbox',.55],['boxed',1]]);
  c.shelf(-2.4,12.4,7,.7,1.15,c.mix2(care,pills,.2),'metal',0xd9dcd8,.25);c.shelf(-2.4,15.4,7,.7,1.15,c.mix2(care,pills,.2),'metal',0xd9dcd8,.62);c.shelf(-2.4,18.4,7,.7,1.15,pills,'metal',0xd9dcd8,.8);
  c.spill(-1.6,16.7,2.4,46,pills);c.spill(-3.4,13.8,2,18,pills);
  // Counter with a hatch, cooling cabinets behind it, still humming.
  use('worn');y.box(4.6,.52,15.4,.8,.94,6,0xd9dcd8);use('stone');y.box(4.6,1.02,15.4,.95,.07,6.2,0xe9ece6);S(4.6,15.4,.46,3.1,'Theke','medic');th('register',4.6,1.06,13.4,PI/2,.8);good('medbox',4.6,1.06,16.8,.4,.8);
  for(let i=0;i<3;i++){const v=11.4+i*2.2,u=8.9;use('metal');y.box(u,1.05,v,.8,2,1.9,0xe2e6e4);y.box(u-.42,1.1,v,.03,1.7,1.7,0x1c2a32);for(let r=0;r<4;r++){y.box(u-.42,.45+r*.44,v,.05,.02,1.66,0xb9c4c8);use('glaze');for(let k=0;k<8;k++)if(rnd()<[.7,.3,.5][i]){const h=rnd(.12,.26);y.box(u-.45,.46+r*.44+h/2,v-.7+k*.2,.06,h,.13,choose([0xeeeee8,0x4a8fc0,0xe08a3a,0x3f9f6a]),{plain:true});}use('metal');}y.box(u-.45,1.98,v,.05,.06,1.6,0xbfe6ff,{lit:true,shade:i===1?.2:1.5});if(i===0)y.box(u-.9,1.05,v-1,.8,1.8,.04,0xd2d8d6,{yaw:.3});if(i!==1)c.lamp(u-1.3,v,1.4,3.4,.9,[.65,.88,1]);}
  S(8.9,13.6,.45,3.2,'Kühlschrank','medic');
  y.box(-8.4,1.5,21.4,1.2,.36,.06,0x44d07a,{lit:true,shade:1.6});y.box(-8.4,1.5,21.4,.36,1.2,.06,0x44d07a,{lit:true,shade:1.6});c.lamp(-8,20.4,1.6,5,.9,[.2,1,.5]);
  th('wheelchair',-7.6,F,10.4,.7,1);S(-7.6,10.4,.4,.4,'');th('wheelchair',1.8,F+.42,10,.9,1,0,PI/2);th('crutches',-9.1,F,14,PI/2,1,-.15);th('crutches',-9.1,F,14.6,PI/2+.2,1,-.15);th('medbox',2.2,F,17.2,.5,1);th('extinguisher',9,F,8.6,0,1);
  // A bed frame dragged in as a sick bay.
  use('metal');y.box(6.8,.5,20.2,2,.05,.85,0xb9c0c3);for(const s of [-1,1])for(const t of [-1,1])y.box(6.8+s*.95,.28,20.2+t*.38,.04,.5,.04,0x9ca3a6);use('linen');y.geo(R?R.quilt:boxGeo,6.8,.62,20.2,1.9,.12,.86,0xc9d4d2);y.geo(R?R.pillow:boxGeo,6,.7,20.2,.4,.14,.6,0xe9ece6);S(6.8,20.2,1,.45,'Liege','medic');use('metal');y.cyl(8.1,F,20.4,.02,.02,1.9,0x9ca3a6,6);y.geo(R?R.pillow:boxGeo,8.1,1.75,20.4,.16,.26,.07,0x8a2320);
  c.wall(9.5,15,.3,14,1.15);c.wallS(9.5,15,.15,7);for(const s of [-1,1])c.front(s*6.3,8,5.6,0,-1);
  c.lamp(-2,13,2.6,7.5,.9,COOL);c.lamp(-2,19,2.6,6,.8,COOL,1);c.spot(-1,14,2.6,0xc8e4ff);c.spot(7.4,13,1.6,0xb0e4ff);c.loot(-4.2,20);c.loot(6.8,17.6);mark('pool',6.4,18.8,1.8);mark('drops',5.8,17.4,1.6);mark('drag',2.6,19.6,2.6,.2);mark('dirt',-6,12,2.6);
  c.sign('PHARMACY',0,2.95,8,5,'#1f5a3c',{glow:1.3,tall:.8});use('metal');for(const s of [-1,1])y.box(s*2.55,1.7,8,.09,3.4,.09,iron);S(-2.55,8,.1,.1,'');S(2.55,8,.1,.1,'');
 });
 zone('camp',[40.5,0,12],c=>{const {y,use,S,soft,puffy,th,good,put,mark}=c; // u ±9.5: the last ones to hold out
  c.slab(0,15,19,14,0x77736a,'concrete');
  for(let i=0;i<5;i++){const u=-7+i*2.3,col=[0x3d5a78,0x7a3b32,0x4c6b4e,0x6a5a3c,0x55506a][i];use('linen');soft(u,.2,19.6,1.06,.24,2.1,0x9a9484);y.geo(R?R.quilt:boxGeo,u+.03,.36,19.25+(i%2)*.2,1.16,.13,1.35,col,{yaw:i%2?.14:-.06});puffy(u-.05,.4,20.4,.66,.17,.4,0xd6d2c4,{yaw:rnd(-.3,.3)});}
  th('armycrate',6.6,F,12.4,PI/2,1.05);th('armycrate',6.6,F,13.6,PI/2,1.05);th('armycrate',6.6,F+c.tall('armycrate')*1.05,13,PI/2+.12,1);th('radio',6.6,F+c.tall('armycrate')*2.05,13,-.5,.95);S(6.6,13,.8,1.2);
  c.fire(-1.4,14.8);S(-1.4,14.8,.35,.35);c.lamp(-1.4,14.8,1.2,8,1.6,[1,.5,.18]);
  if(y.chunks)letters(y,'HELP',0,.09,10.9,1.5);
  for(const [n,u,v,a,k] of [['generator',8.4,17.6,.2,1],['jerrycan',8,18.6,.8,1],['jerrycan',8.3,18.9,2,1],['campstool',-3,14,.6,1],['campstool',0,15.8,2.6,1],['ammo',4.6,14.6,.4,1],['trashbag',-8.6,17.4,.4,1],['toolbox',3.4,10.4,.4,1],['crate1',-6.4,11.6,.2,1],['woodcrate',-8.8,15.4,PI/2,1],['tub',2.6,17.2,.4,1]])th(n,u,F,v,a,k);
  good('food',-3,F+c.tall('campstool'),14,.4,.8);good('pot',-.6,F,14.2,0,1);S(8.4,17.6,.45,.35,'');
  put('leather',-3.8,12.4,.06);S(-3.8,12.4,1.1,.46,'Sofa','cloth');put('wing',1.7,13.7,-PI/2-.2);S(1.7,13.7,.44,.44,'');
  // Washing on a line, tallies on the wall of a crate.
  use('metal');for(const u of [3,7])y.tube([u,F,9.6],[u,1.9,9.6],.025,.025,steel,6);y.tube([3,1.85,9.6],[7,1.85,9.6],.01,.01,0xd9d2c0,4);use('linen');for(let i=0;i<5;i++)y.geo(R?R.garment:boxGeo,3.5+i*.75,1.45,9.6,.5,.72,.08,cloths[i+1]);S(3,9.6,.06,.06,'');S(7,9.6,.06,.06,'');
  c.sign('STORAGE',-7,2.95,8,4,'#4a463c',{glow:.5,tall:.8});use('metal');for(const s of [-1,1])y.box(-7+s*2.05,1.7,8,.09,3.4,.09,iron);S(-9.05,8,.1,.1,'');S(-4.95,8,.1,.1,'');
  c.spot(-1.4,14.8,1.7,0xff8a3a);c.loot(2.2,14.9);c.loot(-8.2,20.4);mark('dirt',0,16.4,4);mark('papers',-5.6,14.6,1.3);
 });
 zone('arcade',[43,0,-9.5],c=>{const {y,use,S,th,mark,screen,put}=c; // u ±7, v ±6.5, open to the west
  c.slab(0,0,14,13,0x2a2440,'carpet');use();for(let i=0;i<34;i++)y.box(rnd(-6.6,6.6),F+.008,rnd(-6.2,6.2),rnd(.2,.7),.012,.05,choose([0xb8447a,0x3a8fb0,0xc9a24a]),{plain:true,yaw:rnd(0,3)});
  // Cabinets with their backs to the gallery wall, screens towards the camera.
  const cab=(u,v,col,look,fallen)=>{use('worn',1);if(fallen){y.box(u,.42,v,.72,.8,1.8,col,{yaw:.3});S(u,v,.5,.9,'Automat','electro');return;}
   y.box(u,.5,v,.72,1,.8,col);y.box(u,1.4,v-.18,.72,.9,.44,col);y.box(u,1.98,v-.02,.74,.28,.62,col,{shade:1.2});y.box(u,1.98,v+.3,.66,.2,.02,choose([0xffd070,0xff80c0,0x80d8ff]),{lit:true,shade:look==='off'?.1:1.3});use('metal');y.box(u,1.03,v+.22,.7,.05,.4,iron,{pitch:.18});for(let k=0;k<4;k++)y.cyl(u-.2+k*.12,1.05,v+.26,.022,.022,.03,bright[k],8);y.cyl(u-.26,1.05,v+.14,.012,.012,.1,0x9ca3a6,6);y.ball(u-.26,1.17,v+.14,.03,.03,.03,red);
   screen(look,u,1.46,v+.06,.56,.46);S(u,v,.37,.42,'Automat','electro');};
  const looks=['noise','film','blue','off','noise','alert'];for(let i=0;i<6;i++)cab(-5.4+i*1.15,-5.2,[0x7a2c6d,0x35506b,0x8a3b2a,0x2f5e46,0x5a4326,0x35306b][i],looks[i],false);
  for(let i=0;i<3;i++)cab(-3.4+i*1.15,.2,[0x35506b,0x7a2c2a,0x4a3a6b][i],['blue','off','noise'][i],false);cab(3.6,.8,0x35506b,'off',true);
  // Air hockey, a claw machine full of bears, a neon palm nobody asked for.
  use('worn',0);y.box(4.2,.72,-3.2,2.3,.14,1.25,0x35506b);use('glaze');y.box(4.2,.795,-3.2,2.1,.02,1.05,0xe9ecee);use('metal');for(const s of [-1,1])for(const t of [-1,1])y.box(4.2+s*1,.36,-3.2+t*.5,.1,.66,.1,iron);S(4.2,-3.2,1.15,.62,'');
  use('worn');y.box(-5.4,.45,3.4,1,.8,1,0xb3231f);use('metal');for(const s of [-1,1])for(const t of [-1,1])y.box(-5.4+s*.47,1.4,3.4+t*.47,.05,1.1,.05,0xc9a24a);y.box(-5.4,2.05,3.4,1.05,.22,1.05,0xb3231f);y.box(-5.4,1.92,3.4,.7,.03,.7,0xfff0c0,{lit:true,shade:1.6});use('velvet');for(let i=0;i<16;i++)y.ball(-5.4+rnd(-.34,.34),.95+rnd(0,.2),3.4+rnd(-.34,.34),.12,.12,.12,choose([0x9a6a3c,0xc08a9a,0x4a8fc0,0xd9d2c4]));S(-5.4,3.4,.5,.5,'Greifautomat','electro');c.lamp(-5.4,4.4,1.5,3.4,1,WARM);
  c.lamp(-2.6,-4,1.6,6,1,PINK);c.lamp(-2.2,1.4,1.4,4.6,.8,BLUE);c.lamp(4,-2,2.4,5,.7,[.5,.4,1],1);c.spot(-2.4,-3.6,1.8,0xff70b8);c.spot(-1.6,2,1.6,0x6088ff);
  for(const [n,u,v,a,k] of [['stool',-1,2.4,.4,.8],['stool',.6,1.8,1,.8],['trashbag',6.2,5.6,.3,1]])th(n,u,F,v,a,k);
  c.wall(0,6.5,14,.3,1.15);c.wallS(0,6.5,7,.15);c.wallS(6.95,0,.1,6.5);for(const v of [-4.4,4.8])c.front(-7,v,3.2,PI/2,-1);
  c.sign('ARCADE',-7,2.95,0,3.6,'#35206b',{glow:1.5,k:1,tall:.8,yaw:PI/2,fg:'#ffc8f0'});use('metal');for(const s of [-1,1])y.box(-7,1.7,s*1.9,.09,3.4,.09,iron);S(-7,-1.9,.1,.1,'');S(-7,1.9,.1,.1,'');
  c.loot(5.8,3.6);mark('pool',1.8,3.6,1.7);mark('drag',.4,3.9,2.2,.1);mark('dirt',-3,3.6,3);mark('glass',3.4,-1,1.4);
 });
 zone('living',[43,0,12.5],c=>{const {y,use,S,th,good,put,mark}=c; // u ±7, v ±7.5: showrooms of a furniture shop
  c.planks(0,0,14,15,0x9a7a56);
  const rug=(u,v,w,d,col,col2)=>{use('carpet');y.box(u,F+.012,v,w,.02,d,col2,{plain:true});y.box(u,F+.02,v,w-.3,.02,d-.3,col,{plain:true});};
  rug(-3.4,-4,3.6,3,0x35506b,0xb8a13a);put('couch',-3.4,-5.6,0);S(-3.4,-5.6,1.1,.5,'Sofa','cloth');th('coffee3',-3.4,F,-3.9,0,1);S(-3.4,-3.9,.7,.42,'');good('tea',-3.3,F+c.tall('coffee3'),-3.9,.2,.7);put('wing',-5.5,-3.9,PI/2);S(-5.5,-3.9,.42,.42,'');
  rug(3,-4,3.8,3,0x6d2c3a,0xc9b89a);th('dining',3,F,-4.1,0,1);S(3,-4.1,1.1,.68,'Tisch','kitchen');for(const [u,v,a,t] of [[2.2,-5.4,.1,0],[3.8,-5.2,-.2,0],[2.4,-2.8,PI,0],[4.4,-2.4,2.4,1]])put('chair',u,v,a,t?.2:F,1,t?-PI/2:0);
  rug(-3.2,3.6,3.4,3.4,0x4c6b4e,0xcfc5ae);th('gothicbed',-3.2,F,3.6,0,1);S(-3.2,3.6,.76,1.04,'Bett','cloth');use('linen');y.geo(R?R.quilt:boxGeo,-3.2,.62,3.9,1.5,.16,1.4,0x7a3b32);th('nightstand',-4.6,F,2.8,0,1);S(-4.6,2.8,.3,.24,'');th('commode',-5.9,F,5.6,PI/2,1);S(-5.9,5.6,.3,.6);
  put('leather',3.4,1.6,.1);S(3.4,1.6,1.1,.46,'Sofa','cloth');th('coffee1',3.2,F,3,PI/2,1);S(3.2,3,.6,.3,'');th('lowboard',3.4,F,5.6,PI,1);S(3.4,5.6,1.2,.28);th('tv1',3.2,F+c.tall('lowboard'),5.6,PI,1);put('cozy',-.6,-.4,.4);S(-.6,-.4,.9,.55,'Sofa','cloth');
  th('grandfather',6.3,F,-1.2,-PI/2,1);S(6.4,-1.2,.25,.34,'');put('palm',6.2,-6.4,1);put('palm',-6.2,-.6,2,F,.8);
  // Table lamps that somebody left burning.
  const lamp=(u,h,v,on)=>{use('metal');y.cyl(u,h,v,.1,.08,.03,brass,14);y.cyl(u,h,v,.018,.018,.34,brass,8);y.cyl(u,h+.28,v,.17,.11,.2,on?0xffc27a:0xcdbd9c,16,on?{lit:true,shade:1.2}:{});if(on){c.lamp(u,v,h+.5,4.4,1.3,WARM);c.cone?.(u,h+.34,v,1.2);}};
  lamp(-4.6,F+.7,2.8,true);lamp(4.4,F+.68,5.6,true);lamp(-1.2,F,-5.8,false);
  put('checkout',.2,6.2,PI);S(.2,6.2,1.3,.6,'Kasse','kitchen');
  c.wall(0,-7.5,14,.3,1.15);c.wallS(0,-7.5,7,.15);c.wall(0,7.5,14,.3,1.15);c.wallS(0,7.5,7,.15);c.wallS(6.95,0,.1,7.5);for(const v of [-5,5])c.front(-7,v,4,PI/2,-1);
  c.sign('HOME',-7,2.95,0,3,'#5a4326',{glow:1.3,tall:.8,yaw:PI/2});use('metal');for(const s of [-1,1])y.box(-7,1.7,s*1.6,.09,3.4,.09,iron);S(-7,-1.6,.1,.1,'');S(-7,1.6,.1,.1,'');
  c.lamp(0,-3,2.6,6.5,.6,WARM,1);c.spot(-3.4,-.6,2.6);c.loot(5.9,3.8);c.loot(-6.2,-6.6);mark('pool',.6,2.4,1.7);mark('drag',1.6,1.2,2.2,.8);mark('papers',-1,-3,1);
 });
 // ================= Galleries, fronts, stairs =================
 // A closed shop front under the gallery, facing local +v at v=0, 1.1 m deep.
 const bay=(c,u,w,t,kind,bg,open,p)=>{const {y,use}=c,h=2.75,a=w/2-.35;
  use('stone');for(const s of [-1,1])y.box(u+s*(w/2-.02),HF/2,.02,.62,HF,.44,0xa3988a);y.box(u,.18,-.05,w,.3,.3,0x4a4038);use('metal');for(const s of [-1,1])y.box(u+s*(w/2-.02),1.2,.25,.64,.05,.03,brass);
  // niche
  use('plaster');y.box(u,h/2,-1.15,a*2,h,.1,kind==='dead'?0x2a2d30:0x8f8474,{plain:true});use('concrete');y.box(u,.04,-.6,a*2,.06,1.1,0x6a655c,{plain:true});for(const s of [-1,1]){use('plaster');y.box(u+s*(a+.02),h/2,-.6,.06,h,1.1,0x6f675c,{plain:true});}
  if(kind==='shoes'){use('worn',0);for(let r=0;r<4;r++){y.box(u,.45+r*.55,-.9,a*2-.2,.04,.36,0x8a6a4a);for(let i=0;i<a*2/.7;i++)if(rnd()<.7)c.good('boots',u-a+.5+i*.7,.48+r*.55,-.85,rnd(-.2,.2),.55);}}
  else if(kind==='gifts'){for(let i=0;i<14;i++){const q=rnd(.2,.45),k=rnd(.2,.4),x=u+rnd(-a+.4,a-.4),z=-.75+rnd(-.2,.25);use('paper');y.box(x,.07+k/2,z,q,k,q,choose([0xa8322c,0x2f5e46,0x2f4a72,0xc9a24a]));use('velvet');y.box(x,.07+k/2,z,.05,k+.01,q+.01,0xe8dcc0);}c.good('duck',u,.07,-.5,.3,1.3);}
  else if(kind==='travel'){for(const [q,i] of [[-1.3,4],[0,5],[1.3,4]])if(abs(q)<a-.5)c.poster(i,u+q,1.5,-1.08,1);use('worn');y.box(u,.5,-.6,a*1.1,.85,.4,0x5a4a3a);c.good('suitcase',u+a*.7,.07,-.5,.3,.7);}
  else if(kind==='jewel'){use('velvet');y.box(u,.55,-.75,a*2-.3,.9,.6,0x2a2138);use('metal');for(let i=0;i<26;i++)y.ball(u+rnd(-a+.3,a-.3),1.03,-.75+rnd(-.2,.2),.03,.04,.03,i%3?brass:0xd8dde0);for(let i=0;i<3;i++){use('velvet');y.cyl(u-a*.6+i*a*.6,1,-.85,.09,.13,.4,0x4a3f5c,12);}}
  else if(kind==='man'){for(const [q,k] of [[-a*.55,0],[a*.35,1]])c.man(u+q,-.65,rnd(-.3,.3),choose(cloths),choose(cloths));}
  else{use('metal');c.shutter(u,-.12,a*2-.02,h,.08);}
  // what is left of the pane, then the shutter
  if(kind!=='dead'){use('metal');y.box(u,h*.5,-.02,.05,h,.06,iron);y.box(u,.34,-.02,a*2,.06,.06,iron);use('glaze');for(let i=0;i<a*2/.5;i++)if(rnd()<.5){const k=rnd(.15,.7);y.box(u-a+.25+i*.5,.38+k/2,-.02,rnd(.2,.45),k,.015,0x8fa9b2,{plain:true,roll:rnd(-.25,.25)});}
   if(open<h)c.shutter(u,.06,a*2-.02,h,open,p>.5);c.lamp(u,.9,2,4.6,p===0?.35:.95,choose([WARM,COOL,AMBER]),p>.6?1:0);if(p!==0)y.box(u,h-.1,-.5,a*1.4,.05,.09,0xffe6c0,{lit:true,shade:1.2});c.mark('glass',u+rnd(-.6,.6),.8,1.7);}
  use('metal');y.box(u,3.28,.05,a*2+.1,.84,.2,0x2a2d31);if(t)c.sign(t,u,3.28,.17,a*2-.3,bg,{glow:p===0?.12:1.35,k:p>.6?1:0,tall:.68,mirror:p!==0&&u<23});
 };
 const edge=(y,use,u0,u1)=>{ // gallery edge along local u at v=0, floor behind it (−v)
  use('stone');y.box((u0+u1)/2,HF-.16,-.02,u1-u0,.42,.4,0xb8ad9a);use('metal');y.box((u0+u1)/2,HF-.42,.12,u1-u0,.06,.24,brass);
  const n=Math.max(1,Math.round((u1-u0)/1.6));for(let i=0;i<=n;i++)y.box(u0+(u1-u0)*i/n,HF+.56,-.15,.06,1.04,.06,iron);
  y.box((u0+u1)/2,HF+1.08,-.15,u1-u0,.07,.1,0x6a4a30);for(const h of [.3,.55,.8])y.box((u0+u1)/2,HF+h,-.15,u1-u0,.022,.022,0x9ca3a6,{plain:true});
 };
 const bunting=(y,a,b,sag,n)=>{y.use('linen');let p=null;for(let i=0;i<=n;i++){const t=i/n,q=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t-sag*4*t*(1-t),a[2]+(b[2]-a[2])*t];if(p){y.tube(p,q,.008,.008,0x2a2c30,4);const m=[(p[0]+q[0])/2,(p[1]+q[1])/2-.14,(p[2]+q[2])/2];if((i*7+n)%6)y.piece({p:[-.5,.5,0,-.02,-.5,0,.5,.5,0, .5,.5,0,.02,-.5,0,-.5,.5,0],n:[0,0,1,0,0,1,0,0,1,0,0,-1,0,0,-1,0,0,-1]},m[0],m[1],m[2],.26,.3,1,bright[i%5],{yaw:Math.atan2(b[0]-a[0],b[2]-a[2])-PI/2,shade:.75});}p=q;}};
 zone('north',[9,0,GN],c=>{const {y,use,mark}=c; // u -41..41 around u=9
  // Upper walk: terrazzo with a dark border, its fascia, the rail.
  const w=0x9d9282;if(y.root.multiply&&y.chunks){const keep=y.root.clone();y.root.multiply(Q.makeTranslation(0,HF,0));c.tiles(0,-2.1,82,4,1.98,'terrazzo',(i,j)=>(i+j)%2?0xb4a894:w);y.root.copy(keep);}
  use('concrete');y.box(0,HF-.2,-2.1,82,.34,4.1,0x6a655c,{plain:true});
  const gaps=ESC.map(e=>e-9);edge(y,use,-41,gaps[0]-.8);edge(y,use,gaps[0]+.8,gaps[1]-.8);edge(y,use,gaps[1]+.8,41);
  const T_=[['SHOE BARN','shoes','#5a3a22',1.5,1],['ELLIS JEWELERS','jewel','#2a2138',.9,.8],['GIFT CORNER','gifts','#7a231c',1.2,1],['TRAVEL MAINE','travel','#1f4a5c',2.75,1],['BLUE HERON','man','#28384e',1.7,.7],[null,'esc'],['MOOSE & CO','man','#3f4a2c',1.1,1],['CANDLES','dead','#4a3a4a',0,0],['PHOTO 60','travel','#6a4a16',1.4,.8],['NORDIC SPORT','shoes','#2c4a3a',2,1],['CLOSED','dead','#3a3d40',0,0]];
  const cuts=[-41,-34.4,-27.8,-21,-14,-7.6,-3.4,2.6,2.6+6.6,16.6,23.4,30.2,41];
  for(let i=0,k=0;i<12;i++){const a=cuts[i],b=cuts[i+1];if(i===5){use('stone');y.box((a+b)/2,HF/2,-.2,b-a,HF,.4,0x8f8474,{plain:true});continue;}if(i===6){use('stone');y.box((a+b)/2,HF/2,-.2,b-a,HF,.4,0x8f8474,{plain:true});continue;}const s=T_[k===5?6:k];k+=k===5?2:1;if(!s)continue;bay(c,(a+b)/2,b-a,s[0],s[1],s[2],s[3],s[4]);}
  // Escalators: steps, glass balustrades, moving rails that no longer move.
  for(const e of gaps){const run=LOW-GN,n=21;use('metal');for(let i=0;i<n;i++){const t=(i+.5)/n;y.box(e,HF*(1-t)-.1,run*t,1.4,.34,run/n+.02,i%2?0x5a6065:0x4a5055,{plain:true});y.box(e,HF*(1-t)+.075,run*(t+.46/n),1.4,.02,.03,0xc9a24a,{plain:true});}
   const L=Math.hypot(run,HF),pit=Math.atan2(HF,run);for(const s of [-1,1]){use('metal');y.box(e+s*.84,HF/2-.18,run/2,.2,.62,L,0xa7adb1,{pitch:pit});use('glaze');y.box(e+s*.84,HF/2+.46,run/2,.03,.66,L-.2,0x6f8b96,{pitch:pit});use('leather');y.box(e+s*.84,HF/2+.84,run/2,.1,.07,L,0x17191c,{pitch:pit});y.box(e+s*.84,.96,run+.3,.1,.07,.7,0x17191c);use('metal');y.box(e+s*.84,.45,run+.3,.18,.86,.66,0xa7adb1);}
   use('metal');y.box(e,F+.01,run+.5,1.5,.03,1,0x8b9094);}
  // Shoppers' bodies on the steps, banners between the columns.
  for(const u of [-34.4,-21,-7.6,16.6,30.2]){use('stone');y.cyl(u,0,.62,.34,.34,HF-.3,0xb8ad9a,18);y.cyl(u,0,.62,.46,.44,.5,0x4a4038,18);y.cyl(u,HF-.75,.62,.36,.5,.4,0xb8ad9a,18);c.S(u,.62,.4,.4,'');
   use('metal');for(const s of [-1,1]){y.tube([u,2.9,.62],[u+s*.42,2.9,.95],.02,.02,brass,6);u===-7.6?y.ball(u+s*.42,2.98,.95,.12,.12,.12,0x3a342c):c.globe(u+s*.42,2.98,.95);}if(u!==-7.6)c.lamp(u,1.6,3,6,.75,AMBER);}
  for(const [u,col,p] of [[-27.8,0x7a231c,0],[-14,0x2f5e46,0],[9.2,0x7a231c,0],[23.4,0x2f5e46,.12]]){use('linen');y.box(u,HF+.1-.95,.3,1.1,2.1,.03,col,{roll:p});y.box(u,HF-.2,.33,.7,.1,.02,0xe8dcc0,{roll:p});y.box(u,HF-1.5,.33,.7,.1,.02,0xe8dcc0,{roll:p});}
  if(y.piece&&y.chunks)for(const [a,b] of [[-34.4,-21],[-21,-7.6],[16.6,30.2]])bunting(y,[a,3.1,.7],[b,3.1,.7],.55,30);
  // Things on the walk upstairs.
  if(y.chunks||true){const f=HF+F;for(const [n,u,v,a,k,b] of [['bench',-26,-2.2,0,1,[.58,.26]],['bench',0,-2.2,0,1,[.58,.26]],['bench',19,-2.2,0,1,[.58,.26]],['suitcase',-12,-1.6,.6,.8],['trashbag',30,-3.4,.4,1],['trashbag',30.6,-3.1,2,.9],['wheelchair',-30,-2.6,1,1,[.4,.4]],['cans2',24,-.9,0,.85,[.75,.25]]]){c.th(n,u,f,v,a,k);if(b)c.S(u,v,b[0],b[1],'');}
   for(const [u,v] of [[-19,-2.3],[10,-2.4],[36,-2.2]]){use('stone');y.cyl(u,HF,v,.55,.45,.6,0x8f8474,18);c.put('palm',u,v,u,HF+.5,.9);c.S(u,v,.5,.5,'');}
   const m=(k,u,v,s,a)=>c.up.push([k,u,v,s,a]);c.up=[];m('pool',-5,-2,1.7,0);m('drag',-3.2,-2.2,2.6,.1);m('dirt',-28,-2,3,0);m('dirt',14,-2.4,3,1);m('papers',-9,-2.6,1.2,1);m('papers',21,-1.8,1.3,2);m('pool',33,-2,1.6,0);m('drops',5,-2.6,1.6,1);m('steps',26,-2.4,2.2,.1);m('glass',-37,-3.4,1.8,0);m('dirt',38,-2,3,0);
   for(const [k,u,v,s,a] of c.up)c.hi(k,u,v,s,a);}
  for(const [u,k] of [[-30,0],[-12,1],[4,0],[20,0],[35,1]]){c.lamp(u,-2.2,HF+2.6,7,.75,WARM,k);}
  c.spot(-26,3,3.2);c.spot(20,3,3.2);c.spot(-14,-2,HF+2.6);c.spot(20,-2,HF+2.6);
  c.poster(1,-3.2-.6,1.7,.03,1.1);c.poster(5,3.9,1.7,.03,1.2);
 });
 zone('west',[GW,0,9],c=>{const {y,use}=c; // local v -25..25 along the west gallery
  if(!y.chunks){for(const v of [-19.4,-9.6,8.4,18.4])c.S(.62,v,.4,.4,'');c.lamp(1.6,-19.4,3,6,.75,AMBER);c.lamp(1.6,-9.6,3,6,.75,AMBER);c.lamp(1.6,8.4,3,6,.3,AMBER);}
  const keep=y.root.clone?.();
  if(y.chunks){y.root.multiply(Q.makeTranslation(0,HF,0));c.tiles(-2.25,0,4.4,50,1.98,'terrazzo',(i,j)=>(i+j)%2?0xb4a894:0x9d9282);y.root.copy(keep);
   use('concrete');y.box(-2.2,HF-.2,0,4.3,.34,50,0x6a655c,{plain:true});
   // Turned so that the local front faces the atrium (+u).
   y.root.multiply(Q.makeRotationY(PI/2));
  }
  const turn=(fn)=>{const o={...c,globe:(u,h,v)=>c.globe(v,h,-u),lamp:(u,v,h,r,s,q,k)=>c.lamp(v,-u,h,r,s,q,k),mark:(k,u,v,s,a)=>c.mark(k,v,-u,s,a),good:(n,u,h,v,a,k)=>c.good(n,v,h,-u,a+PI/2,k),th:(n,u,h,v,a,k)=>c.th(n,v,h,-u,a+PI/2,k),sign:(t,u,h,v,w,bg,q)=>c.sign(t,v,h,-u,w,bg,{...q,yaw:PI/2}),poster:(i,u,h,v,w)=>c.poster(i,v,h,-u,w,PI/2)};fn(o);};
  turn(o=>{
   edge(y,use,-25,-4-.1);edge(y,use,2+.1,25); // the stairs come up at local u -4..2 (v 7..13)
   const B=[[21.5,7,'BARBER','travel','#6a1f1a',1.3,1],[14.4,7.2,'KITCHEN PLUS','gifts','#28504a',2.75,.8],[7,7.4,'OPTICIAN','jewel','#1f3a5c',1,1],[-9,7,'CLOSED','dead','#3a3d40',0,0]];
   for(const [u,w,...s] of B)bay(o,u,w,...s);use('stone');for(const [a,b] of [[-4.1,3.3],[-5.5,-4.1],[-25,-12.5]])y.box((a+b)/2,HF/2,-.2,b-a,HF,.4,0x8f8474,{plain:true});y.box(24.95-.2,HF/2,-.2,.3,HF,.4,0x8f8474,{plain:true});
   for(const [u,i] of [[-14.6,4],[-17,0],[-20,6]])o.poster(i,u,1.7,.03,1.2);
   for(const u of [19.4,9.6,-8.4,-18.4]){use('stone');y.cyl(u,0,.62,.34,.34,HF-.3,0xb8ad9a,18);y.cyl(u,0,.62,.46,.44,.5,0x4a4038,18);y.cyl(u,HF-.75,.62,.36,.5,.4,0xb8ad9a,18);use('metal');for(const s of [-1,1]){y.tube([u,2.9,.62],[u+s*.42,2.9,.95],.02,.02,brass,6);u===-8.4?y.ball(u+s*.42,2.98,.95,.12,.12,.12,0x3a342c):o.globe(u+s*.42,2.98,.95);}}
   if(y.chunks)bunting(y,[9.6,3.1,.7],[19.4,3.1,.7],.5,24);
   for(const [u,col,p] of [[17.95,0x2f5e46,0],[3.3,0x7a231c,0]]){use('linen');y.box(u,HF-.85,.3,1.1,2.1,.03,col,{roll:p});y.box(u,HF-.2,.33,.7,.1,.02,0xe8dcc0);y.box(u,HF-1.5,.33,.7,.1,.02,0xe8dcc0);}
  });
  if(y.chunks)y.root.copy(keep);
  // Broad stairs in three lanes; bags dropped on the way down.
  const run=FOOT-GW,n=24;use('stone');for(let i=0;i<n;i++){const t=(i+.5)/n,h=HF*(1-t);y.box(run*t,h/2+.03,1,run/n+.015,h+.02,5.9,i%2?0xaea394:0xa79c8c,{plain:true});y.box(run*(t+.42/n),h+.052,1,.05,.012,5.8,0x3a3632,{plain:true});}
  const L=Math.hypot(run,HF),r=Math.atan2(-HF,run);for(const v of [-2.06,0,2,4.06]){use('metal');y.box(run/2,HF/2+.96,v,L,.06,.06,brass,{roll:r});y.box(run/2,HF/2+.55,v,L,.03,.03,0x9ca3a6,{roll:r});for(let i=0;i<=5;i++)y.box(run*i/5,HF*(1-i/5)+.5,v,.05,.95,.05,iron);}
  for(const [q,v,a] of [['suitcase',-1,.4],['suitcase',3.1,1.9]]){const t=.45;c.th(q,run*t,HF*(1-t)+.1,v,a,.8);}
  const f=HF+F;for(const [q,u,v,a,k,b] of [['bench',-1.6,-13,PI/2,1,[.26,.58]],['bench',-1.6,14,PI/2,1,[.26,.58]],['trolley',-2.6,20,.3,.75,[.6,.42]],['suitcase',-2.8,-6,1.1,.8],['trashbag',-3.6,8,.3,1],['carton',-3.4,22.6,.2,1.1],['carton',-3.3,22.7,.6,.9]]){c.th(q,u,f+(q==='carton'&&k<1?.38:0),v,a,k);if(b)c.S(u,v,b[0],b[1],'');}
  for(const v of [-8.4,17.4]){use('stone');y.cyl(-2.6,HF,v,.55,.45,.6,0x8f8474,18);c.put('palm',-2.6,v,v,HF+.5,.9);c.S(-2.6,v,.5,.5,'');}
  for(const [k,u,v,s,a] of [['dirt',-2.4,-10,3,0],['pool',-2.6,1.6,1.9,0],['drag',-1,1.2,2.6,.2],['papers',-2,11,1.3,1],['dirt',-2.4,20,3.4,1],['drops',-2.4,-3,1.6,0]])c.hi(k,u,v,s,a);
  c.lamp(-2.2,-12,HF+2.6,7,.75,WARM);c.lamp(-2.2,1,HF+2.6,7,.8,WARM,1);c.lamp(-2.2,15,HF+2.6,7,.5,WARM);c.lamp(5,1,3,6.5,.7,WARM);
  c.spot(4,-12,3.2);c.spot(-2.4,1,HF+2.6);c.spot(3,14,3.2);
 });
 // ================= The atrium =================
 zone('atrium',[2,0,2],c=>{const {y,use,S,th,put,good,mark}=c; // u -34..34, v -18..18
  const cracks=(i,j)=>(i*37+j*61+(i*j)%7)%19===0;
  // Polished terrazzo; here and there a slab is cracked or missing.
  use('concrete');y.box(0,-.2,0,82,.5,36.4,0x8d8375);use('terrazzo');
  for(let i=-17;i<24;i++)for(let j=-9;j<9;j++){const u=(i+.5)*2,v=(j+.5)*2;if(u<-34||u>48||(u>34&&(v<-5||v>3)))continue;const q=hypot(u,v),dark_=(i+j)&1,ring=q>8.6&&q<10.8;
   if(cracks(i,j)){for(const [a,b,w,d] of [[-.5,-.5,.96,.96],[.52,-.45,.9,1.05],[-.45,.55,1.05,.86]])y.box(u+a+rnd(-.03,.03),F-.012,v+b,w,.02,d,0x8d8375,{plain:true,yaw:rnd(-.05,.05),shade:.8+.2*rnd()});continue;}
   y.box(u,F-.008,v,1.985,.02,1.985,ring?0x5a4a42:dark_?0xc2b6a3:0x968a7a,{plain:true,shade:.94+.1*rnd()});}
  // Fountain with the tree nobody took down, leaning since the dome broke.
  use('stone');if(R){y.geo(R.lathe([[3.55,.05],[3.88,.05],[3.9,.12],[3.8,.16],[3.8,.5],[3.92,.54],[3.92,.62],[3.5,.62],[3.46,.56],[3.5,.4]],56),0,0,0,1,1,1,0xa79c8c);y.geo(R.lathe([[0,.95],[1.2,.95],[1.26,.9],[1.1,.8],[1.14,.5],[1.3,.44]],32),0,.05,0,1,1,1,0xa79c8c);}else y.cyl(0,0,0,3.9,3.9,.55,0xa79c8c,22);
  use('glaze');y.cyl(0,.38,0,3.52,3.52,.04,0x4d6b7a,44);for(let i=0;i<40;i++){const a=rnd(0,6.28),q=rnd(1.4,3.3);use('metal');y.cyl(cos(a)*q,.425,sin(a)*q,.03,.03,.006,0xc39a4a,8);}
  use('paper');for(let i=0;i<11;i++){const a=i*.62+.2,q=1.8+.7*(i%2),w=rnd(.3,.6),h=rnd(.22,.45),d=rnd(.28,.5),u=cos(a)*q,v=sin(a)*q;use('paper');y.box(u,.42+h/2,v,w,h,d,choose([0xa8322c,0x2f5e46,0x2f4a72,0xc9a24a]),{yaw:a});use('velvet');y.box(u,.42+h/2,v,w+.01,h+.01,.05,0xe8dcc0,{yaw:a});y.box(u,.42+h/2,v,.05,h+.012,d+.01,0xe8dcc0,{yaw:a});}
  S(0,0,3.6,2.7,'');S(0,0,2.7,3.6,'');
  // Broken Christmas: baubles that rolled away, a fallen star, a reindeer sleigh.
  use('glaze');for(let i=0;i<34;i++){const a=rnd(0,6.28),q=4.2+rnd(0,1)**2*7;y.ball(cos(a)*q,F+.07,sin(a)*q,.07,.075,.07,choose([0xb3231f,0xc79a3c,0xbfc6cc]));}
  use('worn',0);for(const s of [-1,1]){y.tube([-9.6,.12,5.6+s*.42],[-7.4,.12,5.6+s*.42],.04,.04,brass,6);y.tube([-7.4,.12,5.6+s*.42],[-7,.55,5.6+s*.42],.04,.04,brass,6);}y.box(-8.6,.5,5.6,1.7,.5,.95,0x7a1f1a);y.box(-9.35,.9,5.6,.14,.8,.95,0x7a1f1a);use('velvet');y.box(-8.9,.8,5.6,.6,.14,.85,0xc9b89a);S(-8.5,5.6,1.15,.55,'Geschenke','cloth');
  for(const [u,v,a] of [[-5.9,6.4,.2],[-5.2,4.6,-.9]]){if(y.chunks){const keep=y.root.clone();y.root.multiply(Q.makeRotationY(a+PI/2).setPosition(u,a<0?.35:0,v));if(a<0)y.root.multiply(new T.Matrix4().makeRotationZ(1.45));use('worn',2);y.geo(R.stuffed,0,.92,0,.4,.44,1,0x7a5638);for(const s of [-1,1])for(const t of [-1,1])y.tube([s*.12,F,t*.36],[s*.13,.8,t*.34],.03,.045,0x5f4229,6);y.tube([0,1.05,.42],[0,1.5,.62],.1,.08,0x7a5638,8);y.geo(R.stuffed,0,1.58,.76,.2,.22,.42,0x7a5638);y.ball(0,1.58,.98,.045,.045,.045,red);for(const s of [-1,1]){y.tube([s*.06,1.68,.66],[s*.24,2,.56],.016,.012,0xcbb79c,5);y.tube([s*.18,1.9,.6],[s*.34,1.96,.7],.012,.008,0xcbb79c,5);}y.root.copy(keep);}S(u,v,.3,.45,'');}
  // Under the hole in the dome: snow on the floor and on everything there.
  const heap=c.snow;use('plaster');for(const [u,v,r,h,k] of [[6.8,4.4,2.6,.42,0],[8.6,6,1.9,.32,1],[4.9,6.4,1.6,.22,2],[9.4,3.4,1.3,.2,0],[6.6,8,1.2,.16,1],[3,3.2,.8,.5,2],[2.4,3.4,.9,.52,0]])y.lump(u,F-.05,v,r*1.15,h,r,k);
  use('metal');for(const [u,v,l,a,p] of [[5.6,4.4,3.4,.7,.16],[8.6,4.8,2.6,-.5,-.12],[7.2,7,3,1.9,.1]])y.box(u,.42,v,l,.1,.12,0x3a4248,{yaw:a,roll:p});use('glaze');for(let i=0;i<30;i++)y.box(6.8+rnd(-3.4,3.4),F+.03+rnd(0,.25),5+rnd(-3,3.4),rnd(.15,.6),.015,rnd(.1,.4),0x9fbac4,{plain:true,yaw:rnd(0,3),roll:rnd(-.3,.3)});
  S(6.9,4.9,1.3,.9,'');for(const [u,v,s] of [[4,7.6,2],[10.4,5.6,2],[7.8,2,1.8],[5.4,2.6,1.6]])mark('glass',u,v,s);
  // Planters with slatted benches, two kiosks, seats around dead plants.
  for(const [u,v] of [[-26,-1.6],[-16,-1.6],[14.6,1],[24,1],[-20,12],[20,12.4]]){
   use('stone');y.box(u,.38,v,2.6,.62,1.4,0x8f8474);y.box(u,.71,v,2.74,.09,1.54,0xa79c8c);use('carpet');y.box(u,.765,v,2.4,.03,1.2,0x2c2119);use();
   put('palm',u-.62,v,u,.8,.9);put(u<0?'pepper':'aloe',u+.15,v+.1,1,.8,.95);put('palm',u+.75,v-.05,u+2,.8,.72);S(u,v,1.3,.7,'');
   for(const s of [-1,1]){use('worn',0);for(let i=0;i<4;i++)y.box(u,.46,v+s*(1.17+i*.125),2.2,.045,.105,0x8a5c3a,{shade:rnd(.85,1.12)});use('metal');for(const k of [-1,1])y.box(u+k*.85,.24,v+s*1.35,.05,.42,.42,iron);}S(u,v,1.1,1.6,'');}
  for(const [u,v,col,n] of [[-9.2,-7.6,0x2f5a6e,0],[15.4,-6.6,0x8f3a2e,1],[-11.6,12.6,0x5a4a2c,1]]){
   use('worn',1);y.box(u,.5,v,2.5,.92,1.7,col);for(let i=0;i<9;i++)y.box(u-1.16+i*.29,.5,v+.86,.03,.84,.03,col,{shade:.7});for(let i=0;i<6;i++)y.box(u+1.26,.5,v-.72+i*.29,.03,.84,.03,col,{shade:.7});
   use('stone');y.box(u,1.0,v,2.8,.08,2,0xe4dccb);use('metal');for(const a of [-1,1])for(const b of [-1,1])y.tube([u+a*1.2,1.04,v+b*.82],[u+a*1.2,2.15,v+b*.82],.028,.028,0x9ca3a6,8);
   use('linen');for(let i=0;i<9;i++)y.box(u-1.2+i*.3,2.14,v,.29,.03,1.9,i%2?0xe8e0cf:col,{plain:true});for(let i=0;i<9;i++)y.box(u-1.2+i*.3,1.99,v+.96,.29,.3,.03,i%2?0xe8e0cf:col,{pitch:-.12});
   S(u,v,1.35,.95,'Kiosk','kitchen');th('register',u+.7,1.04,v+.3,.2,.75);
   for(const q of n?[['buns',-.7,.6,.2,1],['croissant',-.2,.7,.6,1.1],['kettle',.1,.4,1,1]]:[['tea',-.5,.6,.1,.9],['food',-.8,.3,.2,1],['wine',.2,.7,.1,.8]])good(q[0],u+q[1],1.04,v+q[2],q[3],q[4]);
   c.lamp(u,v+1.6,2,4.6,n===0?1:.7,WARM);y.box(u,2.08,v+.3,1.4,.04,.06,0xffdca0,{lit:true,shade:1.5});}
  put('sectional',-25.6,6.6);S(-25.6,6.1,1.4,.42,'Sofa','cloth');S(-24.5,6.95,.42,.5,'');put('cozy',26,7.4,.2);S(26,7.4,1.1,.6,'Sofa','cloth');put('beige',23.4,8.6,PI/2-.3);S(23.4,8.6,.45,.45,'');put('lounge',28.4,9,-PI/2+.3);S(28.4,9,.42,.42,'');
  // What stood about, what was dropped.
  for(const [n,u,v,a,k,b] of [['cans2',-29,-14,0,.9,[.8,.26]],['cans2',21,-8.4,0,.9,[.8,.26]],['payphone',-32.9,16,PI/2,1],['suitcase',12.4,-2.4,.7,.85],['suitcase',-19,-7.4,.5,.8],['suitcase',28,4.4,1.1,.85],['suitcase',-3.4,-8.4,2,.75],
   ['carton',-29.6,-9.6,.4,1.1],['carton',-29,-9.9,1,1],['crate2',-28.6,-9.2,.3,1],['trashbag',-32.6,3.6,.2,1],['trashbag',-32.4,4.4,1.4,1.1],['trashbag',31.4,14.6,.6,1],['trashbag',31,15,2,.85],['handtruck',-24,14.8,.8,1],['chalkboard',-12.6,9.6,.5,.75,[.32,.3]],['bench',32.8,-9.6,-PI/2,1,[.26,.58]],
   ['trolley',29.6,-3.4,.3,.75,[.6,.42]],['boots',11.6,9.4,1,.8],['ukulele',18.1,6.5,1.2,1],['hat',-6.4,10.6,0,1],['wetfloor',4.4,-6.4,.5,1],['extinguisher',33.2,-6.6,0,1]]){th(n,u,n==='payphone'?1.1:n==='ukulele'?F+.08:F,v,a,k,n==='ukulele'?-PI/2:0);if(b)S(u,v,b[0],b[1],'');}
  th('wheelchair',17.4,F+.42,9.9,.9,1,0,PI/2);
  for(const [u,v,a] of [[-13.4,-6.6,.5],[11.6,12.4,2.2],[-23.4,-7.2,1.3],[27.2,-8.6,-.7],[-29.2,11.9,2.8],[36.8,-1.6,.6]]){put('cart',u,v,a);S(u,v,.42,.42,'');}put('cart',-15.4,6.2,.8,.36,1,-PI/2);S(-15.4,6.2,.5,.5,'');
  // Things burst out of the bags.
  c.spill(12.4,-1.4,1,9,c.carton(bright));use('linen');for(let i=0;i<9;i++)y.geo(R?R.quilt:boxGeo,choose([12.4,-19,28,-3.4])+rnd(-1,1),F+.05,choose([-2.4,-7.4,4.4,-8.4])+rnd(-1,1),rnd(.4,.7),.08,rnd(.35,.55),choose(cloths),{yaw:rnd(0,6)});
  // Gate corridor to the east: rubber mat, a stopped delivery.
  use('carpet');y.box(44.5,F+.008,-1,6.5,.02,5,0x2c2a2a,{plain:true});c.exit(47.6,2.8,-4.9,0);
  // Festoon lights from the gallery to the south shops; one wire came down.
  const wire=(a,b,sag,n,cut=1)=>{let p=null;use();for(let i=0;i<=n;i++){const t=i/n;if(t>cut)break;const q=[a[0]+(b[0]-a[0])*t,cut<1?max(.12,a[1]-(a[1]+.4)*Math.pow(t/cut,1.6)):a[1]+(b[1]-a[1])*t-sag*4*t*(1-t),a[2]+(b[2]-a[2])*t];if(p)y.tube(p,q,.012,.012,0x17181a,4);if(i&&i<n&&i%2===0){y.cyl(q[0],q[1]-.09,q[2],.028,.03,.08,0x1c1d20,6);const dead=(i*7+n+(a[0]|0))%8===0;y.ball(q[0],q[1]-.14,q[2],.045,.06,.045,dead?0x3a3027:0xffc76a,{lit:!dead,shade:dead?1:1.9});}p=q;}};
  for(const [a,b,s,cut] of [[[-27.4,3.9,-17.6],[-27,3.1,18],1.2,1],[[-14,3.9,-17.6],[-14,3.1,18],1.2,1],[[16.6,3.9,-17.6],[16,3.1,18],1.2,.42],[[28.2,3.9,-17.6],[28.6,3.1,18],1.2,1]])wire(a,b,s,34,cut);
  for(const u of [-27,-14,28.6])for(const v of [-12,-4,4,12])c.lamp(u,v,2.8,6,.42,WARM);
  c.lamp(0,0,3,9,.9,[1,.62,.32]);c.lamp(-8,-12.4,3,6,.4,COOL,1);c.lamp(20,-12,3,6,.5,COOL);c.lamp(44,-1,2.8,6.5,.6,[1,0,0],2);
  c.spot(0,5.4,3.4);c.spot(-14,3,3);c.spot(16,2,3);c.spot(26,0,3);c.spot(-26,2,3);c.spot(40,-1,3);
  c.loot(-30.4,14.8);c.loot(31.6,2.8);c.loot(-20.6,-13);c.loot(11.4,-14);
  for(let i=0;i<26;i++)mark('dirt',rnd(-31,33),rnd(-14,16),rnd(1.8,3.4));for(let i=0;i<16;i++)mark('papers',rnd(-31,33),rnd(-14,16),rnd(1,1.6));for(let i=0;i<7;i++)mark('leaves',rnd(2,12),rnd(0,10),rnd(1.4,2.4));mark('leaves',42,-1,3);mark('dirt',42,-1,4);
  for(const [u,v,k,a] of [[4.9,-5.4,1.9,.4],[-17.8,9.4,1.6,1],[13.8,-9,1.7,2],[-24.4,-11.6,1.5,0],[29,-1.6,1.8,3],[-4.2,13.2,2.1,1.2],[19.5,15.5,1.5,.2],[-7,-13.4,1.8,.9]]){mark('pool',u,v,k);mark('drops',u+cos(a)*.7,v+sin(a)*.7,k*.9);mark('drag',u+cos(a)*k*.95,v-sin(a)*k*.95,k*1.4,a);if(k>1.55)mark('steps',u-cos(a)*k*1.1,v+sin(a)*k*1.1+.3,k*1.2,a+PI);}
 });

 // ---------- The way through: a distance field from the player ----------
 // Straight lines end at rails and shelves, so inside the hall the infected
 // walk down a field of distances: over the escalators, through the doors.
 class Paths{
  constructor(h){this.h=h;this.c=.4;this.nx=Math.ceil(2*h.hw/this.c);this.nz=Math.ceil(2*h.hd/this.c);const n=this.nx*this.nz;this.free=null;this.dist=new Uint16Array(n);this.queue=new Int32Array(n);this.key=-1;this.at=-9;}
  cell(x,z){const a=floor((x-this.h.x+this.h.hw)/this.c),b=floor((z-this.h.z+this.h.hd)/this.c);return a<0||b<0||a>=this.nx||b>=this.nz?-1:b*this.nx+a;}
  open(i){return this.free[i]===1;}
  prepare(){const {nx,nz,c,h}=this;this.free=new Uint8Array(nx*nz);for(let b=0;b<nz;b++)for(let a=0;a<nx;a++)this.free[b*nx+a]=county.valid(h.x-h.hw+(a+.5)*c,h.z-h.hd+(b+.5)*c,.29,true)?1:0;}
  near(x,z){const i=this.cell(x,z);if(i<0)return -1;if(this.free[i])return i;const a=i%this.nx,b=(i-a)/this.nx;let best=-1,far=9;
   for(let q=-2;q<=2;q++)for(let p=-2;p<=2;p++){const u=a+p,w=b+q;if(u<0||w<0||u>=this.nx||w>=this.nz||!this.free[w*this.nx+u])continue;const d=p*p+q*q;if(d<far&&abs(this.lift(w*this.nx+u)-this.h.level(x,z))<1){far=d;best=w*this.nx+u;}}return best;}
  lift(i){const a=i%this.nx,b=(i-a)/this.nx;return this.h.level(this.h.x-this.h.hw+(a+.5)*this.c,this.h.z-this.h.hd+(b+.5)*this.c);}
  aim(x,z){
   if(!this.free)this.prepare();const s=this.near(x,z);if(s<0||s===this.key||played-this.at<.25&&played>=this.at)return;this.key=s;this.at=played;
   const {dist,queue,free,nx}=this;dist.fill(65535);let n=0;queue[n++]=s;dist[s]=0;
   for(let i=0;i<n;i++){const k=queue[i],d=dist[k]+1,a=k%nx;for(const q of [1,-1,nx,-nx]){const j=k+q;if(j<0||j>=dist.length||q===1&&a===nx-1||q===-1&&!a||!free[j]||dist[j]<=d)continue;dist[j]=d;queue[n++]=j;}}
  }
  // The next point to walk to from (x,z), a few cells down the slope.
  next(x,z,o={}){
   if(this.key<0)return null;let i=this.near(x,z);if(i<0||this.dist[i]===65535)return null;const nx=this.nx;
   for(let k=0;k<4&&this.dist[i];k++){let best=i;for(const q of [nx+1,nx-1,-nx+1,-nx-1,1,-1,nx,-nx]){const j=i+q;if(j<0||j>=this.dist.length||!this.free[j])continue;
     if(abs(q)!==1&&abs(q)!==nx){const a=q>0?nx:-nx,b=q-a;if(!this.free[i+a]||!this.free[i+b])continue;}
     if(this.dist[j]<this.dist[best])best=j;}
    if(best===i)break;i=best;}
   const a=i%nx,b=(i-a)/nx;o.x=this.h.x-this.h.hw+(a+.5)*this.c;o.z=this.h.z-this.h.hd+(b+.5)*this.c;return o;
  }
 }

 P.Paths=Paths;
 // ---------- Putting it together ----------
 P.mall=function(at){
  const plan={solids:[],lamps:[],loot:[],glow:[]};
  // Outer walls, gates in the south and east.
  const wall=(u,v,w,d)=>{const o=[u,v,w,d,''];o.tall=true;plan.solids.push(o);};
  wall(0,-D,W,.35);wall(-W,0,.35,D);for(const s of [-1,1])wall(s*(W+3.6)/2,D,(W-3.6)/2,.35);wall(W,-18,.35,16);wall(W,19,.35,15);
  // Rails: the edge of the gallery and the sides of stairs and escalators.
  const rail=(u,v,w,d)=>{const o=[u,v,w,d,''];o.rail=true;plan.solids.push(o);};
  rail((GW+ESC[0]-.8)/2,GN-.15,(ESC[0]-.8-GW)/2,.13);rail((ESC[0]+ESC[1])/2,GN-.15,(ESC[1]-ESC[0])/2-.8,.13);rail((ESC[1]+.8+W)/2,GN-.15,(W-ESC[1]-.8)/2,.13);
  rail(GW-.15,(GN+STAIR[0])/2,.13,(STAIR[0]-GN)/2);rail(GW-.15,(STAIR[1]+D)/2,.13,(D-STAIR[1])/2);
  for(const e of ESC)for(const s of [-1,1])rail(e+s*.87,(GN+LOW)/2+.2,.09,(LOW-GN)/2+.4);
  for(const v of [STAIR[0]-.06,9,11,STAIR[1]+.06])rail((GW+FOOT)/2,v,(FOOT-GW)/2,.08);
  for(const z of zones){z.hall=plan;state=Props.hash(z.o[0],z.o[2])*4294967295>>>0;z.seed=state;z.fn(Object.assign(tools(z,empty,false,{kit:[],goods:[],marks:[],things:[],screens:[],cones:[],globes:[],lit:[],weak:[],alarm:[]}),{fire(){},hi(){}}));}
  const inside=new T.Group(),outside=bake(facade);dress(outside);
  const hall=this.hall({x:X,z:Z,hw:W,hd:D,name:'PINE RIDGE MALL',open:true,crowd:40,high:9.6,level,doors:[[0,D,0,1],[W,1,1,0]]},outside,inside,plan.solids,plan.lamps,plan.loot.slice(0,12));
  this.lateLoot=plan.loot.slice(12).map(([u,v])=>[X+u,Z+v,hall]); // appended last: IDs of older saves stay
  hall.glow=plan.glow;hall.dim=1;hall.sky=[{x:X+6,z:Z+5,r:13,s:1.5},{x:X+2,z:Z+2,r:30,s:.3}];for(const v of [-11.6,-7.2,7.2,11.6])hall.sky.push({x:X-46.5,z:Z-1+v+1,r:6,s:.8});for(const [o,u] of [[-21.5,-7.2],[-21.5,7.2],[-4.5,-5.4],[-4.5,5.4],[25.5,5.4]])hall.sky.push({x:X+o+u,z:Z-31.5,r:5.5,s:.7});
  hall.paths=new Paths(hall);hall.ground=[];
  for(const u of [-3,3])this.lamps.push(new T.Vector3(X+u,.66,Z+D+4));this.lamps.push(new T.Vector3(X+W+2.5,.66,Z+1));
  let step=0;const total=zones.length+1;
  hall.raise=(all=false)=>{if(!R?.browser)return true;while(step<total){build(hall,inside,step++);if(!all)break;}return step>=total;};
  this.gifts=[{id:'quick',x:X+9.6,z:Z-28.2,home:hall,y:hall.floor+HF,name:'SCHNELLLADER',text:'Schnelllader gefunden · Nachladen doppelt so schnell'}];
  Places.carpark.call(this,at);
 };
 function build(hall,inside,i){
  if(i===zones.length)return shell(hall,inside);
  const z=zones[i],out={kit:[],goods:[],marks:[],things:[],screens:[],signs:[],meshes:[],cones:[],globes:[],lit:[],weak:[],alarm:[]},[ox,oy,oz]=z.o,g=new T.Group();
  state=z.seed;let tool;
  const body=bake(y=>{y.root.makeTranslation(ox,oy,oz);tool=tools(z,y,true,out);
   tool.fire=(u,v)=>{y.root.makeTranslation(ox+u,.05,oz+v);fire(y,.8,{x:X,y:ground(X,Z),z:Z});y.root.makeTranslation(ox,oy,oz);};
   tool.hi=(k,u,v,s,a)=>out.marks.push([k,ox+u,HF+.085+(out.marks.length%24)*.0006,oz+v,s,a]);
   tool.window=(u,l)=>hall.ground.push({x:ox+u,y:oy+2.5,z:oz-20.9,w:l,h:1.9,yaw:0,n:[0,-1],floor:oy+F});
   z.fn(tool);y.root.identity();
   for(const [x,h,v,a,b,c,col] of out.lit)y.box(x,h,v,a,b,c,col,{lit:true,shade:1.7});},true);
  g.add(body);
  // Tubes that flicker or belong to the emergency lighting have their own material.
  for(const [list,k,s] of [[out.weak,1,1.7],[out.alarm,2,1.6]])if(list.length){const m=new T.MeshBasicMaterial({color:k===2?0xff3018:0xe6f4ff,toneMapped:false});G?.neon.push([m,s,k]);if(k===2)m.onBeforeCompile=q=>{q.fragmentShader=q.fragmentShader.replace('#include <color_fragment>','diffuseColor.rgb*=vec3(1.,.09,.04);');};for(const [x,h,v,a,b,c] of list){const t=new T.Mesh(boxGeo,m);t.scale.set(a,b,c);t.position.set(x,h,v);g.add(t);}}
  if(G)for(const m of G.cones(out.cones))g.add(m);
  if(out.globes.length){ // frosted lamps, and their glint on the tiles below
   const one=new T.SphereGeometry(.12,14,10).toNonIndexed().attributes.position.array,p=new Float32Array(one.length*out.globes.length);
   out.globes.forEach((q,i)=>{for(let k=0;k<one.length;k++)p[i*one.length+k]=one[k]+q[k%3];});
   const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(p,3));const m=new T.Mesh(geo,new T.MeshBasicMaterial({color:0xffc98a}));m.material.color.multiplyScalar(1.3);g.add(m);const r=G?.mirror(m,F,.5);if(r)g.add(r);
  }
  for(const s of out.signs){const m=textPlane(s.t,s.w,s.tall,{bg:s.bg,fg:s.fg,glow:s.glow,size:s.tall<.5?.7:.62});m.position.set(...s.at);m.rotation.set(s.pitch,s.yaw,0);
   if(s.k||s.glow>.6){m.material=m.material.clone();G?.neon.push([m.material,s.glow,s.k===1?1:0]);}g.add(m);if(s.mirror&&G){const r=G.mirror(m,F,.24);if(r)g.add(r);}}
  // Models in cells, small goods without shadows; phones cast only the big ones.
  for(const m of R.set(out.kit,!Places.touch))g.add(m);for(const m of R.set(out.goods,false))g.add(m);
  for(const m of [...R.stains(out.marks),...R.screens(out.screens),...out.meshes])g.add(m);
  if(typeof Autos!=='undefined'&&Autos.on)for(const m of Autos.set(out.things))g.add(m);
  if(z.name==='atrium')tree(g);if(z.name==='cinema'&&tool.projector)projector(g,tool.projector,z.o);
  inside.add(g);g.updateMatrixWorld(true);
 }
 function tree(g){
  if(typeof Flora==='undefined')return;
  // The fir of the woods without the snow on its boughs, leaning a little.
  const wild=Flora.tree(1),q=wild.geometry.clone(),uv=q.attributes.uv,on=[],pad=i=>uv.getX(i)<.5&&uv.getY(i)>.5&&!(abs(uv.getX(i)-.25)<.001&&abs(uv.getY(i)-.75)<.001),I=q.index.array;
  for(let i=0;i<I.length;i+=3)if(!(pad(I[i])&&pad(I[i+1])&&pad(I[i+2])))on.push(I[i],I[i+1],I[i+2]);q.setIndex(on);
  const t=new T.Group(),mat=new T.MeshLambertMaterial({map:wild.material.map,vertexColors:true,side:T.DoubleSide,alphaTest:.42}),fir=new T.Mesh(q,mat);G?.lit(mat,true);fir.scale.set(1.15,1.05,1.15);fir.castShadow=fir.receiveShadow=true;t.add(fir);
  const H=6.3;const deco=bake(y=>{for(let i=0;i<120;i++){const k=i/120,a=i*1.01,r=(.13+.24*(1-k))*H*.72;if(i%9===4)continue;y.ball(cos(a)*r,H*(.13+.82*k),sin(a)*r,.05,.065,.05,[0xffc35a,0xff8a30,0xffd890,0xff4a34,0x6fb0ff,0x6fe08a][i%6],{lit:true,shade:i>70&&i<92?.12:2.3});}
   y.use('glaze');for(let i=0;i<46;i++){const k=i/46,a=i*2.4,r=(.12+.25*(1-k))*H*.7;if(i%7===3)continue;y.ball(cos(a)*r,H*(.12+.8*k),sin(a)*r,.085,.09,.085,[0xb3231f,0xc79a3c,0xbfc6cc][i%3]);}
   for(let i=0;i<5;i++)y.box(.1,H+.02,0,.07,.46,.05,0xffd98a,{lit:true,shade:1.8,roll:i*PI/5+.4});},true);
  t.add(deco);t.position.set(2,.95,2);t.rotation.set(.05,0,-.07);g.add(t);
 }
 // A faint cone from the projector to the screen.
 function projector(g,[u,h,v],o){
  // Soft sheets fanned out from the lens, brightest near it.
  const L=12.2,P=[],A=[];for(let i=0;i<7;i++){const h=(i-3)/3.4,q=(x,y,z,u,t)=>{P.push(x,y,z);A.push(u,t,1-h*h);};for(const t of [0,1])for(const [a,b] of [[-1,0],[1,0],[1,1],[-1,0],[1,1],[-1,1]])if(!t)q(a*(.08+b*5.4),h*(.05+b*1.5),-L*b,a,b);}
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(P,3));geo.setAttribute('fan',new T.Float32BufferAttribute(A,3));
  const m=new T.Mesh(geo,new T.ShaderMaterial({uniforms:{t:Glow.U.mlOn},transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,toneMapped:false,
   vertexShader:'attribute vec3 fan;varying vec3 q;varying vec2 w;void main(){q=fan;w=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:'uniform vec4 t;varying vec3 q;varying vec2 w;void main(){float d=q.y*5.4+.08,u=w.x/d,e=1.-u*u;gl_FragColor=vec4(vec3(.6,.74,1.)*e*e*q.z*(.012+.075*pow(1.-q.y,2.5))*smoothstep(1.,.9,q.y)*(.75+.25*sin(u*23.+2.)*sin(u*9.))*(.7+.3*t.y)*t.x,1.);}'}));
  m.position.set(o[0]+u,o[1]+h,o[2]+v);m.rotation.set(.07,.24,0);m.frustumCulled=false;m.renderOrder=4;g.add(m);
 }
 // Shadow casters (roof with the round hole, near walls), light shafts, snowfall.
 const DOME={u:-3,v:-2,r:8.6};
 function shell(hall,inside){
  const g=new T.Group(),cast=new T.MeshBasicMaterial({colorWrite:false,depthWrite:false,side:T.DoubleSide});
  const lid=new T.Shape([[-W,-D],[W,-D],[W,D],[-W,D]].map(q=>new T.Vector2(...q))),hole=new T.Path();hole.absarc(DOME.u,-DOME.v,DOME.r,0,TAU,true);lid.holes.push(hole);
  const roof=new T.Mesh(new T.ShapeGeometry(lid,40).rotateX(-PI/2),cast);roof.position.y=9.1;roof.castShadow=true;g.add(roof);
  // Ribs and the panes that are left throw their pattern on the floor.
  for(let i=0;i<14;i++){const a=i*TAU/14,m=new T.Mesh(boxGeo,cast);if(i===2||i===3)continue;m.scale.set(DOME.r,.12,.16);m.position.set(DOME.u+cos(a)*DOME.r/2,9.5,DOME.v+sin(a)*DOME.r/2);m.rotation.y=-a;m.castShadow=true;g.add(m);}
  for(const r of [3.2,6]){const m=new T.Mesh(new T.TorusGeometry(r,.09,5,40).rotateX(PI/2),cast);m.position.set(DOME.u,9.5,DOME.v);m.castShadow=true;g.add(m);}
  shade(g,0,4.6,D,W*2,9.2,.3);shade(g,W,4.6,-18,.3,9.2,32);shade(g,W,4.6,19,.3,9.2,30);
  const list=[{x:DOME.u,y:9,z:DOME.v,r:DOME.r*.94,floor:.1},...hall.ground];
  for(const v of [-11.6,-7.2,7.2,11.6])list.push({x:-49.8,y:HF+2.45,z:-1+v,w:3,h:2.4,yaw:PI/2,n:[-1,0],floor:HF+F});
  if(G)for(const m of G.shafts(list))g.add(m);
  // Snow drifts in through the broken dome.
  const n=Places.touch?110:240,p=new Float32Array(n*3),geo=new T.BufferGeometry();for(let i=0;i<n;i++){const a=rnd(0,TAU),r=Math.sqrt(rnd())*3.6;p[i*3]=3.6+cos(a)*r;p[i*3+1]=rnd(0,9);p[i*3+2]=2.2+sin(a)*r;}
  geo.setAttribute('position',new T.BufferAttribute(p,3));const fall=new T.Points(geo,new T.ShaderMaterial({uniforms:{t:{value:0},k:{value:1},s:{value:2}},transparent:true,depthWrite:false,toneMapped:false,
   vertexShader:'uniform float t,s;varying float a;void main(){vec3 p=position;float h=mod(p.y-t*(.75+.4*fract(p.x*7.3)),9.);p.y=h;float k=(9.-h);p.x+=k*.42+.35*sin(t*.9+position.z*3.);p.z+=k*.3+.35*cos(t*.7+position.x*3.);a=smoothstep(0.,.5,h)*smoothstep(9.,7.6,h);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);gl_PointSize=s*(.7+.6*fract(position.z*5.1));}',
   fragmentShader:'uniform float k;varying float a;void main(){vec2 q=gl_PointCoord-.5;gl_FragColor=vec4(vec3(.86,.92,1.)*k,a*.8*smoothstep(.5,.2,length(q)));}'}));
  fall.frustumCulled=false;fall.renderOrder=5;fall.onBeforeRender=r=>{const u=fall.material.uniforms;u.t.value=performance.now()/1000%4000;u.k.value=.5*max(Daycycle.exposure??1,.4)+.35*(Daycycle.daylight||0);u.s.value=max(1.6,innerHeight/(v?.frameHeight||20)*.055)*r.getPixelRatio();};g.add(fall);
  inside.add(g);g.updateMatrixWorld(true);
 }

 // ---------- Outside ----------
 // The block with the gallery stands two storeys high along the far sides, the
 // near part is lower; a brick gate house with a clock leads in from the south.
 const LOWROOF=5.4,HIGH=9.6;
 function facade(y){
  const wall=0xb39a84,band=0x3f7f78,trim=0xcfc4b0;
  const face=(u,v,w,d,h)=>{y.box(u,h/2,v,w,h,d,wall);y.box(u,.5,v,w+.1,1,d+.1,brick);y.box(u,h-.9,v,w+.06,.16,d+.06,band);y.box(u,h+.12,v,w+.3,.3,d+.3,trim);y.box(u,h+.3,v,w+.3,.1,d+.3,0xf2f8ff);};
  face(0,-D,W*2+.7,.7,HIGH);face(-W,0,.7,D*2,HIGH);face(W,-25,.7,18,HIGH);face(-41,D,18.4,.7,HIGH);
  y.box(9,HIGH/2+LOWROOF/2,GN,82,HIGH-LOWROOF+.4,.6,wall);y.box(9,HIGH+.12,GN,82.3,.3,.9,trim);y.box(GW,HIGH/2+LOWROOF/2,9,.6,HIGH-LOWROOF+.4,50,wall);y.box(GW,HIGH+.12,9,.9,.3,50.3,trim);
  for(let i=0;i<9;i++)y.box(-24+i*8.4,7.6,GN+.33,3.6,1.5,.06,i%4===1?0xe6a95c:0x1a2836,{lit:true,shade:i%4===1?.55:.6});for(let i=0;i<5;i++)y.box(GW+.33,7.6,-10+i*9,.06,1.5,3.6,i===2?0xe6a95c:0x1a2836,{lit:true,shade:.55});
  y.box(0,HIGH,-25,W*2,.3,18,0x6f7a80);y.box(-41,HIGH,9,18,.3,50,0x6f7a80);y.box(9,LOWROOF-.1,9,82,.3,50,0x6f7a80);
  for(const s of [-1,1])face(s*21.3-(s<0?-.0:-7.3*0),D,s<0?21.4:0.01,.7,LOWROOF);face(27.3,D,45.4,.7,LOWROOF);
  face(W,-9,.7,14,LOWROOF);face(W,19,.7,30,LOWROOF);y.box(W,LOWROOF-.6,1,.7,1.2,6,wall);y.box(W+.4,3.4,1,.1,.5,6.4,band);
  // Dome: ribs on a drum, half the glass gone, snow on what is left.
  const {u,v:w,r}=DOME;y.cyl(u,LOWROOF,w,r+.6,r+.6,1.2,wall,28);y.cyl(u,LOWROOF+1.15,w,r+.75,r+.75,.2,trim,28);
  const N=14,at=(i,k)=>{const a=i*TAU/N,q=r*cos(k*PI/2/4),h=LOWROOF+1.3+3.4*sin(k*PI/2/4);return [u+cos(a)*q,h,w+sin(a)*q];};
  for(let i=0;i<N;i++)for(let k=0;k<4;k++){if((i===2||i===3)&&k>0)continue;const A=at(i,k),B=at(i,k+1),C=at(i+1,k),E=at(i+1,k+1);y.tube(A,B,.09,.08,0x59646a,5);y.tube(A,C,.06,.06,0x59646a,5);
   if((i*5+k*3)%4===1&&!(i===3))y.piece({p:[...A,...C,...E,...A,...E,...B].map((q,j)=>q),n:Array(6).fill([cos((i+.5)*TAU/N)*.7,.7,sin((i+.5)*TAU/N)*.7]).flat()},0,0,0,1,1,1,0x33505e);else if((i+k)%5===2)y.lump((A[0]+E[0])/2,(A[1]+E[1])/2-.1,(A[2]+E[2])/2,.9,.25,.9,i%3);}
  y.cyl(u,LOWROOF+1.2,w,r+.1,r+.1,.06,0x4a3826,28,{lit:true,shade:.55});y.ball(u,LOWROOF+4.8,w,.5,.4,.5,0x59646a);
  for(const [a,b,k] of [[14,24,0],[30,-6,1],[40,14,2],[-24,26,1]]){y.box(a,LOWROOF+.9,b,3.4,1.6,2.6,0x8e969b);y.cyl(a,LOWROOF+1.7,b,.9,.9,.25,0x5c6469,12);y.lump(a,LOWROOF+1.65,b+.4,1.7,.4,1,k);}
  for(const [a,b] of [[-20,-27],[8,-24],[34,-26],[-42,4],[-40,22]]){y.box(a,HIGH+.8,b,3,1.4,2.4,0x8e969b);y.lump(a,HIGH+1.45,b,1.6,.4,1.2,0);}
  for(const [a,b,q] of [[22,2,3],[42,28,2.4],[-14,16,2.6],[10,28,2.2],[36,-12,2.4]])y.lump(a,LOWROOF,b,q*1.4,.4,q,1);for(const [a,b,q] of [[-30,-24,3],[20,-28,3],[-44,-10,2.4],[-36,28,2.4]])y.lump(a,HIGH+.1,b,q*1.4,.4,q,1);
  // Gate house.
  for(const s of [-1,1]){for(const [q,h] of [[5.4,8.2],[9.4,5.9]]){y.box(s*q,h/2,D+1.4,2.2,h,3.2,brick);for(let i=1;i<h/.9;i++)y.box(s*q,i*.9,D+1.4,2.24,.06,3.24,0x6a3c2f);y.box(s*q,h+.15,D+1.4,2.7,.34,3.7,trim);y.lump(s*q,h+.25,D+1.4,1.4,.3,1.8,1);y.box(s*q,h*.42,D+3.03,.8,1.1,.06,0xffc98a,{lit:true,shade:.9});}y.box(s*7.4,2.6,D+.9,2,5.2,1.6,brick);}
  y.box(0,8.3,D+1,8.8,3.2,1.7,brick);y.box(0,10,D+1,9.4,.3,2.1,trim);y.box(0,6.55,D+1.2,8.8,.3,2.2,trim);
  // Gable with a clock.
  y.piece({p:[-1,0,1,1,0,1,0,1,1, 1,0,-1,-1,0,-1,0,1,-1, -1,0,-1,-1,0,1,0,1,1, -1,0,-1,0,1,1,0,1,-1, 1,0,1,1,0,-1,0,1,-1, 1,0,1,0,1,-1,0,1,1],n:[0,0,1,0,0,1,0,0,1,0,0,-1,0,0,-1,0,0,-1,-.4,.9,0,-.4,.9,0,-.4,.9,0,-.4,.9,0,-.4,.9,0,-.4,.9,0,.4,.9,0,.4,.9,0,.4,.9,0,.4,.9,0,.4,.9,0,.4,.9,0]},0,10.1,D+1,4.9,1.9,1.1,0x8b3a30);
  y.cyl(0,10.75,D+2.1,.72,.72,.12,0xe9e2d0,24,{pitch:PI/2});for(let i=0;i<12;i++)y.box(sin(i*TAU/12)*.56,10.78+cos(i*TAU/12)*.56,D+2.24,.05,.05,.02,dark);y.box(0,10.95,D+2.24,.05,.4,.02,dark);y.box(.14,10.72,D+2.24,.32,.05,.02,dark);
  // The arch over the doors, glass front behind it.
  for(let i=0;i<13;i++){const a=PI*i/12;y.box(cos(a)*3.7,3.7+sin(a)*2.5,D+2.1,1.02,.7,.5,0x24503f,{roll:a-PI/2});}
  y.box(0,3.7,D+1.8,7.6,.24,2.8,dark);y.lump(0,3.8,D+2.2,3.9,.3,1.5,2);for(let i=-2;i<=2;i++)y.box(i*1.4,3.55,D+2,.5,.04,.5,0xffe2b0,{lit:true,shade:1.8});
  for(const s of [-1,1])for(let i=0;i<(s<0?3:6);i++){const a=s*(14.4+i*5.6);y.box(a,1.95,D+.4,3.8,2.5,.08,i%3===1?0xffc27a:0x1a2836,{lit:true,shade:i%3===1?.9:.8});if(i%2===0)for(let q=0;q<4;q++)y.box(a,1.1+q*.55,D+.5,4.1,.26,.07,0x6a4a36,{roll:rnd(-.08,.08)});}
  for(const [a,q] of [[-38,2.6],[-20,3],[16,2.7],[31,2.4],[44,2.6]])y.lump(a,-.05,D+1.2,q,.6,1,1);for(const [a,q] of [[-20,2.8],[12,2.4]])y.lump(W+1.2,-.05,a,1,.6,q,1);
 }
 function dress(outside){
  for(const m of bake(y=>{y.box(10,LOWROOF+.25,19,24,.05,9,0x3a3d40);letters(y,'HELP',10,LOWROOF+.32,19,7.2);},'paint').children.slice())outside.add(m);
  const p=(t,w,h,x,y,z,o)=>{const m=textPlane(t,w,h,o);m.position.set(x,y,z);outside.add(m);return m;};
  p('PINE RIDGE',7.6,1.3,0,8.75,D+1.88,{bg:'#5e1712',fg:'#ffe9c4',glow:1.35,size:.66});p('MALL',3.4,.95,0,7.45,D+1.88,{bg:'#16344a',fg:'#dff1ff',glow:1.2,size:.72});p('WELCOME',5.6,.62,0,4.3,D+3.24,{bg:'#24503f',fg:'#ffd98a',glow:1.1,size:.72});
  for(const [t,u,bg] of [['CINEMA 4',-41,'#1f2f52'],['FOOD COURT',25,'#29482f']])p(t,7,1.1,u,t[0]==='C'?7.6:4.05,D+.48,{bg,fg:'#ffe9c4',glow:1.1});
 }
 // The flat roof over the ground floor can be walked; the taller block is a wall.
 // The brick piers of the gate house, solid once every car has its place.
 P.mallPiers=function(){for(const s of [-1,1])this.solid(X+s*7.4,Z+D+1.4,3.1,1.6);};
 P.mallRoof=function(yard){
  const y=ground(X,Z)+LOWROOF+.22,T1=(u,v,hw,hl,h)=>this.top({x:X+u,z:Z+v,yaw:0,hw,hl,h,y:y-.6});
  T1(9,9,41,25,.6);T1(9,D,41.3,.3,1.0);T1(W,9,.3,25,1.0);T1(0,-25,W,9.3,5);T1(-41,9,9.3,25,5);
  for(let i=-3;i<=3;i++){const q=(i/3.5)*(DOME.r+.7);T1(DOME.u+q,DOME.v,1.4,Math.sqrt(max(1,(DOME.r+.7)**2-q*q)),5);}
  T1(0,D+1,6.5,1.6,5);for(const [a,b] of [[14,24],[30,-6],[40,14],[-24,26]])T1(a,b,1.7,1.3,2.2);
  this.ladder(yard,X+W+1.05,Z+22,X+W-.75,Z+22,y);this.ladder(yard,X-13,Z+D+1.05,X-13,Z+D-.75,y);
  const at=(u,v,a=0)=>yard.at(X+u,y,Z+v,a);
  if(this.lot&&Autos.D.tent)for(const [n,u,v,a,r] of [['dome',29,27,.2,1.3],['tent',25,29.4,2.6,1.2],['camp',-20,10.5,1.4,1.2],['dome',-24.2,12,.7,1.3]]){this.lot.add(n,X+u,Z+v,a,{snow:.7,pose:{y,pitch:0,roll:0,top:false}});T1(u,v,r,r,1.5);}
  else{Places.tent(at(29,26.5,.2),0x6b5b3a);T1(29,26.5,2.2,3,1.8);Places.tent(at(-20,10.5,1.4));T1(-20,10.5,3,2.2,1.8);}
  fire(at(24,25),1.1);for(const [u,v,a] of [[22.4,24,.6],[25.2,23.6,-.5],[22.8,26.8,2.4]]){const q=at(u,v,a);q.box(0,.4,0,.55,.07,.55,0x2f6d8a);q.box(0,.7,-.25,.55,.55,.06,0x2f6d8a);}
  for(let i=0;i<9;i++){const q=at(33.4+(i%3)*.75,28+floor(i/3)*.8,.1*i);q.box(0,.3,0,.6,.6,.6,[0x8a6a3a,0x6b5b45,0x4d5a42][i%3]);}
  const s=at(-28,-8,.4);for(const k of [-1,1])s.tube([k*.9,0,0],[0,2.6,0],.05,.05,steel,5);s.tube([0,0,1.2],[0,2.6,0],.05,.05,steel,5);s.dome?.(0,2.6,0,.7,.35,.7,0xb8c2c8);s.ball(0,3.1,0,.1,.1,.1,0xff4030,{lit:true,shade:2.2});
  for(const [u,v] of [[26,30.5],[-22.5,15.5],[40,4],[36,20]])this.cache(X+u,Z+v,y);
 };
})();
