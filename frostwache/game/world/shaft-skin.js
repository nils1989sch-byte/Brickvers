'use strict';
// Surfaces of the service passages (shaft.js): photographed layers from
// shaft.webp (art/shaft.py, CC0) and what time did to them, worked out in the
// shader from the place alone. ShaftSkin.shell(draw) collects boxes:
//   draw(b)  b(kind,x,y,z,w,h,d,{shade,tint,pitch,yaw,roll,base})
// base: height of the floor there, dado and dirt are measured from it.
const ShaftSkin=(()=>{
 const T=THREE,floor=Math.floor;
 const KIND={wall:0,tiled:1,slab:2,floor:3,tiles:4,tread:5,steel:6,grid:7,yellow:8,rubble:9,rough:10};
 let mat=null;
 function material(){
  if(mat)return mat;
  const U={ssTex:{value:null},ssReady:{value:0}};
  if(typeof Image!=='undefined'&&typeof WebGL2RenderingContext!=='undefined'&&Materials?.layers)U.ssTex.value=Materials.layers('assets/textures/shaft.webp',12,false,t=>{U.ssTex.value=t;U.ssReady.value=1;});
  const m=mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.9});
  m.onBeforeCompile=s=>{
   Object.assign(s.uniforms,U);
   s.vertexShader='attribute vec2 skin;varying vec3 ssP,ssN;flat varying vec2 ssK;varying mat3 ssT;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n ssP=position;ssN=normal;ssK=skin;ssT=normalMatrix;');
   s.fragmentShader=`precision highp sampler2DArray;uniform sampler2DArray ssTex;uniform float ssReady;varying vec3 ssP,ssN;flat varying vec2 ssK;varying mat3 ssT;vec3 ssB;float ssR,ssM;
    float ssH(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    float ssV(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(ssH(i),ssH(i+vec2(1,0)),f.x),mix(ssH(i+vec2(0,1)),ssH(i+vec2(1,1)),f.x),f.y);}
    vec4 ssC(vec2 p,float k){vec4 t=texture(ssTex,vec3(p,k*2.));t.rgb=pow(t.rgb,vec3(2.2));return t;}
    vec2 ssG(vec2 p,float k){return (texture(ssTex,vec3(p,k*2.+1.)).rg-.5)*2.;}
   `+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    ssB=vec3(0.);ssR=.9;ssM=0.;
    if(ssReady>.5){
     int k=int(ssK.x+.5);vec3 a=abs(ssN);bool sx=a.x>a.y&&a.x>a.z,fl=!sx&&a.y>a.z;vec2 q=sx?ssP.zy:fl?ssP.xz:ssP.xy;float h=ssP.y-ssK.y;
     if(!fl)q.y=h;
     float big=ssV(q*vec2(.17,fl?.17:.3)+7.),mid=ssV(q*.9+3.),fine=ssV(q*4.7),run=fl?.5:ssV(vec2(q.x*2.6,h*.25+11.))*.6+ssV(vec2(q.x*8.,h*.5))*.4;
     vec3 c;vec2 g;vec4 t;
     if(k==0||k==1){
      // Plaster above, broken down to the concrete in places.
      t=ssC(q/2.6+vec2(.11,.03),0.);c=t.rgb;ssR=t.a;g=ssG(q/2.6+vec2(.11,.03),0.);
      if(!fl){
       float bare=smoothstep(.60,.63,ssV(q*.42+61.)*.7+mid*.22+fine*.1);vec4 r=ssC(q/2.1,11.);c=mix(c,r.rgb*.85,bare);g=mix(g,ssG(q/2.1,11.)*1.5,bare);c*=1.-.45*bare*(1.-smoothstep(.63,.67,ssV(q*.42+61.)*.7+mid*.22+fine*.1));
       if(k==0){ // oil paint up to the chest, a dark line on top of it
        float edge=1.28+.012*(fine-.5),in1=1.-smoothstep(edge-.004,edge+.004,h),off=smoothstep(.655,.675,ssV(q*.8+29.)*.6+fine*.25+run*.2+.08*(1.-smoothstep(0.,.5,h)));
        t=ssC(q/1.9,1.);float line=smoothstep(edge-.075,edge-.07,h);vec3 p=mix(t.rgb*1.25,vec3(.02,.024,.024),line);in1*=1.-off;c=mix(c,p,in1);ssR=mix(ssR,mix(.42,.6,t.a),in1);g=mix(g,ssG(q/1.9,1.),in1);
       }else{ // glazed tiles, some gone
        float in1=1.-smoothstep(1.99,2.,h);vec2 e=q/1.9;t=ssC(e,3.);vec2 id=floor(e*vec2(30.,10.));float gone=ssV(q*.55+17.)*.62+ssV(q*2.1)*.26+ssH(id)*.16,off=smoothstep(.665,.675,gone);
        vec3 u=t.rgb*(.75+.4*ssH(id+3.))*mix(vec3(1.),vec3(.82,.76,.58),smoothstep(.35,.8,mid));in1*=1.-off;c=mix(c*(1.-.3*off),u,in1);ssR=mix(ssR,t.a*.6+.1+.3*mid,in1);g=mix(g,ssG(e,3.),in1);
       }
      }
     }else{
      float l=k==2?2.:k==3?4.:k==4?5.:k==5?8.:k==6?6.:k==7?7.:k==8?9.:k==9?10.:11.,z=k==2?2.4:k==3?3.1:k==4?1.9:k==5?.85:k==6?1.7:k==7?1.5:k==8?1.5:k==9?2.2:2.2;
      t=ssC(q/z,l);c=t.rgb;ssR=t.a;g=ssG(q/z,l)*(k==5||k==9?1.5:1.1);
      if(k==3||k==2){vec4 f=ssC(q.yx/(z*2.7)+.3,l);c*=.55+f.g/(.02+dot(t.rgb,vec3(.33)))*.45;}
      if(k>=5&&k<=8){ssM=.45*(1.-smoothstep(.02,.16,abs(t.r-t.b)));ssR=clamp(ssR*.85,.25,1.);}
     }
     if(fl){
      if(k==3||k==4||k==5){
       float dust=smoothstep(.45,.8,mid*.6+big*.5);c=mix(c,vec3(.085,.077,.064)*(.6+.6*fine),dust*.45);
       float wet=smoothstep(.635,.70,ssV(q*vec2(.3,.34)+53.)*.75+mid*.2+fine*.05);c*=1.-.55*wet;ssR=mix(ssR,.17,wet);g*=1.-.9*wet;
      }else c*=1.25; // cut edges catch the light
     }else{
      float drip=smoothstep(.52,.80,run*.8+big*.3)*smoothstep(.1,1.4,h+mid);c*=mix(vec3(1.),vec3(.34,.29,.22),drip*.75);ssR=mix(ssR,.45,drip*.5);
      float rust=smoothstep(.70,.88,ssV(vec2(q.x*1.5+90.,h*.12)))*smoothstep(.6,2.5,h);if(k<=2)c=mix(c,vec3(.19,.078,.028)*(.4+run),rust*.6);
      float low=1.-smoothstep(.05,.75,h-mid*.4);if(k<=2)c=mix(c,vec3(.035,.031,.025),low*.7);
     }
     diffuseColor.rgb*=c*1.4;ssB=sx?vec3(0.,g.y,g.x):fl?vec3(g.x,0.,g.y):vec3(g.x,g.y,0.);
    }else diffuseColor.rgb*=.14;`)
    .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=clamp(ssR,.05,1.);')
    .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\n metalnessFactor=ssM;')
    .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n normal=normalize(normal+ssT*ssB);');
  };
  m.customProgramCacheKey=()=>'shaft-skin';
  if(typeof Glow!=='undefined')Glow.lit(m);
  return m;
 }
 // One mesh for every 30 m square.
 function shell(draw,cast=false){
  const parts=new Map(),g=new T.Group(),q=new T.Object3D(),c=new T.Color(),plain=new T.BoxGeometry(1).toNonIndexed();
  draw((kind,x,y,z,w,h,d,{shade=1,pitch=0,roll=0,yaw=0,tint=0xffffff,base=0}={})=>{
   const k=floor(x/30)+','+floor(z/30);let p=parts.get(k);if(!p)parts.set(k,p={p:[],n:[],c:[],s:[]});
   q.position.set(x,y,z);q.rotation.set(pitch,yaw,roll);q.scale.set(w,h,d);q.updateMatrix();const b=plain.clone().applyMatrix4(q.matrix);
   p.p.push(...b.attributes.position.array);p.n.push(...b.attributes.normal.array);c.setHex(tint).multiplyScalar(shade);for(let i=0;i<36;i++){p.c.push(c.r,c.g,c.b);p.s.push(KIND[kind],base);}
  });
  for(const p of parts.values()){const b=new T.BufferGeometry();for(const [n,a,k] of [['position',p.p,3],['normal',p.n,3],['color',p.c,3],['skin',p.s,2]])b.setAttribute(n,new T.Float32BufferAttribute(a,k));const m=new T.Mesh(b,material());m.receiveShadow=true;m.castShadow=cast;g.add(m);}
  return g;
 }
 return {KIND,shell,material};
})();
