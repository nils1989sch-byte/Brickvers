// Renders the scattered objects of all loaded chunks: one InstancedMesh per object type
// for the shadow-casting near ring and one for the far ring. Foliage sways in the wind.
// Also keeps circle colliders per chunk for trees and rocks.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TYPES } from '../gen/scatter.js';
import { mulberry32 } from '../gen/simplex.js';
import { GLOBAL, addCloudShadows } from './shared.js';

// ---------- low-poly models (unit scale, base at y = 0) ----------
function paint(g, c, sway = 0) {
  g = g.index ? g.toNonIndexed() : g;
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3), sw = new Float32Array(n);
  const cc = c.isColor ? c : new THREE.Color(c);
  for (let i = 0; i < n; i++) { col[i * 3] = cc.r; col[i * 3 + 1] = cc.g; col[i * 3 + 2] = cc.b; sw[i] = sway; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aSway', new THREE.BufferAttribute(sw, 1));
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  return g;
}
function jitter(g, rng, amt) {
  const p = g.attributes.position;
  const key = (i) => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
  const off = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = key(i);
    if (!off.has(k)) off.set(k, [(rng() - 0.5) * amt, (rng() - 0.5) * amt, (rng() - 0.5) * amt]);
    const o = off.get(k);
    p.setXYZ(i, p.getX(i) + o[0], p.getY(i) + o[1], p.getZ(i) + o[2]);
  }
  return g;
}
const C = (h, s, l) => new THREE.Color().setHSL(h, s, l);

function blob(rng, r, x, y, z, color, sway, detail = 0) {
  const g = jitter(new THREE.IcosahedronGeometry(r, detail), rng, r * 0.35);
  g.scale(1, 0.85, 1); g.translate(x, y, z);
  return paint(g, color, sway);
}
function trunk(h, r0, r1, color, seg = 5, lean = 0) {
  const g = new THREE.CylinderGeometry(r1, r0, h, seg);
  g.translate(0, h / 2, 0);
  if (lean) g.applyMatrix4(new THREE.Matrix4().makeShear(0, 0, lean, 0, 0, 0));
  return paint(g, color, 0);
}

