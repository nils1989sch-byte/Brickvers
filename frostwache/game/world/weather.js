/*
 * Snow in two depth ranges. World-space flakes pass the scene depth test in
 * Three.js. WebGPU advects the foreground layer and composites it before bloom.
 * Both rasterize a faceted chip swept along its projected velocity. Width and
 * shutter travel are in drawing-buffer pixels to preserve the thin contours.
 */
class SnowGPU{
 async init(device){
  this.n=4032; // 63 workgroups; Climate decides how many are drawn
  this.vp=new T.Matrix4();
  this.params=new Float32Array(64);
  this.uniforms=device.createBuffer({size:this.params.byteLength,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
  this.flakes=device.createBuffer({size:this.n*32,usage:GPUBufferUsage.STORAGE});
  const common=`
    struct Params {
     vp:mat4x4f, eye:vec4f, centre:vec4f, fromWorld:mat4x4f, lamps:array<vec4f,3>, screen:vec4f, shelter:vec4f, storm:vec4f
    };
    struct Flake {p:vec4f, v:vec4f};
    @group(0) @binding(0) var<uniform> u:Params;
    // The isometric camera has constant orientation. Wrap in this basis so
    // flakes never teleport through the middle of the image as the car moves.
    const right=vec3f(.70710678,0.,-.70710678);
    const up=vec3f(-.40824829,.81649658,-.40824829);
    const front=vec3f(.57735027);
    const basis=mat3x3f(right,up,front);
  `;
  const integrate=device.createShaderModule({label:'Advect snow in the winter wind',code:common+`
    @group(0) @binding(1) var<storage,read_write> snow:array<Flake>;
    fn hash(seed:f32)->f32{
     let p=fract(vec3f(seed,seed+.137,seed-.37)*vec3f(.1031,.103,.0973));
     let a=p+dot(p,p.yzx+33.33);
     return fract((a.x+a.y)*a.z);
    }
    @compute @workgroup_size(64)
    fn advance(@builtin(global_invocation_id) id:vec3u){
     let i=id.x;
     let t=u.eye.w;
     let dt=u.centre.w;
     let seed=f32(i);
     let centre=u.eye.xyz-front*19.5;let extent=vec3f(u.storm.yz,29.);
     var f=snow[i];
     let fresh=f.p.w==0.;
     if(fresh){
       let jitter=vec3f(hash(seed),hash(seed*19.+.87),hash(seed*31.+.09));
       f.p=vec4f(centre+basis*((jitter-.5)*extent),.045+.955*hash(seed*2.7));
       f.v=vec4f(0.,0.,0.,hash(seed*3.1)*6.283);
     }
     let phase=f.v.w+t*(2.2+f.p.w*.95);
     let gust=1.04*sin(.64*t+.15*f.p.x+.09*f.p.z)+.37*sin(.32*f.p.z+t*1.33);
     // Slow squalls sweep through the volume as a coherent front.
     let squall=1.6*max(0.,sin(.23*t-.012*f.p.x));
     let flow=vec3f(1.09+gust+squall+.38*cos(phase),-.68-f.p.w*1.15+.19*sin(phase*1.26),
                    .19+.45*sin(phase)-.26*gust+.39*cos(.3*t+f.p.y*.26))
                    +u.storm.x*vec3f(10.,-2.2-1.6*f.p.w,-3.4);
     let vel=mix(f.v.xyz,flow,select(1.-exp(-dt*5.),1.,fresh));
     let local=fract(((f.p.xyz+vel*dt-centre)*basis)/extent+.5)-.5;
     f.p=vec4f(centre+basis*(local*extent),f.p.w);
     f.v=vec4f(vel,f.v.w);
     snow[i]=f;
    }`});
  const shader=device.createShaderModule({label:'Wind-swept flakes in lamplight',code:common+`
    @group(0) @binding(1) var<storage,read> snow:array<Flake>;
    struct Out {
     @builtin(position) pos:vec4f, @location(0) shape:vec4f,
     @location(1) light:vec4f, @location(2) skew:f32
    };
    fn lamp(p:vec3f)->f32{
     let drop=max(0.,p.y);
     let cone=1.-smoothstep(.17,1.,length(p.xz)/(.51+.65*drop));
     return max(cone*smoothstep(-.2,.3,p.y)*(1.-smoothstep(1.,9.,drop)),
                .64*(1.-smoothstep(.3,4.,length(p))));
    }
    @vertex fn flake(@builtin(vertex_index) v:u32,@builtin(instance_index) i:u32)->Out{
     let f=snow[i];
     let p=f.p.xyz;
     let uv=vec2f(f32(v&1u),f32(v>>1u))*2.-1.;
     let clip=u.vp*vec4f(p,1.);
     let depth=dot(u.eye.xyz-p,front);
     let nearLens=1.-smoothstep(5.,29.,depth);
     let turn=u.eye.w*(1.9+f.p.w*1.76)+f.v.w;
     let face=sin(turn);
     let facet=face*face;
     let speed=vec2f(dot(right,f.v.xyz),dot(up,f.v.xyz));
     let dir=normalize(speed+vec2f(0.,-.05));
     // A few flakes are clumped aggregates, larger than the rest.
     let clump=select(1.,1.75,fract(f.v.w*7.31)>.93);
     let r=max(.46,(.51+f.p.w*f.p.w*(.68+.86*nearLens))*(.76+.35*facet)*clump*u.screen.w);
     let trail=clamp(length(speed)*u.screen.z*(.018+.046*fract(f.v.w*3.1)),.45,6.85+13.*u.storm.x);
     let q=uv*vec2f(r*1.36+.65,r+.65+trail*.5)-vec2f(0.,trail*.5);
     let offset=vec2f(-dir.y,dir.x)*q.x+dir*q.y;
     let position=vec4f(clip.xy+offset*2./u.screen.xy*clip.w,clip.z*.5+.5*clip.w,clip.w);
     let amber=max(max(lamp(u.lamps[0].xyz-p),lamp(u.lamps[1].xyz-p)),lamp(u.lamps[2].xyz-p));
     let local=(u.fromWorld*vec4f(p,1.)).xyz;
     let ahead=local.z-2.677;
     let beamOffset=vec2f(abs(local.x)-.757-ahead*.047,(local.y-.99+ahead*.047)/.58);
     let beam=(1.-smoothstep(.1,1.,length(beamOffset)/(.203+max(0.,ahead)*.226)))*
              smoothstep(-.1,.4,ahead)*(1.-smoothstep(4.,15.,ahead));
     let lit=max(amber,beam);
     let color=mix(mix(vec3f(.71,.81,.97),vec3f(1.,.93,.74),amber),vec3f(1.),beam);
     let fade=smoothstep(5.,9.,depth)*(1.-smoothstep(24.,34.,depth))*smoothstep(-.5,1.2,p.y-u.centre.y);
     let shimmer=.76+.24*facet;
     let under=p.xz-vec2f(p.y-u.shelter.y)-u.shelter.xz;
     let size=vec2f(floor(u.shelter.w)*.1+.25,fract(u.shelter.w)*100.+.28);let h=clamp(min(size.x-under.x,size.y-under.y),0.,2.65);
     let roof=select(1.,0.,u.shelter.w>.5 && all(abs(under+vec2f(h))<size+vec2f(.01)));
     let opacity=roof*fade*shimmer*(.36+.34*f.p.w+.64*lit);
     return Out(position,vec4f(q,r,trail),vec4f(color,opacity),.32*face);
    }
    @fragment fn frag(in:Out)->@location(0) vec4f{
     let q=in.shape;
     let sweep=clamp(-q.y/q.w,0.,1.);
     let y=q.y+sweep*q.w;
     let x=abs(q.x+y*in.skew);
     let hull=max(max(x,abs(y)),.81*x+.64*abs(y));
     let coverage=clamp(.5+q.z*(1.-.47*sweep)-hull,0.,1.);
     return vec4f(in.light.rgb,in.light.a*coverage*(1.-.59*sweep));
    }`});
  this.advance=await device.createComputePipelineAsync({layout:'auto',compute:{module:integrate,entryPoint:'advance'}});
  this.draw=await device.createRenderPipelineAsync({
   layout:'auto',vertex:{module:shader,entryPoint:'flake'},primitive:{topology:'triangle-strip'},
   fragment:{module:shader,entryPoint:'frag',targets:[{format:'rgba8unorm',blend:{
    color:{srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha',operation:'add'},
    alpha:{srcFactor:'zero',dstFactor:'one',operation:'add'}
   }}]}
  });
  const bind=pipeline=>device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[
   {binding:0,resource:{buffer:this.uniforms}},{binding:1,resource:{buffer:this.flakes}}
  ]});
  this.simBind=bind(this.advance);this.paintBind=bind(this.draw);
 }
 encode(gpu,commands,clock,camera,world){
  const block=this.params,dt=clamp(clock-(this.prev??clock),0,.15);this.prev=clock;
  this.vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).toArray(block);
  camera.position.toArray(block,16);block[19]=clock;
  world.target.toArray(block,20);block[23]=dt;
  const snow=world.flakes;
  snow.fromWorld.toArray(block,24);
  for(let i=0;i<3;i++)snow.lamps[i].toArray(block,40+i*4);
  block[52]=gpu.width;block[53]=gpu.height;
  block[54]=gpu.height/world.frameHeight;block[55]=snow.scale;
  snow.uniforms.shelter.value.toArray(block,56);block[60]=Climate.now.gale;block[61]=snow.wide.x;block[62]=snow.wide.y;
  const shown=Math.floor(this.n*Math.min(1,Climate.now.flakes*snow.thick));
  gpu.device.queue.writeBuffer(this.uniforms,0,block);
  const sim=commands.beginComputePass();sim.setPipeline(this.advance);sim.setBindGroup(0,this.simBind);sim.dispatchWorkgroups(this.n/64);sim.end();
  const paint=commands.beginRenderPass({colorAttachments:[{view:gpu.input.createView(),loadOp:'load',storeOp:'store'}]});
  paint.setPipeline(this.draw);paint.setBindGroup(0,this.paintBind);if(shown)paint.draw(4,shown);paint.end();
 }
}

