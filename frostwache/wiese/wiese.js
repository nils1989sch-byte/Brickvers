/* Testwiese: the world of STILL HERE without snow. A small place to judge the
   plants of TreeGen Studio (plants-data.js, grown by art/wiese) with our own
   camera, figure, cars and Three.js version. Separate from the game. */
(()=>{
'use strict';
const T=THREE,{sin,cos,abs,min,max,PI,hypot,floor,sqrt}=Math,TAU=PI*2,D=PLANTS_DATA,Q=new URLSearchParams(location.search);
const clamp=(v,a=0,b=1)=>min(b,max(a,v)),mix=(a,b,k)=>a+(b-a)*k,smooth=(a,b,v)=>{v=clamp((v-a)/(b-a));return v*v*(3-2*v);};
const seed=s=>()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
const rnd=seed(2071),HALF=46,touch=matchMedia('(pointer:coarse)').matches;
const hash=(i,j)=>{const s=sin(i*127.1+j*311.7)*43758.5453;return s-floor(s);};
const noise=(x,z)=>{const i=floor(x),j=floor(z),u=smooth(0,1,x-i),v=smooth(0,1,z-j);return mix(mix(hash(i,j),hash(i+1,j),u),mix(hash(i,j+1),hash(i+1,j+1),u),v);};
const fbm=(x,z)=>noise(x,z)*.55+noise(x*2.1+7,z*2.1+3)*.3+noise(x*4.3+1,z*4.3+9)*.15;

// ---------- lie of the land ----------
const ROAD=3.7,POND={x:15,z:-17,r:6.4},RUIN={x:-13,z:-12};
const roadZ=x=>3.2*sin(x*.055)+6;
const road=(x,z)=>abs(z-roadZ(x));
const pond=(x,z)=>hypot(x-POND.x,(z-POND.z)*1.25)+1.3*(fbm(x*.3+4,z*.3)-.5);
function ground(x,z){
 const flat=smooth(ROAD+.4,ROAD+6,road(x,z))*smooth(7,12,hypot(x-RUIN.x,z-RUIN.z));
 return flat*(1.7*(fbm(x*.055+3,z*.055)-.42)+.22*(fbm(x*.3,z*.3)-.5))+.1*smooth(ROAD+.5,ROAD-1.5,road(x,z))-1.25*smooth(POND.r+1,POND.r-2.6,pond(x,z));
}
const WATER=()=>-.42;

// ---------- renderer ----------
const renderer=new T.WebGLRenderer({antialias:!touch,powerPreference:'high-performance'});
document.body.prepend(renderer.domElement);
renderer.toneMapping=T.ACESFilmicToneMapping;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
const scene=new T.Scene(),camera=new T.OrthographicCamera(-16,16,10,-10,-70,205);
scene.fog=new T.Fog(0xb9cbb0,44,100);scene.background=new T.Color(0xa9bf9c);
const sun=new T.DirectionalLight(0xfff0d2,3),sky=new T.HemisphereLight(0xcfe3ff,0x6a7a45,1);
sun.castShadow=true;sun.shadow.mapSize.setScalar(touch?1536:3072);Object.assign(sun.shadow.camera,{left:-25,right:25,top:25,bottom:-25,near:1,far:130});sun.shadow.normalBias=.05;sun.shadow.bias=-.0003;sun.shadow.radius=3;
scene.add(sun,sun.target,sky);
const TIMES=[
 {name:'Mittag',dir:[-.5,1,.32],sun:0xffedcb,si:3.5,sky:0xc4d8f5,floor:0x55633a,hi:.95,fog:0xa5b596,ex:.86},
 {name:'Abend',dir:[-1,.42,.38],sun:0xffb673,si:5.2,sky:0xb9c0e2,floor:0x7a6547,hi:1.35,fog:0xc79f7a,ex:1.02},
 {name:'Morgen',dir:[.85,.5,-.62],sun:0xffd7a8,si:4.6,sky:0xcadcf0,floor:0x6f7a5c,hi:1.45,fog:0xc4d0c6,ex:1.04},
 {name:'Regentag',dir:[-.4,1,.3],sun:0xdfe8ee,si:.8,sky:0xc6d2da,floor:0x59643f,hi:2.1,fog:0x98a69c,ex:.9}];
const sunDir=new T.Vector3();
const pmrem=new T.PMREMGenerator(renderer);let env=null;
function daytime(k){
 const t=TIMES[k];sunDir.set(...t.dir).normalize();sun.color.set(t.sun);sun.intensity=t.si;sky.color.set(t.sky);sky.groundColor.set(t.floor);sky.intensity=t.hi;scene.fog.color.set(t.fog);scene.background.set(t.fog);renderer.toneMappingExposure=t.ex;
 const s=new T.Scene(),m=new T.ShaderMaterial({side:T.BackSide,uniforms:{a:{value:new T.Color(t.sky)},b:{value:new T.Color(t.floor)},d:{value:sunDir},c:{value:new T.Color(t.sun).multiplyScalar(t.si*2)}},vertexShader:'varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform vec3 a,b,c,d;varying vec3 v;void main(){vec3 n=normalize(v);gl_FragColor=vec4(mix(b*.5,a,smoothstep(-.1,.35,n.y))+c*smoothstep(.93,1.,dot(n,d)),1.);}'});
 s.add(new T.Mesh(new T.SphereGeometry(10,24,16),m));const old=env;env=pmrem.fromScene(s,.03);scene.environment=env.texture;old?.dispose();
 // The environment is only for gloss; the sky light already fills the shade.
 scene.traverse(o=>{if(o.isMesh)for(const q of [].concat(o.material))if(q.envMapIntensity!=null)q.envMapIntensity=q.userData.gloss??.35;});
 U.sunCol.value.set(t.sun).multiplyScalar(t.si/3.3);
}

// ---------- wind and steps ----------
const U={time:{value:0},wind:{value:1},feet:{value:new T.Vector4()},view:{value:new T.Vector4()},sunCol:{value:new T.Color()},sunV:{value:new T.Vector3()},ahead:{value:new T.Vector3()}};
const SWAY=`uniform float uTime,uWind;uniform vec4 uFeet;
vec3 sway(vec3 world,vec3 root,float up,float soft,float bend){
 float a=uTime*.9-dot(root.xz,vec2(.16,.11)),gust=.45+.55*sin(a)*sin(a*.37+1.3);
 vec2 dir=normalize(vec2(1.,.55));float k=soft*uWind;
 world.xz+=dir*k*up*(.35*gust+.11*sin(uTime*2.6+root.x*1.7+root.z));
 world.xyz+=k*.035*sin(uTime*vec3(5.1,6.3,4.7)+world.zxy*3.1)*min(up,1.);
 vec2 away=root.xz-uFeet.xz;float d=length(away),near=(1.-smoothstep(.25,.95,d))*step(abs(uFeet.y-root.y),1.2)*bend;
 world.xz+=away/max(d,.05)*near*up*.75;world.y-=near*up*.5;
 return world;}
`;
// kind: soft = how far the wind carries it, bend = whether the walker pushes it aside.
function alive(m,{soft=.05,bend=0,glow=0,see=false}={}){
 m.onBeforeCompile=s=>{
  Object.assign(s.uniforms,{uTime:U.time,uWind:U.wind,uFeet:U.feet,uSee:U.view,uSun:U.sunCol,uSunV:U.sunV,uAhead:U.ahead});
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\n'+SWAY+'varying vec3 vWorld;')
   .replace('#include <project_vertex>',`mat4 whole=modelMatrix;
#ifdef USE_INSTANCING
 whole=modelMatrix*instanceMatrix;
#endif
 vec4 atW=whole*vec4(transformed,1.);vec3 rootW=whole[3].xyz;float upW=max(0.,atW.y-rootW.y);
 atW.xyz=sway(atW.xyz,rootW,${soft>.1?'upW':'upW*upW*.12'},${soft.toFixed(3)},${bend.toFixed(2)});vWorld=atW.xyz;
 vec4 mvPosition=viewMatrix*atW;gl_Position=projectionMatrix*mvPosition;`)
   .replace('#include <worldpos_vertex>','#if defined(USE_ENVMAP)||defined(DISTANCE)||defined(USE_SHADOWMAP)||defined(USE_TRANSMISSION)||NUM_SPOT_LIGHT_COORDS>0\n vec4 worldPosition=atW;\n#endif');
  s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vWorld;uniform vec4 uSee;uniform vec3 uSun,uSunV,uAhead;')
   .replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>'+(see?`
 {vec3 q=vWorld-uSee.xyz;float ahead=dot(q,uAhead);vec3 side=q-uAhead*ahead;float g=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  if((1.-smoothstep(1.3,3.1,length(side)))*smoothstep(.7,2.,ahead)>g)discard;}`:''));
  if(m.alphaTest)s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\n{vec2 px=vMapUv*vec2(textureSize(map,0));float lod=.5*log2(max(1.,max(dot(dFdx(px),dFdx(px)),dot(dFdy(px),dFdy(px)))));diffuseColor.a*=1.+lod*.28;}');
  // Leaves let the light through from behind.
  if(glow)s.fragmentShader=s.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
 {float back=max(0.,-dot(normal,uSunV))*.8+.2;
 #if NUM_DIR_LIGHT_SHADOWS>0
  back*=.25+.75*getShadow(directionalShadowMap[0],directionalLightShadows[0].shadowMapSize,directionalLightShadows[0].shadowBias,directionalLightShadows[0].shadowRadius,vDirectionalShadowCoord[0]);
 #endif
  reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.05,1.12,.62)*uSun*back*${glow.toFixed(2)};}`);
 };
 m.customProgramCacheKey=()=>[soft,bend,glow,see].join();return m;
}
function shadowOf(map,o){const m=alive(new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map,alphaTest:map?.4:0,side:T.DoubleSide}),{...o,glow:0,see:false});return m;}

