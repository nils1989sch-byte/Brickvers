// World facade for gameplay code: height queries, water, zones and collisions on top of
// the deterministic infinite generator (js/gen). Rendering lives in js/engine.
import { TerrainGenerator, VILLAGE, SPAWN, SEA, streamZ, riverMask, pathDist } from './gen/terrain.js';
import { BIOMES } from './gen/biomes.js';
import { clamp } from './gen/simplex.js';

export const SEED = 1337;
export const gen = new TerrainGenerator(SEED);
export { VILLAGE, SPAWN, SEA, streamZ, riverMask, pathDist };

export const heightAt = (x, z) => gen.height(x, z);
export const streamLevel = (x) => gen.streamLevel(x);

export function inWater(x, z) {
  const h = heightAt(x, z);
  if (h < SEA - 0.1) return true;
  const m = riverMask(x);
  return m > 0 && Math.abs(z - streamZ(x)) < 3.6 * m && h < streamLevel(x) - 0.1;
}
export const waterDepth = (x, z) => SEA - heightAt(x, z);

const o = { h: 0, t: 0, m: 0, mtn: 0, w: new Float32Array(BIOMES.length) }, surf = {};
export function flowersAt(x, z) { gen.eval(x, z, o); return gen.surface(x, z, o, 0, surf).flowers; }
export const biomeName = (x, z) => gen.biomeName(x, z);

// ---------- collisions ----------
export const colliders = []; // static: {x,z,r} circles, {box:[...]}, {ring:[cx,cz,r,th],...}
let dynamicColliders = () => [];
export function setDynamicColliders(fn) { dynamicColliders = fn; }

function resolve(c, p, radius) {
  if (c.ring) {
    const [cx, cz, rr, th] = c.ring;
    const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
    if (Math.abs(d - rr) < th + radius && d > 1e-4) {
      let a = Math.atan2(dz, dx) - c.gapAngle;
      a = Math.atan2(Math.sin(a), Math.cos(a));
      if (Math.abs(a) > c.gapHalf) {
        const target = d < rr ? rr - th - radius : rr + th + radius;
        p.x = cx + dx / d * target; p.z = cz + dz / d * target;
      }
    }
  } else if (c.box) {
    const [ax, az, bx, bz] = c.box;
    const cx = clamp(p.x, ax, bx), cz = clamp(p.z, az, bz);
    const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
    if (d < radius) {
      if (d > 1e-4) { p.x = cx + dx / d * radius; p.z = cz + dz / d * radius; }
      else {
        const ov = [p.x - ax, bx - p.x, p.z - az, bz - p.z];
        const m = Math.min(...ov);
        if (m === ov[0]) p.x = ax - radius; else if (m === ov[1]) p.x = bx + radius; else if (m === ov[2]) p.z = az - radius; else p.z = bz + radius;
      }
    }
  } else {
    const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), r = c.r + radius;
    if (d < r && d > 1e-4) { p.x = c.x + dx / d * r; p.z = c.z + dz / d * r; }
  }
}

// last position that was not in deep water, per moving object
const safe = new WeakMap();
export function collide(p, radius) {
  for (const c of colliders) resolve(c, p, radius);
  for (const c of dynamicColliders(p.x, p.z)) resolve(c, p, radius);
  // nobody walks into deep water (the sea floor can be tens of metres down)
  if (heightAt(p.x, p.z) < SEA - 1.1) {
    const s = safe.get(p);
    if (s) { p.x = s.x; p.z = s.z; }
  } else {
    const s = safe.get(p);
    if (s) { s.x = p.x; s.z = p.z; } else safe.set(p, { x: p.x, z: p.z });
  }
}
