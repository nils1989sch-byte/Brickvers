// Painterly sky dome with drifting clouds, plus a few flocks of birds.
import * as THREE from 'three';

export const SUN_DIR = new THREE.Vector3(-0.86, 0.40, -0.31).normalize();

const NOISE_GLSL = /* glsl */`
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),u.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x), u.y); }
float fbm(vec2 p){ float s=0.0, a=0.5; for(int i=0;i<5;i++){ s+=a*vnoise(p); p=p*2.03+vec2(1.7,9.2); a*=0.5; } return s; }
`;

export function buildSky() {
  const geo = new THREE.SphereGeometry(1, 48, 24);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uSun: { value: SUN_DIR.clone() },
      uTime: { value: 0 },
      uZenith: { value: new THREE.Color('#4f86d4') },
      uHorizon: { value: new THREE.Color('#d2dcea') },
      uWarm: { value: new THREE.Color('#ffe2b0') },
    },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main(){
        vDir = position;
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww; // stick to the far plane
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uSun, uZenith, uHorizon, uWarm; uniform float uTime;
      varying vec3 vDir;
      ${NOISE_GLSL}
      void main(){
        vec3 d = normalize(vDir);
        float h = clamp(d.y, -0.2, 1.0);
        float sd = max(dot(d, uSun), 0.0);
        vec3 col = mix(uHorizon, uZenith, pow(smoothstep(-0.02, 0.75, h), 0.7));
        // warm haze toward the sun, and a hint of lavender far from it
        col = mix(col, uWarm, pow(sd, 6.0) * 0.55 * (1.0 - smoothstep(0.0, 0.6, h)) + pow(sd, 24.0)*0.3);
        col += vec3(0.05, 0.02, 0.08) * (1.0 - sd) * (1.0 - smoothstep(0.0, 0.4, h));
        // clouds on a virtual plane
        if (d.y > 0.0) {
          vec2 uv = d.xz / (d.y + 0.08) * 1.6 + vec2(uTime*0.006, uTime*0.0025);
          float n = fbm(uv * 0.9);
          float detail = fbm(uv * 3.1 + 7.0);
          float c = smoothstep(0.48, 0.72, n + detail*0.18);
          float puff = smoothstep(0.55, 0.85, fbm(uv*0.45 + 3.0) + detail*0.15) * 0.8;
          c = max(c, puff);
          float thick = smoothstep(0.5, 0.95, n + detail*0.25);
          vec3 lit = mix(vec3(1.0,0.98,0.95), uWarm*1.08, pow(sd, 3.0));
          vec3 shade = mix(vec3(0.74,0.78,0.88), vec3(0.88,0.82,0.80), pow(sd,2.0));
          vec3 cc = mix(lit, shade, thick*0.55);
          // silver lining around the sun
          cc += uWarm * pow(sd, 18.0) * (1.0 - thick) * 0.9;
          float fade = smoothstep(0.0, 0.18, d.y);
          col = mix(col, cc, c * fade * 0.95);
        }
        // sun disc + glow
        col += uWarm * (pow(sd, 900.0) * 6.0 + pow(sd, 60.0) * 0.5);
        // below horizon: match fog colour
        col = mix(col, uHorizon * 0.96, smoothstep(0.0, -0.12, d.y));
        gl_FragColor = vec4(col, 1.0);
      }`,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.scale.setScalar(1500);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return mesh;
}

export class Birds {
  constructor(scene) {
    this.flocks = [];
    const geo = new THREE.BufferGeometry();
    // simple V wing: two triangles around a body point
    geo.setAttribute('position', new THREE.Float32BufferAttribute([
      0, 0, 0, -1, 0.0, -0.3, -0.2, 0, 0.25,
      0, 0, 0, 0.2, 0, 0.25, 1, 0.0, -0.3,
    ], 3));
    this.geo = geo;
    const mat = new THREE.MeshBasicMaterial({ color: '#2b2a30', side: THREE.DoubleSide, fog: true });
    for (let f = 0; f < 4; f++) {
      const flock = { group: new THREE.Group(), birds: [], cx: (Math.random() - 0.5) * 300, cz: -200 - Math.random() * 300, r: 60 + Math.random() * 80, h: 70 + Math.random() * 60, a: Math.random() * 6, speed: 0.05 + Math.random() * 0.05 };
      for (let i = 0; i < 4 + Math.floor(Math.random() * 4); i++) {
        const m = new THREE.Mesh(geo.clone(), mat);
        m.scale.setScalar(1.3);
        m.userData.off = new THREE.Vector3(-i * 3.5 * (i % 2 ? 1 : -1) * 0.5, Math.random() * 2, i * 3);
        m.userData.phase = Math.random() * 6;
        flock.group.add(m); flock.birds.push(m);
      }
      scene.add(flock.group);
      this.flocks.push(flock);
    }
  }
  update(dt, t) {
    for (const f of this.flocks) {
      f.a += f.speed * dt;
      f.group.position.set(f.cx + Math.cos(f.a) * f.r, f.h + Math.sin(f.a * 2.0) * 6, f.cz + Math.sin(f.a) * f.r);
      f.group.rotation.y = -f.a;
      for (const b of f.birds) {
        b.position.copy(b.userData.off);
        const flap = Math.sin(t * 7 + b.userData.phase);
        const p = b.geometry.attributes.position;
        p.setY(1, flap * 0.6); p.setY(5, flap * 0.6);
        p.needsUpdate = true;
      }
    }
  }
}
