// Building system: towers with levels and roofs, drawn walls with gates and windows,
// structural damage (water soaking, undermining) and undo.
// Every piece is a real mesh for the look and also stamps its silhouette into the
// simulation heightfield so water flows around it (and through gates).
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const LEVEL_H = 0.8;
export const WALL_H = [0, 0.9, 1.6, 2.3];
const MERLON_P = 0.44, MERLON_H = 0.2;
const WALL_BOTTOM = -0.25;

// ---------- geometry helpers ----------
const prep = (g) => { if (g.attributes.uv) g.deleteAttribute('uv'); if (g.attributes.uv1) g.deleteAttribute('uv1'); return g.index ? g.toNonIndexed() : g; };
const lathe = (pts, seg = 44) => prep(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(Math.max(0, x), y)), seg));
function rbox(w, h, d, x, y, z, ry = 0, r = 0.04) {
  const g = new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.2, h / 2.2, d / 2.2));
  g.rotateY(ry); g.translate(x, y, z);
  return prep(g);
}
function radialWobble(g, amt, seed) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z);
    if (r < 1e-4) continue;
    const a = Math.atan2(z, x);
    const n = Math.sin(a * 7 + y * 5 + seed) * 0.6 + Math.sin(a * 13 - y * 9 + seed * 2) * 0.4;
    const s = 1 + (n * amt) / Math.max(r, 0.3);
    p.setX(i, x * s); p.setZ(i, z * s);
  }
}
function sandify(g, moist = 0.3) {
  const n = g.attributes.position.count;
  g.setAttribute('aMoist', new THREE.BufferAttribute(new Float32Array(n).fill(moist), 1));
  g.setAttribute('aWater', new THREE.BufferAttribute(new Float32Array(n), 1));
  return g;
}
function finishSmooth(parts, wob, seed) {
  const g = mergeVertices(mergeGeometries(parts, false), 1e-4);
  radialWobble(g, wob, seed);
  g.computeVertexNormals();
  return sandify(g);
}
// arched window / door decal facing +z
function archDecal(w, h) {
  const s = new THREE.Shape();
  const r = w / 2;
  s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, h - r);
  s.absarc(0, h - r, r, 0, Math.PI, false);
  s.lineTo(-r, 0);
  return prep(new THREE.ShapeGeometry(s, 8));
}
function placed(g, x, y, z, ry) { g.rotateY(ry); g.translate(x, y, z); return g; }

// ---------- tower geometry ----------
function roofHeight(p) {
  if (p.roof === 'dome') return (p.shape === 'round' ? p.rTop() + 0.08 : p.side() * 0.45) * 0.95 + 0.3;
  return p.shape === 'round' ? Math.max(0.95, p.rTop() * 1.8) : p.side() * 0.72;
}
function domePts(r, base) {
  const pts = [];
  for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI / 2; pts.push([r * Math.cos(a), base + r * 0.95 * Math.sin(a)]); }
  const top = base + r * 0.95;
  pts.push([0.06, top + 0.02], [0.07, top + 0.1], [0.03, top + 0.26], [0, top + 0.3]);
  return pts;
}
function towerGeometry(p) {
  const parts = [], wins = [];
  const H = p.height(), seed = p.seed;
  if (p.shape === 'round') {
    const levels = p.pillar ? 1 : p.levels, lh = H / levels;
    const rAt = (y) => p.R * (1 - (p.pillar ? 0.02 : 0.035) * y / LEVEL_H);
    const pts = [[0, WALL_BOTTOM], [p.R + 0.02, WALL_BOTTOM], [p.R + 0.02, 0]];
    for (let L = 0; L < levels; L++) {
      const y0 = L * lh, y1 = y0 + lh;
      pts.push([rAt(y0), y0 + 0.05], [rAt(y0) - 0.02, y0 + 0.12], [rAt(y1) - 0.01, y1 - 0.1], [rAt(y1) + 0.035, y1 - 0.06], [rAt(y1) + 0.035, y1]);
    }
    const rt = rAt(H);
    if (p.roof === 'dome') {
      pts.push([rt + 0.12, H], [rt + 0.13, H + 0.08], [rt + 0.06, H + 0.1], ...domePts(rt + 0.06, H + 0.1));
    } else if (p.roof) {
      const rh = roofHeight(p);
      pts.push([rt + 0.15, H], [rt + 0.16, H + 0.07], [rt * 0.62, H + rh * 0.38], [rt * 0.25, H + rh * 0.8], [0.04, H + rh], [0, H + rh + 0.02]);
    } else {
      pts.push([rt + 0.06, H + 0.04], [rt + 0.06, H + 0.12], [rt - 0.15, H + 0.12], [rt - 0.17, H], [0, H]);
      const n = Math.max(4, Math.round((2 * Math.PI * rt) / 0.42));
      const mw = Math.min(0.22, (2 * Math.PI * rt) / n * 0.55);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + seed;
        parts.push(rbox(mw, 0.2, 0.17, Math.cos(a) * (rt - 0.04), H + 0.21, Math.sin(a) * (rt - 0.04), -a + Math.PI / 2, 0.035));
      }
    }
    parts.push(lathe(pts));
    if (!p.pillar) {
      for (let L = 0; L < p.levels; L++) {
        if (L === 0 && p.levels > 1) {
          // a door at ground level
          const a = seed * 3.1, r = rAt(0.3) + 0.022;
          wins.push(placed(archDecal(0.3, 0.52), Math.cos(a) * r, 0.0, Math.sin(a) * r, Math.PI / 2 - a));
          continue;
        }
        if (L === 0) continue;
        for (let w = 0; w < 3; w++) {
          const a = seed * 1.7 + L * 0.9 + w * 2.094, y = L * lh + lh * 0.3, r = rAt(y + 0.15) + 0.022;
          wins.push(placed(archDecal(0.17, 0.3), Math.cos(a) * r, y, Math.sin(a) * r, Math.PI / 2 - a));
          const rs = rAt(y) + 0.03;
          parts.push(rbox(0.26, 0.05, 0.09, Math.cos(a) * rs, y - 0.03, Math.sin(a) * rs, Math.PI / 2 - a, 0.02));
        }
      }
    }
    return { body: finishSmooth(parts, 0.008, seed), windows: wins.length ? mergeGeometries(wins, false) : null };
  }
  // square keep
  const S = p.side(), levels = p.levels;
  for (let L = 0; L < levels; L++) {
    const sL = S * (1 - 0.03 * L), y0 = L * LEVEL_H;
    parts.push(rbox(sL, LEVEL_H + (L === 0 ? -WALL_BOTTOM : 0), sL, 0, y0 + LEVEL_H / 2 + (L === 0 ? WALL_BOTTOM / 2 : 0), 0, 0, 0.05));
    parts.push(rbox(sL + 0.08, 0.07, sL + 0.08, 0, y0 + LEVEL_H - 0.03, 0, 0, 0.025));
    if (L >= 1 || levels === 1) {
      for (let f = 0; f < 4; f++) {
        if (L === 0) continue;
        const a = (f * Math.PI) / 2, d = sL / 2 + 0.012, y = y0 + LEVEL_H * 0.25;
        wins.push(placed(archDecal(0.18, 0.32), Math.sin(a) * d, y, Math.cos(a) * d, a));
      }
    }
    if (L === 0 && levels > 1) wins.push(placed(archDecal(0.32, 0.55), 0, 0, sL / 2 + 0.012, 0));
  }
  const sT = S * (1 - 0.03 * levels);
  if (p.roof === 'dome') {
    parts.push(rbox(sT + 0.16, 0.08, sT + 0.16, 0, H + 0.04, 0, 0, 0.03));
    parts.push(rbox(sT * 0.82, 0.22, sT * 0.82, 0, H + 0.19, 0, 0, 0.05));
    parts.push(lathe([[0, H + 0.3], ...domePts(sT * 0.43, H + 0.3)], 36));
  } else if (p.roof) {
    const rh = roofHeight(p);
    parts.push(rbox(sT + 0.16, 0.08, sT + 0.16, 0, H + 0.04, 0, 0, 0.03));
    const cone = new THREE.ConeGeometry(sT * 0.76, rh, 4, 3); cone.rotateY(Math.PI / 4); cone.translate(0, H + 0.08 + rh / 2, 0);
    parts.push(prep(cone));
  } else {
    const c = Math.max(2, Math.round(sT / 0.42));
    for (let i = 0; i < c; i++) {
      const t = -sT / 2 + 0.1 + (i / (c - 1)) * (sT - 0.2);
      parts.push(rbox(0.2, 0.2, 0.17, t, H + 0.1, sT / 2 - 0.08), rbox(0.2, 0.2, 0.17, t, H + 0.1, -sT / 2 + 0.08));
      if (i > 0 && i < c - 1) parts.push(rbox(0.17, 0.2, 0.2, sT / 2 - 0.08, H + 0.1, t), rbox(0.17, 0.2, 0.2, -sT / 2 + 0.08, H + 0.1, t));
    }
  }
  const g = mergeGeometries(parts, false);
  g.computeVertexNormals();
  return { body: sandify(g), windows: wins.length ? mergeGeometries(wins, false) : null };
}

