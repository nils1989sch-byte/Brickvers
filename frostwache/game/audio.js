/* Original sound effects. Render each sound into a small mono buffer once.
   The browser handles resampling, variable playback speed and spatial mixing. */
// Recorded one-shots: [takes (0: a single file), loudness, spread of the pitch].
const TAKES = {
  shoot: [0, 0.62, 0.05], pistol: [0, 0.6, 0.05], caw: [3, 0.8, 0.09], flutter: [0, 0.75, 0.12], shotgun: [0, 0.85, 0.04], reload: [0, 0.62, 0.02], blast: [0, 1.15, 0.06],
  step: [5, 0.5, 0.09], floor: [5, 0.42, 0.07], hit: [3, 0.62, 0.12], chop: [2, 0.75, 0.08], grunt: [3, 0.55, 0.05],
  glass: [0, 0.6, 0.08], crash: [0, 1.05, 0.02], skid: [0, 0.75, 0.03], slam: [0, 1.15, 0.02], breaker: [0, 0.9, 0.07],
  lever: [0, 0.95, 0.02], gate: [0, 0.85, 0.03], halt: [0, 0.8, 0], valve: [0, 0.7, 0.04], wade: [4, 0.75, 0.1]
};
// Seamless length of each recorded loop in seconds.
const LOOPS = {winter: 8.5, engine: 5, pound: 7.2, tunnel: 8.4, chase: 47.4, steam: 6, drips: 20, fan: 8};

class GameAudio {
  constructor() {
    this.ctx = null;
    this.muted = this.paused = false;
    this.indoors = false;
    this.board = 0;
    this.clips = new Map();
    this.last = new Map();
  }

