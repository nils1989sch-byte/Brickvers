/* WebGPU finishing passes for the colour image rendered by Vista.
   The source and swap chain contain display-encoded sRGB values. The bloom
   pyramid stores linear light, with separate levels from 1/2 to 1/32 size. */
(() => {
  'use strict';
  const base=/* wgsl */`
    struct Vertex {
      @builtin(position) pos: vec4f,
      @location(0) uv: vec2f
    }
    @vertex fn fullscreen(@builtin(vertex_index) idx: u32) -> Vertex {
      let uv=vec2f(f32((idx<<1u)&2u),f32(idx&2u));
      return Vertex(vec4f(uv*vec2f(2.,-2.)+vec2f(-1.,1.),0.,1.),uv);
    }
    @group(0) @binding(0) var linearClamp: sampler;
    @group(0) @binding(1) var src: texture_2d<f32>;
    fn readAt(p:vec2f) -> vec3f {
      return textureSampleLevel(src,linearClamp,p,0.).rgb;
    }
    fn luma(c:vec3f) -> f32 { return dot(c,vec3f(.2126,.7152,.0722)); }
  `;
  const extract=base+/* wgsl */`
    struct Pair {
      @location(0) soft:vec4f,
      @location(1) energy:vec4f
    }
    fn emission(c:vec3f)->vec3f {
      // Saturated amber lamps are bright even when luma understates them.
      let warm=smoothstep(.04,.40,c.r-c.b);
      let brightness=max(luma(c),c.r*(.72+.25*warm));
      let mask=smoothstep(.66-.12*warm,.975,brightness);
      return c*c*mask*(.46+.76*warm);
    }
    @fragment fn main(v:Vertex)->Pair {
      let q=.5/vec2f(textureDimensions(src));
      let a=readAt(v.uv+q);
      let b=readAt(v.uv-q);
      let c=readAt(v.uv+vec2f(q.x,-q.y));
      let d=readAt(v.uv+vec2f(-q.x,q.y));
      return Pair(vec4f((a+b+c+d)*.25,1.),
                  vec4f((emission(a)+emission(b)+emission(c)+emission(d))*.25,1.));
    }
  `;
  const reduce=base+/* wgsl */`
    @fragment fn main(v:Vertex)->@location(0) vec4f {
      let p=v.uv;let q=1./vec2f(textureDimensions(src));
      let d=q*vec2f(1.,-1.);
      let radials=readAt(p+q)+readAt(p-q)+readAt(p+d)+readAt(p-d);
      return vec4f(readAt(p)*.4+radials*.15,1.);
    }
  `;
  const expand=base+/* wgsl */`
    @group(0) @binding(2) var finer: texture_2d<f32>;
    @fragment fn main(v:Vertex)->@location(0) vec4f {
      let p=v.uv;let q=.67/vec2f(textureDimensions(src));
      let x=vec2f(q.x,0.);let y=vec2f(0.,q.y);
      let diagonals=readAt(p+x+y)+readAt(p-x-y)+readAt(p+x-y)+readAt(p-x+y);
      let axis=readAt(p+x*2.)+readAt(p-x*2.)+readAt(p+y*2.)+readAt(p-y*2.);
      let diffuse=(diagonals*2.+axis)/12.;
      let fine=textureSampleLevel(finer,linearClamp,p,0.).rgb;
      return vec4f(mix(fine,diffuse,.71),1.);
    }
  `;
  const finish=base+/* wgsl */`
    @group(0) @binding(2) var soft: texture_2d<f32>;
    @group(0) @binding(3) var halo: texture_2d<f32>;
    @group(0) @binding(4) var<uniform> frame: vec4f;
    fn diffuse(p:vec2f)->vec3f{
      return textureSampleLevel(soft,linearClamp,p,0.).rgb;
    }
    // Estimate the tangent to each high-contrast edge and filter along it.
    fn antialias(p:vec2f,q:vec2f)->vec3f{
      let mid=readAt(p);
      let ce=readAt(p+vec2f(q.x,0.));let cw=readAt(p-vec2f(q.x,0.));let cn=readAt(p-vec2f(0.,q.y));let cs=readAt(p+vec2f(0.,q.y));
      let e=luma(ce);let w=luma(cw);let n=luma(cn);let s=luma(cs);
      let low=min(min(e,w),min(n,s)); let high=max(max(e,w),max(n,s));
      let contrast=high-low;
      // Fine texture is sharpened, never beyond its neighbours; edges are smoothed below.
      let crisp=clamp(mid+(mid-(ce+cw+cn+cs)*.25)*.85,min(mid,min(min(ce,cw),min(cn,cs)))-.012,max(mid,max(max(ce,cw),max(cn,cs)))+.012);
      if(contrast<.045){return crisp;}
      let tangent=vec2f(n-s,e-w);
      let dir=tangent*inverseSqrt(dot(tangent,tangent)+.002)*q*.746;
      let avg=.5*(readAt(p-dir)+readAt(p+dir));
      let mx=luma(mid);
      // Retain thin highlights such as wires, flakes and points of light.
      let keep=smoothstep(.015,.12,max(mx-high,low-mx));
      return mix(crisp,avg,.54*smoothstep(.045,.215,contrast)*(1.-keep));
    }
    fn defocus(p:vec2f,r:vec2f)->vec3f{
      let x=vec2f(r.x,0.);let y=vec2f(0.,r.y);
      let a=x*.5+y*.866;let b=x*.5-y*.866;
      let ring=diffuse(p+x)+diffuse(p-x)+diffuse(p+a)+diffuse(p-a)+diffuse(p+b)+diffuse(p-b);
      return (ring+2.*diffuse(p))*.125;
    }
    fn grain(pixel:vec2f)->f32{
      let coord=pixel+floor(frame.x*24.)*vec2f(13.13,27.23);
      return fract(52.982*fract(dot(coord,vec2f(.06711056,.00583715))))-.5;
    }
    @fragment fn main(v:Vertex)->@location(0) vec4f{
      let p=v.uv;
      let texel=1./frame.zw;
      var c=antialias(p,texel);
      // A broad focus band keeps the player and immediate street crisp.
      let edge=smoothstep(.3,.56,abs(p.y-.515));
      let blur=edge;
      if(blur>.01){
        let radius=texel*clamp(frame.w/760.,.82,2.1)*(.45+1.2*blur);
        c=mix(c,defocus(p,radius),blur*.75);
      }
      let bloom=textureSampleLevel(halo,linearClamp,p,0.).rgb;
      let energy=c*c;
      // Preserve colour in lamp cores while adding light to nearby snow.
      // frame.y = daylight: sunlit snow passes the highlight mask, so bloom fades by day.
      c=sqrt(energy+.52*(1.-.8*frame.y)*bloom*max(vec3f(0.),1.-energy));
      let value=luma(c);
      let shadows=1.-smoothstep(.06,.64,value);
      c=mix(vec3f(value),c,1.03);
      // Film-like contrast: deeper shade, clear whites.
      let q=clamp(c,vec3f(0.),vec3f(1.));c=mix(q,q*q*(3.-2.*q),.34*smoothstep(.03,.3,value));
      c=c*(vec3f(1.015,1.011,1.022)-shadows*vec3f(.046,.014,0.))
           +vec3f(.003,.007,.015)*shadows;
      let delta=(p-.5)*vec2f(1.05,1.);
      c*=1.-.145*smoothstep(.055,.54,dot(delta,delta));
      c+=grain(v.pos.xy)*.012;
      return vec4f(clamp(c,vec3f(0.),vec3f(1.)),1.);
    }
  `;

  class CinemaGPU {
    static async create(canvas){
      if(!navigator.gpu)return null;
      let device;
      try{
        const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'});
        if(!adapter)return null;
        device=await adapter.requestDevice();
        const instance=new CinemaGPU(device,canvas);
        // Headless software adapters can run WGSL without supporting a display surface.
        instance.readback=Boolean(adapter.info?.isFallbackAdapter||adapter.info?.architecture==='swiftshader');
        const format=instance.readback?'rgba8unorm':navigator.gpu.getPreferredCanvasFormat();
        await instance.compile(format);
        if(typeof SnowGPU!=='undefined'){
          instance.weather=new SnowGPU();
          await instance.weather.init(device);
        }
        if(instance.lost)return null;
        if(instance.readback){
          instance.output=canvas.getContext('2d',{alpha:false});
          instance.staging=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
          return instance;
        }
        const context=canvas.getContext('webgpu');
        if(!context){device.destroy();return null;}
        context.configure({device,format,alphaMode:'opaque',colorSpace:'srgb'});
        instance.context=context;
        return instance;
      }catch(error){
        if(device)device.destroy();
        console.warn('WebGPU initialization failed',error);
        return null;
      }
    }
    constructor(device,canvas){
      this.canvas=canvas;this.device=device;this.lost=false;
      this.textures=[];this.width=0;this.height=0;
      device.lost.then(()=>{this.lost=true;});
      device.addEventListener('uncapturederror',event=>{
        console.warn('WebGPU rendering failed',event.error.message);
        this.lost=true;
      });
      this.uniforms=device.createBuffer({size:16,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
      this.data=new Float32Array(4);
      this.sampler=device.createSampler({magFilter:'linear',minFilter:'linear'});
    }
    async compile(format){
      const pipeline=(label,code,targets)=>{
        const module=this.device.createShaderModule({label,code});
        return this.device.createRenderPipelineAsync({
          label,layout:'auto',vertex:{module,entryPoint:'fullscreen'},
          fragment:{module,entryPoint:'main',targets:targets.map(format=>({format}))}
        });
      };
      [this.extract,this.reduce,this.expand,this.finish]=await Promise.all([
        pipeline('Highlight isolation',extract,['rgba8unorm','rgba16float']),
        pipeline('Light reduction',reduce,['rgba16float']),
        pipeline('Light diffusion',expand,['rgba16float']),
        pipeline('Lens and film response',finish,[format])
      ]);
    }
    resize(w,h){
      const device=this.device;
      for(const t of this.textures)t.destroy();
      this.textures=[];this.steps=[];
      this.canvas.width=this.width=w;this.canvas.height=this.height=h;
      const make=(scale,format='rgba16float',copy=false)=>{
        const t=device.createTexture({
          size:[Math.ceil(w/scale),Math.ceil(h/scale)],format,
          usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT|
                (copy?GPUTextureUsage.COPY_DST:0)
        });
        this.textures.push(t);return t;
      };
      const stage=(pipeline,inputs,outputs)=>{
        const entries=[{binding:0,resource:this.sampler}];
        for(const t of inputs)entries.push({binding:entries.length,resource:t.createView()});
        if(pipeline===this.finish)entries.push({binding:4,resource:{buffer:this.uniforms}});
        const bind=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries});
        this.steps.push({pipeline,bind,outputs:outputs.map(t=>t.createView())});
      };
      this.input=make(1,'rgba8unorm',true);
      if(this.readback){
        this.staging.canvas.width=w;this.staging.canvas.height=h;
        this.finalTexture=device.createTexture({size:[w,h],format:'rgba8unorm',usage:GPUTextureUsage.COPY_SRC|GPUTextureUsage.RENDER_ATTACHMENT});
        this.textures.push(this.finalTexture);
        this.stride=Math.ceil(w/64)*256;
        if(this.result)this.result.destroy();
        this.result=device.createBuffer({size:this.stride*h,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
      }
      const soft=make(2,'rgba8unorm'),pyramid=[2,4,8,16,32].map(k=>make(k));
      stage(this.extract,[this.input],[soft,pyramid[0]]);
      for(let i=1;i<pyramid.length;i++)stage(this.reduce,[pyramid[i-1]],[pyramid[i]]);
      let halo=pyramid[pyramid.length-1];
      for(let i=pyramid.length-2;i>=0;i--){
        const level=make(2<<i);
        stage(this.expand,[halo,pyramid[i]],[level]);halo=level;
      }
      stage(this.finish,[this.input,soft,halo],[]);
    }
    present(sourceCanvas,clock=0,camera,world){
      if(this.lost)return false;
      if(this.pending)return true;
      const w=sourceCanvas.width,h=sourceCanvas.height;
      if(!w||!h)return false;
      try{
        if(this.width!==w||this.height!==h)this.resize(w,h);
        const device=this.device,queue=device.queue;
        this.data[0]=clock%2048;this.data[1]=window.Daycycle?Daycycle.daylight:0;this.data[2]=w;this.data[3]=h;
        queue.writeBuffer(this.uniforms,0,this.data);
        if(this.readback){
          const c=this.staging;
          c.drawImage(sourceCanvas,0,0);
          queue.writeTexture({texture:this.input},c.getImageData(0,0,w,h).data,{bytesPerRow:4*w},[w,h]);
        }else queue.copyExternalImageToTexture(
          {source:sourceCanvas,flipY:false},{texture:this.input,colorSpace:'srgb'},[w,h]);
        const commands=device.createCommandEncoder();
        if(this.weather&&world)this.weather.encode(this,commands,clock,camera,world);
        const target=(this.readback?this.finalTexture:this.context.getCurrentTexture()).createView();
        for(const {pipeline,bind,outputs} of this.steps){
          const views=outputs.length?outputs:[target];
          const pass=commands.beginRenderPass({
            colorAttachments:views.map(view=>({view,loadOp:'clear',storeOp:'store',clearValue:[0,0,0,1]}))
          });
          pass.setPipeline(pipeline);pass.setBindGroup(0,bind);pass.draw(3);pass.end();
        }
        if(this.readback)commands.copyTextureToBuffer({texture:this.finalTexture},{buffer:this.result,bytesPerRow:this.stride},[w,h]);
        queue.submit([commands.finish()]);
        if(this.readback){
          this.pending=true;
          this.result.mapAsync(GPUMapMode.READ).then(()=>{
            const data=new Uint8ClampedArray(this.result.getMappedRange());
            const pixels=new ImageData(this.stride/4,h);
            pixels.data.set(data);this.result.unmap();
            this.output.putImageData(pixels,0,0);this.ready=true;
          }).catch(()=>this.lost=true).finally(()=>this.pending=false);
        }else this.ready=true;
        return true;
      }catch(error){
        console.warn('WebGPU frame unavailable',error);
        this.lost=true;return false;
      }
    }
  }
  window.CinemaGPU=CinemaGPU;
})();
