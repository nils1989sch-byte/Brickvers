// The village: timber longhouses with horned roof ridges, palisade, gate with banners,
// a bridge over the stream, and the little things that make it lived-in.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { VILLAGE, heightAt, streamZ, colliders } from './world.js';
import { mulberry32 } from './noise.js';

const C = {
  stone: '#77736e', stoneD: '#5e5a56', wood: '#7a5236', woodL: '#93673f', woodD: '#3e2a1c', roof: '#3b4354', roofD: '#2c3240',
  plaster: '#cbb89a', hay: '#d8b45a', cloth: '#2f5d9e', clothR: '#b5452f',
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
  const y0 = Math.min(heightAt(x - w / 2, z - d / 2), heightAt(x + w / 2, z + d / 2), heightAt(x, z), heightAt(x - w / 2, z + d / 2), heightAt(x + w / 2, z - d / 2)) - 0.2;
  const m = frame(x, y0, z, ry);
  const H = opts.h || 3.2;
  const fh = 0.8;
  B.box(m, w + 0.5, fh, d + 0.5, 0, fh / 2, 0, C.stone);
  // stone course detail
  for (let i = -w / 2; i < w / 2; i += 1.1) B.box(m, 0.9, 0.3, 0.1, i + 0.5, fh * 0.55, d / 2 + 0.26, C.stoneD);
  B.box(m, w, H, d, 0, fh + H / 2, 0, opts.plaster ? C.plaster : C.wood);
  // timber frame
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box(m, 0.35, H + 0.1, 0.35, sx * w / 2, fh + H / 2, sz * d / 2, C.woodD);
  B.box(m, w + 0.1, 0.25, d + 0.1, 0, fh + H - 0.1, 0, C.woodD);
  B.box(m, w + 0.08, 0.18, d + 0.08, 0, fh + 0.1, 0, C.woodD);
  // vertical planks
  for (let i = -w / 2 + 0.9; i < w / 2 - 0.4; i += 0.9) { B.box(m, 0.1, H, 0.06, i, fh + H / 2, d / 2 + 0.03, C.woodL); B.box(m, 0.1, H, 0.06, i, fh + H / 2, -d / 2 - 0.03, C.woodL); }
  // gable volume
  const pitch = 0.75;
  const gh = d / 2 * pitch;
  B.prism(m, w, d, gh, 0, fh + H, 0, opts.plaster ? C.plaster : C.wood);
  // roof slabs
  const ang = Math.atan(pitch);
  const slab = (d / 2 + 0.9) / Math.cos(ang);
  for (const s of [-1, 1]) {
    const cy = fh + H + gh / 2 - 0.25 + 0.15, cz = s * d / 4 + s * 0.3;
    B.box(m, w + 1.6, 0.3, slab, 0, cy - 0.05, cz + s * 0.15, C.roof, s * ang, 0, 0);
    // shingle rows
    for (let k = 0; k < 4; k++) {
      const t = (k + 0.5) / 4 - 0.5;
      B.box(m, w + 1.7, 0.08, 0.14, 0, cy + 0.12 - t * slab * Math.sin(ang) * s * s, cz + s * 0.15 + t * slab * Math.cos(ang) * s, C.roofD, s * ang, 0, 0);
    }
  }
  const ry2 = fh + H + gh + 0.12;
  B.box(m, w + 2.0, 0.32, 0.4, 0, ry2, 0, C.woodD);
  // horned ridge ends
  for (const s of [-1, 1]) {
    const bx = s * (w / 2 + 1.0);
    B.box(m, 0.4, 0.5, 0.35, bx, ry2 + 0.25, 0, C.woodD, 0, 0, -s * 0.4);
    B.box(m, 0.34, 0.6, 0.3, bx + s * 0.25, ry2 + 0.7, 0, C.woodD, 0, 0, -s * 0.9);
    B.box(m, 0.28, 0.45, 0.26, bx + s * 0.62, ry2 + 0.95, 0, C.woodD, 0, 0, -s * 1.5);
    B.box(m, 0.22, 0.3, 0.22, bx + s * 0.85, ry2 + 0.8, 0, C.woodD, 0, 0, -s * 2.3);
  }
  // door + lantern
  B.box(m, 1.3, 2.2, 0.12, 0, fh + 1.1, d / 2 + 0.07, '#3a2618');
  B.box(m, 1.7, 0.2, 0.25, 0, fh + 2.3, d / 2 + 0.1, C.woodD);
  B.box(m, 0.25, 0.32, 0.25, 1.1, fh + 2.0, d / 2 + 0.25, '#ffcf73', 0, 0, 0, true);
  // windows
  const win = (lx, lz, ry) => {
    const g = new THREE.Matrix4().multiplyMatrices(m, frame(lx, 0, lz, ry));
    B.box(g, 0.95, 0.95, 0.1, 0, fh + H * 0.58, 0, C.woodD);
    B.box(g, 0.7, 0.7, 0.12, 0, fh + H * 0.58, 0.02, '#ffc865', 0, 0, 0, true);
    B.box(g, 0.08, 0.7, 0.14, 0, fh + H * 0.58, 0.03, C.woodD);
  };
  for (let i = -w / 2 + 1.6; i <= w / 2 - 1.4; i += 2.6) { if (Math.abs(i) > 1.2) win(i, d / 2 + 0.05, 0); win(i, -d / 2 - 0.05, Math.PI); }
  win(w / 2 + 0.05, 0, Math.PI / 2); win(-w / 2 - 0.05, 0, -Math.PI / 2);
  if (opts.chimney) B.box(m, 0.8, 2.2, 0.8, w * 0.28, fh + H + gh * 0.6, -d * 0.18, C.stoneD);
  // collider (rotations are multiples of 90 degrees)
  const rot = Math.round(ry / (Math.PI / 2)) % 2 !== 0;
  const hw = (rot ? d : w) / 2 + 0.3, hd = (rot ? w : d) / 2 + 0.3;
  colliders.push({ box: [x - hw, z - hd, x + hw, z + hd] });
  return { chimney: opts.chimney ? new THREE.Vector3(w * 0.28, fh + H + gh * 0.6 + 1.2, -d * 0.18).applyMatrix4(m) : null };
}

