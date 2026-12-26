'use strict';
const assets=[],map=$('radar').getContext('2d');
const surface=(w,h)=>{const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;return canvas.getContext('2d');};
const terrain=surface(1536,1024),marks=surface(1536,1024),shadow=surface(112,112);
const clouds=[],flakes=[];
let storm=0,gust=0;
const foreground=new Path2D('M1298 332Q1306 309 1336 317L1360 329L1367 348Q1393 362 1395 397L1387 483L1367 505L1379 401Q1378 369 1355 356L1306 343Z M0 585L122 696L426 945L530 1024L524 1024L415 942L120 698L0 591Z M0 605L120 721L427 970L501 1024L495 1024L425 973L119 725L0 613Z');
function dot(c,x,y,rx,ry,col,angle=0){
 c.fillStyle=col;c.beginPath();c.ellipse(x,y,rx,ry,angle,0,tau);c.fill();
}
function gradient(c,x,y,r,color){
 const g=c.createRadialGradient(x,y,0,x,y,r);
 g.addColorStop(0,color);g.addColorStop(1,'transparent');return g;
}
function glow(c,x,y,w,h,rgba){
 c.save();c.translate(x,y);c.scale(1,h/w);c.fillStyle=gradient(c,0,0,w,rgba);c.fillRect(-w,-w,w*2,w*2);c.restore();
}
function setup(){
 // Defocus only foreground and distant edges. Keep the central play area crisp.
 terrain.drawImage(assets[0],0,0);
 const edge=surface(1536,1024);
 edge.filter='blur(3px)';edge.drawImage(assets[0],-2,-2,1540,1028);edge.filter='none';
 const grad=edge.createLinearGradient(0,0,0,1024);
 for(const [t,a] of [[0,.92],[.09,.29],[.2,0],[.76,0],[.91,.37],[1,.93]])grad.addColorStop(t,'rgba(0,0,0,'+a+')');
 edge.globalCompositeOperation='destination-in';edge.fillStyle=grad;edge.fillRect(0,0,1536,1024);
 terrain.drawImage(edge.canvas,0,0);
 for(let i=0;i<5;i++){
  const c=surface(40,40),r=15;
  let g=c.createRadialGradient(20,20,0,20,20,r);
  g.addColorStop(0,'rgba(255,255,255,.92)');g.addColorStop(.12+i*.105,'rgba(235,249,255,.7)');g.addColorStop(1,'rgba(219,237,254,0)');
  c.fillStyle=g;c.fillRect(0,0,40,40);clouds.push(c.canvas);
 }
 for(let i=0;i<1080;i++){
  const z=Math.pow(Math.random(),2.3);
  flakes.push({x:rand(0,1.3),y:rand(0,1.3),z,r:1+3*z+Math.pow(z,7)*7,speed:rand(.8,1.4),seed:rand(0,tau)});
 }
}
function snowfall(){
 const c=ctx,wind=clock*13+gust+18*Math.sin(clock*.49);
 const count=clamp(Math.round(width*height/1620),275,720)+Math.floor(storm*360);
 for(let i=0;i<count;i++){
  const f=flakes[i];
  const k=.48+1.65*f.z;
  const y=(f.y*(height+60)+clock*(25*k+6)*f.speed-view.y*scale*(1+f.z*.15)+30000*(height+60))%(height+60)-30;
  const x=(f.x*(width+80)+k*wind+Math.sin(f.seed+clock*.91)*13*k-view.x*scale*(1+f.z*.22)+30000*(width+80))%(width+80)-40;
  const r=f.r*clamp(width/1366,.78,1.4)*(1.08+storm*.16);
  c.globalAlpha=(.45+.32*Math.sin(clock*.88+f.seed)**2)*(f.z>.8?.65:1);
  c.drawImage(clouds[clamp(Math.floor(5-5*f.z),0,4)],x-r,y-r,2*r,2.4*r);
 }
 c.globalAlpha=1;
}
function footprint(x,y,dir,foot,player){
 const c=marks;
 c.save();c.translate(x,y);c.scale(1,.66);c.rotate(dir);c.translate(0,foot*7);
 c.globalAlpha=player?.73:.45;
 dot(c,-1,2,10.5,4.8,'#daeeff78');
 dot(c,0,0,10,4.6,'#14233978');
 dot(c,3,-.6,6.2,3.8,'#202d3f86');dot(c,-6,-.4,3.4,3.7,'#16263d99');
 for(let i=-8;i<8;i+=3){c.fillStyle='#b8c5d874';c.fillRect(i,-3,1,6);}
 for(let i=0;i<9;i++)dot(c,rand(-11,11),rand(-6,6),rand(.4,1.8),rand(.5,1.4),i%2?'#e6eeff98':'#1a2c4395');
 c.restore();
}
function blood(x,y,s){
 const c=marks;c.save();c.translate(x,y);c.scale(s,s*.64);c.rotate(rand(0,tau));
 for(let i=0;i<78;i++){
  const a=rand(0,tau),r=Math.random()**3*53,size=(1-r/58)*rand(1,5);
  dot(c,Math.cos(a)*r,Math.sin(a)*r,size,size*rand(.25,1.4),i%3?'#5c0c14b8':'#851420b0',a);
 }
 c.restore();
}
function resetSnow(){
 storm=gust=0;
 marks.clearRect(0,0,1536,1024);
 for(let j=1;j<16;j++)footprint(766-j*18-Math.sin(j*.51)*18,538+j*15,-.83,j%2?1:-1,true);
 for(const e of enemies){
  for(let i=1;i<6;i++)footprint(e.x-i*Math.cos(e.angle)*27,e.y-i*Math.sin(e.angle)*18,e.angle,i%2?1:-1,false);
 }
 blood(627,563,.95);blood(602,576,.38);blood(931,410,.66);blood(949,399,.33);blood(408,696,.6);
}
function light(){
 const c=ctx;c.save();c.globalCompositeOperation='lighter';
 const pulse=.83+.12*Math.sin(clock*1.6);
 for(const [x,y,w,h,co] of [[1334,669,175,100,'#eb70222d'],[1309,336,77,64,'#ff760f40'],[409,206,93,85,'#ff972531'],[1255,164,103,54,'#f68e3840']]){
  c.globalAlpha=pulse;glow(c,x,y,w,h,co);
 }
 c.globalAlpha=1;
 const flash=beam&&beam.life>0;
 c.translate(hero.x,hero.y-11);c.scale(1,.69);c.rotate(hero.angle);
 // A pool of torchlight spread across the snow, with soft penumbra.
 const col=flash?'#ff9a4f':'#fcf5cb';
 for(let i=0;i<7;i++){
  const spread=.39+i*.046;
  const grad=c.createLinearGradient(0,0,385,0);
  grad.addColorStop(0,col+'01');grad.addColorStop(.38,col+(flash?'15':'09'));grad.addColorStop(1,col+'00');
  c.beginPath();c.moveTo(20,0);c.lineTo(385,-spread*385);c.lineTo(385,spread*385);c.closePath();c.fillStyle=grad;c.fill();
 }
 glow(c,160,0,155,78,flash?'#ff84175a':'#ffeeb326');
 c.restore();
}
function model(a){
 const dead=a.dead!=null,player=a===hero,cols=player?32:16;
 const dir=(Math.round(a.angle/tau*cols)+cols)%cols;
 let pose=Math.floor(a.phase);
 if(dead)pose=14;
 else if(player){
  if(hero.reload)pose=15;
  else if(hero.cool>.06&&!hero.move)pose=13;
  else if(!hero.move)pose=12;
 }else if(a.stagger>0)pose=12;
 else if(a.attack>0)pose=13;
 const sway=dead?0:Math.sin(clock*(player?2.8:2.1)+(a.seed||0));
 const s=(player?.79:.69)*(1+.09*(a.y/1024-.5));
 return {a,dead,player,dir,pose,img:assets[a.type+1],s,sway,fade:dead?clamp((time-a.dead)*5.5,0,1):1};
}
function shade({a,dead,player,dir,pose,img,s}){
 const c=ctx;
 c.save();c.translate(a.x,a.y);
 glow(c,0,2,dead?52:32,dead?24:12,'#071024af');
 if(!dead){
  shadow.clearRect(0,0,112,112);
  shadow.drawImage(img,176*dir,176*pose,176,176,0,0,112,112);
  shadow.globalCompositeOperation='source-in';shadow.fillStyle='#081534';shadow.fillRect(0,0,112,112);
  shadow.globalCompositeOperation='source-over';
  const skew=.62-1.17*clamp((a.x-1040)/225,0,1),stretch=.35;
  c.transform(1,0,-skew,-stretch,0,2);
  c.globalAlpha=.11;
  for(let i=-2;i<=2;i++){
   c.drawImage(shadow.canvas,-88*s+i,-124*s+(i%2)*3,176*s,176*s);
  }
  c.globalAlpha=.32;c.drawImage(shadow.canvas,-88*s,-124*s,176*s,176*s);
 }
 c.restore();
}
function actor({a,dead,player,dir,pose,img,s,sway,fade}){
 const c=ctx;
 c.save();c.translate(a.x,a.y);
 if(dead){c.globalAlpha=.91*clamp((21-time+a.dead)/4,0,1);c.translate(0,-14*(1-fade));}
 else{
  c.transform(1,0,(player?.006:.026)*sway,1+.012*sway-(a.dash>0?.21:0),0,0);
 }
 c.drawImage(img,176*dir,176*pose,176,176,-88*s,-124*s,176*s,176*s);
 if(!dead&&a.type&&a.stagger>.06){glow(c,0,-43,26,34,'#ef4e2f74');}
 c.restore();
}
function pickup(d){
 const c=ctx,co=d.med?'#ff604c':'#ffc372';
 c.save();c.translate(d.x,d.y);
 glow(c,0,0,33,13,'#0a1422c0');
 c.translate(0,Math.sin(clock*3)*3-14);
 c.fillStyle='#122031';c.strokeStyle=co;c.lineWidth=1.6;
 c.beginPath();c.roundRect(-15,-12,30,24,4);c.fill();c.stroke();
 c.fillStyle=co;
 if(d.med){c.fillRect(-7,-2.5,14,5);c.fillRect(-2.5,-7,5,14);}
 else for(let j=-1;j<2;j++){c.fillRect(j*6-1.6,-4,3.2,10);c.fillRect(j*6-.8,-6,1.6,3);}
 c.restore();
}
function shots(){
 const c=ctx;
 if(beam&&beam.life>0){
  const b=beam;
  c.save();c.globalCompositeOperation='lighter';c.globalAlpha=b.life/.084;
  const g=c.createLinearGradient(b.x,b.y,b.tx,b.ty);
  g.addColorStop(0,'#ffb74c55');g.addColorStop(.8,'#ffd989ca');g.addColorStop(1,'#fb832888');
  c.lineWidth=1.75;c.strokeStyle=g;c.beginPath();c.moveTo(b.x,b.y);c.lineTo(b.tx,b.ty);c.stroke();
  c.translate(b.x,b.y);c.rotate(b.angle);
  glow(c,0,0,65,56,'#ff9220d0');glow(c,10,0,40,25,'#ffc450dd');
  c.beginPath();c.moveTo(-7,0);c.lineTo(8,-6);c.lineTo(9,-20);c.lineTo(14,-5);c.lineTo(48,0);c.lineTo(14,4);c.lineTo(11,17);c.lineTo(8,5);c.closePath();c.fillStyle='#fff7bd';c.fill();c.restore();
 }
 for(const p of effects){
  c.globalAlpha=clamp(p.life/p.max*2,0,1);
  dot(c,p.x,p.y,p.r,p.r*.7,p.kind==='snow'?'#dceaff':p.kind==='blood'?'#690b10':'#ffce65');
 }
 c.globalAlpha=1;
 if(hero.reload>0){
  c.save();c.translate(hero.x,hero.y+22);
  c.lineWidth=6;c.lineCap='round';c.strokeStyle='#132237b0';
  c.beginPath();c.moveTo(-27,0);c.lineTo(27,0);c.stroke();
  c.strokeStyle='#ffcc78';c.lineWidth=4;c.beginPath();c.moveTo(-27,0);c.lineTo(27-54*hero.reload/1.4,0);c.stroke();c.restore();
 }
}
function reticle(){
 const c=ctx;
 if(touch||mobile()&&!pointer.active)return;
 const x=(cross.x-view.x)*scale,y=(cross.y-view.y)*scale;
 c.save();c.translate(x,y);
 const r=hero.cool>0?10:7;
 c.beginPath();
 for(let i=0;i<4;i++){c.moveTo(r,0);c.lineTo(r+7,0);c.rotate(tau/4);}
 c.lineCap='round';c.lineWidth=4;c.strokeStyle='#12202eab';c.stroke();
 c.lineWidth=1.9;c.strokeStyle='white';c.stroke();
 dot(c,0,0,2.4,2.4,'#102134ab');dot(c,0,0,1.4,1.4,'white');
 if(hitMarker>0){
  c.beginPath();c.rotate(Math.PI/4);for(let i=0;i<4;i++){c.moveTo(6,0);c.lineTo(13,0);c.rotate(Math.PI/2);}
  c.strokeStyle='#ff5744';c.stroke();
 }
 c.restore();
}
function radar(){
 const c=map;c.clearRect(0,0,360,360);c.save();c.translate(180,180);
 const ring=(r,col,w=1)=>{c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.arc(0,0,r,0,tau);c.stroke();};
 dot(c,0,0,178,178,'#0d1623d9');ring(177,'#c7e3fd99',2);
 c.save();c.beginPath();c.arc(0,0,160,0,tau);c.clip();
 const k=.232;
 c.beginPath();for(const [x,y] of nav.outline)c.lineTo((x-hero.x)*k,(y-hero.y)*k);
 c.closePath();c.fillStyle='#a5b6c42a';c.fill();c.strokeStyle='#b3cee82e';c.lineWidth=2;c.stroke();
 for(let i=-3;i<=3;i++){
  c.fillStyle='#b7d6e316';c.fillRect(-180,i*44,360,1);c.fillRect(i*44,-180,1,360);
 }
 for(let i=1;i<=3;i++)ring(53*i,'#c5e1fc47',1.6);
 c.rotate(hero.angle);let g=c.createLinearGradient(0,0,145,0);g.addColorStop(0,'#a4f1ff46');g.addColorStop(1,'#7bdafa03');
 c.beginPath();c.moveTo(0,0);c.arc(0,0,160,-.5,.5);c.closePath();c.fillStyle=g;c.fill();
 c.restore();
 for(let i=0;i<60;i++){
  c.fillStyle=i%5===0?'#d9ebf7c0':'#bcd3ec60';
  if(i)c.fillRect(-1.3,-170,2.6,i%5===0?10:5);c.rotate(tau/60);
 }
 c.font='bold 23px Barlow, sans-serif';c.fillStyle='white';c.textAlign='center';c.fillText('N',0,-147);
 for(const e of enemies){
  let x=(e.x-hero.x)*k,y=(e.y-hero.y)*k,l=Math.hypot(x,y);
  if(l>146){x*=146/l;y*=146/l;}
  glow(c,x,y,17,17,'#ff3e37a0');dot(c,x,y,6.5,6.5,'#ff5445');
 }
 for(const d of drops){
  let x=(d.x-hero.x)*k,y=(d.y-hero.y)*k,l=Math.hypot(x,y);
  if(l>146){x*=146/l;y*=146/l;}
  c.fillStyle=d.med?'#88efd8':'#ffd78a';c.fillRect(x-5,y-5,10,10);
 }
 c.rotate(hero.angle);c.beginPath();c.moveTo(19,0);c.lineTo(-12,-12);c.lineTo(-7,0);c.lineTo(-12,12);c.closePath();
 c.fillStyle='#e3faff';c.lineWidth=3;c.strokeStyle='#172c3c';c.stroke();c.fill();c.restore();
}
function draw(){
 const c=ctx;
 c.setTransform(dpr,0,0,dpr,0,0);
 const jx=rand(-shake,shake),jy=rand(-shake,shake);
 c.save();c.scale(scale,scale);c.translate(-view.x+jx,-view.y+jy);
 c.drawImage(terrain.canvas,0,0);c.drawImage(marks.canvas,0,0);
 if(storm>.01){
  c.fillStyle='rgba(6,23,54,'+(storm*.37)+')';c.fillRect(0,0,1536,1024);
  c.save();c.globalAlpha=.46*storm;c.globalCompositeOperation='lighter';
  for(let [x,y,w,h] of [[1217,207,191,85],[415,268,163,148],[1270,693,248,112],[205,55,125,155]])glow(c,x,y,w,h,'#ffb5679e');
  c.restore();
 }
 light();
 const models=[...enemies,hero].sort((a,b)=>a.y-b.y).map(model);
 for(const e of corpses){if(time-e.dead<21){glow(c,e.x,e.y-5,49,20,'#08132c95');actor(model(e));}}
 for(const a of models)shade(a);
 for(const a of models)actor(a);
 for(const d of drops)pickup(d);
 shots();
 // Objects in front of the road stay in front of the characters.
 c.save();c.clip(foreground);c.drawImage(terrain.canvas,0,0);c.restore();
 c.restore();
 snowfall();
 if(hurt>0){
  const g=c.createRadialGradient(width/2,height/2,0,width/2,height/2,Math.max(width,height)*.58);
  g.addColorStop(.35,'transparent');g.addColorStop(1,'rgba(190,26,13,'+hurt*1.9+')');c.fillStyle=g;c.fillRect(0,0,width,height);
 }
 reticle();radar();hud();
}
let last=0;
function frame(stamp){
 const delta=Math.min(.085,Math.max(0,(stamp-last)/1000));last=stamp;
 if(!document.hidden&&(mode==='play'||mode==='ready')){
  clock+=delta;
  storm+=(level/4-storm)*(1-Math.exp(-delta*.85));
  gust+=delta*storm*(45+28*Math.cos(.92*clock));
  if(mode==='ready')aim();
  else{
   let n=Math.ceil(delta*90);
   for(let i=0;i<n&&mode==='play';i++)update(delta/n);
  }
  draw();
 }
 requestAnimationFrame(frame);
}
async function start(){
 await Promise.all(['yard','a0','a1','a2','a3','a4','a5'].map(async(name,i)=>{
  const img=new Image();
  img.src='assets/'+name+'.webp';await img.decode();assets[i]=img;$('progress').value++;
 }));
 setup();bind();reset();draw();$('loader').hidden=true;requestAnimationFrame(frame);
}
start().catch(e=>{console.error(e);$('loader').textContent='Laden fehlgeschlagen. Bitte neu laden.';});
