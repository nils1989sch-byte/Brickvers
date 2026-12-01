import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Beach } from './sim.js';
import { SHAPES } from './pieces.js';

const beach = new Beach(160, 28);
const { N, size, dx } = beach;
const half = size / 2;

// ---------- renderer / scene ----------
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
{
  const c = document.createElement('canvas'); c.width = 4; c.height = 512;
  const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 512);
  gr.addColorStop(0, '#f6eadb'); gr.addColorStop(0.55, '#efdcc4'); gr.addColorStop(1, '#e2c6a6');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 512);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  scene.background = tex;
}

const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 300);
camera.position.set(-23, 24, 29);
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, -0.8, 0.5);
controls.enablePan = false;
controls.enableDamping = true;
controls.minDistance = 12; controls.maxDistance = 60;
controls.maxPolarAngle = 1.38; controls.minPolarAngle = 0.15;
controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
controls.touches = { ONE: null, TWO: THREE.TOUCH.DOLLY_ROTATE };
controls.update();

scene.add(new THREE.HemisphereLight('#fff1e0', '#c79a74', 1.1));
const sun = new THREE.DirectionalLight('#fff0d8', 2.6);
sun.position.set(-11, 15, -9);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 90 });
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.03;
scene.add(sun);

// ---------- shared GLSL helpers ----------
const GLSL_NOISE = /* glsl */`
  float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  vec2 h22(vec2 p) { float n = h21(p); return vec2(n, h21(p + n)); }
  float h31(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
  float vnoise3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float fbm(vec2 p) { float s = 0., a = 0.5; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
  // tileable caustic pattern (iterative distortion)
  float caustic(vec2 uv, float t) {
    vec2 p = mod(uv * 6.2831, 6.2831) - 250.;
    vec2 i = p; float c = 1.; const float inten = .005;
    for (int n = 0; n < 4; n++) {
      float tt = t * (1. - (3.5 / float(n + 1)));
      i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
      c += 1. / length(vec2(p.x / (sin(i.x + tt) / inten), p.y / (cos(i.y + tt) / inten)));
    }
    c /= 4.; c = 1.17 - pow(c, 1.4);
    return clamp(pow(abs(c), 8.), 0., 2.);
  }
  // voronoi: returns F1, F2 distances (animated cells)
  vec2 voro(vec2 x, float t) {
    vec2 n = floor(x), f = fract(x); float F1 = 8., F2 = 8.;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j)), o = h22(n + g);
      o = 0.5 + 0.45 * sin(t + 6.2831 * o);
      vec2 r = g + o - f; float d = dot(r, r);
      if (d < F1) { F2 = F1; F1 = d; } else if (d < F2) F2 = d;
    }
    return vec2(sqrt(F1), sqrt(F2));
  }
`;
const shared = { uTime: { value: 0 }, uLevel: { value: 0 } };

