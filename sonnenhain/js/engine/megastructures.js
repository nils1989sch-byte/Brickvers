// Megastructures: giant, lonely towers on the horizon, from the models in assets/structures/.
// Sites come from gen/sites.js (deterministic, shared with terrain and scatter). Each model is
// loaded once, merged to one mesh per material, and shared by all its copies in the world.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SITE_CELL, SITE_TYPES, GIANT } from '../gen/sites.js';
import { addCloudShadows } from './shared.js';
import { loadGLB } from './gltf.js';

const VIEW = 7000;    // structures whose site is closer than this are shown
const GRID = 1.0;     // collision grid (model metres)
const SECTIONS = [0.2, 0.4, 0.65]; // heights (model metres) at which walls block the player

// giants stay visible through the haze: thinner fog than the terrain (aerial perspective)
function patch(mat) {
  mat.onBeforeCompile = (sh) => {
    addCloudShadows(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', `#ifdef USE_FOG
      float fdm = fogDensity * 0.42;
      float fogFactor = 1.0 - exp(-fdm * fdm * vFogDepth * vFogDepth);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
    #endif`);
  };
  mat.customProgramCacheKey = () => 'megastructure';
}

// Horizontal slices through the walls near the ground, rasterised to occupied grid cells.
function footprint(geos) {
  const cells = new Set();
  const P = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (const g of geos) {
    const pos = g.attributes.position, idx = g.index, n = idx ? idx.count : pos.count;
    for (let t = 0; t < n; t += 3) {
      for (let k = 0; k < 3; k++) P[k].fromBufferAttribute(pos, idx ? idx.getX(t + k) : t + k);
      for (const y of SECTIONS) {
        const cut = [];
        for (let k = 0; k < 3; k++) {
          const a = P[k], b = P[(k + 1) % 3];
          if ((a.y < y) !== (b.y < y)) { const u = (y - a.y) / (b.y - a.y); cut.push([a.x + (b.x - a.x) * u, a.z + (b.z - a.z) * u]); }
        }
        if (cut.length < 2) continue;
        const [[x0, z0], [x1, z1]] = cut, m = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / (GRID * 0.5)) + 1;
        for (let i = 0; i <= m; i++) cells.add(Math.floor((x0 + (x1 - x0) * i / m) / GRID) + ',' + Math.floor((z0 + (z1 - z0) * i / m) / GRID));
      }
    }
  }
  return cells;
}

export class Megastructures {
  constructor(scene, gen, baseUrl) {
    this.scene = scene; this.gen = gen; this.baseUrl = baseUrl;
    this.models = new Map();   // type -> { parts: [{geo, mat}], cells } | null (missing)
    this.textures = new Map(); // the models embed identical textures: keep one copy on the GPU
    this.env = null;
    this.loading = false;
    this.live = new Map();     // cell key -> { group, site, inv }
    this.queue = [];
    this.t = 0;
    this.ray = new THREE.Raycaster();
  }

  // reflections for the metal hulls
  setEnvironment(tex) {
    this.env = tex;
    for (const m of this.models.values()) if (m) for (const p of m.parts) { p.mat.envMap = tex; p.mat.needsUpdate = true; }
  }

  shareTexture(tex) {
    if (!tex) return tex;
    const key = tex.name + '|' + tex.image?.width + '|' + tex.colorSpace;
    if (!tex.name) return tex;
    if (!this.textures.has(key)) { tex.anisotropy = 4; this.textures.set(key, tex); }
    return this.textures.get(key);
  }

  async load(type) {
    this.loading = true;
    const root = await loadGLB(this.baseUrl + type + '.glb');
    let model = null;
    if (root) {
      root.updateMatrixWorld(true);
      const byMat = new Map();
      root.traverse((o) => {
        if (!o.isMesh) return;
        const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
        if (!byMat.has(o.material)) byMat.set(o.material, []);
        byMat.get(o.material).push(g);
      });
      const parts = [];
      for (const [mat, geos] of byMat) {
        for (const slot of ['map', 'roughnessMap', 'metalnessMap']) mat[slot] = this.shareTexture(mat[slot]);
        mat.envMap = this.env; mat.envMapIntensity = 0.75;
        patch(mat);
        const geo = geos.length > 1 ? mergeGeometries(geos) : geos[0];
        geo.computeBoundingSphere(); geo.computeBoundingBox();
        parts.push({ geo, mat });
      }
      model = { parts, cells: footprint(parts.map((p) => p.geo)) };
    }
    this.models.set(type, model);
    this.loading = false;
  }

