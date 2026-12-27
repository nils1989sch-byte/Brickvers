// Weather: fog, rain, storm and thunderstorms. It blends a handful of numbers (cloud cover, fog,
// wind, rain, darkness); sky, light, grass, water and sound read them. Rain is one instanced draw
// call that wraps around the viewer and stays out of enterable buildings.
import * as THREE from 'three';
import { GLOBAL } from './shared.js';

//            clouds  dark  fog density  wind  rain  thunder
const KINDS = {
  clear:   { cover: 0,    dark: 0,    fog: 0.00052, wind: 1,   rain: 0,    bolt: 0, name: '' },
  cloudy:  { cover: 0.12, dark: 0.22, fog: 0.0008,  wind: 1.4, rain: 0,    bolt: 0, name: 'Wolkig' },
  fog:     { cover: 0.1,  dark: 0.15, fog: 0.0135,  wind: 0.4, rain: 0,    bolt: 0, name: 'Nebel' },
  rain:    { cover: 0.27, dark: 0.55, fog: 0.0017,  wind: 1.7, rain: 0.6,  bolt: 0, name: 'Regen' },
  storm:   { cover: 0.24, dark: 0.5,  fog: 0.0021,  wind: 4.2, rain: 0.3,  bolt: 0, name: 'Sturm' },
  thunder: { cover: 0.34, dark: 0.82, fog: 0.0018,  wind: 3.0, rain: 1,    bolt: 1, name: 'Gewitter' },
};
// what tends to follow what
const NEXT = {
  clear: ['cloudy', 'cloudy', 'fog', 'clear'], cloudy: ['clear', 'rain', 'rain', 'storm', 'thunder'], fog: ['clear', 'clear', 'cloudy'],
  rain: ['cloudy', 'thunder', 'fog', 'storm'], storm: ['thunder', 'rain', 'cloudy'], thunder: ['rain', 'cloudy'],
};
const KEYS = ['cover', 'dark', 'fog', 'wind', 'rain', 'bolt'];
export const WEATHER_KINDS = Object.keys(KINDS);
export const WIND_DIR = new THREE.Vector2(0.87, 0.49);
const BOX = new THREE.Vector3(34, 26, 34);

export class Weather {
  constructor(scene, { drops = 9000, audio, fx, groundAt, waterLevel, calm = false }) {
    this.scene = scene; this.audio = audio; this.fx = fx; this.groundAt = groundAt; this.waterLevel = waterLevel;
    this.mode = 'auto'; this.kind = 'clear'; this.left = 150; this.calm = calm; // calm: no flicker (reduced motion)
    this.now = { ...KINDS.clear }; this.wet = 0; this.flash = 0; this.nextBolt = 4; this.pulses = [];
    this.dir = new THREE.Vector3(0, 0.3, 1);
    this.buildRain(drops); this.buildBolt();
  }
  static label(k) { return KINDS[k].name || 'Klar'; }
  get name() { return KINDS[this.kind].name; }

