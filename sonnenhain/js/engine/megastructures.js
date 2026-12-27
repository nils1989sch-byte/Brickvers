// Megastructures: giant, lonely futuristic buildings and wrecks on the horizon.
// Sites come from gen/sites.js (deterministic, shared with terrain and scatter); this module
// builds their meshes procedurally when the player gets within view range and drops them again.
//
//   bell     - a landed bell-shaped vessel with engine pods and landing legs
//   wedge    - a wedge-shaped mobile platform, hundreds of metres tall, on hydraulic legs
//   wreck    - a broken ring-hull section arching out of the ground, with engine debris
//   monolith - twin slanted slabs of dark composite
//   spire    - a needle tower with rings and a beacon
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../gen/simplex.js';
import { SITE_CELL, GIANT } from '../gen/sites.js';
import { addCloudShadows } from './shared.js';

const VIEW = 7000; // build structures whose site is closer than this

// ---------- panelled hull material ----------
function hullMaterial() {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.2, roughness: 0.62 });
  mat.onBeforeCompile = (sh) => {
    addCloudShadows(sh);
    // giants stay visible through the haze: thinner fog than the terrain (aerial perspective)
    sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', `#ifdef USE_FOG
      float fdm = fogDensity * 0.42;
      float fogFactor = 1.0 - exp(-fdm * fdm * vFogDepth * vFogDepth);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
    #endif`);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMWN;\nvarying float vLocalY;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvMWN = normalize(mat3(modelMatrix) * objectNormal);\nvLocalY = position.y;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMWN;\nvarying float vLocalY;')
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
      {
        vec3 an = abs(vMWN);
        vec3 wp = vCloudWP;
        bool top = an.y > max(an.x, an.z);
        vec2 uv = top ? wp.xz / vec2(7.0, 4.5) : vec2((an.x > an.z ? wp.z : wp.x) / 6.5, wp.y / 3.4);
        vec2 id = floor(uv), f = fract(uv);
        float h1 = gHash(id + 17.0);
        float shade = 0.9 + 0.2 * h1;
        shade *= h1 > 0.94 ? 0.6 : (h1 < 0.035 ? 1.22 : 1.0);
        vec2 e = min(f, 1.0 - f);
        float fw = max(fwidth(uv.x), fwidth(uv.y));
        float groove = 1.0 - (1.0 - smoothstep(0.0, 0.035 + fw, min(e.x, e.y))) * (1.0 - smoothstep(0.06, 0.3, fw)) * 0.5;
        // grime running down the walls, dust near the ground, broad weathering
        float streak = gNoise(vec2(uv.x * 2.3 + id.y * 0.01, wp.y * 0.05));
        float grime = top ? 1.0 : 0.78 + 0.22 * smoothstep(0.2, 0.8, streak);
        float weather = 0.85 + 0.3 * gFbm(wp.xz * 0.012 + wp.y * 0.01);
        float dust = mix(0.72, 1.0, smoothstep(0.0, 18.0, vLocalY));
        diffuseColor.rgb *= shade * groove * grime * weather * dust;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.36, 0.28) * 0.6, (1.0 - smoothstep(0.0, 6.0, vLocalY)) * 0.4);
      }`);
  };
  return mat;
}

// ---------- geometry kit ----------
class Kit {
  constructor() { this.parts = []; this.glows = []; this.cols = []; }
  _add(g, color, list) {
    if (g.index) g = g.toNonIndexed();
    if (g.attributes.uv) g.deleteAttribute('uv');
    if (g.attributes.uv2) g.deleteAttribute('uv2');
    if (!g.attributes.normal) g.computeVertexNormals();
    const c = new THREE.Color(color), n = g.attributes.position.count;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    list.push(g);
    return g;
  }
  place(g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1)));
    return g;
  }
  box(w, h, d, x, y, z, color, rx = 0, ry = 0, rz = 0) { return this._add(this.place(new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz), color, this.parts); }
  glow(w, h, d, x, y, z, color, rx = 0, ry = 0, rz = 0) { return this._add(this.place(new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz), color, this.glows); }
  cyl(rt, rb, h, seg, x, y, z, color, rx = 0, ry = 0, rz = 0, open = false) { return this._add(this.place(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), x, y, z, rx, ry, rz), color, this.parts); }
  torus(r, t, x, y, z, color, rx = 0, ry = 0, rz = 0, glow = false) { return this._add(this.place(new THREE.TorusGeometry(r, t, 6, 28), x, y, z, rx, ry, rz), color, glow ? this.glows : this.parts); }
  lathe(pts, seg, color, x = 0, y = 0, z = 0) { return this._add(this.place(new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), seg), x, y, z), color, this.parts); }
  // polygon in the local xy plane extruded along z (centered)
  extrude(pts, depth, color, x = 0, y = 0, z = 0, ry = 0) {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b))), { depth, bevelEnabled: false });
    g.translate(0, 0, -depth / 2);
    return this._add(this.place(g, x, y, z, 0, ry, 0), color, this.parts);
  }
  // curved slab: arc of radius R in the xy plane from angle a0 to a1, thickness t, width w along z
  arc(R, t, w, a0, a1, seg, color) {
    const pos = [];
    const P = (a, r, z) => [Math.cos(a) * r, Math.sin(a) * r, z];
    const quad = (A, B, C, D) => pos.push(...A, ...B, ...C, ...A, ...C, ...D);
    for (let i = 0; i < seg; i++) {
      const a = a0 + (a1 - a0) * i / seg, b = a0 + (a1 - a0) * (i + 1) / seg;
      quad(P(a, R + t, -w / 2), P(a, R + t, w / 2), P(b, R + t, w / 2), P(b, R + t, -w / 2)); // outer
      quad(P(a, R, w / 2), P(a, R, -w / 2), P(b, R, -w / 2), P(b, R, w / 2));                 // inner
      quad(P(a, R, w / 2), P(b, R, w / 2), P(b, R + t, w / 2), P(a, R + t, w / 2));            // sides
      quad(P(a, R, -w / 2), P(a, R + t, -w / 2), P(b, R + t, -w / 2), P(b, R, -w / 2));
    }
    for (const [a, s] of [[a0, -1], [a1, 1]]) {
      const A = P(a, R, -w / 2), B = P(a, R + t, -w / 2), C = P(a, R + t, w / 2), D = P(a, R, w / 2);
      if (s < 0) quad(A, B, C, D); else quad(A, D, C, B);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return this._add(g, color, this.parts);
  }
  collider(x, z, r) { this.cols.push([x, z, r]); }
  transformLast(list, from, m) { for (let i = from; i < list.length; i++) list[i].applyMatrix4(m); }
}

// ---------- the structures (local units: metres, origin at ground centre) ----------
const PAL = {
  hull: '#b4b6b8', hullL: '#cdd0d2', hullD: '#8a8e93', dark: '#3c3f44', darker: '#26282c',
  rust: '#9a5a36', rustL: '#b8774a', white: '#d9d6cf', orange: '#d0702c', concrete: '#6b6d72',
};
const LIGHT_W = new THREE.Color(3.2, 2.4, 1.4), LIGHT_C = new THREE.Color(0.8, 2.6, 3.4), LIGHT_R = new THREE.Color(3.6, 0.5, 0.3);

function bell(K, rng) {
  // stacked hull: skirt, main cone, collar, upper module, cap
  K.lathe([[0, 6], [56, 6], [68, 14], [72, 22], [64, 30]], 32, PAL.hullD);
  K.lathe([[64, 30], [52, 40], [46, 70], [38, 105], [30, 124]], 32, PAL.hull);
  K.lathe([[30, 124], [33, 128], [33, 134], [24, 136]], 32, PAL.dark);
  K.lathe([[24, 136], [22, 160], [18, 170]], 32, PAL.hullL);
  K.lathe([[18, 170], [20, 172], [20, 176], [10, 180], [0, 181]], 32, PAL.hullD);
  // engine pods around the skirt
  const pods = 3 + Math.floor(rng() * 2);
  for (let i = 0; i < pods; i++) {
    const a = i / pods * Math.PI * 2 + 0.4, ca = Math.cos(a), sa = Math.sin(a);
    const px = ca * 66, pz = sa * 66;
    K.cyl(15, 17, 34, 20, px, 30, pz, PAL.hullL, Math.PI / 2, -a + Math.PI / 2, 0);
    K.torus(15.5, 2.6, px + ca * 17, 30, pz + sa * 17, PAL.white, 0, -a + Math.PI / 2, 0);
    K.cyl(11, 11, 2, 18, px + ca * 17.5, 30, pz + sa * 17.5, PAL.darker, Math.PI / 2, -a + Math.PI / 2, 0);
    K.cyl(4, 4, 3, 12, px + ca * 18, 30, pz + sa * 18, PAL.hullD, Math.PI / 2, -a + Math.PI / 2, 0);
    K.box(8, 10, 26, px * 0.85, 30, pz * 0.85, PAL.dark, 0, -a + Math.PI / 2, 0);
  }
  // landing legs
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2 + 0.15, ca = Math.cos(a), sa = Math.sin(a);
    K.box(4, 26, 4, ca * 70, 9, sa * 70, PAL.dark, 0, -a, 0.42 * 1);
    K.box(10, 2, 10, ca * 76, 0.6, sa * 76, PAL.darker, 0, -a, 0);
    K.collider(ca * 76, sa * 76, 6);
  }
  // panels of contrasting colour, hatches, a ramp
  for (let i = 0; i < 10; i++) {
    const a = rng() * Math.PI * 2, y = 45 + rng() * 70, r = 47 - (y - 40) * 0.24 + 0.6;
    K.box(6 + rng() * 6, 3 + rng() * 6, 1, Math.cos(a) * r, y, Math.sin(a) * r, rng() < 0.5 ? PAL.white : PAL.dark, 0, -a + Math.PI / 2, 0);
  }
  K.box(14, 1.5, 34, 0, 3.2, 72, PAL.hullD, -0.19, 0, 0);
  K.box(10, 7, 1, 0, 10, 57, PAL.darker);
  for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; K.glow(1.6, 0.8, 1.6, Math.cos(a) * 71.5, 21, Math.sin(a) * 71.5, i % 6 ? LIGHT_W : LIGHT_C, 0, -a, 0); }
  K.glow(2, 2, 2, 0, 183, 0, LIGHT_R);
  K.collider(0, 0, 62);
}

function wedge(K, rng) {
  // tall slab: vertical back, long sloping top falling to a low front
  const W = 48;
  K.extrude([[-80, 40], [96, 40], [96, 92], [-80, 330]], W, PAL.hull, 0, 0, 0);
  // ribs on both flanks and along the top edge
  for (let x = -74; x < 92; x += 11) {
    const topY = 92 + (330 - 92) * (96 - x) / 176;
    K.box(2.2, topY - 44, 1.6, x, (topY + 44) / 2, W / 2 + 0.6, PAL.hullD);
    K.box(2.2, topY - 44, 1.6, x, (topY + 44) / 2, -W / 2 - 0.6, PAL.hullD);
  }
  const slope = Math.atan2(330 - 92, 176);
  for (let i = 0; i < 8; i++) {
    const t = (i + 0.5) / 8, x = 96 - t * 176, y = 92 + t * (330 - 92);
    K.box(10, 3, W + 3, x, y + 1, 0, i % 2 ? PAL.dark : PAL.hullD, 0, 0, -slope);
  }
  // command / machinery block at the low front
  K.box(44, 52, 56, 98, 60, 0, PAL.hullD);
  K.box(40, 6, 52, 100, 88, 0, PAL.dark);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) K.box(0.6, 4, 6, 120.4, 46 + r * 9, -20 + c * 8, PAL.darker);
  for (let i = 0; i < 9; i++) K.glow(0.6, 1.6, 1.6, 120.6, 44 + (i % 3) * 9, -18 + Math.floor(i / 3) * 16 + rng() * 4, LIGHT_W);
  // underside machinery + legs (it stands on hydraulic feet)
  K.box(170, 8, W - 6, 8, 36, 0, PAL.dark);
  for (const x of [-66, -30, 6, 42, 80, 104]) for (const z of [-W / 2 + 6, W / 2 - 6]) {
    K.box(5, 34, 5, x, 17, z, PAL.darker);
    K.box(11, 2, 11, x, 1, z, PAL.dark);
    K.collider(x, z, 5);
  }
  for (let i = 0; i < 16; i++) K.glow(1.2, 1.2, 1.2, -70 + i * 11, 31.5, (i % 2 ? 1 : -1) * (W / 2 - 3), LIGHT_W);
  // antenna masts on the slope
  for (let i = 0; i < 4; i++) { const x = 70 - i * 30, y = 92 + (330 - 92) * (96 - x) / 176; K.box(0.8, 14, 0.8, x, y + 7, (rng() - 0.5) * 30, PAL.dark); }
  K.collider(-60, 0, 26); K.collider(0, 0, 26); K.collider(60, 0, 26); K.collider(98, 0, 30);
  // vehicles and crates at its feet
  for (let i = 0; i < 6; i++) { const x = 130 + rng() * 40, z = (rng() - 0.5) * 80; K.box(4 + rng() * 6, 2.5 + rng() * 2, 3 + rng() * 3, x, 1.5, z, rng() < 0.5 ? PAL.dark : PAL.orange, 0, rng() * 3, 0); }
}

function wreck(K, rng) {
  // a ring hull broken off, one end buried, arching over the field
  const R = 110, T = 20, Wd = 64;
  const sink = R * Math.sin(0.26) + 10;
  const start = K.parts.length;
  K.arc(R, T, Wd, 0.2, 2.2, 40, PAL.hull);
  // rusty hull plates on the outside
  for (let i = 0; i < 26; i++) {
    const a = 0.25 + rng() * 1.9, w = 6 + rng() * 14, h = 6 + rng() * 10;
    const g = K.box(h, 1, w, 0, 0, 0, rng() < 0.55 ? PAL.rust : (rng() < 0.5 ? PAL.white : PAL.hullD));
    K.place(g, Math.cos(a) * (R + T + 0.5), Math.sin(a) * (R + T + 0.5), (rng() - 0.5) * (Wd - w), 0, 0, a - Math.PI / 2);
  }
  // window band
  for (let i = 0; i < 30; i++) {
    const a = 0.3 + i * 0.06;
    const g = K.box(1.2, 0.6, 3, 0, 0, 0, PAL.darker);
    K.place(g, Math.cos(a) * (R + T + 0.4), Math.sin(a) * (R + T + 0.4), Wd * 0.3, 0, 0, a - Math.PI / 2);
  }
  // exposed ribs inside and at the broken end
  for (let a = 0.3; a < 2.15; a += 0.16) for (const z of [-Wd / 2 + 6, Wd / 2 - 6]) {
    const g = K.box(6, 1.6, 1.6, 0, 0, 0, PAL.dark);
    K.place(g, Math.cos(a) * (R - 2), Math.sin(a) * (R - 2), z, 0, 0, a);
  }
  for (let z = -Wd / 2; z <= Wd / 2; z += 5) {
    const len = 6 + rng() * 14, a = 2.2;
    const g = K.box(1.4, len, 1.4, 0, 0, 0, PAL.dark);
    K.place(g, Math.cos(a) * (R + T / 2) - Math.sin(a) * len / 2 * 0.3, Math.sin(a) * (R + T / 2) + len / 2, z, 0, 0, a - 0.3 + rng() * 0.4);
  }
  // sink and tilt the whole arc
  K.transformLast(K.parts, start, new THREE.Matrix4().compose(new THREE.Vector3(-20, -sink, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.22, 0, 0)), new THREE.Vector3(1, 1, 1)));
  const foot = new THREE.Vector3(Math.cos(0.2) * R - 20, 0, 0);
  K.collider(foot.x, 0, 22); K.collider(foot.x - 8, 18, 16); K.collider(foot.x - 8, -18, 16);
  const tipA = 2.2, tip = new THREE.Vector3(Math.cos(tipA) * R - 20, Math.sin(tipA) * R - sink, 0);
  if (tip.y < 12) K.collider(tip.x, 0, 20);
  // engine sections and debris lying in the grass
  for (let i = 0; i < 3; i++) {
    const x = -60 + rng() * 150, z = 70 + rng() * 60 * (i % 2 ? -1 : 1) * (i ? 1 : -1), r = 12 + rng() * 8, L = 36 + rng() * 22, ry = rng() * Math.PI;
    const tilt = (rng() - 0.5) * 0.4;
    K.cyl(r, r * 1.1, L, 22, x, r * 0.75, z, i % 2 ? PAL.hullL : PAL.rustL, Math.PI / 2 + tilt, ry, 0.3 * (rng() - 0.5));
    K.cyl(r * 0.7, r * 0.7, 1.5, 18, x + Math.sin(ry) * L / 2, r * 0.75, z + Math.cos(ry) * L / 2, PAL.darker, Math.PI / 2 + tilt, ry, 0);
    K.torus(r * 1.02, 1.6, x + Math.sin(ry) * (L / 2 - 1), r * 0.75, z + Math.cos(ry) * (L / 2 - 1), PAL.white, tilt, ry, 0);
    K.collider(x, z, r + L * 0.35);
  }
  for (let i = 0; i < 22; i++) {
    const a = rng() * Math.PI * 2, d = 40 + rng() * 120, s = 2 + rng() * 9;
    K.box(s, s * (0.3 + rng() * 0.6), s * (0.6 + rng()), Math.cos(a) * d, s * 0.15, Math.sin(a) * d, rng() < 0.4 ? PAL.rust : PAL.hullD, rng(), rng() * 3, rng() * 0.6);
    if (s > 5) K.collider(Math.cos(a) * d, Math.sin(a) * d, s * 0.5);
  }
}

function monolith(K, rng) {
  K.extrude([[-34, -6], [34, -6], [34, 214], [6, 246], [-34, 232]], 24, PAL.concrete, 0, 0, 0);
  K.extrude([[-20, -6], [20, -6], [20, 170], [-20, 188]], 16, '#5b5d62', 46, 0, -26, 0.25);
  // seams and a curved metallic fin sweeping down to the ground
  for (let y = 10; y < 220; y += 16) K.box(70, 0.8, 25, 0, y, 0, '#55575c');
  for (let i = 0; i < 18; i++) { const t = i / 17; K.box(6, 2.5, 3.2, -36 + Math.sin(t * 1.6) * 3, 200 * (1 - t) + 4, 13 + t * t * 40, '#9ea3aa', -0.8 * t, 0, 0); }
  for (let i = 0; i < 6; i++) K.glow(1.4, 1.4, 1.4, (rng() - 0.5) * 50, 4 + rng() * 8, 12.6, LIGHT_W);
  K.glow(1.5, 1.5, 1.5, 6, 247, 0, LIGHT_R);
  K.collider(-18, 0, 18); K.collider(18, 0, 18); K.collider(46, -26, 22);
}

function spire(K, rng) {
  // tripod base, needle, rings
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2;
    K.box(7, 90, 7, Math.cos(a) * 24, 40, Math.sin(a) * 24, PAL.hullD, 0, -a, 0.28);
    K.box(14, 3, 14, Math.cos(a) * 36, 1.5, Math.sin(a) * 36, PAL.dark, 0, -a, 0);
    K.collider(Math.cos(a) * 36, Math.sin(a) * 36, 8);
  }
  K.cyl(9, 16, 90, 16, 0, 45, 0, PAL.hull);
  K.cyl(4, 9, 230, 16, 0, 205, 0, PAL.hullL);
  K.cyl(0.8, 4, 70, 8, 0, 355, 0, PAL.hullD);
  for (const [y, r] of [[95, 26], [160, 18], [240, 13], [300, 9]]) {
    K.torus(r, 1.8, 0, y, 0, PAL.white, Math.PI / 2, 0, 0);
    K.cyl(r * 0.9, r * 0.9, 3, 24, 0, y - 2.5, 0, PAL.dark);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; K.glow(1, 1, 1, Math.cos(a) * r, y + 2, Math.sin(a) * r, LIGHT_C); }
  }
  K.glow(2.5, 2.5, 2.5, 0, 392, 0, LIGHT_R);
  K.collider(0, 0, 16);
}

// ---------- extra detail passes ----------
// radius of the bell's main cone at height y
const BELL_PROFILE = [[30, 64], [40, 52], [70, 46], [105, 38], [124, 30]];
function bellRadius(y) {
  for (let i = 0; i < BELL_PROFILE.length - 1; i++) {
    const [y0, r0] = BELL_PROFILE[i], [y1, r1] = BELL_PROFILE[i + 1];
    if (y <= y1) return r0 + (r1 - r0) * (y - y0) / (y1 - y0);
  }
  return 30;
}
function bellDetail(K, rng) {
  // vertical ribs following the cone
  for (let i = 0; i < 20; i++) {
    const a = i / 20 * Math.PI * 2;
    for (let k = 0; k < BELL_PROFILE.length - 1; k++) {
      const [y0, r0] = BELL_PROFILE[k], [y1, r1] = BELL_PROFILE[k + 1];
      const len = Math.hypot(y1 - y0, r1 - r0), tilt = Math.atan2(r0 - r1, y1 - y0);
      const rm = (r0 + r1) / 2 + 0.7, ym = (y0 + y1) / 2;
      K.box(1.4, len, 1.6, Math.cos(a) * rm, ym, Math.sin(a) * rm, k % 2 ? PAL.hullD : PAL.dark, -tilt, -a + Math.PI / 2, 0);
    }
  }
  // patchwork of contrasting hull plates (light, dark, rust, checker)
  for (let i = 0; i < 70; i++) {
    const a = rng() * Math.PI * 2, y = 42 + rng() * 78, r = bellRadius(y) + 0.5;
    const w = 3 + rng() * 9, h = 2 + rng() * 8, c = rng();
    const col = c < 0.35 ? PAL.white : c < 0.6 ? PAL.hullD : c < 0.8 ? PAL.dark : PAL.rust;
    K.box(w, h, 0.8, Math.cos(a) * r, y, Math.sin(a) * r, col, -0.12, -a + Math.PI / 2, 0);
    if (c > 0.92) for (let q = 0; q < 4; q++) K.box(w / 4, h / 4, 0.9, Math.cos(a) * r, y + (q - 1.5) * h / 4, Math.sin(a) * r, q % 2 ? PAL.white : PAL.darker, -0.12, -a + Math.PI / 2, 0);
  }
  // window bands, some lit
  for (const y of [56, 84, 112]) {
    const r = bellRadius(y) + 0.45, n = Math.round(r * 1.4);
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2;
      if (rng() < 0.25) K.glow(1.6, 0.9, 0.7, Math.cos(a) * (r + 0.1), y, Math.sin(a) * (r + 0.1), LIGHT_W, 0, -a + Math.PI / 2, 0);
      else K.box(1.6, 0.9, 0.7, Math.cos(a) * r, y, Math.sin(a) * r, PAL.darker, 0, -a + Math.PI / 2, 0);
    }
    K.lathe([[bellRadius(y - 3) + 0.3, y - 3], [bellRadius(y - 3) + 1.2, y - 2.5], [bellRadius(y + 3) + 1.2, y + 2.5], [bellRadius(y + 3) + 0.3, y + 3]], 40, PAL.dark);
  }
  // sensor mast and dish array on top
  K.cyl(1.2, 2, 26, 8, 0, 194, 0, PAL.hullD);
  for (let i = 0; i < 3; i++) { const a = i * 2.1; K.cyl(5, 0.8, 2.5, 14, Math.cos(a) * 9, 186, Math.sin(a) * 9, PAL.white, 0.5, -a, 0); }
  for (let i = 0; i < 8; i++) K.box(0.4, 8 + rng() * 10, 0.4, (rng() - 0.5) * 22, 185, (rng() - 0.5) * 22, PAL.dark);
  // pipes and conduits on the skirt
  for (let i = 0; i < 12; i++) { const a = rng() * Math.PI * 2; K.cyl(1.1, 1.1, 30, 8, Math.cos(a) * 60, 34, Math.sin(a) * 60, PAL.hullD, 0.5, -a, 0); }
}
function wedgeDetail(K, rng) {
  const W = 48, top = (x) => 92 + (330 - 92) * (96 - x) / 176;
  for (const side of [-1, 1]) {
    const z = side * (W / 2 + 0.9);
    // large recessed / raised panels
    for (let i = 0; i < 26; i++) {
      const x = -76 + rng() * 166, y = 46 + rng() * (top(x) - 56), w = 8 + rng() * 22, h = 6 + rng() * 26;
      if (y + h / 2 > top(x) - 4) continue;
      K.box(w, h, 0.8, x, y, z, rng() < 0.6 ? PAL.hullD : PAL.dark);
    }
    // rows of window slits
    for (let y = 60; y < 300; y += 13) for (let x = -76; x < 92; x += 5.5) {
      if (y > top(x) - 10 || rng() < 0.35) continue;
      if (rng() < 0.07) K.glow(3, 1, 0.6, x, y, z + side * 0.5, LIGHT_W);
      else K.box(3, 1, 0.6, x, y, z + side * 0.5, PAL.darker);
    }
    // catwalks with railings
    for (const y of [70, 140, 210]) { K.box(160, 0.8, 3, 4, y, side * (W / 2 + 2.4), PAL.dark); K.box(160, 0.3, 0.3, 4, y + 1.6, side * (W / 2 + 3.8), PAL.hullD); }
    // orange hazard stripe along the base
    K.box(176, 3, 0.6, 8, 43, side * (W / 2 + 1.0), PAL.orange);
  }
  // pipes running up the back
  for (let i = 0; i < 6; i++) K.cyl(1.4, 1.4, 280, 8, -81.5, 180, -20 + i * 8, i % 2 ? PAL.hullD : PAL.dark);
  // beacons along the top edge
  for (let i = 0; i < 6; i++) { const x = 90 - i * 32; K.glow(2, 2, 2, x, top(x) + 3, 0, i ? LIGHT_W : LIGHT_R); }
}
function monolithDetail(K, rng) {
  for (let i = 0; i < 40; i++) {
    const x = -32 + rng() * 64, y = rng() * 220, w = 2 + rng() * 10, h = 2 + rng() * 14;
    K.box(w, h, 0.6, x, y, 12.2, rng() < 0.5 ? '#4f5156' : '#76787d');
  }
  for (let y = 14; y < 210; y += 9) if (rng() < 0.5) K.glow(30, 0.4, 0.4, 0, y, 12.5, LIGHT_C);
}
const withDetail = (base, detail) => (K, rng) => { base(K, rng); detail(K, rng); };

const BUILD = { bell: withDetail(bell, bellDetail), wedge: withDetail(wedge, wedgeDetail), wreck, monolith: withDetail(monolith, monolithDetail), spire };

// ---------- manager ----------
export class Megastructures {
  constructor(scene, gen) {
    this.scene = scene; this.gen = gen;
    this.mat = hullMaterial();
    this.glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true });
    this.live = new Map(); // cell key -> { group, cols, site }
    this.queue = [];
    this.t = 0;
  }
  build(site) {
    const K = new Kit();
    const rng = mulberry32(Math.floor(site.x * 13 + site.z * 7) | 0);
    BUILD[site.type](K, rng);
    const g = new THREE.Group();
    const mesh = new THREE.Mesh(mergeGeometries(K.parts), this.mat);
    mesh.castShadow = mesh.receiveShadow = true;
    g.add(mesh);
    if (K.glows.length) g.add(new THREE.Mesh(mergeGeometries(K.glows), this.glowMat));
    g.position.set(site.x, site.h, site.z);
    g.rotation.y = site.rot;
    g.scale.setScalar(site.s * GIANT);
    g.updateMatrixWorld(true);
    const v = new THREE.Vector3();
    const cols = K.cols.map(([x, z, r]) => { v.set(x, 0, z).applyMatrix4(g.matrixWorld); return { x: v.x, z: v.z, r: r * site.s * GIANT }; });
    return { group: g, cols, site };
  }
  update(pos, dt) {
    // incremental: one structure built per frame at most, re-scan twice a second
    this.t -= dt;
    if (this.t <= 0) {
      this.t = 0.5;
      const want = new Set();
      const [ci, cj] = [Math.floor(pos.x / SITE_CELL), Math.floor(pos.z / SITE_CELL)];
      const R = Math.ceil(VIEW / SITE_CELL);
      for (let j = cj - R; j <= cj + R; j++) for (let i = ci - R; i <= ci + R; i++) {
        const st = this.gen.siteAt(i * SITE_CELL + 1, j * SITE_CELL + 1);
        if (!st) continue;
        const d = Math.hypot(st.x - pos.x, st.z - pos.z);
        const key = i + ',' + j;
        if (d < VIEW) { want.add(key); if (!this.live.has(key) && !this.queue.some((q) => q.key === key)) this.queue.push({ key, st, d }); }
        else if (d < VIEW + 400 && this.live.has(key)) want.add(key); // hysteresis
      }
      for (const [key, e] of this.live) if (!want.has(key)) { this.scene.remove(e.group); e.group.traverse((o) => o.geometry && o.geometry.dispose()); this.live.delete(key); }
      this.queue = this.queue.filter((q) => want.has(q.key));
      this.queue.sort((a, b) => a.d - b.d);
    }
    const q = this.queue.shift();
    if (q) { const e = this.build(q.st); this.scene.add(e.group); this.live.set(q.key, e); }
  }
  get pending() { return this.queue.length; }
  collidersNear(x, z) {
    const out = [];
    for (const e of this.live.values()) {
      if (Math.hypot(e.site.x - x, e.site.z - z) > e.site.r + 250) continue;
      for (const c of e.cols) if (Math.abs(c.x - x) < c.r + 4 && Math.abs(c.z - z) < c.r + 4) out.push(c);
    }
    return out;
  }
  // nearest structure (for zone names)
  nearest(x, z) {
    let best = null, bd = Infinity;
    for (const e of this.live.values()) { const d = Math.hypot(e.site.x - x, e.site.z - z) - e.site.r; if (d < bd) { bd = d; best = e.site; } }
    return best ? { site: best, d: bd } : null;
  }
}