class SnowGL{
 constructor(scene,low){
  // The world layer resets at the edges of a camera-aligned, world-anchored
  // volume. Its deterministic seeds do not perturb loot or terrain generation.
  const g=this.geometry=new T.InstancedBufferGeometry();
  this.count=low?9984:12288;
  const seeds=new Float32Array(this.count*4);
  let seed=87391;
  for(let i=0;i<seeds.length;i++){
   seed=(Math.imul(seed,1664525)+1013904223)>>>0;
   seeds[i]=seed/4294967296;
  }
  g.setAttribute('flake',new T.InstancedBufferAttribute(seeds,4));
  g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3));
  g.setIndex([0,1,2,2,1,3]);
  this.fromWorld=new T.Matrix4();
  this.lamps=Array.from({length:3},()=>new T.Vector3());
  this.wide=new T.Vector2(66,44);this.thick=1;
  const uniforms=this.uniforms={wide:{value:this.wide},clock:{value:0},screen:{value:new T.Vector4()},fromWorld:{value:this.fromWorld},
   shelter:{value:new T.Vector4()},hand:{value:new T.Vector4()},storm:{value:new T.Vector2()},aim:{value:new T.Vector3()},
   lamps:{value:this.lamps},splitDepth:{value:5}};
  const mat=new T.ShaderMaterial({
   transparent:true,depthWrite:false,depthTest:true,toneMapped:false,uniforms,
   vertexShader:`
    attribute vec4 flake;
    uniform vec4 screen,shelter,hand;uniform vec2 wide;
    uniform vec3 aim;
    uniform vec2 storm;
    uniform float clock,splitDepth;
    uniform vec3 lamps[3];
    uniform mat4 fromWorld;
    varying vec4 chip,light;
    varying float skew;
    float lamp(vec3 p){
     float drop=max(0.,p.y);
     float cone=1.-smoothstep(.17,1.,length(p.xz)/(.51+.65*drop));
     return max(cone*smoothstep(-.2,.3,p.y)*(1.-smoothstep(1.,9.,drop)),
                .64*(1.-smoothstep(.3,4.,length(p))));
    }
    void main(){
     float phase=flake.z*6.2831853;
     float turn=phase+clock*(1.9+flake.w*1.76);
     float face=sin(turn);
     float facet=face*face;
     float gust=clock*.64+flake.x*8.+flake.y*4.;
     // Squalls: a slow, spatially coherent push downwind. Position is the
     // integral of the velocity term below, so trails stay consistent.
     float sq=.23*clock+flake.y*.4;
     vec3 drift=vec3(1.09*clock-1.625*cos(gust)+.13*sin(turn)-3.48*cos(sq),
                     -(.68+flake.w*1.15)*clock-.06*cos(turn),
                     .19*clock+.31*cos(gust)-.16*cos(turn))
                +storm.y*vec3(10.,-2.2-1.6*flake.w,-3.4);
     vec3 velocity=vec3(1.09+1.04*sin(gust)+.37*cos(turn)+.8*sin(sq),
                        -.68-flake.w*1.15+.17*face,
                        .19-.20*sin(gust)+.45*face)+storm.x*vec3(10.,-2.2-1.6*flake.w,-3.4);
     vec3 extent=vec3(wide,56.);
     vec3 view=(viewMatrix*vec4(drift,1.)).xyz;
     view=(fract(flake.xyz+view/extent)-.5)*extent-vec3(0.,0.,33.);
     float depth=-view.z;
     vec3 p=cameraPosition+view*mat3(viewMatrix);
     vec2 speed=(mat3(viewMatrix)*velocity).xy;
     vec2 dir=normalize(speed+vec2(0.,-.05));
     float nearLens=1.-smoothstep(5.,30.,depth);
     float clump=fract(flake.z*53.7)>.93?1.75:1.;
     float r=max(.43,(.42+flake.w*flake.w*(.58+.75*nearLens))*(.76+.35*facet)*clump*screen.w);
     float trail=clamp(length(speed)*screen.z*(.018+.046*fract(phase*3.1)),.45,6.85+13.*storm.x);
     vec2 q=position.xy*vec2(r*1.36+.65,r+.65+trail*.5)-vec2(0.,trail*.5);
     // Preserve the winding of the front-facing triangle pair.
     vec2 offset=vec2(dir.y,-dir.x)*q.x+dir*q.y;
     gl_Position=projectionMatrix*vec4(view,1.);
     gl_Position.xy+=offset*2./screen.xy;
     float amber=max(max(lamp(lamps[0]-p),lamp(lamps[1]-p)),lamp(lamps[2]-p));
     vec3 local=(fromWorld*vec4(p,1.)).xyz;
     float ahead=local.z-2.677;
     vec2 beamOffset=vec2(abs(local.x)-.757-ahead*.047,(local.y-.99+ahead*.047)/.58);
     float beam=(1.-smoothstep(.1,1.,length(beamOffset)/(.203+max(0.,ahead)*.226)))*
                smoothstep(-.1,.4,ahead)*(1.-smoothstep(4.,15.,ahead));
     vec3 toChip=p-hand.xyz;
     float along=dot(aim,toChip);
     float off=length(toChip-along*aim)/(.059+.307*max(0.,along));
     beam=max(beam,hand.w*(1.-smoothstep(.2,1.,off))*smoothstep(.02,.21,along)*(1.-smoothstep(5.,13.,along)));
     float tail=1.-smoothstep(.22,1.76,length(vec3(abs(local.x)-.886,local.y-.982,local.z+2.86)));
     vec3 tint=mix(mix(vec3(.71,.81,.97),vec3(1.,.93,.74),amber),vec3(1.),beam);
     tint=mix(tint,vec3(1.,.36,.21),tail*.91);
     float lit=max(max(amber,beam),tail*.75);
     float fade=smoothstep(splitDepth,splitDepth+4.,depth)*(1.-smoothstep(48.,61.,depth));
     vec2 under=p.xz-(p.y-shelter.y)-shelter.xz;
     vec2 size=vec2(floor(shelter.w)*.1+.25,fract(shelter.w)*100.+.28);float h=clamp(min(size.x-under.x,size.y-under.y),0.,2.65);
     if(shelter.w>.5&&all(lessThan(abs(under+h),size+.01)))fade=0.;
     chip=vec4(q,r,trail);
     skew=face*.32;
     light=vec4(tint*tint*(.81+1.6*lit),fade*(.76+.24*facet)*(.128+.21*flake.w+.54*lit));
    }`,
   fragmentShader:`
    varying vec4 chip,light;
    varying float skew;
    void main(){
     float sweep=clamp(-chip.y/chip.w,0.,1.);
     float y=chip.y+sweep*chip.w;
     float x=abs(chip.x+y*skew);
     float hull=max(max(x,abs(y)),.81*x+.64*abs(y));
     float coverage=clamp(.5+chip.z*(1.-.47*sweep)-hull,0.,1.);
     gl_FragColor=vec4(light.rgb,light.a*coverage*(1.-.59*sweep));
     #include <colorspace_fragment>
    }`
  });
  const mesh=new T.Mesh(g,mat);
  mesh.frustumCulled=false;mesh.renderOrder=4;
  scene.add(mesh);this.mesh=mesh;
 }
 update(world,time,gpu){
  const u=this.uniforms,{width,height}=world.renderer.domElement;
  world.truck.updateWorldMatrix(true,false);
  this.fromWorld.copy(world.truck.matrixWorld).invert();
  let i=0;
  for(const l of world.county.lamps){
   if(l.y<=1)continue;
   this.lamps[i++].set(l.x,ground(l.x,l.z)+6.55,l.z);
   if(i===this.lamps.length)break;
  }
  while(i<this.lamps.length)this.lamps[i++].set(0,-100,0);
  this.scale=clamp(Math.pow(height/world.frameHeight/36,.72),.76,1.88);
  // The volume must reach past the edges of the picture: wide screens, the view
  // from the tower and the high beginning of the story need a larger one. Its
  // size changes in steps, or the flakes would swim while the camera zooms.
  const high=typeof Story!=='undefined'&&['drive','swerve','roll'].includes(Story.cut)?1.36:world.county.perch?1.5:1,ratio=width/height;
  this.wide.set(Math.max(66,38.5*ratio),44).multiplyScalar(high);this.thick=this.wide.x*this.wide.y/2904;
  this.geometry.instanceCount=Math.floor(this.count*(gpu?.74:1)*Math.min(1,Climate.now.flakes*this.thick));
  u.storm.value.set(Climate.now.gale,Climate.push[0]);
  const room=world.county.openHouse,hand=world.localLights.hand;
  if(room)u.shelter.value.set(room.x,room.floor,room.z,roomCode(room));
  else u.shelter.value.w=0;
  u.hand.value.copy(hand.position);u.hand.value.w=hand.intensity>0?1:0;
  u.aim.value.subVectors(hand.target.position,hand.position).normalize();
  u.splitDepth.value=gpu?24:5;
  u.screen.value.set(width,height,height/world.frameHeight,this.scale);
  u.clock.value=time;
 }
}
