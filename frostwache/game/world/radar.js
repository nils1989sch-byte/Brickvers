'use strict';
// Radar.draw(canvas,yaw)  a small model of the surroundings on a tilted disc:
//   houses, trees and cars stand up, the camera looks the same way as the game
// Compass.draw(dt)        the strip at the top of the screen
const Radar=(()=>{
 const W=440,H=360,CX=220,CY=214,RX=196,RANGE=54,K=RX/RANGE,TILT=.575,UP=.82*K,RY=RX*TILT,EDGE=15;
 let c=null,me={x:0,z:0},s=0,co=1,roads=null,shore=null;
 const px=(x,z)=>CX+((x-me.x)*co-(z-me.z)*s)*K,py=(x,z,y=0)=>CY+((x-me.x)*s+(z-me.z)*co)*K*TILT-y*UP;
 const quad=(col,...p)=>{c.fillStyle=col;c.beginPath();for(let i=0;i<p.length;i++)i?c.lineTo(p[i][0],p[i][1]):c.moveTo(p[i][0],p[i][1]);c.closePath();c.fill();};
 function chunks(){ // roads cut into pieces of a few points, filed by place
  roads=new Map();
  for(const r of Roads.list)for(let i=0;i<r.path.length-1;i+=4){
   const pts=r.path.slice(i,i+5),m=pts[pts.length>>1],k=floor(m[0]/60)+','+floor(m[1]/60);if(!roads.has(k))roads.set(k,[]);roads.get(k).push({cls:r.cls,pts});
  }
  shore=[];for(let i=0;i<=56;i++){const a=i*TAU/56;let r=4;while(r<140&&(lakeDist(LAKE.x+Math.cos(a)*r,LAKE.z-20+Math.sin(a)*r)<0||hypot(LAKE.x+Math.cos(a)*r-LAKE.ix,LAKE.z-20+Math.sin(a)*r-LAKE.iz)<LAKE.ir+1))r+=1.5;shore.push([LAKE.x+Math.cos(a)*r,LAKE.z-20+Math.sin(a)*r]);}
 }
 const path=pts=>{c.beginPath();pts.forEach(([x,z],i)=>i?c.lineTo(px(x,z),py(x,z)):c.moveTo(px(x,z),py(x,z)));};
 // A box on the ground, turned by yaw; only the sides towards the camera.
 function box(x,z,yaw,hl,hw,y0,y1,cols){
  const u=sin(yaw),w=cos(yaw),P=[[hw,hl],[hw,-hl],[-hw,-hl],[-hw,hl]].map(([a,b])=>[x+w*a+u*b,z-u*a+w*b]);
  for(let i=0;i<4;i++){
   const a=P[i],b=P[(i+1)%4],nx=b[1]-a[1],nz=a[0]-b[0],f=(nx*s+nz*co)*-1;
   if(f<=0)continue;const side=nx*co-nz*s>0?cols[1]:cols[2];
   quad(side,[px(...a),py(...a,y0)],[px(...b),py(...b,y0)],[px(...b),py(...b,y1)],[px(...a),py(...a,y1)]);
  }
  quad(cols[0],...P.map(p=>[px(...p),py(...p,y1)]));
 }
 function house([x,z,w,d,barn]){
  const flat=w>16||d>16,e=flat?5:barn?5:3.4,a=w/2,b=d/2,long=w>=d,top=e+(long?d:w)*.36;
  const A=[x-a,z-b],B=[x+a,z-b],C=[x+a,z+b],D=[x-a,z+b],at=(p,y)=>[px(...p),py(...p,y)];
  const [n,m,r]=barn?['#7b6350','#5b4a3d','#a99a8c']:['#6d7f8d','#4b5b69','#c9d6de'];
  quad(n,at(D,0),at(C,0),at(C,e),at(D,e));quad(m,at(B,0),at(C,0),at(C,e),at(B,e));
  if(flat){quad('#aab8c1',at(A,e),at(B,e),at(C,e),at(D,e));return;}
  const p=long?[x-a,z]:[x,z-b],q=long?[x+a,z]:[x,z+b];
  if(long){quad(m,at(B,e),at(C,e),at(q,top));quad('#9fb0bb',at(A,e),at(B,e),at(q,top),at(p,top));quad(r,at(D,e),at(C,e),at(q,top),at(p,top));}
  else{quad(n,at(D,e),at(C,e),at(q,top));quad('#9fb0bb',at(A,e),at(D,e),at(q,top),at(p,top));quad(r,at(B,e),at(C,e),at(q,top),at(p,top));}
 }
 function draw(canvas,yaw){
  c=canvas.getContext('2d');if(!roads)chunks();
  const f=focus();me={x:f.x,z:f.z};s=Math.sin(yaw);co=Math.cos(yaw);
  c.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);c.clearRect(0,0,W,H);c.lineJoin=c.lineCap='round';
  const disc=(r=1,dy=0)=>{c.beginPath();c.ellipse(CX,CY+dy,RX*r,RY*r,0,0,TAU);};
  // The plate: a dark slab with a lit edge.
  c.save();c.shadowColor='rgba(0,8,16,.6)';c.shadowBlur=22;c.shadowOffsetY=10;disc(1,EDGE);c.fillStyle='#0b1218';c.fill();c.restore();
  const g=c.createLinearGradient(CX-RX,0,CX+RX,0);g.addColorStop(0,'#27333c');g.addColorStop(.45,'#51616c');g.addColorStop(1,'#1b252d');
  c.beginPath();c.ellipse(CX,CY,RX,RY,0,0,Math.PI);c.ellipse(CX,CY+EDGE,RX,RY,0,Math.PI,0,true);c.closePath();c.fillStyle=g;c.fill();
  c.save();disc();c.clip();
  const snow=c.createRadialGradient(CX,CY,20,CX,CY,RX);snow.addColorStop(0,'#31414d');snow.addColorStop(1,'#1c2831');c.fillStyle=snow;c.fillRect(0,0,W,H);
  if(abs(river(me.z)-me.x)<RANGE*1.6+40||seaDist(me.x,me.z)<RANGE*1.5){
   const zs=[];for(let z=me.z-RANGE*1.5;z<=me.z+RANGE*1.5;z+=8)zs.push(z);
   path([...zs.map(z=>[river(z)-widthRiver(z),z]),...zs.slice().reverse().map(z=>[river(z)+widthRiver(z),z])]);c.fillStyle='#1d5468';c.fill();c.strokeStyle='#7cb9cb';c.lineWidth=1.6;c.stroke();
   path([...zs.map(z=>[east(z),z]),[me.x+500,zs[zs.length-1]],[me.x+500,zs[0]]]);c.fillStyle='#184558';c.fill();c.stroke();
  }
  if(hypot(me.x-LAKE.x,me.z-LAKE.z)<260){path(shore);c.fillStyle='#4d7a8c';c.fill();c.strokeStyle='#a5d3e0';c.lineWidth=1.6;c.stroke();}
  const near=[],a0=floor(me.x/60),b0=floor(me.z/60);for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)near.push(...roads.get((a0+i)+','+(b0+j))||[]);
  // Seen at an angle a road is as wide as the disc is tilted: the mean will do.
  for(const [col,add] of [['#0f171d',2.4],['#64747f',0]])for(const r of near){path(r.pts);c.strokeStyle=r.cls===2&&!add?'#4a5a64':r.cls===1&&!add?'#7c8791':col;c.lineWidth=((r.cls===1?20:r.cls===2?2.6:r.cls===3?5.4:7.6)+add)*K*.76;c.stroke();}
  c.setLineDash([7,8]);c.strokeStyle='rgba(255,205,120,.65)';c.lineWidth=1.3;for(const r of near)if(r.cls!==2){path(r.pts);c.stroke();}c.setLineDash([]);
  // Your view and the way to the goal, on the ground.
  const look=driving?car.yaw:player.yaw,fan=[[me.x,me.z]];for(let i=-6;i<=6;i++)fan.push([me.x+sin(look+i*.085)*44,me.z+cos(look+i*.085)*44]);
  path(fan);c.closePath();const cone=c.createRadialGradient(CX,CY,4,CX,CY,150);cone.addColorStop(0,'rgba(255,240,205,.5)');cone.addColorStop(1,'rgba(255,240,205,0)');c.fillStyle=cone;c.fill();
  const way=typeof Route!=='undefined'?Route.live():null;
  if(way){path(way.filter((p,i)=>i<40));c.strokeStyle='rgba(255,140,40,.35)';c.lineWidth=11;c.stroke();c.strokeStyle='#ffac52';c.lineWidth=4;c.stroke();}
  const rim=c.createRadialGradient(CX,CY,RX*.5,CX,CY,RX);rim.addColorStop(.3,'rgba(6,14,20,0)');rim.addColorStop(1,'rgba(6,14,20,.72)');
  c.fillStyle=rim;c.save();c.translate(CX,CY);c.scale(1,TILT);c.translate(-CX,-CY);c.fillRect(0,-H,W,H*3);c.restore();
  c.restore();
  disc();c.strokeStyle='rgba(222,238,248,.6)';c.lineWidth=1.8;c.stroke();
  // What stands on it, back to front.
  const inside=(x,z,m=1)=>(x-me.x)**2+(z-me.z)**2<((RANGE-m)*.985)**2,list=[],put=(x,z,fn,bias=0)=>list.push([(x-me.x)*s+(z-me.z)*co+bias,fn]);
  for(const h of county.homes)if(inside(h[0],h[1],max(h[2],h[3])*.45))put(h[0],h[1],()=>house(h));
  let n=0;
  const i0=floor(me.x/20),j0=floor(me.z/20);
  for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++)for(const t of county.bucket((i0+i)*20,(j0+j)*20,false)?.flora||[]){
   if(!isTree(t.type)||!inside(t.x,t.z,2)||(Math.round(t.x*7+t.z*3)&1)&&n>70||n++>170)continue;
   put(t.x,t.z,()=>{
    const x=px(t.x,t.z),y=py(t.x,t.z),h=(t.type===2||t.type===3?5.2:7.4)*t.s*UP,w=2.1*t.s*K*.5;
    if(t.type===2||t.type===3){c.strokeStyle='#5d6166';c.lineWidth=1.7;c.beginPath();c.moveTo(x,y);c.lineTo(x,y-h);c.moveTo(x,y-h*.5);c.lineTo(x+w,y-h*.75);c.moveTo(x,y-h*.4);c.lineTo(x-w,y-h*.62);c.stroke();return;}
    quad(t.burnt?'#1b1a19':'#46665a',[x-w,y-1],[x,y-h],[x,y+1.5]);quad(t.burnt?'#100f0f':'#2b4640',[x,y+1.5],[x,y-h],[x+w,y-1]);quad(t.burnt?'#222':'#b9cdd2',[x-w*.42,y-h*.62],[x,y-h],[x+w*.3,y-h*.68]);
   });
  }
  if(typeof Parked!=='undefined')for(const q of Parked.near(me.x,me.z,RANGE))if(inside(q.x,q.z,3))put(q.x,q.z,()=>box(q.x,q.z,q.yaw,q.spec.hl,q.spec.hw,0,min(2.6,q.spec.h*.85),['#8a969e','#4f5a62','#38424a']));
  for(const q of fleet)if(q!==car&&inside(q.x,q.z,3))put(q.x,q.z,()=>box(q.x,q.z,q.yaw,spec(q).hl,spec(q).hw,0,1.6,['#9cd0f5','#4d86b0','#33607f']));
  if(!driving&&inside(car.x,car.z,3))put(car.x,car.z,()=>{box(car.x,car.z,car.yaw,spec(car).hl,spec(car).hw,0,1.7,['#5cc0ff','#2a7fb8','#1c5a86']);});
  for(const d of county.items)if(!d.collected&&!(d.home&&d.home!==county.openHouse)&&inside(d.x,d.z,1))put(d.x,d.z,()=>gem(d.x,d.z,'#ffb84d','#c97c1c',1.5));
  if(typeof Toss!=='undefined')for(const d of Toss.caches)if(d.back<played&&!(d.home&&d.home!==county.openHouse)&&inside(d.x,d.z,1))put(d.x,d.z,()=>gem(d.x,d.z,'#a8d07a','#628a3c',1.4));
  if(typeof Blaze!=='undefined')for(const q of Blaze.cells)if((q.x*5|0)%2&&inside(q.x,q.z))put(q.x,q.z,()=>{const x=px(q.x,q.z),y=py(q.x,q.z),h=(5+3*Math.sin(clock*17+q.x*9))*1.4;quad('#ff8a2a',[x-3,y],[x,y-h],[x+3,y]);});
  const foes=typeof Swarm!=='undefined'&&Swarm.on?Swarm.blips:enemies;let m=0;
  for(const e of foes)if(e.hp>0&&inside(e.x,e.z)&&m++<260)put(e.x,e.z,()=>{const x=px(e.x,e.z),y=py(e.x,e.z);c.strokeStyle='#ff4a3c';c.lineWidth=foes.length>120?2.6:4;c.beginPath();c.moveTo(x,y-2);c.lineTo(x,y-(foes.length>120?7:10));c.stroke();if(foes.length<=120){c.fillStyle='#ffb3a8';c.beginPath();c.arc(x,y-12.5,2.6,0,TAU);c.fill();}});
  put(me.x,me.z,()=>{
   const yaw_=look,l=4.4,o=(f,q)=>[px(me.x+sin(yaw_)*f+cos(yaw_)*q,me.z+cos(yaw_)*f-sin(yaw_)*q),py(me.x+sin(yaw_)*f+cos(yaw_)*q,me.z+cos(yaw_)*f-sin(yaw_)*q,3.4)];
   c.fillStyle='rgba(0,0,0,.4)';c.beginPath();c.ellipse(CX,CY,10,6,0,0,TAU);c.fill();
   c.save();c.shadowColor='#fff';c.shadowBlur=9;quad('#fff',o(l,0),o(-l*.72,l*.62),o(-l*.3,0),o(-l*.72,-l*.62));c.restore();
  },2);
  list.sort((a,b)=>a[0]-b[0]);for(const q of list)q[1]();
  // Points of the compass on the rim, turned with the view.
  for(let i=0;i<4;i++){
   const [dx,dz]=[[0,-1],[1,0],[0,1],[-1,0]][i],x=CX+(dx*co-dz*s)*RX*.93,y=CY+(dx*s+dz*co)*RY*.93;
   c.font='700 '+(i?19:23)+"px Barlow,'Arial Narrow',sans-serif";c.textAlign='center';c.textBaseline='middle';c.lineWidth=5;c.strokeStyle='rgba(6,14,20,.85)';c.strokeText('NOSW'[i],x,y);c.fillStyle=i?'#e4edf3':'#ffb65c';c.fillText('NOSW'[i],x,y);
  }
  // Goal and horde: on the disc, else a pointer on its rim.
  const mark=(p,fn)=>{const dx=(p.x-me.x)*co-(p.z-me.z)*s,dz=(p.x-me.x)*s+(p.z-me.z)*co,d=hypot(dx,dz),k=d>RANGE*.94?RANGE*.94/d:1;fn(CX+dx*k*K,CY+dz*k*K*TILT,k<1);};
  if(target)mark(target,(x,y)=>{const b=c.createLinearGradient(0,y,0,y-58);b.addColorStop(0,'rgba(255,214,110,.95)');b.addColorStop(1,'rgba(255,214,110,0)');c.fillStyle=b;c.fillRect(x-2,y-58,4,58);c.strokeStyle='#ffda65';c.lineWidth=2.4;c.beginPath();c.ellipse(x,y,10,6,0,0,TAU);c.stroke();quad('#ffe28a',[x,y-34],[x+6,y-26],[x,y-18],[x-6,y-26]);});
  const h=Horde.marker();
  if(h)mark(h,(x,y,out)=>{const p=.5+.5*Math.sin(performance.now()/180);c.strokeStyle='rgba(255,74,60,'+(.5+.5*p)+')';c.lineWidth=out?6:3;c.beginPath();c.ellipse(x,y,12+4*p,7+2.4*p,0,0,TAU);c.stroke();});
 }
 function gem(x,z,a,b,r){const X=px(x,z),Y=py(x,z,2.2+.3*Math.sin(clock*3+x));r*=2.4;quad(a,[X,Y-r*1.25],[X,Y+r*1.25],[X-r,Y]);quad(b,[X,Y-r*1.25],[X+r,Y],[X,Y+r*1.25]);}
 return {draw};
})();

