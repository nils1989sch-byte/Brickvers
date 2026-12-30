'use strict';
// The inventory page: the survivor by a lantern in the snow at night with the guns
// at hand beside him, the backpack as a fine grid (pack.js), and at the right what
// is selected, turning in 3D, above everything that can be built (loot.js PLANS).
// While it is open the main canvas draws only this small stage, the world rests.
// Every tile shows a real model, photographed once by the same renderer and cut out.
// A slot: click, Enter or ✕ opens its menu (arm, move, turn, put down); dragging
// moves. R or □ turns what is being moved.
// Bag.picture(id,r)   a photo for a tile, r: turned     Bag.warm()  one photo ahead
// Bag.show() / close() / key(event) / move(dx,dy)     page and walking the tiles
// Bag.tint(id)     colour of a tile's ground
// Bag.back()       ○: first closes the menu or stops moving, then the page
// Bag.draw(dt)     from frame() in play.js while open
// MODELS: own models replace the built ones: put a GLB through art/autos (gear)
// under the tile's id, e.g. 'metal', 'tape', 'tech', 'chem', 'silencer', 'drum'.
const Bag=(()=>{
 const T=THREE;let stage=null,open=false,direct=false,last=null,turn=.42,spin=0,now=0,held=null,menu=null,drag=null;
 const B={show,close,key,move,back,draw,picture,warm,tint,turn:()=>twist(),get open(){return open;},get stage(){return stage;},get ready(){return !queue.length;}};
 const calm=()=>typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion:reduce)').matches;
 const TINT={rifle:'116,140,160',shotgun:'116,140,160',axe:'116,140,160',frag:'150,96,62',molotov:'150,96,62',metal:'132,138,142',tape:'150,146,128',tech:'74,132,104',chem:'86,122,168'};
 function tint(id){return TINT[id]||'116,140,160';}
 // Drawn surfaces: worn metal, cloth, a circuit board, labels.
 const sheets=new Map();
 function sheet(name,w,h,f){
  if(!sheets.has(name)){const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'),w,h);const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;if(!['worn','cloth','fade'].includes(name))t.colorSpace=T.SRGBColorSpace;sheets.set(name,t);}
  return sheets.get(name);
 }
 const worn=()=>sheet('worn',256,256,(x,w,h)=>{x.fillStyle='#c4c4c4';x.fillRect(0,0,w,h);for(let i=0;i<900;i++){const k=Math.random()*255|0;x.fillStyle='rgba('+k+','+k+','+k+',.12)';const a=Math.random()*14+1;x.fillRect(Math.random()*w,Math.random()*h,a,a*.4);}x.lineWidth=.7;for(let i=0;i<130;i++){x.strokeStyle=Math.random()<.6?'rgba(255,255,255,.35)':'rgba(40,40,40,.4)';const a=Math.random()*w,b=Math.random()*h;x.beginPath();x.moveTo(a,b);x.lineTo(a+Math.random()*50-25,b+Math.random()*16-8);x.stroke();}});
 const cloth=()=>{const t=sheet('cloth',64,64,(x,w,h)=>{x.fillStyle='#b9b9b9';x.fillRect(0,0,w,h);for(let i=0;i<w;i+=4)for(let j=0;j<h;j+=4){x.fillStyle=(i+j)%8?'#a2a2a2':'#d6d6d6';x.fillRect(i,j,3,3);}});t.repeat.set(5,5);return t;};
 const M=(c,r=.6,m=.15,more={})=>new T.MeshStandardMaterial({color:c,roughness:r,metalness:m,...more});
 // Real surfaces of room.js: metres per tile, relief, contrast.
 const W=(m,kind,size,depth=1,tone=1)=>typeof Room!=='undefined'&&Room.wrap?Room.wrap(m,kind,{size,depth,tone}):m;
 const lazy=f=>{let m;return ()=>m||(m=f());};
 const STEEL=lazy(()=>M(0xb4bbc0,.42,.95,{map:worn(),roughnessMap:worn()})),RUST=lazy(()=>W(M(0x96532a,.95,.55,{map:worn()}),'metal',.3,2.2,1.5)),DARK=lazy(()=>W(M(0x3a3f45,.5,.6),'metal',.35,1,.8)),TAPE=lazy(()=>M(0xaeb4b8,.42,.55)),GOLD=lazy(()=>M(0xd7a846,.3,.95)),
  CLOTH=lazy(()=>W(M(0x646a4c,.95,0),'linen',.13,1.5)),STRAP=lazy(()=>W(M(0x34382a,.95,0),'linen',.06,1.5)),PLATE=lazy(()=>W(M(0x2b3036,.9,0),'linen',.12,1.5));
 const mk=f=>()=>{const g=new T.Group(),add=(geo,m,x=0,y=0,z=0,rx=0,ry=0,rz=0)=>{const o=new T.Mesh(geo,typeof m==='function'?m():m);o.position.set(x,y,z);o.rotation.set(rx,ry,rz);g.add(o);return o;};f(add);return g;};
 // Boxes with rounded edges, so that they catch the light.
 function box(w,h,d,k=.2){
  const e=min(w,h,d)*k,a=w/2-e,b=h/2-e,R=min(a,b,e*1.5),s=new T.Shape();
  s.moveTo(-a+R,-b);s.lineTo(a-R,-b);s.quadraticCurveTo(a,-b,a,-b+R);s.lineTo(a,b-R);s.quadraticCurveTo(a,b,a-R,b);s.lineTo(-a+R,b);s.quadraticCurveTo(-a,b,-a,b-R);s.lineTo(-a,-b+R);s.quadraticCurveTo(-a,-b,-a+R,-b);
  const g=new T.ExtrudeGeometry(s,{depth:d-2*e,bevelEnabled:true,bevelSize:e,bevelThickness:e,bevelSegments:3,curveSegments:5});g.translate(0,0,-d/2+e);return g;
 }
 const rod=(r,h,n=32,r2=r)=>new T.CylinderGeometry(r2,r,h,n),ring=(r,t,n=48)=>new T.TorusGeometry(r,t,12,n),turned=(pts,n=40)=>new T.LatheGeometry(pts.map(([x,y])=>new T.Vector2(x,y)),n);
 const nut=(r,h)=>{const s=new T.Shape();for(let i=0;i<6;i++)s[i?'lineTo':'moveTo'](cos(i*TAU/6)*r,sin(i*TAU/6)*r);const o=new T.Path();o.absarc(0,0,r*.52,0,TAU,true);s.holes.push(o);return new T.ExtrudeGeometry(s,{depth:h,bevelEnabled:true,bevelSize:.006,bevelThickness:.006,bevelSegments:2,curveSegments:20}).rotateX(-Math.PI/2);};
 const gear=(r,h,n=11)=>{const s=new T.Shape();for(let i=0;i<n;i++){const a=i*TAU/n,w=TAU/n;for(const [k,q] of [[0,.82],[.18,1],[.5,1],[.68,.82]])s[i||k?'lineTo':'moveTo'](cos(a+k*w)*r*q,sin(a+k*w)*r*q);}const o=new T.Path();o.absarc(0,0,r*.3,0,TAU,true);s.holes.push(o);for(let i=0;i<5;i++){const c=new T.Path();c.absarc(cos(i*TAU/5)*r*.55,sin(i*TAU/5)*r*.55,r*.11,0,TAU,true);s.holes.push(c);}return new T.ExtrudeGeometry(s,{depth:h,bevelEnabled:true,bevelSize:.007,bevelThickness:.007,bevelSegments:2,curveSegments:20}).rotateX(-Math.PI/2);};
 const bolt=(add,x,y,z,len,rx=0,ry=0,rz=0)=>{const g=new T.Group();for(const [geo,at] of [[rod(.052,.045,6),len/2],[rod(.026,len),0],...[...Array(6)].map((_,i)=>[ring(.027,.005,16).rotateX(Math.PI/2),-len/2+.012+i*.018])]){const o=new T.Mesh(geo,STEEL());o.position.y=at;g.add(o);}const h=add(new T.BufferGeometry(),STEEL,x,y,z,rx,ry,rz);h.add(g);};
 const label=(name,top,big,c)=>sheet('label-'+name,512,128,(x,w,h)=>{x.fillStyle='#e8e0cc';x.fillRect(0,0,w,h);x.fillStyle=c;x.fillRect(0,0,w,26);x.fillRect(0,h-12,w,12);x.fillStyle='#22262a';for(const o of [30,286]){x.font='800 40px Barlow,sans-serif';x.fillText(big,o,78);x.font='600 17px Barlow,sans-serif';x.fillText(top,o,102);}});
 const bottle=(add,c,name,top,big,x,z,k)=>{
  const P=M(c,.28,.05);add(turned([[0,0],[.094,0],[.1,.012],[.1,.2],[.092,.235],[.052,.268],[.044,.275],[.044,.3],[0,.3]].map(q=>q.map(n=>n*k))),P,x,0,z);
  add(turned([[0,.36],[.044,.36],[.05,.352],[.05,.296],[.044,.29]].map(q=>q.map(n=>n*k))),M(0xe9e4d8,.5,0),x,0,z);for(let i=0;i<14;i++){const a=i*TAU/14;add(box(.008*k,.05*k,.008*k),M(0xd8d2c4,.6,0),x+sin(a)*.05*k,.325*k,z+cos(a)*.05*k);}
  add(new T.CylinderGeometry(.1015*k,.1015*k,.12*k,40,1,true),M(0xffffff,.75,0,{map:label(name,top,big,'#'+c.toString(16).padStart(6,'0'))}),x,.11*k,z,0,-1.3);
 };
 const shells=(add,c,n)=>{for(let i=0;i<n;i++){const x=(i-(n-1)/2)*.13;add(turned([[0,.075],[.049,.075],[.049,.255],[.042,.268],[0,.262]]),M(c,.42,.02),x,0,0);for(const y of [.11,.14,.17,.2])add(ring(.049,.0022,32).rotateX(Math.PI/2),M(c,.5,.02),x,y,0);add(turned([[0,0],[.056,0],[.056,.012],[.051,.016],[.051,.085],[0,.085]]),GOLD,x,0,0);}};
 const MODELS={
  metal:mk(add=>{add(gear(.17,.045),STEEL,-.1,.02,.08);add(nut(.075,.05),STEEL,.17,.02,.17,0,.3);add(nut(.055,.04),RUST,-.02,.09,.13,.1,.2);bolt(add,.13,.06,-.03,.26,1.45,0,.9);bolt(add,-.2,.055,-.16,.2,1.5,0,-.5);add(turned([[.03,0],[.045,0],[.045,.34],[.03,.34],[.03,0]]),RUST,.02,.05,-.2,0,.15,-1.42);const c=[];for(let i=0;i<=90;i++){const a=i*TAU/15;c.push(new T.Vector3(cos(a)*.04,i*.0024,sin(a)*.04));}add(new T.TubeGeometry(new T.CatmullRomCurve3(c),180,.008,8),STEEL,.25,.045,0,1.3,0,.3);}),
  tape:mk(add=>{const s=new T.Shape();s.absarc(0,0,.2,0,TAU);const h=new T.Path();h.absarc(0,0,.118,0,TAU,true);s.holes.push(h);add(new T.ExtrudeGeometry(s,{depth:.125,bevelEnabled:true,bevelSize:.005,bevelThickness:.005,curveSegments:48}),TAPE,0,.2,-.0625);for(const z of [-.069,.069])for(const q of [.135,.152,.168,.184])add(ring(q,.0012,64),M(0x6f767b,.6,.2),0,.2,z);
   add(new T.CylinderGeometry(.117,.117,.142,48,1,true).rotateX(Math.PI/2),M(0xb58d5c,.95,0,{side:T.DoubleSide}),0,.2,0);add(new T.CylinderGeometry(.106,.106,.142,48,1,true).rotateX(Math.PI/2),M(0xa07a4c,.95,0,{side:T.DoubleSide}),0,.2,0);const q=add(new T.PlaneGeometry(.17,.125,10,1).rotateX(-Math.PI/2),M(0xaeb4b8,.42,.5,{side:T.DoubleSide}),.085,.006,0),a=q.geometry.attributes.position;for(let i=0;i<a.count;i++)a.setY(i,Math.max(0,a.getX(i)-.02)**2*4);q.geometry.computeVertexNormals();}),
  tech:mk(add=>{const pcb=sheet('pcb',512,384,(x,w,h)=>{x.fillStyle='#175438';x.fillRect(0,0,w,h);x.strokeStyle='#2f8a5c';x.lineWidth=4;for(let i=0;i<46;i++){let a=Math.random()*w,b=Math.random()*h;x.beginPath();x.moveTo(a,b);for(let k=0;k<3;k++){k%2?b+=Math.random()*120-60:a+=Math.random()*180-90;x.lineTo(a,b);}x.stroke();x.fillStyle='#d9b45a';x.beginPath();x.arc(a,b,6,0,TAU);x.fill();}x.fillStyle='rgba(240,245,240,.8)';x.font='600 20px Barlow,sans-serif';for(let i=0;i<9;i++)x.fillText('C'+(10+i),30+Math.random()*430,30+Math.random()*330);});
   add(new T.BoxGeometry(.54,.018,.27),[M(0x123f2a,.6,.1),M(0x123f2a,.6,.1),M(0xffffff,.42,.1,{map:pcb}),M(0x123f2a,.6,.1),M(0x123f2a,.6,.1),M(0x123f2a,.6,.1)],0,.03,0);
   add(box(.12,.028,.12,.1),M(0x15181b,.5,.1),-.06,.053,0);add(box(.075,.006,.075),STEEL,-.06,.07,0);for(let i=0;i<8;i++)for(const s of [-1,1])add(box(.007,.012,.02),STEEL,-.105+i*.013,.044,s*.068);
   for(let i=0;i<6;i++)add(box(.085,.06,.007,.1),M(0x2c3238,.35,.8),.115,.072,-.075+i*.02);for(const [x,z,w,d] of [[.16,.085,.09,.05],[-.19,-.07,.055,.075]])add(box(w,.024,d,.12),M(0x15181b,.5,.1),x,.05,z);
   for(const [x,z,c] of [[.04,.1,0x27468f],[.085,.1,0x27468f],[-.2,.06,0x30353b],[-.155,.08,0x30353b]]){add(rod(.018,.066),M(c,.35,.1),x,.073,z);add(rod(.0165,.002),STEEL,x,.107,z);}for(let i=0;i<14;i++)add(box(.018,.004,.034),GOLD,-.13+i*.028,.041,-.118);for(const [x,z] of [[.225,.105],[-.24,.11],[.235,-.11]])add(ring(.012,.004,20).rotateX(Math.PI/2),GOLD,x,.04,z);}),
  chem:mk(add=>{bottle(add,0x2b67ad,'a','Frostschutz','ETHANOL',-.06,-.03,1.3);bottle(add,0xc4581a,'b','Reiniger','ACETON',.05,.16,.86);}),
  silencer:mk(add=>{add(turned([[.022,-.23],[.06,-.23],[.074,-.215],[.074,.205],[.066,.225],[.022,.225],[.022,-.23]]).rotateZ(Math.PI/2),DARK,0,.12,0);for(let i=0;i<9;i++)add(ring(.0745,.004,40).rotateY(Math.PI/2),M(0x191c20,.6,.4),-.17+i*.018,.12,0);for(const x of [.02,.15])add(rod(.078,.05,40).rotateZ(Math.PI/2),TAPE,x,.12,0);add(rod(.05,.05).rotateZ(Math.PI/2),STEEL,.245,.12,0);for(let i=0;i<5;i++)add(ring(.05,.003,32).rotateY(Math.PI/2),STEEL,.228+i*.009,.12,0);}),
  drum:mk(add=>{for(const x of [-.095,.095]){for(let i=0;i<7;i++)add(box(.12,.085,.075,.16),DARK,x,.05+i*.072,i*i*.0036,.05*i);for(let i=0;i<3;i++)add(box(.05,.012,.082),M(0x1c2024,.6,.3),x,.14+i*.09,.01+i*.012,.1+i*.09);for(let i=0;i<2;i++){const y=.545+i*.026;add(rod(.017,.1),GOLD,x,y,.15-i*.01,1.25);add(new T.ConeGeometry(.016,.045,20),M(0xb8703a,.3,.9),x,y+.023,.222-i*.01,1.25);}}for(const y of [.17,.31])add(box(.335,.05,.1,.14),TAPE,0,y,.02+y*.05,.12);}),
  quick:mk(add=>{shells(add,0x2f8a44,4);add(box(.58,.045,.05),DARK,0,.15,-.052);add(box(.58,.045,.05),DARK,0,.15,.052);for(const x of [-.275,.275])add(box(.035,.05,.15),STEEL,x,.15,0);}),
  dragon:mk(add=>{shells(add,0xc22a1c,3);for(const x of [-.13,0,.13]){add(new T.ConeGeometry(.046,.17,24),M(0xff7a18,.5,0,{emissive:0xff3a00,emissiveIntensity:.45}),x,.35,0);add(new T.ConeGeometry(.013,.09,20),M(0xffd27a,.5,0,{emissive:0xffa030,emissiveIntensity:.8}),x,.31,.03);}}),
  blade:()=>gun('axe'),
  vest:mk(add=>{for(const z of [-.075,.075])add(box(.38,.4,.055,.35),PLATE,0,.23,z);for(const s of [-1,1]){add(box(.06,.12,.17,.3),STRAP,s*.19,.2,0);add(box(.075,.045,.2,.35),STRAP,s*.12,.45,0);for(let i=0;i<4;i++)add(box(.16,.011,.012),STRAP,s*.09,.3+i*.028,.106);}for(let i=0;i<3;i++){add(box(.105,.15,.05,.3),CLOTH,-.118+i*.118,.12,.125);add(box(.105,.045,.056,.3),STRAP,-.118+i*.118,.185,.128);add(box(.02,.035,.012),DARK,-.118+i*.118,.165,.16);}}),
  ram:mk(add=>{for(const y of [.06,.19,.32])add(rod(.026,.7).rotateZ(Math.PI/2),STEEL,0,y,.05);for(const x of [-.34,-.14,.14,.34]){add(rod(.03,.36),STEEL,x,.19,.05);add(new T.SphereGeometry(.03,20,12),STEEL,x,.37,.05);add(new T.SphereGeometry(.03,20,12),STEEL,x,.01,.05);}for(const x of [-.2,.2]){add(box(.05,.13,.18),DARK,x,.17,-.06);add(rod(.05,.03).rotateX(Math.PI/2),M(0xffe7b8,.2,.1,{emissive:0xffc870,emissiveIntensity:.9}),x*.35,.25,.085);}}),
  pack:mk(add=>{add(box(.36,.44,.18,.3),CLOTH,0,.24,0);add(box(.38,.12,.21,.4),CLOTH,0,.44,.005);add(rod(.075,.42,32).rotateZ(Math.PI/2),M(0x7c5a3a,.95,0,{map:cloth()}),0,.56,0);for(const x of [-.13,.13])add(ring(.08,.008,32).rotateY(Math.PI/2),STRAP,x,.56,0).scale.set(4,1,1);add(box(.25,.2,.09,.3),CLOTH,0,.16,.12);add(box(.26,.07,.1,.35),STRAP,0,.25,.123);for(const a of [-1,1]){add(box(.075,.23,.13,.35),CLOTH,a*.205,.17,0);add(box(.03,.34,.014),STRAP,a*.085,.34,.112,-.03);add(box(.04,.03,.02),STEEL,a*.085,.24,.178);}add(box(.12,.028,.028),STRAP,0,.5,.09);})};
 function gun(n){return typeof Autos!=='undefined'&&Autos.on&&Autos.D[n]?Autos.solo(n):mk(add=>add(box(.08,.1,.7),DARK))();}
 const own=id=>typeof Autos!=='undefined'&&Autos.on&&Autos.D[id]?Autos.solo(id):null;
 const model=id=>own(id)||(MODELS[id]?MODELS[id]():['frag','molotov'].includes(id)?Toss.model(id):gun(id));
 function build(){
  if(stage)return;
  const scene=new T.Scene();
  const cam=new T.PerspectiveCamera(20,1,.1,40);
  const key=new T.DirectionalLight(0xffe2ba,2.1);key.position.set(-2.4,2.9,3.6);key.target.position.set(0,.9,0);
  key.castShadow=true;key.shadow.mapSize.setScalar(1024);Object.assign(key.shadow.camera,{left:-1.4,right:1.4,top:1.4,bottom:-1.4,near:.5,far:9});key.shadow.normalBias=.012;key.shadow.radius=4;
  const rim=new T.DirectionalLight(0x86bdff,3.4);rim.position.set(2.6,2.8,-3);
  scene.add(key,key.target,rim,new T.HemisphereLight(0x7f9fc4,0x1d2731,1));
  // Snow under his feet, fading into the night.
  const fade=sheet('fade',256,256,(x,w,h)=>{const g=x.createRadialGradient(128,128,10,128,128,128);g.addColorStop(0,'#fff');g.addColorStop(.5,'#8a8a8a');g.addColorStop(1,'#000');x.fillStyle=g;x.fillRect(0,0,w,h);});
  const drift=new T.PlaneGeometry(7,7,90,90).rotateX(-Math.PI/2),at=drift.attributes.position;
  for(let i=0;i<at.count;i++){const x=at.getX(i),z=at.getZ(i),d=hypot(x,z);at.setY(i,(sin(x*2.3+1)*cos(z*2.9)*.035+sin(x*7+z*5)*.008+sin(x*17-z*13)*.004)*clamp(d*1.4-.35,0,1));}drift.computeVertexNormals();
  const floor=new T.Mesh(drift,M(0x7f92a6,.95,0,{alphaMap:fade,transparent:true}));floor.receiveShadow=true;scene.add(floor);
  // The lantern: the only warm light of the page.
  const lamp=new T.Group(),put=(g,m,y)=>{const o=new T.Mesh(g,m);o.position.y=y;lamp.add(o);return o;},iron=M(0x3c4349,.45,.7);
  put(rod(.085,.05,32,.075),iron,.025);put(rod(.06,.03),iron,.065);const glow=put(turned([[.045,0],[.062,.05],[.06,.11],[.042,.16]]),new T.MeshBasicMaterial({map:sheet('flame',64,128,(x,w,h)=>{x.fillStyle='#a8480f';x.fillRect(0,0,w,h);for(let i=0;i<w;i+=16){const q=x.createRadialGradient(i+8,78,1,i+8,70,44);q.addColorStop(0,'#fff3cf');q.addColorStop(.3,'#ffc36a');q.addColorStop(1,'rgba(200,90,20,0)');x.fillStyle=q;x.fillRect(0,0,w,h);}})}),.08);put(rod(.05,.03,32,.062),iron,.25);put(new T.ConeGeometry(.06,.05,32),iron,.29);
  for(let i=0;i<4;i++){const o=put(rod(.005,.2,8),iron,.16);o.position.x=cos(i*TAU/4+.6)*.068;o.position.z=sin(i*TAU/4+.6)*.068;}put(ring(.085,.005,32),iron,.3).scale.y=1.15;
  const halo=new T.Sprite(new T.SpriteMaterial({map:sheet('halo',128,128,(x,w,h)=>{const g=x.createRadialGradient(64,64,2,64,64,64);g.addColorStop(0,'rgba(255,196,120,.95)');g.addColorStop(.22,'rgba(255,160,70,.32)');g.addColorStop(1,'rgba(255,140,50,0)');x.fillStyle=g;x.fillRect(0,0,w,h);}),blending:T.AdditiveBlending,depthWrite:false,transparent:true}));halo.position.y=.16;halo.scale.setScalar(1.15);lamp.add(halo);
  const fire=new T.PointLight(0xff9a45,1.5,4.5,1.5);fire.position.set(.03,.42,.1);lamp.add(fire);lamp.position.set(-.5,0,.22);lamp.scale.setScalar(.88);scene.add(lamp);
  // Falling snow.
  const n=230,flakes=new T.BufferGeometry(),pos=new Float32Array(n*3);for(let i=0;i<n;i++){pos[i*3]=Math.random()*7-3.5;pos[i*3+1]=Math.random()*3-.4;pos[i*3+2]=Math.random()*4.6-2.6;}
  flakes.setAttribute('position',new T.BufferAttribute(pos,3));
  const snow=new T.Points(flakes,new T.PointsMaterial({color:0xdfeaf5,size:.026,map:sheet('flake',32,32,x=>{const g=x.createRadialGradient(16,16,0,16,16,16);g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,32,32);}),transparent:true,opacity:.62,depthWrite:false}));snow.frustumCulled=false;scene.add(snow);
  const figure=Wear.dress(Actors.person(0));scene.add(figure);
  // A second, empty studio: photos for the tiles and the thing that is selected.
  // Soft boxes around it are what metal and varnish mirror.
  const studio=new T.Scene(),room=new T.Scene(),panel=(c,k,w,h,x,y,z)=>{const o=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(k),side:T.DoubleSide}));o.position.set(x,y,z);o.lookAt(0,0,0);room.add(o);};
  room.background=new T.Color(0x20272e);panel(0xffffff,9,5,2.4,0,5,1);panel(0xffcf96,7,2,4,-5,1.6,2.4);panel(0x8fc0ff,6,1.6,4,5,1.4,-1.5);panel(0xffffff,3,4,.8,0,.6,6);
  const bake=new T.PMREMGenerator(v.renderer);studio.environment=bake.fromScene(room,.02).texture;bake.dispose();
  const k2=new T.DirectionalLight(0xfff0da,2.5);k2.position.set(-2,3.5,2.5);const r2=new T.DirectionalLight(0x9cc8ff,2);r2.position.set(2.5,1.5,-2);studio.add(k2,r2);
  const eye=()=>new T.PerspectiveCamera(18,1.25,.05,30);
  stage={scene,cam,figure,floor,studio,snow,fire,glow,halo,eye:eye(),look:eye(),shots:new Map(),things:new Map(),aspect:0};
 }
 // Night behind him: fog, three rows of firs, darker towards the text.
 function sky(aspect){
  if(abs(stage.aspect-aspect)<.02)return;stage.aspect=aspect;
  const c=document.createElement('canvas'),H=c.height=720,W=c.width=Math.round(H*aspect),x=c.getContext('2d'),g=x.createLinearGradient(0,0,0,H);
  for(const [a,b] of [[0,'#0b131d'],[.42,'#1b2b3a'],[.62,'#2b3f50'],[.74,'#1a2834'],[1,'#0a1118']])g.addColorStop(a,b);x.fillStyle=g;x.fillRect(0,0,W,H);
  let k=7;const rnd=()=>(k=(k*16807)%2147483647)/2147483647;
  [['#263a4a',7,150,20],['#1a2a37',4,235,36],['#101c26',2,340,70]].forEach(([col,blur,tall,gap],row)=>{
   const l=document.createElement('canvas');l.width=W;l.height=H;const o=l.getContext('2d');o.fillStyle=col;const y=H*(.66+row*.025);
   for(let u=-40;u<W+40;u+=gap*(.6+rnd()*.9)){if(row===2&&u>W*.02&&u<W*.3)continue;const h=tall*(.55+rnd()*.6),w=h*.2;for(let i=0;i<6;i++){const t=y-h+i*h*.15;o.beginPath();o.moveTo(u,t);o.lineTo(u+w*(.35+i*.15),t+h*.27);o.lineTo(u-w*(.35+i*.15),t+h*.27);o.fill();}}
   x.filter='blur('+blur*1.8+'px)';x.drawImage(l,0,0); // one blur for the whole row
   x.filter='blur(26px)';x.fillStyle='rgba(58,82,102,'+(.34-row*.08)+')';x.fillRect(-40,y-30,W+80,70);
  });
  x.filter='none';const d=x.createLinearGradient(0,0,W,0);d.addColorStop(0,'rgba(5,9,14,.12)');d.addColorStop(.34,'rgba(5,9,14,.12)');d.addColorStop(.52,'rgba(5,9,14,.66)');d.addColorStop(1,'rgba(5,9,14,.86)');
  if(aspect>1){x.fillStyle=d;x.fillRect(0,0,W,H);}else{x.fillStyle='rgba(5,9,14,.4)';x.fillRect(0,0,W,H);}
  const f=x.createLinearGradient(0,H*.68,0,H*.94);f.addColorStop(0,'rgba(8,13,19,0)');f.addColorStop(1,'rgba(8,13,19,1)');x.fillStyle=f;x.fillRect(0,0,W,H);
  stage.scene.background?.dispose?.();const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;stage.scene.background=t;
 }
 // Film-like contrast only for this page; the world has its own (scene.js).
 function film(f){const r=v.renderer,m=r.toneMapping,e=r.toneMappingExposure;r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.15;try{return f(r);}finally{r.toneMapping=m;r.toneMappingExposure=e;}}
 const canvas=()=>v.renderer.domElement;
 // Renders into a corner of the canvas, once on black and once on white: the
 // difference is how solid each point is. Returns the cut-out with a soft shadow.
 function snap(id,scene,cam,shape=1.25){
  const r=v.renderer,q=r.getPixelRatio(),size=r.getSize(new T.Vector2()),W=floor(min(560,size.x*q,size.y*q*shape)),H=floor(W/shape),w=Math.round(W/2),h=Math.round(H/2);
  cam.aspect=W/H;cam.updateProjectionMatrix();
  const take=c=>film(()=>{scene.background=new T.Color(c);r.setViewport(0,0,W/q,H/q);r.setScissor(0,0,W/q,H/q);r.setScissorTest(true);r.render(scene,cam);r.setScissorTest(false);r.setViewport(0,0,size.x,size.y);
   const e=document.createElement('canvas');e.width=w;e.height=h;const x=e.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';x.drawImage(canvas(),2,canvas().height-H+2,W-4,H-4,0,0,w,h);return [e,x,x.getImageData(0,0,w,h)];});
  const [cut,x,a]=take(0x000000),b=take(0xffffff)[2],A=a.data,Z=b.data;scene.background=null;
  for(let i=0;i<A.length;i+=4){const o=clamp(1-((Z[i]-A[i])+(Z[i+1]-A[i+1])+(Z[i+2]-A[i+2]))/765,0,1);if(o>.004)for(let k=0;k<3;k++)A[i+k]=min(255,A[i+k]/o);A[i+3]=o*255;}
  x.putImageData(a,0,0);
  // Whatever its form, it fills its tile.
  let l=w,u=h,R=0,D=0;for(let i=3,n=0;i<A.length;i+=4,n++)if(A[i]>24){const X=n%w,Y=n/w|0;if(X<l)l=X;if(X>R)R=X;if(Y<u)u=Y;if(Y>D)D=Y;}
  const cw=max(1,R-l+1),ch=max(1,D-u+1),fit=min(w*.88/cw,h*.86/ch),dw=cw*fit,dh=ch*fit;
  const c=document.createElement('canvas'),y=c.getContext('2d');c.setAttribute('aria-hidden','true');c.width=w;c.height=h;y.imageSmoothingQuality='high';y.shadowColor='rgba(0,0,0,.75)';y.shadowBlur=h*.05;y.shadowOffsetY=h*.022;y.drawImage(cut,l,u,cw,ch,(w-dw)/2,(h-dh)/2,dw,dh);
  stage.shots.set(id,c);return c;
 }
 const box3=new T.Box3(),mid=new T.Vector3(),ext=new T.Vector3();
 const shapeOf=id=>{const K=Pack.KINDS[id];return K?K.w/K.h:1.25;};
 function photo(id){
  build();
  if(stage.shots.has(id))return stage.shots.get(id);
  if(stage.shown)stage.shown.visible=false;const m=model(id),s=stage.studio,g=new T.Group();g.add(m);m.visible=true;box3.setFromObject(m);box3.getCenter(mid);box3.getSize(ext);m.position.sub(mid);
  // Long things lie across the tile, the rest stands a little turned.
  const long=ext.z>max(ext.x,ext.y)*1.5;if(long)g.rotation.set(0,-Math.PI/2+.22,0);else g.rotation.y=.5;
  if(long&&id!=='axe'&&id!=='blade')g.rotation.z=.12;if(id==='axe'||id==='blade')g.rotation.z=.3;
  const shape=shapeOf(id);
  s.add(g);const d=max((long?ext.z:hypot(ext.x,ext.z)*1.03)/shape,ext.y*(long?1.2:.95)+(long?0:ext.z*.5))*1.12/(2*Math.tan(stage.eye.fov*Math.PI/360));
  stage.eye.position.set(0,d*(long?.12:.52),d*(long?.99:.86));stage.eye.lookAt(0,0,0);
  const c=snap(id,s,stage.eye,shape);s.remove(g);if(stage.shown)stage.shown.visible=true;return c;
 }
 // The selected thing, large and turning, in the free space at the right.
 function inspect(id){
  if(!stage||stage.shown?.name===id)return;if(stage.shown)stage.shown.visible=false;
  let g=stage.things.get(id);
  if(!g){
   const m=model(id);g=new T.Group();g.name=id;g.add(m);m.visible=true;box3.setFromObject(m);box3.getCenter(mid);box3.getSize(ext);m.position.sub(mid);
   g.userData={w:hypot(ext.x,ext.z),h:ext.y,long:ext.z>max(ext.x,ext.y)*1.5};stage.studio.add(g);stage.things.set(id,g);
  }
  g.visible=true;stage.shown=g;stage.since=now;
 }
 function pose(dt){
  const f=stage.figure;f.userData.weapon?.(player.weapon||'rifle');if(f.userData.silencer)f.userData.silencer.visible=Loot.has('silencer');
  if(f.userData.flashlight)f.userData.flashlight.visible=false;
  f.userData.animate(0,0,0,0,{forward:1,side:0,time:now,pace:0,low:0,axe:player.weapon==='axe'?1:0,pistol:player.weapon==='pistol',swing:null});
 }
 // ── The page ──
 const q=n=>$('bag').querySelector('[data-box='+n+']');
 // Free slots are only steps on the way while something is being moved.
 const list=()=>menu?[...menu.querySelectorAll('button')]:[...$('bag').querySelectorAll('button')].filter(b=>held||b.dataset.slot==null||b.dataset.tile);
 const plan=id=>Loot.PLANS.find(p=>p.id===id);
 const can=p=>!Loot.has(p.id)&&Object.entries(p.cost).every(([k,n])=>player.mats[k]>=n);
 // later: the page opens at once, missing photos follow, one per frame (draw).
 const queue=[];
 function picture(id,turned,later){
  const c=document.createElement('canvas');c.setAttribute('aria-hidden','true');
  if(later&&!stage?.shots.has(id)){c.width=c.height=1;queue.push([id,turned,c]);}else print(id,turned,c);return c;
 }
 function print(id,turned,c){
  const a=photo(id),x=c.getContext('2d');c.width=turned?a.height:a.width;c.height=turned?a.width:a.height;
  if(turned){x.translate(0,c.height);x.rotate(-Math.PI/2);}x.drawImage(a,0,0);
 }
 function develop(){
  for(let made=0;queue.length;){const [id,turned,c]=queue[0];if(!stage.shots.has(id)&&made++)return;queue.shift();print(id,turned,c);}
 }
 // One picture per call, so the first find of a session does not stutter.
 function warm(){for(const id in Pack.KINDS)if(!stage?.shots.has(id)){photo(id);return;}}
 function flash(b){if(!b)return;b.classList.remove('built');void b.offsetWidth;b.classList.add('built');}
 const slot=c=>q('pack').querySelector('[data-slot="'+(Pack.on(c)?.at??c)+'"]');
 const area=(at,w,h)=>(floor(at/Pack.WIDE)+1)+' / '+(at%Pack.WIDE+1)+' / span '+h+' / span '+w;
 const used=o=>(player.weapon||'rifle')===o.id||player.toss===o.id;
 // Guns at hand beside the figure: a press takes one up.
 const HANDS=[['shotgun','axe'],['rifle','pistol']];
 function hands(){
  HANDS.forEach((ids,side)=>{
   const col=q('hands').children[side];
   for(const id of ids){
    let b=col.querySelector('[data-gun='+id+']');
    if(!b){b=document.createElement('button');b.type='button';b.dataset.gun=id;b.style.setProperty('--tint',tint(id));b.append(picture(id,0,true),Object.assign(document.createElement('span'),{textContent:Pack.KINDS[id].name}));
     b.onclick=()=>{unmenu();held=null;mark();if((player.weapon||'rifle')!==id){arm(id);sound.play('reload',0,.3);}fill();b.focus({preventScroll:true});flash(b);};
     b.addEventListener('focus',()=>note(b));b.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'&&!menu&&!drag&&!held)note(b);});col.append(b);}
    b.dataset.state=(player.weapon||'rifle')===id?'on':'';b.hidden=!owns(id);
   }
  });
 }
 function fill(focusOn){
  const box=q('pack'),keep=focusOn??(box.contains(document.activeElement)?+document.activeElement.dataset.slot:null);
  box.textContent='';  $('bag').style.setProperty('--rows',Pack.rows());hands();
  for(let c=0;c<Pack.size();c++){
   const o=Pack.on(c);if(o&&o.at!==c)continue;
   const b=document.createElement('button'),K=o&&Pack.KINDS[o.id];b.type='button';b.dataset.slot=c;b.style.gridArea=area(c,...(o?Pack.span(o.id,o.r):[1,1]));
   if(o){
    b.dataset.tile=o.id;b.style.setProperty('--tint',tint(o.id));b.append(picture(o.id,o.r,true),Object.assign(document.createElement('span'),{textContent:K.name}));
    if(K.stack){const n=document.createElement('b');n.textContent=o.n;b.append(n);if(o.n===K.stack)b.dataset.full='';}
    if(used(o))b.dataset.state='on';if(K.fixed)b.classList.add('gun');if(o.r)b.classList.add('turned');
   }else b.setAttribute('aria-label','Freies Fach');
   if(o)b.setAttribute('aria-label',K.name+(K.stack?' '+o.n:''));
   if(held&&held===o)b.classList.add('held');
   b.addEventListener('focus',()=>note(b));b.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'&&!menu&&!drag)note(b);});
   b.onclick=()=>{if(b.dataset.dragged){delete b.dataset.dragged;return;}press(c);};
   b.addEventListener('pointerdown',e=>grab(e,b,o));
   box.append(b);
  }
  // What a bigger backpack would add.
  if(Pack.size()<Pack.WIDE*Pack.FULL){const d=document.createElement('div');d.className='locked';d.style.gridArea=area(Pack.size(),Pack.WIDE,Pack.FULL-Pack.rows());d.textContent='Mehr Platz mit größerem Rucksack';box.append(d);}
  const plans=q('plans');
  for(const p of Loot.PLANS){
   let b=plans.querySelector('[data-plan='+p.id+']');
   if(!b){b=document.createElement('button');b.type='button';b.dataset.plan=p.id;b.append(picture(p.id,0,true),document.createElement('span'),document.createElement('b'));
    b.onclick=()=>{unmenu();held=null;if(Loot.build(p.id)){fill();flash(b);note(b);}else{sound.play('empty',0,.35);note(b);}};
    b.addEventListener('focus',()=>note(b));b.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'&&!menu&&!drag)note(b);});plans.append(b);}
   const got=Loot.has(p.id);b.children[1].textContent=p.name;b.children[2].textContent=got?'Gebaut':can(p)?'Bauen':'';b.dataset.state=got?'own':can(p)?'ready':'short';b.setAttribute('aria-disabled',String(!can(p)));
  }
  $('bagMats').innerHTML=Object.entries(Loot.MATS).map(([k,o])=>'<i title="'+o.name+'">'+o.icon+player.mats[k]+'</i>').join('');
  if(keep!=null&&!menu)slot(min(keep,Pack.size()-1))?.focus({preventScroll:true});
 }
 // A press on slot c: put down what is being moved, or open the menu.
 function press(c){
  if(held){const o=held,t=way;held=null;mark();if(o.at===c&&t===(o.r||0)){fill(c);return;}shift(o,c,t);return;}
  const o=Pack.on(c);unmenu();if(!o)return;
  const K=Pack.KINDS[o.id],b=slot(c),act=[];
  if(K.fixed&&!used(o))act.push(['In die Hand',()=>{arm(o.id);sound.play('reload',0,.3);fill(o.at);flash(slot(o.at));}]);
  if((o.id==='frag'||o.id==='molotov')&&!used(o))act.push(['Bereithalten',()=>{player.toss=o.id;sound.play('empty',0,.35);fill(o.at);flash(slot(o.at));}]);
  act.push(['Verschieben',()=>{held=o;way=o.r||0;fill(o.at);note(slot(o.at));}]);
  if(K.w!==K.h)act.push(['Drehen',()=>{const ok=Pack.turn(o);sound.play(ok?'floor':'empty',0,.4);fill(o.at);if(ok)flash(slot(o.at));else $('bagNote').querySelector('span').textContent='Hier ist kein Platz zum Drehen';}]);
  if(!K.fixed)act.push(['Ablegen',()=>{if(Pack.drop(o)){sound.play('floor',0,.6);fill(c);}else{sound.play('empty',0,.4);fill(c);$('bagNote').querySelector('span').textContent='Geht nicht aus dem Fahrzeug heraus';}}]);
  menu=document.createElement('div');menu.className='slot-menu';
  for(const [name,run] of act){const m=document.createElement('button');m.type='button';m.textContent=name;m.onclick=e=>{e.stopPropagation();unmenu();run();};menu.append(m);}
  $('bag').querySelector('section').append(menu);
  const r=b.getBoundingClientRect(),w=menu.offsetWidth,h=menu.offsetHeight;
  menu.style.left=clamp(r.left+r.width/2-w/2,8,innerWidth-w-8)+'px';menu.style.top=(r.bottom+h+6<innerHeight?r.bottom+4:max(8,r.top-h-4))+'px';
  menu.dataset.slot=c;menu.firstChild.focus({preventScroll:true});sound.play('empty',0,.15);
 }
 function unmenu(){if(!menu)return false;const c=+menu.dataset.slot;menu.remove();menu=null;slot(c)?.focus({preventScroll:true});return true;}
 // Where the moved thing would lie: white where it fits, red where not.
 let way=0,over=null;
 function mark(o,at,t){
  q('pack').querySelector('.aim')?.remove();over=o?at:null;if(!o)return;
  const [w,h]=Pack.span(o.id,t),W=Pack.WIDE,a=document.createElement('div');a.className='aim'+(Pack.can(o,at,t)?'':' no');
  a.style.gridArea=area(max(0,min(floor(at/W),Pack.rows()-h))*W+max(0,min(at%W,W-w)),w,h);q('pack').append(a);
 }
 function twist(){
  const o=held||drag?.ghost&&drag.o;if(!o)return false;
  if(Pack.KINDS[o.id].w===Pack.KINDS[o.id].h)return true;
  way=way?0:1;sound.play('empty',0,.25);if(drag?.ghost)dress();if(over!=null)mark(o,over,way);return true;
 }
 function shift(o,c,t=o.r||0){const ok=Pack.move(o,c,t);sound.play(ok?'floor':'empty',0,.4);fill(c);if(ok)flash(slot(c));}
 // Dragging with mouse or finger; a short press stays a click.
 function grab(e,b,o){
  if(!o||held||e.button)return;
  drag={o,b,id:e.pointerId,x:e.clientX,y:e.clientY,ghost:null};
 }
 function dress(){
  drag.ghost?.remove();const g=drag.ghost=picture(drag.o.id,way),[w,h]=Pack.span(drag.o.id,way),c=field().cell;
  g.className='ghost';g.style.width=w*c+'px';g.style.height=h*c+'px';document.body.append(g);place();
 }
 // The slots without the frame around them.
 function field(){const e=q('pack'),r=e.getBoundingClientRect(),p=parseFloat(getComputedStyle(e).paddingLeft)||0;return {left:r.left+p,top:r.top+p,cell:(r.width-2*p)/Pack.WIDE};}
 // The slot under the top left corner of the dragged thing, or null beside the grid.
 function below(){
  const r=field(),W=Pack.WIDE,[w,h]=Pack.span(drag.o.id,way),x=(drag.at[0]-r.left)/r.cell,y=(drag.at[1]-r.top)/r.cell;
  if(x<0||x>=W||y<0||y>=Pack.rows())return null;
  return clamp(Math.round(y-h/2),0,Pack.rows()-h)*W+clamp(Math.round(x-w/2),0,W-w);
 }
 function place(){const g=drag.ghost,c=below();g.style.transform='translate('+(drag.at[0]-g.offsetWidth/2)+'px,'+(drag.at[1]-g.offsetHeight/2)+'px)';if(c==null)mark();else if(c!==over||!q('pack').querySelector('.aim'))mark(drag.o,c,way);}
 addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.id)return;drag.at=[e.clientX,e.clientY];
  if(!drag.ghost){
   if(hypot(e.clientX-drag.x,e.clientY-drag.y)<9)return;
   unmenu();way=drag.o.r||0;drag.b.classList.add('held');dress();
  }
  place();
 });
 for(const n of ['pointerup','pointercancel'])addEventListener(n,e=>{
  if(!drag||e.pointerId!==drag.id)return;const d=drag;drag=null;if(!d.ghost)return;
  drag=d;const c=below();drag=null;mark();
  d.ghost.remove();d.b.dataset.dragged='1';setTimeout(()=>delete d.b.dataset.dragged,0);
  if(n==='pointercancel'||!open||c==null)fill(d.o.at);else shift(d.o,c,way);
 });
 // Weapons change at once here, the world stands still.
 function arm(id){const m=mode;mode='play';try{swap(id);}finally{mode=m;}}
 const TEXT={pistol:()=>'Handlich und genau'+(player.ammo?', '+(firearm()==='pistol'?player.mag:player.spare|0)+' im Magazin, '+(player.ammo.pistol|0)+' in Reserve':''),rifle:()=>'Schnell und weit'+(Loot.has('silencer')?', mit Schalldämpfer':''),shotgun:()=>'Reißt aus der Nähe Glieder ab'+(Loot.has('dragon')?', setzt in Brand':'')+(player.ammo?', '+(player.ammo.shotgun|0)+' in Reserve':''),axe:()=>'Leise, trifft alles dicht vor dir',
  frag:()=>'Aus Munitionskisten',molotov:()=>'Aus Munitionskisten',metal:()=>'Vor allem in Autos und Mülltonnen',tape:()=>'Vor allem in Kommoden und Betten',tech:()=>'Vor allem in Autos und Regalen',chem:()=>'Vor allem in Bad und Küche'};
 // How the weapons compare, one to five.
 const STATS={pistol:[2,4,4,()=>2],rifle:[2,5,5,()=>Loot.has('silencer')?4:2],shotgun:[5,2,2,()=>1],axe:[()=>Loot.has('blade')?5:4,3,1,()=>5]};
 const stats=id=>['Schaden','Tempo','Reichweite','Leise'].map((t,i)=>{const n=STATS[id][i],k=typeof n==='function'?n():n;return '<s aria-label="'+t+' '+k+' von 5"><u>'+t+'</u>'+[1,2,3,4,5].map(j=>'<q'+(j<=k?' class="on"':'')+'></q>').join('')+'</s>';}).join('');
 function note(b){
  const box=$('bagNote'),what=held?.id||b.dataset.plan||b.dataset.gun||b.dataset.tile;let t='',n='',cost='';
  if(what)inspect(what);else if(stage?.shown){stage.shown.visible=false;stage.shown=null;}
  if(held){t=Pack.KINDS[held.id].name+' verschieben';n=pad.active?'✕ ablegen · □ drehen':isPhone()?'Ziel antippen':'Ziel wählen · R dreht';if(b.dataset.slot!=null)mark(held,+b.dataset.slot,way);}
  else if(b.dataset.plan){const p=plan(b.dataset.plan);t=p.name;n=p.text+(p.id==='pack'&&player.rows?' · '+player.rows+' von 2':'');cost=Loot.has(p.id)?'<em>Gebaut</em>':Object.entries(p.cost).map(([k,c])=>'<i class="'+(player.mats[k]>=c?'ok':'')+'">'+Loot.MATS[k].icon+'<u>'+Loot.MATS[k].name+'</u><b>'+player.mats[k]+' / '+c+'</b></i>').join('');}
  else if(b.dataset.gun){t=Pack.KINDS[b.dataset.gun].name;n=TEXT[b.dataset.gun]();cost=stats(b.dataset.gun);}
  else if(b.dataset.tile){const o=Pack.on(+b.dataset.slot),K=Pack.KINDS[b.dataset.tile];t=K.name;n=TEXT[b.dataset.tile]();if(K.stack&&o)cost='<em>'+o.n+' von '+K.stack+' im Stapel</em>';if(K.fixed)cost=stats(o.id);}
  else{t='Freies Fach';n='Was nicht passt, bleibt am Fundort liegen';}
  box.innerHTML='<strong>'+t+'</strong><span>'+n+'</span><p>'+cost+'</p>';
 }
 function show(){
  if(open||typeof Swarm!=='undefined'&&Swarm.on)return;
  if(mode==='play'||mode==='ready'){dialog('pause');direct=true;}else direct=false;
  if(mode!=='pause')return;
  build();open=true;last=document.activeElement;padRow=0;turn=.42;spin=0;held=menu=drag=null;
  Wear.apply();Pack.sync();fill();
  if(v.gpu)v.gpu.canvas.hidden=true;
  $('bag').hidden=false;document.body.classList.add('in-bag');
  const b=slot(0);b.focus({preventScroll:true});note(b);draw(0);
 }
 function close(){
  if(!open)return;unmenu();held=null;drag?.ghost?.remove();drag=null;mark();open=false;padRow=0;$('bag').hidden=true;document.body.classList.remove('in-bag');save();redraw(0,true);
  if(direct)resume();else{sound.ui?.('back');last?.focus?.({preventScroll:true});}
 }
 function back(){if(unmenu())return;if(held){const c=held.at;held=null;mark();fill(c);return;}close();}
 // The next tile in a direction, by what the eye sees.
 function move(dx,dy){
  const all=list(),at=document.activeElement,a=at&&at!==$('bag')&&$('bag').contains(at)?at.getBoundingClientRect():null;if(!a){all[0].focus();return;}
  // From edge to edge: a tile counts when it begins where this one ends.
  let best=null,score=1e9;
  for(const b of all){
   if(b===at)continue;
   const r=b.getBoundingClientRect(),go=dx>0?r.left-a.right:dx<0?a.left-r.right:dy>0?r.top-a.bottom:a.top-r.bottom;if(go<-4)continue;
   const off=dx?max(0,r.top-a.bottom,a.top-r.bottom):max(0,r.left-a.right,a.left-r.right);if(dx&&off>r.height*.6)continue;
   const start=dx?abs(r.top-a.top):abs(r.left-a.left),s=go+off*3+start*.05;if(s<score){score=s;best=b;}
  }
  if(best){best.focus({preventScroll:true});best.scrollIntoView({block:'nearest'});}
 }
 function key(e){
  if(!open)return false;
  const go={ArrowDown:[0,1],ArrowUp:[0,-1],ArrowLeft:[-1,0],ArrowRight:[1,0],KeyS:[0,1],KeyW:[0,-1],KeyA:[-1,0],KeyD:[1,0]}[e.code];
  if(e.code==='Escape'){e.preventDefault();back();}
  else if(e.code==='KeyR'){e.preventDefault();twist();}
  else if(['KeyP','KeyI','Tab'].includes(e.code)){e.preventDefault();close();}
  else if(go){e.preventDefault();move(...go);}
  return true;
 }
 function draw(dt){
  if(!open)return;now+=dt;develop();
  if(pad.active&&abs(pad.aim?.x||0)>.2)turn+=pad.aim.x*dt*3;
  turn+=spin*dt;spin*=Math.exp(-dt*5);
  const s=stage,r=v.renderer,W=innerWidth,H=innerHeight,a=$('bagFigure').getBoundingClientRect(),c=s.cam;
  s.figure.rotation.y=turn;pose(dt);sky(W/H);
  if(!calm()){
   const p=s.snow.geometry.attributes.position,k=min(dt,.05);for(let i=0;i<p.count;i++){let y=p.getY(i)-k*(.16+(i%7)*.022);if(y<-.05)y+=2.9;p.setY(i,y);p.setX(i,p.getX(i)+sin(now*.6+i)*k*.05);}p.needsUpdate=true;
   const f=1+.07*sin(now*7.3)+.05*sin(now*12.9+1)+.03*sin(now*23);s.fire.intensity=1.5*f;s.halo.material.opacity=.7*f;
  }
  // The whole figure fits the free space at the left, whatever the screen.
  const tall=2.02,wide=1.25,span=max(tall*H/max(a.height,40),wide*H/max(a.width,40)),d=span/(2*Math.tan(c.fov*Math.PI/360));
  c.aspect=W/H;c.position.set(0,.93+d*.055,d);c.lookAt(0,.93,0);
  c.setViewOffset(W,H,W/2-(a.left+a.width/2),H/2-(a.top+a.height/2),W,H);
  film(()=>r.render(s.scene,c));
  const g=s.shown,b=$('bagLook').getBoundingClientRect();if(!g||b.width<20||b.height<20)return;
  const e=s.look,{w,h,long}=g.userData,size=r.getSize(new T.Vector2()),k=size.x/W,t=now-s.since;
  g.rotation.y=(long?-Math.PI/2+.35:.5)+(calm()?0:t*.45);g.rotation.z=0;const grow=calm()?1:1-.14*Math.exp(-t*9);
  e.aspect=b.width/b.height;const z=max(w*(long?.98:.9)/e.aspect,h*1.05+w*.24)*1.12/(2*Math.tan(e.fov*Math.PI/360))/grow;
  e.position.set(0,z*.27,z*.96);e.lookAt(0,0,0);e.updateProjectionMatrix();
  const vp=[b.left*k,(H-b.bottom)*k,b.width*k,b.height*k],auto=r.autoClear;
  r.autoClear=false;r.setViewport(...vp);r.setScissor(...vp);r.setScissorTest(true);r.clearDepth();film(()=>r.render(s.studio,e));r.setScissorTest(false);r.setViewport(0,0,size.x,size.y);r.autoClear=auto;
 }
 if(typeof document!=='undefined'&&document.addEventListener&&typeof $==='function'&&$('bagFigure')){
  const f=$('bagFigure');let id=null,x=0,t=0;
  f.addEventListener('pointerdown',e=>{id=e.pointerId;x=e.clientX;t=e.timeStamp;spin=0;f.setPointerCapture?.(id);});
  f.addEventListener('pointermove',e=>{if(e.pointerId!==id)return;const k=(e.clientX-x)*.011;turn+=k;spin=k/max(.008,(e.timeStamp-t)/1000)*.5;x=e.clientX;t=e.timeStamp;});
  for(const n of ['pointerup','pointercancel'])f.addEventListener(n,()=>{id=null;});
 }
 return B;
})();
