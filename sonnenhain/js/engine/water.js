// Water, rendered in its own pass after the opaque scene (see post.js):
//  - Gerstner waves on a tessellated sea grid that follows the camera (+ a flat outer plane)
//  - river strips that ripple and flow along the river direction (two-phase flow mapping)
//  - screen-space refraction of the scene behind the surface, wavelength-dependent
//    absorption by water thickness, animated caustics on the bottom
//  - fresnel reflection of the HDRI sky, sun glint, shore and crest foam
import * as THREE from 'three';
import { SKY, SKY_GLSL } from './sky.js';
import { GLOBAL, NOISE_GLSL } from './shared.js';

// direction (x, z), wavelength (m), steepness (0..1)
const WAVES = [
  [0.86, 0.5, 38, 0.22], [0.31, 0.95, 21, 0.2], [-0.42, 0.91, 12.5, 0.16], [0.97, -0.24, 7.3, 0.14], [-0.8, -0.6, 4.1, 0.1],
];

const VERT = /* glsl */`
  #include <common>
  #include <fog_pars_vertex>
  uniform float uTime, uWaveScale;
  uniform vec3 uCenter;
  uniform vec4 uWaves[${WAVES.length}];
  attribute vec2 aFlow;
  varying vec3 vWp, vN;
  varying vec2 vFlow;
  varying float vCrest, vViewZ;
  void main(){
    vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
    vec3 N = vec3(0.0, 1.0, 0.0);
    float crest = 0.0;
    #ifdef SEA
      // fade the waves out toward the edge of the fine grid so it meets the flat outer plane
      float fade = (1.0 - smoothstep(120.0, 250.0, max(abs(wp.x - uCenter.x), abs(wp.z - uCenter.z)))) * uWaveScale;
      vec3 disp = vec3(0.0);
      vec3 T = vec3(1.0, 0.0, 0.0), B = vec3(0.0, 0.0, 1.0);
      for (int i = 0; i < ${WAVES.length}; i++) {
        vec4 w = uWaves[i];
        vec2 d = normalize(w.xy);
        float k = 6.2831853 / w.z, c = sqrt(9.81 / k), a = w.w / k * fade;
        float f = k * (dot(d, wp.xz) - c * uTime);
        float sf = sin(f), cf = cos(f);
        disp += vec3(d.x * a * cf, a * sf, d.y * a * cf);
        T += vec3(-d.x * d.x * w.w * fade * sf, d.x * w.w * fade * cf, -d.x * d.y * w.w * fade * sf);
        B += vec3(-d.x * d.y * w.w * fade * sf, d.y * w.w * fade * cf, -d.y * d.y * w.w * fade * sf);
        crest += max(sf, 0.0) * w.w * fade;
      }
      wp += disp;
      N = normalize(cross(B, T));
    #endif
    vWp = wp; vN = N; vCrest = crest;
    vFlow = aFlow;
    vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
    vViewZ = -mvPosition.z;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;

const FRAG = /* glsl */`
  #include <common>
  #include <fog_pars_fragment>
  uniform float uTime, uInnerHalf, uRain, uWind;
  uniform vec3 uSunDir, uSunColor, uScatter, uCenter; uniform float uSunPower;
  uniform vec2 uRes;
  uniform sampler2D tScene; // rgb: opaque scene, a: eye depth
  varying vec3 vWp, vN;
  varying vec2 vFlow;
  varying float vCrest, vViewZ;
  ${SKY_GLSL}
  ${NOISE_GLSL}
  vec2 ripple(vec2 p){
    float e = 0.12;
    return vec2(gNoise(p + vec2(e, 0.0)) - gNoise(p - vec2(e, 0.0)), gNoise(p + vec2(0.0, e)) - gNoise(p - vec2(0.0, e))) / (2.0 * e);
  }
  float caustic(vec2 p, float t){
    float c = 0.0;
    for (int i = 0; i < 2; i++) {
      vec2 q = p * (0.9 + float(i) * 0.7) + vec2(t * 0.3, -t * 0.22) * (float(i) + 1.0);
      float n = gNoise(q) + gNoise(q * 1.9 + 3.1);
      c += pow(1.0 - abs(n - 1.0), 6.0);
    }
    return c;
  }
  void main(){
    #ifdef OUTER
      if (max(abs(vWp.x - uCenter.x), abs(vWp.z - uCenter.z)) < uInnerHalf) discard;
    #endif
    vec3 toCam = cameraPosition - vWp;
    float dist = length(toCam);
    vec3 V = toCam / dist;
    // surface normal: waves + small ripples (flowing in rivers)
    vec2 g;
    #ifdef RIVER
      // two-phase flow mapping avoids endless stretching of the pattern
      float ph0 = fract(uTime * 0.35), ph1 = fract(uTime * 0.35 + 0.5);
      vec2 fl = vFlow * 1.6;
      vec2 g0 = ripple(vWp.xz * 0.9 - fl * ph0 * 2.0) * 0.18 + ripple(vWp.xz * 2.3 - fl * ph0 * 3.0) * 0.08;
      vec2 g1 = ripple(vWp.xz * 0.9 - fl * ph1 * 2.0 + 7.7) * 0.18 + ripple(vWp.xz * 2.3 - fl * ph1 * 3.0 + 3.3) * 0.08;
      g = mix(g0, g1, abs(ph0 * 2.0 - 1.0));
    #else
      g = ripple(vWp.xz * 0.45 + vec2(uTime * 0.21, uTime * 0.13)) * 0.12 + ripple(vWp.xz * 1.7 - vec2(uTime * 0.31, -uTime * 0.17)) * 0.06;
    #endif
    g *= 0.75 + 0.25 * uWind;
    g += ripple(vWp.xz * 5.5 + vec2(0.0, uTime * 5.0)) * ripple(vWp.zx * 4.7 - vec2(uTime * 6.0, 0.0)) * 0.22 * uRain; // pecked by rain
    g *= mix(1.0, 0.2, smoothstep(25.0, 300.0, dist));
    vec3 N = normalize(vN + vec3(-g.x, 0.0, -g.y));

    // what lies behind the surface
    vec2 suv = gl_FragCoord.xy / uRes;
    float sceneZ = texture2D(tScene, suv).a;
    float thick = max(sceneZ - vViewZ, 0.0);
    vec2 ruv = suv + N.xz * 0.05 * clamp(thick * 0.4, 0.0, 1.0) / max(1.0, dist * 0.05);
    vec4 behind = texture2D(tScene, ruv);
    if (behind.a < vViewZ) behind = texture2D(tScene, suv); // refracted sample was in front: fall back
    float depthBelow = (behind.a - vViewZ) * max(V.y, 0.15); // roughly the vertical water depth
    depthBelow = max(depthBelow, 0.0);
    // caustics dance on the shallow bottom
    vec3 bottom = vWp - V * (behind.a - vViewZ);
    float cs = caustic(bottom.xz * 0.6, uTime) * exp(-depthBelow * 0.6) * max(uSunDir.y, 0.0);
    vec3 refr = behind.rgb * (1.0 + cs * 0.9);
    // absorption: red fades first, then green
    vec3 T = exp(-depthBelow * vec3(0.46, 0.11, 0.075));
    vec3 inscatter = uScatter * (0.35 + 0.65 * max(uSunDir.y, 0.0)) * (0.06 + 0.94 * uSunPower);
    vec3 body = refr * T + inscatter * (1.0 - T);
    // light scattering through wave crests
    body += uSunPower * uScatter * 1.6 * vCrest * pow(max(dot(-V, uSunDir), 0.0), 2.0);

    // reflection
    float fres = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
    vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.01;
    vec3 refl = skyRadiance(normalize(R));
    vec3 col = mix(body, refl, fres);
    float sd = max(dot(R, uSunDir), 0.0);
    col += uSunColor * (pow(sd, 900.0) * 60.0 + pow(sd, 90.0) * 1.2) * (1.0 - smoothstep(0.0, 0.6, length(g)) * 0.5);

    // foam: along the shore line and on steep crests
    float fn = gNoise(vWp.xz * 1.8 + vec2(uTime * 0.4, uTime * 0.1)) * 0.6 + gNoise(vWp.xz * 4.3 - uTime * 0.3) * 0.4;
    #ifdef RIVER
      float shore = 1.0 - smoothstep(0.0, 0.1, depthBelow);
    #else
      float shore = 1.0 - smoothstep(0.0, 0.3, depthBelow);
    #endif
    shore *= smoothstep(0.35, 0.65, fn + 0.25 * sin(uTime * 2.0 - depthBelow * 12.0));
    float crestFoam = smoothstep(0.42, 0.7, vCrest + fn * 0.12);
    float foam = clamp(max(shore, crestFoam * 0.8), 0.0, 1.0);
    col = mix(col, vec3(0.92, 0.96, 1.0) * (0.6 + 0.5 * max(uSunDir.y, 0.0)) * (0.05 + 0.95 * uSunPower), foam * 0.6);
    // soften the very edge so the water line is not a hard cut
    col = mix(behind.rgb, col, smoothstep(0.0, 0.08, depthBelow));
    gl_FragColor = vec4(col, 1.0);
    #include <fog_fragment>
  }`;

export class WaterSystem {
  constructor(level) {
    this.level = level;
    this.scene = new THREE.Scene();
    this.shared = {
      uTime: GLOBAL.uTime, uSunDir: GLOBAL.uSunDir,
      ...SKY, uSunPower: GLOBAL.uSunPower, uRain: GLOBAL.uRain, uWind: GLOBAL.uWind,
      uSunColor: { value: new THREE.Color(1.0, 0.9, 0.75) },
      uScatter: { value: new THREE.Color(0.02, 0.11, 0.12) },
      uRes: { value: new THREE.Vector2(1, 1) },
      tScene: { value: null },
      uCenter: { value: new THREE.Vector3() },
      uWaves: { value: WAVES.map((w) => new THREE.Vector4(...w)) },
      uWaveScale: { value: 1 },
      uInnerHalf: { value: 240 },
    };
    this.riverMaterial = this.material({ RIVER: '' });
    // sea: fine grid around the camera (2 m) + huge flat plane beyond it
    const inner = new THREE.PlaneGeometry(512, 512, 256, 256).rotateX(-Math.PI / 2);
    this.inner = new THREE.Mesh(inner, this.material({ SEA: '' }));
    const outer = new THREE.PlaneGeometry(14000, 14000, 1, 1).rotateX(-Math.PI / 2);
    this.outer = new THREE.Mesh(outer, this.material({ OUTER: '' }));
    for (const m of [this.inner, this.outer]) { m.position.y = level; m.frustumCulled = false; this.scene.add(m); }
    this.inner.visible = this.outer.visible = false;
  }
  material(defines) {
    const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog]);
    Object.assign(uniforms, this.shared);
    return new THREE.ShaderMaterial({ uniforms, defines, vertexShader: VERT, fragmentShader: FRAG, fog: true });
  }
  addRiver(geo, position) {
    const m = new THREE.Mesh(geo, this.riverMaterial);
    m.position.copy(position);
    this.scene.add(m);
    return m;
  }
  update(cam, heightAt) {
    const snap = 4;
    const cx = Math.round(cam.position.x / snap) * snap, cz = Math.round(cam.position.z / snap) * snap;
    this.inner.position.set(cx, this.level, cz);
    this.outer.position.set(cx, this.level, cz);
    this.shared.uCenter.value.set(cx, this.level, cz);
    this.shared.uInnerHalf.value = 248;
    // only draw the sea when some of it could be visible (a ring of height samples, twice a second)
    if ((this.frameN = (this.frameN || 0) + 1) % 30 === 1) {
      let wet = cam.position.y > this.level + 400;
      for (let a = 0; a < 16 && !wet; a++) for (const r of [30, 120, 500, 1500, 3000]) {
        const x = cam.position.x + Math.cos(a / 16 * Math.PI * 2) * r, z = cam.position.z + Math.sin(a / 16 * Math.PI * 2) * r;
        if (heightAt(x, z) < this.level + 0.5) { wet = true; break; }
      }
      this.wet = wet;
    }
    this.inner.visible = this.outer.visible = this.wet;
  }
}
