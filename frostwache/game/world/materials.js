'use strict';
/* Materials and Lights: shader extensions for the stock Three.js materials and
   a fixed pool of dynamic point lights. Loaded right after actors.js.

   Materials.snowify(mat,opts)  world-space snow layer on upward faces (opts:
                                amount GLSL expr, detail 'house'|'props'|null,
                                wind true for vegetation). Chains onBeforeCompile.
   Materials.vehicle(root,kind) per-vehicle clearcoat paint and trim (snow load,
                                rime on the glass, sky and lamp reflections).
   Materials.hit(root,k)        short white hit flash on an actor (zombie).
   Materials.bury(root,k)       0..1 snow closing over a corpse; release(root) frees it.
   Materials.frame(dt,time,vista,x,z)  per-frame update (scene.js).
   Materials.uniforms           shared uniforms (snow cover, wind, clock, sky).

   Lights.init(scene)           adds 4 shadowless PointLights once. The count
                                never changes, so no program is recompiled.
   Lights.request(x,y,z,color,intensity,radius,priority)  per frame; the
                                strongest nearby requests get the pool.
   Lights.flicker(x,z,t)        0..1 output of a street lamp (a few flicker).

   Works without WebGL/DOM (Node tests): textures are only loaded in a browser. */
var Materials=(()=>{
 const T=THREE;
 const browser=typeof Image!=='undefined'&&typeof document!=='undefined';
 // Small tileable detail maps (game/assets/textures, CC0 from ambientCG):
 // R albedo detail around .5, G/B normal x/y. bundle.py inlines these paths.
 const SOURCES={
  asphalt:'assets/textures/asphalt.jpg',siding:'assets/textures/siding.jpg',
  shingles:'assets/textures/shingles.jpg',bricks:'assets/textures/bricks.jpg',rust:'assets/textures/rust.jpg'
 };
 const U={
  fwSnowCover:{value:.6},fwDry:{value:1}, // fwDry 0: no snow on vehicles (tunnel)
  fwClock:{value:0},fwWind:{value:new T.Vector3(.985,.7,.17)},fwDetailReady:{value:0},
  // Noise of the ground shader (terrain.js), so all snow has the same grain.
  fwRand:{value:null},fwLattice:{value:null},
  fwAsphalt:{value:null},fwSiding:{value:null},fwShingles:{value:null},fwBricks:{value:null},fwRust:{value:null},
  // Environment seen in glossy paint (was lighting.js finishTruck): sky
  // gradient, frosty horizon band and the two nearest street bulbs.
  fwSkyLow:{value:new T.Color()},fwSkyHigh:{value:new T.Color()},fwSkyFrost:{value:new T.Color()},
  fwBulbPower:{value:new T.Vector2(1,1)},fwBulbs:{value:[new T.Vector3(0,-99,0),new T.Vector3(0,-99,0)]}
 };
 // House fronts (facades.webp, art/facades.py): two layers each, colour with
 // roughness and normals. Metres per tile, paint of the house 0/1, normal strength.
 const FACES=[[1.28,1,.9],[3.6,0,.8],[3.5,0,.9],[2.5,0,.8],[2.6,1,.8],[2.9,.0,1],[2.6,0,1],[2.7,0,1]];
 U.fwFaces={value:null};U.fwFaceReady={value:0};U.fwFace={value:FACES.map(f=>new T.Vector3(1/f[0],f[1],f[2]))};
 // Outdoors (ground.webp, art/ground.py), the same two layers each; the second
 // also holds the height. Metres per tile, normal strength.
 const GROUND=[[6.5,1],[2.7,1],[3.6,1],[2,1],[2.6,1],[2.4,1],[2,1],[2.6,1],[1.1,1],[2.4,1],[1.9,1],[1.5,1],[7,1]]; // the last one is the ice of terrain.js
 const EARTH={cliff:1,stone:2,asphalt:3,worn:4,snow:5,gravel:6,rust:7,concrete:8,wood:9,steel:10,paint:11,iron:12,glass:13};
 U.gnTex={value:null};U.gnReady={value:0};
 function layers(src,rows,tall,done){
  const N=512,im=new Image(),dummy=new T.DataArrayTexture(new Uint8Array([128,128,128,200]),1,1,1);dummy.needsUpdate=true;
  im.onload=()=>{
   const W=tall?5:4,half=/Android|iPhone|iPad|Mobile/.test(navigator.userAgent)?2:1,n=N/half,c=document.createElement('canvas');c.width=n*W;c.height=n;
   const g=c.getContext('2d',{willReadFrequently:true}),out=new Uint8Array(n*n*8*rows);
   for(let r=0;r<rows;r++){
    g.drawImage(im,0,r*N,N*W,N,0,0,n*W,n);const p=g.getImageData(0,0,n*W,n).data,o=r*n*n*8,q=o+n*n*4;
    // Rows bottom-up: v runs up the wall.
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){const k=((n-1-y)*n+x)*4,i=(y*n*W+x)*4;for(let e=0;e<3;e++)out[o+k+e]=p[i+e];out[o+k+3]=p[i+n*12];out[q+k]=p[i+n*4];out[q+k+1]=p[i+n*8];if(tall)out[q+k+2]=p[i+n*16];out[q+k+3]=255;}
   }
   const t=new T.DataArrayTexture(out,n,n,rows*2);t.wrapS=t.wrapT=T.RepeatWrapping;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.generateMipmaps=true;t.anisotropy=8;t.needsUpdate=true;
   done(t);
  };
  im.src=src;return dummy;
 }
 if(browser&&typeof WebGL2RenderingContext!=='undefined'){
  U.fwFaces.value=layers('assets/textures/facades.webp',FACES.length,false,t=>{U.fwFaces.value=t;U.fwFaceReady.value=1;});
  U.gnTex.value=layers('assets/textures/ground.webp',GROUND.length,true,t=>{U.gnTex.value=t;U.gnReady.value=1;});
 }
 if(browser){
  let loaded=0;const keys=Object.keys(SOURCES);
  for(const k of keys){
   const t=new T.Texture();
   t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;t.colorSpace=T.NoColorSpace;
   t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.generateMipmaps=true;
   const img=new Image();
   img.onload=()=>{t.image=img;t.needsUpdate=true;if(++loaded===keys.length)U.fwDetailReady.value=1;};
   img.onerror=()=>console.warn('Detailtextur fehlt: '+k);
   img.src=SOURCES[k];
   U['fw'+k[0].toUpperCase()+k.slice(1)].value=t;
  }
 }
 // Point lights out of range (or switched off, like unused pool slots) have a
 // zero colour: skip their BRDF. Same result, less work per fragment.
 {
  const C=T.ShaderChunk,src=C.lights_fragment_begin;
  const out=src.replace(/(getPointLightInfo\( pointLight, geometryPosition, directLight \);[\s\S]*?)(RE_Direct\( directLight,)/,'$1if ( directLight.visible ) $2');
  if(out!==src&&!src.includes('if ( directLight.visible ) RE_Direct'))C.lights_fragment_begin=out;
 }
 // Shadows fade out at the rim of their map instead of ending in a line.
 {
  const C=T.ShaderChunk,k='shadowmap_pars_fragment';
  if(!C[k].includes('rimOut'))C[k]=C[k].replace('return shadow;','vec2 rimOut=abs(shadowCoord.xy-.5)*2.;return mix(shadow,1.,smoothstep(.9,1.,max(rimOut.x,rimOut.y)));');
 }
 const wind=k=>{const w=typeof WIND_X!=='undefined'?[WIND_X,WIND_Z]:[.985,.17];return Number(w[k]).toFixed(5);};
 const lin=hex=>{const c=new T.Color(hex);return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`;};

 // ---------- GLSL building blocks ----------
 const VERT_HEAD=`varying vec3 fwWorld,fwLocal;uniform float fwClock;uniform vec3 fwWind;\n`;
 const VERT_WORLD=`
  {vec4 fwW=vec4(transformed,1.);
  #ifdef USE_INSTANCING
   fwW=instanceMatrix*fwW;
  #endif
  fwWorld=(modelMatrix*fwW).xyz;fwLocal=transformed;}`;
 // Vegetation sway after GPU Gems 3 ch. 16 (Sousa): a main bend along the
 // wind that grows with height, plus a smaller phase-shifted flutter. The
 // offset is built in world space and rotated back into the instance frame.
 const VERT_WIND=`
  {
  #ifdef USE_INSTANCING
   vec3 fwBase=instanceMatrix[3].xyz;mat3 fwB=mat3(instanceMatrix);
  #else
   vec3 fwBase=modelMatrix[3].xyz;mat3 fwB=mat3(1.);
  #endif
   float fwS2=max(dot(fwB[0],fwB[0]),1e-4);
   float h=max(0.,transformed.y*sqrt(fwS2)-.35);
   float ph=dot(fwBase.xz,vec2(.37,.23));
   float gust=fwWind.y*(.55+.45*sin(fwClock*.64+fwBase.x*.15+fwBase.z*.09))+.22*fwWind.y*sin(fwClock*1.33+fwBase.z*.32);
   float bend=gust*.0032*h*h;
   vec2 sway=fwWind.xz*bend+vec2(sin(fwClock*1.9+ph),cos(fwClock*1.6+ph*1.3))*.007*h*(.35+gust)
     +fwWind.xz*sin(fwClock*4.1+dot(transformed,vec3(2.1,1.7,2.3)))*.01*smoothstep(1.,3.,h)*gust;
   vec3 off=vec3(sway.x,-.2*bend*bend/max(h,.5),sway.y);
   transformed+=(off*fwB)/fwS2;
  }`;
 const FRAG_HEAD=`varying vec3 fwWorld,fwLocal;uniform float fwSnowCover,fwClock,fwDetailReady,fwDry;
  float fwHash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
  float fwNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
   return mix(mix(fwHash(i),fwHash(i+vec2(1.,0.)),f.x),mix(fwHash(i+vec2(0.,1.)),fwHash(i+1.),f.x),f.y);}
 `;
 // World normal from the (perturbed) view-space normal.
 const WORLD_N=`vec3 fwN=normalize((vec4(normal,0.)*viewMatrix).xyz);float fwFrost=0.;\n`;
 // The snow of the ground, for everything above it: same colour noise, wind
 // ripples, blue scattering and crystal glints as in terrain.js (keep in step).
 const SNOW_PARS=`precision highp sampler2DArray;uniform sampler2DArray gnTex;uniform float gnReady;uniform sampler2D fwRand,fwLattice;float fwSnow=0.,fwGlint=0.;vec3 fwGlintN=vec3(0.,1.,0.);
  vec4 fwLat(vec2 q){vec2 i=floor(q),f=q-i;f=f*f*(3.-2.*f);return texture2D(fwLattice,(i+f+.5)/256.);}
 `;
 const LIT={lambert:['lights_lambert_pars_fragment','Lambert','LambertMaterial'],phong:['lights_phong_pars_fragment','BlinnPhong','BlinnPhongMaterial'],standard:['lights_physical_pars_fragment','Physical','PhysicalMaterial']};
 function snowLight(shader,kind){
  const [chunk,name,type]=LIT[kind],args='geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight',
   pars=`const in vec3 geometryPosition,const in vec3 geometryNormal,const in vec3 geometryViewDir,const in vec3 geometryClearcoatNormal,const in ${type} material,inout ReflectedLight reflectedLight`;
  shader.fragmentShader=SNOW_PARS+shader.fragmentShader.replace(`#include <${chunk}>`,`#include <${chunk}>
   void RE_Direct_FwSnow(const in IncidentLight directLight,${pars}){
    RE_Direct_${name}(directLight,${args});
    if(fwSnow<=0.)return;
    float ndl=dot(geometryNormal,directLight.direction),wrap=max(0.,(ndl+.4)/1.4)-max(0.,ndl);
    vec3 H=normalize(directLight.direction+geometryNormal*.35);
    float through=pow(saturate(dot(geometryViewDir,-H)),3.)*.3;
    reflectedLight.directDiffuse+=fwSnow*directLight.color*BRDF_Lambert(material.diffuseColor)*(wrap*vec3(.5,.74,1.)+through*vec3(.36,.7,1.));
    float facet=saturate(dot(fwGlintN,normalize(directLight.direction+geometryViewDir)));
    reflectedLight.directSpecular+=directLight.color*pow(facet,200.)*fwGlint*6.*saturate(ndl*4.);
   }
   void RE_IndirectDiffuse_FwSnow(const in vec3 irradiance,${pars}){
    reflectedLight.indirectDiffuse+=irradiance*BRDF_Lambert(material.diffuseColor)*mix(vec3(1.),vec3(.84,.95,1.12),fwSnow);
   }
   #undef RE_Direct
   #define RE_Direct RE_Direct_FwSnow
   #undef RE_IndirectDiffuse
   #define RE_IndirectDiffuse RE_IndirectDiffuse_FwSnow`);
 }
 // Falls on faces that point up, with a noisy soft edge. modelled: bluish white
 // vertex colours are snow already ('all': the whole mesh is).
 const snowBlock=(amount,kind,modelled=true)=>`
  {
   float amt=clamp(${amount},0.,1.);
   vec3 b=diffuseColor.rgb;
   float made=${modelled==='all'?'1.':modelled?'smoothstep(.36,.54,min(b.r,min(b.g,b.b)))*step(b.r,b.b'+(modelled==='tinted'?'*1.3+.05':'+.03')+')*smoothstep(-.05,.22,fwN.y)':'0.'};
   if(made>.01||fwN.y>.2&&amt>.02){
    vec2 sp=fwWorld.xz+fwWorld.y*vec2(.37,.61);
    float n=fwNoise(fwWorld.xz*2.1)*.62+fwNoise(fwWorld.xz*6.3+fwWorld.y*3.)*.38;
    fwSnow=amt>.02?smoothstep(.93-.5*amt,1.03-.45*amt,fwN.y+(n-.5)*.55):0.;
    fwSnow=max(fwSnow,made);
    if(fwSnow>.003){
     vec4 fleck=texture2D(fwRand,sp*.192),ice=texture2D(fwRand,sp*.025);
     float sn=texture2D(fwRand,sp*.14/256.).r*.45+texture2D(fwRand,sp*.54/256.).r*.34+ice.r*.15+fleck.g*.06,rough=(fleck.b-.5)*.19+(ice.r-.5)*.134;
     vec3 snowCol=min(vec3(.79,.85,.94)*(.8+.3*sn+rough*.75),vec3(.93));
     // Creases drawn into the models stay visible.
     snowCol*=mix(1.,clamp(dot(b,vec3(.3,.5,.2))/.86,.55,1.04),made*.7);
     diffuseColor.rgb=mix(b,snowCol,fwSnow);
     vec2 wa=vec2(WINDX,WINDZ),wc=vec2(-wa.y,wa.x);float al=dot(sp,wa),ac=dot(sp,wc);
     vec2 rq=vec2(al*2.2,ac*.45),sq=vec2(al*.42,ac*1.9);
     vec3 r0=vec3(fwLat(rq).b,fwLat(rq+vec2(.05,0.)).b,fwLat(rq+vec2(0.,.05)).b);
     vec3 s0=vec3(fwLat(sq+19.).g,fwLat(sq+vec2(19.05,19.)).g,fwLat(sq+vec2(19.,19.05)).g);
     vec3 c0=vec3(fwLat(sp*2.3+5.).r,fwLat(sp*2.3+vec2(5.05,5.)).r,fwLat(sp*2.3+vec2(5.,5.05)).r);
     vec2 rg=(r0.yz-r0.x)*.22,sg=(s0.yz-s0.x)*.7;
     vec2 slope=wa*(rg.x*2.2+sg.x*.42)+wc*(rg.y*.45+sg.y*1.9)+(c0.yz-c0.x)*20.*.045;
     // The photographed crust of the ground lies on everything else as well.
     if(gnReady>.5){
      vec3 n1=texture(gnTex,vec3(mat2(.36,.12,-.12,.36)*sp,9.)).rgb,n2=texture(gnTex,vec3(mat2(.07,-.12,.12,.07)*sp,9.)).rgb;
      vec2 a=(n1.rg-.5)*mix(.5,1.15,smoothstep(.3,.7,ice.g*.5+texture2D(fwRand,sp*.54/256.).r*.5))+(n2.rg-.5)*.55;slope-=vec2(a.x,-a.y);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.9,.94,1.)+vec3(.18,.13,.07)*(n1.b*.6+n2.b*.4),fwSnow);
     }
     // The rim of a patch is rounded: it bends down where the layer ends.
     vec3 sN=normalize(fwN-vec3(slope.x,0.,slope.y)*fwSnow+vec3(0.,.25*fwSnow*(1.-made),0.));
     normal=normalize(mat3(viewMatrix)*sN);
     vec2 gq=sp*18.,gc=floor(gq);vec4 gh=textureLod(fwRand,(gc+floor(gc/256.)*vec2(37.,91.)+.5)/256.,0.);
     float px=max(length(fwidth(gq)),.02);
     fwGlint=(1.-smoothstep(.1,.1+px,length(fract(gq)-.25-.5*gh.xy)))*step(.7,gh.z)*fwSnow*(1.-smoothstep(.9,1.8,px));
     fwGlintN=normalize(mat3(viewMatrix)*normalize(vec3((gh.w-.5)*1.5,1.,(gh.y-.5)*1.5)));
     ${kind==='standard'?'roughnessFactor=mix(roughnessFactor,1.,fwSnow);metalnessFactor*=1.-fwSnow;':''}
     ${kind==='phong'?'specularStrength*=1.-.95*fwSnow;':''}
    }
   }
  }`.replace('WINDX',wind(0)).replace('WINDZ',wind(1));
 // Detail maps: a vertical projection along the face for walls, top-down for
 // roofs. Only modulates the authored vertex colours and bends the normal.
 const HOUSE_DETAIL=`
  if(fwDetailReady>.5){
   vec3 b=diffuseColor.rgb;
   float vert=1.-smoothstep(.3,.5,abs(fwN.y));
   vec3 Tn=normalize(vec3(-fwN.z,0.,fwN.x)+vec3(1e-5,0.,0.));
   vec2 uvV=vec2(dot(fwWorld,Tn),fwWorld.y);
   float snowy=smoothstep(.40,.58,min(b.r,min(b.g,b.b)))*step(b.r,b.b+.03);
   vec3 d=vec3(.5);float k=0.;vec3 pert=vec3(0.);
   int skin=int(fwSkin+.5)-1;
   if(skin==8&&gnReady>.5){
    // Galvanised lamp posts: dull zinc, streaks of water, rust at the foot and the joints.
    vec2 q=vert>.5?vec2(atan(fwLocal.x,fwLocal.z)*.16,fwLocal.y):fwWorld.xz;
    vec4 c=texture(gnTex,vec3(q*vec2(1.6,.55),22.)),r=texture(gnTex,vec3(q*vec2(1.3,.6),12.));vec3 m=texture(gnTex,vec3(q*vec2(1.6,.55),23.)).rgb,rl=r.rgb*r.rgb;
    float zinc=fwNoise(q*vec2(26.,19.))*.5+fwNoise(q*vec2(9.,5.))*.5,run=fwNoise(vec2(q.x*30.,q.y*.5));
    vec3 want=b*(.72+.75*zinc)*(.7+1.2*dot(c.rgb,vec3(.33)))*(1.-.4*smoothstep(.5,.9,run));
    float bad=smoothstep(.62,.8,fwNoise(q*vec2(12.,2.6))*.5+run*.22+(1.-smoothstep(.1,1.7,fwLocal.y))*.42+smoothstep(.16,.0,abs(fwLocal.y-6.05))*.22+(r.r-r.b)*.5);
    if(snowy<.5){diffuseColor.rgb=mix(want,rl*1.7,bad);roughnessFactor=mix(.42+.3*zinc,.95,bad);metalnessFactor=.45*(1.-bad);pert=(Tn*(m.r-.5)+vec3(0.,m.g-.5,0.))*2.;k=1.;d.r=.5;}
   }else if(skin<0&&vert>.5&&gnReady>.5&&snowy<2.){
    // Painted boards, posts and rails: grain below the paint, worn off in places.
    vec4 c=texture(gnTex,vec3(uvV.yx*vec2(.5,.95),16.));vec3 m=texture(gnTex,vec3(uvV.yx*vec2(.5,.95),17.)).rgb,lin=c.rgb*c.rgb;
    float worn=smoothstep(.64,.74,fwNoise(uvV*2.7+4.)*.5+fwNoise(uvV*vec2(17.,3.))*.32+fwNoise(uvV*.6)*.3);
    diffuseColor.rgb=mix(b*(.72+1.1*dot(lin,vec3(.33))),lin*1.05,worn*.6);pert=(Tn*(m.g-.5)+vec3(0.,m.r-.5,0.))*1.3;k=1.;d.r=.5;
   }else if(skin>=0&&skin<8&&vert>.5&&fwFaceReady>.5){
    // Real cladding: the layer's own colour, or its grain under the paint of the house.
    vec3 F=fwFace[skin];vec2 q=uvV*F.x;vec4 c=texture(fwFaces,vec3(q,float(skin)*2.));
    vec3 m=texture(fwFaces,vec3(q,float(skin)*2.+1.)).rgb,lin=c.rgb*c.rgb;
    float big=fwNoise(uvV*.31+3.)*.6+fwNoise(uvV*1.3)*.4,low=1.-smoothstep(.5,1.9,fwLocal.y+big*.9);
    vec3 want=mix(lin*b,b*lin*4.,F.y);
    if(skin==4){ // plaster: fallen off in patches, down to the brick
     float bad=smoothstep(.60,.63,big*.75+low*.34+fwNoise(uvV*4.7)*.12);
     if(bad>0.){vec2 w=uvV/2.9;vec4 c2=texture(fwFaces,vec3(w,10.));vec3 m2=texture(fwFaces,vec3(w,11.)).rgb;
      want=mix(want,c2.rgb*c2.rgb*mix(vec3(1.),b*1.5,.5),bad);m=mix(m,m2,bad);c.a=mix(c.a,c2.a,bad);}
     want*=1.-.22*smoothstep(.5,.95,fwNoise(vec2(uvV.x*3.1,uvV.y*.17))*.7+fwNoise(uvV*vec2(9.,.6))*.4);
    }
    // Rain streaks, splash water near the ground, frost in the grain.
    want*=(.86+.28*big)*(1.-.32*low);
    float rime=smoothstep(.62,.9,fwNoise(uvV*.7+9.)*.6+fwNoise(uvV*5.)*.4+low*.25)*fwSnowCover;
    want=mix(want,vec3(.6,.68,.78),rime*.28);
    diffuseColor.rgb=want;roughnessFactor=clamp(c.a*1.05,.35,1.);
    pert=(Tn*(m.r-.5)+vec3(0.,m.g-.5,0.))*2.*F.z;k=1.25;d.r=.5;
   }else if(vert>.5){d=texture2D(fwSiding,uvV*vec2(.4,.5)).rgb;k=.45;pert=Tn*(d.g-.5)+vec3(0.,d.b-.5,0.);
   }else if(fwN.y<.96&&snowy<.5){
    d=texture2D(fwShingles,fwWorld.xz/1.5).rgb;k=.6;
    pert=vec3(d.g-.5,0.,d.b-.5);
   }
   diffuseColor.rgb*=1.+(d.r-.5)*k;
   normal=normalize(normal+mat3(viewMatrix)*pert*k*.8);
  }`;
 const PROPS_DETAIL=`
  if(fwDetailReady>.5){
   vec3 b=diffuseColor.rgb;
   float vert=1.-smoothstep(.3,.5,abs(fwN.y));
   vec3 Tn=normalize(vec3(-fwN.z,0.,fwN.x)+vec3(1e-5,0.,0.));
   vec2 uv=vert>.5?vec2(dot(fwWorld,Tn),fwWorld.y):fwWorld.xz;
   vec3 d=texture2D(fwRust,uv/1.2).rgb;
   float snowy=smoothstep(.40,.58,min(b.r,min(b.g,b.b)))*step(b.r,b.b+.03);
   float k=.42*(1.-snowy);
   diffuseColor.rgb*=1.+(d.r-.5)*k;
  }`;

 // Stone, concrete, asphalt and wood of the outdoors, seen from the side that
 // faces the pixel. fwEarth: layer number and, for wood, the run of the grain.
 const EARTH_GLSL=`
  if(gnReady>.5&&fwEarthK>.5){
   int L=int(fwEarthK+.5)-1;vec3 aN=abs(fwN),A,B;vec2 q;float s=1./(L==0?6.5:L==1?1.9:L==2?3.6:L==7?2.6:L==8?1.1:L==10?1.9:L==11?1.5:2.4);bool pane=L==12;if(pane)L=10;
   if(L==8){A=normalize(fwEarthA+vec3(1e-4));B=normalize(cross(fwN,A)+vec3(1e-5));q=vec2(dot(fwWorld,B),dot(fwWorld,A)*.55);A=B;B=normalize(fwEarthA+vec3(1e-4));}
   else if(aN.y>max(aN.x,aN.z)*1.15){A=vec3(1.,0.,0.);B=vec3(0.,0.,-1.);q=vec2(fwWorld.x,-fwWorld.z);}
   else{A=normalize(vec3(fwN.z,0.,-fwN.x)+vec3(1e-5,0.,0.));B=vec3(0.,1.,0.);q=vec2(dot(fwWorld,A),fwWorld.y);}
   vec4 c=texture(gnTex,vec3(q*s,float(L)*2.));vec3 m=texture(gnTex,vec3(q*s,float(L)*2.+1.)).rgb,lin=c.rgb*c.rgb,b=diffuseColor.rgb;
   float broad=fwNoise(q*.45+3.)*.6+fwNoise(q*1.7)*.4;
   float mean=L==0||L==1?.17:.25,k=L==7?1.:.92;
   vec3 tone=mix(vec3(1.),lin/mean,k);
   if(L==7){ // concrete: stains run down, the foot is damp and salty
    float run=fwNoise(vec2(q.x*2.6,q.y*.16))*.65+fwNoise(q*vec2(7.,.5))*.35;
    tone*=1.-.34*smoothstep(.45,.85,run)*(1.-aN.y);tone*=.86+.3*broad;
   }else tone*=.84+.34*broad;
   if(L==8)tone=pow(tone,vec3(1.45))*(1.-.5*smoothstep(.66,.8,fwNoise(vec2(q.x*34.,q.y*1.3))*.75+broad*.25));
   diffuseColor.rgb=b*tone;
   if(L==9){ // painted steel: rust eats in from below, along the ribs and in patches
    vec4 r=texture(gnTex,vec3(q*.5,12.));vec3 rl=r.rgb*r.rgb;
    float eat=broad*.62+fwNoise(vec2(q.x*5.,q.y*.5))*.22+(1.-smoothstep(0.,.9,fract(q.y/2.5)*2.5))*.12+(r.r-r.b)*.9;
    float bad=smoothstep(.67,.77,eat);
    diffuseColor.rgb=mix(diffuseColor.rgb*(.9+.2*r.g),rl*1.5,bad);c.a=mix(c.a*.85,.95,bad);
   }
   if(L==10){ // paint: chalked and chipped, the primer and rust show at the chips
    float chip=smoothstep(.66,.74,fwNoise(q*3.1+7.)*.5+fwNoise(q*11.)*.3+broad*.3);
    diffuseColor.rgb=mix(b*(.78+.3*broad)*mix(vec3(1.),tone,.55),vec3(.085,.05,.032)*(.6+c.g),chip*.8);c.a=mix(c.a,.95,chip);
   }
   if(pane)diffuseColor.rgb=b;
   #ifdef STANDARD
    roughnessFactor=pane?.08+.3*smoothstep(.5,.9,broad):clamp(c.a*1.05,L>9&&L<12?.22:.4,1.);if(L==11)metalnessFactor=.55;
   #endif
   vec3 nw=normalize(fwN+(A*(m.r-.5)+B*(m.g-.5))*(pane?0.:L==7?2.2:L==8?1.5:L==9?2.:L==10?1.3:1.7));normal=normalize(mat3(viewMatrix)*nw);
   // Snow settles on the ledges of the stone.
   if(L<2)fwN=normalize(mix(fwN,nw,.8)+vec3(0.,(m.b-.5)*.22,0.));
  }else`;

 // ---------- chaining onto existing onBeforeCompile ----------
 const sigs=new WeakMap();
 function patch(mat,sig,fn){
  const prev=mat.onBeforeCompile;
  mat.onBeforeCompile=function(shader,renderer){prev.call(this,shader,renderer);fn.call(this,shader,renderer);};
  const list=sigs.get(mat)||[];list.push(sig);sigs.set(mat,list);
  // The default key is onBeforeCompile.toString(), the same text for every
  // wrapper; append the feature list so different variants never share a program.
  mat.customProgramCacheKey=function(){return T.Material.prototype.customProgramCacheKey.call(this)+'|fw:'+(sigs.get(this)||[]).join(',');};
  return mat;
 }
 const kindOf=m=>m.isMeshStandardMaterial?'standard':m.isMeshPhongMaterial?'phong':'lambert';
 function common(shader,wind){
  Object.assign(shader.uniforms,U);
  shader.vertexShader=VERT_HEAD+shader.vertexShader
   .replace('#include <begin_vertex>','#include <begin_vertex>'+(wind?VERT_WIND:''))
   .replace('#include <project_vertex>','#include <project_vertex>'+VERT_WORLD);
  shader.fragmentShader=FRAG_HEAD+`uniform sampler2D fwAsphalt,fwSiding,fwShingles,fwBricks,fwRust;\n`+shader.fragmentShader;
 }
 const GLINT_OUT='#include <opaque_fragment>';

 // Weeks in the tunnel: dust settled on top, dirt up from the sills, streaks.
 const GRIME=`if(fwDry<.5){float g1=fwNoise(fwWorld.xz*1.3+fwWorld.y),g2=fwNoise(fwWorld.xz*6.+fwWorld.y*4.),up=clamp(fwN.y,0.,1.),dirt=clamp(.3+.38*up+.22*(g1-.45)+.16*(g2-.5)+.3*(1.-smoothstep(.2,.9,fwLocal.y)),0.,.9);
  diffuseColor.rgb=mix(diffuseColor.rgb*.82,vec3(.15,.132,.108)*(.6+.8*g2),dirt);roughnessFactor=mix(roughnessFactor,.96,dirt);}`;
 function snowify(mat,opts={}){
  if(!mat||sigs.get(mat)?.includes('snow'))return mat;
  const kind=kindOf(mat),amount=opts.amount||'fwSnowCover',modelled=opts.modelled??true,detail=opts.detail||'',wind=!!opts.wind;
  patch(mat,'snow'+(detail?'-'+detail:'')+(wind?'-wind':'')+'-'+modelled+amount+(opts.layer??''),function(shader){
   common(shader,wind);snowLight(shader,kind);
   if(opts.body){ // a car on its side or roof does not turn white where it now points up
    shader.vertexShader='varying float fwBody;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n fwBody=normal.y;');
    shader.fragmentShader='varying float fwBody;\n'+shader.fragmentShader;
   }
   const extra=detail==='house'?HOUSE_DETAIL:detail==='props'?EARTH_GLSL+PROPS_DETAIL:detail==='stone'?EARTH_GLSL+'{}':'';
   if(detail==='props'||detail==='stone'){
    shader.vertexShader=(detail==='props'?'attribute vec4 earth;':'')+'varying vec3 fwEarthA;flat varying float fwEarthK;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n '+(detail==='props'?'fwEarthK=earth.x;fwEarthA=earth.yzw/127.;':'fwEarthK='+(opts.layer??2).toFixed(1)+';fwEarthA=vec3(0.,1.,0.);'));
    shader.fragmentShader='varying vec3 fwEarthA;flat varying float fwEarthK;\n'+shader.fragmentShader;
   }
   if(detail==='house'){
    shader.vertexShader='attribute float face;flat varying float fwSkin;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n fwSkin=face;');
    shader.fragmentShader=`precision highp sampler2DArray;uniform sampler2DArray fwFaces;uniform float fwFaceReady;uniform vec3 fwFace[${FACES.length}];flat varying float fwSkin;\n`+shader.fragmentShader;
   }
   shader.fragmentShader=shader.fragmentShader
    .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+WORLD_N+extra+(opts.body?GRIME:'')+snowBlock(amount,kind,modelled))
    .replace('#include <opaque_fragment>',GLINT_OUT);
  });
  if(wind)mat.userData.fwWind=true;
  return mat;
 }
 // Shadow casters that sway need the same displacement in the depth pass.
 function windDepth(){
  const m=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
  patch(m,'wind-depth',shader=>{
   Object.assign(shader.uniforms,U);
   shader.vertexShader=VERT_HEAD+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>'+VERT_WIND)
    .replace('#include <project_vertex>','#include <project_vertex>'+VERT_WORLD);
   shader.fragmentShader='varying vec3 fwWorld,fwLocal;\n'+shader.fragmentShader;
  });
  return m;
 }

 // ---------- vehicles ----------
 const GLASS=[0x243849,0x6f8ea8,0x203045].map(lin);
 // Reflection of a cold sky, the horizon band and nearby bulbs, evaluated in
 // world space (fixed isometric eye) so they slide over turning panels.
 const reflect=gloss=>`
  {
   vec3 eyeRay=normalize(vec3(1.));
   vec3 R=reflect(-eyeRay,fwN);
   float rim=pow(1.-clamp(dot(eyeRay,fwN),0.,1.),4.);
   float frostBand=exp(-19.*abs(R.y-.06));
   vec3 sky=mix(fwSkyLow,fwSkyHigh,smoothstep(-.19,.4,R.y))+fwSkyFrost*frostBand;
   vec3 body=(vec4(fwWorld-modelMatrix[3].xyz,0.)*modelMatrix).xyz;
   sky*=.86+.14*sin(9.*R.x+2.6*R.z+body.x*.69+body.z*.48+1.6*body.y);
   float gloss=${gloss};
   for(int i=0;i<2;i++){
    vec3 L=fwBulbs[i]-fwWorld;
    float d2=max(dot(L,L),.01);
    float facing=clamp(dot(R,L*inversesqrt(d2)),0.,1.);
    sky+=vec3(1.,.73,.39)*(.045*pow(facing,4.)+1.6*pow(facing,67.))*(95./(11.+d2))*fwBulbPower[i];
   }
   outgoingLight+=sky*(gloss+.47*rim)*(1.-fwSnow)*(1.-.75*fwFrost);
  }`;
 const SKY_HEAD='uniform mat4 modelMatrix;uniform vec3 fwSkyLow,fwSkyHigh,fwSkyFrost,fwBulbs[2];uniform vec2 fwBulbPower;uniform float fwLoad,fwRime;\n';
 const own=new WeakMap(); // material -> private uniforms
 function paintCompile(shader){
  const u=own.get(this);common(shader,false);snowLight(shader,'standard');Object.assign(shader.uniforms,u);
  shader.fragmentShader=SKY_HEAD+shader.fragmentShader
   .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    ${WORLD_N}
    // Road salt and grime on the lower body (rust detail map).
    if(fwDetailReady>.5){
     vec3 body=(vec4(fwWorld-modelMatrix[3].xyz,0.)*modelMatrix).xyz;
     vec3 d=texture2D(fwRust,vec2(fwWorld.x+fwWorld.z,fwWorld.y)*.9).rgb;
     float grime=(1.-smoothstep(.3,.78,body.y))*smoothstep(.35,.65,d.r+.15);
     diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.5+vec3(.05,.045,.04),grime*.55);
     roughnessFactor=mix(roughnessFactor,.85,grime*.6);
    }
    ${snowBlock('fwLoad*(.45+.55*fwSnowCover)','standard',false)}`)
   .replace('#include <lights_physical_fragment>','#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\n material.clearcoat*=1.-fwSnow;\n #ifdef RELIEF\n  material.clearcoat*=1.-smoothstep(.42,.68,relief.b);\n #endif\n#endif')
   .replace('#include <opaque_fragment>',reflect('.07')+'\n'+GLINT_OUT);
 }
 function trimCompile(shader){
  const u=own.get(this);common(shader,false);snowLight(shader,'phong');Object.assign(shader.uniforms,u);
  shader.fragmentShader=SKY_HEAD+shader.fragmentShader
   .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    ${WORLD_N}
    {
     // Rime on the glass: ridged value noise grows from patches into a
     // crystalline crust; the tilted windscreen catches the most.
     vec3 b=diffuseColor.rgb;
     float glass=1.-smoothstep(.015,.05,min(distance(b,${GLASS[0]}),min(distance(b,${GLASS[1]}),distance(b,${GLASS[2]}))));
     vec3 body=(vec4(fwWorld-modelMatrix[3].xyz,0.)*modelMatrix).xyz;
     float n=fwNoise(body.xz*5.+body.y*3.)*.5+fwNoise(body.zy*17.+body.x*9.)*.3+fwNoise(body.xy*53.+body.z*31.)*.2;
     float ridge=1.-abs(n*2.-1.);
     float up=clamp(fwN.y*1.5+.25,0.,1.);
     float amt=fwRime*(.3+.7*up);
     fwFrost=glass*smoothstep(1.-amt,1.12-amt,n*.65+ridge*.35+.12*up);
     diffuseColor.rgb=mix(b,vec3(.52,.6,.68)*(.85+.3*ridge),fwFrost*.88);
     specularStrength*=1.-.7*fwFrost;
    }
    ${snowBlock('fwLoad*(.45+.55*fwSnowCover)','phong',false)}`)
   .replace('#include <opaque_fragment>',reflect('mix(.22,.31,smoothstep(.001,.027,diffuseColor.b-diffuseColor.r))*smoothstep(.68,1.93,body.y)')+'\n'+GLINT_OUT);
 }
 const vehicles=[];
 const hash=(a,b)=>{const s=Math.sin(a*127.1+b*311.7)*43758.5453;return s-Math.floor(s);};
 function vehicle(root,kind){
  if(!root||root.userData.fwPaint)return root;
  const u={fwLoad:{value:.3+.35*Math.random()},fwRime:{value:.55+.35*Math.random()}};
  const swap=new Map();
  root.traverse(m=>{
   if(!m.isMesh||!m.material)return;
   const role=m.material.userData.role;
   if(role!=='paint'&&role!=='trim'&&role!=='skin')return;
   if(!swap.has(m.material)){
    let c;
    if(role==='paint'){
     c=new T.MeshPhysicalMaterial({vertexColors:true,roughness:.5,metalness:.15,clearcoat:.9,clearcoatRoughness:.09});
     c.onBeforeCompile=paintCompile;
    }else if(role==='skin'){
     c=new T.MeshPhysicalMaterial({map:m.material.map,vertexColors:true,roughness:.5,metalness:.08,clearcoat:.75,clearcoatRoughness:.12});if(typeof Skin!=='undefined')Skin.on(c,m.material.userData.model);
     const tint=root.userData.tint,col=tint==null?new T.Vector3(-1,-1,-1):new T.Vector3().setFromColor(new T.Color(tint)),ref=root.userData.paintRef||0;
     c.onBeforeCompile=function(shader){
      paintCompile.call(this,shader);shader.uniforms.fwTint={value:col};shader.uniforms.fwRef={value:ref};
      shader.fragmentShader='uniform vec3 fwTint;uniform float fwRef;\n'+shader.fragmentShader.replace('#include <map_fragment>',Autos.REPAINT('fwTint','fwRef'));
     };
    }else{c=m.material.clone();c.onBeforeCompile=trimCompile;}
    c.userData.role=role;own.set(c,u);
    c.customProgramCacheKey=()=>'fw-'+role;
    swap.set(m.material,c);
   }
   m.material=swap.get(m.material);
  });
  root.userData.fwPaint=u;
  vehicles.push({root,kind,u,last:null,smoke:0,fire:0,phase:Math.random()});
  return root;
 }

 // ---------- actors: hit flash and snowing in ----------
 // Uniform tables of compiled actor materials. A pooled material is not compiled
 // again, so its next owner must be bound here or it keeps the corpse's fwBurn=1.
 const compiled=new WeakMap();
 const ACTOR_HEAD='uniform float fwHit,fwBurn;\n';
 function actorCompile(shader){
  const u=own.get(this);common(shader,false);Object.assign(shader.uniforms,u);
  compiled.set(this,shader.uniforms);
  shader.fragmentShader=ACTOR_HEAD+shader.fragmentShader
   .replace('#include <lights_physical_fragment>',`
    // Snowed in: it settles on whatever faces up first, then closes over the rest.
    if(fwBurn>0.){
     vec3 bn=normalize((vec4(normal,0.)*viewMatrix).xyz);
     float dn=fwNoise(fwWorld.xz*7.)*.5+fwNoise(fwWorld.xy*23.+fwWorld.z*17.)*.3+fwNoise(fwWorld.zy*61.+fwWorld.x*43.)*.2;
     float lie=bn.y*.5+.5,edge=1.12-1.3*fwBurn,white=smoothstep(edge-.1,edge+.1,lie*.62+dn*.38);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.79,.85,.93)*(.93+.1*dn),white);roughnessFactor=mix(roughnessFactor,.96,white);
    }
    #include <lights_physical_fragment>`)
   .replace('#include <opaque_fragment>',`
    outgoingLight=mix(outgoingLight,vec3(1.35,1.3,1.22),fwHit*.42);
    #include <opaque_fragment>`);
 }
 const actors=new Map(),pool=new Map();
 function actor(root){
  let a=actors.get(root);if(a)return a;
  const u={fwHit:{value:0},fwBurn:{value:0}},mats=[];
  const swap=new Map();
  root.traverse(m=>{
   if(!m.isMesh||!m.material||!m.material.isMeshStandardMaterial)return;
   if(!swap.has(m.material)){
    const key=m.material.uuid;let c=pool.get(key)?.pop();
    if(!c){c=m.material.clone();c.onBeforeCompile=actorCompile;c.customProgramCacheKey=()=>'fw-actor';if(typeof Glow!=='undefined')Glow.lit(c,true);c.userData.fwBase=key;}
    own.set(c,u);if(compiled.has(c))Object.assign(compiled.get(c),u);
    swap.set(m.material,c);mats.push([c,m.material]);
   }
   m.material=swap.get(m.material);
  });
  a={u,mats,root};actors.set(root,a);
  return a;
 }
 function hit(root,k=1){if(root)actor(root).u.fwHit.value=Math.max(actor(root).u.fwHit.value,k);}
 // 0..1: how far fresh snow has closed over a body (play.js sinks it meanwhile).
 function bury(root,k){if(root)actor(root).u.fwBurn.value=Math.max(0,Math.min(1,k));}
 function release(root){
  root.userData.skin?.skeleton.dispose(); // frees its bone texture
  const a=actors.get(root);if(!a)return;
  actors.delete(root);
  for(const [c] of a.mats){
   own.delete(c);const key=c.userData.fwBase;
   if(!pool.has(key))pool.set(key,[]);
   const list=pool.get(key);if(list.length<48)list.push(c);else c.dispose();
  }
 }

 // ---------- per frame ----------
 const tmp=new T.Vector3(),tmp2=new T.Vector3();
 const night=()=>{const D=typeof Daycycle!=='undefined'?Daycycle:null;return D?1-D.daylight:1;};
 let started=false;
 function frame(dt,time,vista,x,z){
  const D=typeof Daycycle!=='undefined'?Daycycle:null,snowfall=D?D.snowfall:.6;
  M.clock+=dt;U.fwClock.value=M.clock;
  // Cover grows while it snows harder than a light flurry and recedes slowly.
  if(!started){U.fwSnowCover.value=.4+.45*snowfall;started=true;}
  U.fwSnowCover.value=Math.max(.25+(typeof freshSnow!=='undefined'?freshSnow*1.1:0),Math.min(1,U.fwSnowCover.value+(snowfall-.32)*dt/420));
  // Wind strength from the same gust pattern as the flakes (weather.js).
  const t=M.clock,gust=.55+.35*snowfall+.25*Math.sin(.64*t)+.1*Math.sin(1.33*t+1.7)+(typeof Climate!=='undefined'?1.1*Climate.now.gale:0);
  U.fwWind.value.set(.985,Math.max(.15,gust),.17);
  for(const a of actors.values())if(a.u.fwHit.value>0)a.u.fwHit.value=Math.max(0,a.u.fwHit.value-dt*7.5);
  const dark=night();
  for(const s of vehicles){
   const r=s.root;
   if(!r.parent){s.last=null;continue;}
   r.getWorldPosition(tmp);
   const speed=s.last&&dt>0?tmp.distanceTo(s.last)/dt:0;
   (s.last||(s.last=new T.Vector3())).copy(tmp);
   const ud=r.userData,live=!!ud.live,u=s.u;
   // Driving blows the dusting off and the heater clears the glass; a parked
   // car slowly collects snow and rime again.
   if(speed>1.5)u.fwLoad.value=Math.max(0,u.fwLoad.value-dt*Math.min(1,speed/9)*.09);
   else u.fwLoad.value=Math.min(1,u.fwLoad.value+dt*snowfall/520);
   if(live)u.fwRime.value=Math.max(0,u.fwRime.value-dt/22);
   else u.fwRime.value=Math.min(.95,u.fwRime.value+dt*(.25+.75*dark)/700);
   if(!r.visible)continue;
   const dx=tmp.x-x,dz=tmp.z-z;if(dx*dx+dz*dz>48*48)continue;
   // Light bars: driven, or parked at night (police only).
   if(ud.beacons){
    const on=live||(s.kind==='police'&&dark>.55);
    ud.beacon?.(M.clock+s.phase,on);
    if(on)for(const b of ud.beacons)if(b.lit){
     r.localToWorld(tmp2.set(...b.at));
     Lights.request(tmp2.x,tmp2.y+.5,tmp2.z,b.on,s.kind==='police'?6:4,s.kind==='police'?10:8,2);
    }
   }
   // A heavily damaged vehicle burns under the hood.
   const zones=ud.zones;
   const heavy=zones&&(zones[0]>=.85||zones[0]+zones[1]+zones[2]+zones[3]>=2.2);
   if(heavy&&typeof Fx!=='undefined'){
    const S=Actors.VEHICLES[s.kind]||Actors.VEHICLES.pickup;
    r.localToWorld(tmp2.set(0,S.h*.7,S.hl*.6));
    s.fire+=dt;
    Fx.fire(tmp2.x,tmp2.y,tmp2.z,dt);
    const f=.72+.18*Math.sin(M.clock*17+s.fire)+.1*Math.sin(M.clock*31.7);
    Lights.request(tmp2.x,tmp2.y+.5,tmp2.z,0xff7a2a,8*f,9,3);
   }
   // Exhaust of the running engine in the cold air.
   if(live&&typeof Fx!=='undefined'){
    const S=Actors.VEHICLES[s.kind]||Actors.VEHICLES.pickup;
    s.smoke+=dt*(9+Math.min(18,speed*1.5));
    while(s.smoke>1){
     s.smoke--;
     r.localToWorld(tmp2.set(-S.hw*.45,.34,-S.hl-.05));
     r.localToWorld(tmp.set(-S.hw*.45,.34,-S.hl-1.2));
     Fx.emit('smoke',tmp2.x,tmp2.y,tmp2.z,(tmp.x-tmp2.x)*.7,.25,(tmp.z-tmp2.z)*.7);
    }
   }
  }
  // Some street lamps flicker; their output (spot, beam, halo) follows lamp.dim.
  const county=vista&&vista.county;
  if(county)for(const p of county.posts){
   if(p.t>=0||p.lamp.broken)continue;
   if(Math.abs(p.x-x)>45||Math.abs(p.z-z)>45)continue;
   const f=Lights.flicker(p.x,p.z,M.clock);
   if(f>=1&&p.fwDim===undefined)continue;
   if(f>=1){delete p.lamp.dim;p.fwDim=undefined;}else{p.lamp.dim=Math.max(.04,f);p.fwDim=f;}
   if(p.dayOn)p.mesh.traverse(m=>{if(m.isSprite)m.visible=f>.3&&!p.lamp.veiled;});
  }
  if(typeof Fx!=='undefined')Fx.update(dt,vista);
  Lights.flush(x,z);
 }
 const M={uniforms:U,layers,EARTH,snowify,windDepth,vehicle,hit,bury,release,frame,clock:0,
  // lighting.js hands over the two nearest street bulbs.
  bulbs(list){U.fwBulbs.value=list;}};
 return M;
})();

