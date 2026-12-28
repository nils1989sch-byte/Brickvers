'use strict';
/* The road map. Coordinates are metres east/south of Pinebrook.
   Route.find(a,b)   {main:{pts,len},alts:[{pts,len}]} along the roads
   Route.live()      points from the focus to `target`, kept up to date
   Atlas.init(county)  Atlas.open()  Atlas.draw()  Atlas.at(px,py)
   Atlas is the flat map of the pause menu: nearly black, a fine net of roads
   and plots, the way to the goal glowing in orange. Holo is the other map. */
const Route=(()=>{
 let X=null,Z=null,links=null,cells=null,memo=null,now=null,asked=-9;
 function build(){
  X=[];Z=[];links=[];cells=new Map();const own=[];
  const link=(a,b,k)=>{const d=hypot(X[a]-X[b],Z[a]-Z[b])*k;links[a].push(b,d);links[b].push(a,d);};
  Roads.list.forEach((r,n)=>{
   const k=r.cls===1?.78:r.cls===2?1.7:1;let last=-1;
   for(const [x,z] of r.path){
    if(x<WORLD.x0-60||z<WORLD.z0-60||z>WORLD.z1+60){last=-1;continue;}
    const i=X.length;X.push(x);Z.push(z);links.push([]);own.push(n);if(last>=0)link(last,i,k);last=i;
    const c=floor(x/12)*4096+floor(z/12);if(!cells.has(c))cells.set(c,[]);cells.get(c).push(i);
   }
  });
  // Junctions: the closest node of every other road within ten metres.
  for(let i=0;i<X.length;i++){
   const best=new Map(),a=floor(X[i]/12),b=floor(Z[i]/12);
   for(let p=-1;p<=1;p++)for(let q=-1;q<=1;q++)for(const j of cells.get((a+p)*4096+b+q)||[]){
    if(own[j]===own[i])continue;const d=hypot(X[i]-X[j],Z[i]-Z[j]);
    if(d<10&&(!best.has(own[j])||d<best.get(own[j])[0]))best.set(own[j],[d,j]);
   }
   for(const [,j] of best.values())link(i,j,1);
  }
 }
 function nearest(p){let b=0,d=1e18;for(let i=0;i<X.length;i++){const q=(X[i]-p.x)**2+(Z[i]-p.z)**2;if(q<d){d=q;b=i;}}return b;}
 function search(from,to,toll){
  const n=X.length,cost=new Float64Array(n).fill(1e18),prev=new Int32Array(n).fill(-1),heap=[[0,from]];cost[from]=0;
  while(heap.length){
   const top=heap[0],end=heap.pop();
   if(heap.length){let i=0;for(;;){let c=2*i+1;if(c>=heap.length)break;if(c+1<heap.length&&heap[c+1][0]<heap[c][0])c++;if(heap[c][0]>=end[0])break;heap[i]=heap[c];i=c;}heap[i]=end;}
   const [d,i]=top;if(i===to)break;if(d>cost[i])continue;
   for(let k=0;k<links[i].length;k+=2){
    const j=links[i][k],e=d+links[i][k+1]*(toll?.has(j)?3.2:1);
    if(e>=cost[j])continue;cost[j]=e;prev[j]=i;
    let q=heap.length;heap.push(null);while(q){const u=(q-1)>>1;if(heap[u][0]<=e)break;heap[q]=heap[u];q=u;}heap[q]=[e,j];
   }
  }
  if(from!==to&&prev[to]<0)return null;
  const out=[];for(let i=to;i>=0;i=prev[i])out.push(i);return out.reverse();
 }
 const measure=pts=>{let l=0;for(let i=1;i<pts.length;i++)l+=hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);return {pts,len:l};};
 function find(a,b,more=true){
  if(!X)build();
  const key=[a.x|0,a.z|0,b.x|0,b.z|0,more].join();if(memo?.key===key)return memo;
  const plain=()=>measure([[a.x,a.z],[b.x,b.z]]),s=nearest(a),t=nearest(b),alts=[];
  const near=hypot(a.x-b.x,a.z-b.z),first=near>70?search(s,t):null;
  const line=ids=>measure([[a.x,a.z],...ids.map(i=>[X[i],Z[i]]),[b.x,b.z]]);
  let main=first?line(first):plain();if(main.len>near*3.2+200)main=plain();
  if(more&&first&&main.pts.length>2){
   const toll=new Set(first.slice(4,-4));
   for(let k=0;k<2;k++){
    const alt=search(s,t,toll);if(!alt)break;
    const fresh=alt.filter(i=>!toll.has(i)).length/alt.length,way=line(alt);for(const i of alt)toll.add(i);
    if(fresh>.3&&way.len<main.len*2.4)alts.push(way);
   }
  }
  return memo={key,main,alts};
 }
 // For the mini map and the hologram: from where you are to the goal.
 function live(){
  if(!target){now=null;return null;}
  const me=focus();
  if(!now||now.x!==target.x||now.z!==target.z||clock-asked>2.5&&away(me)>22){asked=clock;const r=find(me,target,false);now={x:target.x,z:target.z,pts:r.main.pts.slice()};}
  // Drop what lies behind.
  let best=0,d=1e18;const p=now.pts,n=min(p.length-1,40);
  for(let i=0;i<n;i++){const q=hypot(p[i][0]-me.x,p[i][1]-me.z);if(q<d){d=q;best=i;}}
  if(best>0)p.splice(0,best);
  return [[me.x,me.z],...p.slice(1)];
 }
 function away(m){let d=1e18;const p=now.pts;for(let i=0;i+1<p.length&&i<60;i++){const [ax,az]=p[i],dx=p[i+1][0]-ax,dz=p[i+1][1]-az,l=dx*dx+dz*dz||1,u=max(0,min(1,((m.x-ax)*dx+(m.z-az)*dz)/l));d=min(d,hypot(m.x-ax-dx*u,m.z-az-dz*u));}return d;}
 return {find,live};
})();

