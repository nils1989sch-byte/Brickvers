// First-person player: input (mouse/keyboard/touch), movement, and the staff view model.
import * as THREE from 'three';

export class Input {
  constructor(canvas, ui) {
    this.keys = new Set();
    this.look = { x: 0, y: 0 };
    this.move = { x: 0, y: 0 };      // joystick, -1..1
    this.locked = false;
    this.touch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    this.pressed = new Set();        // one-shot keys this frame
    this.sens = 0.0022;
    this.canvas = canvas;
    this.onTap = null;

    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
      this.keys.add(e.code); this.pressed.add(e.code);
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === canvas; });
    addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.look.x += e.movementX * this.sens; this.look.y += e.movementY * this.sens;
    });
    canvas.addEventListener('mousedown', (e) => {
      if (this.touch) return;
      if (!this.locked) { this.requestLock(); return; }
      if (e.button === 0) this.pressed.add('Mouse0');
      if (e.button === 2) this.pressed.add('Mouse2');
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    if (this.touch) this.setupTouch();
  }
  requestLock() {
    try { const p = this.canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* sandboxed */ }
  }
  setupTouch() {
    const stick = document.getElementById('stick'), knob = document.getElementById('knob');
    let stickId = null, lookId = null, sx = 0, sy = 0, lx = 0, ly = 0, lookStart = 0, moved = 0;
    const R = 50;
    const area = document.getElementById('touch');
    area.addEventListener('touchstart', (e) => {
      for (const t of e.changedTouches) {
        if (t.clientX < innerWidth * 0.42 && stickId === null) {
          stickId = t.identifier; sx = t.clientX; sy = t.clientY;
          stick.style.left = sx + 'px'; stick.style.top = sy + 'px'; stick.classList.add('on');
          knob.style.transform = 'translate(-50%,-50%)';
        } else if (lookId === null) {
          lookId = t.identifier; lx = t.clientX; ly = t.clientY; lookStart = performance.now(); moved = 0;
        }
      }
      e.preventDefault();
    }, { passive: false });
    area.addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === stickId) {
          let dx = t.clientX - sx, dy = t.clientY - sy;
          const l = Math.hypot(dx, dy);
          if (l > R) { dx = dx / l * R; dy = dy / l * R; }
          this.move.x = dx / R; this.move.y = dy / R;
          knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
        } else if (t.identifier === lookId) {
          const dx = t.clientX - lx, dy = t.clientY - ly;
          moved += Math.abs(dx) + Math.abs(dy);
          this.look.x += dx * 0.0065; this.look.y += dy * 0.0065;
          lx = t.clientX; ly = t.clientY;
        }
      }
      e.preventDefault();
    }, { passive: false });
    const end = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === stickId) { stickId = null; this.move.x = this.move.y = 0; stick.classList.remove('on'); }
        if (t.identifier === lookId) {
          lookId = null;
          if (moved < 12 && performance.now() - lookStart < 300 && this.onTap) this.onTap(t.clientX, t.clientY);
        }
      }
    };
    area.addEventListener('touchend', end); area.addEventListener('touchcancel', end);
  }
  consume(code) { if (this.pressed.has(code)) { this.pressed.delete(code); return true; } return false; }
  endFrame() { this.pressed.clear(); this.look.x = 0; this.look.y = 0; }
}

