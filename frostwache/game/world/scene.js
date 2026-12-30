'use strict';
/* Daycycle: game clock, sun and moon paths and the light palette for Pinebrook
   in late December (44.6° N). Pure JavaScript so tests can load it without
   WebGL. Vista applies the values to Three.js lights every frame.
   Public API (read-only unless noted):
    Daycycle.time        hours 0..24 (write via set(h))
    Daycycle.set(h)      jump to an hour; Daycycle.speed scales the clock (writable)
    Daycycle.length      real seconds per game day (writable, default 1440 = 24 min)
    Daycycle.paused      stop the clock (writable)
    Daycycle.elevation   sun elevation in degrees
    Daycycle.sun / moon  unit vectors towards sun / moon {x,y,z}, +x east, +z south
    Daycycle.key         direction of the shadow-casting light (sun or moon)
    Daycycle.daylight    0 night .. 1 full day (smooth through twilight)
    Daycycle.twilight    0..1, peaks around sunrise and sunset (golden/blue hour)
    Daycycle.exposure    1 at night .. ~.17 at noon; scale artificial lights by it
    Daycycle.snowfall    0..1 slowly varying snowfall/fog strength
    Daycycle.lampOn(x,z) 0..1 photocell state of a street lamp at that position
    Daycycle.uniforms    shared Three.js uniforms for custom shaders (see below)
*/
const Daycycle=(()=>{
 const RAD=Math.PI/180,LAT=44.6*RAD,DEC=-23.2*RAD;
 const clamp01=t=>t<0?0:t>1?1:t;
 const smoothstep=(a,b,x)=>{const t=clamp01((x-a)/(b-a));return t*t*(3-2*t);};
 const lin=c=>c<=.04045?c/12.92:Math.pow((c+.055)/1.055,2.4);
 const rgb=h=>[lin((h>>16&255)/255),lin((h>>8&255)/255),lin((h&255)/255)];
 // Palette keyed by sun elevation in degrees. Colours are sRGB hex, mixed in
 // linear light. The first row reproduces the original night look exactly.
 const sky=[
  // el,  hemisphere sky, ground, intensity, fog,     haze
  [-14, 0x839dd9,0x536889,.09, 0x1b2b48,0x3e4f6b],
  [-8,  0x7d97d4,0x55688e,.15, 0x24375c,0x485b7d],
  [-3.5,0x8ba3dc,0x6b7a9f,.36, 0x41567f,0x63749a],
  [0,   0xb3a6d0,0x8f8fae,.62, 0x9a8daa,0xab9fb6],
  [4,   0xb4b6e0,0xa8a8c0,.70, 0xb3acbd,0xc2b9c4],
  [10,  0xadc2ea,0xbfc8d9,.77, 0xb9c6d9,0xc6d0de],
  [22,  0xa6bfec,0xcbd3e2,.8,0xbfcde1,0xcad5e5]
 ].map(([el,s,g,i,f,h])=>({el,sky:rgb(s),ground:rgb(g),hemi:i,fog:rgb(f),haze:rgb(h)}));
 const sunKeys=[
  [-1.5,0xff5a1e,0],[0,0xff6a30,.8],[2.5,0xff8a4c,2.0],[6,0xffab70,2.8],
  [12,0xffd3a6,3.9],[18,0xffe4c6,4.3],[25,0xffefdc,4.4]
 ].map(([el,c,i])=>({el,color:rgb(c),i}));
 const MOON=rgb(0x90b6ff),MOON_I=.136;
 const lerp=(a,b,t)=>a+(b-a)*t;
 function sample(table,el){
  if(el<=table[0].el)return [table[0],table[0],0];
  for(let i=1;i<table.length;i++)if(el<=table[i].el){
   const a=table[i-1],b=table[i];return [a,b,smoothstep(a.el,b.el,el)];
  }
  const z=table[table.length-1];return [z,z,0];
 }
 const mix3=(out,a,b,t)=>{for(let i=0;i<3;i++)out[i]=lerp(a[i],b[i],t);return out;};
 const hash=(x,z)=>{const s=Math.sin(x*127.1+z*311.7)*43758.5453;return s-Math.floor(s);};
 // Slow 1D value noise over game hours for snowfall variation.
 const noise1=t=>{const i=Math.floor(t),f=t-i,u=f*f*(3-2*f);return lerp(hash(i,7.1),hash(i+1,7.1),u);};
 const D={
  time:1,days:0,length:1440,speed:1,paused:false,
  elevation:0,azimuth:0,moonElevation:0,
  sun:{x:0,y:-1,z:0},moon:{x:0,y:1,z:0},key:{x:0,y:1,z:0},
  daylight:0,twilight:0,exposure:1,snowfall:.6,
  sunColor:[0,0,0],sunIntensity:0,moonIntensity:0,keyColor:[0,0,0],keyIntensity:0,
  skyColor:[0,0,0],groundColor:[0,0,0],hemi:0,fog:[0,0,0],haze:[0,0,0],
  reflectLow:[0,0,0],reflectHigh:[0,0,0],reflectFrost:[0,0,0],
  uniforms:null,
  set(h){this.time=((h%24)+24)%24;this.compute();return this;},
  advance(dt){
   if(this.paused||!(dt>0))return this;
   this.time+=dt*24*this.speed/this.length;
   while(this.time>=24){this.time-=24;this.days++;}
   return this.compute();
  },
  // Photocells differ a little: lamps switch on between 3° and 5.5° solar elevation
  // and reach full output within ~.7°, a few real seconds at the default speed.
  lampOn(x=0,z=0){return clamp01((3+2.5*hash(x,z)-this.elevation)/.7);},
  lampThreshold(x=0,z=0){return 3+2.5*hash(x,z);},
  // Sun position from hour angle, latitude and declination (solar time).
  solar(h){
   const H=(h-12)*15*RAD;
   const sinEl=Math.sin(LAT)*Math.sin(DEC)+Math.cos(LAT)*Math.cos(DEC)*Math.cos(H);
   const el=Math.asin(sinEl);
   const az=Math.atan2(Math.sin(H),Math.cos(H)*Math.sin(LAT)-Math.tan(DEC)*Math.cos(LAT))+Math.PI;
   return {el:el/RAD,az:az/RAD,x:Math.sin(az)*Math.cos(el),y:sinEl,z:-Math.cos(az)*Math.cos(el)};
  },
  // A stylised moon: culminates at 1:00 in the north-west at 38°, the
  // direction of the original fixed moonlight, rising ~17:00, setting ~9:00.
  lunar(h){
   let m=h-1;m-=24*Math.round(m/24);
   const az=(306+m*7.5)*RAD,el=38*Math.cos(m*Math.PI/16)*RAD;
   return {el:el/RAD,x:Math.sin(az)*Math.cos(el),y:Math.sin(el),z:-Math.cos(az)*Math.cos(el)};
  },
  compute(){
   const s=this.solar(this.time),m=this.lunar(this.time);
   this.elevation=s.el;this.azimuth=s.az;this.moonElevation=m.el;
   Object.assign(this.sun,{x:s.x,y:s.y,z:s.z});Object.assign(this.moon,{x:m.x,y:m.y,z:m.z});
   const el=s.el,evening=this.time>12;
   this.daylight=smoothstep(-8,10,el);
   this.twilight=Math.exp(-(((el-1)/5)**2));
   this.exposure=lerp(1,.17,Math.pow(this.daylight,.8));
   const total=this.days*24+this.time;
   const W=typeof Climate!=='undefined'?Climate.now:null;
   this.snowfall=W?W.snow:clamp01(.15+.95*noise1(total/5.3+.37)-.12*noise1(total/1.7));
   // Ambient palette; mornings lean pink, evenings lean amber.
   const [a,b,t]=sample(sky,el);
   mix3(this.skyColor,a.sky,b.sky,t);mix3(this.groundColor,a.ground,b.ground,t);
   mix3(this.fog,a.fog,b.fog,t);mix3(this.haze,a.haze,b.haze,t);
   this.hemi=lerp(a.hemi,b.hemi,t);
   const tw=this.twilight*smoothstep(-6,-1,el);
   const tint=evening?[1.07,.98,.86]:[1.03,.95,1.03];
   for(const c of [this.skyColor,this.fog,this.haze])for(let i=0;i<3;i++)c[i]*=lerp(1,tint[i],tw);
   const [p,q,u]=sample(sunKeys,el);
   mix3(this.sunColor,p.color,q.color,u);
   // Evening light is more golden than the rosier dawn.
   if(evening){this.sunColor[1]*=lerp(1,1.1,this.twilight);this.sunColor[2]*=lerp(1,.8,this.twilight);}
   this.sunIntensity=lerp(p.i,q.i,u);
   // Moonlight fades as the sky brightens; it vanishes before the sun rises.
   this.moonIntensity=MOON_I*smoothstep(0,9,m.el)*(1-smoothstep(-9,-2.5,el));
   // Overcast: less direct light, a brighter and greyer dome.
   if(W){
    this.sunIntensity*=1-.88*W.dim;this.moonIntensity*=1-.5*W.dim;this.hemi*=1+.16*W.dim*this.daylight;
    const grey=.55*W.dim;
    for(const c of [this.fog,this.haze]){const l=c[0]*.25+c[1]*.6+c[2]*.15;for(let i=0;i<3;i++)c[i]=lerp(c[i],l*[.95,1,1.07][i],grey);}
   }
   const sunKey=el>-2;
   const k=sunKey?s:m;
   // Lighting direction keeps at least 12° elevation: a grazing sun would
   // leave the snow unlit by the key light in this top-down view, while 12°
   // still casts shadows almost five times as long as the object is tall.
   const floor=Math.sin(12*RAD),h=Math.hypot(k.x,k.z)||1,ky=Math.max(k.y,floor),kh=Math.sqrt(1-ky*ky);
   Object.assign(this.key,{x:k.x/h*kh,y:ky,z:k.z/h*kh});
   this.keyIntensity=sunKey?this.sunIntensity:this.moonIntensity;
   this.keyColor=sunKey?this.sunColor:MOON;
   // Environment seen in glossy paint: ground bounce, sky and a bright horizon.
   const d=this.daylight;
   mix3(this.reflectLow,[.015,.021,.036],[.30,.32,.36],d);
   mix3(this.reflectHigh,[.066,.118,.213],[.26,.40,.72],d);
   mix3(this.reflectFrost,[.11,.136,.203],this.fog.map(c=>c*.8),d);
   for(let i=0;i<3;i++)this.reflectFrost[i]+=this.sunColor[i]*.35*this.twilight*d;
   if(this.uniforms)this.sync();
   return this;
  },
  // Shared uniforms. Plug into a shader with Object.assign(shader.uniforms,Daycycle.uniforms).
  //  dayLight (float 0..1), dayExposure (float), daySnowfall (float),
  //  sunDirection (vec3 towards the sun), sunLight (vec3 colour*intensity, linear),
  //  keyDirection (vec3 towards the shadow-casting light), skyLight, horizonLight (vec3 linear).
  bind(THREE){
   if(this.uniforms)return this.uniforms;
   const V=()=>({value:new THREE.Vector3()}),F=v=>({value:v});
   this.uniforms={dayLight:F(0),dayExposure:F(1),daySnowfall:F(.6),
    sunDirection:V(),sunLight:V(),keyDirection:V(),skyLight:V(),horizonLight:V()};
   this.sync();return this.uniforms;
  },
  sync(){
   const u=this.uniforms;
   u.dayLight.value=this.daylight;u.dayExposure.value=this.exposure;u.daySnowfall.value=this.snowfall;
   u.sunDirection.value.set(this.sun.x,this.sun.y,this.sun.z);
   u.keyDirection.value.set(this.key.x,this.key.y,this.key.z);
   const s=this.sunColor,i=this.sunIntensity;u.sunLight.value.set(s[0]*i,s[1]*i,s[2]*i);
   const c=this.skyColor,h=this.hemi;u.skyLight.value.set(c[0]*h,c[1]*h,c[2]*h);
   u.horizonLight.value.set(...this.fog);
  }
 };
 // Optional start hour from the address, e.g. index.html?zeit=12
 try{const h=parseFloat(new URLSearchParams(location.search).get('zeit'));if(isFinite(h))D.time=h;}catch{}
 D.compute();
 if(typeof THREE!=='undefined')D.bind(THREE);
 return D;
})();
if(typeof window!=='undefined')window.Daycycle=Daycycle;
/* Contact-hardening shadows for the sun and moon (PCSS approximation).
   Lights that set shadow.radius > 8 use a blocker search and a Vogel-disk
   PCF whose radius grows with the distance between occluder and receiver.
   The disk is rotated per pixel with interleaved gradient noise. All other
   shadows keep the stock PCFSoft filter. radius-8 = maximum penumbra in texels.
   Penumbra scale: 134 m depth range, 48 m frustum, ~.02 rad apparent source. */
