// ChunkManager: streams terrain around the player.
//  near layer: 64 m chunks in LOD rings (1 m / 2 m / 4 m vertex spacing),
//              skirts hide the T-junction cracks between different LODs;
//  far layer:  512 m chunks at 16 m spacing out to the horizon, discarded inside the
//              near radius so the two layers never fight.
// Meshes are built in workers; old LOD meshes stay visible until their replacement arrives.
import * as THREE from 'three';
import { GLOBAL, NOISE_GLSL, addCloudShadows } from './shared.js';

const NEAR = { size: 64, rings: [[1, 64], [3, 32], [6, 16]] };
const FAR = { size: 512, res: 32, radius: 4 };
export const CHUNK = NEAR.size;
export const NEAR_RADIUS = NEAR.rings[NEAR.rings.length - 1][0] * NEAR.size; // 384 m

function terrainMaterial(far, center) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uFarCut = { value: far ? NEAR_RADIUS - 44 : 0 };
    sh.uniforms.uCenter = center;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aGrass; varying vec4 vGrass; varying vec3 vWP; varying vec3 vWN;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvGrass = aGrass; vWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec4 vGrass; varying vec3 vWP; varying vec3 vWN; uniform float uFarCut; uniform vec3 uCenter;
        ${NOISE_GLSL}`)
      .replace('#include <color_fragment>', `
        ${far ? 'if (length(vWP.xz - uCenter.xz) < uFarCut) discard;' : ''}
        #include <color_fragment>
        {
          vec3 ground = pow(vColor.rgb, vec3(1.8)); // palette is authored perceptually
          float dens = vGrass.a;
          float dist = length(vWP - cameraPosition);
          // painterly speckle + broad colour drift
          float sp = gNoise(vWP.xz * 1.3) * 0.6 + gNoise(vWP.xz * 0.21) * 0.4;
          ground *= 0.82 + 0.34 * sp;
          // rock strata on steep faces
          float steep = 1.0 - smoothstep(0.62, 0.8, vWN.y);
          ground *= 1.0 - steep * 0.22 * step(0.5, fract(vWP.y * 0.45 + gNoise(vWP.xz * 0.08) * 1.5));
          // near: darker soil between the real grass blades; far: the field's own colour
          vec3 nearC = ground * (1.0 - dens * 0.45);
          vec3 farC = mix(ground, vGrass.rgb * (0.78 + 0.22 * sp), dens * 0.85);
          diffuseColor.rgb = mix(nearC, farC, smoothstep(26.0, 46.0, dist));
          // snow sparkle
          diffuseColor.rgb += vColor.a * step(0.985, gHash(floor(vWP.xz * 3.0))) * 0.6;
        }`);
    addCloudShadows(sh);
  };
  mat.customProgramCacheKey = () => 'terrain-' + (far ? 'far' : 'near');
  return mat;
}

export class ChunkManager {
  constructor(scene, pool, scatter, water) {
    this.scene = scene; this.pool = pool; this.scatter = scatter; this.water = water;
    this.near = new Map(); // key -> { cx, cz, lod, mesh, river, req, reqLod, hasScatter }
    this.far = new Map();
    // shared by both layers: the far layer is cut away around this point
    this.centerUniform = { value: new THREE.Vector3() };
    this.nearMat = terrainMaterial(false, this.centerUniform);
    this.farMat = terrainMaterial(true, this.centerUniform);
    this.pcx = 1e9; this.pcz = 1e9;
    this.stats = { built: 0, ms: 0 };
    this.onReady = null;
  }
  get center() { return this.centerUniform.value; }

  makeGeometry(d) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(d.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(d.nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(d.col, 4, true));
    g.setAttribute('aGrass', new THREE.BufferAttribute(d.grs, 4, true));
    g.setIndex(new THREE.BufferAttribute(d.idx, 1));
    g.computeBoundingSphere();
    // the skirt hangs below: make sure the bounds include it
    g.boundingSphere.radius += 4;
    return g;
  }
  riverGeometry(rp) {
    const n = rp.length / 6, idx = [];
    for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(rp, 3));
    g.setIndex(idx);
    g.computeBoundingSphere();
    return g;
  }

  lodFor(ring) {
    for (const [r, res] of NEAR.rings) if (ring <= r) return res;
    return 0;
  }

  update(pos) {
    const S = NEAR.size;
    const pcx = Math.floor(pos.x / S), pcz = Math.floor(pos.z / S);
    this.center.set(pos.x, pos.y, pos.z);
    if (pcx === this.pcx && pcz === this.pcz) return;
    this.pcx = pcx; this.pcz = pcz;
    this.scatter.setCenter(pcx, pcz);
    const R = NEAR.rings[NEAR.rings.length - 1][0];
    // near layer
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const cx = pcx + dx, cz = pcz + dz, key = cx + ',' + cz;
      const ring = Math.max(Math.abs(dx), Math.abs(dz));
      const res = this.lodFor(ring);
      let c = this.near.get(key);
      if (!c) { c = { cx, cz, lod: 0, mesh: null, river: null, req: null, reqLod: 0, hasScatter: false }; this.near.set(key, c); }
      if (c.lod === res || c.reqLod === res) continue;
      if (c.req) c.req.cancel();
      c.reqLod = res;
      const wantScatter = !c.hasScatter;
      const req = this.pool.run({ type: 'chunk', x0: cx * S, z0: cz * S, size: S, res, scatter: wantScatter, river: true }, ring * 2 + (c.mesh ? 1 : 0));
      c.req = req;
      req.then((d) => {
        if (c.req !== req) return;
        c.req = null; c.reqLod = 0;
        if (!d || !this.near.has(key)) return;
        this.applyNear(c, key, d, res, ring);
      });
    }
    for (const [key, c] of this.near) {
      if (Math.max(Math.abs(c.cx - pcx), Math.abs(c.cz - pcz)) > R + 1) this.dropNear(key, c);
    }
    // far layer
    const F = FAR.size, fcx = Math.floor(pos.x / F), fcz = Math.floor(pos.z / F);
    for (let dz = -FAR.radius; dz <= FAR.radius; dz++) for (let dx = -FAR.radius; dx <= FAR.radius; dx++) {
      const cx = fcx + dx, cz = fcz + dz, key = cx + ',' + cz;
      if (this.far.has(key)) continue;
      const c = { cx, cz, mesh: null, req: null };
      this.far.set(key, c);
      c.req = this.pool.run({ type: 'chunk', x0: cx * F, z0: cz * F, size: F, res: FAR.res }, 5 + Math.max(Math.abs(dx), Math.abs(dz)) * 3);
      c.req.then((d) => {
        c.req = null;
        if (!d || this.far.get(key) !== c) return;
        const m = new THREE.Mesh(this.makeGeometry(d), this.farMat);
        m.position.set(cx * F, 0, cz * F);
        m.receiveShadow = false;
        m.matrixAutoUpdate = false; m.updateMatrix();
        c.mesh = m; this.scene.add(m);
      });
    }
    for (const [key, c] of this.far) {
      if (Math.max(Math.abs(c.cx - fcx), Math.abs(c.cz - fcz)) > FAR.radius + 1) {
        if (c.req) c.req.cancel();
        if (c.mesh) { this.scene.remove(c.mesh); c.mesh.geometry.dispose(); }
        this.far.delete(key);
      }
    }
  }

  applyNear(c, key, d, res, ring) {
    const S = NEAR.size;
    const m = new THREE.Mesh(this.makeGeometry(d), this.nearMat);
    m.position.set(c.cx * S, 0, c.cz * S);
    m.receiveShadow = true;
    m.castShadow = true;
    m.matrixAutoUpdate = false; m.updateMatrix();
    if (c.mesh) { this.scene.remove(c.mesh); c.mesh.geometry.dispose(); }
    c.mesh = m; c.lod = res;
    this.scene.add(m);
    if (d.river && !c.river) {
      c.river = new THREE.Mesh(this.riverGeometry(d.river), this.water);
      c.river.position.copy(m.position);
      c.river.renderOrder = 2;
      this.scene.add(c.river);
    }
    if (d.scatter) { c.hasScatter = true; this.scatter.add(key, c.cx, c.cz, d.scatter); }
    this.stats.built++; this.stats.ms += d.ms;
  }

  dropNear(key, c) {
    if (c.req) c.req.cancel();
    if (c.mesh) { this.scene.remove(c.mesh); c.mesh.geometry.dispose(); }
    if (c.river) { this.scene.remove(c.river); c.river.geometry.dispose(); }
    this.scatter.remove(key);
    this.near.delete(key);
  }

  // fraction of the inner rings that is loaded (for the loading screen)
  progress(rings = 2) {
    let have = 0, want = 0;
    for (const c of this.near.values()) {
      if (Math.max(Math.abs(c.cx - this.pcx), Math.abs(c.cz - this.pcz)) > rings) continue;
      want++; if (c.mesh) have++;
    }
    let fh = 0, fw = 0;
    for (const c of this.far.values()) { fw++; if (c.mesh) fh++; }
    return (have + fh) / Math.max(1, want + fw);
  }
}