  buildRain(n) {
    const g = new THREE.InstancedBufferGeometry(), seed = new Float32Array(n * 4);
    for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4)); g.instanceCount = 0;
    this.drops = n;
    this.rainU = { uAt: { value: new THREE.Vector3() }, uFall: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3(0, -20, 0) }, uBox: { value: BOX }, uShelter: GLOBAL.uShelter, uCol: { value: new THREE.Color() }, uPx: { value: 0.002 }, uLen: { value: 0.05 } };
    const m = new THREE.ShaderMaterial({ uniforms: this.rainU, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */`
        attribute vec4 aSeed; uniform vec3 uAt, uFall, uVel, uBox; uniform vec4 uShelter; uniform float uPx, uLen; varying float vA;
        void main(){
          vec3 p = aSeed.xyz * uBox + uFall * (0.85 + 0.3 * aSeed.w);
          p = uAt + mod(p - uAt + uBox * 0.5, uBox) - uBox * 0.5;
          vec3 v = normalize(uVel), c = cameraPosition - p; float d = length(c);
          vec3 s = normalize(cross(v, c));
          vec3 w = p + v * position.y * length(uVel) * uLen + s * position.x * max(0.006, d * uPx);
          vec3 q = abs(p - uAt) / (uBox * 0.5);
          vA = (1.0 - smoothstep(0.75, 1.0, max(q.x, q.z))) * smoothstep(0.5, 1.6, d) * (0.45 + 0.55 * aSeed.w) * (1.0 - 0.6 * position.y);
          bool dry = length(p.xz - uShelter.xy) < uShelter.z && p.y < uShelter.w;
          gl_Position = dry ? vec4(0.0, 0.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: `uniform vec3 uCol; varying float vA; void main(){ gl_FragColor = vec4(uCol, vA * 0.42); }` });
    this.rain = new THREE.Mesh(g, m); this.rain.frustumCulled = false; this.rain.renderOrder = 60; this.rain.visible = false; this.scene.add(this.rain);
  }

  buildBolt() {
    this.boltGeo = new THREE.BufferGeometry();
    this.boltGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(900 * 3), 3));
    this.boltMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 7, 10), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.bolt = new THREE.Mesh(this.boltGeo, this.boltMat); this.bolt.frustumCulled = false; this.bolt.visible = false; this.bolt.renderOrder = 55; this.scene.add(this.bolt);
  }

  // jagged ribbon from the cloud base to the ground, with a few side branches
  strike(at) {
    const a = Math.random() * 6.283, dist = 260 + Math.random() * 1500, x = at.x + Math.cos(a) * dist, z = at.z + Math.sin(a) * dist, y0 = this.groundAt(x, z);
    const P = this.boltGeo.attributes.position; let n = 0;
    const sx = -Math.sin(a), sz = Math.cos(a); // ribbons face the viewer
    const line = (px, py, pz, ex, ey, ez, steps, w, rough) => {
      let cx = px, cy = py, cz = pz; const nodes = [];
      for (let i = 1; i <= steps && n < 890; i++) {
        const k = i / steps, j = i === steps ? 0 : rough, o = (Math.random() - 0.5) * j;
        const tx = px + (ex - px) * k + sx * o, ty = py + (ey - py) * k + (Math.random() - 0.5) * j * 0.4, tz = pz + (ez - pz) * k + sz * o, W = w * (1 - k * 0.5);
        for (const [vx, vy, vz, s] of [[cx, cy, cz, -1], [cx, cy, cz, 1], [tx, ty, tz, 1], [cx, cy, cz, -1], [tx, ty, tz, 1], [tx, ty, tz, -1]]) P.setXYZ(n++, vx + sx * s * W, vy, vz + sz * s * W);
        cx = tx; cy = ty; cz = tz; nodes.push([cx, cy, cz]);
      }
      return nodes;
    };
    const W = Math.max(0.9, dist * 0.0021), main = line(x + (Math.random() - 0.5) * 260, y0 + 900, z, x, y0, z, 26, W, 70);
    for (let b = 0; b < 5; b++) { const q = main[4 + Math.floor(Math.random() * 15)], o = (Math.random() - 0.5) * 420; line(q[0], q[1], q[2], q[0] + sx * o, Math.max(y0, q[1] - 120 - Math.random() * 260), q[2] + sz * o, 9, W * 0.45, 42); }
    this.boltGeo.setDrawRange(0, n); P.needsUpdate = true;
    this.dir.set(Math.cos(a), 0.35, Math.sin(a)).normalize();
    const p = Math.min(1, 700 / dist + 0.35);
    this.pulses = this.calm ? [[0, 0.35 * p, 1.6]] : [[0, p, 9], [0.16, 0.65 * p, 5]]; // two pulses at most, no strobing
    this.since = 0;
    this.audio.thunder(dist / 340, p, dist);
  }

  set(kind, quick) { this.kind = kind; this.quick = quick; this.left = 110 + Math.random() * 130; }

  update(dt, hours, at, eye, view, renderH, sheltered) {
    // which weather
    if (this.mode === 'auto') { this.left -= dt; if (this.left <= 0) { const n = NEXT[this.kind]; this.set(n[Math.floor(Math.random() * n.length)]); } }
    else if (this.kind !== this.mode && KINDS[this.mode]) this.set(this.mode, true);
    const N = this.now, K = KINDS[this.kind], k = 1 - Math.exp(-dt * (this.quick ? 0.8 : 0.12));
    for (const q of KEYS) N[q] += (K[q] - N[q]) * k;
    this.wet += (Math.min(1, N.rain * 2.2) - this.wet) * (1 - Math.exp(-dt * (N.rain > 0.1 ? 0.25 : 0.03))); // dries slowly
    // mist hangs over the plain around sunrise
    this.mist = Math.exp(-Math.pow((hours - 6.2) / 0.9, 2)) * 0.0045;
    this.scene.fog.density = Math.max(N.fog, this.mist);
    GLOBAL.uCover.value = N.cover; GLOBAL.uWet.value = this.wet; GLOBAL.uRain.value = N.rain; GLOBAL.uWind.value = N.wind;
    GLOBAL.uWindTime.value += dt * (0.75 + 0.25 * N.wind);
    GLOBAL.uCloudOffset.value.x += dt * 0.0042 * (0.5 + 0.5 * N.wind); GLOBAL.uCloudOffset.value.y += dt * 0.0017 * (0.5 + 0.5 * N.wind);

    // rain
    const U = this.rainU, wx = WIND_DIR.x * N.wind * 2.3, wz = WIND_DIR.y * N.wind * 2.3;
    this.rain.visible = N.rain > 0.02; this.rain.geometry.instanceCount = Math.floor(this.drops * Math.min(1, N.rain));
    U.uVel.value.set(wx, -21, wz); U.uFall.value.addScaledVector(U.uVel.value, dt);
    for (const a of ['x', 'y', 'z']) U.uFall.value[a] %= BOX[a] * 20; // 0.85 + 0.3 w is not periodic: a rare re-shuffle, unseen in falling rain
    U.uAt.value.copy(eye); U.uPx.value = Math.tan(view.fov * Math.PI / 360) / renderH * 0.75; U.uLen.value = 0.045;
    U.uCol.value.copy(this.scene.fog.color).multiplyScalar(1.5).addScalar(0.05 + this.flash * 0.8);
    // splashes on the ground, leaves in the wind
    if (!sheltered) {
      const V = this.v || (this.v = new THREE.Vector3()), v = this.vv || (this.vv = new THREE.Vector3()), S = GLOBAL.uShelter.value;
      for (let i = N.rain * dt * 330 + Math.random(); i >= 1; i--) {
        const r = Math.sqrt(Math.random()) * 13, a = Math.random() * 6.283; V.set(at.x + Math.cos(a) * r, 0, at.z + Math.sin(a) * r);
        if (Math.hypot(V.x - S.x, V.z - S.y) < S.z) continue;
        V.y = Math.max(this.groundAt(V.x, V.z), this.waterLevel) + 0.05;
        this.fx.emit(V, v.set((Math.random() - 0.5) * 1.2, 1.3 + Math.random(), (Math.random() - 0.5) * 1.2), this.scene.fog.color, 0.045, 0.22, { grav: 9, alpha: 0.7 });
      }
      for (let i = Math.max(0, N.wind - 2) * dt * 11 + Math.random(); i >= 1; i--) {
        const a = Math.random() * 14 - 7; V.set(at.x - WIND_DIR.x * 16 - WIND_DIR.y * a * 1.6, 0, at.z - WIND_DIR.y * 16 + WIND_DIR.x * a * 1.6); V.y = Math.max(this.groundAt(V.x, V.z), this.waterLevel) + 0.4 + Math.random() * 4;
        this.fx.emit(V, v.set(WIND_DIR.x, 0, WIND_DIR.y).multiplyScalar(N.wind * (3 + Math.random() * 2)).setY(Math.random() * 1.6 - 0.4), LEAF, 0.07, 2.6, { drag: 0.05, grav: 0.3 });
      }
    }

    // lightning
    if (N.bolt > 0.5) { this.nextBolt -= dt; if (this.nextBolt <= 0) { this.strike(at); this.nextBolt = 5 + Math.random() * 11; } }
    this.flash = 0;
    if (this.pulses.length) {
      this.since += dt;
      for (const [t, p, f] of this.pulses) if (this.since >= t) this.flash = Math.max(this.flash, p * Math.exp(-(this.since - t) * f));
      if (this.since > 3) this.pulses = [];
    }
    this.bolt.visible = this.flash > 0.12; this.boltMat.opacity = Math.min(1, this.flash * 1.6);
    this.audio.weather(N.rain, N.wind, sheltered);
  }
}
const LEAF = new THREE.Color(0.32, 0.26, 0.08);
