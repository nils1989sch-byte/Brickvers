'use strict';
// Story mode: long narrow stretches of the world, told in chapters.
// A chapter is a list of path points with a half width (route), built once per
// page: fences and barriers close its sides, camps and finds are placed along
// it, small groups of infected wait until the player gets near. All distances
// (`d`, metres) count from the place of the accident along the route.
// The free game is never touched: own save (KEY), own start in reset().
// Story.start(cp)   from the menu; cp: checkpoint, default the saved one
// Story.place()     end of reset(): put everything where the checkpoint says
// Story.step(dt)    before driving and walking in tick(); true: scripted
// Story.frame(dt)   once per picture: black, bars, subtitles, zoom
// Story.here()      a note within reach   Story.enter() E   Story.key(e)  Story.poll()
// Story.cut         'drive' | 'swerve' | 'roll' | 'out' | 'end' | null
const Story=(()=>{
 const KEY='frostwache.story.1',CAR='tale:wagon';
 const NOTES=[
  {id:'n1',d:163,date:'3. Januar',text:['Der Wagen springt nicht mehr an. Ben hat geweint, weil der Schlitten hierbleiben muss. Lucy nicht. Lucy weint nicht mehr, seit wir aus Bangor weg sind.',
   'Im Radio sagen sie, der Tunnel ist noch offen. Wir gehen los, sobald es dunkel wird. Sie sehen schlecht im Dunkeln. Hoffe ich.'],sign:'Claire'},
  {id:'n2',d:738,date:'4. Januar',text:['Die Soldaten sind weg. Der Kaffee auf dem Kocher war noch warm. Auf dem Schild steht geschlossen, aber das Tor steht offen. Ich verstehe nicht, warum sie alle in den Tunnel gelaufen sind und nicht davon weg.',
   'Ben fragt, ob Papa uns findet. Ich habe ihm gelbe Kreide gegeben. Er malt jetzt Pfeile an die Wand, ganz unten, wo nur er hinkommt.'],sign:'Claire'}];
 // Never more than four together, and room to breathe between them.
 const GROUPS=[[58,['shambler']],[106,['shambler','shambler']],[208,['shambler','shambler']],[284,['shambler','shambler','shambler']],[348,['runner']],
  [414,['shambler','shambler','shambler','shambler']],[476,['runner','shambler']],[540,['brute']],[606,['shambler','shambler','runner','shambler']],[690,['shambler','brute','shambler']]];
 const STOPS=[-1,0,152,330,505,672]; // checkpoints: the opening, then distances
 // Seconds into the radio message (radio.mp3).
 const RADIO=[[1.3,4.9,'An alle, die das hier noch hören. Hier spricht Relais Moose Ridge.'],[5.3,9.4,'Maine ist verloren. Ich wiederhole: Maine ist verloren.'],
  [10.2,12.7,'Aber der Westen … der Westen hält noch.'],[12.9,17.9,'Nehmt den Tunnel bei Moose Ridge. Es ist der letzte, der noch offen ist. Haltet nicht an.'],
  [18.2,20.4,'Und ganz egal, was ihr auf der Straße seht …'],[20.7,22.4,'… bremst nicht.']];
 const S={on:false,cut:null,cp:0,notes:[],route:[],KEY,NOTES,GROUPS,STOPS,start,place,step,frame,here,enter,key:press,poll,saved,save,rewind,read,close,carry,along,allowed,texts,build,done:false,skip};
 let groups=[],t=0,said=-1,src=null,wreck=null,staged=null,black=1,goal=0,card=0,far=0,built=null,open=null,from=null,fire=null,road=0,walkers=0;
 const drums=S.drums=[]; // burning oil drums: marks on the way
 const el=id=>typeof document!=='undefined'&&document.getElementById?.(id)||null;
 const text=(id,s)=>{const e=el(id);if(e&&e.textContent!==s)e.textContent=s;};
 const show=(id,on)=>el(id)?.classList?.toggle('on',!!on);

 // ---------- The way ----------
 function build(){
  if(built===county)return S.route;
  built=county;const P=S.route=[],ms=Roads.byName('Main Street'),I=Roads.byName('Interstate 95'),ramp=Roads.list.find(r=>r.name==='Main Street Ramp B');
  const add=(r,a,b,w)=>{const n=Math.round(abs(b-a)/2);for(let i=0;i<=n;i++){const p=Roads.pointAt(r,mix(a,b,i/n));P.push({x:p.x,z:p.z,yaw:b<a?p.yaw+Math.PI:p.yaw,w,road:r,t:mix(a,b,i/n)});}};
  add(ms,640,ms.len-1,9);const crossing=P.length;
  add(ramp,0,ramp.len,7.4);const join=P[P.length-1];
  let best=0,gap=1e9;Roads.walk(I,2,(x,z,yaw,q)=>{const d=hypot(x-join.x,z-join.z);if(d<gap){gap=d;best=q;}});
  add(I,best+8,63,14.7);
  let s=0;P.forEach((p,i)=>{if(i)s+=hypot(p.x-P[i-1].x,p.z-P[i-1].z);p.s=s;});
  const c=P.reduce((a,p)=>p.road===ms&&abs(p.x+812)<abs(a.x+812)?p:a,P[0]);for(const p of P)p.d=p.s-c.s;
  S.length=P[P.length-1].d;S.crossing=P[crossing].d;
  scenery();return P;
 }
 const at=d=>{const P=S.route;let i=P.findIndex(p=>p.d>=d);if(i<0)i=P.length-1;return P[i];};
 const spot=(d,off)=>{const p=at(d);return {x:p.x+cos(p.yaw)*off,z:p.z-sin(p.yaw)*off,yaw:p.yaw,p};};
 // The nearest point of the route; `near` narrows the search to around it.
 function along(x,z){let b=S.route[0],g=1e9;for(const p of S.route){const d=(p.x-x)**2+(p.z-z)**2;if(d<g){g=d;b=p;}}return b;}
 function allowed(x,z,more=0){for(const p of S.route){const w=p.w+more;if(abs(p.x-x)<w&&abs(p.z-z)<w&&(p.x-x)**2+(p.z-z)**2<w*w)return true;}return false;}

 // Snow fences along the road, concrete where a street would lead out, and the
 // guard rails of the interstate, which nobody climbs in this mode.
 function scenery(){
  const kit=county.kit;if(!kit||typeof Props==='undefined')return;
  const yard=new Props.Yard(36),on=(x,z,yaw=0,dy=0)=>yard.at(x,ground(x,z)+dy,z,yaw),wood=0x7a5a44,far=.4;
  let k=0;
  const close=(x,z,yaw)=>{
   if(!land(x,z)||allowed(x,z,-far))return;
   if(roadDist(x,z)<4.4){kit.barrier(on(x,z,yaw),3.1);for(const o of kit.block(county,x,z,yaw,3.1,.34))delete o.low;return;}
   const y=on(x,z,yaw);k++;
   for(const e of [-1.5,0])y.box(0,.62,e,.08,1.5,.08,0x5b4a3c,{roll:(k%5-2)*.03});
   for(let i=0;i<9;i++)y.box(.05,.68+(i*k%4)*.02,-1.36+i*.34,.02,1.05,.055,wood,{shade:.75+(i*7+k)%5*.09,pitch:((i+k)%7-3)*.012});
   for(const h of [.36,.98])y.box(.03,h,0,.015,.015,3.05,0x8d9499);
   y.lump(.1,-.05,0,.55,.3+(k%3)*.07,1.7,k);
   for(const o of kit.block(county,x,z,yaw,3.05,.2))o.fence=true;
  };
  for(const sd of [-1,1]){
   let last=null;
   for(let i=1;i<S.route.length;i++)for(let j=0;j<8;j++){ // every 25 cm, a piece each 2.9 m
    const o=S.route[i-1],p=S.route[i],u=j/8,yaw=o.yaw+wrap(p.yaw-o.yaw)*u,w=mix(o.w,p.w,u),px=mix(o.x,p.x,u),pz=mix(o.z,p.z,u);
    const x=px+cos(yaw)*sd*(w+far),z=pz-sin(yaw)*sd*(w+far);
    if(last&&hypot(x-last[0],z-last[1])<2.9)continue;
    const lay=last?Math.atan2(x-last[0],z-last[1]):yaw,mx=last?(x+last[0])/2:x,mz=last?(z+last[1])/2:z;last=[x,z];
    if(p.w>14&&o.w>14){ // the rail stands already: no hopping over it
     const a=px+cos(yaw)*sd*15.4,b=pz-sin(yaw)*sd*15.4;
     const rail=(county.bucket(a,b,false)?.solid||[]).filter(q=>q.gap&&abs(q.x-a)<2.6&&abs(q.z-b)<2.6);
     if(rail.length){for(const q of rail){delete q.low;delete q.gap;}continue;}
    }
    close(mx,mz,lay);
   }
  }
  // Corners and joins: ploughed snow wherever somebody could still slip through.
  S.heaps=0;
  for(const p of S.route)for(let i=0;i<56;i++){
   const a=i/56*TAU,x=p.x+sin(a)*(p.w+.42),z=p.z+cos(a)*(p.w+.42);
   if(!land(x,z)||allowed(x,z,.36)||!county.valid(x,z,.33))continue;
   const y=on(x,z,a);y.lump(0,-.1,0,1.05,.95,.95,i);y.lump(.5,-.1,.3,.7,.6,.7,i+3);S.heaps++;
   county.solid(x,z,.62,.62);
  }
  // Behind the ramp the lanes the other way are shut by the army.
  {const p=S.route.find(q=>q.w>14),b=p.yaw+Math.PI;for(let i=-7;i<=7;i++){const x=p.x+sin(b)*13+cos(b)*i*2.05,z=p.z+cos(b)*13-sin(b)*i*2.05;if(!county.valid(x,z,.3)||allowed(x,z,-9))continue;kit.barrier(on(x,z,b+Math.PI/2),2);county.solid(x,z,.75,.75);}}
  // The family's car on the ramp: tailgate things in the snow, a sledge, a lantern.
  {
   let place=null;for(const off of [4.9,-4.9,5.4,-5.4,4.3,-4.3])for(let d=NOTES[0].d-6;d<NOTES[0].d+16&&!place;d+=1){const q=spot(d,off);if([-2.6,-1.3,0,1.3,2.6].every(e=>county.valid(q.x+sin(q.yaw)*e,q.z+cos(q.yaw)*e,1.05)))place={...q,off,d};}
   place??={...spot(NOTES[0].d,-5),off:-5,d:NOTES[0].d};wreck=place;
   if(typeof Actors!=='undefined'&&v?.settle){const m=Actors.vehicle('wagon',2);county.scene.add(m);v.settle(m,place.x,place.z,place.yaw+.12,true);m.userData.power?.(false);S.wagon=m;}
   kit.block(county,place.x,place.z,place.yaw+.12,4.6,.95);
   const u=sin(place.yaw),w=cos(place.yaw),sd=-Math.sign(place.off),bx=place.x-u*3.5+w*sd*.7,bz=place.z-w*3.5-u*sd*.7;
   let y=on(bx,bz,place.yaw+.7);y.box(0,.24,0,.78,.48,.36,0x7a3b32);y.box(0,.5,0,.2,.05,.07,0x2a2422);y.box(-.24,.24,.185,.05,.44,.02,0x3a2a22);y.box(.24,.24,.185,.05,.44,.02,0x3a2a22);
   lantern(on,bx+.75*u,bz+.75*w);NOTES[0].x=bx;NOTES[0].z=bz;NOTES[0].y=.51;
   const lx=place.x-u*4.6-w*sd*.5,lz=place.z-w*4.6+u*sd*.5;y=on(lx,lz,place.yaw-.5,.04);
   for(const e of [-.2,.2]){y.box(e,.08,0,.035,.05,1.15,0xb03a2c);y.tube([e,.08,.57],[e,.3,.72],.02,.02,0xb03a2c,5);for(const q of [-.35,.3])y.box(e,.15,q,.03,.14,.03,0x9a7a4c);}
   for(const e of [-.17,-.06,.06,.17])y.box(e,.24,-.02,.09,.025,1.02,0xc79a5c,{shade:.8+abs(e)});
   county.solid(bx,bz,.36,.3);
  }
  // The last post of the army before the tunnel.
  {
   const n=NOTES[1],c=(d,off)=>{for(let k=0;k<40;k++){const q=spot(d-floor(k/8)*2,off+((k%8)-3.5)*.9);if(county.valid(q.x,q.z,.9))return q;}return spot(d,off);};
   const a=c(n.d-1,10.6),y=on(a.x,a.z,a.yaw);
   y.box(0,.74,0,.75,.05,1.7,0x5d6650);for(const i of [-1,1])for(const j of [-1,1])y.box(i*.31,.37,j*.76,.04,.74,.04,0x3c4238);
   y.box(-.05,.86,.45,.3,.18,.3,0x31363a);y.cyl(-.05,.95,.45,.1,.11,.2,0x8d9499,9);y.cyl(.2,.765,.12,.04,.045,.1,0xd8dcde,8);y.cyl(.24,.765,-.62,.04,.045,.1,0x3d5d46,8);
   y.box(-.2,.9,-.55,.24,.27,.36,0x3a4238);y.tube([-.2,1.03,-.68],[-.3,1.75,-.75],.008,.004,0x22262a,4);
   county.solid(a.x,a.z,.5,.86);n.x=a.x;n.z=a.z;n.y=.77;lantern(on,a.x+sin(a.yaw)*1.25,a.z+cos(a.yaw)*1.25);
   const b=c(n.d-14,-10.4);kit.tent(on(b.x,b.z,b.yaw));county.solid(b.x,b.z,2.7,2.7);
   for(const [d,off] of [[n.d-8,11.6],[n.d-19,-11.8],[n.d-6,-11.4]]){const q=c(d,off),y=on(q.x,q.z,q.yaw+off);y.box(0,.3,0,.9,.6,.6,0x4a5140);y.box(0,.62,0,.92,.05,.62,0x3a4032);y.box(.1,.9,0,.6,.5,.5,0x565d49);y.lump(.1,1.14,0,.34,.08,.3,1);county.solid(q.x,q.z,.5,.45);}
   // A work light still runs on its battery.
   const l=c(n.d-3,-8.8),m=on(l.x,l.z,l.yaw+1.9);for(const q of [0,2.1,4.2])m.tube([0,1.5,0],[sin(q)*.6,.02,cos(q)*.6],.025,.025,0xd6a02a,5);m.cyl(0,1.4,0,.03,.03,.9,0x8d9499,6);m.box(0,2.35,.06,.62,.38,.12,0x2a2e31);m.box(0,2.35,.135,.54,.3,.02,0xffe2b0,{lit:true,shade:1.9});
   county.solid(l.x,l.z,.3,.3);county.lamps.push(new T.Vector3(l.x+sin(l.yaw+1.9)*1.6,.66,l.z+cos(l.yaw+1.9)*1.6));
   // Ben's first arrow, at the height of a child, into the right-hand tube.
   const chalk=(x,z,y0)=>{const y=on(x,z,Math.PI/2);for(const [u,h,r,q] of [[0,0,0,.62],[.2,.09,-.62,.3],[.2,-.09,.62,.3]])y.box(u,y0+h,0,q,.045,.012,0xf2c22e,{roll:r,lit:true,shade:.62});};
   chalk(-1364.3,420.9,.82);
  }
  for(const [d,off] of [[112,5.6],[238,-9],[322,8],[402,-7],[486,9],[570,-8],[652,7]]){
   let q=null;for(let k=0;k<900&&!q;k++){const c=spot(d+(k%31-15)*.9,off*(1-floor(k/31)*.07));if([0,1.05,2.1,3.15,4.2,5.25].every(a=>county.valid(c.x+sin(a)*.95,c.z+cos(a)*.95,.33))&&allowed(c.x,c.z,-1))q=c;}
   if(!q)continue;
   const y=on(q.x,q.z,d);y.cyl(0,0,0,.3,.3,.86,0x4a2f25,12);for(const h of [.02,.29,.57,.83])y.cyl(0,h,0,.32,.32,.03,0x33231d,12);y.cyl(0,.84,0,.25,.25,.03,0xff7a2a,10,{lit:true,shade:1.7});
   for(const [a,h] of [[.4,.12],[2.2,.4],[4,.16],[5.3,.42]])y.box(sin(a)*.296,h,cos(a)*.296,.05,.05,.05,0xff8a35,{lit:true,shade:1.5});
   for(const a of [1,3.4])y.tube([sin(a)*.62,.06,cos(a)*.62],[sin(a+1)*.95,.06,cos(a+1)*.95],.05,.05,0x4c3a2b,6);
   county.solid(q.x,q.z,.32,.32);county.lamps.push(new T.Vector3(q.x,.66,q.z));drums.push({x:q.x,z:q.z,y:ground(q.x,q.z)});
  }
  for(const m of yard.meshes()){m.visible=false;county.scene.add(m);county.meshes.push(m);}
  S.tris=yard.tris;
  if(county.last)county.last.x=1e9; // show them with the next picture
 }
 function lantern(on,x,z){
  const y=on(x,z,.4);y.cyl(0,0,0,.1,.11,.05,0x2c3134,9);y.cyl(0,.05,0,.075,.075,.17,0xffb35a,9,{lit:true,shade:1.8});y.cyl(0,.22,0,.1,.03,.07,0x2c3134,9);
  for(const q of [0,1.57,3.14,4.71])y.box(sin(q)*.085,.13,cos(q)*.085,.012,.2,.012,0x2c3134);
  y.tube([-.09,.25,0],[0,.38,0],.006,.006,0x2c3134,4);y.tube([.09,.25,0],[0,.38,0],.006,.006,0x2c3134,4);
  county.lamps.push(new T.Vector3(x,.66,z));
 }
 // Sheets of paper lying where they were left.
 function sheets(){
  if(S.papers||typeof document==='undefined'||!county.scene?.isScene)return;
  const c=document.createElement('canvas'),g=c.getContext?.('2d');if(!g?.fillRect||!c.width&&c.width!==0)return;
  c.width=96;c.height=128;g.fillStyle='#efe7d2';g.fillRect(0,0,96,128);g.strokeStyle='#39465c';g.lineWidth=1.6;
  for(let i=0;i<11;i++){g.beginPath();for(let x=10;x<(i%4===3?52:86);x+=3)g.lineTo(x,16+i*10+Math.sin(x*1.9+i*3)*1.8);g.stroke();}
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  S.papers=NOTES.map((n,i)=>{const m=new T.Mesh(new T.PlaneGeometry(.27,.36),new T.MeshStandardMaterial({map,roughness:.9,emissive:0xffffff,emissiveMap:map,emissiveIntensity:.16,side:T.DoubleSide}));
   m.rotation.set(-Math.PI/2,0,.5+i*2);m.position.set(n.x,ground(n.x,n.z)+n.y+.012,n.z);m.receiveShadow=true;county.scene.add(m);return m;});
 }

 // ---------- Saving ----------
 const FIELDS=['hp','kills','weapon','mag','spare','frag','molotov','rows','mats','made','pack','looted','left','light'];
 function saved(){
  try{const d=JSON.parse(localStorage.getItem(KEY));
   return d&&Number.isInteger(d.cp)&&d.cp>=0&&d.cp<STOPS.length?{cp:d.cp,done:!!d.done,notes:Array.isArray(d.notes)?d.notes.filter(n=>NOTES.some(q=>q.id===n)):[],player:d.player&&typeof d.player==='object'?d.player:{}}:null;}catch{return null}
 }
 let bag={};
 function save(){
  if(!S.on||!player)return false;
  if(player.hp>0)for(const k of FIELDS)if(player[k]!==undefined)bag[k]=JSON.parse(JSON.stringify(player[k]));
  try{localStorage.setItem(KEY,JSON.stringify({version:1,chapter:1,cp:S.cp,done:S.done,notes:S.notes,player:bag}));return true}catch{return false}
 }
 // What he had at the last checkpoint: handed to the fresh player in reset().
 function carry(){return S.cp>1?JSON.parse(JSON.stringify(Object.assign({},bag,{hp:max(60,bag.hp||100)}))):{};}
 function rewind(){S.cp=0;S.notes=[];S.done=false;bag={};}

 // ---------- Start and checkpoints ----------
 function start(cp){
  const d=saved();S.on=true;
  if(cp==null&&d&&!d.done){S.cp=d.cp;S.notes=d.notes;bag=d.player;}else{rewind();S.cp=clamp(cp|0,0,STOPS.length-1);}
  document.body?.classList?.add('in-tale');
  build();reset();
 }
 function place(){
  build();sheets();stop();
  spawnTimer=1e9;Horde.state.timer=1e9;S.cut=null;staged=null;card=0;t=0;said=-1;far=0;walkers=0;close();if(el('taleEnd'))el('taleEnd').hidden=true;
  groups=GROUPS.map(([d,kinds])=>({d,kinds,list:null}));
  if(typeof Climate!=='undefined')Climate.force(S.cp?'leicht':'schnee',Daycycle.days*24+hour(),1e4);
  if(typeof Daycycle!=='undefined')Daycycle.set(hour());
  const jeep=fleet.find(s=>s.id==='jeep');mount(jeep);Object.assign(car,{flip:null,vx:0,vz:0,spin:0,speed:0,snow:0});
  // Nothing else that could be driven stands in the way.
  if(S.cp===0){
   const p=at(-190-DRIVE);from=p;Object.assign(car,{x:p.x,z:p.z,yaw:p.yaw});driving=true;S.cut='drive';black=goal=1;road=p.d;
   Object.assign(player,{x:p.x,z:p.z});title('Oak County, Maine','5. Januar, 21 Uhr');
  }else{
   wrecked();driving=false;const p=spot(S.cp===1?4:STOPS[S.cp],0);
   let q=p;for(let k=0;k<200;k++){const x=p.x+sin(k*2.4)*Math.sqrt(k)*.6,z=p.z+cos(k*2.4)*Math.sqrt(k)*.6;if(allowed(x,z,-1)&&county.valid(x,z,.4)&&!nearCar(x,z)){q={x,z,yaw:p.yaw};break;}}
   Object.assign(player,{x:q.x,z:q.z,yaw:p.yaw,heading:p.yaw,vx:0,vz:0,inv:2});far=STOPS[S.cp];black=1;goal=0;
   for(const g of groups)if(g.d<far+16)g.list=[];
   S.cut=null;target=goalPoint();
  }
  if(S.cp>1)say('Weiter vom letzten Speicherpunkt',2.4);
  mode='play';document.body?.classList?.toggle('in-cut',!!S.cut);
 }
 const DRIVE=296; // metres he is driven before the wheel is ours
 const goalPoint=()=>{const n=S.route[S.route.length-1];return {x:n.x,z:n.z};};
 // From nine in the evening to half past eleven, by the way walked, not by the clock.
 const hour=()=>21+2.5*clamp((far||0)/(S.length||800));
 // The jeep as it stays: on its side across the road, its engine alight.
 function wrecked(){
  const p=spot(12.5,1.6);Object.assign(car,{x:p.x,z:p.z,yaw:p.yaw-1.32});Flip.lay(car,1);flames();
 }
 function flames(){
  const u=sin(car.yaw),w=cos(car.yaw);fire={x:car.x+u*1.7,z:car.z+w*1.7,lamp:fire?.lamp};
  if(!fire.lamp){fire.lamp=new T.Vector3();county.lamps.push(fire.lamp);}
  fire.lamp.set(car.x+u*2.9,.66,car.z+w*2.9);
 }

 // ---------- Scripted moments ----------
 const speed=()=>hypot(car.vx,car.vz);
 function step(dt){
  if(!S.on)return false;
  t+=dt;spawnTimer=1e9;Horde.state.timer=1e9;
  if(typeof Daycycle!=='undefined'){const h=hour();if(abs(Daycycle.time-h)>.02)Daycycle.set(h);else Daycycle.time=h;}
  if(S.cut)player.inv=9;
  if(S.cut==='drive')return ride(dt);
  if(S.cut==='swerve')return swerve(dt);
  if(S.cut==='roll'){
   Flip.step(car,dt);
   if(car.flip?.rest){if(!staged.done){staged.done=t;flames();}if(t-staged.done>.9)goal=1;if(t-staged.done>3.4)climbOut();}
   return true;
  }
  if(S.cut==='end'){player.vx=player.vz=0;player.pace=0;player.run=0;if(t>2&&!staged){staged={done:1};title('Der Tunnel','Kapitel 2 folgt');el('taleEnd')&&(el('taleEnd').hidden=false,el('taleEnd').querySelector?.('button')?.focus?.());}return true;}
  if(typeof Fx!=='undefined'){const f=focus();if(fire&&dist(f,fire)<45)Fx.fire?.(fire.x,ground(fire.x,fire.z)+.55,fire.z,dt,.75);
   for(const b of drums)if(dist(f,b)<40)Fx.fire?.(b.x,b.y+.86,b.z,dt,.5,.7);}
  if(driving)return watchRoad();
  const p=along(player.x,player.z);road=p.d;
  if(road>far){far=road;const k=STOPS.findLastIndex(d=>far>=d);if(k>S.cp){S.cp=k;save();say('Gespeichert',1.3);}}
  encounters();trail();
  if(road>S.length-6)finish();
  return false;
 }
 // The message on the radio while the jeep drives by itself.
 function ride(dt){
  if(!src&&said<0&&(sound.records?.get('radio')||t>4)){said=t;src=sound.voice?.('radio',{volume:1.15,bright:9000,close:true})||{};sound.held=src.playbackRate?src:null;}
  if(said>=0&&t-said>1.2)goal=0;
  const v0=13.2*smooth(-1,2.5,t);road+=v0*dt;
  const p=at(road),q=S.route[S.route.indexOf(p)-1]||p,k=p.d>q.d?clamp((road-q.d)/(p.d-q.d)):0,lane=-1.9;
  const yaw=q.yaw+wrap(p.yaw-q.yaw)*k,x=mix(q.x,p.x,k)+cos(yaw)*lane,z=mix(q.z,p.z,k)-sin(yaw)*lane;
  car.spin=clamp(wrap(yaw-car.yaw)/max(dt,.001),-1,1);car.vx=(x-car.x)/max(dt,.001);car.vz=(z-car.z)/max(dt,.001);car.speed=v0;
  car.turn=mix(car.turn,clamp(car.spin*2,-.4,.4),.04);travel(x,z,yaw,dt);
  if(said>=0&&t-said>22.6)handOver();
  return true;
 }
 function handOver(){
  car.vx=sin(car.yaw)*car.speed;car.vz=cos(car.yaw)*car.speed;car.spin=0;S.cut=null;goal=0;target=goalPoint();clear();
  document.body?.classList?.remove('in-cut');changeDash();say('Folge der Straße nach Westen',3.4);
 }
 function watchRoad(){
  const p=along(car.x,car.z);road=p.d;
  if(car.flip)return false;
  // Off the road the fences hold him; this is only for the odd gap.
  if(!allowed(car.x,car.z,1.4)&&S.last){Object.assign(car,{x:S.last.x,z:S.last.z,vx:car.vx*-.3,vz:car.vz*-.3});}else S.last={x:car.x,z:car.z};
  const v0=max(11,speed());
  if(road>-62&&!staged){const q=spot(0,0),man=spawn(q.x,q.z,'shambler');if(man){staged={man};staged.man.yaw=q.yaw+Math.PI;staged.man.tale=true;}}
  if(staged?.man)staged.man.stagger=9; // he only stands there
  if(road>-(v0*1.05+3.5))begin2();
  return false;
 }
 // He tears the wheel around, the jeep breaks away and goes over.
 function begin2(){
  const p=along(car.x,car.z),off=(car.x-p.x)*cos(p.yaw)-(car.z-p.z)*sin(p.yaw),sd=off>=0?1:-1;
  staged={...staged,v:clamp(speed(),12,21),off,sd,d:p.d,t:0,yaw:car.yaw,x:car.x,z:car.z};
  S.cut='swerve';clear();document.body?.classList?.add('in-cut');sound.play('hush',0,.9);slowmo=.75;v.shake?.(.15);car.braking=true;
 }
 function swerve(dt){
  const q=staged;q.t+=dt;const T0=1.02,k=clamp(q.t/T0),d=q.d+q.v*q.t*(1-.12*k),e=smooth(0,.8,k);
  const p=at(d),b=S.route[S.route.indexOf(p)-1]||p,j=p.d>b.d?clamp((d-b.d)/(p.d-b.d)):0,yaw=b.yaw+wrap(p.yaw-b.yaw)*j,off=mix(q.off,q.sd*3.7,e);
  const x=mix(b.x,p.x,j)+cos(yaw)*off,z=mix(b.z,p.z,j)-sin(yaw)*off;
  const turn=q.sd*.42*smooth(0,.3,k)*(1-smooth(.35,.6,k))-q.sd*1.32*smooth(.42,1,k);
  car.vx=sin(yaw)*q.v;car.vz=cos(yaw)*q.v;car.speed=q.v;car.slip=.5*k;car.roll=q.sd*.16*smooth(.4,1,k);car.turn=q.sd*(k<.35?1:-1);
  const goYaw=mix(q.yaw+wrap(yaw-q.yaw)*smooth(0,.4,k),yaw,e)+turn;travel(x,z,goYaw,dt);
  if(k>=1){S.cut='roll';Flip.tumble(car,{x:sin(yaw)*.99,z:cos(yaw)*.99,dist:q.v*.72,T:2.5,turns:1});t=0;}
  return true;
 }
 function climbOut(){
  S.cut=null;S.cp=1;S.stay={x:car.x,z:car.z,yaw:car.yaw};driving=false;
  Object.assign(car,{vx:0,vz:0,speed:0,braking:false,slip:0});
  const p=along(car.x,car.z);let q=null;
  for(let k=0;k<160&&!q;k++){const a=p.yaw+Math.PI*.5+k*.7,r=2.5+k*.03,x=car.x+sin(a)*r,z=car.z+cos(a)*r;if(allowed(x,z,-1)&&county.valid(x,z,.36)&&!nearCar(x,z,null,.1))q={x,z};}
  q??={x:p.x,z:p.z};far=max(0,road);
  Object.assign(player,q,{yaw:p.yaw+Math.PI,heading:p.yaw+Math.PI,hp:58,calm:-4,inv:2.5,crouch:true,low:1,vx:0,vz:0,run:0,pace:0});
  // The one from the road has seen where the jeep went.
  const m=staged?.man;if(m&&m.hp>0){const b=spot(max(-14,along(car.x,car.z).d-19),.6);Object.assign(m,{x:b.x,z:b.z,stagger:2.2,alert:true});m.yaw=Math.atan2(q.x-b.x,q.z-b.z);}
  staged=null;goal=0;target=goalPoint();clear();document.body?.classList?.remove('in-cut');
  if(typeof Climate!=='undefined')Climate.force('leicht',Daycycle.days*24+hour(),1e4);
  county.reveal(player.x,player.z,false);changeDash();v.zoom=1.17;title('Die Autobahn','Kapitel 1');say('Schlag dich zum Tunnel durch',4.5);save();
 }
 function finish(){
  S.cut='end';t=0;staged=null;goal=1;S.done=true;clear();document.body?.classList?.add('in-cut');save();
 }

 // ---------- The infected on the way ----------
 function encounters(){
  for(const g of groups){
   if(g.list&&g.list.length>=(g.list.want||0)){
    // Left behind and recycled: they are back when he returns.
    if(!g.list.length||g.d<road-60)continue;
    const gone=g.list.filter(e=>!e.killed&&!enemies.includes(e));if(gone.length===g.list.length)g.list=null;
    continue;
   }
   if(road<g.d-60||road>g.d-20)continue;
   const list=g.list||[];list.want=g.kinds.length; // whoever finds no hidden spot now tries again
   for(const kind of g.kinds.slice(list.length))for(let k=0;k<50;k++){
    const c=at(g.d+range(-6,k>25?22:6)),off=range(-1,1)*(c.w-1.6),x=c.x+cos(c.yaw)*off,z=c.z-sin(c.yaw)*off;
    if(inSight(x,z,1)||nearCar(x,z,null,.4)||!county.valid(x,z,.45))continue;
    const e=spawn(x,z,kind);if(e){e.yaw=range(0,TAU);list.push(e);break;}
   }
   if(list.length)g.list=list;
  }
 }
 // Three people walked here before him: one large, two small.
 function trail(){
  if(!v.snow?.stamp||road<NOTES[0].d-2)return;
  walkers=max(walkers,NOTES[0].d+2);
  while(walkers<min(road+34,NOTES[1].d-2)){
   const p=at(walkers),base=p.w>14?10.7:-3.6*Math.sign(wreck?.off||1)*-1,sway=sin(walkers*.21)*.5;
   for(const [o,size,lag] of [[0,1,0],[.62,.62,.2],[-.55,.52,.45]]){
    const step=floor(walkers/.62),side=(step%2?.1:-.1)*size,off=base+o+sway+side,x=p.x+cos(p.yaw)*off+sin(p.yaw)*(walkers-p.d-lag),z=p.z-sin(p.yaw)*off+cos(p.yaw)*(walkers-p.d-lag);
    if(county.valid(x,z,.2))v.snow.stamp(x,z,p.yaw,false,size);
   }
   walkers+=.62;
  }
 }

 // ---------- Notes ----------
 function here(){
  if(!S.on||S.cut||driving||player.hop||player.air||player.hp<=0)return null;
  return NOTES.find(n=>n.x!=null&&hypot(n.x-player.x,n.z-player.z)<1.75)||null;
 }
 function enter(){
  if(!S.on)return false;
  if(S.cut)return skip(),true;
  if(driving){say('Bei dem Sturm bleibst du besser im Wagen',2);return true;}
  const n=here();if(!n)return false;
  read(n);return true;
 }
 function read(n,list=false){
  if(!S.notes.includes(n.id)){S.notes.push(n.id);save();}
  if(!el('note')||!el('noteText'))return;
  open={n,list,was:mode};if(!list)mode='read';clear();
  text('noteDate',n.date);const box=el('noteText');box.innerHTML='';for(const q of n.text){const p=document.createElement('p');p.textContent=q;box.append(p);}
  text('noteSign',n.sign);text('noteCount',list?(S.notes.indexOf(n.id)+1)+' / '+S.notes.length:'');
  el('noteNext').hidden=!list||S.notes.length<2;el('note').hidden=false;sound.play('hush',0,.3);if(!list)sound.pause(false);el('noteClose').focus?.({preventScroll:true});
 }
 function close(){
  if(el('note'))el('note').hidden=true;
  if(!open)return false;
  const o=open;open=null;if(!o.list){mode='play';last=performance.now();action=played;}else el('pauseNotes')?.focus?.({preventScroll:true});
  return true;
 }
 function next(){if(open?.list){const l=S.notes,n=NOTES.find(q=>q.id===l[(l.indexOf(open.n.id)+1)%l.length]);read(n,true);}}
 S.journal=()=>{const n=NOTES.find(q=>q.id===S.notes[S.notes.length-1]);if(n)read(n,true);};
 S.next=next;Object.defineProperty(S,'reading',{get:()=>!!open});

 // ---------- Input ----------
 function skip(){
  if(S.cut!=='drive'||t<.6)return;
  stop();said=0;const p=at(-190);road=p.d;const x=p.x-cos(p.yaw)*1.9,z=p.z+sin(p.yaw)*1.9;Object.assign(car,{x,z,yaw:p.yaw,speed:13});
  for(const e of enemies){v.scene.remove(e.m);}enemies.length=0;black=1;handOver();county.reveal(car.x,car.z,true);redraw(0,true);
 }
 function press(e){
  if(!S.on)return false;
  if(open){e.preventDefault?.();if(open.list&&/Arrow(Right|Down)|KeyD|KeyS/.test(e.code))next();else if(['Escape','KeyE','Enter','Space','KeyP','KeyB'].includes(e.code))close();return true;}
  if(mode!=='play'&&mode!=='ready')return false;
  if(['KeyN','KeyB'].includes(e.code))return true; // the story sets clock and weather
  if(!S.cut||['Escape','KeyP'].includes(e.code))return false;
  if(S.cut!=='end'){e.preventDefault?.();if(['KeyE','Enter','Space'].includes(e.code))skip();return true;}
  return e.code!=='Enter'&&e.code!=='Tab';
 }
 function poll(){
  if(!S.on)return false;
  if(open){if(pad.hit(0)||pad.hit(1)||pad.hit(9)){if(open.list&&pad.hit(0))next();else close();}return true;}
  if(mode!=='play'||!S.cut)return false;
  if(pad.hit(9))return dialog('pause'),true;
  if(pad.hit(0)){if(S.cut==='end')el('taleEnd')?.querySelector?.('button')?.click?.();else skip();}
  return true;
 }

 // ---------- Picture ----------
 function title(big,small){text('taleBig',big);text('taleSmall',small);card=5.6;}
 function stop(){try{src?.stop?.();}catch{}src=null;sound.held=null;said=-1;}
 function frame(dt){
  if(!S.on)return;
  black+=clamp(goal-black,-dt/(goal?1:2.4),dt/.55);
  const e=el('taleBlack');if(e?.style)e.style.opacity=black.toFixed(3);
  // The opening starts high up and comes down to the jeep.
  if(S.cut==='drive')v.zoom=mix(2.05,1.18,smooth(2,21,t));
  else if(S.cut==='swerve'||S.cut==='roll')v.zoom=mix(v.zoom,.98,1-Math.exp(-dt*1.3));
  if(card>0){card-=dt;}
  show('taleCard',card>0&&card<5.4);
  const q=S.cut==='drive'&&said>=0?RADIO.find(([a,b])=>t-said>=a&&t-said<b):null;
  if(q)text('taleLine',q[2]);show('taleLine',!!q);
  show('taleSkip',S.cut==='drive'&&t>2.5);
 }
 // Wording of the pause and end screens (play.js dialog).
 function texts(){
  if(!S.on)return null;
  return {objective:mode==='dead'?'Weiter geht es am letzten Speicherpunkt.':'Schlag dich zum Moose-Ridge-Tunnel durch.',stats:'KAPITEL 1 · '+S.notes.length+'/'+NOTES.length+' TAGEBUCHEINTRÄGE',again:mode==='dead'?'WEITER':'KAPITEL NEU STARTEN'};
 }
 return S;
})();