function softenShadows(T){
 const chunk=T.ShaderChunk.shadowmap_pars_fragment;
 if(chunk.includes('softKeyShadow'))return;
 const head=`
	float softKeyShadow( sampler2D map, vec2 size, float radius, vec3 c ) {
		float maxR = radius - 8.0;
		vec2 texel = 1.0 / size;
		float a = 6.2831853 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) );
		mat2 rot = mat2( cos( a ), sin( a ), -sin( a ), cos( a ) );
		float blockers = 0.0, sum = 0.0;
		for ( int i = 0; i < 8; i ++ ) {
			float r = sqrt( ( float( i ) + .5 ) / 8.0 ), t = float( i ) * 2.39996;
			vec2 o = rot * vec2( cos( t ), sin( t ) ) * r * maxR * texel;
			float d = unpackRGBAToDepth( texture2D( map, c.xy + o ) );
			if ( d < c.z ) { sum += d; blockers += 1.0; }
		}
		if ( blockers < .5 ) return 1.0;
		float gap = c.z - sum / blockers;
		float spread = clamp( gap * size.x * .0558, 1.25, maxR );
		float lit = 0.0;
		for ( int i = 0; i < 12; i ++ ) {
			float r = sqrt( ( float( i ) + .5 ) / 12.0 ), t = float( i ) * 2.39996;
			vec2 o = rot * vec2( cos( t ), sin( t ) ) * r * spread * texel;
			lit += step( c.z, unpackRGBAToDepth( texture2D( map, c.xy + o ) ) );
		}
		return lit / 12.0;
	}
	float getShadow(`;
 let out=chunk.replace('float getShadow(',head);
 out=out.replace(/#elif defined\( SHADOWMAP_TYPE_PCF_SOFT \)/,'#elif defined( SHADOWMAP_TYPE_PCF_SOFT )\n\t\t\tif ( shadowRadius > 8.0 ) shadow = softKeyShadow( shadowMap, shadowMapSize, shadowRadius, shadowCoord.xyz ); else {');
 out=out.replace(/(\n\s*)#elif defined\( SHADOWMAP_TYPE_VSM \)/,'$1}$1#elif defined( SHADOWMAP_TYPE_VSM )');
 if(out.split('softKeyShadow').length===3)T.ShaderChunk.shadowmap_pars_fragment=out;
}
class Vista{
 constructor(canvas){
  const renderer=this.renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false});
  const gl=renderer.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info');
  this.soft=Boolean(info&&/swiftshader|llvmpipe/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)));
  const low=this.low=this.soft||matchMedia('(pointer:coarse)').matches;
  if(!low)softenShadows(T);
  Daycycle.bind(T);
  const scene=this.scene=new T.Scene();
  scene.background=new T.Color(0x111f34);
  const camera=this.camera=new T.OrthographicCamera(-16,16,10,-10,-70,205);
  this.yaw=Math.PI/4;this.frameHeight=19.5;this.target=new T.Vector3();camera.userData.subject=this.target;this.zoom=1;
  this.resize();
  scene.fog=new T.Fog(0x1b2b48,38,86);
  this.sun=new T.DirectionalLight(0x90b6ff,.136);this.sun.castShadow=true;
  const s=this.sun.shadow;
  s.mapSize.setScalar(low?1024:4096);Object.assign(s.camera,{left:-24,right:24,top:24,bottom:-24,near:1,far:135});s.camera.updateProjectionMatrix();s.normalBias=.026;s.bias=-.00016;
  // radius>8 selects the contact-hardening filter: up to 18 texels (~21 cm) of penumbra.
  s.radius=low?2:26;
  this.sky=new T.HemisphereLight(0x839dd9,0x536889,.09);
  scene.add(this.sun,this.sun.target,this.sky);
  this.selfLit=new Set();this.selfLitScan=0;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const snow=this.snow=new Snowpack(low?8:12);
  this.land=makeTerrain(scene,snow,low);this.county=new County(scene,low);
  this.county.camera=camera;this.revealActor();
  this.truck=Actors.truck();this.hero=Actors.person(0);if(typeof Wear!=='undefined')Wear.dress(this.hero);scene.add(this.truck,this.hero);
  this.settle(this.truck,1,1.6,Math.PI*.5,true);
  this.settle(this.hero,-2,3.55,2.15);

  this.flakes=new SnowGL(scene,low);
  this.powder();
  this.stash=[];
  this.torch=new T.PointLight(0xffac4d,0,6);scene.add(this.torch);
  this.beams=new Beams(scene,this.truck,this.county);if(typeof Wild!=='undefined')Wild.attach(this);
  this.localLights=new NightLights(scene,this.county,this.truck,low);
  // Four shadowless point lights for beacons, fires and sparks (materials.js).
  Lights.init(scene);
  this.atmosphere=new Atmosphere(renderer,low,this.beams);
  this.fill=new T.PointLight(0xc8dcff,2,4,2);scene.add(this.fill);
  this.trauma=0;this.shakeTime=0;
  this.keyDir=new T.Vector3(-44,43,-32).normalize();this.keyRight=new T.Vector3();this.keyUp=new T.Vector3();
  this.lastTarget=null;this.pan=new T.Vector2();
  this.applyDaylight(0);
 }
 // Copy the Daycycle palette into the lights, fog and self-lit materials.
 applyDaylight(dt){
  const D=Daycycle,scene=this.scene;
  this.sun.color.setRGB(...D.keyColor);this.sun.intensity=D.keyIntensity;
  this.sky.color.setRGB(...D.skyColor);this.sky.groundColor.setRGB(...D.groundColor);this.sky.intensity=D.hemi;
  // In the tunnel a little light from lamps out of sight, red once the alarm runs.
  if(this.buried){const a=(this.county.openHouse?.alarm||0)*(.5+.5*Glow.U.mlOn.value.z);this.sky.color.setRGB(mix(.42,1,a),mix(.5,.2,a),mix(.6,.16,a));this.sky.intensity=D.hemi*mix(2.1,2.6,a);}
  // Heavier snowfall pulls the fog in; daylight lets the eye see further.
  const thick=1+.5*(D.snowfall-.67)+.3*Climate.now.fog,reach=1+.28*D.daylight;
  scene.fog.color.setRGB(...D.fog);scene.fog.near=38*reach/thick;scene.fog.far=86*reach/thick;
  scene.background.setRGB(...D.fog).multiplyScalar(.62);
  // Windows, bulbs and halos are HDR emitters. Follow the eye's adaptation:
  // dimmed by day, but windows stay faintly warm.
  if((this.selfLitScan-=dt)<=0){
   this.selfLitScan=1.5;
   scene.traverse(o=>{
    const m=o.material;
    if(!m||this.selfLit.has(m)||m.toneMapped!==false)return;
    if((m.isMeshBasicMaterial&&m.vertexColors)||m.isSpriteMaterial){m.userData.litBase=m.color.clone();this.selfLit.add(m);}
   });
  }
  const glow=Math.max(D.exposure,.3);
  for(const m of this.selfLit)m.color.copy(m.userData.litBase).multiplyScalar(glow);
  // Street lamp heads go dark by day (same convention as county.topple()).
  for(const p of this.county.posts){
   if(p.t>=0||p.lamp.broken){p.dayOn=undefined;continue;}
   const on=D.lampOn(p.lamp.x,p.lamp.z)>.35;
   if(p.dayOn===on)continue;
   p.dayOn=on;
   this.glassOff??=new T.MeshStandardMaterial({color:0x8a8a84,roughness:.35});
   p.mesh.traverse(m=>{
    if(m.isSprite)m.visible=on&&!p.lamp.veiled;
    else if(m.isMesh&&!m.castShadow){
     if(on){if(m.userData.lit)m.material=m.userData.lit;}
     else{m.userData.lit??=m.material;m.material=this.glassOff;}
    }
   });
  }
 }
 // Feedback for impacts, 0..1 accumulates and decays within half a second.
 shake(amount){if(this.still)return;this.trauma=clamp(this.trauma+amount,0,.85);}
 // Only foreground scenery can occlude the avatar in the fixed projection.
 // Fade a soft aperture in view space, following the actor even during camera lag.
 revealActor(){
  const center=this.focusInView=new T.Vector4();
  const cut=this.cutaway=new T.Vector4(),openK=this.openK={value:1},own=new Set([Buildings.solidMat,Buildings.litMat,Buildings.deadMat]);this.county.smooth=true;
  const materials=new Set();
  for(const root of [...this.county.meshes,...this.county.batch,...(this.county.lot?this.county.lot.ready().meshes:[])]){
   if(root===this.county.batch[4])continue;
   root.traverse(m=>{if(m.isMesh)materials.add(m.material)});
  }
  // The dark glass of the lamps by day needs the cut as well, or it hangs in the room.
  materials.add(this.glassOff??=new T.MeshStandardMaterial({color:0x8a8a84,roughness:.35}));
  for(const mat of materials){
   const compile=mat.onBeforeCompile;
   mat.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer);
    shader.uniforms.avatar={value:center};
    shader.uniforms.cutaway={value:cut};shader.uniforms.openK=openK;shader.uniforms.fronts={value:own.has(mat)?1:0};
    shader.vertexShader='varying vec3 obstacle;\n'+shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n obstacle=mvPosition.xyz;');
    shader.fragmentShader='varying vec3 obstacle; uniform vec4 avatar,cutaway;uniform float openK,fronts;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
     #include <clipping_planes_fragment>
     if(cutaway.w>.5){
      // Project each exterior fragment onto the open floor along the
      // isometric view ray. Also clear the silhouettes of the high walls.
      vec3 local=(obstacle-cutaway.xyz)*mat3(viewMatrix);
      vec2 under=local.xz-local.y;
      vec2 room=vec2(floor(cutaway.w)*.1,fract(cutaway.w)*100.)+.1;
      float t=clamp(min(room.x-under.x,room.y-under.y),0.,2.65);
      bool column=local.y>-.08&&all(lessThanEqual(abs(under+t),room+.01));
      // Opening and closing: the house melts away from the roof downwards.
      if(openK>.999){if(column)discard;}
      else if(column||fronts>.5&&local.y>-.9&&all(lessThan(abs(local.xz),room+vec2(3.2,3.4)))){
       float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
       if(grain*.5+.5*clamp(1.-local.y/8.,0.,1.)<openK*1.01)discard;
      }
     }
     vec3 ahead=obstacle-avatar.xyz;
     if(ahead.z>.37&&(fronts<.5||openK>.999)){
      float d=length(ahead.xy)/avatar.w;
      float fade=(1.-smoothstep(.65,1.26,d))*smoothstep(.37,1.36,ahead.z);
      float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      if(fade>noise)discard;
     }`);
   };
  }
 }
 settle(m,x,z,yaw,car=false){
  const ridge=bridge(x,z)?0:.28*(1-smooth(0,1.15,abs(roadDist(x,z)-5.04)))*smooth(10,19,waterDist(x,z));
  const y=ground(x,z)+ridge*(car?.28:1),sink=this.snow.depth(x,z);
  const up=m===this.hero&&(this.county.perch||this.county.up!=null);
  const hard=!car&&(up||this.county.roomAt(x,z)||this.county.porchAt(x,z));
  const sole=!car&&this.snow.floorAt?this.snow.floorAt(x,z):0;
  m.position.set(x,hard?(up?this.county.standY(x,z):this.county.walkY(x,z)):y+sole-sink*(car?.2:.53)-(car?.048:.032),z);
  m.rotation.order='YXZ';m.rotation.y=yaw;
  if(car){
   const u=sin(yaw),v=cos(yaw);
   const get=(a,b)=>ground(x+u*a+v*b,z+v*a-u*b);
   m.rotation.x=Math.atan((get(-1.6,0)-get(1.6,0))/3.2);
   m.rotation.z=Math.atan((get(0,.92)-get(0,-.92))/1.84);
  }
 }
 frameCamera(){
  const c=this.camera,h=this.frameHeight*.5,w=h*(innerWidth/innerHeight);
  Object.assign(c,{left:-w,right:w,top:h,bottom:-h});c.updateProjectionMatrix();
 }
 resize(){
  let w=innerWidth,h=innerHeight;
  this.frameCamera();
  this.renderer.setPixelRatio((this.sharp||1)*Math.min(devicePixelRatio*((this.sharp||1)>1?1.5:1),1.75,Math.sqrt((this.soft?790000:this.low?1170000:2500000)/(w*h))));
  this.renderer.setSize(w,h,false);
 }

 powder(){
  this.motes=[];this.dustPos=new Float32Array(900);this.dustPos.fill(-1000);
  let geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(this.dustPos,3));
  this.puffs=new T.Points(geo,new T.PointsMaterial({color:0xe9f1ff,size:.068,transparent:true,opacity:.74,depthWrite:false}));
  this.puffs.frustumCulled=false;this.scene.add(this.puffs);
 }
 // Below the mountain (tunnel.js): no snow, no fields, no sky.
 under(on){for(const m of this.land.patches)m.visible=!on;this.flakes.mesh.visible=!on;this.buried=this.county.buried=!!on;this.county.last.x=1e9;Materials.uniforms.fwDry.value=on?0:1;}
 spray(x,z,dx,dz,count){
  for(let i=0;i<count&&this.motes.length<300;i++)this.motes.push({x,y:ground(x,z)+.045,z,dx:dx+range(-1.6,1.6),dz:dz+range(-1.6,1.6),dy:range(.35,2.66),t:range(.22,.6)});
 }
 paint(p,car,dt,time,driving=false,snap=false,ready=null){
  const x=p.x,z=p.z,y=this.county.standY(x,z);
  this.land.update(x,z,time);this.frames=(this.frames||0)+1;if(!this.low||this.frames%2)this.snow.flush(this.renderer);this.county.stream(x,z,this.land.uniforms);
  this.county.reveal(x,z,driving);
  const open=this.county.ease(dt,snap),shown=this.county.openHouse||this.county.fade?.h;this.openK.value=this.county.fade?open:1;
  const room=this.county.openHouse;
  this.land.contacts.update(this.county,x,z);
  this.land.uniforms.autoPos.value.set(car.x,car.z,sin(car.yaw),cos(car.yaw));
  this.land.uniforms.dayExposure.value=Daycycle.exposure;

  for(let m of this.motes){m.t-=dt;m.x+=m.dx*dt;m.y+=m.dy*dt;m.z+=m.dz*dt;m.dy-=9.81*dt;}
  let live=0;
  for(const m of this.motes)if(m.t>0){
   this.motes[live]=m;this.dustPos[live*3]=m.x;this.dustPos[live*3+1]=m.y;this.dustPos[live*3+2]=m.z;live++;
  }
  this.motes.length=live;
  this.puffs.geometry.setDrawRange(0,this.motes.length);this.puffs.geometry.attributes.position.needsUpdate=true;
  Climate.update(Daycycle.days*24+Daycycle.time,dt);if(!(typeof Holo!=='undefined'&&Holo.open))Daycycle.advance(dt);this.applyDaylight(dt);
  // Snap the key light's projection (moon at night, sun by day) to its own
  // texel grid so small shadows stay stable while the camera crosses a metre
  // boundary. The direction only changes with the game clock.
  const key=Daycycle.key,dir=this.keyDir.set(key.x,max(key.y,.05),key.z).normalize();
  const right=this.keyRight.crossVectors(this.camera.up,dir).normalize();
  const up=this.keyUp.crossVectors(dir,right);
  if(!this.focusPoint){this.focusPoint=new T.Vector3();this.roomPoint=new T.Vector3();}
  // The mall is wider than the picture: its roof must shade all of it.
  // Outdoors the shaded square grows with the view (wide screens, zoomed out).
  // Its two sides are measured apart: the ground in the picture reaches far up
  // and down the screen, and where the map ended a hard edge of light ran along.
  const half=this.frameHeight*.5,wide=half*innerWidth/innerHeight*.7071,deep=half*1.7321,lens=this.sun.shadow.camera,cap=this.low?36:56;
  const reach=a=>room?.level?37:clamp(Math.ceil((Math.abs(a.x-a.z)*wide+Math.abs(a.x+a.z)*deep+Math.abs(a.y)*6+2)/4)*4,20,cap);
  const sx=reach(right),sy=reach(up);if(lens.right!==sx||lens.top!==sy){lens.left=-sx;lens.right=sx;lens.bottom=-sy;lens.top=sy;lens.updateProjectionMatrix();}
  const anchor=this.sun.target.position.set(x,y,z);
  for(const [axis,step] of [[right,2*sx/this.sun.shadow.mapSize.x],[up,2*sy/this.sun.shadow.mapSize.y]]){
   const d=axis.dot(anchor);anchor.addScaledVector(axis,Math.round(d/step)*step-d);
  }
  // Keep the light 69 m out along the ray as before; the shadow camera spans 1..135 m.
  this.sun.position.copy(anchor).addScaledVector(dir,69.4);
  // Phones take turns: the shadow map of the sky in one frame, a lamp's in the next.
  if(this.low&&!snap)this.sun.shadow.autoUpdate=!this.sun.shadow.map||this.frames%2===0;else this.sun.shadow.autoUpdate=true;
  // Orthographic ISO: equal foreshortening on X, Y, Z. Only the scale can change.
  const c=this.camera,k=snap?1:1-Math.exp(-dt*mix(11,3.1,smooth(0,.7,this.county.glide||0)));
  const desired=(innerWidth<innerHeight?25.5:19.5)*this.zoom*(driving?1.19:room&&!room.hall?.69:room?.86:1)*(this.county.perch?1.75:this.county.up!=null&&!this.county.upRoom&&y-ground(x,z)>3?1.18:1);
  this.frameHeight=mix(this.frameHeight,desired,k);this.frameCamera();
  const focus=this.focusPoint.set(x,y+.83,z);
  if(room&&!room.hall)focus.lerp(this.roomPoint.set(room.x,room.floor+.82,room.z),.64);
  this.target.lerp(focus,k);
  // Ground fog and drifting snow lie on the ground, whatever the player does above it.
  this.fogLevel=mix(this.fogLevel??y,room?room.floor:ground(x,z),k);
  // Screen-space pan velocity of the camera for the motion-blur pass (uv/s).
  // The orthographic camera only translates, so one vector covers every static pixel.
  if(this.lastTarget&&dt>0&&!snap){
   const e=c.matrixWorld.elements,mx=this.target.x-this.lastTarget.x,my=this.target.y-this.lastTarget.y,mz=this.target.z-this.lastTarget.z;
   const vx=(e[0]*mx+e[1]*my+e[2]*mz)/(2*c.right)/dt,vy=(e[4]*mx+e[5]*my+e[6]*mz)/(2*c.top)/dt;
   const k2=1-Math.exp(-dt*8);this.pan.x+=(vx-this.pan.x)*k2;this.pan.y+=(vy-this.pan.y)*k2;
  }else this.pan.set(0,0);
  (this.lastTarget||(this.lastTarget=new T.Vector3())).copy(this.target);
  this.land.view(this.target.x-x,this.target.y-ground(x,z),this.target.z-z,c.right,c.top);
  this.speed=driving?Math.abs(car.speed||0):0;
  c.position.copy(this.target).addScalar(22);
  c.lookAt(this.target);
  // Impact shake: a decaying trauma value moves the view, never the subject.
  // Smooth sines in the image plane keep the isometric framing readable.
  if(this.trauma>0){
   this.trauma=max(0,this.trauma-dt*1.9);this.shakeTime+=dt;
   const s=this.trauma*this.trauma*.16,t=this.shakeTime*31,e=c.matrix.elements;
   const ox=s*sin(t*1.7)+s*.5*sin(t*3.1+1.3),oy=s*sin(t*2.3+.7)+s*.5*sin(t*3.7);
   c.position.x+=e[0]*ox+e[4]*oy;c.position.y+=e[1]*ox+e[5]*oy;c.position.z+=e[2]*ox+e[6]*oy;
  }
  c.updateMatrixWorld();
  this.focusInView.set(x,y+.9,z,1).applyMatrix4(c.matrixWorldInverse);
  this.focusInView.w=driving?3.7:this.county.up!=null?.8:1.75; // up on a roof: do not cut a hole into it
  if(shown&&!shown.tube){this.cutaway.set(shown.x,shown.floor,shown.z,1).applyMatrix4(c.matrixWorldInverse);this.cutaway.w=roomCode(shown);}
  else this.cutaway.w=0;
  this.fill.position.set(x,y+2.4,z+.62);this.fill.intensity=(driving?.12:mix(.59,.96,open))*Math.max(Daycycle.exposure,.35);
  this.localLights.update(x,z,this.hero,!!this.lampOn,dt,driving,this.frames);
  Materials.frame(dt,time,this,x,z);if(typeof Room!=='undefined')Room.frame(dt,time,this,x,z);
  if(typeof Glow!=='undefined'){this.county.approach(x,z);Glow.frame(dt,time,this);}
  if(typeof Wild!=='undefined')Wild.frame(dt,time,this,x,z);
  // Warning lights of the staged scenes: phase 0 and .5 alternate, 2 stays on.
  for(const [m,p] of this.county.blinkers||[])m.visible=p>1||(time*1.7+p)%1<.5;
  // The winter deepens: fresh snow follows from the time played alone.
  setFreshSnow(snowfallBy(Daycycle.days*24+Daycycle.time));
  this.beams.update(x,z,time,this.localLights,this.land.uniforms.randMap.value);
  this.flakes.update(this,time,!!this.gpu);
  ready?.(); // camera is final: overlays that follow it (holo.js)
  this.atmosphere.draw(this,time);
  if(this.gpu){
   const ok=this.gpu.present(this.renderer.domElement,time,c,this);
   this.gpu.canvas.hidden=!ok||!this.gpu.ready;
   if(!ok){this.gpu.canvas.remove();this.gpu=null;document.body.classList.remove("with-gpu");}
  }
 }
}
