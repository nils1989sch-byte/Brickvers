// Top-down view: a tilted, narrow-lens camera (almost isometric) with a visible figure, screen-relative
// walking and a free cursor for aiming. The first-person camera keeps running as the aiming camera,
// so shooting, abilities and collisions are the same in both views.
import * as THREE from 'three';
import { GLOBAL } from './engine/shared.js';
import { ROOF_PLANE } from './engine/megastructures.js';

const PITCH = 0.92, FOV = 27;

function scout() {
  const M = (color, metalness = 0.1, roughness = 0.7, o = {}) => new THREE.MeshStandardMaterial({ color, metalness, roughness, ...o });
  const suit = M('#39414c'), dark = M('#1d2126'), plate = M('#e39a1f', 0.1, 0.5), white = M('#dfe3e4', 0.1, 0.5), visor = M('#0b1014', 0.6, 0.15), glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 2.4, 2.6) });
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const add = (p, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = m.receiveShadow = true; p.add(m); return m; };
  const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 12), box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  add(body, cap(0.19, 0.3), suit, 0, 1.17, 0).scale.set(1.12, 1, 0.8);
  add(body, box(0.36, 0.26, 0.12), plate, 0, 1.28, -0.12); add(body, box(0.16, 0.05, 0.02), dark, 0, 1.3, -0.185);
  add(body, box(0.36, 0.09, 0.27), dark, 0, 0.93, 0);
  add(body, box(0.32, 0.4, 0.16), dark, 0, 1.24, 0.21); add(body, box(0.24, 0.08, 0.17), white, 0, 1.36, 0.215); add(body, box(0.05, 0.22, 0.01), glow, 0.08, 1.2, 0.295);
  for (const s of [-1, 1]) add(body, cap(0.085, 0.03), white, s * 0.25, 1.38, 0, 0, 0, Math.PI / 2);
  const head = new THREE.Group(); head.position.set(0, 1.6, 0); body.add(head);
  add(head, new THREE.SphereGeometry(0.155, 18, 14), white, 0, 0.03, 0).scale.set(1, 1.05, 1.1); add(head, box(0.235, 0.1, 0.09), visor, 0, 0.03, -0.115); add(head, box(0.05, 0.05, 0.2), plate, 0, 0.18, 0.01);
  // arms reach for the weapon, legs swing while walking
  add(body, cap(0.062, 0.26), suit, 0.27, 1.22, -0.1, 0.95); add(body, cap(0.055, 0.24), dark, 0.2, 1.15, -0.29, 1.5, 0, 0.35);
  add(body, cap(0.062, 0.26), suit, -0.23, 1.22, -0.15, 1.1, 0, 0.35); add(body, cap(0.055, 0.28), dark, -0.08, 1.14, -0.43, 1.45, 0, -0.5);
  const legs = [-1, 1].map((s) => { const p = new THREE.Group(); p.position.set(s * 0.11, 0.9, 0); body.add(p); add(p, cap(0.09, 0.3), suit, 0, -0.2, 0); const k = new THREE.Group(); k.position.y = -0.42; p.add(k); add(k, cap(0.075, 0.28), dark, 0, -0.17, 0); add(k, box(0.13, 0.12, 0.06), plate, 0, 0.0, -0.08); add(k, box(0.15, 0.1, 0.27), dark, 0, -0.42, -0.04); return { p, k }; });
  const hand = new THREE.Group(); hand.position.set(0.1, 1.2, -0.42); body.add(hand);
  return { root, body, head, legs, hand };
}

