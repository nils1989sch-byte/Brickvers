import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Beach } from './sim.js';

const beach = new Beach(160, 28);
const { N, size, dx } = beach;
const half = size / 2;

// ---------- renderer / scene ----------
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const SKY = new THREE.Color('#f3d9bf');
const scene = new THREE.Scene();
scene.background = SKY;
scene.fog = new THREE.Fog(SKY, 30, 64);

const camera = new THREE.PerspectiveCamera(38, 1, 0.5, 200);
camera.position.set(-4, 15, 17);
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 0, 1.5);
controls.enablePan = false;
controls.enableDamping = true;
controls.minDistance = 8; controls.maxDistance = 32;
controls.maxPolarAngle = 1.1; controls.minPolarAngle = 0.3;
controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
controls.touches = { ONE: null, TWO: THREE.TOUCH.DOLLY_ROTATE };
controls.update();

scene.add(new THREE.HemisphereLight('#fff1e0', '#c79a74', 1.1));
const sun = new THREE.DirectionalLight('#fff0d8', 2.6);
sun.position.set(-11, 15, -9);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 60 });
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.03;
scene.add(sun);

// ---------- sand colors ----------
const C_DRY = new THREE.Color('#f2cf98');
const C_WET = new THREE.Color('#b0855a');
const C_DEEP = new THREE.Color('#c2a07a');
const tmpC = new THREE.Color();
function sandColor(out, moist, underwater, grain) {
  out.copy(C_DRY).lerp(C_WET, Math.min(1, moist * 0.95));
  if (underwater > 0) out.lerp(C_DEEP, Math.min(1, underwater * 1.2) * 0.6);
  out.multiplyScalar(0.94 + grain * 0.1);
  return out;
}

// ---------- terrain mesh (simulation grid) ----------
function gridGeometry() {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(N * N * 3);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = (j * N + i) * 3;
    pos[k] = -half + (i + 0.5) * dx; pos[k + 2] = -half + (j + 0.5) * dx;
  }
  const idx = new Uint32Array((N - 1) * (N - 1) * 6);
  let p = 0;
  for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
    const a = j * N + i, b = a + 1, c = a + N, d = c + 1;
    idx[p++] = a; idx[p++] = c; idx[p++] = b; idx[p++] = b; idx[p++] = c; idx[p++] = d;
  }
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * N * 3), 3).setUsage(THREE.DynamicDrawUsage));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), size);
  return g;
}
const grain = new Float32Array(N * N).map(() => Math.random());
const terrainGeo = gridGeometry();
terrainGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * N * 3), 3).setUsage(THREE.DynamicDrawUsage));
const terrain = new THREE.Mesh(terrainGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0 }));
terrain.castShadow = true; terrain.receiveShadow = true;
scene.add(terrain);

// ---------- outer world (static sand + sea around the grid) ----------
const OUT = 240, OSEG = 120;
const outerGeo = new THREE.PlaneGeometry(OUT, OUT, OSEG, OSEG).rotateX(-Math.PI / 2);
{
  const pos = outerGeo.attributes.position, col = new Float32Array(pos.count * 3), ground = new Float32Array(pos.count);
  for (let v = 0; v < pos.count; v++) {
    const x = pos.getX(v), z = pos.getZ(v);
    let h = beach.profile(x, z) - 0.03;
    ground[v] = h;
    const inside = Math.abs(x) < half - 2.2 && Math.abs(z) < half - 2.2;
    if (inside) h -= 4;
    pos.setY(v, h);
    const sm = Math.min(1, Math.max(0, (0.5 - h) / 0.42));
    sandColor(tmpC, 0.7 * sm * sm * (3 - 2 * sm), h < -0.05 ? Math.min(1, -h) : 0, 0.5);
    if (h < -0.05) tmpC.lerp(C_DEEP, 0.3);
    col.set([tmpC.r, tmpC.g, tmpC.b], v * 3);
  }
  outerGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  outerGeo.setAttribute('aGround', new THREE.BufferAttribute(ground, 1));
  outerGeo.computeVertexNormals();
}
const outer = new THREE.Mesh(outerGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97 }));
outer.receiveShadow = true;
scene.add(outer);

