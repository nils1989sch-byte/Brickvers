// Collision against real geometry: triangles hashed into 2 m cells. Used for buildings that can be
// entered. Answers three questions: where is the floor, where is a wall, what does a ray hit.
import * as THREE from 'three';

const CELL = 2, OFF = 512, key = (i, j, k) => (i + OFF) + ((j + OFF) + (k + OFF) * 1024) * 1024;

export class TriGrid {
  constructor(geos) {
    let n = 0;
    for (const g of geos) n += (g.index ? g.index.count : g.attributes.position.count) / 3;
    this.T = new Float32Array(n * 9); this.N = new Float32Array(n * 3);
    this.cells = new Map();
    let t = 0;
    for (const g of geos) {
      const p = g.attributes.position.array, idx = g.index?.array, m = idx ? idx.length : p.length / 3;
      for (let q = 0; q < m; q += 3) {
        const o = t * 9, T = this.T;
        for (let v = 0; v < 3; v++) { const s = (idx ? idx[q + v] : q + v) * 3; T[o + v * 3] = p[s]; T[o + v * 3 + 1] = p[s + 1]; T[o + v * 3 + 2] = p[s + 2]; }
        const ux = T[o + 3] - T[o], uy = T[o + 4] - T[o + 1], uz = T[o + 5] - T[o + 2], vx = T[o + 6] - T[o], vy = T[o + 7] - T[o + 1], vz = T[o + 8] - T[o + 2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz);
        if (l < 1e-9) continue;
        nx /= l; ny /= l; nz /= l;
        this.N[t * 3] = nx; this.N[t * 3 + 1] = ny; this.N[t * 3 + 2] = nz;
        const lo = (a) => Math.floor((Math.min(T[o + a], T[o + 3 + a], T[o + 6 + a]) - 0.01) / CELL), hi = (a) => Math.floor((Math.max(T[o + a], T[o + 3 + a], T[o + 6 + a]) + 0.01) / CELL);
        const d0 = nx * T[o] + ny * T[o + 1] + nz * T[o + 2], reach = (Math.abs(nx) + Math.abs(ny) + Math.abs(nz)) * CELL / 2 + 0.02;
        for (let k = lo(2); k <= hi(2); k++) for (let j = lo(1); j <= hi(1); j++) for (let i = lo(0); i <= hi(0); i++) {
          if (Math.abs(nx * (i + 0.5) * CELL + ny * (j + 0.5) * CELL + nz * (k + 0.5) * CELL - d0) > reach) continue; // plane misses the cell
          const c = key(i, j, k), a = this.cells.get(c);
          if (a) a.push(t); else this.cells.set(c, [t]);
        }
        t++;
      }
    }
  }

  // highest walkable surface at (x, z) that is not above y; -Infinity if none within `depth`
  floor(x, y, z, depth = 60) {
    const i = Math.floor(x / CELL), k = Math.floor(z / CELL), T = this.T;
    for (let j = Math.floor(y / CELL), end = Math.floor((y - depth) / CELL); j >= end; j--) {
      const cell = this.cells.get(key(i, j, k)); if (!cell) continue;
      let best = -Infinity;
      for (const t of cell) {
        const ny = this.N[t * 3 + 1]; if (Math.abs(ny) < 0.5) continue;
        const o = t * 9, ax = T[o], az = T[o + 2], bx = T[o + 3], bz = T[o + 5], cx = T[o + 6], cz = T[o + 8];
        const e0 = (bx - ax) * (z - az) - (bz - az) * (x - ax), e1 = (cx - bx) * (z - bz) - (cz - bz) * (x - bx), e2 = (ax - cx) * (z - cz) - (az - cz) * (x - cx);
        if (!((e0 >= -1e-5 && e1 >= -1e-5 && e2 >= -1e-5) || (e0 <= 1e-5 && e1 <= 1e-5 && e2 <= 1e-5))) continue;
        const h = T[o + 1] - (this.N[t * 3] * (x - ax) + this.N[t * 3 + 2] * (z - az)) / ny;
        if (h <= y && h > best) best = h;
      }
      if (best > -Infinity && best >= j * CELL - 0.02) return best;
    }
    return -Infinity;
  }

