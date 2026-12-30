'use strict';
// Horde mode: a test ground with well over a thousand infected at once.
// They are not the zombies of play.js (eight meshes each) but one crowd:
// typed arrays simulated at 30 Hz, drawn as two instanced meshes whose limbs
// are posed in the vertex shader.
//
// Moving: a flow field (distance to the player over a grid of 0.6 m cells,
// climbing costs extra) tells every cell where to go next, so one search
// serves the whole crowd.
// Piling: who stands before a wall he cannot climb stays there and becomes a
// step. Each cell counts its bodies; the next one may go up a single body at a
// time. The heap grows like a pile of sand until its top reaches the edge.
//
// Swarm.start(n)  build the arena once and fill it;  Swarm.on  mode is active
// Swarm.step(dt)  replaces hostiles();  Swarm.draw(dt)  upload for the frame
// Swarm.shot(...) bullets;  Swarm.blast(x,y,z)  explosion
const Swarm=(()=>{
 const AT={x:-140,z:-710},HALF=66,CELL=.6,CELLS=Math.round(2*HALF/CELL)**2;
 // The grid: the square of the arena, or a long corridor (story, chapter 2).
 let W=Math.round(2*HALF/CELL),ROWS=W,X0=AT.x-HALF,Z0=AT.z-HALF,lane=null,surveyed=null;
 const MAX=1600,LAYER=.56,STEP=.95,HZ=1/30;
 const WALK=0,PILE=1,DEAD=2,GONE=3;
 const F=()=>new Float32Array(MAX);
 const px=F(),py=F(),pz=F(),ox=F(),oy=F(),oz=F(),vx=F(),vy=F(),vz=F(),yaw=F(),pitch=F(),phase=F(),speed=F(),timer=F(),wait=F(),tum=F(),walkA=F(),reach=F(),size=F(),seed=F(),lit=F(),dirX=F(),dirZ=F();
 // Secondary motion only. Interpolate the 30 Hz poses just like the positions.
 const air=F(),prevAir=F(),prevPhase=F(),actionPose=F(),prevPose=F();
 const torn=new Uint8Array(MAX),state=new Uint8Array(MAX),hp=new Int8Array(MAX),coat=new Uint8Array(MAX),below=new Int16Array(MAX),slot=new Int32Array(MAX);
 // Grid: height of the standable surface, walls, bodies per cell.
 const fixed=new Float32Array(CELLS),base=new Float32Array(CELLS),wallAt=new Uint8Array(CELLS),shut=new Uint8Array(CELLS);
 const stack=new Uint8Array(CELLS),top=new Int16Array(CELLS).fill(-1);
 const crowdAt=new Uint8Array(CELLS),head=new Int16Array(CELLS),next=new Int16Array(MAX);
 let dist=new Int32Array(CELLS),work=new Int32Array(CELLS);
 const FAR=1e8,DX=[1,-1,0,0,1,1,-1,-1],DZ=[0,0,1,-1,1,-1,1,-1],DI=DX.map((d,i)=>d+DZ[i]*W);
 const grid=(w,rows,x,z)=>{W=w;ROWS=rows;X0=x;Z0=z;for(let i=0;i<8;i++)DI[i]=DX[i]+DZ[i]*W;stack.fill(0);top.fill(-1);head.fill(-1);dist.fill(FAR);busy=false;};
 // Whom they want: the player, or the door he is behind.
 const prey=()=>lane?.goal||focus();
 const S={on:false,adapt:true,wanted:0,barrels:[],blips:[]};
 let N=0,built=false,acc=0,near=null,far=null,all=[],epoch={x:0,z:0,y:0},open=0,time=0,slow=0,alive=0,grown=0;
 const cellOf=(x,z)=>{const i=floor((x-X0)/CELL),j=floor((z-Z0)/CELL);return i<1||j<1||i>=W-1||j>=ROWS-1?-1:i+j*W;};
 const cx=c=>X0+(c%W+.5)*CELL,cz=c=>Z0+(floor(c/W)+.5)*CELL;
 const height=c=>base[c]+stack[c]*LAYER;

 // ── Grid ──
 function survey(){
  for(let c=0;c<W*ROWS;c++){
   const x=cx(c),z=cz(c),t=county.topAt(x,z);
   if(t){fixed[c]=t.y;wallAt[c]=0;}
   else{fixed[c]=(lane?county.walkY(x,z):ground(x,z)+.02);wallAt[c]=county.valid(x,z,.05)&&!Cliffs.at(x,z)?0:1;}
  }
  // Colliders reach a little past the roof or bonnet above them: such rims
  // belong to the surface, otherwise nobody could step onto it.
  for(let pass=0;pass<2;pass++){
   const rim=[];
   for(let j=1;j<ROWS-1;j++)for(let i=1;i<W-1;i++){
    const c=i+j*W;if(!wallAt[c]||!lane&&county.roomAt(cx(c),cz(c)))continue;
    let y=-1;for(let k=0;k<8;k++){const d=c+DI[k];if(!wallAt[d]&&fixed[d]>ground(cx(d),cz(d))+.7)y=max(y,fixed[d]);}
    if(y>0)rim.push([c,y]);
   }
   for(const [c,y] of rim){fixed[c]=y;wallAt[c]=0;}
  }
 }
 // Drivable vehicles move, so they are laid over the grid at every search.
 function overlay(){
  base.set(fixed);shut.set(wallAt);
  if(!lane)for(const s of fleet){
   if(abs(s.x-AT.x)>HALF-6||abs(s.z-AT.z)>HALF-6)continue;
   const V=spec(s),y=ground(s.x,s.z)+V.h,u=sin(s.yaw),w=cos(s.yaw),r=V.hl+.5;
   for(let x=s.x-r;x<=s.x+r;x+=CELL)for(let z=s.z-r;z<=s.z+r;z+=CELL){
    const a=(x-s.x)*u+(z-s.z)*w,b=(x-s.x)*w-(z-s.z)*u;
    if(abs(a)<V.hl+.15&&abs(b)<V.hw+.15){const c=cellOf(x,z);if(c>=0){base[c]=y;shut[c]=0;}}
   }
  }
 }
 // ── Search from the player outwards, sliced over several steps ──
 const RING=4096,buckets=Array.from({length:RING},()=>[]);
 let dear=1,level=0,queued=0,busy=false,pause=0;
 function push(c,d){work[c]=d;buckets[d%RING].push(c,d);queued++;}
 function search(){
  overlay();work.fill(FAR);crowdAt.fill(0);
  for(let i=0;i<N;i++)if(state[i]===WALK){const c=cellOf(px[i],pz[i]);if(c>=0&&crowdAt[c]<6)crowdAt[c]++;}
  for(const b of buckets)b.length=0;
  queued=0;level=0;busy=true;
  const p=prey(),c=cellOf(p.x,p.z);
  if(c<0){busy=false;return;}
  if(shut[c]){shut[c]=0;}
  // Nobody climbs over a house to reach someone standing in the snow.
  dear=(driving?ground(p.x,p.z):county.standY(p.x,p.z))>ground(p.x,p.z)+1?1:5;
  push(c,0);
 }
 function dig(budget){
  while(queued&&budget>0){
   const b=buckets[level%RING];
   while(b.length){
    const d=b.pop(),c=b.pop();queued--;
    if(d!==work[c])continue;
    budget--;
    const h=height(c),i=c%W,j=(c/W)|0;
    if(i<2||j<2||i>W-3||j>ROWS-3)continue;
    for(let k=0;k<8;k++){
     const n=c+DI[k];
     if(shut[n]||k>3&&(shut[c+DX[k]]||shut[c+DZ[k]*W]))continue;
     const rise=h-height(n); // the crowd walks from n to c
     let e=d+(k<4?10:14);
     if(lane&&rise>.35&&rise<=HOP)e+=5+rise*5|0; // over the cars, not around them
     else if(rise>STEP)e+=20+min(420,rise*58|0)*dear;else if(rise>.1)e+=rise*9|0;
     e+=crowdAt[n]*5; // a jam is worth walking around
     if(e<work[n])push(n,e);
    }
   }
   level++;
  }
  if(!queued){const t=dist;dist=work;work=t;busy=false;pause=.18;open++;}
 }
 // The chase: as fast as he can run, faster while far away, a little slower at
 // his heels, so it stays close and still can be won. A few stand in the way.
 function haste(i,d){if(i>=N-lane.strays)return speed[i]*.8;const u=.9+.2*seed[i];if(d<19&&Story.cut)return u;return lane.goal?3.4*u:(d>36?9.5:d>24?7.4:d>15?6.2:d>8?5.5:4.7)*u;}
 // In the corridor everybody runs, except the few strays ahead of the player.
 const runs=i=>lane?i<N-lane.strays:speed[i]>2.5;
 // Four in ten do not clear a car in one leap: they jump at it and climb.
 const crawls=i=>seed[i]*7.7%1<.4;
 const G=16,HOP=2.75; // m/s², the highest thing they jump onto in one go (a van)
 // ── Bodies ──
 // Length of the steps, the same number as in the shader: short steps come quicker.
 const stepOf=q=>.62+.62*(q*13.1%1);
 function spawn(i,first){
  const p=prey();
  for(let k=0;k<40;k++){
   const a=random()*TAU,r=first?17+45*Math.sqrt(random()):range(44,63);let x=(first?p.x:AT.x)+sin(a)*r,z=(first?p.z:AT.z)+cos(a)*r;
   // In the corridor they come out of the dark behind him, densest in front.
   if(lane){x=first?lane.front+lane.deep*random()**1.4:max(p.x+48,lane.front)+range(0,22);z=mix(lane.z0,lane.z1,random());}
   const c=cellOf(x,z);
   if(c<0||wallAt[c]||stack[c]||fixed[c]>ground(x,z)+.5||!county.valid(x,z,lane?.2:.4)||!first&&k<26&&inSight(x,z,1))continue;
   px[i]=ox[i]=x;pz[i]=oz[i]=z;py[i]=oy[i]=base[c]||fixed[c];
   break;
  }
  const kind=random(),big=MODEL?Zombie.giant(CREW[role(i)]):kind>.975,run=!big&&kind<.26;
  state[i]=WALK;hp[i]=big?10:run?1:2;size[i]=big?1.42:range(.93,1.07);
  speed[i]=big?1.7:run?range(2.9,4):range(1.2,2);
  vx[i]=vy[i]=vz[i]=pitch[i]=torn[i]=air[i]=prevAir[i]=wait[i]=tum[i]=walkA[i]=reach[i]=lit[i]=0;prevPhase[i]=phase[i]=random()*TAU;seed[i]=random();
  prevPose[i]=actionPose[i]=0;
  coat[i]=random()*COATS.length|0;yaw[i]=Math.atan2(p.x-px[i],p.z-pz[i]);slot[i]=-1;timer[i]=0;dirX[i]=sin(yaw[i]);dirZ[i]=cos(yaw[i]);
 }
 function unstack(i){
  const c=slot[i];if(c<0)return;
  let t=top[c],up=-1;while(t>=0&&t!==i){up=t;t=below[t];}
  if(up<0)top[c]=below[i];else below[up]=below[i];
  stack[c]--;slot[i]=-1;
  // A steep neighbour loses its hold and comes down.
  for(let k=0;k<4;k++){
   const n=c+DI[k],q=top[n];
   if(q>=0&&stack[n]*LAYER+base[n]-height(c)>LAYER*3.2&&abs(base[n]-base[c])<.5)loose(q,-DX[k]*2,1,-DZ[k]*2);
  }
 }
 // Lets go and tumbles.
 function loose(i,ix,iy,iz){
  if(state[i]===PILE)unstack(i);
  state[i]=WALK;vx[i]=ix;vy[i]=iy;vz[i]=iz;tum[i]=range(.35,.8);wait[i]=0;
 }
 function settle(i,c){
  state[i]=PILE;below[i]=top[c];top[c]=i;slot[i]=c;stack[c]++;vx[i]=vz[i]=0;timer[i]=range(.2,1);
  // Lean against the wall, arms up; shift a little so the heap looks alive.
  px[i]=mix(px[i],cx(c),.35);pz[i]=mix(pz[i],cz(c),.35);
 }
 // rip: how many limbs the coming kill tears off; set around a call of kill().
 let rip=0;const BIT={head:1,armA:2,armB:4,legA:8,legB:16},KEYS=['head','armA','armB','legA','legB'];
 function tear(i,dx,dz,n,alive=false){
  if(!MODEL||typeof Limbs==='undefined'||!Limbs.on)return;
  for(let k=0;k<8&&n>0;k++){
   const key=k===0&&!alive&&random()<.5?'head':KEYS[1+random()*(alive?2:4)|0];
   if(torn[i]&BIT[key])continue;
   torn[i]|=BIT[key];n--;
   Limbs.fling(CREW[role(i)],key,px[i],py[i],pz[i],yaw[i],size[i],dx,dz,range(3,6.5));
  }
 }
 function kill(i,ix,iy,iz){
  if(state[i]>=DEAD)return;
  if(state[i]===PILE)unstack(i);
  state[i]=DEAD;hp[i]=0;if(rip>0)tear(i,ix,iz,rip);vx[i]=ix;vy[i]=iy;vz[i]=iz;timer[i]=0;walkA[i]=0;
  player.kills++;killPop=.35;action=played;
  // Nothing to search for out here: the crowd itself refills your belt.
  if(player.kills%40===0&&typeof Toss!=='undefined')Toss.give(player.kills%80?'frag':'molotov',1);
 }
 function release(){ // the player went elsewhere: the heap comes apart from the top
  const p=prey(),y=driving?ground(p.x,p.z):county.standY(p.x,p.z);
  if(hypot(p.x-epoch.x,p.z-epoch.z)<5&&abs(y-epoch.y)<1.6)return;
  epoch={x:p.x,z:p.z,y};
  for(let i=0;i<N;i++)if(state[i]===PILE)timer[i]=range(.3,1.6);
 }
 function simulate(h){
  time+=h;
  const p=prey(),py0=driving?ground(p.x,p.z):county.standY(p.x,p.z);
  if(busy)dig(9000);else if((pause-=h)<=0){release();search();}
  head.fill(-1);
  for(let i=0;i<N;i++){
   ox[i]=px[i];oy[i]=py[i];oz[i]=pz[i];
   prevPhase[i]=phase[i];prevPose[i]=actionPose[i];prevAir[i]=air[i];
   if(state[i]!==WALK)continue;
   const c=cellOf(px[i],pz[i]);if(c>=0){next[i]=head[c];head[c]=i;}
  }
  const S0=spec(car),cu=sin(car.yaw),cw=cos(car.yaw),cv=hypot(car.vx||0,car.vz||0);
  alive=0;let bitten=0;
  for(let i=0;i<N;i++){
   const st=state[i];
   if(st===GONE){if((timer[i]-=h)<=0)spawn(i,false);continue;}
   const c=cellOf(px[i],pz[i]);
   if(c<0){spawn(i,false);continue;}
   if(st===DEAD){
    timer[i]+=h;vy[i]-=16*h;px[i]+=vx[i]*h;pz[i]+=vz[i]*h;py[i]+=vy[i]*h;
    const g=cellOf(px[i],pz[i]),f=g<0?py[i]:shut[g]?ground(px[i],pz[i]):height(g);
    if(g>=0&&shut[g]){px[i]=ox[i];pz[i]=oz[i];vx[i]*=-.2;vz[i]*=-.2;}
    if(py[i]<f){py[i]=f;if(vy[i]<-5)vy[i]*=-.22;else vy[i]=0;const k=max(0,1-6*h);vx[i]*=k;vz[i]*=k;}
    pitch[i]+=(-1.5-pitch[i])*min(1,h*8);
    if(timer[i]>4.2)py[i]-=(timer[i]-4.2)*.55;
    if(timer[i]>5.4){state[i]=GONE;timer[i]=range(0,1.5);}
    continue;
   }
   alive++;
   // Nobody comes through the wall beside the shut door.
   if(lane?.goal&&pz[i]<lane.goal.z-.95){pz[i]=oz[i]=lane.goal.z-.8;vz[i]=0;continue;}
   const dx=p.x-px[i],dz=p.z-pz[i],d=hypot(dx,dz),dy=py0-py[i];
   // Hands on the player.
   if(!driving&&!lane?.goal&&d<1.3&&dy>-1.3&&dy<1.25&&tum[i]<=0&&!player.hop){bitten++;reach[i]=mix(reach[i],.5,.2);}
   // The vehicle ploughs through whatever stands in its way.
   if(abs(px[i]-car.x)<8&&abs(pz[i]-car.z)<8){
    const a=(px[i]-car.x)*cu+(pz[i]-car.z)*cw,b=(px[i]-car.x)*cw-(pz[i]-car.z)*cu;
    if(abs(a)<S0.hl+.5&&abs(b)<S0.hw+.35&&py[i]<ground(car.x,car.z)+S0.h*.9){
     if(cv>3.2){
      const out=Math.sign(b)||1;
      kill(i,car.vx*.95+cw*out*cv*.28+range(-1,1),2+cv*range(.12,.32),car.vz*.95-cu*out*cv*.28+range(-1,1));
      if(driving){
       const keep=1-min(.03,.011+(size[i]>1.2?.05:0))*1.6/handling(car).mass;car.vx*=keep;car.vz*=keep;
       if(random()<.35){Gore.splat(px[i],pz[i],car.vx/cv,car.vz/cv,clamp(cv/18,.25,1));shake(car.vx/cv,car.vz/cv,.12);Gore.smear?.(v.truck,S0,car.speed<0?-1:1);}
       if(random()<.5)sound.play('hurt',0,.22);pad.rumble?.(.5,90);
      }
      continue;
     }
    }
   }
   if(st===PILE){
    // Its own place in the heap.
    let k=0;for(let t=below[i];t>=0;t=below[t])k++;
    const want=base[c]+k*LAYER;
    if(py[i]>want){vy[i]-=14*h;py[i]=max(want,py[i]+vy[i]*h);}else{vy[i]=0;py[i]=min(want,py[i]+2.2*h);}
    if(slot[i]!==c){unstack(i);state[i]=WALK;continue;}
    actionPose[i]*=.72;phase[i]+=h*(3+3*seed[i]);reach[i]=min(1,reach[i]+h*3);walkA[i]=.25;
    pitch[i]+=((k<stack[c]-1?.5+.5*seed[i]:.12)-pitch[i])*min(1,h*4);
    if(top[c]===i&&(timer[i]-=h)<=0){
     const n=downhill(c),drop=n>=0?height(n)-py[i]:9;
     timer[i]=drop<-.3?range(.08,.3):range(.3,.9);
     if(dy<.5||drop<=STEP-.35&&(drop<-.3||random()<.4)){unstack(i);state[i]=WALK;wait[i]=0;}
    }
    continue;
   }
   // Walking.
   const H=height(c);let mx=0,mz=0;
   const flying=lane&&tum[i]<=0&&(vy[i]>0||py[i]>H+.25);
   if(tum[i]>0){tum[i]-=h;mx=vx[i];mz=vz[i];pitch[i]+=(.9-pitch[i])*min(1,h*6);}
   else if(flying){mx=vx[i];mz=vz[i];pitch[i]+=(clamp(.16-vy[i]*.035,-.05,.42)+(seed[i]*31.3%1<.26?.42:0)-pitch[i])*min(1,h*7);} // carried by the leap
   else{
    let n=-1;
    if(d<3&&abs(dy)<.9&&d>.01){dirX[i]=dx/d;dirZ[i]=dz/d;}
    else if((n=downhill(c))>=0){
     let ux=cx(n)-cx(c),uz=cz(n)-cz(c);
     // The grid knows eight directions only. In the open they run straight at
     // the player, each with a drift of its own, so they arrive from all sides.
     if(d>3){
      let gx=dx,gz=dz;
      // In the hall they come as one front from wall to wall and close in late.
      if(lane&&!lane.goal){gz*=clamp((22-d)/16);const l=hypot(gx,gz);gx*=d/l;gz*=d/l;}
      const w=(seed[i]-.5)*min(lane?.35:.9,9/d),a=(gx-gz*w)/d,b=(gz+gx*w)/d,c1=cellOf(px[i]+a*1.1,pz[i]+b*1.1),c2=cellOf(px[i]+a*2.2,pz[i]+b*2.2);
      if(c1>=0&&c2>=0&&!shut[c1]&&!shut[c2]&&abs(height(c1)-H)<(lane?HOP:STEP)&&abs(height(c2)-H)<(lane?HOP:STEP*1.5)&&dist[c2]<dist[c]+12){ux=a;uz=b;}
     }
     const l=hypot(ux,uz);
     const k=min(1,h*9);dirX[i]+=(ux/l-dirX[i])*k;dirZ[i]+=(uz/l-dirZ[i])*k;
    }
    const v0=d<.8&&abs(dy)<1?0:(lane?haste(i,d):speed[i])*(1+.12*sin(time*1.7+seed[i]*40));
    mx=dirX[i]*v0;mz=dirZ[i]*v0;
    // Elbow room, read from the cells around.
    let sx=0,sz=0,m=0;
    for(let k=-1;k<8&&m<9;k++)for(let o=head[k<0?c:c+DI[k]];o>=0&&m<9;o=next[o]){
     if(o===i)continue;const ax=px[i]-px[o],az=pz[i]-pz[o],q=ax*ax+az*az;
     if(q>.36||abs(py[i]-py[o])>1.1)continue;const l=Math.sqrt(q)+.001,f=1-l/.6;sx+=ax/l*f;sz+=az/l*f;m++;
    }
    mx+=sx*4.2;mz+=sz*4.2;
    if(lane&&mx<-v0){mx=-v0;} // the many behind do not push the first ones beyond their pace
    if(py[i]<H-.08){const k=lane?crawls(i)?.2:.45:.24;mx*=k;mz*=k;} // busy climbing
    const k=min(1,h*8);vx[i]+=(mx-vx[i])*k;vz[i]+=(mz-vz[i])*k;mx=vx[i];mz=vz[i];
    pitch[i]+=((py[i]<H-.08?.3:.1)-pitch[i])*min(1,h*8);
   }
   if(lane&&!flying&&tum[i]<=0&&py[i]>=H-.12)leap(i,c,H,d);
   // One axis at a time past walls.
   let hit=0;
   const go=(ax,az)=>{
    const n=cellOf(px[i]+ax,pz[i]+az);
    if(n<0||n===c){px[i]+=ax;pz[i]+=az;return true;}
    if(shut[n]){hit|=1;return false;}
    if(height(n)-py[i]>(flying?.4:STEP)){hit|=2;return false;}
    px[i]+=ax;pz[i]+=az;return true;
   };
   if(!go(mx*h,mz*h)){const hold=flying&&vy[i]>-1?1:.3;if(!go(mx*h,0))vx[i]*=hold;if(!go(0,mz*h))vz[i]*=hold;}
   if(hit&2&&tum[i]<=0&&py[i]>=H-.1&&!flying){
    // Too high to climb: become a step for the others.
    reach[i]=min(1,reach[i]+h*4);
    if((wait[i]+=h)>.35+1.1*seed[i]&&stack[c]<14&&dy>.7){
     const n=downhill(c);
     if(n>=0&&height(n)-H>STEP&&!(!driving&&d<1.6&&abs(dy)<1)){settle(i,c);continue;}
     wait[i]=0;
    }
   }else{wait[i]=max(0,wait[i]-h);reach[i]+=((py[i]<H-.08?1:0)-reach[i])*min(1,h*4);}
   // The grid is coarser than the wall: nobody stands with an arm inside it.
   if(lane){if(pz[i]>lane.z1+.3)pz[i]=lane.z1+.3;else if(pz[i]<lane.z0-.35&&abs(px[i]-Tube.X(Tube.EXIT))>1.4)pz[i]=lane.z0-.35;}
   const g=cellOf(px[i],pz[i]),f=g<0?py[i]:height(g);
   // Actual height change distinguishes a climb from reaching up a blocked wall.
   // Negative: pushing onto a ledge. Positive: compression on landing.
   const rise=f-py[i],fall=-vy[i];
   if(py[i]>f+.02){vy[i]-=16*h;py[i]=max(f,py[i]+vy[i]*h);if(py[i]===f)vy[i]=0;}
   else if(vy[i]>0){py[i]+=vy[i]*h;vy[i]-=16*h;}
   else{vy[i]=0;py[i]=min(f,py[i]+(lane?crawls(i)?1.75:3.4:1.5)*h);}
   {const off=lane&&tum[i]<=0&&(vy[i]>0||py[i]>f+.3)?1:0;air[i]+=(off-air[i])*(off?.34:.45);if(air[i]<.03)air[i]=0;}
   const pace=hypot(px[i]-ox[i],pz[i]-oz[i])/h;
   let pose=actionPose[i];
   if(rise>.08&&vy[i]===0&&tum[i]<=0){
    pose+=(-max(-pose,min(1,rise*2.8))-pose)*.40;
   }else if(fall>(lane?4.5:2.6)&&vy[i]===0&&rise<0){
    pose=min(.86,fall*.145);
    // Some lose their footing and roll on, most of all those who dive.
    if(lane&&!lane.goal&&d>3&&random()<(seed[i]*31.3%1<.26?.45:.07)){tum[i]=range(.35,.6);}
   }else pose*=pose<0?.77:.71;
   actionPose[i]=abs(pose)<.002?0:pose;
   // Match the foot cycle to distance. Longer strides for actual runners.
   const run=runs(i),step=stepOf(seed[i]);
   // Faster means longer strides, not only quicker feet; in the air the legs pedal slowly.
   phase[i]+=h*(run?(air[i]>.4?7:min(pace*3.62,3.4+pace*1.75))/(size[i]*max(.92,step)):pace*5.12/(size[i]*step)+.8*max(0,1-pace*2));
   walkA[i]+=(min(1,pace*(run?.40:.82))-walkA[i])*.25;
   if(pace>.3||d<4){const a=d<2.5?Math.atan2(dx,dz):lane?Math.atan2(dirX[i]*3+vx[i],dirZ[i]*3+vz[i]):Math.atan2(vx[i],vz[i]);yaw[i]+=wrap(a-yaw[i])*min(1,h*7);}
  }
  if(bitten&&player.inv<=0&&player.hp>0&&!driving){
   player.inv=.6;player.hp=max(0,player.hp-min(16,5+bitten*1.5)*(lane?.7:1));player.calm=0;hitFlash();
   if(!player.hp){dialog('dead');sound.play('loss');}
  }
  if(typeof Voices==='undefined'&&random()<h*min(5,alive/250))sound.play('growl',random()*2-1,.16+.2*random());
  // Trampled snow, a few feet at a time.
  for(let k=0;k<4;k++){const i=random()*N|0;if(state[i]===WALK&&abs(px[i]-p.x)<30&&abs(pz[i]-p.z)<30&&py[i]<ground(px[i],pz[i])+.2)v.snow.stamp(px[i],pz[i],yaw[i]);}
  for(const b of S.barrels)if(!b.live&&(b.t-=h)<=0){b.live=true;b.mesh.visible=true;}
 }
 // The wave: whoever runs at a car jumps onto it from full stride, and off its
 // far edge again, across the gap to the next one if there is one.
 function leap(i,c,H,d){
  const l=hypot(vx[i],vz[i]);if(l<1.6||d<1.4&&!lane.goal)return;
  const ux=vx[i]/l,uz=vz[i]/l,far=clamp(l*.36,.8,2.1);let up=0,down=true,at=0;
  for(let q=.5;q<=far+1.4;q+=.45){
   const n=cellOf(px[i]+ux*q,pz[i]+uz*q);if(n<0||shut[n])break;
   const r=height(n)-H;
   if(q<=.95&&r>-.55)down=false;
   if(r>.34&&r<=HOP&&(q<=far||down)){up=r;at=q;break;}
   if(down&&q>1.2&&r>-.4){up=.2;at=q;break;}
  }
  if(at&&up>=.34&&!down){
   // Take off early enough to be above the edge when he gets there; the
   // slower ones throw themselves at it and pull themselves up.
   const lazy=crawls(i),top=max(.4,lazy?up-1.05:up+.12+.3*random());
   if(at>(lazy?.95:max(.95,l*Math.sqrt(2*top/G)*.62)))return;
   vy[i]=Math.sqrt(2*G*top);
  }else if(down)vy[i]=at?range(3.2,4.6):range(1.4,3.4);
  else return;
  py[i]+=.02;wait[i]=0;
 }
 const hitFlash=()=>{hit=.39;action=played;pad.rumble?.(.83,180);sound.play('hurt');sound.play('grunt');};
 function downhill(c){
  let b=-1,m=dist[c];
  if(m>=FAR)return -1;
  // Several ways lead on; the slightly worse ones spread the crowd.
  for(let k=0;k<8;k++){
   const n=c+DI[k];if(shut[n]||k>3&&(shut[c+DX[k]]||shut[c+DZ[k]*W]))continue;
   const q=dist[n]+(k>3?1:0);if(q<m){m=q;b=n;}
  }
  return b;
 }
 // ── Weapons ──
 // A bullet goes through up to four bodies. ux,uz: direction.
 function shot(x,y,z,ux,uz,range){
  const line=[];
  for(let i=0;i<N;i++){
   if(state[i]>=DEAD)continue;
   const ax=px[i]-x,az=pz[i]-z,d=ax*ux+az*uz;
   if(d>.1&&d<range&&abs(ax*uz-az*ux)<.42+d*.014)line.push([d,i]);
  }
  let keg=null;
  for(const b of S.barrels){if(!b.live)continue;const ax=b.x-x,az=b.z-z,d=ax*ux+az*uz;if(d>0&&d<range&&abs(ax*uz-az*ux)<.5+d*.012)line.push([d,-1,b]);}
  line.sort((a,b)=>a[0]-b[0]);
  // Is the line from the muzzle to a chest free of roofs and walls?
  const sees=(d,ty)=>{for(let q=.6;q<d-.5;q+=.45){const c=cellOf(x+ux*q,z+uz*q);if(c<0)continue;if(wallAt[c]||fixed[c]>mix(y,ty,q/d)+OVER)return false;}return true;};
  let n=0,end=range,first=null;
  for(const [d,i,b] of line){
   const ty=b?b.y+.6:py[i]+1.1;
   if(first!=null&&(d>first+9||abs(ty-end.y)>2.4))continue;
   if(!sees(d,ty))continue;
   first??=d;end={x:x+ux*d,y:ty,z:z+uz*d};
   if(b){keg=b;break;}
   const dead=--hp[i]<=0;
   if(dead)kill(i,ux*range01(3,5.5),range01(.8,2.2),uz*range01(3,5.5));else{vx[i]*=.2;vz[i]*=.2;if(state[i]===WALK)tum[i]=max(tum[i],.12);}
   if(n<4)Gore.shot({x:px[i],y:ty,z:pz[i],dx:ux,dz:uz,kill:dead,indoor:false});
   if(++n>=4)break;
  }
  if(n)sound.play('hit');
  if(keg)burst(keg);
  if(first==null){let q=.6;for(;q<range;q+=.4){const c=cellOf(x+ux*q,z+uz*q);if(c>=0&&(wallAt[c]||fixed[c]>y+OVER))break;}end={x:x+ux*q,y,z:z+uz*q};}
  return end;
 }
 // Distance to the first body, barrel or wall along (ux,uz): the laser.
 function sight(x,y,z,ux,uz,range){
  let best=range,ty=y-1;
  const near=(ax,ay,az,wide)=>{const d=ax*ux+az*uz;if(d>.1&&d<best&&abs(ax*uz-az*ux)<wide+d*.012&&open(d,ay)){best=d;ty=ay;}};
  const open=(d,h)=>{for(let q=.6;q<d-.5;q+=.45){const c=cellOf(x+ux*q,z+uz*q);if(c>=0&&(wallAt[c]||fixed[c]>mix(y,h,q/d)+OVER))return false;}return true;};
  for(let i=0;i<N;i++)if(state[i]<DEAD)near(px[i]-x,py[i]+1.1,pz[i]-z,.42);
  for(const b of S.barrels)if(b.live)near(b.x-x,b.y+.6,b.z-z,.5);
  if(best===range){let q=.6;for(;q<range;q+=.3){const c=cellOf(x+ux*q,z+uz*q);if(c>=0&&(wallAt[c]||fixed[c]>y+OVER))break;}best=min(q,range);ty=mix(y,ground(x+ux*best,z+uz*best)+1,best/range);}
  return {range:best,victim:null,y:ty};
 }
 // Buckshot: every body in a cone, nearest first. Returns the end points.
 function scatter(x,y,z,ux,uz,W){
  const line=[],ends=[],clear=(a,b,d,ty)=>{for(let q=.6;q<d-.5;q+=.45){const c=cellOf(x+a*q,z+b*q);if(c<0)continue;if(wallAt[c]||fixed[c]>mix(y,ty,q/d)+OVER)return false;}return true;};
  const aim=(tx,tz,o)=>{const ax=tx-x,az=tz-z,d=ax*ux+az*uz;if(d>.1&&d<W.reach&&abs(ax*uz-az*ux)<.55+d*W.spread)line.push([hypot(ax,az),ax,az,...o]);};
  for(let i=0;i<N;i++)if(state[i]<DEAD)aim(px[i],pz[i],[i]);
  for(const b of S.barrels)if(b.live)aim(b.x,b.z,[-1,b]);
  line.sort((a,b)=>a[0]-b[0]);
  let n=0;const kegs=[];
  for(const [d,ax,az,i,b] of line){
   const a=ax/d,c=az/d,ty=b?b.y+.6:py[i]+1.1;
   if(!clear(a,c,d,ty))continue;
   if(b){kegs.push(b);continue;}
   const f=clamp(1.2-d/W.reach);
   rip=n<8?d<4.5?2+random()*2|0:d<9?1:random()<.4?1:0:0;
   if((hp[i]-=d<4.5?5:d<9?3:d<13?2:1)<=0)kill(i,a*range01(4,8)*f,range01(1.5,4)*f,c*range01(4,8)*f);
   else if(d<11&&n<8&&random()<.35){tear(i,a,c,1,true);loose(i,a*5*f,1.5*f,c*5*f);}
   else if(size[i]<1.3)loose(i,a*5*f,1.5*f,c*5*f);else{vx[i]*=.1;vz[i]*=.1;}
   if(n<7){Gore.shot({x:px[i],y:ty,z:pz[i],dx:a,dz:c,kill:hp[i]<=0,indoor:false});ends.push(new T.Vector3(x+ax,ty,z+az));}
   if(++n>=16)break;
  }
  rip=0;if(n)sound.play('hit');
  for(const b of kegs)if(b.live)burst(b);
  for(const k of [-.13,-.045,.045,.13])ends.push(new T.Vector3(x+(ux+uz*k)*W.reach*.8,y-.9,z+(uz-ux*k)*W.reach*.8));
  return ends;
 }
 // The axe: the nearest few bodies in front. Returns how many were hit.
 // The player rolls through: the small ones next to him are knocked over.
 function shove(x,z,ux,uz){
  const y=county.standY(x,z);let n=0;
  for(let i=0;i<N;i++){
   if(state[i]!==WALK||tum[i]>0||size[i]>1.2||abs(py[i]-y)>.9)continue;
   const dx=px[i]-x,dz=pz[i]-z,s=dx*uz-dz*ux<0?-1:1;if(dx*dx+dz*dz>.8)continue;
   vx[i]=(ux*.8+uz*s)*2.4;vz[i]=(uz*.8-ux*s)*2.4;tum[i]=range(.5,.8);n++;
  }
  return n;
 }
 function chop(x,y,z,ux,uz,W){
  const line=[];
  for(let i=0;i<N;i++){
   const ax=px[i]-x,az=pz[i]-z,d=hypot(ax,az);
   if(state[i]<DEAD&&d<W.reach&&abs(py[i]+1.2-y)<1.6&&(d<.5||(ax*ux+az*uz)/d>.3))line.push([d,i,ax/(d||1),az/(d||1)]);
  }
  line.sort((a,b)=>a[0]-b[0]);
  for(const [,i,a,c] of line.slice(0,W.most+2)){
   rip=random()<.6?1:0;if((hp[i]-=W.hurt)<=0)kill(i,a*range01(3,6),range01(2,4),c*range01(3,6));else loose(i,a*4,1.5,c*4);
   Gore.shot({x:px[i],y:py[i]+1.2,z:pz[i],dx:a,dz:c,kill:hp[i]<=0,indoor:false});
  }
  rip=0;return min(line.length,W.most+2);
 }
 // For the voices: how many stand within r metres, weighted by closeness.
 function around(p,r){
  let n=0,sum=0,x=0,z=0;
  for(let i=0;i<N;i++)if(state[i]<DEAD){const a=px[i]-p.x,b=pz[i]-p.z,d=hypot(a,b);if(d<r){const w=1-d/r;n++;sum+=w;x+=a*w;z+=b*w;}}
  return {n,sum,x,z};
 }
 function pickNear(p,r){for(let k=0;k<60;k++){const i=random()*N|0;if(state[i]<DEAD&&hypot(px[i]-p.x,pz[i]-p.z)<r)return {x:px[i],z:pz[i],pitch:.78+.4*seed[i]};}return null;}
 const range01=(a,b)=>a+(b-a)*random();
 function burst(b){b.live=false;b.t=45;b.mesh.visible=false;blast(b.x,b.y+.5,b.z);
  for(const o of S.barrels)if(o.live&&hypot(o.x-b.x,o.z-b.z)<5)burst(o);}
 function blast(x,y,z){
  let boom=0;
  for(let i=0;i<N;i++){
   if(state[i]>=DEAD)continue;
   const ax=px[i]-x,ay=py[i]-y,az=pz[i]-z,d=Math.sqrt(ax*ax+ay*ay*.6+az*az)+.1;
   if(d>8.5)continue;const f=1-d/9,o=hypot(ax,az)+.2;
   if(d<5){rip=boom++<14?1+random()*2|0:0;kill(i,ax/o*11*f,3+9*f*random(),az/o*11*f);rip=0;}else loose(i,ax/o*7*f,2+4*f,az/o*7*f);
  }
  if(typeof Fx!=='undefined'){
   Fx.explode(x,y,z,1.25);
  }
  if(!driving){const d=hypot(player.x-x,player.z-z);if(d<4.5&&abs(county.standY(player.x,player.z)-y)<3){player.hp=max(1,player.hp-45*(1-d/4.5));player.calm=0;hitFlash();}}
  v.shake?.(.7);pad.rumble?.(1,350);sound.play('blast',0,1);slowmo=max(slowmo,.05);
 }

 // Fire (blaze.js): whoever stands in it burns for a moment, then falls.
 // Returns how many are alight; a few of them throw flames.
 function scorch(hot,h){
  let n=0,shown=0;
  for(let i=0;i<N;i++){
   if(state[i]>=DEAD)continue;
   if(!(lit[i]>0)){if(hot(px[i],pz[i],py[i]))lit[i]=1;else continue;}
   n++;
   if(shown++<26)Fx.fire(px[i],py[i]+.5+random()*.8,pz[i],h*.8,.55,.4);
   if(random()<h*(size[i]>1.3?.25:.75)){lit[i]=0;kill(i,range(-1,1),1,range(-1,1));}
   else if(random()<h*.25&&i+1<N&&hypot(px[i+1]-px[i],pz[i+1]-pz[i])<1.2)lit[i+1]=1;
  }
  for(const b of S.barrels)if(b.live&&hot(b.x,b.z))burst(b);
  return n;
 }

 // ── Drawing ──
 const COATS=[0x7d8a98,0x9a7a5c,0x6f8468,0xa8564e,0x51688a,0xb5a88e,0x7c7086,0x90a0ac].map(h=>new T.Color(h));
 // Six-sided tubes and boxes; every vertex knows its limb and whether it is cloth.
 function figure(fine){
  const P=[],NN=[],C=[],A=[],I=[],K=fine?7:4,col=new T.Color();
  const ringTube=(limb,hex,cloth,rings)=>{ // rings: [x,y,z,rx,rz]
   if(!fine&&rings.length>2)rings=limb?[rings[0],rings[rings.length-1-(limb===1)]]:[rings[0],rings[3],rings[4]];
   col.set(hex);const s=P.length/3;
   for(const [x,y,z,rx,rz] of rings)for(let k=0;k<K;k++){const a=k*TAU/K;P.push(x+sin(a)*rx,y,z+cos(a)*rz);NN.push(sin(a),.12,cos(a));C.push(col.r,col.g,col.b);A.push(limb,cloth);}
   for(let r=0;r+1<rings.length;r++)for(let k=0;k<K;k++){const a=s+r*K+k,b=s+r*K+(k+1)%K,e=a+K,f=b+K;const up=rings[r+1][1]>rings[r][1];if(up)I.push(a,b,e,b,f,e);else I.push(a,e,b,b,e,f);}
   for(const [r,ny] of [[0,-1],[rings.length-1,1]]){
    const q=rings[r],o=P.length/3,sgn=(rings[rings.length-1][1]>rings[0][1]?1:-1)*ny;
    P.push(q[0],q[1]+sgn*.02,q[2]);NN.push(0,sgn,0);C.push(col.r,col.g,col.b);A.push(limb,cloth);
    for(let k=0;k<K;k++){P.push(q[0]+sin(k*TAU/K)*q[3],q[1],q[2]+cos(k*TAU/K)*q[4]);NN.push(0,sgn,0);C.push(col.r,col.g,col.b);A.push(limb,cloth);}
    for(let k=0;k<K;k++){const a=o+1+k,b=o+1+(k+1)%K;if(sgn>0)I.push(o,a,b);else I.push(o,b,a);}
   }
  };
  const skin=0xb4bfa6,pants=0x4a5260,boot=0x2c2826,hair=0x3e332b,blood=0x5c1216;
  ringTube(0,0xffffff,1,[[0,.84,0,.185,.125],[0,.98,0,.2,.14],[0,1.22,.01,.205,.15],[0,1.38,0,.215,.135],[0,1.46,-.01,.1,.08]]);
  if(fine){ringTube(0,blood,0,[[.05,1.1,.13,.07,.04],[.07,1.3,.13,.09,.03]]);ringTube(0,0xb8b8b8,1,[[0,.8,0,.2,.14],[0,.87,0,.21,.15]]);}
  ringTube(1,skin,0,[[0,1.44,.02,.06,.06],[0,1.53,.04,.1,.105],[0,1.64,.035,.112,.12],[0,1.72,.02,.07,.08]]);
  ringTube(1,hair,0,[[0,1.62,-.03,.118,.118],[0,1.72,-.02,.1,.11],[0,1.76,-.01,.04,.05]]);
  if(fine){ringTube(1,blood,0,[[0,1.51,.13,.045,.025],[0,1.555,.14,.05,.02]]);for(const s of [-1,1])ringTube(1,0xffb060,0,[[s*.043,1.605,.145,.02,.014],[s*.043,1.628,.145,.02,.014]]);}
  for(const s of [-1,1]){
   const a=s<0?2:4,l=s<0?6:8;
   ringTube(a,0xe4e4e4,1,[[s*.225,1.42,0,.085,.09],[s*.24,1.27,0,.075,.08],[s*.245,1.13,0,.062,.066]]);
   ringTube(a+1,0xcccccc,1,[[s*.245,1.15,0,.062,.064],[s*.245,.95,0,.05,.052]]);
   ringTube(a+1,s<0?skin:blood,0,[[s*.245,.96,0,.045,.05],[s*.245,.83,.01,.05,.035]]);
   ringTube(l,pants,0,[[s*.1,.9,0,.1,.12],[s*.105,.68,0,.09,.1],[s*.11,.47,0,.075,.082]]);
   ringTube(l+1,pants,0,[[s*.11,.49,0,.076,.084],[s*.11,.2,0,.068,.075]]);
   ringTube(l+1,boot,0,[[s*.11,.23,0,.078,.09],[s*.11,.08,.03,.082,.13],[s*.11,0,.045,.08,.15]]);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(NN,3));
  g.setAttribute('color',new T.Float32BufferAttribute(C,3));g.setAttribute('limb',new T.Float32BufferAttribute(A,2));g.setIndex(I);
  g.boundingSphere=new T.Sphere(new T.Vector3(),1e6);
  return g;
 }
 const MODEL=typeof Zombie!=='undefined'&&Zombie.on;
 // The scanned zombie blends two limbs per vertex, the simple figure has one.
 // Torn off (bits in look.r: head, arms, legs of -x and +x): shrunk into its joint.
 const TORN=`if(id>.5&&id<9.5&&mod(floor(look.r/exp2(id<1.5?0.:floor(id*.5))+.01),2.)>.5){
   gone=1.;vec3 j=id<1.5?vec3(0.,uNeck,0.):id<5.5?vec3(id<3.5?-.21:.21,uRig.w,0.):vec3(id<7.5?-.105:.105,uRig.y-.02,0.);
   if(!dir)p=j+(p-j)*.03;
  }`;
 const HEADER=`
 ${MODEL?'attribute vec3 limb;varying vec3 vTone;':'attribute vec2 limb;'}attribute vec4 pose;attribute vec4 look;uniform vec4 uRig;uniform float uNeck; // knee, hip, elbow, shoulder
 vec3 turnX(vec3 p,vec3 o,float a){float c=cos(a),s=sin(a);p-=o;return vec3(p.x,p.y*c-p.z*s,p.y*s+p.z*c)+o;}
 // pose: phase, signed stride, reach, action. look: torn bits + sine/cosine
 // (or fallback coat colour), individual seed. Both LODs and shadows share it.
 float gone=0.;
 vec3 limbOf(float id,vec3 p,bool dir){
  ${MODEL?TORN:''}
  float q=look.w,dead=step(.95,pose.w),climb=max(0.,-pose.w),land=pose.w*(1.-dead)*step(0.,pose.w);
  float up=pose.z,run=step(.0001,-pose.y),move=abs(pose.y)*(1.-climb)*(1.-.7*land);
  ${MODEL?'float fly=floor(look.r/32.+.001)/31.;':'float fly=0.;'}
  float len=.62+.62*fract(q*13.1),L=fract(q*5.3),lame=(L<.24?1.:L>.76?-1.:0.)*(1.-run);len=mix(len,max(len,.92),run);
  ${MODEL?'float k=look.g,beat=look.b;':'float ph=pose.x+.47*lame*sin(pose.x),k=sin(ph),beat=cos(ph);'}
  // Nobody runs like his neighbour (sty): pumping arms, arms stretched out for
  // the prey, bent double with the arms trailing, flailing, one shoulder
  // hanging, a few on all fours. fl: how he flies.
  float sty=run*(1.-climb)*(1.-dead)>.5?fract(q*23.7):.05,fl=fract(q*31.3);
  float four=step(.92,sty),flail=step(.62,sty)*step(sty,.76),trail=step(.44,sty)*step(sty,.62),grab=step(.24,sty)*step(sty,.44),droop=step(.76,sty)*step(sty,.92);
  float swing=k*move*len,load=max(0.,k*lame)*move;
  float drop=(.072*load+.038*move*len*k*k)*(1.-fly)+.35*climb+.21*land+(.36*four+.07*trail)*move*(1.-fly);
  vec3 z0=vec3(0.);
  if(id>9.5){if(!dir)p.y-=drop;return p;}
  if(id>5.5){
   float side=id<7.5?1.:-1.,lead=step(0.,side*(q-.5)),x=.105*-side;
   // Fold on recovery. The injured leg drags and the other leg carries it.
   float bad=side==lame?.31:1.,freeLeg=max(0.,beat*side),shuf=smoothstep(.62,1.08,len);
   float lift=freeLeg*(.36+.56*shuf+.44*run)*bad*move;
   float bend=.11*bad+lift+.28*up+.16*load;
   float thigh=-swing*side*(.66+.16*run)*(.54+.46*bad)-.43*bend-.24*up*(2.*lead-1.);
   // The front knee folds up against the chest, trailing toes push off.
   bend=mix(bend,1.03+.77*lead,climb)+1.15*land;
   bend+=(.75*four+.16*trail)*move;thigh-=(.95*four+.12*trail)*move;
   thigh=mix(thigh,-.08-1.6*lead+.35*sin(pose.x*.9)*side,climb)-(.51+.2*lead)*land;
   // In flight: legs apart, the front knee high, both still pedalling.
   float ta=mix(.62,-1.28,lead)-.34*k*side,tb=mix(.95,1.12,lead)+.3*beat*side; // over a hurdle
   if(fl<.26){ta=.42+.3*k*side;tb=.35+.25*beat*side;} // head first
   else if(fl<.44){ta=-1.35-.15*side;tb=1.75;} // knees up to the chest
   else if(fl<.66){ta=-.35-.95*sin(pose.x*2.3)*side;tb=.7+.6*cos(pose.x*2.3)*side;} // kicking
   thigh=mix(thigh,ta,fly);bend=mix(bend,tb,fly);
   if(id==7.||id==9.)p=turnX(p,dir?z0:vec3(x,uRig.x,0.),bend);
   p=turnX(p,dir?z0:vec3(x,uRig.y-.02,0.),thigh);
  }else if(id>1.5){
   float side=id<3.5?1.:-1.,sg=swing*side,x=.21*-side;
   float claw=sin(pose.x*1.3+side*1.7+q*9.);
   float M=fract(q*17.7),lo=fract(q*7.3+side*.21),rest=M<.3?1.1+.35*lo:M<.55?.05+.3*lo:M<.85?(side*(M-.7)>0.?1.35:.12+.2*lo):.45+.6*lo;
   float sprint=run*move*(M<.3?.3:M<.5?.62:1.); // some keep their arms stretched out while running
   float stride=mix(rest-(M<.3?.08:.48)*sg,.47-.94*sg,sprint);
   float lift=mix(stride,2.55+.42*claw,up)*(1.-.75*dead);
   float elbow=mix(.28+.3*q,1.19+.23*sg,sprint)*(1.-up)+.35*up*(.5+.5*claw);
   // Arms reach on approach then straighten as the torso passes the edge.
   float m=move*(1.-up);
   lift=mix(lift,1.42+.16*claw-.12*sg,grab*m);elbow=mix(elbow,.16+.14*claw,grab*m);
   lift=mix(lift,-.62-.34*sg,trail*m);elbow=mix(elbow,.3,trail*m);
   lift=mix(lift,1.35+1.15*sin(pose.x*.83+side*1.4+q*20.),flail*m);elbow=mix(elbow,.7+.5*claw,flail*m);
   if(side*(q-.5)>0.){lift=mix(lift,.12-.1*sg,droop*m);elbow=mix(elbow,.1,droop*m);}
   lift=mix(lift,1.5-1.15*sg,four*m);elbow=mix(elbow,.25+.35*max(0.,-beat*side),four*m);
   // Up a wall hand over hand.
   lift=mix(lift,2.05-.9*up+.62*sin(pose.x*.9)*side,climb)+.28*land;
   elbow=mix(elbow,.72-.45*up+.09*side,climb);
   float fa=1.75+.55*lo+.42*claw,fe=.35+.25*claw;
   if(fl<.26){fa=2.75+.12*claw;fe=.08;}else if(fl<.44){fa=1.2+.2*claw;fe=.9;}else if(fl<.66){fa=1.5+1.5*sin(pose.x*2.3+side*1.57);fe=.3;}
   lift=mix(lift,fa,fly);elbow=mix(elbow,fe,fly);
   if(id==3.||id==5.)p=turnX(p,dir?z0:vec3(x,uRig.z,0.),-elbow);
   p=turnX(p,dir?z0:vec3(x,uRig.w,0.),-lift);
  }else if(id>.5){
   float head=.16*sin(q*20.)-.5*fract(q*9.1)*fract(q*9.1)-.35*up;
   p=turnX(p,dir?z0:vec3(0.,uNeck,0.),mix(head-(.95*four+.5*trail)*move,-.66,climb)-.13*land+.13*load);
  }
  if(id<5.5){
   float st=fract(q*9.1),hunch=mix(.06+.5*st*st,.2+.3*st+1.0*four+.5*trail-.12*flail,run*move)-.1*up+.12*load+fly*(fl<.26?.55:fl<.44?.5:0.);
   p=turnX(p,dir?z0:vec3(0.,uRig.y,0.),mix(hunch,.95,climb)+.33*land);
   if(!dir)p.x+=(p.y-uRig.y)*(.05+.17*fract(q*3.7))*(beat*(.21+.79*move)+.44*lame*load)*(1.-.7*climb);
  }
  if(!dir)p.y-=drop;
  return p;
 }
 vec3 posed(vec3 p,bool dir){return ${MODEL?'limb.z>.995?limbOf(limb.x,p,dir):mix(limbOf(limb.y,p,dir),limbOf(limb.x,p,dir),limb.z)':'limbOf(limb.x,p,dir)'};}
`;
 function dress(m,depth,who=0){
  const [k0,h0,e0,s0,n0]=MODEL?Zombie.rig(who):[.48,.9,1.15,1.4,1.5];
  m.onBeforeCompile=s=>{
   s.uniforms.uRig={value:new T.Vector4(k0,h0,e0,s0)};s.uniforms.uNeck={value:n0-.04};
   s.vertexShader=HEADER+s.vertexShader.replace('#include <begin_vertex>','vec3 transformed=posed(position,false);');
   if(MODEL&&!depth){
    s.vertexShader=s.vertexShader.replace('#include <beginnormal_vertex>','vec3 objectNormal=posed(normal,true);vTone=gone>.5?vec3(.9,.06,.05):vec3(1.35+.5*fract(look.w*7.7));');
    s.fragmentShader='varying vec3 vTone;\n'+s.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\n diffuseColor.rgb*=vTone;');
   }else if(!depth)s.vertexShader=s.vertexShader.replace('#include <beginnormal_vertex>','vec3 objectNormal=posed(normal,true);')
    .replace('#include <color_vertex>','#include <color_vertex>\n vColor.rgb*=mix(vec3(1.),look.rgb,limb.y);vColor.rgb=mix(vColor.rgb*(.8+.4*look.w),vec3(.62,.68,.76),smoothstep(.55,1.,normalize(normal).y)*.42*limb.y);');
  };
  m.customProgramCacheKey=()=>'swarm-'+depth;
  return m;
 }
 function crowd(fine,cap,who=0){
  const m=new T.InstancedMesh(MODEL?Zombie.crowd(who,fine?1:2):figure(fine),dress(new T.MeshLambertMaterial(MODEL?{map:Zombie.texture(who,fine?1:2)}:{vertexColors:true}),false,who),cap);
  for(const n of ['pose','look'])m.geometry.setAttribute(n,new T.InstancedBufferAttribute(new Float32Array(cap*4),4).setUsage(T.DynamicDrawUsage));
  m.instanceMatrix.setUsage(T.DynamicDrawUsage);m.customDepthMaterial=dress(new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking}),true,who);
  m.castShadow=m.receiveShadow=true;m.frustumCulled=false;m.count=0;v.scene.add(m);
  // The far crowd throws shadows in the sun only, not in every lamp's own map.
  if(!fine){let n=0;m.onBeforeShadow=(r,o,c,lamp)=>{n=m.count;if(lamp.isPerspectiveCamera)m.count=0;};m.onAfterShadow=()=>{m.count=n;};}
  return m;
 }
 // One mesh per model and level of detail; near[w] and far[w] by body number.
 const CREW=MODEL?Zombie.crew:[0],role=i=>(i*7+(i>>4)*5)%CREW.length; // evenly mixed
 function recruit(){
  const kinds=[...new Set(CREW)],set=(fine,room)=>{
   const by=new Map(kinds.map(k=>{const share=CREW.filter(c=>c===k).length/CREW.length;return [k,crowd(fine,Math.ceil(room*share)+CREW.length,k)];}));
   all.push(...by.values());return CREW.map(c=>by.get(c));
  };
  near=set(true,MODEL?400:320);far=set(false,MAX);
 }
 function put(m,i,k){
  const n=m.count++,o=n*16,M=m.instanceMatrix.array,s=size[i],a=yaw[i],b=pitch[i],r=state[i]===DEAD?0:(seed[i]-.5)*(state[i]===PILE?.7:.14);
  const x=mix(ox[i],px[i],k),y=mix(oy[i],py[i],k),z=mix(oz[i],pz[i],k);
  const ca=cos(a),sa=sin(a),cb=cos(b),sb=sin(b),cr=cos(r),sr=sin(r);
  // Ry(a) Rx(b) Rz(r)
  M[o]=(ca*cr+sa*sb*sr)*s;M[o+1]=cb*sr*s;M[o+2]=(-sa*cr+ca*sb*sr)*s;M[o+3]=0;
  M[o+4]=(-ca*sr+sa*sb*cr)*s;M[o+5]=cb*cr*s;M[o+6]=(sa*sr+ca*sb*cr)*s;M[o+7]=0;
  M[o+8]=sa*cb*s;M[o+9]=-sb*s;M[o+10]=ca*cb*s;M[o+11]=0;
  M[o+12]=x;M[o+13]=y+(state[i]===DEAD?.13*min(1,timer[i]*4):0);M[o+14]=z;M[o+15]=1;
  const q=n*4,p=m.geometry.attributes.pose.array,l=m.geometry.attributes.look.array,c=COATS[coat[i]];
  // Use the original two vec4 attributes. The textured model has two spare
  // colour channels, so the common stride pair is evaluated once per body.
  const wave=mix(prevPhase[i],phase[i],k);
  p[q]=wave;p[q+1]=runs(i)?-walkA[i]:walkA[i];p[q+2]=reach[i];p[q+3]=state[i]===DEAD?1:mix(prevPose[i],actionPose[i],k);
  l[q]=MODEL?torn[i]+32*Math.round(31*mix(prevAir[i],air[i],k)):c.r;l[q+3]=seed[i];
  if(MODEL){
   const L=seed[i]*5.3%1,lame=runs(i)?0:L<.24?1:L>.76?-1:0;
   const ph=lame?wave+.47*lame*sin(wave):wave;
   l[q+1]=sin(ph);l[q+2]=cos(ph);
  }else{l[q+1]=c.g;l[q+2]=c.b;}
 }
 // Behind the shut door of the tunnel nobody is drawn any more.
 let dark=false;S.veil=on=>{dark=on;};
 function draw(dt){
  if(!S.on||!near)return;
  if(dark){for(const m of all)m.count=0,m.visible=false;S.blips.length=0;return;}
  const k=clamp(acc/HZ),p=focus(),{h,w}=viewFrame(),e=v.camera.matrixWorldInverse.elements,room=MODEL?220:320;let close=0;
  for(const m of all)m.count=0;S.blips.length=0;
  for(let i=0;i<N;i++){
   if(state[i]===GONE)continue;
   const x=px[i],y=py[i]+.9,z=pz[i];
   if(state[i]<DEAD&&i%9===0)S.blips.push({x,z,hp:1,alert:true});
   if(abs(e[0]*x+e[4]*y+e[8]*z+e[12])>w+3||abs(e[1]*x+e[5]*y+e[9]*z+e[13])>h+4)continue;
   const c=role(i),n=near[c];
   
   if(close<room&&n.count<n.instanceMatrix.count&&abs(x-p.x)+abs(z-p.z)<17){close++;put(n,i,k);}else put(far[c],i,k);
  }
  // Only the used part of each buffer goes to the graphics card.
  for(const m of all){
   m.visible=m.count>0;if(!m.count)continue;
   for(const a of [m.instanceMatrix,m.geometry.attributes.pose,m.geometry.attributes.look]){a.clearUpdateRanges();a.addUpdateRange(0,m.count*a.itemSize);a.needsUpdate=true;}
  }
  // Too much for this machine: fewer bodies rather than a slide show.
  if(S.adapt&&mode==='play'&&dt>0){
   slow=clamp(slow+(dt>1/27?dt*(dt>.08?4:1):-dt*1.5),0,4);
   if(slow>=3.5&&N>400){resize(max(400,Math.round(N*.8/50)*50));slow=0;if(!lane)say('Menge an den Rechner angepasst: '+N,3);}
  }
 }
 function resize(n){
  n=min(MAX,n);
  for(let i=n;i<N;i++)if(state[i]===PILE)unstack(i);
  for(let i=N;i<n;i++)spawn(i,true);
  N=n;
 }
 // ── Mode ──
 function step(dt){
  if(player.tower)return;
  acc=min(acc+dt,HZ*3);
  while(acc>=HZ){acc-=HZ;simulate(HZ);}
 }
 function start(n=1500){
  S.on=true;S.wanted=n;
  lane=null;if(!S.arena){S.arena=true;S.kegs=county.arena(AT.x,AT.z);}
  S.barrels=S.kegs;if(surveyed!=='arena'){grid(Math.round(2*HALF/CELL),Math.round(2*HALF/CELL),AT.x-HALF,AT.z-HALF);survey();surveyed='arena';}
  if(!built){built=true;recruit();}
  reset();
 }
 // The tunnel of the story: a corridor from x0 to x1, the crowd from `front`
 // (metres of x) to the east, the last few ahead of the player.
 function corridor({x0,x1,z0,z1,count,front}){
  S.on=true;S.wanted=count;S.barrels=[];lane={front,deep:min(80,x1-front-4),z0:z0+6.6,z1:z1-1.4,goal:null,strays:9};
  if(surveyed!=='tunnel'){grid(Math.round((x1-x0)/CELL),Math.round((z1-z0)/CELL),x0,z0);survey();surveyed='tunnel';}
  if(!built){built=true;recruit();}
  stack.fill(0);top.fill(-1);base.set(fixed);shut.set(wallAt);N=0;acc=slow=time=0;busy=false;pause=0;dist.fill(FAR);
  epoch={x:player.x,z:player.z,y:county.standY(player.x,player.z)};
  resize(count);
  for(let i=N-lane.strays,k=0;i<N;i++,k++)for(let q=0;q<60;q++){
   const x=player.x-34-k*24-random()*12,z=mix(lane.z0,lane.z1,random());if(x<Tube.X(Tube.EXIT-14)||!county.valid(x,z,.4)||inSight(x,z,2))continue;
   px[i]=ox[i]=x;pz[i]=oz[i]=z;py[i]=oy[i]=county.walkY(x,z);speed[i]=range(1,1.7);hp[i]=1;break;
  }
  search();while(busy)dig(1e6);
 }
 function off(){if(!lane&&!S.on)return;S.on=false;lane=null;N=0;S.blips.length=0;for(const m of all){m.count=0;m.visible=false;}}
 // The door falls shut: nobody inside, nobody in the frame, all want to it.
 function seal(o){
  if(!lane)return;const c0=o.cell;
  for(let i=0;i<N;i++){if(state[i]>=DEAD)continue;
   if(abs(px[i]-c0.x)<c0.hw&&abs(pz[i]-c0.z)<c0.hd||abs(px[i]-o.x)<o.hw&&abs(pz[i]-o.z)<o.hd){kill(i,range(-1,1),1,3);Gore.splat?.(px[i],pz[i],0,1,.8);}}
  for(let c=0;c<W*ROWS;c++)if(abs(cx(c)-o.x)<o.hw+.3&&abs(cz(c)-o.z)<o.hd)wallAt[c]=1;
  surveyed=null;lane.goal=o.goal;pause=0;busy=false;
 }
 // Metres from the player to the foremost of the crowd (0.95 quantile left out).
 const lead=()=>{let m=99;if(!lane)return m;for(let i=0;i<N-lane.strays;i++)if(state[i]<DEAD){const d=px[i]-player.x;if(d<m&&d>-6)m=d;}return max(0,m);};
 // Called at the end of reset(): everybody and everything back to its place.
 function place(){
  const r=county.arenaRoof;
  for(const e of enemies){v.scene.remove(e.m);Materials.release?.(e.m);}
  enemies=[];Climb.off();driving=false;if(county.perch)county.perch.top.visible=true;county.perch=null;target=null;
  Object.assign(player,{x:r.x+1,z:r.z+2,yaw:.8,heading:.8,tower:false,hp:100,inv:2,gifts:county.gifts.map(g=>g.id),kills:0,frag:6,molotov:6});
  topUp();county.up=Climb.surface(player.x,player.z);county.upRoom=null;
  const plow=fleet.find(s=>s.kind==='plow'),pick=fleet[0];
  Object.assign(pick,{x:AT.x+15,z:AT.z+6,yaw:2.6,snow:0,placed:false});
  if(plow)Object.assign(plow,{x:AT.x-16,z:AT.z-13,yaw:.5,placed:false});
  Daycycle.set(15);Daycycle.days=0;
  for(const b of S.barrels){b.live=true;b.mesh.visible=true;}
  stack.fill(0);top.fill(-1);base.set(fixed);N=0;acc=0;slow=0;time=0;busy=false;pause=0;
  epoch={x:player.x,z:player.z,y:county.up};
  county.reveal(player.x,player.z,false);
  resize(S.wanted);search();while(busy)dig(1e6);
  v.zoom=1.75;v.yaw=Math.PI/4;changeDash();redraw(.01,true);
  say('Halte das Dach · Rote Fässer explodieren',5);
 }
 const banner=()=>'HORDE '+alive.toLocaleString('de-DE');
 // Tallest heap, for tests and curiosity.
 const tallest=()=>stack.reduce((a,b)=>max(a,b),0);
 Object.assign(S,{corridor,off,seal,lead,start,scorch,survey,step,draw,shot,scatter,chop,around,pickNear,sight,blast,place,banner,tallest,AT,kill,resize,shove});
 return Object.defineProperties(S,Object.getOwnPropertyDescriptors({
  get tris(){return [near,far].map(m=>m?.[0].geometry.index.count/3);},get count(){return N;},get alive(){return alive;},get flying(){let n=0;for(let i=0;i<N;i++)if(state[i]===WALK&&air[i]>.5)n++;return n;},get piled(){let n=0;for(let i=0;i<N;i++)if(state[i]===PILE)n++;return n;},
  near(x,z,r){let n=0;for(let i=0;i<N;i++)if(state[i]===PILE&&hypot(px[i]-x,pz[i]-z)<r)n++;return n;},
  each(fn){for(let i=0;i<N;i++)fn(px[i],py[i],pz[i],state[i],i);}}));
})();