// ---------- wall paths ----------
function chaikin(pts, it = 2) {
  for (let n = 0; n < it; n++) {
    if (pts.length < 3) return pts;
    const out = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      out.push({ x: a.x * 0.75 + b.x * 0.25, z: a.z * 0.75 + b.z * 0.25 }, { x: a.x * 0.25 + b.x * 0.75, z: a.z * 0.25 + b.z * 0.75 });
    }
    out.push(pts[pts.length - 1]);
    out.splice(1, 1); out.splice(out.length - 2, 1); // keep the exact end points
    pts = out;
  }
  return pts;
}
function resample(pts, step) {
  const out = [{ x: pts[0].x, z: pts[0].z, s: 0 }];
  let s = 0, carry = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z);
    let d = step - carry;
    while (d <= L) { const t = d / L; s += step; out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, s }); d += step; }
    carry = L - (d - step);
  }
  const last = pts[pts.length - 1], pl = out[out.length - 1], rem = Math.hypot(last.x - pl.x, last.z - pl.z);
  if (rem > step * 0.3) out.push({ x: last.x, z: last.z, s: pl.s + rem });
  else { pl.x = last.x; pl.z = last.z; }
  for (let i = 0; i < out.length; i++) {
    const a = out[Math.max(0, i - 1)], b = out[Math.min(out.length - 1, i + 1)];
    const tx = b.x - a.x, tz = b.z - a.z, l = Math.hypot(tx, tz) || 1;
    out[i].tx = tx / l; out[i].tz = tz / l; out[i].nx = -tz / l; out[i].nz = tx / l;
  }
  return out;
}

