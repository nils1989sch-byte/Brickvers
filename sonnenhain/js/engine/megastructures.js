// Megastructures: giant, lonely towers on the horizon, from the models in assets/structures/.
// Sites come from gen/sites.js (deterministic, shared with terrain and scatter). Each model is
// loaded once, merged to one mesh per material, and shared by all its copies in the world.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SITE_CELL, SITE_TYPES, SITE_INFO, GIANT } from '../gen/sites.js';
import { TriGrid } from './trigrid.js';
import { addCloudShadows, GLOBAL } from './shared.js';
import { loadGLB } from './gltf.js';

const VIEW = 7000;    // structures whose site is closer than this are shown
const GRID = 1.0;     // collision grid (model metres)
const SECTIONS = [0.2, 0.4, 0.65]; // heights (model metres) at which walls block the player

const LAMPS = 12;     // lamps of an interior that light it at the same time (the nearest ones)
const FLOOR = 0.06;   // enterable buildings sit this far above the levelled ground
const scaleOf = (site) => (SITE_INFO[site.type].scale ?? GIANT) * site.s;

const INSIDE = {
  uLampPos: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4(0, -1e4, 0, 1)) }, // xyz, range
  uLampCol: { value: Array.from({ length: LAMPS }, () => new THREE.Color(0, 0, 0)) },
};
// everything above this plane is hidden while the top-down camera looks into a building
export const ROOF_PLANE = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e6);

