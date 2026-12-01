// Heightfield beach simulation:
//  - water: shallow-water "virtual pipes" model (Mei et al. 2007) with an oscillating sea boundary (tide + waves)
//  - sand: moisture-dependent angle of repose (wet sand holds steep walls, dry/submerged sand slumps)
//  - erosion: flowing water picks up sand, carries it and drops it where it slows down

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Beach {
  constructor(N = 160, size = 28) {
    this.N = N; this.size = size; this.dx = size / N;
    const C = N * N;
    const F = () => new Float32Array(C);
    this.H = F(); this.W = F(); this.M = F(); this.S = F(); this.S2 = F();
    this.fL = F(); this.fR = F(); this.fT = F(); this.fB = F();
    this.u = F(); this.v = F(); this.D = F(); this.H0 = F(); this.K = F(); this.K2 = F();
    this.lock = new Uint8Array(C);
    this.prot = new Uint8Array(C); // cells held by an intact moulded piece
    this.g = 9.8;
    this.sea = 0;        // mean sea level
    this.tide = 0;       // extra level (flood event)
    this.waveAmp = 0.32;
    this.wavePeriod = 6.5;
    this.t = 0;
    this.init();
  }

  // world coords: x in [-size/2, size/2], z in [-size/2 (land), size/2 (sea)]
  profile(x, z) {
    const zn = (z + this.size / 2) / this.size;
    const ramp = Math.min(1, Math.max(0, (zn - 0.22) / 0.58));
    let h = 1.6 - 2.1 * (ramp * ramp * 0.35 + ramp * 0.65) - 1.5 * smooth(0.78, 1.0, zn) + 0.4 * smooth(0.22, 0.0, zn);
    const edge = smooth(0, 0.15, Math.min(0.5 - Math.abs(x / this.size), zn + 0.0)) ;
    h += edge * (0.18 * Math.sin(x * 0.45 + 1.3) * Math.cos(z * 0.31) + 0.08 * Math.sin(x * 1.1 - z * 0.7));
    return h;
  }

  init() {
    const { N, dx, size } = this;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, x = -size / 2 + (i + 0.5) * dx, z = -size / 2 + (j + 0.5) * dx;
      this.H[k] = this.H0[k] = this.profile(x, z);
      this.W[k] = Math.max(0, this.sea - this.H[k]);
      this.M[k] = this.H[k] < this.sea + 0.4 ? 1 : 0;
      const b = 7;
      this.lock[k] = (i < b || i >= N - b || j < b || j >= N - 3) ? 1 : 0;
    }
  }

  idx(x, z) { // world -> cell (float)
    return [(x + this.size / 2) / this.dx - 0.5, (z + this.size / 2) / this.dx - 0.5];
  }

  heightAt(x, z, withWater = false) {
    const { N } = this;
    let [fi, fj] = this.idx(x, z);
    fi = Math.min(N - 1.001, Math.max(0, fi)); fj = Math.min(N - 1.001, Math.max(0, fj));
    const i = fi | 0, j = fj | 0, a = fi - i, b = fj - j, k = j * N + i;
    const s = (q) => this.H[q] + (withWater ? this.W[q] : 0);
    return (s(k) * (1 - a) + s(k + 1) * a) * (1 - b) + (s(k + N) * (1 - a) + s(k + N + 1) * a) * b;
  }

  seaLevelAt(x) {
    const p = (this.t / this.wavePeriod + x * 0.012) % 1;
    const pulse = Math.pow(Math.max(0, Math.sin(p * Math.PI * 2)), 3);
    return this.sea + this.tide + this.waveAmp * (pulse - 0.25);
  }

  step(dt) {
    this.t += dt;
    this._water(dt);
    this._erosion(dt);
    this._slump(dt);
  }

  _water(dt) {
    const { N, H, W, fL, fR, fT, fB, u, v, dx, g, size } = this;
    // sea boundary
    for (let j = N - 3; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i;
      W[k] = Math.max(0, this.seaLevelAt(-size / 2 + (i + 0.5) * dx) - H[k]);
    }
    const c = dt * g * dx, damp = 0.9995, area = dx * dx;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, h = H[k] + W[k];
      let l = i > 0 ? Math.max(0, fL[k] * damp + c * (h - H[k - 1] - W[k - 1])) : 0;
      let r = i < N - 1 ? Math.max(0, fR[k] * damp + c * (h - H[k + 1] - W[k + 1])) : 0;
      let t = j > 0 ? Math.max(0, fT[k] * damp + c * (h - H[k - N] - W[k - N])) : 0;
      let b = j < N - 1 ? Math.max(0, fB[k] * damp + c * (h - H[k + N] - W[k + N])) : 0;
      const sum = (l + r + t + b) * dt;
      if (sum > 0) { const K = Math.min(1, W[k] * area / sum); l *= K; r *= K; t *= K; b *= K; }
      fL[k] = l; fR[k] = r; fT[k] = t; fB[k] = b;
    }
    const D = this.D;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i;
      const inL = i > 0 ? fR[k - 1] : 0, inR = i < N - 1 ? fL[k + 1] : 0;
      const inT = j > 0 ? fB[k - N] : 0, inB = j < N - 1 ? fT[k + N] : 0;
      const dV = dt * (inL + inR + inT + inB - fL[k] - fR[k] - fT[k] - fB[k]);
      const w0 = W[k];
      W[k] = Math.max(0, w0 + dV / area);
      const d = Math.max(0.03, (w0 + W[k]) * 0.5);
      D[k] = d;
      u[k] = (inL - fL[k] + fR[k] - inR) * 0.5 / (dx * d);
      v[k] = (inT - fT[k] + fB[k] - inB) * 0.5 / (dx * d);
    }
  }

  _erosion(dt) {
    const { N, H, W, S, S2, u, v, M, lock, dx } = this;
    const lvl = this.sea + this.tide;
    for (let k = 0; k < N * N; k++) {
      const w = W[k];
      if (w > 0.015) M[k] = 1;
      else M[k] = Math.max(0.7 * smooth(lvl + 0.5, lvl + 0.08, H[k]), M[k] - dt / 100);
      if (lock[k] || this.prot[k]) { S[k] = 0; continue; }
      if (w < 0.004) { H[k] += S[k]; S[k] = 0; continue; }
      const sp = Math.min(4, Math.hypot(u[k], v[k]));
      const cap = 0.012 * sp * Math.min(1, w * 3);
      if (S[k] < cap) { const e = Math.min((cap - S[k]) * 1.5 * dt, 0.02); H[k] -= e; S[k] += e; }
      else { const d = (S[k] - cap) * 2.0 * dt; H[k] += d; S[k] -= d; }
    }
    // advect sediment
    const s = dt / dx;
    for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
      const k = j * N + i;
      let x = i - u[k] * s, y = j - v[k] * s;
      x = Math.min(N - 1.001, Math.max(0, x)); y = Math.min(N - 1.001, Math.max(0, y));
      const xi = x | 0, yi = y | 0, a = x - xi, b = y - yi, q = yi * N + xi;
      S2[k] = (S[q] * (1 - a) + S[q + 1] * a) * (1 - b) + (S[q + N] * (1 - a) + S[q + N + 1] * a) * b;
    }
    S.set(S2);
  }

  _soak(dt) {
    // saturation: sand touching water soaks up, and it spreads slowly into structures
    const { N, W, K, K2 } = this;
    for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
      const k = j * N + i;
      const touch = W[k] > 0.03 || W[k - 1] > 0.03 || W[k + 1] > 0.03 || W[k - N] > 0.03 || W[k + N] > 0.03;
      let s = K[k];
      if (touch) s = Math.min(1, s + dt * 0.8);
      const kn = Math.max(K[k - 1], K[k + 1], K[k - N], K[k + N]) * 0.97;
      if (kn > s) s += (kn - s) * dt * 0.7;
      else if (!touch) s = Math.max(0, s - dt / 40);
      K2[k] = s;
    }
    K.set(K2);
  }

  _slump(dt) {
    this._soak(dt);
    const { N, H, W, M, K, lock, dx } = this;
    const delta = this.S2; // reuse buffer
    delta.fill(0);
    for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
      const k = j * N + i;
      if (lock[k] || this.prot[k]) continue;
      const ownSub = W[k] > 0.04;
      const tanDry = (0.95 + 5.5 * M[k] * M[k]) * (1 - K[k]) + 0.6 * K[k];
      const h = H[k];
      for (let n = 0; n < 4; n++) {
        const q = n === 0 ? k - 1 : n === 1 ? k + 1 : n === 2 ? k - N : k + N;
        // sand touching moving water loses its grip (waves undercut the walls)
        const sub = ownSub || W[q] > 0.04;
        const maxD = (sub ? 0.6 : tanDry) * dx;
        const d = h - H[q] - maxD;
        if (d > 0) { const m = d * (sub ? 0.05 : K[k] > 0.3 ? 0.03 : 0.12); delta[k] -= m; delta[q] += m; }
      }
    }
    for (let k = 0; k < N * N; k++) if (!lock[k]) H[k] += delta[k];
  }

  // ---------- tools ----------
  _brush(x, z, R, fn) {
    const { N, dx, lock } = this;
    const [ci, cj] = this.idx(x, z);
    const r = Math.ceil(R / dx);
    for (let j = Math.max(1, Math.floor(cj - r)); j <= Math.min(N - 2, Math.ceil(cj + r)); j++)
      for (let i = Math.max(1, Math.floor(ci - r)); i <= Math.min(N - 2, Math.ceil(ci + r)); i++) {
        const k = j * N + i;
        if (lock[k]) continue;
        const d = Math.hypot(i - ci, j - cj) * dx;
        if (d < R) fn(k, d / R, i, j, Math.atan2(j - cj, i - ci));
      }
  }

  dig(x, z, dt, R = 0.7) { let got = 0; this._brush(x, z, R, (k, t) => { const a = 2.2 * dt * (1 - t * t); this.H[k] -= a; got += a; this.M[k] = Math.max(this.M[k], 0.8); }); return got; }
  raise(x, z, dt, R = 0.7) { this._brush(x, z, R, (k, t) => { this.H[k] += 2.0 * dt * (1 - t * t); this.M[k] = 1; }); }
  smoothAt(x, z, dt, R = 0.9) {
    const { H, N } = this;
    this._brush(x, z, R, (k, t) => {
      const avg = (H[k - 1] + H[k + 1] + H[k - N] + H[k + N] + H[k]) / 5;
      H[k] += (avg - H[k]) * Math.min(1, 8 * dt) * (1 - t);
    });
  }
  pour(x, z, dt, R = 0.5) { this._brush(x, z, R, (k, t) => { this.W[k] += 3.0 * dt * (1 - t); }); }

  footprintBase(x, z, R) {
    let s = 0, n = 0;
    this._brush(x, z, R, (k) => { s += this.H[k]; n++; });
    return n ? s / n : this.heightAt(x, z);
  }

  tower(x, z, R = 1.0, tall = 2.0) {
    const base = this.footprintBase(x, z, R);
    const top = base + tall;
    this._brush(x, z, R, (k, t, i, j, ang) => {
      let h = top - t * 0.22;
      if (t > 0.55 && Math.sin(ang * 4) > 0.0) h -= 0.38;   // battlements
      if (t < 0.35) h -= 0.08;                             // shallow dip on top
      if (h > this.H[k]) this.H[k] = h;
      this.M[k] = 1;
    });
    return top;
  }

  beginStroke() { this.Hsnap = this.H.slice(); }
  wall(x, z, along, Rw = 0.34, tall = 0.95) {
    const snap = this.Hsnap || this.H;
    let base = 0, n = 0;
    this._brush(x, z, Rw, (k) => { base += snap[k]; n++; });
    base = n ? base / n : 0;
    const notch = (along % 0.7) < 0.32;
    this._brush(x, z, Rw, (k, t) => {
      let h = base + tall - t * 0.12;
      if (notch && t > 0.0) h -= 0.25;
      if (h > this.H[k]) this.H[k] = h;
      this.M[k] = 1;
    });
  }

  waterVolume() { let s = 0; for (let k = 0; k < this.N * this.N; k++) s += this.W[k]; return s * this.dx * this.dx; }
}
