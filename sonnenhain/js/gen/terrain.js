// TerrainGenerator: the single source of truth for the infinite world.
// Everything here is a pure function of (seed, x, z): the same coordinates always give
// the same height, biome, colours and object placement, on any thread.
import { Simplex, makeSpline, clamp, lerp, smoothstep } from './simplex.js';
import { SITE_CELL, SITE_INFO, proposeSite } from './sites.js';
import { BIOMES, MOUNTAIN, climateWeights } from './biomes.js';

export const SEA = -3.0;
export const VILLAGE = { x: 0, z: -112, r: 44, h: 0 };
export const SPAWN = { x: 8, z: 30 };
const NB = BIOMES.length;

// ---------- hand-placed layout around the village ----------
export function streamZ(x) { return -50 + 7 * Math.sin(x * 0.021) + 4 * Math.sin(x * 0.053 + 1.0); }
export function riverMask(x) { return 1 - smoothstep(520, 820, Math.abs(x)); }

const PATHS = [
  [[14, 150], [12, 90], [6, 52], [-2, 18], [2, -20], [0, -40], [0, -60], [0, -68], [0, -90], [0, -108]],
  [[-2, 18], [24, 10], [55, 2], [88, -14], [128, -18], [170, -8], [230, 10]],
  [[2, -20], [-30, -12], [-70, 4], [-112, 26], [-150, 40], [-210, 70]],
  [[-26, -100], [-18, -124], [0, -132], [18, -124], [26, -100], [12, -92], [0, -108], [-12, -92], [-26, -100]],
];
const PATH_SEGS = (() => {
  const segs = [];
  for (const p of PATHS) {
    const pts = [];
    for (let i = 0; i < p.length - 1; i++) {
      const [ax, az] = p[i], [bx, bz] = p[i + 1];
      const steps = Math.max(2, Math.ceil(Math.hypot(bx - ax, bz - az) / 3));
      const p0 = p[Math.max(0, i - 1)], p3 = p[Math.min(p.length - 1, i + 2)];
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        const cr = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
        const x = cr(p0[0], ax, bx, p3[0]), z = cr(p0[1], az, bz, p3[1]);
        pts.push([x + Math.sin(x * 0.23 + z * 0.11) * 0.9, z]);
      }
    }
    pts.push(p[p.length - 1]);
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
      segs.push({ ax, az, bx, bz, minx: Math.min(ax, bx), maxx: Math.max(ax, bx), minz: Math.min(az, bz), maxz: Math.max(az, bz) });
    }
  }
  return segs;
})();
const PATH_BOX = PATH_SEGS.reduce((b, s) => [Math.min(b[0], s.minx), Math.min(b[1], s.minz), Math.max(b[2], s.maxx), Math.max(b[3], s.maxz)], [1e9, 1e9, -1e9, -1e9]);

