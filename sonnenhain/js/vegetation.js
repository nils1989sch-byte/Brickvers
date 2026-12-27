// GPU grass and flower fields. Instances live on a lattice that wraps around the
// player, so every blade keeps a stable world position while the field follows you.
import * as THREE from 'three';
import { mulberry32 } from './noise.js';
import { GLOBAL, addCloudShadows } from './engine/shared.js';

export const MAX_PUSHERS = 10;

const COMMON_PARS = /* glsl */`
uniform sampler2D uGround, uTint;
uniform vec2 uFieldOrigin;
uniform float uFieldSize, uFieldBase;
uniform vec3 uCenter;
uniform float uTime, uWind;
uniform float uPatch;
uniform vec4 uPushers[${MAX_PUSHERS}];
uniform vec3 uSunDir;
attribute vec2 aOffset;
attribute vec4 aRand;
varying vec3 vWorldP;
varying float vTip;
varying vec3 vTint;
// rolling ground field around the player (1 m texels): r height, g grass, b flowers, a dirt
vec2 fieldUv(vec2 wp){ return (wp - uFieldOrigin + 0.5) / uFieldSize; }
vec4 groundAt(vec2 wp){ vec4 g = texture2D(uGround, fieldUv(wp)); g.r += uFieldBase; return g; }
vec4 tintAt(vec2 wp){ return texture2D(uTint, fieldUv(wp)); }
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 windAt(vec2 wp, float t){
  float gust = sin(t*0.9 + wp.x*0.045 + wp.y*0.02) * 0.5 + 0.5;
  gust = gust*gust;
  float w = sin(t*2.1 + wp.x*0.35 + wp.y*0.22) * 0.35 + sin(t*3.7 + wp.x*0.9) * 0.12;
  // strong wind presses the field down and lets it shiver
  float s = max(uWind - 1.0, 0.0);
  return vec2(0.87, 0.49) * ((w + gust * 0.9) * min(uWind, 1.0 + s * 0.3) + s * 0.42 + s * 0.12 * sin(t*7.0 + wp.x*0.8 + wp.y*0.5));
}
vec2 pushAt(vec2 wp){
  vec2 acc = vec2(0.0);
  for (int i = 0; i < ${MAX_PUSHERS}; i++) {
    vec4 p = uPushers[i];
    if (p.w <= 0.0) continue;
    vec2 d = wp - p.xz;
    float l = length(d);
    float k = 1.0 - smoothstep(p.w * 0.35, p.w, l);
    acc += (l > 0.001 ? d / l : vec2(0.0)) * k;
  }
  return acc;
}
`;

function patchInstances(count, size, seed) {
  const rng = mulberry32(seed);
  const side = Math.ceil(Math.sqrt(count));
  const cell = size / side;
  const off = new Float32Array(side * side * 2);
  const rnd = new Float32Array(side * side * 4);
  let k = 0;
  for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) {
    off[k * 2] = (i + rng()) * cell;
    off[k * 2 + 1] = (j + rng()) * cell;
    rnd[k * 4] = rng(); rnd[k * 4 + 1] = rng(); rnd[k * 4 + 2] = rng(); rnd[k * 4 + 3] = rng();
    k++;
  }
  return { off, rnd, n: side * side };
}

function makeLambert(opts, uniforms, vertexBody, colorBody, extraFrag = '') {
  const mat = new THREE.MeshLambertMaterial(opts);
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms, { uSunPower: GLOBAL.uSunPower });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + COMMON_PARS)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);\n#ifdef USE_TANGENT\nvec3 objectTangent = vec3(1.0,0.0,0.0);\n#endif')
      .replace('#include <begin_vertex>', vertexBody + '\n' + colorBody);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorldP; varying float vTip; varying vec3 vTint; uniform vec3 uSunDir; uniform float uSunPower;')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
      .replace('#include <opaque_fragment>', `
        vec3 V = normalize(vWorldP - cameraPosition);
        float back = pow(max(dot(V, uSunDir), 0.0), 3.0);
        outgoingLight += vTint * vTip * back * 0.3 * uSunPower;
        ${extraFrag}
        #include <opaque_fragment>`);
    addCloudShadows(sh);
  };
  mat.customProgramCacheKey = () => 'veg-' + vertexBody.length + colorBody.length;
  return mat;
}

function fieldUniforms(field) {
  const f = field.uniforms;
  return { uGround: f.uField, uTint: f.uTint, uFieldOrigin: f.uFieldOrigin, uFieldSize: f.uFieldSize, uFieldBase: f.uFieldBase };
}

