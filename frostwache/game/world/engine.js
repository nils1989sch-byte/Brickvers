/* Engine, tyres and shore. Loops are generated locally when the shared audio
   context is first available. Every source routes through the game's master. */
class DriveAudio {
  constructor(audio) {
    this.audio=audio;
    this.previousSpeed=0;
    this.time=-1;
    this.gear=0;
  }
  _init(ctx) {
    this.ctx=ctx;
    const hz=12000;
    const loop=(duration,fill,cutoff,pan=0,bus=this.audio.master)=>{
      const buffer=ctx.createBuffer(1, Math.round(hz*duration), hz);
      fill(buffer.getChannelData(0));
      const source=ctx.createBufferSource(), gain=ctx.createGain(), tone=ctx.createBiquadFilter();
      source.buffer=buffer;
      source.loop=true;
      gain.gain.value=0;
      tone.type='lowpass'; tone.frequency.value=cutoff; tone.Q.value=-3;
      source.connect(tone).connect(gain);
      if (pan && ctx.createStereoPanner) {
        const stereo=ctx.createStereoPanner();
        stereo.pan.value=pan;
        gain.connect(stereo).connect(bus);
      } else gain.connect(bus);
      source.start();
      return {rate:source.playbackRate,volume:gain.gain,cutoff:tone.frequency};
    };
    const noise=()=>2*Math.random()-1;
    // 48 combustion impulses per second at idle. Unequal pulse strengths
    // and slight timing differences produce the rumble of an old cross-plane V8.
    this.motor=loop(2,buf=>{
      const pattern=[1,.72,.95,.53,.88,.79,.63,.54];
      for(let j=0;j<96;j++) {
        const i0=Math.round(j*hz/48+12*noise()+9*Math.sin(j/9));
        const strength=pattern[j%8]*(.94+.08*noise());
        for(let i=0;i<720;i++) {
          const t=i/hz;
          const boom=Math.sin(t*419+1.4*(1-Math.exp(-t*400)))*Math.exp(-t*78);
          const sputter=(Math.sin(t*921)*.29+noise()*.3)*Math.exp(-t*157);
          buf[(i0+i+buf.length)%buf.length]+=strength*(boom+sputter);
        }
      }
    },405);
    this.road=loop(1.7,buf=>{
      let crackle=0;
      for(let i=0;i<buf.length;i++) {
        if(Math.random()<.006) crackle=Math.random();
        crackle*=.971;
        buf[i]=noise()*(.34+crackle*.65);
      }
    },1340);
    // Stagger the arrival of breakers across the stereo field.
    this.waves=[-1,1].map(s=>loop(11.45+s*.86,buf=>{
      let wash=0, boom=0;
      for(let i=0;i<buf.length;i++) {
        const t=i/buf.length;
        const swell=Math.max(0, Math.sin(t*Math.PI*6+.53*Math.sin(2*Math.PI*t)));
        const hiss=swell*swell;
        const sample=noise();
        wash+=.27*(sample-wash);
        boom+=.082*(wash-boom);
        const env=Math.min(1,Math.min(t,1-t)*30);
        buf[i]=env*(boom*(.36+.77*swell)+wash*.36*hiss+sample*.075*hiss);
      }
    },2220,s*.64,this.audio.outdoor));
  }
  update(speed,driving,nearWater) {
    const {ctx,master}=this.audio;
    if(!ctx || !master) return;
    if(this.ctx!==ctx) this._init(ctx);
    const now=ctx.currentTime, dt=Math.max(.001,now-this.time);
    if(dt<.026) return;
    this.time=now;
    const v=Math.min(27,Math.abs(speed)), load=driving?Math.min(1,Math.max(0,(v-this.previousSpeed)/dt*.215)):0;
    this.previousSpeed=v;
    if(speed<0) this.gear=0;
    else if(this.gear===0 && v>9.2) this.gear=1;
    else if(this.gear===1 && v>17.8) this.gear=2;
    else if(this.gear===2 && v<15) this.gear=1;
    else if(this.gear===1 && v<7.2) this.gear=0;
    const pitch=1+v*[.211,.119,.078][this.gear]+load*.155;
    this.motor.rate.setTargetAtTime(pitch,now,.135);
    // The recorded engine carries the sound, the made-up one adds the revs.
    const real=this.audio.loop?.('engine',driving?.2+.006*v+.09*load:0,{rate:.62+.2*pitch,glide:.12})?.45:1;
    this.motor.volume.setTargetAtTime(driving?(.096+.002*v+.048*load)*real:0,now,.12);
    this.motor.cutoff.setTargetAtTime(360+v*16+load*392,now,.12);
    this.road.rate.setTargetAtTime(.72+v*.035,now,.072);
    this.road.volume.setTargetAtTime(driving?.125*Math.sqrt(v/26):0,now,.085);
    const sea=Math.max(0,Math.min(1,nearWater))*(driving?.068:.102);
    for(const wave of this.waves) wave.volume.setTargetAtTime(sea,now,.58);
  }
}
