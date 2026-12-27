// Uniforms and GLSL shared by all world materials (time, wind, drifting cloud shadows).
import * as THREE from 'three';

export const GLOBAL = {
  uTime: { value: 0 },
  uCloudOffset: { value: new THREE.Vector2() },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
};

export const NOISE_GLSL = /* glsl */`
float gHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float gNoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(gHash(i), gHash(i + vec2(1,0)), u.x), mix(gHash(i + vec2(0,1)), gHash(i + vec2(1,1)), u.x), u.y); }
float gFbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * gNoise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return s; }
`;

// Soft moving shadows of the (HDRI) clouds on the ground: 1 = sunlit, ~0.55 = under a cloud.
export const CLOUD_GLSL = /* glsl */`
uniform vec2 uCloudOffset;
float cloudShade(vec3 wp){
  float n = gFbm(wp.xz / 210.0 + uCloudOffset);
  return mix(1.0, 0.55, smoothstep(0.52, 0.7, n));
}
`;

// Inject cloud shadows into any lit three.js material (affects direct light only).
export function addCloudShadows(sh, worldPosVarying = 'vCloudWP') {
  Object.assign(sh.uniforms, { uCloudOffset: GLOBAL.uCloudOffset });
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
    .replace('void main() {', `${CLOUD_GLSL}\nvoid main() {`)
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { float cs = cloudShade(${worldPosVarying}); reflectedLight.directDiffuse *= cs; reflectedLight.directSpecular *= cs; }`);
}
