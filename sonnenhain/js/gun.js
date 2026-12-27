// How the weapons behave: hitscan fire, magazines, switching, tracers, muzzle flash, casings.
import * as THREE from 'three';
import * as W from './world.js';

import { WEAPONS } from './weapons.js';

const TRACER_SPEED = 340, TRACER_LEN = 4.5;
const DUST = new THREE.Color(0.62, 0.5, 0.33), SPARK = new THREE.Color(3.2, 1.9, 0.7), BLOOD = new THREE.Color(0.5, 0.05, 0.04), SMOKE = new THREE.Color(0.55, 0.55, 0.55);

export class Gun {
  constructor(game) {
    this.game = game;
    this.slots = WEAPONS.map((def) => ({ def, mag: def.mag }));
    this.cur = this.slots[0]; this.wasDown = false;
    this.cool = 0; this.reloadT = 0; this.heat = 0; this.shots = 0;
    // tracers: short warm streaks in the world
    const tg = new THREE.BoxGeometry(0.028, 0.028, 1).translate(0, 0, 0.5);
    const tm = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.5, 2.9, 1.2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    this.tracers = Array.from({ length: 24 }, () => { const m = new THREE.Mesh(tg, tm); m.visible = false; m.frustumCulled = false; game.scene.add(m); return { m, from: new THREE.Vector3(), dir: new THREE.Vector3(), d: 0, len: 0 }; });
    this.ti = 0;
    // muzzle flash: a spiky star in the view model scene, shown for a few hundredths of a second
    const star = (n, r0, r1) => {
      const s = new THREE.Shape();
      for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * Math.PI * 2, r = i % 2 ? r0 : r1 * (0.7 + 0.3 * Math.sin(i * 2.7)); s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
      return new THREE.ShapeGeometry(s);
    };
    const mat = (c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    this.flash = new THREE.Group();
    this.flash.add(new THREE.Mesh(star(6, 0.03, 0.13), mat(new THREE.Color(4, 2, 0.6))), new THREE.Mesh(star(5, 0.02, 0.065), mat(new THREE.Color(6, 5, 3))));
    const side = new THREE.Mesh(star(3, 0.02, 0.12), mat(new THREE.Color(3, 1.4, 0.4))); side.rotation.y = Math.PI / 2; side.position.z = -0.03; this.flash.add(side);
    this.flash.visible = false; this.flashT = 0;
    game.player.viewScene.add(this.flash);
    // ejected casings (view space)
    const cg = new THREE.CylinderGeometry(0.0022, 0.0022, 0.011, 6), cm = new THREE.MeshStandardMaterial({ color: '#d9a441', metalness: 0.7, roughness: 0.3 });
    this.casings = Array.from({ length: 14 }, () => { const m = new THREE.Mesh(cg, cm); m.visible = false; game.player.viewScene.add(m); return { m, v: new THREE.Vector3(), w: new THREE.Vector3(), t: 0 }; });
    this.ci = 0;
  }

  get def() { return this.cur.def; }
  get mag() { return this.cur.mag; }
  set mag(v) { this.cur.mag = v; }
  get size() { return this.def.mag; }
  get reloading() { return this.reloadT > 0; }
  get spread() { return (this.def.spread + this.heat * this.def.bloom) * (1 - this.game.player.aim * (1 - this.def.aimed)); }
  reload() {
    if (this.reloading || this.mag === this.size || this.game.player.swapT > 0) return;
    this.reloadT = this.def.reload; this.game.audio.reload();
  }
  equip(id) {
    const s = this.slots.find((q) => q.def.id === id);
    if (!s || s === this.cur) return;
    this.cur = s; this.reloadT = 0; this.cool = 0.35; this.heat = 0;
    this.game.player.equip(id); this.game.audio.swap();
  }
  cycle(step = 1) { const n = this.slots.length; this.equip(this.slots[(this.slots.indexOf(this.cur) + step + n) % n].def.id); }

  update(dt, trigger) {
    const p = this.game.player;
    // semi-automatic weapons fire once per click, with a little forgiveness for early clicks
    if (!this.def.auto) { if (trigger && !this.wasDown) this.want = 0.2; this.wasDown = trigger; this.want = Math.max(0, (this.want || 0) - dt); trigger = this.want > 0 && this.cool - dt <= 0 && p.swapT <= 0; if (trigger) this.want = 0; }
    if (p.swapT > 0) trigger = false;
    this.cool = Math.max(trigger ? -0.05 : 0, this.cool - dt);
    this.heat = Math.max(0, this.heat - dt * 3.5);
    if (this.reloading) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) { this.reloadT = 0; this.mag = this.size; }
    } else if (this.mag === 0) this.reload();
    else if (trigger) {
      while (this.cool <= 0 && this.mag > 0) { this.fire(); this.cool += 60 / this.def.rpm; }
    }
    p.reloadAnim = this.reloading ? 1 - this.reloadT / this.def.reload : 0;

