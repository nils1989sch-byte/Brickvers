'use strict';
// Story mode: long narrow stretches of the world, told in chapters.
// A chapter is a list of path points with a half width (route), built once per
// page: camps and finds are placed along it, groups of infected wait until the
// player gets near. Its edge is invisible and holds only the player. All distances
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
  {id:'n1',ch:1,d:163,date:'3. Januar',text:['Der Wagen springt nicht mehr an. Ben hat geweint, weil der Schlitten hierbleiben muss. Lucy nicht. Lucy weint nicht mehr, seit wir aus Bangor weg sind.',
   'Im Radio sagen sie, der Tunnel ist noch offen. Wir gehen los, sobald es dunkel wird. Sie sehen schlecht im Dunkeln. Hoffe ich.'],sign:'Claire'},
  {id:'n2',ch:1,d:738,date:'4. Januar',text:['Die Soldaten sind weg. Der Kaffee auf dem Kocher war noch warm. Auf dem Schild steht geschlossen, aber das Tor steht offen. Ich verstehe nicht, warum sie alle in den Tunnel gelaufen sind und nicht davon weg.',
   'Ben fragt, ob Papa uns findet. Ich habe ihm gelbe Kreide gegeben. Er malt jetzt Pfeile an die Wand, ganz unten, wo nur er hinkommt.'],sign:'Claire'},
  {id:'n3',ch:2,d:106,x:-1552.4,z:415.1,y:.2,date:'4. Januar, nachts',text:['Überall stehen Autos, die Türen offen. Niemand sitzt drin. Lucy hält sich die Ohren zu. Sie sagt, sie hört sie atmen. Ich höre nichts.',
   'Ein Mann hat gesagt: Wenn das Licht ausgeht, dann lauft. Er hat nicht gesagt, wohin. Ben malt weiter seine Pfeile. Für Papa, sagt er.'],sign:'Claire'},
  {id:'n4',ch:2,d:566,x:-2010.9,z:407.5,y:.51,date:'5. Januar, früh',text:['Ich habe die Tür zugezogen. Draußen haben Leute gegen das Blech geschlagen. Leute, keine von denen. Ich konnte nicht.',
   'Lucy hat heute zum ersten Mal wieder gesprochen. Sie hat gesagt: Mama, sie haben aufgehört zu klopfen.',
   'Es gibt hier einen Gang. Ben geht vor, er hat die Kreide.'],sign:'Claire'},
  // u, v: place on the plan of shaft.js, up: height above the floor there.
  {id:'n5',ch:3,u:70.35,v:-49.75,up:.74,date:'5. Januar, mittags',text:['Hier haben Leute gewohnt. Es gibt Decken und Dosen, und Lucy hat zwei Stunden geschlafen. Ben hat uns einen Schlitten aus Pappe gebaut, für drüben, sagt er.',
   'Der große Lüfter dreht sich im Sturm, ganz ohne Strom. Wenn der Wind dreht, steht er für einen Moment still. Dann müssen wir hindurch.',
   'Ich habe noch drei Patronen. Ich weiß nicht, warum ich das aufschreibe.'],sign:'Claire'},
  {id:'n6',ch:3,u:93.35,v:-115.6,up:.012,date:'5. Januar, abends',text:['Die letzte Tür geht nicht auf. Kein Griff, kein Schloss, nur ein Lämpchen, das nicht brennt. Ich ziehe seit Stunden daran. Meine Hände wollen nicht mehr.',
   'Sie sind am Lüfter. Zurück können wir nicht, und Ben hat keine Kreide mehr.',
   'Die beiden schlafen jetzt. Sie sollen nicht aufwachen, wenn sie kommen. Ich bleibe bei ihnen. Verzeiht mir. Ich habe keinen anderen Weg mehr gesehen.'],sign:'Claire'}];
 // Few at the beginning, crowds in the middle, room to breathe before the tunnel.
 const Z='shambler',R='runner',many=(n,...more)=>[...Array(n).fill(Z),...more];
 const GROUPS1=[[58,many(1)],[104,many(2)],[150,many(2)],[206,many(3)],[246,many(4)],[286,many(4,R)],[322,many(6)],[358,many(5,R)],[394,many(7,R)],[430,many(8)],[466,many(6,R,R)],
  [502,many(7)],[536,many(4,'brute')],[572,many(5,R)],[612,many(4)],[650,many(3)],[694,many(2,'brute')]];
 const STOPS1=[-1,0,152,330,505,672]; // checkpoints: the opening, then distances
 // Chapter 2 (tunnel.js): a few in the dark, then everybody at once.
 const GROUPS2=[[50,many(1)],[86,many(2)],[128,many(3)],[166,many(3,R)],[204,many(4)],[246,many(3,R,R)],[280,many(2)]],STOPS2=[0,104,214,298];
 // Chapter 3 (shaft.js): most of them lie or sit there already, few walk about.
 const GROUPS3=[[27,many(1)],[70,many(2)],[122,many(2)],[158,many(1,R)]],STOPS3=[0,66,112,148,186],STOPS_=[0,STOPS1,STOPS2,STOPS3],LAST=3;
 const stage=()=>S.chapter===3?Shaft:Tube;
 const GATES={door:'Zuziehen',way:'Weiter',valve:'Zudrehen',lever:'Strom einschalten',exit:'Tür öffnen'};
 let GROUPS=GROUPS1,STOPS=STOPS1;
 // Seconds into the radio message (radio.mp3).
 const RADIO=[[1.3,4.9,'An alle, die das hier noch hören. Hier spricht Relais Moose Ridge.'],[5.3,9.4,'Maine ist verloren. Ich wiederhole: Maine ist verloren.'],
  [10.2,12.7,'Aber der Westen … der Westen hält noch.'],[12.9,17.9,'Nehmt den Tunnel bei Moose Ridge. Es ist der letzte, der noch offen ist. Haltet nicht an.'],
  [18.2,20.4,'Und ganz egal, was ihr auf der Straße seht …'],[20.7,22.4,'… bremst nicht.']];
 const S={on:false,GATES,spot:()=>stage().spot(),wet:(x,z)=>S.on&&S.chapter===3?Shaft.wet(x,z):0,cut:null,cp:0,notes:[],route:[],KEY,NOTES,GROUPS,STOPS,start,place,step,frame,here,enter,key:press,poll,saved,save,rewind,read,close,carry,along,allowed,wall,texts,build,gate,eye,sealed,finish,card:(a,b='')=>title(a,b),rooms:[],chapter:1,done:false,skip};
 let groups=[],t=0,said=-1,src=null,wreck=null,staged=null,black=1,goal=0,card=0,far=0,built=null,open=null,from=null,fire=null,road=0,road1=null,entry={};
 const drums=S.drums=[]; // burning oil drums: marks on the way
 const el=id=>typeof document!=='undefined'&&document.getElementById?.(id)||null;
 const text=(id,s)=>{const e=el(id);if(e&&e.textContent!==s)e.textContent=s;};
 const show=(id,on)=>el(id)?.classList?.toggle('on',!!on);

 // ---------- The way ----------
 function build(){
  if(S.chapter===2){Tube.build();S.route=Tube.route;S.rooms=Tube.rooms;S.length=Tube.length;GROUPS=S.GROUPS=GROUPS2;STOPS=S.STOPS=STOPS2;return S.route;}
  if(S.chapter===3){Shaft.build();S.route=Shaft.route;S.rooms=Shaft.rooms;S.length=Shaft.length;GROUPS=S.GROUPS=GROUPS3;STOPS=S.STOPS=STOPS3;return S.route;}
  GROUPS=S.GROUPS=GROUPS1;STOPS=S.STOPS=STOPS1;S.rooms=[];if(built===county){S.length=road1[road1.length-1].d;return S.route=road1;}
  built=county;const P=S.route=road1=[],ms=Roads.byName('Main Street'),I=Roads.byName('Interstate 95'),ramp=Roads.list.find(r=>r.name==='Main Street Ramp B');
  const add=(r,a,b,w)=>{const n=Math.round(abs(b-a)/2);for(let i=0;i<=n;i++){const p=Roads.pointAt(r,mix(a,b,i/n));P.push({x:p.x,z:p.z,yaw:b<a?p.yaw+Math.PI:p.yaw,w,road:r,t:mix(a,b,i/n)});}};
  add(ms,640,ms.len-1,9);const crossing=P.length;
  add(ramp,0,ramp.len,7.4);const join=P[P.length-1];
  let best=0,gap=1e9;Roads.walk(I,2,(x,z,yaw,q)=>{const d=hypot(x-join.x,z-join.z);if(d<gap){gap=d;best=q;}});
  add(I,best+8,63,14.7);
  let s=0;P.forEach((p,i)=>{if(i)s+=hypot(p.x-P[i-1].x,p.z-P[i-1].z);p.s=s;});
  const c=P.reduce((a,p)=>p.road===ms&&abs(p.x+812)<abs(a.x+812)?p:a,P[0]);for(const p of P)p.d=p.s-c.s;
  S.length=P[P.length-1].d;S.crossing=P[crossing].d;S.join=P.find(p=>p.w>14).d;
  scenery();return P;
 }
 const at=d=>{const P=S.route;let i=P.findIndex(p=>p.d>=d);if(i<0)i=P.length-1;return P[i];};
 const spot=(d,off)=>{const p=at(d);return {x:p.x+cos(p.yaw)*off,z:p.z-sin(p.yaw)*off,yaw:p.yaw,p};};
 // The nearest point of the route; `near` narrows the search to around it.
 function along(x,z){let b=S.route[0],g=1e9;for(const p of S.route){const d=(p.x-x)**2+(p.z-z)**2;if(d<g){g=d;b=p;}}return b;}
 function allowed(x,z,more=0){for(const p of S.rooms)if(abs(p.x-x)<p.hw+more&&abs(p.z-z)<p.hd+more)return true;for(const p of S.route){const w=p.w+more;if(abs(p.x-x)<w&&abs(p.z-z)<w&&(p.x-x)**2+(p.z-z)**2<w*w)return true;}return false;}

 // The invisible edge: slide the player along it. Where he got out (a jump, a
 // roll), he is led back.
 function wall(ox,oz){
  if(allowed(player.x,player.z,1.1))return;
  let b=null,g=-1e9;for(const p of S.route){const q=p.w-hypot(p.x-player.x,p.z-player.z);if(q>g){g=q;b=p;}}
  const l=hypot(player.x-b.x,player.z-b.z)||1,k=(b.w+1.09)/l,x=b.x+(player.x-b.x)*k,z=b.z+(player.z-b.z)*k;
  if(hypot(x-player.x,z-player.z)<1.5&&county.valid(x,z,.3)&&!nearCar(x,z)){player.x=x;player.z=z;}
  else{player.x=ox;player.z=oz;player.vx=player.vz=0;}
 }

 // No fences: the edge of the way is invisible and holds only the player (wall()).
 // The other lanes are shut by a lorry that went over, with what ran into it.
 function scenery(){
  const kit=county.kit;if(!kit||typeof Props==='undefined')return;
  const yard=new Props.Yard(36),on=(x,z,yaw=0,dy=0)=>yard.at(x,ground(x,z)+dy,z,yaw);
  if(county.tip){
   // At the fork: across the mouth of the ramp to the north, a few metres off the
   // middle of the way. What waited there in the queue goes into the lines below.
   const p=S.route.find(q=>q.d>=S.crossing),b=p.yaw,q=(u,w)=>[p.x+sin(b)*u+cos(b)*w,p.z+cos(b)*u-sin(b)*w]; // u ahead, w to the south
   const [lx,lz]=q(11.8,-6.4),free=[];S.lorry=[lx,lz];
   if(typeof Parked!=='undefined')for(const e of Parked.near(lx,lz,14)){
    const du=(e.x-lx)*sin(b)+(e.z-lz)*cos(b),dw=(e.x-lx)*cos(b)-(e.z-lz)*sin(b);if(abs(du)<10.6&&abs(dw)<5)free.push(e);}
   county.clearWoods?.(lx,lz,3);for(const u of [5,8,15,18])county.clearWoods?.(...q(u,-6.8),2.6);
   for(const e of free)Parked.shift(e,e.x,e.z+1e4,0); // out of the way until the lines are laid
   county.tip('semi',lx,lz,b-.13,1,{});S.free=free;
   for(let i=0;i<9;i++){const [x,z]=q(1-i*.62+sin(i*7)*.6,-6.4+cos(i*5)*1.7);if(!county.valid(x,z,.5))continue;const y=on(x,z,i*1.9),h=.42+(i%3)*.13;
    if(i%4===3)for(const e of [0,.26])y.lump(e*.6,.1+e*.6,e,.42,.17,.28,i);else{y.box(0,h/2+.02,0,.62+(i%2)*.2,h,.56,i%3?0x8a6a48:0x6d5238,{pitch:i%5?0:.3});if(!(i%2))y.box(0,h+.05,0,.6,.05,.5,0xf2f8ff);county.solid(x,z,.36,.32).over=.7;}}
   for(const [u,w] of [[-2,-4],[2,-3.9],[6.4,-3.8],[10.6,-3.4],[14.6,-3]]){const [x,z]=q(u,w);if(!county.valid(x,z,.3))continue;const y=on(x,z);y.cyl(0,.02,0,.13,.02,.5,0xd9541e,10);y.cyl(0,.24,0,.1,.075,.09,0xf0f0ee,10);y.box(0,.02,0,.34,.035,.34,0x24282c);}
  }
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
   county.solid(bx,bz,.36,.3).over=.6;
  }
  lines();
  // The last post of the army before the tunnel.
  {
   const n=NOTES[1],c=(d,off)=>{for(let k=0;k<40;k++){const q=spot(d-floor(k/8)*2,off+((k%8)-3.5)*.9);if(county.valid(q.x,q.z,.9))return q;}return spot(d,off);};
   const a=c(n.d-1,10.6),y=on(a.x,a.z,a.yaw);
   y.box(0,.74,0,.75,.05,1.7,0x5d6650);for(const i of [-1,1])for(const j of [-1,1])y.box(i*.31,.37,j*.76,.04,.74,.04,0x3c4238);
   y.box(-.05,.86,.45,.3,.18,.3,0x31363a);y.cyl(-.05,.95,.45,.1,.11,.2,0x8d9499,9);y.cyl(.2,.765,.12,.04,.045,.1,0xd8dcde,8);y.cyl(.24,.765,-.62,.04,.045,.1,0x3d5d46,8);
   y.box(-.2,.9,-.55,.24,.27,.36,0x3a4238);y.tube([-.2,1.03,-.68],[-.3,1.75,-.75],.008,.004,0x22262a,4);
   county.solid(a.x,a.z,.5,.86).over=.95;n.x=a.x;n.z=a.z;n.y=.77;lantern(on,a.x+sin(a.yaw)*1.25,a.z+cos(a.yaw)*1.25);
   const b=c(n.d-14,-10.4);kit.tent(on(b.x,b.z,b.yaw));county.solid(b.x,b.z,2.7,2.7);
   for(const [d,off] of [[n.d-8,11.6],[n.d-19,-11.8],[n.d-6,-11.4]]){const q=c(d,off),y=on(q.x,q.z,q.yaw+off);y.box(0,.3,0,.9,.6,.6,0x4a5140);y.box(0,.62,0,.92,.05,.62,0x3a4032);y.box(.1,.9,0,.6,.5,.5,0x565d49);y.lump(.1,1.14,0,.34,.08,.3,1);county.solid(q.x,q.z,.5,.45).over=1.1;}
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
   county.solid(q.x,q.z,.32,.32).over=.95;county.lamps.push(new T.Vector3(q.x,.66,q.z));drums.push({x:q.x,z:q.z,y:ground(q.x,q.z)});
  }
  for(const m of yard.meshes()){m.visible=false;county.scene.add(m);county.meshes.push(m);}
  S.tris=yard.tris;
  if(county.last)county.last.x=1e9; // show them with the next picture
 }
 // Cars left standing on both sides of the last street and the ramp: two lines
 // that lead to the interstate (the user's sketch). Never into anything else.
 const PARKED=[[88,-6.4],[90,6.2],[96.5,6.6],[104,6.1],[104,-6.6],[112,6.4],[135,-6.2],[141,6.5],[142,-6.6],[149,-6.1],[151,6.7],[156,-6.5],[161,6.3],[164,-6.2],[172,-6.7],[174,6.4],[180,-6.3],[187,6.5],[189,-6.4],[198,-6.2],[200,6.6],[208,-6.5],[212,6.3],[218,-6.3]];
 function lines(){
  if(!county.lot||typeof Autos==='undefined'||!Autos.D?.merc)return;
  const names=['wagon','merc','suv','pickup','scarlet','classic','van','merc','wagon','police','scarlet','suv'],free=(S.free||[]).slice();S.line=[];
  PARKED.forEach(([d,off],i)=>{
   const next=free[0],name=next?next.q.name:names[i%names.length],D=Autos.D[name];
   for(const [e,o] of [[0,0],[1.2,0],[-1.2,0],[0,.6],[0,-.4],[2.2,.5],[-2.2,.5]]){
    const q=spot(d+e,off+Math.sign(off)*o),yaw=q.yaw+(i%3===1?Math.PI:0)+sin(i*2.7)*.2,u=sin(yaw),w=cos(yaw);
    if(hypot(q.x-NOTES[0].x,q.z-NOTES[0].z)<4)continue;
    const level=abs(ground(q.x+w*D.hw,q.z-u*D.hw)-ground(q.x-w*D.hw,q.z+u*D.hw))<.55;let ok=level;
    for(let k=-4;ok&&k<=4;k++)for(const c of [-.55,.55])if(!county.valid(q.x+u*k/4*(D.hl-.3)+w*c,q.z+w*k/4*(D.hl-.3)-u*c,.75))ok=false;
    if(!ok)continue;
    county.clearWoods?.(q.x,q.z,1.9);
    if(next){free.shift();Parked.shift(next,q.x,q.z,yaw);}
    else{county.lot.add(name,q.x,q.z,yaw,{snow:.5+.6*(i*.37%1),variant:i*3});county.hulk(q.x,q.z,yaw,D.hl,D.hw,D.h,undefined,name);}
    S.line.push([q.x,q.z]);return;
   }
  });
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
 const FIELDS=['guns','ammo','last','hp','kills','weapon','mag','spare','frag','molotov','rows','mats','made','pack','looted','left','light'];
 function saved(){
  try{const d=JSON.parse(localStorage.getItem(KEY));
   if(!d)return null;let ch=[2,3].includes(d.chapter)?d.chapter:1;if(ch<LAST&&d.done){ch++;d.cp=0;d.done=false;d.entry=d.player;} // finished before there was a next one
   return Number.isInteger(d.cp)&&d.cp>=0&&d.cp<STOPS_[ch].length?{chapter:ch,cp:d.cp,done:!!d.done,notes:Array.isArray(d.notes)?d.notes.filter(n=>NOTES.some(q=>q.id===n)):[],player:d.player&&typeof d.player==='object'?d.player:{},entry:d.entry&&typeof d.entry==='object'?d.entry:{}}:null;}catch{return null}
 }
 let bag={};
 function save(){
  if(!S.on||!player)return false;
  if(player.hp>0)for(const k of FIELDS)if(player[k]!==undefined)bag[k]=JSON.parse(JSON.stringify(player[k]));
  try{localStorage.setItem(KEY,JSON.stringify({version:1,chapter:S.chapter,cp:S.cp,done:S.done,notes:S.notes,player:bag,entry}));return true}catch{return false}
 }
 // What he had at the last checkpoint: handed to the fresh player in reset().
 // It begins with an axe and a pistol, fifteen rounds and nothing in reserve.
 // Whoever starts at the tunnel has the shotgun from the army's post as well.
 function kit(){
  return S.chapter===3?{guns:['pistol','axe','shotgun'],weapon:'pistol',last:'pistol',mag:15,spare:8,ammo:{pistol:45,shotgun:16},frag:1,molotov:1}:S.chapter===2?{guns:['pistol','axe','shotgun'],weapon:'pistol',last:'pistol',mag:15,spare:8,ammo:{pistol:30,shotgun:12},frag:1,molotov:1}
   :{guns:['pistol','axe'],weapon:'pistol',last:'pistol',mag:15,spare:0,ammo:{pistol:0,shotgun:0},frag:0,molotov:0};
 }
 function carry(){
  const k=kit();if(!(S.cp>1||S.chapter>1))return k;
  const b=JSON.parse(JSON.stringify(bag));if(!Array.isArray(b.guns)||!b.ammo)for(const f of ['guns','ammo','last','weapon','mag','spare'])delete b[f]; // from before the rounds were counted
  const o=Object.assign(k,b,{hp:max(60,b.hp||100)});
  // Nobody comes back with empty hands.
  if((o.weapon==='shotgun'||o.last==='shotgun'?o.spare:o.mag)+(o.ammo.pistol|0)<10)o.ammo.pistol=10;
  return o;
 }
 // The chapter from its beginning, with what he brought along.
 function rewind(){S.cp=0;S.done=false;S.notes=S.notes.filter(n=>NOTES.find(q=>q.id===n).ch<S.chapter);bag=S.chapter>1?JSON.parse(JSON.stringify(entry)):{};}

 // ---------- Start and checkpoints ----------
 function start(cp,ch){
  const d=saved();S.on=true;if(typeof Tube!=='undefined')Tube.leave();if(typeof Shaft!=='undefined')Shaft.leave();
  if(cp==null&&d&&!d.done){S.chapter=d.chapter;S.cp=d.cp;S.notes=d.notes;bag=d.player;entry=d.entry;}
  else{S.chapter=[2,3].includes(ch)?ch:1;S.notes=[];entry={};rewind();S.cp=clamp(cp|0,0,STOPS_[S.chapter].length-1);}
  document.body?.classList?.add('in-tale');
  build();reset();
 }
 // From the mouth of the tunnel straight on into it, and from its cell into the passages.
 function advance(){
  S.chapter++;S.cp=0;S.done=false;if(S.chapter===3)Tube.leave();S.cut=null;staged=null;entry=JSON.parse(JSON.stringify(bag));build();reset();
 }
 function place(){
  build();sheets();stop();
  spawnTimer=1e9;Horde.state.timer=1e9;S.cut=null;staged=null;card=0;t=0;said=-1;far=0;close();if(el('taleEnd'))el('taleEnd').hidden=true;
  if(S.chapter>1)return enterTube();
  groups=GROUPS.map(([d,kinds])=>({d,kinds,list:null}));
  // Three cars on the way still have a battery and an alarm.
  S.alarms=new Set();if(typeof Parked!=='undefined')for(const d of [178,372,574]){
   let best=null,gap=1e9;for(let k=-22;k<=22;k+=2){const p=at(d+k);for(const s of Parked.near(p.x,p.z,9)){const g=abs(hypot(s.x-p.x,s.z-p.z)-4.4)+abs(k)*.05;if(!s.blown&&g<gap){gap=g;best=s;}}}
   if(best&&S.route[0]&&d>(far||0))S.alarms.add(best.id);
  }
  const post=NOTES[1];if(typeof Ammo!=='undefined'&&player.guns&&!player.guns.includes('shotgun')&&post.x!=null)S.gun={x:post.x,z:post.z};else S.gun=null;
  if(S.gun)Ammo.gun(post.x+.12,post.z+.5,ground(post.x,post.z)+.79,.3);
  if(typeof Climate!=='undefined'){S.fog=STOPS[S.cp]>S.join+FOG;Climate.force(S.fog?'boden':S.cp?'leicht':'schnee',Daycycle.days*24+hour(),1e4);}
  if(typeof Daycycle!=='undefined')Daycycle.set(hour());
  const jeep=fleet.find(s=>s.id==='jeep');mount(jeep);Object.assign(car,{flip:null,vx:0,vz:0,spin:0,speed:0,snow:0});
  // Nothing else that could be driven stands in the way.
  if(S.cp===0){
   road=FROM;const p=onRoad(road,LANE);p.yaw=heading(road);Object.assign(car,p);driving=true;S.cut='drive';black=goal=1;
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
 const goalPoint=()=>{if(S.chapter===3)return Shaft.phase==='way'?{x:Shaft.X(Shaft.LEVER.u),z:Shaft.Z(-96)}:{x:Shaft.X(Shaft.EXIT.u),z:Shaft.Z(-116)};if(S.chapter===2)return {x:Tube.X(Tube.EXIT),z:413.6};const n=S.route[S.route.length-1];return {x:n.x,z:n.z};};
 // From nine in the evening to half past eleven, by the way walked, not by the clock.
 const FOG=8; // metres on the interstate until the mist comes up
 const hour=()=>S.chapter===3?4.4:S.chapter===2?23.6:21+2.5*clamp((far||0)/(S.length||800));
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
  if(['roar','find','open'].includes(S.cut)){stage().step(dt,road);return true;}
  if(S.cut==='end'){player.vx=player.vz=0;player.pace=0;player.run=0;if(t>1.7&&!staged&&S.chapter<LAST){staged={done:1};S.turn=true;}
   if(t>2&&!staged){staged={done:1};title('Die andere Seite','Kapitel 4 folgt');el('taleEnd')&&(el('taleEnd').hidden=false,el('taleEnd').querySelector?.('button')?.focus?.());}return true;}
  if(S.chapter>1){
   road=S.chapter===3?along(player.x,player.z).d:S.route[0].d+clamp(Tube.X(0)-player.x,0,S.length);
   if(road>far){far=road;const k=STOPS.findLastIndex(d=>far>=d);if(k>S.cp){S.cp=k;save();say('Gespeichert',1.3);}}
   if(['quiet','way'].includes(stage().phase))encounters();
   stage().step(dt,road);return !!S.cut;
  }
  if(typeof Fx!=='undefined'){const f=focus();if(fire&&dist(f,fire)<45)Fx.fire?.(fire.x,ground(fire.x,fire.z)+.55,fire.z,dt,.75);
   for(const b of drums)if(dist(f,b)<40)Fx.fire?.(b.x,b.y+.86,b.z,dt,.5,.7);}
  const p=along(player.x,player.z);road=p.d;
  if(road>far){far=road;const k=STOPS.findLastIndex(d=>far>=d);if(k>S.cp){S.cp=k;save();say('Gespeichert',1.3);}}
  if(!S.fog&&road>S.join+FOG){S.fog=true;if(typeof Climate!=='undefined')Climate.force('boden',Daycycle.days*24+hour(),1e4,38);}
  encounters();
  if(road>S.length-6)finish();
  return false;
 }
 // The whole opening runs by itself: the message on the radio, the drive, the
 // figure on the road, right at the last words. One path from start to crash.
 // Chapter 2 or 3 at its checkpoint.
 function enterTube(){
  groups=GROUPS.map(([d,kinds])=>({d,kinds,list:null}));
  if(typeof Climate!=='undefined')Climate.force('klar',Daycycle.days*24+hour(),1e4);Daycycle.set(hour());
  const jeep=fleet.find(s=>s.id==='jeep');mount(jeep);driving=false;
  const d=max(S.chapter===3?1.5:3,STOPS[S.cp]),p=at(d),yaw=S.chapter===3?p.yaw:-Math.PI/2;far=STOPS[S.cp];road=d;let q={x:p.x,z:p.z};
  for(let k=0;k<300;k++){const x=p.x+sin(k*2.4)*Math.sqrt(k)*.4,z=p.z+cos(k*2.4)*Math.sqrt(k)*.4;if(allowed(x,z,S.chapter===3?.4:-1)&&county.valid(x,z,.45)){q={x,z};break;}}
  Object.assign(player,q,{yaw,heading:yaw,vx:0,vz:0,inv:2,light:true});
  for(const g of groups)if(g.d<far+16)g.list=[];
  stage().place(d);black=1;goal=0;target=goalPoint();v.zoom=S.chapter===3?.92:1.12;
  if(!S.cp){if(S.chapter===3){title('Die Kreidepfeile','Kapitel 3');say('Folge Bens Pfeilen',4);}else{title('Der Tunnel','Kapitel 2');say('Folge den gelben Pfeilen',4);}}else say('Weiter vom letzten Speicherpunkt',2.4);
  mode='play';document.body?.classList?.remove('in-cut');
 }
 const V0=13.2,FROM=-352,SWERVE=-15.5,LANE=-1.9;
 const line=(d,off)=>{const P=S.route;let i=P.findIndex(p=>p.d>=d);if(i<1)i=i<0?P.length-1:1;const q=P[i-1],p=P[i],k=clamp((d-q.d)/(p.d-q.d||1)),yaw=q.yaw+wrap(p.yaw-q.yaw)*k;return {x:mix(q.x,p.x,k)+cos(yaw)*off,z:mix(q.z,p.z,k)-sin(yaw)*off,yaw};};
 // The road is made of short straights: place and heading are smoothed along it.
 const heading=d=>{let a=line(d,0).yaw,s=0;for(let i=-5;i<=5;i++)s+=wrap(line(d+i,0).yaw-a);return a+s/11;};
 const onRoad=(d,off)=>{let x=0,z=0;for(let i=-4;i<=4;i++){const q=line(d+i*.75,0);x+=q.x/9;z+=q.z/9;}const yaw=heading(d);return {x:x+cos(yaw)*off,z:z-sin(yaw)*off,yaw};};
 function ride(dt){
  const left=(SWERVE-road)/V0;
  if(!src&&said<0&&left<=22.7){said=t;src=sound.voice?.('radio',{volume:1.15,bright:9000,close:true})||{};sound.held=src.playbackRate?src:null;}
  if(t>.7)goal=0;
  road+=V0*dt;moveTo(onRoad(road,LANE),heading(road),V0,dt);
  if(road>-66&&!staged){const q=spot(0,-1.2),man=spawn(q.x,q.z,Z);if(man){staged={man};man.yaw=q.yaw+Math.PI;man.tale=true;}}
  if(staged?.man)staged.man.stagger=9; // he only stands there
  if(road>=SWERVE)begin2();
  return true;
 }
 function moveTo(p,yaw,v0,dt){
  const h=max(dt,.001);car.spin=clamp(wrap(yaw-car.yaw)/h,-2.6,2.6);car.vx=(p.x-car.x)/h;car.vz=(p.z-car.z)/h;car.speed=v0;
  car.turn=mix(car.turn||0,clamp(car.spin*.8,-.5,.5),1-Math.exp(-dt*6));travel(p.x,p.z,yaw,dt);
 }
 // He tears the wheel around, the jeep breaks away and goes over. Speed, course
 // and heading go on from the drive without a step.
 function begin2(){
  staged={...staged,t:0,sd:1};
  S.cut='swerve';sound.play('skid',.1,.9);car.braking=true;pad.rumble?.(.4,300);
 }
 const SPAN=1.25;
 function swerve(dt){
  const q=staged;q.t+=dt;const k=clamp(q.t/SPAN),v1=V0*(1-.2*k);road+=v1*dt;
  const off=mix(LANE,3.5,smooth(.05,1,k)),turn=.34*smooth(0,.34,k)*(1-smooth(.3,.62,k))-1.3*smooth(.36,1.06,k);
  car.slip=.6*k;car.roll=.15*smooth(.45,1,k);
  moveTo(onRoad(road,off),heading(road)+turn,v1,dt);
  if(k>.5&&!q.shaken){q.shaken=true;v.shake?.(.2);}
  if(k>=1){const yaw=heading(road),l=hypot(car.vx,car.vz)||1;S.cut='roll';t=0;sound.play('crash',0,1);stop();
   Flip.tumble(car,{x:car.vx/l*.995,z:car.vz/l*.995,dist:v1*2.7/2.1,T:2.7,turns:1,spin:car.spin});}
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
  staged=null;goal=0;target=goalPoint();clear(true);document.body?.classList?.remove('in-cut');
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
    // Every third one stands out in the snow and comes in over the rail.
    const c=at(g.d+range(-9,k>25?24:9)),out=list.length%3===2&&k<30,off=out&&S.chapter===1?(random()<.5?-1:1)*(c.w+range(3,13)):range(-1,1)*(c.w-1.6),x=c.x+cos(c.yaw)*off,z=c.z-sin(c.yaw)*off;
    if(inSight(x,z,1)||nearCar(x,z,null,.4)||!county.valid(x,z,.45)||out&&Cliffs.at(x,z))continue;
    const e=spawn(x,z,kind,false,county.roomAt(x,z)||null);if(e){e.yaw=range(0,TAU);list.push(e);break;}
   }
   if(list.length)g.list=list;
  }
 }
 // ---------- Notes ----------
 function here(){
  if(!S.on||S.cut||driving||player.hop||player.air||player.hp<=0)return null;
  return NOTES.find(n=>n.x!=null&&n.ch===S.chapter&&(n.id!=='n4'||Tube.phase==='safe')&&hypot(n.x-player.x,n.z-player.z)<1.75)||null;
 }
 function gate(){return S.on&&S.chapter>1&&!S.cut&&!driving&&player.hp>0?stage().near():null;}
 function eye(){return S.chapter>1?stage().eye():null;}
 function sealed(){save();say('Sie kommen nicht durch',3.2);}
 function enter(){
  if(!S.on)return false;
  if(S.cut)return skip(),true;
  if(driving)return true;
  const w=gate();if(w&&w!=='way')return stage().use();
  const n=here();if(!n)return w?stage().use():false;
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
  if(['roar','find'].includes(S.cut)){stage().hurry();return;}
  if(!['drive','swerve','roll'].includes(S.cut)||t<.6&&S.cut==='drive')return;
  // Straight to the wreck: he comes to in the snow.
  stop();for(const e of enemies)v.scene.remove(e.m);enemies.length=0;staged={};road=12;black=1;wrecked();climbOut();redraw(0,true);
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
  if(S.turn){S.turn=false;advance();return;}
  if(S.chapter===3){Shaft.frame(dt);if(S.cut==='find')v.zoom=mix(v.zoom,t<6.6?.5:.9,1-Math.exp(-dt*(t<6.6?.75:1.4)));}
  if(S.chapter===2){Tube.frame(dt);if(S.cut==='roar'||Tube.phase==='run'&&v.zoom<1.34)v.zoom=mix(v.zoom,1.38,1-Math.exp(-dt*.9));if(['closing','safe'].includes(Tube.phase)&&v.zoom>.72)v.zoom=mix(v.zoom,.7,1-Math.exp(-dt*.8));}
  black+=clamp(goal-black,-dt/(goal?1:2.4),dt/.55);
  const e=el('taleBlack');if(e?.style)e.style.opacity=black.toFixed(3);
  // The opening starts high up and comes down to the jeep.
  if(S.cut==='drive')v.zoom=mix(2.05,1.14,smooth(1,23.5,t));
  else if(S.cut==='swerve'||S.cut==='roll')v.zoom=mix(v.zoom,.98,1-Math.exp(-dt*.8));
  if(card>0){card-=dt;}
  show('taleCard',card>0&&card<5.4);
  const q=(S.cut==='drive'||S.cut==='swerve')&&said>=0?RADIO.find(([a,b])=>t-said>=a&&t-said<b):null;
  if(q)text('taleLine',q[2]);show('taleLine',!!q);
  show('taleSkip',S.cut==='drive'&&t>2.5&&road<SWERVE-14||S.cut==='roar'||S.cut==='find');
 }
 // Wording of the pause and end screens (play.js dialog).
 function texts(){
  if(!S.on)return null;
  const own=NOTES.filter(n=>n.ch===S.chapter);
  return {objective:mode==='dead'?'Weiter geht es am letzten Speicherpunkt.':S.chapter===3?({fight:'Halte durch, bis der Lüfter steht.',free:'Geh die Treppe hinauf.'}[Shaft.phase]||'Folge den Kreidepfeilen.'):S.chapter===2?(Tube.phase==='run'?'Lauf zum Notausgang!':'Finde einen Weg durch den Tunnel.'):'Schlag dich zum Moose-Ridge-Tunnel durch.',stats:'KAPITEL '+S.chapter+' · '+own.filter(n=>S.notes.includes(n.id)).length+'/'+own.length+' TAGEBUCHEINTRÄGE',again:mode==='dead'?'WEITER':'KAPITEL NEU STARTEN'};
 }
 return S;
})();