export class Grass {
  constructor(field, sunDir, quality = 1) {
    const size = quality >= 1 ? 84 : 64;
    const count = quality >= 1 ? 190000 : 85000;
    this.size = size;
    // blade: 4 segments, tapered
    const SEG = 4;
    const pos = [], col = [], idx = [];
    for (let s = 0; s <= SEG; s++) {
      const y = s / SEG;
      const w = (1 - y * 0.92) * 0.5;
      if (s < SEG) { pos.push(-w, y, 0, w, y, 0); col.push(y, y, y, y, y, y); }
      else { pos.push(0, 1, 0); col.push(1, 1, 1); }
    }
    for (let s = 0; s < SEG - 1; s++) { const a = s * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const a = (SEG - 1) * 2; idx.push(a, a + 1, a + 2);
    const base = new THREE.BufferGeometry();
    base.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    base.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    base.setIndex(idx);
    const geo = new THREE.InstancedBufferGeometry().copy(base);
    const inst = patchInstances(count, size, 1234);
    geo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(inst.off, 2));
    geo.setAttribute('aRand', new THREE.InstancedBufferAttribute(inst.rnd, 4));
    geo.instanceCount = inst.n;

    this.uniforms = {
      ...fieldUniforms(field),
      uCenter: { value: new THREE.Vector3() },
      uTime: GLOBAL.uWindTime, uWind: GLOBAL.uWind,
      uPatch: { value: size },
      uPushers: { value: Array.from({ length: MAX_PUSHERS }, () => new THREE.Vector4()) },
      uSunDir: { value: sunDir },
    };
    const vertexBody = /* glsl */`
      vec2 wp = uCenter.xz + mod(aOffset - uCenter.xz + 0.5*uPatch, uPatch) - 0.5*uPatch;
      vec4 g = groundAt(wp);
      float dist = length(wp - uCenter.xz);
      float far = smoothstep(14.0, uPatch*0.5, dist);
      float keep = step(aRand.w, g.g * mix(1.0, 0.45, far));
      float edge = 1.0 - smoothstep(uPatch*0.36, uPatch*0.5, dist);
      // regional variation: tall golden swathes and shorter green turf
      float region = sin(wp.x*0.031 + 1.7) * sin(wp.y*0.027 - 0.4) * 0.5 + 0.5;
      vec4 tn = tintAt(wp);
      float tall = mix(0.45, 1.0, region) * (0.6 + aRand.y*0.6) * tn.a * 1.5;
      float hgt = tall * mix(0.25, 1.0, g.g) * keep * edge;
      float wid = 0.085 * (1.0 + far*1.6) * (0.7 + aRand.z*0.6);
      float ang = aRand.x * 6.2832;
      vec2 dir = vec2(cos(ang), sin(ang));
      vec2 side = vec2(-dir.y, dir.x);
      float y = position.y;
      float bend = y*y;
      vec2 lean = dir * (aRand.z - 0.3) * 0.35 * hgt;
      vec2 wind = windAt(wp, uTime) * 0.32 * hgt;
      vec2 push = pushAt(wp) * 0.75 * hgt;
      vec2 off = (lean + wind + push) * bend;
      float droop = length(off);
      vec3 transformed = vec3(wp.x + side.x*position.x*wid + off.x,
                              g.r + y*hgt - droop*0.35*y,
                              wp.y + side.y*position.x*wid + off.y);
      vWorldP = transformed;
      vTip = y;
    `;
    const colorBody = /* glsl */`
      {
        float region = sin(wp.x*0.031 + 1.7) * sin(wp.y*0.027 - 0.4) * 0.5 + 0.5;
        float r2 = h21(floor(wp*0.15));
        // biome tint from the field; regional swathes of greener and riper grass
        vec3 ripe = tn.rgb;
        vec3 green = ripe * vec3(0.48, 0.86, 0.72);
        vec3 base = mix(vec3(0.10, 0.15, 0.04), ripe * 0.22, 0.35);
        vec3 straw = mix(ripe, vec3(0.78, 0.66, 0.36), 0.6);
        vec3 tipC = mix(green, ripe, smoothstep(0.1, 0.55, region + (aRand.z-0.5)*0.4));
        tipC = mix(tipC, straw, step(0.93, aRand.y) * 0.6);
        tipC *= 0.85 + r2*0.3;
        vColor = mix(base, tipC, smoothstep(0.0, 0.9, position.y));
        vTint = tipC;
      }
    `;
    this.material = makeLambert({ vertexColors: true, side: THREE.DoubleSide }, this.uniforms, vertexBody, colorBody);
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
  }
}

