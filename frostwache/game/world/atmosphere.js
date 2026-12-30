'use strict';
// Composite in linear light while depth is still available in the WebGL context.
// This also serves browsers which cannot run the subsequent WebGPU lens passes.
// Where the fog lies: 64 × 64 samples of the ground, 2.5 m apart, wrapped around
// the camera so that only the rim is new when it moves.
class FogSheet{
 constructor(){
  const n=this.n=64;this.step=2.5;this.at=new Int32Array(n*n*2).fill(1e6);
  this.data=new Uint16Array(n*n);
  const t=this.tex=new T.DataTexture(this.data,n,n,T.RedFormat,T.HalfFloatType);t.wrapS=t.wrapT=T.RepeatWrapping;t.minFilter=t.magFilter=T.LinearFilter;t.needsUpdate=true;
 }
 update(x,z){
  const n=this.n,s=this.step,cx=Math.floor(x/s),cz=Math.floor(z/s);if(cx===this.cx&&cz===this.cz&&!this.more)return;
  const far=this.cx==null||Math.abs(cx-this.cx)+Math.abs(cz-this.cz)>9;this.cx=cx;this.cz=cz;let left=far?1e9:260;this.more=false;
  for(let j=cz-n/2;j<cz+n/2;j++)for(let i=cx-n/2;i<cx+n/2;i++){
   const k=((j%n+n)%n)*n+(i%n+n)%n;if(this.at[2*k]===i&&this.at[2*k+1]===j)continue;
   if(--left<0){this.more=true;continue;}
   const a=(i+.5)*s,b=(j+.5)*s,h=ground(a,b);
   // The surface of the fog is smoother than the ground below it.
   const y=.3*h+.175*(ground(a+7,b)+ground(a-7,b)+ground(a,b+7)+ground(a,b-7));
   this.at[2*k]=i;this.at[2*k+1]=j;this.data[k]=T.DataUtils.toHalfFloat(Math.max(-60,Math.min(300,y)));this.fresh=true;
  }
  if(this.fresh){this.fresh=false;this.tex.needsUpdate=true;}
 }
}
// The last steps of the player, or of his car, as places where the fog turns.
const steps=[];
function tread(out,time){
 const f=typeof focus==='function'&&player?focus():null;
 if(f){const l=steps[0];if(!l||time<l.t)steps.length=0;if(!steps[0]||Math.hypot(f.x-steps[0].x,f.z-steps[0].z)>1.15){steps.unshift({x:f.x,z:f.z,t:time});if(steps.length>6)steps.pop();}}
 out[0].set(f?.x??0,f?.z??0,f?1:0);
 for(let i=1;i<out.length;i++){const q=steps[i-1];if(q)out[i].set(q.x,q.z,Math.max(0,1-(time-q.t)/3.4)*.9);else out[i].z=0;}
}
class Atmosphere {
 constructor(renderer,low,beams){
  const gl=renderer.getContext();
  if(!renderer.capabilities.isWebGL2 || !gl.getExtension('EXT_color_buffer_float'))return;
  const frame=this.frame=new T.WebGLRenderTarget(1,1,{
   type:T.HalfFloatType,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType),
   depthBuffer:true,stencilBuffer:false
  });
  const samples=gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES);
  // On systems without multisampled half floats leave edges to the lens pass.
  frame.samples=this.most=samples.includes(4)?4:samples.includes(2)?2:0;
  // Ray-march only pixels in the projected cones at half resolution.
  // Read the resolved scene depth before combining the scattered light.
  this.volume=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false});
  this.viewSize=new T.Vector3();
  beams.useDepth(frame.depthTexture,this.viewSize);
  this.black=new T.Color(0);
  this.sheet=new FogSheet();
  const u=this.uniforms={
   fogBuffer:{value:this.volume.texture},
   colorBuffer:{value:frame.texture},depthBuffer:{value:frame.depthTexture},
   weatherNoise:{value:null},clock:{value:0},waterline:{value:0},
   extent:{value:new T.Vector4()},toWorld:{value:new T.Matrix4()},
   shelter:{value:new T.Vector4()},open:{value:0},lampA:{value:new T.Vector3()},lampB:{value:new T.Vector3()},
   // Daycycle: haze colour (linear), haze density scale, lamp glow per pole,
   // AO lift threshold scale, and the camera-pan blur vector (uv) with the
   // world position of the followed subject (kept sharp).
   hazeColor:{value:new T.Vector3(.049,.079,.147)},hazeScale:{value:1},lampGlow:{value:new T.Vector2(1,1)},
   liftScale:{value:1},solo:{value:1},
   // Climate: fog, ground fog, storm; wind path of the mist in metres.
   // The level the fog lies at, a coarse map of the ground around the camera
   // (blurred, so that it fills hollows and thins out on the crests); where
   // people walked it is stirred; the air of the tunnel (tunnel.js, Tube.air).
   level:{value:this.sheet.tex},stir:{value:Array.from({length:7},()=>new T.Vector3())},tube:{value:new T.Vector4()},cell:{value:new T.Vector4()},
   mist:{value:new T.Vector3()},blow:{value:new T.Vector2()},smear:{value:new T.Vector3()},subject:{value:new T.Vector2()}
  };
  this.blur=!low;
  // Light that surfaces pass on to each other, and the shade between them:
  // twelve looks around each point at half size, evened out over 4x4 pixels.
  if(!low){
   const half=()=>new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false});
   this.bounce=[half(),half()];u.bounce={value:this.bounce[1].texture};u.bouncing={value:1};u.pocket={value:2.1};
   const full='varying vec2 coord;void main(){coord=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';
   this.gather=new T.ShaderMaterial({depthWrite:false,depthTest:false,toneMapped:false,uniforms:u,vertexShader:full.replaceAll('coord','half_'),fragmentShader:`
    varying vec2 half_;uniform sampler2D colorBuffer,depthBuffer;uniform vec4 extent;
    float depthAt(vec2 uv){return extent.z+texture2D(depthBuffer,uv).r*extent.w;}
    void main(){
     // Half-size pixels meet the depth buffer exactly between two of its rows:
     // step onto a texel, or rounding draws lines across the picture.
     vec2 px=1./vec2(textureSize(depthBuffer,0)),m=px*extent.xy,coord=(floor(half_/px+.02)+.5)*px;float z=depthAt(coord);
     // The nearer neighbour on each axis belongs to the same face.
     float l=z-depthAt(coord-vec2(px.x,0.)),r=depthAt(coord+vec2(px.x,0.))-z,d=z-depthAt(coord-vec2(0.,px.y)),t=depthAt(coord+vec2(0.,px.y))-z;
     vec3 n=normalize(vec3((abs(l)<abs(r)?l:r)/m.x,(abs(d)<abs(t)?d:t)/m.y,1.));
     vec2 cell=mod(floor(gl_FragCoord.xy),4.);float j=mod(cell.x*4.+cell.y*7.+cell.x*cell.y*3.,16.)/16.,a=j*6.2832;
     vec3 sum=vec3(0.);float shade=0.;
     for(int i=0;i<12;i++){
      float k=(float(i)+fract(j*5.+.3))/12.,rad=.12+2.3*k*k;a+=2.39996;
      vec2 o=vec2(cos(a),sin(a))*rad,uv=coord+o/extent.xy;
      if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))continue;
      vec3 v=vec3(o,z-depthAt(uv));float len=length(v),c=dot(n,v)/len;if(c<.06)continue;
      float near=1./(1.+len*len*.55)*(1.-smoothstep(2.2,4.5,len));
      shade+=smoothstep(.06,.7,c)*near;sum+=min(textureLod(colorBuffer,uv,0.).rgb,vec3(1.6))*c*near;
     }
     gl_FragColor=vec4(sum/12.,shade/12.);
    }`});
   this.even=new T.ShaderMaterial({depthWrite:false,depthTest:false,toneMapped:false,uniforms:{src:{value:this.bounce[0].texture},depthBuffer:u.depthBuffer,extent:u.extent},vertexShader:full,fragmentShader:`
    varying vec2 coord;uniform sampler2D src,depthBuffer;uniform vec4 extent;
    void main(){
     vec2 px=1./vec2(textureSize(src,0));vec2 on=px*.25;float z=texture2D(depthBuffer,coord+on).r*extent.w;vec4 s=vec4(0.);float w=0.;
     for(int x=0;x<4;x++)for(int y=0;y<4;y++){vec2 uv=coord+(vec2(float(x),float(y))-1.5)*px;float k=1./(.04+abs(texture2D(depthBuffer,uv+on).r*extent.w-z));s+=texture2D(src,uv)*k;w+=k;}
     gl_FragColor=s/w;
    }`});
  }
  // Sun shafts: ten looks into the shadow map on the way from the ground up to
  // the eye. Where trees and walls cut the light, the mist shows its beams.
  if(!low){
   this.shaft=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false});
   const r=this.sunny={sunMap:{value:null},sunView:{value:new T.Matrix4()},ray:{value:new T.Vector3()},toWorld:u.toWorld,extent:u.extent,depthBuffer:u.depthBuffer,waterline:u.waterline};
   this.rays=new T.ShaderMaterial({depthWrite:false,depthTest:false,toneMapped:false,uniforms:r,vertexShader:'varying vec2 coord;void main(){coord=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:`
    #include <packing>
    varying vec2 coord;uniform sampler2D sunMap,depthBuffer;uniform mat4 sunView,toWorld;uniform vec4 extent;uniform vec3 ray;uniform float waterline;
    void main(){
     vec3 w=(toWorld*vec4((coord-.5)*extent.xy,-(extent.z+texture2D(depthBuffer,coord+.5/vec2(textureSize(depthBuffer,0))).r*extent.w),1.)).xyz;
     float len=clamp((waterline+8.5-w.y)*1.732,0.,15.);if(len<.5){gl_FragColor=vec4(0.);return;}
     vec2 cell=mod(floor(gl_FragCoord.xy),4.);float j=(mod(cell.x*4.+cell.y*7.+cell.x*cell.y*3.,16.)+.5)/16.,sum=0.,all=0.;
     for(int i=0;i<10;i++){
      vec3 q=w+.57735*len*(float(i)+j)*.1;vec3 s=(sunView*vec4(q,1.)).xyz;
      float thick=exp(-.2*max(0.,q.y-waterline));all+=thick;
      if(any(lessThan(s.xy,vec2(0.)))||any(greaterThan(s.xy,vec2(1.)))||s.z-.0015<unpackRGBAToDepth(texture2D(sunMap,s.xy)))sum+=thick;
     }
     float lit=sum/all;
     gl_FragColor=vec4(ray*lit*mix(1.,1.-lit,.88)*1.15*smoothstep(0.,6.,len),1.);
    }`});
   this.spread=this.even.clone();this.spread.uniforms={src:{value:this.shaft.texture},depthBuffer:u.depthBuffer,extent:u.extent};this.spread.transparent=true;this.spread.blending=T.CustomBlending;this.spread.blendSrc=this.spread.blendDst=T.OneFactor;
  }
  const shader=new T.ShaderMaterial({
   depthWrite:false,depthTest:false,uniforms:u,toneMapped:false,
   defines:{...(low?{}:{BOUNCE:''}),PAIRS:3,STRIDES:low?10:24,STEP:low?'1.62':'1.215'},
   vertexShader:`
    varying vec2 coord;
    void main(){
     coord=position.xy*.5+.5;
     gl_Position=vec4(position.xy,0.,1.);
    }`,
   fragmentShader:`
    varying vec2 coord;
    uniform sampler2D colorBuffer,depthBuffer,weatherNoise,fogBuffer;
    uniform vec4 extent,shelter;uniform float open;
    uniform mat4 toWorld;
    uniform float clock;uniform sampler2D level;uniform vec3 stir[7];uniform vec4 tube,cell;
    uniform vec3 lampA,lampB,hazeColor,smear,mist;
    uniform vec2 lampGlow,subject,blow;
    uniform float hazeScale,liftScale,solo;
    #ifdef BOUNCE
     uniform sampler2D bounce;uniform float bouncing,pocket;
    #endif
    float depthAt(vec2 uv){return extent.z+texture2D(depthBuffer,uv).r*extent.w;}
    // An orthographic pixel subtends the same ground distance throughout the
    // scene. Paired horizon samples cancel on a plane, including sloping roofs.
    float horizon(vec2 delta,float z,float r){
     float dz=z-depthAt(coord+delta);
     float tangent=dz*inversesqrt(r*r+dz*dz);
     return tangent*(1.-smoothstep(.48,1.53,abs(dz)));
    }
    float shadow(float z){
     float s=3.14159265/float(PAIRS);
     // Rotate the pair fan per pixel by up to one step (interleaved gradient
     // noise); MSAA resolve and the lens pass average the residual pattern.
     float j=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)*s;
     vec2 dir=mat2(cos(j),sin(j),-sin(j),cos(j))*vec2(.967,.255);
     float total=0.;
     mat2 rot=mat2(cos(s),sin(s),-sin(s),cos(s));
     for(int i=0;i<PAIRS;i++){
      vec2 uv=dir/extent.xy;
      float r=.083+.041*abs(dir.x);
      float a=horizon(uv*r,z,r),b=horizon(-uv*r,z,r);
      float c=horizon(uv*.384,z,.384),d=horizon(-uv*.384,z,.384);
      total+=max(0.,a+b-.092)*.61+max(0.,c+d-.092)*.39;
      dir=rot*dir;
     }
     return 1.-min(.57,total*(.66/float(PAIRS)));
    }
    float cloud(vec2 q){
     vec2 cell=floor(q),p=fract(q);
     return texture2D(weatherNoise,(cell+p*p*(3.-2.*p)+.5)/256.).g;
    }
    float amber(vec3 w,vec3 l){
     vec3 toLamp=l-w;
     float along=clamp(dot(toLamp,vec3(.57735)),0.,6.);
     vec3 axis=toLamp-along*.57735;
     return exp(-.031*dot(axis,axis))*smoothstep(-2.,1.,toLamp.y);
    }
    vec3 grade(vec3 c){
     c=max(vec3(0.),c);
     // Keep the response linear through the low end and gently compress
     // the hot cores of headlights and windows without clipping their hue.
     float peak=max(c.r,max(c.g,c.b));
     float high=max(0.,peak-.51);
     float shoulder=1.-.49*exp(-high*1.98);
     if(peak>.51)c*=shoulder/peak;
     return mix(c,vec3(1.),.43*smoothstep(1.05,3.8,peak));
    }
    // Puddles: the ground marks them in the alpha channel. In this fixed view a
    // level mirror looks up along (-1,1,-1), straight up the screen and slowly
    // away from the eye, so the reflection is a short walk through the depth.
    vec3 mirrored(vec3 c,vec3 w,float z,float k){
     float wave=cloud(w.xz*2.1)-.5,fine=cloud(w.xz*7.+4.)-.5;
     // Seen this steeply, ice returns little of the sky but all of the shapes in it.
     vec3 sky=hazeColor*(.05+.62*smoothstep(.35,.95,cloud(w.xz*.17+2.)*.75+cloud(w.xz*.6)*.25));
     vec3 seen=sky;float len=.08,last=0.;
     vec2 dir=vec2((wave*.05+fine*.02)/extent.x,.943/extent.y);
     for(int i=0;i<STRIDES;i++){
      vec2 uv=coord+dir*len;
      if(uv.y>.998)break;
      float gap=z+len*.3333-depthAt(uv);
      if(gap>.03&&gap<.5+len*.5){
       float a=last,b=len;
       for(int j=0;j<4;j++){float m=(a+b)*.5;if(z+m*.3333-depthAt(coord+dir*m)>.03)b=m;else a=m;}
       vec2 at=coord+dir*b;
       // A step past an edge, not a surface: walk on.
       if(z+b*.3333-depthAt(at)>.22+b*.1){seen=mix(seen,sky*.3,.5);last=len;len*=STEP;continue;}
       vec2 px=vec2(.012*b)/extent.xy;
       vec3 hit=(texture2D(colorBuffer,at).rgb*2.+texture2D(colorBuffer,at+vec2(px.x,px.y)).rgb+texture2D(colorBuffer,at-vec2(px.x,-px.y)).rgb)*.25;
       seen=mix(hit,sky,smoothstep(.93,.995,at.y));break;
      }
      // Below a car: its underside is hidden from the eye, but surely dark.
      if(gap>=.5+len*.5)seen=mix(seen,sky*.3,.5);
      last=len;len*=STEP;
     }
     return c*(1.-.4*k)+min(seen,vec3(2.5))*.4*k;
    }
    void main(){
     float z=depthAt(coord);
     vec3 w=(toWorld*vec4((coord-.5)*extent.xy,-z,1.)).xyz;
     vec4 shot=texture2D(colorBuffer,coord);vec3 c=shot.rgb;
     // Camera motion blur while driving fast: the orthographic view only pans,
     // so static pixels share one screen velocity. The followed car moves with
     // the camera and is masked by its world-space distance.
     if(smear.z>.001){
      float keep=smoothstep(3.1,5.6,length(w.xz-subject));
      vec2 v=smear.xy*smear.z*keep;
      if(dot(v,v)>1e-7){
       vec3 acc=c;
       for(int i=1;i<=6;i++){float t=float(i)/6.-.5-1./12.;acc+=texture2D(colorBuffer,coord+v*t).rgb;}
       c=acc/7.;
      }
     }
     float ao=shadow(z);
     if(shot.a<.985)c=mirrored(c,w,z,1.-shot.a);
     float light=max(c.r,max(c.g,c.b));
     // Lamp-lit surfaces need no ambient occlusion; daylight raises the bar so
     // corners in sunlit snow still darken.
     c*=mix(ao,1.,smoothstep(.21*liftScale,1.14*liftScale,light)*.8);
     #ifdef BOUNCE
      if(bouncing>.5){
       vec4 g=texture2D(bounce,coord);
       // Shade falls into the ambient part; what the sun hits keeps most of its light.
       c*=1.-min(.62,g.a*pocket)*(1.-.62*smoothstep(.35*liftScale,1.25*liftScale,light));
       c+=(c/(max(c.r,max(c.g,c.b))+.12))*g.rgb*.95;
      }
     #endif
     // A shallow, moving layer of spindrift, lit on the lee side of lamps.
     // Evaluate halfway through the layer along the fixed camera ray.
     float waterline=texture2D(level,w.xz/160.).r;
     // Whoever walks through the fog pushes it aside and leaves it turning.
     vec2 shove=vec2(0.);float hole=0.;
     for(int i=0;i<7;i++){vec2 d=w.xz-stir[i].xy;float f=stir[i].z*exp(-dot(d,d)*.62);hole=max(hole,f);shove+=(d*.9+vec2(-d.y,d.x)*1.5)*f;}
     vec2 p=w.xz+clamp(waterline-w.y+1.,0.,3.6)-vec2(.92,.24)*clock-vec2(.95,-.31)*blow.y;
     float curl=cloud(p*.139+vec2(.0,clock*.029));
     vec2 st=vec2(.8*p.x+.6*p.y,.8*p.y-.6*p.x+1.63*curl);
     float mass=cloud(st*vec2(.19,.62)+.62*curl);
     float tendrils=cloud(st*vec2(.36,1.74)+mass*1.4);
     float drift=smoothstep(.34,.86,mass*.41+curl*.42+tendrils*.17);
     float layer=1.-smoothstep(.42,3.9,w.y-waterline);
     float far=smoothstep(34.,61.,z);
     float density=(.003+.1*far+layer*(.006+.077*drift))*hazeScale;
     // Fog closes in around the player in slow banks; ground fog lies in the
     // lowest metre and a half, so cars and zombies wade through it.
     if(mist.x+mist.y+mist.z>.01){
      float away=length(w.xz-subject);
      vec2 g=w.xz-vec2(.8,-.35)*blow.y-shove*1.7;
      float bank=cloud(g*.045+3.)*.6+cloud(g*.13+curl*.5)*.4;
      float veil=mist.x*(.09+.73*smoothstep(6.,31.,away+9.*(bank-.5)))*(.72+.5*bank);
      float high=w.y-waterline;
      float pool=smoothstep(.2,.72,cloud(g*.075+7.)*.55+cloud(g*.21-curl*.4)*.45);
      float lying=mist.y*(1.-smoothstep(-.1,.65+1.7*pool,high))*(.22+.72*pool)*(.55+.45*smoothstep(1.5,9.,away))*(1.-.72*hole);
      // Storm: sheets of driven snow, stretched along the wind.
      vec2 q=vec2(.95*w.x-.31*w.z,.31*w.x+.95*w.z);
      q.x-=blow.y*1.7;
      float sheet=cloud(vec2(q.x*.07,q.y*.42)+curl*.6)*.6+cloud(vec2(q.x*.16,q.y*1.1))*.4;
      float gale=mist.z*(.1+.52*smoothstep(.38,.85,sheet));
      density=1.-(1.-min(density,.95))*(1.-min(veil,.93))*(1.-min(lying,.9))*(1.-gale);
     }
     float warm=amber(w,lampA)*lampGlow.x+amber(w,lampB)*lampGlow.y;
     vec3 haze=hazeColor+warm*vec3(.42,.211,.093);
     vec2 wall=abs(w.xz-shelter.xz)-vec2(floor(shelter.w)*.1+.05,fract(shelter.w)*100.+.09);float indoors=step(.5,shelter.w)*open;
     float outside=smoothstep(.04,1.22,max(wall.x,wall.y));
     float inside=indoors*(1.-outside);
     c=mix(c,haze,density*(1.-inside))+texture2D(fogBuffer,coord).rgb;
     c*=1.-indoors*outside*.76;
     if(tube.w>.01){
      // Wisps on the road of the tunnel, and thick smoke where it fell in:
      // the way out glows through it, but nobody gets there.
      float up=w.y-tube.x,within=1.-smoothstep(cell.w-cell.z-.4,cell.w-cell.z+.2,abs(w.z-cell.w));vec2 g=w.xz-shove*1.5-vec2(.42,.05)*clock;
      float a=cloud(g*vec2(.16,.34)+cloud(g*.3)*1.6),b=cloud(g*vec2(.42,.9)-clock*.05);
      float wisp=smoothstep(.47,.83,a*.72+b*.34)*(1.-smoothstep(.02,.5+.9*b,up))*(1.-.85*hole)*.75*smoothstep(-.6,-.3,up)*within;
      float deep=(tube.y-w.x)+(b-.5)*7.+(a-.5)*5.,smoke=smoothstep(-1.,15.,deep)*.985*smoothstep(-.6,-.3,up)*within;
      float glow=smoothstep(6.,27.,deep)*exp(-pow((w.z-cell.w)*.13,2.))*(.55+.75*a)*(1.-.09*max(0.,up));
      vec3 air=vec3(.021,.024,.028)+c*.55;
      c=mix(c,air,wisp*tube.w);
      c=mix(c,vec3(.026,.03,.036)*(.5+a)+vec3(.34,.47,.62)*glow,smoke*tube.w);
     }
     // Behind the shut door there is only the cell.
     if(tube.z>0.){vec2 e=smoothstep(vec2(.05),vec2(.5),vec2(abs(w.x-cell.x)-cell.y,w.z-cell.z));c*=1.-tube.z*max(e.x,e.y);}
     gl_FragColor=vec4(grade(c),1.);
     #include <colorspace_fragment>
     // Without the lens passes of gpu.js the contrast is set here.
     if(solo>.5){vec3 q=clamp(gl_FragColor.rgb,0.,1.);gl_FragColor.rgb=mix(q,q*q*(3.-2.*q),.3);}
    }`
  });
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
  this.shader=shader;this.quad=new T.Mesh(geo,shader);this.quad.frustumCulled=false;
  this.screen=new T.Scene();this.screen.add(this.quad);
  this.camera=new T.OrthographicCamera(-1,1,1,-1,0,1);
 }
 draw(world,time){
  const {renderer,scene,camera,localLights}=world;
  if(!this.frame){renderer.render(scene,camera);return;}
  const {width,height}=renderer.domElement;
  // A picture drawn larger than the screen is smoothed by the reduction already.
  const samples=width*height>3.1e6?Math.min(2,this.most):this.most;
  if(this.frame.samples!==samples){this.frame.samples=samples;this.frame.dispose();}
  this.frame.setSize(width,height);
  const u=this.uniforms;
  const room=world.county.openHouse||world.county.fade?.h,open=world.county.fade?world.openK.value:room?1:0;u.open.value=open;
  if(room)u.shelter.value.set(room.x,room.floor,room.z,roomCode(room));
  else u.shelter.value.w=0;
  u.clock.value=time;u.waterline.value=world.fogLevel??world.target.y-.83;
  this.sheet.update(world.target.x,world.target.z,!!world.snapped);u.level.value=this.sheet.tex;
  tread(u.stir.value,time);
  const air=typeof Tube!=='undefined'&&Tube.on?Tube.air:null;if(air){u.tube.value.set(...air.tube);u.cell.value.set(...air.cell);}else u.tube.value.set(0,0,0,0);
  u.toWorld.value.copy(camera.matrixWorld);
  u.extent.value.set(camera.right*2,camera.top*2,camera.near,camera.far-camera.near);
  u.lampA.value.copy(localLights.poles[0].position);u.lampB.value.copy(localLights.poles[1].position);
  const W=Climate.now;
  u.mist.value.set(W.fog,W.low,W.gale);u.blow.value.set(...Climate.push);
  u.subject.value.set(world.target.x,world.target.z);
  const D=window.Daycycle;
  if(D){
   u.hazeColor.value.set(...D.haze);
   u.hazeScale.value=(1-.62*D.daylight*(1-Math.min(1,D.snowfall)))*(1+.6*(D.snowfall-.67));
   u.liftScale.value=1+1.6*D.daylight;if(u.pocket)u.pocket.value=mix(1.15+.95*D.daylight,1,open);
   const p=localLights.poles;
   u.lampGlow.value.set(D.lampOn(p[0].position.x,p[0].position.z)*D.exposure,D.lampOn(p[1].position.x,p[1].position.z)*D.exposure);
  }
  // Blur over 1/80 s of camera travel, fading in from 47 to 79 km/h; off on low-end devices.
  const pan=world.pan,speed=world.speed||0;
  const amount=this.blur&&pan?(speed>13?Math.min(1,(speed-13)/9):0):0;
  if(amount>0){
   const len=Math.hypot(pan.x,pan.y)/80,cap=Math.min(len,.016);
   const n=Math.hypot(pan.x,pan.y)||1;
   u.smear.value.set(pan.x/n*cap,pan.y/n*cap,amount);
  }else u.smear.value.z=0;
  u.weatherNoise.value=world.land.uniforms.randMap.value;
  renderer.setRenderTarget(this.frame);renderer.render(scene,camera);
  u.solo.value=world.gpu?.ready?0:1;
  if(this.bounce){
   const on=u.bouncing.value=world.plain||world.lean?0:1;
   if(on){
    const w=Math.ceil(width/2),h=Math.ceil(height/2);for(const t of this.bounce)t.setSize(w,h);
    this.quad.material=this.gather;renderer.setRenderTarget(this.bounce[0]);renderer.render(this.screen,this.camera);
    this.quad.material=this.even;renderer.setRenderTarget(this.bounce[1]);renderer.render(this.screen,this.camera);this.quad.material=this.shader;
   }
  }
  const background=scene.background,mask=camera.layers.mask;
  this.volume.setSize(Math.ceil(width/2),Math.ceil(height/2));
  this.viewSize.set(this.volume.width,this.volume.height,camera.far-camera.near);
  camera.layers.set(1);scene.background=this.black;
  renderer.setRenderTarget(this.volume);renderer.render(scene,camera);
  scene.background=background;camera.layers.mask=mask;
  const map=world.sun?.shadow?.map?.texture;
  if(this.rays&&map&&D&&!room&&!world.lean&&world.sun.castShadow&&D.daylight>.05){
   const s=world.sun,low=1-.55*Math.max(0,Math.min(1,(D.elevation-14)/30)),k=D.daylight*low*Math.min(1,s.intensity/2.2)*(.16+.48*W.fog+.4*W.low)*(1-.7*W.gale);
   const r=this.sunny;r.sunMap.value=map;r.sunView.value.copy(s.shadow.matrix);r.ray.value.set(s.color.r,s.color.g*.95,s.color.b*.86).multiplyScalar(k);
   if(k>.01){
    this.shaft.setSize(this.volume.width,this.volume.height);
    this.quad.material=this.rays;renderer.setRenderTarget(this.shaft);renderer.render(this.screen,this.camera);
    const clear=renderer.autoClear;renderer.autoClear=false;
    this.quad.material=this.spread;renderer.setRenderTarget(this.volume);renderer.render(this.screen,this.camera);
    renderer.autoClear=clear;this.quad.material=this.shader;
   }
  }
  renderer.setRenderTarget(null);renderer.render(this.screen,this.camera);
 }
}