// ---------- water shader ----------
const waterUniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
  uTime: { value: 0 }, uSun: { value: sun.position.clone().normalize() },
  uLevel: { value: 0 }, uRect: { value: half - 0.15 }, uWaveAmp: { value: 0.3 }, uPeriod: { value: 6.5 },
  uSky: { value: new THREE.Color('#ffe7cf') },
}]);
const waterVert = /* glsl */`
  attribute float aGround; attribute float aFoam;
  uniform float uTime, uLevel, uWaveAmp, uPeriod;
  varying float vDepth, vFoam; varying vec3 vWorld, vNormal;
  #include <fog_pars_vertex>
  void main() {
    vec3 p = position;
    #ifdef OUTER
      float ph = fract(uTime / uPeriod + p.x * 0.012);
      p.y = uLevel + uWaveAmp * (pow(max(0., sin(ph * 6.2831)), 3.) - 0.25);
      vFoam = 0.;
    #else
      vFoam = aFoam;
    #endif
    vDepth = p.y - aGround;
    vNormal = normal;
    vec4 wp = modelMatrix * vec4(p, 1.);
    vWorld = wp.xyz;
    vec4 mvPosition = viewMatrix * wp;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;
const waterFrag = /* glsl */`
  uniform float uTime, uRect; uniform vec3 uSun, uSky;
  varying float vDepth, vFoam; varying vec3 vWorld, vNormal;
  #include <fog_pars_fragment>
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
  void main() {
    #ifdef OUTER
      if (abs(vWorld.x) < uRect && abs(vWorld.z) < uRect) discard;
    #endif
    float d = max(vDepth, 0.);
    if (d < 0.003) discard;
    vec2 q = vWorld.xz;
    float n1 = noise(q * 1.7 + vec2(uTime * 0.35, uTime * 0.2));
    float n2 = noise(q * 3.1 - vec2(uTime * 0.25, -uTime * 0.4));
    vec3 N = normalize(normalize(vNormal) + vec3(n1 - 0.5, 0., n2 - 0.5) * 0.22);
    vec3 V = normalize(cameraPosition - vWorld);
    vec3 shallow = vec3(0.12, 0.60, 0.62), deep = vec3(0.01, 0.16, 0.30);
    vec3 col = mix(shallow, deep, smoothstep(0.0, 1.8, d));
    col *= 0.85 + 0.3 * max(dot(N, uSun), 0.);
    float fres = pow(1. - max(dot(N, V), 0.), 4.);
    col = mix(col, uSky, fres * 0.55);
    col += pow(max(dot(reflect(-uSun, N), V), 0.), 140.) * vec3(1.6, 1.45, 1.2);
    // caustic shimmer in shallow water
    float ca = smoothstep(0.55, 0.9, noise(q * 4. + uTime * 0.6) * noise(q * 2.3 - uTime * 0.4) * 2.);
    col += ca * 0.25 * (1. - smoothstep(0.1, 0.8, d));
    float alpha = smoothstep(0.0, 0.05, d) * mix(0.62, 0.95, smoothstep(0.0, 1.0, d));
    // foam: fast water and the thin shore edge
    float edge = 1. - smoothstep(0.0, 0.07, d);
    float pattern = smoothstep(0.35, 0.65, noise(q * 7. + vec2(0., uTime * 1.5)));
    float foam = clamp(vFoam * (0.5 + pattern) + edge * (0.35 + 0.65 * pattern), 0., 1.);
    col = mix(col, vec3(1.0, 0.98, 0.94), foam * 0.85);
    alpha = max(alpha, foam * 0.85 * smoothstep(0., 0.01, d));
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;
const mkWater = (outerFlag) => new THREE.ShaderMaterial({
  uniforms: waterUniforms, vertexShader: waterVert, fragmentShader: waterFrag,
  transparent: true, depthWrite: false, fog: true, defines: outerFlag ? { OUTER: '' } : {},
});
const waterGeo = gridGeometry();
waterGeo.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(N * N), 1).setUsage(THREE.DynamicDrawUsage));
waterGeo.setAttribute('aFoam', new THREE.BufferAttribute(new Float32Array(N * N), 1).setUsage(THREE.DynamicDrawUsage));
const water = new THREE.Mesh(waterGeo, mkWater(false));
water.renderOrder = 2;
scene.add(water);

