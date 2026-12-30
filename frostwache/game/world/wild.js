'use strict';
/* The living outdoors: things that move in the wind and animals.
     Wild.place(county,yard,tools)  camps, evacuation points, manholes, signals,
                                    crow perches (end of P.outposts, places.js)
     Wild.wires(yard)               sagging lines as meshes that sway
     Wild.hang(county,obj,k,axis)   a sign on hinges
     Wild.attach(scene)             litter, steam, crows and deer
     Wild.frame(dt,time,scene)      everything per picture (scene.js)
     Wild.scare(x,z,r)              a shot or a blast: crows and deer flee
   Nothing here can be hurt, collected or bumped into. */
var Wild=(()=>{
 const T=THREE,{sin,cos,abs,min,max,hypot,floor,PI}=Math,TAU=PI*2;
 let seed=9127;const rnd=(a=0,b=1)=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return a+(b-a)*seed/4294967296;};
 const pick=a=>a[floor(rnd()*a.length)];
 const WIND=[.985,.17],W={manholes:[],perches:[],embers:[],swing:[],camps:[],points:[],place,wires,hang,attach,frame,scare,reset};
 const gust=(t,x,z)=>{ // 0..1, runs over the land in waves
  const g=typeof Climate!=='undefined'?Climate.now.gale:0,p=t*.55-(x*WIND[0]+z*WIND[1])*.045;
  return min(1.5,(.3+.7*g)*(.55+.45*sin(p)+.35*sin(p*2.3+1.7)+.2*sin(p*5.1)));
 };
 // ---------- Power lines ----------
 const SWAY=`{float a=fwClock*(.8+.25*sin(sway.y))+sway.y;float g=fwWind.y*(.6+.4*sin(fwClock*.42+sway.y*.3));
  float q=sway.x*(.1+.55*g)*(sin(a)+.45*sin(a*2.37+1.))+sway.x*g*.5;transformed.xz+=fwWind.xz*q;transformed.y+=abs(q)*.22+sway.x*.05*sin(a*3.1);}`;
 let lineMat=null,lineDepth=null;
 function wires(yard){
  const out=[];if(!yard.spans)return out;
  if(!lineMat){
   lineMat=new T.MeshStandardMaterial({color:0x1b1e22,roughness:.7});
   if(typeof Materials!=='undefined'&&Materials.uniforms){
    const U=Materials.uniforms,patch=m=>{const f=m.onBeforeCompile;m.onBeforeCompile=function(s,r){f.call(this,s,r);s.uniforms.fwClock=U.fwClock;s.uniforms.fwWind=U.fwWind;
     s.vertexShader=(s.vertexShader.includes('uniform float fwClock')?'':'uniform float fwClock;uniform vec3 fwWind;\n')+'attribute vec2 sway;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+SWAY);};
     m.customProgramCacheKey=()=>'fw-lines-'+m.type;return m;};
    lineDepth=patch(new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking}));patch(lineMat);
   }
  }
  const cells=new Map();
  for(const s of yard.spans){const k=floor((s.a[0]+s.b[0])/144)+','+floor((s.a[2]+s.b[2])/144);if(!cells.has(k))cells.set(k,[]);cells.get(k).push(s);}
  for(const list of cells.values()){
   const cx=(list[0].a[0]+list[0].b[0])/2,cz=(list[0].a[2]+list[0].b[2])/2,P=[],N=[],S=[],I=[];
   for(const {a,b} of list){const ph=(a[0]*.7+a[2]*1.3)%TAU;for(const off of [-1,0,1]){
    const n=9,base=P.length/3,px=a[3],pz=a[4],R=.02;
    for(let i=0;i<=n;i++){
     const t=i/n,w=4*t*(1-t),x=a[0]+(b[0]-a[0])*t+px*off-cx,y=a[1]+(b[1]-a[1])*t+.05-.9*w,z=a[2]+(b[2]-a[2])*t+pz*off-cz;
     for(let k=0;k<3;k++){const q=k/3*TAU,c=cos(q),s=sin(q);P.push(x+px*c*R,y+s*R,z+pz*c*R);N.push(px*c,s,pz*c);S.push(w,ph+off*.4);}
     if(i<n)for(let k=0;k<3;k++){const u=base+i*3+k,v=base+i*3+(k+1)%3;I.push(u,v,u+3,v,v+3,u+3);}
    }
   }}
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(N,3));g.setAttribute('sway',new T.Float32BufferAttribute(S,2));g.setIndex(I);g.computeBoundingSphere();g.boundingSphere.radius+=2;
   const m=new T.Mesh(g,lineMat);m.material.side=T.DoubleSide;m.position.set(cx,0,cz);m.castShadow=true;if(lineDepth)m.customDepthMaterial=lineDepth;m.userData.reach=70;out.push(m);
  }
  return out;
 }
 // ---------- Swinging things ----------
 function hang(c,obj,k=1,axis='x'){const s={obj,k,axis,x:obj.position.x,z:obj.position.z,ph:rnd(0,TAU),a:0,v:0,rest:obj.rotation[axis]};W.swing.push(s);return s;}
 // ---------- Places ----------
 const wood=0x5b4530,snow=0xf2f6ff,red=0xb3262a,blankets=[0x3f5a78,0x7b3b34,0x5a6b45,0x8a6d3b,0x4b4f58,0x77506b];
 function sleepingBag(y,col){ // mummy bag, half open, frozen stiff
  y.ball(0,.09,-.12,.33,.13,.92,col);y.ball(.02,.11,.62,.3,.12,.3,col,{shade:.82});y.ball(.16,.15,.35,.24,.05,.5,col,{shade:1.35,roll:-.35});y.box(0,.16,.78,.38,.1,.24,0xc9c4b4);
  y.lump(-.05,.15,-.62,.2,.06,.26,1);
 }
 function pack(y,col){y.ball(0,.27,0,.2,.3,.16,col);y.box(0,.2,.15,.26,.24,.1,col,{shade:.8});y.tube([-.2,.55,-.08],[.2,.55,-.08],.075,.075,0x7c8d86,8);y.lump(0,.55,0,.17,.05,.14,0);}
 function cooler(y,col=0x2d5f86){y.box(0,.17,0,.6,.34,.36,col);y.box(0,.37,0,.63,.07,.39,0xdedfd8);y.lump(0,.4,0,.3,.05,.18,2);}
 function chair(y,col){for(const s of [-1,1]){y.tube([s*.26,0,.24],[s*.26,.42,-.2],.014,.014,0x9aa0a2,5);y.tube([s*.26,0,-.24],[s*.26,.42,.2],.014,.014,0x9aa0a2,5);y.tube([s*.26,.4,-.2],[s*.26,.88,-.32],.014,.014,0x9aa0a2,5);}y.box(0,.41,0,.5,.03,.44,col);y.box(0,.67,-.27,.5,.42,.03,col,{pitch:-.25});y.lump(0,.42,0,.22,.05,.2,1);}
 function coldFire(y,warm){ // ring of stones, charred logs, ash
  y.cyl(0,.0,0,.62,.55,.045,0x3b3a3b,14);y.cyl(0,.03,0,.4,.3,.05,0x191716,12);
  for(let i=0;i<10;i++){const a=i/10*TAU;y.ball(sin(a)*.64,.09,cos(a)*.64,.16,.12,.13,i%3?0x767a7e:0x5c6064,{yaw:a});if(i%2)y.lump(sin(a)*.66,.17,cos(a)*.66,.13,.05,.1,i%3);}
  for(const [a,b] of [[.3,.12],[1.6,.15],[2.7,.11]])y.tube([sin(a)*.5,.06,cos(a)*.5],[-sin(a)*.34,b+.12,-cos(a)*.34],.065,.045,0x1e1a18,7);
  if(warm)for(let i=0;i<5;i++)y.ball(sin(i*2.4)*.16,.09,cos(i*2.4)*.16,.05,.03,.05,0xff5a1c,{lit:true,shade:1.1});
 }
 function suitcase(y,col,open){y.box(0,.15,0,.62,.28,.42,col);y.box(0,.31,.0,.1,.04,.24,0x222222);if(open){y.box(0,.42,-.3,.62,.42,.1,col,{pitch:-.5,shade:.85});y.ball(.05,.3,.02,.26,.1,.17,pick(blankets));}else y.lump(0,.29,0,.3,.05,.2,0);}
 function cot(y,col){for(const s of [-1,1])for(const e of [-1,1])y.tube([s*.3,0,e*.75],[s*.3,.4,e*.75],.018,.018,0x7e8588,5);y.box(0,.42,0,.68,.05,1.85,0x6a6f55);y.ball(.04,.48,-.15,.33,.08,.72,col);y.box(0,.49,.74,.44,.1,.26,0xd6d6cd);}
 function mast(y){ // flood lights, dead
  y.box(0,.4,0,1.5,.7,.95,0xc9a227);y.tube([0,.7,0],[0,5.2,0],.06,.045,0x5b6166,7);y.box(0,5.2,0,1.5,.07,.07,0x5b6166);for(const u of [-.5,.5]){y.box(u,5,.09,.46,.34,.14,0x2d3135,{pitch:.5});y.box(u,4.96,.17,.4,.28,.03,0x8a9299,{pitch:.5});}
  for(const s of [-1,1])y.tube([0,.12,s*.4],[0,.12,s*1.1],.04,.04,0x5b6166,5);y.lump(0,.76,0,.74,.13,.46,1);
 }
 function place(c,yard,{tent,barrier,textPlane,at,spots,bake}){
  W.manholes.length=W.perches.length=W.embers.length=W.camps.length=W.points.length=0;
  const free=(x,z,r=.5)=>c.valid(x,z,r)&&roadDist(x,z)>5.2;
  // Things under the tents' lee and shaken-out cloth: drawn without settled snow.
  c.trodden=[];
  const dry=(x,z,draw)=>{const y0=ground(x,z);let n=0;const g=bake(y=>draw((u,w,a=0)=>{n++;y.root.makeRotationY(a).setPosition(u-x,ground(u,w)-y0+.09,w-z);return y;}),'paint');if(n)c.put(g,x,z).userData.reach=14;};
  const label=(text,w,h,bg,x,z,yaw,y)=>{const g=new T.Group();for(const f of [0,PI]){const p=textPlane(text,w,h,{bg,fg:'#f4f1e6',size:.5,glow:.7});p.position.set(0,0,f?-.04:.04);p.rotation.y=f;g.add(p);}return c.put(g,x,z,yaw,y);};
  // --- Evacuation points nobody came back to
  [[-640,560],[-560,-330],[120,-110]].forEach(([gx,gz],n)=>{
   const m=c.meadow(gx,gz,13);if(!m)return;const [x,z]=m;W.points.push({x,z});c.trodden.push([x,z+1,9]);spots.push(['Evakuierungsstelle',x,z,16]);
   const lot=(name,u,w,a,o)=>{const D=c.lot&&Autos.D[name];if(!D||!free(x+u,z+w,D.hw+.2))return;c.lot.add(name,x+u,z+w,a,o);const s=abs(sin(a))>.7;c.solid(x+u,z+w,s?D.hl*.95:D.hw,s?D.hw:D.hl*.95);};
   const tents=n===1?[[-6.5,-5,.05],[0,-6,0]]:[[-7,-4.5,.08],[-.6,-5.6,-.04],[5.8,-5,-.1]];
   for(const [u,w,r] of tents){tent(at(x+u,z+w,r),n===2?0x6a7460:0x4d5a42);c.solid(x+u,z+w,2.4,3.2);}
   lot(n===1?'bus':'army',8.6,3.5,PI/2+.06,{snow:1});if(n!==1)lot('humvee',-9.6,4.6,.5,{snow:.9});
   // Queue lanes, the registration table and a board with the missing.
   for(let k=0;k<3;k++)for(let i=0;i<4;i++){const u=-3.8+i*1.9,w=1.8+k*1.7,y=at(x+u,z+w);y.cyl(0,0,0,.2,.2,.06,0x2b2d30,8);y.tube([0,0,0],[0,1,0],.04,.04,0xd8b52a,7);y.lump(0,1,0,.07,.05,.07,0);if(i<3&&(i+k*3+n)%5)y.box(.95,.87-.03*((i+k)%2),0,1.86,.09,.02,0xc23a30,{roll:.03*((i+k)%2?-1:1)});}
   {const y=at(x-6.2,z+2,1.5);y.box(0,.74,0,2,.05,.8,0xc9c6b8);for(const s of [-1,1])y.box(s*.9,.37,0,.05,.72,.7,0x7e8588);y.lump(.3,.76,0,.6,.06,.32,1);y.box(-.6,.8,.1,.32,.05,.24,0xe9e6da);c.solid(x-6.2,z+2,.45,1);}
   {const y=at(x+3.9,z-1.4,-.1);for(const s of [-1,1])y.box(s*1.15,.95,0,.08,1.9,.08,wood);y.box(0,1.35,0,2.3,1.05,.05,0x7d6446);for(let i=0;i<14;i++)y.box(-.95+(i%7)*.31+rnd(-.03,.03),1.62-(i>6?.5:0)+rnd(-.05,.05),.035,.22,.3,.01,pick([0xece8da,0xdcd5bd,0xf5f4ee,0xe2d9a8]),{roll:rnd(-.12,.12)});y.box(0,1.93,0,2.4,.09,.2,snow);c.solid(x+3.9,z-1.4,1.2,.15);}
   for(let i=0;i<5;i++){const u=-9+i*3.7,w=9.6+.4*sin(i*2);if(!free(x+u,z+w,.9)||i===2)continue;barrier(at(x+u,z+w,PI/2+.06*sin(i*5)),2.8);c.solid(x+u,z+w,1.4,.32).low=.85;}
   dry(x,z,at=>{
   for(let i=0;i<4;i++){const u=-8+i*1.1,w=-.4-.2*(i%2);if(free(x+u,z+w,.4))cot(at(x+u,z+w,rnd(-.2,.2)),pick(blankets));}
   for(let i=0;i<38;i++){const u=x+rnd(-8,8),w=z+rnd(-1.5,8.8);if(!free(u,w,.3))continue;const y=at(u,w,rnd(0,TAU));if(i%5===4)pack(y,pick(blankets));else if(i%5===3)y.ball(0,.06,0,.5,.08,.34,pick(blankets));else suitcase(y,pick([0x7a3b32,0x35566e,0x4a4038,0x8a6a3a,0x3d5d46,0x6d3f64]),i%4===1);}
   });
   if(free(x-3.2,z+8,.8)){mast(at(x-3.2,z+8,.4));c.solid(x-3.2,z+8,.75,.6);}
   if(free(x+9.8,z-2,.6))for(let i=0;i<6;i++)at(x+9.8,z-2,.2).box((i%3)*.62-.6,.25+floor(i/3)*.5,0,.58,.46,.5,0x6b7350);
   {const y=at(x+.4,z+10.4);for(const s of [-1,1])y.box(s*2.6,1.75,0,.11,3.5,.11,0x8d9499);y.box(0,3.56,0,5.5,.09,.16,snow);for(const s of [-1,1])c.solid(x+.4+s*2.6,z+10.4,.14,.14);}
   label(['EVACUATION POINT','SHELTER FULL','EVACUATION POINT'][n],5.1,.86,['#235c3c','#7a2323','#235c3c'][n],x+.4,z+10.4,0,ground(x+.4,z+10.4)+3.02);
   W.perches.push({x:x-2,z:z+4,y:null,n:7});
   for(const [u,w] of [[-4.2,-1.2],[7.6,.6]])if(free(x+u,z+w,.4))c.stash(x+u,z+w);
  });
  // --- Camps in the woods: tents, bags, fires gone cold
  [[-210,-190],[210,250],[-420,120],[-930,180],[-1080,-420],[-160,640],[-620,-640],[260,-330]].forEach(([gx,gz],n)=>{
   const m=c.meadow(gx,gz,6);if(!m)return;const [x,z]=m,warm=n%3===1,turn=rnd(0,TAU),P=(a,r)=>[x+sin(a+turn)*r,z+cos(a+turn)*r,a+turn+PI];
   W.camps.push({x,z,warm});c.trodden.push([x,z,4.6]);{const y=at(x,z,rnd(0,3));y.root.elements[13]+=.11;coldFire(y,warm);}if(warm)W.embers.push([x,ground(x,z)+.2,z]);
   const names=['dome','tent','camp'];
   for(let i=0,k=1+n%3;i<k;i++){const [u,w,a]=P(i*1.35-.6,4.6);if(free(u,w,1.3)&&!c.pitch(names[(i+n)%3],u,w,a+rnd(-.3,.3)))tent(at(u,w,a),0x9a5a2a);}
   dry(x,z,at=>{
   for(let i=0;i<2+n%2;i++){const [u,w,a]=P(2.6+i*.62,2.5+.3*(i%2));if(free(u,w,.4))sleepingBag(at(u,w,a+rnd(-.35,.35)),pick(blankets));}
   {const [u,w,a]=P(4.6,1.9);if(free(u,w,.4)){at(u,w,a+PI/2).tube([0,.2,-.8],[0,.2,.8],.21,.19,wood,9);at(u,w,a+PI/2).lump(0,.36,0,.17,.07,.7,1);}}
   {const [u,w,a]=P(5.25,2.3);if(free(u,w,.3))chair(at(u,w,a),pick(blankets));}
   {const [u,w,a]=P(1.95,2.2);if(free(u,w,.3))(n%2?cooler:pack)(at(u,w,a),n%2?pick([0x2d5f86,0x9a3a30]):pick(blankets));}
   });
   {const y=at(x+.95,z+.35,1);y.cyl(0,0,0,.13,.14,.16,0x3a3d40,10);y.cyl(0,.13,0,.125,.125,.03,snow,10);}
   for(let i=0;i<5;i++){const [u,w,a]=P(rnd(0,TAU),rnd(1.1,3.4));if(free(u,w,.15))at(u,w,a).tube([-.06,.04,0],[.06,.04,0],.035,.035,pick([0xb7bcc0,0xa8322c,0xd2b04a]),7);}
   if(n%2)W.perches.push({x:x+2,z:z+2,y:null,n:5});
   const [u,w]=P(1.35,3.2);if(free(u,w,.35))c.stash(u,w);
  });
  // --- Manholes in the streets of both towns
  const cover=(x,z)=>{if(roadDist(x,z)<3.4&&!W.manholes.some(m=>hypot(m.x-x,m.z-z)<13)&&c.valid(x,z,.5))W.manholes.push({x,z,y:ground(x,z)+.02,ph:rnd(),k:rnd(.6,1.1)});};
  for(let x=-74;x<80;x+=21)cover(x+rnd(-4,4),x%2?1.7:-1.9);for(const s of [-1,1])for(const z of [-30,30])cover(s*82+1.6,z);
  const town=site('town');if(town)for(let i=0;i<260&&W.manholes.length<24;i++){const x=town.x+rnd(-town.hw,town.hw),z=town.z+rnd(-town.hd,town.hd);cover(x,z);}
  // --- Traffic signals on a wire across the two junctions of Pinebrook
  const head=(y,blink)=>{y.box(0,-.62,0,.34,1,.28,0xc99a1f);y.cyl(0,-.12,0,.05,.05,.14,0x33363a,6);y.box(0,-.1,0,.4,.05,.34,snow);for(const f of [1,-1])for(let i=0;i<3;i++){y.cyl(0,-.3-i*.31,f*.15,.1,.1,.03,[0x5a1512,0x5e4511,0x16401f][i],10,{pitch:PI/2*f});y.box(0,-.19-i*.31,f*.2,.24,.03,.14,0x23262a);}};
  for(const [n,jx] of [-82,82].entries()){
   let a=null,b=null; // the two corner posts: the nearest free spots
   for(let k=0;k<24&&!(a&&b);k++){const u=9.6+(k%5)*.7,w=9.8+floor(k/5)*.7,p=[jx-u,w],q=[jx+u,-w];if(!a&&c.valid(...p,.3)&&roadDist(...p)>5)a=p;if(!b&&c.valid(...q,.3)&&roadDist(...q)>5)b=q;}
   if(!a||!b)continue;
   const H=6.4,ya=ground(...a),yb=ground(...b);
   for(const [p,y0] of [[a,ya],[b,yb]]){const y=yard.at(p[0],y0,p[1]);y.cyl(0,0,0,.14,.1,H+.5,0x59616a,9);y.dome(0,H+.5,0,.13,.08,.13,snow);c.solid(...p,.17,.17);}
   const pt=t=>[a[0]+(b[0]-a[0])*t,(ya+(yb-ya)*t)+H+.2-.7*4*t*(1-t),a[1]+(b[1]-a[1])*t];
   {const y=yard.at(jx,0,0);for(let i=0;i<14;i++){const p=pt(i/14),q=pt((i+1)/14);y.tube([p[0]-jx,p[1],p[2]],[q[0]-jx,q[1],q[2]],.02,.02,0x22262a,4);}}
   for(const [t,yaw,street] of [[.36,PI/2,null],[.64,0,null],[.5,0,n?'OAK ST':'MAIN ST']]){
    const p=pt(t),g=new T.Group(),sw=new T.Group();g.add(sw);
    if(street){for(const f of [0,PI]){const q=textPlane(street,1.7,.42,{bg:'#1d5a37',fg:'#f4f4ee',size:.62,glow:.8});q.position.set(0,-.38,f?-.02:.02);q.rotation.y=f;sw.add(q);}for(const m of bake(y=>{for(const s of [-1,1])y.tube([s*.7,0,0],[s*.7,-.18,0],.012,.012,0x33363a,4);y.box(0,-.155,0,1.74,.04,.07,snow);}).children.slice())sw.add(m);}
    else{for(const m of bake(y=>head(y)).children.slice())sw.add(m);
     if(n){const lamp=bake(y=>{for(const f of [1,-1])y.cyl(0,-.3,f*.165,.1,.1,.03,0xff2a18,10,{pitch:PI/2*f,lit:true,shade:2.4});});sw.add(lamp);(c.blinkers??=[]).push([lamp,t>.5?0:.5]);}}
    c.put(g,p[0],p[2],yaw,p[1]);const h=hang(c,sw,street?1.5:1,'x');h.x=p[0];h.z=p[2];
   }
  }
  // --- Crows on poles and in the fields
  (yard.spans||c.spans||[]).forEach((s,i)=>{if(i%9===4)W.perches.push({x:s.a[0],z:s.a[2],y:s.a[1],ox:s.a[3],oz:s.a[4],n:4+i%3});});
  if(c.evac)W.perches.push({x:c.evac.x+3,z:c.evac.z+3,y:null,n:7});
  for(const p of W.perches){p.rest=0;p.id=rnd(0,99);}
 }
 // ---------- Moving parts ----------
 const plane=(w,h,a=1,b=1)=>new T.PlaneGeometry(w,h,a,b);
 let V=null; // everything tied to the running scene
 function atlas(){
  const c=document.createElement('canvas'),S=128;c.width=S*4;c.height=S*2;const g=c.getContext('2d');let k=7;const r=()=>(k=(k*16807)%2147483647)/2147483647;
  const sheet=(i,bg,x0=.06,y0=.04,w=.88,h=.92)=>{const x=(i%4)*S,y=(i>>2)*S;g.save();g.translate(x,y);g.beginPath();for(let q=0;q<=24;q++){const e=q%24/6,s=floor(e),t=e-s,j=(r()-.5)*.03;const p=[[t,j],[1+j,t],[1-t,1+j],[j,1-t]][s];g[q?'lineTo':'moveTo']((x0+p[0]*w)*S,(y0+p[1]*h)*S);}g.closePath();g.clip();g.fillStyle=bg;g.fillRect(0,0,S,S);};
  const text=(x,y,w,h,col='#4a4a48')=>{g.fillStyle=col;for(let q=y;q<y+h;q+=4)g.fillRect(x,q,w*(.75+.25*r()),1.6);};
  const news=(i,head)=>{sheet(i,'#cfc9b6');g.fillStyle='#24211d';g.font='900 17px Georgia,serif';g.textAlign='center';g.fillText('Oak County News',64,22,108);g.fillRect(10,27,108,1.5);g.font='900 '+(head.length>9?15:21)+'px Georgia,serif';g.fillText(head,64,46,106);g.fillStyle='#77736a';g.fillRect(12,53,50,34);g.fillStyle='#4e4b46';g.fillRect(18,66,16,21);g.fillRect(38,60,18,27);text(68,54,48,34);text(12,92,48,28);text(68,92,48,28);g.restore();};
  news(0,'STAY HOME');news(1,'ROADS CLOSED');
  sheet(2,'#e6e2d3',.16,.04,.68,.92);g.fillStyle='#8d1f1b';g.font='900 16px Arial';g.textAlign='center';g.fillText('MISSING',64,24);g.fillStyle='#8b8579';g.fillRect(38,31,52,50);g.fillStyle='#403b36';g.beginPath();g.arc(64,50,11,0,7);g.fill();g.fillRect(46,63,36,18);text(34,90,60,24);g.restore();
  sheet(3,'#d8b53c',.12,.04,.76,.92);g.fillStyle='#1d1a14';g.font='900 14px Arial';g.fillText('EVACUATION',64,28,88);g.font='900 26px Arial';g.fillText('➜',64,62);text(28,76,72,36,'#4d4218');g.restore();
  sheet(4,'#a98a62',.1,.12,.8,.76);g.strokeStyle='#7d6442';for(let q=0;q<9;q++){g.beginPath();g.moveTo(r()*S,r()*S);g.lineTo(r()*S,r()*S);g.stroke();}g.restore();
  sheet(5,'#dfe5e8',.1,.06,.8,.88);g.strokeStyle='#aab4ba';for(let q=0;q<16;q++){g.beginPath();g.moveTo(r()*S,r()*S);g.lineTo(r()*S,r()*S);g.stroke();}g.fillStyle='#a02c2c';g.font='900 19px Arial';g.fillText('MARKET',64,72);g.restore();
  sheet(6,'#efece2',.08,.2,.84,.6);text(20,34,88,56);g.restore();
  sheet(7,'#bfb7a2');text(12,14,48,100);text(68,14,48,56);g.fillStyle='#807a6d';g.fillRect(68,76,48,40);g.restore();
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;
 }
 function puffMap(){
  const N=64,d=new Uint8Array(N*N*4),n=(x,y)=>sin(x*.21+sin(y*.17)*2.1)*.5+sin(y*.33+sin(x*.27+1)*1.7)*.35+sin((x+y)*.52)*.15;
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){const r=hypot(x-31.5,y-31.5)/32,a=max(0,1-r);d.set([255,255,255,255*min(1,max(0,a*a*(3-2*a)*(.75+.45*n(x,y))))],(y*N+x)*4);}
  const t=new T.DataTexture(d,N,N);t.magFilter=t.minFilter=T.LinearFilter;t.needsUpdate=true;return t;
 }
 function coverMap(){
  const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');g.fillStyle='#4b4a48';g.fillRect(0,0,128,128);g.translate(64,64);
  g.strokeStyle='#22211f';g.lineWidth=4;for(const r of [60,50,20]){g.beginPath();g.arc(0,0,r,0,7);g.stroke();}g.lineWidth=3;for(let i=0;i<24;i++){g.rotate(TAU/24);g.beginPath();g.moveTo(22,0);g.lineTo(48,0);g.stroke();}
  g.fillStyle='#0a0a0a';for(let i=0;i<8;i++){g.rotate(TAU/8);g.beginPath();g.arc(35,0,4.4,0,7);g.fill();}g.fillStyle='#625f5a';g.font='900 11px Arial';g.textAlign='center';g.fillText('SEWER',0,4);
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;
 }
 // Flapping geometry: `limb` = +-1 wing with the distance from the body in y.
 function crowGeo(){
  const y=[],P=[],N=[],L=[],C=[];
  const add=(g,col,limb=0)=>{const q=g.toNonIndexed(),p=q.attributes.position,n=q.attributes.normal;for(let i=0;i<p.count;i++){P.push(p.getX(i),p.getY(i),p.getZ(i));N.push(n.getX(i),n.getY(i),n.getZ(i));L.push(limb?limb*max(0,abs(p.getX(i))-.045):0);C.push(...col);}};
  const black=[.007,.008,.011],e=(rx,ry,rz,x,yy,z,pitch=0)=>new T.SphereGeometry(1,8,6).scale(rx,ry,rz).rotateX(pitch).translate(x,yy,z);
  add(e(.075,.085,.17,0,.2,0,-.35),black);add(e(.052,.055,.062,0,.31,.14),black);add(new T.ConeGeometry(.02,.09,5).rotateX(PI/2).translate(0,.303,.225),[.05,.05,.052]);
  add(new T.BoxGeometry(.07,.012,.16).rotateX(.3).translate(0,.13,-.21),black);for(const s of [-1,1])add(new T.CylinderGeometry(.007,.007,.13,4).translate(s*.03,.065,.01),[.04,.04,.04]);
  for(const s of [-1,1]){const w=new T.BufferGeometry(),v=[[.05,.23,.1],[.05,.23,-.12],[.24,.23,.12],[.24,.23,-.13],[.46,.23,.02],[.42,.23,-.15]].map(q=>[s*q[0],q[1],q[2]]),I=[0,1,2,1,3,2,2,3,4,3,5,4];w.setAttribute('position',new T.Float32BufferAttribute(I.flatMap(i=>v[i]),3));w.setAttribute('normal',new T.Float32BufferAttribute(I.flatMap(()=>[0,1,0]),3));w.toNonIndexed=()=>w;add(w,black,s);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(N,3));g.setAttribute('color',new T.Float32BufferAttribute(C,3));g.setAttribute('limb',new T.Float32BufferAttribute(L,1));return g;
 }
 // Smooth body from cross-sections [z,y,rx,ry].
 function loft(sec,col,n=10){
  const P=[],C=[],I=[];sec.forEach(([z,y,rx,ry],i)=>{for(let k=0;k<n;k++){const a=k/n*TAU,s=sin(a),c=cos(a);P.push(s*rx,y+c*ry,z);C.push(...col(c,i/(sec.length-1)));if(i<sec.length-1){const u=i*n+k,v=i*n+(k+1)%n;I.push(u,u+n,v,v,u+n,v+n);}}});
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('color',new T.Float32BufferAttribute(C,3));g.setIndex(I);g.computeVertexNormals();return g;
 }
 const COAT=[.135,.09,.058],PALE=[.52,.46,.38],mixc=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
 let deerParts=null;
 function deerModel(buck){
  if(!deerParts){
   const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.9,side:T.DoubleSide}),col=(c,t)=>mixc(COAT,PALE,max(0,min(1,(-c-.45)*2.2))),plain=()=>COAT;
   deerParts={mat,
    body:loft([[-.62,.98,.02,.03],[-.58,.98,.13,.16],[-.42,.98,.19,.22],[-.15,.95,.18,.21],[.15,.94,.18,.23],[.4,.98,.175,.24],[.55,1.04,.12,.19],[.62,1.1,.03,.05]],col,12),
    neck:loft([[0,0,.105,.17],[.14,.2,.085,.13],[.24,.4,.07,.1],[.3,.55,.062,.08],[.33,.62,.02,.03]],(c,t)=>mixc(COAT,PALE,max(0,min(1,(-c-.3)*1.4))),9),
    head:loft([[-.09,0,.02,.03],[-.05,0,.072,.075],[.06,-.02,.062,.066],[.17,-.055,.037,.04],[.25,-.075,.03,.03],[.265,-.075,.005,.006]],(c,t)=>t>.93?[.02,.02,.02]:mixc(COAT,PALE,max(0,min(1,(-c-.35)*2))),9),
    ear:new T.SphereGeometry(1,7,5).scale(.035,.085,.014).translate(0,.07,0),
    thigh:loft([[0,0,.075,.12],[-.2,0,.055,.08],[-.44,0,.03,.036]],plain,7).rotateX(-PI/2),
    shin:loft([[0,0,.03,.034],[-.24,0,.02,.022],[-.46,0,.024,.028],[-.5,0,.02,.034]],(c,t)=>t>.85?[.02,.018,.016]:mixc(COAT,PALE,.12),6).rotateX(-PI/2),
    tail:new T.SphereGeometry(1,7,5).scale(.05,.13,.03).translate(0,.1,0),horn:null};
   for(const k of ['ear','tail']){const g=deerParts[k],n=g.attributes.position.count,c=k==='tail'?[.75,.72,.68]:COAT;g.setAttribute('color',new T.Float32BufferAttribute(Array.from({length:n},()=>c).flat(),3));}
   const H=[];const tube=(a,b,r)=>{const g=new T.CylinderGeometry(r*.55,r,1,5),d=new T.Vector3().subVectors(b,a),l=d.length();g.scale(1,l,1);g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.divideScalar(l)));g.translate((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2);H.push(g.toNonIndexed());},v=(...q)=>new T.Vector3(...q);
   for(const s of [-1,1]){tube(v(s*.03,.06,-.03),v(s*.13,.22,-.12),.016);tube(v(s*.13,.22,-.12),v(s*.22,.4,-.06),.013);tube(v(s*.22,.4,-.06),v(s*.2,.55,.08),.011);tube(v(s*.13,.22,-.12),v(s*.12,.36,.0),.01);tube(v(s*.22,.4,-.06),v(s*.27,.56,-.09),.009);}
   const g=new T.BufferGeometry();for(const k of ['position','normal'])g.setAttribute(k,new T.Float32BufferAttribute(H.flatMap(q=>[...q.attributes[k].array]),3));g.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count*3).fill(.3),3));deerParts.horn=g;
  }
  const D=deerParts,mk=(g,p)=>{const m=new T.Mesh(g,D.mat);m.castShadow=m.receiveShadow=true;p.add(m);return m;},root=new T.Group(),trunk=new T.Group();root.add(trunk);mk(D.body,trunk);
  const neck=new T.Group();neck.position.set(0,1.04,.44);trunk.add(neck);mk(D.neck,neck);
  const head=new T.Group();head.position.set(0,.58,.31);neck.add(head);mk(D.head,head);for(const s of [-1,1]){const e=mk(D.ear,head);e.position.set(s*.055,.04,-.05);e.rotation.set(-.35,0,-s*.75);}if(buck)mk(D.horn,head);
  const tail=new T.Group();tail.position.set(0,1.05,-.6);trunk.add(tail);mk(D.tail,tail);
  const legs=[];for(const [x,z] of [[.1,.4],[-.1,.4],[.11,-.42],[-.11,-.42]]){const a=new T.Group(),b=new T.Group();a.position.set(x,.94,z);b.position.y=-.43;a.add(b);trunk.add(a);mk(D.thigh,a);mk(D.shin,b);legs.push({a,b,front:z>0});}
  root.visible=false;return {root,trunk,neck,head,tail,legs};
 }
 function attach(scene){
  const low=!!scene.low,S=scene.scene,o=new T.Object3D();
  const inst=(g,m,n,cast)=>{const q=new T.InstancedMesh(g,m,n);q.count=0;q.castShadow=!!cast;q.frustumCulled=false;q.instanceMatrix.setUsage(T.DynamicDrawUsage);S.add(q);return q;};
  // Litter: curled sheets from one atlas, cell per instance.
  const pg=plane(1,1,4,4),p=pg.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i);p.setZ(i,.11*x*x*2+.12*x*y+.05*sin(y*5));}pg.rotateX(-PI/2);pg.computeVertexNormals();
  const N=low?14:26,cell=new Float32Array(N);for(let i=0;i<N;i++)cell[i]=i%8;pg.setAttribute('cell',new T.InstancedBufferAttribute(cell,1));
  const pm=new T.MeshStandardMaterial({map:atlas(),side:T.DoubleSide,alphaTest:.4,roughness:.95});
  pm.onBeforeCompile=s=>{s.vertexShader='attribute float cell;\n'+s.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\n vMapUv=(uv*.96+.02+vec2(mod(cell,4.),1.-floor(cell/4.)))*vec2(.25,.5);');};
  const paper=inst(pg,pm,N,true);paper.receiveShadow=true;
  const bits=Array.from({length:N},(_,i)=>({on:false,x:0,y:0,z:0,vx:0,vy:0,vz:0,a:0,b:0,c:0,s:[.54,.54,.34,.36,.42,.46,.3,.52][i%8],rest:0,ph:i*1.7}));
  // Covers and steam.
  const cg=new T.CircleGeometry(.42,24).rotateX(-PI/2),cm=new T.MeshStandardMaterial({map:coverMap(),roughness:.55,metalness:.35,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}),covers=inst(cg,cm,max(1,W.manholes.length));covers.receiveShadow=true;
  W.manholes.forEach((m,i)=>{o.position.set(m.x,m.y+.012,m.z);o.rotation.set(0,m.ph*TAU,0);o.scale.setScalar(1);o.updateMatrix();covers.setMatrixAt(i,o.matrix);});covers.count=W.manholes.length;
  const wg=new T.CircleGeometry(1,24).rotateX(-PI/2),wet=inst(wg,new T.MeshStandardMaterial({color:0x07090c,roughness:.12,transparent:true,opacity:.62,depthWrite:false,alphaMap:(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),q=g.createRadialGradient(32,32,6,32,32,32);q.addColorStop(0,'#fff');q.addColorStop(.55,'#bbb');q.addColorStop(1,'#000');g.fillStyle=q;g.fillRect(0,0,64,64);return new T.CanvasTexture(c);})(),polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}),max(1,W.manholes.length));
  W.manholes.forEach((m,i)=>{o.position.set(m.x,m.y+.006,m.z);o.scale.set(1.1+.3*m.k,1,.95+.2*m.k);o.updateMatrix();wet.setMatrixAt(i,o.matrix);});wet.count=W.manholes.length;wet.receiveShadow=true;
  const K=low?9:16,sg=plane(1,1),fadeA=new T.InstancedBufferAttribute(new Float32Array(K*5),1),sm=new T.MeshBasicMaterial({map:puffMap(),transparent:true,opacity:.62,depthWrite:false,fog:false});sg.setAttribute('fade',fadeA);
  sm.onBeforeCompile=s=>{s.vertexShader='attribute float fade;varying float vFade;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vFade=fade;');s.fragmentShader='varying float vFade;\n'+s.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\n diffuseColor.a*=vFade;');};sm.customProgramCacheKey=()=>'fw-steam';
  const steam=inst(sg,sm,K*5);steam.renderOrder=2;steam.setColorAt(0,new T.Color(1,1,1));
  // Crows.
  const M=low?10:18,geo=crowGeo(),flap=new T.InstancedBufferAttribute(new Float32Array(M*2),2);flap.setUsage(T.DynamicDrawUsage);geo.setAttribute('flap',flap);
  const wing=m=>{m.onBeforeCompile=s=>{s.vertexShader='attribute float limb;attribute vec2 flap;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   if(limb!=0.){float r=abs(limb),sd=sign(limb),a=flap.x*(1.+.5*r);
    // Folded against the body when sitting, spread and beating in the air.
    transformed.x=sd*mix(.072,.045+r*cos(a),flap.y);transformed.y=mix(position.y-r*.16,position.y+r*sin(a),flap.y);transformed.z=mix(position.z*.7-r*.42,position.z,flap.y);}`);};m.customProgramCacheKey=()=>'fw-crow-'+m.type;return m;};
  const crows=inst(geo,wing(new T.MeshStandardMaterial({vertexColors:true,roughness:.42,side:T.DoubleSide})),M,true);crows.customDepthMaterial=wing(new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide}));
  const birds=Array.from({length:M},()=>({on:false}));
  const deer=[0,1,2].map(i=>{const m=deerModel(i===0);m.root.scale.setScalar(i===2?.8:1.02);S.add(m.root);return {...m,on:false,x:0,z:0,yaw:0,want:0,v:0,t:0,mode:'graze',print:0};});
  V={scene,low,o,fadeA,paper,bits,covers,wet,steam,K,crows,flap,birds,deer,face:new T.Quaternion().setFromEuler(new T.Euler(-Math.atan(1/Math.SQRT2),PI/4,0,'YXZ')),next:18,flock:null,last:0,col:new T.Color(),sizes:new T.Vector3(),pos:new T.Vector3(),mat:new T.Matrix4()};
 }
 function reset(){if(!V)return;for(const b of V.birds)b.on=false;for(const d of V.deer){d.on=false;d.root.visible=false;}V.flock=null;V.next=18;for(const p of W.perches)p.rest=0;}
 // ---------- Per picture ----------
 const seen=(x,y,z,m)=>V.scene.county.lotView?.(x,y,z,m)??false;
 const say=(name,x,z,vol)=>{if(typeof sound==='undefined'||typeof player==='undefined')return;const d=hypot(x-player.x,z-player.z);if(d<48)sound.play(name,max(-.8,min(.8,((x-player.x)-(z-player.z))/34)),vol*(1-d/52));};
 function litter(dt,t,x,z){
  const {bits,paper,o}=V,c=V.scene.county;let n=0;const cell=paper.geometry.attributes.cell;
  const car1=typeof driving!=='undefined'&&driving&&typeof car!=='undefined'&&car?car:null,pv=car1?hypot(car1.vx||0,car1.vz||0):0;
  for(const [i,b] of bits.entries()){
   if(b.on&&hypot(b.x-x,b.z-z)>34)b.on=false;
   if(!b.on){
    if(b.wait>t)continue;b.wait=t+.35;
    // Upwind, just out of the picture, over a street.
    const a=Math.random()*TAU,r=19+Math.random()*13,u=x+cos(a)*r,w=z+sin(a)*r;
    if(roadDist(u,w)>4.4||!land(u,w)||seen(u,ground(u,w),w,.4)&&t>V.born+3||!c.valid(u,w,.2))continue;
    Object.assign(b,{on:true,x:u,z:w,y:ground(u,w)+.05,vx:0,vy:0,vz:0,a:0,b:Math.random()*TAU,c:0,rest:0});
   }
   const g0=ground(b.x,b.z)+.035,g=gust(t+b.ph*.3,b.x,b.z);let lift=max(0,g-.42);
   if(pv>4){const d=hypot(b.x-car1.x,b.z-car1.z);if(d<4.5){lift+=pv*.12*(1-d/4.5);b.vx+=(car1.vx||0)*dt*1.6;b.vz+=(car1.vz||0)*dt*1.6;}}
   const up=b.y-g0,wind=(1.2+4.6*g)*(up>.06?1:lift>.05?.55:0);
   b.vx+=(WIND[0]*wind+sin(t*1.7+b.ph)*.6*min(1,up*2)-b.vx)*min(1,dt*(up>.06?1.6:3.4));b.vz+=(WIND[1]*wind+cos(t*1.3+b.ph)*.8*min(1,up*2)-b.vz)*min(1,dt*(up>.06?1.6:3.4));
   b.vy+=(lift*8.5*max(0,1-up/2.4)*(.6+.4*sin(t*3.1+b.ph*2))-2.6-b.vy*1.5)*dt;
   let nx=b.x+b.vx*dt,nz=b.z+b.vz*dt;if(!c.valid(nx,nz,.12)&&up<1.6){b.vx*=-.2;b.vz*=-.2;b.vy+=dt*2;nx=b.x;nz=b.z;}
   b.x=nx;b.z=nz;b.y=max(ground(nx,nz)+.035,b.y+b.vy*dt);if(b.y<=g0+.002&&b.vy<0)b.vy=0;
   const air=min(1,max(0,(b.y-g0)*4)),sp=hypot(b.vx,b.vz);
   b.a+=dt*sp*2.2*air;b.c+=dt*(1.3+sp)*air*(i%2?1:-1);b.b+=dt*air*1.1;
   if(air<.05){const q=min(1,dt*7);b.a+=(Math.round(b.a/PI)*PI-b.a)*q;b.c+=(Math.round(b.c/PI)*PI-b.c)*q;}
   if(c.roomAt?.(b.x,b.z))continue;
   o.position.set(b.x,b.y+air*.1,b.z);o.rotation.set(b.a+.05*sin(t*9+b.ph)*min(1,g),b.b,b.c);o.scale.set(b.s,b.s,b.s*1.25);o.updateMatrix();cell.setX(n,i%8);paper.setMatrixAt(n++,o.matrix);
  }
  paper.count=n;paper.instanceMatrix.needsUpdate=true;cell.needsUpdate=true;
 }
 function vapour(t,x,z){
  const {steam,K,face,col,pos,sizes,mat}=V;let k=0;
  const day=typeof Daycycle!=='undefined'?1-Daycycle.daylight:0,g=typeof Climate!=='undefined'?Climate.now.gale:0;
  const list=[...W.manholes.map(m=>[m.x,m.y,m.z,m.ph,1.35*m.k]),...W.embers.map((e,i)=>[e[0],e[1],e[2],i*.37,.5])].filter(m=>hypot(m[0]-x,m[2]-z)<32).sort((a,b)=>hypot(a[0]-x,a[2]-z)-hypot(b[0]-x,b[2]-z)).slice(0,5);
  for(const [a,b,c,ph,s] of list){
   let lamp=0;if(day>.2)for(const l of V.scene.county.posts||[]){const d=hypot(l.x-a,l.z-c);if(d<11&&!(l.t>=0))lamp=max(lamp,1-d/11);}
   const e=.62-.5*day;col.setRGB(e+lamp*.4*day,e*1.02+lamp*.27*day,e*1.07+lamp*.13*day);
   for(let i=0;i<K;i++){
    const f=(t*(.13+.05*g)+i/K+ph)%1,r=(.32+f*1.5)*s,fade=min(1,f*9)*(1-f)*(1-f);
    const w=f*f*(1.5+3.5*g);
    pos.set(a+WIND[0]*w+.2*sin(t*.8+i*1.9)*f,b+.05+(1-(1-f)*(1-f))*2.9*s*(1-.35*g),c+WIND[1]*w+.22*cos(t*.7+i*2.3)*f);
    sizes.set(r*1.15,r*1.25,1);mat.compose(pos,face,sizes);steam.setMatrixAt(k,mat);steam.setColorAt(k,col);V.fadeA.setX(k++,fade);
   }
  }
  V.fadeA.needsUpdate=true;steam.count=k;steam.instanceMatrix.needsUpdate=true;if(steam.instanceColor)steam.instanceColor.needsUpdate=true;
 }
 function startle(b,x,z){
  if(b.fly)return;b.fly=.0001;b.wait=Math.random()*.45;const a=Math.atan2(b.x-x,b.z-z)+(Math.random()-.5)*1.1;b.yaw=a;b.v=2;b.up=2.6+Math.random()*1.5;b.turn=(Math.random()-.5)*.5;
 }
 function flocks(dt,t,x,z){
  const {birds,crows,flap,o}=V;
  if(!birds.some(b=>b.on)&&t>(V.flockAt||0)){
   V.flockAt=t+1;
   const p=W.perches.filter(p=>t>p.rest&&hypot(p.x-x,p.z-z)<38&&!seen(p.x,p.y??ground(p.x,p.z),p.z,2)).sort((a,b)=>hypot(a.x-x,a.z-z)-hypot(b.x-x,b.z-z))[0];
   if(p){
    p.rest=t+200;V.flock=p;let i=0;
    for(const b of birds){
     if(i>=p.n+3)break;const pole=p.y!=null&&i<min(4,p.n);
     const off=pole?-.95+i*.62:0,r=pole?0:1+Math.random()*3.6,a=Math.random()*TAU,bx=p.x+(pole?p.ox*off:cos(a)*r),bz=p.z+(pole?p.oz*off:sin(a)*r);i++;
     if(!pole&&(!V.scene.county.valid(bx,bz,.2)||!land(bx,bz)))continue;
     Object.assign(b,{on:true,pole,x:bx,z:bz,y:pole?p.y+.1:ground(bx,bz)+.02,yaw:Math.random()*TAU,fly:0,peck:Math.random()*6,ph:Math.random()*9,s:.95+Math.random()*.3});
    }
   }
  }
  let n=0,loud=false;const fast=typeof driving!=='undefined'&&driving,near=fast?13:typeof player!=='undefined'&&player.low>.5?2.6:5.2;
  const alarm=birds.some(b=>b.on&&!b.fly&&hypot(b.x-x,b.z-z)<near+(b.pole?-1.5:0));
  for(const b of birds){
   if(!b.on)continue;
   if(alarm&&!b.fly){startle(b,x,z);loud=true;}
   if(!b.fly){
    if(hypot(b.x-x,b.z-z)>58){b.on=false;continue;}
    b.peck-=dt;if(b.peck<-1.1){b.peck=1+Math.random()*5;b.yaw+=(Math.random()-.5)*1.6;}
    const pk=!b.pole&&b.peck<0?abs(sin(b.peck*7))*.75:0;
    o.position.set(b.x,b.y,b.z);o.rotation.set(pk,b.yaw,0,'YXZ');flap.setXY(n,0,0);
   }else{
    b.wait-=dt;if(b.wait>0){o.position.set(b.x,b.y,b.z);o.rotation.set(0,b.yaw,0,'YXZ');flap.setXY(n,0,0);}
    else{
     b.fly+=dt;b.v=min(8.5,b.v+dt*6);b.yaw+=b.turn*dt+sin(t*1.4+b.ph)*.4*dt;b.up*=1-dt*.12;
     b.x+=sin(b.yaw)*b.v*dt;b.z+=cos(b.yaw)*b.v*dt;b.y+=b.up*dt;
     const beat=t*(b.fly<1.6?25:17)+b.ph,glide=b.fly>2.2&&sin(t*.9+b.ph)>.55;
     o.position.set(b.x,b.y+(glide?0:sin(beat)*-.035),b.z);o.rotation.set(-min(.55,b.up*.13),b.yaw,b.turn*.5,'YXZ');flap.setXY(n,glide?.12:sin(beat)*.95+.12,min(1,b.fly*8));
     if(b.fly>11||b.fly>2.5&&!seen(b.x,b.y,b.z,2)){b.on=false;continue;}
    }
   }
   o.scale.setScalar(b.s*1.18);o.updateMatrix();crows.setMatrixAt(n++,o.matrix);
  }
  if(loud){const p=V.flock||{x,z};say('caw',p.x,p.z,.55);say('flutter',p.x,p.z,.5);V.caw=t+.7;V.caws=2;}
  if(V.caws&&t>V.caw){const b=birds.find(b=>b.on);if(b)say('caw',b.x,b.z,.35);V.caw=t+.6+Math.random();V.caws--;}
  else if(!loud&&t>(V.idle||0)){V.idle=t+9+Math.random()*16;const b=birds.find(b=>b.on&&!b.fly);if(b)say('caw',b.x,b.z,.2);}
  crows.count=n;crows.instanceMatrix.needsUpdate=true;flap.needsUpdate=true;
 }
 const clearRun=(c,x,z,a)=>{for(const d of [1.2,2.6,4.2,6])if(!c.valid(x+sin(a)*d,z+cos(a)*d,.42)||abs(ground(x+sin(a)*d,z+cos(a)*d)-ground(x,z))>d*.6+.5)return d;return 9;};
 function pose(m,k,run,graze,t){
  // Bounding gallop: hind legs push together, front legs reach, body rocks.
  const s=sin(k),c=cos(k);m.trunk.position.y=run*(max(0,s)*.34+.02);m.trunk.rotation.x=run*c*-.17;
  for(const [i,l] of m.legs.entries()){
   const q=k+(l.front?.5:PI+.35)+(i%2?.28:0),u=sin(q),b=cos(q);l.a.rotation.x=run*(-u*.95+(l.front?-.05:.12));l.b.rotation.x=run*(l.front?max(0,b)*1.35:.15+max(0,b)*-1.0+.1);
  }
  m.neck.rotation.x=graze*1.75+run*(.32+c*.12);m.head.rotation.x=.35-graze*.35+run*.1+(1-graze)*(1-run)*.06*sin(t*1.7);m.head.rotation.y=(1-graze)*(1-run)*.5*sin(t*.6);m.tail.rotation.x=-2.6+run*2.5+.15*sin(t*8)*run;
 }
 function herd(dt,t,x,z){
  const {deer}=V,c=V.scene.county;
  if(!deer.some(d=>d.on)){
   if(t<V.next)return;V.next=t+4;
   if(typeof Swarm!=='undefined'&&Swarm.on||typeof player==='undefined'||c.up!=null||c.roomAt?.(x,z))return;
   const mx=x-(V.px??x),mz=z-(V.pz??z),head=hypot(mx,mz)>.5?Math.atan2(mx,mz):Math.random()*TAU;V.px=x;V.pz=z;
   for(let i=0;i<14;i++){
    const a=head+(Math.random()-.5)*2.4,r=17+Math.random()*13,u=x+sin(a)*r,w=z+cos(a)*r;
    if(seen(u,ground(u,w),w,1.2)||!land(u,w)||roadDist(u,w)<9||c.houses.some(h=>hypot(h.x-u,h.z-w)<17)||!c.valid(u,w,.6))continue;
    let trees=0;for(let p=-1;p<=1;p++)for(let q=-1;q<=1;q++){const b=c.bucket(u+p*14,w+q*14,false);if(b)for(const f of b.flora)if(f.type<4||f.type===7)trees++;}
    if(trees<7)continue;
    const n=1+floor(Math.random()*2.99);
    for(let k=0;k<n;k++){const d=deer[k],p=u+(k?Math.random()*5-2.5:0),q=w+(k?Math.random()*5-2.5:0);if(k&&!c.valid(p,q,.5))continue;Object.assign(d,{on:true,x:p,z:q,yaw:Math.random()*TAU,v:0,k:Math.random()*6,t:0,mode:'graze',graze:1,react:.1+Math.random()*.45,up:0});d.root.visible=true;}
    break;
   }
   return;
  }
  const spook=deer.some(d=>d.on&&d.mode==='graze'&&hypot(d.x-x,d.z-z)<(typeof driving!=='undefined'&&driving?21:typeof player!=='undefined'&&player.low>.5?7.5:13));
  if(spook)flee(x,z);
  let any=false;
  for(const d of deer){
   if(!d.on)continue;any=true;const far=hypot(d.x-x,d.z-z);
   if(far>62||d.mode==='run'&&far>24&&!seen(d.x,ground(d.x,d.z)+1,d.z,3)){d.on=false;d.root.visible=false;V.next=t+70+Math.random()*90;continue;}
   d.t+=dt;
   if(d.mode==='alert'){d.graze=max(0,d.graze-dt*5);if(d.t>d.react){d.mode='run';d.t=0;say('snort',d.x,d.z,.35);}}
   if(d.mode==='run'){
    d.v=min(10.5,d.v+dt*13);
    // Steer round trees: the freest heading near the wanted one.
    d.look=(d.look||0)-dt;if(d.look<=0){d.look=.12;let best=-1,ba=d.want;for(const q of [0,.35,-.35,.75,-.75,1.25,-1.25,1.9,-1.9]){const f=clearRun(c,d.x,d.z,d.want+q)-abs(q)*1.6;if(f>best){best=f;ba=d.want+q;}}d.course=ba;}
    let e=Math.atan2(sin(d.course-d.yaw),cos(d.course-d.yaw));d.yaw+=e*min(1,dt*7);
    const nx=d.x+sin(d.yaw)*d.v*dt,nz=d.z+cos(d.yaw)*d.v*dt;if(c.valid(nx,nz,.3)&&land(nx,nz)){d.x=nx;d.z=nz;}else{d.v*=.6;d.yaw+=dt*3;}
    const k0=d.k;d.k+=dt*(5+d.v*.62);if(floor(d.k/PI)!==floor(k0/PI)&&roadDist(d.x,d.z)>4.6){V.scene.snow?.press?.(d.x+cos(d.yaw)*.12,d.z-sin(d.yaw)*.12,.17);V.scene.snow?.press?.(d.x-cos(d.yaw)*.12-sin(d.yaw)*.5,d.z+sin(d.yaw)*.12-cos(d.yaw)*.5,.17);if(far<26&&d.v>6)V.scene.spray?.(d.x,d.z,-sin(d.yaw)*1.4,-cos(d.yaw)*1.4,3);}
   }else if(d.mode==='graze'){const w=(sin(t*.23+d.k)>.45)?0:1;d.graze+=(w-d.graze)*min(1,dt*2.2);}
   const run=min(1,d.v/6);pose(d,d.k,run,d.graze*(1-run),t+d.k);
   const g=ground(d.x,d.z),f=ground(d.x+sin(d.yaw)*.5,d.z+cos(d.yaw)*.5);d.up+=(g-(d.y??g))*0;d.root.position.set(d.x,g,d.z);d.root.rotation.set(-Math.atan2(f-g,.5)*.7,d.yaw,0,'YXZ');
  }
  if(!any&&V.next<t)V.next=t+70+Math.random()*90;
 }
 function flee(x,z){
  let a=null;for(const d of V.deer)if(d.on&&d.mode==='graze'){a??=Math.atan2(d.x-x,d.z-z)+(Math.random()<.5?-1:1)*(.7+Math.random()*.6);d.mode='alert';d.t=0;d.want=a+(Math.random()-.5)*.25;}
 }
 function scare(x,z,r=55){
  if(!V)return;let hit=false;
  for(const b of V.birds)if(b.on&&!b.fly&&hypot(b.x-x,b.z-z)<r){startle(b,x,z);hit=true;}
  if(hit){const b=V.birds.find(b=>b.on&&b.fly);say('caw',b.x,b.z,.6);say('flutter',b.x,b.z,.55);V.caw=V.last+.6;V.caws=3;}
  if(V.deer.some(d=>d.on&&hypot(d.x-x,d.z-z)<r))flee(x,z);
 }
 function swinging(dt,t,x,z){
  const go=(s,q,g)=>{s.v+=(-q*q*s.a-s.v*.5+g)*dt;s.a=max(-.7,min(.7,s.a+s.v*dt));};
  const h=min(dt,.05);
  for(const s of W.swing){if(abs(s.x-x)>45||abs(s.z-z)>45)continue;const g=gust(t+s.ph,s.x,s.z);s.v+=(-9.5*s.a-s.v*.42+s.k*g*g*3.4*(1+.6*sin(t*3.3+s.ph)))*h;s.a=max(-.8,min(.8,s.a+s.v*h));s.obj.rotation[s.axis]=s.rest+s.a;}
  // Road signs shiver on their posts.
  const c=V.scene.county;
  if(c.looseCells)for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
   const list=c.looseCells.get(c.cellKey(x+i*20,z+j*20));if(!list)continue;
   for(const o of list){if(o.down||o.body||o.kind!=='stop'&&o.kind!=='sign')continue;const g=gust(t,o.x,o.z),k=o.kind==='stop'?1:.35;
    _q.setFromAxisAngle(_y,o.yaw+k*.09*g*sin(t*11+o.x));_q2.setFromAxisAngle(_a.set(WIND[1],0,-WIND[0]),k*g*(.035+.05*sin(t*4.3+o.z)*g));o.obj.quaternion.copy(_q2).multiply(_q);}
  }
 }
 const _q=new T.Quaternion(),_q2=new T.Quaternion(),_y=new T.Vector3(0,1,0),_a=new T.Vector3();
 function frame(dt,t,scene,x,z){
  if(!V)return;dt=min(dt,.05);V.last=t;V.born??=t;
  if(scene.still){V.paper.count=0;}else litter(dt,t,x,z);
  vapour(t,x,z);swinging(dt,t,x,z);flocks(dt,t,x,z);herd(dt,t,x,z);
 }
 W.state=()=>V;return W;
})();
