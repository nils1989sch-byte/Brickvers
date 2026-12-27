// Dynamic sky: sun and moon travel, colours follow the time of day, clouds drift with the wind,
// stars come out at night. The dome ray-marches a cloud slab; the same cloud field also casts the
// shadows on the ground (shared.js) and shows up in water and hull reflections (skyRadiance).
import * as THREE from 'three';
import { GLOBAL, CLOUDFIELD_GLSL } from './shared.js';

export const SUN_DIR = new THREE.Vector3(0, 1, 0); // direction of the active light: sun by day, moon by night
export const HORIZON = new THREE.Color().setRGB(0.44, 0.47, 0.58, THREE.LinearSRGBColorSpace); // fog colour, updated live

GLOBAL.uHaze.value = HORIZON;

export const SKY = {
  skZenith: { value: new THREE.Color() }, skHorizon: { value: HORIZON },
  skSun: { value: new THREE.Vector3() }, skMoon: { value: new THREE.Vector3() },
  skSunCol: { value: new THREE.Color() }, skAmb: { value: new THREE.Color() },
  skNight: { value: 0 }, skDusk: { value: 0 },
  skMist: { value: 0 }, skFlash: { value: new THREE.Vector4(0, 1, 0, 0) }, uCover: GLOBAL.uCover,
  uCloudTex: GLOBAL.uCloudTex, uCloudOffset: GLOBAL.uCloudOffset,
};

const PARS = /* glsl */`
uniform vec3 skZenith, skHorizon, skSun, skMoon, skSunCol, skAmb;
uniform float skNight, skDusk, skMist; uniform vec4 skFlash;
${CLOUDFIELD_GLSL}
// fog swallows the sky from the horizon upwards
vec3 misted(vec3 c, vec3 d){ return mix(c, skHorizon * (1.0 + skFlash.w * 0.5), skMist * mix(1.0, 0.78, smoothstep(0.1, 0.9, d.y))); }
vec3 skyBase(vec3 d){
  float y = max(d.y, 0.0);
  vec3 c = mix(skHorizon, skZenith, pow(y, 0.42));
  float sd = max(dot(d, skSun), 0.0);
  float side = max(dot(normalize(d.xz + 1e-5), normalize(skSun.xz + 1e-5)), 0.0);
  c += vec3(1.0, 0.42, 0.16) * skDusk * 0.55 * side * side * exp(-y * 5.0);
  c += skSunCol * (pow(sd, 60.0) * 0.22 + pow(sd, 9.0) * 0.035);
  c += vec3(0.25, 0.32, 0.5) * skNight * pow(max(dot(d, skMoon), 0.0), 60.0) * 0.35;
  return c;
}
`;
// cheap version for reflections: gradient plus one sample of the cloud field
export const SKY_GLSL = PARS + /* glsl */`
vec3 skyRadiance(vec3 d){
  vec3 c = skyBase(d);
  float y = max(d.y, 0.03);
  float a = smoothstep(0.0, 0.25, cloudField(cameraPosition.xz + d.xz / y * 1100.0)) * smoothstep(0.03, 0.2, d.y);
  return misted(mix(c, skSunCol * 0.32 + skAmb * 0.9 + vec3(0.5, 0.6, 0.9) * skFlash.w, a * 0.85), d);
}
`;

const VERT = /* glsl */`
  varying vec3 vDir;
  void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`;