// ---------- staff view model ----------
function staffModel() {
  const g = new THREE.Group();
  const wood = new THREE.MeshLambertMaterial({ color: '#6b4426', flatShading: true });
  const woodL = new THREE.MeshLambertMaterial({ color: '#8a5a32', flatShading: true });
  const leather = new THREE.MeshLambertMaterial({ color: '#4a2f22', flatShading: true });
  const skin = new THREE.MeshLambertMaterial({ color: '#d9a27c', flatShading: true });
  const sleeve = new THREE.MeshLambertMaterial({ color: '#3d4a2e', flatShading: true });
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m; };
  // gnarled shaft built from offset segments
  const segs = [[0, -0.5, 0.0], [0.012, -0.3, 0.02], [-0.008, -0.1, 0.0], [0.01, 0.1, -0.01], [0.0, 0.3, 0.01], [0.015, 0.48, 0.0]];
  segs.forEach(([x, y, z], i) => add(new THREE.BoxGeometry(0.06 - i * 0.002, 0.22, 0.06), i % 2 ? wood : woodL, x, y, z, 0, i * 0.4, (i % 2 ? 0.04 : -0.03)));
  // knots
  add(new THREE.BoxGeometry(0.05, 0.05, 0.05), woodL, 0.035, 0.05, 0.02);
  add(new THREE.BoxGeometry(0.04, 0.04, 0.04), wood, -0.03, 0.36, -0.02);
  // gnarled hook: the shaft bends over and cradles the crystal from the right
  add(new THREE.BoxGeometry(0.065, 0.2, 0.065), wood, 0.03, 0.66, 0, 0, 0, -0.12);
  add(new THREE.BoxGeometry(0.06, 0.2, 0.06), woodL, 0.06, 0.84, 0, 0, 0, -0.05);
  add(new THREE.BoxGeometry(0.055, 0.16, 0.06), wood, 0.05, 1.0, 0, 0, 0, 0.35);
  add(new THREE.BoxGeometry(0.05, 0.12, 0.055), woodL, 0.0, 1.1, 0, 0, 0, 0.9);
  add(new THREE.BoxGeometry(0.045, 0.09, 0.05), wood, -0.06, 1.1, 0, 0, 0, 1.6);
  add(new THREE.BoxGeometry(0.04, 0.07, 0.045), wood, -0.085, 1.05, 0, 0, 0, 2.4);
  // small twig holding the crystal from below-left
  add(new THREE.BoxGeometry(0.035, 0.12, 0.04), wood, -0.04, 0.66, 0.01, 0, 0, 0.7);
  // leaf sprouting from the hook
  add(new THREE.BoxGeometry(0.07, 0.02, 0.11), new THREE.MeshLambertMaterial({ color: '#5f9a35', flatShading: true }), 0.11, 0.95, 0.03, 0.3, 0.4, -0.5);
  // crystal, hanging in the hook
  const crystalMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.08, 0.75, 0.14) });
  const crystal = add(new THREE.OctahedronGeometry(0.075, 0), crystalMat, -0.035, 0.86, 0.01);
  crystal.scale.set(0.7, 1.6, 0.7);
  const coreMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 1.5, 0.5) });
  const core = add(new THREE.OctahedronGeometry(0.03, 0), coreMat, -0.035, 0.88, 0.04);
  core.scale.set(1, 2, 1);
  // leather wraps
  add(new THREE.BoxGeometry(0.075, 0.04, 0.075), leather, 0, 0.56, 0);
  add(new THREE.BoxGeometry(0.075, 0.04, 0.075), leather, 0, 0.6, 0, 0, 0.3, 0);
  add(new THREE.BoxGeometry(0.072, 0.1, 0.072), leather, 0, -0.18, 0);
  // hand + sleeve
  const hand = new THREE.Group(); g.add(hand);
  const h1 = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.12, 0.11), skin); h1.position.set(0.01, -0.18, 0.02); hand.add(h1);
  const h2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.12), skin); h2.position.set(-0.05, -0.13, 0.03); hand.add(h2);
  const sl = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 0.15), sleeve); sl.position.set(0.04, -0.42, 0.05); sl.rotation.x = 0.25; hand.add(sl);
  const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.05, 0.16), leather); cuff.position.set(0.03, -0.27, 0.03); cuff.rotation.x = 0.25; hand.add(cuff);
  return { group: g, crystal, crystalMat, core, coreMat };
}

export class Player {
  constructor() {
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = 0; this.pitch = 0;
    this.onGround = true;
    this.eye = 1.62;
    this.bob = 0; this.bobAmt = 0;
    this.alive = true;
    this.level = 1; this.xp = 0;
    this.maxHp = 120; this.hp = 120;
    this.maxMp = 100; this.mp = 100;
    this.camera = new THREE.PerspectiveCamera(68, 1, 0.08, 2600);
    this.camera.rotation.order = 'YXZ';
    this.viewCam = new THREE.PerspectiveCamera(55, 1, 0.01, 10);
    this.viewScene = new THREE.Scene();
    const hemi = new THREE.HemisphereLight('#dfe8ff', '#6b5a3a', 0.9); this.viewScene.add(hemi);
    this.viewSun = new THREE.DirectionalLight('#fff0d6', 1.3); this.viewScene.add(this.viewSun);
    this.viewGlow = new THREE.PointLight('#6dff7a', 0.05, 0.6, 2); this.viewScene.add(this.viewGlow);
    this.staff = staffModel();
    this.viewScene.add(this.staff.group);
    this.sway = new THREE.Vector2();
    this.castAnim = 0;
    this.stepDist = 0;
    this.inWater = false;
  }
  xpToNext() { return Math.round(120 * Math.pow(this.level, 1.45)); }

