'use strict';
// Composite in linear light while depth is still available in the WebGL context.
// This also serves browsers which cannot run the subsequent WebGPU lens passes.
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
  frame.samples=samples.includes(4)?4:samples.includes(2)?2:0;
  // Ray-march only pixels in the projected cones at half resolution.
  // Read the resolved scene depth before combining the scattered light.
  this.volume=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false});
  this.viewSize=new T.Vector3();
  beams.useDepth(frame.depthTexture,this.viewSize);
  this.black=new T.Color(0);
  const u=this.uniforms={
   fogBuffer:{value:this.volume.texture},
   colorBuffer:{value:frame.texture},depthBuffer:{value:frame.depthTexture},
   weatherNoise:{value:null},clock:{value:0},waterline:{value:0},
   extent:{value:new T.Vector4()},toWorld:{value:new T.Matrix4()},
   shelter:{value:new T.Vector4()},lampA:{value:new T.Vector3()},lampB:{value:new T.Vector3()}
  };
  const shader=new T.ShaderMaterial({
   depthWrite:false,depthTest:false,uniforms:u,toneMapped:false,
   defines:{PAIRS:low?3:5},
   vertexShader:`
    varying vec2 coord;
    void main(){
     coord=position.xy*.5+.5;
     gl_Position=vec4(position.xy,0.,1.);
    }`,
   fragmentShader:`
    varying vec2 coord;
    uniform sampler2D colorBuffer,depthBuffer,weatherNoise,fogBuffer;
    uniform vec4 extent,shelter;
    uniform mat4 toWorld;
    uniform float clock,waterline;
    uniform vec3 lampA,lampB;
    float depthAt(vec2 uv){return extent.z+texture2D(depthBuffer,uv).r*extent.w;}
    // An orthographic pixel subtends the same ground distance throughout the
    // scene. Paired horizon samples cancel on a plane, including sloping roofs.
    float horizon(vec2 delta,float z,float r){
     float dz=z-depthAt(coord+delta);
     float tangent=dz*inversesqrt(r*r+dz*dz);
     return tangent*(1.-smoothstep(.48,1.53,abs(dz)));
    }
    float shadow(float z){
     vec2 dir=vec2(.967,.255);
     float total=0.;
     float s=3.14159265/float(PAIRS);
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
    void main(){
     float z=depthAt(coord);
     vec3 w=(toWorld*vec4((coord-.5)*extent.xy,-z,1.)).xyz;
     vec3 c=texture2D(colorBuffer,coord).rgb;
     float ao=shadow(z);
     float light=max(c.r,max(c.g,c.b));
     c*=mix(ao,1.,smoothstep(.21,1.14,light)*.8);
     // A shallow, moving layer of spindrift, lit on the lee side of lamps.
     // Evaluate halfway through the layer along the fixed camera ray.
     vec2 p=w.xz+clamp(waterline-w.y+1.,0.,3.6)-vec2(.92,.24)*clock;
     float curl=cloud(p*.139+vec2(.0,clock*.029));
     vec2 st=vec2(.8*p.x+.6*p.y,.8*p.y-.6*p.x+1.63*curl);
     float mass=cloud(st*vec2(.19,.62)+.62*curl);
     float tendrils=cloud(st*vec2(.36,1.74)+mass*1.4);
     float drift=smoothstep(.34,.86,mass*.41+curl*.42+tendrils*.17);
     float layer=1.-smoothstep(.42,3.9,w.y-waterline);
     float far=smoothstep(34.,61.,z);
     float density=(.004+.112*far+layer*(.008+.077*drift));
     float warm=amber(w,lampA)+amber(w,lampB);
     vec3 haze=vec3(.049,.079,.147)+warm*vec3(.42,.211,.093);
     vec2 wall=abs(w.xz-shelter.xz)-vec2(5.1,4.15);
     float outside=smoothstep(.04,1.22,max(wall.x,wall.y));
     float inside=shelter.w*(1.-outside);
     c=mix(c,haze,density*(1.-inside))+texture2D(fogBuffer,coord).rgb;
     c*=1.-shelter.w*outside*.76;
     gl_FragColor=vec4(grade(c),1.);
     #include <colorspace_fragment>
    }`
  });
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
  this.quad=new T.Mesh(geo,shader);this.quad.frustumCulled=false;
  this.screen=new T.Scene();this.screen.add(this.quad);
  this.camera=new T.OrthographicCamera(-1,1,1,-1,0,1);
 }
 draw(world,time){
  const {renderer,scene,camera,localLights}=world;
  if(!this.frame){renderer.render(scene,camera);return;}
  const {width,height}=renderer.domElement;
  this.frame.setSize(width,height);
  const u=this.uniforms;
  const room=world.county.openHouse;
  if(room)u.shelter.value.set(room.x,room.floor,room.z,1);
  else u.shelter.value.w=0;
  u.clock.value=time;u.waterline.value=world.target.y-.83;
  u.toWorld.value.copy(camera.matrixWorld);
  u.extent.value.set(camera.right*2,camera.top*2,camera.near,camera.far-camera.near);
  u.lampA.value.copy(localLights.poles[0].position);u.lampB.value.copy(localLights.poles[1].position);
  u.weatherNoise.value=world.land.uniforms.randMap.value;
  renderer.setRenderTarget(this.frame);renderer.render(scene,camera);
  const background=scene.background,mask=camera.layers.mask;
  this.volume.setSize(Math.ceil(width/2),Math.ceil(height/2));
  this.viewSize.set(this.volume.width,this.volume.height,camera.far-camera.near);
  camera.layers.set(1);scene.background=this.black;
  renderer.setRenderTarget(this.volume);renderer.render(scene,camera);
  scene.background=background;camera.layers.mask=mask;
  renderer.setRenderTarget(null);renderer.render(this.screen,this.camera);
 }
}