// ---------- realistic sand material (procedural grains, ripples, wetness, caustics) ----------
function makeSandMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = shared.uTime;
    sh.uniforms.uLevel = shared.uLevel;
    sh.uniforms.uSunDir = { value: sun.position.clone().normalize() };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float aMoist; attribute float aWater;
        varying float vMoist; varying float vWater; varying vec3 vWPos; varying vec3 vWNormal;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vMoist = aMoist; vWater = aWater;
        vWPos = (modelMatrix * vec4(position, 1.)).xyz;
        vWNormal = normalize(mat3(modelMatrix) * normal);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uTime, uLevel; uniform vec3 uSunDir;
        varying float vMoist; varying float vWater; varying vec3 vWPos; varying vec3 vWNormal;
        ${GLSL_NOISE}
        vec3 toLin(vec3 c) { return pow(c, vec3(2.2)); }
        float rippleMask() { return clamp(smoothstep(0.02, 0.2, vWater) + smoothstep(0.55, 0.95, vMoist) * 0.7, 0., 1.); }
        float sandHeight(vec3 P) {
          float g = vnoise(P.xz * 70.) * 0.0022 + vnoise(P.xz * 23.) * 0.002;
          // ripples: wavy lines perpendicular to the shore, broken up by noise
          float warp = fbm(P.xz * 0.6) * 4.;
          float rip = sin(P.z * 9. + P.x * 1.3 + warp) * 0.5 + 0.5;
          rip = pow(rip, 1.6) * 0.014 * rippleMask();
          // gentle wind ripples on the dry sand
          float wind = (sin(P.x * 3.1 + P.z * 1.7 + fbm(P.xz * 0.4) * 6.) * 0.5 + 0.5) * 0.006 * (1. - vMoist);
          return g + rip + wind;
        }`)
      .replace('#include <color_fragment>', `
        vec3 P = vWPos;
        float macro = fbm(P.xz * 0.22);
        float fine = vnoise(P.xz * 9.);
        vec3 dry = mix(vec3(0.90, 0.76, 0.56), vec3(0.98, 0.88, 0.70), macro);
        dry *= 0.95 + 0.08 * fine;
        vec3 wet = mix(vec3(0.68, 0.55, 0.40), vec3(0.75, 0.62, 0.46), macro);
        float m = smoothstep(0., 1., vMoist) * 0.9;
        vec3 col = mix(dry, wet, m);
        // under water: sand looks cleaner and a bit lighter (the water shader adds the tint)
        col = mix(col, vec3(0.80, 0.70, 0.52), smoothstep(0.03, 0.6, vWater) * 0.45);
        // grain specks: dark minerals, white shell bits
        float dist = length(cameraPosition - P);
        float speckFade = 1. - smoothstep(6., 16., dist);
        float r = h31(floor(P * 75.));
        col = mix(col, vec3(0.36, 0.29, 0.24), step(0.975, r) * 0.45 * speckFade);
        col = mix(col, vec3(1.0, 0.97, 0.92), step(0.955, r) * step(r, 0.975) * 0.22 * speckFade);
        col *= 0.97 + 0.06 * vnoise3(P * 40.);
        // steep walls show compacted layers
        float steep = 1. - smoothstep(0.55, 0.85, vWNormal.y);
        col *= 1. - steep * (0.10 + 0.05 * sin(P.y * 22. + vnoise(P.xz * 3.) * 3.));
        diffuseColor.rgb = toLin(col);`)
      .replace('#include <roughnessmap_fragment>', `
        float glossy = smoothstep(0.6, 1.0, vMoist) * (1. - smoothstep(0.0, 0.04, vWater));
        float roughnessFactor = mix(0.96, 0.32, glossy);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          const float e = 0.015;
          float h0 = sandHeight(P), hx = sandHeight(P + vec3(e, 0, 0)), hz = sandHeight(P + vec3(0, 0, e));
          vec3 dW = vec3(-(hx - h0) / e, 0., -(hz - h0) / e);
          normal = normalize(normal + (viewMatrix * vec4(dW, 0.)).xyz);
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          // caustics on the sea floor
          float under = smoothstep(0.015, 0.2, vWater) * exp(-vWater * 0.9);
          if (under > 0.001) {
            vec2 cuv = P.xz * 0.55;
            float c = caustic(cuv, uTime * 0.5) * 0.65 + caustic(cuv * 1.6 + 3.1, uTime * 0.4) * 0.45;
            totalEmissiveRadiance += vec3(1.0, 0.98, 0.88) * c * under * 1.1;
          }
          // tiny sun glints on dry grains
          float gl = step(0.988, h31(floor(P * 110.) + 7.)) * (1. - smoothstep(5., 14., length(cameraPosition - P)));
          vec3 V = normalize(cameraPosition - P);
          float sp = pow(max(dot(reflect(-uSunDir, vWNormal), V), 0.), 6.);
          totalEmissiveRadiance += vec3(1., 0.95, 0.85) * gl * sp * (1. - vMoist) * 1.4;
        }`);
  };
  return m;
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
const dyn1 = () => new THREE.BufferAttribute(new Float32Array(N * N), 1).setUsage(THREE.DynamicDrawUsage);
const terrainGeo = gridGeometry();
terrainGeo.setAttribute('aMoist', dyn1());
terrainGeo.setAttribute('aWater', dyn1());
const sandMat = makeSandMaterial();
const terrain = new THREE.Mesh(terrainGeo, sandMat);
terrain.castShadow = true; terrain.receiveShadow = true;
scene.add(terrain);

// ---------- diorama block: sand strata sides, water cross-section, plinth ----------
const BOTTOM = -3.4;
const EDGE = half - dx / 2;
const EDGES = [
  { cell: (n) => n, nx: 0, nz: -1 },                       // back  (j = 0)
  { cell: (n) => (N - 1) * N + (N - 1 - n), nx: 0, nz: 1 }, // front (j = N-1)
  { cell: (n) => (N - 1 - n) * N, nx: -1, nz: 0 },           // left  (i = 0)
  { cell: (n) => n * N + (N - 1), nx: 1, nz: 0 },            // right (i = N-1)
];
function stripGeometry(edge, withSurf) {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(N * 2 * 3), nor = new Float32Array(N * 2 * 3);
  for (let n = 0; n < N; n++) {
    const k = edge.cell(n), i = k % N, j = (k / N) | 0;
    const x = -half + (i + 0.5) * dx, z = -half + (j + 0.5) * dx;
    pos.set([x, 0, z, x, BOTTOM, z], n * 6);
    nor.set([edge.nx, 0, edge.nz, edge.nx, 0, edge.nz], n * 6);
  }
  const idx = [];
  for (let n = 0; n < N - 1; n++) { const a = n * 2, b = a + 1, c = a + 2, d = a + 3; idx.push(a, b, c, c, b, d); }
  g.setIndex(idx);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  if (withSurf) g.setAttribute('aSurf', new THREE.BufferAttribute(new Float32Array(N * 2), 1).setUsage(THREE.DynamicDrawUsage));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), size);
  return g;
}
const strataMat = new THREE.MeshStandardMaterial({ roughness: 0.97, side: THREE.DoubleSide });
strataMat.onBeforeCompile = (sh) => {
  sh.uniforms.uLevel = shared.uLevel;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix * vec4(position, 1.)).xyz;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uLevel; varying vec3 vWP;
      ${GLSL_NOISE}`)
    .replace('#include <color_fragment>', `
      float y = vWP.y, s = vWP.x + vWP.z;
      float wav = vnoise(vec2(s * 0.7, y * 2.)) * 0.9 + vnoise(vec2(s * 2.3, y * 5.)) * 0.3;
      float layer = sin((y + wav * 0.35) * 6.5) * 0.5 + 0.5;
      float thin = smoothstep(0.93, 1.0, sin((y + wav * 0.2) * 23.) * 0.5 + 0.5);
      float depth = clamp((0.8 - y) / 4.4, 0., 1.);
      vec3 col = mix(vec3(0.90, 0.77, 0.57), vec3(0.62, 0.46, 0.31), depth);
      col *= 0.86 + 0.18 * layer;
      col *= 1. - thin * 0.22;
      col *= y < uLevel + 0.15 ? 0.86 : 1.;
      col *= 0.95 + 0.1 * h31(floor(vWP * 60.));
      diffuseColor.rgb = pow(col, vec3(2.2));`);
};
const sandSides = EDGES.map((e) => { const g = stripGeometry(e, false); const mesh = new THREE.Mesh(g, strataMat); mesh.receiveShadow = true; mesh.castShadow = true; scene.add(mesh); return { e, g }; });

const waterSideMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
  uniforms: { uTime: shared.uTime },
  vertexShader: `attribute float aSurf; varying float vBelow; varying vec3 vWP;
    void main() { vec4 w = modelMatrix * vec4(position, 1.); vWP = w.xyz; vBelow = aSurf - w.y; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `uniform float uTime; varying float vBelow; varying vec3 vWP;
    void main() {
      float d = max(vBelow, 0.);
      vec3 col = mix(vec3(0.16, 0.72, 0.74), vec3(0.02, 0.22, 0.42), smoothstep(0., 2.4, d));
      col += vec3(0.12, 0.2, 0.18) * (0.5 + 0.5 * sin(vWP.x * 2.1 + vWP.z * 2.1 + d * 4. - uTime * 1.2)) * (1. - smoothstep(0., 1.2, d)) * 0.35;
      float top = 1. - smoothstep(0.0, 0.05, d);
      col = mix(col, vec3(0.95, 1., 0.98), top * 0.8);
      gl_FragColor = vec4(col, mix(0.78, 0.9, smoothstep(0., 2., d)));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
const waterSides = EDGES.map((e) => { const g = stripGeometry(e, true); const mesh = new THREE.Mesh(g, waterSideMat); mesh.renderOrder = 3; scene.add(mesh); return { e, g, mesh }; });

const plinth = new THREE.Mesh(new THREE.BoxGeometry(2 * EDGE + 0.9, 0.35, 2 * EDGE + 0.9), new THREE.MeshStandardMaterial({ color: '#f3e7d6', roughness: 0.85 }));
plinth.position.y = BOTTOM - 0.175; plinth.receiveShadow = true; plinth.castShadow = true;
scene.add(plinth);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(300, 300).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.16 }));
floor.position.y = BOTTOM - 0.35; floor.receiveShadow = true;
scene.add(floor);

