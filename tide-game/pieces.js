// Sand-moulded building pieces: real meshes for the look + a silhouette heightfield for the physics.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const prep = (g) => { g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; };

// hand-made wobble: push vertices a little along their horizontal direction
function wobble(g, amt = 0.018, seed = 0) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const r = Math.hypot(x, z);
    if (r < 1e-4) continue;
    const a = Math.atan2(z, x);
    const n = Math.sin(a * 7 + y * 5 + seed) * 0.6 + Math.sin(a * 13 - y * 9 + seed * 2) * 0.4;
    const s = 1 + (n * amt) / Math.max(r, 0.3);
    p.setX(i, x * s); p.setZ(i, z * s);
  }
  g.computeVertexNormals();
  return g;
}

function lathe(pts, seg = 44) {
  return prep(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg));
}
function box(w, h, d, x, y, z, ry = 0) {
  const g = new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.22);
  g.rotateY(ry); g.translate(x, y, z);
  return prep(g);
}
function finish(parts, wob = 0.018) {
  const g = mergeVertices(mergeGeometries(parts, false), 1e-4);
  wobble(g, wob, Math.random() * 10);
  const n = g.attributes.position.count;
  g.setAttribute('aMoist', new THREE.BufferAttribute(new Float32Array(n).fill(0.3), 1));
  g.setAttribute('aWater', new THREE.BufferAttribute(new Float32Array(n), 1));
  return g;
}

export const SHAPES = {
  // classic bucket tower: tapered, with the bucket's rings and a crenellated rim
  bucket: {
    label: 'Eimerturm', R: 0.97,
    geo() {
      const parts = [lathe([[0, 0], [0.97, 0], [0.97, 0.05], [0.94, 0.12], [0.9, 0.48], [0.93, 0.53], [0.93, 0.58], [0.89, 0.63],
        [0.85, 1.0], [0.88, 1.05], [0.88, 1.1], [0.84, 1.14], [0.8, 1.42], [0.83, 1.46], [0.83, 1.52], [0.62, 1.52], [0.6, 1.4], [0, 1.4]])];
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        parts.push(box(0.3, 0.28, 0.22, Math.cos(a) * 0.72, 1.65, Math.sin(a) * 0.72, -a + Math.PI / 2));
      }
      return finish(parts);
    },
    sil(lx, lz) { const d = Math.hypot(lx, lz); return d < 0.82 ? 1.52 : d < 0.97 ? 1.52 * (0.97 - d) / 0.15 : -1; },
  },
  // dripped spire on a round base
  spire: {
    label: 'Spitzturm', R: 0.64,
    geo() {
      return finish([lathe([[0, 0], [0.64, 0], [0.64, 0.05], [0.6, 0.1], [0.56, 0.85], [0.61, 0.9], [0.61, 0.98], [0.52, 1.02],
        [0.38, 1.4], [0.33, 1.47], [0.27, 1.75], [0.21, 1.82], [0.12, 2.2], [0.05, 2.42], [0, 2.46]])], 0.022);
    },
    sil(lx, lz) {
      const d = Math.hypot(lx, lz);
      if (d >= 0.64) return -1;
      const cone = 1.02 + (0.52 - d) / 0.52 * 1.44;
      return Math.max(Math.min(1.0, (0.64 - d) / 0.08 * 1.0), Math.min(cone, 2.46));
    },
  },
  // square keep pressed from a box mould
  keep: {
    label: 'Bergfried', R: 1.0,
    geo() {
      const body = new THREE.BoxGeometry(1.5, 1.25, 1.5, 8, 8, 8);
      const p = body.attributes.position;
      for (let i = 0; i < p.count; i++) { const t = (p.getY(i) + 0.625) / 1.25, s = 1 - t * 0.07; p.setX(i, p.getX(i) * s); p.setZ(i, p.getZ(i) * s); }
      body.translate(0, 0.625, 0);
      const parts = [prep(body)];
      const e = 0.6;
      for (const a of [-e, 0, e]) {
        parts.push(box(0.3, 0.28, 0.26, a, 1.39, e, 0), box(0.3, 0.28, 0.26, a, 1.39, -e, 0));
        if (a !== 0) continue;
      }
      parts.push(box(0.26, 0.28, 0.3, e, 1.39, 0), box(0.26, 0.28, 0.3, -e, 1.39, 0));
      return finish(parts, 0.012);
    },
    sil(lx, lz) { return Math.abs(lx) < 0.75 && Math.abs(lz) < 0.75 ? 1.25 : -1; },
  },
  // one wall section; a stroke places a chain of these
  wall: {
    label: 'Mauer', R: 0.4, step: 0.5,
    geo() {
      return finish([box(0.58, 0.72, 0.44, 0, 0.36, 0), box(0.26, 0.22, 0.44, 0, 0.83, 0)], 0.01);
    },
    sil(lx, lz) { return Math.abs(lx) < 0.29 && Math.abs(lz) < 0.22 ? 0.72 : -1; },
  },
};
