'use strict';
// Road network of Oak County, the single source of truth for every system.
// Roads are chains of straights and arcs (corner points with a radius), cut
// into short segments. A 2 m cell table names the four nearest segments, and
// both Roads.at() here and road()/roadAt() in the terrain shader measure the
// distance to exactly those, so wheels, feet, snow and markings agree.
//
// Distances are "effective": metres from the centre of an ordinary 8.4 m
// street. Wider roads subtract their extra half width, forest tracks add it,
// so one set of thresholds (4.4 asphalt edge, 5.04 ridge, 5.4 deep snow) fits
// all classes. Class 0 street, 1 highway, 2 forest track, 3 motorway ramp,
// 4 paved area. The highway is a dual carriageway on an embankment: 2 m of
// median to each side of the centre line, two lanes, a hard shoulder up to
// 12.8 m (see HWY). Streets reach it over ramps built by interchange().
const WORLD={x0:-1387,z0:-997,z1:997,fx:-1424,fz:-1024,size:2048};
const Roads=(()=>{
 const {hypot,min,max,abs,floor,PI}=Math;
 const REACH=22,FAR=40,CELL=2,N=WORLD.size/CELL,EXTRA=[0,8.6,-2,-1.2,0];
 const HWY={median:2,lanes:[4.75,8.45],shoulder:11.5,edge:12.8,rise:2};
 const list=[],segs=[],areas=[];
 const byName=name=>list.find(r=>r.name===name);
 // Nearest point on a road's polyline.
 function project(road,x,z){
  let best=null,bd=1e9;
  const p=road.path;
  for(let i=0;i+1<p.length;i++){
   const [ax,az]=p[i],dx=p[i+1][0]-ax,dz=p[i+1][1]-az,l=dx*dx+dz*dz;
   const u=l?max(0,min(1,((x-ax)*dx+(z-az)*dz)/l)):0,qx=ax+dx*u,qz=az+dz*u,d=hypot(x-qx,z-qz);
   if(d<bd){bd=d;best=[qx,qz];}
  }
  return best;
 }
 // Corner points [x,z,radius] to a smooth chain of points about 6 m apart.
 function trace(pts,closed){
  const out=[],push=(x,z)=>{const l=out[out.length-1];if(!l||hypot(l[0]-x,l[1]-z)>.05)out.push([x,z]);};
  const line=(x,z)=>{
   const l=out[out.length-1],n=max(1,Math.ceil(hypot(x-l[0],z-l[1])/8));
   for(let i=1;i<=n;i++)push(l[0]+(x-l[0])*i/n,l[1]+(z-l[1])*i/n);
  };
  push(pts[0][0],pts[0][1]);
  for(let i=1;i<pts.length-1;i++){
   const [ax,az]=pts[i-1],[x,z,r=90]=pts[i],[bx,bz]=pts[i+1];
   const la=hypot(ax-x,az-z),lb=hypot(bx-x,bz-z),ux=(ax-x)/la,uz=(az-z)/la,vx=(bx-x)/lb,vz=(bz-z)/lb;
   const ang=Math.acos(max(-1,min(1,ux*vx+uz*vz))),turn=PI-ang;
   if(turn<.01){line(x,z);continue;}
   // The arc may use at most just under half of each neighbouring straight.
   const end=(j,l)=>j===0||j===pts.length-1?l*.95:l*.49;
   const t=min(r*Math.tan(turn/2),end(i-1,la),end(i+1,lb)),R=t/Math.tan(turn/2);
   line(x+ux*t,z+uz*t);
   const h=R/Math.cos(turn/2),ml=hypot(ux+vx,uz+vz),cx=x+(ux+vx)/ml*h,cz=z+(uz+vz)/ml*h;
   const a0=Math.atan2(z+uz*t-cz,x+ux*t-cx);let da=Math.atan2(z+vz*t-cz,x+vx*t-cx)-a0;
   da=Math.atan2(Math.sin(da),Math.cos(da));
   const n=max(2,Math.ceil(abs(da)*R/min(6,R*.12)));
   for(let k=1;k<=n;k++)push(cx+R*Math.cos(a0+da*k/n),cz+R*Math.sin(a0+da*k/n));
  }
  const e=pts[pts.length-1];line(e[0],e[1]);
  return out;
 }
 // from/to: names of the roads the ends meet; the end points snap to them.
 function add(name,cls,pts,{from,to}={}){
  pts=pts.map(p=>p.slice());
  if(from)[pts[0][0],pts[0][1]]=project(byName(from),...pts[0]);
  const e=pts[pts.length-1];
  if(to)[e[0],e[1]]=project(byName(to),...e);
  const road={name,cls,id:list.length+1,path:trace(pts),len:0};
  if(cls===0){if(from===I95)exits.push({road,end:0});if(to===I95)exits.push({road,end:1});}
  list.push(road);return road;
 }
 // Position on a road t metres from its start.
 function pointAt(road,t){
  const p=road.path;let base=0;
  for(let i=0;i+1<p.length;i++){
   const dx=p[i+1][0]-p[i][0],dz=p[i+1][1]-p[i][1],l=hypot(dx,dz);
   if(t<=base+l||i+2===p.length){const u=(t-base)/l;return {x:p[i][0]+dx*u,z:p[i][1]+dz*u,yaw:Math.atan2(dx,dz)};}
   base+=l;
  }
 }
 // Metres along a road of the point nearest to (x,z).
 function along(road,x,z){
  const p=road.path;let base=0,best=0,bd=1e9;
  for(let i=0;i+1<p.length;i++){
   const dx=p[i+1][0]-p[i][0],dz=p[i+1][1]-p[i][1],l=hypot(dx,dz),u=max(0,min(1,((x-p[i][0])*dx+(z-p[i][1])*dz)/(l*l))),d=hypot(x-p[i][0]-dx*u,z-p[i][1]-dz*u);
   if(d<bd){bd=d;best=base+u*l;}
   base+=l;
  }
  return best;
 }
 const exits=[],interchanges=[];
 // Replace the T junctions of the streets with the interstate by a pair of
 // ramps each: the street ends well before the embankment and forks; both
 // arms swing round and run beside the shoulder before they merge.
 function interchange(){
  const hw=byName(I95);
  for(const e of exits){
   const p=e.road.path,q=e.end?p[p.length-1]:p[0],b=e.end?p[p.length-4]:p[3];
   e.t=along(hw,q[0],q[1]);const c=pointAt(hw,e.t);
   e.side=Math.sign((b[0]-c.x)*Math.cos(c.yaw)-(b[1]-c.z)*Math.sin(c.yaw))||1;
  }
  for(const e of exits){
   const {road}=e,p=e.end?road.path.slice():road.path.slice().reverse();
   // Room along the highway until the neighbouring interchange on this side.
   const room=d=>min(118,...exits.filter(o=>o!==e&&o.side===e.side&&(o.t-e.t)*d>0).map(o=>abs(o.t-e.t)/2-7));
   const reach=[-1,1].map(room),cut=min(62,max(40,min(...reach)*.75));
   let left=cut;
   while(p.length>2){
    const a=p[p.length-2],z=p[p.length-1],l=hypot(z[0]-a[0],z[1]-a[1]);
    if(l>left+.5){p[p.length-1]=[z[0]+(a[0]-z[0])*left/l,z[1]+(a[1]-z[1])*left/l];break;}
    left-=l;p.pop();
   }
   const J=p[p.length-1],K=p[p.length-2],hl=hypot(J[0]-K[0],J[1]-K[1]),ux=(J[0]-K[0])/hl,uz=(J[1]-K[1])/hl;
   road.path=e.end?p:p.reverse();
   const at=(t,off)=>{const c=pointAt(hw,t);return [c.x+Math.cos(c.yaw)*off*e.side,c.z-Math.sin(c.yaw)*off*e.side,c.yaw];};
   const mouth={road,t:e.t,side:e.side,J,yaw:Math.atan2(ux,uz),ramps:[]};
   [-1,1].forEach((d,i)=>{
    const R=reach[i],t1=e.t+d*R*.52,[x1,z1,yaw]=at(t1,16.4);
    if(R<34)return;
    const m=hypot(x1-J[0],z1-J[1])*1.05,vx=Math.sin(yaw)*d,vz=Math.cos(yaw)*d,path=[];
    for(let k=0;k<=14;k++){ // Hermite curve from the fork to the parallel lane
     const u=k/14,h1=2*u*u*u-3*u*u+1,h2=u*u*u-2*u*u+u,h3=1-h1,h4=u*u*u-u*u;
     path.push([J[0]*h1+x1*h3+(ux*h2+vx*h4)*m,J[1]*h1+z1*h3+(uz*h2+vz*h4)*m]);
    }
    for(let k=1;k<=10;k++){const u=k/10;path.push(at(t1+d*R*.48*u,16.4-6*u*u*(3-2*u)).slice(0,2));}
    if(path.some(([x,z])=>wet(x,z)))return;
    // Traffic keeps right: seen from the street, the right-hand arm leads on.
    const ramp={name:road.name+(d>0?' Ramp A':' Ramp B'),cls:3,id:list.length+1,path,len:0,on:(d>0)===(e.side<0),exit:mouth};
    list.push(ramp);mouth.ramps.push(ramp);
   });
   interchanges.push(mouth);
  }
 }
 // River gorge around the interstate bridge: no ramps there.
 const wet=(x,z)=>x>150&&x<262&&z<-560&&z>-720;
 function cutSegments(){
  for(const road of list){
   road.len=0;
   for(let i=0;i+1<road.path.length;i++){
    const [ax,az]=road.path[i],[bx,bz]=road.path[i+1];
    segs.push({ax,az,bx,bz,extra:EXTRA[road.cls],cls:road.cls,road:road.id,t:road.len});
    road.len+=hypot(bx-ax,bz-az);
   }
  }
 }
 // A paved rectangle (car park, mall floor).
 function area(x,z,hw,hd){
  areas.push({x,z,hw,hd});
  segs.push({ax:x,az:z,bx:hw,bz:hd,extra:0,cls:4,road:200+areas.length,t:0});
 }

 const coast=z=>523+Math.sin(z*.021)*14+Math.sin(z*.044)*6;
 const I95='Interstate 95',R9='Route 9',MS='Main Street',RING='Millbrook Ring',NR='North Road',SR='Farm Road';
 // Interstate: from the western county line in a long S over the north and out
 // along the coast. Straight at z = -640, where it bridges the Elk River.
 add(I95,1,[[-1424,420],[-1090,420,200],[-985,30,300],[-1060,-270,260],[-860,-560,240],[-470,-600,300],[-200,-520,300],[60,-640,200],[330,-640,130],[425,-790,150],[400,-1024]]);
 add(RING,0,[[-760,330],[-660,336,60],[-638,430,75],[-680,522,60],[-790,522,75],[-874,450,60],[-852,334,60],[-760,330]]);
 // The old town streets keep their straight middle and bend away outside it.
 add(MS,0,[[coast(0)-1,0],[-620,0,200],[-790,60,200],[-950,20]],{to:I95});
 add(SR,0,[[coast(280)-1,280],[-480,280,150],[-590,325,110],[-650,392]],{to:RING});
 add(NR,0,[[coast(-280)-1,-280],[-490,-280,150],[-600,-322,120],[-790,-300,160],[-910,-335,120],[-1050,-275]],{to:I95});
 add(R9,0,[[-660,505],[-480,650,160],[-250,745,220],[-40,725,150],[60,640,120],[330,640,110],[425,725,90],[440,880,140],[380,1024]],{from:RING});
 add('Birch Lane',0,[[-170,-530],[-170,-470,80],[-82,-385,80],[-82,385,110],[-150,520,110],[-120,640,90],[-135,745]],{from:I95,to:R9});
 add('River Street',0,[[120,-640],[125,-520,110],[82,-400,110],[82,410,110],[112,520,110],[84,640]],{from:I95,to:R9});
 add('Mill Road',0,[[-430,-585],[-440,-480,90],[-370,-385,90],[-370,375,120],[-425,500,120],[-405,680]],{from:I95,to:R9});
 add('Valley Road',0,[[352,-650],[365,-590,60],[365,440,120],[315,550,110],[335,650]],{from:I95,to:R9});
 add('Coast Road',0,[[425,-760],[466,-610,90],[466,480,110],[425,600,110],[425,700]],{from:I95,to:R9});
 // Millbrook: winding streets inside the ring.
 add('Elm Street',0,[[-772,330],[-778,385,40],[-726,430,40],[-772,478,40],[-746,522]],{from:RING,to:RING});
 add('Chapel Street',0,[[-866,410],[-815,398,45],[-756,432,60],[-700,412,45],[-640,425]],{from:RING,to:RING});
 add('Millbrook Exit',0,[[-866,450],[-940,476,60],[-1000,410,60],[-1070,410]],{from:RING,to:I95});
 add('Ridge Road',0,[[-752,40],[-735,125,60],[-805,220,70],[-775,331]],{from:MS,to:RING});
 add('Mall Drive',0,[[-690,20],[-680,-85,70],[-760,-185,80],[-705,-310]],{from:MS,to:NR});
 add('Mall Ramp',0,[[-775,-372],[-842,-385,45],[-842,-480,60],[-800,-560]],{to:I95});
 add('Mall Gate',0,[[-720,-300],[-720,-346]],{from:NR});
 // Loops through the outer woods.
 add('Lake Road',0,[[-1245,420],[-1255,560,90],[-1130,690,120],[-960,640,100],[-850,610,70],[-790,520]],{from:I95,to:RING});
 add('Cemetery Road',0,[[-1010,655],[-935,800,120],[-700,825,150],[-520,745,120],[-462,655]],{from:'Lake Road',to:R9});
 add('Old Logging Loop',0,[[-690,-585],[-680,-710,100],[-765,-830,110],[-620,-920,110],[-400,-860,150],[-250,-700,140],[-235,-530]],{from:I95,to:I95});
 add('West Loop',0,[[-1000,60],[-1130,62,90],[-1255,-60,120],[-1185,-205,100],[-1045,-215]],{from:I95,to:I95});
 add('Oak Lane',0,[[-370,110],[-290,152,60],[-210,88,60],[-150,150,60],[-82,132]],{from:'Mill Road',to:'Birch Lane'});
 add('Hollow Lane',0,[[-370,-150],[-285,-115,60],[-195,-190,60],[-82,-196]],{from:'Mill Road',to:'Birch Lane'});
 // Forest tracks: up to the fire lookout, and one that ends in the trees.
 add('Lookout Trail',2,[[-250,740],[-322,782,30],[-178,826,26],[-306,868,26],[-172,908,24],[-236,930]],{from:R9});
 add('Hunter Trail',2,[[-1045,-305],[-1140,-330,55],[-1185,-450,70],[-1110,-560,60],[-1158,-640]],{from:I95});
 add('Lake Track',2,[[-1200,622],[-1252,628,20],[-1274,640]],{from:'Lake Road'});
 add('Rail Track',2,[[-1240,-70],[-1268,-62,20],[-1304,-52]],{from:'West Loop'});
 interchange();cutSegments();
 area(-720,-379,55,34.5); // mall car park
 area(-720,-447,50,34);   // mall floor
 area(-1195,-668,5,4);    // bunker floor

 // Cell table: up to four nearest segments per 2 m cell (0 = none).
 const cells=new Uint16Array(N*N*4),near=new Float32Array(N*N*4).fill(1e9);
 // Effective, unclamped distance to a segment; negative inside a wide road.
 function reach(s,x,z){
  if(s.cls===4){
   const dx=abs(x-s.ax)-s.bx,dz=abs(z-s.az)-s.bz;
   return 4.2+hypot(max(dx,0),max(dz,0))+min(max(dx,dz),0);
  }
  const dx=s.bx-s.ax,dz=s.bz-s.az,u=max(0,min(1,((x-s.ax)*dx+(z-s.az)*dz)/(dx*dx+dz*dz)));
  return hypot(x-s.ax-dx*u,z-s.az-dz*u)-s.extra;
 }
 segs.forEach((s,id)=>{
  const R=REACH+s.extra+2,box=s.cls===4;
  const x0=box?s.ax-s.bx:min(s.ax,s.bx),x1=box?s.ax+s.bx:max(s.ax,s.bx),z0=box?s.az-s.bz:min(s.az,s.bz),z1=box?s.az+s.bz:max(s.az,s.bz);
  const ix=(v,o)=>max(0,min(N-1,floor((v-o)/CELL)));
  for(let j=ix(z0-R,WORLD.fz);j<=ix(z1+R,WORLD.fz);j++)for(let i=ix(x0-R,WORLD.fx);i<=ix(x1+R,WORLD.fx);i++){
   const d=reach(s,WORLD.fx+(i+.5)*CELL,WORLD.fz+(j+.5)*CELL);
   if(d>REACH)continue;
   let k=(j*N+i)*4,e=k+3;
   if(d>=near[e])continue;
   while(e>k&&near[e-1]>d){near[e]=near[e-1];cells[e]=cells[e-1];e--;}
   near[e]=d;cells[e]=id+1;
  }
 });
 const cellAt=(x,z)=>{
  const i=floor((x-WORLD.fx)/CELL),j=floor((z-WORLD.fz)/CELL);
  return i<0||j<0||i>=N||j>=N?-1:(j*N+i)*4;
 };
 function dist(x,z){
  const k=cellAt(x,z);if(k<0||!cells[k])return FAR;
  let d=FAR;
  for(let i=k;i<k+4&&cells[i];i++)d=min(d,reach(segs[cells[i]-1],x,z));
  return max(0,d);
 }
 // Nearest segment with its road, or null far from any.
 function at(x,z){
  const k=cellAt(x,z);if(k<0||!cells[k])return null;
  let d=1e9,seg=null;
  for(let i=k;i<k+4&&cells[i];i++){const s=segs[cells[i]-1],e=reach(s,x,z);if(e<d){d=e;seg=s;}}
  return {d:max(0,d),seg,road:list[seg.road-1]||null};
 }
 // Height of the interstate's embankment at (x,z): full below the lanes, then
 // a snowy slope. It runs out before the river bridge. Baked on the 2 m grid.
 const bank=new Float32Array(N*N);
 {
  const hw=byName(I95),R=34,soft=(a,b,x)=>{const k=max(0,min(1,(x-a)/(b-a)));return k*k*(3-2*k);},far=new Float32Array(N*N).fill(99);
  for(const s of segs)if(s.road===hw.id){
   const dx=s.bx-s.ax,dz=s.bz-s.az,l=dx*dx+dz*dz;
   for(let j=max(0,floor((min(s.az,s.bz)-R-WORLD.fz)/CELL));j<=min(N-1,floor((max(s.az,s.bz)+R-WORLD.fz)/CELL));j++)
    for(let i=max(0,floor((min(s.ax,s.bx)-R-WORLD.fx)/CELL));i<=min(N-1,floor((max(s.ax,s.bx)+R-WORLD.fx)/CELL));i++){
     const x=WORLD.fx+i*CELL,z=WORLD.fz+j*CELL,u=max(0,min(1,((x-s.ax)*dx+(z-s.az)*dz)/l));
     far[j*N+i]=min(far[j*N+i],hypot(x-s.ax-dx*u,z-s.az-dz*u));
    }
  }
  for(let k=0;k<far.length;k++)if(far[k]<31)bank[k]=HWY.rise*(1-soft(15.8,31,far[k]))*soft(52,118,abs(WORLD.fx+k%N*CELL-203));
 }
 function rise(x,z){
  const q=(x-WORLD.fx)/CELL,r=(z-WORLD.fz)/CELL,i=floor(q),j=floor(r);
  if(i<0||j<0||i>=N-1||j>=N-1)return 0;
  const k=j*N+i,u=q-i,w=r-j;
  return (bank[k]*(1-u)+bank[k+1]*u)*(1-w)+(bank[k+N]*(1-u)+bank[k+N+1]*u)*w;
 }
 // Visit points every `step` metres: fn(x,z,yaw,t); yaw 0 looks south (+z).
 function walk(road,step,fn,t0=0,t1=road.len){
  let i=0,base=0;const p=road.path;
  for(let t=t0;t<=t1;t+=typeof step==='function'?step():step){
   let l;
   while(i+2<p.length&&t>base+(l=hypot(p[i+1][0]-p[i][0],p[i+1][1]-p[i][1]))){base+=l;i++;}
   const [ax,az]=p[i],[bx,bz]=p[i+1],n=hypot(bx-ax,bz-az),u=min(1,(t-base)/n);
   fn(ax+(bx-ax)*u,az+(bz-az)*u,Math.atan2(bx-ax,bz-az),t);
  }
 }
 // GPU side: the same table and segments.
 const W=256;
 function uniforms(T){
  const cell=new T.DataTexture(cells,N,N,T.RGBAIntegerFormat,T.UnsignedShortType);
  cell.internalFormat='RGBA16UI';cell.needsUpdate=true;
  const h=Math.ceil(segs.length*2/W),a=new Float32Array(W*h*4);
  segs.forEach((s,i)=>{a.set([s.ax,s.az,s.bx,s.bz,s.extra,s.cls,s.road,s.t],i*8);});
  const seg=new T.DataTexture(a,W,h,T.RGBAFormat,T.FloatType);seg.needsUpdate=true;
  return {roadCell:{value:cell},roadSeg:{value:seg}};
 }
 const glsl=`
 uniform highp usampler2D roadCell;
 uniform highp sampler2D roadSeg;
 uvec4 roadIds(vec2 p){
  ivec2 c=ivec2(floor((p-vec2(${WORLD.fx}.,${WORLD.fz}.))/${CELL}.));
  if(any(lessThan(c,ivec2(0)))||any(greaterThanEqual(c,ivec2(${N}))))return uvec4(0u);
  return texelFetch(roadCell,c,0);
 }
 float roadReach(uint id,vec2 p,out vec4 A,out vec4 B){
  int k=int(id-1u)*2;
  A=texelFetch(roadSeg,ivec2(k%${W},k/${W}),0);B=texelFetch(roadSeg,ivec2(k%${W}+1,k/${W}),0);
  if(B.y>3.5){vec2 q=abs(p-A.xy)-A.zw;return 4.2+length(max(q,0.))+min(max(q.x,q.y),0.);}
  vec2 s=A.zw-A.xy;float u=clamp(dot(p-A.xy,s)/dot(s,s),0.,1.);
  return length(p-A.xy-s*u)-B.x;
 }
 // Effective distance to the nearest road, as Roads.dist() in roads.js.
 float road(vec2 p){
  uvec4 ids=roadIds(p);float d=${FAR}.;vec4 A,B;
  for(int i=0;i<4;i++){if(ids[i]==0u)break;d=min(d,roadReach(ids[i],p,A,B));}
  return max(0.,d);
 }
 // x distance from the centre line, y class, z metres along, w distance to
 // another road (junctions); mid = centre of the paved area for class 4.
 vec4 roadAt(vec2 p,out vec2 mid){
  uvec4 ids=roadIds(p);float best=1e3,other=1e3,id=-1.;vec4 A,B,r=vec4(${FAR}.,0.,0.,1e3);mid=p;
  float e[4];float o[4];
  for(int i=0;i<4;i++){
   e[i]=1e3;o[i]=-1.;
   if(ids[i]==0u)continue;
   e[i]=roadReach(ids[i],p,A,B);o[i]=B.z;
   if(e[i]<best){
    best=e[i];id=B.z;mid=A.xy;
    vec2 s=A.zw-A.xy;float l=length(s);
    r.xyz=vec3(e[i]+B.x,B.y,B.w+clamp(dot(p-A.xy,s)/l,0.,l));
   }
  }
  for(int i=0;i<4;i++)if(o[i]!=id)other=min(other,e[i]);
  r.w=other;return r;
 }
 `;
 return {list,segs,areas,byName,project,pointAt,along,interchanges,HWY,rise,walk,dist,at,uniforms,glsl,coast,cells,N};
})();