// ---------- water: refraction, absorption, sky reflection, sparkle, lace foam ----------
const sceneRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
const waterUniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
  uSun: { value: sun.position.clone().normalize() },
  uRect: { value: half - 0.15 }, uWaveAmp: { value: 0.3 }, uPeriod: { value: 6.5 },
  uScene: { value: null }, uRes: { value: new THREE.Vector2(1, 1) },
  uSkyTop: { value: new THREE.Color('#7fb8d8') }, uSkyHor: { value: new THREE.Color('#ffe2c6') },
}]);
waterUniforms.uTime = shared.uTime;
waterUniforms.uLevel = shared.uLevel;
waterUniforms.uScene.value = sceneRT.texture;
const waterVert = /* glsl */`
  attribute float aGround; attribute float aFoam;
  uniform float uTime, uLevel, uWaveAmp, uPeriod;
  varying float vDepth, vFoam, vCrest; varying vec3 vWorld, vNormal;
  #include <fog_pars_vertex>
  // small travelling swell (only where the water is deep enough)
  float swell(vec2 p, float t) {
    return sin(dot(p, vec2(0.12, 0.99)) * 1.9 - t * 1.6) * 0.5
         + sin(dot(p, vec2(-0.55, 0.83)) * 2.7 - t * 2.1 + 1.3) * 0.3
         + sin(dot(p, vec2(0.7, 0.71)) * 3.9 - t * 2.9 + 4.0) * 0.2;
  }
  void main() {
    vec3 p = position;
    #ifdef OUTER
      float ph = fract(uTime / uPeriod + p.x * 0.012);
      p.y = uLevel + uWaveAmp * (pow(max(0., sin(ph * 6.2831)), 3.) - 0.25);
      vFoam = 0.;
    #else
      vFoam = aFoam;
    #endif
    float depth = p.y - aGround;
    float deepK = smoothstep(0.25, 1.6, depth);
    float s = swell(p.xz, uTime);
    p.y += s * 0.07 * deepK;
    vCrest = s * deepK;
    vDepth = p.y - aGround;
    vNormal = normal;
    vec4 wp = modelMatrix * vec4(p, 1.);
    vWorld = wp.xyz;
    vec4 mvPosition = viewMatrix * wp;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;
const waterFrag = /* glsl */`
  uniform float uTime, uRect; uniform vec3 uSun, uSkyTop, uSkyHor;
  uniform sampler2D uScene; uniform vec2 uRes;
  varying float vDepth, vFoam, vCrest; varying vec3 vWorld, vNormal;
  #include <fog_pars_fragment>
  ${GLSL_NOISE}
  vec2 waveGrad(vec2 p, vec2 dir, float k, float a, float sp, float t) {
    float ph = dot(p, dir) * k - t * sp;
    return dir * (a * k * cos(ph));
  }
  void main() {
    #ifdef OUTER
      if (abs(vWorld.x) < uRect && abs(vWorld.z) < uRect) discard;
    #endif
    float d = max(vDepth, 0.);
    if (d < 0.002) discard;
    vec2 q = vWorld.xz;
    float t = uTime;

    // ---- surface normal: simulation normal + analytic ripples + noise detail
    float calm = smoothstep(0.0, 0.35, d);
    vec2 g = vec2(0.);
    g += waveGrad(q, normalize(vec2(0.2, 1.0)), 2.3, 0.030, 1.9, t);
    g += waveGrad(q, normalize(vec2(-0.7, 0.8)), 3.7, 0.018, 2.6, t);
    g += waveGrad(q, normalize(vec2(0.9, 0.4)), 5.9, 0.010, 3.3, t);
    g += waveGrad(q, normalize(vec2(-0.2, -1.0)), 8.3, 0.006, 4.1, t);
    float e = 0.04;
    float n0 = fbm(q * 2.2 + vec2(t * 0.25, t * 0.31));
    vec2 gn = vec2(fbm(q * 2.2 + vec2(e, 0.) + vec2(t * 0.25, t * 0.31)) - n0, fbm(q * 2.2 + vec2(0., e) + vec2(t * 0.25, t * 0.31)) - n0) / e;
    g = g * (0.35 + 0.65 * calm) + gn * 0.05;
    vec3 N = normalize(normalize(vNormal) + vec3(-g.x, 0., -g.y));

    vec3 V = normalize(cameraPosition - vWorld);
    float NdV = max(dot(N, V), 0.);

    // ---- refraction: what is under the surface, bent by the normal
    vec2 suv = gl_FragCoord.xy / uRes;
    vec2 off = N.xz * 0.045 * min(d, 1.2) / (1. + length(cameraPosition - vWorld) * 0.04);
    vec3 under = texture2D(uScene, suv + off).rgb;

    // ---- absorption + in-scattering (Beer-Lambert): red disappears first, then green
    float path = d * (1. + (1. - NdV) * 1.5);
    vec3 absorb = exp(-path * vec3(2.8, 0.75, 0.42));
    vec3 scatter = mix(vec3(0.0, 0.50, 0.56), vec3(0.0, 0.12, 0.30), smoothstep(0.3, 2.4, d));
    vec3 col = under * absorb + scatter * (1. - absorb) * 0.9;

    // ---- crest brightening (light passing through thin wave tops)
    col += vec3(0.08, 0.32, 0.30) * clamp(vCrest, 0., 1.) * 0.35;

    // ---- reflection: sky gradient + sun
    vec3 R = reflect(-V, N);
    vec3 sky = mix(uSkyHor, uSkyTop, smoothstep(0.0, 0.6, R.y));
    float fres = 0.02 + 0.98 * pow(1. - NdV, 5.);
    col = mix(col, sky, clamp(fres, 0., 1.) * 0.6);
    float sunDot = max(dot(R, uSun), 0.);
    col += vec3(1.6, 1.45, 1.2) * (pow(sunDot, 600.) * 6. + pow(sunDot, 60.) * 0.25);
    // glitter: tiny facets catching the sun
    float sparkle = step(0.93, vnoise(q * 18. + vec2(t * 1.3, -t))) * pow(sunDot, 12.);
    col += vec3(1.5, 1.4, 1.2) * sparkle * 1.2;

    // ---- foam: lace pattern at the shore, around objects and on fast water
    float shore = 1. - smoothstep(0.0, 0.14, d);
    float patchy = smoothstep(0.35, 0.75, fbm(q * 0.9 + vec2(t * 0.05, -t * 0.08)));
    float amt = clamp(shore * (0.45 + 0.55 * patchy) + vFoam * (0.4 + 0.6 * patchy), 0., 1.);
    vec2 qw = q + (vec2(fbm(q * 1.3 + t * 0.07), fbm(q * 1.3 + 9.2 - t * 0.06)) - 0.5) * 0.9;
    vec2 fv = voro(qw * 3.2 + vec2(0., t * 0.15), t * 0.7);
    float edge = fv.y - fv.x;
    float lace = (1. - smoothstep(0.015, 0.02 + 0.12 * amt, edge)) * smoothstep(0.1, 0.5, amt);
    vec2 fv2 = voro(qw * 7.5 - vec2(t * 0.1, 0.), t * 0.9 + 2.);
    float lace2 = (1. - smoothstep(0.01, 0.015 + 0.1 * amt, fv2.y - fv2.x)) * smoothstep(0.3, 0.8, amt);
    float foam = clamp(max(lace, lace2 * 0.8) * (0.4 + amt), 0., 1.) + smoothstep(0.75, 1.0, amt) * 0.5;
    foam = max(foam, 1. - smoothstep(0.0, 0.025, d));   // thin bright line where water meets sand
    col = mix(col, vec3(1.0, 0.99, 0.96), clamp(foam, 0., 1.) * 0.85);

    float alpha = smoothstep(0.0, 0.012, d);
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;
const mkWater = (outerFlag) => new THREE.ShaderMaterial({
  uniforms: waterUniforms, vertexShader: waterVert, fragmentShader: waterFrag,
  transparent: true, depthWrite: false, defines: outerFlag ? { OUTER: '' } : {},
});
const waterGeo = gridGeometry();
waterGeo.setAttribute('aGround', dyn1());
waterGeo.setAttribute('aFoam', dyn1());
const water = new THREE.Mesh(waterGeo, mkWater(false));
water.renderOrder = 2;
scene.add(water);


// ---------- update grid meshes from simulation ----------
let frameNo = 0;
function syncMeshes() {
  const { H, W, M, u, v } = beach;
  const tp = terrainGeo.attributes.position.array, tn = terrainGeo.attributes.normal.array;
  const tm = terrainGeo.attributes.aMoist.array, tw = terrainGeo.attributes.aWater.array;
  const wp = waterGeo.attributes.position.array, wn = waterGeo.attributes.normal.array;
  const wg = waterGeo.attributes.aGround.array, wf = waterGeo.attributes.aFoam.array;
  const level = beach.sea + beach.tide;
  for (let k = 0; k < N * N; k++) { const o = owner[k]; Hd[k] = o >= 0 ? Math.min(H[k], pieces[o].base) - 0.02 : H[k]; }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, k3 = k * 3;
    const h = Hd[k], w = W[k];
    tp[k3 + 1] = h;
    const l = i > 0 ? k - 1 : k, r = i < N - 1 ? k + 1 : k, t = j > 0 ? k - N : k, b = j < N - 1 ? k + N : k;
    let nx = Hd[l] - Hd[r], ny = 2 * dx, nz = Hd[t] - Hd[b];
    let s = 1 / Math.hypot(nx, ny, nz);
    tn[k3] = nx * s; tn[k3 + 1] = ny * s; tn[k3 + 2] = nz * s;
    tm[k] = (M[k] * 4 + M[l] + M[r] + M[t] + M[b]) / 8;
    tw[k] = Math.max(w, level - h > 0 ? 0 : 0);

    wg[k] = h;
    const ws = (w * 4 + W[l] + W[r] + W[t] + W[b]) / 8;
    const wet = ws > 0.006;
    wp[k3 + 1] = wet ? h + ws : h - 0.03;
    nx = (Hd[l] + W[l]) - (Hd[r] + W[r]); nz = (Hd[t] + W[t]) - (Hd[b] + W[b]);
    s = 1 / Math.hypot(nx, ny, nz);
    wn[k3] = nx * s; wn[k3 + 1] = ny * s; wn[k3 + 2] = nz * s;
    const sp = Math.hypot(u[k], v[k]);
    wf[k] = wet ? Math.min(1, Math.max(0, sp * 0.45 - 0.25) + (w < 0.12 && sp > 0.4 ? 0.35 : 0)) : 0;
  }
  for (const a of ['position', 'normal', 'aMoist', 'aWater']) terrainGeo.attributes[a].needsUpdate = true;
  for (const a of ['position', 'normal', 'aGround', 'aFoam']) waterGeo.attributes[a].needsUpdate = true;
  // diorama sides
  for (const s of sandSides) {
    const p = s.g.attributes.position.array;
    for (let n = 0; n < N; n++) p[n * 6 + 1] = Hd[s.e.cell(n)];
    s.g.attributes.position.needsUpdate = true;
  }
  for (const s of waterSides) {
    const p = s.g.attributes.position.array, a = s.g.attributes.aSurf.array;
    for (let n = 0; n < N; n++) {
      const k = s.e.cell(n), g = Hd[k], sf = W[k] > 0.005 ? g + W[k] : g;
      p[n * 6 + 1] = sf; p[n * 6 + 4] = g; a[n * 2] = a[n * 2 + 1] = sf;
    }
    s.g.attributes.position.needsUpdate = true; s.g.attributes.aSurf.needsUpdate = true;
  }
}
const Hd = new Float32Array(N * N);

