// The outpost: prefab habitat modules, a perimeter fence with light posts, a gate frame,
// a metal footbridge over the stream and the clutter of a frontier colony.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { VILLAGE, heightAt, streamZ, colliders } from './world.js';
import { mulberry32 } from './noise.js';

const C = {
  hull: '#d4d1ca', hullD: '#a9a69f', panel: '#bdb9b1', dark: '#33363b', darker: '#202226', steel: '#7d838b',
  orange: '#d36d27', blue: '#35618f', teal: '#3c8a86', yellow: '#d9a92e', grate: '#4a4e55',
  win: '#ffd9a0', cyan: '#7fe6ff', red: '#ff5a3a',
};

class Builder {
  constructor() { this.geos = []; this.glow = []; }
  _push(g, color, list = this.geos) {
    g = g.index ? g.toNonIndexed() : g;
    const c = new THREE.Color(color);
    const a = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    if (g.attributes.uv) g.deleteAttribute('uv');
    if (g.attributes.normal) g.deleteAttribute('normal');
    list.push(g);
    return g;
  }
  // transform helper: local box in an object frame m
  box(m, w, h, d, x, y, z, color, rx = 0, ry = 0, rz = 0, glow = false) {
    const g = new THREE.BoxGeometry(w, h, d);
    const t = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(t); if (m) g.applyMatrix4(m);
    return this._push(g, color, glow ? this.glow : this.geos);
  }
  geo(m, g, color, glow = false) { if (m) g.applyMatrix4(m); return this._push(g, color, glow ? this.glow : this.geos); }
  prism(m, len, base, h, x, y, z, color) {
    // triangular prism along local x: triangle in yz plane
    const b = base / 2, l = len / 2;
    const v = [
      [-l, 0, -b], [-l, 0, b], [-l, h, 0], [l, 0, -b], [l, 0, b], [l, h, 0],
    ];
    const tris = [[0, 2, 1], [3, 4, 5], [0, 1, 4], [0, 4, 3], [1, 2, 5], [1, 5, 4], [0, 3, 5], [0, 5, 2]];
    const pos = [];
    for (const t of tris) for (const i of t) pos.push(v[i][0] + x, v[i][1] + y, v[i][2] + z);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (m) g.applyMatrix4(m);
    return this._push(g, color);
  }
  build() {
    const out = new THREE.Group();
    const merged = mergeGeometries(this.geos); merged.computeVertexNormals();
    const mesh = new THREE.Mesh(merged, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
    mesh.castShadow = mesh.receiveShadow = true;
    out.add(mesh);
    if (this.glow.length) {
      const gm = mergeGeometries(this.glow);
      const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
      mat.color.setScalar(2.6);
      out.add(new THREE.Mesh(gm, mat));
    }
    return out;
  }
}

const frame = (x, y, z, ry) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(1, 1, 1));