const Compass=(()=>{
 let canvas=null,c=null,brush=null,now=null,W=0,H=0,dpr=1;
 const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
 // One dry stroke of a wide brush, painted once: thick near the middle, frayed.
 function paint(w,h){
  brush=document.createElement('canvas');brush.width=Math.ceil(w*dpr);brush.height=Math.ceil(h*dpr);
  const b=brush.getContext('2d');b.scale(dpr,dpr);let seed=7;const r=()=>(seed=(seed*16807)%2147483647)/2147483647;
  for(let x=0;x<w;x+=.5){
   const u=x/w,fade=smooth(0,.24,u)*smooth(0,.24,1-u),gap=abs(u-.5)*w<w*.026?0:1;if(!gap)continue;
   const t=(.5+1.5*fade)*(.7+.6*r());b.fillStyle='rgba(255,255,255,'+(fade*(.62+.38*r()))+')';b.fillRect(x,h/2-t/2+(r()-.5)*.7,.7,t);
   if(r()<.16*fade){b.fillStyle='rgba(255,255,255,'+.5*fade*r()+')';b.fillRect(x,h/2+(r()-.5)*5,1+r()*1.6,.6);}
  }
 }
 function draw(dt=.03){
  if(!canvas){canvas=$('compass');if(!canvas?.getContext)return;}
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w)return;
  const q=min(2.5,window.devicePixelRatio||1);
  if(w!==W||h!==H||q!==dpr){W=w;H=h;dpr=q;canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);paint(w,10);c=canvas.getContext('2d');}
  // Bearing clockwise from north (−z): π − yaw.
  const want=Math.PI-(driving?car.yaw:player.yaw);now=now===null?want:now+wrap(want-now)*(1-Math.exp(-dt*11));
  c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,W,H);c.textAlign='center';c.textBaseline='middle';
  const SPAN=1.92,base=H*.36,fade=u=>clamp((1-abs(u))*3.2),X=a=>W/2+a/SPAN*W/2;
  c.shadowColor='rgba(4,10,18,.75)';c.shadowBlur=4*dpr;
  for(let i=0;i<24;i++){
   const d=wrap(i*TAU/24-now),u=d/SPAN;if(abs(u)>1)continue;
   const x=X(d),name=i%3===0?['N','NO','O','SO','S','SW','W','NW'][i/3]:'',main=i%6===0;
   c.globalAlpha=fade(u);
   if(name){c.fillStyle=i===0?'#ffb65c':'#fff';c.font=(main?'800 ':'500 ')+Math.round(H*(main?.42:.27))+"px Barlow,'Arial Narrow',sans-serif";c.fillText(name,x,base+(main?0:1));}
   else{c.fillStyle='rgba(255,255,255,.82)';c.fillRect(x-.65,base-H*.13,1.3,H*.26);}
  }
  c.globalAlpha=1;c.drawImage(brush,0,H*.7-5,W,10);
  c.fillStyle='#fff';c.beginPath();c.moveTo(W/2,H*.66);c.lineTo(W/2+4.2,H*.66+7);c.lineTo(W/2+1.3,H*.66+7);c.lineTo(W/2+1.3,H*.66+10);c.lineTo(W/2-1.3,H*.66+10);c.lineTo(W/2-1.3,H*.66+7);c.lineTo(W/2-4.2,H*.66+7);c.closePath();c.fill();
  // Goal and horde sit on the line in their direction, held at its ends.
  const me=focus(),pin=(p,col,r)=>{const d=wrap(Math.PI-Math.atan2(p.x-me.x,p.z-me.z)-now),x=X(clamp(d,-SPAN*.86,SPAN*.86)),y=H*.7;c.fillStyle=col;c.beginPath();c.moveTo(x,y-r);c.lineTo(x+r*.8,y);c.lineTo(x,y+r);c.lineTo(x-r*.8,y);c.closePath();c.fill();};
  if(target)pin(target,'#ffb65c',6);const foe=Horde.marker();if(foe)pin(foe,'#ff4b3e',6);
  c.shadowBlur=0;
 }
 return {draw};
})();
