// Blocky creatures (bears, boars) and villagers, with simple MMO-style AI.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from './noise.js';

// ---------- part helpers ----------
function partGeo(boxes) {
  const geos = boxes.map(([w, h, d, x, y, z, color, rx = 0, ry = 0, rz = 0]) => {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz);
    g.translate(x, y, z);
    const c = new THREE.Color(color);
    const a = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    g.deleteAttribute('uv');
    return g;
  });
  return mergeGeometries(geos);
}

function mesh(geo, mat) { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; return m; }

function fur(rng, base, n, w, h, d, cx, cy, cz, spread = 0.06) {
  // shaggy tufts: small boxes scattered over a box surface
  const out = [];
  const c = new THREE.Color(base);
  for (let i = 0; i < n; i++) {
    const side = Math.floor(rng() * 3);
    const x = cx + (side === 0 ? (rng() < 0.5 ? -1 : 1) * w / 2 : (rng() - 0.5) * w);
    const y = cy + (side === 1 ? h / 2 : (rng() - 0.3) * h);
    const z = cz + (side === 2 ? (rng() < 0.5 ? -1 : 1) * d / 2 : (rng() - 0.5) * d);
    const s = 0.12 + rng() * 0.14;
    const cc = c.clone().offsetHSL(0, 0, (rng() - 0.5) * 0.12);
    out.push([s, s * 0.7, s, x, y, z, '#' + cc.getHexString(), (rng() - 0.5) * spread * 8, rng() * 3, 0]);
  }
  return out;
}

// ---------- models ----------
function bearModel(mat, rng, tint = 0) {
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  const furC = new THREE.Color('#7a4528').offsetHSL(0, 0, tint);
  const F = '#' + furC.getHexString();
  const FD = '#' + furC.clone().offsetHSL(0, 0, -0.08).getHexString();
  const FL = '#' + furC.clone().offsetHSL(0.01, 0.05, 0.12).getHexString();
  body.add(mesh(partGeo([
    [1.3, 1.05, 2.0, 0, 1.2, 0, F],
    [1.2, 0.5, 0.9, 0, 1.85, 0.45, FD],       // shoulder hump
    [1.15, 0.9, 0.6, 0, 1.15, -1.05, F],      // rump
    [1.0, 0.35, 1.2, 0, 0.72, 0.1, FL],       // belly lighter
    [0.95, 0.42, 1.15, 0, 1.95, -0.25, '#d9c6a0'], // pale fur mantle on the back
    [0.85, 0.2, 0.6, 0, 2.18, -0.1, '#ece0c2'],
    [0.22, 0.2, 0.25, 0, 1.4, -1.4, FD],      // tail
    ...fur(rng, F, 26, 1.3, 1.05, 2.0, 0, 1.2, 0),
  ]), mat));
  const head = new THREE.Group(); head.position.set(0, 1.55, 1.05); body.add(head);
  head.add(mesh(partGeo([
    [0.82, 0.72, 0.75, 0, 0, 0.3, F],
    [0.48, 0.38, 0.45, 0, -0.12, 0.85, '#a8794e'],
    [0.2, 0.14, 0.1, 0, -0.02, 1.08, '#1b1210'],
    [0.22, 0.22, 0.14, -0.32, 0.42, 0.18, FD], [0.22, 0.22, 0.14, 0.32, 0.42, 0.18, FD],
    [0.1, 0.1, 0.05, -0.2, 0.1, 0.68, '#120c0a'], [0.1, 0.1, 0.05, 0.2, 0.1, 0.68, '#120c0a'],
    [0.9, 0.3, 0.5, 0, -0.25, 0.1, FL],
  ]), mat));
  const legs = [];
  for (const [x, z] of [[-0.42, 0.7], [0.42, 0.7], [-0.42, -0.75], [0.42, -0.75]]) {
    const p = new THREE.Group(); p.position.set(x, 1.0, z); body.add(p);
    p.add(mesh(partGeo([[0.44, 1.0, 0.5, 0, -0.45, 0, F], [0.48, 0.18, 0.6, 0, -0.92, 0.06, FD], [0.4, 0.06, 0.1, 0, -1.0, 0.38, '#d8d0c0']]), mat));
    legs.push(p);
  }
  return { root, body, head, legs, height: 2.4, headY: 2.7 };
}

