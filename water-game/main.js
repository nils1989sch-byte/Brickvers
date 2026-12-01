import * as THREE from 'three';
import { Fluid } from './fluid.js';
import { LEVELS } from './levels.js';

THREE.ColorManagement.enabled = false;

// ---------- setup ----------
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.autoClear = true;

const cam = new THREE.OrthographicCamera(0, 16, 10, 0, 0.1, 100);
cam.position.z = 10;
const world = new THREE.Scene();
const fluidScene = new THREE.Scene();
const compScene = new THREE.Scene();
const compCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

const rtOpts = { depthBuffer: false };
const sceneRT = new THREE.WebGLRenderTarget(4, 4, rtOpts);
const fluidRT = new THREE.WebGLRenderTarget(4, 4, { ...rtOpts, type: THREE.HalfFloatType });

const fluid = new Fluid(1600);
const WALL_R = 0.13;
const STROKE_R = 0.11;

// ---------- shared geometry / materials ----------
const PLANE = new THREE.PlaneGeometry(1, 1);
const CIRCLE = new THREE.CircleGeometry(1, 28);
const mat = (c, o = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, depthTest: false });
const M = {
  wall: mat(0xe9c27f), wallEdge: mat(0x3a2a1a),
  stroke: mat(0xf4eedd), strokeEdge: mat(0x1d2433),
  glass: mat(0xdff6ff, 0.7), glassEdge: mat(0x0b1424, 0.5),
  brass: mat(0xd9a54a), brassEdge: mat(0x3b2a10),
  paddle: mat(0xff8f6b), paddleEdge: mat(0x3a1a12), hub: mat(0xffe0a8),
};

function capsule(group, ax, ay, bx, by, r, fill, edge, z = 0) {
  const len = Math.hypot(bx - ax, by - ay), ang = Math.atan2(by - ay, bx - ax);
  const add = (rr, m, zz) => {
    const p = new THREE.Mesh(PLANE, m);
    p.scale.set(Math.max(len, 1e-4), rr * 2, 1);
    p.position.set((ax + bx) / 2, (ay + by) / 2, zz);
    p.rotation.z = ang;
    p.renderOrder = zz * 100;
    group.add(p);
    for (const [x, y] of [[ax, ay], [bx, by]]) {
      const c = new THREE.Mesh(CIRCLE, m);
      c.scale.set(rr, rr, 1); c.position.set(x, y, zz);
      c.renderOrder = zz * 100;
      group.add(c);
    }
  };
  if (edge) add(r + 0.05, edge, z - 0.01);
  add(r, fill, z);
}

// ---------- background (tiles show off the refraction) ----------
const bgMat = new THREE.ShaderMaterial({
  vertexShader: `varying vec2 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.); vW=w.xy; gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `varying vec2 vW;
    float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    void main(){
      vec2 g = fract(vW); vec2 id = floor(vW);
      float e = min(min(g.x,1.-g.x),min(g.y,1.-g.y));
      float grout = smoothstep(0.015,0.045,e);
      vec3 top = vec3(0.13,0.20,0.34), bot = vec3(0.06,0.10,0.19);
      vec3 c = mix(bot, top, clamp(vW.y/10.,0.,1.));
      c *= 0.9 + 0.14*h(id);
      c += 0.035*smoothstep(0.5,0.0,length(g-vec2(0.3,0.7)));
      c = mix(c*0.62, c, grout);
      float v = length((vW-vec2(8.,5.))/vec2(11.,8.));
      c *= 1.0 - 0.35*smoothstep(0.5,1.2,v);
      gl_FragColor = vec4(c,1.);
    }`,
  depthWrite: false,
});
const bg = new THREE.Mesh(PLANE, bgMat);
bg.scale.set(60, 40, 1); bg.position.set(8, 5, -5);
bg.renderOrder = -1000;
world.add(bg);

const drainMat = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 } },
  vertexShader: `varying vec2 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.); vW=w.xy; gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `varying vec2 vW; uniform float uTime;
    void main(){
      float s = step(0.5, fract((vW.x + vW.y)*2.2 - uTime*0.6));
      vec3 c = mix(vec3(0.32,0.07,0.10), vec3(0.62,0.16,0.16), s);
      gl_FragColor = vec4(c,1.);
    }`,
  depthWrite: false,
});

