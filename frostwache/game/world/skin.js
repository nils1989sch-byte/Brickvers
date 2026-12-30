'use strict';
/* Skin: the fine surface of the user's models (skin-data.js, baked by
   art/skin/bake.py) and what glossy things mirror.

   Skin.on(mat,name,{depth,rough,metal})  gives a MeshStandardMaterial with a
                       colour map the normal, roughness and metalness maps of
                       that model. depth: strength of the relief.
   Skin.ready()      promise: all pictures requested so far are unpacked

   One texture per model: R/G normal x/y, B roughness, A metalness. The shader
   chunks of three.js read it when the material defines RELIEF. Phones get half
   the size. Works without data or DOM (Node tests): on() does nothing then. */
var Skin=(()=>{
 const T=THREE,D=typeof SKIN_DATA!=='undefined'?SKIN_DATA:null,maps=new Map(),jobs=[];
 const C=T.ShaderChunk,swap=(k,a,b)=>{if(C?.[k]?.includes(a))C[k]=C[k].replace(a,b);};
 swap('normal_fragment_maps','vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;',`
 #ifdef RELIEF
  vec3 mapN=vec3(relief.xy*2.-1.,0.);mapN.z=sqrt(max(.03,1.-dot(mapN.xy,mapN.xy)));
 #else
  vec3 mapN=texture2D(normalMap,vNormalMapUv).xyz*2.-1.;
 #endif`);
 // uv below -.5 marks fillers without a picture (autos.js).
 swap('roughnessmap_fragment','float roughnessFactor = roughness;',`float roughnessFactor=roughness;
 #ifdef RELIEF
  vec4 relief=texture2D(normalMap,vNormalMapUv);if(vNormalMapUv.x<-.5)relief=vec4(.5,.5,.9,0.);roughnessFactor*=relief.b;
 #endif`);
 swap('metalnessmap_fragment','float metalnessFactor = metalness;',`float metalnessFactor=metalness;
 #ifdef RELIEF
  metalnessFactor*=relief.a;
 #endif`);
 /* Everything with a gloss mirrors its surroundings: the snow below, a bright
    band at the horizon and the sky above, all taken from the hemisphere light,
    so day, night, weather and rooms need nothing of their own. Rough things
    get a blurred version. */
 swap('lights_fragment_maps','#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )',`
 #if !defined(USE_ENVMAP)&&defined(RE_IndirectSpecular)&&(NUM_HEMI_LIGHTS>0)
 {
  float rg=material.roughness;vec3 wr=inverseTransformDirection(normalize(mix(reflect(-geometryViewDir,geometryNormal),geometryNormal,rg*rg)),viewMatrix);
  radiance+=skyMirror(wr,rg);
  #ifdef USE_CLEARCOAT
   clearcoatRadiance+=skyMirror(inverseTransformDirection(reflect(-geometryViewDir,geometryClearcoatNormal),viewMatrix),material.clearcoatRoughness);
  #endif
 }
 #endif
 #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )`);
 swap('lights_physical_pars_fragment','struct PhysicalMaterial {',`
 #if NUM_HEMI_LIGHTS>0
  vec3 skyMirror(const in vec3 d,const in float rough){
   float soft=.05+.8*rough,up=smoothstep(-soft,soft,d.y+.03);
   vec3 sky=hemisphereLights[0].skyColor*mix(1.45,.72,smoothstep(0.,.95,d.y));
   vec3 land=hemisphereLights[0].groundColor*mix(.62,.95,smoothstep(0.,-.8,d.y)); // trees and houses, then snow
   vec3 band=(hemisphereLights[0].skyColor+hemisphereLights[0].groundColor)*.42*exp(-abs(d.y-.07)/(.05+rough*.5))*(1.-.7*rough);
   return (mix(land,sky,up)+band)*RECIPROCAL_PI;
  }
 #endif
struct PhysicalMaterial {`);
 const phone=typeof navigator!=='undefined'&&/Android|iPhone|iPad|Mobile/.test(navigator.userAgent||'');
 function texture(name){
  if(maps.has(name))return maps.get(name);
  const t=new T.DataTexture(new Uint8Array([128,128,205,0]),1,1,T.RGBAFormat);t.needsUpdate=true;maps.set(name,t);
  const im=new Image();im.src=D[name];
  jobs.push(im.decode().then(()=>{
   const S=im.naturalWidth/2,n=phone?S/2:S,c=document.createElement('canvas');c.width=2*n;c.height=2*n;
   const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(im,0,0,2*S,S,0,0,2*n,n);g.drawImage(im,0,S,S,S/2,0,n,2*n,n);
   const p=g.getImageData(0,0,2*n,2*n).data,o=new Uint8Array(n*n*4),row=2*n*4;
   for(let y=0;y<n;y++)for(let x=0,k=y*n*4,a=y*row,b=(y+n)*row;x<n;x++,k+=4,a+=4,b+=4){o[k]=p[a];o[k+1]=p[a+n*4];o[k+2]=p[b];o[k+3]=p[b+n*4];}
   t.dispose();t.image={data:o,width:n,height:n};t.wrapS=t.wrapT=T.RepeatWrapping;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.generateMipmaps=true;t.anisotropy=phone?2:8;t.needsUpdate=true;
  }).catch(()=>{}));
  return t;
 }
 function on(mat,name,{depth=1,rough=1,metal=1}={}){
  if(!D?.[name]||typeof Image==='undefined'||!mat?.isMeshStandardMaterial)return mat;
  mat.normalMap=texture(name);mat.normalScale.set(depth,depth);mat.roughness=rough;mat.metalness=metal;
  mat.defines={...mat.defines,RELIEF:''};mat.needsUpdate=true;
  // copy() of three.js resets the defines.
  const plain=mat.clone;mat.clone=function(){const c=plain.call(this);c.defines={...c.defines,RELIEF:''};c.clone=this.clone;return c;};
  return mat;
 }
 return {on,has:n=>!!D?.[n],ready:()=>Promise.all(jobs)};
})();
if(typeof window!=='undefined')window.Skin=Skin;
