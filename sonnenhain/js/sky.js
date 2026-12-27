// Flocks of birds circling over the land.
import * as THREE from 'three';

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
  update(dt, t, center) {
    for (const f of this.flocks) {
      f.a += f.speed * dt;
      // flocks drift along with the player so the sky never empties in an endless world
      if (center) {
        const ox = f.cx - center.x, oz = f.cz - center.z;
        if (Math.hypot(ox, oz) > 520) { f.cx = center.x - ox * 0.6; f.cz = center.z - oz * 0.6; }
        f.base = center.y || 0;
      }
      f.group.position.set(f.cx + Math.cos(f.a) * f.r, (f.base || 0) + f.h + Math.sin(f.a * 2.0) * 6, f.cz + Math.sin(f.a) * f.r);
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