const MODELS = {
  oak(rng) {
    const parts = [trunk(3.4, 0.34, 0.2, '#5b3f2a', 6)];
    const leaf = C(0.22, 0.42, 0.25);
    for (let k = 0; k < 6; k++) {
      const a = k * 1.9 + rng(), d = k ? 1.3 + rng() * 0.6 : 0;
      parts.push(blob(rng, 1.5 + rng() * 0.7, Math.cos(a) * d, 4.0 + rng() * 1.6 + (k ? 0 : 0.8), Math.sin(a) * d, leaf.clone().offsetHSL(0.01 * (rng() - 0.5), 0, (rng() - 0.5) * 0.08), 1));
    }
    return parts;
  },
  birch(rng) {
    const parts = [trunk(4.6, 0.2, 0.12, '#e8e4da', 6)];
    // dark bark marks
    for (let k = 0; k < 5; k++) { const m = new THREE.BoxGeometry(0.26, 0.08, 0.26); m.translate(0, 0.6 + k * 0.8, 0); parts.push(paint(m, '#2c2a28', 0)); }
    const leaf = C(0.19, 0.5, 0.42);
    for (let k = 0; k < 5; k++) {
      const a = k * 2.3, d = k ? 0.8 : 0;
      parts.push(blob(rng, 0.9 + rng() * 0.4, Math.cos(a) * d, 4.0 + k * 0.45, Math.sin(a) * d, leaf.clone().offsetHSL(0, 0, (rng() - 0.5) * 0.1), 1));
    }
    return parts;
  },
  pine(rng) {
    const parts = [trunk(2.4, 0.3, 0.18, '#4e3624', 5)];
    const c = C(0.33, 0.38, 0.17);
    for (let k = 0; k < 4; k++) {
      const cone = new THREE.ConeGeometry(2.3 - k * 0.48, 2.9, 7);
      cone.rotateY(rng() * 3); cone.translate(0, 2.6 + k * 1.45, 0);
      parts.push(paint(jitter(cone, rng, 0.2), c.clone().offsetHSL(0, 0, k * 0.025), 0.4 + k * 0.2));
    }
    return parts;
  },
  acacia(rng) {
    const parts = [trunk(3.6, 0.28, 0.16, '#6a4a30', 5, 0.25)];
    const c = C(0.2, 0.42, 0.3);
    for (let k = 0; k < 4; k++) {
      const a = k * 1.6, d = k ? 1.6 : 0;
      const g = jitter(new THREE.IcosahedronGeometry(1.6, 0), rng, 0.4);
      g.scale(1.4, 0.35, 1.4); g.translate(0.9 + Math.cos(a) * d, 3.9 + rng() * 0.3, Math.sin(a) * d);
      parts.push(paint(g, c.clone().offsetHSL(0, 0, (rng() - 0.5) * 0.06), 1));
    }
    return parts;
  },
  cactus(rng) {
    const col = '#4f7a3a';
    const parts = [paint(new THREE.CylinderGeometry(0.32, 0.36, 3.2, 7).translate(0, 1.6, 0), col, 0)];
    for (const s of [-1, 1]) {
      const h = 0.9 + rng() * 0.8;
      parts.push(paint(new THREE.CylinderGeometry(0.2, 0.2, 0.7, 6).rotateZ(Math.PI / 2).translate(s * 0.55, h, 0), col, 0));
      parts.push(paint(new THREE.CylinderGeometry(0.2, 0.22, 1.0, 6).translate(s * 0.85, h + 0.45, 0), col, 0));
    }
    parts.push(paint(new THREE.SphereGeometry(0.33, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 3.2, 0), '#5a8a44', 0));
    return parts;
  },
  deadbush(rng) {
    const parts = [];
    for (let k = 0; k < 6; k++) {
      const b = new THREE.CylinderGeometry(0.02, 0.05, 1.0 + rng() * 0.6, 3);
      b.translate(0, 0.5, 0); b.rotateZ((rng() - 0.5) * 1.4); b.rotateY(rng() * 6.28);
      parts.push(paint(b, '#7a6248', 0.6));
    }
    return parts;
  },
  bush(rng) {
    const parts = [];
    const c = C(0.25, 0.4, 0.22);
    for (let k = 0; k < 3; k++) parts.push(blob(rng, 0.7 + rng() * 0.3, (rng() - 0.5) * 1.1, 0.45 + rng() * 0.2, (rng() - 0.5) * 1.1, c.clone().offsetHSL(0, 0, (rng() - 0.5) * 0.08), 0.6));
    return parts;
  },
  rock(rng) {
    const g = jitter(new THREE.DodecahedronGeometry(0.8, 0), rng, 0.4);
    g.scale(1.2, 0.65, 1); g.translate(0, 0.25, 0);
    return [paint(g, C(0.62, 0.07, 0.38), 0)];
  },
  boulder(rng) {
    const g = jitter(new THREE.IcosahedronGeometry(1, 1), rng, 0.35);
    g.scale(1.2, 0.8, 1.05); g.translate(0, 0.45, 0);
    const parts = [paint(g, C(0.6, 0.06, 0.4), 0)];
    // mossy cap
    const m = jitter(new THREE.IcosahedronGeometry(0.85, 0), rng, 0.2); m.scale(1.15, 0.35, 1); m.translate(0, 1.05, 0);
    parts.push(paint(m, '#5f7838', 0));
    return parts;
  },
};
const COLLIDE = { oak: 0.45, birch: 0.3, pine: 0.4, acacia: 0.35, cactus: 0.45, rock: 0.85, boulder: 1.2 };

