/* Travelling swell, capillary waves, shore break and a shared evening sky. */
(() => {
 'use strict';
 const T=THREE;
 const weather=new WeakMap();
 // Build a repeatable small-wave spectrum. Mipmapping the slopes before
 // lighting prevents high-frequency specular noise across the horizon.
 function ripples(){
   const n=128,arr=new Uint8Array(n*n*4),u=new Float32Array(n*n),v=new Float32Array(n*n);
   let seed=412;
   function rand(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;}
   for(let j=0;j<68;j++){
     const angle=(rand()-.5)*2.65,k=2+Math.pow(rand(),1.45)*31;
     const x=Math.round(Math.cos(angle)*k),y=Math.round(Math.sin(angle)*k),phase=rand()*6.28;
     const f=(.4+rand()*.85)/k**.38;
     const wave=Float32Array.from({length:n},(_,i)=>Math.sin(i*2*Math.PI/n+phase));
     for(let i=0;i<n*n;i++){
       const t=wave[(i*x+(i>>7)*y)&127]*f;
       u[i]+=t*Math.cos(angle);v[i]+=t*Math.sin(angle);
     }
   }
   const cells=Array.from({length:16*16},()=>[rand(),rand()]);
   for(let j=0;j<n;j++)for(let i=0;i<n;i++){
     const a=i/8,b=j/8,x=i>>3,y=j>>3;
     let d=10,d2=10;
     for(let m=x-1;m<=x+1;m++)for(let r=y-1;r<=y+1;r++){
       const p=cells[(m&15)+(r&15)*16],q=(a-m-p[0])**2+(b-r-p[1])**2;
       if(q<d){d2=d;d=q;}else d2=Math.min(d2,q);
     }
     let l=i+j*n;
     arr[l*4]=Math.max(0,Math.min(255,128+u[l]*22));
     arr[l*4+1]=Math.max(0,Math.min(255,128+v[l]*22));
     arr[l*4+2]=Math.min(255,Math.sqrt(d)*300);
     arr[l*4+3]=Math.min(255,(Math.sqrt(d2)-Math.sqrt(d))*424);
   }
   const tex=new T.DataTexture(arr,n,n);
   tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.generateMipmaps=true;
   tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.needsUpdate=true;
   return tex;
 }
 const atmosphere=`
 const vec3 moon=normalize(vec3(-.69,.44,-.58));
 const vec3 horizon=vec3(.0331,.0578,.1144);
 const vec3 warmth=vec3(1.,.616,.336);
 vec3 domeColor(vec3 r){
   float h=max(r.y,0.);
   float d=distance(r,moon);
   vec3 tint=mix(horizon,vec3(.00215,.0048,.0144),smoothstep(.0,.92,pow(h,.61)));
   return tint+vec3(.026,.04,.064)*exp(-d*2.7)+warmth*(.128*exp(-d*6.)+.24*exp(-d*19.));
 }
 `;
 function sky(scene){
   const u=weather.get(scene)||{elapsed:{value:0},randMap:{value:ripples()}};
   const skyMat=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:u,
   vertexShader:`
    varying vec3 skyDir;
    void main(){skyDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
   `,
   fragmentShader:atmosphere+`
    varying vec3 skyDir;
    uniform sampler2D randMap;
    uniform float elapsed;
    float noise2(vec2 p) {
      vec2 f=fract(p);
      return texture2D(randMap,(floor(p)+f*f*(3.-2.*f)+.5)/256.).r;
    }
    float clouds(vec2 p) {
      const mat2 rotation=mat2(1.69,1.285,-1.285,1.69);
      float a=noise2(p)*.5;p=rotation*p+7.;
      a+=noise2(p)*.265;p=rotation*p+9.;
      a+=noise2(p)*.135;p=rotation*p+3.;
      a+=noise2(p)*.07;p=rotation*p;
      return a+noise2(p)*.045;
    }
    void main(){
      vec3 r=normalize(skyDir);
      vec3 c=domeColor(r);
      float d=distance(r,moon),h=max(0.,r.y);
      vec2 uv=r.xz/(h+.18)*3.25+vec2(elapsed*.016,elapsed*.0021);
      float coverage=clouds(uv);
      float lower=clouds(uv*1.63+vec2(4.,elapsed*.009));
      float shape=coverage*.72+.28*lower;
      float cloud=smoothstep(.326,.64,shape-.35*exp(-d*14.));
      float moonlight=exp(-d*4.5);
      vec3 cloudTint=mix(vec3(.035,.056,.091),vec3(.005,.011,.024),smoothstep(.4,.65,shape));
      cloudTint+=warmth*moonlight*(.32*(1.-smoothstep(.32,.45,shape))+.021);
      cloudTint+=vec3(.015,.021,.029)*lower;
      vec2 span=vec2(dot(r,vec3(.212,0.,.977)),r.y-0.23003427);
      float maria=noise2(span*156.)*.6+noise2(span*301.)*.4;
      c+=vec3(1.,.842,.62)*(1.-smoothstep(.0185,.0201,d))*(1.55+.93*maria);
      c+=warmth*.35*exp(-d*46.);
      vec2 starUV=r.xz/(1.+r.y)*480.;
      float star=texture2D(randMap,(floor(starUV)+.5)/256.).a;
      c+=vec3(.38,.47,.6)*smoothstep(.992,1.,star)*(1.-smoothstep(.02,.38,length(fract(starUV)-.5)))*smoothstep(.1,.32,h);
      c=mix(c,cloudTint,cloud);
      c=mix(horizon,c,smoothstep(.0,.09,h));
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }
   `});
   const dome=new T.Mesh(new T.SphereGeometry(245,40,20),skyMat);
   dome.renderOrder=-2;scene.add(dome);return dome;
 }
 // Nested spacing gives the surf close to the camera enough vertices to roll.
 function grid(){
   const m=103,vs=[],index=[];
   const coord=k=>Math.sign(k)*(Math.min(Math.abs(k),56)*.32+Math.max(0,Math.abs(k)-56)**1.62*.363);
   for(let z=-m;z<=m;z++)for(let x=-m;x<=m;x++){
     const i=vs.length/3,h=2*m+1;
     vs.push(coord(x),0,coord(z));
     if(x<m&&z<m)index.push(i,i+h,i+1,i+1,i+h,i+h+1);
   }
   const geo=new T.BufferGeometry();
   geo.setAttribute('position',new T.Float32BufferAttribute(vs,3));geo.setIndex(index);
   return geo;
 }
 // Shared by both stages. The coast and river curves mirror terrain.js so the
 // shader knows exact distances beyond the 18 m range of the elevation texture.
 const common=`
 #define TAU 6.2831853
 #define PI 3.14159265
 float coastX(float z){return 524.+sin(z*.021)*14.+sin(z*.044)*6.;}
 float coastSlope(float z){return .294*cos(z*.021)+.264*cos(z*.044);}
 float riverX(float z){return 202.+sin(z*.019)*25.+sin(z*.047)*8.;}
 float riverSlope(float z){return .475*cos(z*.019)+.376*cos(z*.047);}
 float riverW(float z){return 10.+3.*sin(.033*z)+8.*(1.-smoothstep(120.,180.,abs(z+195.)));}
 // Hash without sine (Dave Hoskins, MIT licence): stable on every GPU.
 float hash12(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
 vec2 hash22(vec2 p){vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
 // Gerstner wave after GPU Gems 1, chapter 1. 'steep' is this wave's share of
 // the crest budget: the sum of Q*k*A over all waves stays below 1, so the
 // crests sharpen without looping. 'fade' removes a wave without changing Q.
 void gerstner(vec2 p,float t,float ang,float len,float amp,float steep,float fade,inout vec3 disp,inout vec3 slope){
  vec2 d=vec2(-cos(ang),sin(ang));
  float k=TAU/len,th=k*dot(d,p)-sqrt(9.81*k)*t;
  float s=sin(th),c=cos(th),wa=k*amp*fade,q=steep/(k*amp*6.);
  disp+=fade*vec3(q*amp*d.x*c,amp*s,q*amp*d.y*c);
  slope+=vec3(d.x*wa*c,q*wa*s,d.y*wa*c);
 }
 // Onshore wind sea: directions spread around west, wavelengths 2.5-21 m.
 void seaWaves(vec2 p,float t,float fine,inout vec3 disp,inout vec3 slope){
  gerstner(p,t,.06,21.,.14,.5,1.,disp,slope);
  gerstner(p,t,-.41,13.3,.11,.6,1.,disp,slope);
  gerstner(p,t,.27,16.9,.09,.45,1.,disp,slope);
  gerstner(p,t,.55,8.6,.075,.62,1.,disp,slope);
  gerstner(p,t,-.86,5.7,.045,.66,fine,disp,slope);
  #ifndef LOW
  gerstner(p,t,1.02,3.7,.026,.7,fine,disp,slope);
  gerstner(p,t,-.18,2.45,.015,.72,fine,disp,slope);
  #endif
 }
 // Breakers: crests follow the coastline, shoal and steepen over the beach
 // (slope 1:8) and collapse into a bore at 2-6 m. off = metres offshore.
 float surf(float off,float along,float t,out float foam){
  float ph=off*.93+t*1.9+.8*sin(along*.041+t*.06)+.33*sin(along*.13-1.3);
  float s=fract(ph/TAU);
  float sets=.68+.32*sin(along*.027-t*.21)*sin(t*.13+along*.009);
  float shoal=1.+1.3*(1.-smoothstep(2.5,15.,off));
  float brk=1.-smoothstep(3.5,8.5,off+1.4*sin(along*.19+t*.05)+.8*sin(along*.071-1.));
  float amp=.15*sets*shoal*mix(1.,.42,brk)*smoothstep(-1.2,1.,off)*(1.-smoothstep(12.,30.,off));
  float front=smoothstep(.7,1.,s),back=exp(-4.*s);
  foam=brk*sets*(exp(-2.2*s)+smoothstep(.86,1.,s)*.8)*smoothstep(-1.,.6,off);
  return amp*(max(front,back)-.2);
 }
 `;
 // Water picks up the scene's key light, hemisphere, fog and spot lights each
 // frame, so the day cycle and every lamp or headlight reach it automatically.
 function make(scene,uniforms,shared){
   const V3=()=>new T.Vector3();
   const u={...uniforms,...T.UniformsLib.fog,wavesTex:{value:ripples()},
     keyDir:{value:new T.Vector3(-.62,.61,-.45).normalize()},keyCol:{value:new T.Vector3(.04,.064,.136)},
     hemiSky:{value:new T.Vector3(.02,.03,.062)},hemiGround:{value:new T.Vector3(.008,.011,.02)},
     horizonCol:{value:new T.Vector3(.0331,.0578,.1144)},
     glintDir:{value:new T.Vector3(-.69,.44,-.58).normalize()},glintCol:{value:new T.Vector3(1,.616,.336)},
     daylight:{value:0},overcast:{value:.6},
     spotPos:{value:Array.from({length:5},V3)},spotDir:{value:Array.from({length:5},()=>new T.Vector3(0,-1,0))},
     spotCol:{value:Array.from({length:5},V3)},spotCone:{value:Array.from({length:5},()=>new T.Vector4(1,1,1,2))}};
   weather.set(scene,u);
   const mat=new T.ShaderMaterial({side:T.DoubleSide,fog:true,uniforms:u,defines:{SPOTS:5,TRACE:4},
    vertexShader:shared+common+`
    varying vec3 vPos;
    varying vec2 vBase;
    #include <fog_pars_vertex>
    void main(){
      vec3 w=(modelMatrix*vec4(position,1.)).xyz;
      vec2 p=w.xz;
      float t=elapsed,ring=length(position.xz);
      // Short waves fade where the nested grid becomes too coarse for them.
      float fine=1.-smoothstep(15.,30.,ring);
      float sea=smoothstep(345.,466.,p.x),off=p.x-coastX(p.y);
      vec3 disp=vec3(0.),slope=vec3(0.);
      seaWaves(p,t,fine,disp,slope);
      float swell=smoothstep(1.5,16.,off),foam;
      float h=surf(off,p.y,t,foam);
      float acr=p.x-riverX(p.y);
      float riffle=.012*sin(dot(p,vec2(.9,1.7))-t*1.9)+.008*sin(p.y*1.3-t*2.6+acr*.7);
      w.xz+=disp.xz*swell*sea;
      w.y=.019+mix(riffle,disp.y*swell+h,sea)*(1.-smoothstep(150.,200.,ring));
      vBase=p;vPos=w;
      vec4 mvPosition=viewMatrix*vec4(w,1.);
      gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
    }`,
    fragmentShader:shared+common+atmosphere+`
    uniform sampler2D wavesTex;
    uniform vec3 keyDir,keyCol,hemiSky,hemiGround,horizonCol,glintDir,glintCol;
    uniform float daylight,overcast;
    uniform vec3 spotPos[5],spotDir[5],spotCol[5];
    uniform vec4 spotCone[5];
    varying vec3 vPos;
    varying vec2 vBase;
    #include <fog_pars_fragment>
    vec3 ambient(vec3 n){return mix(hemiGround,hemiSky,.5+.5*n.y);}
    vec3 direct(vec3 n){return keyCol*max(dot(n,keyDir),0.);}
    // Shadowless copies of the nearest scene spot lights: street lamps,
    // headlights and the hand lamp. Physical falloff as in three.js r160.
    void spots(vec3 P,vec3 n,vec3 V,float shine,inout vec3 diff,inout vec3 spec){
      for(int i=0;i<SPOTS;i++){
        vec3 l=spotPos[i]-P;float d=length(l);l/=d;
        vec4 c=spotCone[i];
        float r=clamp(1.-pow(d/c.z,4.),0.,1.);
        vec3 E=spotCol[i]*r*r/max(pow(d,c.w),.01)*smoothstep(c.x,c.y,dot(l,-spotDir[i]));
        float nl=max(dot(n,l),0.);
        vec3 h=normalize(l+V);
        float F=.02+.98*pow(1.-max(dot(V,h),0.),5.);
        diff+=E*nl;
        spec+=E*nl*F*(shine+8.)/(8.*PI)*pow(max(dot(n,h),0.),shine);
      }
    }
    vec3 skyRefl(vec3 r,float t){
      float h=max(r.y,0.);
      vec3 night=domeColor(r);
      night*=.61+.56*grain(r.xz/(h+.21)*2.86+vec2(.016*t,0.));
      vec3 day=mix(horizonCol,hemiSky*.42+horizonCol*.35,smoothstep(.05,.8,h));
      return mix(night,day,daylight);
    }
    // In the fixed orthographic view every reflected ray leaves at the same
    // angle, so a short march through the elevation map finds the snowy
    // banks that hide the sky. The bridge decks are tested analytically.
    vec2 occluders(vec3 P,vec3 r){
      vec2 dir=r.xz/max(r.y,.2);
      float land=0.;
      for(int i=1;i<=TRACE;i++){
        float h=.18*float(i*i)+.12;
        float g=levelAt(landData(P.xz+dir*h))-P.y;
        land=max(land,smoothstep(h-.25,h+.25,g));
      }
      vec2 q=P.xz+dir*(2.45-P.y);
      float deck=(1.-smoothstep(25.,26.,abs(q.x-riverX(q.y))))*(1.-smoothstep(4.5,5.1,min(abs(q.y),abs(abs(q.y)-280.))));
      return vec2(land,deck);
    }
    // Snowflakes landing on open water: a speck, then a fading ring.
    vec2 melt(vec2 p,float t,float amount,out float speck){
      vec2 c=p*2.3,ci=floor(c),o=fract(c)-.5-(hash22(ci+.7)-.5)*.4;
      float h=hash12(ci),on=step(h,amount),age=fract(t*.62+h*7.1);
      float r=length(o)+1e-4,x=r-age*.42;
      speck=on*(1.-smoothstep(.0,.05,r))*(1.-smoothstep(0.,.12,age));
      return o/r*on*(-x*44.)*exp(-x*x*700.)*(1.-age)*(1.-age);
    }
    void main(){
      vec2 p=vBase;vec3 P=vPos;float t=elapsed;
      vec3 V=normalize(vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]));
      vec4 e=landData(P.xz);
      float depth=P.y-levelAt(e);
      vec2 s;
      vec3 albedo;
      float foam=0.,ice=0.,crest=0.,film=0.,lace;
      vec3 iceAlb=vec3(.78,.82,.86);
      float iceGloss=0.,sparkle=1.;
      vec4 w1=texture2D(wavesTex,p*.071+vec2(t*.031,t*.017));
      vec4 w3=texture2D(wavesTex,p*.53+vec2(t*.083,t*.041)+.06*w1.gr);
      float churn=grain(p*2.3+w3.rg*1.4-vec2(t*.4,t*.1));
      if(p.x>400.){
        // Cape Haven: Gerstner sea, breakers and swash on the sand.
        float off=p.x-coastX(p.y);
        vec3 disp=vec3(0.),sl=vec3(0.);
        seaWaves(p,t,1.,disp,sl);
        float swell=smoothstep(1.5,16.,off),ww,ww2;
        float h0=surf(off,p.y,t,ww),h1=surf(off+.1,p.y,t,ww2);
        s=sl.xz*swell+(h1-h0)*10.*vec2(1.,-coastSlope(p.y));
        const mat2 m=mat2(.84,-.544,.544,.84);
        vec4 w2=texture2D(wavesTex,m*p*.19+vec2(t*.052,-t*.021)+.03*w1.rg);
        s+=((w1.rg-.5)*.3+((w2.rg-.5)*m)*.24+(w3.rg-.5)*.18)*mix(.5,1.,smoothstep(.5,6.,off));
        crest=sl.y*swell;
        // The shelf keeps deepening offshore beyond the 2 m of the terrain.
        float clear=exp(-max(depth,off*.12)*.62);
        albedo=mix(vec3(.07,.28,.3),vec3(.3,.42,.32),clear)+vec3(.3,.28,.2)*ww*.6;
        // Foam texture: fbm streaks drawn out along the coast, cut by a
        // threshold that falls as the amount of air in the water rises.
        vec2 sq=vec2(p.y*.55+off*.18,off*1.35)+w1.rg*.8;
        float fbm=grain(sq*1.1-vec2(0.,t*.35))*.5+grain(sq*2.9+vec2(t*.07,0.))*.3+grain(p*7.3+w3.rg)*.2;
        lace=1.-smoothstep(.02,.6,w2.a*w3.a*1.6+w1.a*.22);
        float crestFoam=smoothstep(.42,.66,crest+.18*(w3.b-.5))*swell;
        float edge=1.-smoothstep(.0,.05+.07*churn,depth);
        float amount=max(max(ww,crestFoam*.8),edge*.85);
        foam=smoothstep(1.02-amount,1.25-amount,fbm+.12*lace);
        film=1.-smoothstep(.0,.05,depth+(churn-.5)*.03);
      }else{
        // Elk River: two-phase flow map along the analytic channel (Vlachos 2010),
        // shore-fast ice and drifting floes.
        float acr=p.x-riverX(p.y),W=riverW(p.y),inner=W-abs(acr);
        vec2 fd=normalize(vec2(riverSlope(p.y),1.)),fn=vec2(fd.y,-fd.x);
        float speed=.3+.9*smoothstep(0.,W*.85,inner);
        vec2 fq=vec2(dot(p,fn),dot(p,fd));
        float cyc=t*.3+grain(p*.17)*.7,a0=fract(cyc),a1=fract(cyc+.5),w0=1.-abs(2.*a0-1.),L=speed/.3;
        vec4 f=mix(texture2D(wavesTex,vec2(fq.x*.36+.41,(fq.y-L*a1)*.15+.23)),
                   texture2D(wavesTex,vec2(fq.x*.36,(fq.y-L*a0)*.15)),w0);
        vec4 g=mix(texture2D(wavesTex,vec2(fq.x*.9+.17,(fq.y-L*a1)*.55+.1)),
                   texture2D(wavesTex,vec2(fq.x*.9+.6,(fq.y-L*a0)*.55+.6)),w0);
        vec2 sf=(f.rg-.5)*.3+(g.rg-.5)*.2;
        s=fn*sf.x+fd*sf.y;
        albedo=mix(vec3(.08,.15,.14),vec3(.24,.24,.17),exp(-max(depth,0.)*1.3));
        lace=1.-smoothstep(.02,.6,f.a*g.a*1.6);
        // Long stretches freeze over almost completely, others stay open.
        float frozen=smoothstep(.42,.72,grain(vec2(p.y*.0093,.37)));
        float border=1.+2.6*grain(vec2(p.y*.061,5.3))+frozen*W*.74;
        float shelf=border+(grain(p*.83)-.5)*1.6+(grain(p*2.9)-.5)*.55-inner;
        float shoreIce=smoothstep(-.04,.04,shelf);
        float nilas=smoothstep(-.8,-.05,shelf)*(1.-shoreIce);
        // Floes: Voronoi cells drifting downstream, gaps from F2-F1.
        vec2 vq=vec2(acr/2.6,(p.y-t*.42)/3.4);
        vq+=(vec2(grain(vq*.9),grain(vq.yx*.9+5.))-.5)*.7;   // warp the cells into irregular plates
        vec2 ci=floor(vq),cf=fract(vq),id=ci;
        float F1=9.,F2=9.;
        for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
          vec2 c=vec2(float(i),float(j)),o=c+.04+.92*hash22(ci+c)-cf;
          float d=dot(o,o);
          if(d<F1){F2=F1;F1=d;id=ci+c;}else if(d<F2)F2=d;
        }
        float edge=sqrt(F2)-sqrt(F1);
        float on=step(hash12(id+3.1),.2+.45*frozen)*smoothstep(.5,1.8,inner-border);
        float gap=.04+.16*hash12(id+9.7)*hash12(id+1.3);
        float floe=on*smoothstep(gap,gap+.05,edge);
        ice=max(shoreIce,floe);
        iceAlb*=.86+.2*grain(p*1.7)+.12*on*(1.-smoothstep(.1,.22,edge));
        // Dark, glassy new ice where the open lead meets the shelf.
        iceAlb=mix(iceAlb,vec3(.09,.11,.12),nilas*(1.-floe));
        ice=max(ice,nilas*.92);
        iceGloss=nilas*(1.-floe);
        foam=.25*on*(1.-smoothstep(.0,.05,edge))*lace+.3*(1.-smoothstep(.0,.5,-shelf))*lace*(1.-frozen);
        film=0.;
        sparkle=.55;
      }
      #ifndef LOW
      float speck;
      s+=melt(p,t,.18+.3*overcast,speck)*.32*(1.-ice);
      #endif
      vec3 n=normalize(vec3(-s.x,1.-crest*.5,-s.y));
      vec3 R=reflect(-V,n);
      R.y=max(R.y,.02);
      float F=.02+.98*pow(1.-max(dot(n,V),0.),5.);
      vec2 occ=occluders(P,R);
      vec3 up=vec3(0.,1.,0.);
      vec3 env=skyRefl(R,t);
      env=mix(env,vec3(.8)*(ambient(up)+direct(normalize(vec3(.4,1.,.4))))/PI,occ.x);
      env=mix(env,ambient(-up)*.03,occ.y);
      vec3 sd=vec3(0.),ss=vec3(0.);
      spots(P,n,V,700.,sd,ss);
      // Light scattered back out of the water column.
      vec3 lit=ambient(up)+direct(up)+sd;
      // Scattering albedo is lifted at night so the sea stays readable.
      vec3 col=albedo*lit*mix(1.3,.55,daylight)/PI;
      // Subsurface glow in backlit crests (after the Atlas water talk, GDC 2019).
      vec2 toLight=normalize(keyDir.xz+1e-4);
      float back=max(0.,dot(toLight,-normalize(V.xz)));
      float sss=max(0.,crest)*back*back*pow(max(0.,.5-.5*dot(keyDir,n)),2.)*4.+.15*max(0.,crest)*pow(max(dot(V,n),0.),2.);
      col+=vec3(.05,.4,.33)*keyCol*sss;
      col=mix(col,env,F);
      // Moon or sun glitter, broken up by gaps in the cloud deck.
      vec3 gh=normalize(glintDir+V);
      float nh=max(dot(n,gh),0.),Fg=.02+.98*pow(1.-max(dot(V,gh),0.),5.);
      float gap=smoothstep(.34,.7,grain(p*.013+vec2(t*.011,t*.005))+.2-overcast*.3);
      col+=glintCol*Fg*(pow(nh,1600.)*160.*sparkle+pow(nh,260.)*1.1)*(.2+.8*gap)*(1.-occ.x)+ss;
      vec3 white=vec3(.82,.88,.92)*lit/PI*3.;
      col=mix(col,white*(.75+.35*lace),foam*(1.-ice));
      #ifndef LOW
      col=mix(col,white,speck*(1.-ice)*.7);
      #endif
      // Thin swash over the sand: wet sand with a glaze of sky.
      vec3 sand=vec3(.16,.12,.08)*lit/PI+env*.18+ss*.3;
      col=mix(col,sand,film*(1.-foam));
      if(ice>.001){
        vec3 iN=normalize(vec3((grain(p*3.1)-.5)*.1,1.,(grain(p*2.7+3.)-.5)*.1));
        vec3 di=vec3(0.),si=vec3(0.);
        spots(P,iN,V,mix(18.,240.,iceGloss),di,si);
        vec3 iceCol=iceAlb*(ambient(iN)+direct(iN)+di)/PI+si*mix(.6,3.,iceGloss);
        iceCol+=iceGloss*.1*env;
        col=mix(col,iceCol,ice);
      }
      gl_FragColor=vec4(col,1.-.5*F*(1.-max(ice,foam)));
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`});
   const water=new T.Mesh(grid(),mat);
   water.frustumCulled=false;scene.add(water);
   const tmp=new T.Vector3(),moonDir=new T.Vector3(-.69,.44,-.58).normalize(),warmth=new T.Vector3(1,.616,.336),cool=new T.Vector3(.78,.86,1);
   let lights=[],key=null,hemi=null,rescan=0,configured=false;
   water.onBeforeRender=(renderer,scn)=>{
     if(!configured){
       configured=true;
       // `v` is play.js's Vista; its low flag covers phones and software GL.
       if(typeof v!=='undefined'&&v&&v.low){mat.defines.LOW='';mat.defines.SPOTS=3;mat.defines.TRACE=2;mat.needsUpdate=true;}
     }
     if(--rescan<0){
       rescan=90;lights=[];key=null;hemi=null;
       for(const o of scn.children){
         if(o.isSpotLight)lights.push(o);
         else if(o.isDirectionalLight&&(!key||o.castShadow))key=o;
         else if(o.isHemisphereLight)hemi=o;
       }
     }
     if(key){
       u.keyDir.value.copy(key.position).sub(key.target.position).normalize();
       u.keyCol.value.set(key.color.r,key.color.g,key.color.b).multiplyScalar(key.intensity);
     }
     if(hemi){
       u.hemiSky.value.set(hemi.color.r,hemi.color.g,hemi.color.b).multiplyScalar(hemi.intensity);
       u.hemiGround.value.set(hemi.groundColor.r,hemi.groundColor.g,hemi.groundColor.b).multiplyScalar(hemi.intensity);
     }
     if(scn.fog)u.horizonCol.value.set(scn.fog.color.r,scn.fog.color.g,scn.fog.color.b);
     // Day cycle (scene.js), read defensively: sun glitter by day, moon by night.
     const D=typeof Daycycle!=='undefined'?Daycycle:null;
     const day=D&&isFinite(D.daylight)?D.daylight:0;
     u.daylight.value=day;
     u.overcast.value=D&&isFinite(D.snowfall)?D.snowfall:.6;
     if(D&&D.sun&&D.sun.y>.02&&day>.3){
       u.glintDir.value.set(D.sun.x,D.sun.y,D.sun.z).normalize();
       const c=D.sunColor||[1,1,1],i=(D.sunIntensity??2)*.9;
       u.glintCol.value.set(c[0]*i,c[1]*i,c[2]*i);
     }else{
       const m=D&&D.moon&&D.moon.y>0?tmp.set(D.moon.x,D.moon.y,D.moon.z).normalize():moonDir;
       u.glintDir.value.copy(m);
       const up=D?Math.min(1,Math.max(0,(D.moon?.y??.4)/.12))*(1-day):1;
       u.glintCol.value.copy(warmth).lerp(cool,.45).multiplyScalar(.6*up);
     }
     // Nearest lit spots first, weighted by output.
     const c=water.position,n=mat.defines.SPOTS;
     const live=lights.filter(l=>l.visible&&l.intensity>0)
       .sort((a,b)=>b.intensity/(9+a.position.distanceToSquared(c))-a.intensity/(9+b.position.distanceToSquared(c)));
     for(let i=0;i<5;i++){
       const l=live[i];
       if(!l||i>=n){u.spotCol.value[i].set(0,0,0);continue;}
       u.spotPos.value[i].copy(l.position);
       u.spotDir.value[i].copy(l.target.position).sub(l.position).normalize();
       u.spotCol.value[i].set(l.color.r,l.color.g,l.color.b).multiplyScalar(l.intensity);
       u.spotCone.value[i].set(Math.cos(l.angle),Math.cos(l.angle*(1-l.penumbra)),l.distance>0?l.distance:1e4,l.decay);
     }
   };
   return water;
 }
 window.Ocean={make,sky};
})();
