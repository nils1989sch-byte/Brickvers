'use strict';
// Chapter 3 of the story: the service passages behind the tunnel. Corridors and
// rooms on one plan (PLAN), west of the map (SHAFT in terrain.js), built when
// the chapter begins. Same calls as tunnel.js, story.js asks whichever is on:
//   build() route rooms  place(d)  step(dt,d)  frame(dt)  eye()  near() use() spot()
// The way: corridor with burst steam pipes (a valve shuts them), pump room under
// water, the shelter where the family lived, the fan hall (mains on: light for
// everything beyond, and a siren that calls them all), stairs, the last room.
const Shaft=(()=>{
 const T=THREE,PI=Math.PI,X0=-1500,Z0=600,TOP=3.1,LOW=.42;
 // Plan in metres: u to the west, v to the south. [name,u0,u1,v0,v1]
 const PLAN=[['A',0,3,-22,6],['B',3,34,-22,-19],['niche',14,19,-27.5,-23],['gap1',15.5,17.5,-23,-22],['C',31,34,-40,-22],['pump',30,52,-58,-40],['D',52,66,-52,-49],['shelter',66,77,-57,-47],
  ['E',72,75,-76,-57],['fan',64,84,-98,-76],['east',50,64,-94,-91],['north',72,75,-110,-98],['F',84,100,-88.5,-85.5],['stair',97,100,-108,-88.5],['last',89,103,-119,-108]];
 const ROOM=Object.fromEntries(PLAN.map(([n,a,b,c,d])=>[n,{a,b,c,d}]));
 const PATH=[[1.5,4,1.5],[1.5,-20.5,1.5],[32.5,-20.5,1.5],[32.5,-42,1.5],[33,-48,7],[50,-50.5,7],[52,-50.5,1.5],[66,-50.5,1.5],[73.5,-51.5,4],[73.5,-57,1.5],[73.5,-76,1.5],[74,-86,8],[82.5,-87,1.6],[98.5,-87,1.5],[98.5,-108,1.5],[96.5,-113,5]];
 const STEAM=26,VALVE={u:16.5,v:-27.1},LEVER={u:78.6,v:-97.6},FAN={u:84.2,v:-87},EXIT={u:95,v:-119},KIN={u:91.7,v:-114.2},RISE=3.2,SINK=.62,WATER=-.17,HOLD=40;
 const X=u=>X0-u,Z=v=>Z0+v,U=x=>X0-x,V=z=>z-Z0;
 const S={on:false,build,place,step,frame,eye,near,use,leave,route:[],rooms:[],length:0,phase:'way',X,Z,PLAN,ROOM,STEAM,VALVE,LEVER,FAN,EXIT,KIN,air:null};
 let hall=null,t=0,look=null,state=31,fan=null,spin=0,turn=0,wheel=null,handle=null,shutters=[],plug=null,leaf=null,outside=null,tubes=[],mats=null,lampsOff=[],lampsOn=[],burn=0,sent=0,waveT=0,opened=0,water=null,ring=0,shown=0,sleepers=[];
 const rnd=(a=0,b=1)=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return a+(b-a)*state/4294967296;};
 const inside=(n,u,v,m=0)=>{const r=ROOM[n];return u>r.a-m&&u<r.b+m&&v>r.c-m&&v<r.d+m;};
 // Height of the floor: the pump room lies lower, the last room up the stairs.
 function height(u,v){
  if(inside('pump',u,v)){
   if(u>31&&u<34&&v>-42.6)return -SINK*(1-smooth(-42.5,-40.1,v));
   if(v>-52&&v<-49&&u>49.4)return -SINK*(1-smooth(49.5,51.9,u));
   return -SINK;
  }
  if(v<-90&&u>88)return RISE*clamp((-90-v)/16);
  return 0;
 }

 // ---------- Walls from the plan ----------
 const C=.5,A0=-8,B0=-122,NA=232,NB=262;
 function raster(){
  const f=new Uint8Array(NA*NB);
  for(const [,a,b,c,d] of PLAN)for(let j=Math.round((c-B0)/C);j<Math.round((d-B0)/C);j++)for(let i=Math.round((a-A0)/C);i<Math.round((b-A0)/C);i++)f[j*NA+i]=1;
  return f;
 }
 // Runs of wall: {u0,u1,v,side:'n'|'s'} or {v0,v1,u,side:'w'|'e'}, h: floor there.
 function edges(f){
  const out=[],at=(i,j)=>i<0||j<0||i>=NA||j>=NB?0:f[j*NA+i],h=(i,j)=>height(A0+(i+.5)*C,B0+(j+.5)*C);
  const scan=(n,m,cell,make)=>{for(let a=0;a<n;a++){let run=null;for(let b=0;b<=m;b++){const [i,j,p,q]=cell(a,b),on=b<m&&at(i,j)&&!at(p,q),y=on?h(i,j):0;
    if(run&&(!on||abs(y-run.h)>.02)){out.push(make(a,run.b,b,run.h));run=null;}if(on&&!run)run={b,h:y};}}};
  scan(NB,NA,(a,b)=>[b,a,b,a-1],(a,p,q,h)=>({side:'n',v:B0+a*C,u0:A0+p*C,u1:A0+q*C,h}));
  scan(NB,NA,(a,b)=>[b,a,b,a+1],(a,p,q,h)=>({side:'s',v:B0+(a+1)*C,u0:A0+p*C,u1:A0+q*C,h}));
  scan(NA,NB,(a,b)=>[a,b,a+1,b],(a,p,q,h)=>({side:'w',u:A0+(a+1)*C,v0:B0+p*C,v1:B0+q*C,h}));
  scan(NA,NB,(a,b)=>[a,b,a-1,b],(a,p,q,h)=>({side:'e',u:A0+a*C,v0:B0+p*C,v1:B0+q*C,h}));
  return out;
 }
 function build(){
  if(hall)return S;
  const y0=ground(X(50),Z(-56)),R=S.route,f=raster(),E=edges(f);let s=0;
  PATH.forEach(([u,v,w],i)=>{
   if(!i){R.push({x:X(u),z:Z(v),yaw:PI,w,d:0,s:0,road:null,t:0});return;}
   const [a,b,q]=PATH[i-1],l=hypot(u-a,v-b),n=Math.ceil(l/1.5),yaw=Math.atan2(-(u-a),v-b);
   for(let k=1;k<=n;k++)R.push({x:X(mix(a,u,k/n)),z:Z(mix(b,v,k/n)),yaw,w:mix(q,w,k/n),d:s+l*k/n,s:s+l*k/n,road:null,t:s});s+=l;
  });
  S.length=s;S.rooms=PLAN.map(([,a,b,c,d])=>({x:X((a+b)/2),z:Z((c+d)/2),hw:(b-a)/2-.8,hd:(d-c)/2-.8}));
  const solid=(u,v,w,d,tall)=>{const o=county.solid(X(u),Z(v),w,d);if(tall)o.tall=2;return o;};S.solid=solid;
  for(const e of E)if(e.v!=null){const o=e.side==='n'?-.2:.2;solid((e.u0+e.u1)/2,e.v+o,(e.u1-e.u0)/2+.2,.2,true);}else{const o=e.side==='w'?.2:-.2;solid(e.u+o,(e.v0+e.v1)/2,.2,(e.v1-e.v0)/2+.2,true);}
  // Kerbs beside the two ramps of the pump room.
  for(const [u,v,w,d] of [[30.95,-41.2,.08,1.25],[34.05,-41.2,.08,1.25],[50.7,-52.05,1.25,.08],[50.7,-48.95,1.25,.08]])solid(u,v,w,d).over=.75;
  plug=solid(FAN.u,FAN.v,.28,1.6);plug.tall=2;plug.rail=true;
  const into=new T.Group();into.position.set(X0,y0,Z0);into.visible=false;county.scene.add(into);
  const out=new T.Group();out.userData.reach=0;
  hall=S.hall={sign:1,hall:true,tube:true,small:true,name:'WARTUNGSGANG',x:X(47.5),z:Z(-54.5),hw:77.5,hd:90.5,floor:y0+.06,inside:into,outside:out,doors:[],lamps:[],glow:[],sky:[],dim:.5,power:'off',alarm:0,level:(x,z)=>height(U(x),V(z))};
  county.halls.push(hall);if(typeof Places!=='undefined'&&Places.Paths)hall.paths=new Places.Paths(hall);
  S.y=y0;S.gates=[solid(63.8,-92.5,.2,1.5,true),solid(73.5,-98.2,1.5,.2,true)];
  things();
  if(typeof Places!=='undefined'&&Places?.bake)furnish(into,E,f);
  for(const n of Story.NOTES)if(n.ch===3){n.x=X(n.u);n.z=Z(n.v);n.y=hall.floor+height(n.u,n.v)+n.up-ground(n.x,n.z);n.y0=ground(n.x,n.z);}
  return S;
 }
 // Solid things by hand: [u,v,half w,half d,height] (height 0: up to the ceiling).
 const PUMPS=[[38,-55,1],[44,-55,1],[41.4,-44.6,0]],PILLARS=[[37,-49.6],[45,-49.6]],BEDS=[[67.3,-54.9],[67.3,-52.6]];
 function things(){
  const s=(u,v,w,d,h)=>{const o=S.solid(u,v,w,d);if(h)o.over=h;else o.tall=2;return o;};
  for(const [u,v] of PUMPS)s(u,v,1.25,.85,1.15);for(const [u,v] of PILLARS)s(u,v,.36,.36,0);
  s(18.4,-25.2,.4,1.2,1.1);s(9,-21.7,.7,.25,1);
  for(const [u,v] of BEDS)s(u,v,1.05,.45,.55);s(70.6,-49.4,.75,.5,.78);s(75.9,-56.4,.8,.4,1.0);s(76.3,-49.2,.45,.9,1);
  for(const [u,v,w,d,h] of [[69,-84,1,.7,1.1],[69.2,-90.4,.7,1,1.1],[76.6,-82,.7,.7,1.1],[77.2,-92.4,1.1,.6,1.1],[66.4,-79,.9,.9,1.1],[81.6,-79.2,1.3,1,1.2]])s(u,v,w,d,h);
  s(LEVER.u,-97.75,.55,.25,0);
  s(89.9,-110.2,.6,.6,.9);s(101.9,-111,.5,1,1);
 }

 // ---------- What stands there ----------
 function paper(draw,w=.5,h=.36){ // a child's drawing
  if(typeof document==='undefined'||!document.createElement('canvas').getContext?.('2d')?.measureText?.('x')?.width)return null;
  const c=document.createElement('canvas'),g=c.getContext('2d');c.width=256;c.height=Math.round(256*h/w);g.fillStyle='#e9e1cd';g.fillRect(0,0,c.width,c.height);g.lineCap=g.lineJoin='round';
  let s=draw.length*77+41;const R=()=>(s=(s*16807)%2147483647)/2147483647;
  const line=(p,col,wd=5)=>{g.strokeStyle=col;for(let k=0;k<2;k++){g.globalAlpha=.6;g.lineWidth=wd*(.7+.5*R());g.beginPath();p.forEach(([x,y],i)=>{const a=x*2.56+(R()-.5)*3,b=y*c.height/72+(R()-.5)*3;i?g.lineTo(a,b):g.moveTo(a,b);});g.stroke();}g.globalAlpha=1;};
  const man=(x,y,s,col,hair)=>{const o=[];for(let i=0;i<=12;i++)o.push([x+4*s*cos(i*.524),y-14*s+4.6*s*sin(i*.524)]);line(o,'#4a3426',4);line([[x,y-9*s],[x,y]],col,9*s);line([[x-7*s,y-5*s],[x,y-8*s],[x+7*s,y-5*s]],col,4);line([[x-4*s,y+9*s],[x,y],[x+4*s,y+9*s]],'#2f4a78',4);if(hair)line([[x-4*s,y-17*s],[x-5*s,y-9*s]],hair,5);if(hair)line([[x+4*s,y-17*s],[x+5*s,y-9*s]],hair,5);};
  draw(line,man);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;const m=new T.MeshStandardMaterial({map,roughness:.95,polygonOffset:true,polygonOffsetFactor:-2});if(typeof Glow!=='undefined')Glow.lit(m);return new T.Mesh(new T.PlaneGeometry(w,h),m);
 }
 const DRAWINGS=[
  (l,m)=>{m(28,48,1.25,'#a83a2c');m(50,52,.95,'#e0b020','#8a5a2a');m(68,53,.85,'#3a78a8');l([[4,66],[96,65]],'#4a8a3a',6);const o=[];for(let i=0;i<=12;i++)o.push([86+7*cos(i*.524),12+7*sin(i*.524)]);l(o,'#e8b820',5);},
  (l,m)=>{l([[20,62],[20,34],[38,18],[56,34],[56,62],[20,62]],'#a83a2c',5);l([[33,62],[33,46],[43,46],[43,62]],'#6a4a2a',4);l([[4,63],[96,63]],'#4a8a3a',6);m(76,52,1.2,'#2f5f8a');l([[64,44],[58,44]],'#a83a2c',3);},
  (l,m)=>{l([[8,40],[70,40]],'#e8b820',9);l([[52,24],[72,40],[52,56]],'#e8b820',9);m(88,46,1.1,'#2f5f8a');},
  (l,m)=>{for(let i=0;i<9;i++)l([[6+i*11,4+(i%3)*8],[10+i*10,60-(i%2)*7]],'#1a1a1e',7);m(50,52,.8,'#3a78a8');l([[46,30],[54,30]],'#c02a1c',4);}];
 function furnish(g,E,f){
  const {bake,textPlane,shade}=Places,F=.06,tube=Tube,steel=0x4a5157,dark=0x24282c,rust=0x6d5a48,green=0x3f5a4c;
  const P=(u,v)=>[-u,v],lvl=height;
  const black=new T.MeshBasicMaterial({color:0}),box=new T.BoxGeometry(1);
  const kind=(u,v)=>inside('pump',u,v,.6)||inside('shelter',u,v,.6)?'tiled':inside('fan',u,v,.4)||v<-88.4&&u>88||inside('F',u,v,.4)?'slab':'wall';
  const Shell=ShaftSkin.shell,set=[],put=(n,u,v,h=0,yaw=rnd(0,6.28),s=1,tint=0xb0a89c,tilt=0,roll=0)=>set.push([n,-u,F+lvl(u,v)+h,v,yaw,s,tilt,roll,tint]);
  // Where signs, words and arrows are: no pilaster there. [u,v,half a width]
  const KEEP=[[3,-1,2],[3,-16,1],[3,-9,1],[3,3.8,1.6],[68.6,-98,2],[78.6,-98,1],[84,-83.4,.8],[84,-87,2.4],[82.6,-98,.8],[93,-88.5,.8],[90,-88.5,1.6],[86.6,-88.5,.8],[100,-93,.8],[100,-101,.8],[95,-119,1.8],[73.5,-98,2],[64,-92.5,2],[47.6,-58,1.2]];
  const walls=(b,list,y)=>{for(const e of list){
    const far=e.side==='n'||e.side==='w',len=(e.v!=null?e.u1-e.u0:e.v1-e.v0),n=max(1,Math.round(len/2));
    for(let i=0;i<n;i++){
     const a=(e.v!=null?e.u0:e.v0)+len*(i+.5)/n,l=len/n,u=e.v!=null?a:e.u+(e.side==='w'?.08:-.1),v=e.v!=null?e.v+(e.side==='n'?-.08:.1):a,h=e.h-y,k=kind(u,v),W=e.v!=null?l+.001:.2,D=e.v!=null?.2:l+.001,o={shade:.95+.1*rnd(),base:F+h};
     if(!far){b('slab',-u,F+h+LOW/2-.1,v,W,LOW+.2,D,{shade:.62,base:F+h});continue;}
     const m=inside('pump',u,v,.3)?SINK:.1;b(k,-u,F+h+(TOP-m)/2,v,W,TOP+m,D,o);
     if(k!=='tiled')b('slab',-u+(e.side==='w'?.12:0),F+h+.07,v+(e.side==='n'?.12:0),e.v!=null?l+.001:.05,.16,e.v!=null?.05:l+.001,{shade:.7,base:F+h-.6}); // skirting
     if(k==='slab'&&i%2===0&&!KEEP.some(([p,q,m])=>hypot(p-u,q-v)<m+.4))b('slab',-u+(e.side==='w'?.16:0),F+h+TOP/2,v+(e.side==='n'?.16:0),e.v!=null?.42:.2,TOP+.04,e.v!=null?.2:.42,{shade:1.12,base:F+h-.3});
    }}};
  const upper=e=>e.h>RISE-.02;
  g.add(Shell(b=>{
   walls(b,E.filter(e=>!upper(e)),0);
   for(const [n,a,c,d,e] of PLAN){if(n==='last'||n==='pump'||n==='stair')continue;b(n==='shelter'?'tiles':'floor',-(a+c)/2,F-.05,(d+e)/2,c-a,.1,e-d);}
   const p=ROOM.pump;b('tiles',-(p.a+p.b)/2,F-SINK-.05,(p.c+p.d)/2,p.b-p.a,.1,p.d-p.c,{shade:.85});
   for(const [u,v,w,d,ax] of [[32.5,-41.25,3,2.5,'v'],[50.7,-50.5,2.6,3,'u']]){const q=Math.atan2(SINK,2.4);b('tread',-u,F-SINK/2-.06,v,ax==='v'?w:2.56,.14,ax==='v'?2.56:d,{pitch:ax==='v'?-q:0,roll:ax==='u'?-q:0});}
   for(const [u,v,w,d] of [[30.95,-41.2,.16,2.5],[34.05,-41.2,.16,2.5],[50.7,-52.05,2.5,.16],[50.7,-48.95,2.5,.16]])b('yellow',-u,F-.05,v,w,1.1,d);
   for(const [u,v] of PILLARS){b('slab',-u,F+1.2,v,.72,3.7,.72,{base:-SINK});b('yellow',-u,F+.75,v,.76,.5,.76);}
   // Steel plates over the pipe trench along the corridors.
   const plates=(u0,v0,u1,v1)=>{const l=hypot(u1-u0,v1-v0),n=Math.round(l/1.5);for(let i=0;i<n;i++){if(rnd()<.08)continue;const k=(i+.5)/n,along=u0!==u1;b('tread',-mix(u0,u1,k),F+.006,mix(v0,v1,k),along?l/n-.03:.62,.03,along?.62:l/n-.03,{shade:.85+.3*rnd(),yaw:rnd(-.012,.012)});}};
   plates(2.3,5.6,2.3,-21);plates(3.2,-21.3,31,-21.3);plates(33.3,-22.6,33.3,-39.8);plates(52.4,-51.3,65.8,-51.3);plates(74.3,-57.4,74.3,-75.8);plates(64.4,-87,83.6,-87);plates(84.6,-87,97,-87);
   // Stairs, and the flat piece at their foot.
   b('floor',-98.5,F-.05,-89.25,3,.1,1.5);for(let i=0;i<16;i++){b('slab',-98.5,F+(i+1)*RISE/16-.6,-90.5-i,3,1.2,1.002,{shade:.9,base:-9});b('tread',-98.5,F+(i+1)*RISE/16+.004,-90.5-i,2.96,.02,.96);b('yellow',-98.5,F+(i+1)*RISE/16+.008,-90.04-i,2.96,.03,.05);}
   // Doors and their frames, cabinets built into the wall, the ring of the fan.
   for(const s of [-1,1])b('steel',-2.92,F+1.2,3.8+s*.9,.2,2.44,.16);b('steel',-2.92,F+2.4,3.8,.2,.16,1.96);
   for(const [u,v,w,d] of [[63.95,-92.5,.3,3.3],[73.5,-98.05,3.3,.3]]){b('steel',-u,2.72,v,w+.14,.5,d+.06,{tint:0xc8c8c8});if(w<1)for(const e of [-1.6,1.6])b('yellow',-u,1.3,v+e,.26,2.5,.14);else for(const e of [-1.6,1.6])b('yellow',-u-e,1.3,v,.14,2.5,.26);}
   for(const s of [-1,1])b('slab',-84.1,1.55,FAN.v+s*1.95,.3,3.1,.6);
   b('yellow',-LEVER.u,1.25,-97.82,1.2,1.9,.3);b('steel',-LEVER.u,1.25,-97.66,1.02,1.7,.03,{tint:0x9a9a9a});
   for(const [u,v] of PUMPS)b('slab',-u,-.33,v,2.5,.6,1.7,{shade:.9,base:-.8});
   b('steel',-47.6,.9,-57.85,1.6,1.3,.28);
  },true));
  const up=Shell(b=>{walls(b,E.filter(upper),RISE);const r=ROOM.last;b('floor',-(r.a+r.b)/2,F-.05,(r.c+r.d)/2,r.b-r.a,.1,r.d-r.c);b('floor',-98.5,F-.25,-107.2,3,.5,2.4);
   for(const s of [-1,1])b('yellow',-(EXIT.u+s*.98),1.25,-118.9,.2,2.5,.3);b('yellow',-EXIT.u,2.56,-118.9,2.16,.2,.3);},true);up.position.y=RISE;g.add(up);
  // Rock: black, just below the edge of the walls. Where the way climbs, a
  // black apron hangs from its edge.
  const slab=(u0,u1,v0,v1,h=LOW,y=-1)=>{const m=new T.Mesh(box,black);m.scale.set(u1-u0,h-y,v1-v0);m.position.set(-(u0+u1)/2,(h+y)/2,(v0+v1)/2);g.add(m);return m;};
  {const done=f.slice();for(let j=0;j<NB;j++)for(let i=0;i<NA;i++){if(done[j*NA+i])continue;let w=1;while(i+w<NA&&!done[j*NA+i+w])w++;let h=1;grow:for(;j+h<NB;h++){for(let k=0;k<w;k++)if(done[(j+h)*NA+i+k])break grow;}
    for(let q=0;q<h;q++)done.fill(1,(j+q)*NA+i,(j+q)*NA+i+w);slab(A0+i*C,A0+(i+w)*C,B0+j*C,B0+(j+h)*C);}
   const u1=A0+NA*C,v1=B0+NB*C;slab(A0-70,A0,B0-70,v1+70);slab(u1,u1+70,B0-70,v1+70);slab(A0,u1,B0-70,B0);slab(A0,u1,v1,v1+70);}
  for(const e of E)if(e.h>.05&&(e.side==='s'||e.side==='e')){if(e.side==='s')slab(e.u0-(e.u0===ROOM.last.a?.6:.2),e.u1+.2,e.v+.2,e.v+.6,e.h+LOW+.06);else slab(e.u-.6,e.u-.2,e.v0,e.v1,e.h+LOW+.06);}

  g.add(bake(y=>{
   const b=(u,h,v,w,H,d,c,o)=>y.box(-u,h,v,w,H,d,c,o),cy=(u,h,v,r,H,c,n=10,o)=>y.cyl(-u,h,v,r,r,H,c,n,o),pipe=(p,q,r,c,n=8)=>y.tube([-p[0],p[1],p[2]],[-q[0],q[1],q[2]],r,r,c,n);
   // Flanged pipes and cables along the high walls.
   const line=(p,q,s,tint,t=0xffffff)=>{const l=hypot(q[0]-p[0],q[2]-p[2]),n=max(1,Math.round(l/(1.95*s))),k=l/(1.95*n),al=p[2]===q[2];for(let i=0;i<n;i++)set.push(['pipe',-mix(p[0],q[0],i/n),p[1],mix(p[2],q[2],i/n),al?0:q[2]>p[2]?0:PI,k,al?0:PI/2,al?(q[0]>p[0]?PI/2:-PI/2):0,tint]);};
   const along=(u0,v0,u1,v1,ou,ov)=>{
    const u=ou*.27,v=ov*.27;line([u0+u,2.72,v0+v],[u1+u,2.72,v1+v],1.05,0xffffff);line([u0+u*.8,2.42,v0+v*.8],[u1+u*.8,2.42,v1+v*.8],.62,0xc98a66);
    y.use('metal');for(const [h,c,r] of [[2.2,0x15171a,.024],[2.15,0x6a2a22,.017],[2.11,0x1c1e22,.02]])pipe([u0+u*.45,h,v0+v*.45],[u1+u*.45,h,v1+v*.45],r,c,5);
    const l=hypot(u1-u0,v1-v0);for(let k=1;k<l;k+=2.4){const a=mix(u0,u1,k/l)+u*.55,c=mix(v0,v1,k/l)+v*.55;b(a,2.46,c,ou?.32:.05,.05,ou?.05:.32,steel);b(a-u*.5,2.42,c-v*.5,ou?.04:.05,.86,ou?.05:.04,steel);}
   };
   along(3,-19.2,3,6,-1,0);along(3,-22,14.6,-22,0,1);along(18.4,-22,31,-22,0,1);along(34,-40,34,-19,-1,0);along(52.4,-52,66,-52,0,1);along(75,-76,75,-57,-1,0);along(84.6,-88.5,97,-88.5,0,1);
   // Litter, rubble, fallen brackets.
   const NOTHERE=(u,v)=>inside('pump',u,v)||inside('stair',u,v)||inside('last',u,v);
   for(const [n,a,c,d,e] of PLAN)for(let i=0,k=(c-a)*(e-d)/3;i<k;i++){const u=rnd(a+.3,c-.3),v=rnd(d+.3,e-.3);if(NOTHERE(u,v))continue;const q=rnd();
    if(q<.4){y.use('paper');b(u,F+.012,v,rnd(.12,.3),.006,rnd(.15,.32),[0xcfcabb,0x9aa3a8,0xb8a98a][i%3],{yaw:rnd(0,6)});}
    else if(q<.75){y.use('concrete');const s=rnd(.04,.2);b(u,F+s*.3,v,s*1.4,s*.8,s,0x6a675f,{yaw:rnd(0,3),pitch:rnd(-.4,.4),shade:.7});}}
   // Burst pipes over the corridor.
   for(const d of [-1.5,0,1.5]){set.push(['pipeshort',-(STEAM+d),2.72,-21.75,0,1,PI/2,0,0xb07858]);set.push(['elbow',-(STEAM+d),2.36,-20.85,PI/2,.95,0,0,0x9a6a50]);}
   // Niche: switch cabinet, the riser with the valve.
   for(const [d,k] of [[-.82,'ubox'],[0,'ubox'],[.82,'ubox']])put(k,18.45,-25.2+d,0,PI/2,1.5,0xffffff);
   line([VALVE.u-1.6,2.42,-27.2],[VALVE.u+1.6,2.42,-27.2],1.0,0xffffff);set.push(['pipeshort',-VALVE.u,F,-27.2,0,1,0,0,0xffffff],['gatevalve',-VALVE.u,F+.84,-27.2,0,1.6,0,0,0xffffff],['pipeshort',-VALVE.u,F+1.44,-27.2,0,1.12,0,0,0xffffff]);
   put('fuses',14.9,-27.38,1.1,0,1.25,0xffffff);put('milcrate',9.35,-21.68,0,0,.85,0xffffff);put('milcrate',8.6,-21.66,0,.12,.85,0xffffff);put('milcrate',9.05,-21.7,.27,-.1,.85,0xffffff);put('firealarm',12.6,-21.98,1.45,0,1.5,0xffffff);
   // Pumps on their plinths, half under water.
   // y of the plinths' top: -.03
   for(const [u,v,big] of PUMPS){const o=(n,du,h,dv,yaw,s,tl=0,rl=0,c=0xffffff)=>set.push([n,-(u+du),h,v+dv,yaw,s,tl,rl,c]);
    o('compressor',-.42,-.03,0,PI/2,1.0);o('gatevalve',.86,-.03,0,0,1.9);o('pipe',.86,.69,0,0,.72);
    if(big){o('elbow',.86,2.05,-.12,PI/2,1.25);line([u+.86,2.32,-57.6],[u+.86,2.32,v-.3],1.1,0xffffff);}else o('elbow',.86,2.05,0,0,1.25);}
   line([30.1,2.62,-57.7],[52,2.62,-57.7],1.5,0xffffff);line([30.1,2.1,-57.75],[52,2.1,-57.75],1.0,0xc98a66);for(const u of [33.5,45.5])set.push(['gatevalve',-u,2.1,-57.75,0,1.3,0,PI/2,0xffffff]);
   put('fuses',47.2,-57.6,1.45,0,1.1,0xffffff);put('fuses',48.0,-57.6,1.45,0,1.1,0xffffff);y.use('metal');for(let i=0;i<4;i++)cy(47.05+i*.36,1.2,-57.7,.1,.04,0xcfd2cc,14,{pitch:PI/2});
   for(const [u,v,t] of [[35.4,-53.5,1.2],[50.2,-45.6,.3],[31.2,-52,2]])set.push(['drumblue',-u,-.42,v,t,1,PI/2-.12,0,0xffffff]);
   // Shelter: cots, table for three, stores.
   BEDS.forEach(([u,v],i)=>{put('bedframe',u,v,0,PI/2,1,0xffffff);put(i%2?'bedding2':'bedding1',u,v,.4,0,1,i%2?0xc4beb6:0x8e8480);});
   put('bedding2',68.9,-50.4,.02,.12,1,0xb8a890);
   const W0=0xffffff;put('bluetable',70.6,-49.4,0,0,.8,0xffffff);put('schoolchair',70.1,-48.6,0,PI,.86,0xffffff);put('schoolchair',71.2,-48.65,0,PI-.3,.86,0xffffff);put('schoolchair',71.95,-49.5,0,-PI/2+.2,.86,0xffffff);
   y.use('metal');for(const [u,v] of [[70.2,-49.2],[70.9,-49.6],[71.15,-49.2]]){cy(u,.785,v,.1,.02,0xc8ccc8,14);cy(u+.16,.785,v+.1,.035,.09,[0xa83a2c,0x3a78a8,0xe0b020][floor(rnd()*3)],8);}
   put('rackold',75.5,-56.55,0,0,1,0xffffff);put('rackold',76.45,-56.55,0,0,1,0xffffff);
   for(const [n,u,h,s] of [['food',75.4,.94,.9],['food',76.4,1.4,.9],['boxed',75.7,1.4,1.4],['boxed',75.35,1.4,1.4],['boxed',76.2,.94,1.4],['canrust',76.6,.94,1],['canrust',76.75,.94,.9],['cookware',76.5,.5,.8],['jerryred',75.5,.5,.9],['medbox',75.6,1.86,.7]])put(n,u,-56.5,h-.0,rnd(-.3,.3),s,0xe0dcd4);
   put('candles',70.95,-49.35,.73,0,.8,W0);put('notebook',70.35,-49.65,.735,.4,.9,W0);for(const [u,v,h,a] of [[72.3,-56.5,0,.2],[72.85,-56.45,0,-.3],[72.5,-56.5,.34,.5],[67,-48.4,0,.8]])put('cardboard',u,v,h,a,1,W0);put('ashcan',73.9,-56.45,0,1,.85,W0);put('door',2.96,3.0,.01,PI/2,.93,W0);put('wetsign',53.4,-49.5,0,.8,1,W0);put('cardboard',18.2,-23.6,0,.3,1,W0);put('ashcan',4,-21.55,0,2.4,.9,W0);put('ladder',33-.0+.65,-21.9+.0,0,PI/2,1.1,W0,0,-.14);
   for(const [u,v,a,q] of [[24,-21.75,PI/2,.16],[74.7,-66,0,.15],[33.75,-37.8,0,.13],[90.6,-118.5,PI/2,.2]])put('rubblerock',u,v,-.03,a,q,0xb4b0a8);
   put('tote',75.6,-47.6,0,.2,1.1,0xffffff);put('tote',74.7,-47.55,0,-.3,1.1,0xffffff);put('lpg',74,-47.5,0,1,.9,0xffffff);put('gasmask',77-.2,-52.6,.6,-PI/2,.8,0xffffff);put('jerryred',70.4,-56.6,0,.5,1,0xffffff);put('jerryred',70.8,-56.6,0,-.2,1,0xffffff);
   // Ben's sledge of cardboard.
   y.use('paper');b(72.2,F+.1,-55.4,.5,.03,.95,0xb08a5a,{yaw:.5});b(72.45,F+.2,-55.05,.5,.2,.03,0xb08a5a,{yaw:.5,pitch:-.5});y.use('linen');pipe([72.45,F+.26,-55.0],[73.1,F+.03,-54.4],.012,0xc4322a,4);
   // Fan hall: crates, a switch cabinet, drums, ducts overhead at the walls.
   const W=0xffffff;for(const [du,dv,h] of [[0,-.36,0],[0,.36,0],[.1,0,.62]])put('chest',69+du,-84+dv,h,PI/2+dv*.1,1.32,W);
   for(const [i,n] of ['drumsteel','drumred','drumrust','drumsteel','drumblue','drumred'].entries())put(n,68.87+(i%2)*.68,-91.05+floor(i/2)*.68,0,i*1.3,1,W);
   for(const [i,n] of ['drumsteel','drumblue','drumsteel','drumrust'].entries())put(n,76.27+(i%2)*.68,-82.33+floor(i/2)*.68,0,i*2,1,W);
   put('desk',77.2,-92.4,0,0,1.1,W);put('toolchest',76.6,-92.4,.86,.1,1,W);put('drill',77.9,-92.45,.86,-.3,1,W);put('wrench',77.3,-92.2,.88,.4,1,W,PI/2);
   put('generator',66.4,-79.3,0,.2,1.5,W);put('jerryred',65.8,-78.4,0,.8,1.1,W);put('jerryred',66.3,-78.35,0,-.3,1.1,W);put('lpg',67,-78.5,0,0,1,W);
   put('ubox2',81.15,-79.55,0,0,1.25,W);put('ubox2',82.35,-79.55,0,0,1.25,W);put('compressor',81.6,-78.75,0,PI/2,.8,W);
   put('weldcart',65,-96.4,0,.7,1,W);put('toolcart',80.9,-96.9,0,0,1,W);put('toolbox',80.7,-96.9,.94,.3,1.1,W);put('fuses',76.6,-97.86,1.2,0,1.3,W);put('firealarm',79.6,-97.9,1.4,0,1.6,W);
   // Air ducts on the north wall, one piece has come down.
   for(let i=0;i<6;i++)if(i!==3)set.push(['duct',-(66.2+i*1.8),2.5,-97.55,PI/2,1,0,0,W]);set.push(['duct',-70.9,.3,-96.6,1.1,1,.16,.1,W],['ductbend',-65.1,2.5,-97.5,PI/2,1,0,0,W]);for(const u of [67.1,75.5])set.push(['vent',-u,2.5,-97.25,0,1,0,0,W]);
   put('switch',LEVER.u,-97.585,1.19,0,1.25,W);put('housing',FAN.u-.2,FAN.v,1.92,0,1,W);put('ladder',84-.35,-92.6,.02,PI/2,1.15,W,0,-.16);put('searchlight',77.75,-92.0,.86,2.2,1,W);put('ashcan',64.7,-78,0,2,1,W);for(const [u,v,h,a] of [[72.6,-77.4,0,.3],[73.15,-77.3,0,-.2],[72.85,-77.35,.34,.9]])put('cardboard',u,v,h,a,1.05,W);
   for(const e of [-.32,.32])cy(LEVER.u+e,1.86,-97.62,.05,.05,0x5a1a14,12,{pitch:PI/2});
   put('duct',90.2,-86.2,.02,1.3,1,W,0,.05);put('drumsteel',87.2,-88,0,1,1,W);put('drumrust',87.9,-87.95,0,1,1,W);
   // Handrail of the stairs and stores of the last room.
   y.use('metal');for(let i=0;i<=16;i+=2)b(99.86,F+RISE*i/16+.5,-90-i,.05,1,.05,steel);pipe([99.86,F+1,-90],[99.86,F+1+RISE,-106],.03,steel);
   y.root.makeTranslation(0,RISE,0);
   for(const [du,dv,h,a] of [[-.25,0,0,PI/2],[.28,.05,0,PI/2+.08],[0,0,.38,.1]])put('milcrate',89.9+du,-110.2+dv,h,a,1.2,W);
   for(const [dv,h,a] of [[-.55,0,PI/2],[.5,0,PI/2+.1],[-.1,.38,PI/2-.2]])put('milcrate',101.9,-111+dv,h,a,1.2,W);
   put('crowbar',EXIT.u+.9,-117.75,.03,.6,1.2,W,PI/2);put('lantern',93.95,-115.75,0,.5,.8,W);put('stormlamp',100.9,-110,0,1,1.4,W);
   // Scratches where somebody pulled at the door, a crowbar, one of the straps.
   y.use('leather');pipe([EXIT.u-.5,F+.02,-118.1],[EXIT.u-.95,F+.02,-117.5],.02,0x5a4028,5);
   // Candle stubs beside them, one still burning; the lantern, long out.
   // What they lie on.
   y.use('linen');if(typeof Room!=='undefined'&&Room.quilt)y.geo(Room.quilt,-KIN.u-.05,F+.02,KIN.v+.02,1.5,.07,1.75,0x4a5250,{yaw:.07});for(const [u,v,a] of [[.3,-.62,.2],[-.24,-.5,-.1]])y.ball(-(KIN.u+u),F+.07,KIN.v+v,.24,.07,.17,0x3f4f60,{yaw:a});
   y.use('plain');for(const [u,v,h] of [[93.7,-115.4,.09],[93.85,-115.2,.05],[93.6,-115.05,.03]])cy(u,F,v,.035,h,0xe8dfc8,9);
   y.root.identity();
  },true));

  // Water of the pump room.
  if(typeof document!=='undefined'){
   const m=new T.MeshStandardMaterial({color:0x1b2c2a,roughness:.24,metalness:.1,transparent:true,opacity:.84});S.rip={value:new T.Vector4(0,0,0,9)};S.wt={value:0};
   m.onBeforeCompile=s=>{Object.assign(s.uniforms,{shRip:S.rip,shT:S.wt});s.vertexShader='varying vec3 shW;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n shW=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader='uniform vec4 shRip;uniform float shT;varying vec3 shW;\n'+s.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
     {vec2 q=shW.xz;vec2 g=.075*vec2(sin(q.x*2.1+q.y*.8+shT*.9)+.6*sin(q.x*4.7-q.y*3.1-shT*1.6),cos(q.y*2.4-q.x*.7+shT*.8)+.6*cos(q.y*5.1+q.x*2.6+shT*1.3));
      vec2 d=q-shRip.xy;float r=length(d)+1e-3,a=shRip.w;g+=d/r*sin(r*13.-shT*9.)*.22*shRip.z*exp(-r*1.1);normal=normalize(normal+(viewMatrix*vec4(g.x,0.,g.y,0.)).xyz);}`)
     .replace('#include <color_fragment>',`#include <color_fragment>
     {float f=sin(shW.x*1.3+sin(shW.z*.9))*sin(shW.z*1.1+sin(shW.x*.7+2.));diffuseColor.rgb+=vec3(.03,.034,.02)*smoothstep(.2,.9,f);
      vec2 k=shW.xz*2.1;for(int i=0;i<3;i++)k+=vec2(sin(k.y*1.7+shT*.5),cos(k.x*1.5-shT*.42))*.55;float line=pow(1.-abs(sin(k.x+k.y)),7.);diffuseColor.rgb+=vec3(.05,.066,.058)*line*smoothstep(-.3,.8,sin(shW.x*.9+shW.z*.4)*sin(shW.z*1.3-shW.x*.5+shT*.1));
      float ring=length(shW.xz-shRip.xy);diffuseColor.rgb+=vec3(.3,.36,.33)*shRip.z*pow(max(0.,sin(ring*13.-shT*9.)),6.)*exp(-ring*1.2);diffuseColor.a=mix(.8,.93,smoothstep(.1,.9,f));}`);};
   m.customProgramCacheKey=()=>'shaft-water';if(typeof Glow!=='undefined')Glow.lit(m);
   const r=ROOM.pump;water=new T.Mesh(new T.PlaneGeometry(r.b-r.a,r.d-r.c),m);water.rotation.x=-PI/2;water.position.set(-(r.a+r.b)/2,F+WATER,(r.c+r.d)/2);water.receiveShadow=true;water.renderOrder=2;g.add(water);
  }

  // Things people carried here.
  if(typeof Room!=='undefined'&&Room.set){
   put('suitcase',68.6,-56.3,0,.1,.8);put('elephant',67.1,-52.45,.55,.6,1.9);put('football',73.6,-48.4,0);put('ukulele',74.4,-56.6,.1,.4);
   put('tea',70.6,-49.45,.72,.3,.6);put('radio',76.3,-49.3,.98,-1.4,.8);put('jug',75.7,-56.4,.05);put('woodcrate',76.3,-49.2,0,1.5,1.4);put('woodcrate',76.3,-48.9,.46,1.6,1.3);put('trashbag',66.8,-47.7);put('trashbag',67.4,-47.6);put('photo',71.2,-49.7,.73,.6);put('boots',69.9,-56.4,0,.1,.7);
   for(const [n,u,v,a] of [['jerrycan',1,2.2,1],['toolbox',9.0,-21.7,.1],['extinguisher',30.4,-19.6,0],['handtruck',12,-21.4,.4],['toolbox',15,-26.6,1],['suitcase',56,-51.4,.4],['trashbag',61.2,-49.5,0],['wheelchair',60,-51.2,2],['crutches',64,-49.4,1],['handtruck',80.6,-94.6,2],['toolbox',79.8,-96.9,.6],['trashbag',74.5,-62,0],['suitcase',72.5,-70,2],['woodcrate',91,-86,.3],['extinguisher',88,-88.1,0],['crate2',101.9,-111,.4],['drumrust',56.6,-51.5,1],['drumblue',57.3,-51.55,2],['trashbag',57.9,-51.4,1],['chest',73.1,-74.3,1.5],['milcrate',1.0,-12,1.5],['campstool',101.4,-116.4,1]])put(n,u,v,n==='toolbox'&&u<10?.54:n==='crate2'?.76:0,a);
   // The family's own: a rucksack's worth of things in the last room.
   put('suitcase',90.2,-116.8,0,1.5,.8);put('boots',93.4,-112.6,0,2.6,.62);put('elephant',KIN.u-.62,KIN.v-.52,.3,.4,1.6);
   {const at=(n,du,h,dv,yaw,s=1,tl=0,c=0xffffff)=>set.push([n,-(KIN.u+du),RISE+F+h,KIN.v+dv,yaw,s,tl,0,c]);at('children',0,.03,0,0);at('mother',0,.005,0,0);at('pistol',.72,.03,-1.12,.9,.8,PI/2);}
   for(const m of Room.set(set)||[])g.add(m);
   const l=[],add=(k,u,v,size,yaw=rnd(0,6))=>l.push([k,-u,F+lvl(u,v)+.012+.001*(l.length%7),v,size,yaw]);
   for(const [n,a,c,d,e] of PLAN)if(!['pump','stair','gap1','last'].includes(n))for(let i=0,k=(c-a)*(e-d)/7;i<k;i++)add(['dirt','leaves','dirt','papers','dirt'][i%5],rnd(a+.7,c-.7),rnd(d+.7,e-.7),i%5===3?rnd(.6,.9):rnd(1,2));
   for(const [k,u,v,s] of [['pool',12,-20.6,1.3],['drag',29,-20.4,1.8],['steps',32.4,-29,1.3],['drops',32.6,-31,1.2],['pool',32.6,-36,1.6],['drag',57,-50.4,2],['pool',59.5,-50.7,1.7],['drops',63,-50.4,1.2],['pool',73.4,-68,1.5],['steps',73.6,-71,1.3],['pool',70,-88,2],['drops',78,-86,1.4],['drag',82,-87,2],['pool',80,-90,1.5]])add(k,u,v,s);
   for(let i=0;i<8;i++)add('dirt',rnd(90,102),rnd(-118,-109),rnd(1.2,2.2));
   // Under the blanket it is dark. No more than that.
   add('pool',KIN.u+1.25,KIN.v-1.05,1.25,.7);add('pool',KIN.u-.05,KIN.v-1.15,1.5,2);
   try{g.add(...[].concat(Room.stains(l)).filter(Boolean));}catch{}
  }

  // Signs, scrawls, drawings, arrows.
  const west=(m,u,h,v)=>{m.position.set(-u+.015,h,v);m.rotation.y=PI/2;g.add(m);},north=(m,u,h,v)=>{m.position.set(-u,h,v+.015);g.add(m);};
  const plate=(text,w,h=.34,o={fg:'#d9d2c0',bg:'#34424a',size:.56,glow:.4})=>textPlane(text,w,h,o),paint=(...a)=>tube.scrawl(...a);
  west(plate('WARTUNG · KEIN DURCHGANG',2.6),3,1.75,-1);north(plate('← PUMPENRAUM',1.9),6.5,1.7,-22);north(plate('DAMPF · VENTIL IM SCHALTRAUM',2.5,.34,{fg:'#1b1c1f',bg:'#c98a2c',size:.5,glow:.4}),21.4,1.65,-22);
  west(plate('PUMPENRAUM',1.7),34,1.75,-37.6);north(plate('SCHUTZRAUM 3',1.9,.36,{fg:'#ffffff',bg:'#2b5a40',size:.58,glow:.4}),63.6,1.75,-52);west(plate('LÜFTERHALLE',1.8),75,1.75,-73.4);
  north(plate('LÜFTERBREMSE',1.0,.17,{fg:'#1b1c1f',bg:'#d9d2c0',size:.7,glow:.4}),LEVER.u,2.0,-97.5);north(plate('AUSSTIEG WEST ←',2.1,.36,{fg:'#ffffff',bg:'#2b5a40',size:.56,glow:.4}),90,1.75,-88.5);
  west(paint('SIE LIEGEN IM WASSER',4.6,.95,'#c22a1c',31),34,1.55,-31.4);west(paint('LEISE',2.2,.9,'#efe9d6',11),75,1.5,-64);north(paint('STROM = LÄRM',3.4,.9,'#c22a1c',57),68.6,1.5,-98);north(paint('HIER WAREN 41',2.4,.55,'#efe9d6',5),70,1.62,-57);
  const pics=DRAWINGS.map(d=>paper(d));if(pics[0]){[[67.4,1.15],[68.1,1.35],[68.8,1.1],[72.2,1.2]].forEach(([u,h],i)=>{const m=pics[i];m.rotation.z=(i%2?-1:1)*.06;north(m,u,h,-57);});}
  g.add(bake(y=>{
   const col=0xf2c22e,o={lit:true,shade:.6},N=(u,v,h=.72)=>{y.box(-u,h,v+.02,.6,.045,.012,col,o);y.box(-u-.2,h+.09,v+.02,.3,.045,.012,col,{...o,roll:-.62});y.box(-u-.2,h-.09,v+.02,.3,.045,.012,col,{...o,roll:.62});};
   const W=(u,v,h=.72)=>{y.box(-u+.02,h,v,.012,.045,.6,col,o);y.box(-u+.02,h+.09,v-.2,.012,.045,.3,col,{...o,pitch:.62});y.box(-u+.02,h-.09,v-.2,.012,.045,.3,col,{...o,pitch:-.62});};
   W(3,1);W(3,-9);W(3,-16);N(8,-22);N(22.8,-22);N(29.6,-22);W(34,-24);W(34,-35);N(55,-52);N(61,-52);W(75,-59.5);W(75,-68);N(82.6,-98);W(84,-83.4);N(86.6,-88.5);N(93,-88.5);
   // The last one is not finished; the chalk lies in pieces below it.
   W(100,-93,F+.7+RISE*3/16);W(100,-101,.7+RISE*11/16);
   y.box(-102.98,RISE+.75,-114.6,.012,.045,.42,col,o);for(const [u,v,a] of [[102.6,-114.2,.3],[102.5,-114.7,1.4],[102.72,-114.9,2.4]])y.box(-u,RISE+F+.015,v,.07,.02,.02,col,{...o,yaw:a});
   // Small lights that need no mains.
   for(const [u,h,v] of [[93.7,RISE+F+.11,-115.4],[70.95,.9,-49.35]])y.ball(-u,h,v,.012,.028,.012,0xffc060,{lit:true,shade:2.4});
  },true));

  // ---------- Moving parts ----------
  const unit=(draw,u,h,v)=>{const m=new T.Group();m.add(bake(draw,true));m.position.set(-u,h,v);g.add(m);return m;};
  // One piece of the kit that moves: a group round its own axis.
  const piece=(name,u,h,v,yaw=0,s=1,tint=0xffffff)=>{const m=new T.Group();if(typeof Room!=='undefined'&&Room.set)for(const q of Room.set([[name,0,0,0,yaw,s,0,0,tint]])||[])m.add(q);m.position.set(-u,h,v);g.add(m);return m;};
  wheel=piece('handwheel',VALVE.u,1.2,-26.84);handle=piece('lever',LEVER.u,1.25,-97.53,0,1.25);handle.rotation.x=1.9;
  fan=piece('rotor',FAN.u-.2,1.98,FAN.v);
  shutters=[[63.8,-92.5,PI/2],[73.5,-98.2,0]].map(([u,v,a])=>{const m=piece('slats',u,F,v,a,1,0xa89c90);m.scale.set(a?1.3:3.1,1.68,a?3.1:1.3);return m;});
  leaf=piece('door',EXIT.u-.9,RISE+F,-118.95);
  outside=new T.Group();{const m=new T.Mesh(new T.PlaneGeometry(1.8,2.42),new T.MeshBasicMaterial({color:0xcfe0f4}));m.position.set(-EXIT.u,RISE+1.27,-118.985);outside.add(m);const s=new T.Mesh(box,new T.MeshStandardMaterial({color:0xe8f0fa,roughness:.9}));s.scale.set(1.76,.1,.5);s.position.set(-EXIT.u,RISE+.09,-118.75);outside.add(s);}g.add(outside);
  // Lamps: a few that burn without mains, neon that waits for the lever, red ones.
  mats={on:new T.MeshBasicMaterial({color:0xdff2ff}),dead:new T.MeshStandardMaterial({color:0x5a6166,roughness:.6}),red:new T.MeshBasicMaterial({vertexColors:true}),go:new T.MeshBasicMaterial({color:0x4dff9a}),amber:new T.MeshBasicMaterial({color:0xffb45a})};
  if(typeof Glow!=='undefined'&&Glow.neon)Glow.neon.push([mats.on,1.5,1],[mats.red,1.3,2]);
  const redBox=box.clone();redBox.setAttribute('color',new T.Float32BufferAttribute(Array.from({length:redBox.attributes.position.count},()=>[1,.06,.025]).flat(),3));
  const at=(u,h,v,tint,own,l)=>{const p=new T.Vector3(X(u),S.y+lvl(u,v)+h,Z(v));p.tint=tint;if(own)p.own=true;l.push(p);return p;};
  const lampSet=[];for(const [u,v,s,r] of [[2.7,-3,1.05,7],[2.7,-18,.8,6],[10,-21.7,.85,6],[16.6,-23.5,1,6],[33.7,-27,.8,6],[36.6,-57.6,1.25,11],[48.6,-57.6,1.15,10],[41,-57.6,.9,8],[51.8,-47,1.0,9],[77.2,-97.7,1.0,8],[83.7,-83.2,.75,7],[56.5,-51.7,.8,6],[74.7,-61,.7,6],[74.7,-74,.9,7]]){ // caged bulkhead lamps on batteries
   at(u,2.0,v,0xffb870,true,lampsOff);hall.glow.push({x:X(u-.4),z:Z(v+.4),r:r+1,s:s*1.45,c:[1,.66,.38]});const w=[3,34,75,84,52].some(k=>abs(u-k)<.4),m=new T.Mesh(box,mats.amber);m.scale.set(w?.07:.17,.26,w?.17:.07);m.position.set(-u+(w?.0:0),2.05,v);g.add(m);lampSet.push(['bulkhead',-u-(w?.05:0),1.8,v-(w?0:.05),w?PI/2:0,1.25,0,0,0xffffff]);}
  for(const [u,h,v,s,r] of [[70.9,1.3,-49.4,1.25,7.5],[67.4,1.4,-53.7,.8,6]]){at(u,h,v,0xffa050,true,lampsOff);hall.glow.push({x:X(u),z:Z(v),r,s,c:[1,.56,.22]});}
  at(93.6,.75,-115,0xff9a48,true,lampsOff);hall.glow.push({x:X(93.5),z:Z(-114.8),r:5.5,s:1.05,c:[1,.54,.22]});
  for(const [u,v,along] of [[68,-82],[80,-82],[68,-94],[80,-94],[74,-88],[90,-87],[96,-87],[98.5,-95,1],[98.5,-103,1],[73.5,-104,1],[57,-92.5],[73.5,-66,1],[98.8,-113.6]]){
   at(u,2.7,v,0xbfe0ff,false,lampsOn);hall.glow.push({x:X(u),z:Z(v),r:inside('fan',u,v)?10:7.5,s:inside('last',u,v)?.6:1.25,k:1});
   if(inside('fan',u,v)||inside('last',u,v))continue;const m=new T.Mesh(box,mats.dead);m.scale.set(along?.14:1.5,.08,along?1.5:.14);m.position.set(-u+(along?-1.2:0),2.95+lvl(u,v),v-(along?0:1.2));g.add(m);tubes.push(m);}
  for(const [u,v,along] of [[67,-97.9],[71.4,-97.9],[82.2,-97.9],[83.9,-79.5,1],[83.9,-94.6,1],[99.5,-118.9],[102.9,-111,1]]){const m=new T.Mesh(box,mats.dead);m.scale.set(along?.12:1.7,.09,along?1.7:.12);m.position.set(-u,2.98+lvl(u,v),v);g.add(m);tubes.push(m);}
  for(const m of tubes){const a=m.scale.z>m.scale.x,l=max(m.scale.x,m.scale.z);lampSet.push(['neon',m.position.x-(a?.05:0),m.position.y+.04,m.position.z-(a?0:.05),a?PI/2:0,l/.88,0,0,0x9aa0a4]);m.scale.y=.05;a?m.scale.x=.05:m.scale.z=.05;}
  if(typeof Room!=='undefined'&&Room.set)for(const m of Room.set(lampSet)||[])g.add(m);
  for(const [u,v] of [[65,-97.6],[80.4,-97.6],[74,-97.6]]){at(u,2.6,v+.6,0xff2a14,true,lampsOn);hall.glow.push({x:X(u),z:Z(v+1),r:14,s:1.3,k:2});const m=new T.Mesh(redBox,mats.dead);m.scale.set(.3,.22,.2);m.position.set(-u,u>70&&u<80?2.98:2.5,v-.25);g.add(m);tubes.push(m);m.userData.red=true;}
  {const p=new T.Mesh(box,mats.dead);p.scale.set(.16,.16,.08);p.position.set(-(EXIT.u+1.35),RISE+1.7,-118.93);g.add(p);S.pilot=p;hall.glow.push({x:X(EXIT.u+1.2),z:Z(-118),r:4,s:.0,c:[.1,1,.42]});}
  S.dawn=at(EXIT.u,1.6,-118.2,0xbcd4f4,true,[]);
  for(const e of E){const y=e.h+1.5,o=.24;if(e.v!=null)shade(g,-(e.u0+e.u1)/2,y,e.v+(e.side==='n'?-o:o),e.u1-e.u0+.4,3,.12);else shade(g,-(e.u+(e.side==='w'?o:-o)),y,(e.v0+e.v1)/2,.12,3,e.v1-e.v0+.4);}
  shade(g,-50,8.5,-56,190,.3,210);for(const s of [-1,1]){shade(g,-50+s*95,4,-56,.3,10,210);shade(g,-50,4,-56+s*105,190,10,.3);}
 }

 // ---------- Start, checkpoints ----------
 function gates(k){shutters.forEach((m,i)=>{m.position.y=.06+k*2.5;m.visible=k<.99;});}
 function free(o,to,x){o.x=to?x:1e6;if(hall.paths)hall.paths.free=null;}
 const HOME={};
 function place(d){
  build();S.on=true;t=0;look=null;S.start=d;S.stage=0;for(const s of sleepers)if(s.body){v.scene.remove(s.body);Materials.release?.(s.body);}sleepers=[];
  HOME.plug??=plug.x;HOME.a??=S.gates[0].x;HOME.b??=S.gates[1].x;
  const late=d>=S.at('F')-4;S.phase=late?'free':'way';S.power=late;S.steam=d<S.at('steam');S.found=false;S.opened=false;opened=0;burn=0;sent=0;waveT=0;ring=0;shown=0;S.left=0;
  hall.alarm=0;hall.power=late?'on':'off';spin=late?0:7;turn=late?PI/5:0;
  free(plug,!late,HOME.plug);free(S.gates[0],!late,HOME.a);free(S.gates[1],!late,HOME.b);
  if(fan){gates(late?1:0);mains(late);handle.rotation.x=late?.06:1.9;wheel.rotation.z=0;leaf.rotation.y=0;outside.visible=false;fan.rotation.x=turn;}
  county.reveal(player.x,player.z,false);v.under?.(true);
  sleep(d);S.stock?.(d);
 }
 function leave(){if(!S.on)return;S.on=false;sound.setEcho?.(0);for(const n of ['tunnel','pound','chase','steam','drips','fan'])sound.loop?.(n,0);v.under?.(false);}
 // Distance on the route of the point nearest to a place, by name.
 S.at=n=>{const q={steam:[STEAM,-20.5],pump:[32.5,-39],shelter:[64,-50.5],fan:[73.5,-75],F:[87,-87],last:[98.5,-107]}[n];let b=0,g=1e9;for(const p of S.route){const e=hypot(p.x-X(q[0]),p.z-Z(q[1]));if(e<g){g=e;b=p.d;}}return b;};
 function mains(on){for(const m of tubes)m.material=on&&!m.userData.red?mats.on:mats.dead;if(S.pilot)S.pilot.material=on?mats.go:mats.dead;hall.lamps=on?[...lampsOff,...lampsOn]:lampsOff;if(!hall.lamps.length)hall.lamps=[new T.Vector3(X(1),S.y+2,Z(0))];while(hall.lamps.length<3)hall.lamps.push(hall.lamps[0]);}
 // Those who sit or lie there, until something wakes them (lurk.js).
 const DOZE=[['slump',17.9,-23.75,PI,.2],['slump',12.4,-21.55,0,.6],['table',39.5,-51.6,.6,.3],['table',43.2,-47.4,2.2,.7],['table',47.3,-53.2,-1,.5],['table',36.2,-46.2,3,.2],['slump',51.5,-55.4,PI/2,.4],['table',48.8,-44.4,1.4,.9],['feed',58.4,-50.6,1.2,.5],['slump',74.5,-65.2,PI/2,.3]];
 function sleep(d){
  if(typeof Lurk==='undefined'||!Lurk.place)return;
  for(const [kind,u,v,yaw,k] of DOZE){const x=X(u),z=Z(v);if(S.dOf(x,z)<d+3)continue;const s={kind,x,z,yaw,k,gap:.42,hall};if(kind==='table')s.exit=[x,z];if(Lurk.place(s)&&s.e)s.e.tale=true;sleepers.push(s);}
 }
 S.dOf=(x,z)=>{let b=0,g=1e9;for(const p of S.route){const e=(p.x-x)**2+(p.z-z)**2;if(e<g){g=e;b=p.d;}}return b;};
 S.sleepers=()=>sleepers;
 // Rounds left behind: two boxes in the shelter, one by the switch.
 S.stock=d=>{if(typeof Ammo==='undefined'||!Ammo.put)return;const L=[[75.2,-54.6,'pistol','fan'],[74.4,-55.5,'shotgun','fan'],[76,-96.6,'pistol','F'],[70.4,-95.6,'pistol','F']];for(const [u,v,k,n] of L)if(d<S.at(n)+1&&(k!=='shotgun'||player.guns?.includes('shotgun')))Ammo.put(k,X(u),Z(v));};
 S.wet=(x,z)=>S.on&&inside('pump',U(x),V(z))?max(0,WATER-height(U(x),V(z))):0;
 // Feet in water: slower, louder, rings on the surface.
 S.splash=(x,z,pace)=>{ring=min(1,ring+.5+pace*.1);sound.play('wade',0,.3+.5*clamp(pace/4.5));if(typeof Fx!=='undefined'&&Fx.emit)for(let i=0;i<3;i++)Fx.emit('mist',x+range(-.15,.15),hall.floor+WATER+.05,z+range(-.15,.15),range(-.5,.5),range(.5,1.1),range(-.5,.5),.07,0,.3);};

 // ---------- The way ----------
 function step(dt,d){
  t+=dt;const u=U(player.x),v0=V(player.z),alive=player.hp>0;
  if(typeof Fx!=='undefined'&&Fx.emit&&S.steam&&hypot(u-STEAM,v0+20.5)<24)for(const o of [-1.5,0,1.5])for(let k=0;k<2;k++)if(random()<dt*17)Fx.emit('mist',X(STEAM+o+range(-.1,.1)),hall.floor+2.2,Z(-20.7),range(-.7,.7),range(-3.4,-2.2),range(.1,1.3),range(.5,.95),4,range(.7,1.2));
  if(S.steam&&alive&&!Story.cut&&abs(u-STEAM)<2&&v0>-22&&v0<-19&&player.inv<=0){
   player.hp=max(0,player.hp-13);player.inv=.36;player.calm=0;sound.play('hurt',0,.7);pad.rumble?.(.6,120);if(!S.told){S.told=true;say('Heißer Dampf · Such das Ventil',3);}
   if(!player.hp){dialog('dead');sound.play('loss');return;}}
  // The fan: turned by the storm outside until somebody brakes it.
  if(S.phase==='fight'||S.phase==='way')shred(dt,u,v0,alive);
  if(S.phase==='fight')fight(dt);
  if(!S.found&&!Story.cut&&inside('last',u,v0,-.2)&&v0<-109.2)find();
  if(Story.cut==='find')finding(dt);
  if(Story.cut==='open')opening(dt);
 }
 function shred(dt,u,v0,alive){
  if(spin<2)return;
  if(alive&&!Story.cut&&u>83.15&&u<84&&abs(v0-FAN.v)<1.7){if(player.inv<=0){player.hp=max(0,player.hp-34);player.inv=.8;player.calm=0;sound.play('hurt');v.shake?.(.4);pad.rumble?.(1,250);Gore.shot?.({x:player.x,y:hall.floor+1.2,z:player.z,dx:1,dz:0,kill:false});if(!player.hp){dialog('dead');sound.play('loss');return;}}county.move(player,1.1,0);player.vx=3;}
  for(const e of enemies)if(e.hp>0&&U(e.x)>82.9&&U(e.x)<84.2&&abs(V(e.z)-FAN.v)<1.7){kill(e);sound.play('chop',0,1);v.shake?.(.2);for(let i=0;i<5;i++)Gore.shot?.({x:e.x,y:hall.floor+.6+i*.3,z:e.z,dx:range(.4,1),dz:range(-.6,.6),kill:true});ragdoll(e,{x:range(3,6),y:range(2,4),z:range(-3,3)});}
 }
 // Mains on: light, siren, shutters up. They come from two sides and from
 // behind until the fan stands still.
 const WAVES=[[56,-92.5],[73.5,-107],[52.5,-92.3],[73.5,-103.5]];
 function power(){
  S.phase='fight';S.power=true;t=0;S.left=HOLD;waveT=1.6;sent=0;sound.play('lever',.1,1);pad.rumble?.(.6,220);v.shake?.(.15);
  hall.power='on';mains(true);for(const m of tubes)if(m.userData.red)m.material=mats.red;
  free(S.gates[0],false);free(S.gates[1],false);sound.play('gate',-.3,.7);Story.card('Halte durch','Der Lüfter läuft aus');target=null;
 }
 function fight(dt){
  S.left-=dt;hall.alarm=min(1,hall.alarm+dt*1.5);if(shutters.length)gates(smooth(.6,3.4,t));
  spin=7*(1-smooth(HOLD-15,HOLD,HOLD-S.left));if(S.left<5.4&&!S.halted){S.halted=true;sound.play('halt',0,.8);}
  let near=0;for(const e of enemies)if(e.hp>0&&!e.sleep){near++;e.alert=true;}
  if((waveT-=dt)<=0&&S.left>3&&near<(v.low?9:14)){
   const most=v.low?22:34;if(sent<most){const [u,w]=WAVES[sent%4],n=sent%9,kind=n===8?'brute':n%4===2?'runner':'shambler';
    for(let k=0;k<20;k++){const x=X(u+range(-1.6,1.6)),z=Z(w+range(-1,1));if(!county.valid(x,z,.4)||inSight(x,z,.5)&&k<16)continue;const e=spawn(x,z,kind,false,hall);if(e){e.alert=true;sent++;break;}}}
   waveT=sent<4?.5:mix(1.9,.9,1-S.left/HOLD)+random()*.4;}
  if(S.left<=0)stopped();
 }
 function stopped(){S.phase='free';S.halted=false;spin=0;turn=Math.round(turn/(TAU/5))*(TAU/5)+PI/5+PI;free(plug,false);Story.card('Der Lüfter steht','');target={x:X(EXIT.u),z:Z(-116)};sound.play('slam',.2,.5);}
 // The camera finds them before he does.
 function find(){S.found=true;Story.cut='find';t=0;clear(true);document.body?.classList?.add('in-cut');S.from={x:player.x,z:player.z};}
 function finding(dt){
  player.inv=9;player.vx=player.vz=0;player.pace=player.run=0;const k=smooth(.5,2.6,t)*(1-smooth(6.4,8.2,t));look={x:mix(player.x,X(KIN.u+.6),k),z:mix(player.z,Z(KIN.v),k)};
  player.yaw+=wrap(Math.atan2(X(KIN.u)-player.x,Z(KIN.v)-player.z)-player.yaw)*min(1,dt*2);player.heading=player.yaw;if(t>8.2)seen();
 }
 function seen(){look=null;Story.cut=null;document.body?.classList?.remove('in-cut');player.inv=1;target=null;}
 S.hurry=()=>{if(Story.cut==='find'&&t>.6)seen();};
 function opening(dt){player.inv=9;player.vx=player.vz=0;player.pace=player.run=0;opened=min(1,opened+dt/3.4);if(random()<dt*26&&typeof Fx!=='undefined')Fx.emit?.('mist',X(EXIT.u+range(-.8,.8)),hall.floor+RISE+range(.2,2),Z(-118.6),range(-.4,.4),range(-.3,.2),range(1,2.6),range(.2,.5),4,range(.8,1.6));if(t>4.2)Story.finish();}
 function near(){
  if(!S.on||Story.cut)return null;const u=U(player.x),w=V(player.z);
  if(S.steam&&hypot(u-VALVE.u,w-VALVE.v-.5)<1.5)return 'valve';
  if(S.phase==='way'&&hypot(u-LEVER.u,w-LEVER.v-.6)<1.5)return 'lever';
  if(S.found&&!S.opened&&hypot(u-EXIT.u,w-EXIT.v-.5)<1.7)return 'exit';
  return null;
 }
 S.spot=()=>({valve:{x:X(VALVE.u),z:Z(-26.8),y:hall.floor+1.65},lever:{x:X(LEVER.u),z:Z(-97.4),y:hall.floor+1.9},exit:{x:X(EXIT.u),z:Z(-118.7),y:hall.floor+RISE+1.5}})[near()]||null;
 function use(){
  const n=near();if(!n)return false;action=played;
  if(n==='valve'){S.steam=false;S.valve=1;sound.play('valve',0,1);pad.rumble?.(.3,300);say('Der Dampf ist weg',2);}
  else if(n==='lever')power();
  else{S.opened=true;Story.cut='open';t=0;clear(true);document.body?.classList?.add('in-cut');sound.play('lever',0,.5);sound.play('gate',0,1);pad.rumble?.(.5,500);}
  return true;
 }

 // ---------- Picture and sound ----------
 function frame(dt){
  if(!S.on||!hall)return;
  const u=U(player.x),w=V(player.z),gone=(a,b,r)=>clamp(1.15-hypot(u-a,w-b)/r);
  if(fan){
   turn+=spin*dt;fan.rotation.x=turn;
   if(S.valve>0){S.valve=max(0,S.valve-dt/1.5);wheel.rotation.z-=dt*4.5;}
   const h=S.power?.06:1.9;handle.rotation.x+=(h-handle.rotation.x)*min(1,dt*9);
   leaf.rotation.y=-1.75*smooth(.12,1,opened);outside.visible=opened>0;
   if(S.phase==='free'&&hall.alarm>0){hall.alarm=max(0,hall.alarm-dt*.6);if(!hall.alarm)for(const m of tubes)if(m.userData.red)m.material=mats.dead;}
   if(opened>0&&!hall.lamps.includes(S.dawn))hall.lamps=[S.dawn,...hall.lamps];
  }
  ring=max(0,ring-dt*.7);if(S.rip){S.wt.value=clock%600;S.rip.value.set(player.x,player.z,ring,0);if(water)water.visible=abs(u-41)<46;}
  const still=S.found||w<-104&&u>88;
  sound.loop?.('winter',S.power&&u>84?.12+.3*clamp((-86-w)/30)+.5*opened:0,{out:true});sound.setEcho?.(inside('shelter',u,w)?.2:.5);
  sound.loop?.('drips',still?.35:.8,{glide:.8});sound.loop?.('tunnel',still?.12:.32,{glide:.8});
  sound.loop?.('steam',S.steam?.9*gone(STEAM,-20.5,24)**1.6:0,{glide:.25});
  sound.loop?.('fan',spin>.1?1*gone(FAN.u,FAN.v,42)**1.5*(.3+.7*spin/7):0,{rate:.55+.45*spin/7,glide:.3});
  sound.loop?.('pound',.75*gone(1.5,6,17)*(S.start<5?1:0),{glide:.4});
  sound.loop?.('chase',S.phase==='fight'?.6:0,{glide:.5});
 }
 function eye(){return S.on?look:null;}
 return S;
})();