// ---------- decoration: pebbles ----------
const pebbleGeo = new THREE.DodecahedronGeometry(0.07, 0);
const pebbles = new THREE.InstancedMesh(pebbleGeo, new THREE.MeshStandardMaterial({ color: '#8a7564', roughness: 0.8 }), 90);
pebbles.castShadow = true;
const pebbleData = [];
for (let n = 0; n < pebbles.count; n++) {
  const x = (Math.random() - 0.5) * (size - 3), z = -half + 1.5 + Math.random() * (size * 0.62);
  const s = 0.5 + Math.random() * 1.3;
  pebbleData.push({ x, z, s, ry: Math.random() * 6.28, c: new THREE.Color().setHSL(0.07 + Math.random() * 0.05, 0.14, 0.42 + Math.random() * 0.3) });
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

// ---------- moulded sand pieces ----------
const owner = new Int32Array(N * N).fill(-1);
const pieces = [];
const geoCache = {};
function pieceGeo(type) {
  const list = geoCache[type] || (geoCache[type] = []);
  if (list.length < 3) { const g = SHAPES[type].geo(); list.push(g); return g; }
  return list[(Math.random() * list.length) | 0];
}
// cells covered by a piece: flat [k, height, k, height, ...]; null if it would poke into the locked border
function footprint(type, x, z, yaw) {
  const sh = SHAPES[type], c = Math.cos(yaw), s = Math.sin(yaw);
  const [ci, cj] = beach.idx(x, z), rr = Math.ceil(sh.R / dx) + 1;
  const out = [];
  for (let j = Math.floor(cj - rr); j <= Math.ceil(cj + rr); j++) for (let i = Math.floor(ci - rr); i <= Math.ceil(ci + rr); i++) {
    const wx = -half + (i + 0.5) * dx - x, wz = -half + (j + 0.5) * dx - z;
    const h = sh.sil(wx * c - wz * s, wx * s + wz * c);
    if (h < 0) continue;
    if (i < 0 || j < 0 || i >= N || j >= N || beach.lock[j * N + i]) return null;
    out.push(j * N + i, h);
  }
  return out.length ? out : null;
}
function baseFor(fp, snap) {
  let sum = 0, mn = 1e9;
  for (let n = 0; n < fp.length; n += 2) { const h = snap[fp[n]]; sum += h; mn = Math.min(mn, h); }
  return mn * 0.6 + (sum / (fp.length / 2)) * 0.4;
}
function placePiece(type, x, z, yaw, snap = beach.H, stroke = -1) {
  const fp = footprint(type, x, z, yaw);
  if (!fp) return null;
  const base = baseFor(fp, snap);
  const id = pieces.length;
  const mesh = new THREE.Mesh(pieceGeo(type), sandMat);
  mesh.position.set(x, base - 0.04, z); mesh.rotation.y = yaw;
  mesh.castShadow = true; mesh.receiveShadow = true;
  mesh.scale.set(1, 0.02, 1);
  scene.add(mesh);
  const cells = [], targets = [], count = new Map();
  for (let n = 0; n < fp.length; n += 2) {
    const k = fp[n], t = base + fp[n + 1], o = owner[k];
    if (o >= 0 && pieces[o].alive && pieces[o].stroke !== stroke || (o >= 0 && stroke < 0)) count.set(o, (count.get(o) || 0) + 1);
    if (beach.H[k] < t) beach.H[k] = t;
    beach.M[k] = 1; beach.K[k] = 0; beach.W[k] = 0; beach.prot[k] = 1; owner[k] = id;
    cells.push(k); targets.push(t);
  }
  const supports = new Set([...count].filter(([o, c]) => c / cells.length > 0.25).map(([o]) => o));
  const p = { id, type, mesh, cells, targets, base, x, z, R: SHAPES[type].R, damage: 0, alive: true, t: 0, supports, stroke };
  pieces.push(p);
  puff(x, base + 0.1, z, 10, 0.6);
  return p;
}
function crumble(p) {
  if (!p.alive) return;
  p.alive = false;
  scene.remove(p.mesh);
  for (const k of p.cells) if (owner[k] === p.id) { owner[k] = -1; beach.prot[k] = 0; beach.K[k] = Math.max(beach.K[k], 0.75); }
  for (let n = 0; n < 45; n++) {
    const idx = (Math.random() * p.cells.length) | 0, k = p.cells[idx];
    const x = -half + ((k % N) + 0.5) * dx, z = -half + (((k / N) | 0) + 0.5) * dx;
    spawnGrain(x, p.base + Math.random() * (p.targets[idx] - p.base), z, (Math.random() - 0.5) * 1.5, Math.random() * 1.5, (Math.random() - 0.5) * 1.5);
  }
  for (const q of pieces) if (q.alive && q.supports.has(p.id)) q.damage = Math.max(q.damage, 0.97);
}
let strokeId = 0;
function updatePieces(dt) {
  const { W, H } = beach;
  for (const p of pieces) {
    if (!p.alive) continue;
    p.t += dt;
    const g = Math.min(1, p.t * 5), e = 1 + 2.2 * Math.pow(g - 1, 3) + 1.2 * Math.pow(g - 1, 2); // ease-out-back
    p.mesh.scale.y = Math.max(0.02, e);
    let wet = 0, own = 0, dug = false;
    for (let n = 0; n < p.cells.length; n++) {
      const k = p.cells[n];
      if (owner[k] !== p.id) continue;
      own++;
      if (W[k - 1] > 0.03 || W[k + 1] > 0.03 || W[k - N] > 0.03 || W[k + N] > 0.03) wet++;
      if (H[k] < p.targets[n] - 0.2) dug = true;
    }
    const frac = own ? wet / own : 0;
    p.damage = frac > 0 ? p.damage + dt * (0.12 + frac * 0.8) : Math.max(0, p.damage - dt * 0.01);
    if (p.damage > 0.55) {
      const s = (p.damage - 0.55) * 0.05;
      p.mesh.position.x = p.x + Math.sin(p.t * 47) * s; p.mesh.position.z = p.z + Math.cos(p.t * 53) * s;
      if (Math.random() < p.damage * 0.3) spawnGrain(p.x + (Math.random() - 0.5) * p.R * 2, p.base + 0.3 + Math.random() * 0.8, p.z + (Math.random() - 0.5) * p.R * 2, 0, 0, 0);
    }
    if (p.damage >= 1 || dug) crumble(p);
  }
}

// falling sand grains (crumbling and building juice)
const GRAINS = 700;
const grainMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.045, 0), new THREE.MeshStandardMaterial({ color: '#dcc095', roughness: 1 }), GRAINS);
grainMesh.castShadow = true; grainMesh.frustumCulled = false;
scene.add(grainMesh);
const grains = [];
const zeroM = new THREE.Matrix4().makeScale(0, 0, 0);
for (let n = 0; n < GRAINS; n++) grainMesh.setMatrixAt(n, zeroM);
let grainNext = 0;
function spawnGrain(x, y, z, vx, vy, vz) {
  grains[grainNext] = { x, y, z, vx, vy, vz, life: 1.2 + Math.random() * 0.8, s: 0.6 + Math.random() * 0.9 };
  grainNext = (grainNext + 1) % GRAINS;
}
function puff(x, y, z, n, spread) {
  for (let i = 0; i < n; i++) spawnGrain(x + (Math.random() - 0.5) * spread, y, z + (Math.random() - 0.5) * spread, (Math.random() - 0.5) * 2, 1 + Math.random() * 1.5, (Math.random() - 0.5) * 2);
}
function updateGrains(dt) {
  let any = false;
  for (let n = 0; n < GRAINS; n++) {
    const g = grains[n];
    if (!g) continue;
    any = true;
    g.life -= dt;
    if (g.life <= 0) { grains[n] = null; grainMesh.setMatrixAt(n, zeroM); continue; }
    g.vy -= 9.8 * dt; g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt;
    const gh = beach.heightAt(g.x, g.z);
    if (g.y < gh) { g.y = gh; g.vx *= 0.4; g.vz *= 0.4; g.vy = Math.abs(g.vy) * 0.15; }
    dummy.position.set(g.x, g.y, g.z); dummy.rotation.set(g.life * 5, g.life * 3, 0);
    dummy.scale.setScalar(g.s * Math.min(1, g.life * 2)); dummy.updateMatrix();
    grainMesh.setMatrixAt(n, dummy.matrix);
  }
  if (any) grainMesh.instanceMatrix.needsUpdate = true;
}

