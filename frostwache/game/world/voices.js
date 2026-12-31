'use strict';
// Voices of the infected, cut from the user's recordings (art/sounds/prep.py).
// Each one near the player groans at its own pitch and pace, more often when
// hunting; from about six on a crowd murmurs underneath.
// Voices.init()          fetch the recordings
// Voices.update(dt)       once per frame
// Voices.say(e,mood)      'idle' | 'hunt' | 'bite' | 'leap' | 'die'
// Voices.level            0 off .. 1.6 loud (Settings)
const Voices=(()=>{
 const DIR={moan:'assets/sounds/moan.mp3',groan:'assets/sounds/groan.mp3',snarl:'assets/sounds/snarl.mp3',bark:'assets/sounds/bark.mp3',wail:'assets/sounds/wail.mp3',crowd:'assets/sounds/crowd.mp3',radio:'assets/sounds/radio.mp3',
  // Everything else: takes and loops of audio.js.
  shoot:'assets/sounds/shoot.mp3',pistol:'assets/sounds/pistol.mp3',caw1:'assets/sounds/caw1.mp3',caw2:'assets/sounds/caw2.mp3',caw3:'assets/sounds/caw3.mp3',flutter:'assets/sounds/flutter.mp3',shotgun:'assets/sounds/shotgun.mp3',reload:'assets/sounds/reload.mp3',blast:'assets/sounds/blast.mp3',crash:'assets/sounds/crash.mp3',skid:'assets/sounds/skid.mp3',slam:'assets/sounds/slam.mp3',breaker:'assets/sounds/breaker.mp3',glass:'assets/sounds/glass.mp3',step1:'assets/sounds/step1.mp3',step2:'assets/sounds/step2.mp3',step3:'assets/sounds/step3.mp3',step4:'assets/sounds/step4.mp3',step5:'assets/sounds/step5.mp3',floor1:'assets/sounds/floor1.mp3',floor2:'assets/sounds/floor2.mp3',floor3:'assets/sounds/floor3.mp3',floor4:'assets/sounds/floor4.mp3',floor5:'assets/sounds/floor5.mp3',hit1:'assets/sounds/hit1.mp3',hit2:'assets/sounds/hit2.mp3',hit3:'assets/sounds/hit3.mp3',chop1:'assets/sounds/chop1.mp3',chop2:'assets/sounds/chop2.mp3',grunt1:'assets/sounds/grunt1.mp3',grunt2:'assets/sounds/grunt2.mp3',grunt3:'assets/sounds/grunt3.mp3',winter:'assets/sounds/winter.mp3',engine:'assets/sounds/engine.mp3',pound:'assets/sounds/pound.mp3',tunnel:'assets/sounds/tunnel.mp3',chase:'assets/sounds/chase.mp3',steam:'assets/sounds/steam.mp3',drips:'assets/sounds/drips.mp3',fan:'assets/sounds/fan.mp3',lever:'assets/sounds/lever.mp3',gate:'assets/sounds/gate.mp3',halt:'assets/sounds/halt.mp3',valve:'assets/sounds/valve.mp3',wade1:'assets/sounds/wade1.mp3',wade2:'assets/sounds/wade2.mp3',wade3:'assets/sounds/wade3.mp3',wade4:'assets/sounds/wade4.mp3'};
 const MOOD={idle:['moan','moan','groan','wail'],hunt:['groan','wail','snarl','snarl','bark','moan'],bite:['bark','snarl'],leap:['snarl','bark'],die:['wail','moan','groan']};
 const REACH=36,V={level:1,update,say,calls:0};
 let gap=0,count=0,look=0,near=0,side=0;
 const listen=()=>focus();
 // Pan and loudness as the camera sees it: right of the picture is (1,-1).
 const pan=(x,z)=>{const p=listen();return clamp((x-p.x-z+p.z)/24,-.85,.85);};
 // Full in the face, half at three metres, a tenth at ten: the ear tells who is close.
 const loud=d=>d>REACH?0:1/(1+(d/3)**1.75)*(1-smooth(26,REACH,d)),tone=n=>700+9500*Math.sqrt(n),live=[];
 V.loud=loud;
 function say(e,mood='idle'){
  if(!V.level||!sound.voice)return false;
  const p=listen(),d=hypot(e.x-p.x,e.z-p.z);if(d>REACH)return false;
  e.pitch??=range(.76,1.2)*(e.kind==='runner'?1.12:1);
  const list=MOOD[mood],near=loud(d),room=!driving&&typeof indoors==='function'&&indoors();
  V.calls++;gap=.16;
  const base=V.level*{idle:1.15,hunt:1.7,bite:2,leap:2.3,die:1.7}[mood];
  const src=sound.voice(list[random()*list.length|0],{pan:pan(e.x,e.z),volume:base*near,rate:e.pitch*range(.94,1.06)*(mood==='die'?.86:mood==='leap'?1.3:1),
   bright:tone(near),close:room&&county.roomAt(e.x,e.z)===room});
  if(src?.mix)live.push({src,e,base,until:played+(src.buffer?.duration||3)/src.playbackRate.value});
  return !!src;
 }
 function update(dt){
  if(mode!=='play'){return;}
  gap-=dt;look-=dt;
  // A groan goes on for seconds: it swells while its owner comes closer.
  if(live.length&&sound.ctx){const p=listen(),now=sound.ctx.currentTime;
   for(let i=live.length;i--;){const l=live[i];if(played>l.until){live.splice(i,1);continue;}
    const n=loud(hypot(l.e.x-p.x,l.e.z-p.z)),m=l.src.mix;m.gain.setTargetAtTime(min(1.9,l.base*n),now,.09);m.tone.setTargetAtTime(tone(n),now,.09);m.pan?.setTargetAtTime(pan(l.e.x,l.e.z),now,.09);}
  }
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
  else for(const e of enemies)if(e.hp>0&&!e.sleep){const d=hypot(e.x-p.x,e.z-p.z);if(d<34){const w=1.6*(1-d/34)**2.2;near+=w;count++;side+=(e.x-p.x-e.z+p.z)*w;}}
  const tube=crowd&&typeof Tube!=='undefined'&&Tube.on;
  if(tube)sound.murmur?.(V.level*1.5*(Tube.cryof||0)**1.3,0,.35);
  else sound.murmur?.(V.level*.62*clamp((near-2.2)/(crowd?60:15))**.7,clamp(side/(near||1)/30,-.6,.6));
  // In the mass a few stand out.
  if(tube){for(let n=0;n<2;n++)if(count>3&&random()<.75*V.level)cry(9+random()*20,n*170*random());}
  else if(crowd&&count>3&&random()<.35*V.level)say(Swarm.pickNear(p,15)||{x:p.x+range(-14,14),z:p.z+range(-14,14)},'hunt');
 }
 // One out of the crowd, the nearest within r metres.
 function cry(r,wait=0,mood='hunt'){const go=()=>{const e=Swarm.on&&Swarm.pickNear(listen(),r);if(e)say(e,mood);};wait>5?setTimeout(go,wait):go();}
 // Many at once: the moment they catch sight of him.
 V.chorus=n=>{for(let i=0;i<n;i++)cry(34,i*130+80*random(),random()<.5?'leap':'hunt');};
 V.init=()=>sound.load?.(DIR);
 return V;
})();