// ---------- fluid splat pass ----------
const splatGeo = new THREE.InstancedBufferGeometry();
splatGeo.index = PLANE.index;
splatGeo.setAttribute('position', PLANE.getAttribute('position'));
const splatData = new Float32Array(fluid.max * 3);
const splatAttr = new THREE.InstancedBufferAttribute(splatData, 3);
splatAttr.setUsage(THREE.DynamicDrawUsage);
splatGeo.setAttribute('iData', splatAttr);
splatGeo.instanceCount = 0;
const splatMat = new THREE.ShaderMaterial({
  uniforms: { uSize: { value: 0.72 } },
  vertexShader: `attribute vec3 iData; uniform float uSize; varying vec2 vP; varying float vS;
    void main(){ vP = position.xy*2.; vS = iData.z;
      gl_Position = projectionMatrix*viewMatrix*vec4(iData.xy + position.xy*uSize, 0., 1.); }`,
  fragmentShader: `varying vec2 vP; varying float vS;
    void main(){ float d = dot(vP,vP); if(d>1.) discard;
      float w = exp(-4.*d) - 0.0183; gl_FragColor = vec4(w, w*vS, 0., 1.); }`,
  blending: THREE.AdditiveBlending, transparent: true, depthTest: false, depthWrite: false,
});
const splats = new THREE.Mesh(splatGeo, splatMat);
splats.frustumCulled = false;
fluidScene.add(splats);

