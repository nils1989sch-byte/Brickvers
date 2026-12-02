import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Beach } from './sim.js';
import { createBuilder } from './build.js';
import { createShells } from './shells.js';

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
    sh.uniforms.tDetail = { value: sandDetail };
    sh.uniforms.tSandN = { value: sandNormal };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float aMoist; attribute float aWater; attribute float aFoamR;
        varying float vMoist; varying float vWater; varying float vFoamR; varying vec3 vWPos; varying vec3 vWNormal;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vMoist = aMoist; vWater = aWater; vFoamR = aFoamR;
        vWPos = (modelMatrix * vec4(position, 1.)).xyz;
        vWNormal = normalize(mat3(modelMatrix) * normal);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uTime, uLevel; uniform vec3 uSunDir;

        varying float vMoist; varying float vWater; varying float vFoamR; varying vec3 vWPos; varying vec3 vWNormal;
        ${GLSL_NOISE}
        uniform sampler2D tDetail, tSandN;
        vec3 triW() { vec3 w = pow(abs(vWNormal), vec3(4.)); return w / (w.x + w.y + w.z); }
        float detailAt(vec3 P, float sc) {
          vec3 w = triW();
          return texture2D(tDetail, P.zy * sc).r * w.x + texture2D(tDetail, P.xz * sc).r * w.y + texture2D(tDetail, P.xy * sc).r * w.z;
        }
        vec3 sandNrm(vec3 P, float sc) {
          vec3 w = triW();
          vec3 nY = texture2D(tSandN, P.xz * sc).xyz * 2. - 1.;
          vec3 nX = texture2D(tSandN, P.zy * sc).xyz * 2. - 1.;
          vec3 nZ = texture2D(tSandN, P.xy * sc).xyz * 2. - 1.;
          return vec3(nY.x, 0., -nY.y) * w.y + vec3(0., nX.y, nX.x) * w.x + vec3(nZ.x, nZ.y, 0.) * w.z;
        }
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
        float det = detailAt(P, 0.42) * 0.6 + detailAt(P, 0.13) * 0.4;
        dry *= 0.84 + 0.3 * det;
        wet *= 0.88 + 0.22 * det;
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
        if (vFoamR > 0.01) {
          vec2 fq = P.xz + (vec2(vnoise(P.xz * 1.3), vnoise(P.xz * 1.3 + 5.3)) - 0.5) * 1.2;
          float f = fbm(fq * 5.) * 0.6 + vnoise(fq * 17.) * 0.4;
          float patchF = smoothstep(0.62 - vFoamR * 0.2, 0.75 - vFoamR * 0.2, f);
          float bub = step(0.88, h21(floor(P.xz * 52.))) * 0.7;
          col = mix(col, vec3(0.97, 0.96, 0.93), clamp(max(patchF * 0.8, bub) * smoothstep(0.03, 0.5, vFoamR), 0., 1.) * 0.8);
        }
        diffuseColor.rgb = toLin(col);`)
      .replace('#include <roughnessmap_fragment>', `
        float glossy = smoothstep(0.6, 1.0, vMoist) * (1. - smoothstep(0.0, 0.04, vWater));
        float roughnessFactor = mix(0.96, 0.32, glossy);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          const float e = 0.015;
          float h0 = sandHeight(P), hx = sandHeight(P + vec3(e, 0, 0)), hz = sandHeight(P + vec3(0, 0, e));
          vec3 dW = vec3(-(hx - h0) / e, 0., -(hz - h0) / e) + sandNrm(P, 0.42) * 0.55 * (1. - smoothstep(9., 22., length(cameraPosition - P)));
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
terrainGeo.setAttribute('aFoamR', dyn1());
const texLoader = new THREE.TextureLoader();
const sandDetail = texLoader.load('assets/sand_detail.jpg');
const sandNormal = texLoader.load('assets/sand_normal.jpg');
for (const t of [sandDetail, sandNormal]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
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
    if (vDepth < 0.) discard;
    float d = vDepth;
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
    // soft, streaky foam (warped noise) with a sprinkle of bubbles - no cell pattern
    float shore = 1. - smoothstep(0.0, 0.1, d);
    float amt = clamp(shore * 0.75 + vFoam, 0., 1.);
    vec2 fq = q + (vec2(fbm(q * 0.7 + t * 0.04), fbm(q * 0.7 + 7.3 - t * 0.05)) - 0.5) * 1.6;
    float n1 = fbm(fq * 2.4 + vec2(0., t * 0.18));
    float n2 = fbm(fq * 7.5 - vec2(t * 0.22, t * 0.1));
    float field = n1 * 0.62 + n2 * 0.48;
    float lo = 1.1 - amt * 0.4;
    float foam = smoothstep(lo, lo + 0.18, field + amt * 0.1) * smoothstep(0.02, 0.25, amt);
    float bub = step(0.975, h21(floor(q * 40.) + floor(t * 1.5))) * smoothstep(0.3, 0.7, amt) * 0.45;
    foam = clamp(foam + bub, 0., 1.);
    foam = max(foam, (1. - smoothstep(0.0, 0.018, d)) * 0.8);   // thin bright waterline
    col = mix(col, vec3(1.0, 0.99, 0.96), foam * 0.85);

    float alpha = smoothstep(0.0, 0.01, d);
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
function syncMeshes(fdt) {
  const { H, W, M, u, v } = beach;
  const tp = terrainGeo.attributes.position.array, tn = terrainGeo.attributes.normal.array;
  const tm = terrainGeo.attributes.aMoist.array, tw = terrainGeo.attributes.aWater.array, tf = terrainGeo.attributes.aFoamR.array;
  const wp = waterGeo.attributes.position.array, wn = waterGeo.attributes.normal.array;
  const wg = waterGeo.attributes.aGround.array, wf = waterGeo.attributes.aFoam.array;
  const level = beach.sea + beach.tide;
  const own = builder.owner, gr = builder.ground;
  for (let k = 0; k < N * N; k++) Hd[k] = own[k] >= 0 ? gr[k] - 0.02 : H[k];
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
    const wet = w > 0.004;
    const sp = Math.hypot(u[k], v[k]);
    const rise = (w - prevW[k]) / Math.max(fdt, 1e-3);
    const fresh = wet ? Math.min(0.85, Math.max(0, sp * 0.35 - 0.3) + (w < 0.12 && sp > 0.5 ? 0.3 : 0) + (w < 0.25 ? Math.min(0.3, Math.max(0, rise * 0.5 - 0.1)) : 0)) : 0;
    foamF[k] = Math.max(fresh, foamF[k] - fdt * (wet ? 0.45 : 0.25));
    prevW[k] = w;
    wf[k] = wet ? foamF[k] : 0;
    tf[k] = wet ? 0 : foamF[k];
    Sf[k] = wet ? h + w : NaN;
  }
  // smooth the water surface a little (cell-sized steps look angular), only among wet cells
  for (let k = 0; k < N * N; k++) {
    if (Sf[k] !== Sf[k]) { Ss[k] = NaN; continue; }
    const i = k % N;
    let s = Sf[k] * 4, c = 4;
    const nb = [i > 0 ? k - 1 : -1, i < N - 1 ? k + 1 : -1, k - N, k + N];
    for (const q of nb) if (q >= 0 && q < N * N && Sf[q] === Sf[q]) { s += Sf[q]; c++; }
    Ss[k] = s / c;
  }
  // continue the surface two cells past the waterline: the GPU then cuts it against the sand
  // per pixel, which gives a smooth shoreline instead of a staircase
  for (let pass = 0; pass < 2; pass++) {
    Sf.set(Ss);
    for (let k = 0; k < N * N; k++) {
      if (Sf[k] === Sf[k]) continue;
      const i = k % N;
      let s = 0, c = 0;
      const nb = [i > 0 ? k - 1 : -1, i < N - 1 ? k + 1 : -1, k - N, k + N];
      for (const q of nb) if (q >= 0 && q < N * N && Sf[q] === Sf[q]) { s += Sf[q]; c++; }
      if (c) Ss[k] = Math.min(s / c, Hd[k] + 0.02);
    }
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, k3 = k * 3;
    const sv = Ss[k];
    wp[k3 + 1] = sv === sv ? sv : Hd[k] - 0.05;
    const l = i > 0 ? k - 1 : k, r = i < N - 1 ? k + 1 : k, t = j > 0 ? k - N : k, b = j < N - 1 ? k + N : k;
    const sl = Ss[l] === Ss[l] ? Ss[l] : wp[k3 + 1], sr = Ss[r] === Ss[r] ? Ss[r] : wp[k3 + 1];
    const st = Ss[t] === Ss[t] ? Ss[t] : wp[k3 + 1], sb = Ss[b] === Ss[b] ? Ss[b] : wp[k3 + 1];
    const nx = sl - sr, nz = st - sb, ny = 2 * dx, s = 1 / Math.hypot(nx, ny, nz);
    wn[k3] = nx * s; wn[k3 + 1] = ny * s; wn[k3 + 2] = nz * s;
  }
  for (const a of ['position', 'normal', 'aMoist', 'aWater', 'aFoamR']) terrainGeo.attributes[a].needsUpdate = true;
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
const Hd = new Float32Array(N * N), foamF = new Float32Array(N * N), prevW = new Float32Array(N * N);
const Sf = new Float32Array(N * N), Ss = new Float32Array(N * N);

// ---------- decoration: pebbles ----------
const pebbleGeo = new THREE.DodecahedronGeometry(1, 0).translate(0, 0.4, 0);
const pebbles = new THREE.InstancedMesh(pebbleGeo, new THREE.MeshStandardMaterial({ color: '#8a7564', roughness: 0.8 }), 70);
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
function useStonePebbles(sceneRoot) {
  let mesh = null;
  sceneRoot.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
  if (!mesh) return;
  const geo = mesh.geometry.clone();
  pebbles.geometry = geo;
  pebbles.material = mesh.material;
  pebbleData.forEach((p) => { p.s *= 1.9; });
  for (let n = 0; n < pebbles.count; n++) pebbles.setColorAt(n, new THREE.Color(1, 1, 1).multiplyScalar(0.85 + Math.random() * 0.3));
  pebbles.instanceColor.needsUpdate = true;
  pebbles.receiveShadow = true;
  syncPebbles();
}
function syncPebbles() {
  pebbleData.forEach((p, n) => {
    dummy.position.set(p.x, beach.heightAt(p.x, p.z) - 0.012, p.z);
    dummy.rotation.set(0, p.ry, 0); dummy.scale.set(p.s * 0.07, p.s * 0.05, p.s * 0.07);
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

}

// ---------- buried shells ----------
const shellGeo = new THREE.SphereGeometry(0.2, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.45, 1.15);
const shells = [];
let shellsFound = 0;
function resetBuried() {
  for (const s of shells) if (s.mesh) scene.remove(s.mesh);
  shells.length = 0; shellsFound = 0;
  for (let n = 0; n < 8; n++) {
    const x = (Math.random() - 0.5) * (size - 7), z = -half + 4 + Math.random() * 10;
    shells.push({ x, z, depth: beach.heightAt(x, z) - 0.3 - Math.random() * 0.25, state: 'buried', t: 0, mesh: null });
  }
}
resetBuried();
function updateShells(dt) {
  for (const s of shells) {
    if (s.state === 'buried' && beach.heightAt(s.x, s.z) < s.depth + 0.06) {
      s.state = 'found'; s.t = 0; shellsFound++;
      s.mesh = new THREE.Mesh(shellGeo, new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(0.02 + Math.random() * 0.1, 0.6, 0.78), roughness: 0.4 }));
      s.mesh.castShadow = true;
      scene.add(s.mesh);
      shellsApi.addFound();
      toast('🐚 Muschel ausgegraben!', `${shellsFound} von ${shells.length} vergrabenen gefunden`);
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

// ---------- building system & shells ----------
const viewYaw = () => Math.round(controls.getAzimuthalAngle() / (Math.PI / 12)) * (Math.PI / 12);
const builder = createBuilder({ scene, beach, sandMat, spawnGrain, toast: (...a) => toast(...a), viewYaw });
const shellsApi = createShells({ scene, beach, toast: (...a) => toast(...a), onCount: (n) => setShellCount(n) });

// ---------- 3D models (optimised from the supplied GLB files) ----------
const models = {};
{
  const loader = new GLTFLoader();
  for (const name of ['starfish', 'shell', 'stone']) {
    loader.load(`assets/${name}.gltf.json`, (g) => {
      g.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.material.metalness = 0; o.material.envMapIntensity = 0.6; } });
      models[name] = g.scene;
      shellsApi.setModels(models);
      if (name === 'stone') useStonePebbles(g.scene);
    }, undefined, () => {});
  }
}

// ---------- UI ----------
const $ = (id) => document.getElementById(id);
// ---------- icons (one consistent line style) ----------
const ICON = {
  wall: '<path d="M3 20V9h3V6h3v3h2V6h2v3h2V6h3v3h3v11z"/><path d="M3 14h18M9 14v6M15 9v5"/>',
  round: '<path d="M7 21V9.5h10V21"/><path d="M6 9.5V5h2.4v2h2.4V5h2.4v2h2.4V5H18v4.5"/><path d="M10.5 21v-3a1.5 1.5 0 0 1 3 0v3M7 13.5h10"/>',
  square: '<rect x="5" y="8" width="14" height="13" rx="1"/><path d="M5 8V4h2.5v2h2.25V4h2.5v2h2.25V4H19v4"/><path d="M10 12h4v3h-4z"/>',
  roof: '<path d="M12 2.5 18 11H6z"/><path d="M7.5 11v10h9V11"/><path d="M11 21v-3h2v3"/>',
  gate: '<path d="M3 21V5h18v16h-5.5v-5a3.5 3.5 0 0 0-7 0v5z"/><path d="M3 9h18"/>',
  window: '<rect x="4" y="3" width="16" height="18" rx="1.5"/><path d="M9.5 15v-3.5a2.5 2.5 0 0 1 5 0V15z"/>',
  stairs: '<path d="M3 20h5v-4h4v-4h4V8h5"/><path d="M3 20h18V8"/>',
  bridge: '<path d="M2 10h20"/><path d="M3 10v9M21 10v9"/><path d="M3 19h2.5a6.5 6.5 0 0 1 13 0H21"/><path d="M7 10V7M12 10V7M17 10V7"/>',
  demolish: '<path d="m14 4 6 6-3 3-6-6z"/><path d="m11 7-8 8 3 3 8-8"/><path d="M4 21h4"/>',
  dig: '<path d="M5 19 15 9"/><path d="m13.5 4.5 6 6-2.5 2.5a3 3 0 0 1-4.2 0l-1.8-1.8a3 3 0 0 1 0-4.2z"/><path d="m3.5 17.5 3 3"/>',
  raise: '<path d="M2 20c3-6.5 6-9.5 10-9.5s7 3 10 9.5z"/><path d="M12 7V2.5M9.5 5 12 2.5 14.5 5"/>',
  smooth: '<path d="M3 15c3 0 3-3 6-3s3 3 6 3 3-3 6-3"/><path d="M5 20h14"/><path d="M9 8h6l1-4H8z"/>',
  pour: '<path d="M12 3c3.2 4.2 6 7.3 6 11a6 6 0 0 1-12 0c0-3.7 2.8-6.8 6-11z"/><path d="M9.5 15.5a2.6 2.6 0 0 0 2.5 2.2"/>',
  shell: '<path d="M12 21 3.5 10.5a9.5 9.5 0 0 1 17 0z"/><path d="M12 21 8 6.5M12 21V5.2M12 21l4-14.5M12 21 5 8.5M12 21l7-12.5"/>',
  stone: '<path d="M4 16.5c-.8-3.6 1.2-7.6 5-9 3-1.1 6.4-.6 8.6 1.6 2.2 2.2 2.9 5.4 1.4 7.6-1.4 2.1-4.6 2.8-8 2.8-3.6 0-6.4-.6-7-3z"/><path d="M9 11.5c1-.7 2.3-1 3.4-.8"/>',
  flag: '<path d="M5 21V3.5"/><path d="M5 4h11.5l-2.3 4 2.3 4H5"/>',
  orbit: '<ellipse cx="12" cy="12" rx="9.5" ry="4"/><path d="m15.5 5.6 2.6 2.7-3.3 1.2"/><circle cx="12" cy="12" r="2"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  wave: '<path d="M2 9c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2"/><path d="M2 14c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2"/><path d="M2 19c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2"/>',
  lv1: '<rect x="4" y="15" width="16" height="5" rx="1"/>',
  lv2: '<rect x="4" y="10" width="16" height="10" rx="1"/>',
  lv3: '<rect x="4" y="4" width="16" height="16" rx="1"/>',
};
const svg = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;

const TOOLS = [
  { id: 'wall', name: 'Mauer', hint: 'Ziehe eine Linie. Rastet an Türmen ein.' },
  { id: 'round', name: 'Rundturm', hint: 'Klick setzt einen Turm, Klick auf einen Turm: noch ein Stockwerk.' },
  { id: 'square', name: 'Bergfried', hint: 'Klick setzt einen Bergfried, Klick darauf: noch ein Stockwerk.' },
  { id: 'roof', name: 'Dach', hint: 'Klick auf einen Turm: Spitze, Kuppel oder kein Dach.' },
  { id: 'gate', name: 'Tor', hint: 'Klick auf eine Mauer. Das Wasser fließt hindurch.' },
  { id: 'window', name: 'Fenster', hint: 'Klick auf eine Mauer.' },
  { id: 'stairs', name: 'Treppe', hint: 'Klick auf eine Mauer, die Treppe zeigt zu dir.' },
  { id: 'bridge', name: 'Brücke', hint: 'Ziehe von einem Ufer zum anderen, etwa über einen Graben.' },
  { id: 'demolish', name: 'Abreißen', hint: 'Klick auf ein Bauteil.' },
  '|',
  { id: 'dig', name: 'Graben', hint: 'Gedrückt halten und ziehen. Zu tief neben Türmen unterspült sie.' },
  { id: 'raise', name: 'Häufeln', hint: 'Gedrückt halten, um Sand aufzuschütten.' },
  { id: 'smooth', name: 'Glätten', hint: 'Gedrückt halten, um Sand zu glätten.' },
  { id: 'pour', name: 'Wasser', hint: 'Gedrückt halten, um Wasser zu gießen.' },
  '|',
  { id: 'shell', name: 'Muschel', hint: 'Setze gesammelte Muscheln auf deine Burg.' },
  { id: 'stone', name: 'Stein', hint: 'Klick legt einen Kieselstein ab.' },
  { id: 'flag', name: 'Fahne', hint: 'Klick setzt eine Fahne auf die höchste Stelle.' },
];

let tool = 'wall', wallLevel = 1;
{
  const box = $('tools');
  for (const t of TOOLS) {
    if (t === '|') { const s = document.createElement('div'); s.className = 'sep'; box.appendChild(s); continue; }
    const b = document.createElement('button');
    b.className = 'tool'; b.dataset.tool = t.id; b.title = t.name; b.setAttribute('aria-label', t.name);
    b.innerHTML = svg(t.id) + (t.id === 'shell' ? '<span class="badge" id="shellBadge"></span>' : '');
    b.onclick = () => selectTool(t.id);
    box.appendChild(b);
  }
  const seg = $('levels');
  [1, 2, 3].forEach((l) => {
    const b = document.createElement('button');
    b.dataset.level = l; b.title = `Höhe ${l}`; b.innerHTML = svg('lv' + l);
    if (l === 1) b.classList.add('on');
    b.onclick = () => { wallLevel = l; seg.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); };
    seg.appendChild(b);
  });
  $('undo').innerHTML = svg('undo');
  $('flood').innerHTML = svg('wave') + '<svg class="ring" viewBox="0 0 52 52"><circle cx="26" cy="26" r="24"/></svg>';
  $('shellIcon').innerHTML = svg('shell');
  $('w1').innerHTML = svg('wall'); $('w2').innerHTML = svg('round'); $('w3').innerHTML = svg('orbit');
}
function selectTool(id) {
  tool = id;
  const t = TOOLS.find((x) => x.id === id);
  document.querySelectorAll('.tool').forEach((x) => x.classList.toggle('on', x.dataset.tool === id));
  if (TOOL_COLORS[id]) cursorMat.color.set(TOOL_COLORS[id]);
  $('ctxName').textContent = t.name;
  $('ctxHint').textContent = t.hint;
  $('levels').style.display = id === 'wall' ? 'flex' : 'none';
}
function showTip(text) { $('ctxHint').textContent = text; }
function setFloodUI(running, progress, label) {
  const f = $('flood');
  f.classList.toggle('running', running);
  f.disabled = running;
  f.querySelector('.ring circle').style.strokeDashoffset = String(150.8 * (1 - progress));
  $('status').classList.toggle('show', running);
  $('statusText').textContent = label;
  $('statusBar').style.width = `${Math.round(progress * 100)}%`;
}
function setShellCount(n) { $('shells').textContent = n; $('shellBadge').textContent = n > 0 ? n : ''; }
$('undo').onclick = () => builder.undo();
$('flood').onclick = () => startFlood();
addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); builder.undo(); } });
{
  let seen = false;
  try { seen = localStorage.getItem('gezeitenburg-welcome') === '1'; } catch {}
  if (!seen) $('welcome').classList.remove('hide');
  $('start').onclick = () => { $('welcome').classList.add('hide'); try { localStorage.setItem('gezeitenburg-welcome', '1'); } catch {} };
}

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
function startFlood() {
  if (flood) return;
  flood = { t: 0, crumbleT: 0 };
  setFloodUI(true, 0, 'Die Flut kommt');
  toast('🌊 Die Flut kommt!', 'Sie spült den ganzen Strand glatt');
}
const RISE = 11, HOLD = 6, FALL = 13, TOTAL = RISE + HOLD + FALL, PEAK = 2.35;
function updateFlood(dt) {
  if (!flood) { beach.tide += (0 - beach.tide) * dt * 0.5; beach.waveAmp = 0.32; return; }
  flood.t += dt;
  const t = flood.t;
  const k = t < RISE ? t / RISE : t < RISE + HOLD ? 1 : Math.max(0, 1 - (t - RISE - HOLD) / FALL);
  const e = k * k * (3 - 2 * k);
  beach.tide = PEAK * e;
  beach.waveAmp = 0.32 + 0.35 * e;
  // once the water stands high, whatever is still standing gives way, one piece after another
  if (t > RISE * 0.75) {
    flood.crumbleT -= dt;
    if (flood.crumbleT <= 0) { builder.crumbleOne(); flood.crumbleT = 0.12; }
  }
  if (t > RISE * 0.6) shellsApi.washAway();
  for (const f of flags) if (f.state === 'up' && t > RISE * 0.6) { f.state = 'fall'; f.t = 0; }
  // the receding water leaves a fresh, smooth beach behind
  if (t > RISE + HOLD * 0.4) {
    const r = Math.min(1, dt * (t > RISE + HOLD + FALL * 0.6 ? 2.5 : 0.45));
    const { H, H0, W, K, S, prot, lock } = beach;
    const lvl = beach.sea + beach.tide, seep = Math.min(1, dt * (t > RISE + HOLD ? 0.9 : 0.2));
    for (let q = 0; q < N * N; q++) {
      if (!lock[q] && !prot[q]) { H[q] += (H0[q] - H[q]) * r; K[q] *= 1 - r; S[q] *= 1 - r; }
      if (H[q] > lvl + 0.03) W[q] *= 1 - seep; // water left on the land soaks away
    }
  }
  setFloodUI(true, t / TOTAL, t < RISE ? 'Die Flut steigt' : t < RISE + HOLD ? 'Hochwasser' : 'Das Wasser geht zurück');
  if (t > TOTAL) {
    beach.H.set(beach.H0); beach.K.fill(0); beach.S.fill(0);
    for (let q = 0; q < N * N; q++) if (beach.H[q] > beach.sea + 0.02) beach.W[q] = 0;
    foamF.fill(0);
    builder.clearAll();
    resetBuried();
    flood = null;
    setFloodUI(false, 0, '');
    toast('✨ Ein frischer Strand', 'Zeit für eine neue Burg');
  }
}