function boarModel(mat, rng, tint = 0, grey = false) {
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  const base = new THREE.Color(grey ? '#6d6a66' : '#4a3a30').offsetHSL(0, 0, tint);
  const F = '#' + base.getHexString(), FD = '#' + base.clone().offsetHSL(0, 0, -0.1).getHexString();
  const mane = grey ? '#d8d4cc' : '#2a201a';
  body.add(mesh(partGeo([
    [0.8, 0.75, 1.4, 0, 0.75, 0, F],
    [0.7, 0.6, 0.5, 0, 0.8, -0.75, FD],
    [0.18, 0.3, 1.2, 0, 1.2, 0.1, mane],
    [0.14, 0.22, 0.6, 0, 1.32, 0.35, mane],
    ...fur(rng, F, 14, 0.8, 0.75, 1.4, 0, 0.75, 0),
  ]), mat));
  const head = new THREE.Group(); head.position.set(0, 0.85, 0.7); body.add(head);
  head.add(mesh(partGeo([
    [0.62, 0.55, 0.6, 0, 0, 0.2, F],
    [0.4, 0.32, 0.4, 0, -0.1, 0.62, FD],
    [0.34, 0.28, 0.06, 0, -0.1, 0.84, '#b78a7a'],
    [0.07, 0.3, 0.07, -0.2, 0.0, 0.62, '#efe9da', 0.3, 0, 0.3], [0.07, 0.3, 0.07, 0.2, 0.0, 0.62, '#efe9da', 0.3, 0, -0.3],
    [0.16, 0.2, 0.08, -0.22, 0.34, 0.05, FD], [0.16, 0.2, 0.08, 0.22, 0.34, 0.05, FD],
    [0.08, 0.08, 0.04, -0.16, 0.08, 0.5, '#d33'], [0.08, 0.08, 0.04, 0.16, 0.08, 0.5, '#d33'],
  ]), mat));
  const legs = [];
  for (const [x, z] of [[-0.25, 0.5], [0.25, 0.5], [-0.25, -0.5], [0.25, -0.5]]) {
    const p = new THREE.Group(); p.position.set(x, 0.55, z); body.add(p);
    p.add(mesh(partGeo([[0.22, 0.55, 0.24, 0, -0.27, 0, FD], [0.24, 0.1, 0.28, 0, -0.52, 0.03, '#1d1714']]), mat));
    legs.push(p);
  }
  return { root, body, head, legs, height: 1.4, headY: 1.7 };
}

export function humanModel(opts = {}) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const root = new THREE.Group();
  const skin = opts.skin || '#e0b08a', tunic = opts.tunic || '#4f6a8c', trim = opts.trim || '#d6b25a', pants = opts.pants || '#4a3a2c', hair = opts.hair || '#cfcac2';
  const body = new THREE.Group(); root.add(body);
  body.add(mesh(partGeo([
    [0.62, 0.8, 0.36, 0, 1.25, 0, tunic],
    [0.68, 0.36, 0.42, 0, 0.88, 0, tunic],   // skirt of the tunic
    [0.66, 0.1, 0.4, 0, 1.0, 0, '#3b2a1c'],  // belt
    [0.12, 0.1, 0.05, 0.1, 1.0, 0.21, trim],
    [0.64, 0.12, 0.38, 0, 1.62, 0, trim],
  ]), mat));
  const head = new THREE.Group(); head.position.set(0, 1.68, 0); body.add(head);
  const hb = [
    [0.42, 0.44, 0.4, 0, 0.24, 0, skin],
    [0.08, 0.06, 0.03, -0.1, 0.28, 0.2, '#22201f'], [0.08, 0.06, 0.03, 0.1, 0.28, 0.2, '#22201f'],
    [0.46, 0.14, 0.44, 0, 0.48, 0, hair],
  ];
  if (opts.beard) hb.push([0.36, 0.3, 0.12, 0, 0.06, 0.19, hair], [0.24, 0.16, 0.1, 0, -0.12, 0.2, hair]);
  if (opts.hood) hb.push([0.5, 0.5, 0.48, 0, 0.3, -0.03, opts.hood], [0.44, 0.1, 0.1, 0, 0.5, 0.2, opts.hood]);
  if (opts.hat) hb.push([0.7, 0.06, 0.7, 0, 0.5, 0, opts.hat], [0.36, 0.3, 0.36, 0, 0.66, 0, opts.hat]);
  head.add(mesh(partGeo(hb), mat));
  const arms = [];
  for (const s of [-1, 1]) {
    const p = new THREE.Group(); p.position.set(s * 0.4, 1.58, 0); body.add(p);
    p.add(mesh(partGeo([[0.18, 0.62, 0.2, 0, -0.3, 0, tunic], [0.16, 0.14, 0.18, 0, -0.66, 0, skin]]), mat));
    arms.push(p);
  }
  const legs = [];
  for (const s of [-1, 1]) {
    const p = new THREE.Group(); p.position.set(s * 0.15, 0.82, 0); body.add(p);
    p.add(mesh(partGeo([[0.22, 0.72, 0.24, 0, -0.38, 0, pants], [0.24, 0.12, 0.32, 0, -0.76, 0.04, '#2b1f16']]), mat));
    legs.push(p);
  }
  if (opts.staff) {
    const st = mesh(partGeo([[0.08, 2.0, 0.08, 0, 0, 0, '#5a3b22'], [0.16, 0.16, 0.16, 0, 1.05, 0, '#79e06a']]), mat);
    st.position.set(0.0, -0.3, 0.12); arms[1].add(st);
  }
  return { root, body, head, arms, legs, mat };
}

