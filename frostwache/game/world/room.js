/* Rooms: real surfaces and furniture for homes and the mall.

   Room.finish(mat)   gives a vertex-coloured material wood grain, cloth, tiles,
                      metal ... The attribute `surf` (4 bytes per vertex) says
                      which: [layer, grain axis, offset, offset]. Layer 0: plain.
   Room.wrap(mat,kind,{size,depth,tone})  one of these surfaces all over any
                      material without a picture; size: metres per tile
   Room.KIND          layer numbers by name
   Room.set(list)     many things from room-data.js as one mesh per atlas:
                      [name,x,y,z,yaw,scale,tilt,roll,tint]
   Room.stains(list)  dried blood as one mesh: [kind,x,y,z,size,yaw,wall]
   Room.chamfer(w,h,d)  a box with softened edges (24 vertices)
   Room.frame(...)    dust in the light, flickering signs and screens

   Data: world/room-data.js and assets/textures/rooms.webp, made by art/room
   from CC0 models and textures of Poly Haven. Without them (logic tests)
   everything still builds, only plainer. */
var Room=(()=>{
 'use strict';
 const T=THREE,D=typeof ROOM_DATA!=='undefined'?ROOM_DATA:null,browser=typeof Image!=='undefined'&&typeof document!=='undefined'&&typeof WebGL2RenderingContext!=='undefined';
 // Things of chapter 3 come in a file of their own with a third picture.
 if(D&&typeof SHAFT_DATA!=='undefined'){for(const [n,d] of Object.entries(SHAFT_DATA.items))D.items[n]={...d,k:d.k+D.pics.length};D.pics.push(...SHAFT_DATA.pics);}
 // Same order as art/room/surfaces.py: metres per tile, roughness factor,
 // metalness, normal strength, colour detail, sheen of the room in it.
 const LAYERS=[
  ['wood',1.1,.8,0,.5,.75,.05],['worn',1,.95,0,.8,1,.02],['linen',.45,1,0,1,.7,0],['velvet',.6,1,0,.9,.6,0],['leather',.7,.7,0,1,.7,.08],
  ['carpet',1.1,1,0,1,.9,0],['plaster',1.9,1,0,.12,.3,0],['paper',.9,1,0,.12,.36,0],['terrazzo',1.1,.62,0,.4,.8,.09],['metal',.9,.7,.25,.5,.6,.14],
  ['stone',1.2,.8,0,.3,.9,.1],['concrete',2.2,.95,0,.8,.9,.02],
  // Glaze and lacquer use the marble picture very faintly.
  ['glaze',1.2,.32,0,.05,.12,.16]];
 const KIND={plain:0};LAYERS.forEach((l,i)=>KIND[l[0]]=i+1);
 const U={rmTex:{value:null},rmReady:{value:0},rmSky:{value:new T.Color(.05,.06,.08)},
  rmA:{value:LAYERS.map((l,i)=>new T.Vector4(1/l[1],l[2],l[3],l[4]))},rmB:{value:LAYERS.map((l,i)=>new T.Vector3(l[5],l[6],Math.min(i,l[0]==='glaze'?10:11)))}};
 if(browser){
  const N=512,rows=12,im=new Image();
  im.onload=()=>{
   const half=/Android|iPhone|iPad|Mobile/.test(navigator.userAgent)?2:1,n=N/half,c=document.createElement('canvas');c.width=n*4;c.height=n;
   const g=c.getContext('2d',{willReadFrequently:true}),out=new Uint8Array(n*n*4*rows);
   for(let r=0;r<rows;r++){
    g.drawImage(im,0,r*N,N*4,N,0,0,n*4,n);const p=g.getImageData(0,0,n*4,n).data,o=r*n*n*4;
    for(let y=0;y<n;y++)for(let x=0;x<n;x++)for(let k=0;k<4;k++)out[o+(y*n+x)*4+k]=p[(y*n*4+x+k*n)*4];
   }
   const t=new T.DataArrayTexture(out,n,n,rows);t.wrapS=t.wrapT=T.RepeatWrapping;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.generateMipmaps=true;t.anisotropy=8;t.needsUpdate=true;
   U.rmTex.value=t;U.rmReady.value=1;
  };
  im.src='assets/textures/rooms.webp';
  // A sampler2DArray may not stay unbound.
  const t=new T.DataArrayTexture(new Uint8Array([128,128,128,200]),1,1,1);t.needsUpdate=true;U.rmTex.value=t;
 }
 const GLSL_IN=`
  precision highp sampler2DArray;
  uniform sampler2DArray rmTex;uniform float rmReady;uniform vec4 rmA[${LAYERS.length}];uniform vec3 rmB[${LAYERS.length}];uniform vec3 rmSky;uniform mat3 normalMatrix;
  varying vec3 rmPos,rmNor;flat varying vec4 rmSurf;
  vec3 rmBump;float rmRough,rmMetal,rmSheen;\n`;
 // Projected along the main axis of the face; `s.y` is the axis the grain runs along.
 const GLSL_COLOR=`
  rmBump=vec3(0.);rmRough=-1.;rmMetal=0.;rmSheen=0.;
  int rmK=int(rmSurf.x+.5)-1;
  if(rmK>=0&&rmReady>.5){
   vec4 A=rmA[rmK];vec3 B=rmB[rmK],a=abs(rmNor);
   int n=a.x>a.y&&a.x>a.z?0:a.y>a.z?1:2,g=int(rmSurf.y+.5);if(g==n)g=n==1?0:1;int o=3-n-g;
   vec2 q=(vec2(rmPos[o],rmPos[g])+rmSurf.zw*.137)*A.x;
   vec4 t=texture(rmTex,vec3(q,B.z));
   // A second, large reading hides the repeat and lays wear over big faces.
   float far=texture(rmTex,vec3(q.yx*.23+.37,B.z)).r;
   diffuseColor.rgb*=max(.12,1.+(t.r-.5)*2.*B.x+(far-.5)*.7*B.x);
   vec3 e=vec3(0.),f=vec3(0.);e[o]=1.;f[g]=1.;
   rmBump=(e*(t.g-.5)+f*(t.b-.5))*2.*A.w;
   rmRough=clamp(mix(.6,t.a,.8)*A.y*(1.+(far-.5)*.5),.12,1.);rmMetal=A.z;rmSheen=B.y;
  }`;
 function finish(mat){
  if(!browser||mat.userData.rooms)return mat;mat.userData.rooms=true;
  const prev=mat.onBeforeCompile;
  mat.onBeforeCompile=function(s,r){
   prev.call(this,s,r);Object.assign(s.uniforms,U);
   s.vertexShader='attribute vec4 surf;varying vec3 rmPos,rmNor;flat varying vec4 rmSurf;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n rmPos=position;rmNor=normal;rmSurf=surf;');
   s.fragmentShader=GLSL_IN+s.fragmentShader
    .replace('#include <color_fragment>','#include <color_fragment>'+GLSL_COLOR)
    .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n if(rmRough>0.)roughnessFactor=rmRough;')
    .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\n metalnessFactor=max(metalnessFactor,rmMetal);')
    .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n normal=normalize(normal+normalMatrix*rmBump);')
    .replace('#include <opaque_fragment>',`{float rim=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),3.);outgoingLight+=diffuse*(rmSky+totalDiffuse*.5)*rmSheen*(.35+1.6*rim)*(1.4-roughnessFactor);}
 #include <opaque_fragment>`);
  };
  const key=mat.customProgramCacheKey;mat.customProgramCacheKey=function(){return key.call(this)+'|room';};
  return mat;
 }
 // Object space, seen along the main axis of the face; follows bones and instances.
 function wrap(mat,kind,{size,depth=1,tone=1}={}){
  const k=KIND[kind]-1;if(!browser||!(k>=0)||mat.userData.rooms)return mat;mat.userData.rooms=true;
  const f=n=>n.toFixed(3),L=LAYERS[k],prev=mat.onBeforeCompile;
  mat.onBeforeCompile=function(s,r){
   prev.call(this,s,r);s.uniforms.rmTex=U.rmTex;s.uniforms.rmReady=U.rmReady;
   s.vertexShader='varying vec3 rmPos,rmNor;varying mat3 rmTurn;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    rmPos=position;rmNor=normal;rmTurn=normalMatrix;
    #ifdef USE_INSTANCING
     mat3 rmI=mat3(instanceMatrix);vec3 rmS=vec3(length(rmI[0]),length(rmI[1]),length(rmI[2]));rmPos*=rmS;rmTurn=rmTurn*mat3(rmI[0]/rmS.x,rmI[1]/rmS.y,rmI[2]/rmS.z);
    #endif
    #ifdef USE_SKINNING
     rmTurn=rmTurn*mat3(skinMatrix);
    #endif`);
   s.fragmentShader='precision highp sampler2DArray;uniform sampler2DArray rmTex;uniform float rmReady;varying vec3 rmPos,rmNor;varying mat3 rmTurn;vec3 rmBump;float rmRough;\n'+s.fragmentShader
    .replace('#include <color_fragment>',`#include <color_fragment>
     rmBump=vec3(0.);rmRough=.8;
     if(rmReady>.5){
      vec3 a=abs(rmNor);vec2 q=a.x>a.y&&a.x>a.z?rmPos.zy:a.y>a.z?rmPos.xz:rmPos.xy;
      vec4 t=texture(rmTex,vec3(q/${f(size||L[1])},${f(Math.min(k,L[0]==='glaze'?10:11))}));float far=texture(rmTex,vec3(q.yx*.23/${f(size||L[1])}+.37,${f(Math.min(k,L[0]==='glaze'?10:11))})).r;
      diffuseColor.rgb*=max(.12,1.+((t.r-.5)*2.+(far-.5)*.7)*${f(L[5]*tone)});vec2 b=(t.gb-.5)*${f(2*L[4]*depth)};
      rmBump=a.x>a.y&&a.x>a.z?vec3(0.,b.y,b.x):a.y>a.z?vec3(b.x,0.,b.y):vec3(b.x,b.y,0.);rmRough=mix(.6,t.a,.8)*(1.+(far-.5)*.5);
     }`)
    .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=clamp(roughnessFactor*rmRough*1.5,.12,1.);')
    .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n normal=normalize(normal+rmTurn*rmBump);');
  };
  const key=mat.customProgramCacheKey;mat.customProgramCacheKey=function(){return key.call(this)+'|wrap'+[kind,size,depth,tone];};
  return mat;
 }
 // ---------- things ----------
 const bin=(s,A)=>new A(Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer),raw=new Map(),mats=[];
 function read(name){
  if(!raw.has(name)){const d=D.items[name];raw.set(name,{k:d.k,b:d.b,p:bin(d.p,Int16Array),n:bin(d.n,Int8Array),u:bin(d.u,Uint16Array),i:bin(d.i,Uint16Array),s:1/d.s});}
  return raw.get(name);
 }
 function material(k){
  if(!mats[k]){
   const map=new T.Texture();map.colorSpace=T.SRGBColorSpace;map.flipY=false;map.premultiplyAlpha=false;map.anisotropy=4;
   if(browser){const im=new Image();im.src=D.pics[k];im.decode().catch(()=>{}).then(()=>{map.image=im;map.needsUpdate=true;});}
   const m=mats[k]=new T.MeshStandardMaterial({map,vertexColors:true,roughness:1,side:T.DoubleSide});
   m.color.setScalar(1.35);
   // The alpha of the picture is its roughness.
   m.onBeforeCompile=s=>{Object.assign(s.uniforms,{rmSky:U.rmSky});s.fragmentShader='uniform vec3 rmSky;\n'+s.fragmentShader
    .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(diffuseColor.a,.18,1.);diffuseColor.a=1.;')
    .replace('#include <opaque_fragment>','{float rim=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),3.);outgoingLight+=(rmSky+totalDiffuse*.5)*(.03+.12*rim)*(1.1-roughnessFactor);}\n#include <opaque_fragment>');};if(typeof Glow!=='undefined')Glow.lit(m);
  }
  return mats[k];
 }
 const has=name=>!!D?.items[name];
 // Size of a thing: [x0,y0,z0,x1,y1,z1].
 const bounds=name=>D?.items[name]?.b;
 function set(list,shadow=true){
  const out=[];if(!D)return out;
  const by=D.pics.map(()=>[]),M=new T.Matrix4(),R=new T.Matrix3(),Q=new T.Quaternion(),E=new T.Euler(),P=new T.Vector3(),S=new T.Vector3(),C=new T.Color();
  for(const q of list)if(has(q[0]))by[D.items[q[0]].k].push(q);
  by.forEach((all,k)=>{
   if(!all.length)return;
   let nv=0,ni=0;for(const q of all){const r=read(q[0]);nv+=r.p.length/3;ni+=r.i.length;}
   const p=new Float32Array(nv*3),n=new Int8Array(nv*4),u=new Uint16Array(nv*2),c=new Uint8Array(nv*4),I=nv>65535?new Uint32Array(ni):new Uint16Array(ni);let a=0,b=0;
   for(const [name,x,y,z,yaw=0,s=1,tilt=0,roll=0,tint=0xffffff] of all){
    const r=read(name),m=r.p.length/3;M.compose(P.set(x,y,z),Q.setFromEuler(E.set(tilt,yaw,roll,'YXZ')),S.setScalar(s*r.s));const e=M.elements;R.setFromMatrix4(M.makeRotationFromQuaternion(Q));const w=R.elements,g=s*r.s;
    C.set(tint);const cr=C.r*255,cg=C.g*255,cb=C.b*255;
    for(let i=0;i<m;i++){
     const X=r.p[i*3]*g,Y=r.p[i*3+1]*g,Z=r.p[i*3+2]*g,o=(a+i)*3,f=(a+i)*4;
     p[o]=w[0]*X+w[3]*Y+w[6]*Z+x;p[o+1]=w[1]*X+w[4]*Y+w[7]*Z+y;p[o+2]=w[2]*X+w[5]*Y+w[8]*Z+z;
     const A=r.n[i*3],B=r.n[i*3+1],N=r.n[i*3+2];n[f]=w[0]*A+w[3]*B+w[6]*N;n[f+1]=w[1]*A+w[4]*B+w[7]*N;n[f+2]=w[2]*A+w[5]*B+w[8]*N;
     c[f]=cr;c[f+1]=cg;c[f+2]=cb;c[f+3]=255;
    }
    u.set(r.u,a*2);for(let i=0;i<r.i.length;i++)I[b+i]=r.i[i]+a;a+=m;b+=r.i.length;
   }
   const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('normal',new T.BufferAttribute(n,4,true));g.setAttribute('uv',new T.BufferAttribute(u,2,true));g.setAttribute('color',new T.BufferAttribute(c,4,true));g.setIndex(new T.BufferAttribute(I,1));g.computeBoundingSphere();
   const m=new T.Mesh(g,material(k));m.castShadow=shadow;m.receiveShadow=true;out.push(m);
  });
  return out;
 }
 // ---------- a box with softened edges ----------
 const boxes=new Map(),FACES=[];
 for(let ax=0;ax<3;ax++)for(const s of [1,-1])FACES.push([ax,s]);
 function chamfer(w,h,d,r){
  r=Math.min(r,Math.min(w,h,d)*.3);const key=[w,h,d].map(v=>Math.round(v*500)).join()+'|'+Math.round(r*2000);if(boxes.has(key))return boxes.get(key);
  // Three vertices per corner, one for each face; the strips between them
  // blend the normals, so the edge reads as rounded.
  const H=[w/2,h/2,d/2],P=[],N=[],I=[],id=(x,y,z,ax)=>((x>0?4:0)+(y>0?2:0)+(z>0?1:0))*3+ax;
  for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1])for(let ax=0;ax<3;ax++){
   const s=[x,y,z];for(let q=0;q<3;q++){P.push(s[q]*(H[q]-(q===ax?0:r)));}for(let q=0;q<3;q++)N.push(q===ax?s[q]:0);
  }
  const at=i=>[P[i*3],P[i*3+1],P[i*3+2]],tri=(a,b,c)=>{const [A,B,C]=[at(a),at(b),at(c)],u=B.map((v,q)=>v-A[q]),v=C.map((k,q)=>k-A[q]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
   if(n[0]*(A[0]+B[0]+C[0])/w+n[1]*(A[1]+B[1]+C[1])/h+n[2]*(A[2]+B[2]+C[2])/d<0)I.push(a,c,b);else I.push(a,b,c);};
  for(const [ax,s] of FACES){const c=[];for(const a of [-1,1])for(const b of [-1,1]){const v=[0,0,0];v[ax]=s;v[(ax+1)%3]=a;v[(ax+2)%3]=b;c.push(id(...v,ax));}tri(c[0],c[1],c[2]);tri(c[1],c[3],c[2]);}
  for(let e=0;e<3;e++){const f=(e+1)%3,g=(e+2)%3;for(const a of [-1,1])for(const b of [-1,1]){const v=[0,0,0],q=[0,0,0];v[f]=q[f]=a;v[g]=q[g]=b;v[e]=-1;q[e]=1;tri(id(...v,f),id(...v,g),id(...q,f));tri(id(...v,g),id(...q,g),id(...q,f));}}
  for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1])tri(id(x,y,z,0),id(x,y,z,1),id(x,y,z,2));
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(N,3));g.setIndex(I);boxes.set(key,g);return g;
 }
 // ---------- a stuffed cushion, a hanging garment, a turned shape ----------
 function puff(n=4,edge=.14){
  const g=new T.BoxGeometry(1,1,1,n,n,n),a=g.attributes.position,b=g.attributes.normal,p=new T.Vector3(),c=new T.Vector3(),k=.5-edge;
  for(let i=0;i<a.count;i++){p.fromBufferAttribute(a,i);c.copy(p).clampScalar(-k,k);p.sub(c).normalize();b.setXYZ(i,p.x,p.y,p.z);p.multiplyScalar(edge).add(c);a.setXYZ(i,p.x,p.y,p.z);}
  return g;
 }
 // Cloth with folds: wave(x,y,z) moves points of a finely cut cushion.
 function cloth(nx,ny,nz,wave){
  const g=new T.BoxGeometry(1,1,1,nx,ny,nz),a=g.attributes.position,p=new T.Vector3();
  for(let i=0;i<a.count;i++){p.fromBufferAttribute(a,i);const q=wave(p.x,p.y,p.z);a.setXYZ(i,q[0],q[1],q[2]);}
  // Normals smooth across the seams of the box.
  g.computeVertexNormals();const n=g.attributes.normal,by=new Map();
  for(let i=0;i<a.count;i++){const k=[a.getX(i),a.getY(i),a.getZ(i)].map(v=>Math.round(v*400)).join();if(!by.has(k))by.set(k,[]);by.get(k).push(i);}
  for(const l of by.values()){p.set(0,0,0);for(const i of l)p.add(new T.Vector3().fromBufferAttribute(n,i));p.normalize();for(const i of l)n.setXYZ(i,p.x,p.y,p.z);}
  return g;
 }
 // Blanket over a bed (unit box, y up): heavy folds, hangs down at the sides.
 const quilt=cloth(18,2,22,(x,y,z)=>{
  const f=.16*Math.sin(x*7+z*5+Math.sin(z*9)*1.3)+.12*Math.sin(z*15-x*6)+.07*Math.sin(x*21+z*17),edge=Math.max(0,Math.abs(x)-.4)*10+Math.max(0,z-.42)*8;
  return [x*(1+.02*Math.sin(z*23)),y*(1-.2*edge)+(y>0?f*(1-edge*.6):0)-Math.min(1.2,edge)*.5,z*(1+.015*Math.sin(x*19))];
 });
 // A shirt or coat on a hanger: thin along x, shoulders on top, wavy hem.
 const garment=cloth(1,7,6,(x,y,z)=>{
  const t=y+.5,sh=t>.82?1-(t-.82)*3.2:1,w=(.78+.22*(1-t))*sh;
  return [x*(1+.5*Math.sin(z*11+t*2)*(1-t))+.35*Math.sin(z*9+t*3)*(1-t),y+(t<.05?.02*Math.sin(z*14):0),z*w];
 });
 const lathe=(pts,n=20)=>new T.LatheGeometry(pts.map(q=>new T.Vector2(q[0],q[1])),n);
 // ---------- flat marks: blood, paper, glass, dirt ----------
 const MARK={pool:0,drag:1,drops:2,steps:3,papers:4,glass:5,dirt:6,leaves:7},WET={0:.22,1:.35,2:.3,3:.5,4:.85,5:.12,6:.95,7:.9};
 let markMat=null;
 function marks(){
  if(markMat)return markMat;
  const map=new T.Texture();map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;map.premultiplyAlpha=false;
  if(browser){const im=new Image();im.src='assets/textures/marks.webp';im.decode().catch(()=>{}).then(()=>{map.image=im;map.needsUpdate=true;});}
  markMat=new T.MeshStandardMaterial({map,vertexColors:true,transparent:true,depthWrite:false,roughness:1,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  // The red channel of the vertex colour carries the roughness.
  markMat.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>','').replace('#include <roughnessmap_fragment>','float roughnessFactor=vColor.r;');};if(typeof Glow!=='undefined')Glow.lit(markMat);
  return markMat;
 }
 function stains(list){ // [kind,x,y,z,size,yaw,onWall]
  if(!list.length||!browser)return [];
  const P=[],N=[],U2=[],C=[],I=[];
  for(const [kind,x,y,z,size=1,yaw=0,wall=0] of list){
   const m=MARK[kind],o=P.length/3,c=Math.cos(yaw),s=Math.sin(yaw),h=size/2;
   for(const [a,b] of [[-1,-1],[-1,1],[1,1],[1,-1]]){
    if(wall){P.push(x+a*h*c,y-b*h,z-a*h*s);N.push(s,0,c);}else{P.push(x+(a*c+b*s)*h,y,z+(b*c-a*s)*h);N.push(0,1,0);}
    U2.push((m%4+(a+1)/2)/4,1-((m>>2)+(b+1)/2)/2);C.push(WET[m],0,0);
   }
   I.push(o,o+1,o+2,o,o+2,o+3);
  }
  const g=new T.BufferGeometry();for(const [k,a,n] of [['position',P,3],['normal',N,3],['uv',U2,2],['color',C,3]])g.setAttribute(k,new T.Float32BufferAttribute(a,n));g.setIndex(I);g.computeBoundingSphere();
  const m=new T.Mesh(g,marks());m.receiveShadow=true;m.renderOrder=1;return [m];
 }
 // ---------- screens that are still on ----------
 const clock={value:0},bright={value:1};
 const screenMat=!browser?null:new T.ShaderMaterial({uniforms:{t:clock,k:bright},
  vertexShader:'attribute vec2 look;varying vec2 q;flat varying vec2 w;void main(){q=uv;w=look;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`uniform float t,k;varying vec2 q;flat varying vec2 w;
   float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.55);}
   void main(){vec3 c;float f=floor(t*14.),s=w.y*17.;
    if(w.x<.5){float n=h(floor(q*vec2(96.,64.))+f+s);float roll=smoothstep(.0,.08,abs(fract(q.y+t*.21+s)-.5));c=vec3(.42,.5,.6)*(.2+.9*n)*(.45+.55*roll);}
    else if(w.x<1.5){c=mix(vec3(.02,.06,.36),vec3(.05,.16,.6),q.y);float line=step(.42,q.y)*step(q.y,.56)*step(.18,q.x)*step(q.x,.82);c+=line*vec3(.75)*step(.35,h(floor(vec2(q.x*44.,q.y*22.))))*step(.25,fract(t*.45+s));}
    else if(w.x<2.5){float i=floor(q.x*7.);c=vec3(mod(floor(i/2.),2.)<.5?1.:.05,i<4.?1.:.05,mod(i,2.)<.5?1.:.05)*.5;c=mix(c,vec3(.03),step(q.y,.27));if(q.y>.42&&q.y<.6&&abs(q.x-.5)<.34)c=vec3(.7,.05,.03)*(.55+.45*step(.4,fract(t*.8)));}
    else if(w.x<3.5){float flick=.72+.28*h(vec2(f,s)),g=h(q*311.+f);float d=length((q-.5)*vec2(1.7,1.));c=vec3(.62,.68,.78)*flick*(.75-.45*d)+.06*g;float x=fract(h(vec2(f,3.)));c+=.35*smoothstep(.004,.0,abs(q.x-x))*step(.6,h(vec2(f,9.)));vec2 r=(q-.5)*vec2(3.2,1.);float a=abs(length(r)-.31);c=mix(c,vec3(.1),.6*smoothstep(.012,.004,a));c=mix(c,vec3(.12),.6*max(smoothstep(.006,.002,abs(r.x)),smoothstep(.006,.002,abs(r.y))));}
    else c=vec3(.012,.016,.022)+.05*pow(q.y,3.);
    c*=.9+.1*sin(q.y*260.);vec2 e=smoothstep(vec2(0.),vec2(.05),q)*smoothstep(vec2(0.),vec2(.05),1.-q);c*=.25+.75*e.x*e.y;
    gl_FragColor=vec4(c*k*1.5,1.);
    #include <colorspace_fragment>
   }`,toneMapped:false});
 const LOOK={noise:0,blue:1,alert:2,film:3,off:4};
 function screens(list){ // [look,x,y,z,w,h,yaw]: faces +z at yaw 0
  if(!list.length||!screenMat)return [];
  const P=[],V2=[],L=[],I=[];
  list.forEach(([look,x,y,z,w,h,yaw=0],i)=>{const o=P.length/3,c=Math.cos(yaw),s=Math.sin(yaw);
   for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]){P.push(x+a*w/2*c,y+b*h/2,z-a*w/2*s);V2.push((a+1)/2,(b+1)/2);L.push(LOOK[look],(i*.618)%1);}I.push(o,o+1,o+2,o,o+2,o+3);});
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('uv',new T.Float32BufferAttribute(V2,2));g.setAttribute('look',new T.Float32BufferAttribute(L,2));g.setIndex(I);g.computeBoundingSphere();
  return [new T.Mesh(g,screenMat)];
 }
 // ---------- dust in the lamp light, tired neon ----------
 const flicker=[];let dust=null,seeds=null;
 function frame(dt,time,view,x,z){
  if(!browser)return;
  const room=view.county.openHouse;clock.value=time%600;bright.value=Math.max(typeof Daycycle!=='undefined'?Daycycle.exposure:1,.45);
  if(room)for(const [m,base,i] of flicker){const n=Math.sin(time*(1.1+i*.3)+i*4)+Math.sin(time*(2.3+i*.17)+i),off=n>1.45&&Math.sin(time*61+i)>-.2;m.userData.dim=off?.16:1;m.color.setScalar(base*m.userData.dim*Math.max(bright.value,.5));}
  if(!room){if(dust)dust.visible=false;return;}
  if(!dust){
   const n=view.low?26:64;seeds=Array.from({length:n},()=>[Math.random(),Math.random(),Math.random(),Math.random()*6.28]);
   const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(new Float32Array(n*3),3));g.setAttribute('color',new T.BufferAttribute(new Float32Array(n*3),3));
   dust=new T.Points(g,new T.PointsMaterial({size:1.7,sizeAttenuation:false,vertexColors:true,transparent:true,opacity:.5,depthWrite:false,blending:T.AdditiveBlending,fog:false}));dust.frustumCulled=false;view.scene.add(dust);
  }
  dust.visible=true;const p=dust.geometry.attributes.position,c=dust.geometry.attributes.color,w=room.hall?7:Math.min(4.6,room.hw||4.6),d=room.hall?7:3.7,cx=room.hall?x:room.x,cz=room.hall?z:room.z;
  seeds.forEach((s,i)=>{
   const wrap=v=>v-Math.floor(v),a=cx+(wrap(s[0]+Math.sin(time*.09+s[3])*.06-(room.hall?cx/(2*w):0))*2-1)*w,h=wrap(s[1]-time*.012)*2.3+.15,b=cz+(wrap(s[2]+Math.cos(time*.07+s[3])*.06-(room.hall?cz/(2*d):0))*2-1)*d;
   p.setXYZ(i,a,room.floor+h,b);let k=0;for(const l of room.lamps){const q=(l.x-a)**2+(l.y-room.floor-h)**2+(l.z-b)**2;k+=1/(1+q*(room.hall?.5:1.6));}
   k=Math.min(1,k)*(.55+.45*Math.sin(time*.8+s[3]*3))*.5*bright.value;c.setXYZ(i,k,k*.82,k*.6);
  });
  p.needsUpdate=c.needsUpdate=true;
 }
 // Furniture of a home exists only while somebody is there (county.reveal).
 const open=[];
 function furnish(inside){
  const f=inside.userData.furnish;if(!f||inside.userData.filled)return;
  inside.userData.filled=f().map(m=>{inside.add(m);return m;});open.push(inside);
  while(open.length>3){const o=open.shift();for(const m of o.userData.filled){o.remove(m);m.geometry.dispose();}o.userData.filled=null;}
 }
 const pillow=puff(),stuffed=puff(4,.3);
 return {wrap,KIND,LAYERS,U,finish,set,has,bounds,chamfer,browser,puff,pillow,stuffed,quilt,garment,cloth,lathe,stains,screens,flicker,frame,furnish};
})();