  // push a sphere out of steep surfaces, horizontally; returns true if it touched something
  push(p, y, r) {
    let hit = false;
    const T = this.T, seen = this.seen || (this.seen = new Set()); seen.clear();
    const lo = (v) => Math.floor((v - r) / CELL), hi = (v) => Math.floor((v + r) / CELL);
    for (let k = lo(p.z); k <= hi(p.z); k++) for (let j = lo(y); j <= hi(y); j++) for (let i = lo(p.x); i <= hi(p.x); i++) {
      const cell = this.cells.get(key(i, j, k)); if (!cell) continue;
      for (const t of cell) {
        if (seen.has(t)) continue; seen.add(t);
        if (Math.abs(this.N[t * 3 + 1]) > 0.6) continue;
        const q = closest(T, t * 9, p.x, y, p.z);
        const dx = p.x - q[0], dy = y - q[1], dz = p.z - q[2], dd = dx * dx + dy * dy + dz * dz;
        if (dd >= r * r) continue;
        const h = Math.hypot(dx, dz), want = Math.sqrt(Math.max(0, r * r - dy * dy));
        if (h > 1e-5) { p.x += dx / h * (want - h); p.z += dz / h * (want - h); }
        else { p.x += this.N[t * 3] * want; p.z += this.N[t * 3 + 2] * want; }
        hit = true;
      }
    }
    return hit;
  }

  // distance to the first surface along a ray, or null
  ray(o, d, max) {
    const T = this.T, pos = [o.x, o.y, o.z], dir = [d.x, d.y, d.z], c = pos.map((v) => Math.floor(v / CELL)), step = dir.map(Math.sign);
    const next = dir.map((v, a) => (v === 0 ? Infinity : ((c[a] + (v > 0 ? 1 : 0)) * CELL - pos[a]) / v)), inc = dir.map((v) => (v === 0 ? Infinity : CELL / Math.abs(v)));
    for (let s = 0, at = 0; at < max && s < 600; s++) {
      const a = next[0] < next[1] ? (next[0] < next[2] ? 0 : 2) : (next[1] < next[2] ? 1 : 2), end = next[a];
      const cell = Math.abs(c[0]) < OFF && Math.abs(c[1]) < OFF && Math.abs(c[2]) < OFF ? this.cells.get(key(c[0], c[1], c[2])) : null;
      let best = Infinity;
      if (cell) for (const t of cell) { const h = hitTri(T, t * 9, o, d); if (h > 1e-3 && h < best) best = h; }
      if (best <= Math.min(end + 1e-3, max)) return best;
      c[a] += step[a]; at = end; next[a] += inc[a];
    }
    return null;
  }
}

function hitTri(T, o, p, d) {
  const ax = T[o], ay = T[o + 1], az = T[o + 2], ex = T[o + 3] - ax, ey = T[o + 4] - ay, ez = T[o + 5] - az, fx = T[o + 6] - ax, fy = T[o + 7] - ay, fz = T[o + 8] - az;
  const px = d.y * fz - d.z * fy, py = d.z * fx - d.x * fz, pz = d.x * fy - d.y * fx, det = ex * px + ey * py + ez * pz;
  if (Math.abs(det) < 1e-10) return -1;
  const sx = p.x - ax, sy = p.y - ay, sz = p.z - az, u = (sx * px + sy * py + sz * pz) / det; if (u < 0 || u > 1) return -1;
  const qx = sy * ez - sz * ey, qy = sz * ex - sx * ez, qz = sx * ey - sy * ex, v = (d.x * qx + d.y * qy + d.z * qz) / det; if (v < 0 || u + v > 1) return -1;
  return (fx * qx + fy * qy + fz * qz) / det;
}

const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), Q = new THREE.Vector3(), R = new THREE.Vector3(), tri = new THREE.Triangle(A, B, C), out = [0, 0, 0];
function closest(T, o, x, y, z) {
  A.fromArray(T, o); B.fromArray(T, o + 3); C.fromArray(T, o + 6); Q.set(x, y, z);
  tri.closestPointToPoint(Q, R); out[0] = R.x; out[1] = R.y; out[2] = R.z; return out;
}
