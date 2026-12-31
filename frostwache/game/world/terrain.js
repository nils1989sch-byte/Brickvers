'use strict';
// World axes are east, up, south. Distances are in metres.
const T=THREE, TAU=2*Math.PI, {sin,cos,hypot,abs,min,max,floor}=Math;
const clamp=(v,l=0,h=1)=>max(l,min(h,v)),mix=(a,b,t)=>a+(b-a)*t;
function smooth(l,h,x){let k=clamp((x-l)/(h-l));return k*k*(3-2*k)}
let seed=2117;
function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const range=(l,h)=>mix(l,h,random()), pick=a=>a[floor(random()*a.length)];
// River crossings: road axis z, half the deck width. All run east-west.
const bridges=[{z:-280,hw:4.9},{z:0,hw:4.9},{z:280,hw:4.9},{z:640,hw:4.9},{z:-640,hw:13.7}];
const east=z=>524+sin(z*.021)*14+sin(z*.044)*6;
const river=z=>202+sin(z*.019)*25+sin(z*.047)*8;
const widthRiver=z=>10+3*sin(.033*z)+8*smooth(180,120,abs(z+195));
const seaDist=(x,z)=>east(z)-x;
const bank=(x,z)=>abs(x-river(z))-widthRiver(z);
const roadDist=Roads.dist;
const bridge=(x,z)=>{
 if(x<130||x>290)return false;
 for(const b of bridges)if(abs(z-b.z)<b.hw)return abs(x-river(z))<26;
 return false;
};
const waterDist=(x,z)=>min(seaDist(x,z),bank(x,z));
// Holes in the lake ice {x,z,r}, made by lake.js.
const iceHoles=[];
// The tunnel of the story's second chapter lies west of the map.
const TUBE={x0:-2082,x1:-1428,z0:404,z1:436};
// So do the passages of the third one (shaft.js), on level ground.
const SHAFT={x0:-1627,x1:-1468,z0:453,z1:638,y:10};
const below=(x,z)=>x<SHAFT.x1&&x>SHAFT.x0&&z>SHAFT.z0&&z<SHAFT.z1;
const land=(x,z)=>below(x,z)||x<TUBE.x1&&x>TUBE.x0&&z>TUBE.z0&&z<TUBE.z1||!(x<-1240&&iceHoles.some(h=>hypot(h.x-x,h.z-z)<h.r))&&z>WORLD.z0&&z<WORLD.z1&&x>WORLD.x0&&(waterDist(x,z)>.65||bridge(x,z));
// ---------- Mountains ----------
// Hills on top of the old rolling land, baked once on a 4 m grid: single peaks
// from a jittered lattice and a rim of mountains along the three land borders.
// The camera always looks from the south-east, so a hill falls steeply toward
// it and rises gently on the far side; otherwise it would hide the player.
// Roads are graded through: smoothed along their length, level across, with
// cuts and embankments. Towns, farms, lake, railway and river stay flat.
const Relief=(()=>{
 const G=4,N=520,OX=WORLD.fx-16,OZ=WORLD.fz-16,H=new Float32Array(N*N);
 const hash=(i,j,k)=>{let h=Math.imul(i+311,374761393)^Math.imul(j+173,668265263)^Math.imul(k+7,1274126177);h=Math.imul(h^h>>>13,1274126177);return ((h^h>>>16)>>>0)/4294967296;};
 // One peak: q = 0 at the top, 1 at the foot. u points to the camera.
 const bump=(x,z,p)=>{
  const dx=x-p.x,dz=z-p.z,u=(dx+dz)*.7071,w=(dx-dz)*.7071,a=u>0?p.front:p.back,q=(u/a)**2+(w/p.side)**2;
  return q>=1?0:p.h*(1-q)**2;
 };
 const peak=(x,z,h,steep=1,wide=2.7)=>({x,z,h,front:h*2/steep,back:h*3.7,side:h*wide});
 const peaks=[peak(-236,952,33,1,3),peak(-1200,-880,34,1.25),peak(-620,-800,20),peak(-1010,-700,30,1.2),peak(-930,905,33,1.15),peak(-560,900,27),peak(120,905,24),
  peak(-1235,215,27,1.2),peak(-900,-110,24,1.15),peak(-560,-160,18),peak(-540,185,17),peak(-960,560,22),peak(-20,-820,27,1.2),peak(-1290,860,30),peak(-1190,-430,21)];
 const near=new Map();
 const C=200;
 for(let i=-8;i<4;i++)for(let j=-6;j<6;j++){
  const x=(i+.18+.64*hash(i,j,0))*C,z=(j+.18+.64*hash(i,j,1))*C,out=smooth(330,640,max(-x,abs(z)));
  if(peaks.slice(0,15).some(p=>hypot(p.x-x,p.z-z)<120))continue;
  peaks.push(peak(x,z,mix(8+8*hash(i,j,2),15+21*hash(i,j,2)**1.3,out),.9+.4*hash(i,j,3),2+3.4*hash(i,j,4)**2));
 }
 const reach=p=>max(p.back,p.side);
 for(const p of peaks)for(let i=floor((p.x-reach(p))/C);i<=floor((p.x+reach(p))/C);i++)for(let j=floor((p.z-reach(p))/C);j<=floor((p.z+reach(p))/C);j++){const k=i*1000+j;if(!near.has(k))near.set(k,[]);near.get(k).push(p);}
 const railX=z=>z>180?-1336-(z-180)*.42:z>-120?-1319:mix(-1319,-1337,smooth(-200,-700,z));
 function calm(x,z){
  let k=smooth(14,100,abs(x-river(z))-widthRiver(z))*smooth(30,150,seaDist(x,z))*smooth(4,90,max(abs(x)-99,abs(z)-82));
  if(x>-520)for(const [a,b] of farms){const d=max(abs(x-a+5),abs(z-b));if(d<100)k*=smooth(32,100,d);}
  // The tunnels bring their own mountain (borders.js).
  if(x<-1290)k*=smooth(40,95,hypot(max(0,abs(z-420)-14),max(0,x+1355)));
  if(z<-900)k*=smooth(40,95,hypot(max(0,abs(x-404)-14),max(0,z+958)));
  for(const s of sites)if(s.id!=='tower'){const q=hypot(max(0,abs(x-s.x)-s.hw),max(0,abs(z-s.z)-s.hd));if(q<90)k*=smooth(s.blend*.5,90,q);}
  if(x<-1180){const u=hypot((x+1340)/62,(z-622)/92);k*=smooth(1.15,1.95,u);}
  if(z<420&&x<-1240){const d=x-railX(z);k*=d>0?smooth(8,105,d):smooth(8,46,-d);};
  return k;
 }
 function raw(x,z){
  let s=0;for(const p of near.get(floor(x/C)*1000+floor(z/C))||[]){const h=bump(x,z,p);s+=h*h*h;}
  // The rim: wooded mountains nobody crosses.
  const wave=.72+.28*sin(x*.021+1)*cos(z*.017)+.12*sin((x-z)*.047),rim=smooth(72,-6,min(x-WORLD.x0,z-WORLD.z0))*30+smooth(88,-6,WORLD.z1-z)*24;
  const r=rim*wave*smooth(60,190,hypot(x+236,z-952));s+=r*r*r;
  return Math.cbrt(s)*calm(x,z);
 }
 function build(){
  const road=new Uint8Array(N*N),far=new Float32Array(N*N).fill(1e9),hw=new Float32Array(N*N).fill(1e9),from=new Float32Array(N*N);
  // Chamfer distance; `carry` copies the value of the nearest source along.
  const spread=(d,carry)=>{
   const D=G*1.414;
   for(const s of [1,-1])for(let j=1;j<N-1;j++)for(let i=1;i<N-1;i++){
    const k=s>0?j*N+i:N*N-1-j*N-i;let b=d[k],q=k,l;
    if((l=d[k-s]+G)<b){b=l;q=k-s;}if((l=d[k-s*N]+G)<b){b=l;q=k-s*N;}
    if((l=d[k-s*N-1]+D)<b){b=l;q=k-s*N-1;}if((l=d[k-s*N+1]+D)<b){b=l;q=k-s*N+1;}
    if(q!==k){d[k]=b;if(carry)carry[k]=carry[q];}
   }
  };
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){
   const x=OX+i*G,z=OZ+j*G,k=j*N+i,a=Roads.at(x,z);if(!a||a.d>8.5)continue;
   road[k]=1;far[k]=0;if(a.seg.cls===1||a.seg.cls===3)hw[k]=0;
  }
  spread(hw);
  for(let j=0;j<N;j+=2)for(let i=0;i<N;i+=2)H[j*N+i]=raw(OX+i*G,OZ+j*G);
  for(let j=0;j<N;j+=2)for(let i=1;i<N;i+=2)H[j*N+i]=(H[j*N+i-1]+(i+1<N?H[j*N+i+1]:H[j*N+i-1]))/2;
  for(let j=1;j<N;j+=2)for(let i=0;i<N;i++)H[j*N+i]=(H[(j-1)*N+i]+(j+1<N?H[(j+1)*N+i]:H[(j-1)*N+i]))/2;
  for(let k=0;k<N*N;k++)if(hw[k]<120)H[k]*=mix(.3,1,smooth(16,120,hw[k]));
  // Grade the roads: average along the carriageway only.
  const cells=[];for(let j=2;j<N-2;j++)for(let i=2;i<N-2;i++)if(road[j*N+i])cells.push(j*N+i);
  const id=new Int32Array(N*N).fill(-1),n=cells.length,next=new Int32Array(n*8);cells.forEach((k,q)=>id[k]=q);
  cells.forEach((k,q)=>[-1,1,-N,N,-N-1,-N+1,N-1,N+1].forEach((o,e)=>{const t=id[k+o];next[q*8+e]=t<0?q:t;}));
  let a=Float32Array.from(cells,k=>H[k]),b=new Float32Array(n);
  for(let t=0;t<220;t++){
   for(let q=0,e=0;q<n;q++,e+=8)b[q]=(a[next[e]]+a[next[e+1]]+a[next[e+2]]+a[next[e+3]]+a[next[e+4]]+a[next[e+5]]+a[next[e+6]]+a[next[e+7]])/8;
   [a,b]=[b,a];
  }
  cells.forEach((k,q)=>{from[k]=a[q];});
  spread(far,from);
  // Even out where the verges of two roads at different heights meet.
  const band=[];for(let j=2;j<N-2;j++)for(let i=2;i<N-2;i++){const k=j*N+i;if(!road[k]&&far[k]<120)band.push(k);}
  let c=from.slice();
  for(let t=0;t<14;t++){for(const k of band)c[k]=(from[k]*2+from[k-1]+from[k+1]+from[k-N]+from[k+N])/6;for(const k of band)from[k]=c[k];}
  for(const k of cells)H[k]=from[k];
  for(const k of band){
   // Rising toward the camera a slope must stay gentle.
   const up=H[k]-from[k],w=clamp(abs(up)*2.9,16,104);
   H[k]=mix(from[k],H[k],smooth(0,w,far[k]-3));
  }
  for(let t=0;t<3;t++){const o=H.slice();for(let j=1;j<N-1;j++)for(let i=1;i<N-1;i++){const k=j*N+i;if(!road[k])H[k]=(o[k]*4+o[k-1]+o[k+1]+o[k-N]+o[k+N])/8;}}
 }
 // Quadratic B-spline: smooth slopes from nine cells.
 function at(x,z){
  const q=(x-OX)/G+.5,r=(z-OZ)/G+.5,i=floor(q),j=floor(r);if(i<1||j<1||i>N-2||j>N-2)return 0;
  const u=q-i,w=r-j,a0=.5*(1-u)*(1-u),a2=.5*u*u,a1=1-a0-a2,b0=.5*(1-w)*(1-w),b2=.5*w*w,b1=1-b0-b2,k=j*N+i;
  const A=a0*H[k-N-1]+a1*H[k-N]+a2*H[k-N+1],B=a0*H[k-1]+a1*H[k]+a2*H[k+1],C=a0*H[k+N-1]+a1*H[k+N]+a2*H[k+N+1],h=b0*A+b1*B+b2*C;
  // Cliffs: where the mountain is steep it breaks into walls with ledges between.
  const gz=(w-1)*A+(1-2*w)*B+w*C,gx=(u-1)*(b0*H[k-N-1]+b1*H[k-1]+b2*H[k+N-1])+(1-2*u)*(b0*H[k-N]+b1*H[k]+b2*H[k+N])+u*(b0*H[k-N+1]+b1*H[k+1]+b2*H[k+N+1]);
  const g=(gx*gx+gz*gz)/(G*G);if(g<.27)return h;
  const crag=smooth(.52,.68,Math.sqrt(g)),T=5.2,t=h/T+valueNoise(x/23,z/23,1)*1.7+valueNoise(x/6.1,z/6.1,2)*.34,f=t-floor(t);
  return h+crag*T*((f<.7?.24*f/.7:.24+.76*(f-.7)/.3)-f);
 }
 return {at,build,peaks,H,N,G,OX,OZ};
})();
function naturalY(x,z){
 const coast=seaDist(x,z),side=bank(x,z);
 const rural=smooth(80,210,max(abs(x),abs(z)*1.6));
 let top=2.7+rural*(1.9*sin(x*.032+sin(.02*z))*cos(.037*z)+.8*sin(x*.083+z*.051)+3*sin(z*.014)*sin(x*.012));
 const outer=max(-x,abs(z));
 // Short hills near the old county edge give way to long, drivable ridges.
 if(outer>370)top=max(1.35,top)+smooth(370,590,outer)*(7+8*(.5+.5*mix(sin(.06*x)*cos(.04*z),sin(.0155*x+.6)*cos(.0135*z+.4),smooth(430,620,outer))));
 else top=max(1.35,top);
 top+=Relief.at(x,z);
 // Level the approaches of the two outer bridges down to the deck.
 if(abs(z)>505&&abs(z)<775&&x>10&&x<420)top=mix(2.7,top,smooth(0,115,max(abs(x-river(z))-48,abs(abs(z)-640)-16)));
 top=mix(2.7,top,smooth(0,51,side));
 top=mix(clamp(side*.255,-2,2.7),top,smooth(6,17,side));
 return mix(clamp(coast*.122,-2,3.8),top,smooth(18,56,coast));
}
function ground(x,z){return below(x,z)?SHAFT.y:bridge(x,z)?2.72:baseY(x,z)}
// Walls of rock nobody climbs, one bit per square metre, taken from the same
// height map the ground is drawn from. Walking is refused into a wall unless
// the way leads down: then one slides off.
const Cliffs=(()=>{
 let N=0,map=null;const LIMIT=1.05;
 function build(a,n){
  const y=k=>(a[k*4]*256+a[k*4+1])/1024;N=n;map=new Uint8Array(n*n);
  for(let j=1;j<n-1;j++)for(let i=1;i<n-1;i++){const k=j*n+i,x=(y(k+1)-y(k-1))/2,z=(y(k+n)-y(k-n))/2;if(x*x+z*z>LIMIT*LIMIT)map[k]=1;}
 }
 const at=(x,z)=>{if(!map)return false;const i=Math.round(x-WORLD.fx),j=Math.round(z-WORLD.fz);return i>0&&j>0&&i<N&&j<N&&map[j*N+i]===1&&!bridge(x,z);};
 // May somebody step from (x,z) by (dx,dz)?
 const open=(x,z,dx,dz)=>{const l=hypot(dx,dz);if(!map||l<1e-6)return true;const a=x+dx+dx/l*.3,b=z+dz+dz/l*.3;return !at(a,b)&&!at(x+dx,z+dz)||ground(a,b)<ground(x,z)-.25*(l+.3);};
 return {build,at,open};
})();
const farms=[[-337,-37],[-217,-262],[-393,240],[55,-304],[327,-245],[396,46],[337,249],[-121,303],[-315,458],[29,464],[404,-453]];
// Grade a level pad around rural homes so rolling fields meet the foundation.
const lots=farms.map(([x,z])=>[x-17,z+1,naturalY(x-17,z+1)]);
// Level ground for the landmarks: half extents, blend width, drift share.
const sites=[
 {id:'mall',x:-720,z:-415,hw:60,hd:77,blend:45,snow:.6,level:[-720,-400]}, // level: where its height is read
 {id:'town',x:-756,z:426,hw:122,hd:100,blend:60,snow:.5},
 {id:'bunker',x:-1195,z:-668,hw:9,hd:9,blend:12,snow:.5},
 {id:'tower',x:-236,z:946,hw:8,hd:8,blend:22,rise:0,snow:.6},
 {id:'church',x:-1096,z:742,hw:28,hd:22,blend:22,snow:.6},
 {id:'plane',x:-480,z:-762,hw:23,hd:21,blend:24,snow:.5}
];
Relief.build();
for(const s of sites)s.y=naturalY(...s.level||[s.x,s.z])+(s.rise||0);
const site=id=>sites.find(s=>s.id===id);
// Moose Lake: a wobbly ellipse of thick ice with a small wooded island.
// lakeDist is roughly the distance to the shore in metres, negative on the
// ice. The same formula stands in the ground shader (lakeAt).
const LAKE={x:-1340,z:622,rx:62,rz:92,ix:-1348,iz:648,ir:9};
LAKE.y=Math.min(...[0,1,2,3,4,5,6,7].map(i=>naturalY(LAKE.x+cos(i*TAU/8)*LAKE.rx,LAKE.z+sin(i*TAU/8)*LAKE.rz)))+1.2;
function lakeDist(x,z){
 const u=(x-LAKE.x)/LAKE.rx,w=(z-LAKE.z)/LAKE.rz;
 if(abs(u)>1.8||abs(w)>1.8)return 60;
 const r=hypot(u,w),a=Math.atan2(w,u),d=(r-1-.07*sin(3*a+.6)-.045*sin(5*a+2))*LAKE.rx;
 return max(d,LAKE.ir-hypot(x-LAKE.ix,z-LAKE.iz));
}
const onIce=(x,z)=>x<-1240&&lakeDist(x,z)<-.6;
// The old logging railway: in from the northern edge, out to the west.
// Points every 4 m with the height of the levelled track bed.
const RAIL=(()=>{
 const P=[[-1336,-1060],[-1336,-900],[-1338,-700],[-1328,-500],[-1318,-300],[-1318,-120],[-1320,40],[-1336,180],[-1376,290],[-1450,370]],out=[];
 for(let i=0;i+1<P.length;i++){
  const a=P[max(0,i-1)],b=P[i],c=P[i+1],d=P[min(P.length-1,i+2)],n=Math.round(hypot(c[0]-b[0],c[1]-b[1])/4);
  for(let k=0;k<n;k++){const t=k/n,q=j=>.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t*t+(3*b[j]-a[j]-3*c[j]+d[j])*t*t*t);out.push({x:q(0),z:q(1)});}
 }
 const raw=out.map(p=>naturalY(p.x,p.z));
 out.forEach((p,i)=>{let s=0,c=0;for(let k=-14;k<=14;k++)if(raw[i+k]!==undefined){s+=raw[i+k];c++;}p.y=s/c+.45;const q=out[min(out.length-1,i+1)],o=out[max(0,i-1)];p.yaw=Math.atan2(q.x-o.x,q.z-o.z);});
 return out;
})();
// Nearest point of the railway: {d, y, i} (d = 99 when far away).
function railAt(x,z){
 if(x>-1285)return {d:99};
 let best={d:99};
 for(let i=max(0,floor((z+1060)/4.6)-24);i<min(RAIL.length-1,floor((z+1060)/4)+30);i++){
  const a=RAIL[i],b=RAIL[i+1],dx=b.x-a.x,dz=b.z-a.z,t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz)),d=hypot(x-a.x-dx*t,z-a.z-dz*t);
  if(d<best.d)best={d,y:mix(a.y,b.y,t),i:i+t};
 }
 return best;
}
// Level floors of the two motorway tunnels, from the mouth to the edge.
const floors=[{x:404,z:-996,hw:18,hd:32},{x:-1394,z:420,hw:32,hd:18}];
for(const f of floors){const [x,z]=f.hw<f.hd?[f.x,f.z+f.hd]:[f.x+f.hw,f.z];f.y=naturalY(x,z)+Roads.rise(x,z);}
floors.push({x:-1758,z:420,hw:330,hd:18,y:floors[1].y});
function baseY(x,z){
 let h=naturalY(x,z)+Roads.rise(x,z);
 if(x<-1340||z<-940)for(const f of floors){const q=max(abs(x-f.x)-f.hw,abs(z-f.z)-f.hd);if(q<16)h=mix(f.y,h,smooth(0,16,q));}
 if(x<-1240){
  const l=lakeDist(x,z);
  if(l<26)h=hypot(x-LAKE.ix,z-LAKE.iz)<LAKE.ir+1?LAKE.y+1.5*smooth(0,5,l):mix(LAKE.y,h,smooth(0,26,l));
  const r=railAt(x,z);if(r.d<13)h=mix(r.y,h,smooth(2.1,13,r.d));
 }
 if(x<-180)for(const s of sites){
  const q=max(abs(x-s.x)-s.hw,abs(z-s.z)-s.hd);
  if(q<s.blend)h=mix(s.y,h,smooth(0,s.blend,q));
 }
 for(let i=0;i<lots.length;i++){
  const lot=lots[i],dx=abs(x-lot[0]);if(dx>11)continue;
  const dz=abs(z-lot[1]);if(dz>11)continue;
  return mix(lot[2],h,smooth(6.7,11,max(dx,dz)));
 }
 return h;
}
// ---------- Large-scale snow depth ----------
// Wind blows toward the east with a slight southward set, like the flakes.
// Drifts = slow base (hollows fill, crests blow thin, shores, yards) baked at
// 4 m + transverse dunes from domain-warped value noise. Both are evaluated
// with the same lattice data and C1 interpolation in JS and in GLSL
// (driftDepth below and snowDepth in the shader), so feet, wheels and the
// vertex shader agree on the surface.
const WIND_X=.985,WIND_Z=.17,BASE_N=521,BASE_X=-1432,BASE_Z=-1040,BASE_SCALE=.8,RUT_DEPTH=.78;
// 256² RGBA lattice of independent random channels, wrapped like the texture.
const LATTICE=(()=>{
 const a=new Uint8Array(256*256*4);
 for(let i=0;i<a.length;i++){
  let h=Math.imul(i+1,374761393)^0x5bd1e995;
  h=Math.imul(h^h>>>13,1274126177);a[i]=(h^h>>>16)&255;
 }
 return a;
})();
// Value noise with smoothstep weights; equals texture2D at (floor+smooth(fract)+.5)/256.
function valueNoise(x,z,c=0){
 const i=floor(x),j=floor(z);let u=x-i,w=z-j;
 u=u*u*(3-2*u);w=w*w*(3-2*w);
 const i0=i&255,i1=(i+1)&255,j0=(j&255)<<8,j1=((j+1)&255)<<8,L=LATTICE;
 return mix(mix(L[(j0+i0)*4+c],L[(j0+i1)*4+c],u),mix(L[(j1+i0)*4+c],L[(j1+i1)*4+c],u),w)/255;
}
// Base map: R = depth everywhere, G = height of the dunes. 4 m texels, centre
// of texel i at x = 4i + BASE_X. Shores, town yards and farm lots are folded in.
let snowBase=null;
function snowBaseData(){
 if(snowBase)return snowBase;
 const n=BASE_N,h=new Float32Array(n*n),t=new Float32Array(n*n),m=new Float32Array(n*n),r=3;
 for(let j=0;j<n;j++)for(let i=0;i<n;i++)h[j*n+i]=naturalY(i*4+BASE_X,j*4+BASE_Z);
 // Relief against the surrounding 28 m: positive in hollows, negative on crests.
 const blur=(src,dst,sx,sy)=>{
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
   let s=0,c=0;
   for(let k=-r;k<=r;k++){const a=i+k*sx,b=j+k*sy;if(a<0||b<0||a>=n||b>=n)continue;s+=src[b*n+a];c++;}
   dst[j*n+i]=s/c;
  }
 };
 blur(h,t,1,0);blur(t,m,0,1);
 const out=new Uint8Array(n*n*4);
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const x=i*4+BASE_X,z=j*4+BASE_Z,k=j*n+i;
  if(!(z>WORLD.z0&&z<WORLD.z1&&x>WORLD.x0))continue;
  const sea=seaDist(x,z),side=bank(x,z);
  const shore=smooth(10,26,sea)*smooth(1.5,10,side);if(!shore)continue;
  const town=mix(.42,1,smooth(0,30,max(abs(x)-99,abs(z)-82)));
  let yard=1;
  for(const lot of lots){const q=max(abs(x-lot[0]),abs(z-lot[1]));if(q<18)yard=min(yard,mix(.3,1,smooth(8,18,q)));}
  if(x<-150)for(const s of sites){const q=max(abs(x-s.x)-s.hw,abs(z-s.z)-s.hd);if(q<20)yard=min(yard,mix(s.snow,1,smooth(0,20,q)));}
  if(x<-1240){yard=min(yard,mix(.1,1,smooth(-5,7,lakeDist(x,z))),mix(.3,1,smooth(2,12,railAt(x,z).d)));}
  const hollow=m[k]-h[k],swell=valueNoise(x/83+3.3,z/83+1.9,2);
  const base=clamp(.15+.36*smooth(.05,1.1,hollow)-.12*smooth(.1,.9,-hollow),0,.6);
  const amp=shore*town*yard;
  out[k*4]=Math.round(base*amp/BASE_SCALE*255);
  out[k*4+2]=Math.round(amp*255);
  out[k*4+1]=Math.round(.34*(.4+.9*swell)*amp/BASE_SCALE*255);
 }
 return snowBase=out;
}
// The winter goes on: every day lays more snow over the county. freshSnow is
// the depth in metres that has fallen since the first morning, applied on open
// ground through the B channel of the base map (yards, shores and ice keep less).
let freshSnow=0;
const freshUniform={value:0};
const snowfallBy=hours=>.62*(1-Math.exp(-max(0,hours-12)/76));
function setFreshSnow(m){freshSnow=freshUniform.value=m;}
function driftDepth(x,z){
 const b=snowBaseData(),q=(x-BASE_X)/4,r=(z-BASE_Z)/4,i=floor(q),j=floor(r),n=BASE_N;
 if(i<0||j<0||i>=n-1||j>=n-1)return 0;
 const open=smooth(5.4,15,roadDist(x,z));if(!open)return 0;
 let u=q-i,w=r-j;u=u*u*(3-2*u);w=w*w*(3-2*w);
 const k=(j*n+i)*4,s=n*4;
 const at=c=>mix(mix(b[k+c],b[k+4+c],u),mix(b[k+s+c],b[k+s+4+c],u),w)*(BASE_SCALE/255);
 const base=at(0),dunes=at(1),fresh=freshSnow?at(2)/BASE_SCALE*freshSnow:0;
 if(!(base+dunes+fresh))return 0;
 // Crests run across the wind: short wavelength along it, long across it.
 const a=x*WIND_X+z*WIND_Z,c=z*WIND_X-x*WIND_Z;
 const wa=valueNoise(x/31+7.1,z/31-2.3,0)-.5,wc=valueNoise(x/31+7.1,z/31-2.3,1)-.5;
 const dune=valueNoise((a+wa*22)/13,(c+wc*30)/41,3);
 return (min(.74,base+dunes*smooth(.32,.86,dune))+fresh)*open;
}
// ---------- Plough berms ----------
// The snow the ploughs threw onto the curbs is part of the same deformable
// field as the drifts: county.js paints each stretch of bank into a 1 m map
// (R crest height, G crest distance from the road centre, B outer width);
// the cross profile, lumps and wandering crest follow from it identically in
// bermDepth() here and in the shader. A steep face toward the lane, a long
// flank toward the yards, gaps where the stretches end.
const BERM_N=WORLD.size,BERM_MAX=1.6;
const Berms={
 data:new Uint8Array(BERM_N*BERM_N*4),tex:null,
 // A bank stretch centred at (x,z) running along yaw (0: along z, PI/2: along x).
 paint(x,z,yaw,len,height,crest,width){
  const half=len/2+1.1,a=this.data,s=sin(yaw),c=cos(yaw),ox=.5+WORLD.fx,oz=.5+WORLD.fz;
  const H=clamp(height/BERM_MAX)*255,G=clamp((crest-4)/6)*255,B=clamp((width-.8)/1.2)*255;
  const hx=abs(s)*half+abs(c)*4.5,hz=abs(c)*half+abs(s)*4.5;
  for(let j=max(0,Math.ceil(z-hz-oz));j<=min(BERM_N-1,floor(z+hz-oz));j++)
  for(let i=max(0,Math.ceil(x-hx-ox));i<=min(BERM_N-1,floor(x+hx-ox));i++){
   const dx=i+ox-x,dz=j+oz-z,t=dx*s+dz*c;
   if(abs(dx*c-dz*s)>4.5)continue;
   const k=(j*BERM_N+i)*4,h=H*smooth(half,len/2-.4,abs(t));
   if(h<=a[k])continue;
   a[k]=Math.round(h);a[k+1]=Math.round(G);a[k+2]=Math.round(B);a[k+3]=255;
  }
  if(this.tex)this.tex.needsUpdate=true;
 },
 clear(){this.data.fill(0);if(this.tex)this.tex.needsUpdate=true;}
};
// Loose snow of the bank above ground() at (x,z), metres; d = roadDist(x,z).
function bermDepth(x,z,d=roadDist(x,z)){
 if(d<4.5||d>13)return 0;
 const q=x-WORLD.fx-.5,r=z-WORLD.fz-.5,i=floor(q),j=floor(r);
 if(i<0||j<0||i>=BERM_N-1||j>=BERM_N-1)return 0;
 const a=Berms.data,n=BERM_N*4,k=(j*BERM_N+i)*4,u=q-i,w=r-j;
 if(!(a[k]|a[k+4]|a[k+n]|a[k+n+4]))return 0;
 const at=c=>mix(mix(a[k+c],a[k+4+c],u),mix(a[k+n+c],a[k+n+4+c],u),w)/255;
 return bermShape(at(0),at(1),at(2),valueNoise(x/1.7+11.3,z/1.7-4.1,1),valueNoise(x/5.3+2.9,z/5.3+8.7,2),d);
}
// Shared by JS and GLSL (see bermDepth in the shader): lumps of ~1.7 m and a
// crest that wanders by ±0.35 m every few metres.
function bermShape(h,g,b,lump,wander,d){
 if(h<=0)return 0;
 const H=h*BERM_MAX*(.68+.62*lump),c=4+g*6+(wander-.5)*.7,w=(.8+b*1.2)*1.55;
 return H*smooth(max(4.5,c-1.1-.3*H),c-.12,d)*(1-smooth(c+.1,c+w,d));
}
// Named places [name, x, z, radius]; the map labels and the crowd use them too.
const places=[
 ['Pine Ridge Mall',-720,-400,82],['Millbrook',-756,426,140],['Lookout Hill',-236,940,75],
 ['Moose Lake',-1340,622,104],['Train Wreck',-1312,-40,78],
 ['Old Cemetery',-1096,745,75],['Hunter Woods',-1180,-560,170],['Crash Site',-480,-762,60]
];
// Smaller scenes named on arrival only (places.js fills them in).
const spots=[];
// Half extents of the open room packed for the shaders: width*10 in the
// integer part, depth/100 in the fraction. Homes are 5.05 x 4.06.
const roomCode=r=>floor((r.hall?r.hw:5.05)*10)+(r.hall?r.hd:4.06)/100;
function district(x,z){
 if(x<TUBE.x1&&z>TUBE.z0&&z<TUBE.z1||below(x,z))return 'Moose Ridge';
 if(seaDist(x,z)<35)return 'Cape Haven';
 if(bank(x,z)<25)return 'Elk River';
 if(abs(x)<99&&abs(z)<82)return 'Pinebrook';
 for(const [name,a,b,r] of spots)if(hypot(x-a,z-b)<r)return name;
 for(const [name,a,b,r] of places)if(hypot(x-a,z-b)<r)return name;
 if(Roads.at(x,z)?.road?.cls===1)return 'Interstate 95';
 if(x>230)return 'East Valley';
 if(z< -350)return 'North Ridge';
 if(z>350)return 'Silver Pines';
 if(x<-620)return 'West County';
 return 'Oak County';
}
// Sparse 8 m tiles, a texel every 6.25 cm. Only the local window (96 m, phones
// 64 m) is sampled. It moves on in steps of 8 m, so the shaders fade by the
// distance to the player: fading at its edge made tracks in view pop out.
// R = rut, G = raised rim, B = compression, A = polished ice.
class Snowpack{
 constructor(side=12){
  const n=this.side=side,size=n*128;
  this.tiles=new Map();this.slots=[];this.dirty=new Set();this.filled=new Set();this.turn=0;
  this.tex=new T.DataTexture(new Uint8Array(size*size*4),size,size,T.RGBAFormat);this.tex.wrapS=this.tex.wrapT=T.RepeatWrapping;
  // Mip levels give the vertex shader a cheap wide footprint to slope the
  // walls of deep ruts (see packSoft in the terrain shader).
  this.tex.magFilter=T.LinearFilter;this.tex.minFilter=T.LinearMipmapLinearFilter;this.tex.generateMipmaps=true;
  this.origin=new T.Vector2(-n*4,-n*4);this.tex.needsUpdate=true;
  this.time=0;
 }
 static blank=new Uint8Array(128*128*4);
 key(x,z){return (x+500)*4096+z+500}
 // Fresh powder fills exposed ruts faster than it covers packed, glazed bases.
 // Apply elapsed time when a tile comes back into range, including long drives.
 drift(tile){
  const seconds=this.time-tile.updated;
  if(seconds<4)return false;
  const a=tile.data;
  const depth=Math.exp(-.0058*seconds),rim=depth**3,density=depth**.67,glaze=depth**.84;
  const wind=.24*(1-Math.exp(-seconds*.033));
  tile.updated=this.time;
  for(let i=a.length-4;i>=0;i-=4){
   if(!(a[i]|a[i+1]|a[i+2]|a[i+3]))continue;
   const upwind=i>=516&&(i&511)?a[i-516]:a[i];
   // Fractional rounding prevents old marks from lingering at a low value.
   const frac=((Math.imul(i+Math.floor(this.time),2654435761)>>>16)&255)/256;
   a[i]=(a[i]-max(0,a[i]-upwind)*wind)*depth+frac;
   a[i+1]=a[i+1]*rim+frac;a[i+2]=a[i+2]*density+frac;a[i+3]=a[i+3]*glaze+frac;
  }
  return true;
 }
 // The picture wraps around: a tile always lies at its number modulo the side, so
 // walking on replaces only the tiles that enter the window.
 follow(x,z,time){
  this.time=time;
  const m=this.side,u=floor((x+4)/8)-m/2,v=floor((z+4)/8)-m/2;
  if(u*8!==this.origin.x||v*8!==this.origin.y||!this.slots.length){
   this.origin.set(u*8,v*8);
   for(let i=0;i<m;i++)for(let j=0;j<m;j++){
    const id=this.key(i+u,j+v),n=this.slot(i+u,j+v),had=this.slots[n],tile=this.tiles.get(id);
    if(had===id)continue;
    // Last seen goes last: only tiles long out of sight are given up in cell().
    this.slots[n]=id;if(tile){this.drift(tile);this.tiles.delete(id);this.tiles.set(id,tile);}
    if(tile||this.filled.has(n))this.dirty.add(n);
   }
  }
  // Fresh snow settles on one tile after the other.
  this.turn=(this.turn+1)%(m*m);
  const tile=this.tiles.get(this.slots[this.turn]);
  if(tile&&this.drift(tile))this.dirty.add(this.turn);
 }
 slot(u,v){const m=this.side;return ((v%m)+m)%m*m+((u%m)+m)%m;}
 clear(){this.tiles.clear();this.slots.length=0;this.time=0;for(const n of this.filled)this.dirty.add(n);}
 // Sends changed tiles to the graphics card, 64 KB each, never the whole map:
 // sending all 2.4 MB for every footprint brought phones to a standstill.
 flush(renderer){
  if(!this.dirty.size)return;
  const tex=this.tex;if(!this.sent){renderer.initTexture(tex);this.sent=true;}
  let left=this.dirty.size;
  for(const n of this.dirty){
   const tile=this.tiles.get(this.slots[n]);tile?this.filled.add(n):this.filled.delete(n);
   tex.generateMipmaps=--left===0;
   renderer.copyTextureToTexture({x:n%this.side*128,y:floor(n/this.side)*128},{isDataTexture:true,image:{width:128,height:128,data:tile?tile.data:Snowpack.blank}},tex);
  }
  tex.generateMipmaps=true;this.dirty.clear();
 }
 // Tile texel for a 1/16 m grid index, created on demand.
 cell(bx,bz){
  const id=this.key(bx>>7,bz>>7);
  let tile=this.tiles.get(id);
  if(!tile){
   if(this.tiles.size>=768)this.tiles.delete(this.tiles.keys().next().value);
   tile={data:new Uint8Array(128*128*4),updated:this.time};this.tiles.set(id,tile);
  }
  return tile.data;
 }
 // Marks the tile of a changed texel when it is in the picture.
 mark(bx,bz){
  const u=bx>>7,v=bz>>7,n=this.slot(u,v);
  if(this.slots[n]===this.key(u,v))this.dirty.add(n);
 }
 // Fire and explosions: a bowl melted into the snow, wet and packed.
 scorch(x,z,r){
  if(bridge(x,z)||seaDist(x,z)<13||bank(x,z)<.06)return;
  const ix=Math.round(x*16),iz=Math.round(z*16),n=Math.ceil(r*16);
  for(let j=-n;j<=n;j++)for(let i=-n;i<=n;i++){
   const d=hypot(i,j)/n;if(d>1)continue;
   const bx=ix+i,bz=iz+j,a=this.cell(bx,bz),k=((bz&127)*128+(bx&127))*4,f=1-smooth(.45,1,d+.09*sin(bx*.9)*cos(bz*.7));
   a[k]=max(a[k],238*f);a[k+1]*=1-f;a[k+2]=max(a[k+2],225*f);a[k+3]=max(a[k+3],235*f);
   this.mark(bx,bz);
  }
 }
 // A body rolling over it: a shallow, soft-edged hollow of radius r, about a
 // hand deep, with the snow a little packed.
 press(x,z,r=.36){
  if(bridge(x,z)||seaDist(x,z)<13||bank(x,z)<.06)return;
  const ix=Math.round(x*16),iz=Math.round(z*16),n=Math.ceil(r*16);
  for(let j=-n;j<=n;j++)for(let i=-n;i<=n;i++){
   const bx=ix+i,bz=iz+j,d=hypot(i,j)/n+.09*sin(bx*.83+bz*.31)*cos(bz*.71-bx*.2);if(d>1)continue;
   const a=this.cell(bx,bz),k=((bz&127)*128+(bx&127))*4,f=1-smooth(.35,1,d);
   a[k]=max(a[k],66*f);a[k+1]*=1-.8*f;a[k+2]=max(a[k+2],120*f);
   this.mark(bx,bz);
  }
 }
 stamp(x,z,yaw,tire=false,scale=1){
  if(bridge(x,z)||seaDist(x,z)<13||bank(x,z)<.06)return;
  // In deep powder a boot ploughs a trench: wider and stretched along the
  // stride so that consecutive steps join into one furrow.
  // Tyres in deep drifts dig wider, bowl-shaped ruts as well.
  const deep=smooth(.2,.6,this.cover(x,z));
  const c=cos(yaw),s=sin(yaw),w=tire?.17*(1+.5*deep):.104*(1+deep)*scale,h=tire?.215:.187*(1+1.5*deep)*scale;
  const ix=Math.round(x*16),iz=Math.round(z*16),size=Math.ceil(26*max(w,h));
  if(tire)this.belly(x,z,yaw);
  for(let j=-size;j<=size;j++)for(let i=-size;i<=size;i++){
   const lateral=(ix+i)/16-x,forward=(iz+j)/16-z;
   const u=(c*lateral-s*forward)/w,v=(s*lateral+c*forward)/h;
   const r=tire?u*u+v**4:u*u+v*v;
   if(r>2.65)continue;
   const bx=ix+i,bz=iz+j,a=this.cell(bx,bz),k=((bz&127)*128+(bx&127))*4;
   // Deep prints flare into a bowl so the half-metre walls stay smooth.
   let pressure=1-smooth(mix(.39,.5,deep),mix(1.33,2.55,deep),r);
   if(tire){
    // A transverse tread mark is aligned to the world so successive stamps join.
    pressure*=.94+.06*cos((s*bx+c*bz+abs(u)*.91)*2.12);
   }else if(v>-.31&&v<-.04)pressure*=.35*(1-deep)+deep;
   const ring=mix(1.82,2.3,deep),edge=max(0,1-abs(r-ring)/.84)*(tire?smooth(.61,1.19,abs(u)):1);
   const comp=a[k+2]/255,cut=(tire?218:154)*pressure;
   a[k]=min(255,max(a[k],cut)+pressure*(tire?6:8)*(1-comp));
   a[k+1]=max(a[k+1],(tire?166:110)*edge*(1-comp))*(1-pressure);
   a[k+2]=min(255,max(a[k+2],pressure*(tire?183:131*(1-.45*deep)))+pressure*(tire?8:17));
   a[k+3]=min(255,a[k+3]+(tire?32:10)*pressure*smooth(.44,.9,comp));
   this.mark(bx,bz);
  }
 }
 // The four wheels stamp in pairs across each axle. When two arrive with the
 // same yaw an axle width apart, the chassis scrapes drifts down to its
 // ground clearance between them.
 belly(x,z,yaw){
  const last=this.lastTyre;
  this.lastTyre={x,z,yaw};
  if(!last||last.yaw!==yaw||abs(hypot(x-last.x,z-last.z)-1.78)>.2)return;
  this.lastTyre=null;
  const cx=(x+last.x)/2,cz=(z+last.z)/2;
  if(this.cover(cx,cz)<.27)return;
  const c=cos(yaw),s=sin(yaw),ix=Math.round(cx*16),iz=Math.round(cz*16);
  for(let j=-18;j<=18;j++)for(let i=-18;i<=18;i++){
   const bx=ix+i,bz=iz+j,lateral=bx/16-cx,forward=bz/16-cz;
   const u=abs(c*lateral-s*forward),v=abs(s*lateral+c*forward);
   if(u>1.05||v>.42)continue;
   const keep=.25+.12*smooth(.7,1.05,u),excess=this.cover(bx/16,bz/16)-keep;
   if(excess<=0)continue;
   const a=this.cell(bx,bz),k=((bz&127)*128+(bx&127))*4;
   const want=min(255,excess/Snowpack.scale(excess+keep)*255*(1-smooth(.3,.42,v)*.5));
   if(want<=a[k])continue;
   a[k]=want;a[k+2]=max(a[k+2],70);
   this.mark(bx,bz);
  }
 }
 // Raw rut state at a point, nearest texel, 0..1 per channel.
 state(x,z){
  const u=Math.round(x*16),v=Math.round(z*16);
  const a=this.tiles.get(this.key(u>>7,v>>7))?.data;
  if(!a)return null;
  const k=((v&127)*128+(u&127))*4;
  return [a[k]/255,a[k+1]/255,a[k+2]/255,a[k+3]/255];
 }
 // Undisturbed loose snow above ground() in metres: drifts, minus tree wells
 // and cleared ground around houses and crates, plus lee cornices.
 cover(x,z){
  let d=driftDepth(x,z);
  const k=this.contacts?.sample(x,z);
  if(k)d=min(.85+freshSnow,d*(1-k[1])+k[2]*.45*smooth(5.4,12,roadDist(x,z))*smooth(10,26,seaDist(x,z))*smooth(1.5,10,bank(x,z)));
  // Plough banks stand on top; snow cleared around posts and walls dents them.
  const b=bermDepth(x,z);
  return b?d+b*(1-.7*(k?k[1]:0)):d;
 }
 // Depth a full rut (R = 255) removes: the classic 0.78 m, the whole column
 // in plough banks so tyres, boots and the blade can cut through them.
 static scale(cover){return max(RUT_DEPTH,cover);}
 // Snow pushed away or packed down by existing tracks, metres.
 removed(x,z,cover=this.cover(x,z)){
  const st=this.state(x,z);
  return st?min(cover,st[0]*Snowpack.scale(cover)):0;
 }
 // Loose snow still standing at (x,z): what a walker has to wade through.
 depthAt(x,z){
  const cover=this.cover(x,z);
  return max(0,cover-this.removed(x,z,cover));
 }
 // Visible snow top relative to ground() without the small noise mounds:
 // for decals, debris and anything that should lie on the snow.
 surfaceAt(x,z){
  const cover=this.cover(x,z);
  return cover-this.removed(x,z,cover)-this.depth(x,z);
 }
 // How far a boot sinks below the current surface (0 .. 0.5 m).
 sinkAt(x,z){return min(.5,this.depthAt(x,z));}
 // Height above ground() where the sole rests after sinking in: add this to
 // ground(x,z) instead of the old constant offset.
 floorAt(x,z){
  const cover=this.cover(x,z);
  return max(0,cover-max(this.removed(x,z,cover),min(cover,.5)));
 }
 depth(x,z){
  const u=Math.round(x*16),v=Math.round(z*16);
  const a=this.tiles.get(this.key(u>>7,v>>7))?.data;
  if(!a)return 0;
  const k=((v&127)*128+(u&127))*4;
  return (a[k]-a[k+1]*.58)/255*mix(.075,.195,smooth(3,5,roadDist(x,z)));
 }
}
function noiseMap(){
 let a=new Uint8Array(256*256*4);
 for(let i=0;i<a.length;i++)a[i]=random()*256;
 const t=new T.DataTexture(a,256,256);t.wrapS=t.wrapT=T.RepeatWrapping;t.generateMipmaps=true;
 t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.needsUpdate=true;return t;
}
// Soft contact beneath fences, tree trunks, meadow clumps and buildings. Redraw
// this field only when a new set of nearby scenery instances has been streamed.
class ContactField{
 // R = contact shade, G = snow cleared (tree wells, around walls and crates),
 // B = lee cornice that the wind piles up downwind of houses.
 constructor(){
  this.origin=new T.Vector2();
  this.bytes=new Uint8Array(640*640*4);
  this.tex=new T.DataTexture(this.bytes,640,640,T.RGBAFormat);
  this.tex.magFilter=this.tex.minFilter=T.LinearFilter;
  this.ready=false;
 }
 shade(x,z,rx,rz,r,amount,channel=0){
  const u=(x-this.origin.x)*8-.5,v=(z-this.origin.y)*8-.5;
  r*=8;rx*=8;rz*=8;
  const x0=max(0,Math.ceil(u-rx-r)),x1=min(639,floor(u+rx+r));
  const y0=max(0,Math.ceil(v-rz-r)),y1=min(639,floor(v+rz+r));
  const rr=1/(r*r),b=this.bytes;
  for(let j=y0;j<=y1;j++){
   const dz=max(0,abs(j-v)-rz);
   for(let i=x0;i<=x1;i++){
    const dx=max(0,abs(i-u)-rx);
    const f=max(0,1-(dx*dx+dz*dz)*rr),index=(j*640+i)*4+channel;
    b[index]=max(b[index],f*f*amount);
   }
  }
 }
 // A cornice behind a wall facing away from the wind (+x): it rises steeply a
 // metre off the wall and tails off downwind.
 lee(x,z,w,d){
  const u0=(x+w-this.origin.x)*8,v=(z-this.origin.y)*8-.5,b=this.bytes;
  const x0=max(0,Math.ceil(u0)),x1=min(639,floor(u0+80)),y0=max(0,Math.ceil(v-d*8-16)),y1=min(639,floor(v+d*8+16));
  for(let j=y0;j<=y1;j++){
   const side=1-smooth(d*8-8,d*8+16,abs(j-v));
   if(side<=0)continue;
   for(let i=x0;i<=x1;i++){
    const t=(i+.5-u0)/8;
    const f=smooth(.6,2.2,t)*(1-smooth(2.6,10,t))*side,index=(j*640+i)*4+2;
    b[index]=max(b[index],f*255);
   }
  }
 }
 update(county,x,z){
  const count=county.items.reduce((v,m)=>v+Number(m.collected),0);
  if(this.last===county.last&&count===this.collected)return;
  // Phones: the field reaches well past the picture, half as often is enough.
  if(county.low&&this.at&&count===this.collected&&county.last.w<this.at.w+1.5&&county.last.h<this.at.h+1.5&&hypot(x-this.at.x,z-this.at.z)<5.5)return;
  this.at={x,z,w:county.last.w,h:county.last.h};
  this.last=county.last;this.collected=count;this.ready=true;
  this.bytes.fill(0);this.origin.set(Math.round(x)-40,Math.round(z)-40);
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
   const block=county.bucket(x+i*20,z+j*20);
   if(block)for(let {x:a,z:b,w,d} of block.solid){
    const building=w>1&&d>1;
    this.shade(a,b,w,d,building?2.45:.66,building?151:107);
    if(building){this.shade(a,b,w,d,2.8,255,1);this.lee(a,b,w,d);}
    else this.shade(a,b,w,d,.9,120,1);
   }
  }
  for(const [type,batch] of county.batch.entries()){
   const mat=batch.instanceMatrix.array,tree=isTree(type);
   for(let j=0;j<batch.count*16;j+=16){
    const s=mat[j+5],a=mat[j+12],b=mat[j+14];
    this.shade(a,b,0,0,(tree?2.65:type===4?.93:1.26)*s,tree?118:type===4?71:124);
    // Crowns catch the snowfall: shallow tree wells around trunks.
    if(tree)this.shade(a,b,0,0,2.2*s,150,1);
   }
  }
  for(const item of county.items)if(!item.collected){
   this.shade(item.x,item.z,.38,.27,.54,161);
   this.shade(item.x,item.z,.45,.35,1.5,255,1);
  }
  this.tex.needsUpdate=true;
 }
 // Bilinear lookup matching the GPU, with the same fade at the window edge.
 sample(x,z){
  if(!this.ready)return null;
  const cx=(x-this.origin.x)/80,cz=(z-this.origin.y)/80;
  const fade=1-smooth(.42,.49,max(abs(cx-.5),abs(cz-.5)));
  if(fade<=0)return null;
  const u=cx*640-.5,v=cz*640-.5,i=floor(u),j=floor(v),fu=u-i,fv=v-j,b=this.bytes;
  const at=(a,c)=>{const ii=clamp(a%640,0,639),jj=clamp(c,0,639);return (jj*640+ii)*4;};
  const k00=at(clamp(i,0,639),j),k10=at(clamp(i+1,0,639),j),k01=at(clamp(i,0,639),j+1),k11=at(clamp(i+1,0,639),j+1);
  const out=[0,0,0];
  for(let c=0;c<3;c++)out[c]=mix(mix(b[k00+c],b[k10+c],fu),mix(b[k01+c],b[k11+c],fu),fv)/255*fade;
  return out;
 }
}
function makeTerrain(scene,snow,low){
 const noise=noiseMap(),contacts=new ContactField();
 // Heights, coast and river shore distance are sampled by the snow and water shaders.
 const n=WORLD.size,a=new Uint8Array(n*n*4);
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const x=i+WORLD.fx,z=j+WORLD.fz,o=4*(i+n*j),h=Math.round((baseY(x,z)+3)*1024);
  a[o]=h>>8;a[o+1]=h&255;a[o+2]=clamp((seaDist(x,z)+18)/72)*255;a[o+3]=clamp((bank(x,z)+18)/72)*255;
 }
 Cliffs.build(a,n);
 const elevation=new T.DataTexture(a,n,n);
 elevation.magFilter=elevation.minFilter=T.LinearFilter;elevation.needsUpdate=true;
 snow.contacts=contacts;
 // Drift base (4 m) and the lattice behind dunes, ripples and glints.
 const coverMap=new T.DataTexture(snowBaseData(),BASE_N,BASE_N,T.RGBAFormat);
 const bermMap=Berms.tex=new T.DataTexture(Berms.data,BERM_N,BERM_N,T.RGBAFormat);
 bermMap.magFilter=bermMap.minFilter=T.LinearFilter;bermMap.needsUpdate=true;
 coverMap.magFilter=coverMap.minFilter=T.LinearFilter;coverMap.needsUpdate=true;
 const latticeMap=new T.DataTexture(LATTICE,256,256,T.RGBAFormat);
 latticeMap.wrapS=latticeMap.wrapT=T.RepeatWrapping;latticeMap.magFilter=latticeMap.minFilter=T.LinearFilter;latticeMap.needsUpdate=true;
 if(typeof Materials!=='undefined'){Materials.uniforms.fwRand.value=noise;Materials.uniforms.fwLattice.value=latticeMap;}
 const uniforms={...Roads.uniforms(T),
  contactMap:{value:contacts.tex},contactOrigin:{value:contacts.origin},
  coverMap:{value:coverMap},latticeMap:{value:latticeMap},bermMap:{value:bermMap},
  packMap:{value:snow.tex},packSpan:{value:snow.side*8},elevation:{value:elevation},randMap:{value:noise},
  lightsPos:{value:Array.from({length:6},()=>new T.Vector3(-1200,0,-1200))},
  autoPos:{value:new T.Vector4()},focusPos:{value:new T.Vector2()},elapsed:{value:0},dayExposure:{value:1},freshSnow:freshUniform
 };
 const shared=`
 uniform sampler2D elevation,randMap,packMap;
 uniform vec2 focusPos;uniform float packSpan;
 uniform vec4 autoPos;
 uniform vec3 lightsPos[6];
 uniform float elapsed,dayExposure;
 vec4 landData(vec2 p){return texture2D(elevation,(p-vec2(${WORLD.fx-.5},${WORLD.fz-.5}))/${WORLD.size}.0);}
 float levelAt(vec4 e){return dot(e.rg,vec2(256.,1.))*255./1024.-3.;}
 uniform float freshSnow;
 float grain(vec2 p){return texture2D(randMap,p/256.).r;}
${Roads.glsl}
 vec4 packState(vec2 p){
  return texture2D(packMap,(p+.03125)/packSpan)*(1.-smoothstep(packSpan*.5-14.,packSpan*.5-4.4,length(p-focusPos)));
 }
  `;
 const snowGLSL=`
 uniform sampler2D coverMap,latticeMap,contactMap,bermMap;
 uniform vec2 contactOrigin;
 varying vec3 snowInfo;
 // C1 value noise: four independent channels from one fetch.
 vec4 lattice4(vec2 q){vec2 i=floor(q),f=q-i;f=f*f*(3.-2.*f);return texture2D(latticeMap,(i+f+.5)/256.);}
 // Rut state averaged over ~25 cm (mip level 2).
 vec4 packSoft(vec2 p){
  return textureLod(packMap,(p+.03125)/packSpan,2.)*(1.-smoothstep(packSpan*.5-14.,packSpan*.5-4.4,length(p-focusPos)));
 }
 vec4 contactState(vec2 p){
  vec2 c=(p-contactOrigin)/80.;
  return texture2D(contactMap,c)*(1.-smoothstep(.42,.49,max(abs(c.x-.5),abs(c.y-.5))));
 }
 // Mirror of bermDepth()/bermShape() in JS: plough bank above ground.
 float bermDepth(vec2 p,float d){
  if(d<4.5||d>13.)return 0.;
  vec3 m=texture2D(bermMap,(p-vec2(${WORLD.fx}.,${WORLD.fz}.))/${BERM_N}.).rgb;
  if(m.r<=0.)return 0.;
  float lump=lattice4(p/1.7+vec2(11.3,-4.1)).g,wander=lattice4(p/5.3+vec2(2.9,8.7)).b;
  float H=m.r*${BERM_MAX.toFixed(2)}*(.68+.62*lump),c=4.+m.g*6.+(wander-.5)*.7,w=(.8+m.b*1.2)*1.55;
  return H*smoothstep(max(4.5,c-1.1-.3*H),c-.12,d)*(1.-smoothstep(c+.1,c+w,d));
 }
 // Distance to the nearest border between irregular plates.
 float plates(vec2 q){
  vec2 i=floor(q),f=q-i,near=vec2(9.);float best=9.,edge=9.;vec2 at[9];
  for(int k=0;k<9;k++){vec2 c=vec2(float(k%3)-1.,float(k/3)-1.),h=i+c;vec2 r=c+fract(sin(vec2(dot(h,vec2(127.1,311.7)),dot(h,vec2(269.5,183.3))))*43758.5453)-f;at[k]=r;float d=dot(r,r);if(d<best){best=d;near=r;}}
  for(int k=0;k<9;k++){vec2 e=at[k]-near;if(dot(e,e)>.0001)edge=min(edge,dot((at[k]+near)*.5,normalize(e)));}
  return edge;
 }
 // Mirror of lakeDist() in JS, negative on the ice of Moose Lake.
 float lakeAt(vec2 p){
  vec2 q=(p-vec2(${LAKE.x}.,${LAKE.z}.))/vec2(${LAKE.rx}.,${LAKE.rz}.);
  if(max(abs(q.x),abs(q.y))>1.8)return 60.;
  float a=atan(q.y,q.x);
  return max((length(q)-1.-.07*sin(3.*a+.6)-.045*sin(5.*a+2.))*${LAKE.rx}.,${LAKE.ir}.-length(p-vec2(${LAKE.ix}.,${LAKE.iz}.)));
 }
 // Mirror of driftDepth() and Snowpack.cover() in JS: loose snow above ground.
 float snowDepth(vec2 p,vec4 e,float d){
  vec2 q=(p-vec2(${BASE_X}.,${BASE_Z}.))/4.;vec2 i=floor(q),f=q-i;f=f*f*(3.-2.*f);
  vec3 b=texture2D(coverMap,(i+f+.5)/${BASE_N}.).rgb*vec3(vec2(${BASE_SCALE}),freshSnow);
  float a=dot(p,vec2(${WIND_X},${WIND_Z})),c=dot(p,vec2(-${WIND_Z},${WIND_X}));
  vec2 w=lattice4(p/31.+vec2(7.1,-2.3)).rg-.5;
  float dune=lattice4(vec2((a+w.x*22.)/13.,(c+w.y*30.)/41.)).a;
  float D=(min(.74,b.r+b.g*smoothstep(.32,.86,dune))+b.b)*smoothstep(5.4,15.,d);
  vec4 k=contactState(p);
  float sea=e.b*72.-18.,bank=e.a*72.-18.;
  return min(.85+freshSnow,D*(1.-k.g)+k.b*.45*smoothstep(5.4,12.,d)*smoothstep(10.,26.,sea)*smoothstep(1.5,10.,bank))+bermDepth(p,d)*(1.-.7*k.g);
 }
 `;
 const mat=new T.MeshPhongMaterial({color:0xffffff,specular:0x0b111a,shininess:48});
 mat.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms);
  // Photographed rock, asphalt, snow and soil (ground.webp, materials.js).
  if(typeof Materials!=='undefined')Object.assign(shader.uniforms,{gnTex:Materials.uniforms.gnTex,gnReady:Materials.uniforms.gnReady});
  shader.vertexShader=shared+snowGLSL+`
   attribute vec2 lod;varying vec3 worldV,snowSlope;varying vec2 landSlope;
   vec3 snowNow;
   // Differentiate the continuous height field instead of the triangulation.
   // Normals interpolate across LOD rings even under very low headlights.
   float snowSurface(vec2 p){
    vec4 e=landData(p);float snowCover=smoothstep(.39,.52,e.b)*smoothstep(.22,.29,e.a);
    float d=road(p);
    float ridge=(1.-smoothstep(0.,1.15,abs(d-5.04)))*.28;
    float mounds=(grain(p*.49)-.5)*.24+(grain(p*2.7)-.5)*.063;
    mounds*=.12+.88*smoothstep(-2.,3.,lakeAt(p));
    vec4 state=packState(p);
    // Drifted powder on top. Ruts push it away down to the packed floor,
    // the displaced snow bulges up as a soft rim in deep snow.
    float D=snowDepth(p,e,d);
    // The wide average slopes the walls inward like loose snow at its angle
    // of repose while the floor keeps the exact depth used by the feet.
    vec4 soft=packSoft(p);
    float removal=min(D,min(state.r,soft.r*1.7)*max(${RUT_DEPTH},D));
    float rim=mix(state.g,soft.g*1.3,.6)*(.03+D*.34);
    snowNow=vec3(D,removal,snowCover);
    return levelAt(e)+snowCover*(ridge+mounds*mix(.115,1.,smoothstep(3.,6.,d))+D-removal+rim-(state.r-.58*state.g)*mix(.075,.195,smoothstep(3.,5.,d)));
   }
  `+shader.vertexShader.replace('#include <begin_vertex>',`
   // Towards its rim each grid melts into the coarser one around it, so nothing
   // jumps when the grids move on with the player.
   vec2 at=position.xz;if(lod.y>0.){vec2 off=abs(at+modelMatrix[3].xz-focusPos);at=mix(at,floor(at/lod.y+.5)*lod.y,smoothstep(lod.x*.7,lod.x*.92,max(off.x,off.y)+.5));}
   vec2 p=at+modelMatrix[3].xz;
   float terrainY=snowSurface(p);
   snowInfo=snowNow;
   landSlope=vec2(levelAt(landData(p+vec2(1.,0.)))-levelAt(landData(p-vec2(1.,0.))),levelAt(landData(p+vec2(0.,1.)))-levelAt(landData(p-vec2(0.,1.))))/2.;
   float e=mix(.069,.29,smoothstep(7.,13.,length(p-focusPos)));
   vec2 dx=vec2(e,0.),dz=dx.yx;
   snowSlope=vec3(snowSurface(p-dx)-snowSurface(p+dx),2.*e,snowSurface(p-dz)-snowSurface(p+dz));
   vec3 transformed=vec3(at.x,terrainY+position.y,at.y);
   worldV=vec3(p.x,terrainY,p.y);
  `);
  // Reuse visibility already computed by Three's PCF light loop. Specular
  // highlights on wet roads and backscatter from snow obey the same shadows.
  const lightLoop=T.ShaderChunk.lights_fragment_begin.replace(
   /(getPointLightInfo\( pointLight[\s\S]*?)((?:if \( directLight\.visible \) )?RE_Direct\( directLight,)/,
   `$1
    if(directLight.visible){
     vec3 L=(vec4(directLight.direction,0.)*viewMatrix).xyz;
     vec2 error=L.xz-reflectedSky.xz;
     float perp=dot(error,vec2(.7071,-.7071)),para=dot(error,vec2(.7071,.7071));
     float stretch=exp(-perp*perp*(50.+54.*ice.r)-para*para*12.-pow(abs(L.y-reflectedSky.y),2.)*4.);
     reflectedLamps+=directLight.color*stretch*(.16+rough*.36)*clamp(dot(directLight.direction,normal)+.3,0.,1.);
    }
    $2`).replace(
   /(#undef SPOT_LIGHT_MAP_INDEX[\s\S]*?)(RE_Direct\( directLight,)/,
   `$1
    if(directLight.visible){
     float height=dot(directLight.direction,normal);
     vec3 L=(vec4(directLight.direction,0.)*viewMatrix).xyz;
     float carSpot=step(.85,spotLight.coneCos);
     float nDotL=clamp(height,0.,1.);
     // Glaze on compacted snow and a broken reflection on the asphalt.
     vec2 error=L.xz-reflectedSky.xz;
     float perp=dot(error,vec2(.7071,-.7071));
     float para=dot(error,vec2(.7071,.7071));
     float stretch=exp(-perp*perp*(66.+54.*ice.r)-para*para*19.-pow(abs(L.y-reflectedSky.y),2.)*5.);
     reflectedLamps+=directLight.color*stretch*(.12+ice.g*.12+rough*.36)*nDotL;
     iceLight+=directLight.color*(.24*nDotL+.047);
     // A headlight grazes the surface. The light hitting the roughly vertical
     // faces of snow grains and slush is stronger than on a flat sheet.
     directLight.color*=1.+carSpot*(1.14*(1.-nDotL)+.92*used+.54*asphalt);
    }
    $2`);
  shader.fragmentShader='precision highp sampler2DArray;uniform sampler2DArray gnTex;uniform float gnReady;\n'+shared+snowGLSL+'varying vec3 worldV,snowSlope;varying vec2 landSlope;\nvec2 dPx,dPy;vec4 gn(int l,vec2 q,mat2 m){return textureGrad(gnTex,vec3(q,float(l)),m*dPx,m*dPy);}mat2 gs(float s){return mat2(s,0.,0.,s);}\n'+shader.fragmentShader
   .replace('#include <lights_phong_pars_fragment>',`
    #include <lights_phong_pars_fragment>
    // Snow lighting: wrap diffuse and a blue scatter term for light that
    // travels through the pack, translucent thin rims after Barre-Brisebois
    // (GDC 2011), and sparse crystal glints with their own facet normals.
    float snowAmt,snowThin,snowAO,glintMask;vec3 glintN;
    void RE_Direct_Snow(const in IncidentLight directLight,const in vec3 geometryPosition,const in vec3 geometryNormal,const in vec3 geometryViewDir,const in vec3 geometryClearcoatNormal,const in BlinnPhongMaterial material,inout ReflectedLight reflectedLight){
     RE_Direct_BlinnPhong(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
     float ndl=dot(geometryNormal,directLight.direction);
     float wrap=max(0.,(ndl+.4)/1.4)-max(0.,ndl);
     vec3 H=normalize(directLight.direction+geometryNormal*.35);
     float through=pow(saturate(dot(geometryViewDir,-H)),3.)*1.5*snowThin;
     reflectedLight.directDiffuse+=directLight.color*BRDF_Lambert(material.diffuseColor)*(wrap*vec3(.5,.74,1.)*snowAmt+through*vec3(.36,.7,1.));
     float facet=saturate(dot(glintN,normalize(directLight.direction+geometryViewDir)));
     reflectedLight.directSpecular+=directLight.color*pow(facet,130.)*glintMask*6.*saturate(ndl*4.);
    }
    // Sky light reaching into holes is bluer and partly occluded.
    void RE_IndirectDiffuse_Snow(const in vec3 irradiance,const in vec3 geometryPosition,const in vec3 geometryNormal,const in vec3 geometryViewDir,const in vec3 geometryClearcoatNormal,const in BlinnPhongMaterial material,inout ReflectedLight reflectedLight){
     reflectedLight.indirectDiffuse+=irradiance*BRDF_Lambert(material.diffuseColor)*mix(vec3(1.),vec3(.84,.95,1.12)*snowAO,snowAmt);
    }
    #undef RE_Direct
    #define RE_Direct RE_Direct_Snow
    #undef RE_IndirectDiffuse
    #define RE_IndirectDiffuse RE_IndirectDiffuse_Snow
   `)
   .replace('#include <normal_fragment_begin>',`
    vec3 normal=normalize(mat3(viewMatrix)*snowN);
    vec3 nonPerturbedNormal=normal;
    float faceDirection=1.;
   `)
   .replace('#include <map_fragment>',`
    vec2 p=worldV.xz;vec4 e=landData(p);dPx=dFdx(p);dPy=dFdy(p);vec3 bump=vec3(0.);
    vec4 fleck=texture2D(randMap,p*.192);
    vec4 ice=texture2D(randMap,p*.025);
    float broad=grain(p*.54);
    float snowNoise=grain(p*.14)*.45+broad*.34+ice.r*.15+fleck.g*.06;
    float d=road(p);
    vec4 state=packState(p);
    float compression=state.b;
    // Class, position along the road and distance to a crossing road.
    vec2 mid;vec4 lane=roadAt(p,mid);
    float raw=lane.x,t=lane.z;
    bool wide=lane.y>.5&&lane.y<1.5,lot=lane.y>3.5,ramp=lane.y>2.5&&lane.y<3.5;
    float trail=lane.y>1.5&&lane.y<2.5?1.:0.;
    if(lot)t=p.x;
    // Shore distances; no asphalt down the river banks below the bridges.
    float seaD=e.b*72.-18.,bankD=e.a*72.-18.;
    float asphalt=(1.-smoothstep(4.01,4.41,d+snowNoise*.27))*smoothstep(1.2,3.2,bankD);
    // Snowed-in median between the carriageways.
    if(wide)asphalt*=smoothstep(1.75,2.15,raw+snowNoise*.3);
    // Later days: nobody ploughs any more. Snow blows over the lanes from the
    // sides and between the wheel tracks.
    float laneRut=wide?abs(abs(mod(raw-2.9,3.7)-1.85)-.85):abs(mod(raw,1.96)-.98);
    float blown=smoothstep(0.,.14,freshSnow)*smoothstep(-.12,.3,freshSnow*1.5+snowNoise*.9+smoothstep(1.5,4.4,d)*.18-1.06)*mix(.6,1.,smoothstep(.12,.5,laneRut));
    asphalt*=1.-.93*blown;
    float rut=lot?.6:wide?abs(abs(mod(raw-2.9,3.7)-1.85)-.85):abs(mod(raw,1.96)-.98);
    float sand=1.-smoothstep(.39,.54,e.b+snowNoise*.046);
    float rough=(fleck.b-.5)*.19+(ice.r-.5)*.134;
    // Most of the picture lies away from roads: nothing of the lane is worked out there.
    bool near=d<13.;
    float grooves=.5;if(near)grooves=grain(vec2(t*.28,raw*5.2))*.41+grain(vec2(t*1.38,raw*17.))*.33+grain(vec2(t*.024,raw*2.7))*.26;
    float used=(1.-smoothstep(.08,.69,rut+.22*(grooves-.5)+.055*ice.g))*asphalt;
    vec3 snowCol=min(vec3(.79,.85,.94)*(.8+.3*snowNoise+rough*.75),vec3(.93));
    vec3 roadCol=mix(vec3(.054,.058,.068),vec3(.25,.266,.29),clamp(.43*grooves+.52*snowNoise+rough,0.,1.));
    float salt=smoothstep(.35,.8,grooves*.63+snowNoise*.37)*.29+.23*smoothstep(3.55,4.35,d);
    roadCol=mix(roadCol,snowCol,clamp(salt-.18*used,0.,1.))*(.87+.65*rough-.24*used);
    float intersection=smoothstep(4.5,4.67,lane.w)*(1.-trail);
    float edge=(1.-smoothstep(.041,.078,abs(d-3.78)))*intersection;
    float line=(1.-smoothstep(.05,.074,abs(d-.102)))*intersection;
    if(wide){
     // Per carriageway: yellow line at the median, dashes between the two
     // lanes, white line and rumble strip at the hard shoulder. Where a ramp
     // joins, the outer line breaks into short blocks.
     float dash=step(fract(t/12.),.3),block=step(fract(t/3.),.45);
     float outer=1.-smoothstep(.06,.1,abs(raw-10.3));
     edge=max(outer*mix(block,1.,smoothstep(1.,3.5,lane.w)),(1.-smoothstep(.05,.09,abs(raw-6.6)))*dash);
     roadCol*=1.-.35*(1.-smoothstep(.1,.16,abs(raw-10.75)))*step(fract(t/.42),.5);
     line=1.-smoothstep(.05,.09,abs(raw-2.7));
    }else if(ramp){
     // One lane: white line on both sides, open where it merges.
     edge=(1.-smoothstep(.05,.09,abs(raw-2.45)))*smoothstep(4.3,4.6,lane.w);
     line=0.;
    }else if(lot){
     // Car park: double rows of bays with lanes between them.
     vec2 q=p-mid;float row=abs(mod(q.y,17.)-8.5);
     edge=(1.-smoothstep(.04,.075,abs(mod(q.x,2.9)-1.45)))*step(row,5.2);
     edge=max(edge,1.-smoothstep(.04,.075,row))*smoothstep(4.6,6.,abs(q.x))*smoothstep(4.8,7.,lane.w);
     line=0.;
    }
    float wear=clamp(.18+snowNoise*.9+rough*2.,0.,1.);
    roadCol=mix(roadCol,vec3(.88,.9,.91),edge*wear);
    roadCol=mix(roadCol,vec3(.94,.64,.26),line*wear);
    // Grain of the asphalt, and shallow slush puddles in the dips of
    // ploughed, unsalted lanes: darker, and almost mirror-like (see wet below).
    // Two photographs in turn: cracked old lanes and coarse, worn stretches.
    float aDetail=.5,aRough=.8;
    if(gnReady>.5&&d<5.6&&trail<.99){
     float old=smoothstep(.42,.6,grain(p*.071+9.)*.7+grain(p*.31)*.3);
     mat2 m1=mat2(.27,.055,-.055,.27),m2=mat2(.33,.36,-.36,.33);vec2 q1=m1*p,q2=m2*p;
     vec4 a1=gn(4,q1,m1),a2=gn(6,q2,m2);vec3 n1=gn(5,q1,m1).rgb,n2=gn(7,q2,m2).rgb,a=mix(a1.rgb*a1.rgb,a2.rgb*a2.rgb,old)*3.9,n=mix(n1,n2,old)-.5;
     aDetail=clamp(dot(a,vec3(.16)),0.,1.);aRough=mix(a1.a,a2.a,old);
     roadCol*=mix(vec3(1.),a,.92)*vec3(1.02,1.,.98);
     // Tar over the seams that the road crew once filled.
     bump+=(vec3(n.x,0.,-n.y))*2.6*asphalt;
    }
    float puddle=0.;if(asphalt>0.)puddle=smoothstep(.7,.8,grain(p*.19+3.1)*.8+aDetail*.2)*(1.-smoothstep(.22,.5,salt))*asphalt;
    roadCol*=1.-.4*puddle;
    // Forest tracks: trodden snow with two darker wheel lines, no asphalt.
    float tyre=1.-smoothstep(.22,.5,abs(raw-.92)+.16*(grooves-.5));
    roadCol=mix(roadCol,snowCol*mix(vec3(.8),vec3(.5,.45,.4),tyre*.75),trail);
    used*=1.-trail;puddle*=1.-trail;
    vec3 col=mix(snowCol,roadCol,asphalt);
    float bare=0.;
    // Gravel shoulder between the lane and the snow.
    if(gnReady>.5&&d<7.&&trail<.5&&bankD>1.){
     mat2 m=mat2(.5,.1,-.1,.5);vec3 n=gn(11,m*p,m).rgb;
     float g=smoothstep(3.95,4.3,d+snowNoise*.2)*(1.-smoothstep(4.5,5.4,d+(snowNoise-.5)*1.8))*(1.-asphalt)*smoothstep(.36,.62,n.b*.5+snowNoise*.55)*(1.-.8*blown);
     if(g>.01){vec4 c=gn(10,m*p,m);col=mix(col,c.rgb*c.rgb*1.05,g*.85);bump+=vec3(n.r-.5,0.,.5-n.g)*1.8*g;bare=max(bare,g);}
    }
    // Winter beach (Cape Haven): dark wet sand where the swash runs, a wrack
    // line of kelp and frozen spray at the high-water mark, dry sand with
    // blown snow above it, and the snow cover creeping down almost to the tide.
    float bchWet=0.,bchSnow=0.;
    if(sand>.001){
     bchWet=1.-smoothstep(3.6,5.,seaD+(broad-.5)*1.6);
     float bchMark=seaD-5.6-(grain(p*.21)-.5)*1.8;
     float bchWrack=(1.-smoothstep(.04,.2+.25*grain(p*.7),abs(bchMark)))*smoothstep(.35,.6,grain(p*.45+7.)*.75+fleck.a*.25);
     float bchCrust=smoothstep(.5,.78,grain(p*.9+2.)*.6+fleck.r*.4)*smoothstep(-.6,.2,bchMark)*(1.-smoothstep(.8,3.,bchMark));
     bchSnow=smoothstep(.0,.38,grain(p*.33)*.55+snowNoise*.45-.62+smoothstep(5.8,10.5,seaD)*.9)*sand;
     vec3 sandCol=vec3(.56,.46,.32)*(.74+snowNoise*.36+rough);
     sandCol=mix(sandCol,vec3(.36,.35,.33)*(.6+.8*fleck.b),smoothstep(.86,.92,fleck.a)*.8);
     sandCol=mix(sandCol,vec3(.2,.165,.12)*(.82+.36*fleck.b),bchWet);
     sandCol=mix(sandCol,vec3(.13,.11,.075)*(.75+.6*fleck.g),bchWrack*smoothstep(.3,.7,fleck.b*.5+grain(p*1.4)*.5)*.75);
     sandCol=mix(sandCol,vec3(.74,.79,.85)*(.85+.2*fleck.g),bchCrust*.75);
     col=mix(col,sandCol,sand*(1.-bchSnow));
    }
    // River banks keep their snow down to a dark band of wet gravel and ice
    // at the waterline (below it the water shader draws the bed).
    float bankWet=1.-smoothstep(-.1,.45,bankD+(snowNoise-.5)*.5);
    vec3 bankCol=vec3(.15,.145,.135)*(.7+.6*fleck.b);
    if(gnReady>.5&&bankWet>.01){mat2 m=gs(.45);vec4 c=gn(10,m*p,m);vec3 n=gn(11,m*p,m).rgb;bankCol=c.rgb*c.rgb*.95;bump+=vec3(n.r-.5,0.,.5-n.g)*2.*bankWet;}
    col=mix(col,bankCol,bankWet);
    float D=snowInfo.x,removal=snowInfo.y;
    float shoreSnow=max(bchSnow,smoothstep(.0,1.,bankD)*(1.-smoothstep(.39,.52,e.b))*(1.-sand));
    float snowField=max(snowInfo.z*(1.-sand),shoreSnow*(1.-bankWet))*(1.-asphalt)*(1.-.9*bare);
    float hole=smoothstep(.04,.45,removal);
    // Plough banks: thrown snow breaks into clods, some packed grey, and the
    // lane-side foot carries a band of grey road spray.
    float bm=bermDepth(p,d);
    float chunk=0.,spray=0.;if(bm>.03){
    float clod=lattice4(p*2.3+5.).r*.7+lattice4(p*5.1).g*.3;
    chunk=smoothstep(.56,.74,clod)*smoothstep(.25,.6,bm)*(1.-hole);
    spray=smoothstep(.03,.3,bm)*(1.-smoothstep(4.9,6.6,d+(snowNoise-.5)*1.1))*(1.-hole)*(.55+.45*lattice4(p*1.3+9.).a);}
    col=mix(col,vec3(.5,.54,.6)*(.78+.4*snowNoise),chunk*.5);
    col=mix(col,vec3(.36,.35,.34)*(.8+.5*grooves),spray*.62);
    // Contact shade where the bank meets the lane and the yards.
    float foot=smoothstep(.01,.2,bm)*(1.-smoothstep(.25,.75,bm));
    col*=1.-.2*foot*(1.-hole);
    // Lake ice: dark and glassy where the wind swept it, with pale crack lines
    // and frozen bubbles, under streaks of blown snow.
    float lakeD=lakeAt(p),iceShow=0.,mirror=0.;
    if(lakeD<1.5){
     vec2 wq=vec2(dot(p,vec2(${WIND_X},${WIND_Z}))/9.,dot(p,vec2(-${WIND_Z},${WIND_X}))/3.4);
     float swept=lattice4(wq+3.).r*.62+lattice4(p/21.).g*.55+snowNoise*.12;
     iceShow=(1.-smoothstep(-2.6,-.4,lakeD+snowNoise))*(1.-smoothstep(.62,.78,swept+freshSnow*.38))*(1.-.7*compression);
     // Photographed lake ice in two sizes, one turned, so that nothing repeats:
     // clear dark plates, milky frost along the seams, scratches and dust.
     vec3 iceCol=vec3(.012,.05,.075);
     if(gnReady>.5&&iceShow>.01){
      mat2 m1=mat2(.139,.02,-.02,.139),m2=mat2(.045,-.066,.066,.045);vec2 warp=(lattice4(p/9.).rg-.5)*.5;
      vec4 a=gn(24,m1*(p+warp),m1),b=gn(24,m2*(p-warp),m2);vec3 n1=gn(25,m1*(p+warp),m1).rgb,n2=gn(25,m2*(p-warp),m2).rgb;
      float cv=smoothstep(.3,.7,lattice4(p/11.+2.).r);
      vec3 A=a.rgb*a.rgb,B=b.rgb*b.rgb;
      iceCol=mix(A,B,.25+.5*cv)*vec3(.62,.86,1.)*1.15+max(vec3(0.),A-.3)*.5;
      iceCol*=mix(.55,1.25,lattice4(p/17.+5.).g);
      bump+=vec3(n1.r-.5,0.,.5-n1.g)*1.6*iceShow+vec3(n2.r-.5,0.,.5-n2.g)*1.2*iceShow;
      // Clear plates mirror the shore a little (atmosphere.js).
      mirror=iceShow*.3*(1.-smoothstep(.05,.3,iceCol.g));
     }
     col=mix(col,iceCol,iceShow);snowField*=1.-iceShow;
    }
    // Frozen puddles: water gathers along the kerbs and in the wheel lines, its
    // edge runs between the stones of the asphalt and a damp band surrounds it.
    // The amount of mirror goes into the alpha channel: atmosphere.js reflects the scene there.
    if(d<5.2&&trail<.5&&bankD>1.5){
     vec2 q=p+(lattice4(p*.33+3.).rg-.5)*2.6;
     float dip=lattice4(q*.27+vec2(11.3,4.7)).r*.62+lattice4(q*.71+2.).g*.27+lattice4(q*2.3+8.).b*.11;
     dip+=.075*exp(-pow((d-3.3)/.75,2.))-.03*smoothstep(1.,.1,d)-.13*smoothstep(.52,.34,grain(p*.09+4.));
     float stones=(aDetail-.5)*.085+(fleck.r-.5)*.012;
     float open=asphalt*(1.-.95*blown)*(1.-.8*smoothstep(.25,.7,state.a));
     float level=dip+stones;
     dip-=.062;level-=.062; // only the deepest hollows still hold water
     float damp=smoothstep(.6,.7,dip+stones*.6)*open;
     float pool=smoothstep(.684,.703,level)*open;
     float deep=smoothstep(.69,.8,dip);
     // Old grey ice holds on in patches along the snow at the roadside.
     float rimIce=smoothstep(3.7,4.1,d+(dip-.5)*2.4)*(1.-smoothstep(4.3,4.9,d))*smoothstep(.45,.6,grain(p*.13+7.)*.7+dip*.3+stones)*(wide?0.:1.)*(1.-.92*blown);
     col*=1.-.52*damp;
     if(pool+rimIce>.01){
      // The ground stays visible through clear ice and drowns with the depth.
      vec3 ice1=col*mix(vec3(.62,.67,.73),vec3(.26,.31,.37),deep);
      // Air trapped while it froze: milky bands that follow the shore, soft clouds.
      float ring=abs(fract(dip*26.+lattice4(p*.6).a*1.6)-.5)*2.;
      float bands=smoothstep(.55,1.,ring)*(1.-smoothstep(.70,.775,dip))*smoothstep(.35,.7,lattice4(p*.8+6.).r);
      float milk=smoothstep(.5,.85,lattice4(q*.9+5.).a*.65+snowNoise*.35)*.5;
      float crust=(1.-smoothstep(.0,.045,level-.69))*(.35+.65*smoothstep(.3,.6,lattice4(p*1.7).g));
      float frost=clamp(bands*.3+milk*.55+crust*.6,0.,.8);
      vec2 cw=(lattice4(p/2.3).rg-.5)*.9;float ck=plates((p+cw*1.6+(fleck.xy-.5)*.1)/3.1);
      float crackle=(1.-smoothstep(.0,.011,ck))*smoothstep(.55,.8,lattice4(p/1.9+4.).b)*deep;
      vec3 g=mix(ice1,vec3(.36,.42,.48)*(.75+.5*snowNoise),frost*.85);
      g=mix(g,vec3(.5,.58,.65),crackle*.34);
      // Powder drifts in from the lee side and lies on the ice in thin veils.
      float veil=smoothstep(.5,.86,lattice4(vec2(dot(p,vec2(.985,.17))*.4,dot(p,vec2(-.17,.985))*1.5)).r*.72+snowNoise*.28+.12*(1.-deep));
      g=mix(g,snowCol,veil*.3);
      vec3 old=mix(col,vec3(.4,.46,.52)*(.7+.55*snowNoise),.38);
      col=mix(col,old,rimIce*(1.-pool));col=mix(col,g,pool);
      mirror=pool*(1.-.75*frost)*(1.-.85*veil)*(1.-.5*crackle);
      iceShow=max(iceShow,max(mirror*.1,rimIce*.12));
     }
     mirror=max(mirror,damp*.13*(1.-pool));
    }
    // Packed snow turns grey, smooth and a little glossy; shallow prints keep
    // a dark trace, deep holes glow blue from light scattered in the pack.
    vec3 packed=mix(vec3(.43,.48,.56)*(.86+.3*snowNoise),roadCol*.5,asphalt);
    col=mix(col,packed,clamp(compression*.8+state.a*.25,0.,.86));
    col=mix(col,mix(vec3(.13,.18,.27),roadCol*.24,asphalt),clamp((state.r*.5+state.a*.2)*(1.-.75*smoothstep(.12,.4,D)),0.,.6));
    col*=mix(vec3(1.),vec3(.6,.78,1.),hole*(1.-compression*.5));
    col+=state.g*vec3(.13,.14,.15)*(.5+fleck.a);
    // Ground blizzard: bright streaks race along the wind in gusts.
    vec2 windA=vec2(${WIND_X},${WIND_Z}),windC=vec2(-${WIND_Z},${WIND_X});
    float al=dot(p,windA),ac=dot(p,windC);
    float gust=smoothstep(.35,.95,.5+.5*sin(elapsed*.37+al*.013+ac*.004));
    float spin=smoothstep(.6,.93,lattice4(vec2(al*.21-elapsed*1.5,ac*1.6)).g)*gust;
    col=mix(col,vec3(.93,.96,1.),spin*.2*snowField);
    // Steep flanks: the snow slides off and layered rock shows. The steep sides
    // all face the camera, so one projection does: across the view and up the slope.
    float steep=length(landSlope),rock=0.;vec3 rockN=vec3(0.);
    if(steep>.44&&d>7.){
     vec2 q=vec2((p.x-p.y)*.7071,worldV.y*.9-(p.x+p.y)*.5);
     mat2 k=mat2(.7071,-.5,-.7071,-.5);vec2 kx=k*dPx+vec2(0.,dFdx(worldV.y)*.9),ky=k*dPy+vec2(0.,dFdy(worldV.y)*.9);
     vec4 big=lattice4(q*vec2(.13,.24)+3.),mid1=lattice4(q*vec2(.62,1.15)+7.);
     vec4 c=vec4(.4,.4,.4,.8),c2=c;vec3 n=vec3(.5),n2=n;
     if(gnReady>.5){
      // Two views of the big wall, one mirrored and larger, meet along the
      // joints of the stone, so the photo never repeats; finer stone over both.
      vec2 w=mat2(.995,.1,-.1,.995)*q/9.7,u=vec2(-q.x,q.y)/15.3+vec2(.37,.21),f=q/2.6+.13;
      c=textureGrad(gnTex,vec3(w,0.),kx/9.7,ky/9.7);n=textureGrad(gnTex,vec3(w,1.),kx/9.7,ky/9.7).rgb;
      vec4 cb=textureGrad(gnTex,vec3(u,0.),kx/15.3,ky/15.3);vec3 nb=textureGrad(gnTex,vec3(u,1.),kx/15.3,ky/15.3).rgb;nb.r=1.-nb.r;
      float s=smoothstep(.44,.56,lattice4(q/8.+41.).b+(nb.b-n.b)*.22);c=mix(c,cb,s);n=mix(n,nb,s);
      c2=textureGrad(gnTex,vec3(f,2.),kx/2.6,ky/2.6);n2=textureGrad(gnTex,vec3(f,3.),kx/2.6,ky/2.6).rgb;
     }
     // Rock breaks through where it stands out; snow keeps the ledges and gaps.
     float patchy=big.r*.55+big.g*.25+mid1.r*.2;
     float lie=smoothstep(.56,.78,n.g+(.5-n.b)*.35+(n2.g-.5)*.5+(mid1.b-.5)*.3+(.85-steep)*.3);
     rock=smoothstep(.5,.6,steep*.62+patchy*.5-.12+(n.b-.5)*.2+(n2.b-.5)*.08)*smoothstep(7.,11.,d);
     if(rock>.01){
      vec3 stone=c.rgb*c.rgb*mix(vec3(1.),c2.rgb*c2.rgb*5.6,.55);
      stone=mix(vec3(dot(stone,vec3(.3,.55,.15))),stone,.35)*mix(.5,1.22,smoothstep(.1,.62,n.b));
      stone*=mix(vec3(.78,.84,.92),vec3(1.2,1.16,1.1),big.b);                       // colder and warmer beds
      stone=mix(stone,stone*vec3(.72,.8,.55),smoothstep(.6,.8,big.a*.6+mid1.g*.4)*.5);   // lichen
      stone*=1.-.35*smoothstep(.5,.8,lattice4(vec2(q.x*1.3,q.y*.1)+31.).r);             // meltwater
      rock*=1.-.96*lie;
      col=mix(col,stone,rock);snowField*=1.-rock;
      vec2 g=(n.rg-.5)*3.2+(n2.rg-.5)*1.5;
      rockN=(vec3(.7071,0.,-.7071)*g.x+vec3(-.45,.77,-.45)*g.y)*rock;
     }
    }
    diffuseColor.rgb=col;
    // Micro relief: ripples with crests across the wind and longer sastrugi
    // along it, only on untouched powder.
    float fresh=snowField*(1.-compression)*(1.-hole);
    vec2 slope=vec2(0.);
    if(fresh>.01){
     vec2 rq=vec2(al*2.2,ac*.45),sq=vec2(al*.42,ac*1.9);
     float r0=lattice4(rq).b,r1=lattice4(rq+vec2(.05,0.)).b,r2=lattice4(rq+vec2(0.,.05)).b;
     float s0=lattice4(sq+19.).g,s1=lattice4(sq+vec2(19.05,19.)).g,s2=lattice4(sq+vec2(19.,19.05)).g;
     vec2 rg=vec2(r1-r0,r2-r0)*20.*.011,sg=vec2(s1-s0,s2-s0)*20.*.035;
     slope=windA*(rg.x*2.2+sg.x*.42)+windC*(rg.y*.45+sg.y*1.9);
    }
    if(bm>.1){
     float c1=lattice4(p*2.3+vec2(5.05,5.)).r,c2=lattice4(p*2.3+vec2(5.,5.05)).r,c0=lattice4(p*2.3+5.).r;
     slope+=vec2(c1-c0,c2-c0)*20.*.09*smoothstep(.1,.5,bm)*(1.-hole);
    }
    if(gnReady>.5&&fresh>.02){ // the crust of real snow, in two turned sizes
     mat2 m1=mat2(.36,.12,-.12,.36),m2=mat2(.07,-.12,.12,.07);vec3 n1=gn(9,m1*p,m1).rgb,n2=gn(9,m2*p,m2).rgb;
     float w=smoothstep(.3,.7,ice.g*.5+broad*.5);
     vec2 a=(n1.rg-.5)*mix(.5,1.15,w)+(n2.rg-.5)*.55;bump+=vec3(a.x,0.,-a.y)*fresh;
     diffuseColor.rgb*=mix(vec3(1.),vec3(.9,.94,1.)+vec3(.18,.13,.07)*(n1.b*.6+n2.b*.4),fresh);
    }
    // Crisp walls of tyre marks and footprints, finer than the grid of the mesh.
    if(snowField>.02&&removal>.004){
     vec2 wall=vec2(packState(p+vec2(.045,0.)).r-packState(p-vec2(.045,0.)).r,packState(p+vec2(0.,.045)).r-packState(p-vec2(0.,.045)).r);
     bump+=vec3(wall.x,0.,wall.y)*1.5*snowField;
    }
    vec3 snowN=normalize(normalize(snowSlope)-vec3(slope.x,0.,slope.y)*max(fresh,smoothstep(.1,.5,bm)*(1.-hole))+vec3(fleck.x-.5,0.,fleck.z-.5)*.6*state.g+rockN+bump);
    snowAmt=snowField;
    snowThin=clamp(state.g*1.3+hole*.6+.12,0.,1.)*snowField;
    snowAO=1.-.66*hole;
    // Glints: one candidate crystal per 5.5 cm cell, anchored in the world.
    // Their footprint is widened to a pixel and they fade when zoomed out.
    vec2 gq=p*18.,gc=floor(gq);
    vec4 gh=textureLod(randMap,(gc+floor(gc/256.)*vec2(37.,91.)+.5)/256.,0.);
    float px=max(length(fwidth(gq)),.02);
    glintMask=(1.-smoothstep(.1,.1+px,length(fract(gq)-.25-.5*gh.xy)))*step(.67,gh.z)*fresh*(1.-smoothstep(.9,1.8,px));
    glintN=normalize(mat3(viewMatrix)*normalize(vec3((gh.w-.5)*1.5,1.,(gh.y-.5)*1.5)));
   `).replace('#include <lights_fragment_begin>',`
    vec3 surfaceN=snowN;
    vec3 reflectedSky=reflect(-normalize(vec3(1.)),normalize(mix(vec3(0.,1.,0.),surfaceN,.38)+vec3(fleck.x-.5,0.,fleck.z-.5)*.064));
    vec3 iceLight=vec3(0.),reflectedLamps=vec3(0.);
    ${lightLoop}
   `).replace('#include <opaque_fragment>',`
    vec3 extra=vec3(0.);
    vec3 N=surfaceN;vec3 R=reflectedSky;
    float wetSand=sand*bchWet*(1.-bchSnow)+bankWet*.6;
    float wet=asphalt*(1.-.85*trail)*(.17+.85*used+grooves*.55+rough)+state.a*.98+wetSand*.84+puddle*1.4+iceShow*1.25;
    outgoingLight+=vec3(.032,.056,.095)*pow(max(0.,R.y),2.)*(wetSand+state.a*.64+iceShow*1.5);
    outgoingLight+=state.g*vec3(.05,.074,.11)*max(0.,N.y);
    for(int i=0;i<6;i++){
     vec3 L=lightsPos[i];
     if(L.y<1.){
      // Low, diffuse light bounced from the wood on the porch.
      float f=1.-smoothstep(.0,4.7,length(p-L.xz));
      extra+=vec3(1.,.51,.19)*f*f*.20;
     }
    }
    vec3 gloss=reflectedLamps*wet;
    vec2 b=p-autoPos.xy;vec2 ax=autoPos.zw;float ahead=dot(b,ax)-2.55;
    float lateral=abs(dot(b,vec2(ax.y,-ax.x)));
    float tail=(1.-smoothstep(.03,1.18,abs(lateral-.86)))*smoothstep(5.1,5.4,-ahead)*(1.-smoothstep(5.4,9.,-ahead));
    float redRays=(1.-smoothstep(.015,.72,abs(lateral-.88+rough)))*smoothstep(5.24,5.81,-ahead)*(1.-smoothstep(5.48,12.5,-ahead));
    tail+=redRays*wet*grooves*.47;
    vec3 vehicle=vec3(.94,.025,.008)*tail*.61*dayExposure;
    float contact=(1.-smoothstep(.65,1.55,lateral))*(1.-smoothstep(1.9,3.4,abs(ahead+2.55)));
    outgoingLight=(outgoingLight+extra*col+gloss+vehicle*(col+.064+wet*.06))*(1.-contact*.85);
    // Faint static shimmer for distant views where single glints fade out.
    float sparkle=pow(fleck.r,38.)*smoothstep(.1,.65,ice.b)*smoothstep(.9,1.8,px);
    outgoingLight+=vec3(sparkle)*(.073+iceLight*.47+extra*.24)*(1.-sand*(1.-bchSnow))*(1.-asphalt)*(1.-compression);
    vec2 cuv=(p-contactOrigin)/80.;
    float shade=texture2D(contactMap,cuv).r*(1.-smoothstep(.42,.49,max(abs(cuv.x-.5),abs(cuv.y-.5))));
    float stepShadow=1.-smoothstep(.12,.79,length(p-focusPos));
    outgoingLight*=vec3(1.)-max(.76*stepShadow,shade)*vec3(1.,.945,.84);
    #include <opaque_fragment>
    gl_FragColor.a=1.-mirror*.98;
   `);
 };
 const patches=[],tiles=[];
 // Nested rings keep centimetre-scale detail near the player. Stitch the outer
 // edges to the next grid to prevent cracks where the sampling rate changes.
 function ring(size,inner,step,next){
  const pos=[],indices=[],lod=[],n=Math.round(size*2/step);
  for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
   let x=i*step-size,z=j*step-size;
   if(next&&abs(x)>=size-.001)z=Math.round(z/next)*next;
   if(next&&abs(z)>=size-.001)x=Math.round(x/next)*next;
   pos.push(x,0,z);lod.push(size,next>1?0:next);
   if(i<n&&j<n&&(abs((i+.5)*step-size)>=inner||abs((j+.5)*step-size)>=inner)){
    let k=j*(n+1)+i;indices.push(k,k+n+1,k+1,k+1,k+n+1,k+n+2);
   }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('lod',new T.Float32BufferAttribute(lod,2));geo.setIndex(indices);
  // Triangles sorted from the top of the picture to the bottom, so view() can
  // draw one stretch of them. The index itself never changes: sending it again
  // costs phones far more than the triangles it saves.
  const rows=new Map();
  for(let k=0;k<indices.length;k+=3){
   let a=0;for(let q=0;q<3;q++)a+=pos[indices[k+q]*3]+pos[indices[k+q]*3+2];
   const r=floor(a/3);if(!rows.has(r))rows.set(r,[]);rows.get(r).push(indices[k],indices[k+1],indices[k+2]);
  }
  const order=[...rows.keys()].sort((a,b)=>a-b),sorted=new Uint32Array(indices.length),starts=[];let at=0;
  for(const r of order){starts.push(at);sorted.set(rows.get(r),at);at+=rows.get(r).length;}
  geo.setIndex(new T.BufferAttribute(sorted,1));tiles.push({geo,order,starts});
  const normals=new Float32Array(pos.length);for(let i=1;i<pos.length;i+=3)normals[i]=1;geo.setAttribute('normal',new T.BufferAttribute(normals,3));
  const snowNoise=new T.Mesh(geo,mat);snowNoise.receiveShadow=true;snowNoise.frustumCulled=false;snowNoise.renderOrder=1;/* drawn after what covers it: hidden ground is never shaded */scene.add(snowNoise);patches.push(snowNoise);
 }
 ring(10,0,low?.1:.25/3,.25);ring(32,10,.25,1);ring(92,32,1,4);ring(180,92,4,0);
 const water=Ocean.make(scene,uniforms,shared);
 // Frustum culling of the ground. The three grids travel with the player, so
 // in their own coordinates the picture hardly moves: the index is rebuilt only
 // when the zoom or the offset of the camera changes. dx,dy,dz: middle of the
 // picture relative to the player's spot on the ground; w,h: half its size.

 // On a mountain the picture reaches far down the other side: every stretch of
 // rows is tested with the heights of the land there.
 const STEP=6,BANDS=62,low_=new Float32Array(BANDS),high_=new Float32Array(BANDS),seen={x:1e9,z:0,w:0};
 function survey(x,z,w){
  if(hypot(x-seen.x,z-seen.z)<1.5&&abs(w-seen.w)<1)return;Object.assign(seen,{x,z,w});const y=ground(x,z),far=min(120,w*1.1+4);
  for(let b=0;b<BANDS;b++){
   const r=(b-BANDS/2+.5)*STEP;let l=1e9,h=-1e9;
   for(let i=-3;i<=3;i++){const s=i/3*far*.7071,q=ground(x+r/2+s,z+r/2-s)-y;l=min(l,q);h=max(h,q);}
   low_[b]=l-1.2;high_[b]=h+1.2;
  }
 }
 function view(dx,dy,dz,w,h){
  // 3 m: the step of the grid.
  const mid=dx+dz-2*dy,far=(h*1.05+3)/.40825;view.sent=0;let r0=1e9,r1=-1e9;
  if(view.at){
   survey(view.at[0],view.at[1],w);
   for(let b=0;b<BANDS;b++){const r=(b-BANDS/2+.5)*STEP;if(r-2*high_[b]<=mid+far+STEP&&r-2*low_[b]>=mid-far-STEP){r0=min(r0,r-STEP);r1=max(r1,r+STEP);}}
  }
  if(r0>r1){r0=mid-far-12;r1=mid+far+12;}
  for(const {geo,order,starts} of tiles){
   let a=0,b=order.length;
   if(!view.all){while(a<b&&order[a]<r0)a++;while(b>a&&order[b-1]>r1)b--;}
   const from=starts[a]??0,to=b<order.length?starts[b]:geo.index.count;
   geo.setDrawRange(from,max(0,to-from));view.sent+=max(0,to-from)/3;
  }
 }
 return {uniforms,contacts,view,patches,update(x,z,clock){
  view.at=[x,z];
  snow.follow(x,z,clock);uniforms.elapsed.value=clock;uniforms.focusPos.value.set(x,z);
  for(const p of patches)p.position.set(Math.round(x),0,Math.round(z)); // whole metres, or the 1 m grid would sample other points and the snow would twitch
  water.position.set(Math.round(x),0,Math.round(z));water.visible=x>15 && (x>310 || Math.abs(x-river(z))<162);
 }};
}