const Atlas=(()=>{
 const A={init,open,draw,at:(x,y)=>at(x,y),x:0,z:0,k:.5,cursor:null};
 let county=null,canvas=null,c=null,W=0,H=0,dpr=1,art=null,ui=1;
 const drag=new Map();let moved=0,pinch=0;
 const LIFT='#36363e',FONT="Barlow,'Arial Narrow',sans-serif";
 function init(world){county=world;canvas=$('county');if(canvas?.addEventListener&&!canvas.dataset?.bound)bindMap();}
 // Everything that never changes, as paths in metres.
 function build(){
  const P=()=>new Path2D(),poly=(p,pts)=>pts.forEach(([x,z],i)=>i?p.lineTo(x,z):p.moveTo(x,z));
  art={thin:P(),bold:P(),plots:P(),river:P(),sea:P(),lake:P(),rail:P(),homes:P(),trees:P(),roads:[P(),P(),P(),P()],bridges:P()};
  const G=16,n=floor(WORLD.size/G)+1,h=new Float32Array(n*n),X0=WORLD.fx,Z0=WORLD.fz;
  for(let j=0;j<n;j++)for(let i=0;i<n;i++)h[j*n+i]=baseY(X0+i*G,Z0+j*G);
  for(let j=0;j<n-1;j++)for(let i=0;i<n-1;i++){
   const x=X0+i*G,z=Z0+j*G;if(seaDist(x+G,z)<4)continue;
   const q=[h[j*n+i],h[j*n+i+1],h[(j+1)*n+i+1],h[(j+1)*n+i]],C=[[x,z],[x+G,z],[x+G,z+G],[x,z+G]];
   for(let l=Math.ceil(min(...q)/3)*3+.01;l<max(...q);l+=3){
    const cut=[];for(let e=0;e<4;e++){const f=(e+1)%4;if((q[e]<l)!==(q[f]<l)){const u=(l-q[e])/(q[f]-q[e]);cut.push([C[e][0]+(C[f][0]-C[e][0])*u,C[e][1]+(C[f][1]-C[e][1])*u]);}}
    for(let e=0;e+1<cut.length;e+=2)poly(Math.round(l/3)%4?art.thin:art.bold,[cut[e],cut[e+1]]);
   }
  }
  const zs=[];for(let z=Z0;z<=Z0+WORLD.size;z+=6)zs.push(z);
  poly(art.river,[...zs.map(z=>[river(z)-widthRiver(z),z]),...zs.slice().reverse().map(z=>[river(z)+widthRiver(z),z])]);art.river.closePath();
  poly(art.sea,[...zs.map(z=>[east(z),z]),[X0+WORLD.size+900,Z0+WORLD.size],[X0+WORLD.size+900,Z0]]);art.sea.closePath();
  const shore=[];for(let i=0;i<64;i++){const a=i*TAU/64;let r=4;while(r<140&&(lakeDist(LAKE.x+Math.cos(a)*r,LAKE.z-20+Math.sin(a)*r)<0||hypot(LAKE.x+Math.cos(a)*r-LAKE.ix,LAKE.z-20+Math.sin(a)*r-LAKE.iz)<LAKE.ir+1))r+=1.5;shore.push([LAKE.x+Math.cos(a)*r,LAKE.z-20+Math.sin(a)*r]);}
  poly(art.lake,shore);art.lake.closePath();art.lake.moveTo(LAKE.ix+LAKE.ir,LAKE.iz);art.lake.arc(LAKE.ix,LAKE.iz,LAKE.ir,0,TAU);
  poly(art.rail,RAIL.map(p=>[p.x,p.z]));
  for(const r of Roads.list)poly(art.roads[r.cls]||art.roads[0],r.path);
  for(const {z,hw} of bridges)for(const s of [-1,1])poly(art.bridges,[[river(z)-24,z+s*(hw+1)],[river(z)+24,z+s*(hw+1)]]);
  // Plot lines beside the roads: rows of fields and gardens, as on a cadastral map.
  const free=(x,z,d)=>land(x,z)&&roadDist(x,z)>d&&bank(x,z)>4&&lakeDist(x,z)>4&&x>WORLD.x0&&z>WORLD.z0&&z<WORLD.z1;
  for(const r of Roads.list){
   if(r.cls===3)continue;const rows=r.cls===1?[34]:[26,58];
   for(const s of [-1,1])for(const off of rows){
    let on=false;
    for(let i=0;i+1<r.path.length;i++){
     const [x,z]=r.path[i],dx=r.path[i+1][0]-x,dz=r.path[i+1][1]-z,l=hypot(dx,dz)||1,a=x-dz/l*off*s,b=z+dx/l*off*s;
     if(free(a,b,off*.72)&&Props.hash(Math.round(x/60),off+s)>.16){on?art.plots.lineTo(a,b):art.plots.moveTo(a,b);on=true;}else on=false;
    }
   }
   for(let i=2;i<r.path.length;i+=3){
    const [x,z]=r.path[i],dx=r.path[i][0]-r.path[i-1][0],dz=r.path[i][1]-r.path[i-1][1],l=hypot(dx,dz)||1;
    for(const s of [-1,1]){const q=Props.hash(x*.3+s,z*.7);if(q<.42)continue;
     const len=q>.8?58:26;let to=6;while(to<len&&free(x-dz/l*(to+4)*s,z+dx/l*(to+4)*s,(to+4)*.72))to+=4;
     if(to>12)poly(art.plots,[[x-dz/l*5*s,z+dx/l*5*s],[x-dz/l*to*s,z+dx/l*to*s]]);}
   }
  }
  for(const [x,z,w,d] of county.homes){art.homes.rect(x-w/2,z-d/2,w,d);if(w<17){const a=w/2+5,b=d/2+7;poly(art.plots,[[x-a,z-b],[x+a,z-b],[x+a,z+b],[x-a,z+b],[x-a,z-b]]);}}
  let i=0;for(const b of county.blocks.values())for(const f of b.flora)if(isTree(f.type)&&i++%3===0){art.trees.moveTo(f.x+1.6,f.z);art.trees.arc(f.x,f.z,1.6,0,TAU);}
 }
 function size(){
  dpr=min(2,window.devicePixelRatio||1);W=innerWidth;H=innerHeight;ui=clamp(min(H/800,W/900),.78,1.5);
  if(!canvas||canvas.width===Math.round(W*dpr)&&canvas.height===Math.round(H*dpr))return;
  canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);
 }
 // Without a goal the map proposes the nearest place not seen yet.
 function aim(){
  if(target)return {x:target.x,z:target.z};
  const me=focus();let best=null;
  for(const [name,x,z] of places){const d=hypot(x-me.x,z-me.z),k=player.seen?.includes(name)?d*2.6:d;if(d>140&&!['Hunter Woods','Crash Site'].includes(name)&&(!best||k<best.k))best={k,x,z,hint:true};}
  return best;
 }
 function open(){
  size();const me=focus(),to=aim()||me;
  const span=max(420,abs(to.x-me.x)*1.5/(W/H),abs(to.z-me.z)*1.6);
  A.x=(me.x+to.x)/2;A.z=(me.z+to.z)/2;A.k=clamp(H/span,limit(),2.4);A.cursor=null;hold();draw();
 }
 const limit=()=>max(H/(WORLD.z1-WORLD.z0+160),W/(WORLD.fx+WORLD.size-WORLD.x0+500));
 function hold(){A.x=clamp(A.x,WORLD.x0-60,WORLD.fx+WORLD.size);A.z=clamp(A.z,WORLD.z0-20,WORLD.z1+20);}
 const at=(px,py)=>({x:A.x+(px-W/2)/A.k,z:A.z+(py-H/2)/A.k}),sx=x=>W/2+(x-A.x)*A.k,sy=z=>H/2+(z-A.z)*A.k;
 const stroke=(path,col,px,metres=0,dash=null)=>{c.strokeStyle=col;c.lineWidth=max(px/A.k,metres);c.setLineDash(dash?dash.map(q=>q/A.k):[]);c.stroke(path);};
 function label(t,x,y,px,col,{space=0,align='center',weight=500,base='middle'}={}){c.font=weight+' '+(px*ui).toFixed(1)+'px '+FONT;if('letterSpacing' in c)c.letterSpacing=space*ui+'px';c.textAlign=align;c.textBaseline=base;c.fillStyle=col;c.fillText(t,x,y);const w=c.measureText(t).width;if('letterSpacing' in c)c.letterSpacing='0px';return w;}
 // A value in a thin frame: heading set into the edge, one corner cut off.
 function frame(x,y,w,h,head,side=1){
  c.font='600 '+(9.5*ui)+'px '+FONT;const l=c.measureText(head).width+10*ui,k=9*ui;
  c.beginPath();c.moveTo(x+l,y);c.lineTo(x+w-(side>0?0:k),y);c.lineTo(x+w,y+(side>0?0:k));c.lineTo(x+w,y+h-(side>0?k:0));c.lineTo(x+w-(side>0?k:0),y+h);c.lineTo(x+k*.55,y+h);c.lineTo(x,y+h-k*.55);c.lineTo(x,y+k*.4);
  c.fillStyle='rgba(22,22,27,.78)';c.fill();c.lineWidth=1;c.setLineDash([]);c.strokeStyle='rgba(236,236,242,.5)';c.stroke();
  label(head,x+5*ui,y,9.5,'rgba(236,236,242,.72)',{align:'left',weight:600});
 }
 function line(pts){c.beginPath();pts.forEach(([x,z],i)=>i?c.lineTo(sx(x),sy(z)):c.moveTo(sx(x),sy(z)));}
 const speed=()=>driving?17:4.2;
 // ZEIT is real playing time; ANKUNFT is the hour the game's clock will show.
 const rate=()=>{const D=typeof Daycycle!=='undefined'?Daycycle:null;return D?D.speed*1440/D.length:1;};
 const span=len=>{const t=len/speed();return t<55?max(5,Math.round(t/5)*5)+' s':Math.round(t/60)+' min';};
 const hour=len=>{const m=floor(((typeof Daycycle!=='undefined'?Daycycle.time:1)*60+len/speed()*rate()))%1440;return String(floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');};
 const far=len=>len<950?Math.round(len/10)*10+' m':(len/1000).toFixed(1).replace('.',',')+' km';
 function draw(){
  if(!canvas||typeof Path2D==='undefined')return;size();if(!art)build();c=canvas.getContext('2d');
  c.setTransform(dpr,0,0,dpr,0,0);c.fillStyle='#1b1b20';c.fillRect(0,0,W,H);
  const g=c.createRadialGradient(W/2,H/2,H*.2,W/2,H/2,max(W,H)*.72);g.addColorStop(0,'rgba(38,38,45,.75)');g.addColorStop(1,'rgba(14,14,18,.9)');c.fillStyle=g;c.fillRect(0,0,W,H);
  c.save();c.translate(W/2,H/2);c.scale(A.k,A.k);c.translate(-A.x,-A.z);c.lineJoin=c.lineCap='round';
  if(A.k>.55){c.fillStyle='rgba(52,52,60,'+min(.5,(A.k-.5)*.9)+')';c.fill(art.trees);}
  stroke(art.thin,'rgba(58,58,67,.5)',.7);stroke(art.bold,'rgba(66,66,76,.62)',.9);
  stroke(art.plots,'rgba(66,66,75,.8)',.8);
  c.fillStyle='#141418';c.fill(art.sea);stroke(art.sea,'#3a3a43',2.4,7);
  c.fillStyle='#2b2b32';c.fill(art.river);stroke(art.river,'#3a3a43',1);c.fill(art.lake,'evenodd');stroke(art.lake,'#3a3a43',1);
  stroke(art.rail,'#3c3c45',1.4,0,[6,5]);
  stroke(art.roads[2],'#34343c',1.1,2);
  for(const [i,m,px] of [[0,7.5,2.2],[3,5,1.8],[1,20,4.4]]){stroke(art.roads[i],'#202026',px+2,m+4);}
  for(const [i,m,px] of [[0,7.5,2.2],[3,5,1.8],[1,20,4.4]])stroke(art.roads[i],i===1?'#45454f':LIFT,px,m);
  stroke(art.bridges,'#6a6a76',1);
  c.fillStyle='#33333b';c.fill(art.homes);if(A.k>.45)stroke(art.homes,'#50505b',.8);
  c.setLineDash([]);
  const me=focus(),to=aim(),way=to?Route.find(me,to):null;
  // The streets around the start and the goal light up a little.
  if(way)for(const [p,r] of [[me,130],[to,90]]){
   const q=c.createRadialGradient(p.x,p.z,0,p.x,p.z,r/max(.5,A.k*.9));q.addColorStop(0,'rgba(240,140,45,.75)');q.addColorStop(1,'rgba(240,140,45,0)');
   for(const i of [0,1,3]){c.strokeStyle=q;c.lineWidth=max(1.2/A.k,2);c.stroke(art.roads[i]);}
   c.lineWidth=1/A.k;c.stroke(art.plots);
  }
  c.restore();
  // Edge of the county.
  c.fillStyle='rgba(10,10,13,.55)';const L=sx(WORLD.x0),U=sy(WORLD.z0),D=sy(WORLD.z1);if(L>0)c.fillRect(0,0,L,H);if(U>0)c.fillRect(max(0,L),0,W,U);if(D<H)c.fillRect(max(0,L),D,W,H-D);
  c.lineJoin=c.lineCap='round';
  if(way){
   for(const a of way.alts){line(a.pts);c.setLineDash([.1,5.2*ui]);c.lineWidth=2.3*ui;c.strokeStyle='#d9a878';c.stroke();}
   c.setLineDash(to.hint?[9*ui,7*ui]:[]);line(way.main.pts);
   c.save();c.shadowColor='rgba(255,140,35,.95)';c.strokeStyle='rgba(244,152,58,.5)';c.lineWidth=7*ui;c.shadowBlur=34*dpr;c.stroke();c.shadowBlur=13*dpr;c.strokeStyle='#f0a04a';c.lineWidth=3.6*ui;c.stroke();c.restore();
   c.strokeStyle='#ffd7a0';c.lineWidth=1.3*ui;c.stroke();c.setLineDash([]);
  }
  // Names, small and spaced, below everything that matters.
  for(const [n,x,z] of [['Pinebrook',0,-112],['Millbrook',-756,300],['North Ridge',-300,-440],['Silver Pines',-250,560],['West County',-900,190],['East Valley',300,-380],['Elk River',212,150],['Cape Haven',505,-140]])label(n.toUpperCase(),sx(x),sy(z),11,'rgba(205,205,216,.44)',{space:3});
  for(const [name,x,z] of places){
   const known=!player.seen||player.seen.includes(name);if(!known&&['Hunter Woods','Crash Site'].includes(name))continue;
   if(name==='Millbrook'&&known)continue;const a=sx(x),b=sy(z);
   c.beginPath();c.arc(a,b,(known?3:7)*ui,0,TAU);c.strokeStyle=known?'#d8d8e0':'rgba(216,216,224,.55)';c.lineWidth=1.2;c.stroke();
   if(known){c.fillStyle='#d8d8e0';c.fill();label(name,a,b-13*ui,12.5,'#d8d8e0',{weight:500,space:.4});}else label('?',a,b+.5,10,'rgba(216,216,224,.85)',{weight:600});
  }
  const shown=[];c.fillStyle='rgba(240,170,90,.75)';
  for(const i of county.items){if(i.collected||i.home&&i.home!==county.openHouse)continue;const x=sx(i.x),y=sy(i.z);if(shown.some(q=>abs(q[0]-x)+abs(q[1]-y)<26*ui))continue;shown.push([x,y]);c.save();c.translate(x,y);c.rotate(PI_4);c.fillRect(-2*ui,-2*ui,4*ui,4*ui);c.restore();}
  for(const f of fleet){if(f===car||A.k<.5)continue;c.strokeStyle='rgba(216,216,224,.6)';c.lineWidth=1;c.strokeRect(sx(f.x)-2.6*ui,sy(f.z)-2.6*ui,5.2*ui,5.2*ui);}
  const horde=Horde.marker();
  if(horde){const x=sx(horde.x),y=sy(horde.z);for(const r of [6,12,19]){c.beginPath();c.arc(x,y,r*ui,0,TAU);c.strokeStyle='rgba(255,84,66,'+(1.1-r*.045)+')';c.lineWidth=1.4;c.stroke();}label('HORDE '+(horde.count||''),x,y-28*ui,11,'#ff7a68',{weight:600,space:1});}
  if(!driving&&dist(car,player)*A.k>16){const x=sx(car.x),y=sy(car.z);c.fillStyle='#f4f4f8';carIcon(x,y,1);label('DEIN WAGEN',x,y+15*ui,9.5,'rgba(244,244,248,.75)',{weight:600,space:1});}
  if(target&&way)pin(sx(to.x),sy(to.z));
  arrow(sx(me.x),sy(me.z),driving?car.yaw:player.yaw);
  if(A.cursor){const x=sx(A.cursor.x),y=sy(A.cursor.z);c.strokeStyle='#fff';c.lineWidth=1.6;c.beginPath();c.arc(x,y,11,0,TAU);for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){c.moveTo(x+a*7,y+b*7);c.lineTo(x+a*18,y+b*18);}c.stroke();}
  panel(way,to);
 }
 const PI_4=Math.PI/4;
 function carIcon(x,y,s){s*=ui;c.beginPath();c.moveTo(x-8*s,y+3*s);c.lineTo(x-8*s,y-.5*s);c.lineTo(x-5.4*s,y-1.4*s);c.lineTo(x-3.6*s,y-5*s);c.lineTo(x+3.6*s,y-5*s);c.lineTo(x+5.4*s,y-1.4*s);c.lineTo(x+8*s,y-.5*s);c.lineTo(x+8*s,y+3*s);c.closePath();c.fill();c.fillRect(x-6.6*s,y+3*s,3*s,2.2*s);c.fillRect(x+3.6*s,y+3*s,3*s,2.2*s);}
 function footIcon(x,y,s){s*=ui;c.beginPath();c.arc(x+.4*s,y-6*s,1.9*s,0,TAU);c.fill();c.lineWidth=1.9*s;c.lineCap='round';c.strokeStyle=c.fillStyle;c.beginPath();c.moveTo(x,y-3*s);c.lineTo(x-.3*s,y+1*s);c.lineTo(x+2.4*s,y+5.6*s);c.moveTo(x-.3*s,y+1*s);c.lineTo(x-2.6*s,y+5.6*s);c.moveTo(x-2.8*s,y+.2*s);c.lineTo(x,y-2.6*s);c.lineTo(x+3*s,y-.4*s);c.stroke();}
 function pin(x,y){const s=1.15*ui;c.save();c.shadowColor='rgba(255,160,70,.8)';c.shadowBlur=14*dpr;c.fillStyle='#fff';c.beginPath();c.moveTo(x,y);c.bezierCurveTo(x-3*s,y-7*s,x-8.5*s,y-10*s,x-8.5*s,y-16*s);c.arc(x,y-16*s,8.5*s,Math.PI,0);c.bezierCurveTo(x+8.5*s,y-10*s,x+3*s,y-7*s,x,y);c.fill();c.restore();c.fillStyle='#26262c';c.beginPath();c.arc(x,y-16*s,3.6*s,0,TAU);c.fill();}
 function arrow(x,y,yaw){c.save();c.translate(x,y);c.rotate(Math.PI-yaw);c.scale(ui*1.1,ui*1.1);c.shadowColor='rgba(0,0,0,.8)';c.shadowBlur=8*dpr;c.beginPath();c.moveTo(0,-11);c.lineTo(7,8);c.lineTo(0,4.4);c.lineTo(-7,8);c.closePath();c.fillStyle='#fff';c.fill();c.restore();}
 function panel(way,to){
  const len=way?way.main.len:0,wide=W>700,x0=max(W*.018,14),y0=wide?max(H*.24,150):H-196*ui,w=(wide?88:min(84,(W-28-24)/4/ui))*ui,h=38*ui,gap=wide?50*ui:0;
  const box=(i,head,value)=>{const x=wide?x0:x0+i*(w+8),y=y0+i*gap;frame(x,y,w,h,head);if(value)label(value,x+w/2,y+h/2+2*ui,17,'#f0f0f5',{weight:400});return [x,y];};
  box(0,'ZEIT',way?span(len):'–');
  {const [x,y]=box(1,'WIE');c.fillStyle=driving?'#fff':'rgba(255,255,255,.3)';carIcon(x+w*.32,y+h/2+2*ui,1.05);c.fillStyle=driving?'rgba(255,255,255,.3)':'#fff';footIcon(x+w*.7,y+h/2+2*ui,1.05);}
  box(2,'STRECKE',way?far(len):'–');box(3,'ANKUNFT',way?hour(len):'–');
  if(way)way.alts.forEach((a,i)=>{ // a tag on the middle of every other way
   const p=a.pts[floor(a.pts.length*(i?.6:.45))],x=sx(p[0]),y=sy(p[1]),bw=72*ui,bh=32*ui,up=y>H*.3,bx=clamp(x-bw/2-14*ui,x0+(wide?w+20:0),W-bw-12),by=up?y-bh-24*ui:y+24*ui;
   if(x<0||x>W||y<0||y>H)return;
   c.beginPath();c.arc(x,y,3*ui,0,TAU);c.moveTo(x,y);c.lineTo(bx+bw*.8,up?by+bh:by);c.strokeStyle='rgba(236,236,242,.6)';c.lineWidth=1;c.stroke();
   frame(bx,by,bw,bh,'ZEIT',-1);label(span(a.len),bx+bw/2,by+bh/2+2*ui,14.5,'#e8e8ee',{weight:400});
  });
  if(!wide||!way)return;
  // Foot of the sheet: the climb along the way and where you stand.
  const cx=W/2,y=H-46*ui,a=118*ui,p=way.main.pts,ys=[];for(let i=0;i<=16;i++){const q=p[Math.round(i/16*(p.length-1))];ys.push(baseY(q[0],q[1]));}
  const lo=min(...ys),hi=max(...ys,lo+4);
  c.strokeStyle='rgba(236,236,242,.75)';c.lineWidth=1.1;c.beginPath();ys.forEach((q,i)=>{const X=cx-a+i/16*2*a,Y=y+8*ui-(q-lo)/(hi-lo)*16*ui;i?c.lineTo(X,Y):c.moveTo(X,Y);});c.stroke();
  c.fillStyle='#fff';for(const [i,r] of [[0,3],[16,3]]){c.beginPath();c.arc(cx-a+i/16*2*a,y+8*ui-(ys[i]-lo)/(hi-lo)*16*ui,r*ui,0,TAU);c.fill();}
  const me=focus();
  for(const s of [-1,1]){const x=cx+s*(a+14*ui);c.beginPath();c.moveTo(x+s*4,y-16*ui);c.lineTo(x,y-11*ui);c.lineTo(x,y+11*ui);c.lineTo(x+s*4,y+16*ui);c.strokeStyle='rgba(236,236,242,.45)';c.stroke();}
  label('HÖHE',cx-a-26*ui,y-8*ui,9,'rgba(236,236,242,.6)',{align:'right',weight:600,space:.6});label(Math.round(hi-lo)+' m',cx-a-26*ui,y+6*ui,13,'#e8e8ee',{align:'right',weight:400});
  label('STANDORT',cx+a+26*ui,y-8*ui,9,'rgba(236,236,242,.6)',{align:'left',weight:600,space:.6});label((44.8-me.z/111000).toFixed(4).replace('.',',')+' N   '+(68.2-me.x/79000).toFixed(4).replace('.',',')+' W',cx+a+26*ui,y+6*ui,13,'#e8e8ee',{align:'left',weight:400});
 }
 function zoom(f,px=W/2,py=H/2){const p=at(px,py);A.k=clamp(A.k*f,limit(),3.2);A.x=p.x-(px-W/2)/A.k;A.z=p.z-(py-H/2)/A.k;hold();}
 let waiting=false;const soon=()=>{if(waiting)return;waiting=true;requestAnimationFrame(()=>{waiting=false;if(mode==='map')draw();});};
 function bindMap(){
  if(canvas.dataset)canvas.dataset.bound='1';
  canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture?.(e.pointerId);drag.set(e.pointerId,[e.clientX,e.clientY]);if(drag.size===1)moved=0;pinch=0;});
  canvas.addEventListener('pointermove',e=>{
   const p=drag.get(e.pointerId);if(!p)return;const dx=e.clientX-p[0],dy=e.clientY-p[1];p[0]=e.clientX;p[1]=e.clientY;moved+=abs(dx)+abs(dy);if(moved<6)return;
   A.x-=dx/A.k/drag.size;A.z-=dy/A.k/drag.size;hold();
   if(drag.size===2){const [a,b]=[...drag.values()],d=hypot(a[0]-b[0],a[1]-b[1]);if(pinch)zoom(d/pinch,(a[0]+b[0])/2,(a[1]+b[1])/2);pinch=d;}
   soon();
  });
  for(const t of ['pointerup','pointercancel'])canvas.addEventListener(t,e=>{drag.delete(e.pointerId);pinch=0;});
  canvas.addEventListener('click',e=>{
   if(moved>=6)return;const p=at(e.clientX,e.clientY);if(p.x<WORLD.x0||p.z<WORLD.z0||p.z>WORLD.z1||!land(p.x,p.z))return;
   target=target&&hypot(sx(target.x)-e.clientX,sy(target.z)-e.clientY)<16?null:p;sound.ui?.('click');save();atlas();
  });
  canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-clamp(e.deltaY,-200,200)*.0016),e.clientX,e.clientY);soon();},{passive:false});
  window.addEventListener('resize',()=>{if(mode==='map'&&!(typeof Holo!=='undefined'&&Holo.open))draw();});
 }
 A.zoom=f=>{zoom(f);draw();};
 A.pan=(dx,dz)=>{A.x+=dx;A.z+=dz;hold();};
 return A;
})();
