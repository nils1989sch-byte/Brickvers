// Square "pixel" particles: magic trails, impacts, sparkles, pollen motes, chimney smoke.
import * as THREE from 'three';

const MAX = 4000;

export class Particles {
  constructor(scene, pixelRatioRef) {
    this.pos = new Float32Array(MAX * 3);
    this.col = new Float32Array(MAX * 4);
    this.size = new Float32Array(MAX);
    this.vel = new Float32Array(MAX * 3);
    this.life = new Float32Array(MAX);
    this.maxLife = new Float32Array(MAX);
    this.grav = new Float32Array(MAX);
    this.drag = new Float32Array(MAX);
    this.grow = new Float32Array(MAX);
    this.baseA = new Float32Array(MAX);
    this.cursor = 0;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo = geo;
    this.uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uScale: { value: 300 } }]);
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */`
        attribute vec4 aColor; attribute float aSize; uniform float uScale;
        varying vec4 vColor;
        #include <fog_pars_vertex>
        void main(){
          vColor = aColor;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          float z = -mvPosition.z;
          vColor.a *= smoothstep(0.6, 2.0, z);
          gl_PointSize = (aColor.a <= 0.001 || z < 0.3) ? 0.0 : clamp(aSize * uScale / z, 1.0, 7.0);
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */`
        varying vec4 vColor;
        #include <fog_pars_fragment>
        void main(){
          gl_FragColor = vColor;
          #include <fog_fragment>
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: true,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 3;
    scene.add(this.points);
  }
  setScale(h, fov) { this.uniforms.uScale.value = h / (2 * Math.tan(fov * Math.PI / 360)); }

  emit(p, v, color, size, life, opts = {}) {
    const i = this.cursor; this.cursor = (this.cursor + 1) % MAX;
    this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
    this.vel[i * 3] = v.x; this.vel[i * 3 + 1] = v.y; this.vel[i * 3 + 2] = v.z;
    this.col[i * 4] = color.r; this.col[i * 4 + 1] = color.g; this.col[i * 4 + 2] = color.b; this.col[i * 4 + 3] = opts.alpha ?? 1;
    this.baseA[i] = opts.alpha ?? 1;
    this.size[i] = size;
    this.life[i] = life; this.maxLife[i] = life;
    this.grav[i] = opts.grav ?? 0;
    this.drag[i] = opts.drag ?? 1.5;
    this.grow[i] = opts.grow ?? 0;
  }

  burst(p, color, n, speed, size, life, opts = {}) {
    const v = new THREE.Vector3();
    for (let k = 0; k < n; k++) {
      v.set(Math.random() - 0.5, Math.random() - 0.5 + (opts.up ?? 0), Math.random() - 0.5).normalize().multiplyScalar(speed * (0.4 + Math.random() * 0.6));
      this.emit(p, v, color, size * (0.6 + Math.random() * 0.6), life * (0.6 + Math.random() * 0.6), opts);
    }
  }

  ring(p, color, n, radius, size, life, opts = {}) {
    const v = new THREE.Vector3(), q = new THREE.Vector3();
    for (let k = 0; k < n; k++) {
      const a = k / n * Math.PI * 2;
      v.set(Math.cos(a), 0, Math.sin(a)).multiplyScalar(radius / life * 1.4);
      v.y = opts.vy ?? 0.4;
      q.copy(p);
      this.emit(q, v, color, size, life, opts);
    }
  }

  update(dt) {
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) { if (this.col[i * 4 + 3] !== 0) this.col[i * 4 + 3] = 0; continue; }
      this.life[i] -= dt;
      const k = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[i * 3] *= k; this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * k - this.grav[i] * dt; this.vel[i * 3 + 2] *= k;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      const t = Math.max(0, this.life[i] / this.maxLife[i]);
      this.col[i * 4 + 3] = this.baseA[i] * Math.min(1, t * 2.5);
      this.size[i] += this.grow[i] * dt;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aColor.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;
  }
}

// gently drifting pollen / light motes around the player
export class Motes {
  constructor(scene, count = 260) {
    this.n = count;
    this.p = new Float32Array(count * 3);
    this.ph = new Float32Array(count);
    for (let i = 0; i < count; i++) { this.p[i * 3] = (Math.random() - 0.5) * 50; this.p[i * 3 + 1] = Math.random() * 6; this.p[i * 3 + 2] = (Math.random() - 0.5) * 50; this.ph[i] = Math.random() * 100; }
    const geo = new THREE.BufferGeometry();
    this.attr = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.attr);
    const mat = new THREE.PointsMaterial({ color: new THREE.Color(1.3, 1.0, 0.45), size: 2, sizeAttenuation: false, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false });
    this.mat = mat;
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }
  update(dt, t, center, ground) {
    const a = this.attr.array;
    for (let i = 0; i < this.n; i++) {
      let x = this.p[i * 3], y = this.p[i * 3 + 1], z = this.p[i * 3 + 2];
      const ph = this.ph[i];
      x += (Math.sin(t * 0.3 + ph) * 0.3 + 0.25) * dt;
      z += (Math.cos(t * 0.27 + ph * 1.3) * 0.3 + 0.12) * dt;
      y += Math.sin(t * 0.8 + ph) * 0.12 * dt;
      // wrap around the centre
      const S = 50;
      let wx = center.x + ((x - center.x + S * 0.5) % S + S) % S - S * 0.5;
      let wz = center.z + ((z - center.z + S * 0.5) % S + S) % S - S * 0.5;
      x = wx; z = wz;
      this.p[i * 3] = x; this.p[i * 3 + 1] = y; this.p[i * 3 + 2] = z;
      const gy = ground(x, z);
      const yy = gy + 0.3 + ((y % 5) + 5) % 5;
      a[i * 3] = x; a[i * 3 + 1] = yy + Math.sin(t * 1.3 + ph) * 0.15; a[i * 3 + 2] = z;
    }
    this.attr.needsUpdate = true;
  }
}
