'use strict';
// Aiming aids: a laser from the gun to whatever the next shot would hit, and a
// ring on the ground with an arrow in the direction the player faces.
// Aim.init(vista)   Aim.update()  once per drawn frame
// Aim.laser, Aim.ring   switches; Aim.tint(hex)   colour (settings.js)
const Aim=(()=>{
 const A={init,update,tint,laser:true,ring:true,power:1,end:null};
 let v=null,beam=null,dot=null,ring=null,full=0;
 const shared={hue:{value:new T.Color(1,.05,.03)}};
 const flat=(geo,opts,vertex,fragment)=>{
  const m=new T.Mesh(geo,new T.ShaderMaterial({transparent:true,depthWrite:false,toneMapped:false,fog:false,side:T.DoubleSide,uniforms:{...shared,...opts},
   vertexShader:'varying vec2 vUv;uniform float wide;\n'+vertex,fragmentShader:'varying vec2 vUv;uniform vec3 hue;\n'+fragment}));
  m.frustumCulled=false;m.visible=false;m.castShadow=false;v.scene.add(m);return m;
 };
 function init(vista){
  v=vista;
  // Ribbon between two points, always turned to the camera.
  beam=flat(new T.PlaneGeometry(1,1),{wide:{value:.11},from:{value:new T.Vector3()},to:{value:new T.Vector3()}},`
   uniform vec3 from,to;
   void main(){vUv=uv;
    vec4 a=viewMatrix*vec4(from,1.),b=viewMatrix*vec4(to,1.),p=mix(a,b,uv.x);
    vec2 d=normalize(b.xy-a.xy+vec2(1e-5,0.));
    p.xy+=vec2(-d.y,d.x)*(uv.y-.5)*wide;gl_Position=projectionMatrix*p;}`,`
   void main(){float c=abs(vUv.y*2.-1.),core=1.-smoothstep(.1,.45,c),halo=pow(1.-c,2.);
    float a=max(core*.85,halo*.5)*smoothstep(0.,.03,vUv.x)*(1.-.35*vUv.x);
    gl_FragColor=vec4(hue*(1.2+1.4*core),a);}`);
  dot=flat(new T.PlaneGeometry(1,1),{wide:{value:.42},at:{value:new T.Vector3()}},`
   uniform vec3 at;
   void main(){vUv=uv;vec4 p=viewMatrix*vec4(at,1.);p.xy+=(uv-.5)*wide;p.z+=.45;gl_Position=projectionMatrix*p;}`,`
   void main(){float r=length(vUv*2.-1.),core=1.-smoothstep(.2,.34,r);
    gl_FragColor=vec4(mix(hue*1.6,vec3(2.2),core*.45),max(core,pow(max(0.,1.-r),2.)*.7));}`);
  const g=new T.PlaneGeometry(2.4,2.4,12,12);g.rotateX(-Math.PI/2); // uv y points to -z
  g.attributes.position.setUsage(T.DynamicDrawUsage);
  ring=flat(g,{wide:{value:1},power:{value:1},load:{value:0},glow:{value:0},size:{value:.62}},`
   void main(){vUv=uv*2.-1.;vec4 p=modelViewMatrix*vec4(position,1.);p.z+=.6;gl_Position=projectionMatrix*p;}`,`
   uniform float power,load,glow,size; // load: share of the reload, glow: 1 while it shows
   float tri(vec2 p){ // arrow head, tip at 1.0
    return max(abs(p.x)*.78+(p.y-.98)*.62,.74-p.y);}
   void main(){vec2 p=vec2(vUv.x,-vUv.y)*1.2;float r=length(p),w=max(fwidth(r),.004);
    float c=abs(r-size),line=1.-smoothstep(.014,.014+w,c),rim=(1.-smoothstep(.03,.04+w,c))*.45;
    float t=tri(p),head=1.-smoothstep(0.,w,t),edge=(1.-smoothstep(.02,.03+w,t))*.6;
    float ahead=.45+.55*smoothstep(-.4,1.,p.y/max(r,.01));
    vec3 col=mix(mix(vec3(.02,.04,.07),vec3(.95,.98,1.),line),vec3(1.5),head);
    float a=max(max(line*.85,rim)*ahead,max(head,edge))*power;
    // Reloading: an ember band runs clockwise from the arrow round the ring.
    float turn=fract(atan(-p.x,p.y)/6.28318+1.),band=(1.-smoothstep(.034,.034+w,c))*step(turn,load)*glow,halo=exp(-c*c*260.)*step(turn,load)*glow*.45;
    col=mix(col,vec3(1.75,.62,.08),max(band,halo*(1.-a)));a=max(a,max(band,halo));
    gl_FragColor=vec4(col,a);if(gl_FragColor.a<.01)discard;}`);
  ring.renderOrder=1;beam.renderOrder=3;dot.renderOrder=3;
 }
 function tint(hex){shared.hue.value.setHex(hex);}
 // The ring follows the snow: every corner lies on the surface it covers.
 function drape(){
  const p=ring.geometry.attributes.position,y0=ring.position.y,c=cos(player.yaw),s=sin(player.yaw),flatly=county.up!=null;
  for(let i=0;i<p.count;i++){
   const a=p.getX(i),b=p.getZ(i),y=flatly?0:Gore.surface(player.x+a*c+b*s,player.z-a*s+b*c)-y0;
   p.setY(i,min(max(y,0),1)+.07);
  }
  p.needsUpdate=true;
 }
 function update(){
  if(!v)return;
  const foot=!driving&&['play','ready'].includes(mode)&&player.hp>0,on=foot&&!(inTale()&&Story.cut)&&!(typeof Leaper!=='undefined'&&Leaper.held)&&A.laser&&rolling()==null&&!player.hop&&!gun().melee&&!(typeof Toss!=='undefined'&&Toss.aiming);
  ring.visible=foot&&!(inTale()&&Story.cut)&&A.ring&&A.power>0;beam.visible=dot.visible=on;
  if(ring.visible){
   const U=ring.material.uniforms,s=typeof Loot!=='undefined'&&Loot.search,k=player.reload>0?clamp(1-player.reload/reloadTime()):s?clamp(s.t/s.T):0;
   if(k>0){U.load.value=k;U.glow.value=1;full=clock;}else if(U.glow.value>0){U.load.value=1;U.glow.value=player.weapon==='axe'?0:max(0,1-(clock-full)/.4);}
   U.size.value=.62-.12*(player.low||0);
ring.position.copy(v.hero.position);ring.rotation.y=player.yaw;ring.material.uniforms.power.value=A.power;drape();}
  if(!on){A.end=null;return;}
  const u=sin(player.yaw),w=cos(player.yaw),e=sight(u,w),far=e.range,near=min(.85,max(.1,far-.1)),a=beam.material.uniforms;
  // The muzzle sits a hand's breadth right of the line the shot takes.
  a.from.value.set(player.x+u*near-w*.1,v.hero.position.y+gunY()-.07,player.z+w*near+u*.1);
  a.to.value.set(player.x+u*far,e.y,player.z+w*far);
  a.wide.value=.11*(v.zoom||1);
  dot.material.uniforms.at.value.copy(a.to.value);dot.material.uniforms.wide.value=.42*Math.sqrt(v.zoom||1);
  A.end=a.to.value;
 }
 return A;
})();