export function buildSkyDome(steps = 22) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...SKY, uTime: GLOBAL.uTime },
    vertexShader: VERT,
    fragmentShader: steps ? PARS + /* glsl */`
      #define STEPS ${steps}
      uniform float uTime; varying vec3 vDir;
      const float H0 = 900.0, H1 = 1750.0;
      float hash3(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
      float density(vec3 p){
        float h = (p.y - H0) / (H1 - H0);
        // flat bases, billowing tops
        float f = cloudField(p.xz + vec2(h * 120.0, 0.0)) - 0.34 * smoothstep(0.05, 1.0, h);
        if (f <= 0.0) return 0.0;
        vec4 d = texture2D(uCloudTex, p.xz / 1500.0 + uCloudOffset * 1.6 + vec2(p.y / 2600.0, -p.y / 1900.0));
        f -= (1.0 - d.b) * 0.20 * (0.4 + h);
        return clamp(f * 5.0, 0.0, 1.0) * smoothstep(0.0, 0.08, h);
      }
      void main(){
        vec3 d = normalize(vDir);
        vec3 c = skyBase(d);
        // stars and a faint galactic band
        if (skNight > 0.01 && d.y > -0.02) {
          vec3 q = d * 150.0, cell = floor(q);
          float h = hash3(cell);
          float s = step(0.9885, h) * smoothstep(0.55, 0.1, length(fract(q) - 0.5));
          float tw = 0.7 + 0.3 * sin(uTime * (2.0 + h * 5.0) + h * 900.0);
          float band = exp(-pow(dot(d, normalize(vec3(0.5, 0.45, 0.74))) * 3.2, 2.0));
          float dust = texture2D(uCloudTex, d.xz * 0.6 + d.y * 0.3).b;
          vec3 st = mix(vec3(1.0, 0.85, 0.7), vec3(0.7, 0.85, 1.0), fract(h * 77.0)) * s * tw * 1.6 * (0.5 + band);
          st += vec3(0.10, 0.11, 0.18) * band * dust * dust * 0.9;
          c += st * skNight * smoothstep(-0.02, 0.25, d.y);
          // moon
          float md = dot(d, skMoon);
          if (md > 0.9985) {
            vec3 mx = normalize(cross(skMoon, vec3(0.0, 1.0, 0.0))), my = cross(mx, skMoon);
            vec2 mp = vec2(dot(d, mx), dot(d, my)) / 0.0548;
            float r = length(mp), crater = texture2D(uCloudTex, mp * 0.13 + 0.3).b;
            float light = smoothstep(-0.25, 0.6, dot(normalize(vec3(mp, sqrt(max(0.0, 1.0 - r * r)))), normalize(vec3(0.6, 0.3, 0.6))));
            c = mix(c, vec3(1.15, 1.2, 1.3) * (0.35 + 0.65 * crater) * (0.06 + light), (1.0 - smoothstep(0.93, 1.0, r)) * skNight);
          }
        }
        c += skSunCol * smoothstep(0.99955, 0.9998, dot(d, skSun)) * 14.0;
        // clouds: march through the slab
        if (d.y > 0.025) {
          vec3 ro = cameraPosition;
          float t0 = (H0 - ro.y) / d.y, t1 = (H1 - ro.y) / d.y;
          t1 = min(t1, t0 + 5200.0);
          float dt = (t1 - t0) / float(STEPS);
          float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          float T = 1.0; vec3 L = vec3(0.0);
          vec3 ld = skNight > 0.5 ? skMoon : skSun;
          vec3 lc = skNight > 0.5 ? vec3(0.045, 0.06, 0.10) : skSunCol;
          float mu = dot(d, ld);
          float ph = 0.55 + 0.9 * pow(max(mu, 0.0), 10.0);
          vec3 lstep = vec3(ld.xz, max(ld.y, 0.12)).xzy * 150.0;
          for (int i = 0; i < STEPS; i++) {
            vec3 p = ro + d * (t0 + (float(i) + 0.25 + jit * 0.5) * dt);
            float de = density(p);
            if (de > 0.003) {
              float sh = density(p + lstep) + density(p + lstep * 2.4);
              float h = (p.y - H0) / (H1 - H0);
              float lit = exp(-sh * 1.25) * (0.35 + 0.65 * (1.0 - exp(-de * 3.0)));
              vec3 col = lc * lit * ph + skAmb * (0.45 + 0.6 * h);
              float a = 1.0 - exp(-de * dt * 0.011);
              L += T * a * col; T *= 1.0 - a;
              if (T < 0.02) break;
            }
          }
          float fd = max(dot(d, skFlash.xyz), 0.0);
          L += vec3(0.62, 0.72, 1.0) * skFlash.w * (0.22 + 1.5 * pow(fd, 10.0)) * (1.0 - T); // lightning inside the clouds
          float fade = smoothstep(0.025, 0.16, d.y);
          c = mix(c, c * T + L, fade);
        }
        c = misted(mix(c, skHorizon, 1.0 - smoothstep(-0.02, 0.09, d.y)), d);
        gl_FragColor = vec4(c, 1.0);
      }` : SKY_GLSL + /* glsl */`
      varying vec3 vDir;
      void main(){ vec3 d = normalize(vDir); gl_FragColor = vec4(mix(skAmb * vec3(0.5, 0.45, 0.3), skyRadiance(vec3(d.x, max(d.y, 0.01), d.z)), smoothstep(-0.06, 0.02, d.y)), 1.0); }`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mat);
  mesh.scale.setScalar(1000);
  mesh.renderOrder = 50; // after the opaque world: hidden sky pixels cost nothing
  mesh.frustumCulled = false;
  return mesh;
}