  update(dt, input, game) {
    // look
    this.yaw -= input.look.x; this.pitch -= input.look.y;
    this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch));
    this.sway.x += input.look.x * 0.6; this.sway.y += input.look.y * 0.6;
    this.sway.multiplyScalar(Math.max(0, 1 - dt * 7));

    // move
    let mx = 0, mz = 0;
    if (this.alive && !game.ui.dialogOpen) {
      const k = input.keys;
      if (k.has('KeyW') || k.has('ArrowUp')) mz -= 1;
      if (k.has('KeyS') || k.has('ArrowDown')) mz += 1;
      if (k.has('KeyA') || k.has('ArrowLeft')) mx -= 1;
      if (k.has('KeyD') || k.has('ArrowRight')) mx += 1;
      mx += input.move.x; mz += input.move.y;
    }
    const ml = Math.hypot(mx, mz);
    if (ml > 1) { mx /= ml; mz /= ml; }
    const sprint = input.keys.has('ShiftLeft') || input.keys.has('ShiftRight') || (input.touch && ml > 0.92);
    let speed = sprint ? 7.6 : 4.4;
    if (this.inWater) speed *= 0.55;
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    const wx = (mx * c + mz * s) * speed, wz = (-mx * s + mz * c) * speed;
    const accel = this.onGround ? 14 : 3;
    this.vel.x += (wx - this.vel.x) * Math.min(1, accel * dt);
    this.vel.z += (wz - this.vel.z) * Math.min(1, accel * dt);
    if (this.alive && this.onGround && (input.consume('Space') || input.consume('Jump'))) { this.vel.y = 5.4; this.onGround = false; game.audio?.jump(); }
    this.vel.y -= 16 * dt;
    this.pos.addScaledVector(this.vel, dt);
    game.collide(this.pos, 0.4);
    const gy = game.groundAt(this.pos.x, this.pos.z);
    if (this.pos.y <= gy) { if (!this.onGround && this.vel.y < -7) game.audio?.land(); this.pos.y = gy; this.vel.y = 0; this.onGround = true; }
    else if (this.pos.y > gy + 0.15) this.onGround = false;
    this.inWater = game.inWater(this.pos.x, this.pos.z);

    // head bob + footsteps
    const hs = Math.hypot(this.vel.x, this.vel.z);
    const moving = this.onGround && hs > 0.5;
    this.bobAmt += ((moving ? Math.min(1, hs / 5) : 0) - this.bobAmt) * Math.min(1, dt * 8);
    if (moving) {
      this.bob += hs * dt * 1.55;
      this.stepDist += hs * dt;
      if (this.stepDist > (sprint ? 2.2 : 1.7)) { this.stepDist = 0; game.audio?.step(this.inWater); }
    }
    const by = Math.abs(Math.sin(this.bob)) * 0.06 * this.bobAmt;
    this.camera.position.set(this.pos.x, this.pos.y + this.eye + by - (this.alive ? 0 : 1.2), this.pos.z);
    this.camera.rotation.set(this.pitch, this.yaw, Math.sin(this.bob) * 0.006 * this.bobAmt + (this.alive ? 0 : 0.4));

    // view model
    this.castAnim = Math.max(0, this.castAnim - dt * 3.2);
    const ca = Math.sin(Math.min(1, this.castAnim) * Math.PI);
    const g = this.staff.group;
    g.position.set(
      0.4 * Math.min(1, Math.max(0.64, this.viewCam.aspect / 1.4)) + Math.sin(this.bob) * 0.018 * this.bobAmt - this.sway.x * 0.05,
      -0.6 + Math.abs(Math.cos(this.bob)) * 0.02 * this.bobAmt + this.sway.y * 0.05 + ca * 0.08,
      -1.0 - ca * 0.18,
    );
    g.rotation.set(-0.22 - ca * 0.5 + this.sway.y * 0.2, -0.25 + this.sway.x * 0.25, -0.03 + Math.sin(this.bob) * 0.02 * this.bobAmt);
    g.visible = this.alive;
    const t = performance.now() * 0.001;
    const pulse = 1 + Math.sin(t * 3) * 0.12 + ca * 1.4;
    this.staff.crystalMat.color.setRGB(0.08 * pulse, 0.75 * pulse, 0.14 * pulse);
    this.staff.crystal.rotation.y = t * 0.8;
    this.staff.core.rotation.y = -t * 1.3;
    this.viewGlow.position.copy(g.position).add(new THREE.Vector3(-0.03, 0.86, 0.1));
    this.viewGlow.intensity = 0.04 + ca * 0.5;
  }

  crystalWorld(out = new THREE.Vector3()) {
    // approximate crystal position in world space for spawning projectiles
    const local = this.staff.group.position.clone().add(new THREE.Vector3(0, 0.75, 0));
    local.z *= 0.9;
    return out.copy(local).applyEuler(this.camera.rotation).add(this.camera.position);
  }
}