const seaGeo = new THREE.PlaneGeometry(OUT, OUT, OSEG, OSEG).rotateX(-Math.PI / 2);
seaGeo.setAttribute('aGround', outerGeo.attributes.aGround);
seaGeo.setAttribute('aFoam', new THREE.BufferAttribute(new Float32Array(seaGeo.attributes.position.count), 1));
const sea = new THREE.Mesh(seaGeo, mkWater(true));
sea.renderOrder = 1;
scene.add(sea);

// ---------- update grid meshes from simulation ----------
let frameNo = 0;
function syncMeshes() {
  const { H, W, M, u, v } = beach;
  const tp = terrainGeo.attributes.position.array, tn = terrainGeo.attributes.normal.array, tc = terrainGeo.attributes.color.array;
  const wp = waterGeo.attributes.position.array, wn = waterGeo.attributes.normal.array;
  const wg = waterGeo.attributes.aGround.array, wf = waterGeo.attributes.aFoam.array;
  const level = beach.sea + beach.tide;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, k3 = k * 3;
    const h = H[k], w = W[k];
    tp[k3 + 1] = h;
    const l = i > 0 ? k - 1 : k, r = i < N - 1 ? k + 1 : k, t = j > 0 ? k - N : k, b = j < N - 1 ? k + N : k;
    let nx = H[l] - H[r], ny = 2 * dx, nz = H[t] - H[b];
    let s = 1 / Math.hypot(nx, ny, nz);
    tn[k3] = nx * s; tn[k3 + 1] = ny * s; tn[k3 + 2] = nz * s;
    const md = (M[k] * 4 + M[l] + M[r] + M[t] + M[b]) / 8;
    sandColor(tmpC, md, w > 0.02 ? Math.min(1, w) : 0, grain[k]);
    if (h < level - 0.05) tmpC.lerp(C_DEEP, 0.3);
    tc[k3] = tmpC.r; tc[k3 + 1] = tmpC.g; tc[k3 + 2] = tmpC.b;

    wg[k] = h;
    const ws = (w * 4 + W[l] + W[r] + W[t] + W[b]) / 8;
    const wet = ws > 0.006;
    wp[k3 + 1] = wet ? h + ws : h - 0.03;
    nx = (H[l] + W[l]) - (H[r] + W[r]); nz = (H[t] + W[t]) - (H[b] + W[b]);
    s = 1 / Math.hypot(nx, ny, nz);
    wn[k3] = nx * s; wn[k3 + 1] = ny * s; wn[k3 + 2] = nz * s;
    const sp = Math.hypot(u[k], v[k]);
    wf[k] = wet ? Math.min(1, Math.max(0, sp * 0.45 - 0.25) + (w < 0.12 && sp > 0.4 ? 0.35 : 0)) : 0;
  }
  for (const a of ['position', 'normal', 'color']) terrainGeo.attributes[a].needsUpdate = true;
  for (const a of ['position', 'normal', 'aGround', 'aFoam']) waterGeo.attributes[a].needsUpdate = true;
}

// ---------- decoration: pebbles ----------
const pebbleGeo = new THREE.DodecahedronGeometry(0.07, 0);
const pebbles = new THREE.InstancedMesh(pebbleGeo, new THREE.MeshStandardMaterial({ color: '#8a7564', roughness: 0.8 }), 170);
pebbles.castShadow = true;
const pebbleData = [];
for (let n = 0; n < pebbles.count; n++) {
  const x = (Math.random() - 0.5) * (size - 3), z = -half + 1.5 + Math.random() * (size * 0.62);
  const s = 0.5 + Math.random() * 1.3;
  pebbleData.push({ x, z, s, ry: Math.random() * 6.28, c: new THREE.Color().setHSL(0.07 + Math.random() * 0.05, 0.18, 0.25 + Math.random() * 0.35) });
  pebbles.setColorAt(n, pebbleData[n].c);
}
scene.add(pebbles);
const dummy = new THREE.Object3D();
function syncPebbles() {
  pebbleData.forEach((p, n) => {
    dummy.position.set(p.x, beach.heightAt(p.x, p.z) + 0.02 * p.s, p.z);
    dummy.rotation.set(0, p.ry, 0); dummy.scale.set(p.s, p.s * 0.6, p.s);
    dummy.updateMatrix(); pebbles.setMatrixAt(n, dummy.matrix);
  });
  pebbles.instanceMatrix.needsUpdate = true;
}