// translucent preview of the piece under the cursor
const ghostMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.38, depthWrite: false });
const ghostGeo = {};
const ghost = new THREE.Mesh(undefined, ghostMat);
ghost.renderOrder = 9; ghost.visible = false;
scene.add(ghost);
const PIECE_TOOLS = ['bucket', 'spire', 'keep', 'wall'];
const viewYaw = () => Math.round(controls.getAzimuthalAngle() / (Math.PI / 12)) * (Math.PI / 12);

// ---------- UI ----------
const $ = (id) => document.getElementById(id);
let tool = 'bucket';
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
const TOOL_COLORS = { bucket: '#e8735a', spire: '#e8735a', keep: '#e8735a', wall: '#e8735a', dig: '#6b4a32', raise: '#f2b544', smooth: '#ffffff', pour: '#3aa6a0', flag: '#9b7fd1' };
const TOOL_R = { bucket: 1, spire: 0.65, keep: 1, wall: 0.4, dig: 0.7, raise: 0.7, smooth: 0.9, pour: 0.5, flag: 0.3 };
const cursorMat = new THREE.MeshBasicMaterial({ color: TOOL_COLORS.bucket, transparent: true, opacity: 0.85, depthTest: false });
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
    painting = { id: e.pointerId, p, last: p, placed: 0 };
    $('hint').style.opacity = 0;
    if (tool === 'bucket' || tool === 'spire' || tool === 'keep') {
      if (!placePiece(tool, p.x, p.z, tool === 'keep' ? viewYaw() : Math.random() * 6.28)) toast('Hier ist kein Platz', 'Zu nah am Rand');
      painting.once = true;
    } else if (tool === 'flag') { addFlag(p.x, p.z); painting.once = true; }
    else if (tool === 'wall') { beach.beginStroke(); painting.stroke = ++strokeId; }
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
    const st = SHAPES.wall.step;
    let dxs = p.x - painting.last.x, dzs = p.z - painting.last.z, d = Math.hypot(dxs, dzs);
    while (d >= st) {
      const ux = dxs / d, uz = dzs / d;
      const nx = painting.last.x + ux * st, nz = painting.last.z + uz * st;
      placePiece('wall', (painting.last.x + nx) / 2, (painting.last.z + nz) / 2, Math.atan2(-uz, ux), beach.Hsnap, painting.stroke);
      painting.placed++;
      painting.last = { x: nx, z: nz };
      dxs = p.x - nx; dzs = p.z - nz; d = Math.hypot(dxs, dzs);
    }
  }
  painting.p = p;
});
const endPointer = (e) => {
  pointers.delete(e.pointerId);
  if (painting && painting.id === e.pointerId) {
    if (tool === 'wall' && painting.placed === 0) placePiece('wall', painting.p.x, painting.p.z, viewYaw(), beach.Hsnap, painting.stroke);
    painting = null;
  }
  clearTimeout(pendingTimer);
};
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('pointerleave', () => { hover = null; });
let hover = null;

