'use strict';
// Chapter 2 of the story: the Moose Ridge tunnel. One long hall behind the
// western edge of the map (TUBE in terrain.js), built when the chapter begins.
// The first half is quiet and dark; then the lights go out section by section,
// a thousand infected come from behind (Swarm on a corridor grid) and he runs
// for the emergency exit, whose steel door he can shut behind him.
// Tube.build()       once; Tube.route  the way for story.js
// Tube.place(cp)     put everything where the checkpoint says
// Tube.step(dt,d)    every step of the chapter, d: metres from the start
// Tube.frame(dt)     lamps, door, sound; Tube.eye() where the camera looks
// Tube.near()        'door' | 'way' for E;  Tube.use()
const Tube=(()=>{
 const A=-1446,Z=420,FLOOR=.06,HALF=6.7,WALL=7.6,LONG=620; // d runs from A to the west
 const EVENT=304,EXIT=566,ROOM={x:A-EXIT,z:Z-WALL-2.75,hw:2.3,hd:2.55};
 const X=d=>A-d,D=x=>A-x;
 const S={on:false,shell,scrawl,build,place,step,frame,eye,near,use,leave,route:[],length:LONG,EVENT,EXIT,ROOM,X,phase:'quiet',barrels:[],marks:{}};
 S.air={tube:[0,0,0,0],cell:[ROOM.x,ROOM.hw+.1,Z-WALL-.1,Z]};
 let hall=null,front=null,leaf=null,plug=null,t=0,look=null,shake=0,beacons=[],tubes=[],quiet=[],alarm=[],state=77,seal=0,veil=0;
 const rnd=(a=0,b=1)=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return a+(b-a)*state/4294967296;};
 // Rows of the jam: [d, [lane, model, turn], …]; lanes -1 (far wall) 0 1 (near).
 // Every row leaves at least one lane open.
 const ROWS=[[14,[1,'sedan',.05]],[22,[-1,'wagon',-.04],[1,'suv',.08]],[31,[0,'pickup',.1]],[41,[-1,'classic',.02],[0,'van',-.06]],[52,[1,'merc',-.1]],[62,[-1,'suv',.12],[1,'wagon',0]],
  [74,[0,'bus',.17]],[88,[1,'scarlet',.3],[-1,'sedan',0]],[98,[1,'classic',0]],[112,[0,'wagon',1.2]],[124,[-1,'pickup',.05],[1,'van',.03]],[135,[-1,'merc',.1]],[146,[0,'sedan',.06],[1,'suv',-.05]],
  [160,[-1,'ambulance',.2]],[172,[1,'pickup',.12],[0,'classic',-.08]],[184,[-1,'scarlet',0]],[196,[1,'semi',.05]],[212,[-1,'wagon',.35],[0,'merc',.1]],[226,[1,'sedan',0]],[238,[-1,'van',.04],[1,'classic',.15]],[250,[0,'suv',.9]],
  [262,[1,'wagon',.05],[-1,'pickup',-.04]],[276,[0,'police',.4]],[290,[-1,'police',.25],[1,'police',-.3]],
  [326,[1,'sedan',.2]],[342,[-1,'wagon',-.15],[0,'classic',.3]],[358,[1,'van',-.2],[0,'merc',.1]],[376,[-1,'suv',.1],[1,'pickup',-.1]],[394,[0,'bus',-.42]],[414,[-1,'scarlet',.2]],[426,[0,'sedan',1.35],[1,'wagon',.1]],
  [444,[-1,'classic',.1],[0,'suv',-.2]],[462,[1,'semi',-.05]],[478,[-1,'pickup',.3]],[492,[0,'merc',1.1],[-1,'sedan',.2]],[510,[1,'suv',.25],[0,'wagon',-.1]],[526,[-1,'van',.15]],[540,[1,'classic',.4]],[552,[0,'scarlet',.2],[1,'sedan',-.2]]];
 const SPECS={sedan:'merc'};

 function build(){
  if(hall)return S;
  const y0=ground(X(300),Z),R=S.route;
  for(let d=0;d<=LONG-22;d+=2)R.push({x:X(d),z:Z,yaw:-Math.PI/2,w:HALF,d,s:d,road:null,t:d});
  S.rooms=[{x:X(LONG/2-12),z:Z,hw:LONG/2-10,hd:HALF},{x:ROOM.x,z:ROOM.z+.4,hw:ROOM.hw,hd:ROOM.hd+.8}];
  const xc=X(LONG/2)+10,hw=LONG/2+14,solid=(x,z,w,d,tall)=>{const o=county.solid(x,z,w,d);if(tall)o.tall=2;return o;};
  // Walls. The far one has the doorway.
  const e=X(EXIT),w0=X(LONG+4),w1=A+16,far=Z-WALL-.2;
  solid((w1+e+.78)/2,far,(w1-e-.78)/2,.25,true);solid((w0+e-.78)/2,far,(e-.78-w0)/2,.25,true);solid((w0+w1)/2,Z+WALL+.2,(w1-w0)/2,.25,true);
  solid(ROOM.x,ROOM.z-ROOM.hd-.2,ROOM.hw+.4,.2,true);for(const k of [-1,1])solid(ROOM.x+k*(ROOM.hw+.2),ROOM.z,.2,ROOM.hd,true);
  plug=county.solid(e,far,.8,.22);plug.tall=2;plug.rail=false;solid(ROOM.x+1.35,ROOM.z-ROOM.hd+.35,.75,.24);
  const inside=new T.Group();inside.position.set(xc,y0,Z);inside.visible=false;county.scene.add(inside);
  const outside=new T.Group();outside.userData.reach=0;
  hall=S.hall={sign:1,hall:true,tube:true,name:'IM TUNNEL',x:xc,z:Z-2.6,hw,hd:WALL+3.4,floor:y0+FLOOR,inside,outside,doors:[],lamps:[],glow:[],sky:[],dim:.55,power:'tired',alarm:0};
  county.halls.push(hall);
  if(typeof Places!=='undefined'&&Places?.bake)furnish(inside,xc,y0);
  cars();S.y=y0;
  return S;
 }
 // ---------- Tiles, stained concrete and old road ----------
 // Photographed layers (tunnel.webp, art/tunnel.py) with dirt worked out in the
 // shader from the place alone: soot under the vault, water running down the
 // wall, tiles that have come off, oil and puddles on the road.
 const SKIN={tile:0,concrete:1,road:2};let skinMat=null;
 function skin(){
  if(skinMat)return skinMat;
  const U={tuTex:{value:null},tuReady:{value:0}};
  if(typeof Image!=='undefined'&&typeof WebGL2RenderingContext!=='undefined'&&Materials?.layers)U.tuTex.value=Materials.layers('assets/textures/tunnel.webp',4,false,t=>{U.tuTex.value=t;U.tuReady.value=1;});
  const m=skinMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.9});
  m.onBeforeCompile=s=>{
   Object.assign(s.uniforms,U);
   s.vertexShader='attribute float skin;varying vec3 tuP,tuN;flat varying float tuK;varying mat3 tuT;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n tuP=position;tuN=normal;tuK=skin;tuT=normalMatrix;');
   s.fragmentShader=`precision highp sampler2DArray;uniform sampler2DArray tuTex;uniform float tuReady;varying vec3 tuP,tuN;flat varying float tuK;varying mat3 tuT;vec3 tuB;float tuR;
    float tuH(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    float tuV(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(tuH(i),tuH(i+vec2(1,0)),f.x),mix(tuH(i+vec2(0,1)),tuH(i+vec2(1,1)),f.x),f.y);}
    vec4 tuC(vec2 p,float k){vec4 t=texture(tuTex,vec3(p,k*2.));t.rgb=pow(t.rgb,vec3(2.2));return t;}
    vec2 tuG(vec2 p,float k){return (texture(tuTex,vec3(p,k*2.+1.)).rg-.5)*2.;}
   `+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    tuB=vec3(0.);tuR=.9;
    if(tuReady>.5){
     vec3 a=abs(tuN);bool sx=a.x>a.y&&a.x>a.z,fl=!sx&&a.y>a.z;vec2 q=sx?tuP.zy:fl?tuP.xz:tuP.xy,g=vec2(0.);vec3 c;float h=tuP.y;
     float big=tuV(q*vec2(.13,fl?.13:.3)+7.),mid=tuV(q*.9+3.),fine=tuV(q*4.1),run=fl?.5:tuV(vec2(q.x*2.3,h*.22+11.))*.65+tuV(vec2(q.x*7.,h*.5))*.35;
     vec4 w=tuC(q/vec2(4.6,4.7)+vec2(.13,.02),1.),o=tuC(q/2.7,2.);float mw=smoothstep(.3,.62,big*.7+mid*.3);
     if(tuK>1.5){ // the road
      vec4 t=tuC(q/2.3,3.),f=tuC(q.yx/6.1,3.);c=t.rgb*(.45+f.r*3.6)*mix(.55,1.2,big);tuR=t.a;g=tuG(q/2.3,3.)*.8;
      float oil=smoothstep(.62,.8,tuV(q*vec2(.35,.8)+31.)*.7+mid*.3);c*=1.-.6*oil;tuR=mix(tuR,.42,oil);
      float dust=smoothstep(4.2,6.4,abs(q.y)+mid*1.4);c=mix(c,vec3(.075,.066,.054)*(.5+fine),dust*.7);
      float wet=smoothstep(.60,.70,tuV(q*vec2(.16,.3)+53.)*.72+mid*.2+fine*.08);c*=1.-.62*wet;tuR=mix(tuR,.07,wet);g*=1.-.95*wet;
     }else{
      c=mix(o.rgb,w.rgb,mw);tuR=mix(o.a,w.a,mw);g=mix(tuG(q/2.7,2.),tuG(q/vec2(4.6,4.7)+vec2(.13,.02),1.),mw)*1.3;
      if(tuK<.5&&!fl){ // tiles: whole ones, dull ones, and the wall where they came off
       vec2 e=q/1.9;vec4 t=tuC(e,0.);vec2 id=floor(e*vec2(30.,10.));float gone=tuV(q*.55+17.)*.62+tuV(q*2.1)*.26+tuH(id)*.16;
       float off=smoothstep(.655,.665,gone);vec3 u=t.rgb*(.62+.5*tuH(id+3.))*mix(vec3(1.),vec3(.8,.72,.5),smoothstep(.35,.8,mid));
       c=mix(u,c*.75,off);tuR=mix(t.a*.75+.12+.4*mid,tuR,off);g=mix(tuG(e,0.),g,off);c*=1.-.6*(smoothstep(.60,.655,gone)*(1.-off))-.35*off*(1.-smoothstep(.665,.71,gone));
      }
      if(!fl){
       float drip=smoothstep(.5,.78,run*.8+big*.3)*smoothstep(.1,1.6,h+mid);c*=mix(vec3(1.),vec3(.2,.17,.13),drip*.85);tuR=mix(tuR,.38,drip*.6);
       float rust=smoothstep(.72,.9,tuV(vec2(q.x*1.3+90.,h*.15)))*smoothstep(1.,3.6,h);c=mix(c,vec3(.16,.066,.026)*(.4+run),rust*.7);
       float low=1.-smoothstep(.15,1.25,h-mid*.55);c=mix(c,vec3(.03,.027,.022),low*.82);
       float soot=smoothstep(.45,.85,tuV(vec2(q.x*.09+5.,h*.12))*.7+h*.13);c*=1.-.82*soot;
      }else{c=mix(c,vec3(.05,.045,.036),smoothstep(.3,.75,mid*.6+fine*.4)*.7);}
     }
     diffuseColor.rgb*=c;tuB=sx?vec3(0.,g.y,g.x):fl?vec3(g.x,0.,g.y):vec3(g.x,g.y,0.);
    }else diffuseColor.rgb*=.12;`)
    .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=clamp(tuR,.05,1.);')
    .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n normal=normalize(normal+tuT*tuB*.8);');
  };
  m.customProgramCacheKey=()=>'tunnel-skin';
  if(typeof Glow!=='undefined')Glow.lit(m);
  return m;
 }
 // Boxes of that stuff, one mesh every 40 m.
 function shell(draw){
  const parts=new Map(),g=new T.Group(),q=new T.Object3D(),c=new T.Color(),base=new T.BoxGeometry(1).toNonIndexed();
  draw((kind,x,y,z,w,h,d,{shade=1,pitch=0,roll=0,yaw=0,tint=0xffffff}={})=>{
   const k=floor(x/40);let p=parts.get(k);if(!p)parts.set(k,p={p:[],n:[],c:[],s:[]});
   q.position.set(x,y,z);q.rotation.set(pitch,yaw,roll);q.scale.set(w,h,d);q.updateMatrix();const b=base.clone().applyMatrix4(q.matrix);
   p.p.push(...b.attributes.position.array);p.n.push(...b.attributes.normal.array);c.setHex(tint).multiplyScalar(shade);for(let i=0;i<36;i++){p.c.push(c.r,c.g,c.b);p.s.push(SKIN[kind]);}
  });
  for(const p of parts.values()){const b=new T.BufferGeometry();for(const [n,a,k] of [['position',p.p,3],['normal',p.n,3],['color',p.c,3],['skin',p.s,1]])b.setAttribute(n,new T.Float32BufferAttribute(a,k));const m=new T.Mesh(b,skin());m.receiveShadow=true;g.add(m);}
  return g;
 }
 // Words somebody left on the wall in a hurry, running paint and all.
 function scrawl(text,w,h,color,seed){
  if(typeof document==='undefined'||!document.createElement('canvas').getContext?.('2d')?.measureText?.('x')?.width)return new T.Group();
  const c=document.createElement('canvas'),g=c.getContext('2d');c.width=1024;c.height=Math.round(1024*h/w);let s=seed;const R=()=>(s=(s*16807)%2147483647)/2147483647;
  let f=c.height*.62;g.font=`900 italic ${f}px "Arial Narrow",Arial`;f*=min(1,940/g.measureText(text).width);g.font=`900 italic ${f}px "Arial Narrow",Arial`;g.fillStyle=color;g.strokeStyle=color;g.lineCap='round';
  let x=40;for(const l of text){const y=c.height*.56+(R()-.5)*f*.16;g.save();g.translate(x,y);g.rotate((R()-.5)*.13);g.globalAlpha=.86;g.shadowColor=color;g.shadowBlur=9;g.fillText(l,0,0);g.restore();const a=g.measureText(l).width;
   if(l!==' '&&R()<.7){g.globalAlpha=.75;g.lineWidth=3+R()*5;const u=x+a*(.25+.5*R());g.beginPath();g.moveTo(u,y-4);g.lineTo(u,min(c.height-4,y+f*(.12+.5*R())));g.stroke();}x+=a;}
  g.globalCompositeOperation='destination-out';for(let i=0;i<500;i++){g.globalAlpha=.25+.5*R();g.beginPath();g.arc(R()*c.width,R()*c.height,R()*R()*9,0,7);g.fill();}
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  const m=new T.MeshStandardMaterial({map,transparent:true,depthWrite:false,roughness:.7,polygonOffset:true,polygonOffsetFactor:-2});if(typeof Glow!=='undefined')Glow.lit(m);return new T.Mesh(new T.PlaneGeometry(w,h),m);
 }
 // ---------- What stands there ----------
 function furnish(g,xc,y0){
  const {bake,textPlane,shade}=Places,mat=typeof Glow!=='undefined'&&Glow.neon?Glow:null,tile=[0xb9b79f,0xb3b198,0xa8a78f,0xbdbba4],conc=0x77797a,steel=0x4a5157;
  const L=(x,z)=>[x-xc,z-Z];
  // The far wall from d0 to d1: tiles below, raw concrete above.
  const wall=(b,d0,d1)=>{for(let d=d0;d<d1-.01;d+=2){const w=min(2,d1-d),[u]=L(X(d+w/2),0);
   b('tile',u,1.42,-WALL,w,1.9,.12);b('concrete',u,.28,-WALL,w,.44,.18,{shade:.7});b('concrete',u,3.55,-WALL-.02,w,2.1,.16,{shade:.85+.3*rnd()});b('concrete',u,2.42,-WALL+.03,w,.12,.1,{tint:0xc8752c,shade:.9});}};
  g.add(shell(b=>{
   for(let d=-14;d<LONG+4;d+=10){const [u]=L(X(d+5),0);
    b('road',u,FLOOR-.06,0,10,.12,2*WALL-1.9);
    for(const s of [-1,1]){b('concrete',u,FLOOR+.01,s*(WALL-.5),10,.16,.95);b('concrete',u,FLOOR+.015,s*(WALL-1),10,.17,.14,{shade:1.3});}
    b('concrete',u,.24,WALL+.05,10,.48,.3,{shade:.5});b('concrete',u+5,.27,WALL+.05,.5,.56,.42,{shade:.6});
    if(d!==EXIT){b('concrete',u+5,2.3,-WALL+.1,.46,4.6,.36);b('concrete',u+5,4.78,-WALL+.42,.46,.5,1.1,{pitch:-.5});}
   }
   wall(b,-14,EXIT-2.4);wall(b,EXIT+2.4,LONG+4);
   const [u,v]=L(ROOM.x,ROOM.z),w=ROOM.hw,d=ROOM.hd;
   b('concrete',u,FLOOR-.06,v+.1,2*w+.4,.12,2*d+.5,{shade:.8});b('concrete',u,1.5,v-d-.1,2*w,3,.2);b('concrete',u-w-.1,1.5,v,.2,3,2*d);b('concrete',u+w+.1,.2,v,.2,.4,2*d,{shade:.5});
  }));
  const inner=bake(y=>{
   for(let d=-14;d<LONG+4;d+=10){
    const [u]=L(X(d+5),0),k=rnd();
    y.use('metal');
    for(const e of [-2.5,2.5]){y.box(u+e,FLOOR+.062,-2.2,2.4,.008,.13,0xb8b4a6,{shade:.38});y.box(u+e,FLOOR+.062,2.2,2.4,.008,.13,0xb8b4a6,{shade:.38});}
    // Cable tray and pipe along the top, a rib of the vault.
    y.box(u,4.42,-WALL+.3,10,.07,.42,steel);y.tube([u-5,4.05,-WALL+.2],[u+5,4.05,-WALL+.2],.07,.07,0x6d5a48,7);
    for(const e of [.09,-.06])y.tube([u-5,4.5,-WALL+.3+e],[u+5,4.5+.05*e,-WALL+.3+e],.03,.03,0x17191b,5);
    // Wet patches, cracks, litter.
    y.use('paper');for(let i=0;i<4;i++)y.box(u+rnd(-5,5),FLOOR+.066,rnd(-6,6),rnd(.12,.3),.006,rnd(.15,.32),[0xcfcabb,0x9aa3a8,0xb8a98a][i%3],{yaw:rnd(0,6)});
    if(rnd()<.8){const a=u+rnd(-4,4),b=rnd(-1,1)>0?rnd(3,6):rnd(-6,-3),h=[0x7a3b32,0x2f4a5a,0x4a4334,0x6b6a3a][floor(rnd()*4)];y.use('leather');y.box(a,FLOOR+.27,b,.62,.42,.24,h,{yaw:rnd(0,3)});y.use('metal');y.box(a,FLOOR+.5,b,.18,.04,.05,0x202224,{yaw:.3});}
    // Rubble below the bare patches, sagging cable, fallen trim, bags.
    for(let i=0,n=floor(rnd(1,7)),a=u+rnd(-4,4);i<n;i++){y.use('concrete');y.box(a+rnd(-.9,.9),FLOOR+.1,-WALL+rnd(.35,1.5),rnd(.08,.4),rnd(.06,.24),rnd(.08,.34),0x6a675f,{yaw:rnd(0,3),pitch:rnd(-.5,.5),shade:.6+.4*rnd()});}
    if(rnd()<.5){const a=u+rnd(-3,1),n=rnd(.6,2.2);y.use('metal');y.tube([a,4.42,-WALL+.5],[a+.7,4.42-n,-WALL+.55],.025,.025,0x0e1011,5);y.tube([a+.7,4.42-n,-WALL+.55],[a+1.7,4.42,-WALL+.5],.025,.025,0x0e1011,5);}
    if(rnd()<.3){y.use('metal');y.box(u+rnd(-3,3),FLOOR+.1,rnd(-5.5,5.5),2.6,.05,.32,0x3a4046,{yaw:rnd(0,3),roll:.05});}
    if(rnd()<.35){y.use('linen');y.ball(u+rnd(-4,4),FLOOR+.07,rnd(-6,6),.42,.09,.3,[0x5a2f33,0x3b4653,0x6a6252][floor(rnd()*3)],{yaw:rnd(0,3)});}
   }
   // Emergency phones in their niches.
   for(let d=26;d<EXIT-20;d+=70){const [u]=L(X(d),0);y.use('metal');y.box(u,1.5,-WALL+.1,.9,1.5,.12,0xc4742c);y.box(u,1.55,-WALL+.17,.66,1.1,.05,0x24282c);y.box(u-.1,1.7,-WALL+.22,.2,.34,.08,0x15171a);y.box(u,2.36,-WALL+.12,.5,.24,.1,0xd9d2c0);}
   // The cell behind the door: bare concrete, a pipe, a bench, the way on.
   {const [u,v]=L(ROOM.x,ROOM.z),w=ROOM.hw,d=ROOM.hd;
    y.use('plaster');y.box(u,.55,v-d+.01,2*w,1.1,.03,0x5d7a66,{shade:.72});y.box(u-w+.01,.55,v,.03,1.1,2*d,0x5d7a66,{shade:.66});
    y.use('metal');y.tube([u-w,2.6,v-d+.16],[u+w,2.6,v-d+.16],.06,.06,0x6d5a48,7);y.box(u+1.35,.46,v-d+.42,1.5,.06,.4,0x6f5a40);for(const e of [-.6,.6])y.box(u+1.35+e,.23,v-d+.42,.06,.44,.36,steel);
    y.box(u-.75,1.12,v-d+.04,1.1,2.14,.09,0x4b565c);y.box(u-.75,1.12,v-d+.1,.92,1.96,.04,0x5b676e);y.box(u-.42,1.05,v-d+.15,.08,.18,.05,0xb8bcbf);
    // Three sleeping places, small ones among them; tins, a crayon box.
    y.use('linen');for(const [a,b,s,c] of [[1.35,1.2,1,0x5b4a3a],[.55,1.45,.66,0x7a3b32],[-.15,1.5,.62,0x3a5670]]){y.box(u+a,FLOOR+.05,v+b-.2,.6*s,.08,1.6*s,c);y.ball(u+a,FLOOR+.12,v+b-.2-.62*s,.2*s,.08,.13*s,0xcfc7b4);}
    y.use('metal');for(let i=0;i<4;i++)y.cyl(u+1.8-.13*i,FLOOR+.06,v-1.2+(i%2)*.12,.045,.045,.11,[0xb8bcbf,0x9a4a3a,0xb8bcbf,0x4a6a52][i],8);
    y.use('plain');for(let i=0;i<5;i++)y.box(u-.35+.06*i,FLOOR+.07,v+.35+.03*i,.016,.016,.09,[0xf2c22e,0xc4322a,0x2f6fb0,0x3a8a4a,0xf2c22e][i],{yaw:i});}
   // Where they rested: a case with the sheet on it, a blanket, a lantern.
   {const [u,v]=L(-1552.4,415.1);y.use('leather');y.box(u,FLOOR+.1,v,.7,.19,.46,0x7a5a36);y.use('metal');y.box(u,FLOOR+.2,v+.2,.2,.02,.05,0xb8a878);
    y.use('linen');y.box(u-1.15,FLOOR+.05,v-.5,1.5,.06,1.1,0x5b3a36,{yaw:.2});y.ball(u-1.6,FLOOR+.12,v-.7,.24,.09,.17,0xcfc7b4);
    y.use('metal');y.cyl(u+.75,FLOOR,v-.2,.1,.11,.05,0x2c3134,9);y.cyl(u+.75,FLOOR+.05,v-.2,.075,.075,.17,0xffb35a,9,{lit:true,shade:1.8});y.cyl(u+.75,FLOOR+.22,v-.2,.1,.03,.07,0x2c3134,9);}
  },true);g.add(inner);
  // The stretch of wall in front of the cell, taken away while he is inside.
  const cut=bake(y=>{y.use('concrete');const [a]=L(X(EXIT-2.4),0),[b]=L(X(EXIT+2.4),0),[u]=L(X(EXIT),0);
   for(const [p,q] of [[b,u-.8],[u+.8,a]])y.box((p+q)/2,.2,-WALL-.05,q-p,.4,.26,0x34373a);},true);
  front=bake(y=>{const [u]=L(X(EXIT),0),[a]=L(X(EXIT-2.4),0),[b]=L(X(EXIT+2.4),0);
   y.use('metal');y.box((a+b)/2,4.42,-WALL+.3,a-b,.07,.42,steel);
   for(const s of [-1,1])y.box(u+s*.84,1.2,-WALL+.02,.12,2.4,.24,0x2f8a56);y.box(u,2.42,-WALL+.02,1.8,.12,.24,0x2f8a56);
   for(let i=0;i<8;i++)for(const s of [-1,1])y.box(u+s*(1.25+.0*i),.45+i*.26,-WALL+.075,.3,.1,.02,i%2?0x2f8a56:0xd8dcd2,{roll:.5*s});},true);
  front.add(shell(B=>{const [u]=L(X(EXIT),0),[a]=L(X(EXIT-2.4),0),[b]=L(X(EXIT+2.4),0);for(const [p,q] of [[b,u-.8],[u+.8,a]]){B('tile',(p+q)/2,1.42,-WALL,q-p,1.9,.12);B('concrete',(p+q)/2,.28,-WALL,q-p,.44,.18,{shade:.7});}B('concrete',(a+b)/2,3.5,-WALL-.02,a-b,2.2,.16);}));
  g.add(cut,front);S.front=front;
  // The leaf: hinge on its west side, open into the cell.
  leaf=new T.Group();leaf.add(bake(y=>{y.use('metal');y.box(.76,1.16,0,1.5,2.26,.09,0x4c6a5a);y.box(.76,1.16,.055,1.3,2.06,.03,0x587a68);y.box(.76,1.16,-.055,1.3,2.06,.03,0x587a68);y.box(1.36,1.1,-.1,.1,.34,.08,0xb8bcbf);y.box(.76,1.1,-.09,1.2,.07,.05,0xc4322a);for(const h of [.4,1.95])y.cyl(0,h-.1,0,.05,.05,.2,0x2a2e31,8);},true));
  {const [u]=L(X(EXIT)-.77,0);leaf.position.set(u,FLOOR,-WALL-.12);}g.add(leaf);S.leaf=leaf;
  // Signs: the running man and how far it still is.
  const sign=(d,text,w,h=.62,o={fg:'#d8ffe4',bg:'#0c6b36',size:.62},yy=3.2)=>{const m=textPlane(text,w,h,o),[u]=L(X(d),0);m.position.set(u,yy,-WALL+.12);g.add(m);if(o.glow===undefined&&mat&&Array.isArray(Glow.neon)){}return m;};
  for(const d of [40,120,200,280])sign(d,'NOTAUSGANG  ← '+(EXIT-d)+' m',3.4);
  for(const r of [200,150,100,50,25])sign(EXIT-r-4.9,'← '+r+' m',2.3,.78);
  {const m=textPlane('NOTAUSGANG',2.9,.62,{fg:'#ffffff',bg:'#0e8a45',size:.66,glow:1.5}),[u]=L(X(EXIT),0);m.position.set(u,2.95,-WALL+.14);front.add(m);}
  sign(11,'MOOSE RIDGE TUNNEL · 4,2 km',5.4,.6,{fg:'#c9cdd0',bg:'#2b4a3a',size:.5,glow:.6},3.55);sign(291,'POLIZEISPERRE · UMKEHREN',4.4,.6,{fg:'#1b1c1f',bg:'#c98a2c',size:.5,glow:.6},3.55);
  // Ben's arrows and, near the end, three figures hand in hand.
  const chalk=bake(y=>{const line=(d,h,a,l,c=0xf2c22e)=>{const [u]=L(X(d),0);y.box(u,h,-WALL+.075,l,.045,.012,c,{roll:a,lit:true,shade:.6});};
   for(const d of [18,58,109,150,192,234,286]){line(d,.82,0,.62);line(d+.2,.91,.62,.3);line(d+.2,.73,-.62,.3);}
   for(const [o,s] of [[0,1],[.55,.62],[1,.56]]){const d=272+o;line(d,.62+.36*s,Math.PI/2,.5*s);line(d,.62+.42*s,0,.44*s);for(const e of [-1,1])line(d+e*.09*s,.62,Math.PI/2+e*.4,.32*s);const [u]=L(X(d),0);y.cyl(u,.62+.66*s,-WALL+.075,.1*s,.1*s,.012,0xf2c22e,12,{pitch:Math.PI/2,lit:true,shade:.6});}
  },true);g.add(chalk);
  // Tubes of light, each its own mesh: they go out one after the other.
  const on=new T.MeshBasicMaterial({color:0xdff2ff}),dead=new T.MeshStandardMaterial({color:0x5a6166,roughness:.6}),box=new T.BoxGeometry(1),amber=new T.MeshBasicMaterial({color:0xff2414});
  if(mat)Glow.neon.push([on,1.5,1],[amber,1.6,2]);
  for(let d=-2;d<LONG;d+=12){
   const q=Math.round((d+2)/12),lit=d<EVENT+30&&(q%5===1||q%5===2&&d<100||q%7===3),[u]=L(X(d),0),m=new T.Mesh(box,lit?on:dead);
   m.scale.set(1.7,.09,.16);m.position.set(u,4.28,-WALL+.52);g.add(m);if(!lit)continue;
   tubes.push({d,m});const p=new T.Vector3(X(d),y0+4,Z-WALL+3);p.tint=0xbfe0ff;p.d=d;quiet.push(p);hall.glow.push({x:X(d),z:Z-WALL+1.6,r:12,s:1.15,k:1});
  }
  for(let d=EVENT-58;d<LONG;d+=20){
   const [u]=L(X(d),0),m=new T.Mesh(box,dead);m.scale.set(.34,.3,.26);m.position.set(u,3.75,-WALL+.2);g.add(m);beacons.push(m);
   const p=new T.Vector3(X(d),y0+4.6,Z-2.5);p.tint=0xff2a14;p.own=true;alarm.push(p);hall.glow.push({x:X(d),z:Z-WALL+1.5,r:17,s:1.7,k:2});
  }
  beacons.mats=[dead,amber];
  // Green over the door, warm in the cell, moonlight behind the smoke at the end.
  const green=new T.Vector3(X(EXIT),y0+2.6,Z-WALL+1.4),warm=new T.Vector3(ROOM.x+.6,y0+2.2,ROOM.z+.2),blaze=new T.Vector3(X(EXIT+20),y0+2.2,Z);green.tint=0x4dffa0;warm.tint=0xffc27a;blaze.tint=0xb4d2ff;for(const p of [green,warm,blaze])p.own=true;alarm.push(green,warm,blaze);quiet.push(green,warm);
  hall.glow.push({x:green.x,z:Z-WALL+1.2,r:12,s:1.9,c:[.1,1,.42]},{x:warm.x,z:warm.z,r:5,s:.85,c:[1,.68,.36]},{x:blaze.x,z:Z,r:17,s:1.5,c:[.55,.75,1]});
  {const p=new T.Vector3(-1551.6,y0+1,414.9);p.tint=0xffb060;p.own=true;quiet.push(p);hall.glow.push({x:p.x,z:p.z,r:6,s:1,c:[1,.6,.26]});}
  // Camp fires in barrels, marks in the dark.
  S.fires=[[66,3.4],[150,-3.6],[232,2.6]].map(([d,o])=>{const p=new T.Vector3(X(d),y0+1.5,Z+o);p.tint=0xff9a4a;p.own=true;quiet.push(p);hall.glow.push({x:p.x,z:p.z,r:8,s:1.3,c:[1,.5,.18]});county.solid(p.x,p.z,.33,.33);return {x:p.x,z:p.z,y:y0+FLOOR+.86,s:.55};});
  g.add(bake(y=>{y.use('metal');for(const f of S.fires){const [u,v]=L(f.x,f.z);y.cyl(u,FLOOR+.05,v,.3,.3,.84,0x4a2f25,12);for(const h of [.07,.35,.62,.87])y.cyl(u,h+FLOOR,v,.32,.32,.03,0x33231d,12);y.cyl(u,.9+FLOOR,v,.25,.25,.03,0xff7a2a,10,{lit:true,shade:1.5});}},true));
  if(typeof Room!=='undefined'&&Room.stains){
   const l=[],add=(k,d,y,z,size,wall)=>{const [u,v]=L(X(d),Z+z);l.push([k,u,y,v,size,wall?0:rnd(0,6),wall]);};
   for(let i=0;i<90;i++)add(['dirt','leaves','papers','glass','dirt'][i%5],rnd(2,EXIT+8),FLOOR+.066+.001*(i%5),rnd(-6,6),i%5===2?rnd(.7,1.2):rnd(1.4,3.4));
   for(let i=0;i<64;i++)add(['pool','drag','steps','drops'][i%4],i<40?rnd(60,304):rnd(304,EXIT),FLOOR+.074,rnd(-6,6),rnd(.8,2.6));
   for(let i=0;i<26;i++)add(i%3?'drops':'drag',rnd(30,EXIT-6),rnd(.9,1.9),-WALL+.075,rnd(.9,2),1);
   try{g.add(...[].concat(Room.stains(l)).filter(Boolean));}catch{}
   // Left behind on the run: bags, prams' cousins, everything that got heavy.
   const N=['trashbag','trashbag','trashbag','suitcase','carton','trolley','wheelchair','jerrycan','trashbag','woodcrate','boots','cart2','medbox','football','cooler','crutches','trashbag','toolbox','camera','radio','carton','jug'];
   for(let k=0;k<LONG/60;k++){const things=[];for(let i=0;i<34;i++){const d=k*60+rnd(0,60);if(d<8||d>EXIT+12)continue;const e=rnd()<.62?(rnd()<.6?-1:1)*rnd(5.4,6.7):rnd(-5,5),[u,v]=L(X(d),Z+e),n=N[floor(rnd()*N.length)];
     things.push([n,u,FLOOR+(abs(e)>6.1?.09:.0),v,rnd(0,6.28),rnd(.9,1.15),0,0,0x9a9286]);}
    for(const m of Room.set?.(things)||[])g.add(m);}
  }
  for(const [d,text,w,h,c,o] of [[27.3,'KEHRT UM',4.4,1.2,'#c22a1c',1.9],[87.3,'SIE HÖREN EUCH',5.6,1.1,'#15171a',1.6],[137.3,'WO SEID IHR?',4,1,'#efe9d6',1.7],[177.3,'GOTT VERGIB UNS',5.6,1.1,'#c22a1c',1.8],[227.3,'LICHT AUS = LAUF',6,1.15,'#f0d238',1.75],[267.3,'ZU SPÄT',3.6,1.25,'#b32418',1.7],[387.3,'NICHT STEHEN BLEIBEN',6.4,1,'#efe9d6',1.8],[457.3,'LAUF',3.4,1.6,'#c22a1c',1.75],[517.3,'TÜR ZU!',3.6,1.2,'#f0d238',1.7]]){const m=scrawl(text,w,h,c,d*7919),[u]=L(X(d+w/2),0);m.position.set(u,o,-WALL+.08);g.add(m);}
  // Around it solid, unlit rock.
  {const black=new T.MeshBasicMaterial({color:0}),slab=(z0,z1,h)=>{const m=new T.Mesh(box,black);m.scale.set(2*hall.hw+160,h,abs(z1-z0));m.position.set(0,h/2-.1,(z0+z1)/2);g.add(m);return m;};
   slab(WALL+.22,70,.52);const e=X(EXIT)-xc,b=-WALL-.12,c=ROOM.z-Z-ROOM.hd-.21,hw=hall.hw+80;
   for(const [x0,x1,z0,z1,h] of [[-hw,e-ROOM.hw-.22,-70,b,4.7],[e+ROOM.hw+.22+4.6,hw,-70,b,4.7],[e-ROOM.hw-.22,e+ROOM.hw+4.82,-70,c,3],[e+ROOM.hw+.22,e+ROOM.hw+4.82,c,b,.3]]){const m=new T.Mesh(box,black);m.scale.set(x1-x0,h,z1-z0);m.position.set((x0+x1)/2,h/2-.1,(z0+z1)/2);g.add(m);}
   const m=new T.Mesh(box,black);m.scale.set(80,8,150);m.position.set(hall.hw+29,3.9,0);g.add(m);}
  // The mountain: no moonlight gets in.
  shade(g,0,6.6,0,2*hall.hw+30,.3,46);shade(g,0,3,WALL+4,2*hall.hw+30,7,.3);shade(g,0,3,-20,2*hall.hw+30,7,.3);
  for(const m of g.children)if(m.material&&m.castShadow&&m.scale.x>400)m.frustumCulled=false;
 }
 // Cars of the jam, dusty, dark and open. Without the models plain hulks.
 function cars(){
  const y=hall.floor-.03;
  const add=(name,x,z,yaw,snow=0,tint)=>{const d=typeof Autos!=='undefined'&&Autos.D?.[name]||{hl:2.4,hw:.96,h:1.5};
   if(county.lot&&Autos.D?.[name])county.lot.add(name,x,z,yaw,{snow,tint,variant:floor(rnd()*5),pose:{y,pitch:0,roll:0,top:false}}).bare=true;
   county.hulk(x,z,yaw,d.hl,d.hw,d.h,y,name);};
  // Rows by hand, and as many more in the gaps as still leave a way through.
  const D0=n=>typeof Autos!=='undefined'&&Autos.D?.[n]||null,real=n=>D0(n)?n:SPECS[n]||'merc',size=n=>D0(real(n))?.hl||2.4,taken=[],GREY=[0x8a857c,0x5c666e,0xa39a88,0x4d5458,0x7a5344,0xa8a398,0x4f6673,0x86694c];
  // Four lanes, bumper to bumper like the jam on the interstate. Between the
  // lanes a man can squeeze through; past the police line there are more gaps.
  const LANES=[-5.15,-1.72,1.72,5.15],clearOf=(d,lane,r)=>!taken.some(q=>(q.lane===lane||q.wide&&abs(q.lane-lane)<2)&&abs(q.d-d)<q.r+r+.3);
  const park=(d,lane,name,turn,off=0)=>{const n=real(name),long=size(n),w=D0(n)?.hw||.96,r=long*abs(cos(turn))+w*abs(sin(turn));
   taken.push({d,lane,r,wide:long*abs(sin(turn))+w*abs(cos(turn))>1.75});
   add(n,X(d),Z+LANES[lane]+off,-Math.PI/2+turn,0,rnd()<.1?0x1a1613:rnd()<.55?GREY[floor(rnd()*GREY.length)]:undefined);};
  for(const [d,...list] of ROWS)for(const [lane,name,turn] of list){const l=lane<0?0:lane?3:d%2?1:2,big=size(real(name))>4.6;if(clearOf(d,l,size(real(name))))park(d,l,name,big?turn*.25:turn);}
  const KIND=['sedan','wagon','suv','pickup','classic','merc','scarlet','van','sedan','wagon','classic','ambulance'];
  for(let lane=0;lane<4;lane++)for(let d=8+rnd(0,4);d<EXIT-9;){
   const name=KIND[floor(rnd()*KIND.length)],r=size(real(name));
   if(lane<2&&d>EVENT-6&&d<EVENT+8||!clearOf(d,lane,r)||abs(d-106)<4.5&&lane===0||S.fires?.some(f=>abs(X(d)-f.x)<r+.8&&abs(Z+LANES[lane]-f.z)<1.8)){d+=.3;continue;}
   if(d<EVENT?rnd()<.94:rnd()<.62)park(d,lane,name,rnd()<.12?rnd(-.24,.24):rnd(-.05,.05),rnd(-.14,.14));
   d+=2*r+rnd(.35,1.1);
  }
  // Where the pile-up and the smoke shut the tube for good.
  for(const [d,o,name,turn] of [[17,-5,'suv',.5],[17.5,-1.4,'wagon',1.3],[17,2.2,'merc',.9],[17.5,5.4,'pickup',.4],[23,-3,'semi',1.45],[23.5,4,'van',1.1]])add(typeof Autos!=='undefined'&&Autos.D?.[name]?name:'merc',X(EXIT+d),Z+o,-Math.PI/2+turn,0,0x2a2420);
  county.solid(X(EXIT+18),Z,.5,WALL).tall=2;
 }

 // ---------- Start, checkpoints ----------
 function place(d){
  build();S.on=true;t=0;look=null;seal=0;shake=0;veil=0;Swarm.veil?.(false);S.phase='quiet';S.dark=false;S.start=d;
  if(typeof Swarm!=='undefined')Swarm.off?.();
  hall.power='tired';hall.alarm=0;hall.lamps=quiet.length?quiet:[new T.Vector3(X(0),S.y+3,Z)];
  for(const q of tubes)q.m.visible=true;for(const m of beacons)m.material=beacons.mats[0];
  door(0);if(front)front.visible=true;plug.x=1e6;
  county.reveal(player.x,player.z,false);
  hide(true);
 }
 function leave(){S.on=false;if(typeof Swarm!=='undefined')Swarm.off?.();sound.setEcho?.(0);for(const n of ['tunnel','pound','chase'])sound.loop?.(n,0);hide(false);}
 // Nothing of the outside world is to be seen from in here.
 function hide(on){v.under?.(on);}
 const door=k=>{S.shut=k;if(leaf)leaf.rotation.y=(1-k)*1.62;};

 // ---------- The way ----------
 function step(dt,d){
  t+=dt;const f=focus();
  if(typeof Fx!=='undefined'&&Fx.fire){for(const b of S.fires||[])if(abs(b.x-f.x)<34)Fx.fire(b.x,b.y,b.z,dt,b.s,.7);}
  if(S.phase==='quiet'&&d>=EVENT)begin();
  else if(S.phase==='roar')roar(dt);
  else if(S.phase==='run'){
   if(d>EXIT-6&&!S.told&&hypot(player.x-X(EXIT),player.z-(Z-WALL))<7){S.told=true;say('Tür zuziehen',2);}
  }else if(S.phase==='safe'){seal+=dt;if(seal<6)shake=max(shake,.4);}
 }
 // The lights go, section by section, from far behind towards him.
 function begin(){
  S.phase='roar';t=0;S.told=false;Story.cut='roar';clear(true);document.body?.classList?.add('in-cut');S.bang=0;S.from={x:player.x,z:player.z};
  player.vx=player.vz=0;player.pace=player.run=0;player.crouch=false;
  sound.play('breaker',.2,.55);
 }
 const BANGS=[.7,1.35,1.9,2.4,2.8];
 function roar(dt){
  player.inv=9;player.vx=player.vz=0;player.pace=player.run=0;player.crouch=false;player.low=0;
  if(t>.5)player.yaw+=wrap(Math.PI/2-player.yaw)*min(1,dt*3.2);player.heading=player.yaw;
  while(S.bang<BANGS.length&&t>BANGS[S.bang]){
   const last=++S.bang===BANGS.length,to=EVENT-64+S.bang*19;
   for(const q of tubes)if(last||q.d<to)q.m.visible=false;
   hall.lamps=last?alarm:[...quiet.filter(p=>p.own||p.d>=to),...alarm.slice(-3)];
   if(last){hall.power='off';S.dark=true;}
   sound.play('breaker',.25-.1*S.bang,.4+.13*S.bang);v.shake?.(.05+.03*S.bang);
  }
  if(t>1.7&&!S.horde){S.horde=true;
   for(const e of enemies){v.scene.remove(e.m);Materials.release?.(e.m);}enemies.length=0;
   Swarm.corridor?.({x0:X(LONG)-1,x1:A+14,z0:Z-WALL-6,z1:Z+WALL+1,count:v.low?450:1150,front:S.from.x+46,barrels:[]});
  }
  if(t>3.1&&!S.cry){S.cry=true;if(typeof Voices!=='undefined')Voices.chorus(7);pad.rumble?.(.6,900);v.shake?.(.35);}
  if(t>3.3){hall.alarm=min(1,hall.alarm+dt*2);for(const m of beacons)m.material=beacons.mats[1];}
  // The look back: out, hold, and home again.
  const k=smooth(2.2,3.5,t)*(1-smooth(5,6.1,t));look={x:mix(player.x,S.from.x+25,k),z:mix(player.z,Z+.5,k)};
  if(t>5.3)player.yaw+=wrap(-Math.PI/2-player.yaw)*min(1,dt*7);
  if(t>6.1)run();
 }
 function run(){
  look=null;S.phase='run';S.horde=S.cry=false;Story.cut=null;document.body?.classList?.remove('in-cut');Object.assign(player,{yaw:-Math.PI/2,heading:-Math.PI/2,inv:1.2,hp:100});
  target={x:X(EXIT),z:Z-WALL+1};Story.card('Lauf!');clear(true);
 }
 // E at the end of the opening: the horde is there at once.
 function hurry(){
  if(S.phase!=='roar')return;S.bang=BANGS.length;for(const q of tubes)q.m.visible=false;for(const m of beacons)m.material=beacons.mats[1];
  hall.lamps=alarm;hall.power='off';hall.alarm=1;S.dark=true;
  if(!S.horde){for(const e of enemies){v.scene.remove(e.m);Materials.release?.(e.m);}enemies.length=0;Swarm.corridor?.({x0:X(LONG)-1,x1:A+14,z0:Z-WALL-6,z1:Z+WALL+1,count:v.low?450:1150,front:S.from.x+30,barrels:[]});}
  run();
 }
 S.hurry=hurry;
 // Open to the crowd: no wall between it and the ear.
 S.loud=()=>S.on&&!['closing','safe'].includes(S.phase);
 const inCell=(x,z)=>abs(x-ROOM.x)<ROOM.hw&&z<Z-WALL-.45;
 S.inCell=()=>inCell(player.x,player.z);
 function near(){
  if(!S.on||Story.cut)return null;
  if(S.phase==='run'&&inCell(player.x,player.z)&&S.shut===0)return 'door';
  if(S.phase==='safe'&&seal>2.5&&hypot(player.x-(ROOM.x-.75),player.z-(ROOM.z-ROOM.hd))<1.5)return 'way';
  return null;
 }
 S.spot=()=>near()==='door'?{x:X(EXIT),z:Z-WALL-.1,y:hall.floor+1.3}:{x:ROOM.x-.75,z:ROOM.z-ROOM.hd,y:hall.floor+1.4};
 function use(){
  const n=near();if(!n)return false;
  if(n==='way'){Story.finish();return true;}
  // Whoever stands in the frame is crushed by the leaf.
  S.phase='closing';S.shut=.001;plug.x=X(EXIT);sound.play('slam',0,1.1);pad.rumble?.(1,350);v.shake?.(.5);action=played;
  Swarm.seal?.({x:X(EXIT),z:Z-WALL-.2,hw:.9,hd:.7,cell:{x:ROOM.x,z:ROOM.z,hw:ROOM.hw+.3,hd:ROOM.hd+.2},goal:{x:X(EXIT),z:Z-WALL+.9}});
  if(player.z>Z-WALL-1)player.z=Z-WALL-1;
  target=null;Story.sealed();return true;
 }

 // ---------- Picture and sound ----------
 function frame(dt){
  if(!S.on)return;
  if(S.phase==='closing'){door(min(1,S.shut+dt*4.6));if(S.shut>=1){S.phase='safe';seal=0;shake=1;}}
  // The cell alone in the dark once the door is shut: tunnel and crowd fade away.
  veil=clamp(veil+(S.phase==='closing'||S.phase==='safe'?dt/1.1:-dt*4));Swarm.veil?.(veil>=1);
  S.air.tube=[hall.floor,X(EXIT+4),smooth(0,1,veil),1];
  if(front){front.visible=!(player.z<Z-WALL+.35&&abs(player.x-X(EXIT))<2.4);}
  // Fists on the steel: the leaf jumps in its frame, less and less.
  shake=max(0,shake-dt*2.2);if(S.phase==='safe'&&leaf){if(random()<dt*(seal<8?5:1.6)){shake=1;if(random()<.5)v.shake?.(.09);pad.rumble?.(.2,60);if(typeof Fx!=='undefined'&&Fx.emit)for(let i=0;i<3;i++)Fx.emit('mist',X(EXIT)+range(-.7,.7),hall.floor+range(1.9,2.4),Z-WALL-.3,0,-.5,-.35,.12,4,.5);}leaf.rotation.y=sin(clock*61)*.03*shake;leaf.position.z=-WALL-.12-.045*shake*abs(sin(clock*47));}
  const f=S.phase==='run'||S.phase==='roar'&&S.horde?Swarm.lead?.()??40:99;
  // The user's own recordings: how much of the crowd is heard (voices.js).
  S.cryof=S.phase==='run'||S.phase==='roar'?clamp(1.2-f/46):S.phase==='closing'||S.phase==='safe'?.55*clamp(1.1-seal/40,.25,1):0;
  sound.loop?.('winter',0,{out:true});sound.setEcho?.(S.inCell()?.25:.6);
  sound.loop?.('tunnel',S.phase==='quiet'?.75:S.phase==='safe'?.35:.2,{glide:.6});
  sound.loop?.('pound',S.phase==='safe'?1*clamp(1.15-seal/26,.22,1):0,{glide:.15});
  sound.loop?.('chase',S.phase==='run'?.62:S.phase==='closing'?.3:0,{glide:S.phase==='run'?.3:.8});
 }
 function eye(){return S.on?look:null;}
 return S;
})();