export function createBuilder(ctx) {
  const { scene, beach, sandMat, spawnGrain, toast } = ctx;
  const { N, dx, size } = beach;
  const half = size / 2;
  const owner = new Int32Array(N * N).fill(-1);
  const ground = new Float32Array(N * N);
  const pieces = [];
  const paths = [];
  const history = [];
  const darkMat = new THREE.MeshStandardMaterial({ color: '#3f2d22', roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const ghostMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.4, depthWrite: false });

  const gH = (k) => (owner[k] >= 0 ? ground[k] : beach.H[k]);
  function groundAt(x, z) {
    let fi = (x + half) / dx - 0.5, fj = (z + half) / dx - 0.5;
    fi = Math.min(N - 1.001, Math.max(0, fi)); fj = Math.min(N - 1.001, Math.max(0, fj));
    const i = fi | 0, j = fj | 0, a = fi - i, b = fj - j, k = j * N + i;
    return (gH(k) * (1 - a) + gH(k + 1) * a) * (1 - b) + (gH(k + N) * (1 - a) + gH(k + N + 1) * a) * b;
  }
  function cellsAround(x, z, R, fn) {
    const ci = (x + half) / dx - 0.5, cj = (z + half) / dx - 0.5, r = Math.ceil(R / dx) + 1;
    for (let j = Math.floor(cj - r); j <= Math.ceil(cj + r); j++) for (let i = Math.floor(ci - r); i <= Math.ceil(ci + r); i++) {
      if (i < 0 || j < 0 || i >= N || j >= N) continue;
      fn(j * N + i, -half + (i + 0.5) * dx - x, -half + (j + 0.5) * dx - z);
    }
  }
  const inBounds = (x, z, R) => Math.abs(x) + R < half - 7 * dx && z - R > -half + 7 * dx && z + R < half - 3 * dx;

  // ---------- stamping into the heightfield ----------
  function stamp(p) {
    const fp = p.sil();
    if (!fp || (!fp.length && !p.allowEmpty)) return false;
    for (let n = 0; n < fp.length; n += 2) if (beach.lock[fp[n]]) return false;
    p.cells = []; p.targets = [];
    const set = new Set();
    for (let n = 0; n < fp.length; n += 2) {
      const k = fp[n], t = fp[n + 1];
      if (owner[k] < 0) ground[k] = beach.H[k];
      if (beach.H[k] < t) beach.H[k] = t;
      beach.M[k] = 1; beach.K[k] = 0; beach.W[k] = 0; beach.prot[k] = 1; owner[k] = p.id;
      p.cells.push(k); p.targets.push(t); set.add(k);
    }
    p.rim = [];
    const rs = new Set();
    let mg = 1e9;
    for (const k of p.cells) {
      mg = Math.min(mg, ground[k]);
      for (const q of [k - 1, k + 1, k - N, k + N]) if (!set.has(q) && !rs.has(q)) { rs.add(q); p.rim.push(q); }
    }
    p.minG = mg === 1e9 ? 0 : mg;
    return true;
  }
  function restampNear(p) {
    for (const q of pieces) {
      if (q === p || !q.alive || q.dying >= 0 || Math.hypot(q.x - p.x, q.z - p.z) > q.R + p.R + 2) continue;
      for (let n = 0; n < q.cells.length; n++) {
        const k = q.cells[n];
        if (owner[k] >= 0) continue;
        if (beach.H[k] < q.targets[n]) beach.H[k] = q.targets[n];
        beach.prot[k] = 1; owner[k] = q.id;
      }
    }
  }
  function unstamp(p, soak) {
    for (const k of p.cells) {
      if (owner[k] !== p.id) continue;
      owner[k] = -1; beach.prot[k] = 0;
      if (soak) beach.K[k] = Math.max(beach.K[k], 0.75);
      else beach.H[k] = ground[k];
    }
    restampNear(p);
  }

  // ---------- generic piece lifecycle ----------
  function addPiece(p) {
    p.id = pieces.length; p.alive = true; p.dying = -1; p.damage = 0; p.t = 0; p.growFrom = 0.02;
    if (!stamp(p)) return null;
    p.group = p.build();
    scene.add(p.group);
    pieces.push(p);
    return p;
  }
  function rebuild(p, growFrom = 1) {
    unstamp(p, false);
    stamp(p);
    scene.remove(p.group);
    p.group = p.build();
    scene.add(p.group);
    p.t = 0; p.growFrom = growFrom;
  }
  function removeQuiet(p) {
    if (!p.alive) return;
    unstamp(p, false);
    scene.remove(p.group);
    p.alive = false;
  }
  function crumble(p) {
    if (!p.alive || p.dying >= 0) return;
    p.dying = 0;
    unstamp(p, true);
    for (let n = 0; n < 40; n++) {
      const k = p.cells[(Math.random() * p.cells.length) | 0];
      if (k === undefined) break;
      const x = -half + ((k % N) + 0.5) * dx, z = -half + (((k / N) | 0) + 0.5) * dx;
      spawnGrain(x, groundAt(x, z) + Math.random() * (p.topY ? p.topY() : 1), z, (Math.random() - 0.5) * 1.6, Math.random() * 1.2, (Math.random() - 0.5) * 1.6);
    }
  }
  function finishGroup(p, body, windows, x, y, z, yaw = 0) {
    const g = new THREE.Group();
    const m = new THREE.Mesh(body, sandMat); m.castShadow = true; m.receiveShadow = true; g.add(m);
    if (windows) { const w = new THREE.Mesh(windows, darkMat); w.receiveShadow = true; g.add(w); }
    g.position.set(x, y, z); g.rotation.y = yaw;
    p.gx = x; p.gy = y; p.gz = z;
    return g;
  }

  // ---------- towers ----------
  function towerBase(x, z, R) {
    let s = 0, n = 0, mn = 1e9;
    cellsAround(x, z, R, (k, ox, oz) => { if (ox * ox + oz * oz < R * R) { const h = gH(k); s += h; n++; mn = Math.min(mn, h); } });
    return n ? mn * 0.6 + (s / n) * 0.4 : groundAt(x, z);
  }
  function makeTower(spec) {
    const p = Object.assign({ kind: 'tower', levels: 1, roof: false, pillar: false, yaw: 0, seed: Math.random() * 10 }, spec);
    p.R = p.R || (p.shape === 'round' ? 0.82 : 0.72);
    p.side = () => p.R * 2;
    p.height = () => (p.pillar ? p.ph : p.levels * LEVEL_H);
    p.rTop = () => p.R * (1 - 0.035 * p.height() / LEVEL_H);
    p.topY = () => p.height() + (p.roof ? roofHeight(p) : 0.3);
    p.weak = p.pillar ? 0.9 : 0.6;
    p.base = towerBase(p.x, p.z, p.R);
    p.sil = () => {
      const out = [], c = Math.cos(p.yaw), s = Math.sin(p.yaw), H = p.height();
      const ext = p.shape === 'round' ? p.R : p.R * 1.45;
      cellsAround(p.x, p.z, ext, (k, ox, oz) => {
        const lx = ox * c - oz * s, lz = ox * s + oz * c;
        let inside, edge;
        if (p.shape === 'round') { const d = Math.hypot(lx, lz); inside = d < p.R; edge = 1 - d / p.R; }
        else { const m = Math.max(Math.abs(lx), Math.abs(lz)); inside = m < p.R; edge = 1 - m / p.R; }
        if (!inside) return;
        let h = H + 0.1;
        if (p.roof === 'dome') h = H + Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, edge * 1.15)) ** 2)) * roofHeight(p);
        else if (p.roof) h = H + Math.min(1, edge * 1.1) * roofHeight(p);
        out.push(k, p.base + h);
      });
      return out;
    };
    p.build = () => { const g = towerGeometry(p); return finishGroup(p, g.body, g.windows, p.x, p.base - 0.04, p.z, p.yaw); };
    return p;
  }
  function addTower(spec, record = true) {
    if (!inBounds(spec.x, spec.z, spec.R || 0.9)) { toast('Hier ist kein Platz', 'Zu nah am Rand'); return null; }
    const p = addPiece(makeTower(spec));
    if (p && record) history.push(() => removeQuiet(p));
    return p;
  }
  function raiseTower(p) {
    if (p.pillar) { p.pillar = false; p.levels = Math.max(1, Math.round(p.ph / LEVEL_H)); }
    if (p.levels >= 6) { toast('Höher geht es nicht', 'Maximal 6 Stockwerke'); return; }
    const old = p.topY();
    p.levels++;
    rebuild(p, old / p.topY());
    history.push(() => { if (p.alive) { p.levels--; rebuild(p); } });
  }
  function toggleRoof(p) {
    const old = p.roof;
    p.roof = old === 'dome' ? false : old ? 'dome' : 'cone';
    rebuild(p, 0.9);
    history.push(() => { if (p.alive) { p.roof = old; rebuild(p); } });
  }

  // ---------- walls ----------
  function pathAt(path, s) {
    const S = path.samples;
    s = Math.min(path.L, Math.max(0, s));
    let lo = 0, hi = S.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m].s <= s) lo = m; else hi = m; }
    const a = S[lo], b = S[hi], t = b.s > a.s ? (s - a.s) / (b.s - a.s) : 0;
    const nx = a.nx + (b.nx - a.nx) * t, nz = a.nz + (b.nz - a.nz) * t, l = Math.hypot(nx, nz) || 1;
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, g: a.g + (b.g - a.g) * t, nx: nx / l, nz: nz / l };
  }
  const merlonOn = (s) => ((s / MERLON_P) % 1 + 1) % 1 < 0.5;
  function spansAt(path, s, withMerlons = true) {
    if (path.kind === 'bridge' || path.kind === 'rail') {
      const P = pathAt(path, s), deck = path.deck - P.g, u = s / path.L;
      if (path.kind === 'rail') return (Math.floor(s / 0.16) % 3 === 2 && s > 0.2 && s < path.L - 0.2) ? [] : [[deck - 0.02, deck + 0.17]];
      const foot = Math.min(s, path.L - s) < 0.32;
      const arch = deck - 0.2 - path.archH * Math.pow(Math.sin(Math.PI * u), 0.7);
      return [[foot ? WALL_BOTTOM : Math.max(WALL_BOTTOM, arch), deck]];
    }
    const h = path.h, top = h + (withMerlons && merlonOn(s) ? MERLON_H : 0), L = path.level;
    for (const o of path.openings) {
      const u = (s - o.s) / o.hw;
      if (Math.abs(u) >= 1) continue;
      const c = Math.sqrt(1 - u * u);
      if (o.type === 'gate') {
        const y = 0.42 + 0.45 * (L - 1) + (0.28 + 0.05 * (L - 1)) * c;
        return y < top - 0.06 ? [[y, top]] : [];
      }
      const y0 = h - 0.6, y1 = y0 + 0.22 + o.hw * c;
      return [[WALL_BOTTOM, y0], [y1, top]];
    }
    return [[WALL_BOTTOM, top]];
  }
  function subtract(range, others) {
    let segs = [range];
    for (const o of others) {
      const next = [];
      for (const [a, b] of segs) {
        if (o[1] <= a || o[0] >= b) { next.push([a, b]); continue; }
        if (o[0] > a) next.push([a, o[0]]);
        if (o[1] < b) next.push([o[1], b]);
      }
      segs = next;
    }
    return segs.filter(([a, b]) => b - a > 1e-4);
  }
  function wallGeometry(path, s0, s1, ox, oy, oz) {
    const list = [s0, s1];
    for (let s = Math.ceil(s0 / 0.09) * 0.09; s < s1; s += 0.09) list.push(s);
    if (!path.kind) for (let s = Math.ceil(s0 / (MERLON_P / 2)) * (MERLON_P / 2); s < s1; s += MERLON_P / 2) list.push(s);
    if (path.kind === 'rail') for (let s = Math.ceil(s0 / 0.16) * 0.16; s < s1; s += 0.16) list.push(s);
    if (path.kind === 'bridge') list.push(0.32, path.L - 0.32);
    for (const o of path.openings) for (let u = -1; u <= 1.0001; u += 1 / 14) list.push(o.s + u * o.hw);
    const ss = [...new Set(list.filter((s) => s >= s0 && s <= s1).map((s) => Math.round(s * 1e5) / 1e5))].sort((a, b) => a - b);
    const pos = [], nor = [];
    const hw = path.w / 2, eps = 2e-4;
    const V = (P, side, y) => [P.x + P.nx * hw * side - ox, P.g + y - oy, P.z + P.nz * hw * side - oz];
    // explicit normals keep curved faces smooth (no seams between segments)
    const quad = (a, b, c, d, na, nb = na, nc = nb, nd = na) => { pos.push(...a, ...b, ...c, ...a, ...c, ...d); nor.push(...na, ...nb, ...nc, ...na, ...nc, ...nd); };
    const UP = [0, 1, 0], DOWN = [0, -1, 0];
    for (let i = 0; i < ss.length - 1; i++) {
      const sa = ss[i], sb = ss[i + 1];
      if (sb - sa < 1e-5) continue;
      const spA = spansAt(path, sa + eps), spB = spansAt(path, sb - eps);
      if (spA.length !== spB.length) continue;
      const A = pathAt(path, sa), B = pathAt(path, sb);
      const prev = sa > 1e-4 ? spansAt(path, sa - eps) : [];
      const next = sb < path.L - 1e-4 ? spansAt(path, sb + eps) : [];
      for (let n = 0; n < spA.length; n++) {
        const [a0, a1] = spA[n], [b0, b1] = spB[n];
        const nA = [A.nx, 0, A.nz], nB = [B.nx, 0, B.nz], mA = [-A.nx, 0, -A.nz], mB = [-B.nx, 0, -B.nz];
        const tA = [-A.nz, 0, A.nx], tB = [B.nz, 0, -B.nx];
        quad(V(A, 1, a0), V(B, 1, b0), V(B, 1, b1), V(A, 1, a1), nA, nB, nB, nA);
        quad(V(B, -1, b0), V(A, -1, a0), V(A, -1, a1), V(B, -1, b1), mB, mA, mA, mB);
        quad(V(A, 1, a1), V(B, 1, b1), V(B, -1, b1), V(A, -1, a1), UP);
        if (a0 > WALL_BOTTOM + 0.01) quad(V(A, -1, a0), V(B, -1, b0), V(B, 1, b0), V(A, 1, a0), DOWN);
        for (const [lo, hi] of subtract([a0, a1], prev)) quad(V(A, -1, lo), V(A, 1, lo), V(A, 1, hi), V(A, -1, hi), tA);
        for (const [lo, hi] of subtract([b0, b1], next)) quad(V(B, 1, lo), V(B, -1, lo), V(B, -1, hi), V(B, 1, hi), tB);
      }
    }
    // hand-made wobble, deterministic in world space so shared edges stay closed
    for (let i = 0; i < pos.length; i += 3) {
      const wx = pos[i] + ox, wz = pos[i + 2] + oz;
      pos[i] += Math.sin(wx * 5.3 + wz * 2.1) * 0.012;
      pos[i + 2] += Math.sin(wz * 4.7 - wx * 1.9) * 0.012;
      pos[i + 1] += Math.sin(wx * 3.1 + wz * 3.3) * 0.006;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    return sandify(g);
  }
  function makeChunk(path, s0, s1) {
    const mid = pathAt(path, (s0 + s1) / 2);
    const p = { kind: 'wall', path, s0, s1, x: mid.x, z: mid.z, R: (s1 - s0) / 2 + path.w, weak: 1.0, allowEmpty: path.kind === 'bridge' };
    p.topY = () => (path.kind === 'bridge' ? 0.6 : path.h + MERLON_H);
    p.sil = () => {
      const out = [], hw = path.w / 2 + 0.01;
      const segs = path.samples.filter((q) => q.s >= s0 - 0.12 && q.s <= s1 + 0.12);
      cellsAround(p.x, p.z, p.R + 0.2, (k, ox, oz) => {
        const cx = ox + p.x, cz = oz + p.z;
        let best = 1e9, bs = 0;
        for (let i = 0; i < segs.length - 1; i++) {
          const a = segs[i], b = segs[i + 1], ex = b.x - a.x, ez = b.z - a.z, l2 = ex * ex + ez * ez || 1e-9;
          let t = ((cx - a.x) * ex + (cz - a.z) * ez) / l2; t = Math.max(0, Math.min(1, t));
          const d = Math.hypot(cx - a.x - ex * t, cz - a.z - ez * t);
          if (d < best) { best = d; bs = a.s + (b.s - a.s) * t; }
        }
        if (best > hw || bs < s0 || bs >= s1 + (s1 >= path.L - 1e-4 ? 1 : 0)) return;
        const sp = spansAt(path, bs, false);
        if (!sp.length || sp[0][0] > 0) return; // gate opening or bridge arch: leave it open for the water
        out.push(k, pathAt(path, bs).g + (path.kind === 'bridge' ? sp[0][1] : path.h + 0.05));
      });
      return out;
    };
    p.build = () => {
      let minG = 1e9;
      for (const q of path.samples) if (q.s >= s0 - 0.1 && q.s <= s1 + 0.1) minG = Math.min(minG, q.g);
      const oy = minG + WALL_BOTTOM;
      let geo = wallGeometry(path, s0, s1, p.x, oy, p.z);
      if (path.kind === 'bridge') geo = mergeGeometries([geo, ...path.rails.map((r) => wallGeometry(r, s0, s1, p.x, oy, p.z))], false);
      return finishGroup(p, geo, null, p.x, oy, p.z, 0);
    };
    return p;
  }
  function snapEnd(pt) {
    for (const q of pieces) if (q.alive && q.dying < 0 && q.kind === 'tower' && Math.hypot(q.x - pt.x, q.z - pt.z) < q.R + 0.4) return { x: q.x, z: q.z, snapped: true };
    for (const path of paths) {
      if (!path.alive || path.kind) continue;
      for (const e of [path.samples[0], path.samples[path.samples.length - 1]]) if (Math.hypot(e.x - pt.x, e.z - pt.z) < 0.6) return { x: e.x, z: e.z, snapped: true };
    }
    return { x: pt.x, z: pt.z, snapped: false };
  }
  function makePath(raw, level) {
    if (raw.length < 2) return null;
    const a = snapEnd(raw[0]), b = snapEnd(raw[raw.length - 1]);
    let pts = [a, ...raw.slice(1, -1), b];
    pts = chaikin(pts, 2);
    const samples = resample(pts, 0.1);
    const L = samples[samples.length - 1].s;
    if (L < 0.35) return null;
    for (const q of samples) q.g = groundAt(q.x, q.z);
    for (let it = 0; it < 3; it++) { // smooth the base line so the top runs nicely
      const g = samples.map((q) => q.g);
      for (let i = 1; i < samples.length - 1; i++) samples[i].g = (g[i - 1] + g[i] * 2 + g[i + 1]) / 4;
    }
    return { samples, L, level, h: WALL_H[level], w: 0.42 + 0.07 * (level - 1), openings: [], chunks: [], pillars: [], alive: true, snapA: a.snapped, snapB: b.snapped };
  }
  function addWall(raw, level, record = true) {
    const path = makePath(raw, level);
    if (!path) return null;
    for (const q of [path.samples[0], path.samples[path.samples.length - 1]]) if (!inBounds(q.x, q.z, 0.4)) { toast('Hier ist kein Platz', 'Zu nah am Rand'); return null; }
    const n = Math.max(1, Math.round(path.L / 1.1));
    for (let i = 0; i < n; i++) {
      const c = addPiece(makeChunk(path, (path.L * i) / n, (path.L * (i + 1)) / n));
      if (c) { c.t = -i * 0.05; path.chunks.push(c); }
    }
    // free ends get a little pillar
    const ends = [[path.samples[0], path.snapA], [path.samples[path.samples.length - 1], path.snapB]];
    for (const [e, snapped] of ends) {
      if (snapped) continue;
      const pl = addPiece(makeTower({ shape: 'round', x: e.x, z: e.z, R: path.w * 0.62 + 0.12, pillar: true, ph: path.h + 0.3 }));
      if (pl) path.pillars.push(pl);
    }
    paths.push(path);
    if (record) history.push(() => { path.alive = false; [...path.chunks, ...path.pillars].forEach(removeQuiet); });
    return path;
  }
  function wallHit(x, z) {
    // nearest live wall within reach
    let best = null, bd = 0.6;
    for (const path of paths) {
      if (!path.alive || path.kind) continue;
      for (const q of path.samples) { const d = Math.hypot(q.x - x, q.z - z); if (d < bd) { bd = d; best = { path, s: q.s }; } }
    }
    return best;
  }
  function openingOk(path, s, type) {
    const hw = type === 'gate' ? 0.3 + 0.07 * (path.level - 1) : 0.13;
    if (s < hw + 0.2 || s > path.L - hw - 0.2) return null;
    for (const o of path.openings) if (Math.abs(o.s - s) < o.hw + hw + 0.12) return null;
    const chunk = path.chunks.find((c) => s >= c.s0 && s <= c.s1);
    if (!chunk || !chunk.alive || chunk.dying >= 0) return null;
    return hw;
  }
  function addOpening(path, s, type, record = true) {
    const hw = openingOk(path, s, type);
    if (!hw) { toast(type === 'gate' ? 'Hier passt kein Tor' : 'Hier passt kein Fenster', 'Etwas mehr Abstand zu Enden und anderen Öffnungen'); return false; }
    const o = { s, hw, type };
    path.openings.push(o);
    for (const c of path.chunks) if (c.alive && c.dying < 0) rebuild(c);
    for (let n = 0; n < 14; n++) { const P = pathAt(path, s + (Math.random() - 0.5) * hw * 2); spawnGrain(P.x, P.g + 0.3 + Math.random() * 0.4, P.z, (Math.random() - 0.5), Math.random(), (Math.random() - 0.5)); }
    if (record) history.push(() => { path.openings.splice(path.openings.indexOf(o), 1); for (const c of path.chunks) if (c.alive && c.dying < 0) rebuild(c); });
    return true;
  }

  // ---------- bridges ----------
  function addBridge(raw) {
    const A = raw[0], B = raw[raw.length - 1];
    const L = Math.hypot(B.x - A.x, B.z - A.z);
    if (L < 1.2) { toast('Zieh die Brücke länger', 'Von einem Ufer zum anderen'); return null; }
    if (L > 7.5) { toast('Die Brücke ist zu lang', 'Höchstens etwa 7 Schritte'); return null; }
    if (!inBounds(A.x, A.z, 0.5) || !inBounds(B.x, B.z, 0.5)) { toast('Hier ist kein Platz', 'Zu nah am Rand'); return null; }
    const samples = resample([{ x: A.x, z: A.z }, { x: B.x, z: B.z }], 0.1);
    const gA = groundAt(A.x, A.z), gB = groundAt(B.x, B.z);
    let low = 1e9;
    for (const q of samples) { q.g = gA + (gB - gA) * (q.s / L); low = Math.min(low, groundAt(q.x, q.z)); }
    const deck = Math.max(gA, gB) + 0.42;
    const path = { kind: 'bridge', samples, L, level: 1, h: 0.42, w: 0.78, deck, archH: Math.max(0.15, Math.min(deck - 0.55 - low, L * 0.16, 1.4)), openings: [], chunks: [], pillars: [], alive: true };
    path.rails = [1, -1].map((side) => {
      const off = (path.w / 2 - 0.05) * side;
      return { ...path, kind: 'rail', w: 0.1, samples: samples.map((q) => ({ ...q, x: q.x + q.nx * off, z: q.z + q.nz * off })) };
    });
    const n = Math.max(2, Math.round(L / 1.1));
    for (let i = 0; i < n; i++) {
      const c = addPiece(makeChunk(path, (L * i) / n, (L * (i + 1)) / n));
      if (c) { c.t = -i * 0.05; c.weak = 0.8; path.chunks.push(c); }
    }
    paths.push(path);
    history.push(() => { path.alive = false; path.chunks.forEach(removeQuiet); });
    return path;
  }

  // ---------- stairs against a wall ----------
  function addStairs(x, z, camPos) {
    const w = wallHit(x, z);
    if (!w || w.path.kind) { toast('Klick auf eine Mauer', 'Die Treppe führt dann hinauf'); return null; }
    const P = pathAt(w.path, w.s);
    const side = (camPos.x - P.x) * P.nx + (camPos.z - P.z) * P.nz > 0 ? 1 : -1;
    const dxn = P.nx * side, dzn = P.nz * side;
    const top = w.path.h, n = Math.max(3, Math.round(top / 0.17)), rise = top / n, depth = 0.2, width = 0.56;
    const ox = P.x + dxn * (w.path.w / 2), oz = P.z + dzn * (w.path.w / 2);
    const yaw = Math.atan2(dxn, dzn);
    const p = { kind: 'stairs', x: ox + dxn * n * depth / 2, z: oz + dzn * n * depth / 2, R: Math.max(width, n * depth) / 2 + 0.1, weak: 0.9 };
    p.base = P.g;
    p.topY = () => top;
    p.sil = () => {
      const out = [];
      cellsAround(p.x, p.z, p.R + 0.3, (k, ax, az) => {
        const wx = ax + p.x - ox, wz = az + p.z - oz;
        const along = wx * dxn + wz * dzn, across = -wx * dzn + wz * dxn;
        if (along < 0 || along > n * depth || Math.abs(across) > width / 2) return;
        const i = Math.min(n - 1, Math.floor(along / depth));
        out.push(k, p.base + (n - i) * rise);
      });
      return out;
    };
    p.build = () => {
      const parts = [];
      for (let i = 0; i < n; i++) {
        const hgt = (n - i) * rise - WALL_BOTTOM;
        parts.push(rbox(width, hgt, depth + 0.02, 0, WALL_BOTTOM + hgt / 2, (i + 0.5) * depth, 0, 0.03));
      }
      const g = mergeGeometries(parts, false);
      g.computeVertexNormals();
      return finishGroup(p, sandify(g), null, ox, p.base - 0.02, oz, yaw);
    };
    const res = addPiece(p);
    if (res) history.push(() => removeQuiet(res));
    return res;
  }

  // ---------- flood helpers ----------
  function crumbleOne() {
    let best = null;
    for (const p of pieces) if (p.alive && p.dying < 0 && (!best || p.z > best.z)) best = p;
    if (best) crumble(best);
    return !!best;
  }
  function clearAll() {
    for (const p of pieces) if (p.alive) { scene.remove(p.group); p.alive = false; }
    owner.fill(-1); beach.prot.fill(0);
    paths.length = 0; history.length = 0;
  }

  // ---------- simulation of structural damage ----------
  let rimTimer = 0;
  function update(dt) {
    const { W, H } = beach;
    rimTimer += dt;
    const checkRim = rimTimer > 0.25;
    if (checkRim) rimTimer = 0;
    for (const p of pieces) {
      if (!p.alive) continue;
      if (p.dying >= 0) {
        p.dying += dt * 1.6;
        const e = Math.min(1, p.dying);
        p.group.scale.y = Math.max(0.05, 1 - e * e * 0.9);
        p.group.position.y = p.gy - e * 0.2;
        if (Math.random() < 0.6) {
          const k = p.cells[(Math.random() * p.cells.length) | 0];
          if (k !== undefined) { const x = -half + ((k % N) + 0.5) * dx, z = -half + (((k / N) | 0) + 0.5) * dx; spawnGrain(x, p.gy + 0.3 + Math.random() * (p.topY() * (1 - e)), z, (Math.random() - 0.5) * 0.8, 0.2, (Math.random() - 0.5) * 0.8); }
        }
        if (p.dying >= 1) { scene.remove(p.group); p.alive = false; }
        continue;
      }
      p.t += dt;
      const g = Math.max(0, Math.min(1, p.t * 4)), back = 1 + 2.4 * Math.pow(g - 1, 3) + 1.4 * Math.pow(g - 1, 2);
      p.group.scale.y = Math.max(0.02, p.growFrom + (1 - p.growFrom) * back);
      let wet = 0, own = 0, flow = 0;
      const { u, v } = beach;
      for (const k of p.cells) {
        if (owner[k] !== p.id) continue;
        own++;
        for (const q of [k - 1, k + 1, k - N, k + N]) if (W[q] > 0.03) { wet++; flow += Math.hypot(u[q], v[q]); break; }
      }
      const frac = own ? wet / own : 0;
      const impact = wet ? Math.min(2.5, (flow / wet) * 0.9) : 0; // fast, breaking water hits harder
      p.damage = frac > 0 ? p.damage + dt * (0.08 + frac * 0.6) * (1 + impact) * p.weak : Math.max(0, p.damage - dt * 0.01);
      // a bridge falls as one once a part of it goes
      if (p.kind === 'wall' && p.path.kind === 'bridge' && p.path.chunks.some((c) => c.dying >= 0)) p.damage = 1;
      if (checkRim && p.rim.length) {
        let low = 0;
        for (const k of p.rim) if (owner[k] < 0 && H[k] < p.minG - 0.45) low++;
        const f = low / p.rim.length;
        if (f > 0.3) { p.damage += 0.25 * f * 2; p.undermined = true; }
      }
      if (p.damage > 0.5) {
        const s = (p.damage - 0.5) * 0.05;
        p.group.position.x = p.gx + Math.sin(p.t * 47) * s; p.group.position.z = p.gz + Math.cos(p.t * 53) * s;
        if (Math.random() < p.damage * 0.25) {
          const k = p.cells[(Math.random() * p.cells.length) | 0];
          const x = -half + ((k % N) + 0.5) * dx, z = -half + (((k / N) | 0) + 0.5) * dx;
          spawnGrain(x, p.gy + Math.random() * p.topY(), z, 0, 0, 0);
        }
      }
      if (p.damage >= 1) {
        crumble(p);
        if (p.undermined) toast('Unterspült!', 'Ein zu tiefer Graben direkt daneben bringt Türme zum Einsturz');
        // wall pieces anchored inside a collapsing tower are badly shaken
        if (p.kind === 'tower') for (const q of pieces) if (q.alive && q.dying < 0 && q.kind === 'wall' && Math.hypot(q.x - p.x, q.z - p.z) < p.R + 0.3) q.damage = Math.max(q.damage, 0.8);
      }
    }
  }

  // ---------- previews ----------
  const ghost = new THREE.Group();
  ghost.visible = false;
  scene.add(ghost);
  let ghostKey = '';
  function setGhost(key, make) {
    if (key === ghostKey) return;
    ghostKey = key;
    ghost.clear();
    const o = make();
    if (o) { o.traverse((m) => { if (m.isMesh) { m.material = ghostMat; m.castShadow = false; m.renderOrder = 9; } }); ghost.add(o); }
  }
  function previewTower(shape, hit) {
    const t = pieceAt(hit.x, hit.z, 'tower');
    if (shape !== 'roof' && t && (t.shape === shape || t.pillar)) {
      // show the next storey
      const fake = makeTower({ shape: t.pillar ? 'round' : t.shape, x: t.x, z: t.z, R: t.R, levels: (t.pillar ? Math.max(1, Math.round(t.ph / LEVEL_H)) : t.levels) + 1, roof: t.roof, yaw: t.yaw, seed: t.seed });
      fake.base = t.base;
      setGhost(`up${t.id}-${t.levels}-${t.roof}`, () => fake.build());
      ghostMat.color.set('#ffffff');
      return;
    }
    if (shape === 'roof') {
      if (t && !t.pillar) {
        const fake = makeTower({ shape: t.shape, x: t.x, z: t.z, R: t.R, levels: t.levels, roof: t.roof === 'dome' ? false : t.roof ? 'dome' : 'cone', yaw: t.yaw, seed: t.seed });
        fake.base = t.base;
        setGhost(`roof${t.id}-${t.levels}-${t.roof}`, () => fake.build());
        ghostMat.color.set('#ffffff');
      } else setGhost('', () => null);
      return;
    }
    const fake = makeTower({ shape, x: hit.x, z: hit.z, yaw: shape === 'square' ? ctx.viewYaw() : 0, seed: 1 });
    setGhost(`new${shape}`, () => fake.build());
    ghost.children[0] && ghost.children[0].position.set(hit.x, fake.base - 0.04, hit.z);
    ghost.children[0] && (ghost.children[0].rotation.y = fake.yaw);
    ghostMat.color.set(inBounds(hit.x, hit.z, fake.R) ? '#ffffff' : '#ff6a5a');
  }
  function previewBridge(raw) {
    const A = raw[0], B = raw[raw.length - 1], L = Math.hypot(B.x - A.x, B.z - A.z);
    if (L < 0.4) { setGhost('', () => null); return; }
    const samples = resample([{ x: A.x, z: A.z }, { x: B.x, z: B.z }], 0.1);
    const gA = groundAt(A.x, A.z), gB = groundAt(B.x, B.z);
    for (const q of samples) q.g = gA + (gB - gA) * (q.s / L);
    const path = { kind: 'bridge', samples, L, h: 0.42, w: 0.78, deck: Math.max(gA, gB) + 0.42, archH: Math.min(L * 0.16, 1.2), openings: [] };
    ghostKey = 'bridge'; ghost.clear();
    const mesh = new THREE.Mesh(wallGeometry(path, 0, L, 0, 0, 0), ghostMat);
    mesh.renderOrder = 9; ghost.add(mesh);
    ghostMat.color.set(L >= 1.2 && L <= 7.5 ? '#ffffff' : '#ff6a5a');
  }
  function previewWall(raw, level) {
    const path = makePath(raw, level);
    if (!path) { setGhost('', () => null); return; }
    ghostKey = 'wall';
    ghost.clear();
    const mesh = new THREE.Mesh(wallGeometry(path, 0, path.L, 0, 0, 0), ghostMat);
    mesh.renderOrder = 9;
    ghost.add(mesh);
  }
  function previewOpening(type, hit) {
    const w = wallHit(hit.x, hit.z);
    if (!w) { setGhost('', () => null); return; }
    const ok = openingOk(w.path, w.s, type);
    const P = pathAt(w.path, w.s);
    const key = `op${type}${w.s.toFixed(2)}`;
    setGhost(key, () => {
      const hw = ok || (type === 'gate' ? 0.3 : 0.13);
      const geo = type === 'gate' ? archDecal(hw * 2, 0.42 + 0.45 * (w.path.level - 1) + 0.28 + 0.05 * (w.path.level - 1)) : archDecal(hw * 2, 0.22 + hw);
      const m = new THREE.Mesh(geo, ghostMat);
      const g = new THREE.Group(); g.add(m);
      const y = type === 'gate' ? P.g : P.g + w.path.h - 0.6;
      g.position.set(P.x + P.nx * (w.path.w / 2 + 0.03), y, P.z + P.nz * (w.path.w / 2 + 0.03));
      g.rotation.y = Math.atan2(P.nx, P.nz);
      return g;
    });
    ghostMat.color.set(ok ? '#ffffff' : '#ff6a5a');
  }
  function hidePreview() { ghost.visible = false; }

  function pieceAt(x, z, kind) {
    const i = Math.round((x + half) / dx - 0.5), j = Math.round((z + half) / dx - 0.5);
    let best = null, bd = 1e9;
    for (const p of pieces) {
      if (!p.alive || p.dying >= 0 || (kind && p.kind !== kind)) continue;
      const d = Math.hypot(p.x - x, p.z - z);
      if (d < p.R + 0.15 && d < bd) { bd = d; best = p; }
    }
    if (best || i < 0 || j < 0 || i >= N || j >= N) return best;
    const o = owner[j * N + i];
    return o >= 0 && pieces[o].alive && (!kind || pieces[o].kind === kind) ? pieces[o] : null;
  }
  function demolish(x, z) {
    const p = pieceAt(x, z);
    if (!p) return false;
    if (p.kind === 'wall') { for (const c of p.path.chunks) if (Math.hypot(c.x - x, c.z - z) < c.R + 0.3) crumble(c); }
    else crumble(p);
    return true;
  }
  function undo() {
    const f = history.pop();
    if (!f) { toast('Nichts zum Rückgängigmachen'); return; }
    f();
  }
  function crumbleNear(x, z, r) {
    for (const p of pieces) if (p.alive && p.dying < 0 && Math.hypot(p.x - x, p.z - z) < p.R * 0.7 + r) crumble(p);
  }

  return {
    owner, ground, pieces, paths, ghost, gH, groundAt,
    addTower, raiseTower, toggleRoof, addWall, addOpening, wallHit, pathAt, pieceAt,
    demolish, undo, crumbleNear, update, previewTower, previewWall, previewBridge, previewOpening, hidePreview,
    addBridge, addStairs, crumbleOne, clearAll,
    get canUndo() { return history.length > 0; },
  };
}
