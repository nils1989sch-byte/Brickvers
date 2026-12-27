// Chunk jobs: turn world coordinates into mesh buffers. Run inside workers (worker.js)
// or, if workers are unavailable, time-sliced on the main thread.
// Jobs:  chunk -> positions/normals/colours/indices (+ skirt), river ribbon, scattered objects
//        field -> rolling ground textures for grass/flowers/minimap + CPU height grid
import { TerrainGenerator, SEA, streamZ, riverMask } from './terrain.js';
import { BIOMES } from './biomes.js';
import { scatterChunk } from './scatter.js';

let gen = null;
export function init(seed) { gen = new TerrainGenerator(seed); }
const NB = BIOMES.length;
const mkO = () => ({ h: 0, t: 0, m: 0, mtn: 0, w: new Float32Array(NB), path: 1e9, river: 1e9, rmask: 0, village: 1e9 });
const surf = {};

// float32 -> float16 bits
const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
function toHalf(v) {
  f32[0] = v; const x = u32[0];
  const sign = (x >>> 16) & 0x8000; let e = ((x >>> 23) & 0xff) - 127 + 15; const m = x & 0x7fffff;
  if (e <= 0) return sign;
  if (e >= 31) return sign | 0x7c00;
  return sign | (e << 10) | (m >>> 13);
}

export function buildChunk({ x0, z0, size, res, scatter, river }) {
  const d = size / res, N = res + 1, G = res + 3;
  const o = mkO();
  // heights with a one-sample border so normals at the edges match the neighbours exactly
  const hs = new Float32Array(G * G);
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) hs[j * G + i] = gen.eval(x0 + (i - 1) * d, z0 + (j - 1) * d, o);
  const edge = 4 * res;
  const vcount = N * N + edge;
  const pos = new Float32Array(vcount * 3), nor = new Float32Array(vcount * 3), col = new Uint8Array(vcount * 4), grs = new Uint8Array(vcount * 4);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const gi = (j + 1) * G + (i + 1);
    const h = hs[gi];
    let nx = -(hs[gi + 1] - hs[gi - 1]) / (2 * d), nz = -(hs[gi + G] - hs[gi - G]) / (2 * d), ny = 1;
    const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const v = j * N + i;
    pos[v * 3] = i * d; pos[v * 3 + 1] = h; pos[v * 3 + 2] = j * d;
    nor[v * 3] = nx; nor[v * 3 + 1] = ny; nor[v * 3 + 2] = nz;
    const x = x0 + i * d, z = z0 + j * d;
    gen.eval(x, z, o);
    gen.surface(x, z, o, 1 - ny, surf);
    // ground colour (+ snow in alpha) and grass tint (+ density in alpha): the shader shows
    // bare ground near the camera (real blades on top) and a grass-coloured field far away
    col[v * 4] = Math.min(255, surf.r * 255); col[v * 4 + 1] = Math.min(255, surf.g * 255); col[v * 4 + 2] = Math.min(255, surf.b * 255);
    col[v * 4 + 3] = Math.min(255, surf.snow * 255);
    grs[v * 4] = Math.min(255, surf.tr * 255); grs[v * 4 + 1] = Math.min(255, surf.tg * 255); grs[v * 4 + 2] = Math.min(255, surf.tb * 255);
    grs[v * 4 + 3] = Math.min(255, surf.grass * 255);
  }
  // skirt: a curtain hanging under the border, hides cracks between different LODs
  const skirt = d * 1.5 + 1.5;
  const border = [];
  for (let i = 0; i < res; i++) border.push(i);                       // top    (j=0)
  for (let j = 0; j < res; j++) border.push(j * N + res);             // right  (i=res)
  for (let i = res; i > 0; i--) border.push(res * N + i);             // bottom (j=res)
  for (let j = res; j > 0; j--) border.push(j * N);                   // left   (i=0)
  border.forEach((src, k) => {
    const v = N * N + k;
    pos[v * 3] = pos[src * 3]; pos[v * 3 + 1] = pos[src * 3 + 1] - skirt; pos[v * 3 + 2] = pos[src * 3 + 2];
    nor[v * 3] = nor[src * 3]; nor[v * 3 + 1] = nor[src * 3 + 1]; nor[v * 3 + 2] = nor[src * 3 + 2];
    for (let c = 0; c < 4; c++) { col[v * 4 + c] = col[src * 4 + c]; grs[v * 4 + c] = grs[src * 4 + c]; }
  });
  const tris = res * res * 2 + edge * 2;
  const idx = vcount < 65536 ? new Uint16Array(tris * 3) : new Uint32Array(tris * 3);
  let p = 0;
  for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) {
    const a = j * N + i, b = a + 1, c = a + N, e = c + 1;
    // alternate the diagonal for a less regular look
    if ((i + j) & 1) { idx[p++] = a; idx[p++] = c; idx[p++] = b; idx[p++] = b; idx[p++] = c; idx[p++] = e; }
    else { idx[p++] = a; idx[p++] = c; idx[p++] = e; idx[p++] = a; idx[p++] = e; idx[p++] = b; }
  }
  for (let k = 0; k < edge; k++) {
    const a = border[k], b = border[(k + 1) % edge], sa = N * N + k, sb = N * N + (k + 1) % edge;
    idx[p++] = a; idx[p++] = b; idx[p++] = sa; idx[p++] = b; idx[p++] = sb; idx[p++] = sa;
    // second winding so the skirt shows from both sides
    idx[p++] = a; idx[p++] = sa; idx[p++] = b; idx[p++] = b; idx[p++] = sa; idx[p++] = sb;
  }
  const out = { pos, nor, col, grs, idx: idx.subarray(0, p) };
  const transfer = [pos.buffer, nor.buffer, col.buffer, grs.buffer, idx.buffer];

  // river surface crossing this chunk: a strip sampled on a global 1 m grid (seamless between
  // chunks), several vertices across so the shader can ripple it, plus the flow direction
  if (river) {
    const NS = 6, step = 1;
    const pos = [], flow = [];
    let rows = 0;
    for (let x = Math.floor(x0 / step) * step; x <= x0 + size + 0.001; x += step) {
      const m = riverMask(x);
      const sz = streamZ(x);
      if (m <= 0 || sz < z0 - 10 || sz > z0 + size + 10) { if (rows) break; continue; }
      const dz = streamZ(x + 0.5) - streamZ(x - 0.5);
      const l = Math.hypot(dz, 1), W = 7.0 * Math.max(0.35, m);
      const y = gen.streamLevel(x);
      for (let k = 0; k <= NS; k++) {
        const t = k / NS * 2 - 1; // -1 .. 1 across
        pos.push(x - x0 + dz / l * W * t, y, sz - z0 - 1 / l * W * t);
        flow.push(1 / l, dz / l);
      }
      rows++;
    }
    if (rows >= 2) {
      const idx = [];
      for (let r = 0; r < rows - 1; r++) for (let k = 0; k < NS; k++) {
        const a = r * (NS + 1) + k, b = a + NS + 1;
        // counter-clockwise seen from above (normal +y)
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
      out.river = { pos: new Float32Array(pos), flow: new Float32Array(flow), idx: new Uint16Array(idx) };
      transfer.push(out.river.pos.buffer, out.river.flow.buffer, out.river.idx.buffer);
    }
  }
  if (scatter) { out.scatter = scatterChunk(gen, x0, z0, size); transfer.push(out.scatter.buffer); }
  return { out, transfer };
}

