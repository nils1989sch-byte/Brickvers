'use strict';
// Standalone Gamepad API regression test. Run with node tests/dualpad.cjs.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync(require.resolve('../game/world/gamepad.js'),'utf8');
const events={};
const addEventListener=(type,listener)=>{events[type]=listener;};
const document={hidden:false,addEventListener},window={addEventListener};
let slots=[];
// Return new objects to cover implementations without stable object identity.
const navigator={getGamepads:()=>slots.map(p=>p&&{...p})};
const pad=vm.runInNewContext(source+'\nnew DualPad()', {navigator,window,document});
const device={
 index:2,connected:true,mapping:'standard',
 id:'Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)',
 axes:[0,0,0,0],buttons:Array.from({length:18},()=>({pressed:false,value:0}))
};
const sample=()=>pad.poll();
const press=(i,value)=>{device.buttons[i]={pressed:value>=.5,value};sample();};
const sticks=(x=0,y=0,u=0,v=0)=>{device.axes=[x,y,u,v];sample();};
const near=(x,y)=>assert(Math.abs(x-y)<1e-8,`${x} should equal ${y}`);

sample();
assert(!pad.connected&&!pad.active&&!pad.justDisconnected);
slots=[null,{...device,index:1,mapping:''},null];
sample();
assert(!pad.connected);
slots[0]={...device,index:0,id:'Other gamepad',axes:[1,1,1,1],buttons:[]};
slots[2]=device;
press(9,1);
assert(pad.connected&&pad.active&&!pad.down(9)&&!pad.hit(9));
sample();
assert(!pad.down(9));
press(9,0);
press(9,1);
assert(pad.hit(9)&&pad.down(9));
sample();
assert(!pad.hit(9)&&pad.down(9));
press(9,0);
assert(!pad.down(9));

pad.deactivate();
sticks(.06,-.09,.12,.02);
assert(!pad.active);
near(pad.move.x,0);
near(pad.aim.x,0);
// Linear radius after removing the 14% dead zone, independent of direction.
for(const angle of [0,Math.PI/4,.7,1.9,-2.8]){
 for(const r of [.01,.1,.25,.5,.75,.9,1]){
  const length=.14+r*.86,x=Math.cos(angle),y=Math.sin(angle);
  sticks(x*length,y*length,-y*length,x*length);
  near(pad.move.x,x*r);near(pad.move.y,y*r);
  near(pad.aim.x,-y*r);near(pad.aim.y,x*r);
  assert(pad.active);
 }
}
sticks(1,1,NaN,Infinity);
near(pad.move.x,Math.SQRT1_2);near(pad.move.y,Math.SQRT1_2);
near(pad.aim.x,0);near(pad.aim.y,0);
sticks();
assert(pad.active);
press(6,.03);near(pad.l2,0);
press(6,.5175);near(pad.l2,.5);
press(7,1);near(pad.r2,1);
assert(pad.down(6)&&pad.down(7)&&pad.hit(7));
press(7,.2);assert(pad.down(7)&&!pad.hit(7));
press(7,.1);assert(!pad.down(7)&&pad.r2>0);
press(7,1);
sticks(-1,0,0,1);
pad.rearm();
sample();
assert(pad.active&&!pad.down(7)&&!pad.l2&&!pad.r2&&!pad.move.x&&!pad.aim.y);
press(0,1);
assert(pad.hit(0)&&!pad.hit(7));
pad.deactivate();
sample();
assert(!pad.active&&!pad.down(0)&&!pad.move.x);
press(6,0);press(7,0);press(0,0);sticks();
assert(!pad.active);
press(7,.72);
assert(pad.active&&pad.hit(7));

// Both a hidden tab with no polls and a blurred window with polls.
document.hidden=true;events.visibilitychange();
assert(!pad.down(7)&&!pad.r2);
device.buttons[0]={pressed:true,value:1};
document.hidden=false;events.visibilitychange();sample();
assert(!pad.down(7)&&!pad.r2&&!pad.hit(0));
press(0,0);press(7,0);
events.blur();
sticks(0,-1);
press(17,1);
assert(!pad.down(17)&&!pad.move.y);
events.focus();sample();
assert(!pad.hit(17)&&!pad.move.y);
press(17,0);sticks();press(17,1);
assert(pad.hit(17));
let pulse;
device.vibrationActuator={playEffect:(type,options)=>{pulse={type,...options};return Promise.resolve();}};
sample();pad.rumble(.45,75);
assert.equal(pulse.type,'dual-rumble');
assert.equal(pulse.strongMagnitude,.45);
assert.equal(pulse.duration,75);
device.vibrationActuator={playEffect:()=>{throw new Error('Unsupported');}};
sample();assert.doesNotThrow(()=>pad.rumble());

slots=[null,null,null];
sample();
assert(pad.justDisconnected&&!pad.connected&&!pad.active&&!pad.down(17));
sample();assert(!pad.justDisconnected);
slots[2]=device;
sticks(.92,0);
assert(pad.connected&&!pad.down(17)&&!pad.move.x);
sticks();press(17,0);press(17,1);
assert(pad.hit(17)&&pad.active);
events.gamepaddisconnected({gamepad:device});sample();
assert(pad.justDisconnected&&!pad.down(17));
sample();assert(pad.connected&&!pad.down(17));
navigator.getGamepads=()=>{throw new Error('Gamepad blocked');};
sample();
assert(pad.justDisconnected&&!pad.connected&&!pad.active);
delete navigator.getGamepads;sample();
assert(!pad.justDisconnected&&!pad.connected);
console.log('DualPad mapping, continuous stick and trigger input, focus, haptics and reconnect passed.');