function bannerTexture() {
  const c = document.createElement('canvas'); c.width = 16; c.height = 40;
  const g = c.getContext('2d');
  g.fillStyle = '#244b8c'; g.fillRect(0, 0, 16, 40);
  g.fillStyle = '#1a3767'; g.fillRect(0, 0, 2, 40); g.fillRect(14, 0, 2, 40);
  g.fillStyle = '#d7aa3c'; g.fillRect(0, 2, 16, 2);
  // stylised sun-and-leaf emblem
  g.fillStyle = '#e8c25a';
  for (const [x, y] of [[7, 12], [8, 12], [6, 13], [9, 13], [6, 14], [9, 14], [7, 15], [8, 15], [7, 10], [8, 10], [4, 13], [11, 13], [5, 11], [10, 11], [5, 16], [10, 16], [7, 17], [8, 17]]) g.fillRect(x, y, 1, 1);
  g.fillStyle = '#7fbf4a'; for (let y = 19; y < 30; y++) g.fillRect(7 + (y % 3 === 0 ? 1 : 0), y, 1, 1);
  g.fillRect(6, 23, 1, 1); g.fillRect(5, 22, 1, 1); g.fillRect(9, 26, 1, 1); g.fillRect(10, 25, 1, 1);
  // swallowtail end
  g.clearRect(5, 35, 6, 5); g.clearRect(6, 33, 4, 2); g.clearRect(7, 32, 2, 1);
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

  // ---- palisade ----
  const R = VILLAGE.r;
  const logGeo = mergeGeometries([new THREE.CylinderGeometry(0.26, 0.3, 1, 6).translate(0, 0.5, 0), new THREE.ConeGeometry(0.26, 0.55, 6).translate(0, 1.27, 0)]);
  const logs = [];
  const gapAngle = Math.PI / 2, gapHalf = 7.2 / R;
  for (let a = 0; a < Math.PI * 2; a += 0.5 / R) {
    let da = Math.atan2(Math.sin(a - gapAngle), Math.cos(a - gapAngle));
    if (Math.abs(da) < gapHalf) continue;
    const x = vx + Math.cos(a) * R, z = vz + Math.sin(a) * R;
    logs.push([x, heightAt(x, z) - 0.4, z, 3.2 + rng() * 0.8, rng()]);
  }
  const logMat = new THREE.MeshLambertMaterial({ color: '#6a4a30', flatShading: true });
  const logMesh = new THREE.InstancedMesh(logGeo, logMat, logs.length);
  const tm = new THREE.Matrix4(); const col = new THREE.Color();
  logs.forEach(([x, y, z, h, r], i) => {
    tm.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler((r - 0.5) * 0.06, r * 6, 0)), new THREE.Vector3(1, h / 1.3, 1));
    logMesh.setMatrixAt(i, tm);
    logMesh.setColorAt(i, col.set('#6a4a30').offsetHSL(0, 0, (r - 0.5) * 0.1));
  });
  logMesh.castShadow = logMesh.receiveShadow = true;
  scene.add(logMesh);
  // cross rails
  for (let a = 0; a < Math.PI * 2; a += 3 / R) {
    let da = Math.atan2(Math.sin(a - gapAngle), Math.cos(a - gapAngle));
    if (Math.abs(da) < gapHalf + 0.03) continue;
    const x = vx + Math.cos(a) * (R - 0.35), z = vz + Math.sin(a) * (R - 0.35);
    B.box(null, 3.1, 0.18, 0.18, 0, 0, 0, C.woodD);
    const g = B.geos[B.geos.length - 1];
    g.applyMatrix4(frame(x, heightAt(x, z) + 1.6, z, -a + Math.PI / 2));
  }
  colliders.push({ ring: [vx, vz, R, 0.45], gapAngle, gapHalf: gapHalf - 0.02 });

  // ---- gate ----
  const gz = vz + R, gx = vx;
  const gy = heightAt(gx, gz) - 0.3;
  for (const s of [-1, 1]) {
    const tx = gx + s * 5;
    const m = frame(tx, gy, gz, 0);
    B.box(m, 3.4, 1.6, 3.4, 0, 0.8, 0, C.stone);
    B.box(m, 3.0, 5.6, 3.0, 0, 1.6 + 2.8, 0, C.wood);
    for (const a of [-1, 1]) for (const b of [-1, 1]) B.box(m, 0.4, 5.8, 0.4, a * 1.5, 1.6 + 2.9, b * 1.5, C.woodD);
    B.box(m, 3.8, 0.35, 3.8, 0, 7.3, 0, C.woodD);
    // railing posts on top
    for (const a of [-1, 1]) for (const b of [-1, 1]) B.box(m, 0.22, 1.1, 0.22, a * 1.7, 8.0, b * 1.7, C.woodD);
    // pyramid roof
    const roof = new THREE.ConeGeometry(3.4, 2.6, 4, 1).toNonIndexed(); roof.rotateY(Math.PI / 4); roof.translate(0, 9.9, 0);
    B.geo(m, roof, C.roof);
    B.box(m, 0.3, 1.0, 0.3, 0, 11.4, 0, C.woodD);
    // slits
    B.box(m, 0.25, 0.9, 0.1, 0, 5.4, 1.55, '#1c1410');
    colliders.push({ box: [tx - 1.9, gz - 1.9, tx + 1.9, gz + 1.9] });
    banners.push([tx + s * -0.0, gy + 4.4, gz + 1.62]);
    // torch on a post in front of each tower
    const px = gx + s * 3.0, pz = gz + 2.6;
    const py = heightAt(px, pz);
    B.box(null, 0.2, 2.4, 0.2, px, py + 1.2, pz, C.woodD);
    B.box(null, 0.45, 0.3, 0.45, px, py + 2.4, pz, '#2a2020');
    flames.push(new THREE.Vector3(px, py + 2.75, pz));
  }
  // gate bridge between the towers + small roof
  {
    const m = frame(gx, gy, gz, 0);
    B.box(m, 7.2, 0.6, 2.6, 0, 6.6, 0, C.wood);
    B.box(m, 7.6, 0.2, 0.2, 0, 7.6, 1.2, C.woodD); B.box(m, 7.6, 0.2, 0.2, 0, 7.6, -1.2, C.woodD);
    for (let i = -3; i <= 3; i += 1.5) { B.box(m, 0.18, 1.0, 0.18, i, 7.1, 1.2, C.woodD); B.box(m, 0.18, 1.0, 0.18, i, 7.1, -1.2, C.woodD); }
    B.prism(m, 7.8, 3.6, 1.6, 0, 8.6, 0, C.roof);
    B.box(m, 8.6, 0.25, 0.3, 0, 10.25, 0, C.woodD);
    for (const s of [-1, 1]) { B.box(m, 0.3, 0.5, 0.3, s * 4.4, 10.5, 0, C.woodD, 0, 0, -s * 0.6); B.box(m, 0.26, 0.45, 0.26, s * 4.75, 10.85, 0, C.woodD, 0, 0, -s * 1.3); }
    // hanging sign beam
    B.box(m, 6.2, 0.35, 0.35, 0, 6.1, 1.4, C.woodD);
  }

  // ---- bridge over the stream ----
  const bz0 = streamZ(0);
  const L = 7.5;
  const zA = bz0 + L, zB = bz0 - L; // south / north ends
  const hA = heightAt(0, zA), hB = heightAt(0, zB);
  const deckY = (z) => { const t = (zA - z) / (zA - zB); return hA + (hB - hA) * t + Math.sin(Math.PI * Math.min(1, Math.max(0, t))) * 0.9 + 0.12; };
  for (let z = zB; z <= zA; z += 0.45) {
    const y = deckY(z);
    B.box(null, 3.2, 0.14, 0.4, 0, y - 0.07, z, (Math.round(z * 2.2) % 2) ? C.woodL : C.wood);
  }
  for (const s of [-1, 1]) {
    for (let z = zB; z <= zA + 0.01; z += L / 3) {
      const y = deckY(z);
      B.box(null, 0.2, 1.2, 0.2, s * 1.6, y + 0.45, z, C.woodD);
    }
    for (let z = zB; z < zA; z += 0.9) {
      const y0 = deckY(z), y1 = deckY(z + 0.9);
      B.box(null, 0.14, 0.14, 0.95, s * 1.6, (y0 + y1) / 2 + 1.0, z + 0.45, C.woodL, Math.atan2(y0 - y1, 0.9), 0, 0);
    }
    // support beams into the bank
    B.box(null, 0.3, 0.3, L * 2, s * 1.4, (hA + hB) / 2 - 0.3, bz0, C.woodD);
  }
  const bridgeHeight = (x, z) => (Math.abs(x) < 1.75 && z > zB - 0.2 && z < zA + 0.2) ? deckY(z) : -Infinity;

  // ---- props ----
  // well in the square
  {
    const wx = vx, wz = vz - 6, wy = heightAt(wx, wz);
    const ring = new THREE.CylinderGeometry(1.3, 1.4, 1.0, 10, 1, true).toNonIndexed(); ring.translate(wx, wy + 0.5, wz); B.geo(null, ring, C.stone);
    const inner = new THREE.CylinderGeometry(1.15, 1.15, 0.1, 10).toNonIndexed(); inner.translate(wx, wy + 0.6, wz); B.geo(null, inner, '#2f4f68');
    for (const s of [-1, 1]) B.box(null, 0.2, 2.4, 0.2, wx + s * 1.25, wy + 1.2, wz, C.woodD);
    const r = new THREE.ConeGeometry(1.9, 1.0, 4).toNonIndexed(); r.rotateY(Math.PI / 4); r.translate(wx, wy + 2.8, wz); B.geo(null, r, C.roof);
    B.box(null, 2.6, 0.16, 0.16, wx, wy + 2.0, wz, C.wood);
    colliders.push({ x: wx, z: wz, r: 1.5 });
  }
  // haystacks, barrels, crates
  const spots = [[-28, 14], [28, 16], [-8, 20], [9, 22], [-22, -6], [23, -8], [-6, -18], [6, -20], [-33, -12], [33, -14], [-12, 36], [12, 37]];
  for (const [lx, lz] of spots) {
    const x = vx + lx + (rng() - 0.5) * 2, z = vz + lz + (rng() - 0.5) * 2, y = heightAt(x, z);
    const kind = rng();
    if (kind < 0.33) {
      const h = new THREE.CylinderGeometry(1.0, 1.25, 1.3, 8).toNonIndexed(); h.translate(x, y + 0.65, z); B.geo(null, h, C.hay);
      const t = new THREE.ConeGeometry(1.05, 0.9, 8).toNonIndexed(); t.translate(x, y + 1.75, z); B.geo(null, t, '#c9a24a');
      colliders.push({ x, z, r: 1.2 });
    } else if (kind < 0.66) {
      for (let i = 0; i < 3; i++) {
        const bx = x + (i % 2) * 0.9, bz = z + (i > 1 ? 0.9 : 0);
        const b = new THREE.CylinderGeometry(0.42, 0.42, 1.0, 8).toNonIndexed(); b.translate(bx, y + 0.5, bz); B.geo(null, b, '#6e4a2c');
        const band = new THREE.CylinderGeometry(0.45, 0.45, 0.08, 8).toNonIndexed(); band.translate(bx, y + 0.75, bz); B.geo(null, band, '#2b2b2b');
      }
      colliders.push({ x: x + 0.45, z: z + 0.45, r: 1.0 });
    } else {
      B.box(null, 1.0, 1.0, 1.0, x, y + 0.5, z, C.woodL, 0, rng(), 0);
      B.box(null, 0.8, 0.8, 0.8, x + 0.2, y + 1.4, z - 0.1, C.wood, 0, rng(), 0);
      colliders.push({ x, z, r: 0.8 });
    }
  }
  // market stall
  {
    const mx = vx + 10, mz = vz + 4, my = heightAt(mx, mz);
    const m = frame(mx, my, mz, -0.4);
    for (const a of [-1, 1]) for (const b of [-1, 1]) B.box(m, 0.18, 2.6, 0.18, a * 1.6, 1.3, b * 1.0, C.woodD);
    B.box(m, 3.4, 0.9, 1.6, 0, 0.45, 0.2, C.woodL);
    for (let i = 0; i < 6; i++) B.box(m, 0.6, 0.08, 2.6, -1.5 + i * 0.6, 2.7 + (i % 2) * 0.02, 0, i % 2 ? '#e9dcc0' : C.clothR, 0.25, 0, 0);
    // produce
    for (let i = 0; i < 5; i++) B.box(m, 0.35, 0.3, 0.35, -1.2 + i * 0.6, 1.05, 0.3, ['#d9a23a', '#a5c34a', '#c0462f', '#d9a23a', '#7a4ea6'][i]);
    colliders.push({ x: mx, z: mz, r: 1.8 });
  }
  // lamp posts along the main road and square
  const lampSpots = [[-4, 40], [4, 40], [-4, 28], [4, 28], [-4, 16], [4, 16], [-10, 2], [10, 2], [-16, -14], [16, -14], [0, -24]];
  for (const [lx, lz] of lampSpots) {
    const x = vx + lx, z = vz + lz, y = heightAt(x, z);
    B.box(null, 0.18, 2.8, 0.18, x, y + 1.4, z, C.woodD);
    B.box(null, 0.7, 0.12, 0.12, x + (lx < 0 ? 0.3 : -0.3), y + 2.75, z, C.woodD);
    B.box(null, 0.32, 0.4, 0.32, x + (lx < 0 ? 0.55 : -0.55), y + 2.45, z, '#ffcf73', 0, 0, 0, true);
  }
  // flag poles with long pennants near the hall
  const pennants = [];
  for (const s of [-1, 1]) {
    const x = vx + s * 8, z = vz - 26, y = heightAt(x, z);
    B.box(null, 0.2, 7, 0.2, x, y + 3.5, z, C.woodD);
    pennants.push([x, y + 6.4, z]);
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

  // torch flames: small flickering glow quads
  const flameMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.6, 0.4) });
  const flameMeshes = flames.map((p) => {
    const f = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), flameMat); f.position.copy(p); scene.add(f); return f;
  });

  return {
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
      flameMeshes.forEach((f, i) => {
        const s = 0.85 + Math.sin(t * 17 + i * 3) * 0.12 + Math.sin(t * 29 + i) * 0.08;
        f.scale.set(s, s * 1.4, s); f.rotation.y = t * 2;
      });
    },
  };
}
