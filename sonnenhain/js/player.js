// First-person player: input (mouse/keyboard/touch), movement, and the rifle view model.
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

// ---------- energy rifle view model ----------
// An original bullpup-style plasma rifle: graphite body, orange shell, glowing energy cell.
function rifleModel() {
  const g = new THREE.Group();
  const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, flatShading: true, metalness: 0.35, roughness: 0.42, ...o });
  const graphite = M('#24272c'), graphiteL = M('#3a3f47'), shell = M('#e0772a'), shellD = M('#b55a1c'), steel = M('#8d939b'), rubber = M('#15171a');
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m; };
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  // receiver + stock (the gun points along -z)
  add(B(0.085, 0.11, 0.62), graphite, 0, 0, 0.02);
  add(B(0.09, 0.04, 0.3), shell, 0, 0.07, -0.1);                 // orange top shell
  add(B(0.088, 0.035, 0.22), graphiteL, 0, 0.068, 0.15);
  add(B(0.092, 0.03, 0.18), shellD, 0, 0.06, 0.25, 0.25, 0, 0);    // sloped rear of the shell
  add(B(0.08, 0.13, 0.16), graphiteL, 0, -0.01, 0.38);            // butt
  add(B(0.084, 0.15, 0.03), rubber, 0, -0.01, 0.47);              // butt pad
  // front shroud: long angled slab like a blade
  add(B(0.07, 0.09, 0.42), graphiteL, 0, 0.005, -0.47);
  add(B(0.072, 0.02, 0.4), graphite, 0, 0.06, -0.46);
  add(B(0.074, 0.018, 0.12), shell, 0, 0.03, -0.62);
  add(B(0.066, 0.05, 0.12), graphite, 0, -0.03, -0.72, -0.35, 0, 0); // angled nose
  for (let i = 0; i < 5; i++) add(B(0.074, 0.012, 0.02), rubber, 0, 0.02, -0.33 - i * 0.055); // heat slots
  // barrel + emitter ring
  add(new THREE.CylinderGeometry(0.016, 0.016, 0.16, 8).rotateX(Math.PI / 2), steel, 0, 0.0, -0.75);
  const coreMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 1.8, 2.6) });
  const core = add(new THREE.TorusGeometry(0.022, 0.006, 6, 12), coreMat, 0, 0.0, -0.83);
  // optic
  add(B(0.05, 0.05, 0.14), graphite, 0, 0.13, -0.08);
  add(B(0.06, 0.012, 0.1), steel, 0, 0.1, -0.08);
  const lensMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 0.35, 0.2) });
  add(B(0.034, 0.03, 0.005), lensMat, 0, 0.135, -0.152);
  // energy cell (glows, pulses when firing)
  const crystalMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 1.4, 2.0) });
  const crystal = add(B(0.03, 0.06, 0.16), crystalMat, 0.048, -0.005, 0.12);
  add(B(0.036, 0.075, 0.02), steel, 0.046, -0.005, 0.2); add(B(0.036, 0.075, 0.02), steel, 0.046, -0.005, 0.04);
  // magazine behind the grip (bullpup), trigger guard, grip
  add(B(0.06, 0.16, 0.07), graphiteL, 0, -0.13, 0.17, -0.12, 0, 0);
  add(B(0.064, 0.03, 0.074), shell, 0, -0.21, 0.18, -0.12, 0, 0);
  add(B(0.05, 0.14, 0.055), rubber, 0, -0.12, -0.04, 0.32, 0, 0);
  add(B(0.03, 0.012, 0.11), graphite, 0, -0.07, -0.11);
  // decals: a white stripe and a small cyan status light
  add(B(0.093, 0.012, 0.09), M('#e8e6e0'), 0, 0.085, 0.12);
  const led = add(B(0.01, 0.01, 0.01), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 2.5, 1.2) }), -0.046, 0.03, -0.02);
  // gloved hands + armoured sleeve
  const cloth = { metalness: 0, roughness: 0.85 };
  const glove = M('#30343a', cloth), sleeve = M('#5b6470', cloth), pad = M('#c86a26', { metalness: 0.1, roughness: 0.6 });
  const hand = new THREE.Group(); g.add(hand);
  const h1 = new THREE.Mesh(B(0.09, 0.1, 0.1), glove); h1.position.set(0.0, -0.13, -0.04); hand.add(h1);
  const sl = new THREE.Mesh(B(0.12, 0.12, 0.34), sleeve); sl.position.set(0.04, -0.2, 0.16); sl.rotation.x = -0.35; hand.add(sl);
  const sp = new THREE.Mesh(B(0.13, 0.04, 0.12), pad); sp.position.set(0.04, -0.14, 0.12); sp.rotation.x = -0.35; hand.add(sp);
  const fore = new THREE.Group(); g.add(fore);
  const h2 = new THREE.Mesh(B(0.1, 0.07, 0.12), glove); h2.position.set(-0.03, -0.06, -0.42); fore.add(h2);
  const sl2 = new THREE.Mesh(B(0.11, 0.11, 0.4), sleeve); sl2.position.set(-0.16, -0.15, -0.25); sl2.rotation.set(-0.2, -0.6, 0); fore.add(sl2);
  return { group: g, crystal, crystalMat, core, coreMat, led, muzzle: new THREE.Vector3(0, 0.0, -0.86) };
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
    this.camera = new THREE.PerspectiveCamera(68, 1, 0.15, 9000);
    this.camera.rotation.order = 'YXZ';
    this.viewCam = new THREE.PerspectiveCamera(55, 1, 0.01, 10);
    this.viewScene = new THREE.Scene();
    const hemi = new THREE.HemisphereLight('#dfe8ff', '#6b5a3a', 0.9); this.viewScene.add(hemi);
    this.viewSun = new THREE.DirectionalLight('#fff0d6', 1.3); this.viewScene.add(this.viewSun);
    this.viewGlow = new THREE.PointLight('#6fd8ff', 0.05, 0.8, 2); this.viewScene.add(this.viewGlow);
    this.staff = rifleModel();
    this.staff.group.scale.setScalar(0.42);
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

    // view model: hip-fire pose, sway, bob, recoil kick
    this.castAnim = Math.max(0, this.castAnim - dt * 5);
    const k = this.castAnim * this.castAnim;
    const g = this.staff.group;
    const side = 0.17 * Math.min(1, Math.max(0.7, this.viewCam.aspect / 1.4));
    g.position.set(
      side + Math.sin(this.bob) * 0.012 * this.bobAmt - this.sway.x * 0.03,
      -0.15 + Math.abs(Math.cos(this.bob)) * 0.012 * this.bobAmt + this.sway.y * 0.03 + k * 0.012,
      -0.5 + k * 0.05,
    );
    g.rotation.set(0.05 + k * 0.16 + this.sway.y * 0.12, 0.1 + this.sway.x * 0.15, -0.04 + Math.sin(this.bob) * 0.012 * this.bobAmt);
    g.visible = this.alive;
    const t = performance.now() * 0.001;
    const pulse = 1 + Math.sin(t * 2.4) * 0.15 + k * 2.5;
    this.staff.crystalMat.color.setRGB(0.25 * pulse, 1.2 * pulse, 1.9 * pulse);
    this.staff.coreMat.color.setRGB(0.4 + k * 3, 1.6 + k * 3, 2.4 + k * 3);
    this.staff.led.visible = Math.sin(t * 3) > -0.6;
    this.viewGlow.position.copy(this.staff.muzzle).multiplyScalar(g.scale.x).applyEuler(g.rotation).add(g.position);
    this.viewGlow.intensity = 0.02 + k * 1.2;
  }

  // Replace the built-in rifle with a model file (glTF binary). Conventions, all optional:
  //  - barrel along -Z (forward), up = +Y; any unit: the model is scaled to the built-in rifle's length
  //  - an empty/node named "Muzzle" marks where shots leave; otherwise the front end of the model
  //  - emissive materials glow (they feed the bloom); a material named "Cell" pulses when firing
  //  - "Hands"/"Arms" meshes are kept as they are; the built-in gloves are hidden
  async loadWeapon(url) {
    let gltf;
    try {
      const res = await fetch(url, { method: 'GET' });
      if (!res.ok) return false; // no custom weapon: keep the built-in rifle
      const buf = await res.arrayBuffer();
      const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'); // only loaded when needed
      gltf = await new GLTFLoader().parseAsync(buf, '');
    } catch (e) { console.warn('Waffenmodell konnte nicht geladen werden:', e); return false; }
    const model = gltf.scene;
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model), size = box.getSize(new THREE.Vector3());
    const k = 1.32 / Math.max(size.z, 1e-6); // built-in rifle: barrel tip -0.86 .. butt +0.47
    model.scale.multiplyScalar(k);
    model.position.set(-(box.min.x + box.max.x) / 2 * k, -(box.min.y + box.max.y) / 2 * k + 0.02, -box.max.z * k + 0.47);
    model.updateMatrixWorld(true);
    let muzzle = null, cell = null;
    model.traverse((o) => {
      if (/muzzle/i.test(o.name)) muzzle = o;
      if (o.isMesh) {
        o.frustumCulled = false;
        for (const m of [].concat(o.material)) if (/cell/i.test(m.name)) cell = m;
      }
    });
    const g = this.staff.group;
    for (const c of [...g.children]) c.visible = false;
    g.add(model);
    model.updateMatrixWorld(true);
    if (muzzle) this.staff.muzzle = g.worldToLocal(muzzle.getWorldPosition(new THREE.Vector3()));
    else this.staff.muzzle = new THREE.Vector3(0, 0.02, -0.86);
    // keep the animation hooks working on the custom model
    const dummy = new THREE.MeshBasicMaterial();
    this.staff.crystalMat = cell && cell.emissive ? { color: cell.emissive } : dummy;
    this.staff.coreMat = new THREE.MeshBasicMaterial();
    this.staff.led = new THREE.Object3D();
    return true;
  }

  crystalWorld(out = new THREE.Vector3()) {
    // muzzle position in world space for spawning projectiles
    const g = this.staff.group;
    const local = this.staff.muzzle.clone().multiplyScalar(g.scale.x).applyEuler(g.rotation).add(g.position);
    return out.copy(local).applyEuler(this.camera.rotation).add(this.camera.position);
  }
}