// ---------- flags ----------
const FLAG_COLORS = ['#e8735a', '#f2b544', '#3aa6a0', '#9b7fd1', '#ef8fb0'];
const poleGeo = new THREE.CylinderGeometry(0.025, 0.025, 1.0, 6).translate(0, 0.5, 0);
const poleMat = new THREE.MeshStandardMaterial({ color: '#f7efe3', roughness: 0.6 });
const flags = [];
let flagsLost = 0;
function addFlag(x, z) {
  // snap to the highest spot nearby so flags end up on towers
  let bx = x, bz = z, bh = beach.heightAt(x, z);
  for (let a = 0; a < 12; a++) for (const r of [0.25, 0.5, 0.75]) {
    const px = x + Math.cos(a * 0.52) * r, pz = z + Math.sin(a * 0.52) * r, h = beach.heightAt(px, pz);
    if (h > bh + 0.05) { bh = h; bx = px; bz = pz; }
  }
  const g = new THREE.Group();
  const pole = new THREE.Mesh(poleGeo, poleMat); pole.castShadow = true; g.add(pole);
  const clothGeo = new THREE.PlaneGeometry(0.5, 0.3, 8, 2).translate(0.25, 0.83, 0);
  const cloth = new THREE.Mesh(clothGeo, new THREE.MeshStandardMaterial({ color: FLAG_COLORS[flags.length % FLAG_COLORS.length], side: THREE.DoubleSide, roughness: 0.7 }));
  cloth.castShadow = true; g.add(cloth);
  g.position.set(bx, bh, bz);
  g.scale.setScalar(0.01);
  scene.add(g);
  flags.push({ x: bx, z: bz, base: bh, g, cloth, base0: clothGeo.attributes.position.array.slice(), state: 'up', t: 0, phase: Math.random() * 6 });
}
function updateFlags(dt, time) {
  for (const f of flags) {
    f.t += dt;
    const h = beach.heightAt(f.x, f.z), hw = beach.heightAt(f.x, f.z, true);
    if (f.state === 'up') {
      f.g.scale.setScalar(Math.min(1, f.g.scale.x + dt * 5));
      f.g.position.y = Math.min(f.base, h);
      if (h < f.base - 0.3 || hw - h > 0.12) { f.state = 'fall'; f.t = 0; flagsLost++; }
      // flutter
      const arr = f.cloth.geometry.attributes.position.array;
      for (let v = 0; v < arr.length; v += 3) {
        const u = f.base0[v];
        arr[v + 2] = Math.sin(u * 9 - time * 7 + f.phase) * 0.06 * u * 2;
      }
      f.cloth.geometry.attributes.position.needsUpdate = true;
    } else if (f.state === 'fall') {
      f.g.rotation.z = Math.min(Math.PI / 2, f.t * f.t * 4) * 0.95;
      f.g.position.y = Math.max(h, beach.heightAt(f.x, f.z, true)) - Math.max(0, f.t - 1) * 0.3;
      if (f.t > 3.5) { f.state = 'gone'; scene.remove(f.g); }
    }
  }
  for (let n = flags.length - 1; n >= 0; n--) if (flags[n].state === 'gone') flags.splice(n, 1);
  $('flags').textContent = `🚩 ${flags.filter((f) => f.state === 'up').length}`;
}

// ---------- buried shells ----------
const shellGeo = new THREE.SphereGeometry(0.2, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.45, 1.15);
const shells = [];
let shellsFound = 0;
for (let n = 0; n < 8; n++) {
  const x = (Math.random() - 0.5) * (size - 7), z = -half + 4 + Math.random() * 10;
  shells.push({ x, z, depth: beach.heightAt(x, z) - 0.3 - Math.random() * 0.25, state: 'buried', t: 0, mesh: null });
}
function updateShells(dt) {
  for (const s of shells) {
    if (s.state === 'buried' && beach.heightAt(s.x, s.z) < s.depth + 0.06) {
      s.state = 'found'; s.t = 0; shellsFound++;
      s.mesh = new THREE.Mesh(shellGeo, new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(0.02 + Math.random() * 0.1, 0.6, 0.78), roughness: 0.4 }));
      s.mesh.castShadow = true;
      scene.add(s.mesh);
      toast(`🐚 Muschel gefunden!`, `${shellsFound} von ${shells.length}`);
    }
    if (s.state === 'found') {
      s.t += dt;
      const h = beach.heightAt(s.x, s.z);
      const pop = Math.sin(Math.min(1, s.t * 1.6) * Math.PI);
      s.mesh.position.set(s.x, h + 0.05 + pop * 0.9, s.z);
      s.mesh.rotation.y += dt * 4;
      s.mesh.scale.setScalar(Math.min(1, s.t * 4) * (s.t > 1.6 ? Math.max(0, 1 - (s.t - 1.6) * 3) : 1));
      if (s.t > 2) { scene.remove(s.mesh); s.state = 'done'; }
    }
  }
  $('shells').textContent = `🐚 ${shellsFound} / ${shells.length}`;
}