function house(B, x, z, ry, w, d, opts = {}) {
  const y0 = Math.min(heightAt(x - w / 2, z - d / 2), heightAt(x + w / 2, z + d / 2), heightAt(x, z), heightAt(x - w / 2, z + d / 2), heightAt(x + w / 2, z - d / 2)) - 0.1;
  const m = frame(x, y0, z, ry);
  const H = opts.h || 3.2;
  const fh = 0.7;
  const body = opts.plaster ? C.panel : C.hull;
  // skid foundation on jack legs
  B.box(m, w + 0.3, 0.35, d + 0.3, 0, fh - 0.17, 0, C.dark);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { B.box(m, 0.3, fh + 0.4, 0.3, sx * (w / 2 - 0.2), fh / 2 - 0.2, sz * (d / 2 - 0.2), C.steel); B.box(m, 0.7, 0.12, 0.7, sx * (w / 2 - 0.2), 0.06, sz * (d / 2 - 0.2), C.darker); }
  // body, corner posts and an accent band
  B.box(m, w, H, d, 0, fh + H / 2, 0, body);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box(m, 0.28, H + 0.05, 0.28, sx * w / 2, fh + H / 2, sz * d / 2, C.hullD);
  B.box(m, w + 0.06, 0.38, d + 0.06, 0, fh + 0.5, 0, opts.chimney ? C.orange : C.dark);
  // panel seams
  for (let i = -w / 2 + 1.5; i < w / 2 - 0.5; i += 1.5) { B.box(m, 0.05, H - 0.2, 0.04, i, fh + H / 2, d / 2 + 0.02, C.hullD); B.box(m, 0.05, H - 0.2, 0.04, i, fh + H / 2, -d / 2 - 0.02, C.hullD); }
  // roof: vaulted (half cylinder) on the big modules, flat with equipment otherwise
  if (opts.h || w >= 8) {
    const r = d / 2 + 0.15;
    const v = new THREE.CylinderGeometry(r, r, w + 0.2, 16, 1, false, 0, Math.PI).toNonIndexed();
    v.rotateZ(Math.PI / 2); v.rotateX(Math.PI / 2); v.scale(1, 0.55, 1); v.translate(0, fh + H, 0);
    B.geo(m, v, C.hullD);
    for (let i = -w / 2 + 1; i < w / 2; i += 2) {
      const rib = new THREE.TorusGeometry(r + 0.04, 0.06, 4, 12, Math.PI).toNonIndexed(); rib.rotateY(Math.PI / 2); rib.scale(1, 0.55, 1); rib.translate(i, fh + H, 0);
      B.geo(m, rib, C.steel);
    }
  } else {
    B.box(m, w + 0.2, 0.25, d + 0.2, 0, fh + H + 0.12, 0, C.hullD);
    B.box(m, 1.4, 0.8, 1.0, -w / 4, fh + H + 0.6, -d / 5, C.steel);
    B.box(m, 2.4, 0.08, 1.4, w / 5, fh + H + 0.7, d / 8, '#1d2a3d', 0.35, 0, 0);
    B.box(m, 0.1, 0.6, 0.1, w / 5, fh + H + 0.4, d / 8, C.steel);
  }
  // door with a glowing frame
  B.box(m, 1.4, 2.3, 0.14, 0, fh + 1.15, d / 2 + 0.07, C.dark);
  B.box(m, 1.6, 0.08, 0.16, 0, fh + 2.35, d / 2 + 0.09, C.cyan, 0, 0, 0, true);
  B.box(m, 0.25, 0.18, 0.1, 1.05, fh + 1.3, d / 2 + 0.1, '#7cff9a', 0, 0, 0, true);
  // steps
  B.box(m, 1.8, 0.2, 0.8, 0, fh - 0.25, d / 2 + 0.45, C.grate);
  // long window strips
  const win = (lx, lz, ry2, len) => {
    const g = new THREE.Matrix4().multiplyMatrices(m, frame(lx, 0, lz, ry2));
    B.box(g, len + 0.2, 0.75, 0.1, 0, fh + H * 0.62, 0, C.darker);
    B.box(g, len, 0.5, 0.12, 0, fh + H * 0.62, 0.02, C.win, 0, 0, 0, true);
  };
  const seg = Math.max(1, Math.floor((w - 2) / 3));
  for (let k = 0; k < seg; k++) {
    const lx = -w / 2 + 1 + (k + 0.5) * (w - 2) / seg;
    if (Math.abs(lx) > 1.4) win(lx, d / 2 + 0.05, 0, Math.min(2.2, (w - 2) / seg - 0.5));
    win(lx, -d / 2 - 0.05, Math.PI, Math.min(2.2, (w - 2) / seg - 0.5));
  }
  win(w / 2 + 0.05, 0, Math.PI / 2, Math.min(2.4, d - 2)); win(-w / 2 - 0.05, 0, -Math.PI / 2, Math.min(2.4, d - 2));
  // exhaust stack + a beacon on top
  if (opts.chimney) { B.box(m, 0.5, 1.6, 0.5, w * 0.3, fh + H + 0.8, -d * 0.2, C.steel); B.box(m, 0.6, 0.15, 0.6, w * 0.3, fh + H + 1.6, -d * 0.2, C.dark); }
  // collider (rotations are multiples of 90 degrees)
  const rot = Math.round(ry / (Math.PI / 2)) % 2 !== 0;
  const hw = (rot ? d : w) / 2 + 0.3, hd = (rot ? w : d) / 2 + 0.3;
  colliders.push({ box: [x - hw, z - hd, x + hw, z + hd] });
  return { chimney: opts.chimney ? new THREE.Vector3(w * 0.3, fh + H + 1.7, -d * 0.2).applyMatrix4(m) : null };
}

