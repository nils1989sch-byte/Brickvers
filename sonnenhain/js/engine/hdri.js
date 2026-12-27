// HDRI sky: a CC0 equirectangular photo sky (Poly Haven "Kloofendal 48d Partly Cloudy",
// pure sky), stored as a log-encoded 8-bit PNG so it stays small. Provides
//  - the sky dome (decoded per pixel, rotated so its sun matches the scene sun),
//  - diffuse image-based lighting as a LightProbe (spherical harmonics, CPU-projected),
//  - GLSL to sample the sky from other shaders (water reflections).
import * as THREE from 'three';

const LOG_MAX = Math.log2(65);          // encoding: v = log2(1 + L) / log2(65)
const SRC_SUN = { u: 0.5935, v: 0.2295 }; // sun pixel in the source image (v from top)
const SUN_AZIMUTH = Math.atan2(-0.31, -0.86); // where we want the sun (atan2(z, x))
const elev = (0.5 - SRC_SUN.v) * Math.PI;
export const SKY_ROT = SUN_AZIMUTH - (SRC_SUN.u - 0.5) * 2 * Math.PI;
export const SUN_DIR = new THREE.Vector3(Math.cos(elev) * Math.cos(SUN_AZIMUTH), Math.sin(elev), Math.cos(elev) * Math.sin(SUN_AZIMUTH)).normalize();
// horizon colour measured from the HDRI (linear); used for fog and aerial perspective
export const HORIZON = new THREE.Color().setRGB(0.44, 0.47, 0.58, THREE.LinearSRGBColorSpace);

export const SKY_GLSL = /* glsl */`
uniform sampler2D uSky;
uniform float uSkyRot;
vec3 skyRadiance(vec3 d){
  float phi = atan(d.z, d.x) - uSkyRot;
  float u = fract(phi * 0.15915494 + 0.5);
  float v = asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5;
  vec3 e = textureLod(uSky, vec2(u, v), 0.0).rgb;
  return exp2(e * ${LOG_MAX.toFixed(6)}) - 1.0;
}
`;

export async function loadSkyTexture(url) {
  // fetch -> blob URL works under strict content security policies too
  const blob = await (await fetch(url)).blob();
  const blobUrl = URL.createObjectURL(blob);
  return new Promise((resolve, reject) => {
    new THREE.TextureLoader().load(blobUrl, (t) => {
      t.colorSpace = THREE.NoColorSpace;
      t.generateMipmaps = false;
      t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter;
      t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
      resolve(t);
    }, undefined, reject);
  });
}

export function buildSkyDome(tex) {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uSky: { value: tex }, uSkyRot: { value: SKY_ROT },
      uHorizon: { value: HORIZON.clone() }, uExposure: { value: 1.0 },
      uSunDir: { value: SUN_DIR.clone() },
    },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main(){
        vDir = position;
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww; // on the far plane
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uHorizon, uSunDir; uniform float uExposure;
      varying vec3 vDir;
      ${SKY_GLSL}
      void main(){
        vec3 d = normalize(vDir);
        vec3 c = skyRadiance(vec3(d.x, max(d.y, 0.01), d.z)) * uExposure;
        // soft warm halo around the sun, and fade into the fog colour at the horizon
        float sd = max(dot(d, uSunDir), 0.0);
        c += vec3(1.0, 0.8, 0.55) * pow(sd, 40.0) * 0.6;
        c = mix(c, uHorizon, 1.0 - smoothstep(-0.02, 0.10, d.y));
        gl_FragColor = vec4(c, 1.0);
      }`,
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mat);
  mesh.scale.setScalar(1000);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return mesh;
}

// Project the sky (plus a warm ground bounce for the lower hemisphere) onto 3rd order SH.
export function buildLightProbe(tex, groundColor = new THREE.Color(0.30, 0.26, 0.15), intensity = 1) {
  const W = 128, H = 64;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(tex.image, 0, 0, W, H);
  const px = g.getImageData(0, 0, W, H).data;
  const sh = new THREE.SphericalHarmonics3();
  const basis = new Array(9).fill(0);
  const dir = new THREE.Vector3(), col = new THREE.Color();
  let total = 0;
  for (let y = 0; y < H; y++) {
    const lat = (0.5 - (y + 0.5) / H) * Math.PI;      // image row 0 = zenith
    const w = Math.cos(lat);
    for (let x = 0; x < W; x++) {
      const phi = ((x + 0.5) / W - 0.5) * 2 * Math.PI + SKY_ROT; // rotate into world space
      dir.set(Math.cos(lat) * Math.cos(phi), Math.sin(lat), Math.cos(lat) * Math.sin(phi));
      const k = (y * W + x) * 4;
      if (lat > 0) {
        col.setRGB(2 ** (px[k] / 255 * LOG_MAX) - 1, 2 ** (px[k + 1] / 255 * LOG_MAX) - 1, 2 ** (px[k + 2] / 255 * LOG_MAX) - 1);
        // tame the sun itself: the directional light already provides it
        const m = Math.max(col.r, col.g, col.b); if (m > 3) col.multiplyScalar(3 / m);
      } else col.copy(groundColor);
      THREE.SphericalHarmonics3.getBasisAt(dir, basis);
      for (let j = 0; j < 9; j++) {
        sh.coefficients[j].x += basis[j] * w * col.r;
        sh.coefficients[j].y += basis[j] * w * col.g;
        sh.coefficients[j].z += basis[j] * w * col.b;
      }
      total += w;
    }
  }
  const norm = (4 * Math.PI) / total;
  for (const v of sh.coefficients) v.multiplyScalar(norm);
  return new THREE.LightProbe(sh, intensity);
}
