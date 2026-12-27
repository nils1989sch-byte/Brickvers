// Terrain, layout, masks, mountains, rocks, trees and the stream.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fbm, ridge, valueNoise, hash2, mulberry32, clamp, lerp, smoothstep } from './noise.js';

export const WORLD = 480;            // metres, square, centred on origin
export const HALF = WORLD / 2;
export const RES = 2;                // metres per grid cell
export const N = WORLD / RES + 1;    // vertices per side

export const VILLAGE = { x: 0, z: -112, r: 44, h: 0 };
export const SPAWN = { x: 8, z: 30 };

// ---------- layout curves ----------
export function streamZ(x) {
  return -50 + 7 * Math.sin(x * 0.021) + 4 * Math.sin(x * 0.053 + 1.0);
}

const PATHS = [
  // main road: spawn -> bridge -> village gate -> square
  [[14, 150], [12, 90], [6, 52], [-2, 18], [2, -20], [0, -40], [0, -60], [0, -68], [0, -90], [0, -108]],
  // east branch past the big rocks
  [[-2, 18], [24, 10], [55, 2], [88, -14], [128, -18], [170, -8]],
  // west branch to the grove
  [[2, -20], [-30, -12], [-70, 4], [-112, 26], [-150, 40]],
  // village ring street
  [[-26, -100], [-18, -124], [0, -132], [18, -124], [26, -100], [12, -92], [0, -108], [-12, -92], [-26, -100]],
];

// densify paths with a little wobble so they look hand-trodden
const PATH_SEGS = [];
for (const p of PATHS) {
  const pts = [];
  for (let i = 0; i < p.length - 1; i++) {
    const [ax, az] = p[i], [bx, bz] = p[i + 1];
    const steps = Math.max(2, Math.ceil(Math.hypot(bx - ax, bz - az) / 3));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      // Catmull-Rom through neighbours
      const p0 = p[Math.max(0, i - 1)], p3 = p[Math.min(p.length - 1, i + 2)];
      const cr = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
      let x = cr(p0[0], ax, bx, p3[0]);
      let z = cr(p0[1], az, bz, p3[1]);
      x += (valueNoise(x * 0.08, z * 0.08) - 0.5) * 2.2;
      pts.push([x, z]);
    }
  }
  pts.push(p[p.length - 1]);
  for (let i = 0; i < pts.length - 1; i++) PATH_SEGS.push([pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]]);
}

