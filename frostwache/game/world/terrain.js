'use strict';
// World axes are east, up, south. Distances are in metres.
const T=THREE, TAU=2*Math.PI, {sin,cos,hypot,abs,min,max,floor}=Math;
const clamp=(v,l=0,h=1)=>max(l,min(h,v)),mix=(a,b,t)=>a+(b-a)*t;
function smooth(l,h,x){let k=clamp((x-l)/(h-l));return k*k*(3-2*k)}
let seed=2117;
function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const range=(l,h)=>mix(l,h,random()), pick=a=>a[floor(random()*a.length)];
const roadsX=[-370,-82,82,365,466],roadsZ=[-280,0,280];
const east=z=>524+sin(z*.021)*14+sin(z*.044)*6;
const river=z=>202+sin(z*.019)*25+sin(z*.047)*8;
const widthRiver=z=>10+3*sin(.033*z)+8*smooth(180,120,abs(z+195));
const seaDist=(x,z)=>east(z)-x;
const bank=(x,z)=>abs(x-river(z))-widthRiver(z);
const roadDist=(x,z)=>min(abs(x+370),abs(x+82),abs(x-82),abs(x-365),abs(x-466),abs(z),abs(abs(z)-280));
const bridge=(x,z)=>abs(x-river(z))<26&&min(abs(z),abs(abs(z)-280))<4.9;
const waterDist=(x,z)=>min(seaDist(x,z),bank(x,z));
const land=(x,z)=>abs(z)<597&&x>-597&&(waterDist(x,z)>.65||bridge(x,z));
function naturalY(x,z){
 const coast=seaDist(x,z),side=bank(x,z);
 const rural=smooth(80,210,max(abs(x),abs(z)*1.6));
 let top=2.7+rural*(1.9*sin(x*.032+sin(.02*z))*cos(.037*z)+.8*sin(x*.083+z*.051)+3*sin(z*.014)*sin(x*.012));
 top=max(1.35,top)+smooth(370,590,max(-x,abs(z)))*(7+8*(.5+.5*sin(.06*x)*cos(.04*z)));
 top=mix(2.7,top,smooth(0,51,side));
 top=mix(clamp(side*.255,-2,2.7),top,smooth(6,17,side));
 return mix(clamp(coast*.122,-2,3.8),top,smooth(18,56,coast));
}
function ground(x,z){return bridge(x,z)?2.72:baseY(x,z)}
const farms=[[-337,-37],[-217,-262],[-393,240],[55,-304],[327,-245],[396,46],[337,249],[-121,303],[-315,458],[29,464],[404,-453]];
// Grade a level pad around rural homes so rolling fields meet the foundation.
const lots=farms.map(([x,z])=>[x-17,z+1,naturalY(x-17,z+1)]);
function baseY(x,z){
 const h=naturalY(x,z);
 for(let i=0;i<lots.length;i++){
  const lot=lots[i],dx=abs(x-lot[0]);if(dx>11)continue;
  const dz=abs(z-lot[1]);if(dz>11)continue;
  return mix(lot[2],h,smooth(6.7,11,max(dx,dz)));
 }
 return h;
}
function district(x,z){
 if(seaDist(x,z)<35)return 'Cape Haven';
 if(bank(x,z)<25)return 'Elk River';
 if(abs(x)<99&&abs(z)<82)return 'Pinebrook';
 if(x>230)return 'East Valley';
 if(z< -350)return 'North Ridge';
 if(z>350)return 'Silver Pines';
 return 'Oak County';
}
// Sparse 8 m tiles, a texel every 6.25 cm. Only the local 48 m window is sampled.
// R = rut, G = raised rim, B = compression, A = polished ice.
class Snowpack{
 constructor(){
  this.tiles=new Map();this.data=new Uint8Array(768*768*4);
  this.tex=new T.DataTexture(this.data,768,768,T.RGBAFormat);
  this.tex.magFilter=this.tex.minFilter=T.LinearFilter;
  this.origin=new T.Vector2(-24,-24);this.tex.needsUpdate=true;
  this.time=0;this.next=0;
 }
 key(x,z){return (x+500)*1024+z+500}
 // Fresh powder fills exposed ruts faster than it covers packed, glazed bases.
 // Apply elapsed time when a tile comes back into range, including long drives.
 drift(tile){
  const seconds=this.time-tile.updated;
  if(seconds<4)return false;
  const a=tile.data;
  const depth=Math.exp(-.0058*seconds),rim=depth**3,density=depth**.67,glaze=depth**.84;
  const wind=.24*(1-Math.exp(-seconds*.033));
  tile.updated=this.time;
  for(let i=a.length-4;i>=0;i-=4){
   if(!(a[i]|a[i+1]|a[i+2]|a[i+3]))continue;
   const upwind=i>=516&&(i&511)?a[i-516]:a[i];
   // Fractional rounding prevents old marks from lingering at a low value.
   const frac=((Math.imul(i+Math.floor(this.time),2654435761)>>>16)&255)/256;
   a[i]=(a[i]-max(0,a[i]-upwind)*wind)*depth+frac;
   a[i+1]=a[i+1]*rim+frac;a[i+2]=a[i+2]*density+frac;a[i+3]=a[i+3]*glaze+frac;
  }
  return true;
 }
 follow(x,z,time){
  this.time=time;
  const u=floor((x+4)/8)-3,v=floor((z+4)/8)-3;
  const moved=u*8!==this.origin.x||v*8!==this.origin.y;
  if(!moved&&time<this.next)return;
  this.next=time+.95;
  if(moved){this.origin.set(u*8,v*8);this.data.fill(0);}
  let dirty=moved;
  for(let i=0;i<6;i++)for(let j=0;j<6;j++){
   const tile=this.tiles.get(this.key(i+u,j+v));if(!tile)continue;
   if(!this.drift(tile)&&!moved)continue;
   for(let r=0;r<128;r++)this.data.set(tile.data.subarray(r*512,r*512+512),((128*j+r)*768+i*128)*4);
   dirty=true;
  }
  if(dirty)this.tex.needsUpdate=true;
 }
 stamp(x,z,yaw,tire=false){
  if(bridge(x,z)||seaDist(x,z)<13||bank(x,z)<.06)return;
  const c=cos(yaw),s=sin(yaw),w=tire?.17:.104,h=tire?.215:.187;
  const ix=Math.round(x*16),iz=Math.round(z*16),size=tire?6:5;
  let dirty=false;
  for(let j=-size;j<=size;j++)for(let i=-size;i<=size;i++){
   const lateral=(ix+i)/16-x,forward=(iz+j)/16-z;
   const u=(c*lateral-s*forward)/w,v=(s*lateral+c*forward)/h;
   const r=tire?u*u+v**4:u*u+v*v;
   if(r>2.65)continue;
   const bx=ix+i,bz=iz+j,tx=bx>>7,tz=bz>>7,id=this.key(tx,tz);
   let tile=this.tiles.get(id);
   if(!tile){
    if(this.tiles.size>=768)this.tiles.delete(this.tiles.keys().next().value);
    tile={data:new Uint8Array(128*128*4),updated:this.time};this.tiles.set(id,tile);
   }
   const k=((bz&127)*128+(bx&127))*4,a=tile.data;
   let pressure=1-smooth(.39,1.33,r);
   if(tire){
    // A transverse tread mark is aligned to the world so successive stamps join.
    pressure*=.94+.06*cos((s*bx+c*bz+abs(u)*.91)*2.12);
   }else if(v>-.31&&v<-.04)pressure*=.35;
   const edge=max(0,1-abs(r-1.82)/.84)*(tire?smooth(.61,1.19,abs(u)):1);
   const comp=a[k+2]/255,cut=(tire?218:154)*pressure;
   a[k]=min(255,max(a[k],cut)+pressure*(tire?6:8)*(1-comp));
   a[k+1]=max(a[k+1],(tire?166:110)*edge*(1-comp))*(1-pressure);
   a[k+2]=min(255,max(a[k+2],pressure*(tire?183:131))+pressure*(tire?8:17));
   a[k+3]=min(255,a[k+3]+(tire?32:10)*pressure*smooth(.44,.9,comp));
   const ax=bx-this.origin.x*16,az=bz-this.origin.y*16;
   if(ax>=0&&az>=0&&ax<768&&az<768){
    const t=(az*768+ax)*4;dirty=true;
    this.data[t]=a[k];this.data[t+1]=a[k+1];this.data[t+2]=a[k+2];this.data[t+3]=a[k+3];
   }
  }
  if(dirty)this.tex.needsUpdate=true;
 }
 depth(x,z){
  const u=Math.round(x*16),v=Math.round(z*16);
  const a=this.tiles.get(this.key(u>>7,v>>7))?.data;
  if(!a)return 0;
  const k=((v&127)*128+(u&127))*4;
  return (a[k]-a[k+1]*.58)/255*mix(.075,.195,smooth(3,5,roadDist(x,z)));
 }
}
function noiseMap(){
 let a=new Uint8Array(256*256*4);
 for(let i=0;i<a.length;i++)a[i]=random()*256;
 const t=new T.DataTexture(a,256,256);t.wrapS=t.wrapT=T.RepeatWrapping;t.generateMipmaps=true;
 t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.needsUpdate=true;return t;
}
// Soft contact beneath fences, tree trunks, meadow clumps and buildings. Redraw
// this field only when a new set of nearby scenery instances has been streamed.
class ContactField{
 constructor(){
  this.origin=new T.Vector2();
  this.bytes=new Uint8Array(640*640);
  this.tex=new T.DataTexture(this.bytes,640,640,T.RedFormat);
  this.tex.magFilter=this.tex.minFilter=T.LinearFilter;
 }
 shade(x,z,rx,rz,r,amount){
  const u=(x-this.origin.x)*8-.5,v=(z-this.origin.y)*8-.5;
  r*=8;rx*=8;rz*=8;
  const x0=max(0,Math.ceil(u-rx-r)),x1=min(639,floor(u+rx+r));
  const y0=max(0,Math.ceil(v-rz-r)),y1=min(639,floor(v+rz+r));
  const rr=1/(r*r);
  for(let j=y0;j<=y1;j++){
   const dz=max(0,abs(j-v)-rz);
   for(let i=x0;i<=x1;i++){
    const dx=max(0,abs(i-u)-rx);
    const f=max(0,1-(dx*dx+dz*dz)*rr),index=j*640+i;
    this.bytes[index]=max(this.bytes[index],f*f*amount);
   }
  }
 }
 update(county,x,z){
  const count=county.items.reduce((v,m)=>v+Number(m.collected),0);
  if(this.last===county.last&&count===this.collected)return;
  this.last=county.last;this.collected=count;
  this.bytes.fill(0);this.origin.set(Math.round(x)-40,Math.round(z)-40);
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
   const block=county.bucket(x+i*20,z+j*20);
   if(block)for(let {x:a,z:b,w,d} of block.solid){
    const building=w>1&&d>1;
    this.shade(a,b,w,d,building?2.45:.66,building?151:107);
   }
  }
  for(const [type,batch] of county.batch.entries()){
   const mat=batch.instanceMatrix.array;
   for(let j=0;j<batch.count*16;j+=16){
    const s=mat[j+5],a=mat[j+12],b=mat[j+14];
    this.shade(a,b,0,0,(isTree(type)?2.65:type===4?.93:1.26)*s,isTree(type)?118:type===4?71:124);
   }
  }
  for(const item of county.items)if(!item.collected)this.shade(item.x,item.z,.38,.27,.54,161);
  this.tex.needsUpdate=true;
 }
}
function makeTerrain(scene,snow,low){
 const noise=noiseMap(),contacts=new ContactField();
 // Heights, coast and river shore distance are sampled by the snow and water shaders.
 const n=1536,a=new Uint8Array(n*n*4);
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const x=i-768,z=j-768,o=4*(i+n*j),h=Math.round((baseY(x,z)+3)*2048);
  a[o]=h>>8;a[o+1]=h&255;a[o+2]=clamp((seaDist(x,z)+18)/72)*255;a[o+3]=clamp((bank(x,z)+18)/72)*255;
 }
 const elevation=new T.DataTexture(a,n,n);
 elevation.magFilter=elevation.minFilter=T.LinearFilter;elevation.needsUpdate=true;
 const uniforms={
  contactMap:{value:contacts.tex},contactOrigin:{value:contacts.origin},
  packMap:{value:snow.tex},packOrigin:{value:snow.origin},elevation:{value:elevation},randMap:{value:noise},
  lightsPos:{value:Array.from({length:6},()=>new T.Vector3(-1200,0,-1200))},
  autoPos:{value:new T.Vector4()},focusPos:{value:new T.Vector2()},elapsed:{value:0}
 };
 const shared=`
 uniform sampler2D elevation,randMap,packMap;
 uniform vec2 packOrigin,focusPos;
 uniform vec4 autoPos;
 uniform vec3 lightsPos[6];
 uniform float elapsed;
 vec4 landData(vec2 p){return texture2D(elevation,(p+768.5)/1536.0);}
 float levelAt(vec4 e){return dot(e.rg,vec2(256.,1.))*255./2048.-3.;}
 float grain(vec2 p){return texture2D(randMap,p/256.).r;}
 float road(vec2 p){
  return min(min(abs(abs(p.x)-82.),min(min(abs(p.x-365.),abs(p.x+370.)),abs(p.x-466.))),min(abs(p.y),abs(abs(p.y)-280.)));
 }
 vec4 packState(vec2 p){
  vec2 q=(p-packOrigin+.03125)/48.;
  return texture2D(packMap,q)*(1.-smoothstep(.405,.495,max(abs(q.x-.5),abs(q.y-.5))));
 }
  `;
 const mat=new T.MeshPhongMaterial({color:0xffffff,specular:0x0b111a,shininess:48});
 mat.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms);
  shader.vertexShader=shared+`
   varying vec3 worldV,snowSlope;
   // Differentiate the continuous height field instead of the triangulation.
   // Normals interpolate across LOD rings even under very low headlights.
   float snowSurface(vec2 p){
    vec4 e=landData(p);float snowCover=smoothstep(.39,.52,e.b)*smoothstep(.22,.29,e.a);
    float d=road(p);
    float ridge=(1.-smoothstep(0.,1.15,abs(d-5.04)))*.28;
    float mounds=(grain(p*.49)-.5)*.24+(grain(p*2.7)-.5)*.063;
    vec4 state=packState(p);
    return levelAt(e)+snowCover*(ridge+mounds*mix(.115,1.,smoothstep(3.,6.,d))-(state.r-.58*state.g)*mix(.075,.195,smoothstep(3.,5.,d)));
   }
  `+shader.vertexShader.replace('#include <begin_vertex>',`
   vec2 p=position.xz+modelMatrix[3].xz;
   float terrainY=snowSurface(p);
   float e=mix(.069,.29,smoothstep(7.,13.,length(p-focusPos)));
   vec2 dx=vec2(e,0.),dz=dx.yx;
   snowSlope=vec3(snowSurface(p-dx)-snowSurface(p+dx),2.*e,snowSurface(p-dz)-snowSurface(p+dz));
   vec3 transformed=vec3(position.x,terrainY+position.y,position.z);
   worldV=vec3(p.x,terrainY,p.y);
  `);
  // Reuse visibility already computed by Three's PCF light loop. Specular
  // highlights on wet roads and backscatter from snow obey the same shadows.
  const lightLoop=T.ShaderChunk.lights_fragment_begin.replace(
   /(#undef SPOT_LIGHT_MAP_INDEX[\s\S]*?)(RE_Direct\( directLight,)/,
   `$1
    if(directLight.visible){
     float height=dot(directLight.direction,normal);
     vec3 L=(vec4(directLight.direction,0.)*viewMatrix).xyz;
     float carSpot=step(.85,spotLight.coneCos);
     float nDotL=clamp(height,0.,1.);
     // Glaze on compacted snow and a broken reflection on the asphalt.
     vec2 error=L.xz-reflectedSky.xz;
     float perp=dot(error,vec2(.7071,-.7071));
     float para=dot(error,vec2(.7071,.7071));
     float stretch=exp(-perp*perp*(66.+54.*ice.r)-para*para*19.-pow(abs(L.y-reflectedSky.y),2.)*5.);
     reflectedLamps+=directLight.color*stretch*(.12+ice.g*.12+rough*.36)*nDotL;
     iceLight+=directLight.color*(.24*nDotL+.047);
     // A headlight grazes the surface. The light hitting the roughly vertical
     // faces of snow grains and slush is stronger than on a flat sheet.
     directLight.color*=1.+carSpot*(1.14*(1.-nDotL)+.92*used+.54*asphalt);
    }
    $2`);
  shader.fragmentShader=shared+'uniform sampler2D contactMap;uniform vec2 contactOrigin;varying vec3 worldV,snowSlope;\n'+shader.fragmentShader
   .replace('#include <normal_fragment_begin>',`
    vec3 normal=normalize(mat3(viewMatrix)*snowSlope);
    vec3 nonPerturbedNormal=normal;
    float faceDirection=1.;
   `)
   .replace('#include <map_fragment>',`
    vec2 p=worldV.xz;vec4 e=landData(p);
    vec4 fleck=texture2D(randMap,p*.192);
    vec4 ice=texture2D(randMap,p*.025);
    float broad=grain(p*.54);
    float snowNoise=grain(p*.14)*.45+broad*.34+ice.r*.15+fleck.g*.06;
    float d=road(p);
    vec4 state=packState(p);
    float compression=state.b;
    float across=min(min(abs(abs(p.x)-82.),min(min(abs(p.x-365.),abs(p.x+370.)),abs(p.x-466.))),min(1000.,abs(p.x+370.)));
    float along=min(abs(p.y),abs(abs(p.y)-280.));
    float t=along<across?p.x:p.y;
    float asphalt=1.-smoothstep(4.01,4.41,d+snowNoise*.27);
    float rut=abs(mod(d,1.96)-.98);
    float sand=1.-smoothstep(.39,.54,e.b+snowNoise*.046);
    float rough=(fleck.b-.5)*.19+(ice.r-.5)*.134;
    float grooves=grain(vec2(t*.28,d*5.2))*.41+grain(vec2(t*1.38,d*17.))*.33+grain(vec2(t*.024,d*2.7))*.26;
    float used=(1.-smoothstep(.08,.69,rut+.22*(grooves-.5)+.055*ice.g))*asphalt;
    vec3 snowCol=vec3(.73,.81,.94)*(.74+.43*snowNoise+rough);
    vec3 roadCol=mix(vec3(.054,.058,.068),vec3(.25,.266,.29),clamp(.43*grooves+.52*snowNoise+rough,0.,1.));
    float salt=smoothstep(.35,.8,grooves*.63+snowNoise*.37)*.29+.23*smoothstep(3.55,4.35,d);
    roadCol=mix(roadCol,snowCol,clamp(salt-.18*used,0.,1.))*(.87+.65*rough-.24*used);
    float intersection=smoothstep(4.5,4.67,max(across,along));
    float edge=(1.-smoothstep(.041,.078,abs(d-3.78)))*intersection;
    float line=(1.-smoothstep(.05,.074,abs(d-.102)))*intersection;
    float wear=clamp(.18+snowNoise*.9+rough*2.,0.,1.);
    roadCol=mix(roadCol,vec3(.88,.9,.91),edge*wear);
    roadCol=mix(roadCol,vec3(.94,.64,.26),line*wear);
    vec3 col=mix(snowCol,roadCol,asphalt);
    float muddiness=smoothstep(.54,.76,snowNoise+.04*ice.b)*smoothstep(6.,9.,d);
    col=mix(col,vec3(.32,.23,.135),muddiness*.42);
    col=mix(col,vec3(.58,.42,.23)*(.68+snowNoise*.43+rough)*mix(.53,1.,smoothstep(.26,.39,e.b)),sand);
    col=mix(col,mix(vec3(.123,.175,.265),roadCol*.24,asphalt),clamp(compression*.56+state.r*.47+state.a*.2,0.,.94));
    col+=state.g*vec3(.23,.245,.255);
    diffuseColor.rgb=col;
   `).replace('#include <lights_fragment_begin>',`
    vec3 surfaceN=normalize(snowSlope);
    vec3 reflectedSky=reflect(-normalize(vec3(1.)),normalize(mix(vec3(0.,1.,0.),surfaceN,.38)+vec3(fleck.x-.5,0.,fleck.z-.5)*.064));
    vec3 iceLight=vec3(0.),reflectedLamps=vec3(0.);
    ${lightLoop}
   `).replace('#include <opaque_fragment>',`
    vec3 extra=vec3(0.);
    vec3 N=surfaceN;vec3 R=reflectedSky;
    float wetSand=sand*(1.-smoothstep(.255,.31,e.b+.012*sin(elapsed*1.27+p.y*.47)+.008*ice.r));
    float wet=asphalt*(.17+.85*used+grooves*.55+rough)+state.a*.98+wetSand*.84;
    outgoingLight+=vec3(.032,.056,.095)*pow(max(0.,R.y),2.)*(wetSand+state.a*.64);
    outgoingLight+=state.g*vec3(.05,.074,.11)*max(0.,N.y);
    for(int i=0;i<6;i++){
     vec3 L=lightsPos[i];
     if(L.y<1.){
      // Low, diffuse light bounced from the wood on the porch.
      float f=1.-smoothstep(.0,4.7,length(p-L.xz));
      extra+=vec3(1.,.51,.19)*f*f*.20;
     }
    }
    vec3 gloss=reflectedLamps*wet;
    vec2 b=p-autoPos.xy;vec2 ax=autoPos.zw;float ahead=dot(b,ax)-2.55;
    float lateral=abs(dot(b,vec2(ax.y,-ax.x)));
    float tail=(1.-smoothstep(.03,1.18,abs(lateral-.86)))*smoothstep(5.1,5.4,-ahead)*(1.-smoothstep(5.4,9.,-ahead));
    float redRays=(1.-smoothstep(.015,.72,abs(lateral-.88+rough)))*smoothstep(5.24,5.81,-ahead)*(1.-smoothstep(5.48,12.5,-ahead));
    tail+=redRays*wet*grooves*.47;
    vec3 vehicle=vec3(.94,.025,.008)*tail*.61;
    float contact=(1.-smoothstep(.65,1.55,lateral))*(1.-smoothstep(1.9,3.4,abs(ahead+2.55)));
    outgoingLight=(outgoingLight+extra*col+gloss+vehicle*(col+.064+wet*.06))*(1.-contact*.85);
    float sparkle=pow(fleck.r,38.)*smoothstep(.1,.65,ice.b);
    outgoingLight+=vec3(sparkle)*(.073+iceLight*.47+extra*.24)*(1.-sand)*(1.-asphalt)*(1.-compression);
    vec2 cuv=(p-contactOrigin)/80.;
    float shade=texture2D(contactMap,cuv).r*(1.-smoothstep(.42,.49,max(abs(cuv.x-.5),abs(cuv.y-.5))));
    float stepShadow=1.-smoothstep(.12,.79,length(p-focusPos));
    outgoingLight*=vec3(1.)-max(.76*stepShadow,shade)*vec3(1.,.945,.84);
    #include <opaque_fragment>
   `);
 };
 const patches=[];
 // Nested rings keep centimetre-scale detail near the player. Stitch the outer
 // edges to the next grid to prevent cracks where the sampling rate changes.
 function ring(size,inner,step,next){
  const pos=[],indices=[],n=Math.round(size*2/step);
  for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
   let x=i*step-size,z=j*step-size;
   if(next&&abs(x)>=size-.001)z=Math.round(z/next)*next;
   if(next&&abs(z)>=size-.001)x=Math.round(x/next)*next;
   pos.push(x,0,z);
   if(i<n&&j<n&&(abs((i+.5)*step-size)>=inner||abs((j+.5)*step-size)>=inner)){
    let k=j*(n+1)+i;indices.push(k,k+n+1,k+1,k+1,k+n+1,k+n+2);
   }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setIndex(indices);
  const normals=new Float32Array(pos.length);for(let i=1;i<pos.length;i+=3)normals[i]=1;geo.setAttribute('normal',new T.BufferAttribute(normals,3));
  const snowNoise=new T.Mesh(geo,mat);snowNoise.receiveShadow=true;snowNoise.frustumCulled=false;scene.add(snowNoise);patches.push(snowNoise);
 }
 ring(10,0,low?.1:.0625,.25);ring(32,10,.25,1);ring(92,32,1,0);
 const water=Ocean.make(scene,uniforms,shared);
 return {uniforms,contacts,update(x,z,clock){
  snow.follow(x,z,clock);uniforms.elapsed.value=clock;uniforms.focusPos.value.set(x,z);
  for(const p of patches)p.position.set(Math.round(x*2)*.5,0,Math.round(z*2)*.5);
  water.position.set(Math.round(x),0,Math.round(z));water.visible=x>15 && (x>310 || Math.abs(x-river(z))<162);
 }};
}