// ---------- UI ----------
const $ = (id) => document.getElementById(id);
let tool = 'tower';
document.querySelectorAll('#tools button').forEach((b) => {
  b.onclick = () => {
    tool = b.dataset.tool;
    document.querySelectorAll('#tools button').forEach((x) => x.classList.toggle('on', x === b));
    cursorMat.color.set(TOOL_COLORS[tool]);
  };
});
let toastTimer;
function toast(text, sub = '') {
  const el = $('toast');
  el.innerHTML = text + (sub ? `<small>${sub}</small>` : '');
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

// flood event: tide rises, bigger waves, then recedes
let flood = null;
$('flood').onclick = () => {
  if (flood) return;
  flood = { t: 0, flagsAtStart: flags.filter((f) => f.state === 'up').length, lostAtStart: flagsLost };
  $('flood').disabled = true;
  toast('🌊 Die Flut kommt!', 'Halte deine Fahnen trocken');
};
const RISE = 14, HOLD = 14, FALL = 12;
function updateFlood(dt) {
  if (!flood) { beach.tide += (0 - beach.tide) * dt * 0.5; beach.waveAmp = 0.32; return; }
  flood.t += dt;
  const t = flood.t;
  const k = t < RISE ? t / RISE : t < RISE + HOLD ? 1 : Math.max(0, 1 - (t - RISE - HOLD) / FALL);
  const e = k * k * (3 - 2 * k);
  beach.tide = 0.85 * e;
  beach.waveAmp = 0.32 + 0.28 * e;
  const left = Math.ceil(RISE + HOLD + FALL - t);
  $('flood').textContent = t < RISE ? `🌊 Flut steigt… ${left}s` : t < RISE + HOLD ? `🌊 Hochwasser! ${left}s` : `🌊 Ebbe… ${left}s`;
  if (t > RISE + HOLD + FALL) {
    const lost = flagsLost - flood.lostAtStart;
    const survived = Math.max(0, flood.flagsAtStart - lost);
    if (flood.flagsAtStart > 0) toast(survived === flood.flagsAtStart ? '🏆 Die Burg hat gehalten!' : `${survived} von ${flood.flagsAtStart} Fahnen haben überlebt`, 'Bau weiter und versuch es nochmal');
    else toast('Die Flut ist vorbei', 'Setz Fahnen auf deine Türme, um sie zu testen');
    flood = null;
    $('flood').disabled = false;
    $('flood').textContent = '🌊 Flut kommen lassen';
  }
}

// ---------- pointer / tools ----------
const TOOL_COLORS = { tower: '#e8735a', wall: '#e8735a', dig: '#6b4a32', raise: '#f2b544', smooth: '#ffffff', pour: '#3aa6a0', flag: '#9b7fd1' };
const TOOL_R = { tower: 0.85, wall: 0.34, dig: 0.7, raise: 0.7, smooth: 0.9, pour: 0.5, flag: 0.3 };
const cursorMat = new THREE.MeshBasicMaterial({ color: TOOL_COLORS.tower, transparent: true, opacity: 0.85, depthTest: false });
const cursor = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 40).rotateX(-Math.PI / 2), cursorMat);
cursor.renderOrder = 10; cursor.visible = false;
scene.add(cursor);

const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function pick(e) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const o = ray.ray.origin, d = ray.ray.direction;
  let prev = null;
  for (let t = 0; t < 120; t += 0.08) {
    const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
    if (Math.abs(x) > half || Math.abs(z) > half) { if (prev) break; continue; }
    if (y <= beach.heightAt(x, z)) return { x, z };
    prev = true;
  }
  return null;
}