// ---------- creature definitions ----------
export const KINDS = {
  bear: { name: 'Wildbär', level: 4, hp: 150, dmg: [11, 16], speed: 1.4, run: 6.2, radius: 1.1, xp: 70, aggro: 0, attackRange: 2.4, attackTime: 1.7, model: 'bear' },
  boar: { name: 'Borstenkeiler', level: 2, hp: 70, dmg: [6, 9], speed: 1.6, run: 6.8, radius: 0.7, xp: 32, aggro: 9, attackRange: 1.6, attackTime: 1.4, model: 'boar' },
  elite: { name: 'Graufell der Hauer', level: 6, hp: 420, dmg: [16, 24], speed: 1.5, run: 6.6, radius: 1.2, xp: 220, aggro: 14, attackRange: 2.6, attackTime: 1.6, model: 'boar', scale: 1.9, grey: true, elite: true },
};

let uid = 1;
export class Creature {
  constructor(kind, home, scene, seed) {
    this.id = uid++;
    this.kind = kind;
    this.def = KINDS[kind];
    this.rng = mulberry32(seed);
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const tint = (this.rng() - 0.5) * 0.08;
    this.model = this.def.model === 'bear' ? bearModel(this.mat, this.rng, tint) : boarModel(this.mat, this.rng, tint, this.def.grey);
    this.scale = (this.def.scale || 1) * (0.9 + this.rng() * 0.2);
    this.model.root.scale.setScalar(this.scale);
    scene.add(this.model.root);
    this.home = home.clone();
    this.pos = home.clone();
    this.vel = new THREE.Vector3();
    this.yaw = this.rng() * Math.PI * 2;
    this.target = null;
    this.state = 'idle';
    this.timer = 1 + this.rng() * 4;
    this.phase = 0;
    this.attackT = 0;
    this.flash = 0;
    this.rooted = 0;
    this.deadT = 0;
    this.maxHp = this.def.hp;
    this.hp = this.maxHp;
    this.level = this.def.level;
    this.name = this.def.name;
    this.radius = this.def.radius * this.scale;
    this.aggroed = false;
    this.swing = 0;
  }
  get alive() { return this.state !== 'dead'; }
  center(out = new THREE.Vector3()) { return out.set(this.pos.x, this.pos.y + this.model.height * 0.5 * this.scale, this.pos.z); }
  headPos(out = new THREE.Vector3()) { return out.set(this.pos.x, this.pos.y + this.model.headY * this.scale, this.pos.z); }

  damage(amount, game) {
    if (!this.alive) return;
    this.hp -= amount;
    this.flash = 0.18;
    if (this.state !== 'chase' && this.state !== 'attack') { this.state = 'chase'; game.audio?.growl(this.def.model === 'bear'); }
    this.aggroed = true;
    if (this.hp <= 0) {
      this.hp = 0; this.state = 'dead'; this.deadT = 0; this.aggroed = false;
      game.onKill(this);
    }
  }

