// Rolling ground field around the player (256 m at 1 m): textures for the GPU grass and
// flowers (height, density, flowers, dirt + biome grass tint) and a colour map for the
// minimap. Regenerated in a worker whenever the player drifts away from its centre.
import * as THREE from 'three';

export class GroundField {
  constructor(pool, n = 256, step = 1) {
    this.pool = pool; this.n = n; this.step = step;
    this.size = n * step;
    this.ground = new THREE.DataTexture(new Uint16Array(n * n * 4), n, n, THREE.RGBAFormat, THREE.HalfFloatType);
    this.tint = new THREE.DataTexture(new Uint8Array(n * n * 4), n, n, THREE.RGBAFormat, THREE.UnsignedByteType);
    for (const t of [this.ground, this.tint]) {
      t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.flipY = false; t.needsUpdate = true;
    }
    this.uniforms = {
      uField: { value: this.ground }, uTint: { value: this.tint },
      uFieldOrigin: { value: new THREE.Vector2(-1e6, -1e6) },
      uFieldSize: { value: this.size }, uFieldBase: { value: 0 },
    };
    this.heights = null; this.ox = 0; this.oz = 0;
    this.cx = Infinity; this.cz = Infinity; // centre of the field we have (or are building)
    this.ready = false;
    this.pending = null;
    this.version = 0;
    this.mapCanvas = document.createElement('canvas');
    this.mapCanvas.width = this.mapCanvas.height = n;
  }
  // true when the field covers p with at least `margin` metres to spare
  covers(x, z, margin = 50) {
    return this.ready && x > this.ox + margin && x < this.ox + this.size - margin && z > this.oz + margin && z < this.oz + this.size - margin;
  }
  update(pos, heightAt) {
    const snap = 16;
    const cx = Math.round(pos.x / snap) * snap, cz = Math.round(pos.z / snap) * snap;
    if (this.pending || Math.max(Math.abs(cx - this.cx), Math.abs(cz - this.cz)) < 32) return;
    this.cx = cx; this.cz = cz;
    const ox = cx - this.size / 2, oz = cz - this.size / 2;
    const base = Math.round(heightAt(cx, cz));
    this.pending = this.pool.run({ type: 'field', ox, oz, n: this.n, step: this.step, base }, -10);
    this.pending.then((d) => {
      this.pending = null;
      if (!d) return;
      this.apply(d, ox, oz, base);
    });
  }
  apply(d, ox, oz, base) {
    this.ground.image.data = d.ground; this.ground.needsUpdate = true;
    this.tint.image.data = d.tint; this.tint.needsUpdate = true;
    this.heights = d.height; this.ox = ox; this.oz = oz;
    this.uniforms.uFieldOrigin.value.set(ox, oz);
    this.uniforms.uFieldBase.value = base;
    const g = this.mapCanvas.getContext('2d');
    const img = new ImageData(new Uint8ClampedArray(d.map.buffer), this.n, this.n);
    g.putImageData(img, 0, 0);
    this.ready = true;
    this.version++;
  }
  // bilinear height from the CPU copy (undefined outside the field)
  heightAt(x, z) {
    if (!this.heights) return undefined;
    const fx = (x - this.ox) / this.step, fz = (z - this.oz) / this.step;
    if (fx < 0 || fz < 0 || fx >= this.n - 1 || fz >= this.n - 1) return undefined;
    const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j, n = this.n, h = this.heights;
    const a = h[j * n + i], b = h[j * n + i + 1], c = h[(j + 1) * n + i], e = h[(j + 1) * n + i + 1];
    return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + e * tx) * tz;
  }
}