// ---------- pointer / tools ----------
const TOOL_COLORS = { stairs: '#ffffff', bridge: '#ffffff', stone: '#9a948c', wall: '#ffffff', dig: '#6b4a32', raise: '#f2b544', smooth: '#ffffff', pour: '#3aa6a0', flag: '#9b7fd1', shell: '#f6b8a8', demolish: '#e8735a' };
const TOOL_R = { stairs: 0.3, bridge: 0.3, stone: 0.2, wall: 0.25, dig: 0.7, raise: 0.7, smooth: 0.9, pour: 0.5, flag: 0.3, shell: 0.25, demolish: 0.6 };
const PREVIEW_TOOLS = ['round', 'square', 'roof', 'gate', 'window'];
const cursorMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthTest: false });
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
  for (let t = 0; t < 160; t += 0.06) {
    const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
    if (Math.abs(x) > half || Math.abs(z) > half) { if (prev) break; continue; }
    if (y <= beach.heightAt(x, z)) return { x, z };
    prev = true;
  }
  return null;
}

const pointers = new Map();
let painting = null, pendingTimer = null, hover = null, previewDirty = false;
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  pointers.set(e.pointerId, e);
  if (pointers.size > 1) { cancelPaint(); return; }
  if (e.button !== 0) return;
  const start = () => {
    const p = pick(e);
    if (!p) return;
    if (shellsApi.tryCollect(p.x, p.z)) return; // tapping a shell always collects it
    painting = { id: e.pointerId, p, raw: [p] };
    switch (tool) {
      case 'round': case 'square': {
        const t = builder.pieceAt(p.x, p.z, 'tower');
        if (t && (t.shape === tool || t.pillar)) builder.raiseTower(t);
        else builder.addTower({ shape: tool, x: p.x, z: p.z, yaw: tool === 'square' ? viewYaw() : 0 });
        painting.once = true; break;
      }
      case 'roof': {
        const t = builder.pieceAt(p.x, p.z, 'tower');
        if (t && !t.pillar) builder.toggleRoof(t); else showTip('Klick auf einen Turm, um ihm eine Spitze zu geben.');
        painting.once = true; break;
      }
      case 'gate': case 'window': {
        const w = builder.wallHit(p.x, p.z);
        if (w) builder.addOpening(w.path, w.s, tool); else showTip('Klick direkt auf eine Mauer.');
        painting.once = true; break;
      }
      case 'demolish': builder.demolish(p.x, p.z); painting.once = true; break;
      case 'stairs': builder.addStairs(p.x, p.z, camera.position); painting.once = true; break;
      case 'stone': shellsApi.placeDeco(p.x, p.z, 'stone'); painting.once = true; break;
      case 'flag': addFlag(p.x, p.z); painting.once = true; break;
      case 'shell': shellsApi.placeDeco(p.x, p.z); painting.once = true; break;
      default: break;
    }
  };
  if (e.pointerType === 'touch') pendingTimer = setTimeout(start, 70); else start();
});
function cancelPaint() { clearTimeout(pendingTimer); painting = null; builder.ghost.visible = false; }
canvas.addEventListener('pointermove', (e) => {
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, e);
  const p = pick(e);
  hover = p;
  if (!painting || painting.id !== e.pointerId || !p) return;
  if (tool === 'wall' || tool === 'bridge') {
    const l = painting.raw[painting.raw.length - 1];
    if (Math.hypot(p.x - l.x, p.z - l.z) > 0.25) { painting.raw.push(p); previewDirty = true; }
  }
  painting.p = p;
});
const endPointer = (e) => {
  pointers.delete(e.pointerId);
  if (painting && painting.id === e.pointerId) {
    if (tool === 'wall') {
      let raw = [...painting.raw];
      const lp = raw[raw.length - 1];
      if (Math.hypot(painting.p.x - lp.x, painting.p.z - lp.z) > 0.05) raw.push(painting.p);
      const L = raw.reduce((s, q, i) => (i ? s + Math.hypot(q.x - raw[i - 1].x, q.z - raw[i - 1].z) : 0), 0);
      if (L < 0.5) { // a click: short straight wall across the view
        const a = controls.getAzimuthalAngle(), c = raw[0];
        raw = [{ x: c.x - Math.cos(a) * 0.7, z: c.z + Math.sin(a) * 0.7 }, { x: c.x + Math.cos(a) * 0.7, z: c.z - Math.sin(a) * 0.7 }];
      }
      builder.addWall(raw, wallLevel);
      builder.ghost.visible = false;
    } else if (tool === 'bridge') {
      builder.addBridge([painting.raw[0], painting.p]);
      builder.ghost.visible = false;
    }
    painting = null;
  }
  clearTimeout(pendingTimer);
};
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('pointerleave', () => { hover = null; });