function bannerTexture() {
  const c = document.createElement('canvas'); c.width = 16; c.height = 40;
  const g = c.getContext('2d');
  g.fillStyle = '#2a2d33'; g.fillRect(0, 0, 16, 40);
  g.fillStyle = '#d36d27'; g.fillRect(0, 0, 16, 5); g.fillRect(0, 30, 16, 2);
  g.fillStyle = '#e8e4dc'; g.fillRect(0, 5, 16, 1);
  // ringed planet emblem
  g.fillStyle = '#e8e4dc';
  for (const [x, y] of [[7, 13], [8, 13], [6, 14], [9, 14], [6, 15], [9, 15], [7, 16], [8, 16], [7, 14], [8, 14], [7, 15], [8, 15]]) g.fillRect(x, y, 1, 1);
  g.fillStyle = '#d36d27';
  for (const [x, y] of [[3, 16], [4, 16], [5, 15], [10, 14], [11, 14], [12, 13], [4, 17], [11, 13]]) g.fillRect(x, y, 1, 1);
  // hazard chevrons
  g.fillStyle = '#d9a92e'; for (let y = 22; y < 29; y += 3) for (let x = 0; x < 16; x++) if ((x + y) % 4 < 2) g.fillRect(x, y, 1, 1);
  g.clearRect(0, 36, 16, 4); g.fillStyle = '#2a2d33'; g.fillRect(2, 36, 12, 2);
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false;
  return t;
}

