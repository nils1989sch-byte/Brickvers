// Procedural ambience and effects with WebAudio (no sound files).
export class Audio {
  constructor() { this.ctx = null; this.muted = false; }
  start() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    const ctx = this.ctx;
    this.master = ctx.createGain(); this.master.gain.value = this.muted ? 0 : 0.6; this.master.connect(ctx.destination);
    // noise buffer
    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    let b = 0; for (let i = 0; i < len; i++) { b = b * 0.97 + (Math.random() * 2 - 1) * 0.03; d[i] = b * 6 + (Math.random() * 2 - 1) * 0.15; }
    // wind bed
    const src = ctx.createBufferSource(); src.buffer = this.noise; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0.12;
    src.connect(f); f.connect(this.windGain); this.windGain.connect(this.master); src.start();
    this.windFilter = f;
    // rain bed: bright hiss plus a low patter; muffled under a roof
    const hiss = ctx.createBuffer(1, len, ctx.sampleRate), hd = hiss.getChannelData(0); for (let i = 0; i < len; i++) hd[i] = Math.random() * 2 - 1;
    const rs = ctx.createBufferSource(); rs.buffer = hiss; rs.loop = true;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 500;
    this.rainFilter = ctx.createBiquadFilter(); this.rainFilter.type = 'lowpass'; this.rainFilter.frequency.value = 5200;
    this.rainGain = ctx.createGain(); this.rainGain.gain.value = 0;
    rs.connect(hp); hp.connect(this.rainFilter); this.rainFilter.connect(this.rainGain); this.rainGain.connect(this.master); rs.start();
    this.nextBird = ctx.currentTime + 2;
  }
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.value = m ? 0 : 0.6; }
  weather(rain, wind, inside) {
    this.rainy = rain; this.windy = wind; this.inside = inside;
    if (!this.ctx) return;
    this.rainGain.gain.setTargetAtTime(rain * (inside ? 0.035 : 0.13), this.ctx.currentTime, 0.4);
    this.rainFilter.frequency.setTargetAtTime(inside ? 700 : 5200, this.ctx.currentTime, 0.3);
  }
  // a crack when close, then rolling rumble; arrives after the flash like the real thing
  thunder(delay, power, dist) {
    if (!this.ctx) return;
    const ctx = this.ctx, t0 = ctx.currentTime + delay, out = ctx.createBiquadFilter();
    out.type = 'lowpass'; out.frequency.value = (dist < 600 ? 1500 : 420) * (this.inside ? 0.4 : 1); out.connect(this.master);
    const roll = (at, dur, vol) => { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = this.noise; s.loop = true; s.playbackRate.value = 0.32 + Math.random() * 0.2;
      g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.06 + dist / 6000); g.gain.exponentialRampToValueAtTime(0.0001, at + dur); s.connect(g); g.connect(out); s.start(at, Math.random()); s.stop(at + dur + 0.1); };
    roll(t0, 1.4, 1.1 * power); for (let i = 1; i < 5; i++) roll(t0 + i * (0.35 + Math.random() * 0.4), 1.6 + Math.random() * 1.6, 0.7 * power / i ** 0.6);
  }
  update(t, gust) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    this.windGain.gain.setTargetAtTime((0.06 + gust * 0.12) * Math.min(3.2, this.windy ?? 1) * (this.inside ? 0.35 : 1), ctx.currentTime, 0.5);
    this.windFilter.frequency.setTargetAtTime(300 + gust * 600 + ((this.windy ?? 1) - 1) * 140, ctx.currentTime, 0.5);
    if (ctx.currentTime > this.nextBird) { if (!this.inside && (this.rainy ?? 0) < 0.15 && (this.windy ?? 1) < 2.5 && !this.night) this.bird(); this.nextBird = ctx.currentTime + 2 + Math.random() * 6; }
  }
  tone(freq, dur, type = 'sine', vol = 0.2, slide = 0, delay = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  }
  noiseHit(dur, freq, q = 1, vol = 0.3, type = 'bandpass', sweep = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = 1;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(40, freq + sweep), t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  bird() {
    const base = 2200 + Math.random() * 1800, n = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) this.tone(base + Math.random() * 500, 0.09, 'sine', 0.035, (Math.random() - 0.3) * 900, i * 0.12);
  }
  step(water) { this.noiseHit(0.09, water ? 900 : 1600 + Math.random() * 600, 0.8, water ? 0.12 : 0.07, 'bandpass'); }
  jump() { this.noiseHit(0.12, 900, 0.7, 0.06); }
  land() { this.noiseHit(0.18, 300, 0.7, 0.2, 'lowpass'); }
  cast() { this.noiseHit(0.35, 600, 2, 0.22, 'bandpass', 2400); this.tone(520, 0.25, 'triangle', 0.06, 380); }
  shot(type = 'rifle') {
    const v = 0.9 + Math.random() * 0.2, S = { rifle: [0.42, 750, 0.15, 150], shotgun: [0.75, 520, 0.3, 105], pistol: [0.34, 1000, 0.11, 200] }[type];
    this.noiseHit(0.05, 2800 * v, 0.6, S[0] * 0.48, 'highpass');              // crack
    this.noiseHit(S[2], S[1] * v, 0.7, S[0], 'lowpass', -S[1] * 0.6);         // body
    this.tone(S[3] * v, 0.09, 'square', S[0] * 0.17, -S[3] * 0.63);           // thump
    this.noiseHit(0.45, 1100, 0.4, S[0] * 0.085, 'bandpass', -700);           // tail over the plain
    if (type === 'shotgun') { setTimeout(() => this.noiseHit(0.07, 1300, 2, 0.2), 330); setTimeout(() => this.noiseHit(0.06, 1900, 2, 0.2), 470); } // pump
  }
  swap() { this.noiseHit(0.06, 900, 1.5, 0.14); setTimeout(() => this.noiseHit(0.05, 1700, 2, 0.18), 190); }
  wheel(open) { this.tone(open ? 420 : 760, 0.12, 'sine', 0.05, open ? 420 : -380); }
  tick() { this.tone(1500, 0.025, 'sine', 0.035); }
  reload() {
    if (!this.ctx) return;
    const click = (at, f) => setTimeout(() => { this.noiseHit(0.05, f, 3, 0.25); this.tone(f * 0.3, 0.04, 'square', 0.03); }, at);
    click(120, 1500); click(850, 1100); click(1400, 2100); click(1480, 1500);
  }
  hit() { this.noiseHit(0.2, 400, 1, 0.3, 'lowpass'); this.tone(160, 0.15, 'square', 0.05, -80); }
  heal() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.4, 'sine', 0.06, 0, i * 0.07)); }
  burst() { this.noiseHit(0.7, 200, 0.6, 0.45, 'lowpass', 1200); this.tone(196, 0.6, 'sawtooth', 0.05, -90); }
  root() { this.noiseHit(0.5, 300, 3, 0.2, 'bandpass', -150); }
  hurt() { this.tone(180, 0.2, 'square', 0.06, -90); this.noiseHit(0.15, 500, 1, 0.2); }
  growl(big) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(big ? 80 : 130, t); o.frequency.linearRampToValueAtTime(big ? 60 : 100, t + 0.6);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 22; const lg = ctx.createGain(); lg.gain.value = 18; lfo.connect(lg); lg.connect(o.frequency);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = big ? 500 : 800;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
    o.connect(f); f.connect(g); g.connect(this.master); o.start(t); lfo.start(t); o.stop(t + 0.75); lfo.stop(t + 0.75);
  }
  pickup() { [880, 1175, 1568].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.06, 0, i * 0.06)); }
  quest() { [392, 523, 659, 784].forEach((f, i) => this.tone(f, 0.5, 'triangle', 0.07, 0, i * 0.11)); }
  level() { [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.7, 'triangle', 0.08, 0, i * 0.09)); this.noiseHit(1.2, 3000, 0.5, 0.08, 'highpass'); }
  click() { this.tone(900, 0.05, 'square', 0.03); }
}
