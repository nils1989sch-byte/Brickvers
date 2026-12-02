// Shells and starfish: the waves wash them ashore, you tap to collect them,
// and you can use them to decorate your castle.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

function scallopGeo() {
  const s = new THREE.Shape(), R = 0.17, n = 64;
  s.moveTo(0, -0.02);
  for (let i = 0; i <= n; i++) {
    const a = Math.PI * 0.08 + (i / n) * Math.PI * 0.84;
    const r = R * (1 + 0.07 * Math.cos(a * 30));
    s.lineTo(Math.cos(a) * r, Math.sin(a) * r - 0.02);
  }
  s.lineTo(0.035, -0.06); s.lineTo(-0.035, -0.06); s.lineTo(0, -0.02);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.008, bevelSegments: 2, curveSegments: 6 });
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), d = Math.hypot(x, z) / R; p.setY(i, p.getY(i) + 0.055 * Math.max(0, 1 - d * d)); }
  g.deleteAttribute('uv');
  g.computeVertexNormals();
  return g;
}
function conchGeo() {
  const pts = [];
  for (let i = 0; i <= 18; i++) { const t = i / 18; pts.push(new THREE.Vector2(0.075 * Math.sin(Math.PI * Math.pow(t, 0.7)) * (1 - t * 0.55) + 0.004, t * 0.26)); }
  const g = mergeVertices(new THREE.LatheGeometry(pts, 20).deleteAttribute('uv'));
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x);
    const s = 1 + 0.18 * Math.max(0, Math.sin(a - y * 55));
    p.setX(i, x * s); p.setZ(i, z * s);
  }
  g.rotateZ(Math.PI / 2); g.translate(0.13, 0.05, 0);
  g.computeVertexNormals();
  return g;
}
function starGeo() {
  const s = new THREE.Shape();
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 === 0 ? 0.17 : 0.065;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r); else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 3, curveSegments: 4 });
  g.rotateX(-Math.PI / 2); g.translate(0, 0.02, 0);
  g.deleteAttribute('uv');
  g.computeVertexNormals();
  return g;
}

const KINDS = [
  { name: 'Jakobsmuschel', geo: scallopGeo(), colors: ['#f6b8a8', '#f8d3b0', '#efa38f', '#fbe3cf'] },
  { name: 'Schneckenhaus', geo: conchGeo(), colors: ['#f4e6d2', '#e9cfae', '#f7d9c8'] },
  { name: 'Seestern', geo: starGeo(), colors: ['#f08a5d', '#e86f61', '#f4a35b'] },
];

