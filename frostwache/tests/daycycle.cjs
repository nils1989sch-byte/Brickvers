// Day/night clock, sun path, palette and street-lamp photocells (Daycycle in scene.js).
const fs=require('node:fs'),vm=require('node:vm');
const assert=require('node:assert/strict');
const THREE=require('../game/world/three.min.js');
const ctx={THREE,console,Math};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync('game/world/scene.js','utf8')+'\nthis.Daycycle=Daycycle;this.softenShadows=softenShadows;',ctx);
const D=ctx.Daycycle;
const near=(a,b,e,msg)=>assert(Math.abs(a-b)<=e,`${msg}: ${a} vs ${b}`);

// Start in the night with the original moonlight.
assert.equal(D.time,1);
assert(D.elevation<-30&&D.daylight===0&&D.exposure===1);
near(D.keyIntensity,.136,1e-3,'moon intensity at start');
const m=Math.hypot(-44,43,-32);
near(D.key.x,-44/m,.01,'moon x');near(D.key.y,43/m,.01,'moon y');near(D.key.z,-32/m,.01,'moon z');

// Winter sun at 44.6° N: low noon, short day, rises in the south-east.
D.set(12);
near(D.elevation,22.2,.6,'noon elevation');
assert(D.sun.z>.85,'noon sun stands in the south (+z)');
assert(D.daylight===1&&D.exposure<.2&&D.keyIntensity>3);
let rise=0,set=0;
for(let h=4;h<20;h+=1/60){D.set(h);if(!rise&&D.elevation>0)rise=h;if(rise&&!set&&D.elevation<0)set=h;}
near(rise,7.65,.15,'sunrise');near(set,16.35,.15,'sunset');
D.set(rise);assert(D.sun.x>.6&&D.sun.z>.3,'sunrise in the east-south-east');
for(let h=0;h<24;h+=.25){
 D.set(h);
 assert(D.key.y>=Math.sin(12*Math.PI/180)-1e-9,'key light never grazes');
 assert(Math.abs(Math.hypot(D.key.x,D.key.y,D.key.z)-1)<1e-9);
 assert(D.snowfall>=0&&D.snowfall<=1&&D.exposure>.16&&D.exposure<=1);
 for(const c of [D.skyColor,D.fog,D.haze,D.sunColor])assert(c.every(v=>v>=0&&v<=1.2));
}
// Twilight colours: dawn warm (red > blue) in the key light, night is cold.
D.set(rise+.1);assert(D.keyColor[0]>D.keyColor[2]*1.5);
D.set(1);assert(D.keyColor[2]>D.keyColor[0]);

// Clock: one game day = Daycycle.length real seconds, wraps and counts days.
D.set(23.5);const days=D.days;
D.advance(D.length/24);near(D.time,.5,1e-9,'wrap');assert.equal(D.days,days+1);
D.paused=true;D.advance(100);near(D.time,.5,1e-9,'paused');D.paused=false;
D.set(-1);near(D.time,23,1e-9,'negative hour');

// Street lamps switch on below ~3–5.5° solar elevation, staggered per lamp.
const lamps=[[0,-4.7],[24,4.7],[48,-4.7],[-24,4.7],[72,4.7],[-48,-4.7]];
D.set(12);assert(lamps.every(([x,z])=>D.lampOn(x,z)===0),'all off at noon');
D.set(1);assert(lamps.every(([x,z])=>D.lampOn(x,z)===1),'all on at night');
for(const [x,z] of lamps){const t=D.lampThreshold(x,z);assert(t>=3&&t<=5.5);}
const thresholds=new Set(lamps.map(([x,z])=>D.lampThreshold(x,z).toFixed(2)));
assert(thresholds.size>3,'photocells are staggered');
D.set(set-.05);assert(D.elevation<1&&lamps.every(([x,z])=>D.lampOn(x,z)>.9),'on at dusk');
D.set(rise+1.2);assert(D.elevation>6&&lamps.every(([x,z])=>D.lampOn(x,z)===0),'off after sunrise');

// Shared uniforms follow the clock.
const u=D.bind(THREE);
D.set(12);
near(u.dayLight.value,1,1e-9,'uniform daylight');
near(u.sunDirection.value.y,D.sun.y,1e-9,'uniform sun');
assert(u.sunLight.value.x>2&&u.skyLight.value.z>u.skyLight.value.x);

// Contact-hardening filter patches the shadow chunk exactly once.
ctx.softenShadows(THREE);ctx.softenShadows(THREE);
const chunk=THREE.ShaderChunk.shadowmap_pars_fragment;
assert.equal(chunk.split('softKeyShadow').length,3);
assert(chunk.includes('if ( shadowRadius > 8.0 )'));
console.log('daycycle ok');