// giants stay visible through the haze: thinner fog than the terrain (aerial perspective).
// Interiors get their own lamps and only a little of the outdoor ambient light.
function patch(mat, interior) {
  mat.onBeforeCompile = (sh) => {
    addCloudShadows(sh);
    if (interior) {
      Object.assign(sh.uniforms, INSIDE);
      sh.fragmentShader = sh.fragmentShader
        .replace('void main() {', `uniform vec4 uLampPos[${LAMPS}]; uniform vec3 uLampCol[${LAMPS}];\nvoid main() {`)
        .replace('#include <aomap_fragment>', `
        reflectedLight.indirectDiffuse *= 0.22; reflectedLight.indirectSpecular *= 0.3;
        reflectedLight.indirectDiffuse += BRDF_Lambert(material.diffuseColor) * vec3(0.30, 0.34, 0.40);
        for (int i = 0; i < ${LAMPS}; i++) {
          vec3 lv = (viewMatrix * vec4(uLampPos[i].xyz, 1.0)).xyz + vViewPosition;
          float d2 = dot(lv, lv), w = clamp(1.0 - d2 * d2 / pow(uLampPos[i].w, 4.0), 0.0, 1.0);
          if (w <= 0.0) continue;
          IncidentLight lamp; lamp.visible = true; lamp.direction = lv * inversesqrt(d2); lamp.color = uLampCol[i] * w * w / max(d2, 0.35);
          RE_Direct(lamp, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
        }
        #include <aomap_fragment>`);
    }
    sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', `#ifdef USE_FOG
      float fdm = fogDensity * 0.42;
      float fogFactor = 1.0 - exp(-fdm * fdm * vFogDepth * vFogDepth);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
    #endif`);
  };
  mat.customProgramCacheKey = () => 'megastructure' + (interior ? '-in' : '');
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
    for (const m of this.models.values()) if (m) for (const p of m.parts) { if (!p.mat.envMap) p.mat.needsUpdate = true; p.mat.envMap = tex; }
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
      const enter = !!SITE_INFO[type].interior;
      root.updateMatrixWorld(true);
      const groups = new Map(), lamps = [], rooms = [];
      root.traverse((o) => {
        if (o.isLight) { lamps.push({ p: o.getWorldPosition(new THREE.Vector3()), color: o.color.clone().multiplyScalar(o.intensity * 0.26), range: o.distance || 8 }); return; }
        if (!o.isMesh) return;
        // named parts such as "A1 | LABOR": rooms; numbered ones without a dot: other inner parts
        let part = o; while (part.parent && part.parent !== root && part.parent.parent) part = part.parent;
        const name = [o, o.parent, part].map((q) => q?.userData?.name || q?.name || '').find((q) => /^[A-Z0-9]{2}[ _]*\|/.test(q)) || '';
        const inner = enter && name !== '';
        const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
        if (inner) { g.computeBoundingBox(); const label = name.split('|')[1].replace(/_\d+$/, '').replace(/_/g, ' ').trim(), id = name.slice(0, 2); const room = rooms.find((q) => q.id === id); if (room) room.box.union(g.boundingBox); else rooms.push({ id, label: label[0] + label.slice(1).toLowerCase(), box: g.boundingBox.clone() }); }
        const k = o.material.uuid + inner;
        if (!groups.has(k)) groups.set(k, { mat: inner ? o.material.clone() : o.material, inner, geos: [] });
        groups.get(k).geos.push(g);
      });
      const parts = [];
      for (const { mat, inner, geos } of groups.values()) {
        for (const slot of ['map', 'roughnessMap', 'metalnessMap', 'emissiveMap']) mat[slot] = this.shareTexture(mat[slot]);
        mat.envMap = this.env; mat.envMapIntensity = 0.75;
        if (mat.transparent) mat.depthWrite = false;
        if (enter) mat.clippingPlanes = [ROOF_PLANE];
        patch(mat, inner);
        const geo = geos.length > 1 ? mergeGeometries(geos) : geos[0];
        geo.computeBoundingSphere(); geo.computeBoundingBox();
        parts.push({ geo, mat, inner });
      }
      const geos = parts.map((p) => p.geo);
      model = { parts, lamps, rooms, cells: enter ? null : footprint(geos), grid: enter ? new TriGrid(geos) : null };
    }
    this.models.set(type, model);
    this.loading = false;
  }

  place(site, model) {
    const g = new THREE.Group();
    for (const { geo, mat, inner } of model.parts) {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = !mat.transparent; m.receiveShadow = true;
      m.userData.inner = inner;
      g.add(m);
    }
    g.position.set(site.x, site.h + (model.grid ? FLOOR : -0.3), site.z);
    g.rotation.y = site.rot;
    g.scale.setScalar(scaleOf(site));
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
    this.light(pos);
    // place what is loaded; fetch missing models one at a time, nearest first
    for (const q of this.queue) {
      if (this.live.has(q.key)) continue;
      const model = this.models.get(q.st.type);
      if (model) { const e = this.place(q.st, model); this.scene.add(e.group); this.live.set(q.key, e); }
      else if (model === undefined && !this.loading) this.load(q.st.type);
    }
  }

  get ready() { return SITE_TYPES.every((t) => this.models.has(t)); }

  // the enterable building around a position, with the position in its own coordinates
  building(p, reach = 34) {
    for (const e of this.live.values()) {
      if (!e.model.grid || Math.hypot(e.site.x - p.x, e.site.z - p.z) > reach) continue;
      return { e, local: new THREE.Vector3(p.x, p.y, p.z).applyMatrix4(e.inv) };
    }
    return null;
  }
  // floor under (or up to one step above) a position
  floorAt(p) {
    const b = this.building(p); if (!b) return -Infinity;
    const h = b.e.model.grid.floor(b.local.x, b.local.y + 0.5, b.local.z);
    return h === -Infinity ? h : h + b.e.group.position.y;
  }
  // keep a standing person out of the walls
  pushOut(p, r = 0.3) {
    const b = this.building(p); if (!b) return;
    const l = b.local, y = l.y;
    for (let i = 0; i < 3; i++) { const a = b.e.model.grid.push(l, y + 0.86, r), c = b.e.model.grid.push(l, y + 1.4, r); if (!a && !c) break; }
    l.applyMatrix4(b.e.group.matrixWorld); p.x = l.x; p.z = l.z;
  }
  // room at a position: { tower, room } or null; `room` is empty in corridors and stairs
  roomAt(p) {
    const b = this.building(p); if (!b) return null;
    const l = b.local, q = new THREE.Vector3(l.x, l.y + 1, l.z);
    if (l.y < -0.5 || Math.hypot(l.x, l.z) > 27) return null;
    const m = b.e.model.rooms.filter((r) => r.box.containsPoint(q));
    const hit = m.find((r) => /^[AB]/.test(r.id)) || m.find((r) => r.id === '30') || m.find((r) => r.id !== '40');
    return hit ? { type: b.e.site.type, room: { '00': 'Südtor', '01': 'Treppenhaus', 10: 'Galerie', 20: 'Obere Galerie', 30: 'Panorama' }[hit.id] || hit.label } : null;
  }
  // hand the nearest lamps to the interior shader, fading the farthest so none pops
  light(pos) {
    for (const e of this.live.values()) if (e.model.grid) { // rooms are only drawn when one could see into them
      const near = Math.hypot(e.site.x - pos.x, e.site.z - pos.z) < 160;
      for (const m of e.group.children) if (m.userData.inner) m.visible = near;
    }
    const b = this.building(pos, 60); if (!b) return;
    const L = b.e.model.lamps.map((l) => ({ l, d: Math.hypot(l.p.x - b.local.x, (l.p.y - b.local.y - 1) * 2.2, l.p.z - b.local.z) })).sort((x, y) => x.d - y.d);
    const far = L[LAMPS]?.d ?? 99;
    for (let i = 0; i < LAMPS; i++) {
      const q = L[i], v = INSIDE.uLampPos.value[i], c = INSIDE.uLampCol.value[i];
      if (!q) { c.setRGB(0, 0, 0); continue; }
      const w = q.l.p.clone().applyMatrix4(b.e.group.matrixWorld); v.set(w.x, w.y, w.z, q.l.range);
      c.copy(q.l.color).multiplyScalar(1 - THREE.MathUtils.smoothstep(q.d, far * 0.75, far));
    }
  }

  // wall cells around (x, z) as circles. Animals treat an enterable building as solid.
  collidersNear(x, z, forPlayer = false) {
    const out = [], v = new THREE.Vector3();
    for (const e of this.live.values()) {
      if (Math.hypot(e.site.x - x, e.site.z - z) > e.site.r + 30) continue;
      if (e.model.grid) { if (!forPlayer) out.push({ x: e.site.x, z: e.site.z, r: 29 }); continue; }
      const k = scaleOf(e.site), r = GRID * 0.6 * k;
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
      if (e.model.grid) {
        const h = e.model.grid.ray(origin.clone().applyMatrix4(e.inv), dir.clone().transformDirection(e.inv), maxDist);
        if (h !== null && h < maxDist && (best === null || h < best)) best = h;
        continue;
      }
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