var Lights=(()=>{
 const T=THREE,N=4,MAX=48;
 const reqs=Array.from({length:MAX},()=>({x:0,y:0,z:0,color:0,i:0,r:8,p:1,s:0}));
 let count=0,pool=[];
 const hash=(a,b)=>{const s=Math.sin(a*127.1+b*311.7)*43758.5453;return s-Math.floor(s);};
 const noise1=t=>{const i=Math.floor(t),f=t-i,u=f*f*(3-2*f);return hash(i,3.7)*(1-u)+hash(i+1,3.7)*u;};
 function init(scene){
  if(pool.length)return pool;
  for(let i=0;i<N;i++){
   const l=new T.PointLight(0xffffff,0,8,2);l.castShadow=false;l.position.set(0,-50,0);
   scene.add(l);pool.push(l);
  }
  return pool;
 }
 function request(x,y,z,color,intensity,radius=8,priority=1){
  if(count>=MAX||!(intensity>0))return;
  const q=reqs[count++];q.x=x;q.y=y;q.z=z;q.color=color;q.i=intensity;q.r=radius;q.p=priority;
 }
 // Pick the strongest requests near the focus; unused lights go dark but stay
 // in the scene (same NUM_POINT_LIGHTS, no recompilation).
 function flush(fx,fz){
  const D=typeof Daycycle!=='undefined'?Daycycle:null,adapt=D?Math.max(D.exposure,.25):1;
  for(let i=0;i<count;i++){const q=reqs[i],d2=(q.x-fx)**2+(q.z-fz)**2;q.s=q.p*q.i/(1+d2/300);}
  for(let k=0;k<pool.length;k++){
   let best=-1,score=0;
   for(let i=0;i<count;i++)if(reqs[i].s>score){score=reqs[i].s;best=i;}
   const l=pool[k];
   if(best<0){l.intensity=0;continue;}
   const q=reqs[best];q.s=0;
   l.position.set(q.x,q.y,q.z);l.color.setHex(q.color);l.distance=q.r;l.intensity=q.i*adapt;
  }
  count=0;
 }
 // About one lamp in seven has a failing ballast: mostly on, now and then a
 // burst of rapid dropouts. Returns 1 for steady lamps.
 function flicker(x,z,t){
  const h=hash(x*.71,z*.37);
  if(h>.15)return 1;
  if(noise1(t*.4+h*61)<.62)return 1;
  const f=noise1(t*21+h*13);
  return f>.52?1:f>.3?.4:.06;
 }
 return {init,request,flush,flicker,get pool(){return pool;}};
})();
if(typeof window!=='undefined'){window.Materials=Materials;window.Lights=Lights;}
