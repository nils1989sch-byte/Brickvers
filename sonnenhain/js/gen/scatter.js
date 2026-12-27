// Deterministic object placement. One candidate per 4 m cell, chosen by a hash of
// (seed, cell). Whether it becomes a tree, rock or nothing depends on the blended biome
// densities, the terrain height and the slope, so results are identical everywhere.
import { hash3, clamp } from './simplex.js';
import { BIOMES, MOUNTAIN } from './biomes.js';
import { SEA, VILLAGE } from './terrain.js';

export const TYPES = ['oak', 'birch', 'pine', 'acacia', 'cactus', 'deadbush', 'bush', 'rock', 'boulder'];
// maxSlope is 1 - normal.y; trees need fairly flat ground, rocks tolerate steep slopes
const RULES = {
  oak: { maxSlope: 0.16, minH: SEA + 1.2, scale: [0.85, 1.35] },
  birch: { maxSlope: 0.16, minH: SEA + 1.2, scale: [0.85, 1.25] },
  pine: { maxSlope: 0.24, minH: SEA + 1.2, scale: [0.8, 1.5] },
  acacia: { maxSlope: 0.14, minH: SEA + 1.2, scale: [0.9, 1.3] },
  cactus: { maxSlope: 0.2, minH: SEA + 1.0, scale: [0.8, 1.4] },
  deadbush: { maxSlope: 0.3, minH: SEA + 0.6, scale: [0.7, 1.3] },
  bush: { maxSlope: 0.25, minH: SEA + 0.8, scale: [0.7, 1.3] },
  rock: { maxSlope: 0.55, minH: SEA - 2, scale: [0.5, 1.6] },
  boulder: { maxSlope: 0.35, minH: SEA - 2, scale: [1.6, 3.2] },
};
const TYPE_INDEX = Object.fromEntries(TYPES.map((t, i) => [t, i]));
export const CELL = 4;

export function scatterChunk(gen, x0, z0, size) {
  const out = [];
  const o = { h: 0, t: 0, m: 0, mtn: 0, w: new Float32Array(BIOMES.length) };
  const seed = gen.seed;
  const n = Math.round(size / CELL);
  const cx0 = Math.round(x0 / CELL), cz0 = Math.round(z0 / CELL);
  const probs = new Float32Array(TYPES.length);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const cx = cx0 + i, cz = cz0 + j;
    const r0 = hash3(seed, cx, cz);
    if (r0 > 0.32) continue; // at most ~1/3 of cells carry anything: cheap early-out
    const x = (cx + hash3(seed + 1, cx, cz)) * CELL;
    const z = (cz + hash3(seed + 2, cx, cz)) * CELL;
    gen.eval(x, z, o);
    if (o.site < 12 || o.village < VILLAGE.r + 12 || o.path < 3.5 || o.river < 7 * Math.max(0.3, o.rmask)) continue;
    // blended per-type probabilities for this spot
    probs.fill(0);
    const km = clamp((o.mtn - 0.05) / 0.55, 0, 1);
    for (let b = 0; b < BIOMES.length; b++) {
      const k = o.w[b] * (1 - km);
      if (k < 0.01) continue;
      for (const [t, d] of Object.entries(BIOMES[b].objects)) probs[TYPE_INDEX[t]] += k * d;
    }
    if (km > 0) for (const [t, d] of Object.entries(MOUNTAIN.objects)) probs[TYPE_INDEX[t]] += km * d;
    // pick a type: r0 is uniform, so type k wins with probability probs[k] (densities per cell sum to < 0.32)
    let acc = 0, type = -1;
    for (let k = 0; k < TYPES.length; k++) { acc += probs[k]; if (r0 < acc) { type = k; break; } }
    if (type < 0) continue;
    const rule = RULES[TYPES[type]];
    if (o.h < rule.minH) continue;
    // slope from central differences
    const e = 1.0;
    const hx = gen.raw(x + e, z, gen.core) - gen.raw(x - e, z, gen.core);
    const hz = gen.raw(x, z + e, gen.core) - gen.raw(x, z - e, gen.core);
    const ny = 1 / Math.sqrt(1 + (hx / (2 * e)) ** 2 + (hz / (2 * e)) ** 2);
    const slope = 1 - ny;
    if (slope > rule.maxSlope) continue;
    // snowy peaks: only rocks
    if (o.h > 150 + o.t * 140 && type < 7) continue;
    const s = rule.scale[0] + hash3(seed + 3, cx, cz) * (rule.scale[1] - rule.scale[0]);
    out.push(type, x, o.h, z, hash3(seed + 4, cx, cz) * Math.PI * 2, s, hash3(seed + 5, cx, cz), slope);
  }
  return new Float32Array(out);
}