// ---------- composite (water surface shading + refraction) ----------
const compMat = new THREE.ShaderMaterial({
  uniforms: { tScene: { value: sceneRT.texture }, tFluid: { value: fluidRT.texture }, uTexel: { value: new THREE.Vector2() } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy*2.,0.,1.); }`,
  fragmentShader: `varying vec2 vUv; uniform sampler2D tScene, tFluid; uniform vec2 uTexel;
    void main(){
      vec3 scene = texture2D(tScene, vUv).rgb;
      vec2 fs = texture2D(tFluid, vUv).rg;
      float f = fs.r, thr = 0.55;
      float a = smoothstep(thr-0.10, thr+0.05, f);
      if (a <= 0.001) { gl_FragColor = vec4(scene,1.); return; }
      float fx = texture2D(tFluid, vUv+vec2(uTexel.x,0.)).r - texture2D(tFluid, vUv-vec2(uTexel.x,0.)).r;
      float fy = texture2D(tFluid, vUv+vec2(0.,uTexel.y)).r - texture2D(tFluid, vUv-vec2(0.,uTexel.y)).r;
      vec3 n = normalize(vec3(-fx, -fy, 0.45));
      vec3 bgc = texture2D(tScene, vUv + n.xy*0.018).rgb;
      float depth = clamp((f-thr)/2.4, 0., 1.);
      vec3 water = mix(vec3(0.38,0.88,1.0), vec3(0.04,0.33,0.80), depth);
      vec3 col = mix(bgc*vec3(0.8,1.0,1.1), water, 0.32 + 0.48*depth);
      vec3 H = normalize(normalize(vec3(-0.5,0.7,0.6)) + vec3(0.,0.,1.));
      col += pow(max(dot(n,H),0.), 50.)*0.85;
      col += (1.-smoothstep(thr, thr+0.5, f))*vec3(0.5,0.9,1.0)*0.5;
      float foam = clamp(fs.g/max(f,1e-3)*1.3 - 0.45, 0., 1.);
      col = mix(col, vec3(0.93,0.98,1.0), foam*0.65);
      gl_FragColor = vec4(mix(scene, col, a), 1.);
    }`,
  depthTest: false, depthWrite: false,
});
compScene.add(new THREE.Mesh(PLANE, compMat));

// ---------- view fitting ----------
const VIEW = { x0: -0.3, x1: 16.3, y0: -0.5, y1: 10.9 };
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  const vw = VIEW.x1 - VIEW.x0, vh = VIEW.y1 - VIEW.y0;
  const a = w / h;
  let cx = (VIEW.x0 + VIEW.x1) / 2, cy = (VIEW.y0 + VIEW.y1) / 2, hw, hh;
  if (a > vw / vh) { hh = vh / 2; hw = hh * a; } else { hw = vw / 2; hh = hw / a; cy += hh - vh / 2 - 0.6 * (hh - vh / 2); }
  cam.left = cx - hw; cam.right = cx + hw; cam.bottom = cy - hh; cam.top = cy + hh;
  cam.updateProjectionMatrix();
  const pw = renderer.domElement.width, ph = renderer.domElement.height;
  sceneRT.setSize(pw, ph);
  const fw = Math.max(1, pw >> 1), fh = Math.max(1, ph >> 1);
  fluidRT.setSize(fw, fh);
  compMat.uniforms.uTexel.value.set(1.5 / fw, 1.5 / fh);
  // keep splat size readable in pixels on tiny screens
  splatMat.uniforms.uSize.value = 0.72;
}
addEventListener('resize', resize);

function toWorld(e) {
  const r = canvas.getBoundingClientRect();
  return {
    x: cam.left + ((e.clientX - r.left) / r.width) * (cam.right - cam.left),
    y: cam.top - ((e.clientY - r.top) / r.height) * (cam.top - cam.bottom),
  };
}

// ---------- level state ----------
const $ = (id) => document.getElementById(id);
let levelIndex = 0;
try { levelIndex = Math.min(+localStorage.getItem('tropfenweg-level') || 0, LEVELS.length - 1); } catch {}

let L, levelGroup, staticSegs, cupState, paddles, strokes, inkLeft, state, emitted, emitAcc, winHold, settle, time = 0;

function loadLevel(i) {
  levelIndex = i;
  L = LEVELS[i];
  if (levelGroup) world.remove(levelGroup);
  levelGroup = new THREE.Group();
  world.add(levelGroup);
  staticSegs = [];
  for (const [ax, ay, bx, by] of L.walls) {
    staticSegs.push({ ax, ay, bx, by, r: WALL_R });
    capsule(levelGroup, ax, ay, bx, by, WALL_R, M.wall, M.wallEdge, 0);
  }
  for (const [x, y, w, h] of L.drains) {
    const m = new THREE.Mesh(PLANE, drainMat);
    m.scale.set(w, h, 1); m.position.set(x + w / 2, y + h / 2, -1);
    m.renderOrder = -100;
    levelGroup.add(m);
  }
  cupState = L.cups.map((c) => {
    const back = new THREE.Mesh(PLANE, mat(0x5fd3ff, 0.06));
    back.scale.set(c.w, c.h, 1); back.position.set(c.x + c.w / 2, c.y + c.h / 2, -0.5);
    back.renderOrder = -50;
    levelGroup.add(back);
    const segs = [
      [c.x, c.y + c.h, c.x, c.y], [c.x, c.y, c.x + c.w, c.y], [c.x + c.w, c.y, c.x + c.w, c.y + c.h],
    ];
    for (const [ax, ay, bx, by] of segs) {
      staticSegs.push({ ax, ay, bx, by, r: 0.1 });
      capsule(levelGroup, ax, ay, bx, by, 0.1, M.glass, M.glassEdge, 0.2);
    }
    return { ...c, count: 0, back };
  });
  // tap
  const t = L.tap;
  capsule(levelGroup, t.x, 12, t.x, t.y + 0.35, 0.22, M.brass, M.brassEdge, 0.5);
  capsule(levelGroup, t.x - 0.32, t.y + 0.3, t.x + 0.32, t.y + 0.3, 0.14, M.brass, M.brassEdge, 0.55);
  // paddles
  paddles = L.paddles.map((p) => {
    const g = new THREE.Group();
    g.position.set(p.x, p.y, 0.3);
    capsule(g, -p.len, 0, p.len, 0, 0.12, M.paddle, M.paddleEdge, 0);
    capsule(g, 0, -p.len, 0, p.len, 0.12, M.paddle, M.paddleEdge, 0);
    const hub = new THREE.Mesh(CIRCLE, M.hub); hub.scale.setScalar(0.2); hub.position.z = 0.05; hub.renderOrder = 100; g.add(hub);
    levelGroup.add(g);
    return { ...p, angle: 0, g, segs: [{ r: 0.12 }, { r: 0.12 }] };
  });
  strokes = [];
  inkLeft = L.ink;
  $('lvlName').textContent = L.name;
  $('lvlNum').textContent = `Level ${i + 1} / ${LEVELS.length}`;
  $('hint').textContent = L.hint;
  $('hint').style.opacity = 1;
  try { localStorage.setItem('tropfenweg-level', String(i)); } catch {}
  resetWater();
}

function rebuildSegments() {
  fluid.segments = [...staticSegs, ...strokes.flatMap((s) => s.segs), ...paddles.flatMap((p) => p.segs)];
}

function resetWater() {
  fluid.clear();
  state = 'build';
  emitted = 0; emitAcc = 0; winHold = 0; settle = 0;
  for (const c of cupState) c.count = 0;
  $('modal').classList.remove('show');
  $('go').disabled = false;
  rebuildSegments();
  updateHud();
}

function updateHud() {
  $('inkBar').style.width = `${(inkLeft / L.ink) * 100}%`;
  const p = Math.min(...cupState.map((c) => c.count / c.need));
  $('fillBar').style.width = `${Math.min(1, p) * 100}%`;
  $('undo').disabled = strokes.length === 0;
  $('clear').disabled = strokes.length === 0;
}

// ---------- drawing ----------
let drawing = null;
canvas.addEventListener('pointerdown', (e) => {
  if (state === 'won') return;
  canvas.setPointerCapture(e.pointerId);
  const p = toWorld(e);
  const group = new THREE.Group();
  world.add(group);
  drawing = { last: p, stroke: { segs: [], group, len: 0 } };
  strokes.push(drawing.stroke);
  $('hint').style.opacity = 0;
});
canvas.addEventListener('pointermove', (e) => {
  if (!drawing) return;
  const p = toWorld(e);
  const { last, stroke } = drawing;
  let dx = p.x - last.x, dy = p.y - last.y, d = Math.hypot(dx, dy);
  if (d < 0.2 || inkLeft <= 0.02) return;
  const use = Math.min(d, inkLeft);
  const bx = last.x + (dx / d) * use, by = last.y + (dy / d) * use;
  const seg = { ax: last.x, ay: last.y, bx, by, r: STROKE_R };
  stroke.segs.push(seg);
  stroke.len += use;
  capsule(stroke.group, seg.ax, seg.ay, bx, by, STROKE_R, M.stroke, M.strokeEdge, 0.1);
  inkLeft -= use;
  drawing.last = { x: bx, y: by };
  rebuildSegments();
  updateHud();
});
const endDraw = () => {
  if (!drawing) return;
  if (drawing.stroke.segs.length === 0) { world.remove(drawing.stroke.group); strokes.pop(); }
  drawing = null;
  updateHud();
};
canvas.addEventListener('pointerup', endDraw);
canvas.addEventListener('pointercancel', endDraw);

function removeStroke(s) {
  world.remove(s.group);
  inkLeft = Math.min(L.ink, inkLeft + s.len);
}
$('undo').onclick = () => { const s = strokes.pop(); if (s) removeStroke(s); rebuildSegments(); updateHud(); };
$('clear').onclick = () => { strokes.forEach(removeStroke); strokes = []; rebuildSegments(); updateHud(); };
$('reset').onclick = () => resetWater();
$('go').onclick = () => { if (state === 'build') { state = 'run'; $('go').disabled = true; $('hint').style.opacity = 0; } };
$('mRetry').onclick = () => resetWater();
$('mNext').onclick = () => {
  if (state === 'won') {
    strokes.forEach((s) => world.remove(s.group));
    loadLevel((levelIndex + 1) % LEVELS.length);
  } else resetWater();
};

function showModal(won) {
  const used = 1 - inkLeft / L.ink;
  const stars = won ? (used <= 0.5 ? 3 : used <= 0.8 ? 2 : 1) : 0;
  $('stars').innerHTML = [0, 1, 2].map((k) => `<span class="${k < stars ? '' : 'off'}">★</span>`).join('');
  $('mTitle').textContent = won ? 'Geschafft!' : 'Zu wenig Wasser';
  $('mText').textContent = won
    ? `${Math.round(used * 100)} % der Linie verbraucht. Weniger Linie gibt mehr Sterne.`
    : 'Passe deine Linien an und versuch es nochmal.';
  $('mNext').textContent = won ? (levelIndex + 1 < LEVELS.length ? 'Weiter →' : 'Von vorn →') : '⟲ Nochmal';
  $('mRetry').style.display = won ? '' : 'none';
  $('modal').classList.add('show');
}

// ---------- simulation tick ----------
const DT = 1 / 120;
function tick(dt) {
  time += dt;
  for (const p of paddles) {
    p.angle += p.speed * dt;
    p.g.rotation.z = p.angle;
    for (let k = 0; k < 2; k++) {
      const a = p.angle + k * Math.PI / 2, c = Math.cos(a) * p.len, s = Math.sin(a) * p.len;
      Object.assign(p.segs[k], { ax: p.x - c, ay: p.y - s, bx: p.x + c, by: p.y + s });
    }
  }
  if (state === 'run' && emitted < L.tap.amount) {
    emitAcc += dt * 38;
    while (emitAcc >= 1 && emitted < L.tap.amount) {
      emitAcc -= 1;
      for (let k = -1; k <= 1 && emitted < L.tap.amount; k++) {
        fluid.add(L.tap.x + k * 0.17 + (Math.random() - 0.5) * 0.02, L.tap.y - 0.05, 0, -5);
        emitted++;
      }
    }
  }
  fluid.step(dt);

  // drains & out of bounds
  const { x, y } = fluid;
  for (let i = fluid.n - 1; i >= 0; i--) {
    let kill = y[i] < -3 || x[i] < -3 || x[i] > 19;
    if (!kill) for (const [dx, dy, dw, dh] of L.drains) {
      if (x[i] > dx && x[i] < dx + dw && y[i] > dy && y[i] < dy + dh + 0.08) { kill = true; break; }
    }
    if (kill) fluid.remove(i);
  }
}

function evaluate(dt) {
  const { x, y, vx, vy, n } = fluid;
  let sumNeed = 0, done = true, ke = 0;
  for (const c of cupState) {
    let cnt = 0;
    const x0 = c.x + 0.05, x1 = c.x + c.w - 0.05, y0 = c.y, y1 = c.y + c.h + 0.2;
    for (let i = 0; i < n; i++) if (x[i] > x0 && x[i] < x1 && y[i] > y0 && y[i] < y1) cnt++;
    c.count = cnt;
    sumNeed += c.need;
    if (cnt < c.need) done = false;
    c.back.material.opacity = 0.06 + 0.22 * Math.min(1, cnt / c.need);
  }
  for (let i = 0; i < n; i++) ke += vx[i] * vx[i] + vy[i] * vy[i];
  ke /= Math.max(1, n);
  if (state !== 'run') return;
  if (done) { winHold += dt; if (winHold > 0.7) { state = 'won'; try { localStorage.setItem('tropfenweg-level', String((levelIndex + 1) % LEVELS.length)); } catch {} showModal(true); } }
  else winHold = 0;
  if (emitted >= L.tap.amount && !done) {
    settle = ke < 0.5 ? settle + dt : 0;
    if (n < sumNeed || settle > 1.5) { state = 'lost'; showModal(false); }
  }
}

// ---------- render loop ----------
let acc = 0, lastT = performance.now();
function frame(now) {
  const elapsed = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  acc += elapsed;
  let steps = 0;
  while (acc >= DT && steps < 5) { tick(DT); acc -= DT; steps++; }
  if (steps === 5) acc = 0;
  evaluate(elapsed);
  updateHud();
  drainMat.uniforms.uTime.value = time;

  const n = fluid.n;
  for (let i = 0; i < n; i++) {
    splatData[i * 3] = fluid.x[i];
    splatData[i * 3 + 1] = fluid.y[i];
    splatData[i * 3 + 2] = Math.min(1, Math.hypot(fluid.vx[i], fluid.vy[i]) / 9);
  }
  splatAttr.needsUpdate = true;
  splatAttr.clearUpdateRanges?.();
  splatAttr.addUpdateRange?.(0, n * 3);
  splatGeo.instanceCount = n;

  renderer.setRenderTarget(sceneRT);
  renderer.setClearColor(0x0d1626, 1);
  renderer.render(world, cam);
  renderer.setRenderTarget(fluidRT);
  renderer.setClearColor(0x000000, 0);
  renderer.render(fluidScene, cam);
  renderer.setRenderTarget(null);
  renderer.render(compScene, compCam);
  requestAnimationFrame(frame);
}

resize();
loadLevel(levelIndex);
requestAnimationFrame(frame);

// small debug hook for automated checks
window.__game = {
  fluid, load: (i) => { strokes.forEach((s) => world.remove(s.group)); loadLevel(i); },
  toScreen: (x, y) => { const r = canvas.getBoundingClientRect(); return [r.left + (x - cam.left) / (cam.right - cam.left) * r.width, r.top + (cam.top - y) / (cam.top - cam.bottom) * r.height]; }, get state() { return state; }, get cups() { return cupState; }, start: () => $('go').click() };
