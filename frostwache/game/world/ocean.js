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
 function make(scene,uniforms,shared){
   const u={...uniforms,wavesTex:{value:ripples()}};
   weather.set(scene,u);
   const mat=new T.ShaderMaterial({side:T.DoubleSide,uniforms:u,vertexShader:shared+`
    varying vec3 surface;
    varying vec3 gradCrest;
    void swell(inout vec3 roll,vec2 p,vec2 k,float t,float amp){
      float phase=dot(k,p)+t;
      float a=sin(phase),b=cos(phase);
      roll.y+=amp*(a+.19*(a*a-.5));
      roll.xz+=amp*k*b*(1.+.38*a);
    }
    void main(){
      vec3 w=(modelMatrix*vec4(position,1.)).xyz;
      vec2 p=w.xz;
      float sea=smoothstep(345.,466.,p.x);
      float deep=(.25-landData(p).b)*72.;
      float t=elapsed;
      float rangeToEye=length(cameraPosition.xz-p);
      float detail=1.-smoothstep(27.,92.,rangeToEye);
      vec3 sw=vec3(0.);
      swell(sw,p,vec2(.466,.097),t*2.18,.337);
      swell(sw,p,vec2(.683,-.311),t*2.69,.184);
      swell(sw,p,vec2(.92,.533),t*3.18,.094*detail);
      swell(sw,p,vec2(1.47,-.82),t*3.96,.058*detail);
      float breaker=deep*1.22+t*2.21+.53*sin(.56*p.y+t*.81);
      float offshore=smoothstep(1.7,11.,deep);
      float surge=grain(vec2(p.y*1.4+t*.41,p.x*1.26+t*.71))-.5;
      float shoreWave=.095*sin(breaker)+.06*cos(p.y*.82+t*1.64)+surge*.074;
      float river=.033*sin(dot(p,vec2(.92,1.77))-t*1.92)+.014*cos(3.21*p.x-t*2.87);
      float relief=mix(shoreWave,sw.y,offshore);
      w.y=.019+mix(river,relief,sea)*(1.-smoothstep(115.,176.,rangeToEye));
      surface=w;
      gradCrest=vec3(sw.xz*offshore*sea,sw.y);
      gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
    }`,
    fragmentShader:shared+atmosphere+`
    uniform sampler2D wavesTex;
    varying vec3 surface;
    varying vec3 gradCrest;
    void main(){
      vec2 p=surface.xz;
      float ocean=smoothstep(345.,466.,p.x);
      vec4 e=landData(p);
      float shore=(.25-min(e.b,e.a))*72.;
      float t=elapsed;
      float farD=distance(cameraPosition,surface);
      vec3 v=normalize(vec3(1.));
      float off=smoothstep(.9,10.,shore);
      vec2 st=p-vec2(0.,t*1.08*(1.-ocean));
      const mat2 m=mat2(.84,-.544,.544,.84);
      vec4 w1=texture2D(wavesTex,st*.074+vec2(t*.099,t*.023));
      vec4 w2=texture2D(wavesTex,m*st*.189+vec2(t*.156,-t*.04)+.033*w1.rg);
      vec4 w3=texture2D(wavesTex,st*.535+vec2(t*.19,t*.077)+.066*w2.gr);
      vec4 lace=texture2D(wavesTex,st*1.27+vec2(t*.37,t*.053)+.124*w3.rg);
      float churn=grain((st+vec2(.33,-.03)*t)*3.1+w2.rg);
      vec2 chop=(w1.rg-.5)*.51+((w2.rg-.5)*m)*.34+(w3.rg-.5)*.19;
      float breaker=shore*1.22+t*2.21+.53*sin(.56*p.y+t*.81);
      vec2 slope=gradCrest.xy+chop*mix(.49,1.,ocean);
      slope+=vec2(.12*cos(breaker),-.048*sin(p.y*.82+t*1.64))*ocean*(1.-off);
      slope.y+=.063*cos(dot(st,vec2(.92,1.77)))*(1.-ocean);
      vec3 n=normalize(vec3(-slope.x,1.,-slope.y));
      vec3 ray=reflect(-v,n);
      float nv=max(dot(v,n),0.);
      float fr=.035+.965*pow(1.-nv,4.2);
      vec3 reflection=domeColor(ray);
      reflection=mix(vec3(.005,.018,.036),reflection,smoothstep(-.05,.05,ray.y));
      float cloud=grain(ray.xz/(max(ray.y,0.)+.21)*2.86+vec2(.016*t,0.));
      reflection*=.61+.56*cloud;
      float depth=smoothstep(-.4,mix(4.2,8.5,ocean),shore+w1.b*.41);
      vec3 deep=mix(vec3(.003,.024,.036),vec3(.0019,.011,.025),ocean);
      vec3 shallow=mix(vec3(.036,.073,.065),vec3(.012,.069,.089),ocean);
      vec3 bottom=mix(shallow,deep,depth);
      bottom*=.72+.34*w1.b+.18*w2.b;
      float litBack=smoothstep(.13,.5,gradCrest.z)*max(0.,dot(n,moon));
      bottom+=vec3(.012,.109,.123)*litBack*ocean;
      vec3 col=mix(bottom,reflection,fr*.93);
      // The broad glitter path is strongest on slopes that face the moon.
      float angle2=max(0.,1.-dot(moon,ray));
      float glint=exp(-angle2*1840.)*4.3+exp(-angle2*241.)*.57+exp(-angle2*34.)*.087;
      col+=warmth*glint*(.48+.63*fr);
      float spray=w2.b*.35+w3.b*.21+w1.b*.12+lace.b*.17+churn*.15;
      float froth=1.-smoothstep(.02,.59,w2.a*w3.a*1.63+lace.a*.29+(churn-.48)*.53);
      float shoreLine=shore+surface.y*6.7+spray*.71-.32+.66*(churn-.5);
      float edge=1.-smoothstep(-.12,mix(.43,1.5,ocean),shoreLine);
      float breakers=smoothstep(.35,1.19,sin(breaker+churn*.54)+.35*spray)*(1.-smoothstep(.18,8.,shore))*ocean;
      float crest=smoothstep(.40,.74,gradCrest.z+spray*.23)*off*ocean;
      float foam=max(edge,max(breakers,crest*.94));
      foam=smoothstep(.135,.88,foam*(.27+.62*froth+.18*spray+lace.b*.19));
      vec3 white=vec3(.23,.331,.422)*(.33+.44*spray+.29*froth+.32*lace.a);
      col=mix(col,white,foam);
      float sheet=smoothstep(.0,.48,shore+surface.y*8.15+churn*.21-.1);
      col*=mix(.48,1.,mix(1.,sheet,ocean));
      float haze=smoothstep(33.,175.,farD);
      col=mix(col,horizon,haze);
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`});
   const water=new T.Mesh(grid(),mat);
   water.frustumCulled=false;scene.add(water);return water;
 }
 window.Ocean={make,sky};
})();