    this.flashT -= dt;
    this.flash.visible = this.flashT > 0 && p.alive && !p.worldMuzzle;
    if (this.flash.visible) { const g = p.staff.group; this.flash.position.copy(p.staff.muzzle).multiplyScalar(g.scale.x).applyEuler(g.rotation).add(g.position); this.flash.rotation.set(g.rotation.x, g.rotation.y, this.spin); }
    for (const t of this.tracers) {
      if (!t.m.visible) continue;
      t.d += TRACER_SPEED * dt;
      if (t.d >= t.len) { t.m.visible = false; continue; }
      t.m.position.copy(t.from).addScaledVector(t.dir, t.d);
      t.m.scale.z = Math.min(TRACER_LEN, t.len - t.d);
    }
    for (const c of this.casings) {
      if (!c.m.visible) continue;
      c.t -= dt; c.v.y -= 3.2 * dt;
      c.m.position.addScaledVector(c.v, dt);
      c.m.rotation.x += c.w.x * dt; c.m.rotation.z += c.w.z * dt;
      if (c.t <= 0) c.m.visible = false;
    }
  }

  fire() {
    const G = this.game, p = G.player, cam = p.camera, def = this.def, fx = G.fx;
    this.mag--; this.shots++;
    const aim = cam.getWorldDirection(new THREE.Vector3());
    if (G.touch) { const c = G.pickCreature(cam.position, aim, G.top.on ? 0.3 : 0.09, 60); if (c) aim.copy(c.center()).sub(cam.position).normalize(); }
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    const from = p.crystalWorld(), hurt = new Map();
    for (let n = 0; n < def.pellets; n++) {
      // screen centre plus spread: tight when aiming, opening up in long bursts
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * this.spread;
      const dir = aim.clone().addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).normalize();
      const hit = this.trace(cam.position, dir, def.range), end = cam.position.clone().addScaledVector(dir, hit.d);
      if (hit.creature) {
        const fall = def.falloff ? Math.max(0.2, 1 - Math.max(0, hit.d - def.falloff) / (def.falloff * 1.8)) : 1;
        hurt.set(hit.creature, (hurt.get(hit.creature) || 0) + (def.dmg[0] + Math.random() * (def.dmg[1] - def.dmg[0])) * fall);
        fx.burst(end, BLOOD, def.pellets > 1 ? 2 : 5, 2.2, 0.07, 0.4, { grav: 8 });
      } else if (hit.kind === 'ground') fx.burst(end, DUST, def.pellets > 1 ? 3 : 7, 2.4, 0.1, 0.5, { up: 1.2, drag: 3, alpha: 0.7 });
      else if (hit.kind) { fx.burst(end, SPARK, def.pellets > 1 ? 2 : 6, 4, 0.05, 0.25, { grav: 9 }); if (n < 3) fx.burst(end, SMOKE, 3, 0.8, 0.12, 0.5, { drag: 2, alpha: 0.5 }); }
      if (def.pellets > 1 || !def.auto || p.worldMuzzle || this.shots % 2 === 0) {
        const t = this.tracers[this.ti = (this.ti + 1) % this.tracers.length];
        t.from.copy(from); t.dir.copy(end).sub(from); t.len = t.dir.length(); t.dir.normalize(); t.d = 1;
        t.m.position.copy(from).addScaledVector(t.dir, 1); t.m.scale.set(p.worldMuzzle ? 2.2 : 1, p.worldMuzzle ? 2.2 : 1, Math.min(TRACER_LEN, Math.max(0.01, t.len - 1)));
        t.m.lookAt(end); t.m.visible = t.len > 3;
      }
    }
    for (const [c, d] of hurt) G.hurtCreature(c, d * G.dmgMul());
    this.flashT = 0.045; this.spin = Math.random() * 6.28; this.flash.scale.setScalar(def.flash * (0.75 + Math.random() * 0.6) * (1 - p.aim * 0.55));
    if (p.worldMuzzle) { fx.burst(from, SPARK, 5, 5, 0.12, 0.09, {}); fx.emit(from, new THREE.Vector3(), new THREE.Color(5, 3.2, 1.4), 0.7 * def.flash, 0.05, {}); }
    const g = p.staff.group, c = this.casings[this.ci = (this.ci + 1) % this.casings.length];
    c.m.position.set(0.03, 0.09, -0.12).multiplyScalar(g.scale.x).applyEuler(g.rotation).add(g.position);
    c.v.set(0.55 + Math.random() * 0.3, 0.55 + Math.random() * 0.35, 0.1 + Math.random() * 0.2); c.w.set(Math.random() * 30, 0, 15 + Math.random() * 25); c.t = 0.6; c.m.visible = true;

    this.heat = Math.min(1, this.heat + 0.16);
    p.kick(def.kick * (1 - p.aim * 0.4), (Math.random() - 0.5) * def.kick * 0.66);
    G.combatT = 0;
    G.audio.shot(def.sound);
  }

  // nearest hit along the ray: creatures, ground, trees and rocks, outpost, megastructures
  trace(o, dir, RANGE) {
    const G = this.game;
    let d = RANGE, kind = null, creature = null;
    // ground: march, then refine
    for (let s = 1, prev = 0; s < RANGE; prev = s, s += 1 + s * 0.02) {
      if (o.y + dir.y * s > G.groundAt(o.x + dir.x * s, o.z + dir.z * s)) continue;
      let a = prev, b = s;
      for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (o.y + dir.y * m > G.groundAt(o.x + dir.x * m, o.z + dir.z * m)) a = m; else b = m; }
      d = b; kind = 'ground'; break;
    }
    const c = new THREE.Vector3();
    for (const cr of G.creatures) {
      if (!cr.alive) continue;
      cr.center(c).sub(o);
      const along = c.dot(dir), r = cr.radius * 1.05;
      const off = c.lengthSq() - along * along;
      if (along > 0 && off < r * r) { const t = along - Math.sqrt(r * r - off); if (t < d) { d = Math.max(0.1, t); kind = 'creature'; creature = cr; } }
    }
    const flat = Math.hypot(dir.x, dir.z);
    if (flat > 0.05) for (const s of G.scatter.collidersNear(o.x, o.z)) {
      const x = s.x - o.x, z = s.z - o.z, along = (x * dir.x + z * dir.z) / flat, off = x * x + z * z - along * along;
      if (along <= 0 || off > s.r * s.r) continue;
      const t = (along - Math.sqrt(s.r * s.r - off)) / flat;
      if (t > 0 && t < d && o.y + dir.y * t < W.heightAt(s.x, s.z) + 4) { d = t; kind = 'solid'; creature = null; }
    }
    if (Math.hypot(o.x - W.VILLAGE.x, o.z - W.VILLAGE.z) < d + 60) {
      const ray = this.ray || (this.ray = new THREE.Raycaster()); ray.set(o, dir); ray.far = d;
      const h = ray.intersectObject(G.village.group, true)[0];
      if (h) { d = h.distance; kind = 'solid'; creature = null; }
    }
    const m = G.mega.raycast(o, dir, d);
    if (m !== null) { d = m; kind = 'solid'; creature = null; }
    return { d, kind, creature };
  }
}
