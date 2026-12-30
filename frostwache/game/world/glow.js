/* Glow: light that is worked out once per room and then only looked up.

   Every room gets a small map seen from above: the colour of its lamps with
   the shadows of walls and shelves, tired neon, red emergency lights, the
   cold light that falls in from outside, and how closed-in each spot is
   (dark corners, contact shadows). A material reads it with one or two
   texture fetches, whatever the number of lamps, so it costs a phone nothing.

   Glow.lit(mat, actor)   let a material receive the map of the open room
   Glow.open(room)        room: {x,z,hw,hd,glow:[…],sky:[…],level?}
      glow: {x,z,y,r,s,c:[r,g,b],k}   k 0 steady, 1 tired neon, 2 emergency
      sky:  {x,z,r,s}                 daylight or moonlight pools
   Glow.shafts(list)      visible light falling through windows and a dome
   Glow.mirror(mesh,y0)   its reflection in a polished floor (see there)
   Glow.neon              [material, strength] pairs that share the flicker */
var Glow=(()=>{
 'use strict';
 const T=THREE,browser=typeof WebGL2RenderingContext!=='undefined'&&typeof document!=='undefined'&&typeof document.createElement==='function';
 const blank=()=>{const t=new T.DataTexture(new Uint8Array(4),1,1);t.needsUpdate=true;return t;};
 const U={mlA:{value:blank()},mlB:{value:blank()},mlBox:{value:new T.Vector4(0,0,1,1)},mlOn:{value:new T.Vector4(1,1,1,0)},mlSky:{value:new T.Color()},mlDim:{value:0},mlMains:{value:1}};
 const GLSL=`
  uniform sampler2D mlA,mlB;uniform vec4 mlBox,mlOn;uniform vec3 mlSky;uniform float mlDim;varying vec3 mlW;
  vec3 mlLight(vec3 n,out float ao,out float open){
   ao=1.;open=1.;vec2 q=(mlW.xz+n.xz*.34-mlBox.xy)*mlBox.zw;
   if(mlOn.w<.01||any(lessThan(q,vec2(0.)))||any(greaterThan(q,vec2(1.))))return vec3(0.);
   vec4 a=texture2D(mlA,q),b=texture2D(mlB,q);ao=mix(1.,a.a,mlOn.w);a*=a;b*=b;open=mix(1.,.42+.7*min(b.b*3.,1.),mlDim*mlOn.w);
   return (a.rgb*mlOn.x+b.r*vec3(.8,.95,1.)*mlOn.y+b.g*vec3(1.,.055,.03)*mlOn.z+b.b*mlSky)*3.*mlOn.w*(.66+.34*n.y);
  }\n`;
 const done=new WeakSet();
 function lit(mat,actor=false){
  if(!browser||!mat||done.has(mat)||mat.isMeshBasicMaterial||mat.isShaderMaterial)return mat;done.add(mat);
  const prev=mat.onBeforeCompile,key=mat.customProgramCacheKey,old=prev===T.Material.prototype.onBeforeCompile?'':null;
  mat.onBeforeCompile=function(s,r){
   prev.call(this,s,r);if(s.fragmentShader.includes('mlLight'))return;Object.assign(s.uniforms,U);
   s.vertexShader='varying vec3 mlW;\n'+s.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
    {vec4 q=vec4(transformed,1.);
    #ifdef USE_INSTANCING
     q=instanceMatrix*q;
    #endif
    mlW=(modelMatrix*q).xyz;}`);
   s.fragmentShader=GLSL+s.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
    {float ao,open;vec3 n=inverseTransformDirection(normal,viewMatrix),L=mlLight(n,ao,open);reflectedLight.indirectDiffuse*=open;
    ${actor?'':'float k=max(n.y,.3);reflectedLight.indirectDiffuse*=mix(1.,ao,k);reflectedLight.directDiffuse*=mix(1.,ao,.5*k);L*=mix(1.,ao,.75*k);'}
    reflectedLight.indirectDiffuse+=L*material.diffuseColor;}`);
  };
  mat.customProgramCacheKey=function(){return (old??key.call(this))+'|glow'+(actor?1:0);};
  mat.needsUpdate=true;return mat;
 }
 // ---------- working the map out ----------
 const jobs=[];let current=null,fade=0;
 function* work(h){
  const cell=h.hall?.4:.16,W=h.hw??5.05,D=h.hd??4.06,x0=h.x-W,z0=h.z-D,nx=Math.ceil(2*W/cell),nz=Math.ceil(2*D/cell),n=nx*nz;
  const occ=new Uint8Array(n),lift=h.level?new Float32Array(n):null,seen=new Set();
  for(let i=Math.floor((x0-1)/20);i<=Math.floor((x0+2*W+1)/20);i++)for(let j=Math.floor((z0-1)/20);j<=Math.floor((z0+2*D+1)/20);j++)
   for(const o of county.bucket(i*20,j*20,false)?.solid||[]){
    if(seen.has(o)||o.rail||o.ride)continue;seen.add(o);
    const tall=o.tall??(Math.min(o.w,o.d)<.13&&Math.max(o.w,o.d)>.5)?2:1;
    const a0=Math.max(0,Math.round((o.x-o.w-x0)/cell)),a1=Math.min(nx,Math.max(a0+1,Math.round((o.x+o.w-x0)/cell))),b0=Math.max(0,Math.round((o.z-o.d-z0)/cell)),b1=Math.min(nz,Math.max(b0+1,Math.round((o.z+o.d-z0)/cell)));
    for(let b=b0;b<b1;b++)for(let a=a0;a<a1;a++)occ[b*nx+a]=Math.max(occ[b*nx+a],tall);
   }
  yield;
  if(lift)for(let b=0;b<nz;b++)for(let a=0;a<nx;a++)lift[b*nx+a]=h.level(x0+(a+.5)*cell,z0+(b+.5)*cell);
  const F=Array.from({length:6},()=>new Float32Array(n));
  for(const l of h.glow||[]){
   const r=l.r,s=l.s??1,c=l.c||[1,.7,.4],lv=lift?h.level(l.x,l.z):0,lx=(l.x-x0)/cell,lz=(l.z-z0)/cell;
   for(let b=Math.max(0,Math.floor(lz-r/cell));b<Math.min(nz,lz+r/cell);b++)for(let a=Math.max(0,Math.floor(lx-r/cell));a<Math.min(nx,lx+r/cell);a++){
    const dx=(a+.5-lx)*cell,dz=(b+.5-lz)*cell,d=Math.hypot(dx,dz);if(d>=r)continue;
    let f=(1-(d/r)**2)**2/(1+d*d*.16);const i=b*nx+a;
    if(lift){const e=lift[i]-lv;if(e>2)f*=.1;else if(e<-2)f*=.5;}
    // Three rays towards the lamp: hard walls, soft edges.
    let clear=0;for(let k=-1;k<2;k++){
     const tx=lx+k*.8*(Math.abs(dz)>Math.abs(dx)?1:0),tz=lz+k*.8*(Math.abs(dz)>Math.abs(dx)?0:1),m=Math.ceil(Math.hypot(tx-a-.5,tz-b-.5)/.8);let open=1,out=occ[i]!==2;
     for(let q=1;q<m;q++){const v=occ[Math.min(nz-1,Math.max(0,Math.floor(b+.5+(tz-b-.5)*q/m)))*nx+Math.min(nx-1,Math.max(0,Math.floor(a+.5+(tx-a-.5)*q/m)))];if(v!==2)out=true;else if(out){open=0;break;}}
     clear+=open;
    }
    f*=s*clear/3;if(!f)continue;
    if(l.k===1)F[3][i]+=f;else if(l.k===2)F[4][i]+=f;else{F[0][i]+=f*c[0];F[1][i]+=f*c[1];F[2][i]+=f*c[2];}
   }
   yield;
  }
  for(const l of h.sky||[])for(let b=0;b<nz;b++){const dz=z0+(b+.5)*cell-l.z;if(Math.abs(dz)<l.r)for(let a=0;a<nx;a++){const d=Math.hypot(x0+(a+.5)*cell-l.x,dz)/l.r;if(d<1)F[5][b*nx+a]+=l.s*(1-d*d)**2;}}
  yield;
  // Two box blurs of what stands around: contact shadows and dark corners.
  const blur=(src,r)=>{const t=new Float32Array(n),o=new Float32Array(n),w=2*r+1;
   for(let b=0;b<nz;b++){
    for(let a=0;a<nx;a++){let q=0;for(let k=-r;k<=r;k++){const e=a+k;q+=e<0||e>=nx?1:src[b*nx+e];}t[b*nx+a]=q/w;}}
   for(let a=0;a<nx;a++)for(let b=0;b<nz;b++){let q=0;for(let k=-r;k<=r;k++){const e=b+k;q+=e<0||e>=nz?1:t[e*nx+a];}o[b*nx+a]=q/w;}
   return o;};
  const mass=new Float32Array(n);for(let i=0;i<n;i++)mass[i]=occ[i]===2?1:occ[i]?.75:0;
  const near=blur(mass,Math.max(1,Math.round(.36/cell)));yield;const wide=blur(mass,Math.round(1.3/cell));yield;
  const A=new Uint8Array(n*4),B=new Uint8Array(n*4),enc=v=>Math.min(255,Math.sqrt(v/3)*255);
  for(let i=0;i<n;i++){
   A[i*4]=enc(F[0][i]);A[i*4+1]=enc(F[1][i]);A[i*4+2]=enc(F[2][i]);A[i*4+3]=255*(occ[i]?.86:Math.max(.2,1-.85*near[i]-.75*wide[i]));
   B[i*4]=enc(F[3][i]);B[i*4+1]=enc(F[4][i]);B[i*4+2]=enc(F[5][i]);B[i*4+3]=255;
  }
  const tex=d=>{const t=new T.DataTexture(d,nx,nz);t.minFilter=t.magFilter=T.LinearFilter;t.needsUpdate=true;return t;};
  h.map={A:tex(A),B:tex(B),box:[x0,z0,1/(nx*cell),1/(nz*cell)]};
 }
 // Start early (a hall in the distance), finish in slices of a few milliseconds.
 function prepare(h){if(browser&&!h.map&&!h.job&&(h.glow||h.sky)){h.job=work(h);jobs.push(h);}}
 function open(h){
  if(current===h)return;current=h;fade=0;U.mlOn.value.w=0;
  if(veil){veil.parent?.remove(veil);veil.traverse(m=>m.geometry?.dispose());veil=null;}
  if(!h)return;prepare(h);
  if(browser&&h.panes&&county.scene){veil=new T.Group();for(const m of [...shafts(h.panes),...cones(h.power==='dark'||h.power==='red'?[]:h.lamps.slice(0,2).map(l=>({x:l.x,y:l.y+.02,z:l.z,s:1})))])veil.add(m);county.scene.add(veil);}
  if(!h.hall&&h.job)while(!h.job.next().done);
 }
 // ---------- light you can see in the air ----------
 // Sheets swept from an opening along the rays of sun or moon.
 const beam={dir:{value:new T.Vector3(-.6,.6,-.5)},tint:{value:new T.Color()},t:{value:0}};
 let beamMat=null;
 function shafts(list){ // {x,y,z,w,h,yaw,n:[nx,nz],floor} a window, {x,y,z,r,floor} a round skylight
  if(!browser||!list.length)return [];
  const P=[],S=[],N=[],I=[];
  const sheet=(a,b,y,floor,n,s)=>{const o=P.length/3;for(const t of [0,1])for(const [p,k] of [[a,-1],[b,1]]){P.push(p[0],y,p[1]);S.push(k,t,y-floor,s);N.push(n[0],n[1]);}I.push(o,o+1,o+2,o+1,o+3,o+2);};
  for(const l of list){
   if(l.r)for(let i=0;i<13;i++){const v=(i-6)/6.6*l.r,h=Math.sqrt(l.r*l.r-v*v);sheet([l.x-h,l.z+v],[l.x+h,l.z+v],l.y,l.floor,[0,0],.3);sheet([l.x+v,l.z-h],[l.x+v,l.z+h],l.y,l.floor,[0,0],.3);}
   else{const c=Math.cos(l.yaw||0)*l.w/2,s=Math.sin(l.yaw||0)*l.w/2,m=l.h>1?5:4;for(let i=0;i<m;i++)sheet([l.x-c,l.z+s],[l.x+c,l.z-s],l.y+((i+.5)/m-.5)*l.h,l.floor,l.n,1);}
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('sheet',new T.Float32BufferAttribute(S,4));g.setAttribute('face',new T.Float32BufferAttribute(N,2));g.setIndex(I);
  beamMat??=new T.ShaderMaterial({uniforms:beam,transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,toneMapped:false,
   vertexShader:`attribute vec4 sheet;attribute vec2 face;uniform vec3 dir;varying vec4 q;varying vec3 w;
    void main(){float len=min(sheet.z/max(dir.y,.12),17.);vec3 p=position-dir*len*sheet.y;
     float on=dot(face,face)<.1?1.:smoothstep(.05,.45,dot(face,dir.xz));q=vec4(sheet.x,sheet.y,on*sheet.w,len);vec4 g=modelMatrix*vec4(p,1.);w=g.xyz;gl_Position=projectionMatrix*viewMatrix*g;}`,
   fragmentShader:`uniform vec3 tint;uniform float t;varying vec4 q;varying vec3 w;
    float h(vec3 p){return fract(sin(dot(p,vec3(12.98,78.23,37.7)))*43758.55);}
    float n(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
    void main(){float e=1.-q.x*q.x,a=e*e*smoothstep(0.,.06,q.y)*(1.-q.y*.82)*(1.-smoothstep(.86,1.,q.y))*q.z;
     a*=.35+.95*n(w*.55+vec3(t*.05,-t*.09,t*.03))*(.55+.9*n(w*2.3-vec3(0.,t*.12,0.)));
     gl_FragColor=vec4(tint*a,1.);
     #include <colorspace_fragment>
    }`});
  const m=new T.Mesh(g,beamMat);m.frustumCulled=false;m.renderOrder=4;return [m];
 }
 // The cone of a table lamp: a card that always faces the fixed camera.
 let coneMat=null,veil=null;
 function cones(list){ // {x,y,z,s}
  if(!browser||!list.length)return [];
  const P=[],Q2=[],I=[];list.forEach((l,i)=>{for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]){P.push(l.x,l.y,l.z);Q2.push(a,b,l.s||1);}I.push(i*4,i*4+1,i*4+2,i*4,i*4+2,i*4+3);});
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('card',new T.Float32BufferAttribute(Q2,3));g.setIndex(I);
  coneMat??=new T.ShaderMaterial({uniforms:{on:U.mlOn,mains:U.mlMains},transparent:true,depthWrite:false,depthTest:true,blending:T.AdditiveBlending,toneMapped:false,
   vertexShader:'attribute vec3 card;varying vec2 q;void main(){q=card.xy;vec4 p=viewMatrix*modelMatrix*vec4(position,1.);p.xy+=card.xy*card.z*1.15;p.z+=.45;gl_Position=projectionMatrix*p;}',
   fragmentShader:`uniform vec4 on;uniform float mains;varying vec2 q;void main(){float r=length(q),down=smoothstep(.1,-.04,q.y)*(1.-smoothstep(.55,1.05,abs(q.x)/(-q.y*.95+.16))),up=smoothstep(-.05,.1,q.y)*(1.-smoothstep(.5,1.05,abs(q.x)/(q.y*.6+.12)));
    float a=(down*.2+up*.13)*pow(max(0.,1.-r),1.5)+.05*pow(max(0.,1.-r),3.);gl_FragColor=vec4(vec3(1.,.62,.28)*a*mains*on.x,1.);}`});
  const m=new T.Mesh(g,coneMat);m.frustumCulled=false;m.renderOrder=4;return [m];
 }
 // ---------- a polished floor ----------
 // The camera never turns, so the mirror image of a fixed thing always lies on
 // the same tiles: a point at height h appears at (x+h, z+h). Glowing signs and
 // lamps are drawn a second time through that matrix, thin on the floor.
 function mirror(m,floor=.06,k=.3){
  if(!browser)return null;
  const c=m.material.clone();c.onBeforeCompile=()=>{};c.transparent=true;c.blending=T.AdditiveBlending;c.depthWrite=false;c.side=T.DoubleSide;c.userData={};c.polygonOffset=true;c.polygonOffsetFactor=-3;c.polygonOffsetUnits=-3;
  const r=new T.Mesh(m.geometry,c);m.updateMatrix();r.matrixAutoUpdate=false;
  r.matrix.set(1,1,0,-floor, 0,0,0,floor+.014, 0,1,1,-floor, 0,0,0,1).multiply(m.matrix);r.frustumCulled=false;r.renderOrder=1;
  c.userData.of=m.material;c.userData.k=k;copies.push(c);return r;
 }
 const copies=[],neon=[];
 // ---------- every frame ----------
 function frame(dt,time,view){
  if(!browser)return;
  const D=window.Daycycle,on=U.mlOn.value,exp=D?Math.max(D.exposure,.3):1;
  const end=performance.now()+(current?.hall?5:2.5);
  while(jobs.length&&performance.now()<end){const h=jobs[0];if(h.map||h.job.next().done)jobs.shift();}
  if(current?.map){
   const m=current.map;U.mlA.value=m.A;U.mlB.value=m.B;U.mlBox.value.set(...m.box);U.mlDim.value=current.dim??0;fade=Math.min(1,fade+dt*2.5);on.w=current.hall?fade:1;
  }else on.w=0;
  // Mains that come and go: mostly on, short stutters, now and then dark for a while.
  const s=Math.sin(time*.61)+Math.sin(time*1.37+2)+Math.sin(time*.23+1),stutter=s>1.55?(Math.sin(time*47)*Math.sin(time*31+1)>-.1?.12:.9):s<-2.05?.05:1;
  const f=stutter*(.96+.04*Math.sin(time*90));
  U.mlMains.value=!current?.power||current.power==='on'?1:current.power==='tired'?f:0;
  on.x=exp;on.y=current?.power==='off'?0:f*exp;on.z=(.62+.38*Math.sin(time*2.1))*exp*(current?.alarm??1);
  if(D){
   const k=D.keyIntensity;U.mlSky.value.setRGB(...D.keyColor).multiplyScalar(.1+.16*k).lerp(new T.Color(...D.skyColor).multiplyScalar(.5),.45);
   beam.dir.value.set(D.key.x,Math.max(D.key.y,.12),D.key.z).normalize();
   beam.tint.value.setRGB(...D.keyColor).multiplyScalar((.05+.045*Math.min(k,3))*(1-.45*D.daylight)*(1-.5*(window.Climate?Climate.now.fog:0)));beam.t.value=time%900;
  }
  for(const [m,b,k] of neon)m.color.setScalar(b*(k===2?on.z/exp:f)*Math.max(exp,.5));
  for(const c of copies)c.color.copy(c.userData.of.color).multiplyScalar(c.userData.k);
 }
 return {U,lit,open,prepare,shafts,cones,mirror,neon,frame,browser,get level(){return U.mlOn.value.w;}};
})();