export function buildVillage(scene) {
  const B = new Builder();
  const vx = VILLAGE.x, vz = VILLAGE.z;
  const rng = mulberry32(3);
  const chimneys = [];
  const flames = [];
  const banners = [];
  const facing = (lx, lz) => Math.round(Math.atan2(-lx, -lz) / (Math.PI / 2)) * (Math.PI / 2);
  const homes = [
    [-36, 2, 8, 6.5, { chimney: true }], [36, 0, 8.5, 6.5, { chimney: true }], [-30, -22, 7.5, 6, {}], [30, -24, 7.5, 6, { plaster: true, chimney: true }],
    [0, -34, 12, 8, { h: 4, chimney: true }], [-19, 30, 7, 6, { plaster: true }], [19, 30, 7, 6, { chimney: true }], [-14, -30, 6.5, 5.5, { plaster: true }], [14, -31, 6.5, 5.5, {}],
  ];
  for (const [lx, lz, w, d, o] of homes) {
    let ry = facing(lx, lz);
    if (Math.abs(lx) > 15 && Math.abs(lz) > 20 && lz > 0) ry = lx < 0 ? Math.PI / 2 : -Math.PI / 2; // face the main road
    const r = house(B, vx + lx, vz + lz, ry, w, d, o);
    if (r.chimney) chimneys.push(r.chimney);
  }

  // ---- perimeter fence: posts, mesh panels, light tips ----
  const R = VILLAGE.r;
  const postGeo = new THREE.BoxGeometry(0.22, 1, 0.22).translate(0, 0.5, 0);
  const posts = [];
  const gapAngle = Math.PI / 2, gapHalf = 7.2 / R;
  const step = 3.2 / R;
  for (let a = 0; a < Math.PI * 2; a += step) {
    let da = Math.atan2(Math.sin(a - gapAngle), Math.cos(a - gapAngle));
    if (Math.abs(da) < gapHalf) continue;
    const x = vx + Math.cos(a) * R, z = vz + Math.sin(a) * R, y = heightAt(x, z);
    posts.push([x, y - 0.3, z, a]);
    // mesh panel to the next post
    let a2 = a + step, db = Math.atan2(Math.sin(a2 - gapAngle), Math.cos(a2 - gapAngle));
    if (Math.abs(db) >= gapHalf) {
      const x2 = vx + Math.cos(a2) * R, z2 = vz + Math.sin(a2) * R, y2 = heightAt(x2, z2);
      const mx = (x + x2) / 2, mz = (z + z2) / 2, my = (y + y2) / 2, len = Math.hypot(x2 - x, z2 - z), ang = -Math.atan2(z2 - z, x2 - x);
      const fm = frame(mx, my, mz, ang);
      B.box(fm, len, 0.12, 0.12, 0, 2.5, 0, C.steel);
      B.box(fm, len, 0.1, 0.1, 0, 0.4, 0, C.steel);
      B.box(fm, len - 0.1, 2.0, 0.04, 0, 1.45, 0, C.grate);
      B.box(fm, len * 0.5, 0.25, 0.06, 0, 1.9, 0.03, (Math.round(a * 50) % 3) ? C.yellow : C.dark);
    }
  }
  const postMat = new THREE.MeshLambertMaterial({ color: C.dark, flatShading: true });
  const postMesh = new THREE.InstancedMesh(postGeo, postMat, posts.length);
  const tm = new THREE.Matrix4();
  posts.forEach(([x, y, z], i) => { tm.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(1, 3.2, 1)); postMesh.setMatrixAt(i, tm); });
  postMesh.castShadow = postMesh.receiveShadow = true;
  scene.add(postMesh);
  const beacons = [];
  posts.forEach(([x, y, z], i) => { if (i % 3 === 0) { B.box(null, 0.3, 0.18, 0.3, x, y + 3.3, z, C.cyan, 0, 0, 0, true); } });
  colliders.push({ ring: [vx, vz, R, 0.45], gapAngle, gapHalf: gapHalf - 0.02 });

  // ---- gate: two pylons with a light frame across ----
  const gz = vz + R, gx = vx;
  const gy = heightAt(gx, gz) - 0.3;
  for (const s of [-1, 1]) {
    const tx = gx + s * 5;
    const m = frame(tx, gy, gz, 0);
    B.box(m, 3.2, 1.0, 3.2, 0, 0.5, 0, C.darker);
    B.box(m, 2.6, 9.0, 2.6, 0, 1.0 + 4.5, 0, C.hull);
    B.box(m, 2.7, 0.5, 2.7, 0, 3.0, 0, C.orange);
    B.box(m, 2.7, 0.3, 2.7, 0, 9.0, 0, C.dark);
    for (let k = 0; k < 4; k++) B.box(m, 0.1, 0.9, 0.1, 1.33 * -s, 4.2 + k * 1.1, 1.0, C.cyan, 0, 0, 0, true);
    B.box(m, 0.15, 3.0, 0.15, 0.6, 11.4, 0.6, C.steel);
    B.box(m, 0.3, 0.3, 0.3, 0.6, 13.0, 0.6, C.red, 0, 0, 0, true);
    beacons.push(new THREE.Vector3(tx + 0.6, gy + 13.0, gz + 0.6));
    colliders.push({ box: [tx - 1.7, gz - 1.7, tx + 1.7, gz + 1.7] });
    banners.push([tx, gy + 6.2, gz + 1.36]);
    // light bollard in front of each pylon
    const px = gx + s * 3.0, pz = gz + 2.6;
    const py = heightAt(px, pz);
    B.box(null, 0.35, 1.1, 0.35, px, py + 0.55, pz, C.dark);
    B.box(null, 0.38, 0.2, 0.38, px, py + 1.1, pz, C.win, 0, 0, 0, true);
  }
  {
    const m = frame(gx, gy, gz, 0);
    B.box(m, 7.6, 1.0, 2.2, 0, 9.6, 0, C.hullD);
    B.box(m, 7.4, 0.12, 0.1, 0, 9.2, 1.12, C.cyan, 0, 0, 0, true);
    B.box(m, 4.2, 0.9, 0.12, 0, 10.4, 1.1, C.dark);
    B.box(m, 3.8, 0.12, 0.14, 0, 10.4, 1.12, C.orange, 0, 0, 0, true);
    // scanner arch inside the gate
    B.box(m, 0.25, 0.25, 2.2, -3.6, 8.9, 0, C.steel); B.box(m, 0.25, 0.25, 2.2, 3.6, 8.9, 0, C.steel);
  }

  // ---- metal footbridge over the stream ----
  const bz0 = streamZ(0);
  const L = 7.5;
  const zA = bz0 + L, zB = bz0 - L; // south / north ends
  const hA = heightAt(0, zA), hB = heightAt(0, zB);
  const deckY = (z) => { const t = (zA - z) / (zA - zB); return hA + (hB - hA) * t + Math.sin(Math.PI * Math.min(1, Math.max(0, t))) * 0.9 + 0.12; };
  for (let z = zB; z <= zA; z += 0.6) {
    const y = deckY(z);
    B.box(null, 3.0, 0.1, 0.56, 0, y - 0.05, z, (Math.round(z * 1.7) % 2) ? C.grate : '#565a62');
  }
  for (const s of [-1, 1]) {
    for (let z = zB; z <= zA + 0.01; z += L / 4) {
      const y = deckY(z);
      B.box(null, 0.12, 1.1, 0.12, s * 1.5, y + 0.5, z, C.steel);
    }
    for (let z = zB; z < zA; z += 0.9) {
      const y0 = deckY(z), y1 = deckY(z + 0.9);
      B.box(null, 0.1, 0.1, 0.95, s * 1.5, (y0 + y1) / 2 + 1.05, z + 0.45, C.orange, Math.atan2(y0 - y1, 0.9), 0, 0);
    }
    B.box(null, 0.3, 0.45, L * 2, s * 1.4, (hA + hB) / 2 - 0.3, bz0, C.dark);
  }
  const bridgeHeight = (x, z) => (Math.abs(x) < 1.75 && z > zB - 0.2 && z < zA + 0.2) ? deckY(z) : -Infinity;

  // ---- props ----
  // water purifier in the square
  {
    const wx = vx, wz = vz - 6, wy = heightAt(wx, wz);
    B.geo(null, new THREE.CylinderGeometry(1.4, 1.5, 0.5, 14).translate(wx, wy + 0.25, wz), C.dark);
    B.geo(null, new THREE.CylinderGeometry(1.2, 1.2, 3.2, 14).translate(wx, wy + 2.1, wz), C.hull);
    for (const y of [1.0, 2.2, 3.4]) B.geo(null, new THREE.CylinderGeometry(1.25, 1.25, 0.14, 14).translate(wx, wy + y, wz), C.steel);
    B.geo(null, new THREE.CylinderGeometry(0.6, 1.2, 0.6, 14).translate(wx, wy + 4.0, wz), C.hullD);
    B.box(null, 0.12, 2.6, 0.5, wx + 1.22, wy + 2.1, wz, C.cyan, 0, 0, 0, true);
    for (const s of [-1, 1]) B.box(null, 3.2, 0.25, 0.25, wx + s * 2.4, wy + 0.9, wz, C.steel);
    colliders.push({ x: wx, z: wz, r: 1.6 });
  }
  // cargo containers, fuel canisters, supply crates
  const spots = [[-28, 14], [28, 16], [-8, 20], [9, 22], [-22, -6], [23, -8], [-6, -18], [6, -20], [-33, -12], [33, -14], [-12, 36], [12, 37]];
  for (const [lx, lz] of spots) {
    const x = vx + lx + (rng() - 0.5) * 2, z = vz + lz + (rng() - 0.5) * 2, y = heightAt(x, z);
    const kind = rng();
    if (kind < 0.33) {
      const ry = Math.round(rng() * 2) * Math.PI / 2, col = [C.orange, C.blue, C.teal, C.hullD][Math.floor(rng() * 4)];
      const m = frame(x, y, z, ry);
      B.box(m, 4.0, 2.2, 2.0, 0, 1.1, 0, col);
      for (let i = -1.7; i <= 1.71; i += 0.425) B.box(m, 0.08, 2.0, 2.06, i, 1.1, 0, new THREE.Color(col).multiplyScalar(0.8).getStyle());
      B.box(m, 4.06, 0.12, 2.06, 0, 2.2, 0, C.dark);
      colliders.push({ x, z, r: 1.9 });
    } else if (kind < 0.66) {
      for (let i = 0; i < 3; i++) {
        const bx = x + (i % 2) * 0.9, bz = z + (i > 1 ? 0.9 : 0);
        B.geo(null, new THREE.CylinderGeometry(0.38, 0.38, 1.1, 10).translate(bx, y + 0.55, bz), C.yellow);
        B.geo(null, new THREE.CylinderGeometry(0.4, 0.4, 0.12, 10).translate(bx, y + 0.8, bz), C.dark);
        B.geo(null, new THREE.CylinderGeometry(0.12, 0.12, 0.12, 6).translate(bx + 0.15, y + 1.15, bz), C.steel);
      }
      colliders.push({ x: x + 0.45, z: z + 0.45, r: 1.0 });
    } else {
      B.box(null, 1.1, 0.8, 0.9, x, y + 0.4, z, C.hullD, 0, rng(), 0);
      B.box(null, 1.12, 0.12, 0.92, x, y + 0.6, z, C.orange, 0, 0, 0);
      B.box(null, 0.8, 0.6, 0.7, x + 0.2, y + 1.1, z - 0.1, C.dark, 0, rng(), 0);
      colliders.push({ x, z, r: 0.8 });
    }
  }
  // trader's kiosk with an awning
  {
    const mx = vx + 10, mz = vz + 4, my = heightAt(mx, mz);
    const m = frame(mx, my, mz, -0.4);
    for (const a of [-1, 1]) for (const b of [-1, 1]) B.box(m, 0.14, 2.7, 0.14, a * 1.6, 1.35, b * 1.0, C.steel);
    B.box(m, 3.4, 1.0, 1.4, 0, 0.5, 0.2, C.hull);
    B.box(m, 3.42, 0.12, 1.42, 0, 1.0, 0.2, C.orange);
    B.box(m, 3.8, 0.1, 2.6, 0, 2.75, 0, C.dark, 0.18, 0, 0);
    B.box(m, 1.2, 0.7, 0.05, -0.8, 1.6, -0.3, C.cyan, -0.2, 0, 0, true);
    for (let i = 0; i < 4; i++) B.box(m, 0.4, 0.3, 0.4, -1.1 + i * 0.7, 1.2, 0.4, [C.yellow, C.teal, C.blue, C.orange][i]);
    colliders.push({ x: mx, z: mz, r: 1.8 });
  }
  // light posts along the main road and square
  const lampSpots = [[-4, 40], [4, 40], [-4, 28], [4, 28], [-4, 16], [4, 16], [-10, 2], [10, 2], [-16, -14], [16, -14], [0, -24]];
  for (const [lx, lz] of lampSpots) {
    const x = vx + lx, z = vz + lz, y = heightAt(x, z);
    B.box(null, 0.16, 3.2, 0.16, x, y + 1.6, z, C.dark);
    B.box(null, 0.9, 0.1, 0.22, x + (lx < 0 ? 0.35 : -0.35), y + 3.15, z, C.steel);
    B.box(null, 0.7, 0.06, 0.16, x + (lx < 0 ? 0.4 : -0.4), y + 3.08, z, '#e8f4ff', 0, 0, 0, true);
  }
  // comms masts with pennants near the hall
  const pennants = [];
  for (const s of [-1, 1]) {
    const x = vx + s * 8, z = vz - 26, y = heightAt(x, z);
    B.box(null, 0.22, 9, 0.22, x, y + 4.5, z, C.steel);
    B.box(null, 1.6, 0.08, 0.08, x, y + 8.2, z, C.steel);
    const dish = new THREE.CylinderGeometry(0.9, 0.15, 0.4, 12).rotateZ(s * 1.0).translate(x - s * 0.4, y + 7.4, z);
    B.geo(null, dish, C.hull);
    B.box(null, 0.25, 0.25, 0.25, x, y + 9.1, z, C.red, 0, 0, 0, true);
    beacons.push(new THREE.Vector3(x, y + 9.1, z));
    pennants.push([x, y + 6.2, z]);
  }

  const group = B.build();
  scene.add(group);

  // banners (cloth, swaying)
  const btex = bannerTexture();
  const bmat = new THREE.MeshLambertMaterial({ map: btex, side: THREE.DoubleSide, alphaTest: 0.5 });
  const bannerMeshes = [];
  for (const [x, y, z] of banners) {
    const g = new THREE.PlaneGeometry(1.4, 3.5, 1, 6);
    const m = new THREE.Mesh(g, bmat); m.position.set(x, y, z); m.castShadow = true;
    scene.add(m); bannerMeshes.push(m);
  }
  for (const [x, y, z] of pennants) {
    const g = new THREE.PlaneGeometry(2.6, 0.9, 8, 1); g.translate(1.3, 0, 0);
    const m = new THREE.Mesh(g, bmat); m.position.set(x, y, z); m.castShadow = true;
    m.userData.pennant = true;
    scene.add(m); bannerMeshes.push(m);
  }
  for (const m of bannerMeshes) m.userData.base = m.geometry.attributes.position.array.slice();

  // blinking red beacons on the pylons and masts
  const beaconMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.6, 0.3) });
  const flameMeshes = beacons.map((p) => {
    const f = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), beaconMat); f.position.copy(p); scene.add(f); return f;
  });

  return {
    group,
    bridgeHeight,
    gate: new THREE.Vector3(gx, gy, gz),
    elderSpot: new THREE.Vector3(gx + 2.6, 0, gz - 5),
    healerSpot: new THREE.Vector3(vx + 6, 0, vz - 2),
    chimneys,
    flames,
    update(t) {
      for (const m of bannerMeshes) {
        const p = m.geometry.attributes.position, b = m.userData.base;
        for (let i = 0; i < p.count; i++) {
          if (m.userData.pennant) {
            const x = b[i * 3];
            p.setZ(i, Math.sin(t * 3 + x * 1.4) * 0.18 * x / 2.6);
            p.setY(i, b[i * 3 + 1] - x * 0.08);
          } else {
            const y = b[i * 3 + 1];
            const k = (1.75 - y) / 3.5;
            p.setZ(i, Math.sin(t * 2.2 + y * 1.3) * 0.12 * k + k * k * 0.15);
          }
        }
        p.needsUpdate = true;
      }
      flameMeshes.forEach((f, i) => { f.visible = ((t * 0.8 + i * 0.37) % 1.6) < 0.35; });
    },
  };
}