function applyTool(dt) {
  if (!painting || painting.once) return;
  const { x, z } = painting.p;
  if (tool === 'dig' || tool === 'smooth') for (const p of pieces) if (p.alive && Math.hypot(p.x - x, p.z - z) < p.R * 0.8 + 0.5) crumble(p);
  if (tool === 'dig') beach.dig(x, z, dt);
  else if (tool === 'raise') beach.raise(x, z, dt);
  else if (tool === 'smooth') beach.smoothAt(x, z, dt);
  else if (tool === 'pour') beach.pour(x, z, dt);
}

// ---------- loop ----------
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  const pw = renderer.domElement.width, ph = renderer.domElement.height;
  sceneRT.setSize(pw, ph);
  waterUniforms.uRes.value.set(pw, ph);
  camera.aspect = w / h;
  camera.fov = w < h ? 50 : 32;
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
  updatePieces(dt);
  updateGrains(dt);
  updateFlags(dt, time);
  updateShells(dt);

  const target = painting ? painting.p : hover;
  const isPiece = PIECE_TOOLS.includes(tool);
  cursor.visible = !isPiece && !!target && !('ontouchstart' in window && !painting);
  ghost.visible = isPiece && !!hover && !painting && !('ontouchstart' in window);
  if (ghost.visible) {
    const yaw = tool === 'keep' || tool === 'wall' ? viewYaw() : 0;
    const fp = footprint(tool, hover.x, hover.z, yaw);
    ghost.geometry = ghostGeo[tool] || (ghostGeo[tool] = SHAPES[tool].geo());
    ghost.position.set(hover.x, fp ? baseFor(fp, beach.H) - 0.04 : beach.heightAt(hover.x, hover.z), hover.z);
    ghost.rotation.y = yaw;
    ghostMat.color.set(fp ? '#ffffff' : '#ff6a5a');
  }
  if (target) {
    cursor.position.set(target.x, beach.heightAt(target.x, target.z, true) + 0.06, target.z);
    cursor.scale.setScalar(TOOL_R[tool]);
  }
  shared.uTime.value = time;
  shared.uLevel.value = beach.sea + beach.tide;
  waterUniforms.uWaveAmp.value = beach.waveAmp;
  controls.update();
  renderer.shadowMap.needsUpdate = true;
  const hide = [water, cursor, ghost, ...waterSides.map((s) => s.mesh)];
  const vis = hide.map((o) => o.visible);
  hide.forEach((o) => { o.visible = false; });
  renderer.setRenderTarget(sceneRT);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  hide.forEach((o, n) => { o.visible = vis[n]; });
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

