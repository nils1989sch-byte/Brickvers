'use strict';
// DualSense over USB or Bluetooth through the browser's Standard Gamepad layout.
// One snapshot per animation frame, shared by all fixed physics steps.
class DualPad {
 constructor(){
  this.connected=this.active=this.justDisconnected=false;
  this.move={x:0,y:0};
  this.aim={x:0,y:0};
  this.l2=this.r2=0;
  this._device=null;
  this._held=this._hits=this._physical=this._blocked=0;
  this._blurred=this._lost=false;
  // A visibility change can happen without any intervening animation frame.
  const suspend=()=>{
   this.rearm();
   this._blocked=-1;
  };
  globalThis.document?.addEventListener?.('visibilitychange',suspend);
  globalThis.window?.addEventListener?.('blur',()=>{this._blurred=true;suspend();});
  globalThis.window?.addEventListener?.('focus',()=>{this._blurred=false;});
  globalThis.window?.addEventListener?.('gamepaddisconnected',event=>{
   if(this._device&&event.gamepad.index===this._device.index){
    this._lost=true;
    this.rearm();
   }
  });
 }

 down(i){return i>=0&&i<18&&!!(this._held & (1<<i));}
 hit(i){return i>=0&&i<18&&!!(this._hits & (1<<i));}

 // Call on a change of controls (truck, map, backpack, pause). Lock only the
 // inputs that were already held, so another button can still act immediately.
 // keep: movement and aim go on, only buttons are locked.
 rearm(keep=false){
  this._blocked|=keep?this._physical&~(3<<18):this._physical;
  this._hits=this._held=this.l2=this.r2=0;
  if(!keep)this.move.x=this.move.y=this.aim.x=this.aim.y=0;
 }
 deactivate(){
  this.rearm();
  this.active=false;
 }

 _find(){
  let list;
  try{list=globalThis.navigator?.getGamepads?.();}
  catch{return null;} // Permissions Policy can disable Gamepad in an iframe.
  if(!list)return null;
  let candidate=null;
  for(const pad of list){
   if(!pad||pad.connected===false||pad.mapping!=='standard')continue;
   if(this._device){
    if(pad.index===this._device.index&&pad.id===this._device.id)return pad;
   }else{
    if(/DualSense|054c.*(?:0ce6|0df2)/i.test(pad.id))return pad;
    candidate??=pad;
   }
  }
  return candidate;
 }

 _stick(out,x,y,bit){
  if(!Number.isFinite(x)||!Number.isFinite(y))x=y=0;
  const length=Math.hypot(x,y),dead=.14;
  if(length>dead)this._physical|=bit;
  if(length<=dead||(this._blocked&bit)){out.x=out.y=0;return;}
  // Apply the dead zone to the radius, preserving the angle and full travel.
  const gain=Math.min(1,(length-dead)/(1-dead))/length;
  out.x=x*gain;
  out.y=y*gain;
 }

 poll(){
  this.justDisconnected=false;
  if(this._blurred||globalThis.document?.hidden){
   this.rearm();
   this._blocked=-1;
   return;
  }
  const device=this._lost?null:this._find();
  this._lost=false;
  if(!device){
   if(this.connected){
    this.justDisconnected=true;
    this.connected=false;
    this._device=null;
    this.deactivate();
    this._blocked=-1;
   }
   return;
  }
  // Some browsers expose a new object for the same controller every frame.
  this._device=device;
  this._physical=0;
  const {axes=[],buttons=[]}=device;
  this._stick(this.move,axes[0],axes[1],1<<18);
  this._stick(this.aim,axes[2],axes[3],1<<19);
  let held=0;
  for(let i=0;i<18;i++){
   const b=buttons[i],bit=1<<i;
   const pressure=Number.isFinite(b?.value)?Math.min(1,Math.max(0,b.value)):b?.pressed?1:0;
   if(i===6||i===7){
    // Keep fine-grained acceleration separate from the digital fire threshold.
    if(pressure>.035)this._physical|=bit;
    const value=(this._blocked&bit)?0:Math.max(0,(pressure-.035)/.965);
    if(i===6)this.l2=value;
    else this.r2=value;
    const threshold=(this._held&bit) ? .12 : .22;
    if(value>threshold)held|=bit;
   }else if(b?.pressed||pressure>=.5){
    this._physical|=bit;
    held|=bit;
   }
  }
  // Pressing a button to reveal the pad must not enter a car or open a menu.
  if(!this.connected){
   if(this._blocked===0)this.active=true; // its buttons show as soon as it is plugged in
   this._blocked|=this._physical&((1<<18)-1);
  }
  this.connected=true;
  this._blocked&=this._physical;
  if(this._blocked&(1<<6))this.l2=0;
  if(this._blocked&(1<<7))this.r2=0;
  held&=~this._blocked;
  this._hits=held&~this._held;
  this._held=held;
  if(this._physical&~this._blocked)this.active=true;
 }

 rumble(strength=.4,ms=90){
  if(this.quiet||!this.active||this._blurred||globalThis.document?.hidden)return;
  const amount=Math.max(0,Math.min(1,strength));
  try{
   const actuator=this._device?.vibrationActuator;
   actuator?.playEffect?.('dual-rumble',{
    duration:Math.min(500,Math.max(1,ms)),startDelay:0,
    strongMagnitude:amount,weakMagnitude:amount*.65
   })?.catch(()=>{});
  }catch{} // Haptics are optional, even on a connected DualSense.
 }
}