// ---------- flower atlas (pixel sprites, 8 cells of 16x32) ----------
function flowerAtlas() {
  const W = 16, Hh = 32, cells = 8;
  const c = document.createElement('canvas'); c.width = W * cells; c.height = Hh;
  const g = c.getContext('2d');
  const rng = mulberry32(5);
  const px = (x, y, col) => { g.fillStyle = col; g.fillRect(x, y, 1, 1); };
  const stem = (ox, x0, top, col = '#3f6e2a') => { for (let y = top; y < Hh; y++) px(ox + x0 + (y % 7 === 0 ? (rng() < 0.5 ? -1 : 0) : 0), y, col); };
  const leaf = (ox, x, y, dir, col = '#4f8a32') => { px(ox + x + dir, y, col); px(ox + x + dir * 2, y - 1, col); px(ox + x + dir, y - 1, '#5c9a3a'); };
  // 0/1: foxglove spikes (purple / pink)
  for (const [cell, a, b, d] of [[0, '#8e4fc4', '#c486e8', '#5a2a86'], [1, '#d45c9e', '#f2a2cd', '#8c2c62']]) {
    const ox = cell * W;
    stem(ox, 8, 3);
    leaf(ox, 8, 27, -1); leaf(ox, 8, 24, 1); leaf(ox, 8, 29, 1);
    for (let y = 4; y < 22; y += 2) {
      const side = (y / 2) % 2 ? 1 : -1;
      const s = 1 + Math.floor((y - 4) / 6);
      for (let k = 0; k <= s; k++) { px(ox + 8 + side * (1 + k), y, a); px(ox + 8 + side * (1 + k), y + 1, k === s ? d : b); }
      px(ox + 8 + side, y + 1, '#f6e0f0');
    }
    px(ox + 8, 2, b); px(ox + 8, 3, a);
  }
  // 2: buttercups (yellow cluster)
  {
    const ox = 2 * W;
    const heads = [[4, 12], [9, 9], [12, 15], [6, 18], [11, 21]];
    for (const [x, y] of heads) {
      for (let yy = y + 2; yy < Hh; yy++) px(ox + x + (yy > 26 ? (x < 8 ? 1 : -1) : 0), yy, '#4a7a2c');
      px(ox + x, y, '#ffd21f'); px(ox + x - 1, y, '#f6b40e'); px(ox + x + 1, y, '#f6b40e'); px(ox + x, y - 1, '#ffe56a'); px(ox + x, y + 1, '#d99a0a');
    }
    leaf(ox, 7, 28, -1); leaf(ox, 9, 27, 1);
  }
  // 3: daisies
  {
    const ox = 3 * W;
    for (const [x, y] of [[5, 14], [11, 18], [8, 22]]) {
      for (let yy = y + 2; yy < Hh; yy++) px(ox + x, yy, '#4a7a2c');
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1]]) px(ox + x + dx, y + dy, '#f4f4f8');
      px(ox + x, y, '#f2c12e');
    }
  }
  // 4: cornflowers (blue)
  {
    const ox = 4 * W;
    for (const [x, y] of [[4, 11], [10, 8], [8, 16], [12, 19]]) {
      for (let yy = y + 2; yy < Hh; yy++) px(ox + x, yy, '#55804a');
      px(ox + x, y, '#3e6fe0'); px(ox + x - 1, y, '#5c8cf2'); px(ox + x + 1, y, '#5c8cf2'); px(ox + x, y - 1, '#8fb2ff'); px(ox + x - 1, y - 1, '#3e6fe0'); px(ox + x + 1, y - 1, '#3e6fe0'); px(ox + x, y + 1, '#2c4fae');
    }
  }
  // 5: lavender
  {
    const ox = 5 * W;
    for (const x of [4, 8, 12]) {
      const top = 4 + Math.floor(rng() * 5);
      for (let yy = top + 8; yy < Hh; yy++) px(ox + x, yy, '#5f7f52');
      for (let yy = top; yy < top + 9; yy++) { px(ox + x, yy, yy % 2 ? '#7c5cc8' : '#9d82e0'); if (yy % 3 === 0) px(ox + x + (yy % 2 ? 1 : -1), yy, '#6a4ab4'); }
    }
  }
  // 6: white bells (like snowdrops)
  {
    const ox = 6 * W;
    for (const [x, y] of [[5, 12], [10, 9], [9, 17]]) {
      for (let yy = y - 2; yy < Hh; yy++) px(ox + x - (yy < y ? 0 : 0), yy, '#4a7a2c');
      px(ox + x + 1, y - 2, '#4a7a2c');
      px(ox + x + 1, y - 1, '#ffffff'); px(ox + x + 2, y - 1, '#e6e8f4'); px(ox + x + 1, y, '#ffffff'); px(ox + x + 2, y, '#ffffff'); px(ox + x + 1, y + 1, '#cfd6ee'); px(ox + x + 2, y + 1, '#cfd6ee');
    }
    leaf(ox, 7, 26, -1); leaf(ox, 7, 23, 1);
  }
  // 7: poppies
  {
    const ox = 7 * W;
    for (const [x, y] of [[5, 10], [11, 14]]) {
      for (let yy = y + 2; yy < Hh; yy++) px(ox + x + (yy % 9 === 0 ? 1 : 0), yy, '#5a8a3e');
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [-1, -1], [1, -1], [0, 1]]) px(ox + x + dx, y + dy, '#e2482e');
      px(ox + x, y, '#2a1a1a'); px(ox + x + 1, y + 1, '#b83420');
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Flowers {
  constructor(field, sunDir, quality = 1) {
    const size = quality >= 1 ? 70 : 54;
    const count = quality >= 1 ? 26000 : 13000;
    // two crossed quads
    const base = new THREE.BufferGeometry();
    const p = [], uv = [], idx = [];
    for (let q = 0; q < 2; q++) {
      const a = q * Math.PI / 2, cx = Math.cos(a) * 0.5, cz = Math.sin(a) * 0.5;
      const o = q * 4;
      p.push(-cx, 0, -cz, cx, 0, cz, cx, 1, cz, -cx, 1, -cz);
      uv.push(0, 0, 1, 0, 1, 1, 0, 1);
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    base.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    base.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    base.setIndex(idx);
    const geo = new THREE.InstancedBufferGeometry().copy(base);
    const inst = patchInstances(count, size, 777);
    geo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(inst.off, 2));
    geo.setAttribute('aRand', new THREE.InstancedBufferAttribute(inst.rnd, 4));
    geo.instanceCount = inst.n;
    this.uniforms = {
      ...fieldUniforms(field),
      uCenter: { value: new THREE.Vector3() },
      uTime: GLOBAL.uWindTime, uWind: GLOBAL.uWind,
      uPatch: { value: size },
      uPushers: { value: Array.from({ length: MAX_PUSHERS }, () => new THREE.Vector4()) },
      uSunDir: { value: sunDir },
    };
    const vertexBody = /* glsl */`
      vec2 wp = uCenter.xz + mod(aOffset - uCenter.xz + 0.5*uPatch, uPatch) - 0.5*uPatch;
      vec4 g = groundAt(wp);
      float dist = length(wp - uCenter.xz);
      float keep = step(aRand.w, g.b);
      float edge = 1.0 - smoothstep(uPatch*0.38, uPatch*0.5, dist);
      // choose the sprite: regional meadows with a random mix
      float region = sin(wp.x*0.043 - 0.6) * sin(wp.y*0.037 + 2.1);
      float r = aRand.z;
      float cell;
      if (region > 0.35) cell = r < 0.75 ? 2.0 : (r < 0.88 ? 3.0 : 4.0);          // buttercup fields
      else if (region < -0.45) cell = r < 0.55 ? 0.0 : (r < 0.8 ? 1.0 : 5.0);     // foxglove stands
      else cell = floor(r * 7.99);
      vCell = cell;
      float big = (cell < 1.5) ? 1.0 : 0.0;
      float hgt = mix(0.55, 1.35, big) * (0.75 + aRand.y*0.5) * keep * edge;
      float wid = hgt * 0.5;
      float ang = aRand.x * 6.2832;
      vec2 dir = vec2(cos(ang), sin(ang));
      vec2 pr = vec2(position.x*dir.x - position.z*dir.y, position.x*dir.y + position.z*dir.x) * wid;
      float y = position.y;
      vec2 off = (windAt(wp, uTime) * 0.18 + pushAt(wp) * 0.6) * hgt * y * y;
      vec3 transformed = vec3(wp.x + pr.x + off.x, g.r - 0.03 + y*hgt - length(off)*0.3*y, wp.y + pr.y + off.y);
      vWorldP = transformed;
      vTip = y * 0.5;
    `;
    const colorBody = 'vTint = vec3(1.0, 0.85, 0.6);';
    const mat = makeLambert({ map: flowerAtlas(), alphaTest: 0.5, side: THREE.DoubleSide }, this.uniforms, vertexBody, colorBody);
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh) => {
      prev(sh);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vCell;')
        .replace('#include <uv_vertex>', '');
      // compute UV after we know the cell (at the end of main)
      sh.vertexShader = sh.vertexShader.replace(/}\s*$/, '\n#ifdef USE_MAP\n vMapUv = vec2((uv.x + vCell) / 8.0, uv.y);\n#endif\n}');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vCell;');
    };
    mat.customProgramCacheKey = () => 'flowers-1';
    this.material = mat;
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
  }
}
