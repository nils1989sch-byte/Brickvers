/* Street, yard and farm props for Pinebrook: abandoned cars, utility poles,
   hydrants, snowmen, hay bales and the rest of a snowed-in county.
   Every prop is baked in world space into merged, vertex-coloured chunks,
   so a 24 m cell costs one draw (plus one for self-lit bulbs) regardless
   of how many objects it holds. Placement lives in county.js. */
var Props=(() => {
 'use strict';
 const T=THREE, PI=Math.PI, TAU=2*PI;
 const solidMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.88,metalness:0});
 const litMat=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false});
 // Packed, wind-polished snow: a little smoother so lamps leave a soft sheen.
 const snowMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.5,metalness:0});
 // Fresh snow settles on cars, bins and fences; a rust and grime detail map.
 if(typeof Materials!=='undefined'){Materials.snowify(solidMat,{detail:'props'});Materials.snowify(snowMat,{modelled:'all'});}
 const snow=0xf2f8ff, rubber=0x1b1c1f, steel=0x3b4249, wood=0x6a4a36, glassDark=0x142030;
 const C=new T.Color(), V=new T.Vector3(), N=new T.Vector3();
 const M=new T.Matrix4(), P=new T.Matrix4(), NM=new T.Matrix3(), Q=new T.Quaternion(), E=new T.Euler(), S=new T.Vector3();
 const templates=new Map();
 function template(key,make){
  if(!templates.has(key)){
   let g=make();if(g.index){g.computeVertexNormals();g=g.toNonIndexed();}
   templates.set(key,{p:g.attributes.position.array,n:g.attributes.normal.array});
  }
  return templates.get(key);
 }
 const boxT=()=>template('box',()=>new T.BoxGeometry(1,1,1));
 const cylT=(n,top)=>template('cyl'+n+'_'+top.toFixed(3),()=>new T.CylinderGeometry(top,1,1,n,1));
 const ballT=()=>template('ball',()=>new T.IcosahedronGeometry(1,1));
 const domeT=()=>template('dome',()=>new T.SphereGeometry(1,9,4,0,TAU,0,PI/2));
 // Wind-sculpted snow lumps: a dome with a wavy rim and uneven crest.
 const lumpT=(k,coarse)=>template('lump'+k+(coarse?'c':''),()=>{
  const g=coarse?new T.SphereGeometry(1,8,3,0,TAU,0,PI/2):new T.SphereGeometry(1,12,5,0,TAU,0,PI/2),p=g.attributes.position;
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=Math.atan2(z,x);
   const w=1+.13*Math.sin(3*a+k*2.1)+.07*Math.sin(5*a-k)+.05*Math.cos(2*a+k*4);
   p.setXYZ(i,x*w,y*(1+.18*Math.sin(2*a+k)*(1-y)+.08*Math.cos(4*x+k)),z*w);
  }
  return g;
 });
 // Small deterministic hash for colour jitter, independent of world seeds.
 const hash=(a,b)=>{const s=Math.sin(a*127.1+b*311.7)*43758.5453;return s-Math.floor(s)};

 // What a colour stands for outdoors (layers of ground.webp in materials.js).
 const earth=new Map([[0x142030,13],[0x1a2836,13],[0x1b1c1f,0],[0x222222,0],[0x1b1b1d,0],[0x55585b,1],[0x54575a,2],[0x6b6a66,2],[0x5b5d60,2]]);
 function earthOf(hex){
  if(!earth.has(hex)){
   const r=hex>>16&255,g=hex>>8&255,b=hex&255,hi=Math.max(r,g,b),lo=Math.min(r,g,b),l=(hi+lo)/510,s=hi-lo<1?0:(hi-lo)/(255*(1-Math.abs(2*l-1)));
   const hue=hi===lo?0:hi===r?60*((g-b)/(hi-lo)):hi===g?60*(2+(b-r)/(hi-lo)):60*(4+(r-g)/(hi-lo));
   earth.set(hex,s<.1&&l>.41&&l<.74?8:hi===r&&hue>=18&&hue<=40&&s>.12&&s<.52&&l>.17&&l<.62?9:s<.2&&l<.42?12:11);
  }
  return earth.get(hex);
 }
 // Growable float buffers for positions, normals and colours.
 class Buf{
  constructor(){this.p=new Float32Array(768);this.n=new Float32Array(768);this.c=new Float32Array(768);this.n3=0;}
  reserve(k){
   if(this.f&&(this.n3+k)/3*4>this.f.length){const a=new Uint8Array(Math.max(this.f.length*2,(this.n3+k)/3*4));a.set(this.f);this.f=a;}
   if(this.e&&(this.n3+k)/3*4>this.e.length){const a=new Int8Array(Math.max(this.e.length*2,(this.n3+k)/3*4));a.set(this.e);this.e=a;}
   if(this.n3+k<=this.p.length)return;
   const size=Math.max(this.p.length*2,this.n3+k);
   for(const key of ['p','n','c']){const a=new Float32Array(size);a.set(this[key].subarray(0,this.n3));this[key]=a;}
  }
 }
 class Yard{
  constructor(cell=24){this.cell=cell;this.chunks=new Map();this.root=new T.Matrix4();this.tris=0;this.fine=false;this.fin=0;this.grain=-1;this.dim=null;this.layer=null;}
  // Indoors (`fine`): surfaces of room.js and softened edges. use('wood',0): grain along x.
  use(name='plain',grain=-1){this.fin=typeof Room!=='undefined'?Room.KIND[name]:0;this.grain=grain;return this;}
  // Place the local frame of the next object: +Z forward, yaw like Object3D.rotation.y.
  at(x,y,z,yaw=0){
   this.root.makeRotationY(yaw).setPosition(x,y,z);
   const i=Math.floor(x/this.cell),j=Math.floor(z/this.cell),key=i*4096+j;
   if(!this.chunks.has(key))this.chunks.set(key,{cx:(i+.5)*this.cell,cz:(j+.5)*this.cell,solid:new Buf(),snow:new Buf(),lit:new Buf()});
   this.chunk=this.chunks.get(key);
   return this;
  }
  emit(t,col,lit=false,shade=1){
   const b=lit?this.chunk.lit:col===snow?this.chunk.snow:this.chunk.solid,{cx,cz}=this.chunk;
   NM.getNormalMatrix(M);
   C.setHex(col).multiplyScalar(shade);
   const p=t.p,n=t.n;
   if(this.fine&&!b.f)b.f=new Uint8Array(1024);
   if(!this.fine&&b===this.chunk.solid&&!b.e)b.e=new Int8Array(1024);
   b.reserve(p.length);
   if(b.e){
    const k=this.layer??earthOf(col);let q=[0,0,0];
    if(k===9){const m=M.elements,l=[0,4,8].map(o=>Math.hypot(m[o],m[o+1],m[o+2])),o=l[0]>l[1]&&l[0]>l[2]?0:l[1]>l[2]?1:2;q=[0,1,2].map(e=>Math.round(m[o*4+e]/(l[o]||1)*127));}
    for(let i=b.n3/3*4,e=(b.n3+p.length)/3*4;i<e;i+=4){b.e[i]=k;b.e[i+1]=q[0];b.e[i+2]=q[1];b.e[i+3]=q[2];}
   }
   if(this.fine&&!lit){
    const [w,h,d]=this.dim||[1,1,1],g=this.grain>=0?this.grain:w>h&&w>d?0:h>d?1:2,k=this.tris*37%251,l=this.tris*91%241;
    for(let i=b.n3/3*4,e=(b.n3+p.length)/3*4;i<e;i+=4){b.f[i]=this.fin;b.f[i+1]=g;b.f[i+2]=k;b.f[i+3]=l;}
   }
   const e=M.elements,q=NM.elements,P=b.p,Nn=b.n,Cc=b.c;
   for(let i=0;i<p.length;i+=3){
    const x=p[i],y=p[i+1],z=p[i+2],o=b.n3;
    P[o]=e[0]*x+e[4]*y+e[8]*z+e[12]-cx;P[o+1]=e[1]*x+e[5]*y+e[9]*z+e[13];P[o+2]=e[2]*x+e[6]*y+e[10]*z+e[14]-cz;
    const a=n[i],bb=n[i+1],c=n[i+2];
    let nx=q[0]*a+q[3]*bb+q[6]*c,ny=q[1]*a+q[4]*bb+q[7]*c,nz=q[2]*a+q[5]*bb+q[8]*c;
    const l=1/(Math.hypot(nx,ny,nz)||1);nx*=l;ny*=l;nz*=l;
    Nn[o]=nx;Nn[o+1]=ny;Nn[o+2]=nz;
    // Undersides read darker, like the baked shading on the houses.
    const k=lit?1:ny<-.5?.7:1;
    Cc[o]=C.r*k;Cc[o+1]=C.g*k;Cc[o+2]=C.b*k;
    b.n3+=3;
   }
   this.tris+=p.length/9;
  }
  piece(t,x,y,z,sx,sy,sz,col,{yaw=0,pitch=0,roll=0,lit=false,shade=1}={}){
   E.set(pitch,yaw,roll,'YXZ');Q.setFromEuler(E);
   P.compose(V.set(x,y,z),Q,S.set(sx,sy,sz));
   M.multiplyMatrices(this.root,P);
   this.emit(t,col,lit,shade);
   return this;
  }
  box(x,y,z,w,h,d,col,o){
   // Crates and the like: county.js crates() makes them solid once everything stands.
   if(this.boxes&&!o?.lit&&!o?.pitch&&!o?.roll&&w>.4&&d>.4&&w<3&&d<3&&h>.3&&y-h/2<.35&&y+h/2>.45){
    const e=this.root.elements;this.boxes.push([e[0]*x+e[8]*z+e[12],e[2]*x+e[10]*z+e[14],Math.atan2(e[8],e[10])+(o?.yaw||0),w/2,d/2,y+h/2]);}
   this.dim=[w,h,d];
   if(this.fine&&typeof Room!=='undefined'&&!o?.lit&&!o?.plain&&Math.min(w,h,d)>.045&&Math.max(w,h,d)>.3&&Math.max(w,h,d)<8)return this.geo(Room.chamfer(w,h,d,Math.min(w,h,d)>.3?.025:.014),x,y,z,1,1,1,col,o);
   return this.piece(boxT(),x,y,z,w,h,d,col,o);
  }
  // Any geometry, scaled (cushions, lathe work of room.js).
  geo(g,x,y,z,sx,sy,sz,col,o){
   let t=g.userData.flat;if(!t){const q=g.index?g.toNonIndexed():g;t=g.userData.flat={p:q.attributes.position.array,n:q.attributes.normal.array};}
   return this.piece(t,x,y,z,sx,sy,sz,col,o);
  }
  // Upright cylinder or cone with its base at y.
  cyl(x,y,z,r0,r1,h,col,n=8,o){return this.piece(cylT(n,r1/r0),x,y+h/2,z,r0,h,r0,col,o)}
  ball(x,y,z,rx,ry,rz,col,o){return this.piece(ballT(),x,y,z,rx,ry,rz,col,o)}
  dome(x,y,z,rx,ry,rz,col,o){return this.piece(domeT(),x,y,z,rx,ry,rz,col,o)}
  lump(x,y,z,rx,ry,rz,k=0,o){return this.piece(lumpT(k%3,o?.coarse),x,y,z,rx,ry,rz,snow,o)}
  // Cylinder between two local points.
  tube(a,b,r0,r1,col,n=6,lit=false){
   const d=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]),len=d.length();
   Q.setFromUnitVectors(new T.Vector3(0,1,0),d.divideScalar(len));
   P.compose(V.set((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2),Q,S.set(r0,len,r0));
   M.multiplyMatrices(this.root,P);
   this.emit(cylT(n,r1/r0),col,lit);
   return this;
  }
  // Build one or two meshes per chunk; vertices are relative to the chunk centre
  // so county streaming can treat each chunk like any other placed mesh.
  meshes(){
   const out=[];
   for(const ch of this.chunks.values())for(const [b,mat] of [[ch.solid,solidMat],[ch.snow,snowMat],[ch.lit,litMat]]){
    if(!b.n3)continue;
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(b.p.slice(0,b.n3),3));
    g.setAttribute('normal',new T.BufferAttribute(b.n.slice(0,b.n3),3));
    g.setAttribute('color',new T.BufferAttribute(b.c.slice(0,b.n3),3));
    if(this.fine&&mat!==litMat)g.setAttribute('surf',new T.BufferAttribute((b.f||new Uint8Array(b.n3/3*4)).slice(0,b.n3/3*4),4));
    if(b.e&&mat===solidMat)g.setAttribute('earth',new T.BufferAttribute(b.e.slice(0,b.n3/3*4),4));
    g.computeBoundingSphere();
    const m=new T.Mesh(g,mat);m.position.set(ch.cx,0,ch.cz);
    m.castShadow=mat!==litMat;m.receiveShadow=true;m.userData.props=true;
    out.push(m);
   }
   this.chunks.clear();
   return out;
  }
 }

 // ---- Vehicles ---------------------------------------------------------
 const carColors=[0xe2e0da,0x6b2427,0x1e2023,0xc2b597,0xe2e0da,0x5e1c1f,0x1e2023,0xc2b597,0x2b3b4e,0x8a9194,0x3a4a3b];
 // kind 0 sedan, 1 SUV, 2 pickup, 3 police cruiser, 4 station wagon.
 // `snowy` 0..1 scales how buried the car is; `open` swings the driver door.
 function car(y,kind,color,snowy=1,open=false){
  const police=kind===3,tall=kind===1||kind===2;
  const body=police?0xe6e6e2:color,len=kind===2?5.2:kind===1?4.7:4.5,wid=kind===1||kind===2?1.92:1.8;
  const sill=tall?.42:.3,bh=tall?.72:.6,top=sill+bh;
  y.box(0,sill+bh/2,0,wid,bh,len,body);
  if(police)for(const s of [-1,1])y.box(s*(wid/2+.005),sill+bh*.55,.1,.01,bh*.6,len*.55,0x16181c);
  // Bumpers, grille, lamps.
  for(const s of [-1,1]){
   y.box(0,sill+.12,s*(len/2+.06),wid*.98,.2,.14,0x2a2c30);
   for(const k of [-1,1])y.box(k*(wid/2-.24),sill+bh*.62,s*(len/2+.004),.32,.13,.02,s>0?0xd8d6c8:0x6e1717);
  }
  y.box(0,sill+bh*.6,len/2+.006,wid*.4,.16,.02,0x15171a);
  // Cabin: tinted glass box with pillars and a roof panel.
  const cabLen=kind===2?1.9:kind===1||kind===4?len*.62:len*.46,cabZ=kind===2?.55:kind===1||kind===4?-.35:-.2;
  const cabH=tall?.68:.5;
  y.box(0,top+cabH/2,cabZ,wid*.9,cabH,cabLen,glassDark);
  for(const s of [-1,1])for(const e of [-1,1])y.box(s*wid*.43,top+cabH/2,cabZ+e*cabLen*.47,.07,cabH,.1,body);
  y.box(0,top+cabH+.03,cabZ,wid*.9,.06,cabLen*.96,body);
  if(kind===2){
   // Open bed with a drift inside.
   y.box(0,top+.02,-1.45,wid*.94,.04,2.2,0x2b2a28);
   for(const s of [-1,1])y.box(s*wid*.46,top+.22,-1.45,.08,.42,2.2,body);
   y.box(0,top+.22,-2.53,wid*.94,.42,.08,body);
   y.dome(0,top,-1.45,wid*.42,.32*snowy+.05,1.05,snow);
  }
  if(police){
   y.box(0,top+cabH+.1,cabZ,wid*.7,.1,.28,0x22252a);
   for(const s of [-1,1])y.box(s*wid*.18,top+cabH+.12,cabZ,wid*.3,.1,.24,s<0?0xb3161a:0x1d4bc2,{lit:true,shade:.55});
  }
  // Wheels, half sunk in the snow.
  const wx=wid/2-.08,wz=len/2-.85,wr=tall?.42:.36;
  for(const s of [-1,1])for(const e of [-1,1]){
   y.tube([s*wx-.12*s,wr,e*wz],[s*wx+.13*s,wr,e*wz],wr,wr,rubber,9);
   y.tube([s*wx+.12*s,wr,e*wz],[s*wx+.135*s,wr,e*wz],wr*.55,wr*.55,0x7b7f84,7);
  }
  if(open){
   y.box(-wid/2-.42,sill+bh/2+.1,cabZ+cabLen*.35,.08,bh+.25,1.05,body,{yaw:-.95});
  }
  // Snow load: thick rounded cushions on roof, hood and trunk; drifts along
  // the sills. Past snowy 1.2 the car is mostly buried in one big drift.
  if(snowy>0){
   const k=Math.round(snowy*7);
   y.lump(0,top+cabH-.02,cabZ,wid*.53,.3*snowy+.1,cabLen*.56,k);
   y.lump(0,top-.06,len/2-.75*(kind===2?1.2:1),wid*.52,.22*snowy+.07,.85,k+1);
   if(kind!==2)y.lump(0,top-.06,-len/2+.55,wid*.51,.2*snowy+.06,.62,k+2);
   for(const s of [-1,1])y.lump(s*wid*.5,-.05,rnd2(k,s)*.4,.62,.5*snowy+.1,len*.5,k+s);
   y.lump(0,-.05,len/2+.3,wid*.6,.35*snowy,.7,k+1);
   if(snowy>1.2)y.lump(0,-.1,0,wid*.78,top+.15+.25*(snowy-1.2),len*.62,k);
  }
 }
 const rnd2=(a,b)=>hash(a*3.1,b*7.7)-.5;
 function tractor(y){
  const green=0x2f5a2c,yellow=0xd3a92a;
  y.box(0,1.05,.55,1.0,.8,2.1,green);
  y.box(0,1.5,.85,.9,.12,1.6,snow);
  y.box(0,1.15,-.75,1.3,.95,.9,green);
  y.box(0,1.75,-.85,.55,.06,.5,steel);
  y.cyl(.3,1.45,.95,.07,.06,1.05,0x222222,6);
  y.box(0,.95,1.62,.8,.55,.08,0x1a1a1a);
  for(const s of [-1,1]){
   y.tube([s*.72,.78,-.8],[s*1.12,.78,-.8],.78,.78,rubber,12);
   y.tube([s*1.1,.78,-.8],[s*1.13,.78,-.8],.45,.45,yellow,10);
   y.tube([s*.55,.42,1.2],[s*.82,.42,1.2],.42,.42,rubber,10);
   y.tube([s*.8,.42,1.2],[s*.83,.42,1.2],.24,.24,yellow,8);
   y.dome(s*.95,1.52,-.8,.35,.1,.7,snow);
  }
  y.box(0,1.7,-1.05,.5,.08,.5,0x222222);
  y.dome(0,1.63,-.75,.6,.18,.45,snow);
  y.dome(0,0,0,1.3,.35,1.9,snow);
 }

 // ---- Street furniture ------------------------------------------------
 function hydrant(y){
  const red=0xb3261e;
  y.cyl(0,0,0,.16,.14,.62,red,8);
  y.cyl(0,.6,0,.18,.06,.16,red,8);
  y.box(0,.42,0,.42,.1,.1,red);
  y.box(0,.42,.12,.11,.11,.1,0xd7c26a);
  y.dome(0,.7,0,.12,.07,.12,snow);
  y.dome(0,0,0,.42,.16,.42,snow);
 }
 function trashCans(y,n=2){
  for(let i=0;i<n;i++)trashCan(y,i%2?0x2f4d3a:0x3a3f45,i*.72-(n-1)*.36);
 }
 // One wheelie bin; county.js places each bin of a row on its own so a
 // vehicle can knock them over one by one.
 function trashCan(y,col=0x3a3f45,x=0){
  y.box(x,.5,0,.6,1,.68,col);
  y.box(x,1.02,.02,.64,.06,.74,col);
  y.dome(x,1.04,.02,.31,.13,.36,snow);
  y.tube([x-.3,.1,-.36],[x+.3,.1,-.36],.1,.1,rubber,6);
 }
 function mailboxPost(y,col=0x2a2f36){
  y.box(0,.6,0,.11,1.2,.11,wood);
  y.box(0,1.28,.05,.3,.26,.55,col);
  y.dome(0,1.41,.05,.17,.1,.29,snow);
 }
 function pole(y,h=8.6){
  // Weathered pine: dark and damp at the foot, two iron bands, pegs to climb,
  // struts under the cross-arm, the number plate and the earth wire.
  y.cyl(0,0,0,.18,.17,.9,0x574536,11);y.cyl(0,.9,0,.17,.12,h-.9,0x7c6650,11);
  y.box(0,h-.6,.02,2.3,.13,.15,0x7a644e);
  for(const s of [-1,1])y.tube([s*.72,h-.63,.1],[s*.09,h-1.2,.12],.022,.022,0x5a6066,5);
  for(const e of [h-1.25,h-2.45])y.cyl(0,e,0,.147,.147,.055,0x4d5358,11);
  for(let i=0;i<7;i++){const s=i%2?1:-1,e=2.6+i*.42;y.tube([s*.1,e,0],[s*.29,e+.02,0],.014,.014,0x4d5358,5);}
  y.box(0,1.75,.165,.13,.2,.012,0xb9bdb4);y.box(.075,2.2,.14,.02,4.4,.02,0x3a3d3f);
  for(const x of [-1,0,1])y.cyl(x,h-.53,0,.05,.04,.18,0x6d8291,6);
  y.box(0,h-.47,0,2.3,.06,.18,snow);
  y.cyl(.3,h-2.1,-.02,.24,.24,.6,0x65707a,8);
  y.dome(.3,h-1.5,-.02,.24,.07,.24,snow);
  y.dome(0,0,0,.42,.2,.42,snow);
 }
 // Sagging wires between two pole tops in world space.
 function wires(y,a,b){
  // wild.js draws them as lines that sway in the wind.
  if(typeof Wild!=='undefined'){const e=y.root.elements;(y.spans??=[]).push({a:[a[0]+e[12],a[1]+e[13],a[2]+e[14],a[3],a[4]],b:[b[0]+e[12],b[1]+e[13],b[2]+e[14],b[3],b[4]]});return;}
  for(const off of [-1,0,1]){
   const pts=[];
   for(let i=0;i<=6;i++){
    const t=i/6,sag=.9*4*t*(1-t);
    pts.push([a[0]+(b[0]-a[0])*t+a[3]*off,a[1]+(b[1]-a[1])*t+.05-sag,a[2]+(b[2]-a[2])*t+a[4]*off]);
   }
   for(let i=0;i<6;i++)y.tube(pts[i],pts[i+1],.018,.018,0x15181b,3);
  }
 }
 function stopSign(y){
  y.box(0,1.1,0,.07,2.2,.07,0x8d9499);
  y.cyl(0,2.4,.05,.42,.42,.04,0xf2f2f2,8,{pitch:PI/2,yaw:0});
  y.cyl(0,2.4,.075,.37,.37,.03,0xb0181b,8,{pitch:PI/2});
  y.box(0,2.43,.1,.42,.06,.01,0xf2f2f2);
  y.dome(0,2.82,.05,.2,.05,.05,snow);
 }
 function sawhorse(y,lamp=true){
  for(const h of [.75,1.05])for(let i=0;i<5;i++)
   y.box(-.8+i*.4,h,0,.4,.17,.05,i%2?0xf2f2ee:0xe0601a,{roll:0});
  for(const s of [-1,1])for(const e of [-1,1])y.box(s*.85,.5,e*.15,.07,1.05,.07,0xd7d7d2,{pitch:e*.25});
  y.box(0,1.16,0,1.9,.06,.12,snow);
  if(lamp){y.cyl(-.8,1.15,0,.06,.06,.08,0x333333,6);y.ball(-.8,1.3,0,.08,.08,.08,0xffa020,{lit:true,shade:1.8});}
 }
 function cone(y){
  y.box(0,.02,0,.42,.04,.42,0x1d1d1d);
  y.cyl(0,.04,0,.17,.03,.7,0xe2571c,8);
  y.cyl(0,.32,0,.13,.1,.13,0xf3f3f3,8);
  y.dome(0,.73,0,.04,.04,.04,snow);
 }
 function snowman(y,hat=true){
  y.ball(0,.42,0,.45,.42,.45,snow);
  y.ball(0,1.02,0,.33,.3,.33,snow);
  y.ball(0,1.47,0,.23,.22,.23,snow);
  y.box(0,1.47,.25,.05,.05,.2,0xe56d1d,{pitch:-.05});
  for(const s of [-1,1])y.box(s*.08,1.53,.2,.04,.04,.03,0x111111);
  for(let i=0;i<3;i++)y.box(0,.9+i*.13,.32-.01*i,.05,.05,.04,0x111111);
  y.cyl(0,1.24,0,.27,.27,.09,0xa6252a,8);
  y.box(.12,1.1,.24,.09,.3,.04,0xa6252a,{roll:.2});
  for(const s of [-1,1])y.tube([s*.3,1.08,0],[s*.75,1.38,.05],.022,.012,0x4a3426,4);
  if(hat){y.cyl(0,1.65,0,.22,.22,.03,0x1a1a1c,8);y.cyl(0,1.67,0,.14,.14,.25,0x1a1a1c,8);}
  y.dome(0,0,0,.65,.12,.65,snow);
 }
 function propane(y){
  y.tube([-.75,.55,0],[.75,.55,0],.42,.42,0xdedcd2,10);
  for(const s of [-1,1])y.ball(s*.75,.55,0,.2,.42,.42,0xdedcd2);
  for(const s of [-1,1])y.box(s*.5,.12,0,.12,.25,.6,0x6d6d6a);
  y.cyl(0,.97,0,.12,.12,.12,0x4b5258,8);
  y.dome(0,.9,0,.85,.12,.3,snow);
 }
 function woodpile(y,len=2.4){
  for(let r=0;r<4;r++)for(let i=0;i<Math.round(len/.27)-r;i++){
   const x=-len/2+.14+i*.27+r*.135;
   y.tube([x,.15+r*.25,-.35],[x+.01,.15+r*.25,.35],.13,.13,(i+r)%3?0x7b5a3f:0x8e6a4a,6);
  }
  for(const s of [-1,1])y.box(s*(len/2+.05),.55,0,.08,1.1,.08,wood);
  y.box(0,1.12,0,len+.3,.08,.95,0x3a4b5c,{roll:.05});
  y.dome(0,1.16,0,len*.55,.16,.5,snow);
 }
 function shed(y,col){
  const w=3,d=2.4,h=2.1;
  y.box(0,.1,0,w+.1,.2,d+.1,0x6b6560);
  y.box(0,h/2+.1,0,w,h,d,col);
  y.box(0,1.05,d/2+.03,1.1,1.9,.05,0xe4dccb);
  y.box(0,1.05,d/2+.06,.95,1.75,.03,col,{shade:.85});
  for(const s of [-1,1]){
   y.box(0,h+.55,s*d*.27,w+.4,.12,d*.62,0x3c3a3a,{pitch:s*.58});
   y.box(0,h+.62,s*d*.27,w+.42,.1,d*.6,snow,{pitch:s*.58});
  }
  for(const s of [-1,1])y.box(s*w/2,h+.32,0,.02,.62,d*.92,col,{shade:.92});
  y.box(0,h+.9,0,w+.4,.12,.25,snow);
  y.dome(0,0,d/2+.3,1.2,.22,.5,snow);
 }
 function swingSet(y){
  for(const s of [-1,1]){
   for(const e of [-1,1])y.tube([s*1.55,0,e*.9],[s*1.45,2.2,0],.05,.05,0x8a3a2e,6);
  }
  y.tube([-1.6,2.2,0],[1.6,2.2,0],.06,.06,0x6a6f75,6);
  y.box(0,2.28,0,3.1,.06,.12,snow);
  for(const x of [-.6,.6]){
   for(const s of [-1,1])y.tube([x+s*.2,2.2,0],[x+s*.2,.55,.05],.01,.01,0x2a2a2a,3);
   y.box(x,.53,.05,.5,.04,.18,0x1f2a35);
   y.box(x,.57,.05,.48,.04,.17,snow);
  }
 }
 function picnic(y){
  y.box(0,.75,0,1.9,.06,.8,0x6f5640);
  y.box(0,.79,0,1.85,.07,.78,snow);
  for(const s of [-1,1]){
   y.box(0,.45,s*.62,1.9,.05,.26,0x6f5640);
   y.box(0,.49,s*.62,1.85,.05,.25,snow);
   for(const e of [-1,1])y.box(s*.7,.38,e*.4,.07,.82,.07,0x5c4635,{pitch:e*.55});
  }
 }
 function bale(y,lying=true){
  const hay=0xb59a5e;
  if(lying){
   y.tube([0,.72,-.6],[0,.72,.6],.72,.72,hay,12);
   for(const s of [-1,1])y.cyl(0,.72,s*.6,.6,.6,.01,0x9b8250,10,{pitch:PI/2});
   y.dome(0,1.18,0,.55,.3,.62,snow);
  }else{
   y.cyl(0,0,0,.72,.72,1.2,hay,12);
   y.dome(0,1.2,0,.7,.26,.7,snow);
  }
  y.dome(0,0,0,1,.18,1,snow);
 }
 function trough(y){
  y.box(0,.35,0,2.4,.6,.7,0x8a8f92);
  y.box(0,.62,0,2.3,.06,.6,0xbcd2e2,{shade:.9});
  y.dome(0,.64,0,1.1,.12,.3,snow);
 }
 function log(y,len,r){
  y.tube([0,r*.85,-len/2],[0,r*.85,len/2],r,r*.78,0x4c3a2e,7);
  y.cyl(0,r*.85,-len/2,r*.95,r*.95,.03,0xa1805c,7,{pitch:PI/2});
  y.dome(0,r*1.55,0,r*.75,r*.45,len*.48,snow);
  for(let i=0;i<4;i++){
   const z=-len*.35+i*len*.22,s=i%2?1:-1;
   y.tube([0,r*1.2,z],[s*.8,r*1.2+.6,z+.4],r*.22,.01,0x47362a,4);
  }
  y.dome(0,0,0,r*2.2,r*.6,len*.55,snow);
 }
 function stump(y,r=.3){
  y.cyl(0,0,0,r*1.2,r,.45,0x4c3a2e,7);
  y.dome(0,.45,0,r,.12,r,snow);
 }
 function mound(y,rx,h,rz){y.lump(0,-.08,0,rx,h,rz,Math.round(rx*10));}
 function traps(y,n=6){
  for(let i=0;i<n;i++){
   const x=(i%3)*.95-.95,z=0,yy=Math.floor(i/3)*.55;
   y.box(x,yy+.27,z,.9,.5,.6,i%2?0x3d6b4f:0x8b9a3c);
   for(let k=-1;k<=1;k++)y.box(x+k*.3,yy+.27,z+.31,.03,.5,.02,0x2a2a24);
   if(i>=n-3)y.box(x,yy+.55,z,.88,.06,.58,snow);
  }
  for(let i=0;i<3;i++){
   const c=[0xe0522a,0xf2d23a,0x2a6ac2][i];
   y.cyl(1.7+i*.25,0,.4-i*.3,.11,.11,.35,c,6);y.dome(1.7+i*.25,.35,.4-i*.3,.11,.1,.11,0xeeeeee);
  }
 }
 function rowboat(y,col=0x2a5f86){
  // Upturned skiff: two angled hull planks and a keel.
  for(const s of [-1,1])y.box(s*.42,.3,0,.7,.07,3.4,col,{roll:s*.55});
  y.box(0,.5,0,.12,.1,3.5,0x6b4a33);
  y.box(0,.22,1.7,.95,.42,.07,col);
  y.dome(0,.48,0,.6,.16,1.6,snow);
 }
 // Yard display from the last Christmas: a spiral of bulbs, dead like the mains.
 function lightTree(y,h=1.8,warm=false){
  y.cyl(0,0,0,.025,.02,h,0x2a2a2a,4);
  for(let i=0;i<42;i++){
   const t=i/42,a=t*TAU*4.5,r=(1-t)*h*.36;
   const col=warm?0xffcf86:[0xff3b2f,0x35e06a,0x3d7bff,0xffb43a][i%4];
   y.box(Math.cos(a)*r,t*h+.05,Math.sin(a)*r,.06,.07,.06,col,{shade:.55});
  }
  y.box(0,h+.08,0,.14,.14,.14,0xb89a50,{yaw:.785});
 }


 // ---- Roadside buildings ---------------------------------------------
 // Each returns its solid footprints as local [x,z,halfW,halfD] rects.
 const warm=0xffc27a;
 function litPane(y,x,yy,z,w,h,shade=1.5,col=warm,face=0){
  y.box(x,yy,z,face?.03:w,h,face?w:.03,col,{lit:true,shade});
 }
 function busStop(y){
  y.box(0,.06,0,3.6,.12,1.7,0x7d7f80);
  for(const s of [-1,1])for(const e of [-1,1])y.box(s*1.65,1.2,e*.7,.08,2.3,.08,0x2f3a44);
  y.box(0,1.25,-.72,3.3,1.9,.04,0x1d2a36,{shade:.9});
  for(const s of [-1,1])y.box(s*1.68,1.25,0,.04,1.9,1.3,0x1d2a36);
  y.box(0,2.38,0,3.8,.12,1.9,0x2f3a44);
  y.lump(0,2.42,0,1.95,.32,1.0,1);
  y.box(0,.5,-.45,2.2,.07,.42,0x6a4a36);for(const s of [-1,1])y.box(s*.9,.25,-.45,.06,.5,.4,0x2f3a44);
  // Back-lit timetable and advertising panel.
  litPane(y,1.15,1.35,-.69,.9,1.3,1.35,0xfff0d6);
  y.box(2.2,1.3,.9,.06,2.6,.06,0x8d9499);
  y.box(2.2,2.5,.92,.45,.45,.04,0x1c5aa8);y.box(2.2,2.5,.95,.25,.25,.01,0xf0f0f0);
  y.lump(0,0,1.25,2.2,.3,.6,2);
  return [[0,0,1.85,.95]];
 }
 // The buildings have no power: same panes, dark glass; signs keep their colour.
 function pane(y,x,yy,z,w,h,shade,col=0x141e28,face=0){y.box(x,yy,z,face?.03:w,h,face?w:.03,col===warm?0x141e28:col);}
 function snackShack(y,col=0x8f3a2e){
  const w=3.4,d=2.8,h=2.5;
  y.box(0,.08,0,w+.3,.16,d+.3,0x6b6863);
  y.box(0,h/2+.16,0,w,h,d,col);
  // Big service window with a counter and striped awning.
  pane(y,0,1.55,d/2+.02,2.4,1.1,1.6);
  for(const x of [-.6,.6])y.box(x,1.55,d/2+.04,.05,1.1,.03,0x2a2a2a);
  y.box(0,.98,d/2+.2,2.6,.08,.4,0xd8d0c0);
  for(let i=0;i<8;i++)y.box(-1.47+i*.42,2.35,d/2+.45,.42,.06,.9,i%2?0xf2efe8:0xb3261e,{pitch:.35});
  y.lump(0,2.48,d/2+.45,1.6,.14,.4,0);
  for(const s of [-1,1])pane(y,s*(w/2+.02),1.6,.2,.9,.8,1.3,warm,1);
  y.box(0,h+.24,0,w+.4,.16,d+.4,0x3b3533);
  y.lump(0,h+.3,0,w*.58,.42,d*.62,2);
  // Roof sign, lit from inside.
  y.box(0,h+.95,-.3,2.6,.7,.14,0x2a2a2a);
  pane(y,0,h+.95,-.21,2.4,.52,1.8,0xffe0a0);
  for(const s of [-1,1])y.box(s*1,h+.5,-.3,.06,.4,.06,0x2a2a2a);
  y.box(w/2+.5,.6,.5,.6,1.1,.6,0x2a5a8a);y.lump(w/2+.5,1.15,.5,.33,.14,.33,1);
  return [[0,0,w/2+.15,d/2+.15],[w/2+.5,.5,.35,.35]];
 }
 function gasStation(y){
  // Kiosk at the back, canopy over two pump islands toward the road.
  const kw=5,kd=3.6;
  y.box(0,.1,-4,kw+.3,.2,kd+.3,0x6b6863);
  y.box(0,1.45,-4,kw,2.7,kd,0xd9d4c8);
  y.box(0,2.6,-4+kd/2+.03,kw,.35,.05,0x1f5f3a);
  pane(y,-.9,1.35,-4+kd/2+.02,2.6,1.4,1.6);
  y.box(1.55,1.15,-4+kd/2+.02,1,2.1,.03,0x3a3a3a);pane(y,1.55,1.4,-4+kd/2+.04,.7,1.3,1.2);
  for(const s of [-1,1])pane(y,s*(kw/2+.02),1.5,-4,1.4,.9,1.2,warm,1);
  y.box(0,2.85,-4,kw+.2,.2,kd+.2,0x3b3533);y.lump(0,2.92,-4,kw*.56,.4,kd*.6,1);
  // Canopy on four columns, lit underside.
  for(const s of [-1,1])for(const e of [-1,1])y.box(s*3.4,2.05,2.5+e*2,.3,4.1,.3,0xe8e4da);
  y.box(0,4.25,2.5,9.2,.45,6.6,0xe8e4da);
  y.box(0,4.48,2.5,9.25,.12,6.65,0x1f5f3a);
  y.lump(0,4.5,2.5,4.7,.45,3.4,2);
  for(let i=-1;i<=1;i++)for(const e of [-1,1])y.box(i*2.6,4.01,2.5+e*1.6,1.6,.03,.7,0x8f918e);
  for(const s of [-1,1]){
   y.box(s*1.8,.12,2.5,1,.25,2.8,0x8d8f90);
   for(const e of [-1,1]){
    y.box(s*1.8,.95,2.5+e*.7,.55,1.4,.4,0xc8c4bc);
    y.box(s*1.8,1.25,2.5+e*.7+e*.21,.4,.3,.02,0x10191f);
    y.box(s*1.8,1.67,2.5+e*.7,.6,.06,.45,snow);
   }
  }
  // Price sign on a pole beside the lot.
  y.box(5.6,2.5,4.8,.18,5,.18,0x6c7176);
  y.box(5.6,4.6,4.8,1.6,1.3,.25,0x1f5f3a);
  pane(y,5.6,4.5,4.94,1.3,.85,1.4,0xffe7b0);
  y.lump(5.6,5.24,4.8,.85,.14,.2,0);
  return [[0,-4,kw/2+.15,kd/2+.15],[-3.4,.5,.2,.2],[3.4,.5,.2,.2],[-3.4,4.5,.2,.2],[3.4,4.5,.2,.2],[-1.8,2.5,.55,1.4],[1.8,2.5,.55,1.4],[5.6,4.8,.15,.15]];
 }

 // ---- Chimney smoke --------------------------------------------------
 // Slow puffs drift downwind from occupied homes. A single instanced draw,
 // billboarded toward the fixed isometric camera.
 class Smoke{
  constructor(scene,sources,low){
   const size=32,rgba=new Uint8Array(size*size*4);
   for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const d=Math.hypot(x-15.5,y-15.5)/16;
    rgba.set([255,255,255,Math.round(225*Math.pow(Math.min(1,Math.max(0,1-d)*1.35),1.5)*(.8+.2*Math.sin(x*.9+Math.sin(y*.7)*2)))],(y*size+x)*4);
   }
   const map=new T.DataTexture(rgba,size,size);map.magFilter=map.minFilter=T.LinearFilter;map.needsUpdate=true;
   const mat=new T.MeshBasicMaterial({map,color:0x7d8796,transparent:true,opacity:.42,depthWrite:false,fog:false});
   this.puffs=low?6:9;this.near=low?6:10;
   this.mesh=new T.InstancedMesh(new T.PlaneGeometry(1,1),mat,this.puffs*(this.near+12));
   this.mesh.count=0;this.mesh.frustumCulled=false;this.mesh.renderOrder=2;
   this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
   scene.add(this.mesh);
   this.pale=new T.Color(1,1,1);this.dark=new T.Color(.13,.12,.12);
   this.mesh.setColorAt(0,this.pale); // compiled with instance colours from the start
   this.sources=sources;this.face=new T.Quaternion().setFromEuler(new T.Euler(-Math.atan(1/Math.SQRT2),PI/4,0,'YXZ'));
   this.m=new T.Matrix4();this.s=new T.Vector3();this.v=new T.Vector3();
  }
  update(x,z,time){
   const near=this.sources.filter(s=>Math.abs(s[0]-x)<40&&Math.abs(s[2]-z)<40).slice(0,this.near);
   let k=0;
   for(const [sx,sy,sz,phase,big=1] of near)for(let i=0,n=this.puffs*(big>1?7:1);i<n;i++){
    const t=((time*(big>1?.075:.11)+i/n+phase)%1);
    const r=(.35+t*1.7)*big,fade=Math.sin(Math.PI*Math.min(1,big>1?.12+t*.88:t*1.15));
    // Drifts across the picture; towards the camera it would cancel its own rise.
    this.v.set(sx+t*t*2.4*big+.3*Math.sin(time*.7+i),sy+t*(big>1?5.4:3.6)*big,sz-t*t*1.8*big);
    this.s.setScalar(r*fade);
    this.m.compose(this.v,this.face,this.s);this.mesh.setColorAt(k,big>1?this.dark:this.pale);this.mesh.setMatrixAt(k++,this.m);
   }
   this.mesh.count=k;this.mesh.instanceMatrix.needsUpdate=true;if(this.mesh.instanceColor)this.mesh.instanceColor.needsUpdate=true;
  }
 }

 return {earthOf,Yard,Smoke,solidMat,litMat,snowMat,busStop,snackShack,gasStation,carColors,car,tractor,hydrant,trashCans,trashCan,mailboxPost,pole,wires,stopSign,sawhorse,cone,snowman,
  propane,woodpile,shed,swingSet,picnic,bale,trough,log,stump,mound,traps,rowboat,lightTree,hash};
})();