export function pathDist(x, z, maxD = 12) {
  if (x < PATH_BOX[0] - maxD || x > PATH_BOX[2] + maxD || z < PATH_BOX[1] - maxD || z > PATH_BOX[3] + maxD) return 1e9;
  let best = maxD * maxD;
  for (let i = 0; i < PATH_SEGS.length; i++) {
    const s = PATH_SEGS[i];
    if (x < s.minx - maxD || x > s.maxx + maxD || z < s.minz - maxD || z > s.maxz + maxD) continue;
    const dx = s.bx - s.ax, dz = s.bz - s.az;
    let t = ((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const px = s.ax + dx * t - x, pz = s.az + dz * t - z;
    const d = px * px + pz * pz;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

// ---------- generator ----------
export class TerrainGenerator {
  constructor(seed = 1337) {
    this.seed = seed;
    this.nCont = new Simplex(seed);
    this.nTemp = new Simplex(seed + 101);
    this.nMoist = new Simplex(seed + 202);
    this.nMtn = new Simplex(seed + 303);
    this.nRelief = new Simplex(seed + 404);
    this.nRidge = new Simplex(seed + 505);
    this.nDetail = new Simplex(seed + 606);
    this.nWarp = new Simplex(seed + 707);
    // continentalness -> base elevation (spline mapping: oceans, coasts, plains, uplands)
    this.contSpline = makeSpline([[-1, -70], [-0.55, -30], [-0.35, -6], [-0.22, 1], [-0.05, 4], [0.25, 9], [0.5, 20], [0.75, 38], [1, 60]]);
    this.w = new Float32Array(NB);
    this.core = { h: 0, t: 0, m: 0, mtn: 0, w: this.w, path: 1e9, river: 1e9, rmask: 0, village: 1e9, site: 1e9 };
    VILLAGE.h = 0;
    // village plateau height: average of the unflattened terrain around it
    let s = 0;
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; s += this.raw(VILLAGE.x + Math.cos(a) * 70, VILLAGE.z + Math.sin(a) * 70); }
    this.villageH = VILLAGE.h = s / 12 + 0.6;
  }

  // climate in [0,1]; near the start everything is pulled toward the golden meadow
  climate(x, z, o) {
    const home = 1 - smoothstep(380, 1000, Math.hypot(x, z));
    // slight domain warp so biome borders meander
    const wx = x + this.nWarp.noise(x / 900, z / 900) * 260, wz = z + this.nWarp.noise(x / 900 + 50, z / 900 - 50) * 260;
    let t = 0.5 + 0.62 * this.nTemp.fbm(wx / 2600, wz / 2600, 3);
    let m = 0.5 + 0.62 * this.nMoist.fbm(wx / 2200 + 13, wz / 2200 - 7, 3);
    t = lerp(clamp(t, 0, 1), BIOMES[0].temp, home);
    m = lerp(clamp(m, 0, 1), BIOMES[0].moist, home);
    // mountain mask: own noise, plus a fixed massif north of the village (the skyline)
    let mm = smoothstep(0.58, 0.8, 0.5 + 0.5 * this.nMtn.fbm(wx / 3200 - 3, wz / 3200 + 9, 3));
    const dn = Math.hypot(x + 60, z + 980);
    mm = Math.max(mm, Math.exp(-(dn * dn) / (520 * 520)));
    mm *= smoothstep(330, 620, Math.hypot(x, z + 60));
    o.t = t; o.m = m; o.mtn = mm;
    return o;
  }

  // terrain without the hand-made features (village plateau, river, paths)
  raw(x, z, o = this.core) {
    this.climate(x, z, o);
    const w = climateWeights(o.t, o.m, o.w);
    const home = 1 - smoothstep(380, 1000, Math.hypot(x, z));
    const cont = lerp(this.nCont.fbm(x / 6000 + 3.3, z / 6000 - 1.7, 4), 0.02, home);
    let h = this.contSpline(cont);
    // per-biome relief, blended by weight
    let rel = 0;
    for (let i = 0; i < NB; i++) {
      if (w[i] < 0.01) continue;
      const r = BIOMES[i].relief;
      let v;
      if (r.dunes) {
        const d = this.nRelief.noise(x / r.scale + this.nWarp.noise(x / 300, z / 300) * 0.8, z / (r.scale * 2.6));
        v = (1 - Math.abs(d)) ** 2 * 1.4 - 0.5 + this.nRelief.fbm(x / 400, z / 400, 2) * 0.6;
      } else {
        v = this.nRelief.fbm(x / r.scale + i * 7.7, z / r.scale - i * 3.1, 5);
        v = Math.sign(v) * Math.abs(v) ** r.sharp;
      }
      rel += w[i] * r.amp * v;
    }
    // mountains: ridged noise with a power curve -> flat valleys, steep peaks
    const mm = o.mtn;
    if (mm > 0.001) {
      const rg = this.nRidge.ridged(x / 1100, z / 1100, 7);
      const peak = Math.pow(rg, 1.7) * 430 + this.nDetail.fbm(x / 160, z / 160, 3) * 14;
      h += lerp(rel, peak, smoothstep(0, 1, mm));
      h += mm * 30;
    } else h += rel;
    // fine detail everywhere
    h += this.nDetail.fbm(x / 24, z / 24, 3) * 0.55;
    o.h = h;
    return h;
  }

  // full terrain incl. village plateau, river and paths; fills o
  eval(x, z, o = this.core) {
    let h = this.raw(x, z, o);
    // megastructure foundation pad
    const st = this.siteAt(x, z);
    o.site = 1e9;
    if (st) {
      const d = Math.hypot(x - st.x, z - st.z) - st.r;
      o.site = d;
      if (d < 160) h = lerp(h, st.h, (1 - smoothstep(0, 160, d)) * st.flat);
    }
    // village plateau
    const dv = Math.hypot(x - VILLAGE.x, z - VILLAGE.z);
    o.village = dv;
    if (dv < VILLAGE.r + 30) h = lerp(h, this.villageH, 1 - smoothstep(VILLAGE.r + 2, VILLAGE.r + 28, dv));
    // paths: slightly trodden down
    const pd = pathDist(x, z);
    o.path = pd;
    if (pd < 4) h -= 0.18 * (1 - smoothstep(1.2, 3.2, pd));
    // river channel
    o.rmask = riverMask(x);
    o.river = 1e9;
    if (o.rmask > 0) {
      const sz = streamZ(x), ds = Math.abs(z - sz);
      o.river = ds;
      if (ds < 12) {
        const bank = this.bankHeight(x);
        const bed = bank - 1.9 * o.rmask;
        h = lerp(h, Math.min(h, bed), 1 - smoothstep(2.2, 7.5, ds / Math.max(0.3, o.rmask)));
      }
    }
    o.h = h;
    return h;
  }

  // validated megastructure site of the cell containing (x, z), cached
  siteAt(x, z) {
    const ci = Math.floor(x / SITE_CELL), cj = Math.floor(z / SITE_CELL);
    const key = (ci + 32768) * 65536 + (cj + 32768);
    const c = this.sites || (this.sites = new Map());
    let st = c.get(key);
    if (st === undefined) {
      st = proposeSite(this.seed, ci, cj);
      if (st) {
        const info = SITE_INFO[st.type];
        st.r = info.r * st.s; st.flat = info.flat;
        // base height: mean of the raw terrain over the footprint; reject sea, peaks, village, river
        const sc = { h: 0, t: 0, m: 0, mtn: 0, w: new Float32Array(NB) };
        let sum = this.raw(st.x, st.z, sc), mn = sum, mx = sum, n = 1;
        for (let i = 0; i < 12; i++) {
          const a = i / 12 * Math.PI * 2;
          const v = this.raw(st.x + Math.cos(a) * st.r * 0.8, st.z + Math.sin(a) * st.r * 0.8, sc);
          sum += v; n++; mn = Math.min(mn, v); mx = Math.max(mx, v);
        }
        st.h = sum / n;
        const nearVillage = Math.hypot(st.x - VILLAGE.x, st.z - VILLAGE.z) < st.r + 500;
        const nearRiver = riverMask(st.x) > 0 && Math.abs(st.z - streamZ(st.x)) < st.r + 180;
        if (!st.fixed && (mn < SEA + 3 || st.h > 140 || mx - mn > 140 || nearVillage || nearRiver)) st = null;
      }
      c.set(key, st);
    }
    return st;
  }

  bankHeight(x) {
    const sz = streamZ(x);
    let h = this.raw(x, sz, this.scratch || (this.scratch = { h: 0, t: 0, m: 0, mtn: 0, w: new Float32Array(NB) }));
    const dv = Math.hypot(x - VILLAGE.x, sz - VILLAGE.z);
    if (dv < VILLAGE.r + 30) h = lerp(h, this.villageH, 1 - smoothstep(VILLAGE.r + 2, VILLAGE.r + 28, dv));
    return h;
  }
  streamLevel(x) { return this.bankHeight(x) - 0.85 * riverMask(x); }

  height(x, z) { return this.eval(x, z, this.core); }

  // Surface attributes for meshing/vegetation, given eval() results in o and the slope
  // (1 - normal.y). Writes rgb ground colour, grass density/tint/height, flowers, dirt.
  surface(x, z, o, slope, out) {
    const w = o.w, mm = o.mtn, h = o.h;
    const n1 = 0.5 + 0.5 * this.nDetail.noise(x / 9, z / 9);
    const n2 = 0.5 + 0.5 * this.nDetail.noise(x / 37 + 5, z / 37);
    let r = 0, g = 0, b = 0, gd = 0, tr = 0, tg = 0, tb = 0, gh = 0, fl = 0;
    const acc = (bm, k) => {
      const t = n1 * 0.6 + n2 * 0.4;
      r += k * lerp(bm.ground[0], bm.ground2[0], t); g += k * lerp(bm.ground[1], bm.ground2[1], t); b += k * lerp(bm.ground[2], bm.ground2[2], t);
      gd += k * bm.grass.dens; gh += k * bm.grass.height; fl += k * bm.flowers;
      tr += k * bm.grass.tip[0]; tg += k * bm.grass.tip[1]; tb += k * bm.grass.tip[2];
    };
    const km = smoothstep(0.05, 0.6, mm);
    for (let i = 0; i < NB; i++) if (w[i] > 0.001) acc(BIOMES[i], w[i] * (1 - km));
    if (km > 0) acc(MOUNTAIN, km);
    // steep slopes become rock
    const rock = smoothstep(0.22, 0.42, slope + (n1 - 0.5) * 0.08);
    const rc = 0.36 + n2 * 0.1;
    r = lerp(r, rc, rock); g = lerp(g, rc, rock); b = lerp(b, rc * 1.06, rock);
    // snow on high, flatter ground (lower snow line in cold climates)
    const snowLine = 150 + o.t * 140;
    const snow = smoothstep(snowLine - 20, snowLine + 25, h + (n1 - 0.5) * 30) * (1 - smoothstep(0.45, 0.7, slope));
    r = lerp(r, 0.92, snow); g = lerp(g, 0.94, snow); b = lerp(b, 0.98, snow);
    // beach / shallow water
    const beach = 1 - smoothstep(SEA + 0.8, SEA + 2.6, h);
    r = lerp(r, 0.78, beach); g = lerp(g, 0.70, beach); b = lerp(b, 0.52, beach);
    // dirt paths and river banks
    const path = o.path < 4 ? 1 - smoothstep(1.0, 2.6, o.path + (n1 - 0.5) * 1.2) : 0;
    const water = o.river < 6 ? (1 - smoothstep(3.0, 4.6, o.river / Math.max(0.3, o.rmask))) * o.rmask : 0;
    const dirt = Math.max(path, water * 0.7);
    if (dirt > 0) {
      const dc = water > path ? [0.32, 0.26, 0.19] : [0.52, 0.39, 0.25];
      const k = smoothstep(0.05, 0.6, dirt);
      r = lerp(r, dc[0] * (0.9 + n1 * 0.2), k); g = lerp(g, dc[1] * (0.9 + n1 * 0.2), k); b = lerp(b, dc[2], k);
    }
    const inVillage = 1 - smoothstep(VILLAGE.r - 6, VILLAGE.r + 1, o.village);
    // trampled, dusty ground around megastructures
    const pad = o.site < 40 ? 1 - smoothstep(-20, 40, o.site + (n1 - 0.5) * 20) : 0;
    if (pad > 0) { r = lerp(r, 0.46, pad * 0.7); g = lerp(g, 0.41, pad * 0.7); b = lerp(b, 0.34, pad * 0.7); }
    // grass + flowers
    let grass = gd * (1 - rock) * (1 - snow) * (1 - beach) * (1 - dirt);
    grass *= 1 - pad * 0.75;
    grass *= lerp(1, 0.28, inVillage) * (0.75 + 0.25 * n2);
    if (h < SEA + 0.3 || o.site < -14) grass = 0;
    let flowers = fl * smoothstep(0.5, 0.72, 0.5 + 0.5 * this.nDetail.fbm(x / 34 + 40, z / 34 - 9, 3));
    if (o.path < 6) flowers += (1 - smoothstep(2.4, 6.0, o.path)) * smoothstep(1.6, 2.8, o.path) * 0.45;
    flowers *= (1 - water) * (1 - inVillage * 0.8) * (1 - path) * (1 - rock) * (1 - snow);
    flowers *= clamp(1 - w[2] * 2.2, 0, 1); // no meadow flowers creeping into the desert
    if (o.site < -14) flowers = 0; // nothing grows through the floors
    // grass base colour tints the ground under the blades
    out.r = r; out.g = g; out.b = b;
    out.grass = clamp(grass, 0, 1); out.flowers = clamp(flowers, 0, 1); out.dirt = clamp(Math.max(dirt, snow, beach), 0, 1);
    out.tr = tr; out.tg = tg; out.tb = tb; out.gh = gh;
    out.snow = snow; out.rock = rock;
    return out;
  }

  // dominant biome name (for zone banners)
  biomeName(x, z) {
    const o = { h: 0, t: 0, m: 0, mtn: 0, w: new Float32Array(NB) };
    this.eval(x, z, o);
    if (o.mtn > 0.5) return MOUNTAIN.name;
    let bi = 0; for (let i = 1; i < NB; i++) if (o.w[i] > o.w[bi]) bi = i;
    return BIOMES[bi].name;
  }
}
