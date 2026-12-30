/* Localized scattering in the snow mist. Trace through the cone only, clipping
   at its lateral surface, its end cap or the ground, whichever comes first. */
(() => {
  'use strict';
  const T=THREE;
  const volumeVS=`
    varying vec3 localPos;
    varying vec3 worldPos;
    void main() {
      localPos=position;
      worldPos=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`;
  const volumeFS=`
    varying vec3 localPos,worldPos;
    uniform vec3 eye,tint;
    uniform mat4 toLamp;
    uniform sampler2D occluders,air,solidDepth;
    uniform vec3 viewport;
    uniform float shadowed,street,clock;
    #include <packing>
    // The light's depth buffer also blocks in-scattering behind walls and cars.
    float litAt(vec4 proj){
      if(shadowed<.5||proj.w<.1)return 1.;
      vec3 uv=proj.xyz/proj.w;
      if(any(lessThan(uv,vec3(0.)))||any(greaterThan(uv,vec3(1.))))return 1.;
      float d=unpackRGBAToDepth(texture2D(occluders,uv.xy));
      return .035+.965*smoothstep(-.00036,.00008,d-uv.z+.00018);
    }
    float vapor(vec3 p){
      vec2 uv=vec2(dot(p.xz,vec2(.72,.52)),p.y+.4*p.z-.3*p.x);
      uv-=clock*vec2(.63,-.17);
      return texture2D(air,(uv*1.16+.5)/256.).r*.48+texture2D(air,uv*.43/256.).b*.52;
    }
    uniform float span,aperture,spread,intensity,squash,baseY;
    void main() {
      vec3 ray=normalize(localPos-eye);
      float r=aperture+spread*localPos.z;
      // |p.xy + t*ray.xy|^2 = (radius + t*spread*ray.z)^2
      float k=spread*ray.z;
      float A=dot(ray.xy,ray.xy)-k*k;
      float B=dot(localPos.xy,ray.xy)-r*k;
      float C=dot(localPos.xy,localPos.xy)-r*r;
      float g=B*B-A*C;
      float stop=ray.z>=0.?(span-localPos.z)/max(.0001,ray.z):-localPos.z/min(-.0001,ray.z);
      if(g>0.) {
        float root=sqrt(g);
        float side=B>=0.?(-C/max(.000001,root+B)):(A>.000001?(root-B)/A:stop);
        if(side>0.) stop=min(stop,side);
      }
      vec3 eyeDir=normalize(vec3(-1.));
      float meters=length(vec3(ray.x,ray.y*squash,ray.z));
      if(viewport.z>0.){
        float depth=texture2D(solidDepth,gl_FragCoord.xy/viewport.xy).r;
        stop=min(stop,(depth-gl_FragCoord.z)*viewport.z/meters);
      }else stop=min(stop,(worldPos.y-baseY)/(-eyeDir.y*meters));
      if(stop<.001) discard;
      // Eight samples with a per-pixel start offset (interleaved gradient
      // noise) cover the same depth as the former ten evenly spaced ones.
      const int STEPS=8;
      float jitter=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      float stepDistance=stop*meters/float(STEPS);
      vec3 stepP=ray*stop/float(STEPS);
      vec3 p=localPos+stepP*jitter;
      vec3 delta=eyeDir*stepDistance;
      vec3 w=worldPos+delta*jitter;
      vec4 cam=toLamp*vec4(w,1.),dCam=toLamp*vec4(delta,0.);
      float sum=0.;
      float a=1.;
      for(int i=0;i<STEPS;i++){
        float rad=aperture+spread*max(p.z,0.);
        float radial=dot(p.xy,p.xy)/(rad*rad);
        float profile=exp2(-mix(3.55,3.8,street)*radial)*(1.-smoothstep(.48,.98,radial));
        float along=clamp(p.z/span,0.,1.);
        float fade=(1.-smoothstep(.54,.99,along))/(.19+along*(2.44+along*6.05));
        float airDensity=.55+.89*vapor(w);
        float atten=exp(-stepDistance*airDensity*.087);
        sum+=profile*fade*litAt(cam)*a*(1.-atten);
        a*=atten;
        p+=stepP;cam+=dCam;w+=delta;
      }
      // A forward-peaked phase function for light scattered by ice crystals.
      float anisotropy=.28;
      float phase=(1.-anisotropy*anisotropy)*inversesqrt(pow(max(.1,1.+anisotropy*anisotropy+2.*anisotropy*ray.z),3.));
      float density=sum*(.68+.37*phase)*intensity/.087;
      float amount=1.-exp(-density);
      if(!(amount>0.))discard; // a grazing ray along the cone's edge can yield NaN: black specks
      gl_FragColor=vec4(tint,amount);
      #include <colorspace_fragment>
    }`;

  // A camera-facing diffraction halo. Depth testing hides the bright cores
  // behind the bonnet, cab or street fixtures when seen from the wrong side.
  const glowVS=`
    varying vec2 offset;
    uniform float diameter;
    void main(){
      offset=uv*2.-1.;
      vec4 view=modelViewMatrix*vec4(0.,0.,0.,1.);
      view.xy+=position.xy*diameter;
      gl_Position=projectionMatrix*view;
    }`;
  const glowFS=`
    varying vec2 offset;
    uniform vec3 tint;
    uniform float intensity;
    void main(){
      float r=length(offset);
      float edge=1.-smoothstep(.60,1.,r);
      float glow=.34*exp(-5.3*r)+.7*exp(-17.*r)+1.4*exp(-190.*r*r);
      float flare=.13*exp(-abs(offset.y)*72.-abs(offset.x)*3.8);
      gl_FragColor=vec4(tint+vec3(1.1)*exp(-175.*r*r),edge*(glow+flare)*intensity);
      #include <colorspace_fragment>
    }`;

  function shader(vertexShader,fragmentShader,data) {
    const uniforms={};
    for(const key in data) uniforms[key]={value:data[key]};
    return new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,
      transparent:true,blending:T.AdditiveBlending,depthWrite:false,depthTest:true,toneMapped:false});
  }
  const styles={
    hand:{span:13.6,aperture:.059,spread:.307,squash:.84,tint:0xfff0d7,
      diameter:.94,power:.29,flare:.52,fall:0},
    head:{span:15.2,aperture:.203,spread:.226,squash:.58,tint:0xebf4ff,
      diameter:2.33,power:.48,flare:1.04,fall: .047},
    tail:{span:2.7,aperture:.115,spread:.47,squash:.81,tint:0xff220c,
      diameter:2.12,power:.42,flare:1.04,fall:.2},
    lamp:{span:7.15,aperture:.355,spread:.85,squash:1,tint:0xffca87,
      diameter:4.05,power:.39,flare:.77,fall:0}
  };
  const quad=new T.PlaneGeometry(1,1);
  for(const style of Object.values(styles)){
    const {span,spread,aperture}=style;
    style.geometry=new T.CylinderGeometry(aperture+span*spread,aperture,span,24,1)
      .rotateX(Math.PI*.5).translate(0,0,span*.5);
  }
  function emitter(parent,kind,x,y,z,side=0) {
    const style=styles[kind],{span,spread,aperture,squash,diameter,fall}=style;
    const tint=new T.Color(style.tint);
    const volume=new T.Mesh(style.geometry,shader(volumeVS,volumeFS,{
      tint,eye:new T.Vector3(),span,spread,aperture,squash,baseY:0,clock:0,intensity:0,
      occluders:null,air:null,solidDepth:null,viewport:new T.Vector3(),toLamp:new T.Matrix4(),shadowed:0,street:kind==='lamp'?1:0
    }));
    volume.position.set(x,y,z);
    volume.scale.y=squash;
    volume.rotation.order='YXZ';
    volume.rotation.y=kind==='head'?side*.047:kind==='tail'?Math.PI-side*.08:0;
    volume.rotation.x=kind==='lamp'?Math.PI/2:fall;
    volume.renderOrder=2;
    volume.onBeforeRender=()=>{
      const u=volume.material.uniforms,l=volume.lamp;
      u.shadowed.value=l&&l.shadow.map&&l.intensity>0?1:0;
      if(u.shadowed.value){
        u.toLamp.value.copy(l.shadow.matrix);
        u.occluders.value=l.shadow.map.texture;
      }
    };
    const halo=new T.Mesh(quad,shader(glowVS,glowFS,{tint,diameter,intensity:0}));
    halo.position.copy(volume.position);
    halo.frustumCulled=false;
    halo.renderOrder=3;
    parent.add(volume,halo);
    return {kind,style,volume,halo,side};
  }

  window.Beams=class Beams {
    constructor(scene,truck,county) {
      this.truck=truck;
      this.rig=new T.Group();scene.add(this.rig);
      this.effects=[emitter(this.rig,'hand',0,0,0)];
      for(const side of [-1,1]){
        this.effects.push(emitter(truck,'head',.757*side,.99,2.677,side));
        this.effects.push(emitter(truck,'tail',.886*side,.982,-2.613,side));
      }
      for(const lamp of county.lamps){
        if(lamp.y<1) continue;
        const fx=emitter(scene,'lamp',lamp.x,ground(lamp.x,lamp.z)+6.55,lamp.z);fx.source=lamp;this.effects.push(fx);
      }
      this.tail=truck.children.find(m=>m.isMesh&&m.material.isMeshBasicMaterial
        &&m.material.color.r!==1);
    }
    useDepth(texture,size) {
      for(const {volume} of this.effects){
        volume.layers.set(1);
        const u=volume.material.uniforms;
        u.solidDepth.value=texture;
        u.viewport.value=size;
      }
    }
    update(x,z,clock,lights,noise) {
      this.rig.position.copy(lights.hand.position);
      this.rig.lookAt(lights.hand.target.position);
      this.rig.updateMatrixWorld(true);
      const pos=this.truck.position;
      const brake=this.tail && this.tail.material.color.r>.82;
      for(const {kind,style,volume,halo,side,source} of this.effects) {
        const hand=kind==='hand',lamp=kind==='lamp',base=lamp?volume.position:hand?this.rig.position:pos;
        const distance=Math.hypot(base.x-x,base.z-z);
        const limit=lamp?42:60;
        const dead=source&&(source.broken||source.dim===0)||kind==='head'&&this.truck.userData.lights&&!this.truck.userData.lights[side<0?1:0];
        const visible=distance<limit&&!dead&&(!hand||lights.hand.intensity>0);
        halo.visible=volume.visible=visible;
        if(!visible) continue;
        const uniforms=volume.material.uniforms;
        uniforms.air.value=noise;
        if(hand)volume.lamp=lights.hand;
        if(lamp)volume.lamp=lights.poles.find(l=>Math.abs(l.position.x-base.x)<.001&&Math.abs(l.position.z-base.z)<.001);
        if(kind==='head')volume.lamp=lights.heads[side<0?0:1];
        const eye=volume.worldToLocal(volume.getWorldPosition(uniforms.eye.value).addScalar(500.));
        uniforms.baseY.value=base.y-(lamp?6.55:hand?1.22:0);
        uniforms.clock.value=clock;
        const fade=1-T.MathUtils.smoothstep(distance,limit*.44,limit);
        // Daylight: street lamps follow their photocell, and every scattering
        // cone fades as the sky outshines it (exposure ~.17 at noon).
        const D=window.Daycycle,adapt=D?D.exposure:1;
        const lit=lamp&&D?D.lampOn(source.x,source.z):1;
        const air=adapt*adapt*(.665+.5*(D?D.snowfall:.67)+.8*Climate.now.fog+.35*Climate.now.low);
        const power=(source?source.dim??1:1)*fade*(hand&&lights.county.openHouse?.36:1)*(kind==='tail'&&brake?1.54:1)*lit*(lamp&&source?.veiled?.1:1);
        if(power*air<.003){halo.visible=volume.visible=false;continue;}
        uniforms.intensity.value=power*style.power*air;
        const cosAngle=eye.z/Math.max(.01,Math.hypot(eye.x,eye.y*style.squash,eye.z));
        const glare=lamp?1:T.MathUtils.smoothstep(cosAngle,-.4,.73);
        halo.material.uniforms.intensity.value=power*style.flare*glare*Math.max(adapt,.25);
        if(glare<.002) halo.visible=false;
      }
    }
  };
})();