  unlock() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context || this.muted) return;
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    let ctx;
    try {
      ctx = this.ctx = new Context({latencyHint: 'interactive'});
    } catch { return; }
    const master = this.master = ctx.createGain();
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.knee.value = 6;
    limiter.ratio.value = 5;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.17;
    master.gain.value = 0;
    master.connect(limiter).connect(ctx.destination);
    // The hall of a long tunnel, faded in by setEcho().
    this.echo = ctx.createGain();
    this.echo.gain.value = 0;
    if (ctx.createConvolver) {
      const room = ctx.createConvolver(), n = Math.round(ctx.sampleRate * 2.6), tail = ctx.createBuffer(2, n, ctx.sampleRate);
      for (let c = 0; c < 2; c++) {
        const d = tail.getChannelData(c);
        let low = 0;
        for (let i = 0; i < n; i++) {
          const t = i / ctx.sampleRate;
          low += (0.5 - 0.42 * Math.min(1, t / 1.6)) * (Math.random() * 2 - 1 - low);
          d[i] = t < 0.018 ? 0 : low * Math.exp(-t * 2.5);
        }
      }
      room.buffer = tail;
      master.connect(this.echo).connect(room).connect(limiter);
    }
    this.loops = new Map();
    // Keep the outside world audible behind closed walls. Close sounds like
    // boots, the latch and voices stay on the unfiltered master.
    this.outdoor = ctx.createGain();
    this.wall = ctx.createBiquadFilter();
    this.wall.type = 'lowpass';
    this.wall.Q.value = -3;
    this.outdoor.connect(this.wall).connect(master);
    this._outdoorMix();
    this._volume();
    ctx.resume().catch(() => {});

    // Slightly different loop lengths keep the breeze moving across the street.
    this.breeze = [this._source('wind1', -0.5, 1, 1, true), this._source('wind2', 0.6, 1, 1, true)];
    this._source('distant', -0.27, 1, 1, true);
    this._decode();
  }

  // Recorded sounds: {name: url}. Fetched at once, decoded with the first press.
  load(files) {
    this.files = files;
    this.records = new Map();
    if (this.ctx) this._decode();
  }

  async _decode() {
    const files = this.files;
    if (!files) return;
    this.files = null;
    await Promise.all(Object.entries(files).map(async ([name, url]) => {
      try {
        const bytes = url.startsWith('data:')
          ? Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), c => c.charCodeAt(0)).buffer
          : await (await fetch(url)).arrayBuffer();
        this.records.set(name, await this.ctx.decodeAudioData(bytes));
      } catch (e) { console.warn('Ton fehlt: ' + name, e); }
    }));
    // The recorded wind takes over; the made-up breeze only moves underneath.
    if (this.records.has('winter')) { const w = this.wind ?? 0; this.wind = undefined; this.setWind(w); }
  }

  // One recorded voice; at most seven at a time. bright: lowpass in Hz (distance),
  // close: in the same room, so no wall in between.
  voice(name, {pan = 0, volume = 1, rate = 1, bright = 9000, close = false} = {}) {
    const buffer = this.records?.get(name), ctx = this.ctx;
    if (!buffer || this.muted || this.paused || volume <= 0.01 || (this.speaking || 0) >= 7) return null;
    const src = ctx.createBufferSource(), tone = ctx.createBiquadFilter(), gain = ctx.createGain();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    tone.type = 'lowpass';
    tone.frequency.value = bright;
    gain.gain.value = Math.min(1.9, volume);
    src.mix = {tone: tone.frequency, gain: gain.gain, pan: null};
    src.connect(tone).connect(gain);
    let end = gain;
    if (ctx.createStereoPanner) {
      end = ctx.createStereoPanner();
      end.pan.value = pan;
      src.mix.pan = end.pan;
      gain.connect(end);
    }
    end.connect(close ? this.master : this.outdoor);
    this.speaking = (this.speaking || 0) + 1;
    src.onended = () => { this.speaking--; end.disconnect(); };
    src.start();
    return src;
  }

  // A recorded loop that keeps running once it was heard: level 0 silent .. 1,
  // rate for engines. Returns false while the recording is missing.
  loop(name, level, {rate = 1, glide = 0.25, out = false} = {}) {
    const ctx = this.ctx, buffer = this.records?.get(name);
    if (!ctx || !buffer) return false;
    let l = this.loops.get(name);
    if (!l) {
      if (!(level > 0.001)) return true;
      const src = ctx.createBufferSource(), gain = ctx.createGain();
      src.buffer = buffer;
      src.loop = true;
      // The file repeats its first and last 0.2 s, so the seam is anywhere.
      src.loopStart = 0.15;
      src.loopEnd = 0.15 + LOOPS[name];
      gain.gain.value = 0;
      src.connect(gain).connect(out ? this.outdoor : this.master);
      src.start(0, 0.15);
      this.loops.set(name, l = {src, gain});
    }
    l.src.playbackRate.setTargetAtTime(rate, ctx.currentTime, 0.12);
    l.gain.gain.setTargetAtTime(level, ctx.currentTime, glide);
    // Music starts from its beginning the next time.
    if (level <= 0 && name === 'chase') { l.src.stop(ctx.currentTime + 5 * glide); this.loops.delete(name); }
    return true;
  }

  // 0 outside .. 1 deep in a tunnel.
  setEcho(value) {
    if (!this.ctx || Math.abs(value - (this._echo ?? 0)) < 0.01) return;
    this._echo = value;
    this.echo.gain.setTargetAtTime(value * 0.85, this.ctx.currentTime, 0.3);
  }

  // The crowd under it all: 0 silent .. 1 in the middle of a horde.
  murmur(level, pan = 0, glide = 0.9) {
    const ctx = this.ctx;
    if (!ctx) return;
    if (!this.mass) {
      const buffer = this.records?.get('crowd');
      if (!buffer || level <= 0) return;
      const src = ctx.createBufferSource(), gain = ctx.createGain(), stereo = ctx.createStereoPanner?.();
      src.buffer = buffer;
      src.loop = true;
      src.loopStart = 0.12;
      src.loopEnd = 0.12 + 29.7;
      gain.gain.value = 0;
      src.connect(gain);
      if (stereo) gain.connect(stereo).connect(this.outdoor);
      else gain.connect(this.outdoor);
      src.start(0, 0.12 + Math.random() * 25);
      this.mass = {gain, stereo};
    }
    this.mass.gain.gain.setTargetAtTime(level, ctx.currentTime, glide);
    this.mass.stereo?.pan.setTargetAtTime(pan, ctx.currentTime, 0.9);
  }

  setMuted(value) {
    this.muted = !!value;
    if (!this.muted) this.unlock();
    this._volume();
  }

  setLevel(value) {
    this.level = value;
    this._volume();
  }

  pause(value) {
    this.paused = !!value;
    // A long recording (the radio message) waits with the game.
    if (this.held) this.held.playbackRate.value = value ? 0 : 1;
    this._volume();
  }

  setIndoors(value) {
    if (this.indoors === !!value) return;
    this.indoors = !!value;
    this._outdoorMix();
  }

  // 0 calm .. 1 snowstorm: louder and slightly higher howl.
  setWind(value) {
    if (!this.ctx || !this.breeze || Math.abs(value - (this.wind ?? -1)) < 0.02) return;
    this.wind = value;
    const real = this.loop('winter', 0.16 + 0.75 * value, {rate: 0.94 + 0.2 * value, glide: 0.8, out: true}) ? 0.3 : 1;
    for (const b of this.breeze) if (b) {
      b.gain.gain.setTargetAtTime((0.7 + 1.9 * value) * real, this.ctx.currentTime, 0.8);
      b.src.playbackRate.setTargetAtTime(0.95 + 0.4 * value, this.ctx.currentTime, 0.8);
    }
  }

  // 0..1 closeness of the nearest fire: a crackling loop, made when first needed.
  fire(level) {
    if (!this.ctx) return;
    if (!this.blaze) {
      if (!(level > 0)) return;
      this.blaze = this._source('burn', 0, 0, 1, true);
      if (!this.blaze) return;
    }
    this.blaze.gain.gain.setTargetAtTime(Math.max(0, level) ** 1.4 * 1.1, this.ctx.currentTime, 0.25);
  }

  _outdoorMix() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.wall.frequency.setTargetAtTime(this.indoors ? 415 : 18000, now, 0.075);
    this.outdoor.gain.setTargetAtTime(this.indoors ? 0.27 : 1, now, 0.14);
  }

  _volume() {
    if (!this.ctx) return;
    this.master.gain.setTargetAtTime(this.muted || this.paused ? 0 : 0.8 * (this.level ?? 1), this.ctx.currentTime, 0.016);
  }

  // Menu sounds bypass the master, which is silent while the game is paused:
  // 'hover' a dry tick, 'click' a low knock with a tick, 'back' the same falling.
  ui(kind) {
    const now = performance.now();
    if (!this.ctx || this.ctx.state !== 'running' || this.muted || now - (this._ui ?? -999) < (kind === 'hover' ? 90 : 40)) return;
    this._ui = now;
    const ctx = this.ctx, t = ctx.currentTime, level = this.level ?? 1;
    const tone = (type, from, to, gain, length, at = 0) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(from, t + at);
      o.frequency.exponentialRampToValueAtTime(to, t + at + length);
      g.gain.setValueAtTime(0.0001, t + at);
      g.gain.exponentialRampToValueAtTime(gain * level + 0.0001, t + at + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, t + at + length);
      o.connect(g).connect(ctx.destination);
      o.start(t + at);
      o.stop(t + at + length + 0.02);
    };
    if (kind === 'wave') {
      // The map opens: a soft swell that runs outwards in rings.
      tone('sine', 170, 330, 0.1, 0.55);
      for (let i = 0; i < 4; i++) tone('sine', 560 + i * 120, 530 + i * 120, 0.032 / (i + 1), 0.7, 0.1 + i * 0.17);
      return;
    }
    if (kind === 'hover') { tone('triangle', 1500, 900, 0.045, 0.035); return; }
    tone('sine', kind === 'back' ? 150 : 210, kind === 'back' ? 60 : 85, 0.32, 0.16);
    tone('triangle', kind === 'back' ? 1100 : 1900, 700, 0.07, 0.045);
    if (kind !== 'back') tone('sine', 520, 500, 0.035, 0.22, 0.02);
  }

  play(name, pan = 0, volume = 1) {
    if (this.muted || this.paused || !this.ctx || volume <= 0) return;
    const now = this.ctx.currentTime;
    const interval = {growl: 0.41, step: 0.095, floor: 0.095, wade: 0.14, door: 0.43, hit: 0.036, empty: 0.14, hurt: 0.14, grunt: 0.9}[name] || 0.022;
    if (now - (this.last.get(name) ?? -1) < interval) return;
    this.last.set(name, now);
    // The recorded voices replace the made-up growl once they are loaded.
    if (name === 'growl' && this.records?.size) {
      const all = ['moan', 'groan', 'snarl', 'wail'];
      this.voice(all[Math.floor(Math.random() * 4)], {pan, volume: volume * (typeof Voices !== 'undefined' ? Voices.level : 1), rate: 0.78 + 0.4 * Math.random(), bright: 1200 + 6000 * volume});
      return;
    }
    const variation = {shoot: 0.07, reload: 0.01, step: 0.21, floor: 0.11, door: 0.06, growl: 0.26}[name] ?? 0.09;
    // Recorded sounds first: another take than the last one, never quite alike.
    const set = TAKES[name];
    if (set && this.records?.has(set[0] ? name + 1 : name)) {
      let key = name;
      if (set[0]) {
        const n = 1 + (((this._take ||= {})[name] ?? 0) + Math.floor(Math.random() * (set[0] - 1))) % set[0];
        this._take[name] = n;
        key += n;
      }
      this._emit(this.records.get(key), pan, volume * set[1], 1 + set[2] * (Math.random() * 2 - 1));
      return;
    }
    this._source(name, pan, volume, 1 + variation * (Math.random() * 2 - 1));
  }

  _emit(buffer, pan, volume, rate, loop = false) {
    const ctx = this.ctx, src = ctx.createBufferSource(), gain = ctx.createGain(), bus = loop ? this.outdoor : this.master;
    src.buffer = buffer;
    src.playbackRate.value = rate;
    src.loop = loop;
    gain.gain.value = Math.min(1.5, volume);
    src.connect(gain);
    if (ctx.createStereoPanner && pan) {
      const stereo = ctx.createStereoPanner();
      stereo.pan.value = Math.max(-1, Math.min(1, pan));
      gain.connect(stereo).connect(bus);
    } else gain.connect(bus);
    src.start();
    return {src, gain};
  }

  _source(name, pan, volume, rate, loop = false) {
    const ctx = this.ctx;
    // Alternate board resonances without allocating fresh buffers every step.
    let key = name;
    if (name === 'floor') {
      this.board = (this.board + 1 + Math.floor(Math.random() * 3)) % 4;
      key += this.board;
    }
    if (!this.clips.has(key)) this.clips.set(key, this._render(name, this.board));
    const buffer = this.clips.get(key);
    if (!buffer) return;
    return this._emit(buffer, pan, volume, rate, loop);
  }

  _render(name, board = 0) {
    const hz = (name.startsWith('wind') || name === 'distant') ? 12000 : 24000;
    const tau = Math.PI * 2, rand = () => Math.random() * 2 - 1;
    const seconds = {
      wind1: 6.7, wind2: 8.3, distant: 19.8,
      shoot: 0.87, hush: 0.3, alarm: 0.9, shotgun: 1.25, empty: 0.13, reload: 1.4, step: 0.3, floor: 0.36, door: 0.94, growl: 1.24,
      hit: 0.32, swing: 0.4, chop: 0.5, hurt: 0.6, dodge: 0.56, pickup: 0.39,
      pound: 0.42, gnaw: 0.6, caw: 0.55, flutter: 1.1, snort: 0.4, glass: 0.7, ignite: 0.9, toss: 0.3, pin: 0.22, burn: 3.1, ice: 1.9, blast: 2.3, wave: 1.16, win: 1.65, loss: 2.4
    }[name];
    if (!seconds) return null;
    const buffer = this.ctx.createBuffer(1, Math.ceil(hz * seconds), hz);
    const out = buffer.getChannelData(0);

    // Damped resonances for air, cloth, metal and vocal formants.
    function band(start, duration, freq, q, power, attack = 0.001, decay = 5, input) {
      const w = tau * freq / hz, a = Math.sin(w) / (2 * q);
      const b = a / (1 + a), p = 2 * Math.cos(w) / (1 + a), r = (a - 1) / (1 + a);
      const begin = Math.round(start * hz), n = Math.round(duration * hz);
      let y1 = 0, y2 = 0, x1 = 0, x2 = 0;
      let env = power, fall = Math.exp(-decay / n);
      for (let i = 0; i < n && i + begin < out.length; i++) {
        const x = input ? input[i] : rand();
        const y = b * (x - x2) + p * y1 + r * y2;
        x2 = x1; x1 = x; y2 = y1; y1 = y;
        out[begin + i] += y * env * Math.min(1, i / (attack * hz), (n - i) / 180);
        env *= fall;
      }
    }

    function thump(start, duration, first, last, power, decay = 6) {
      const n = Math.round(duration * hz), begin = Math.round(start * hz);
      const fall = Math.exp(-decay / n), sweep = Math.exp(-8 / n);
      let phase = 0, f = first - last;
      for (let i = 0; i < n && i + begin < out.length; i++) {
        phase += tau * (f + last) / hz;
        out[i + begin] += power * Math.sin(phase) * Math.min(1, i / 30, (n - i) / 120);
        power *= fall;
        f *= sweep;
      }
    }

    function bolt(at, strength) {
      band(at, 0.055, 3180, 1.8, strength);
      band(at + 0.013, 0.074, 1500, 3.2, strength * 1.25);
      thump(at, 0.06, 720, 440, strength * 0.22);
      thump(at + 0.014, 0.097, 2670, 2640, strength * 0.07);
    }

    function wood(at, pitch, strength) {
      thump(at, 0.14, pitch * 1.71, pitch, strength * 0.13);
      band(at, 0.22, pitch * 1.37, 1.58, strength * 0.81, 0.003);
      band(at, 0.107, pitch * 3.73, 2.15, strength * 0.47);
      band(at, 0.055, 1210, 1.9, strength * 0.25);
    }

    // A sticking hinge or plank releases a succession of uneven impulses.
    function creak(start, duration, pitch, strength) {
      const impulses = new Float32Array(Math.round(duration * hz));
      let phase = 0, slip = 0;
      for (let i = 0; i < impulses.length; i++) {
        const u = i / impulses.length;
        slip = 0.986 * slip + 0.019 * rand();
        phase += pitch * (1.13 - 0.53 * u + 0.103 * Math.sin(13 * u) + slip) / hz;
        phase -= Math.floor(phase);
        impulses[i] = Math.exp(-14 * phase) * Math.sin(Math.PI * u) *
          (0.65 + 0.3 * Math.sin(19 * u) + 0.17 * Math.cos(61 * u) + 0.28 * rand());
      }
      band(start, duration, 483, 3.9, strength, 0.004, 0.24, impulses);
      band(start, duration, 1140, 5.2, strength * 0.5, 0.004, 0.51, impulses);
    }

    function roomTail() {
      const dry = out.slice();
      for (const [delay, level] of [[0.013, 0.26], [0.029, -0.17], [0.052, 0.105], [0.084, 0.058]]) {
        const shift = Math.round(delay * hz);
        let reflection = 0;
        for (let i = shift; i < out.length; i++) {
          reflection += 0.31 * (dry[i - shift] - reflection);
          out[i] += level * reflection;
        }
      }
    }

    function voice(length, start, pitch, strength) {
      const throat = new Float32Array(Math.round(length * hz));
      let phase = 0, jitter = 0;
      for (let i = 0; i < throat.length; i++) {
        const t = i / hz, u = t / length;
        jitter = jitter * 0.994 + 0.005 * rand();
        phase += pitch * (1.14 - 0.4 * u + 0.12 * Math.sin(18 * t) + jitter) / hz;
        phase -= Math.floor(phase);
        throat[i] = (Math.sin(tau * phase) * Math.exp(-phase * 5) * 4 + rand() * 0.23) *
          Math.sin(Math.PI * u) * (0.8 + 0.22 * Math.sin(163 * t) + jitter);
      }
      band(start, length, 250, 1.4, strength, 0.01, 0.9, throat);
      band(start, length, 582, 3, strength * 1.25, 0.01, 0.8, throat);
      band(start, length, 1290, 4, strength * 0.74, 0.01, 0.8, throat);
      band(start, length, 2900, 2, strength * 0.32, 0.01, 0.8, throat);
    }

    switch (name) {
      case 'wind1':
      case 'wind2': {
        const low = name === 'wind1';
        band(0, seconds, low ? 166 : 285, 0.66, 0.105, 0.25, 0);
        band(0, seconds, low ? 491 : 679, 7, 0.05, 0.25, 0);
        band(0, seconds, 1360, 0.87, 0.013, 0.25, 0);
        for (let i = 0; i < out.length; i++) {
          const t = i / hz;
          out[i] *= Math.min(1, (seconds - t) * 4) *
            (0.55 + 0.23 * Math.sin(t * 1.76) + 0.16 * Math.sin(t * 3.3) + 0.057 * Math.sin(5.4 * t));
        }
        break;
      }
      case 'distant':
        band(3.2, 2.2, 98, 1.4, 0.42, 0.061);
        band(3.32, 1.7, 370, 1.5, 0.13, 0.1);
        band(4.1, 1, 210, 1.1, 0.17, 0.08);
        band(13.4, 2.7, 790, 26, 0.105, 0.65, 2.2);
        band(14.1, 2, 530, 19, 0.108, 0.57, 2.6);
        break;
      case 'pistol':
      case 'shoot':
        // Powder crack, pressure wave and scattered reflections off concrete.
        band(0, 0.056, 3620, 0.68, 0.84, 0.0004);
        band(0.002, 0.19, 930, 0.66, 1.14);
        band(0.003, 0.31, 188, 0.78, 1.82);
        thump(0, 0.18, 186, 59, 0.44);
        bolt(0.051, 0.24);
        for (const [t, power] of [[0.071, 0.5], [0.151, 0.27], [0.272, 0.14]]) {
          band(t, 0.29, 1360, 0.77, power * 0.48, 0.006);
          band(t, 0.58, 340, 0.72, power, 0.01);
        }
        break;
      case 'shotgun':
        // Deeper and longer than the rifle, then the pump goes back and forth.
        band(0, 0.07, 2700, 0.6, 1.0, 0.0004);
        band(0.002, 0.26, 620, 0.6, 1.5);
        band(0.003, 0.42, 128, 0.75, 2.3);
        thump(0, 0.26, 142, 38, 0.62);
        for (const [t, power] of [[0.09, 0.55], [0.2, 0.3], [0.34, 0.16]]) band(t, 0.6, 290, 0.7, power, 0.01);
        bolt(0.36, 0.4);
        bolt(0.5, 0.5);
        break;
      case 'empty': bolt(0, 0.47); break;
      case 'reload':
        bolt(0, 0.41);
        band(0.086, 0.33, 1760, 1.2, 0.32, 0.048);
        band(0.24, 0.5, 590, 0.89, 0.29, 0.12, 2.3);
        bolt(0.61, 0.44);
        thump(0.644, 0.14, 288, 120, 0.23);
        band(0.91, 0.19, 2670, 1.7, 0.41, 0.05);
        bolt(0.96, 0.35);
        bolt(1.105, 0.6);
        band(1.105, 0.22, 560, 2.1, 0.6);
        break;
      case 'step':
        band(0, 0.23, 170, 0.74, 0.84, 0.009);
        band(0.011, 0.24, 1880, 0.87, 0.17, 0.03, 3.7);
        // Snow grains compact and break in quick, uneven clusters.
        for (let i = 0; i < 29; i++) {
          const t = Math.random() ** 1.4 * 0.19;
          band(t, 0.012 + Math.random() * 0.022, 2630 + rand() * 1590, 1.75, 0.18 - t * 0.6);
        }
        break;
      case 'floor': {
        const pitch = [89, 107, 128, 99][board];
        // Heel, then the softer roll onto the ball of the foot.
        wood(0, pitch, 0.9);
        wood(0.048 + board * 0.006, pitch * 1.14, 0.46);
        band(0.015, 0.142, 2230, 1.2, 0.093, 0.016, 4.1);
        if (board === 2) creak(0.065, 0.188, 171, 0.44);
        roomTail();
        break;
      }
      case 'door':
        // Brass latch, the hinge under load, then the door meeting its frame.
        bolt(0, 0.32);
        wood(0.042, 127, 0.69);
        creak(0.071, 0.431, 143, 1.19);
        band(0.216, 0.37, 246, 0.75, 0.27, 0.12, 1.64);
        wood(0.541, 78, 1.62);
        thump(0.556, 0.291, 89, 46, 0.096);
        bolt(0.564, 0.29);
        roomTail();
        break;
      case 'growl':
        voice(1.09, 0, 77, 0.24);
        band(0.79, 0.43, 819, 1, 0.29, 0.08);
        break;
      case 'hit':
        band(0, 0.15, 780, 0.58, 0.67);
        band(0.013, 0.23, 250, 0.82, 0.77);
        thump(0.003, 0.114, 281, 77, 0.29);
        band(0.023, 0.16, 2750, 1.1, 0.26);
        break;
      case 'swing': // the blade through the air
        band(0.02, 0.34, 520, 0.9, 0.85, 0.15, 5.5);
        band(0.08, 0.24, 1500, 1.1, 0.5, 0.1, 6);
        break;
      case 'chop': // edge, bone, then something wet
        band(0, 0.05, 3400, 0.8, 0.8, 0.0004);
        thump(0, 0.2, 170, 52, 0.7);
        band(0.006, 0.14, 640, 0.7, 1.1);
        band(0.05, 0.34, 330, 1.1, 0.7, 0.03);
        band(0.09, 0.22, 1250, 1.4, 0.25, 0.04);
        break;
      case 'hurt':
        thump(0, 0.4, 136, 43, 0.47);
        band(0, 0.21, 587, 0.75, 0.79);
        voice(0.39, 0.012, 144, 0.34);
        break;
      case 'pound': // a fist on a big pane: the flat blow, the glass that hums
        thump(0, 0.19, 148, 58, 0.62);
        band(0, 0.09, 620, 1.1, 0.5);
        band(0.012, 0.34, 212, 9, 0.42, 0.003, 4);
        band(0.02, 0.22, 2750, 7, 0.09, 0.002, 6);
        break;
      case 'gnaw': // wet, tearing
        for (const [at, f, p] of [[0, 540, 0.42], [0.09, 1150, 0.2], [0.2, 420, 0.5], [0.31, 1500, 0.17], [0.36, 610, 0.34], [0.47, 880, 0.2]])
          band(at + Math.random() * 0.02, 0.085, f, 1.6, p, 0.012, 3.2);
        break;
      case 'caw': { // two hoarse syllables of a crow
        const f0 = 430 + Math.random() * 90;
        for (const [at, len, p] of [[0, 0.21, 1], [0.27, 0.24, 0.85]]) {
          const n = Math.round(len * hz), src = new Float32Array(n);
          let phase = 0;
          for (let i = 0; i < n; i++) {
            const u = i / n;
            phase += f0 * (1.12 - 0.3 * u + 0.05 * rand()) / hz;
            phase -= Math.floor(phase);
            src[i] = (Math.exp(-5 * phase) - 0.2) * (0.7 + 0.5 * rand()) * Math.sin(Math.PI * Math.min(1, u * 1.15));
          }
          band(at, len, 1250, 2.6, 0.9 * p, 0.01, 0.6, src);
          band(at, len, 1900, 3.4, 0.6 * p, 0.01, 0.8, src);
          band(at, len, 620, 2, 0.35 * p, 0.01, 0.6, src);
        }
        break;
      }
      case 'flutter': // wings of a startled flock
        for (let i = 0; i < 26; i++) band(i * 0.036 + Math.random() * 0.03, 0.045, 520 + Math.random() * 700, 0.9, 0.5 * (1 - i / 30), 0.008, 3);
        break;
      case 'snort': // alarm of a deer
        band(0, 0.3, 1500, 0.8, 0.6, 0.012, 5);
        band(0, 0.18, 640, 1.4, 0.45, 0.01, 5);
        break;
      case 'glass':
        band(0, 0.05, 5200, 0.8, 0.9, 0.0004);
        for (let i = 0; i < 26; i++) {
          const t = Math.random() ** 1.7 * 0.5;
          thump(t, 0.03 + Math.random() * 0.09, 3200 + Math.random() * 5200, 3000 + Math.random() * 4000, 0.16 * (1 - t));
        }
        band(0.01, 0.3, 3900, 1.4, 0.3);
        break;
      case 'ignite':
        // Fuel catching: a soft push of air that swells and rolls away.
        thump(0, 0.5, 96, 38, 0.5);
        band(0, 0.85, 210, 0.7, 1.5, 0.09, 3.2);
        band(0.04, 0.6, 900, 0.7, 0.45, 0.07, 3.6);
        break;
      case 'toss':
        band(0, 0.28, 900, 0.8, 0.5, 0.07, 3);
        break;
      case 'hush':
        // Rifle through the home-made silencer: a dry cough and the bolt.
        band(0, 0.11, 520, 0.7, 0.62, 0.001, 7);
        band(0, 0.2, 1700, 0.6, 0.16, 0.002, 6);
        thump(0, 0.07, 190, 80, 0.3);
        bolt(0.05, 0.16);
        break;
      case 'alarm':
        // Car horn: two reedy notes a third apart, short and even.
        for (const [at, len] of [[0, 0.42]])
          for (const [f, p] of [[415, 0.17], [523, 0.15]])
            for (const [h, k] of [[1, 1], [2, 0.55], [3, 0.5], [4, 0.25], [5, 0.22]]) thump(at, len, f * h, f * h * 0.997, p * k, 0.5);
        break;
      case 'pin':
        thump(0, 0.05, 3400, 3300, 0.2);
        bolt(0.03, 0.2);
        thump(0.09, 0.12, 5100, 5000, 0.08);
        break;
      case 'burn': {
        // Loop: a low roar under irregular crackling, joined end to start.
        band(0, seconds, 150, 0.6, 0.34, 0.001, 0);
        band(0, seconds, 520, 0.7, 0.09, 0.001, 0);
        for (let i = 0; i < 74; i++) {
          const t = Math.random() * (seconds - 0.1), p = Math.random() ** 3;
          band(t, 0.006 + 0.03 * p, 1400 + Math.random() * 3600, 1.3, 0.12 + 0.8 * p, 0.0005);
        }
        for (let i = 0; i < 2400; i++) {
          const k = i / 2400, e = out.length - 2400 + i;
          out[e] = out[e] * (1 - k) + out[i] * k;
        }
        break;
      }
      case 'dodge':
        band(0, 0.55, 348, 0.78, 1.15, 0.11, 3.8);
        band(0.06, 0.39, 1650, 0.85, 0.29, 0.065);
        band(0.261, 0.29, 715, 0.93, 0.33, 0.028);
        break;
      case 'blast':
        thump(0, 1.5, 120, 27, 0.95, 3.2);
        band(0, 0.16, 1700, 0.5, 1.2);
        band(0.01, 0.9, 320, 0.6, 1.25, 0.004, 3.4);
        band(0.08, 2.1, 110, 0.7, 1.3, 0.03, 2.6);
        band(0.3, 1.2, 2300, 0.8, 0.16, 0.05);
        break;
      case 'ice':
        // Lake ice under load: a sharp report, then a falling whistle through the sheet.
        band(0, 0.09, 3100, 0.7, 0.8);
        band(0.004, 0.2, 940, 1.1, 0.75);
        thump(0, 0.5, 210, 41, 0.5);
        thump(0.05, 1.1, 1450, 190, 0.12, 3.4);
        band(0.16, 0.12, 2300, 1.3, 0.42);
        band(0.42, 0.1, 2700, 1.2, 0.26);
        band(0.2, 1.6, 170, 1.1, 0.7, 0.05);
        break;
      case 'pickup':
        bolt(0, 0.27);
        thump(0.029, 0.18, 770, 1110, 0.095);
        band(0.074, 0.28, 2650, 11, 0.21, 0.027);
        break;
      case 'wave':
      case 'win':
        // Brief radio squelch and a single transceiver chirp.
        band(0, 0.31, 2160, 1.24, 0.39, 0.02);
        thump(0.073, 0.28, 1187, 1185, 0.093, 2.7);
        band(0.093, 0.78, 1170, 17, 0.21, 0.07);
        band(0.17, 0.83, 163, 1.28, 0.85, 0.03);
        if (name === 'win') {
          band(0.31, 1.3, 780, 0.82, 0.43, 0.29, 3.4);
          bolt(1.06, 0.28);
        }
        break;
      case 'loss':
        thump(0, 1.63, 124, 36, 0.48, 4.5);
        band(0, 2.4, 141, 0.85, 1.3, 0.027);
        band(0, 1.78, 652, 0.91, 0.6, 0.011);
        break;
    }
    return buffer;
  }
}
