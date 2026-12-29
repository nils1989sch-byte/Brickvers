'use strict';
// Fire, smoke, sparks, explosions and scorch marks.
// Fx.emit(kind,x,y,z,vx,vy,vz,size) kind 'flame'|'ember'|'smoke'|'soot'|'dust'|'mist'|'ball'|'spark'|'case'
// Fx.fire(x,y,z,dt,size)     a burning spot about `size` metres wide
// Fx.sparks(x,y,z,nx,nz,speed)  Fx.muzzle(x,y,z,dx,dz,big)  Fx.hit(x,y,z,dx,dz,what)
// Fx.vent(x,y,z)            where the barrel is now: it smokes on after a burst
// Fx.explode(x,y,z,power)    Fx.scorch(x,z,size)  Fx.flare(x,y,z,color,power,time,radius)
// Fx.update(dt,vista)        simulate, upload and request the lights;  Fx.clear()
// Sprites are camera-facing cards of one instanced draw each: smoke below,
// fire above. Flames and fireballs play pictures of a combustion simulation
// (art/fire: 64 looping frames each of a single flame and of a wide pool, 32 of
// a blast, seen from this camera); the shader colours their heat.
var Fx=(()=>{
 const T=THREE,STRIDE=13;
 const sys={};let ready=false,scars=null,scarNext=0;
 const flares=[];
 const KIND={flame:0,ember:1,smoke:2,soot:3,dust:4,mist:5,ball:6,halo:7};
 //           flame     ember     smoke      soot       dust     mist     ball
 const LIFE=[[.45,.85],[1,2.2],[1.3,2.2],[2.4,3.8],[.5,1],[1,1.9],[.8,1.1],[.3,.6]];
 const SIZE=[[.5,.85],[.05,.08],[.24,.4],[.5,.85],[.3,.6],[.5,1],[1.2,2],[1,1.6]];
 const NOISE=`
  float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
  float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
   return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x),mix(h21(i+vec2(0.,1.)),h21(i+vec2(1.)),f.x),f.y);}
  float fbm(vec2 p){return vn(p)*.55+vn(p*2.13+7.1)*.29+vn(p*4.37+3.7)*.16;}`;
 const book=new T.Texture();book.generateMipmaps=true;book.minFilter=T.LinearMipmapLinearFilter;
 if(typeof Image!=='undefined'){const im=new Image();im.onload=()=>{book.image=im;book.needsUpdate=true;};im.src='assets/textures/fire.webp';}
 function sprites(max,order){
  const g=new T.InstancedBufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));g.setIndex([0,1,2,0,2,3]);
  const attr=n=>{const a=new T.InstancedBufferAttribute(new Float32Array(max*4),4).setUsage(T.DynamicDrawUsage);g.setAttribute(n,a);return a;};
  const place=attr('place'),state=attr('state'),tint=attr('tint');g.instanceCount=0;
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,toneMapped:false,premultipliedAlpha:true,uniforms:{book:{value:book}},
   blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,
   vertexShader:`attribute vec4 place,state,tint;varying vec2 q;varying vec4 vS,vT;
    void main(){q=position.xy;vS=state;vT=tint;
     vec4 m=viewMatrix*vec4(place.xyz,1.);float k=state.z,s=place.w;vec2 d=q;
     if(k<.5)d=vec2(q.x*.85,q.y*1.275+.935); // a flame stands on its root and leans with rot
     else if(k<1.5)s=max(s,.0042/projectionMatrix[1][1]); // a spark stays just visible
     else if(k>5.5&&k<6.5)d=q*1.5;
     float c=cos(state.w),r=sin(state.w);d=vec2(d.x*c-d.y*r,d.x*r+d.y*c);
     m.xy+=d*s;m.z+=min(s,.8)*.6+.15;gl_Position=projectionMatrix*m;}`,
   fragmentShader:NOISE+`
    varying vec2 q;varying vec4 vS,vT;
    uniform sampler2D book;
    // One picture: cell n of a row of 16 whose block starts at row y0 (of 2048).
    float page(float n,vec2 u,float y0,float tall){return texture2D(book,vec2((mod(n,16.)+u.x)/16.,1.-(y0+(floor(n/16.)+1.-u.y)*tall)/2048.)).r;}
    float film(float n,float last,vec2 u,float y0,float tall){float i=floor(n);return mix(page(mod(i,last),u,y0,tall),page(mod(i+1.,last),u,y0,tall),n-i);}
    // Glowing soot: the more of it in the line of sight the hotter it looks,
    // from a deep red fringe over orange to a pale yellow heart.
    vec3 burn(float h){return vec3(1.5,.4,.035)*h*.85+vec3(1.05,.6,.07)*h*h*.95+vec3(.25,.5,.3)*h*h*h*.5;}
    void main(){
     float t=vS.x,seed=vS.y,k=vS.z,r=length(q);vec2 o=vec2(seed*37.,seed*91.);
     if(k<.5){
      // vT: seconds, picture book (0 flame, 1 pool), mirrored
      vec2 u=vec2((vT.z>.5?-q.x:q.x)*.5+.5,q.y*.5+.5);
      float e=film(mod(vT.x*30.+floor(seed*64.),64.),64.,u,vT.y>.5?768.:0.,192.);
      float h=e*e*1.95*vT.a;h*=smoothstep(0.,.05,u.y);
      gl_FragColor=vec4(burn(h),min(.88,h*1.25+.05*step(.01,h)));
     }else if(k<1.5){
      float a=max(0.,1.-r);a=a*a+smoothstep(.6,.1,r)*1.3;gl_FragColor=vec4((vT.rgb+vec3(.25,.35,.2)*smoothstep(.4,.0,r))*a*vT.a,0.);
     }else if(k<5.5){
      if(r>1.)discard;
      float n=fbm(q*1.25+o+vec2(0.,-t*.55)),m=fbm(q*2.6+o.yx+vec2(t*.4,-t*.8));
      float a=smoothstep(.02,.75,(1.-r)*1.15+(n-.5)*1.25*(.45+.55*t))*(.62+.6*(m-.2));
      float lit=.72+.34*(q.y*.6-q.x*.25)+(m-.5)*.7;
      a=clamp(a,0.,1.)*vT.a;gl_FragColor=vec4(vT.rgb*max(.15,lit)*a,a);
     }else if(k<6.5){ // rolling fireball: burns out into its own smoke
      vec2 u=vec2((seed>.5?-q.x:q.x)*.5+.5,q.y*.5+.5);float n=min(t*31.,31.);
      float e=film(n,32.,u,1536.,128.),s=film(n,32.,u,1792.,128.)*(1.-smoothstep(.55,1.,t));
      float h=e*e*2.8;s=clamp(s*1.15,0.,1.);
      gl_FragColor=vec4(burn(h)+vec3(.03,.026,.024)*s,max(s*.92,min(.93,h*1.1)));
     }else{ // the air around a flame
      float a=max(0.,1.-r);gl_FragColor=vec4(vT.rgb*a*a*a*vT.a,0.);
     }
     if(gl_FragColor.a+gl_FragColor.r<.003)discard;
    }`});
  const mesh=new T.Mesh(g,m);mesh.frustumCulled=false;mesh.renderOrder=order;mesh.visible=false;
  // x y z vx vy vz age life size kind seed rot heat
  return {mesh,g,max,s:new Float32Array(max*STRIDE).map((_,i)=>i%STRIDE===6?9:0),next:0,live:0,place,state,tint};
 }
 // Sparks and cartridge cases: tapered ribbons along the velocity.
 function ribbons(max){
  const g=new T.InstancedBufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute([0,-1,0,1,-1,0,1,1,0,0,1,0],3));g.setIndex([0,1,2,0,2,3]);
  const attr=(n,k)=>{const a=new T.InstancedBufferAttribute(new Float32Array(max*k),k).setUsage(T.DynamicDrawUsage);g.setAttribute(n,a);return a;};
  const a=attr('a',4),b=attr('b',3),c=attr('hue',4);g.instanceCount=0;
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,toneMapped:false,premultipliedAlpha:true,
   blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,side:T.DoubleSide,
   vertexShader:`attribute vec4 a,hue;attribute vec3 b;varying vec4 vH;varying vec2 q;
    void main(){vec4 p=viewMatrix*vec4(a.xyz,1.),e=viewMatrix*vec4(b,1.);vec2 d=e.xy-p.xy;d/=max(length(d),1e-5);
     vH=hue;q=vec2(position.x,position.y);vec4 m=mix(p,e,position.x);
     m.xy+=vec2(-d.y,d.x)*position.y*a.w*mix(1.,hue.w>.5?1.:.25,position.x)-d*(1.-position.x)*a.w;m.z+=.2;gl_Position=projectionMatrix*m;}`,
   fragmentShader:`varying vec4 vH;varying vec2 q;
    void main(){float e=1.-abs(q.y);if(vH.w>.5){float r=exp(-pow((q.y-.25)*4.,2.));if(q.x>.9||q.x<.08)e*=.5;gl_FragColor=vec4(vH.rgb*(.3+.75*e)+vH.rgb*r*.9+r*.12,1.);return;}
     gl_FragColor=vec4(vH.rgb*mix(1.,.08,q.x)*smoothstep(0.,.7,e),0.);}`});
  const mesh=new T.Mesh(g,m);mesh.frustumCulled=false;mesh.renderOrder=4;mesh.visible=false;
  return {mesh,g,max,s:new Float32Array(max*STRIDE).map((_,i)=>i%STRIDE===6?9:0),next:0,live:0,a,b,c};
 }
 // Burnt patches on the ground. A flat card pulled towards the camera: with a
 // parallel projection that moves nothing on screen, but clears bumpy snow.
 const SCARS=36;
 function marks(){
  const g=new T.PlaneGeometry(2,2);g.rotateX(-Math.PI/2);
  g.setAttribute('scar',new T.InstancedBufferAttribute(new Float32Array(SCARS*2),2));
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,vertexShader:`attribute vec2 scar;varying vec2 q;varying vec2 vS;
    void main(){q=position.xz;vS=scar;vec4 m=viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.);m.z+=.55;gl_Position=projectionMatrix*m;}`,
   fragmentShader:NOISE+`varying vec2 q;varying vec2 vS;
    void main(){float n=fbm(q*2.6+vS.y*53.),m=vn(q*9.+vS.y*17.),r=length(q)+(n-.5)*.75;
     float a=(1.-smoothstep(.3,.92,r))*(.72+.28*m)*vS.x;if(a<.01)discard;
     gl_FragColor=vec4(mix(vec3(.004),vec3(.022,.017,.014),m),a*.93);}`});
  const mesh=new T.InstancedMesh(g,m,SCARS);mesh.frustumCulled=false;mesh.renderOrder=1;mesh.count=0;
  mesh.userData.age=new Float32Array(SCARS).fill(1e9);return mesh;
 }
 function ensure(){
  if(ready)return true;
  if(typeof v==='undefined'||!v?.scene||typeof T.InstancedBufferGeometry!=='function')return false;
  const low=!!v.low;
  sys.smoke=sprites(low?260:560,3);sys.glow=sprites(low?300:620,4);sys.ember=sprites(low?320:760,4);sys.spark=ribbons(170);sys.shell=ribbons(90);scars=marks();
  for(const k in sys)v.scene.add(sys[k].mesh);v.scene.add(scars);
  ready=true;return true;
 }
 const R=(a,b)=>a+(b-a)*Math.random();
 function emit(kind,x,y,z,vx=0,vy=0,vz=0,size=0,heat=0,life=0){
  if(!ensure())return;
  const line=kind==='spark'||kind==='case',k=line?(kind==='case'?1:0):KIND[kind]??1;
  const p=kind==='case'?sys.shell:line?sys.spark:k===1?sys.ember:k>=2&&k<=5?sys.smoke:sys.glow,j=p.next*STRIDE,s=p.s;
  p.next=(p.next+1)%p.max;
  if(k===1)size=Math.min(size||R(.01,.024),.028); // sparks of a camp fire, never glowing balls
  s[j]=x;s[j+1]=y;s[j+2]=z;s[j+3]=vx;s[j+4]=vy;s[j+5]=vz;s[j+6]=0;
  s[j+7]=life||(line?k?R(7,10):R(.25,.6):R(...LIFE[k]));s[j+8]=size>0?size:line?k?.022:R(.012,.022):R(...SIZE[k]);
  s[j+9]=k;s[j+10]=Math.random();s[j+11]=line?0:k===0?R(-.06,.06):k===6?R(-.35,.35):R(0,6.28);s[j+12]=heat;
  p.live=Math.max(p.live,s[j+7]);
 }
 // A burning spot. The pictures carry the motion, so a few overlapping ones
 // with different phases are enough; the wide pool joins neighbours up.
 // They follow a beat per place: by chance alone a small fire would go out at times.
 let beat=0,fires=0,burning=0;
 function fire(x,y,z,dt,size=1,smoke=1){
  if(!ensure())return;
  const thin=v.low?.7:1,p=beat*3.1*thin+Math.abs(x*7.31+z*3.17)%1,n=Math.floor(p)-Math.floor(p-dt*3.1*thin);
  for(let i=0;i<n;i++){
   const pool=Math.random()<.45,r=.16*size;
   emit('flame',x+R(-r,r),y-.03,z+R(-r,r),0,.05,0,size*(pool?R(.8,1):R(.85,1.2)),pool?1:0,R(.9,1.35));
  }
  if(Math.random()<dt*2.2*thin)emit('halo',x,y+.6*size,z,0,0,0,R(1.6,2.2)*size,R(.09,.15),R(.5,.8));
  // Small sparks: a steady swirl drawn up by the heat, and now and then a log
  // cracks and throws a handful. Many fires share one budget.
  fires++;const few=Math.min(1,5/(burning||1))*thin,k=Math.min(1.7,.5+size*.7);
  for(let q=dt*38*k*few;q>0;q--)if(Math.random()<q)emit('ember',x+R(-.24,.24)*size,y+R(.15,.8)*size,z+R(-.24,.24)*size,R(-.5,.5)+.2,R(2.3,5.2)*(.7+.3*size),R(-.5,.5)+.05,0,0,R(1,2.8));
  if(Math.random()<dt*.85*few)for(let q=R(7,14);q>0;q--)emit('ember',x+R(-.1,.1)*size,y+.3*size,z+R(-.1,.1)*size,R(-1.7,1.7),R(1.8,4.6),R(-1.7,1.7),0,0,R(.5,1.3));
  if(Math.random()<dt*5*size)emit('ember',x+R(-.3,.3)*size,y+.5*size,z+R(-.3,.3)*size,R(-.4,.4)+.3,R(1.4,2.9),R(-.4,.4));
  if(smoke&&Math.random()<dt*4.5*size*smoke*thin)emit('soot',x+R(-.2,.2)*size,y+1.5*size,z+R(-.2,.2)*size,.3,R(1,1.6),.05,R(.42,.7)*size,1);
 }
 function sparks(x,y,z,nx,nz,speed){
  if(!ensure())return;
  const n=Math.min(40,8+Math.floor(speed*2.2));
  for(let i=0;i<n;i++){
   const a=R(-1.3,1.3),c=Math.cos(a),s=Math.sin(a),sp=R(2,4.5+speed*.35);
   emit('spark',x,y+R(-.2,.25),z,(nx*c-nz*s)*sp,R(.8,3.2),(nz*c+nx*s)*sp);
   if(i%3===0)emit('ember',x,y,z,(nx*c-nz*s)*sp*.8,R(1,3),(nz*c+nx*s)*sp*.8,R(.08,.14));
  }
  emit('smoke',x,y,z,nx,.5,nz,.4);
  flare(x,y+.4,z,0xffc27a,Math.min(14,4+speed*.7),.16,7);
 }
 // Light that dies away by itself.
 function flare(x,y,z,color,power,time,radius){if(flares.length<8)flares.push({x,y,z,color,power,time,left:time,radius});}
 // The breath of a shot: a jet of smoke lit by the flash, burning grains and a
 // hot case. The flash itself is drawn by gore.js, the streak by play.js.
 const barrel={t:0,at:null};
 function vent(x,y,z){if(barrel.t>0)barrel.at={x,y,z};}
 function muzzle(x,y,z,dx,dz,big=false){
  if(!ensure())return;
  const n=big?13:4;
  for(let i=0;i<n;i++){const f=i/n,s=R(.6,1.2)*(1+f*(big?7:4.5)),w=R(-.5,.5)*(big?1.3:.5);emit('smoke',x+dx*(.1+.5*f),y+R(-.05,.05),z+dz*(.1+.5*f),dx*s+dz*w,R(.05,.4),dz*s-dx*w,R(.1,.17)*(big?1.7:1),3,R(.6,1.1)*(big?1.5:1));}
  for(let i=0;i<(big?16:6);i++){const s=R(6,15),w=R(-.3,.3)*(big?1.3:.8);emit('spark',x+dx*.3,y,z+dz*.3,dx*s+dz*w*s,R(-.6,2.2),dz*s-dx*w*s,R(.012,.022),0,R(.07,.2));}
  emit('halo',x+dx*.35,y,z+dz*.35,0,0,0,big?2.6:1.9,big?1.5:1,.09);
  barrel.t=Math.min(2.2,Math.max(barrel.t,.7)+(big?.6:.16));
  // Ejected to the right of the weapon (forward (dx,dz), right (-dz,dx)).
  const out=R(1.7,2.7),back=R(.2,.7);
  emit('case',x-dx*.75-dz*.1,y+.03,z-dz*.75+dx*.1,-dz*out-dx*back,R(2,3),dx*out-dz*back,big?.042:.03,big?1:0);
 }
 // Where a bullet lands. what: 'snow' (also ground), 'metal', 'wood'
 function hit(x,y,z,dx,dz,what='snow'){
  if(!ensure())return;
  if(what==='metal'){
   for(let i=0;i<9;i++){const a=R(-1.2,1.2),c=Math.cos(a),s=Math.sin(a),sp=R(2,7);emit('spark',x,y,z,-(dx*c-dz*s)*sp,R(.4,3.4),-(dz*c+dx*s)*sp,R(.01,.018),0,R(.15,.4));}
   flare(x,y+.1,z,0xffc27a,3,.08,4);
   emit('smoke',x,y,z,-dx*.6,.4,-dz*.6,.22,0,.6);
   return;
  }
  const wood=what==='wood';
  for(let i=0;i<(wood?3:5);i++)emit('dust',x,y,z,-dx*R(.4,1.8)+R(-.6,.6),R(.8,2.4),-dz*R(.4,1.8)+R(-.6,.6),R(.12,.3),wood?2:0,R(.3,.7));
 }
 function explode(x,y,z,k=1){
  if(!ensure())return;
  emit('ball',x,y+.5*k,z,0,.5,0,3.5*k,0,1.15);
  for(let i=0;i<3;i++){const a=R(0,6.28);emit('ball',x+Math.sin(a)*.8*k,y+R(.3,.9)*k,z+Math.cos(a)*.8*k,Math.sin(a)*2.2*k,R(.4,1.4)*k,Math.cos(a)*2.2*k,R(1.7,2.5)*k,0,R(.75,1.05));}
  emit('halo',x,y+1.2*k,z,0,0,0,7*k,1.4,.4);
  for(let i=0;i<10*k;i++)emit('soot',x+R(-1,1)*k,y+R(.3,2)*k,z+R(-1,1)*k,R(-.8,1.1),R(1.4,3.6),R(-.8,.8),R(.9,1.8)*k,i%2);
  // Snow and dirt thrown up in a ring.
  for(let i=0;i<26;i++){const a=i*.2417*1.0+R(0,.2),s=R(5,9.5)*k;emit('dust',x+Math.sin(a)*.6,y+.15,z+Math.cos(a)*.6,Math.sin(a)*s,R(.2,1.6),Math.cos(a)*s,R(.5,1.1)*k,0,R(.45,1));}
  for(let i=0;i<34*k;i++){const a=R(0,6.28),s=R(3,15);emit('spark',x,y+.3,z,Math.sin(a)*s,R(2,10),Math.cos(a)*s,R(.015,.03),0,R(.4,1.1));}
  for(let i=0;i<16;i++)emit('ember',x+R(-1,1),y+R(.5,1.6),z+R(-1,1),R(-3,3),R(2,6),R(-3,3),R(.06,.12));
  flare(x,y+1.6,z,0xffa050,95*k,.42,24);
  scorch(x,z,2.7*k);
 }
 const mm=()=>mm.m||(mm.m=new T.Matrix4(),mm.q=new T.Quaternion(),mm.p=new T.Vector3(),mm.s=new T.Vector3(),mm.n=new T.Vector3(),mm.up=new T.Vector3(0,1,0),mm.m);
 function scorch(x,z,size,y){
  if(!ensure()||typeof ground!=='function')return;
  const top=(a,b)=>ground(a,b)+Math.max(0,v.snow?.surfaceAt?.(a,b)||0);
  mm();const flat=y!==undefined&&Math.abs(y-ground(x,z))>.6;
  mm.p.set(x,flat?y+.02:ground(x,z)+.04,z);
  if(flat)mm.n.copy(mm.up);else mm.n.set(top(x-size*.5,z)-top(x+size*.5,z),size*1.6,top(x,z-size*.5)-top(x,z+size*.5)).normalize();
  mm.q.setFromUnitVectors(mm.up,mm.n);mm.s.setScalar(size);
  const i=scarNext;scarNext=(scarNext+1)%SCARS;scars.count=Math.max(scars.count,i+1);
  scars.setMatrixAt(i,mm.m.compose(mm.p,mm.q,mm.s));scars.instanceMatrix.needsUpdate=true;
  scars.userData.age[i]=0;scars.geometry.attributes.scar.setXY(i,0,Math.random());scars.userData.busy=true;
 }
 function update(dt,vista){
  beat+=dt;burning=dt>0?fires:burning;fires=0;
  // Burning barrels and camp fires of the map (places.js).
  if(typeof hearths!=='undefined'&&vista?.target){
   const x=vista.target.x,z=vista.target.z,room=typeof county!=='undefined'&&county?.roomAt?.(player.x,player.z),roof=room&&(county.up==null||county.up<room.floor+2)?room.floor+3.5:0; // no camp fire of the roof shines into the hall
   for(const h of hearths)if(Math.abs(h.x-x)<30&&Math.abs(h.z-z)<30&&!(roof&&h.y>roof))fire(h.x,h.y,h.z,Math.min(dt,.05),h.s*.62,.5);
  }
  if(!ready)return;
  const D=typeof Daycycle!=='undefined'?Daycycle:null,day=D?D.daylight:0;
  const wind=typeof Materials!=='undefined'?Materials.uniforms.fwWind.value:{x:.985,y:.6,z:.17};
  for(const key of ['glow','smoke','ember']){
   const p=sys[key];
   if(p.live<=0){p.mesh.visible=false;continue;}
   p.live-=dt;p.mesh.visible=true;
   const s=p.s,A=p.place.array,B=p.state.array,C=p.tint.array;let n=0;
   for(let i=0;i<p.max;i++){
    const j=i*STRIDE,age=s[j+6],life=s[j+7];
    if(age>=life)continue;
    s[j+6]=age+dt;const k=s[j+9],t=Math.min(1,age/life),heat=s[j+12];
    // Smoke leans downwind and flames a little; embers wander; dust stops fast.
    const push=k===1?.35:k===0?.1:k===6?.2:k===7?0:heat===3?.35*wind.y:.6*wind.y,drag=k===6?2.6:k===4?4.2:k===0?.9:heat===3?2.4:.7;
    s[j+3]+=(wind.x*push-s[j+3]*drag)*dt;s[j+5]+=(wind.z*push-s[j+5]*drag)*dt;
    s[j+4]+=(k===1?-.5:k===0||k===7?0:heat===3?.5-s[j+4]*.9:k===4?-2.6:k===6?.6-s[j+4]*2.2:k===3?-.25*(s[j+4]-.7):.12)*dt;
    if(k===1){const w=2.2+s[j+10]*2.4;s[j+3]+=Math.sin(age*(5+s[j+10]*7)+i)*w*dt;s[j+5]+=Math.cos(age*(4+s[j+10]*6)+i*1.7)*w*dt;}
    s[j]+=s[j+3]*dt;s[j+1]+=s[j+4]*dt;s[j+2]+=s[j+5]*dt;
    let r=1,g=1,b=1,a=1,size=s[j+8],rot=s[j+11];
    if(k===0){r=age;g=heat;b=s[j+10]*7%1>.5?1:0;a=Math.min(1,t*5)*Math.min(1,(1-t)*3.2);rot-=(s[j+3]-s[j+5])*.2;}
    else if(k===7){r=1.1;g=.36;b=.06;a=heat*Math.min(1,t*5)*(1-t);}
    else if(k===1){ // cools from yellow over orange to a dark red, flickers and goes out
     const c=1-t;r=1.1+3.1*c;g=.1+2.2*c*c;b=.02+.62*c*c*c;a=Math.min(1,c*2.6)*2.3*(.62+.38*Math.sin(age*(17+s[j+10]*16)+i));size*=.55+.45*c;}
    else if(k===6)size*=1+.12*t;
    else{
     // Lit by the sky by day, a cold grey at night; soot is darker and still
     // glows from the fire below when it leaves the flames.
     const base=k===3?.13:heat===2?.3:.75,lit=(heat===3?.15*(1-day):0)+.045+base*(.07+.93*day),warm=heat===1?Math.max(0,1-t*2)*.7:heat===3?Math.max(0,1-age*9)*2.4:0;
     r=lit*.96+.34*warm;g=lit+.1*warm;b=lit*1.07+.015*warm;
     a=(heat===3?.42:k===3?.5:k===4?.6:k===5?.4:.34)*Math.min(1,t*9+.15)*(1-t)*(1.35-.35*t);
     size*=(k===4?.6+1.3*Math.sqrt(t):1+t*2.1);rot+=age*(s[j+10]-.5)*.7;
    }
    const o=n*4;n++;
    A[o]=s[j];A[o+1]=s[j+1];A[o+2]=s[j+2];A[o+3]=size;B[o]=t;B[o+1]=s[j+10];B[o+2]=k;B[o+3]=rot;C[o]=r;C[o+1]=g;C[o+2]=b;C[o+3]=Math.max(0,a);
   }
   p.g.instanceCount=n;p.mesh.visible=n>0;
   p.place.needsUpdate=p.state.needsUpdate=p.tint.needsUpdate=true;
  }
  for(const p of [sys.spark,sys.shell])if(p.live>0){
   p.live-=dt;const s=p.s,A=p.a.array,B=p.b.array,C=p.c.array;let n=0;
   for(let i=0;i<p.max;i++){
    const j=i*STRIDE,age=s[j+6];if(age>=s[j+7])continue;
    s[j+6]=age+dt;s[j+4]-=9.81*dt;const metal=s[j+9]>0;
    const floor=typeof county!=='undefined'&&county?.walkY?county.walkY(s[j],s[j+2])+.04:-99;
    s[j]+=s[j+3]*dt;s[j+1]+=s[j+4]*dt;s[j+2]+=s[j+5]*dt;
    // Hot brass draws a thread of smoke while it flies.
    if(metal&&s[j+1]>floor+.03&&age<.75&&Math.random()<dt*38)emit('smoke',s[j],s[j+1]+.02,s[j+2],s[j+3]*.12,.12,s[j+5]*.12,R(.05,.085),3,R(.4,.75));
    if(s[j+1]<floor){s[j+1]=floor;s[j+4]*=-.32;s[j+3]*=.45;s[j+5]*=.45;}
    const t=age/s[j+7],h=(1-t)*7,o=n*4,q=n*3;n++;
    A[o]=s[j];A[o+1]=s[j+1];A[o+2]=s[j+2];A[o+3]=s[j+8];
    if(metal){
     // A case tumbles; a shotgun shell is red. It leaves the breech glowing,
     // shines in the lamp light and stays where it lands for a while.
     const a=age*15*(Math.abs(s[j+4])>.4?1:0)+s[j+10]*6,l=s[j+8]*Math.min(1,(s[j+7]-age)*2)*3.6;B[q]=s[j]+Math.cos(a)*l;B[q+1]=s[j+1]+Math.abs(Math.sin(a))*l*.6;B[q+2]=s[j+2]+Math.sin(a)*l;
     A[o+3]*=Math.min(1,(s[j+7]-age)*2);
     const hot=Math.max(0,1-age*1.7),lit=.34+.8*day+.5*hot,red=s[j+12]>0;C[o]=(red?.8:1)*lit+1.5*hot;C[o+1]=(red?.09:.66)*lit+.5*hot;C[o+2]=(red?.06:.22)*lit;C[o+3]=1;
    }else{
     B[q]=s[j]-s[j+3]*.045;B[q+1]=s[j+1]-s[j+4]*.045;B[q+2]=s[j+2]-s[j+5]*.045;
     C[o]=h*1.1;C[o+1]=h*.55*(1-.4*t);C[o+2]=h*.16*(1-t);C[o+3]=0;
    }
   }
   p.g.instanceCount=n;p.mesh.visible=n>0;p.a.needsUpdate=p.b.needsUpdate=p.c.needsUpdate=true;
  }else p.mesh.visible=false;
  if(barrel.t>0){
   barrel.t-=dt;
   if(barrel.at&&Math.random()<dt*(10+16*Math.min(1,barrel.t)))emit('smoke',barrel.at.x,barrel.at.y,barrel.at.z,R(-.08,.08),R(.45,.75),R(-.08,.08),R(.06,.1),3,R(.9,1.6));
  }
  if(scars.userData.busy){
   const age=scars.userData.age,a=scars.geometry.attributes.scar;let busy=false;
   for(let i=0;i<scars.count;i++){if(age[i]>150)continue;busy=true;age[i]+=dt;a.setX(i,Math.min(1,age[i]*1.6)*Math.max(0,Math.min(1,(150-age[i])/50)));}
   a.needsUpdate=true;scars.userData.busy=busy;
  }
  for(let i=flares.length-1;i>=0;i--){
   const f=flares[i];f.left-=dt;if(f.left<=0){flares.splice(i,1);continue;}
   if(typeof Lights!=='undefined')Lights.request(f.x,f.y,f.z,f.color,f.power*(f.left/f.time)**1.5,f.radius,5);
  }
 }
 function clear(){
  flares.length=0;barrel.t=0;if(!ready)return;
  for(const k in sys){const p=sys[k];for(let i=0;i<p.max;i++)p.s[i*STRIDE+6]=9;p.live=0;p.mesh.visible=false;}
  scars.count=scarNext=0;scars.userData.age.fill(1e9);scars.userData.busy=false;
 }
 return {emit,fire,sparks,muzzle,vent,hit,explode,scorch,flare,update,clear};
})();