// ---------- plants ----------
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer,waits=[];
function picture(src,color){
 const t=new T.Texture();if(color)t.colorSpace=T.SRGBColorSpace;t.flipY=false;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;
 const im=new Image();im.src=src;waits.push(im.decode().then(()=>{t.image=im;t.needsUpdate=true;}));return t;
}
function shape(q){
 const g=new T.BufferGeometry(),span=(s,n,l,h)=>{const u=new Uint16Array(bytes(s)),o=new Float32Array(u.length);for(let i=0;i<u.length;i++)o[i]=l[i%n]+u[i]/65535*(h[i%n]-l[i%n]);return o;};
 g.setAttribute('position',new T.BufferAttribute(span(q.p,3,q.lo,q.hi),3));g.setAttribute('uv',new T.BufferAttribute(span(q.u,2,q.ul,q.uh),2));
 g.setAttribute('normal',new T.BufferAttribute(new Int8Array(bytes(q.no)),3,true));
 g.setAttribute('color',new T.BufferAttribute(Float32Array.from(new Uint8Array(bytes(q.c)),v=>v/255*q.cm),3));
 g.setIndex(new T.BufferAttribute(q.w?new Uint32Array(bytes(q.i)):new Uint16Array(bytes(q.i)),1));return g;
}
const TREES=new Set(['pine','pine2','spruce','fir','birch','maple','maplered','oak','dead','sapling']),BUSH=new Set(['blueberry','dogwood','ninebark','bramble']),HARD=new Set(['log','stump','rock','rock2','agaric']);
const kinds=new Map();
function kind(id){
 if(kinds.has(id))return kinds.get(id);
 const d=D[id],tree=TREES.has(id),bush=BUSH.has(id),hard=HARD.has(id),o={wood:{soft:tree?.022:bush?.05:0,see:tree},leaf:hard?{soft:0}:{soft:tree?.022:bush?.05:id.startsWith('ivy')?0:.16,bend:tree||id.startsWith('ivy')?0:bush?.35:1,glow:.42,see:tree}},mats={};
 for(const k in d.tex){
  const x=d.tex[k];if(!x.a)continue;const leaf=k==='leaf',map=picture(x.a,true),normalMap=x.n?picture(x.n):null;
  const m=new T.MeshStandardMaterial({map,normalMap,vertexColors:true,roughness:leaf?.72:.92,side:leaf?T.DoubleSide:T.FrontSide,alphaTest:leaf&&!hard?.43:0});
  if(normalMap)m.normalScale.set(.8,.8*(x.ns||1));if(leaf&&['pine','pine2','spruce','fir'].includes(id))m.color.setRGB(1.5,1.32,.92);alive(m,o[k]);mats[k]=[m,shadowOf(leaf&&!hard?map:null,o[k])];
 }
 const lods=d.lods.map(l=>Object.entries(l).filter(([k])=>mats[k]).map(([k,q])=>[k,shape(q)]));
 const all={id,d,mats,lods:hard&&lods[1]&&id.startsWith('rock')?[lods[1]]:tree||bush?lods:[lods[0]],at:[],tall:Math.max(...Object.values(d.lods[0]).map(q=>q.hi[1]))};kinds.set(id,all);return all;
}
const clumps=[],O=new T.Object3D(),solid=[],labels=[];
function plant(id,x,z,h,{yaw=rnd()*TAU,tilt=0,r=0,sink=0,tint=0}={}){
 if(id==='hair'||id==='bluestem'){clumps.push([x,z,h,id==='hair'?0:1]);return true;}
 const k=kind(id),s=h/k.tall;O.position.set(x,ground(x,z)-sink,z);O.rotation.set((rnd()-.5)*tilt,yaw,(rnd()-.5)*tilt);O.scale.set(s,id.startsWith('rock')?s*.72:s,s);O.updateMatrix();
 k.at.push({m:O.matrix.clone(),x,z,c:new T.Color().setHSL(.23+(rnd()-.5)*.1,tint?.25:.12,.93+(rnd()-.5)*.13)});if(r)solid.push([x,z,r]);return true;
}
const groups=[],ghost=new T.MeshBasicMaterial({colorWrite:false,depthWrite:false});
// Instances in squares of 14 m, so only what is near the view gets drawn.
function settle(){
 const CELL=14;
 for(const k of kinds.values()){
  const cells=new Map();for(const a of k.at){const c=floor(a.x/CELL)+','+floor(a.z/CELL);if(!cells.has(c))cells.set(c,[]);cells.get(c).push(a);}
  for(const list of cells.values()){
   const g={x:0,z:0,lods:[],big:TREES.has(k.id)?9:3};for(const a of list){g.x+=a.x/list.length;g.z+=a.z/list.length;}
   for(const parts of k.lods)g.lods.push(parts.map(([part,geo])=>{const m=new T.InstancedMesh(geo,k.mats[part][0],list.length);m.customDepthMaterial=k.mats[part][1];list.forEach((a,i)=>{m.setMatrixAt(i,a.m);m.setColorAt(i,a.c);});m.castShadow=!TREES.has(k.id)&&!['daisy','poppy','dandelion','susan'].includes(k.id);m.receiveShadow=true;m.frustumCulled=false;m.visible=false;scene.add(m);return m;}));
   // Trees throw the shadow of their light mesh: invisible to the eye, not to the sun.
   if(TREES.has(k.id)){g.shade=(k.lods[1]||k.lods[0]).map(([part,geo])=>{const m=new T.InstancedMesh(geo,ghost,list.length);m.customDepthMaterial=k.mats[part][1];list.forEach((a,i)=>m.setMatrixAt(i,a.m));m.castShadow=true;m.frustumCulled=false;m.visible=false;scene.add(m);return m;});}
   groups.push(g);
  }
 }
}
let far=false;
function cull(x,z){
 const w=camera.right,h=camera.top,reach=max(w,h*1.75);
 for(const g of groups){
  const dx=g.x-x,dz=g.z-z,sx=abs(dx-dz)*.707,sy=abs(dx+dz)*.408,on=sx<w+10+g.big&&sy<h+7+g.big&&hypot(dx,dz)<reach+16+g.big;
  const l=far&&g.lods[1]?1:0;g.lods.forEach((ms,i)=>{for(const m of ms)m.visible=on&&i===l;});if(g.shade)for(const m of g.shade)m.visible=on;
 }
 for(const g of blades)g.m.visible=abs((g.x-x)-(g.z-z))*.707<w+6&&abs((g.x-x)+(g.z-z))*.408<h+4;
}