export function pathDist(x, z) {
  let best = 1e9;
  for (let i = 0; i < PATH_SEGS.length; i++) {
    const s = PATH_SEGS[i];
    const dx = s[2] - s[0], dz = s[3] - s[1];
    const l2 = dx * dx + dz * dz;
    let t = ((x - s[0]) * dx + (z - s[1]) * dz) / l2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const px = s[0] + dx * t - x, pz = s[1] + dz * t - z;
    const d = px * px + pz * pz;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

// ---------- height ----------
function baseHeight(x, z) {
  let h = fbm(x / 140 + 11.3, z / 140 - 4.1, 4) * 14 - 6;
  h += (fbm(x / 38 - 2.0, z / 38 + 7.0, 3) - 0.5) * 3.2;
  // raise the borders into hills so the meadow feels like a valley
  const e = Math.max(Math.abs(x), Math.abs(z));
  const border = smoothstep(160, 236, e);
  h += border * (26 + 22 * fbm(x / 60, z / 60, 3));
  // village plateau
  const dv = Math.hypot(x - VILLAGE.x, z - VILLAGE.z);
  const vk = 1 - smoothstep(VILLAGE.r + 2, VILLAGE.r + 26, dv);
  h = lerp(h, VILLAGE.h + 1.2, vk);
  return h;
}

VILLAGE.h = 0; // set after first sampling below
{
  // pick a village height from the surrounding terrain
  let s = 0; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; s += fbm((VILLAGE.x + Math.cos(a) * 60) / 140 + 11.3, (VILLAGE.z + Math.sin(a) * 60) / 140 - 4.1, 4) * 14 - 6; }
  VILLAGE.h = s / 16;
}

function fullHeight(x, z) {
  let h = baseHeight(x, z);
  const pd = pathDist(x, z);
  h -= 0.18 * (1 - smoothstep(1.2, 3.2, pd));
  // stream channel
  const sz = streamZ(x);
  const ds = Math.abs(z - sz);
  if (ds < 12) {
    const bank = baseHeight(x, sz);
    const bed = bank - 1.9;
    const k = 1 - smoothstep(2.2, 7.5, ds);
    h = lerp(h, Math.min(h, bed), k);
  }
  return h;
}

export function streamLevel(x) { return baseHeight(x, streamZ(x)) - 0.85; }

// ---------- grids ----------
export const H = new Float32Array(N * N);
const GRASS = new Float32Array(N * N);
const FLOWERS = new Float32Array(N * N);
const DIRT = new Float32Array(N * N);

for (let j = 0; j < N; j++) {
  for (let i = 0; i < N; i++) {
    const x = -HALF + i * RES, z = -HALF + j * RES;
    const k = j * N + i;
    H[k] = fullHeight(x, z);
    const pd = pathDist(x, z);
    const path = 1 - smoothstep(1.0, 2.6, pd + (valueNoise(x * 0.7, z * 0.7) - 0.5) * 1.2);
    const dv = Math.hypot(x - VILLAGE.x, z - VILLAGE.z);
    const inVillage = 1 - smoothstep(VILLAGE.r - 6, VILLAGE.r + 1, dv);
    const ds = Math.abs(z - streamZ(x));
    const water = 1 - smoothstep(3.0, 4.6, ds);
    DIRT[k] = Math.max(path, water * 0.6);
    let g = (1 - path) * (1 - water);
    g *= lerp(1, 0.28, inVillage);
    g *= 0.75 + 0.25 * fbm(x / 25, z / 25, 2);
    GRASS[k] = g;
    // flowers: clustered meadows + verge flowers along the path
    let f = smoothstep(0.52, 0.72, fbm(x / 34 + 40, z / 34 - 9, 3));
    f += (1 - smoothstep(2.4, 6.0, pd)) * smoothstep(1.6, 2.8, pd) * 0.9;
    f *= (1 - water) * (1 - inVillage * 0.8) * (1 - path);
    FLOWERS[k] = clamp(f, 0, 1);
  }
}

function sampleGrid(arr, x, z) {
  const fx = clamp((x + HALF) / RES, 0, N - 1.001), fz = clamp((z + HALF) / RES, 0, N - 1.001);
  const i = Math.floor(fx), j = Math.floor(fz);
  const u = fx - i, v = fz - j;
  const k = j * N + i;
  const a = arr[k], b = arr[k + 1], c = arr[k + N], d = arr[k + N + 1];
  return (a + (b - a) * u) + ((c + (d - c) * u) - (a + (b - a) * u)) * v;
}
export const heightAt = (x, z) => sampleGrid(H, x, z);
export const grassAt = (x, z) => sampleGrid(GRASS, x, z);
export const flowersAt = (x, z) => sampleGrid(FLOWERS, x, z);
export const dirtAt = (x, z) => sampleGrid(DIRT, x, z);
export function inWater(x, z) { return Math.abs(z - streamZ(x)) < 3.6 && heightAt(x, z) < streamLevel(x) - 0.1; }

// ground texture (height, grass, flowers, dirt) for the vegetation shaders
export function makeGroundTexture() {
  const data = new Uint16Array(N * N * 4);
  const toHalf = THREE.DataUtils.toHalfFloat;
  for (let k = 0; k < N * N; k++) {
    data[k * 4] = toHalf(H[k]);
    data[k * 4 + 1] = toHalf(GRASS[k]);
    data[k * 4 + 2] = toHalf(FLOWERS[k]);
    data[k * 4 + 3] = toHalf(DIRT[k]);
  }
  const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

// ---------- pixel speckle texture ----------
function speckleTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const r = mulberry32(7);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const v = 200 + Math.floor(r() * 55);
    g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, 1, 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- terrain mesh ----------
export function buildTerrain() {
  const geo = new THREE.PlaneGeometry(WORLD, WORLD, N - 1, N - 1);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const cGrass = new THREE.Color('#6b7a2c'), cGrass2 = new THREE.Color('#8a8a34'), cDark = new THREE.Color('#4c6626');
  const cDirt = new THREE.Color('#a07a52'), cDirt2 = new THREE.Color('#8a6542'), cBank = new THREE.Color('#5c4b36');
  const cHill = new THREE.Color('#77894a');
  const tmp = new THREE.Color();
  for (let v = 0; v < pos.count; v++) {
    const x = pos.getX(v), z = pos.getZ(v);
    // PlaneGeometry rotated: row order runs from -z to +z, matches our grid
    const i = Math.round((x + HALF) / RES), j = Math.round((z + HALF) / RES);
    const k = j * N + i;
    pos.setY(v, H[k]);
    const n = fbm(x / 18, z / 18, 2);
    tmp.copy(cDark).lerp(cGrass, n).lerp(cGrass2, smoothstep(0.55, 0.8, fbm(x / 50 + 3, z / 50, 2)));
    const e = Math.max(Math.abs(x), Math.abs(z));
    tmp.lerp(cHill, smoothstep(170, 230, e) * 0.6);
    const d = DIRT[k];
    if (d > 0) {
      const dc = cDirt.clone().lerp(cDirt2, valueNoise(x * 0.5, z * 0.5));
      const ds = Math.abs(z - streamZ(x));
      if (ds < 5) dc.lerp(cBank, 0.7);
      tmp.lerp(dc, smoothstep(0.05, 0.6, d));
    }
    col[v * 3] = tmp.r; col[v * 3 + 1] = tmp.g; col[v * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const tex = speckleTexture();
  tex.repeat.set(WORLD / 3, WORLD / 3);
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, map: tex });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = 'terrain';
  return mesh;
}

// ---------- far terrain skirt + mountains ----------
export function buildMountains() {
  const group = new THREE.Group();
  const SEG_A = 220, SEG_R = 36;
  const R0 = 200, R1 = 1500;
  const verts = [], cols = [];
  const pt = (a, r) => {
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    // direction weights: tall peaks to the north (-z), long ridges east/west
    const north = Math.max(0, -Math.sin(a));
    const t = smoothstep(R0 + 40, 700, r) * (1 - smoothstep(1100, R1, r));
    let h = ridge(x / 260 + 5, z / 260, 5) * 210 * (0.35 + 0.95 * north * north) + fbm(x / 120, z / 120, 3) * 60;
    h *= t;
    // a pair of signature peaks behind the village
    const p1 = Math.hypot(x - -90, z - -820), p2 = Math.hypot(x - 260, z - -760);
    h += Math.max(0, 1 - p1 / 330) ** 1.6 * 380 + Math.max(0, 1 - p2 / 300) ** 1.7 * 330;
    // near ring blends into the edge hills of the playable area
    const edge = 1 - smoothstep(R0, R0 + 120, r);
    h = lerp(h, 40 + fbm(x / 60, z / 60, 3) * 26, edge * 0.9) - 6;
    return [x, h, z];
  };
  const rock = new THREE.Color('#7f8aa0'), rockD = new THREE.Color('#5f6a82'), snow = new THREE.Color('#eef1f7'), green = new THREE.Color('#738c4c');
  const colorFor = (y, slope) => {
    const c = green.clone().lerp(rockD, smoothstep(40, 110, y)).lerp(rock, smoothstep(110, 200, y));
    if (y > 230 - slope * 40) c.lerp(snow, smoothstep(230, 280, y + (1 - slope) * 30));
    return c;
  };
  for (let ri = 0; ri < SEG_R; ri++) {
    const r0 = lerp(R0, R1, (ri / SEG_R) ** 1.4), r1 = lerp(R0, R1, ((ri + 1) / SEG_R) ** 1.4);
    for (let ai = 0; ai < SEG_A; ai++) {
      const a0 = ai / SEG_A * Math.PI * 2, a1 = (ai + 1) / SEG_A * Math.PI * 2;
      const A = pt(a0, r0), B = pt(a1, r0), C = pt(a0, r1), D = pt(a1, r1);
      for (const tri of [[A, C, B], [B, C, D]]) {
        const yAvg = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
        const e1 = new THREE.Vector3(...tri[1]).sub(new THREE.Vector3(...tri[0]));
        const e2 = new THREE.Vector3(...tri[2]).sub(new THREE.Vector3(...tri[0]));
        const nrm = e1.cross(e2).normalize();
        const c = colorFor(yAvg, Math.abs(nrm.y));
        for (const p of tri) { verts.push(...p); cols.push(c.r, c.g, c.b); }
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: '#34405a' });
  // aerial perspective: distant slopes fade into a blue haze
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', `
      float aer = smoothstep(60.0, 1500.0, length(vViewPosition)) * 0.75;
      gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.50, 0.58, 0.72), aer);
      #include <fog_fragment>`);
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'mountains';
  group.add(mesh);
  return group;
}

// ---------- props ----------
export const colliders = []; // {x, z, r} circles and {box:[minx,minz,maxx,maxz]}

function okSpot(x, z, clearPath = 5) {
  if (Math.max(Math.abs(x), Math.abs(z)) > HALF - 30) return false;
  if (pathDist(x, z) < clearPath) return false;
  if (Math.abs(z - streamZ(x)) < 9) return false;
  if (Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < VILLAGE.r + 10) return false;
  if (Math.hypot(x - SPAWN.x, z - SPAWN.z) < 8) return false;
  return true;
}

function rockGeo(rng, scale) {
  const g = new THREE.DodecahedronGeometry(1, 0);
  const p = g.attributes.position;
  // jitter shared corners consistently
  const key = (x, y, z) => `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`;
  const off = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = key(p.getX(i), p.getY(i), p.getZ(i));
    if (!off.has(k)) off.set(k, [(rng() - 0.5) * 0.35, (rng() - 0.5) * 0.25, (rng() - 0.5) * 0.35]);
    const o = off.get(k);
    p.setXYZ(i, (p.getX(i) + o[0]) * scale[0], Math.max(-0.3, p.getY(i) + o[1]) * scale[1], (p.getZ(i) + o[2]) * scale[2]);
  }
  g.computeVertexNormals();
  return g;
}

