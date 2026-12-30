'use strict';
/* The edges of Oak County and its lookout: blocked motorway tunnels, the army's
   roadblock on Route 9, rockfalls on the railway, the fence of the closed zone,
   boulders on steep slopes and the fire tower with real stairs (stairs.js).
   Adds methods to County; called from places.js. Uses its own random numbers so
   that everything placed before keeps its spot and every find its number. */
(()=>{
 const P=County.prototype,PI=Math.PI;
 const snow=0xf2f8ff,steel=0x3b4249,concrete=0x8b8e90,dark=0x24282c,wood=0x6a4a36,rust=0x6b4030,plank=0x7d5b42,rock=0x55585b;
 let state=88123;
 const rnd=(a=0,b=1)=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return a+(b-a)*state/4294967296;};

 // Broken rock: a ball cut by a few planes, in five shapes.
 const chunks=Array.from({length:5},()=>{
  const g=new T.IcosahedronGeometry(1.25,1),p=g.attributes.position,cut=Array.from({length:11},()=>{const a=rnd(0,6.283),y=rnd(-1,1),r=Math.sqrt(1-y*y);return [r*cos(a),y,r*sin(a),rnd(.62,.95)];});
  for(let i=0;i<p.count;i++){let v=[p.getX(i),p.getY(i),p.getZ(i)];for(const [a,b,c,d] of cut){const o=v[0]*a+v[1]*b+v[2]*c-d;if(o>0)v=[v[0]-a*o,v[1]-b*o,v[2]-c*o];}p.setXYZ(i,...v);}
  g.computeVertexNormals();return g;});
 let turn_=0;const chunkOf=()=>chunks[turn_++%5];
 // ---------- Fire tower ----------
 P.fireTower=function(bake){
  const s=site('tower'),x=s.x,z=s.z,y0=ground(x,z),R=3.4,W=1.15,RISE=2.6,N=8,H=N*RISE,D=4.25,C=2.35;
  const blocks=[[0,-C,C,.07],[-C,0,.07,C],[C,0,.07,C],[-1.5,C,.85,.07],[1.5,C,.85,.07],[-1.35,-1.75,.75,.36],[1.55,-1.05,.45,.95],[-1.75,1.2,.3,.3],[0,-.15,.3,.3]];
  const stairs=Stairs.add({x,z,base:y0,r:R,w:W,rise:RISE,flights:N,half:D,cabin:C,blocks});
  const g=bake(y=>{
   const q=R+W/2+.06,i0=2.62;
   for(const a of [-1,1])for(const b of [-1,1]){
    y.cyl(a*q,-1.2,b*q,.34,.3,1.5,concrete,8);y.tube([a*q,0,b*q],[a*q,H,b*q],.1,.09,steel,6);
    y.tube([a*i0,-.6,b*i0],[a*i0,H,b*i0],.085,.08,steel,6);
   }
   // Girders and crossed rods of the core; the outer frame stays open toward the view.
   for(let k=0;k<N;k++){
    const h=k*RISE,h1=h+RISE;
    for(const m of [-1,1]){
     y.box(0,h1,m*i0,i0*2,.09,.09,steel);y.box(m*i0,h1,0,.09,.09,i0*2,steel);
     if(k%2){y.tube([-i0,h-RISE,m*i0],[i0,h1,m*i0],.026,.026,rust,4);y.tube([i0,h-RISE,m*i0],[-i0,h1,m*i0],.026,.026,rust,4);
      y.tube([m*i0,h-RISE,-i0],[m*i0,h1,i0],.026,.026,rust,4);y.tube([m*i0,h-RISE,i0],[m*i0,h1,-i0],.026,.026,rust,4);}
    }
   }
   // Flights: open treads between two stringers, a handrail outside.
   const at=[(t,o)=>[-t,o],(t,o)=>[-o,-t],(t,o)=>[t,-o],(t,o)=>[o,t]],L=R-W/2;
   for(let k=0;k<N;k++){
    const f=at[k%4],h=k*RISE,cross=k%2;
    for(let j=0;j<13;j++){const t=(j+.5)/13,[a,b]=f((t*2-1)*L,R);y.box(a,h+t*RISE-.02,b,cross?W-.1:.34,.045,cross?.34:W-.1,plank,{shade:.8+.05*((j*7+k)%5)});if((j+k)%3===0)y.box(a,h+t*RISE+.012,b,cross?W-.3:.2,.03,cross?.2:W-.3,snow);}
    for(const o of [R-W/2+.03,R+W/2-.03]){const [a,b]=f(-L,o),[c,d]=f(L,o);y.tube([a,h-.1,b],[c,h+RISE-.1,d],.05,.05,steel,5);}
    {const o=R+W/2-.02,[a,b]=f(-L,o),[c,d]=f(L,o);for(const e of [.5,.98])y.tube([a,h+e,b],[c,h+RISE+e,d],.022,.022,steel,4);
     for(let j=0;j<4;j++){const t=j/3,[u,v]=f((t*2-1)*L,o);y.tube([u,h+t*RISE,v],[u,h+t*RISE+.98,v],.02,.02,steel,4);}}
    if(k<N-1){const [a,b]=[[-1,1],[-1,-1],[1,-1],[1,1]][k%4],h1=h+RISE; // landing at the end
     y.box(a*R,h1-.03,b*R,W,.06,W,plank,{shade:.92});y.lump(a*(R+.2),h1-.02,b*(R+.2),.34,.07,.3,k%3);
     for(const e of [.5,.98]){y.box(a*R,h1+e,b*(R+W/2-.02),W,.04,.04,steel);y.box(a*(R+W/2-.02),h1+e,b*R,.04,.04,W,steel);}}
   }
   // Deck, open over the last flight, its railing and the cabin up to the sills.
   const L1=R-W/2-.1;
   for(let i=0;i<20;i++){const u=-D+.2125+i*.425,hole=u>L1;const c=0x8a674c,sh=.84+.05*((i*7)%4);
    if(hole)for(const m of [-1,1])y.box(u,H-.04,m*(L1+(D-L1)/2),.4,.08,D-L1,c,{shade:sh});else y.box(u,H-.04,0,.4,.08,D*2,c,{shade:sh});}
   for(const m of [-1,1]){y.box(0,H-.17,m*(D-.1),D*2,.2,.14,wood);y.box(m*(D-.1),H-.17,0,.14,.2,D*2,wood);
    for(const e of [.5,1]){y.box(0,H+e,m*(D-.06),D*2,.06,.07,wood);y.box(m*(D-.06),H+e,0,.07,.06,D*2,wood);}
    for(let i=-4;i<=4;i++){y.box(i*1.04,H+.5,m*(D-.06),.07,1,.07,wood);y.box(m*(D-.06),H+.5,i*1.04,.07,1,.07,wood);}
    y.lump(m*3.5,H,-3.2,.5,.12,.6,1);}
   y.lump(-3.4,H,1.4,.45,.14,1.3,2);
   for(const e of [.5,1])y.box(L1-.02,H+e,-.3,.05,.05,L1*2-1,steel); // rail beside the stairwell
   const wall=0x5f7466;y.box(0,H+.5,-C,C*2,1,.1,wall);y.box(-C,H+.5,0,.1,1,C*2,wall);y.box(C,H+.5,0,.1,1,C*2,wall);for(const m of [-1,1])y.box(m*1.5,H+.5,C,1.7,1,.1,wall);
   y.box(.2,H+.02,0,2.4,.02,2.2,0x7a2f28);
   // What the ranger left: map table, bunk, stove, radio and the fire finder.
   y.box(-1.35,H+.74,-1.75,1.5,.06,.7,wood);for(const m of [-2,-.7])y.box(m,H+.36,-1.75,.07,.72,.6,wood);y.box(-1.5,H+.78,-1.7,.8,.01,.5,0xcfc4a2);y.box(-.85,H+.92,-1.85,.4,.28,.28,0x39423c);
   y.box(1.55,H+.3,-1.05,.86,.12,1.86,wood);y.box(1.55,H+.42,-1.05,.82,.14,1.8,0x59664c);y.box(1.55,H+.53,-1.75,.6,.12,.36,0xd9d4c4);y.box(1.5,H+.52,-.6,.84,.05,.9,0x7a3b32);
   y.cyl(-1.75,H,1.2,.27,.25,.62,dark,10);y.cyl(-1.75,H+.62,1.2,.08,.08,2.6,dark,8);
   y.cyl(0,H,-.15,.16,.12,.86,steel,8);y.cyl(0,H+.86,-.15,.3,.3,.05,0xb98a2c,16);y.tube([-.3,H+.98,-.15],[.3,H+.98,-.15],.02,.02,0xb98a2c,5);
   y.box(.9,H+.3,1.7,.6,.6,.45,0x5a6a3e);
  });
  const top=bake(y=>{
   for(const a of [-1,1])for(const b of [-1,1])y.box(a*C,H+1.4,b*C,.14,2.8,.14,wood);
   const pane=0x15202b;
   for(const m of [-1,1]){y.box(m*C,H+1.7,0,.04,1.3,C*2-.2,pane);if(m<0)y.box(0,H+1.7,-C,C*2-.2,1.3,.04,pane);else for(const e of [-1,1])y.box(e*1.5,H+1.7,C,1.6,1.3,.04,pane);
    for(let i=-1;i<=1;i++){y.box(m*(C+.03),H+1.7,i*1.15,.06,1.3,.06,wood);if(m<0||i)y.box(i*1.15,H+1.7,m*(C+.03),.06,1.3,.06,wood);}
    y.box(0,H+2.45,m*C,C*2,.25,.12,0x5f7466);y.box(m*C,H+2.45,0,.12,.25,C*2,0x5f7466);}
   y.box(0,H+2.66,0,6.4,.14,6.4,0x3b3533);
   y.root.makeRotationY(PI/4);y.cyl(0,H+2.73,0,4.5,.2,1.5,0x3b3533,4);y.cyl(0,H+2.86,0,4.35,.25,1.5,snow,4);y.root.identity();
   y.cyl(-1.75,H+2.6,1.2,.09,.09,1.7,dark,8);y.tube([0,H+4.1,0],[0,H+6.9,0],.035,.02,steel,5);
   for(let i=0;i<9;i++)y.cyl(-3+i*.72+rnd(-.1,.1),H+2.3,3.16,.004,.035,rnd(.18,.36),0xcfe4f2,5);
  });
  this.put(g,x,z,0,y0).userData.reach=46;this.put(top,x,z,0,y0).userData.reach=46;
  for(const a of [-1,1])for(const b of [-1,1]){this.solid(x+a*(R+W/2+.06),z+b*(R+W/2+.06),.2,.2);this.solid(x+a*2.62,z+b*2.62,.14,.14);}
  {const i=R-W/2,k=.55/RISE,m=2.2/RISE;this.solid(x+i-(k+m)*i,z+R,(m-k)*i,W/2);} // under the first flight
  this.perches.push({x,z,r:D,floor:y0+H,top,name:'Lookout Hill',stairs});
  return stairs;
 };

 // ---------- Blocked motorway tunnel ----------
 // Local frame: +v out of the mouth, u across. yaw 0 opens south, PI/2 east.
 P.tunnel=function({x,z,yaw,depth,name},{bake,textPlane}){
  const s=Math.round(sin(yaw)),c=Math.round(cos(yaw)),L=depth/2,HW=15,to=(u,v)=>[u*c+v*s,-u*s+v*c],turn=y=>y.root.makeRotationY(yaw);
  const noise=(u,v)=>valueNoise(u/9+x*.01,v/9+z*.01,1)*.62+valueNoise(u/3.4+x*.02,v/3.4,2)*.38;
  // The mountain over the tube: flat facets, snow where they lie, rock where they stand.
  const tall=(u,w)=>{const a=1-smooth(19,50,abs(u)+3*(noise(u*.6,w)-.5));return -1.2+a*(12.4+15*smooth(2,44,w)+7*(noise(u,w)-.5)*smooth(0,9,w)+1.4*noise(u*2,w*2));};
  const hill=()=>{
   const parts=[[],[]],step=2.6,nu=40,nw=25,pt=(i,k)=>{const u=(i-nu/2)*step,w=k*step,j=k?.9:0;return [u+(noise(u*3,w*3+5)-.5)*j*2,tall(u,w),L-w+(noise(u*3+9,w*3)-.5)*j*2];};
   const tri=(a,b,d)=>{const e=[0,1,2].map(q=>b[q]-a[q]),f=[0,1,2].map(q=>d[q]-a[q]),n=[e[1]*f[2]-e[2]*f[1],e[2]*f[0]-e[0]*f[2],e[0]*f[1]-e[1]*f[0]],l=hypot(...n)||1;
    if(max(a[1],b[1],d[1])<-1)return;parts[n[1]/l>.74?1:0].push([a,b,d,n.map(q=>q/l)]);};
   for(let k=0;k<nw;k++)for(let i=0;i<nu;i++){const a=pt(i,k),b=pt(i+1,k),d=pt(i,k+1),e=pt(i+1,k+1);tri(a,b,d);tri(b,e,d);}
   // The cliff beside and above the mouth.
   for(let i=0;i<nu;i++){const a=pt(i,0),b=pt(i+1,0),m=abs((i+.5-nu/2)*step)<19.5?10.4:-1.4;if(max(a[1],b[1])<m)continue;
    const o=rnd(.2,1.6),p=[(a[0]+b[0])/2,(max(a[1],m)+m)/2,L+(m>0?.2:o)];const A=[a[0],m,L],B=[b[0],m,L];tri(A,B,p);tri(B,b,p);tri(b,a,p);tri(a,A,p);}
   // Snow lies soft over the edges, rock stays broken.
   const soft=([u,,v])=>{const w=L-v,e=1.3,a=(tall(u-e,w)-tall(u+e,w))/(2*e),b=(tall(u,w+e)-tall(u,max(0,w-e)))/(e+min(e,w)),l=hypot(a,1,b);return [a/l,1/l,b/l];};
   return parts.map((list,k)=>{const p=new Float32Array(list.length*9),n=new Float32Array(list.length*9);list.forEach(([a,b,d,m],i)=>{p.set([...a,...b,...d],i*9);n.set(k?[a,b,d].flatMap(soft):[...m,...m,...m],i*9);});return {p,n};});
  };
  const mouth=y=>{
   const h=11.2;
   for(const m of [-1,1])y.box(m*17,h/2,L-.7,5.4,h,1.6,concrete);y.box(0,3.3,L-.7,2.3,6.6,1.6,concrete);
   y.box(0,8.85,L-.7,30,4.7,1.6,concrete);y.box(0,11.35,L-.5,40.2,.5,2.3,concrete,{shade:.85});y.lump(-8,11.5,L-.4,11,.55,1.1,1);y.lump(10,11.5,L-.4,9.5,.5,1.1,2);
   // A real tube behind each mouth, deeper than the eye can follow it down: walls
   // with a dirty band, a kerb, cable tray and dead lamps, darker with every metre.
   for(const m of [-1,1]){const c=m*7.7,D=15,N=6,d=D/N;
    for(let k=0;k<N;k++){const w=L-.9-d*(k+.5),t=[.62,.4,.24,.13,.06,.03][k],len=d+.02;
     for(const e of [-1,1]){y.box(c+e*6.72,3.4,w,.3,7,len,concrete,{shade:t});y.box(c+e*6.55,.75,w,.04,1.3,len,0x4a4540,{shade:t});y.box(c+e*6.3,.16,w,.55,.3,len,concrete,{shade:t*.8});y.box(c+e*6.45,5.1,w,.3,.1,len,steel,{shade:t});}
     y.box(c,6.72,w,13.6,.3,len,concrete,{shade:t*.6});y.box(c,.125,w,13.2,.03,len,0x2a2c2e,{shade:t*1.2});
     if(k<4)y.box(c,.145,w,.14,.02,1.3,0x9a7a2c,{shade:t});
     if(k<4)y.box(c,6.5,w,.35,.12,1.2,0x8d9499,{shade:t});}
    y.box(c,3.3,L-.9-D,13.8,7,.2,0x030406);
    y.lump(c-3,.1,L-1.2,2.6,.16,1.5,0);y.lump(c+3.4,.1,L-1.5,2.9,.13,1.9,1);
    y.box(m*7.7,6.62,L+.12,13.4,.32,.3,concrete,{shade:.78});for(const e of [-1,1])y.box(m*7.7+e*6.5,3.3,L+.12,.32,6.6,.3,concrete,{shade:.78});
    y.box(m*7.7,6.9,L+.35,3,.75,.3,dark);y.box(m*1.15,3,L+.14,.12,6,.1,0x5b5e60);
    for(const e of [-3.1,3.1]){y.box(m*7.7+e,6.1,L+.3,.62,.62,.3,dark);for(const r of [-1,1])y.box(m*7.7+e,6.1,L+.47,.6,.09,.03,0x4a1512,{roll:r*PI/4});}}
   for(let i=0;i<26;i++){const u=rnd(-14,14);if(abs(u)>1.4)y.cyl(u,6.5-rnd(.3,1.1),L+.05,.006,.06,rnd(.4,1.1),0xcfe4f2,5);}
   for(let i=0;i<16;i++)y.box(rnd(-19,19),rnd(7.2,10.6),L+.115,rnd(.12,.4),rnd(1,2.6),.02,0x5f6264,{shade:rnd(.7,1)});
  };
  const outside=bake(y=>{
   turn(y);mouth(y);const [a,b]=hill();y.piece(a,0,0,0,1,1,1,rock);y.piece(b,0,0,0,1,1,1,snow);
   for(let i=0;i<26;i++){const u=rnd(-46,46);if(abs(u)<20.5)continue;const r=rnd(.5,1.9);const q=L+rnd(.4,3.4);if(r>.6){const [a,b]=to(u,q);this.solid(x+a,z+b,r*.85,r*.85);}y.geo(chunkOf(),u,.1,q,r,r*.7,r*.85,rock,{yaw:rnd(0,6),shade:rnd(.75,1.1)});y.lump(u,.1+r*.45,L+1.8,r*.7,r*.25,r*.6,i%3);}
  });
  const title=textPlane(name.toUpperCase(),15,1.15,{bg:'#74777a',fg:'#25282b',size:.66,glow:.3}),shut=textPlane('TUNNEL CLOSED · TURN AROUND',5.6,.8,{bg:'#0c0f12',fg:'#6b5428',size:.42,glow:.3});
  {const [a,b]=to(0,L+.13);title.position.set(a,9.3,b);title.rotation.y=yaw;outside.add(title);const [d,e]=to(7.7,L+.52);shut.position.set(d,6.9,e);shut.rotation.y=yaw;outside.add(shut);}
  const g=this.put(outside,x,z);g.userData.reach=78;
  // Scenery only: the queue vanishes in the dark, the mouth is shut for everybody.
  {const [a,b]=to(0,-1);this.solid(x+a,z+b,s?L:19.6,s?19.6:L).tall=3;}
  for(const m of [-1,1]){const [a,b]=to(m*34,L-18);this.solid(x+a,z+b,s?18:15,s?15:18);}
  return g;
 };

 // ---------- The army closed the county ----------
 P.borders=function(yard,kit){
  const at=(x,z,yaw=0,dy=0)=>yard.at(x,ground(x,z)+dy,z,yaw),{tent,barrier,textPlane,spots,block}=kit;
  this.tunnel({x:404.1,z:-982,yaw:0,depth:29,name:'Cape Haven Tunnel'},kit);
  this.tunnel({x:-1375.6,z:420,yaw:PI/2,depth:22,name:'Moose Ridge Tunnel'},kit);
  spots.push(['Cape-Haven-Tunnel',404,-960,24],['Moose-Ridge-Tunnel',-1358,420,22]);
  // Route 9: barriers, tank traps, wire and a wall of containers.
  const road=Roads.byName('Route 9');let post=null;
  Roads.walk(road,1,(x,z,yaw)=>{if(!post&&z>958)post={x,z,yaw};},road.len-140);
  if(post){
   const {x,z,yaw}=post,q=(u,w)=>[x+cos(yaw)*u+sin(yaw)*w,z-sin(yaw)*u+cos(yaw)*w],put=(u,w,a=0,dy=0)=>{const [a1,b1]=q(u,w);return at(a1,b1,yaw+a,dy);};
   const wall=(u,w,a,len,hw,low)=>{const [a1,b1]=q(u,w);for(const o of block(this,a1,b1,yaw+a,len,hw))if(low)o.low=low;};
   for(const [w,us] of [[-14,[-3.4,.4]],[-7,[3.4,-.4]]])for(const u of us){barrier(put(u,w,PI/2),3.6);wall(u,w,PI/2,3.6,.34,.85);}
   for(let i=-3;i<=3;i++){ // tank traps
    const y=put(i*2.1,1.5+(i%2),i*.7);for(const [a,b] of [[.62,0],[-.62,.9],[.5,1.9]])y.tube([-.75*cos(b),.02,-.75*sin(b)],[.75*cos(b),1.15+a*.1,.75*sin(b)],.1,.1,0x4a3228,4);
    y.lump(0,0,0,.7,.16,.6,1);const [a1,b1]=q(i*2.1,1.5+(i%2));this.solid(a1,b1,.55,.55).low=1.1;}
   for(let i=-14;i<=14;i++){const y=put(i*.62,6.2);y.tube([-.3,.05,-.36],[0,.86,0],.026,.026,0x5b6063,3);y.tube([0,.86,0],[.3,.05,.36],.026,.026,0x5b6063,3);y.tube([.3,.05,-.36],[0,.86,0],.026,.026,0x5b6063,3);}
   wall(0,6.2,PI/2,17.6,.35);
   const boxes=[0x7a3b32,0x35566e,0x5a6a3e,0x8a6a3a];
   for(const [u,w,h,k] of [[-9.4,13,0,0],[-3.1,13.2,0,1],[3.2,13,0,2],[9.5,13.2,0,3],[-6.2,13.1,2.5,2],[.2,13,2.5,0],[6.5,13.1,2.5,1]]){
    const y=put(u,w,rnd(-.03,.03)),c=boxes[k];y.layer=10;y.box(0,h+1.25,0,5.94,2.3,2.32,c);
    // Frame, corner castings and the doors with their locking bars.
    y.layer=0;for(const a of [-1,1])for(const b of [-1,1]){y.box(a*2.97,h+1.25,b*1.14,.16,2.5,.16,c,{shade:.82});for(const e of [.06,2.44])y.box(a*2.98,h+e,b*1.15,.2,.13,.18,c,{shade:.6});}
    for(const b of [-1,1])for(const e of [.08,2.42])y.box(0,h+e,b*1.15,5.9,.14,.14,c,{shade:.78});
    for(const a of [-1,1]){for(const e of [.08,2.42])y.box(a*2.98,h+e,0,.14,.14,2.3,c,{shade:.78});}
    y.box(3,h+1.25,0,.03,2.3,.04,0x15181a);for(const b of [-.85,-.3,.3,.85]){y.tube([3.05,h+.15,b],[3.05,h+2.35,b],.025,.025,0x9aa0a4,5);y.box(3.07,h+1.05,b+.1,.03,.04,.26,0x9aa0a4);}
    y.layer=null;
    if(h||abs(u)>8)y.lump(0,h+2.45,0,2.9,.3,1.1,k%3);if(!h)wall(u,w,PI/2,6.1,1.25);}
   for(const m of [-1,1]){const y=put(m*7.6,-2);for(let r=0;r<3;r++)for(let i=0;i<5-r;i++)y.ball((i-(4-r)/2)*.62,.16+r*.27,0,.36,.17,.24,0x8c8268,{shade:.8+.05*((i+r)%4)});y.lump(0,.82,0,.9,.1,.2,0);wall(m*7.6,-2,PI/2,3.2,.3,.95);}
   {const [a1,b1]=q(-11.5,-9);if(this.valid(a1,b1,3)){tent(at(a1,b1,yaw+.2));this.solid(a1,b1,2.9,3.1);this.stash(...q(-7.6,-8.5));}}
   for(const [m,t,u] of [[-1,'MILITARY ZONE','KEEP OUT'],[1,'ROAD CLOSED','SHOOT ON SIGHT']]){const [a1,b1]=q(m*6.8,-17);this.sign(t,u,a1,b1,yaw+PI);}
   if(this.lot&&Autos.D.humvee)for(const [n,u,w,a] of [['humvee',5.2,-11.5,1.9],['army',10.6,-6,.2]]){const [a1,b1]=q(u,w),D=Autos.D[n];if(this.valid(a1,b1,D.hw)){this.lot.add(n,a1,b1,yaw+a,{snow:.9});block(this,a1,b1,yaw+a,2*D.hl-.2,D.hw);}}
   spots.push(['Straßensperre Süd',x,z-6,22]);this.southPost=post;
  }
  // Railway: buried at both ends.
  const slide=(x,z,yaw)=>{
   for(let i=0;i<64;i++){const u=rnd(-11,11),w=rnd(-1,1)*(5.5-abs(u)*.3),r=rnd(.5,1.7),a=x+cos(yaw)*u+sin(yaw)*w,b=z-sin(yaw)*u+cos(yaw)*w,h=max(0,1.9-abs(u)*.16-abs(w)*.25)*rnd(.3,1);
    const y=at(a,b,rnd(0,6),h);y.geo(chunkOf(),0,.1,0,r,r*.75,r*.9,rock,{pitch:rnd(-.4,.4),shade:rnd(.7,1.1)});if(r>.6)this.solid(a,b,r*.8,r*.8);if(i%2)y.lump(0,r*.45,0,r*.75,r*.3,r*.65,i%3);}
   for(const u of [-8,-4,0,4,8])this.solid(x+cos(yaw)*u,z-sin(yaw)*u,2.6,2.6);
  };
  slide(-1336,-990,0);slide(-1336,-998,.3);{const p=RAIL.find(p=>p.x<-1372);if(p)slide(p.x,p.z,p.yaw);}
  // The fence of the closed zone runs along all three land borders.
  const E=3.4,edge=[];
  for(let x=WORLD.x0+E;x<505;x+=7.5)for(const z of [WORLD.z0+E,WORLD.z1-E])edge.push([x,z,x+7.5,z]);
  for(let z=WORLD.z0+E;z<WORLD.z1-E-7;z+=7.5)edge.push([WORLD.x0+E,z,WORLD.x0+E,z+7.5]);
  const clear=(x,z)=>roadDist(x,z)>15&&bank(x,z)>5&&seaDist(x,z)>14&&(x>-1285||railAt(x,z).d>13)&&!(abs(x-404)<52&&z<-930)&&!(abs(z-420)<52&&x<-1330);
  edge.forEach(([ax,az,bx,bz],i)=>{
   if(!clear(ax,az)||!clear(bx,bz)||!this.valid((ax+bx)/2,(az+bz)/2,.4)&&i%3===0)return;
   const y=at(ax,az),h=ground(bx,bz)-ground(ax,az),dx=bx-ax,dz=bz-az;
   y.tube([0,-.4,0],[0,2.7,0],.06,.05,0x6d767c,5);y.tube([0,2.7,0],[dx?0:.35,3.05,dx?(az>0?-.35:.35):0],.035,.03,0x6d767c,4);
   for(const e of [.15,.95,1.75,2.6])y.tube([0,e,0],[dx,h+e,dz],.016,.016,0x8d9499,3);
   for(const [e,f] of [[.15,2.6],[2.6,.15]])y.tube([0,e,0],[dx,h+f,dz],.011,.011,0x8d9499,3);
   if(i%6===0){y.box(dx/2,h/2+1.5,dz/2,dx?1.1:.05,.75,dx?.05:1.1,0xd9b23a);y.box(dx/2+(dx?0:.03),h/2+1.62,dz/2+(dx?.03:0),dx?.8:.03,.16,dx?.03:.8,0x1c1e20);y.box(dx/2+(dx?0:.03),h/2+1.36,dz/2+(dx?.03:0),dx?.6:.03,.1,dx?.03:.6,0x8a1f16);}
   this.solid((ax+bx)/2,(az+bz)/2,dx/2||.1,dz/2||.1);
  });
  // Boulders where the mountains are steep.
  this.boulders=0;
  for(let x=WORLD.x0+9;x<500;x+=8)for(let z=WORLD.z0+9;z<WORLD.z1-9;z+=8){
   const a=x+7*Props.hash(x*.31,z*.17),b=z+7*Props.hash(z*.23,x*.41),k=Props.hash(x*.13,z*.77);
   const g=hypot(ground(a+2,b)-ground(a-2,b),ground(a,b+2)-ground(a,b-2))/4;
   if(g<.46||k>.12+g*.5||roadDist(a,b)<9||this.onSite(a,b)||!this.valid(a,b,1.7)||this.items.some(d=>abs(d.x-a)<2.4&&abs(d.z-b)<2.4))continue;
   this.boulders++;if(g<.6||k>.3||!this.valid(a,b,3.4)||roadDist(a,b)<13||this.items.some(d=>abs(d.x-a)<6&&abs(d.z-b)<6)){this.plant(6,a,b,1.31+1.1*Props.hash(a,b),k*50);continue;}
   // Outcrops: a few broken blocks leaning into the slope.
   const y=at(a,b,.785+rnd(-.5,.5)),S=rnd(1,2.1);
   for(let i=0,n=3+floor(rnd(0,3));i<n;i++){const r=S*rnd(.55,1.15),u=rnd(-1.5,1.5)*S,h=rnd(-.35,.45)*S-(i?0:.1),w=rnd(-.9,.5)*S;
    y.geo(chunkOf(),u,h,w,r*1.15,r*.95,r*.9,0x5b5d60,{yaw:rnd(0,6),pitch:rnd(-.4,.4),roll:rnd(-.4,.4),shade:rnd(.7,1.08)});{const e=y.root?.elements;if(e){const px=a+e[0]*u+e[8]*w,pz=b+e[2]*u+e[10]*w;this.solid(px,pz,r*.9,r*.9);}}y.lump(u,h+r*.62,w-.1*r,r*.82,r*.34,r*.66,i%3,{coarse:true});}
  }
  const t=this.perches[0];if(t?.stairs)this.cache(t.x-1.2,t.z+.9,t.floor);
 };
})();