export class TopDown {
  constructor(game) {
    this.game = game; this.on = false;
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 1, 9000);
    this.yaw = Math.PI / 4; this.wantYaw = this.yaw; this.dist = 34; this.wantDist = 34;
    this.cursor = { x: 0, y: 0 }; // pixels from the screen centre
    this.look = new THREE.Vector3(); this.ray = new THREE.Raycaster(); this.hover = null;
    this.body = scout(); this.body.root.visible = false; game.scene.add(this.body.root);
    this.phase = 0; this.holding = null;
  }
  toggle(on = !this.on) {
    const G = this.game, p = G.player;
    this.on = on; this.body.root.visible = on;
    this.cursor.x = 0; this.cursor.y = -innerHeight * 0.18;
    p.moveYaw = on ? this.yaw : null; p.worldMuzzle = on ? new THREE.Vector3() : null;
    if (on) { this.wantYaw = this.yaw = Math.round((p.yaw - Math.PI / 4) / (Math.PI / 2)) * (Math.PI / 2) + Math.PI / 4; this.look.copy(p.pos); this.place(1); }
    else { p.pitch = 0; GLOBAL.uCutTo.value.w = 0; ROOF_PLANE.constant = 1e6; const c = document.getElementById('cross').style; c.left = c.top = ''; }
    document.body.classList.toggle('topdown', on);
    G.resize();
  }
  rotate(dir) { this.wantYaw += dir * Math.PI / 4; }
  zoom(d) { this.wantDist = Math.max(18, Math.min(52, this.wantDist + d)); }

  // before the player moves: cursor -> aim direction
  steer(input, dt) {
    const G = this.game, p = G.player, k = 1 / (input.sens || 0.0022);
    this.cursor.x += input.look.x * k * 1.1; this.cursor.y += input.look.y * k * 1.1;
    const mx = innerWidth / 2 - 24, my = innerHeight / 2 - 24;
    this.cursor.x = Math.max(-mx, Math.min(mx, this.cursor.x)); this.cursor.y = Math.max(-my, Math.min(my, this.cursor.y));
    input.look.x = input.look.y = 0;
    this.yaw += (this.wantYaw - this.yaw) * Math.min(1, dt * 7); p.moveYaw = this.yaw;
    this.dist += (this.wantDist - this.dist) * Math.min(1, dt * 7);
    this.ray.setFromCamera({ x: this.cursor.x / (innerWidth / 2), y: -this.cursor.y / (innerHeight / 2) }, this.camera);
    const o = this.ray.ray.origin, d = this.ray.ray.direction, eye = new THREE.Vector3(p.pos.x, p.pos.y + p.eye, p.pos.z), at = new THREE.Vector3();
    this.hover = G.pickCreature(o, d, 0.012, 140);
    if (this.hover) this.hover.center(at);
    else { const t = (p.pos.y + 1.0 - o.y) / Math.min(-0.05, d.y); at.copy(o).addScaledVector(d, t); }
    const v = at.clone().sub(eye), flat = Math.hypot(v.x, v.z);
    if (p.alive && !G.ui.dialogOpen && flat > 0.7) {
      const want = Math.atan2(-v.x, -v.z), dy = Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw));
      p.yaw += dy * Math.min(1, dt * 24); p.pitch = this.hover ? Math.atan2(v.y, flat) : Math.max(-0.35, Math.atan2(v.y, Math.max(flat, 4)));
    }
    this.aimAt = at;
  }

  place(k) {
    const p = this.game.player;
    // lean towards the cursor, further while aiming
    const lead = new THREE.Vector3(Math.cos(this.yaw) * this.cursor.x + Math.sin(this.yaw) * this.cursor.y, 0, -Math.sin(this.yaw) * this.cursor.x + Math.cos(this.yaw) * this.cursor.y).multiplyScalar((0.0045 + p.aim * 0.009) * this.dist / 34);
    this.look.lerp(lead.add(p.pos), k);
    const c = this.camera, h = Math.cos(PITCH) * this.dist;
    c.position.set(this.look.x + Math.sin(this.yaw) * h, this.look.y + 1 + Math.sin(PITCH) * this.dist, this.look.z + Math.cos(this.yaw) * h);
    c.lookAt(this.look.x, this.look.y + 1, this.look.z); c.updateMatrixWorld();
  }

  // after the player moved: camera, figure, cut-away
  update(dt) {
    const G = this.game, p = G.player, B = this.body;
    this.place(Math.min(1, dt * 9));
    if (this.holding !== p.staff) { // the figure carries a copy of the current weapon
      this.holding = p.staff; B.hand.clear();
      const w = new THREE.Group();
      for (const c of p.staff.group.children) if (!c.userData.hands) w.add(c.clone());
      w.traverse((o) => { if (o.isMesh) { o.castShadow = !o.material.transparent; o.frustumCulled = true; o.visible = true; } });
      w.scale.setScalar(0.72); B.hand.add(w);
    }
    B.root.position.copy(p.pos); B.root.rotation.y = p.yaw;
    const sp = Math.hypot(p.vel.x, p.vel.z), walk = Math.min(1, sp / 4);
    this.phase += sp * dt * 1.9;
    // legs swing along the walking direction even when strafing or backing off
    const along = sp > 0.2 ? -(p.vel.x * Math.sin(p.yaw) + p.vel.z * Math.cos(p.yaw)) / sp : 1, dirn = along < -0.3 ? -1 : 1;
    B.legs.forEach((l, i) => { const s = Math.sin(this.phase * dirn + i * Math.PI); l.p.rotation.x = s * 0.7 * walk; l.k.rotation.x = -Math.max(0, Math.cos(this.phase * dirn + i * Math.PI)) * 1.0 * walk; });
    B.body.position.y = Math.abs(Math.sin(this.phase)) * 0.05 * walk;
    B.hand.rotation.x = p.pitch * 0.8 + p.castAnim * p.castAnim * 0.12; B.hand.position.z = -0.42 + p.castAnim * p.castAnim * 0.06;
    if (p.reloadAnim > 0) B.hand.rotation.x -= Math.sin(p.reloadAnim * Math.PI) * 0.6;
    B.root.rotation.z = p.alive ? 0 : Math.PI / 2;
    B.root.updateMatrixWorld(true);
    p.worldMuzzle.copy(p.staff.muzzle).multiplyScalar(0.72).applyMatrix4(B.hand.matrixWorld);
    GLOBAL.uCutFrom.value.copy(this.camera.position); GLOBAL.uCutTo.value.set(p.pos.x, p.pos.y + 0.7, p.pos.z, 2.8);
    ROOF_PLANE.constant = G.inside ? p.pos.y + 2.75 : 1e6;
    const s = document.getElementById('cross').style; s.left = innerWidth / 2 + this.cursor.x + 'px'; s.top = innerHeight / 2 + this.cursor.y + 'px';
  }
}