  update(dt, game) {
    const m = this.model;
    const player = game.player;
    this.flash = Math.max(0, this.flash - dt);
    this.mat.emissive.setRGB(this.flash > 0 ? 0.8 : 0, this.flash > 0 ? 0.8 : 0, this.flash > 0 ? 0.6 : 0);
    this.rooted = Math.max(0, this.rooted - dt);

    if (this.state === 'dead') {
      this.deadT += dt;
      m.root.rotation.z = Math.min(Math.PI / 2, this.deadT * 4) * 0.95;
      if (this.deadT > 10) m.root.position.y -= dt * 0.4;
      if (this.deadT > 26) this.respawn(game);
      else m.root.visible = this.deadT < 14;
      return;
    }

    const toP = new THREE.Vector3(player.pos.x - this.pos.x, 0, player.pos.z - this.pos.z);
    const distP = toP.length();
    if (!this.aggroed && player.alive && this.def.aggro > 0 && distP < this.def.aggro) { this.state = 'chase'; this.aggroed = true; game.audio?.growl(false); game.log(`${this.name} greift dich an!`, 'warn'); }
    if (this.aggroed && (!player.alive || this.pos.distanceTo(this.home) > 55)) { this.state = 'return'; this.aggroed = false; }

    let speed = 0; let wantYaw = this.yaw;
    switch (this.state) {
      case 'idle':
        this.timer -= dt;
        if (this.timer <= 0) {
          const a = this.rng() * Math.PI * 2, r = 4 + this.rng() * 16;
          this.target = new THREE.Vector3(this.home.x + Math.cos(a) * r, 0, this.home.z + Math.sin(a) * r);
          this.state = 'wander';
        }
        break;
      case 'wander': {
        const d = new THREE.Vector3(this.target.x - this.pos.x, 0, this.target.z - this.pos.z);
        if (d.length() < 1) { this.state = 'idle'; this.timer = 2 + this.rng() * 6; break; }
        wantYaw = Math.atan2(d.x, d.z); speed = this.def.speed;
        break;
      }
      case 'chase':
        wantYaw = Math.atan2(toP.x, toP.z);
        if (distP > this.def.attackRange * this.scale * 0.85 + 0.4) speed = this.def.run;
        else { this.state = 'attack'; this.attackT = 0.4; }
        break;
      case 'attack':
        wantYaw = Math.atan2(toP.x, toP.z);
        this.attackT -= dt;
        if (distP > this.def.attackRange * this.scale + 1.0) { this.state = 'chase'; break; }
        if (this.attackT <= 0) {
          this.attackT = this.def.attackTime;
          this.swing = 0.5;
          const [a, b] = this.def.dmg;
          game.hitPlayer(Math.round(a + this.rng() * (b - a)), this);
        }
        break;
      case 'return': {
        const d = new THREE.Vector3(this.home.x - this.pos.x, 0, this.home.z - this.pos.z);
        this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.3 * dt);
        if (d.length() < 2) { this.state = 'idle'; this.timer = 2; this.hp = this.maxHp; break; }
        wantYaw = Math.atan2(d.x, d.z); speed = this.def.run * 0.8;
        break;
      }
    }
    if (this.rooted > 0) speed = 0;
    // turn smoothly
    let dy = Math.atan2(Math.sin(wantYaw - this.yaw), Math.cos(wantYaw - this.yaw));
    this.yaw += dy * Math.min(1, dt * 6);
    const step = speed * dt * (Math.abs(dy) > 1.2 ? 0.3 : 1);
    this.pos.x += Math.sin(this.yaw) * step;
    this.pos.z += Math.cos(this.yaw) * step;
    game.collide(this.pos, this.radius * 0.8);
    if (this.state !== 'return' && this.state !== 'chase') {
      // keep wildlife out of the village and the water
      if (game.isBlocked(this.pos)) { this.pos.x -= Math.sin(this.yaw) * step * 2; this.pos.z -= Math.cos(this.yaw) * step * 2; this.state = 'idle'; this.timer = 0.5; }
    }
    // keep apart from the player
    if (distP < this.radius + 0.5 && distP > 0.01) { this.pos.x -= toP.x / distP * (this.radius + 0.5 - distP); this.pos.z -= toP.z / distP * (this.radius + 0.5 - distP); }
    this.pos.y = game.groundAt(this.pos.x, this.pos.z);