function buildModel(type) {
  const rng = mulberry32(TYPES.indexOf(type) * 97 + 13);
  const g = mergeGeometries(MODELS[type](rng));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

function makeMaterial() {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = GLOBAL.uWindTime; sh.uniforms.uWind = GLOBAL.uWind;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aSway; uniform float uTime, uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          // per-instance phase from its world position; sway grows with height
          vec3 ip = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]);
          float ph = ip.x * 0.31 + ip.z * 0.17;
          float s = aSway * position.y * 0.035 * (0.6 + 0.4 * uWind);
          transformed.x += aSway * position.y * 0.012 * max(uWind - 1.0, 0.0);
          float gust = 0.6 + 0.4 * sin(uTime * 0.7 + ip.x * 0.02);
          transformed.x += s * (sin(uTime * 1.7 + ph) * 0.6 + sin(uTime * 3.1 + ph * 1.7 + position.y) * 0.25) * gust;
          transformed.z += s * (cos(uTime * 1.3 + ph) * 0.4) * gust;
        }`);
    addCloudShadows(sh);
  };
  mat.customProgramCacheKey = () => 'scatter-1';
  return mat;
}

const NEAR_RING = 2; // chunks (Chebyshev distance) that cast shadows and collide

export class ScatterRenderer {
  constructor(scene, chunkSize, quality = 1) {
    this.scene = scene;
    this.chunkSize = chunkSize;
    this.material = makeMaterial();
    this.chunks = new Map(); // key -> { cx, cz, data(Float32Array) }
    this.colliders = new Map(); // key -> [{x,z,r}]
    this.meshes = TYPES.map((t) => {
      const geo = buildModel(t);
      const mk = (cap, shadow) => {
        const m = new THREE.InstancedMesh(geo, this.material, cap);
        m.count = 0; m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false;
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
        scene.add(m);
        return m;
      };
      return { type: t, near: mk(4000, true), far: mk(16000, false) };
    });
    this.dirty = true;
    this.center = { cx: 1e9, cz: 1e9 };
    this.farRing = quality >= 1 ? 6 : 4;
  }
  add(key, cx, cz, data) {
    this.chunks.set(key, { cx, cz, data });
    const list = [];
    for (let i = 0; i < data.length; i += 8) {
      const r = COLLIDE[TYPES[data[i]]];
      if (r) list.push({ x: data[i + 1], z: data[i + 3], r: r * data[i + 5] });
    }
    this.colliders.set(key, list);
    this.dirty = true;
  }
  remove(key) { if (this.chunks.delete(key)) { this.colliders.delete(key); this.dirty = true; } }
  setCenter(cx, cz) { if (cx !== this.center.cx || cz !== this.center.cz) { this.center = { cx, cz }; this.dirty = true; } }
  rebuild() {
    if (!this.dirty) return;
    this.dirty = false;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
    for (const m of this.meshes) { m.near.count = 0; m.far.count = 0; }
    for (const ch of this.chunks.values()) {
      const ring = Math.max(Math.abs(ch.cx - this.center.cx), Math.abs(ch.cz - this.center.cz));
      if (ring > this.farRing) continue;
      const d = ch.data;
      for (let i = 0; i < d.length; i += 8) {
        const type = d[i], m = this.meshes[type];
        const target = ring <= NEAR_RING ? m.near : m.far;
        if (target.count >= target.instanceMatrix.count) continue;
        const sc = d[i + 5], rnd = d[i + 6];
        // sink a little into slopes so nothing floats
        p.set(d[i + 1], d[i + 2] - 0.15 - d[i + 7] * 2.0 * sc, d[i + 3]);
        q.setFromAxisAngle(up, d[i + 4]);
        s.set(sc, sc * (0.9 + rnd * 0.25), sc);
        m4.compose(p, q, s);
        target.setMatrixAt(target.count, m4);
        const v = 0.85 + rnd * 0.3;
        col.setRGB(v, v * (0.96 + rnd * 0.08), v * 0.95);
        target.setColorAt(target.count, col);
        target.count++;
      }
    }
    for (const m of this.meshes) for (const t of [m.near, m.far]) { t.instanceMatrix.needsUpdate = true; if (t.instanceColor) t.instanceColor.needsUpdate = true; }
  }
  collidersNear(x, z) {
    const cs = this.chunkSize;
    const cx = Math.floor(x / cs), cz = Math.floor(z / cs);
    const out = [];
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const l = this.colliders.get((cx + i) + ',' + (cz + j));
      if (l) for (const c of l) out.push(c);
    }
    return out;
  }
}
