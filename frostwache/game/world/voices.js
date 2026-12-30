'use strict';
// Voices of the infected, cut from the user's recordings (art/sounds/prep.py).
// Each one near the player groans at its own pitch and pace, more often when
// hunting; from about six on a crowd murmurs underneath.
// Voices.init()          fetch the recordings
// Voices.update(dt)       once per frame
// Voices.say(e,mood)      'idle' | 'hunt' | 'bite' | 'leap' | 'die'
// Voices.level            0 off .. 1.6 loud (Settings)
const Voices=(()=>{
 const DIR={moan:'assets/sounds/moan.mp3',groan:'assets/sounds/groan.mp3',snarl:'assets/sounds/snarl.mp3',bark:'assets/sounds/bark.mp3',wail:'assets/sounds/wail.mp3',crowd:'assets/sounds/crowd.mp3',radio:'assets/sounds/radio.mp3'};
 const MOOD={idle:['moan','moan','groan','wail'],hunt:['groan','wail','snarl','snarl','bark','moan'],bite:['bark','snarl'],leap:['snarl','bark'],die:['wail','moan','groan']};
 const REACH=27,V={level:1,update,say,calls:0};
 let gap=0,count=0,look=0,near=0,side=0;
 const listen=()=>focus();
 // Pan and loudness as the camera sees it: right of the picture is (1,-1).
 const pan=(x,z)=>{const p=listen();return clamp((x-p.x-z+p.z)/24,-.85,.85);};
 function say(e,mood='idle'){
  if(!V.level||!sound.voice)return false;
  const p=listen(),d=hypot(e.x-p.x,e.z-p.z);if(d>REACH)return false;
  e.pitch??=range(.76,1.2)*(e.kind==='runner'?1.12:1);
  const list=MOOD[mood],near=(1-d/REACH)**1.4,room=!driving&&typeof indoors==='function'&&indoors();
  V.calls++;gap=.16;
  return !!sound.voice(list[random()*list.length|0],{pan:pan(e.x,e.z),volume:V.level*near*{idle:.5,hunt:.75,bite:1.1,leap:1.5,die:.8}[mood],rate:e.pitch*range(.94,1.06)*(mood==='die'?.86:mood==='leap'?1.3:1),
   bright:900+9000*near,close:room&&county.roomAt(e.x,e.z)===room});
 }
 function update(dt){
  if(mode!=='play'){return;}
  gap-=dt;look-=dt;
  const crowd=typeof Swarm!=='undefined'&&Swarm.on;
  if(!crowd)for(const e of enemies){
   if(e.hp<=0||e.sleep)continue;
   // It has just noticed the player.
   if(e.alert!==e.told){if(e.alert&&e.told!==undefined&&gap<=0&&random()<.55){say(e,'hunt');e.moan=range(2,5);}e.told=e.alert;}
   e.moan=(e.moan??range(.5,9))-dt;
   if(e.moan>0||gap>0)continue;
   e.moan=(e.alert?range(2.6,7):range(6,15))*max(1,count/9);say(e,e.alert?'hunt':'idle');
  }
  if(look>0)return;look=.35;
  const p=listen();near=side=count=0;
  if(crowd){const c=Swarm.around(p,34);near=c.sum;count=c.n;side=c.x-c.z;}
  else for(const e of enemies)if(e.hp>0&&!e.sleep){const d=hypot(e.x-p.x,e.z-p.z);if(d<34){const w=1-d/34;near+=w;count++;side+=(e.x-p.x-e.z+p.z)*w;}}
  sound.murmur?.(V.level*.62*clamp((near-2.2)/(crowd?60:15))**.7,clamp(side/(near||1)/30,-.6,.6));
  // In the mass a few stand out.
  if(crowd&&count>3&&random()<.35*V.level)say(Swarm.pickNear(p,15)||{x:p.x+range(-14,14),z:p.z+range(-14,14)},'hunt');
 }
 V.init=()=>sound.load?.(DIR);
 return V;
})();