export function buildRocks() {
  const rng = mulberry32(42);
  const geos = [];
  const spots = [[-26, 34], [46, 8], [70, 40], [-60, 60], [110, 60], [-120, -20], [30, -10], [150, 20], [-90, 110], [80, 120], [-150, 80], [130, -70], [-140, -60], [60, -80], [-60, -70]];
  for (let n = 0; n < 26; n++) spots.push([(rng() - 0.5) * 380, (rng() - 0.5) * 380]);
  const tint = new THREE.Color();
  for (const [sx, sz] of spots) {
    if (!okSpot(sx, sz, 6)) continue;
    const big = 1.4 + rng() * 2.6;
    const count = 1 + Math.floor(rng() * 4);
    for (let i = 0; i < count; i++) {
      const s = i === 0 ? big : big * (0.3 + rng() * 0.45);
      const x = sx + (i === 0 ? 0 : (rng() - 0.5) * big * 3), z = sz + (i === 0 ? 0 : (rng() - 0.5) * big * 3);
      const g = rockGeo(rng, [s * (1 + rng() * 0.6), s * (0.6 + rng() * 0.4), s * (0.9 + rng() * 0.5)]);
      g.rotateY(rng() * Math.PI * 2);
      g.translate(x, heightAt(x, z) - 0.15 * s, z);
      tint.setHSL(0.62 + rng() * 0.04, 0.08 + rng() * 0.05, 0.36 + rng() * 0.08);
      const c = new Float32Array(g.attributes.position.count * 3);
      for (let v = 0; v < c.length; v += 3) {
        // mossy tops
        const ny = g.attributes.normal.getY(v / 3);
        const cc = tint.clone().lerp(new THREE.Color('#62783a'), ny > 0.75 ? 0.35 : 0);
        c[v] = cc.r; c[v + 1] = cc.g; c[v + 2] = cc.b;
      }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      geos.push(g);
      if (s > 0.8) colliders.push({ x, z, r: s * 1.15 });
    }
  }
  const mesh = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

export function buildTrees() {
  const rng = mulberry32(99);
  const geos = [];
  const groves = [[-150, 40, 26, 14], [-170, -40, 30, 12], [160, -60, 28, 12], [150, 110, 24, 9], [-120, 150, 30, 10], [90, -150, 26, 8], [-80, -170, 30, 10], [40, 170, 26, 7]];
  const trunkC = new THREE.Color('#5b3f2a');
  const addColor = (g, c) => {
    const a = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return g;
  };
  for (const [gx, gz, rad, count] of groves) {
    for (let i = 0; i < count; i++) {
      const a = rng() * Math.PI * 2, d = Math.sqrt(rng()) * rad;
      const x = gx + Math.cos(a) * d, z = gz + Math.sin(a) * d;
      if (!okSpot(x, z, 4)) continue;
      const y = heightAt(x, z);
      const s = 0.8 + rng() * 0.7;
      const pine = rng() < 0.45;
      const trunkH = (pine ? 3 : 3.6) * s;
      const trunk = new THREE.CylinderGeometry(0.18 * s, 0.32 * s, trunkH, 5).toNonIndexed();
      trunk.translate(x, y + trunkH / 2, z);
      geos.push(addColor(trunk, trunkC));
      if (pine) {
        const c = new THREE.Color().setHSL(0.3 + rng() * 0.04, 0.38, 0.2 + rng() * 0.05);
        for (let k = 0; k < 3; k++) {
          const cone = new THREE.ConeGeometry((2.4 - k * 0.6) * s, 3.2 * s, 7).toNonIndexed();
          cone.rotateY(rng() * 3);
          cone.translate(x, y + trunkH * 0.6 + k * 1.7 * s + 1.4 * s, z);
          geos.push(addColor(cone, c.clone().offsetHSL(0, 0, k * 0.03)));
        }
      } else {
        const c = new THREE.Color().setHSL(0.2 + rng() * 0.06, 0.45, 0.28 + rng() * 0.06);
        for (let k = 0; k < 4; k++) {
          const b = new THREE.IcosahedronGeometry((1.5 + rng() * 0.9) * s, 0);
          b.translate(x + (rng() - 0.5) * 2.2 * s, y + trunkH + (rng() * 1.6) * s, z + (rng() - 0.5) * 2.2 * s);
          geos.push(addColor(b, c.clone().offsetHSL(0, 0, (rng() - 0.5) * 0.08)));
        }
      }
      colliders.push({ x, z, r: 0.5 * s });
    }
  }
  const merged = mergeGeometries(geos);
  merged.computeVertexNormals();
  const mesh = new THREE.Mesh(merged, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

export function buildStream() {
  const pos = [], idx = [];
  const W = 4.6;
  let n = 0;
  for (let x = -HALF; x <= HALF; x += 2) {
    const z = streamZ(x);
    const dz = (streamZ(x + 0.5) - streamZ(x - 0.5));
    const nx = -dz, nz = 1; const l = Math.hypot(nx, nz);
    const y = streamLevel(x);
    pos.push(x - nx / l * W, y, z - nz / l * W, x + nx / l * W, y, z + nz / l * W);
    if (n > 0) { const a = (n - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    n++;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = new THREE.MeshPhongMaterial({ color: '#3f7f9e', specular: '#ffffff', shininess: 80, transparent: true, opacity: 0.82 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = { value: 0 };
    mat.userData.shader = sh;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed,1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; uniform float uTime;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float w1 = sin(vWp.x*1.3 + uTime*2.0 + sin(vWp.z*2.1)) ;
        float w2 = sin(vWp.z*1.7 - uTime*1.6 + vWp.x*0.6);
        normal = normalize(normal + vec3(w1*0.12, 0.0, w2*0.12));`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        float foam = smoothstep(0.82, 0.98, sin(vWp.x*0.9 + uTime*1.5) * sin(vWp.z*3.0 + vWp.x*0.3));
        gl_FragColor.rgb += foam * 0.08;`);
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

export function collide(p, radius) {
  for (const c of colliders) {
    if (c.ring) {
      const [cx, cz, rr, th] = c.ring;
      const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
      if (Math.abs(d - rr) < th + radius && d > 1e-4) {
        let a = Math.atan2(dz, dx) - c.gapAngle;
        a = Math.atan2(Math.sin(a), Math.cos(a));
        if (Math.abs(a) > c.gapHalf) {
          const target = d < rr ? rr - th - radius : rr + th + radius;
          p.x = cx + dx / d * target; p.z = cz + dz / d * target;
        }
      }
    } else if (c.box) {
      const [ax, az, bx, bz] = c.box;
      const cx = clamp(p.x, ax, bx), cz = clamp(p.z, az, bz);
      const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
      if (d < radius) {
        if (d > 1e-4) { p.x = cx + dx / d * radius; p.z = cz + dz / d * radius; }
        else { // inside: push out along the shallowest axis
          const o = [p.x - ax, bx - p.x, p.z - az, bz - p.z];
          const m = Math.min(...o);
          if (m === o[0]) p.x = ax - radius; else if (m === o[1]) p.x = bx + radius; else if (m === o[2]) p.z = az - radius; else p.z = bz + radius;
        }
      }
    } else {
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), r = c.r + radius;
      if (d < r && d > 1e-4) { p.x = c.x + dx / d * r; p.z = c.z + dz / d * r; }
    }
  }
  const lim = HALF - 18;
  p.x = clamp(p.x, -lim, lim); p.z = clamp(p.z, -lim, lim);
}

export { hash2 };