function applyTool(dt) {
  if (!painting || painting.once || tool === 'wall' || tool === 'bridge') return;
  const { x, z } = painting.p;
  if (tool === 'dig' || tool === 'smooth') builder.crumbleNear(x, z, 0.4);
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
  syncMeshes(dt);
  if (frameNo++ % 6 === 0) syncPebbles();
  builder.update(dt);
  shellsApi.update(dt, time);
  updateGrains(dt);
  updateFlags(dt, time);
  updateShells(dt);

  const target = painting ? painting.p : hover;
  const touch = 'ontouchstart' in window;
  builder.ghost.visible = false;
  if (tool === 'wall' && painting && painting.raw.length > 1) {
    if (previewDirty || frameNo % 4 === 0) { builder.previewWall([...painting.raw, painting.p], wallLevel); previewDirty = false; }
    builder.ghost.visible = true;
  } else if (tool === 'bridge' && painting) {
    builder.previewBridge([painting.raw[0], painting.p]);
    builder.ghost.visible = true;
  } else if (PREVIEW_TOOLS.includes(tool) && hover && !painting && !touch) {
    if (tool === 'gate' || tool === 'window') builder.previewOpening(tool, hover);
    else builder.previewTower(tool, hover);
    builder.ghost.visible = true;
  }
  cursor.visible = !PREVIEW_TOOLS.includes(tool) && !!target && !(touch && !painting) && !(tool === 'wall' && painting && painting.raw.length > 1) && !(tool === 'bridge' && painting);
  if (target) {
    cursor.position.set(target.x, beach.heightAt(target.x, target.z, true) + 0.06, target.z);
    cursor.scale.setScalar(TOOL_R[tool] || 0.3);
  }
  shared.uTime.value = time;
  shared.uLevel.value = beach.sea + beach.tide;
  waterUniforms.uWaveAmp.value = beach.waveAmp;
  controls.update();
  renderer.shadowMap.needsUpdate = true;
  const hide = [water, cursor, builder.ghost, ...waterSides.map((s) => s.mesh)];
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
{
  const B = builder;
  B.addTower({ shape: 'square', x: 0, z: -5.0, levels: 3, roof: 'dome' }, false);
  B.addTower({ shape: 'round', x: -3.4, z: -2.3, levels: 2 }, false);
  B.addTower({ shape: 'round', x: 3.4, z: -2.3, levels: 2, roof: 'cone' }, false);
  const front = B.addWall([{ x: -3.4, z: -2.3 }, { x: 0, z: -1.7 }, { x: 3.4, z: -2.3 }], 2, false);
  if (front) {
    B.addOpening(front, front.L / 2, 'gate', false);
    B.addOpening(front, front.L * 0.27, 'window', false);
    B.addOpening(front, front.L * 0.73, 'window', false);
  }
  B.addWall([{ x: -3.4, z: -2.3 }, { x: -2.6, z: -4.3 }, { x: 0, z: -5.0 }], 1, false);
  B.addWall([{ x: 3.4, z: -2.3 }, { x: 2.6, z: -4.3 }, { x: 0, z: -5.0 }], 1, false);
  for (const p of B.pieces) p.t = 1;
  addFlag(-3.4, -2.3);
}
syncPebbles();
selectTool('wall');
requestAnimationFrame(frame);

window.__beach = {
  beach, builder, shellsApi, flags, camera, controls,
  setTool: (t) => selectTool(t), startFlood: () => startFlood(),
  tick: (dt) => { updateFlood(dt); beach.step(dt / 2); beach.step(dt / 2); builder.update(dt); shellsApi.update(dt, performance.now() / 1000); updateFlags(dt, 0); },
  flooding: () => !!flood,
  stepAll: (dt) => { beach.step(dt); builder.update(dt); },
  toScreen: (x, z) => { const v = new THREE.Vector3(x, beach.heightAt(x, z), z).project(camera); const r = canvas.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; },
};
