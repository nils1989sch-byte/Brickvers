'use strict';
// The county map as a hologram: rises out of the ground around the player, as
// in The Division. The scene behind it is dimmed; time stands still.
// Holo.init(vista)  Holo.show()  Holo.close()  Holo.update(dt) per drawn frame
// Holo.pad(dt)      controller while the map is open (input.js)
// Holo.on           wanted at all (settings.js, else the flat map in play.js)
// Holo.open         on screen right now;  Holo.at(px,py)  map metres under a pixel
// All lines are one instanced mesh: segments a-b in map metres, drawn with a
// constant width in pixels. The vertex shader scales the county down to `scale`
// around `centre` and lifts it; nothing is rebuilt while panning or zooming.
const Holo=(()=>{
 const H={on:true,open:false,init,show,close,update,pad:padMove,at,mark,view:0,centre:{x:0,z:0},stats:null};
 const round=Math.round;
 const NEAR=90,FAR=1250,RELIEF=1.7,TALL=2.3;
 const C={road:[.86,.95,1],high:[1,.55,.16],water:[.22,.72,1],hill:[.32,.5,.62],tree:[.5,.68,.74],home:[.95,.99,1],edge:[1,.33,.12],rail:[.62,.7,.75],
  you:[.45,1,.6],car:[.3,.75,1],crate:[1,.72,.2],foe:[1,.16,.1],goal:[1,.86,.3]};
 let v=null,box=null,group=null,fixed=null,live=null,walls=null,dim=null,t=0,age=0,clock=0,want=380,labels=[],keys=new Set(),fingers=new Map(),moved=0,pinch=0,hint=null,erase=null,near=1;
 const U={hero:{value:new T.Vector3()},centre:{value:new T.Vector3()},scale:{value:.03},R:{value:14},px:{value:.02},rise:{value:0},age:{value:0},time:{value:0},metres:{value:420},body:{value:new T.Vector2(.36,1.75)},dark:{value:.86}};
 const ground=(x,z)=>baseY(x,z);

 // ---------- geometry ----------
 class Pen{
  constructor(){this.a=[];this.b=[];this.oa=[];this.ob=[];this.c=[];this.k=[];}
  // Points [x,z,groundY,up]; offsets [x,y,z] in hologram units of constant size.
  // far: metres of view beyond which the line is hidden (0 always, -1 compass).
  line(a,b,col,wide=1.5,alpha=1,far=0,oa=[0,0,0],ob=[0,0,0]){
   this.a.push(...a);this.b.push(...b);this.oa.push(...oa);this.ob.push(...ob);this.c.push(...col,alpha);this.k.push(wide,far);
  }
  path(p,col,wide,alpha,far,side=0,lift=.4){ // p: [[x,z],…], side: metres to the right
   let last=null;
   for(let i=0;i<p.length;i++){
    let [x,z]=p[i];
    if(side){const q=p[Math.max(0,i-1)],r=p[Math.min(p.length-1,i+1)],dx=r[0]-q[0],dz=r[1]-q[1],l=hypot(dx,dz)||1;x-=dz/l*side;z+=dx/l*side;}
    const now=[x,z,ground(x,z),lift];
    if(last)this.line(last,now,col,wide,alpha,far);
    last=now;
   }
  }
  mesh(order){
   const g=new T.InstancedBufferGeometry();
   g.setAttribute('position',new T.Float32BufferAttribute([0,-1,0, 1,-1,0, 1,1,0, 0,1,0],3));g.setIndex([0,1,2,0,2,3]);
   const add=(n,d,s)=>g.setAttribute(n,new T.InstancedBufferAttribute(new Float32Array(d),s));
   add('a',this.a,4);add('b',this.b,4);add('oa',this.oa,3);add('ob',this.ob,3);add('tone',this.c,4);add('kind',this.k,2);
   g.instanceCount=this.k.length/2;
   const m=new T.Mesh(g,material(LINE_V,LINE_F));m.frustumCulled=false;m.renderOrder=order;return m;
  }
 }
 const PLACE=`
  uniform vec3 hero,centre;uniform float scale,R,px,rise,age,time,metres;
  varying float vR,vFront;varying vec2 vBody;
  // Map point to world, rising from the ground outwards from the player.
  vec3 place(vec4 p,vec3 o,float far){
   vec3 q=far<0.?vec3(0.):vec3((p.x-centre.x)*scale,(p.z-centre.y)*scale*${RELIEF.toFixed(1)}+p.w*scale*${TALL.toFixed(1)}+.05,(p.y-centre.z)*scale);
   if(far<-1.5){ // the falling drop (-2) and what it splashes up (-3)
    float f=age/.3,s=max(0.,age-.3);
    if(far>-2.5)return hero+vec3(0.,6.5*max(0.,1.-f*f)+o.y,0.);
    return hero+vec3(o.x*s*2.6,max(-.2,o.y*s*4.2-5.6*s*s),o.z*s*2.6);}
   // A drop has fallen into still water: the front runs outwards, behind it the
   // land springs up out of the ground, overshoots and swings a few times.
   float r=length(q.xz)/R,s=age-.3-min(r,1.5)*.82,k=0.;
   if(s>0.){k=1.-exp(-5.2*s)*cos(10.5*s);
    q.y+=R*.045*exp(-1.9*s)*exp(-r*.7)*sin(r*17.-age*13.)*smoothstep(0.,.1,s);}
   q.y=mix(-1.5-.8*(1.-min(r,1.)),q.y,k);q.y=mix(-1.2,q.y,rise);
   q+=o*R/14.;
   return hero+q;}
  void body(vec3 w){vec4 h=viewMatrix*vec4(hero,1.),p=viewMatrix*vec4(w,1.);vBody=p.xy-h.xy;vFront=dot(w.xz-hero.xz,vec2(.7071));vR=length(w.xz-hero.xz)/R;}`;
 // Lines behind the player pass behind the body; the rim fades out.
 const SHOW=`
  uniform float rise,age,time;uniform vec2 body;varying float vR,vFront;varying vec2 vBody;
  float shown(){
   float s=age-.3-min(vR,1.5)*.82,k=smoothstep(0.,.16,s)*smoothstep(0.,.5,rise)*(1.-smoothstep(1.02,1.5,vR));
   vec2 q=vBody-vec2(0.,clamp(vBody.y,.2,body.y*.8165-body.x*.5));
   float inside=1.-smoothstep(body.x*.7,body.x*1.15,length(q));
   k*=1.-inside*mix(.8,1.,smoothstep(.12,-.1,vFront));k*=mix(.42,1.,smoothstep(.3,1.15,length(vBody*vec2(1.,1.732))/body.x*.36));
   float wave=fract(time*.16)*1.7-vR;
   return k*(1.+.9*exp(-wave*wave*700.)+3.4*exp(-pow((s-.1)*11.,2.))+1.7*exp(-pow((s-.42)*11.,2.))+.9*exp(-pow((s-.74)*11.,2.)));}`;
 const LINE_V=PLACE+`
  attribute vec4 a,b,tone;attribute vec3 oa,ob;attribute vec2 kind;varying vec4 vTone;varying float vSide,vWide,vFree;
  void main(){
   vFree=kind.y<-1.5?1.:0.;vec3 p=place(a,oa,kind.y),q=place(b,ob,kind.y),w=mix(p,q,position.x);
   vec4 m=viewMatrix*vec4(p,1.),n=viewMatrix*vec4(q,1.);vec2 d=n.xy-m.xy;d/=max(length(d),1e-5);
   body(w);vTone=tone;vSide=position.y;vWide=kind.x+1.2;
   if(kind.y<-1.5){float s=age-.3;vTone.a*=kind.y>-2.5?step(age,.3):step(0.,s)*(1.-smoothstep(.35,.75,s));vR=0.;}
   if(kind.y>0.)vTone.a*=1.-smoothstep(kind.y*.75,kind.y,metres);
   vec4 e=mix(m,n,position.x);e.xy+=(vec2(-d.y,d.x)*position.y+d*(position.x-.5)*.6)*vWide*px*.5;
   gl_Position=projectionMatrix*e;
   if(vR>1.5||vTone.a<.01)gl_Position=vec4(2.,2.,2.,1.);
  }`;
 const LINE_F=SHOW+`
  varying vec4 vTone;varying float vSide,vWide,vFree;
  void main(){float edge=clamp((1.-abs(vSide))*vWide*.5,0.,1.),a=vTone.a*mix(shown(),1.4,vFree);
   gl_FragColor=vec4(vTone.rgb*(.75+.5*min(a,1.6)),min(1.,a)*edge);if(gl_FragColor.a<.004)discard;}`;
 function material(vertex,fragment,more={}){
  return new T.ShaderMaterial({uniforms:U,vertexShader:vertex,fragmentShader:fragment,transparent:true,depthWrite:false,depthTest:false,toneMapped:false,fog:false,side:T.DoubleSide,...more});
 }
 function county3d(){
  const pen=new Pen(),c=v.county,in_=(x,z)=>x>WORLD.fx&&z>WORLD.fz&&z<WORLD.fz+WORLD.size;
  // Contours every 3 m (marching squares on a 16 m grid).
  const G=16,n=WORLD.size/G+1,h=new Float32Array(n*n);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++)h[j*n+i]=ground(WORLD.fx+i*G,WORLD.fz+j*G);
  for(let j=0;j<n-1;j++)for(let i=0;i<n-1;i++){
   const x=WORLD.fx+i*G,z=WORLD.fz+j*G;if(seaDist(x+G,z)<4)continue;
   const k=[h[j*n+i],h[j*n+i+1],h[(j+1)*n+i+1],h[(j+1)*n+i]],P=[[x,z],[x+G,z],[x+G,z+G],[x,z+G]];
   for(let l=Math.ceil(min(...k)/3)*3+.01;l<max(...k);l+=3){
    const cut=[];
    for(let e=0;e<4;e++){const f=(e+1)%4;if((k[e]<l)!==(k[f]<l)){const u=(l-k[e])/(k[f]-k[e]);cut.push([P[e][0]+(P[f][0]-P[e][0])*u,P[e][1]+(P[f][1]-P[e][1])*u,l,0]);}}
    for(let e=0;e+1<cut.length;e+=2)pen.line(cut[e],cut[e+1],C.hill,1,round(l/3)%3===0?.62:.34);
   }
  }
  // River, coast and lake, with a few ripples along them.
  const bankLine=(f,alpha,wide=1.6)=>{const p=[];for(let z=WORLD.fz;z<=WORLD.fz+WORLD.size;z+=10)p.push([f(z),z]);pen.path(p,C.water,wide,alpha,0,0,0);};
  for(const s of [-1,1])bankLine(z=>river(z)+s*widthRiver(z),.95);
  for(const s of [-.5,0,.5])bankLine(z=>river(z)+s*widthRiver(z),.28,1);
  bankLine(east,1,2);for(const d of [14,34,62,100])bankLine(z=>east(z)+d,.5-d*.004,1);
  const shore=[];for(let k=0;k<=56;k++){const q=k*TAU/56;let r=4;while(r<140&&(lakeDist(LAKE.x+Math.cos(q)*r,LAKE.z-20+Math.sin(q)*r)<0||hypot(LAKE.x+Math.cos(q)*r-LAKE.ix,LAKE.z-20+Math.sin(q)*r-LAKE.iz)<LAKE.ir+1))r+=1.5;shore.push([LAKE.x+Math.cos(q)*r,LAKE.z-20+Math.sin(q)*r]);}
  pen.path(shore,C.water,1.8,.95,0,0,0);
  for(const f of [.8,.6])pen.path(shore.map(([x,z])=>[mix(LAKE.x,x,f),mix(LAKE.z-20,z,f)]),C.water,1,.3,0,0,0);
  // Roads as pairs of edges, the interstate broad and orange.
  for(const r of Roads.list){
   const p=[];r.path.forEach((q,i)=>{if((i%2===0||i===r.path.length-1)&&in_(q[0],q[1]))p.push(q);});
   const half=r.cls===1?11:r.cls===2?1.6:r.cls===3?3:4.6,col=r.cls===1||r.cls===3?C.high:C.road,a=r.cls===2?.45:1;
   for(const s of [-1,1])pen.path(p,col,r.cls===1?2.3:1.7,a,0,s*half);
   if(r.cls===1)for(const s of [-.12,.12])pen.path(p,col,1,.5,900,s*half);
  }
  for(const a of Roads.areas)if(a.hw>10)for(let i=-1;i<=1;i+=.25)pen.line([a.x+i*a.hw,a.z-a.hd,ground(a.x,a.z),.3],[a.x+i*a.hw,a.z+a.hd,ground(a.x,a.z),.3],C.road,1,.3,700);
  const rail=RAIL.filter(p=>in_(p.x,p.z)).map(p=>[p.x,p.z]);
  for(const s of [-1.4,1.4])pen.path(rail,C.rail,1.2,.7,0,s);
  // Bridges: towers and hanging cables, larger than life.
  for(const {z,hw} of bridges){
   const x=river(z),y=ground(x-26,z),L=26,top=hw>10?26:18;
   for(const s of [-1,1]){
    const w=z+s*hw;pen.line([x-L*1.6,w,y,1],[x+L*1.6,w,y,1],C.road,2.2,1);
    for(const e of [-1,1]){
     pen.line([x+e*L*.62,w,y,-3],[x+e*L*.62,w,y,top],C.home,2.6,1);
     pen.line([x+e*L*.62,w,y,top],[x+e*L*1.6,w,y,1],C.road,1.3,.8);
    }
    let last=null;
    for(let k=0;k<=12;k++){const u=k/6-1,p=[x+u*L*.62,w,y,2+(top-2)*u*u];if(last)pen.line(last,p,C.road,1.4,.9);if(k%2)pen.line(p,[p[0],w,y,1],C.road,1,.45);last=p;}
   }
   for(const e of [-1,1])pen.line([x+e*L*.62,z-hw,y,top],[x+e*L*.62,z+hw,y,top],C.home,2.2,1);
  }
  // Houses: walls (filled below), roof ridge.
  const pos=[],face=(...q)=>{for(const i of [0,1,2,0,2,3])pos.push(...q[i]);};
  for(const [x,z,w,d,barn] of c.homes){
   const y=ground(x,z),flat=w>16||d>16,e=flat?(w>50?9:4):barn?6:4.2,a=w/2,b=d/2,Q=[[x-a,z-b],[x+a,z-b],[x+a,z+b],[x-a,z+b]];
   for(let i=0;i<4;i++){
    const p=Q[i],q=Q[(i+1)%4];
    pen.line([...p,y,0],[...q,y,0],C.home,1.3,.8);pen.line([...p,y,e],[...q,y,e],C.home,1.7,1);pen.line([...p,y,0],[...p,y,e],C.home,1.5,1);
    for(let f=.25;f<.9;f+=.25)pen.line([...p,y,e*f],[...q,y,e*f],C.home,1,.22,520);
    face([...p,y,0],[...q,y,0],[...q,y,e],[...p,y,e]);
   }
   if(flat){face(...Q.map(q=>[...q,y,e]));continue;}
   const long=w>=d,r=[long?[x-a,z]:[x,z-b],long?[x+a,z]:[x,z+b]],top=e+(long?d:w)*.42;
   pen.line([...r[0],y,top],[...r[1],y,top],C.home,1.7,1);
   for(let i=0;i<4;i++)pen.line([...Q[i],y,e],[...r[long?(i===0||i===3?0:1):(i<2?0:1)],y,top],C.home,1.4,.9);
  }
  { // The lookout on its hill.
   const x=-236,z=940,y=ground(x,z);
   for(const [i,k] of [[-1,-1],[1,-1],[1,1],[-1,1]]){pen.line([x+i*5,z+k*5,y,0],[x+i*3,z+k*3,y,17],C.home,1.6,1);for(const u of [17,21])pen.line([x+i*4,z+k*4,y,u],[x-k*4,z+i*4,y,u],C.home,1.7,1);}
  }
  // Woods: a stroke for every other tree, thinned out as the view widens.
  let odd=0;
  for(const b of c.blocks.values())for(const f of b.flora){
   if(!isTree(f.type)||odd++%2)continue;
   const y=ground(f.x,f.z),q=(odd*.618034)%1;pen.line([f.x,f.z,y,0],[f.x,f.z,y,(5+2.5*q)*f.s],C.tree,1.1,.3+.3*q,360+1500*q*q);
  }
  // Edge of the map.
  const rim=[];for(let x=east(WORLD.z0);x>WORLD.x0;x-=40)rim.push([x,WORLD.z0]);for(let z=WORLD.z0;z<=WORLD.z1;z+=40)rim.push([WORLD.x0,z]);for(let x=WORLD.x0;x<east(WORLD.z1);x+=40)rim.push([x,WORLD.z1]);
  pen.path(rim,C.edge,2,.9,0,0,1);
  // Compass ring around the player.
  const O=[0,0,0,0],at_=(q,r,y=.05)=>[Math.cos(q)*r,y,Math.sin(q)*r];
  for(let i=0;i<144;i++)pen.line(O,O,C.home,1.3,.75,-1,at_(i*TAU/144,14),at_((i+1)*TAU/144,14));
  for(let i=0;i<72;i++){const big=i%18===0,mid=i%3===0;pen.line(O,O,C.home,big?2.6:1.3,mid?.95:.45,-1,at_(i*TAU/72,14),at_(i*TAU/72,big?14.7:mid?14.4:14.2));}
  for(let i=0;i<40;i++)pen.line(O,O,C.you,2.2,1,-1,at_(i*TAU/40,1),at_((i+1)*TAU/40,1));
  // Ripples on the ground, the drop itself and the crown it throws up.
  for(const r of [2.6,5,7.6,10.4])for(let i=0;i<72;i++)pen.line(O,O,C.road,1,.16,-1,at_(i*TAU/72,r,.02),at_((i+1)*TAU/72,r,.02));
  pen.line(O,O,C.home,3.4,1,-2,[0,0,0],[0,1.1,0]);pen.line(O,O,C.water,7,.6,-2,[0,0,0],[0,.35,0]);
  for(let i=0;i<26;i++){const q=i*2.4,l=.5+.5*((i*.618)%1),d=[Math.cos(q)*l,.55+.45*((i*.37)%1),Math.sin(q)*l];pen.line(O,O,C.home,2.6,.95,-3,d,d.map(e=>e*.9));}
  fixed=pen.mesh(62);
  const g=new T.BufferGeometry();g.setAttribute('a',new T.Float32BufferAttribute(pos,4));g.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(pos.length/4*3),3));
  walls=new T.Mesh(g,material(PLACE+'attribute vec4 a;varying float vUp;void main(){vec3 w=place(a,vec3(0.),0.);body(w);vUp=a.w;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);if(vR>1.5)gl_Position=vec4(2.,2.,2.,1.);}',
   SHOW+'varying float vUp;void main(){gl_FragColor=vec4(.45,.7,.85,min(1.,shown())*(.1+.05*vUp*.2));}'));
  walls.frustumCulled=false;walls.renderOrder=61;
  H.stats={lines:pen.k.length/2};
 }
 // What changes between two looks at the map: you, cars, crates, zombies, target.
 function markers(){
  if(live){group.remove(live);live.geometry.dispose();}
  const pen=new Pen(),me=focus(),at_=(p,up=0)=>[p.x,p.z,ground(p.x,p.z),up];
  const shape=(p,pts,col,wide,alpha,far=0)=>{const q=at_(p);pts.forEach((o,i)=>pen.line(q,q,col,wide,alpha,far,o,pts[(i+1)%pts.length]));};
  const poly=(n,r,y=.1,turn=0)=>Array.from({length:n},(_,i)=>[Math.cos(turn+i*TAU/n)*r,y,Math.sin(turn+i*TAU/n)*r]);
  for(const i of v.county.items)if(!i.collected&&!(i.home&&i.home!==v.county.openHouse))shape(i,poly(4,.15,.1),C.crate,1.5,.9,700);
  for(const f of fleet)if(f!==car)shape(f,poly(4,.13,.08,Math.PI/4),C.car,1.4,.75,800);
  if(!driving){shape(car,poly(4,.3,.1,Math.PI/4),C.car,2.4,1);pen.line(at_(car),at_(car),C.car,1.6,1,0,[0,.1,0],[0,1.2,0]);}
  const foes=typeof Swarm!=='undefined'&&Swarm.on?Swarm.blips:enemies;
  let n=0;for(const e of foes)if(e.hp>0&&n++<900)pen.line(at_(e),at_(e),C.foe,3,1,0,[0,.05,0],[0,.42,0]);
  const h=Horde.marker();if(h)for(const r of [.8,1.15])shape(h,poly(28,r),C.foe,2.2,.95);
  // You: an arrow the way you face, visible once the map is moved.
  const yaw=driving?car.yaw:player.yaw,s=Math.sin(yaw),k=Math.cos(yaw),o=(f,q)=>[s*f+k*q,.12,k*f-s*q];
  shape(me,[o(.72,0),o(-.34,.36),o(-.12,0),o(-.34,-.36)],C.you,2.6,1);
  if(target){
   shape(target,poly(4,.42),C.goal,2.6,1);shape(target,poly(30,.75),C.goal,1.6,.8);pen.line(at_(target),at_(target),C.goal,2.4,1,0,[0,0,0],[0,2.3,0]);
   const way=Route.find(me,target,false).main.pts.map(([x,z])=>[x,z,ground(x,z),1.6]);
   for(let i=1;i<way.length;i++){pen.line(way[i-1],way[i],C.high,6,.28);pen.line(way[i-1],way[i],C.goal,2.4,1);}
  }
  live=pen.mesh(63);group.add(live);
 }

 // ---------- labels: real text, laid on the ground or upright on a stem ----------
 function label(cls,text,o){
  const el=document.createElement('div');el.className='holo-'+cls;el.innerHTML=text;box.firstChild.append(el);
  const l={el,up:0,far:0,...o};labels.push(l);return l;
 }
 function names(){
  labels=[];box.firstChild.textContent='';
  for(const [n,x,z,big,turn] of [['North Ridge',-300,-440,1],['Silver Pines',-250,560,1],['Oak County',-235,-70,1],['West County',-900,190,1],['Pinebrook',0,-120,1.25],['East Valley',300,-380,1],['Elk River',210,150,.8,1],['Cape Haven',480,-140,1,1],['Ocean Beach',545,150,.8,1],['Interstate 95',-985,-120,.8,1],['Route 9',-120,790,.8]])
   label('area',n,{x,z,flat:turn?2:1,big});
  const me=focus();
  for(const [n,x,z] of places){
   const known=player.seen?.includes(n);if(!known&&['Hunter Woods','Crash Site'].includes(n))continue;
   label(known?'place':'place unknown','<b>'+(known?n:'?')+'</b><small>'+round(hypot(x-me.x,z-me.z))+' m</small>',{x,z,up:30,stem:true});
  }
  [['N',0,-1],['O',1,0],['S',0,1],['W',-1,0]].forEach(([n,x,z])=>label('north'+(n==='N'?' is-north':''),n,{rim:[x*16,z*16],flat:1,big:1}));
  for(let a=15;a<360;a+=15)if(a%90)label('degree',a+'°',{rim:[Math.sin(a*TAU/360)*15.3,-Math.cos(a*TAU/360)*15.3]});
  if(!driving)label('tag car','Dein Fahrzeug',{x:car.x,z:car.z,lift:1.25,clear:true});
  const h=Horde.marker();if(h)label('tag foe','Horde · '+(h.count||''),{x:h.x,z:h.z,lift:.5});
  if(target)label('tag goal','Ziel · '+round(dist(me,target))+' m',{x:target.x,z:target.z,lift:2.35});
  erase.hidden=!target;
 }
 const P=new T.Vector3(),ex=new T.Vector3(),ez=new T.Vector3();
 function layout(){
  const c=v.camera,m=c.matrixWorldInverse.elements,k=innerHeight/(2*c.top),R=U.R.value,s=U.scale.value,ui=R/14,base=U.centre.value.y;
  ex.set(m[0],-m[1],0);ez.set(m[8],-m[9],0); // world x and z on the screen, y down
  for(const l of labels){
   let r;
   if(l.rim){P.set(l.rim[0]*ui,0,l.rim[1]*ui);r=0;}
   else{
    const g=l.g??=ground(l.x,l.z);
    P.set((l.x-H.centre.x)*s,(g-base)*s*RELIEF+l.up*s*TALL+(l.lift||0)*ui+(l.stem?.5*ui:0),(l.z-H.centre.z)*s);r=hypot(P.x,P.z)/R;
   }
   const seen=t*clamp((age-.55-min(r,1.4)*.82-(l.rim?.5:0))*3)*clamp((1.32-r)*5)*(l.clear?clamp((r-.12)*20):1);
   if(seen<=.01){if(l.seen!==0){l.el.style.opacity=0;l.seen=0;}continue;}
   P.add(U.hero.value).project(c);
   const x=((P.x+1)*innerWidth/2).toFixed(1),y=((1-P.y)*innerHeight/2).toFixed(1);l.seen=seen;
   l.el.style.opacity=seen.toFixed(2);
   if(l.flat){const f=l.big*clamp(ui*k/46,.55,1.5)*1.25,[a,b]=l.flat===2?[ez.clone().negate(),ex]:[ex,ez];
    l.el.style.transform='translate('+x+'px,'+y+'px) matrix('+[a.x*f,a.y*f,b.x*f,b.y*f].map(q=>q.toFixed(4)).join()+',0,0) translate(-50%,-50%)';
   }else l.el.style.transform='translate('+x+'px,'+y+'px) translate(-50%,'+(l.rim?'-50%':'-100%')+')';
  }
 }

 // ---------- open, close, move ----------
 function init(vista){
  v=vista;
  box=document.createElement('div');box.id='holo';box.hidden=true;
  box.innerHTML='<div class="holo-labels"></div><header><b>Oak County</b><small></small></header><nav><button data-do="in" aria-label="Näher">+</button><button data-do="out" aria-label="Weiter weg">−</button><button data-do="me">Zu mir</button><button data-do="erase" hidden>Ziel löschen</button><button data-do="close">Schließen</button></nav>';
  document.body.append(box);hint=box.querySelector('small');erase=box.querySelector('[data-do=erase]');
  box.querySelector('nav').onclick=e=>{
   const what=e.target.dataset?.do;
   if(what==='in')zoom(.7);if(what==='out')zoom(1/.7);if(what==='me')home();if(what==='erase')mark(null);if(what==='close')resume();
  };
  const field=box.firstChild;
  field.addEventListener('pointerdown',e=>{e.preventDefault();field.setPointerCapture?.(e.pointerId);fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(fingers.size===1)moved=0;pinch=0;});
  field.addEventListener('pointermove',e=>{
   const f=fingers.get(e.pointerId);if(!f)return;
   const a=at(f.x,f.y,true),b=at(e.clientX,e.clientY,true);moved+=abs(e.clientX-f.x)+abs(e.clientY-f.y);
   f.x=e.clientX;f.y=e.clientY;
   if(moved>7)move((a.x-b.x)/fingers.size,(a.z-b.z)/fingers.size);
   if(fingers.size===2){const [p,q]=[...fingers.values()],d=hypot(p.x-q.x,p.y-q.y);if(pinch)zoom(pinch/max(d,1));pinch=d;moved=99;}
  });
  for(const type of ['pointerup','pointercancel'])field.addEventListener(type,e=>{
   if(!fingers.delete(e.pointerId)||fingers.size||type!=='pointerup'||moved>7)return;
   const p=at(e.clientX,e.clientY);if(p.x<WORLD.x0-20||p.z<WORLD.z0-20||p.z>WORLD.z1+20||p.x>WORLD.fx+WORLD.size)return;
   mark(target&&dist(p,target)<.6*U.R.value/14/U.scale.value?null:p);
  });
  box.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(clamp(e.deltaY,-200,200)*.0016));},{passive:false});
  window.addEventListener('keydown',e=>{
   if(!H.open)return;keys.add(e.code);
   if(['NumpadAdd','Equal','BracketRight'].includes(e.code))zoom(.75);if(['NumpadSubtract','Minus','Slash'].includes(e.code))zoom(1/.75);
   if(e.code==='Home')home();if(e.code==='Delete')mark(null);
  });
  window.addEventListener('keyup',e=>keys.delete(e.code));
 }
 function zoom(k){want=clamp(want*k,NEAR,FAR);}
 function home(){const f=focus();H.centre.x=f.x;H.centre.z=f.z;}
 function move(dx,dz){H.centre.x=clamp(H.centre.x+dx,WORLD.x0,WORLD.fx+WORLD.size-40);H.centre.z=clamp(H.centre.z+dz,WORLD.z0,WORLD.z1);}
 function mark(p){target=p?{x:p.x,z:p.z}:null;save();markers();names();sound.play?.('empty',0,.3);}
 const eye=new T.Raycaster(),ndc=new T.Vector2();
 // Map metres under a pixel, corrected for the height of the relief.
 function at(px,py,flat=false){
  eye.setFromCamera(ndc.set(px/innerWidth*2-1,1-py/innerHeight*2),v.camera);
  const {origin:o,direction:d}=eye.ray,h=U.hero.value,s=U.scale.value;let y=h.y,x=0,z=0;
  for(let i=0;i<(flat?1:5);i++){const k=(y-o.y)/d.y;x=(o.x+d.x*k-h.x)/s+H.centre.x;z=(o.z+d.z*k-h.z)/s+H.centre.z;y=h.y+(ground(x,z)-U.centre.value.y)*s*RELIEF;}
  return {x,z};
 }
 function show(){
  if(!group){
   group=new T.Group();county3d();
   // Dims the whole picture except a soft spot on the player.
   dim=new T.Mesh(new T.PlaneGeometry(2,2),material('uniform vec3 hero;varying vec2 q;varying vec2 at;void main(){q=position.xy;vec4 h=viewMatrix*vec4(hero,1.);at=vec2(q.x/projectionMatrix[0][0],q.y/projectionMatrix[1][1])-h.xy;gl_Position=vec4(q,0.,1.);}',
    'uniform float rise,dark;uniform vec2 body;varying vec2 q,at;void main(){float d=length((at-vec2(0.,body.y*.42))/vec2(body.x*2.4,body.y*.8));float a=dark*smoothstep(0.,.35,rise)*mix(.1,1.,smoothstep(.55,1.3,d));gl_FragColor=vec4(.003,.007,.013,a);}'));
   dim.frustumCulled=false;dim.renderOrder=60;group.add(dim,walls,fixed);v.scene.add(group);
  }
  home();H.open=true;t=age=0;near=v.zoom;v.zoom=min(v.zoom,.74);U.dark.value=mix(.86,.955,typeof Daycycle!=='undefined'?Daycycle.daylight:0);H.view=want*.7;keys.clear();fingers.clear();
  markers();names();box.hidden=false;group.visible=true;sound.ui?.('drop');
  hint.textContent=pad.active?'L Bewegen · R Zoomen · ✕ Ziel setzen · □ Löschen · ○ Zurück':isPhone()?'Ziehen zum Bewegen · mit zwei Fingern zoomen · tippen für ein Ziel':'Ziehen oder WASD · Mausrad zoomt · Klick setzt ein Ziel · M schließt';
 }
 function close(){if(!H.open)return;H.open=false;v.zoom=near;box.hidden=true;fingers.clear();keys.clear();t=min(t,.8);}
 function padMove(dt){
  const k=H.view*1.3*dt,x=pad.move.x+Number(pad.down(15))-Number(pad.down(14)),y=pad.move.y+Number(pad.down(13))-Number(pad.down(12));
  pan(x*k,y*k);
  const z=pad.aim.y+(pad.l2||0)-(pad.r2||0);if(z)zoom(Math.exp(z*dt*1.6));
  if(pad.hit(0))mark(H.centre);if(pad.hit(2))mark(null);
 }
 // Screen directions to map directions (the camera looks along the diagonal).
 function pan(x,y){if(x||y)move((x+y*1.4)*.7071,(y*1.4-x)*.7071);}
 function update(dt){
  if(!group||!group.visible)return;
  clock+=dt;age+=dt;t=clamp(t+(H.open?dt/.45:-dt/.28));
  if(!H.open&&t<=0){group.visible=false;return;}
  if(H.open&&keys.size){const k=H.view*1.1*dt,d=(...q)=>Number(q.some(c=>keys.has(c)));pan((d('KeyD','ArrowRight')-d('KeyA','ArrowLeft'))*k,(d('KeyS','ArrowDown')-d('KeyW','ArrowUp'))*k);}
  H.view=mix(H.view,want,1-Math.exp(-dt*7));
  const c=v.camera,m=driving?v.truck:v.hero;
  U.hero.value.copy(m.position);U.R.value=min(c.right*(innerWidth<innerHeight?1.15:.9),c.top*1.732*.84);
  U.metres.value=H.view*clamp(560/(U.R.value*innerHeight/(2*c.top)),.8,3);U.scale.value=U.R.value/H.view;U.px.value=2*c.top/innerHeight;U.time.value=clock;U.rise.value=t;U.age.value=age;
  if(driving)U.body.value.set(1.7,1.9);else U.body.value.set(.36,1.75);
  const g=ground(H.centre.x,H.centre.z);U.centre.value.set(H.centre.x,U.centre.value.y&&t>.02?mix(U.centre.value.y,g,1-Math.exp(-dt*6)):g,H.centre.z);
  if(!driving)v.fill.intensity+=t*mix(7,2,typeof Daycycle!=='undefined'?Daycycle.daylight:0); // the map lights the player up
  if(H.open)layout();
 }
 return H;
})();
