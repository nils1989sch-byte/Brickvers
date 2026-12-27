// Uniforms and GLSL shared by all world materials (time, wind, drifting cloud shadows).
import * as THREE from 'three';

// tileable noise for the clouds: r = low-frequency fBm, b = billowy (inverted Worley) detail
function cloudNoise(S = 256) {
  const data = new Uint8Array(S * S * 4);
  const hash = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const value = (u, v, n, s) => {
    const x = u * n, y = v * n, xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const a = fx * fx * (3 - 2 * fx), b = fy * fy * (3 - 2 * fy), H = (i, j) => hash((xi + i) % n, (yi + j) % n, s);
    return (H(0, 0) * (1 - a) + H(1, 0) * a) * (1 - b) + (H(0, 1) * (1 - a) + H(1, 1) * a) * b;
  };
  const worley = (u, v, n, s) => {
    const x = u * n, y = v * n, xi = Math.floor(x), yi = Math.floor(y); let m = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = (xi + i + n) % n, cy = (yi + j + n) % n;
      const dx = xi + i + hash(cx, cy, s) - x, dy = yi + j + hash(cx, cy, s + 7) - y; m = Math.min(m, dx * dx + dy * dy);
    }
    return 1 - Math.min(1, Math.sqrt(m));
  };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S, k = (y * S + x) * 4;
    let f = 0, a = 0.5; for (let o = 0; o < 5; o++) { f += a * value(u, v, 5 << o, o); a *= 0.5; }
    const w = worley(u, v, 9, 20) * 0.6 + worley(u, v, 19, 21) * 0.28 + worley(u, v, 41, 22) * 0.12;
    data[k] = f * 263; data[k + 1] = 0; data[k + 2] = w * 255; data[k + 3] = 255;
  }
  const t = new THREE.DataTexture(data, S, S);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

export const GLOBAL = {
  uTime: { value: 0 },
  uWindTime: { value: 0 }, uWind: { value: 1 },  // weather: wind clock and strength,
  uCover: { value: 0 }, uWet: { value: 0 }, uRain: { value: 0 }, // extra cloud cover, wet surfaces, falling rain,
  uHaze: { value: null },                        // horizon colour (set by sky.js),
  uShelter: { value: new THREE.Vector4(0, 0, 0, -1e6) }, // dry cylinder of an enterable building: x, z, radius, top
  uCloudOffset: { value: new THREE.Vector2() },
  uCloudTex: { value: cloudNoise() },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uSunPower: { value: 1 },                      // directional light relative to midday
  uCutFrom: { value: new THREE.Vector3() },      // top-down camera: cut away what hides the player
  uCutTo: { value: new THREE.Vector4(0, 0, 0, 0) },
};

export const NOISE_GLSL = /* glsl */`
float gHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float gNoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(gHash(i), gHash(i + vec2(1,0)), u.x), mix(gHash(i + vec2(0,1)), gHash(i + vec2(1,1)), u.x), u.y); }
float gFbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * gNoise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return s; }
`;

// cloud cover above a world position: > 0 inside a cloud
export const CLOUDFIELD_GLSL = /* glsl */`
uniform sampler2D uCloudTex; uniform vec2 uCloudOffset; uniform float uCover;
float cloudField(vec2 xz){
  vec2 u = xz / 6200.0 + uCloudOffset;
  return texture2D(uCloudTex, u).r * 0.72 + texture2D(uCloudTex, u * 3.1 + 0.37).b * 0.42 - 0.635 + uCover;
}
`;
// moving shadows of those clouds on the ground: 1 = sunlit, 0.5 = under a cloud
export const CLOUD_GLSL = /* glsl */`
uniform vec3 uCloudSun, uCutFrom, uHaze; uniform vec4 uCutTo, uShelter; uniform float uWet;
${CLOUDFIELD_GLSL}
float cloudShade(vec3 wp){
  vec2 at = wp.xz + uCloudSun.xz / max(uCloudSun.y, 0.25) * (1000.0 - wp.y);
  return mix(1.0, 0.5, smoothstep(0.0, 0.16, cloudField(at)));
}
// top-down view: open a hole around the line from the camera to the player
bool cutAway(vec3 wp, vec2 fc){
  if (uCutTo.w <= 0.0 || wp.y < uCutTo.y + 0.9) return false;
  vec3 ab = uCutTo.xyz - uCutFrom; float t = clamp(dot(wp - uCutFrom, ab) / dot(ab, ab), 0.0, 1.0);
  if (t > 0.985) return false;
  float d = length(wp - uCutFrom - ab * t) / uCutTo.w;
  return d < 0.8 || (d < 1.0 && fract(dot(floor(fc), vec2(0.5, 0.25))) < 0.5);
}
`;

// Inject cloud shadows into any lit three.js material (affects direct light only).
export function addCloudShadows(sh, worldPosVarying = 'vCloudWP', puddles = false) {
  Object.assign(sh.uniforms, { uCloudOffset: GLOBAL.uCloudOffset, uCloudTex: GLOBAL.uCloudTex, uCloudSun: GLOBAL.uSunDir, uCutFrom: GLOBAL.uCutFrom, uCutTo: GLOBAL.uCutTo, uCover: GLOBAL.uCover, uWet: GLOBAL.uWet, uHaze: GLOBAL.uHaze, uShelter: GLOBAL.uShelter });
  if (!sh.vertexShader.includes('varying vec3 ' + worldPosVarying)) {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 ${worldPosVarying};`)
      .replace('#include <fog_vertex>', `#include <fog_vertex>\n${worldPosVarying} = (modelMatrix * vec4(transformed, 1.0)).xyz;
      #ifdef USE_INSTANCING
        ${worldPosVarying} = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
      #endif`);
  }
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying vec3 ${worldPosVarying};\n${sh.fragmentShader.includes('float gHash') ? '' : NOISE_GLSL}`)
    .replace('void main() {', `${CLOUD_GLSL}\nvoid main() {\nif (cutAway(${worldPosVarying}, gl_FragCoord.xy)) discard;`)
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { float cs = cloudShade(${worldPosVarying}); reflectedLight.directDiffuse *= cs; reflectedLight.directSpecular *= cs; }
      if (uWet > 0.01 && (length(${worldPosVarying}.xz - uShelter.xy) > uShelter.z || ${worldPosVarying}.y > uShelter.w)) {
        // rain-soaked: darker, with a sheen of sky at grazing angles
        float up = max(dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), 0.0);
        float fr = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 4.0);
        float pud = ${puddles ? `smoothstep(0.56, 0.66, gNoise(${worldPosVarying}.xz * 0.33) * 0.7 + gNoise(${worldPosVarying}.xz * 1.1) * 0.3) * smoothstep(0.93, 0.99, up)` : '0.0'};
        float dk = 1.0 - uWet * (0.26 + 0.24 * pud);
        reflectedLight.directDiffuse *= dk; reflectedLight.indirectDiffuse *= dk;
        reflectedLight.indirectDiffuse += uHaze * uWet * up * (0.30 * fr + pud * (0.12 + 0.75 * fr));
      }`);
}
