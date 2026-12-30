/* Textured vehicles made from the user's Meshy models (autos-data.js, built by
   art/autos). Two uses share the same buffers:
     Autos.build(kind,model)  parts for a drivable vehicle (actors.js vehicle())
     new Autos.Lot(scene)     thousands of parked wrecks as streamed instances
   Metres, +z forward, y=0 at the road. Without the data (logic tests) the older
   procedural cars in actors.js and props.js take over. */
var Autos=(()=>{
 const T=THREE,D=typeof AUTOS_DATA!=='undefined'?AUTOS_DATA:null;
 // Models per vehicle class. Saloons share one class and vary by paint.
 const KINDS={pickup:['pickup'],sedan:['classic','scarlet','merc'],wagon:['wagon'],suv:['suv'],police:['police'],van:['van',...(D?.ambulance?['ambulance']:[])],bus:['bus'],...(D?.army?{plow:['plough'],army:['army'],humvee:['humvee']}:{})};
 // Paint colours (null keeps the original finish).
 const PAINT={
  pickup:[0x8a2a22,null,0x2f4a6b,0xb9b4a4,0x3b4a38,0x9a6a2c],
  classic:[null,0xc9b48c,0x5d7f8c,0x6b2530,0x3c4d3e,0x8d9298,0x27303a],
  scarlet:[null,0x2c5a94,0xd9d9d4,0x26282b,0x5e6f45,0xc98a2b],
  merc:[null,0x3a1218,0x7f868c,0x143a30,0xb5ab95],
  suv:[null,0x4a6b3a,0xc7bfa8,0x2f5f86,0x8c1f1c],
  van:[null,null,0xc9a23a,0x3f6f92,0x8d3a2e],
  semi:[null,0x9fb4c4,0xb5503a,0x3d5f4a,0xd8c48a]
 };
 const bin=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer;
 const raw=new Map(),geos=new Map(),texes=new Map();
 function read(name){
  if(raw.has(name))return raw.get(name);
  const d=D[name],p=Float32Array.from(new Int16Array(bin(d.p)),v=>v/(d.scale||3000)),n=Float32Array.from(new Int8Array(bin(d.n)),v=>v/127),
   u=Float32Array.from(new Uint16Array(bin(d.u)),v=>v/65535),i=new Uint16Array(bin(d.i)),g=new Uint8Array(bin(d.g)),top=Float32Array.from(new Uint8Array(bin(d.top)),v=>v/255*(d.tall||4));
  const r={d,p,n,u,i,top,glass:k=>g[k>>3]>>(7-k%8)&1};raw.set(name,r);return r;
 }
 function texture(name){
  if(texes.has(name))return texes.get(name);
  const t=new T.Texture();t.colorSpace=T.SRGBColorSpace;t.flipY=false;t.premultiplyAlpha=false;t.anisotropy=8;
  const im=new Image();im.src=D[name].tex;im.decode().catch(()=>{}).then(()=>{t.image=im;t.needsUpdate=true;});
  texes.set(name,t);return t;
 }
 function make(P,N,U,I){
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(N,3));g.setAttribute('uv',new T.Float32BufferAttribute(U,2));
  g.setIndex(I);g.computeBoundingSphere();return g;
 }
 // The scanned wheels carry scraps of the wheel arch and the axle, and what the
 // body hid is missing at the top: turning, they seem to wobble. Their lower half
 // is sound, so it is cut out, made round and mirrored upwards. Sets the true
 // radius in `wheel`, which is also the height of the axle.
 function trueWheel(P,N,U,I,wheel){
  const r0=wheel[0],pts=[];
  // Circle through the tread from four to eight o'clock and a little beyond.
  for(let k=0;k<=24;k++){const a=Math.PI*(1.04+.92*k/24),c=Math.cos(a),q=Math.sin(a);let m=-9,b=0;for(let i=0;i<P.length;i+=3){const l=P[i+1]*q+P[i+2]*c;if(P[i+1]<r0*.1&&l>m&&Math.hypot(P[i+1],P[i+2])<r0*1.03){m=l;b=i;}}pts.push([P[b+2],P[b+1]]);}
  // The circle through three of them that most others lie on.
  let cz=0,cy=0,r=r0,best=-1;
  for(let a=0;a<25;a++)for(let b=a+5;b<25;b++)for(let c=b+5;c<25;c++){
   const [x1,y1]=pts[a],[x2,y2]=pts[b],[x3,y3]=pts[c],D=2*(x1*(y2-y3)+x2*(y3-y1)+x3*(y1-y2));if(Math.abs(D)<1e-5)continue;
   const s1=x1*x1+y1*y1,s2=x2*x2+y2*y2,s3=x3*x3+y3*y3,z=(s1*(y2-y3)+s2*(y3-y1)+s3*(y1-y2))/D,y=(s1*(x3-x2)+s2*(x1-x3)+s3*(x2-x1))/D,R=Math.hypot(x1-z,y1-y);
   if(R<r0*.8||R>r0*1.06||Math.abs(z)>r0*.12)continue;
   let n=0;pts.forEach(([u,w],k)=>{n+=Math.max(0,1-Math.abs(Math.hypot(u-z,w-y)-R)/(r0*.03))*(k>5&&k<19?1.5:1);});if(n>best){best=n;cz=z;cy=y;r=R;}
  }
  if(!(r>r0*.75&&r<r0*1.1)){cz=cy=0;r=r0;}
  // How wide the tyre is, seen at three and nine o'clock.
  let lo=9,hi=-9;const xs=[];
  for(let i=0;i<P.length;i+=3){const y=P[i+1]-cy,l=Math.hypot(y,P[i+2]-cz);if(y<r*.1&&y>-r*.6&&l>r*.84)xs.push(P[i]);}
  xs.sort((a,b)=>a-b);lo=xs[Math.floor(xs.length*.08)]-.01;hi=xs[Math.floor(xs.length*.95)]+.03;
  const O={P:[],N:[],U:[],C:[],I:[],G:[],W:[]},ids=new Map(),cut=(q,f)=>{const o=[];q.forEach((v,i)=>{const w=q[(i+1)%q.length],a=f(v),b=f(w);if(a>=0)o.push(v);if(a>=0!==b>=0)o.push(v.map((e,k)=>e+(w[k]-e)*a/(a-b)));});return o;};
  const put=(v,m)=>{const id=[v[0],v[1]*m,v[2]].map(e=>Math.round(e*400)).join();if(!ids.has(id))ids.set(id,ids.size);O.P.push(v[0],v[1]*m,v[2]);O.N.push(v[3],v[4]*m,v[5]);O.U.push(v[6],v[7]);O.C.push(1,1,1);O.G.push(0);O.W.push(ids.get(id));return O.P.length/3-1;};
  const all=[];
  for(let i=0;i<I.length;i+=3){
   let q=[0,1,2].map(k=>{const v=I[i+k];return [P[v*3],P[v*3+1]-cy,P[v*3+2]-cz,N[v*3],N[v*3+1],N[v*3+2],U[v*2],U[v*2+1]];});
   for(const f of [v=>-v[1],v=>v[0]-lo,v=>hi-v[0]])if(q.length>2)q=cut(q,f);
   if(q.length>2&&!q.some(v=>Math.hypot(v[1],v[2])>r*1.03))all.push(q);
  }
  for(const m of [1,-1])for(const q of all){const a=q.map(v=>put(v,m));for(let k=1;k<a.length-1;k++)m>0?O.I.push(a[0],a[k],a[k+1]):O.I.push(a[0],a[k+1],a[k]);}
  // What still stands out or falls short of the circle.
  const n=48,o=Array(n).fill(0),A=v=>((Math.atan2(O.P[v+2],O.P[v+1])/Math.PI/2*n)%n+n)%n;
  for(let k=0;k<n;k++){const c=Math.cos(k/n*2*Math.PI),q=Math.sin(k/n*2*Math.PI);for(let i=0;i<O.P.length;i+=3)o[k]=Math.max(o[k],O.P[i+1]*c+O.P[i+2]*q);}
  for(let i=0;i<O.P.length;i+=3){const a=A(i),k=Math.floor(a),f=a-k,l=r/(o[k%n]*(1-f)+o[(k+1)%n]*f);O.P[i+1]*=l;O.P[i+2]*=l;}
  wheel[0]=r;return O;
 }
 // One part (0 body, 1 hood, 2/3 front and rear bumper, 4 wheel) with its own
 // compact buffers. Vertices split along UV seams keep a common `weld` id, so
 // recomputed normals stay smooth after a dent.
 function part(name,k){
  const key=name+k;if(geos.has(key))return geos.get(key);
  const r=read(name),d=r.d;let a=0;for(let q=0;q<k;q++)a+=d.parts[q]*3;
  const idx=r.i.subarray(a,a+d.parts[k]*3),map=new Map(),ids=new Map();let P=[],N=[],U=[],C=[],I=[],G=[],W=[];
  const off=k===4?[-d.wheel[3],-d.wheel[0],-d.wheel[2]]:[0,0,0];
  for(const v of idx){
   if(!map.has(v)){
    map.set(v,map.size);const x=r.p[v*3]+off[0],y=r.p[v*3+1]+off[1],z=r.p[v*3+2]+off[2],id=Math.round(x*400)+','+Math.round(y*400)+','+Math.round(z*400);
    P.push(x,y,z);N.push(r.n[v*3],r.n[v*3+1],r.n[v*3+2]);U.push(r.u[v*2],r.u[v*2+1]);C.push(1,1,1);G.push(r.glass(v)?1:0);
    if(!ids.has(id))ids.set(id,ids.size);W.push(ids.get(id));
   }
   I.push(map.get(v));
  }
  if(k===4&&I.length)({P,N,U,C,I,G,W}=trueWheel(P,N,U,I,d.wheel));
  const g=I.length?make(P,N,U,I):null;
  if(g){g.setAttribute('color',new T.Float32BufferAttribute(C,3));g.userData.glass=Uint8Array.from(G);g.userData.weld=Uint32Array.from(W);}
  geos.set(key,g);return g;
 }
 // Dark blocks behind the wheel arches, under the hood and the bumpers.
 function filler(d){
  const w=d.hw,hl=d.hl,out=[];
  if(!d.wheel.length)return out;
  const [r,f,b]=d.wheel,hood=d.hood?d.hood[1]:r*2.2;
  out.push([0,r*1.25,0,w*1.12,r*1.5,hl*1.7]);
  for(const z of [f,b,...(d.more||[])])out.push([0,r*1.35,z,w*1.66,r*1.45,r*2.1]);
  if(d.hood)out.push([0,(hood*.86+r)/2,(d.hood[0]+hl)/2-.12,w*1.5,hood*.86-r,hl-d.hood[0]-.34]);
  return out;
 }
 const fillMat=new T.MeshStandardMaterial({color:0x101216,roughness:.95});
 // Everything merged for a parked wreck.
 function whole(name){
  const key=name+'*';if(geos.has(key))return geos.get(key);
  const r=read(name),d=r.d,P=[],N=[],U=[],I=[];
  const add=(g,fn)=>{const o=P.length/3,p=g.attributes.position,n=g.attributes.normal,u=g.attributes.uv;for(let i=0;i<p.count;i++){P.push(...fn(p.getX(i),p.getY(i),p.getZ(i),1));N.push(...fn(n.getX(i),n.getY(i),n.getZ(i),0));U.push(u.getX(i),u.getY(i));}for(const i of g.index.array)I.push(i+o);};
  for(let k=0;k<4;k++)if(part(name,k))add(part(name,k),(x,y,z)=>[x,y,z]);
  if(d.wheel.length)for(const s of [1,-1])for(const z of [d.wheel[1],d.wheel[2],...(d.more||[])])add(part(name,4),(x,y,q,w)=>[s*x+w*s*d.wheel[3],y+w*d.wheel[0],s*q+w*z]);
  // uv (-1,-1) marks the unpainted dark filler for the shader.
  for(const [x,y,z,w,h,l] of filler(d)){const b=new T.BoxGeometry(w,h,l);b.attributes.uv.array.fill(-1);add(b,(a,c,e,m)=>[a+m*x,c+m*y,e+m*z]);}
  const g=make(P,N,U,I);geos.set(key,g);return g;
 }
 // Snow lying on the car: a soft sheet over the measured top heights, thick
 // on roof, hood and trunk, thinning on the raked windows, ending at the edge.
 // from: leave the part behind this z bare (an open boot, hinges.js).
 function cap(name,thick,from=-99){
  const key=name+'^'+thick.toFixed(2)+(from>-99?from:'');if(geos.has(key))return geos.get(key);
  const {d,top}=read(name),NX=15,NZ=41,at=(i,j)=>i<0||j<0||i>=NZ||j>=NX?0:top[i*NX+j];
  const ok=(i,j)=>at(i,j)>.45&&(i/(NZ-1)*2-1)*d.hl>from,P=[],N=[],C=[],I=[],id=new Map();
  // Distance from the rim in cells, capped at three.
  const edge=(i,j)=>{for(let r=1;r<=3;r++)for(let a=-r;a<=r;a++)for(let b=-r;b<=r;b++)if(Math.max(Math.abs(a),Math.abs(b))===r&&!ok(i+a,j+b))return r-1;return 3;};
  const hash=(a,b)=>{const s=Math.sin(a*12.98+b*78.2)*43758.5;return s-Math.floor(s);};
  const vert=(i,j)=>{
   const k=i*NX+j;if(id.has(k))return id.get(k);
   const e=edge(i,j),h=at(i,j);let s=0,n=0;
   for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)if(ok(i+a,j+b)){s+=at(i+a,j+b);n++;}
   const slope=Math.abs(at(Math.min(NZ-1,i+1),j)-at(Math.max(0,i-1),j))/(4*d.hl/40*.99),lie=1-.72*Math.min(1,Math.max(0,slope-.25)/.55);
   const y=e?Math.max(h+.012,h*.2+s/n*.8)+thick*[0,.55,.88,1][e]*lie*(.85+.3*hash(i>>1,j>>1)):h-.035;
   id.set(k,P.length/3);P.push((j/(NX-1)*2-1)*d.hw*(e?1:.985),y,(i/(NZ-1)*2-1)*d.hl*(e?.99:.975));
   const w=.93+.07*hash(i,j);C.push(.72*w,.82*w,.92*w);return id.get(k);
  };
  for(let i=0;i<NZ-1;i++)for(let j=0;j<NX-1;j++){
   if(!ok(i,j)||!ok(i+1,j)||!ok(i,j+1)||!ok(i+1,j+1))continue;
   const a=vert(i,j),b=vert(i+1,j),c=vert(i,j+1),e=vert(i+1,j+1);
   // A ledge taller than half a metre (truck box, cab) stays bare.
   if(Math.max(at(i,j),at(i+1,j),at(i,j+1),at(i+1,j+1))-Math.min(at(i,j),at(i+1,j),at(i,j+1),at(i+1,j+1))>.5)continue;
   I.push(a,b,c,c,b,e);
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('color',new T.Float32BufferAttribute(C,3));g.setIndex(I);g.computeVertexNormals();
  geos.set(key,g);return g;
 }
 // Repaint: alpha below 1 marks body paint; keep its shading, swap its colour.
 const REPAINT=(tint,ref)=>`
  #ifdef USE_MAP
  {
   vec4 texel=texture2D(map,vMapUv);vec3 c=texel.rgb;float ref=${ref};
   vec3 want=${tint};
   if(want.r>=0.&&ref>0.){
    float k=clamp((1.-texel.a)*2.,0.,1.),l=dot(c,vec3(.3,.5,.2)),s=smoothstep(.02,.1,ref);
    // The grey pickup's glass is greener than its paint.
    if(abs(ref-.108)<.0006){float g=smoothstep(.77,.72,c.r/max(c.b,.004))*smoothstep(.1,.08,l);k*=1.-g;c=mix(c,vec3(.012,.018,.026),g*clamp((1.-texel.a)*2.,0.,1.));}
    c=mix(c,want*mix(.8+.2*min(l/ref,1.5),clamp(l/ref,0.,1.5),s),k);
   }
   if(vMapUv.x<-.5&&vMapUv.x>-1.5&&!gl_FrontFacing)discard; // the dark inside is seen from inside only
   if(vMapUv.x<-.5)c=vMapUv.x<-2.5?vec3(.2,.13,.075):vMapUv.x<-1.5?vec3(.045,.042,.042):vec3(.006,.007,.009);
   diffuseColor.rgb*=c;diffuseColor.a=1.;
  }
  #endif`;
 const lin=h=>{const c=new T.Color(h);return c;};
 // Decode every picture during start-up, so no car appears black at first.
 if(D&&typeof Image!=='undefined')for(const name in D)texture(name);
 // Which model and paint a class/variant pair gets. Paints >=16 are legacy
 // 0xRRGGBB colours from the parked cars of the county: hash them.
 function pick(kind,variant=0){
  const list=KINDS[kind],v=Math.abs(variant|0),h=v>=16?(v*2654435761>>>0)%997:v*7+(kind==='pickup'?0:1);
  const name=list[h%list.length],p=PAINT[name]||[null];
  return {name,tint:p[kind==='pickup'?v%p.length:Math.floor(h/list.length)%p.length]};
 }
 // ---------- Drivable vehicle ----------
 // Role 'skin' is swapped for a per-vehicle clearcoat material in materials.js.
 const skins=new Map();
 function skin(name){
  if(!skins.has(name)){const m=new T.MeshStandardMaterial({map:texture(name),vertexColors:true,roughness:.45});m.userData.role='skin';m.userData.model=name;if(typeof Skin!=='undefined')Skin.on(m,name);if(typeof Glow!=='undefined')Glow.lit(m);skins.set(name,m);}
  return skins.get(name);
 }
 function build(name){
  const d=D[name],mat=skin(name),mesh=k=>{const g=part(name,k);if(!g)return null;const m=new T.Mesh(g,mat);m.castShadow=m.receiveShadow=true;return m;};
  const fill=new T.Group();
  for(const [x,y,z,w,h,l] of filler(d)){const m=new T.Mesh(new T.BoxGeometry(w,h,l),fillMat);m.position.set(x,y,z);m.castShadow=true;fill.add(m);}
  return {d,mesh,fill,cap:k=>{const m=new T.Mesh(cap(name,.05+.17*k),Props.snowMat);m.castShadow=m.receiveShadow=true;return m;}};
 }
 // A single object outside the lot (bins that tumble, guns).
 const solos=new Map();
 // Dark covers would drown in a dim room.
 const LIFT={leather:2.4,couch:2.9,palm:1.4,twigs:1.6,checkout:1.4};
 function stuff(name,outside=false){
  if(!solos.has(name)){
   const m=new T.MeshStandardMaterial({map:texture(name),roughness:.75,metalness:.1,side:T.DoubleSide});m.color.setScalar(LIFT[name]||1);if(typeof Skin!=='undefined')Skin.on(m,name);if(typeof Glow!=='undefined')Glow.lit(m);solos.set(name,m);
   if(outside&&typeof Materials!=='undefined')Materials.snowify(m,{amount:'fwDry*(.55+.45*fwSnowCover)*smoothstep(.15,.45,fwBody)',modelled:false,body:true});
  }
  return solos.get(name);
 }
 function solo(name,outside=false){
  const m=new T.Mesh(whole(name),stuff(name,outside));m.castShadow=m.receiveShadow=true;return m;
 }
 // Many indoor things at once: [name,x,y,z,yaw,scale,tilt], one mesh per model.
 function set(list){
  const by=new Map(),o=new T.Object3D(),out=[];o.rotation.order='YXZ';
  for(const q of list)if(D?.[q[0]]){if(!by.has(q[0]))by.set(q[0],[]);by.get(q[0]).push(q);}
  for(const [name,all] of by){
   const m=new T.InstancedMesh(whole(name),stuff(name),all.length);m.castShadow=m.receiveShadow=true;
   all.forEach(([,x,y,z,yaw=0,k=1,tilt=0],i)=>{o.position.set(x,y,z);o.rotation.set(tilt,yaw,0);o.scale.setScalar(k);o.updateMatrix();m.setMatrixAt(i,o.matrix);});
   m.computeBoundingSphere();out.push(m);
  }
  return out;
 }
 // ---------- Parked wrecks ----------
 const CAP=[.07,.19];
 // Shadow caster for parked cars: a coarse shell just inside the bodywork.
 // Some 500 triangles instead of 8000 per car in the shadow pass.
 function shell(name){
  const key=name+'#';if(geos.has(key))return geos.get(key);
  const {d,top}=read(name),NX=15,NZ=41,ni=20,nj=7,h=(i,j)=>i<0||j<0||i>ni||j>nj?0:top[i*2*NX+j*2],P=[],N=[],U=[],I=[];
  const px=j=>(j/nj*2-1)*d.hw*.95,pz=i=>(i/ni*2-1)*d.hl*.98,quad=(...q)=>{const o=P.length/3;for(const [a,b,c] of q){P.push(a,b,c);N.push(0,1,0);U.push(0,0);}I.push(o,o+1,o+2,o,o+2,o+3);};
  const solid=(i,j)=>i>=0&&j>=0&&i<ni&&j<nj&&Math.min(h(i,j),h(i+1,j),h(i,j+1),h(i+1,j+1))>.4,y=(i,j)=>Math.max(.3,h(i,j)-.07);
  for(let i=0;i<ni;i++)for(let j=0;j<nj;j++){
   if(!solid(i,j))continue;
   const A=[px(j),y(i,j),pz(i)],B=[px(j),y(i+1,j),pz(i+1)],C=[px(j+1),y(i+1,j+1),pz(i+1)],E=[px(j+1),y(i,j+1),pz(i)],low=p=>[p[0],.28,p[2]];
   quad(A,B,C,E);
   for(const [a,b,di,dj] of [[E,A,-1,0],[B,C,1,0],[A,B,0,-1],[C,E,0,1]])if(!solid(i+di,j+dj))quad(b,a,low(a),low(b));
  }
  const g=make(P,N,U,I);geos.set(key,g);return g;
 }
 const HIDDEN=new T.MeshBasicMaterial({colorWrite:false,depthWrite:false,side:T.DoubleSide});
 class Lot{
  constructor(scene,low=false){
   this.scene=scene;this.cars=[];this.meshes=[];this.types=new Map();this.max=low?90:140;
  }
  // snow 0..1.6; returns the entry. Pitch and roll follow the ground.
  add(name,x,z,yaw,{variant=0,snow=.6,tint,pose}={}){
   const d=D[name],s=Math.sin(yaw),c=Math.cos(yaw),b=d.wheel.length?(d.wheel[1]-d.wheel[2])/2:d.hl*.7;
   const f=ground(x+s*b,z+c*b),r=ground(x-s*b,z-c*b),l=ground(x+c*d.hw,z-s*d.hw),e=ground(x-c*d.hw,z+s*d.hw);
   const p=PAINT[name]||[null],col=tint!==undefined?tint:p[(variant|0)%p.length];
   const q={name,x,z,y:(f+r)/2-.03,yaw,pitch:Math.atan2(r-f,2*b),roll:Math.atan2(l-e,2*d.hw),tint:col,snow};
   if(pose)Object.assign(q,pose);
   this.cars.push(q);if(!(Math.abs(q.roll)>1)&&q.top!==false)this.onAdd?.(q);return q;
  }
  type(name){
   if(this.types.has(name))return this.types.get(name);
   const t={},d=D[name],wreck=!!d.scale,vast=d.hl>12,n=wreck&&!d.many?12:this.max;
   const mat=new T.MeshStandardMaterial({map:texture(name),roughness:wreck?.8:.55,metalness:.08,side:wreck?T.DoubleSide:T.FrontSide});
   if(typeof Skin!=='undefined')Skin.on(mat,name);
   if(vast)mat.shadowSide=T.BackSide; // no shadow stripes on the wings
   mat.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',REPAINT('vColor',d.lum.toFixed(3))).replace('#include <color_fragment>','');};
   mat.customProgramCacheKey=()=>'auto-'+d.lum;
   if(typeof Materials!=='undefined')Materials.snowify(mat,{amount:'fwDry*(.55+.45*fwSnowCover)*smoothstep(.15,.45,fwBody)',modelled:false,body:true});
   t.body=new T.InstancedMesh(whole(name),mat,n);t.body.instanceColor=new T.InstancedBufferAttribute(new Float32Array(n*3),3);
   // The airliner is too large for the height grid: it throws its own shadow
   // and carries only the snow of the shader.
   t.caps=vast?[]:CAP.map(k=>new T.InstancedMesh(cap(name,k),Props.snowMat,n));
   t.shell=vast?t.body:new T.InstancedMesh(shell(name),HIDDEN,n);
   for(const m of new Set([t.body,...t.caps,t.shell])){m.count=0;m.castShadow=m===t.shell;m.receiveShadow=vast||m!==t.shell;m.frustumCulled=false;this.scene.add(m);this.meshes.push(m);}
   this.types.set(name,t);return t;
  }
  // Build every mesh up front so scene.js can extend the materials once.
  ready(){for(const c of this.cars)this.type(c.name);return this;}
  stream(inView){
   for(const m of this.meshes)m.count=0;
   const o=new T.Object3D(),col=new T.Color();o.rotation.order='YXZ';
   for(const c of this.cars){
    const d=D[c.name];if(!inView(c.x,c.y+1,c.z,d.hl+3.5))continue;
    const t=this.types.get(c.name);if(t.body.count>=t.body.instanceMatrix.count)continue;
    o.position.set(c.x,c.y,c.z);o.rotation.set(c.pitch,c.yaw,c.roll);o.updateMatrix();
    if(c.tint==null)col.setRGB(-1,-1,-1);else col.set(c.tint);
    const hinged=c.open&&Hinges.stream(this,c,o.matrix,[col.r,col.g,col.b]);
    if(hinged){t.shell.setMatrixAt(t.shell.count++,o.matrix);if(c.open.t&&hinged.cap){if(c.snow>.12)hinged.cap.setMatrixAt(hinged.cap.count++,o.matrix);continue;}}
    else{const i=t.body.count++;t.body.setMatrixAt(i,o.matrix);t.body.instanceColor.setXYZ(i,col.r,col.g,col.b);if(t.shell!==t.body)t.shell.setMatrixAt(t.shell.count++,o.matrix);}
    const lie=c.bare?0:c.snow+(typeof freshSnow!=='undefined'?freshSnow*1.4:0);
    if(lie>.12&&t.caps.length&&!(Math.abs(c.roll)>1)){const m=t.caps[lie>.75?1:0];m.setMatrixAt(m.count++,o.matrix);}
   }
   for(const m of this.meshes){m.visible=m.count>0;m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;}
  }
 }
 // Roof, glass or hood height above the car's base at local (x right.., z ahead).
 const height=(name,x,z)=>{
  const {d,top}=read(name),NX=15,NZ=41,u=(x/d.hw+1)*(NX-1)/2,w=(z/d.hl+1)*(NZ-1)/2,j=Math.max(0,Math.min(NX-2,Math.floor(u))),i=Math.max(0,Math.min(NZ-2,Math.floor(w))),a=u-j,b=w-i,k=i*NX+j;
  return (top[k]*(1-a)+top[k+1]*a)*(1-b)+(top[k+NX]*(1-a)+top[k+NX+1]*a)*b;
 };
 // Props.car kinds (sedan, SUV, pickup, police, estate) to a model name.
 const h1=(x,z)=>{const s=Math.sin(x*127.1+z*311.7)*43758.5453;return s-Math.floor(s);};
 const model=(kind,x,z)=>kind===1&&h1(z,x)<.5?(h1(x+9,z)<.5?'pickup':'wagon'):['','suv','pickup','police','wagon'][kind]||KINDS.sedan[Math.floor(h1(x,z)*3)];
 return {on:!!D,D,KINDS,PAINT,pick,build,Lot,model,hash:h1,height,part,whole,solo,set,cap,REPAINT,lin};
})();