const C = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace);
const ss = THREE.MathUtils.smoothstep;
const P = { // night, dusk/dawn, day
  zenith: [C(0.007, 0.012, 0.032), C(0.13, 0.17, 0.36), C(0.065, 0.16, 0.45)],
  horizon: [C(0.022, 0.032, 0.062), C(0.50, 0.33, 0.30), C(0.44, 0.47, 0.58)],
  amb: [C(0.042, 0.058, 0.105), C(0.38, 0.32, 0.38), C(0.50, 0.56, 0.68)],
  ground: [C(0.018, 0.022, 0.035), C(0.24, 0.17, 0.11), C(0.40, 0.34, 0.19)],
};
const TINT = new THREE.Color();
const DAY_LENGTH = 1200; // seconds for a full day; nights pass twice as fast

export class DayCycle {
  constructor(renderer, scene) {
    this.hours = 9.2; this.mode = 'cycle';
    this.lightColor = C(1, 1, 1); this.intensity = 2.5; // directional light
    this.sky = C(1, 1, 1); this.ground = C(1, 1, 1);    // hemisphere light
    this.night = 0; this.day = 1;
    this.dome = buildSkyDome(); scene.add(this.dome);
    this.pm = new THREE.PMREMGenerator(renderer);
    this.envScene = new THREE.Scene(); this.envScene.add(buildSkyDome(0));
    this.env = null; this.envAt = -99;
    this.update(0);
  }
  static FIXED = { day: 11, dusk: 18.35, night: 0.5 };
  get clock() { const h = Math.floor(this.hours), m = Math.floor((this.hours - h) * 60); return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0'); }
  update(dt, wx = null) {
    const target = DayCycle.FIXED[this.mode];
    if (target === undefined) this.hours += dt * 24 / DAY_LENGTH * (this.night > 0.6 ? 2 : 1);
    else { const d = ((target - this.hours) % 24 + 24) % 24; if (d > 0.001) this.hours += Math.min(d, dt * 6); } // fast-forward to the chosen time
    this.hours %= 24;
    const a = (this.hours - 6) / 12 * Math.PI;
    const S = SKY.skSun.value.set(Math.cos(a) * -0.86 + Math.sin(a) * -0.32, Math.sin(a), -0.46 * Math.sin(a) + Math.cos(a) * -0.25).normalize();
    const e = S.y;
    SKY.skMoon.value.set(-S.x, Math.abs(S.y) + 0.12, -S.z).normalize();
    const day = ss(e, 0.0, 0.32), night = 1 - ss(e, -0.2, -0.02);
    const mix3 = (k, out) => out.copy(k[1]).lerp(k[2], day).lerp(k[0], night);
    mix3(P.zenith, SKY.skZenith.value); mix3(P.horizon, HORIZON); mix3(P.amb, SKY.skAmb.value);
    this.sky.copy(SKY.skAmb.value); mix3(P.ground, this.ground);
    SKY.skNight.value = night;
    SKY.skDusk.value = Math.exp(-Math.pow((e - 0.03) / 0.16, 2));
    const up = ss(e, -0.04, 0.16);
    SKY.skSunCol.value.setRGB(1, 0.42 + 0.50 * ss(e, 0, 0.4), 0.16 + 0.62 * ss(e, 0.02, 0.5), THREE.LinearSRGBColorSpace).multiplyScalar(1.45 * up);
    // one directional light serves as sun and moon; both are dark when they swap
    if (e > -0.04) { SUN_DIR.copy(S); if (SUN_DIR.y < 0.06) { SUN_DIR.y = 0.06; SUN_DIR.normalize(); } this.lightColor.copy(SKY.skSunCol.value).multiplyScalar(1 / Math.max(0.01, 1.45 * up)); this.intensity = 2.5 * up; }
    else { SUN_DIR.copy(SKY.skMoon.value); this.lightColor.setRGB(0.5, 0.66, 1); this.intensity = 0.42 * ss(-e, 0.04, 0.2); }
    if (wx) { // overcast: grey, darker, soft light; fog: pale and close
      const N = wx.now, grey = Math.min(1, N.cover * 3), fog = SKY.skMist.value = Math.min(1, Math.max(0, (wx.scene.fog.density - 0.0012) / 0.0085)), dim = 1 - N.dark * 0.78 * (1 - night * 0.8);
      const wash = (c, k, d) => { const l = c.r * 0.3 + c.g * 0.55 + c.b * 0.15; c.lerp(TINT.setRGB(l * 0.93, l * 1.0, l * 1.12), k).multiplyScalar(d); };
      wash(SKY.skZenith.value, grey * 0.85, 1 - N.dark * 0.5 * (1 - night)); wash(HORIZON, Math.max(grey * 0.75, fog * 0.7), dim * (1 + fog * 0.08));
      wash(SKY.skAmb.value, grey * 0.8, dim * 0.95); wash(this.sky, grey * 0.7, 1 - N.dark * 0.42 * (1 - night)); wash(this.ground, grey * 0.5, 1 - N.dark * 0.42 * (1 - night));
      const sun = (1 - grey * 0.72) * (1 - fog * 0.75);
      SKY.skSunCol.value.multiplyScalar(1 - Math.max(grey * 0.72, fog * 0.6)); SKY.skDusk.value *= 1 - grey * 0.7; this.intensity *= sun;
      SKY.skFlash.value.set(wx.dir.x, wx.dir.y, wx.dir.z, wx.flash * 0.65);
      const lift = grey * night * 0.05; this.sky.r += lift; this.sky.g += lift * 1.15; this.sky.b += lift * 1.5; // overcast nights stay readable
      this.sky.r += wx.flash * 0.75; this.sky.g += wx.flash * 0.88; this.sky.b += wx.flash * 1.15;
      this.wash = grey + fog;
    }
    this.night = night; this.day = day; this.up = up;
    GLOBAL.uSunDir.value.copy(SUN_DIR);
    GLOBAL.uSunPower.value = this.intensity / 2.5;
  }
  // reflections for the hulls: refreshed every quarter hour of game time
  environment() {
    if (Math.abs(this.hours - this.envAt) < 0.25 && Math.abs((this.wash ?? 0) - (this.envWash ?? 0)) < 0.2) return null;
    this.envAt = this.hours; this.envWash = this.wash ?? 0;
    const old = this.env;
    this.env = this.pm.fromScene(this.envScene, 0, 0.1, 2000);
    old?.dispose();
    return this.env.texture;
  }
}
