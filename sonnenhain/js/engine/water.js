// Water: one shader for the endless sea plane and for the river ribbons of each chunk.
// Animated normals from layered waves, fresnel reflection of the HDRI sky, sun glint,
// depth tint and shore foam from the rolling ground field.
import * as THREE from 'three';
import { SKY_GLSL, SKY_ROT } from './hdri.js';
import { GLOBAL, NOISE_GLSL } from './shared.js';

export function makeWaterMaterial(skyTex, field) {
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    uSky: { value: null }, uSkyRot: { value: SKY_ROT },
    uSunColor: { value: new THREE.Color(1.0, 0.9, 0.75) },
    uDeep: { value: new THREE.Color(0.015, 0.06, 0.075) },
    uShallow: { value: new THREE.Color(0.09, 0.24, 0.22) },
    uFlow: { value: 0 },
  }]);
  uniforms.uSky.value = skyTex;
  uniforms.uTime = GLOBAL.uTime;
  uniforms.uSunDir = GLOBAL.uSunDir;
  uniforms.uField = field.uniforms.uField;
  uniforms.uFieldOrigin = field.uniforms.uFieldOrigin;
  uniforms.uFieldSize = field.uniforms.uFieldSize;
  uniforms.uFieldBase = field.uniforms.uFieldBase;
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */`
      #include <common>
      #include <fog_pars_vertex>
      varying vec3 vWp;
      void main(){
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWp = wp.xyz;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      #include <common>
      #include <fog_pars_fragment>
      uniform float uTime, uFlow, uFieldSize, uFieldBase;
      uniform vec3 uSunDir, uSunColor, uDeep, uShallow;
      uniform sampler2D uField; uniform vec2 uFieldOrigin;
      varying vec3 vWp;
      ${SKY_GLSL}
      ${NOISE_GLSL}
      vec2 waveGrad(vec2 p, float t){
        vec2 g = vec2(0.0);
        // a few directional sine waves + noise ripples
        const vec3 W[4] = vec3[4](vec3(0.8, 0.6, 0.35), vec3(-0.5, 0.86, 0.55), vec3(0.2, -0.98, 0.9), vec3(-0.9, -0.3, 1.6));
        for (int i = 0; i < 4; i++) {
          vec2 d = normalize(W[i].xy); float k = W[i].z;
          float ph = dot(p, d) * k + t * sqrt(9.8 * k);
          g += d * cos(ph) * (0.06 / k);
        }
        float e = 0.35;
        vec2 q = p * 0.9 + vec2(t * 0.4, t * 0.25 + uFlow * t);
        g += vec2(gNoise(q + vec2(e, 0.0)) - gNoise(q - vec2(e, 0.0)), gNoise(q + vec2(0.0, e)) - gNoise(q - vec2(0.0, e))) * 0.12;
        return g;
      }
      void main(){
        vec3 V = normalize(cameraPosition - vWp);
        float dist = length(cameraPosition - vWp);
        vec2 g = waveGrad(vWp.xz, uTime);
        // calm the waves with distance (avoid sparkling noise at the low render resolution)
        g *= mix(1.0, 0.25, smoothstep(30.0, 400.0, dist));
        vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
        float fres = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
        vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.02;
        vec3 refl = skyRadiance(normalize(R));
        // depth below the surface, from the ground field when we have it
        vec2 fuv = (vWp.xz - uFieldOrigin + 0.5) / uFieldSize; // field step is 1 m
        float depth = 6.0;
        if (all(greaterThan(fuv, vec2(0.002))) && all(lessThan(fuv, vec2(0.998)))) depth = vWp.y - (texture2D(uField, fuv).r + uFieldBase);
        float sh = smoothstep(0.0, 3.5, depth);
        vec3 body = mix(uShallow, uDeep, sh) * (0.6 + 0.4 * max(uSunDir.y, 0.0));
        vec3 col = mix(body, refl, fres);
        // sun glint
        float spec = pow(max(dot(R, uSunDir), 0.0), 600.0) * 40.0 + pow(max(dot(R, uSunDir), 0.0), 60.0) * 0.6;
        col += uSunColor * spec;
        // shore foam
        float foam = (1.0 - smoothstep(0.0, 0.45, depth)) * smoothstep(0.45, 0.75, gNoise(vWp.xz * 1.6 + vec2(uTime * 0.5, 0.0)) + 0.25 * sin(uTime * 1.7 + depth * 9.0));
        col = mix(col, vec3(0.9, 0.95, 1.0), foam * 0.8);
        float alpha = mix(0.35, 0.94, max(sh, fres));
        alpha = max(alpha, foam * 0.8);
        gl_FragColor = vec4(col, alpha);
        #include <fog_fragment>
      }`,
    transparent: true, depthWrite: false, fog: true,
  });
  return mat;
}

export class Sea {
  constructor(scene, material, level) {
    // a big disc of rings that follows the camera, fine near and coarse far
    const g = new THREE.PlaneGeometry(9000, 9000, 1, 1);
    g.rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.position.y = level;
    this.mesh.renderOrder = 2;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }
  update(cam) { this.mesh.position.x = Math.round(cam.position.x / 64) * 64; this.mesh.position.z = Math.round(cam.position.z / 64) * 64; }
}