  place(site, model) {
    const g = new THREE.Group();
    for (const { geo, mat } of model.parts) {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = m.receiveShadow = true;
      g.add(m);
    }
    g.position.set(site.x, site.h - 0.3, site.z);
    g.rotation.y = site.rot;
    g.scale.setScalar(site.s * GIANT);
    g.updateMatrixWorld(true);
    g.traverse((o) => { o.matrixAutoUpdate = false; });
    return { group: g, site, model, inv: g.matrixWorld.clone().invert() };
  }

  update(pos, dt) {
    this.t -= dt;
    if (this.t <= 0) { // re-scan twice a second
      this.t = 0.5;
      const want = new Set();
      this.queue = [];
      const ci = Math.floor(pos.x / SITE_CELL), cj = Math.floor(pos.z / SITE_CELL), R = Math.ceil(VIEW / SITE_CELL);
      for (let j = cj - R; j <= cj + R; j++) for (let i = ci - R; i <= ci + R; i++) {
        const st = this.gen.siteAt(i * SITE_CELL + 1, j * SITE_CELL + 1);
        if (!st) continue;
        const d = Math.hypot(st.x - pos.x, st.z - pos.z), key = i + ',' + j;
        if (d < VIEW || (d < VIEW + 400 && this.live.has(key))) { want.add(key); if (!this.live.has(key)) this.queue.push({ key, st, d }); }
      }
      for (const [key, e] of this.live) if (!want.has(key)) { this.scene.remove(e.group); this.live.delete(key); } // geometry is shared
      this.queue.sort((a, b) => a.d - b.d);
    }
    // place what is loaded; fetch missing models one at a time, nearest first
    for (const q of this.queue) {
      if (this.live.has(q.key)) continue;
      const model = this.models.get(q.st.type);
      if (model) { const e = this.place(q.st, model); this.scene.add(e.group); this.live.set(q.key, e); }
      else if (model === undefined && !this.loading) this.load(q.st.type);
    }
  }

  get ready() { return SITE_TYPES.every((t) => this.models.has(t)); }

  // wall cells around (x, z) as circles
  collidersNear(x, z) {
    const out = [], v = new THREE.Vector3();
    for (const e of this.live.values()) {
      if (Math.hypot(e.site.x - x, e.site.z - z) > e.site.r + 30) continue;
      const k = e.site.s * GIANT, r = GRID * 0.6 * k;
      v.set(x, 0, z).applyMatrix4(e.inv);
      const ci = Math.floor(v.x / GRID), cj = Math.floor(v.z / GRID);
      for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
        if (!e.model.cells.has((ci + i) + ',' + (cj + j))) continue;
        v.set((ci + i + 0.5) * GRID, 0, (cj + j + 0.5) * GRID).applyMatrix4(e.group.matrixWorld);
        out.push({ x: v.x, z: v.z, r });
      }
    }
    return out;
  }

  // first hit of a bullet with a structure, or null
  raycast(origin, dir, maxDist) {
    this.ray.set(origin, dir); this.ray.far = maxDist;
    let best = null;
    for (const e of this.live.values()) {
      if (Math.hypot(e.site.x - origin.x, e.site.z - origin.z) > e.site.r + maxDist) continue;
      const h = this.ray.intersectObject(e.group, true)[0];
      if (h && (!best || h.distance < best)) best = h.distance;
    }
    return best;
  }

  // nearest structure (for zone names)
  nearest(x, z) {
    let best = null, bd = Infinity;
    for (const e of this.live.values()) { const d = Math.hypot(e.site.x - x, e.site.z - z) - e.site.r; if (d < bd) { bd = d; best = e.site; } }
    return best ? { site: best, d: bd } : null;
  }
}