export function buildField({ ox, oz, n, step, base = 0 }) {
  const o = mkO();
  const G = n + 2;
  const hs = new Float32Array(G * G);
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) hs[j * G + i] = gen.eval(ox + (i - 1) * step, oz + (j - 1) * step, o);
  const ground = new Uint16Array(n * n * 4), tint = new Uint8Array(n * n * 4), map = new Uint8Array(n * n * 4), height = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const gi = (j + 1) * G + i + 1, k = j * n + i;
    const h = hs[gi];
    const sx = (hs[gi + 1] - hs[gi - 1]) / (2 * step), sz = (hs[gi + G] - hs[gi - G]) / (2 * step);
    const ny = 1 / Math.sqrt(1 + sx * sx + sz * sz);
    const x = ox + i * step, z = oz + j * step;
    gen.eval(x, z, o);
    gen.surface(x, z, o, 1 - ny, surf);
    height[k] = h;
    ground[k * 4] = toHalf(h - base); ground[k * 4 + 1] = toHalf(surf.grass); ground[k * 4 + 2] = toHalf(surf.flowers); ground[k * 4 + 3] = toHalf(surf.dirt);
    tint[k * 4] = surf.tr * 255; tint[k * 4 + 1] = surf.tg * 255; tint[k * 4 + 2] = surf.tb * 255; tint[k * 4 + 3] = Math.min(255, surf.gh / 1.5 * 255);
    let r = surf.r, g = surf.g, b = surf.b;
    if (surf.grass > 0.2) { r = r * 0.5 + surf.tr * 0.5; g = g * 0.5 + surf.tg * 0.5; b = b * 0.5 + surf.tb * 0.5; }
    const wet = h < SEA || (o.rmask > 0 && o.river < 3.6 * o.rmask);
    if (wet) { r = 0.25; g = 0.5; b = 0.68; }
    const shade = 0.75 + 0.25 * Math.max(0, Math.min(1, 0.5 + (-sx * 0.7 - sz * 0.7)));
    map[k * 4] = Math.min(255, r * 255 * shade); map[k * 4 + 1] = Math.min(255, g * 255 * shade); map[k * 4 + 2] = Math.min(255, b * 255 * shade); map[k * 4 + 3] = 255;
  }
  return { out: { ground, tint, map, height }, transfer: [ground.buffer, tint.buffer, map.buffer, height.buffer] };
}

export function runJob(m) {
  const t0 = performance.now();
  const { out, transfer } = m.type === 'chunk' ? buildChunk(m) : buildField(m);
  out.ms = performance.now() - t0;
  return { out, transfer };
}