    // animation
    this.phase += step * (this.def.model === 'bear' ? 1.6 : 2.6) / this.scale;
    const walk = Math.min(1, speed / 3);
    const sw = Math.sin(this.phase) * 0.7 * Math.min(1, speed);
    m.legs[0].rotation.x = sw; m.legs[3].rotation.x = sw;
    m.legs[1].rotation.x = -sw; m.legs[2].rotation.x = -sw;
    m.body.position.y = Math.abs(Math.sin(this.phase)) * 0.08 * walk;
    this.swing = Math.max(0, this.swing - dt);
    const sw2 = Math.sin(Math.min(1, this.swing / 0.5) * Math.PI);
    m.body.rotation.x = -sw2 * (this.def.model === 'bear' ? 0.45 : 0.15);
    m.head.rotation.x = Math.sin(performance.now() * 0.0015 + this.id) * 0.06 + sw2 * 0.3;
    if (this.def.model === 'bear') { m.legs[0].rotation.x -= sw2 * 1.4; m.legs[1].rotation.x -= sw2 * 1.1; }
    m.root.position.copy(this.pos);
    m.root.rotation.set(0, this.yaw, 0);
  }

  respawn(game) {
    this.hp = this.maxHp; this.state = 'idle'; this.timer = 2; this.aggroed = false;
    this.pos.copy(this.home); this.pos.y = game.groundAt(this.pos.x, this.pos.z);
    this.model.root.rotation.set(0, 0, 0);
    this.model.root.visible = true;
  }
}

// ---------- villagers ----------
export class Villager {
  constructor(scene, pos, opts) {
    this.m = humanModel(opts);
    this.m.root.scale.setScalar(opts.scale || 1);
    scene.add(this.m.root);
    this.pos = pos.clone();
    this.name = opts.name;
    this.title = opts.title || '';
    this.route = opts.route || null;
    this.ri = 0;
    this.yaw = opts.yaw || 0;
    this.t = Math.random() * 10;
    this.talkRange = 4;
  }
  update(dt, game) {
    this.t += dt;
    const m = this.m;
    let moving = false;
    const p = game.player.pos;
    const dP = Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
    if (this.route && dP > 4) {
      const tgt = this.route[this.ri];
      const dx = tgt.x - this.pos.x, dz = tgt.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.6) this.ri = (this.ri + 1) % this.route.length;
      else { this.yaw = Math.atan2(dx, dz); this.pos.x += dx / d * 1.2 * dt; this.pos.z += dz / d * 1.2 * dt; moving = true; }
    } else if (dP < 9) {
      const want = Math.atan2(p.x - this.pos.x, p.z - this.pos.z);
      this.yaw += Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)) * Math.min(1, dt * 3);
    }
    this.pos.y = game.groundAt(this.pos.x, this.pos.z);
    const sw = moving ? Math.sin(this.t * 6) * 0.5 : 0;
    m.legs[0].rotation.x = sw; m.legs[1].rotation.x = -sw;
    m.arms[0].rotation.x = -sw * 0.8; m.arms[1].rotation.x = sw * 0.8;
    m.body.position.y = Math.sin(this.t * 1.8) * 0.015;
    m.head.rotation.y = Math.sin(this.t * 0.5) * 0.25;
    m.root.position.copy(this.pos);
    m.root.rotation.y = this.yaw;
  }
}

// pixel-art floating quest marker
export function questMarker() {
  const c = document.createElement('canvas'); c.width = 8; c.height = 16;
  const g = c.getContext('2d');
  const draw = (glyph) => {
    g.clearRect(0, 0, 8, 16);
    const rows = glyph === '!' ? ['..XXXX..', '.XYYYYX.', '.XYYYYX.', '.XYYYYX.', '.XYYYYX.', '..XYYX..', '..XYYX..', '..XYYX..', '...XX...', '........', '..XXXX..', '..XYYX..', '..XYYX..', '..XXXX..', '........', '........']
      : ['.XXXXXX.', 'XYYYYYYX', 'XYXXXXYX', 'XXX..XYX', '....XYYX', '...XYYX.', '..XYYX..', '..XYYX..', '..XXXX..', '........', '..XXXX..', '..XYYX..', '..XYYX..', '..XXXX..', '........', '........'];
    rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== '.') { g.fillStyle = ch === 'X' ? '#5a3a06' : '#ffd23a'; g.fillRect(x, y, 1, 1); } }));
    tex.needsUpdate = true;
  };
  const tex = new THREE.CanvasTexture(c); tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = false;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false });
  mat.color.setScalar(1.6);
  const s = new THREE.Sprite(mat); s.scale.set(0.5, 1.0, 1); s.renderOrder = 5;
  draw('!');
  s.userData.set = (glyph) => { if (s.userData.glyph !== glyph) { s.userData.glyph = glyph; if (glyph) draw(glyph); } s.visible = !!glyph; };
  return s;
}