// a little starter castle so the beach is not empty
function wallLine(x0, z0, x1, z1) {
  beach.beginStroke(); const sid = ++strokeId;
  const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / SHAPES.wall.step)), yaw = Math.atan2(-(z1 - z0), x1 - x0);
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; placePiece('wall', x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, yaw, beach.Hsnap, sid); }
}
placePiece('keep', 0, -4.6, 0);
placePiece('spire', 0, -4.6, 0);
placePiece('bucket', -2.9, -2.6, 0.4);
placePiece('bucket', 2.9, -2.6, 1.3);
wallLine(-2.0, -2.6, 2.0, -2.6);
wallLine(-2.9, -3.6, -1.0, -4.6);
wallLine(2.9, -3.6, 1.0, -4.6);
addFlag(-2.9, -2.6); addFlag(2.9, -2.6); addFlag(0, -4.6);
for (const p of pieces) p.t = 1;
syncPebbles();
requestAnimationFrame(frame);

window.__beach = { beach, flags, shells, camera, controls, setTool: (t) => document.querySelector(`[data-tool="${t}"]`).click(),
  flood: () => $("flood").click(), pieces, stepAll: (dt) => { beach.step(dt); updatePieces(dt); }, toScreen: (x, z) => { const v = new THREE.Vector3(x, beach.heightAt(x, z), z).project(camera); const r = canvas.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; } };