// ---------- ground ----------
function canvas(n,draw){const c=document.createElement('canvas');c.width=c.height=n;draw(c.getContext('2d'),n);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;return t;}
function floorMesh(){
 const N=touch?150:220,g=new T.PlaneGeometry(HALF*2,HALF*2,N,N).rotateX(-PI/2),p=g.attributes.position;for(let i=0;i<p.count;i++)p.setY(i,ground(p.getX(i),p.getZ(i)));g.computeVertexNormals();
 const x=D.ground.tex.wood,map=picture(x.a,true),nm=picture(x.n);
 const tar=canvas(512,(c,n)=>{c.fillStyle='#4b4c4a';c.fillRect(0,0,n,n);const r=seed(5);for(let i=0;i<26000;i++){const v=40+r()*95|0;c.fillStyle=`rgba(${v},${v},${v-4},${.25+r()*.4})`;c.fillRect(r()*n,r()*n,1+r()*1.6,1+r()*1.6);}
  for(let i=0;i<16;i++){c.fillStyle=`rgba(${r()<.5?20:120},${r()<.5?22:118},${100*r()|0},.07)`;c.beginPath();c.ellipse(r()*n,r()*n,30+r()*70,20+r()*50,r()*3,0,TAU);c.fill();}});
 const m=new T.MeshStandardMaterial({map,normalMap:nm,roughness:.96});
 m.onBeforeCompile=s=>{
  Object.assign(s.uniforms,{tar:{value:tar}});
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>','#include <begin_vertex>\nvW=position;');
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
varying vec3 vW;uniform sampler2D tar;float gRoad,gWet;
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return vn(p)*.55+vn(p*2.1+7.)*.3+vn(p*4.3+3.)*.15;}
float crack(vec2 p){vec2 i=floor(p),f=fract(p);float a=9.,b=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),q=g+vec2(h2(i+g),h2(i+g+31.7))-f;float d=length(q);if(d<a){b=a;a=d;}else if(d<b)b=d;}return b-a;}`)
   .replace('#include <map_fragment>',`
 vec2 w=vW.xz;float big=fb(w*.13);
 vec3 a1=texture2D(map,w*.21).rgb,a2=texture2D(map,mat2(.8,.6,-.6,.8)*w*.083+.37).rgb;
 vec3 soil=pow(mix(a1,a2,.45),vec3(1.05))*mix(vec3(.55,.6,.48),vec3(.86,.8,.6),big);
 float dRoad=abs(w.y-(3.2*sin(w.x*.055)+6.)),ragged=${ROAD.toFixed(1)}+.75*(fb(w*.9)-.55)-.5*smoothstep(.62,.8,fb(w*.33+9.));
 gRoad=1.-smoothstep(ragged-.08,ragged+.06,dRoad);
 vec2 cp=w*.62+.5*vec2(fb(w*1.3),fb(w*1.3+20.));float c1=crack(cp),c2=crack(w*1.9+4.),old=smoothstep(.35,.7,fb(w*.21+3.));
 float gap=(1.-smoothstep(.012,.05,c1))*mix(.5,1.,old)+(1.-smoothstep(.01,.045,c2))*.65*smoothstep(.55,.72,fb(w*.27+31.));gap=clamp(gap,0.,1.);
 vec3 stone=vec3(dot(texture2D(tar,w*.36).rgb,vec3(.333)))*vec3(1.03,1.,.95)*mix(.75,1.2,fb(w*.5))*1.15;
 // What is left of the yellow lines.
 float line=(1.-smoothstep(.055,.075,abs(abs(w.y-(3.2*sin(w.x*.055)+6.))-.14)))*smoothstep(.3,.62,fb(w*2.3));stone=mix(stone,vec3(.62,.42,.08),line*.72);
 float moss=smoothstep(.52,.78,fb(w*.8+13.)+.25*smoothstep(1.6,3.6,dRoad));stone=mix(stone,vec3(.13,.17,.05)*(.6+.6*a1.g*2.),moss*.75);
 stone=mix(stone,soil*.42,gap);
 soil=mix(soil,soil*vec3(.62,.52,.42),(1.-smoothstep(0.,.8,dRoad-ragged))*.6);
 gWet=1.-smoothstep(-.42,-.1,vW.y);soil=mix(soil,soil*vec3(.36,.33,.26),gWet);
 diffuseColor.rgb*=mix(soil,stone,gRoad);`)
   .replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(mix(.97,.86,gRoad),.35,gWet);')
   .replace('#include <normal_fragment_maps>',`vec3 nT=texture2D(normalMap,w*.21).xyz*2.-1.;nT.xy*=mix(.8,.25,gRoad);normal=normalize(normal+(viewMatrix*vec4(nT.x,0.,-nT.y,0.)).xyz*.8);`);
 };
 const f=new T.Mesh(g,m);f.receiveShadow=true;scene.add(f);
 // Beyond the test ground.
 const o=new T.Mesh(new T.PlaneGeometry(500,500).rotateX(-PI/2),new T.MeshStandardMaterial({color:0x4d5d2c,roughness:1}));o.position.y=-1.4;scene.add(o);
}
let water;
function pondMesh(){
 const g=new T.CircleGeometry(POND.r+4,48).rotateX(-PI/2),m=new T.MeshStandardMaterial({color:0x18261c,roughness:.06,metalness:.0,transparent:true,opacity:.82});m.userData.gloss=1.5;
 m.onBeforeCompile=s=>{s.uniforms.uTime=U.time;s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>','#include <begin_vertex>\nvP=position.xz;');
  s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 vP;uniform float uTime;').replace('#include <normal_fragment_maps>','vec2 r=vec2(sin(vP.x*3.1+vP.y*1.7+uTime*1.1)+.6*sin(vP.x*7.3-vP.y*5.1-uTime*1.9),cos(vP.y*3.7-vP.x*1.3+uTime*.9)+.6*sin(vP.y*8.1+vP.x*4.3+uTime*1.6))*.022;normal=normalize(normal+(viewMatrix*vec4(r.x,0.,r.y,0.)).xyz);');};
 water=new T.Mesh(g,m);water.position.set(POND.x,WATER(),POND.z);water.receiveShadow=true;scene.add(water);
}

// ---------- grass ----------
const blades=[];let thick=Q.has('gras')?+Q.get('gras'):touch?1:2;
function lawn(){
 for(const b of blades){scene.remove(b.m);b.m.dispose();}blades.length=0;if(!thick)return;
 if(!lawn.geo){
  const P=[],N=[],C=[],I=[],r=seed(9),n=8,low=new T.Color(0x34491f),tip=new T.Color(0x86a04a),dry=new T.Color(0xb29b5c),c=new T.Color();
  for(let b=0;b<n;b++){
   const a=r()*TAU,u=cos(a),v=sin(a),d=r()*.17,x=cos(b*2.4)*d,z=sin(b*2.4)*d,h=.55+r()*.45,w=.016+r()*.011,lean=.12+r()*.34,k=P.length/3,t=r()<.2;
   for(let s=0;s<3;s++){const q=s/2,y=h*q*(1-.18*q*lean),out=lean*h*q*q,e=w*(1-q*.92);
    for(const m of s<2?[-1,1]:[0]){P.push(x+u*out-v*e*m,y,z+v*out+u*e*m);N.push(u*-.35+v*m*.3,1,v*-.35-u*m*.3);c.copy(low).lerp(t?dry:tip,q);const o=.45+.55*q;C.push(c.r*o,c.g*o,c.b*o);}}
   I.push(k,k+1,k+2,k+1,k+3,k+2,k+2,k+3,k+4);
  }
  const g=lawn.geo=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(N,3));g.setAttribute('color',new T.Float32BufferAttribute(C,3));g.setIndex(I);g.normalizeNormals();
  lawn.mat=alive(new T.MeshStandardMaterial({vertexColors:true,roughness:.8,side:T.DoubleSide}),{soft:.34,bend:1.25,glow:.3});
 }
 const CELL=6,per=[0,9,20,34][thick],r=seed(77),c=new T.Color();
 for(let i=-HALF;i<HALF;i+=CELL)for(let j=-HALF;j<HALF;j+=CELL){
  const list=[];
  for(let k=0;k<CELL*CELL*per;k++){
   const x=i+r()*CELL,z=j+r()*CELL,d=road(x,z),dw=pond(x,z),lush=fbm(x*.13+5,z*.13);
   // On the road it only grows where the tar has broken up.
   let keep=smooth(ROAD-.7,ROAD+.7,d)*(.35+.9*smooth(.28,.55,lush));if(d<ROAD&&fbm(x*.33+9,z*.33)>.57)keep=max(keep,.14);
   if(dw<POND.r-.4||inRuin(x,z)>.5)keep*=dw<POND.r-.4?0:.25;if(r()>keep)continue;
   const h=mix(.2,.62,smooth(.32,.68,lush))*(.7+.6*r())*mix(.55,1,smooth(ROAD,ROAD+2.2,d));
   O.position.set(x,ground(x,z)-.02,z);O.rotation.set(0,r()*TAU,0);O.scale.set(.75+.5*h+r()*.3,h,.75+.5*h+r()*.3);O.updateMatrix();
   const dryness=smooth(.45,.75,fbm(x*.09+40,z*.09))*.8;c.setRGB(mix(.92,1.5,dryness)*(.85+.3*r()),mix(1,1.12,dryness)*(.88+.22*r()),mix(.8,.95,dryness));list.push([O.matrix.clone(),c.clone()]);
  }
  // Tall tufts, some of them last year's straw.
  for(const [x,z,h,dry] of clumps)if(x>=i&&x<i+CELL&&z>=j&&z<j+CELL)for(let k=0;k<4;k++){const a=k*1.7+x,u=x+sin(a)*.1*k*.5,v=z+cos(a)*.1*k*.5;O.position.set(u,ground(u,v)-.02,v);O.rotation.set(0,a*3,0);O.scale.set(1.15,h*(1.25-.12*k),1.15);O.updateMatrix();c.setRGB(...(dry?[2.1,1.35,1.15]:[1.05,1.05,.95])).multiplyScalar(.85+.3*r());list.push([O.matrix.clone(),c.clone()]);}
  if(!list.length)continue;
  const m=new T.InstancedMesh(lawn.geo,lawn.mat,list.length);list.forEach((q,k)=>{m.setMatrixAt(k,q[0]);m.setColorAt(k,q[1]);});m.receiveShadow=true;m.frustumCulled=false;scene.add(m);blades.push({m,x:i+CELL/2,z:j+CELL/2});
 }
}

// ---------- the ruin, the cars ----------
const inRuin=(x,z)=>smooth(1.2,0,max(abs(x-RUIN.x)-6,abs(z-RUIN.z+3)-3));
function ruin(){
 const brick=canvas(512,(c,n)=>{const r=seed(8);c.fillStyle='#8d877a';c.fillRect(0,0,n,n);for(let j=0;j<16;j++)for(let i=-1;i<8;i++){const v=r(),x=i*64+(j%2)*32+2,y=j*32+2;c.fillStyle=`rgb(${112+v*46|0},${62+v*28|0},${46+v*22|0})`;c.fillRect(x,y,60,28);for(let k=0;k<26;k++){c.fillStyle=`rgba(${r()<.5?30:200},${r()<.5?24:170},${120*r()|0},.13)`;c.fillRect(x+r()*56,y+r()*24,2+r()*6,1+r()*3);}}
  // Plaster that still holds.
  for(let k=0;k<13;k++){c.fillStyle=`rgba(${188+r()*16|0},${180+r()*14|0},${160+r()*12|0},.93)`;c.beginPath();const x=r()*n,y=r()*n;for(let a=0;a<18;a++){const q=26+r()*42;c.lineTo(x+cos(a/18*TAU)*q*1.4,y+sin(a/18*TAU)*q);}c.fill();}
  for(let k=0;k<60;k++){c.fillStyle=`rgba(40,52,24,${r()*.12})`;c.beginPath();c.ellipse(r()*n,r()*n,8+r()*40,20+r()*60,0,0,TAU);c.fill();}});
 const m=new T.MeshStandardMaterial({map:brick,roughness:.95}),y=ground(RUIN.x,RUIN.z),g=new T.Group();
 for(const [x0,x1,y0,y1,z0,z1] of RUIN_BOXES){
  const b=new T.BoxGeometry(x1-x0,y1-y0,z1-z0),p=b.attributes.position,nn=b.attributes.normal,uv=b.attributes.uv;
  b.translate((x0+x1)/2,(y0+y1)/2,(z0+z1)/2);for(let i=0;i<p.count;i++)uv.setXY(i,(abs(nn.getX(i))>.5?p.getZ(i):p.getX(i))*.42,(abs(nn.getY(i))>.5?p.getZ(i):p.getY(i))*.42);
  const w=new T.Mesh(b,m);w.castShadow=w.receiveShadow=true;g.add(w);if(y0<1.6)walls.push([RUIN.x+x0,RUIN.x+x1,RUIN.z+z0,RUIN.z+z1]);
 }
 g.position.set(RUIN.x,y-.05,RUIN.z);scene.add(g);
 for(let i=0;i<46;i++){const a=.12+rnd()*.22,b=new T.Mesh(new T.BoxGeometry(a*1.7,a*.7,a),m);const x=RUIN.x-5+rnd()*11,z=RUIN.z+(rnd()<.6?.4+rnd()*1.6:-rnd()*5);b.position.set(x,ground(x,z)+a*.2,z);b.rotation.set(rnd(),rnd()*6,rnd()*.6);b.castShadow=b.receiveShadow=true;scene.add(b);}
 ivy('ivywall',RUIN.x,y-.05,RUIN.z,0);
}
const walls=[];
function ivy(id,x,y,z,yaw,tilt=0){const k=kind(id),[,g]=k.lods[0][0],m=new T.Mesh(g,k.mats.leaf[0]);k.mats.leaf[0].color.setRGB(1.05,1.3,.72);m.customDepthMaterial=k.mats.leaf[1];m.castShadow=m.receiveShadow=true;m.position.set(x,y,z);m.rotation.set(tilt,yaw,0);m.rotation.order='YXZ';scene.add(m);}
function car(name,x,z,yaw,tint){
 if(!Autos.D?.[name])return;const d=Autos.D[name],m=Autos.solo(name),y=ground(x,z)-.09;
 const q=m.material=m.material.clone();waits.push(new Promise(r=>{const f=()=>m.material.map.image||Autos.solo(name).material.map.image?(q.map=Autos.solo(name).material.map,q.needsUpdate=true,r()):setTimeout(f,40);f();}));
 q.color.set(tint).multiplyScalar(1.9);q.roughness=.7;q.metalness=.15;
 // Years outside: dust, rust and green from below.
 q.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vL,vNn;').replace('#include <begin_vertex>','#include <begin_vertex>\nvL=position;vNn=normal;');
  s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vL,vNn;float hh(vec3 p){p=fract(p*vec3(.1031,.1030,.0973)+.13);p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}float nn3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z);}')
   .replace('#include <map_fragment>',`#include <map_fragment>
 {float a=nn3(vL*3.)*.55+nn3(vL*8.)*.3+nn3(vL*21.)*.15,b=nn3(vL*6.+9.)*.6+nn3(vL*17.)*.4,low=1.-smoothstep(.2,.9,vL.y),top=smoothstep(.5,.95,vNn.y);
 float g=dot(diffuseColor.rgb,vec3(.3,.59,.11));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(g),.25);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.2,.18,.13),(.16+.22*top+.3*low)*(.4+.6*b));
 float rust=smoothstep(.6,.7,a+.12*low);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.065,.028)*(.6+.8*b),rust*.8);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.09,.12,.04),smoothstep(.5,.8,b)*(low*.75+top*.3));}`);};
 q.customProgramCacheKey=()=>'old car';
 m.position.set(x,y,z);m.rotation.y=yaw;scene.add(m);
 for(let k=-1;k<=1;k++)solid.push([x+sin(yaw)*k*d.hl*.62,z+cos(yaw)*k*d.hl*.62,d.hw+.15]);
 // Weeds hug the bodywork.
 for(let i=0;i<34;i++){const side=rnd()<.5?-1:1,a=(rnd()*2-1)*d.hl*1.05,b=side*(d.hw+rnd()*.35),end=rnd()<.25,u=end?b*rnd():b,v=end?side*(d.hl+rnd()*.4):a;const px=x+sin(yaw)*v+cos(yaw)*u,pz=z+cos(yaw)*v-sin(yaw)*u;plant(['hair','bluestem','hair','nettle','goldenrod','fern'][floor(rnd()*6)],px,pz,.35+rnd()*.5);}
 return {y,yaw};
}

// ---------- planting ----------
function garden(){
 const free=(x,z,r)=>solid.every(q=>hypot(q[0]-x,q[1]-z)>q[2]+r)&&road(x,z)>ROAD+r&&pond(x,z)>POND.r+r&&inRuin(x,z)<.01&&abs(x)<HALF-1&&abs(z)<HALF-1;
 const wood=(x,z)=>smooth(.42,.6,fbm(x*.07+11,z*.07+2)+.55*smooth(17,38,max(abs(x),abs(z)))-.22*smooth(14,5,road(x,z)));
 const tall={pine:[11,14],pine2:[12,15],spruce:[8,12],fir:[7,11],birch:[8,11],maple:[8,11],maplered:[7.5,10],oak:[9,12],dead:[7,10],sapling:[2.6,4.6]};
 const tree=(id,x,z)=>plant(id,x,z,mix(...tall[id],rnd()),{r:id==='sapling'?.16:.42,tilt:.05,sink:.06});
 // A few by hand near the start, the rest where the noise wants a wood.
 tree('oak',7.5,-4);tree('birch',-4,-3.5);tree('birch',-5.6,-5);tree('maplered',-9,-3);tree('dead',-1.5,17.5);tree('spruce',-18,14);
 for(let i=0,n=0;i<2600&&n<135;i++){
  const x=(rnd()*2-1)*(HALF-2),z=(rnd()*2-1)*(HALF-2);if(rnd()>wood(x,z)||!free(x,z,1.9)||z>roadZ(x)&&z-roadZ(x)<10+4*hash(floor(x/6),3))continue;
  const c=fbm(x*.05+60,z*.05),v=rnd(),id=v<.05?'dead':v<.15?'sapling':c>.5?['pine','spruce','fir','pine2','spruce'][floor(rnd()*5)]:['maple','oak','birch','maple','birch','maplered'][floor(rnd()*6)];tree(id,x,z);n++;
 }
 const shrub=(id,x,z)=>plant(id,x,z,{blueberry:.9,dogwood:1.7,ninebark:1.5,bramble:1}[id]*(.75+.5*rnd()),{sink:.05});
 for(let i=0,n=0;i<1500&&n<120;i++){const x=(rnd()*2-1)*HALF,z=(rnd()*2-1)*HALF,w=wood(x,z);if(!free(x,z,.7)||rnd()>.15+w*(1-w)*3)continue;shrub(['blueberry','dogwood','ninebark','bramble'][floor(rnd()*4)],x,z);n++;}
 // Flowers stand in drifts of one kind, as in a real meadow.
 const F={lupine:[.75,1],daisy:[.42,.6],susan:[.5,.75],fireweed:[.9,1.3],goldenrod:[.8,1.2],poppy:[.45,.65],dandelion:[.18,.28]},names=Object.keys(F);
 for(let i=0,n=0;i<900&&n<95;i++){
  const x=(rnd()*2-1)*(HALF-3),z=(rnd()*2-1)*(HALF-3);if(!free(x,z,.3)||rnd()<wood(x,z))continue;const id=names[floor(hash(floor(x/7),floor(z/7))*names.length*.999)],m=(7+floor(rnd()*17))/(id==='dandelion'?2:1),R=1+rnd()*2.4;n++;
  for(let k=0;k<m;k++){const a=rnd()*TAU,d=R*sqrt(rnd()),u=x+cos(a)*d,v=z+sin(a)*d;if(free(u,v,.05))plant(id,u,v,mix(...F[id],rnd()));}
 }
 for(let i=0,n=0;i<2600&&n<330;i++){const x=(rnd()*2-1)*HALF,z=(rnd()*2-1)*HALF;if(!free(x,z,.2)||rnd()>wood(x,z)*.9+.02)continue;plant(rnd()<.6?'fern':'bracken',x,z,.55+rnd()*.5);n++;}
 for(let i=0;i<330;i++){const x=(rnd()*2-1)*HALF,z=(rnd()*2-1)*HALF;if(free(x,z,.05))plant(['hair','bluestem','hair','bluestem','nettle'][floor(rnd()*5)],x,z,.6+rnd()*.55);}
 for(let i=0;i<150;i++){const x=(rnd()*2-1)*HALF,s=rnd()<.5?-1:1,z=roadZ(x)+s*(ROAD-.5+rnd()*1.3);if(solid.every(q=>hypot(q[0]-x,q[1]-z)>q[2]))plant(['hair','goldenrod','hair','daisy','bluestem'][floor(rnd()*5)],x,z,.25+rnd()*.5);}
 // Reeds around the pond.
 for(let i=0;i<190;i++){const a=rnd()*TAU,x=POND.x+cos(a)*(POND.r+1.4)*(.8+rnd()*.35),z=POND.z+sin(a)*(POND.r+1.4)/1.25*(.8+rnd()*.35),d=pond(x,z);if(d<POND.r-2.1||d>POND.r+1||cos(a-2.2)>.72)continue;plant(rnd()<.5?'reed':'cattail',x,z,1.1+rnd()*.9);}
 for(const [id,n,a,b,r] of [['log',9,.42,.6,0],['stump',11,.55,.95,.35],['rock',9,.8,1.7,.9],['rock2',13,.35,.9,.5],['agaric',34,.1,.2,0]])for(let i=0,k=0;i<400&&k<n;i++){const x=(rnd()*2-1)*(HALF-4),z=(rnd()*2-1)*(HALF-4);if(!free(x,z,1)||rnd()>.25+wood(x,z))continue;const h=mix(a,b,rnd());plant(id,x,z,h,{r,sink:id.startsWith('rock')?h*.2:.05,tilt:id.startsWith('rock')?.5:.1});k++;}
 for(let r=0;r<4;r++)for(let i=0;i<13;i++){const x=-32+i*.75+rnd()*.15,z=16+r*1.05;if(free(x,z,.05))plant('maize',x,z,1.8+rnd()*.5);}
 // The names, once per kind, at the specimen nearest to the start.
}

// ---------- pollen, butterflies ----------
let motes,flies=[];
function air(){
 const n=140,p=new Float32Array(n*3);for(let i=0;i<n;i++)p.set([rnd()*36,rnd()*5,rnd()*36],i*3);const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));
 const m=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{t:U.time,c:U.view,s:{value:1},k:U.sunCol},vertexShader:'uniform float t,s;uniform vec4 c;varying float a;void main(){vec3 p=position+vec3(t*.35+sin(t*.5+position.z)*.6,sin(t*.4+position.x*2.)*.4,t*.18);p.xz=mod(p.xz-c.xz,36.)-18.+c.xz;p.y=mod(p.y,5.)+c.y;a=smoothstep(18.,12.,length(p.xz-c.xz))*(.5+.5*sin(t*1.3+position.x*9.));gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);gl_PointSize=s;}',fragmentShader:'uniform vec3 k;varying float a;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(k*vec3(1.,.96,.75),a*.55*smoothstep(.5,.1,d));}'});
 motes=new T.Points(g,m);motes.frustumCulled=false;scene.add(motes);
 const w=new T.BufferGeometry();w.setAttribute('position',new T.Float32BufferAttribute([0,0,-.02,.09,0,-.06,.07,0,.05,0,0,-.02,.07,0,.05,0,0,.03],3));w.computeVertexNormals();
 for(let i=0;i<9;i++){const q=new T.Group(),c=new T.MeshStandardMaterial({color:[0xf2e6c0,0xe58a2a,0x7fa5dd][i%3],side:T.DoubleSide,roughness:.8}),a=new T.Mesh(w,c),b=new T.Mesh(w,c);b.scale.x=-1;q.add(a,b);q.userData={a,b,k:rnd()*50,x:rnd()*20-10,z:rnd()*20-10};scene.add(q);flies.push(q);}
}
function flutter(t){for(const f of flies){const u=f.userData,k=t*.35+u.k,x=me.x+u.x+sin(k)*4+sin(k*2.7)*1.1,z=me.z+u.z+cos(k*.8)*4+sin(k*3.1);f.rotation.y=Math.atan2(x-f.position.x,z-f.position.z);f.position.set(x,ground(x,z)+.8+.35*sin(k*3)+.12*sin(k*11),z);const w=.2+abs(sin(t*13+u.k))*1.15;u.a.rotation.z=w;u.b.rotation.z=-w;}}

// ---------- the walker ----------
const me={x:-1,z:9.6,yaw:2.4,v:0,phase:0,run:0},keys=new Set(),stick={x:0,z:0,id:null};let hero;
addEventListener('keydown',e=>{if(e.target.tagName!=='BUTTON'||e.code!=='Space')keys.add(e.code);if(e.code==='KeyT')press('time');if(e.code==='KeyG')press('grass');if(e.code==='KeyN')press('names');if(e.code==='KeyV')press('wind');if(e.code.startsWith('Arrow'))e.preventDefault();});
addEventListener('keyup',e=>keys.delete(e.code));addEventListener('blur',()=>keys.clear());
addEventListener('wheel',e=>{zoom=clamp(zoom*(1+Math.sign(e.deltaY)*.09),.35,1.9);},{passive:true});
const fingers=new Map();let pinch=0;
renderer.domElement.style.touchAction='none';
renderer.domElement.addEventListener('pointerdown',e=>{fingers.set(e.pointerId,[e.clientX,e.clientY,e.clientX,e.clientY]);pinch=0;renderer.domElement.setPointerCapture?.(e.pointerId);});
renderer.domElement.addEventListener('pointermove',e=>{const f=fingers.get(e.pointerId);if(!f)return;f[2]=e.clientX;f[3]=e.clientY;if(fingers.size===2){const [a,b]=[...fingers.values()],d=hypot(a[2]-b[2],a[3]-b[3]);if(pinch)zoom=clamp(zoom*pinch/d,.35,1.9);pinch=d;}});
for(const n of ['pointerup','pointercancel'])renderer.domElement.addEventListener(n,e=>{fingers.delete(e.pointerId);pinch=0;});
const open=(x,z)=>abs(x)<HALF-6&&abs(z)<HALF-6&&pond(x,z)>POND.r-1.6&&solid.every(q=>hypot(q[0]-x,q[1]-z)>q[2]+.24)&&walls.every(w=>x<w[0]-.26||x>w[1]+.26||z<w[2]-.26||z>w[3]+.26);
let recoil=0;
function walk(dt){
 let a=0,b=0,run=keys.has('ShiftLeft')||keys.has('ShiftRight');
 if(keys.has('KeyD')||keys.has('ArrowRight'))a++;if(keys.has('KeyA')||keys.has('ArrowLeft'))a--;if(keys.has('KeyW')||keys.has('ArrowUp'))b++;if(keys.has('KeyS')||keys.has('ArrowDown'))b--;
 if(fingers.size===1){const f=[...fingers.values()][0],x=(f[2]-f[0])/60,y=(f[1]-f[3])/60;if(hypot(x,y)>.15){a=x;b=y;run=hypot(x,y)>1.5;}}
 const pad=[...(navigator.getGamepads?.()||[])].find(Boolean);if(pad){if(hypot(pad.axes[0],pad.axes[1])>.18){a=pad.axes[0];b=-pad.axes[1];run=pad.buttons[10]?.pressed||pad.buttons[7]?.pressed||pad.buttons[0]?.pressed;}if(abs(pad.axes[3]||0)>.2)zoom=clamp(zoom*(1+pad.axes[3]*dt),.35,1.9);}
 const l=hypot(a,b),want=l>.1?min(1,l)*(run?5.2:2.6):0;me.v=mix(me.v,want,1-Math.exp(-dt*9));
 if(l>.1){const x=(a-b)*.707,z=(-a-b)*.707,y=Math.atan2(x,z);let d=(y-me.yaw+PI)%TAU;if(d<0)d+=TAU;me.yaw+=(d-PI)*(1-Math.exp(-dt*11));}
 const dx=sin(me.yaw)*me.v*dt,dz=cos(me.yaw)*me.v*dt;if(open(me.x+dx,me.z+dz)){me.x+=dx;me.z+=dz;}else if(open(me.x+dx,me.z))me.x+=dx;else if(open(me.x,me.z+dz))me.z+=dz;else if(!open(me.x,me.z)){me.x+=(0-me.x)*.02;me.z+=(9-me.z)*.02;}
 me.phase+=me.v*dt/max(.3,Actors.stepLength(me.v))*PI;me.run=mix(me.run,clamp(me.v/4.15),1-Math.exp(-dt*8));
 hero.position.set(me.x,ground(me.x,me.z)-.01,me.z);hero.rotation.y=me.yaw;
 hero.userData.animate(me.phase,me.run,0,0,{forward:1,side:0,time:U.time.value,pace:me.v,low:0,axe:0,pistol:false,yaw:me.yaw,dt,depth:0,cold:false,wind:0,hurt:0});
}

// ---------- view, names, buttons ----------
let zoom=+(Q.get('zoom')||1),time=+(Q.get('zeit')||0),names=Q.has('namen'),windy=1,scale=1;
const target=new T.Vector3(),$=s=>document.querySelector(s),box=$('#names');
function size(){const w=innerWidth,h=innerHeight;renderer.setPixelRatio(min(devicePixelRatio,1.75,sqrt((touch?1100000:2600000)/(w*h)))*scale);renderer.setSize(w,h);if(motes)motes.material.uniforms.s.value=3.2*renderer.getPixelRatio();}
addEventListener('resize',size);
function look(k){
 target.lerp(O.position.set(me.x,ground(me.x,me.z)+.83,me.z),k);const H=(innerWidth<innerHeight?25.5:19.5)*zoom/2,W=H*innerWidth/innerHeight;Object.assign(camera,{left:-W,right:W,top:H,bottom:-H});camera.updateProjectionMatrix();
 camera.position.copy(target).addScalar(22);camera.lookAt(target);camera.updateMatrixWorld();
 const R=clamp(max(W,H*1.4)+5,14,42),c=sun.shadow.camera;if(abs(c.right-R)>1){Object.assign(c,{left:-R,right:R,top:R,bottom:-R});c.updateProjectionMatrix();}
 // Whole texels, so the shadows do not crawl.
 const t=2*R/sun.shadow.mapSize.x*8;sun.target.position.set(Math.round(target.x/t)*t,0,Math.round(target.z/t)*t);sun.position.copy(sun.target.position).addScaledVector(sunDir,60);
 far=zoom>1.35;U.feet.value.set(me.x,ground(me.x,me.z),me.z,0);U.view.value.set(me.x,ground(me.x,me.z)+.9,me.z,0);U.ahead.value.set(1,1,1).normalize();U.sunV.value.copy(sunDir).transformDirection(camera.matrixWorldInverse);
}
const GERMAN={pine:'Weymouthkiefer',pine2:'Alte Weymouthkiefer',spruce:'Rotfichte',fir:'Balsamtanne',birch:'Papierbirke',maple:'Zuckerahorn',maplered:'Zuckerahorn im Herbst',oak:'Roteiche',dead:'Abgestorbene Eiche',sapling:'Junge Espe',blueberry:'Heidelbeere',dogwood:'Hartriegel',ninebark:'Blasenspiere',bramble:'Brombeere',fern:'Straußfarn',bracken:'Adlerfarn',lupine:'Lupine',daisy:'Margerite',susan:'Sonnenhut',fireweed:'Weidenröschen',goldenrod:'Goldrute',poppy:'Klatschmohn',dandelion:'Löwenzahn',nettle:'Brennnessel',hair:'Rasenschmiele',reed:'Schilf',cattail:'Rohrkolben',bluestem:'Präriegras',maize:'Mais',log:'Moosiger Stamm',stump:'Baumstumpf',agaric:'Fliegenpilz',rock:'Findling',rock2:'Granit'};
let nameT=0;const v3=new T.Vector3();
function naming(){
 if(!names){if(box.firstChild)box.textContent='';return;}
 const list=[];for(const [id,k] of kinds){if(!GERMAN[id])continue;let b=null,q=8*zoom;for(const a of k.at){const d=hypot(a.x-me.x,a.z-me.z);if(d<q){q=d;b=a;}}if(b)list.push([id,b,k]);}
 while(box.children.length<list.length)box.append(document.createElement('span'));while(box.children.length>list.length)box.lastChild.remove();
 const used=[];list.sort((a,b)=>a[1].x+a[1].z-b[1].x-b[1].z).forEach(([id,a,k],i)=>{const e=k.at[0]&&a.m.elements,h=min(2.6,k.tall*hypot(e[0],e[1],e[2]));v3.set(a.x,e[13]+h,a.z).project(camera);const x=(v3.x+1)/2*innerWidth;let y=(1-v3.y)/2*innerHeight-8;for(let n=0;n<12&&used.some(u=>abs(u[0]-x)<130&&abs(u[1]-y)<24);n++)y-=24;used.push([x,y]);
  const el=box.children[i];el.textContent=GERMAN[id];el.style.transform=`translate(-50%,-100%) translate(${x}px,${y}px)`;});
}
const THICK=['aus','wenig','mittel','viel'],WIND=[['still',0],['leicht',1],['stark',2.4]];
function press(k){
 if(k==='time'){time=(time+1)%TIMES.length;daytime(time);}
 if(k==='grass'){thick=(thick+1)%4;lawn();}
 if(k==='wind')windy=(windy+1)%3;
 if(k==='names')names=!names;
 show();
}
function show(){$('#time b').textContent=TIMES[time].name;$('#grass b').textContent=THICK[thick];$('#wind b').textContent=WIND[windy][0];$('#nameit b').textContent=names?'an':'aus';$('#nameit').setAttribute('aria-pressed',names);}
for(const [id,k] of [['time','time'],['grass','grass'],['wind','wind'],['nameit','names']])$('#'+id).onclick=e=>{press(k);e.currentTarget.blur();};

let last=0,frames=0,since=0,slow=0;
function frame(now){
 requestAnimationFrame(frame);const dt=min(.05,(now-last)/1000||.016);last=now;step(dt);
 frames++;if(now-since>700){const fps=Math.round(frames*1000/(now-since));$('#fps').textContent=`${fps} fps · ${Math.round(renderer.info.render.triangles/1000)} Tsd. Dreiecke`;frames=0;since=now;
  // A weak device first gives up sharpness.
  if(!Q.has('fest')&&!document.hidden){slow=fps<32?slow+1:max(0,slow-1);if(slow>4&&scale>.6){scale-=.13;slow=0;size();}}}
}
function step(dt){U.time.value+=dt;U.wind.value=mix(U.wind.value,WIND[windy][1],1-Math.exp(-dt*2));walk(dt);look(1-Math.exp(-dt*7));cull(target.x,target.z);flutter(U.time.value);renderer.render(scene,camera);if((nameT-=dt)<0||names){nameT=.1;naming();}}

async function start(){
 floorMesh();pondMesh();ruin();
 const a=car('wagon',2.6,5.4,1.35,0xb9b4a8);if(a)ivy('ivycar',2.6,a.y,5.4,a.yaw);
 car('merc',-8.5,4.2,1.75,0x9aa5a4);car('pickup',13.5,8.6,-1.2,0xc08a72);car('police',-22,1.8,1.2,0xc9ccc6);car('van',27,10.5,1.9,0xbfb79e);
 garden();settle();lawn();air();
 hero=Actors.person(0);scene.add(hero);hero.traverse(o=>{if(o.isMesh)o.castShadow=o.receiveShadow=true;if(o.isLight)o.visible=false;});
 daytime(time);size();show();if(Q.has('x')){me.x=+Q.get('x');me.z=+Q.get('z');}look(1);
 if(typeof Zombie!=='undefined'&&Zombie.hero)waits.push(Zombie.texture(-1,0).userData.ready);await Promise.allSettled(waits);daytime(time);step(.016);$('#load').classList.add('gone');
 window.Wiese={me,scene,step,press,size,info:renderer.info,set zoom(v){zoom=v;},kinds,ready:true};
 if(!Q.has('halt'))requestAnimationFrame(frame);
}
start().catch(e=>{window.Wiese={ready:true,failed:e.message};$('#load').textContent='Fehler: '+e.message;throw e;});
})();