export function createShells(ctx) {
  const { scene, beach, toast, onCount } = ctx;
  const items = [];   // shells lying in the swash zone
  const deco = [];    // shells placed on the castle
  let inventory = 0, timer = 2;
  const glintTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,250,235,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();

  let models = null;
  const MODEL_OF = ['shell', null, 'starfish'];
  const MODEL_SCALE = { shell: 0.3, starfish: 0.36, stone: 0.34 };
  function modelMesh(name, scale = 1) {
    const m = models[name].clone(true);
    m.scale.setScalar(MODEL_SCALE[name] * scale);
    const g = new THREE.Group(); g.add(m);
    return g;
  }
  function makeMesh(kindIndex) {
    const mn = models && MODEL_OF[kindIndex];
    if (mn && models[mn]) return modelMesh(mn, 0.85 + Math.random() * 0.3);
    const k = KINDS[kindIndex];
    const mat = new THREE.MeshStandardMaterial({ color: k.colors[(Math.random() * k.colors.length) | 0], roughness: 0.45, metalness: 0.05 });
    const m = new THREE.Mesh(k.geo, mat);
    m.castShadow = true;
    return m;
  }

  function spawn() {
    // find a spot in the swash zone
    const { N, dx, size, W, H } = beach, half = size / 2;
    for (let tries = 0; tries < 40; tries++) {
      const i = 12 + ((Math.random() * (N - 24)) | 0), j = 20 + ((Math.random() * (N - 26)) | 0), k = j * N + i;
      if (W[k] > 0.03 && W[k] < 0.35 && !beach.prot[k]) {
        const kind = (Math.random() * KINDS.length) | 0;
        const g = new THREE.Group();
        const m = makeMesh(kind); g.add(m);
        const glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: glintTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
        glint.scale.setScalar(0.6); glint.position.y = 0.12; g.add(glint);
        g.rotation.y = Math.random() * 6.28;
        g.scale.setScalar(0.01);
        scene.add(g);
        items.push({ g, glint, kind, x: -half + (i + 0.5) * dx, z: -half + (j + 0.5) * dx, t: 0, state: 'drift', phase: Math.random() * 6 });
        return;
      }
    }
  }

  function update(dt, time) {
    timer -= dt;
    if (timer <= 0 && items.length < 6) { spawn(); timer = 5 + Math.random() * 6; }
    const { u, v, W, N, dx, size } = beach, half = size / 2;
    for (let n = items.length - 1; n >= 0; n--) {
      const s = items[n];
      s.t += dt;
      if (s.state === 'collect') {
        const e = Math.min(1, s.t / 0.7);
        s.g.position.y += dt * 3 * (1 - e);
        s.g.rotation.y += dt * 10;
        s.g.scale.setScalar(Math.max(0.001, (1 - e) * 1.4));
        if (e >= 1) { scene.remove(s.g); items.splice(n, 1); }
        continue;
      }
      const i = Math.min(N - 1, Math.max(0, Math.round((s.x + half) / dx - 0.5))), j = Math.min(N - 1, Math.max(0, Math.round((s.z + half) / dx - 0.5))), k = j * N + i;
      if (W[k] > 0.02) { s.x += u[k] * dt * 0.35; s.z += v[k] * dt * 0.35; }
      s.g.scale.setScalar(Math.min(1, s.t * 3));
      s.g.position.set(s.x, beach.heightAt(s.x, s.z) + 0.01, s.z);
      const tw = Math.pow(Math.max(0, Math.sin(time * 2.2 + s.phase)), 12);
      s.glint.material.opacity = 0.25 + tw * 0.9;
      s.glint.scale.setScalar(0.35 + tw * 0.5);
      if (s.t > 70 || Math.abs(s.x) > half - 1 || s.z > half - 1) { scene.remove(s.g); items.splice(n, 1); }
    }
    // placed decoration follows whatever it sits on and falls when that crumbles
    for (let n = deco.length - 1; n >= 0; n--) {
      const d = deco[n];
      if (d.wash !== undefined) {
        d.wash += dt;
        const w = Math.max(0, d.wash);
        if (w > 0) { d.m.position.x += dt * 0.3; d.m.position.z += dt * 0.8; d.m.position.y += dt * 0.15; }
        d.m.scale.setScalar(Math.max(0.001, d.s0 * (1 - w)));
        if (d.wash >= 1) { scene.remove(d.m); deco.splice(n, 1); }
        continue;
      }
      const h = beach.heightAt(d.x, d.z);
      if (h < d.y - 0.05) { d.vy -= 9.8 * dt; d.y = Math.max(h, d.y + d.vy * dt); }
      else { d.vy = 0; if (h > d.y + 0.3) d.y = h; }
      d.m.position.y = d.y;
    }
  }

  function tryCollect(x, z) {
    let best = null, bd = 0.75;
    for (const s of items) if (s.state === 'drift') { const d = Math.hypot(s.x - x, s.z - z); if (d < bd) { bd = d; best = s; } }
    if (!best) return false;
    best.state = 'collect'; best.t = 0;
    inventory++;
    onCount(inventory);
    toast(`${KINDS[best.kind].name} gesammelt!`, 'Mit „Muschel“ kannst du deine Burg schmücken');
    return true;
  }
  function addFound() { inventory++; onCount(inventory); }

  function placeDeco(x, z, kind = 'shell') {
    let m;
    if (kind === 'stone') {
      m = models && models.stone ? modelMesh('stone', 0.6 + Math.random() * 0.7) : new THREE.Mesh(new THREE.DodecahedronGeometry(0.12, 1), new THREE.MeshStandardMaterial({ color: '#8f8a84', roughness: 0.8 }));
      m.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    } else {
      if (inventory <= 0) { toast('Keine Muscheln', 'Sammle angespülte Muscheln am Wasser'); return false; }
      inventory--; onCount(inventory);
      m = makeMesh(Math.random() < 0.5 ? 0 : 2);
    }
    const y = beach.heightAt(x, z);
    m.position.set(x, y, z); m.rotation.y = Math.random() * 6.28;
    m.scale.setScalar(1.1);
    scene.add(m);
    deco.push({ m, x, z, y, vy: 0 });
    return true;
  }

  function washAway() {
    for (const d of deco) if (d.wash === undefined) { d.wash = Math.random() * -0.5; d.s0 = d.m.scale.x; }
    for (const s of items) if (s.state === 'drift') { s.state = 'collect'; s.t = 0.2; }
  }
  function setModels(m) { models = m; }
  return { update, tryCollect, placeDeco, addFound, washAway, setModels, get inventory() { return inventory; }, items };
}