const pointers = new Map();
let painting = null, pendingTimer = null;
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  pointers.set(e.pointerId, e);
  if (pointers.size > 1) { cancelPaint(); return; }
  if (e.button !== 0) return;
  const start = () => {
    const p = pick(e);
    if (!p) return;
    painting = { id: e.pointerId, p, last: p, along: 0 };
    $('hint').style.opacity = 0;
    if (tool === 'tower') { beach.tower(p.x, p.z); painting.once = true; }
    else if (tool === 'flag') { addFlag(p.x, p.z); painting.once = true; }
    else if (tool === 'wall') { beach.beginStroke(); beach.wall(p.x, p.z, 0); }
  };
  if (e.pointerType === 'touch') pendingTimer = setTimeout(start, 70); else start();
});
function cancelPaint() { clearTimeout(pendingTimer); painting = null; }
canvas.addEventListener('pointermove', (e) => {
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, e);
  const p = pick(e);
  hover = p;
  if (!painting || painting.id !== e.pointerId || !p) return;
  if (tool === 'wall') {
    const dxs = p.x - painting.last.x, dzs = p.z - painting.last.z, d = Math.hypot(dxs, dzs);
    const steps = Math.floor(d / 0.1);
    for (let s = 1; s <= steps; s++) {
      const x = painting.last.x + (dxs / d) * 0.1 * s, z = painting.last.z + (dzs / d) * 0.1 * s;
      painting.along += 0.1;
      beach.wall(x, z, painting.along);
    }
    if (steps > 0) painting.last = { x: painting.last.x + (dxs / d) * 0.1 * steps, z: painting.last.z + (dzs / d) * 0.1 * steps };
  }
  painting.p = p;
});
const endPointer = (e) => { pointers.delete(e.pointerId); if (painting && painting.id === e.pointerId) painting = null; clearTimeout(pendingTimer); };
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('pointerleave', () => { hover = null; });
let hover = null;

function applyTool(dt) {
  if (!painting || painting.once) return;
  const { x, z } = painting.p;
  if (tool === 'dig') beach.dig(x, z, dt);
  else if (tool === 'raise') beach.raise(x, z, dt);
  else if (tool === 'smooth') beach.smoothAt(x, z, dt);
  else if (tool === 'pour') beach.pour(x, z, dt);
}

// ---------- loop ----------
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w < h ? 52 : 38;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

const SIM_DT = 1 / 120;
let acc = 0, last = performance.now(), time = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now; time += dt; acc += dt;
  updateFlood(dt);
  let n = 0;
  while (acc >= SIM_DT && n < 3) { applyTool(SIM_DT); beach.step(SIM_DT); acc -= SIM_DT; n++; }
  if (n === 3) acc = 0;
  syncMeshes();
  if (frameNo++ % 6 === 0) syncPebbles();
  updateFlags(dt, time);
  updateShells(dt);

  const target = painting ? painting.p : hover;
  cursor.visible = !!target && !('ontouchstart' in window && !painting);
  if (target) {
    cursor.position.set(target.x, beach.heightAt(target.x, target.z, true) + 0.06, target.z);
    cursor.scale.setScalar(TOOL_R[tool]);
  }
  waterUniforms.uTime.value = time;
  waterUniforms.uLevel.value = beach.sea + beach.tide;
  waterUniforms.uWaveAmp.value = beach.waveAmp;
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

// a little starter castle so the beach is not empty
beach.tower(-2.2, -2.6); beach.tower(1.8, -3.0);
beach.beginStroke(); for (let s = 0; s < 3.8; s += 0.1) beach.wall(-1.6 + s, -2.7 - s * 0.1, s);
addFlag(-2.2, -2.6); addFlag(1.8, -3.0);
syncPebbles();
requestAnimationFrame(frame);

window.__beach = { beach, flags, shells, camera, controls, setTool: (t) => document.querySelector(`[data-tool="${t}"]`).click(),
  flood: () => $('flood').click(), toScreen: (x, z) => { const v = new THREE.Vector3(x, beach.heightAt(x, z), z).project(camera); const r = canvas.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; } };
