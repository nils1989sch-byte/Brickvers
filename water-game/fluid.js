// 2D particle fluid (Clavet et al. 2005, "Particle-based Viscoelastic Fluid Simulation")
// double-density relaxation + XSPH velocity smoothing, collisions against capsule segments.

export class Fluid {
  constructor(max = 1600) {
    this.max = max;
    this.n = 0;
    this.x = new Float32Array(max);
    this.y = new Float32Array(max);
    this.px = new Float32Array(max);
    this.py = new Float32Array(max);
    this.vx = new Float32Array(max);
    this.vy = new Float32Array(max);
    this.rho = new Float32Array(max);
    this.rhoN = new Float32Array(max);
    this.P = new Float32Array(max);
    this.PN = new Float32Array(max);
    this.dvx = new Float32Array(max);
    this.dvy = new Float32Array(max);

    this.h = 0.42;          // interaction radius
    this.rho0 = 2.6;        // rest density
    this.k = 90;            // stiffness
    this.kNear = 260;       // near stiffness (anti-clustering)
    this.xsph = 0.14;       // velocity smoothing (viscosity)
    this.gx = 0;
    this.gy = -14;
    this.pr = 0.09;         // particle collision radius
    this.maxV = 14;

    this.segments = [];     // {ax, ay, bx, by, r}

    this.minX = -4; this.minY = -6; this.maxX = 20; this.maxY = 16;
    this.cols = Math.ceil((this.maxX - this.minX) / this.h);
    this.rows = Math.ceil((this.maxY - this.minY) / this.h);
    const cells = this.cols * this.rows;
    this.cellStart = new Int32Array(cells + 1);
    this.cellOf = new Int32Array(max);
    this.sorted = new Int32Array(max);
    this.maxPairs = max * 40;
    this.pi = new Int32Array(this.maxPairs);
    this.pj = new Int32Array(this.maxPairs);
    this.np = 0;
  }

  add(x, y, vx = 0, vy = 0) {
    if (this.n >= this.max) return -1;
    const i = this.n++;
    this.x[i] = x; this.y[i] = y; this.vx[i] = vx; this.vy[i] = vy;
    return i;
  }

  remove(i) {
    const l = --this.n;
    if (i !== l) {
      this.x[i] = this.x[l]; this.y[i] = this.y[l];
      this.vx[i] = this.vx[l]; this.vy[i] = this.vy[l];
    }
  }

  clear() { this.n = 0; }

  _grid() {
    const { n, x, y, h, cols, rows, minX, minY, cellStart, cellOf, sorted } = this;
    cellStart.fill(0);
    for (let i = 0; i < n; i++) {
      let cx = ((x[i] - minX) / h) | 0, cy = ((y[i] - minY) / h) | 0;
      cx = cx < 0 ? 0 : cx >= cols ? cols - 1 : cx;
      cy = cy < 0 ? 0 : cy >= rows ? rows - 1 : cy;
      const c = cy * cols + cx;
      cellOf[i] = c;
      cellStart[c + 1]++;
    }
    for (let c = 0; c < cols * rows; c++) cellStart[c + 1] += cellStart[c];
    const fill = this._fill || (this._fill = new Int32Array(cols * rows));
    fill.set(cellStart.subarray(0, cols * rows));
    for (let i = 0; i < n; i++) sorted[fill[cellOf[i]]++] = i;
  }

  _pairs() {
    const { n, x, y, h, cols, rows, cellStart, cellOf, sorted, pi, pj, maxPairs } = this;
    const h2 = h * h;
    let np = 0;
    for (let i = 0; i < n && np < maxPairs; i++) {
      const c = cellOf[i];
      const cx = c % cols, cy = (c / cols) | 0;
      const xi = x[i], yi = y[i];
      for (let oy = -1; oy <= 1; oy++) {
        const yy = cy + oy;
        if (yy < 0 || yy >= rows) continue;
        for (let ox = -1; ox <= 1; ox++) {
          const xx = cx + ox;
          if (xx < 0 || xx >= cols) continue;
          const cc = yy * cols + xx;
          for (let k = cellStart[cc], e = cellStart[cc + 1]; k < e; k++) {
            const j = sorted[k];
            if (j <= i) continue;
            const dx = x[j] - xi, dy = y[j] - yi;
            if (dx * dx + dy * dy < h2 && np < maxPairs) { pi[np] = i; pj[np] = j; np++; }
          }
        }
      }
    }
    this.np = np;
  }

  step(dt) {
    const { x, y, px, py, vx, vy, rho, rhoN, P, PN, pi, pj, h } = this;
    const n = this.n;
    const maxV = this.maxV, maxV2 = maxV * maxV;

    // gravity + predict
    for (let i = 0; i < n; i++) {
      vx[i] += this.gx * dt; vy[i] += this.gy * dt;
      const s2 = vx[i] * vx[i] + vy[i] * vy[i];
      if (s2 > maxV2) { const s = maxV / Math.sqrt(s2); vx[i] *= s; vy[i] *= s; }
      px[i] = x[i]; py[i] = y[i];
      x[i] += vx[i] * dt; y[i] += vy[i] * dt;
    }

    this._grid();
    this._pairs();
    const np = this.np;

    // densities
    rho.fill(0, 0, n); rhoN.fill(0, 0, n);
    for (let p = 0; p < np; p++) {
      const i = pi[p], j = pj[p];
      const dx = x[j] - x[i], dy = y[j] - y[i];
      const q = 1 - Math.sqrt(dx * dx + dy * dy) / h;
      if (q <= 0) continue;
      const q2 = q * q, q3 = q2 * q;
      rho[i] += q2; rho[j] += q2; rhoN[i] += q3; rhoN[j] += q3;
    }
    for (let i = 0; i < n; i++) {
      let p = this.k * (rho[i] - this.rho0);
      if (p < 0) p *= 0.3; // mild cohesion only
      P[i] = p; PN[i] = this.kNear * rhoN[i];
    }

    // relaxation
    const dt2 = dt * dt;
    for (let p = 0; p < np; p++) {
      const i = pi[p], j = pj[p];
      let dx = x[j] - x[i], dy = y[j] - y[i];
      let r = Math.sqrt(dx * dx + dy * dy);
      if (r < 1e-6) { dx = (Math.random() - 0.5) * 1e-3; dy = 1e-3; r = Math.hypot(dx, dy); }
      const q = 1 - r / h;
      if (q <= 0) continue;
      const D = dt2 * ((P[i] + P[j]) * q + (PN[i] + PN[j]) * q * q) * 0.25 / r;
      const ddx = D * dx, ddy = D * dy;
      x[i] -= ddx; y[i] -= ddy; x[j] += ddx; y[j] += ddy;
    }

    this.collide();

    // velocities
    const inv = 1 / dt;
    for (let i = 0; i < n; i++) {
      vx[i] = (x[i] - px[i]) * inv; vy[i] = (y[i] - py[i]) * inv;
    }

    // XSPH smoothing
    if (this.xsph > 0) {
      const { dvx, dvy } = this;
      dvx.fill(0, 0, n); dvy.fill(0, 0, n);
      for (let p = 0; p < np; p++) {
        const i = pi[p], j = pj[p];
        const dx = x[j] - x[i], dy = y[j] - y[i];
        const q = 1 - Math.sqrt(dx * dx + dy * dy) / h;
        if (q <= 0) continue;
        const w = q * q;
        const ux = (vx[j] - vx[i]) * w, uy = (vy[j] - vy[i]) * w;
        dvx[i] += ux; dvy[i] += uy; dvx[j] -= ux; dvy[j] -= uy;
      }
      const c = this.xsph;
      for (let i = 0; i < n; i++) { vx[i] += c * dvx[i]; vy[i] += c * dvy[i]; }
    }
  }

  collide() {
    const { x, y, segments, pr } = this;
    const n = this.n;
    for (let s = 0; s < segments.length; s++) {
      const sg = segments[s];
      const ax = sg.ax, ay = sg.ay, ex = sg.bx - ax, ey = sg.by - ay;
      const len2 = ex * ex + ey * ey || 1e-9;
      const R = sg.r + pr, R2 = R * R;
      const minx = Math.min(ax, sg.bx) - R, maxx = Math.max(ax, sg.bx) + R;
      const miny = Math.min(ay, sg.by) - R, maxy = Math.max(ay, sg.by) + R;
      for (let i = 0; i < n; i++) {
        const xi = x[i], yi = y[i];
        if (xi < minx || xi > maxx || yi < miny || yi > maxy) continue;
        let t = ((xi - ax) * ex + (yi - ay) * ey) / len2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const cx = ax + ex * t, cy = ay + ey * t;
        const dx = xi - cx, dy = yi - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 < R2) {
          const d = Math.sqrt(d2);
          let nx, ny;
          if (d > 1e-6) { nx = dx / d; ny = dy / d; } else { nx = -ey; ny = ex; const l = Math.hypot(nx, ny); nx /= l; ny /= l; }
          x[i] = cx + nx * R; y[i] = cy + ny * R;
          // a touch of friction: pull previous position along tangent
          const tx = -ny, ty = nx;
          const vt = (x[i] - this.px[i]) * tx + (y[i] - this.py[i]) * ty;
          this.px[i] += tx * vt * 0.04; this.py[i] += ty * vt * 0.04;
        }
      }
    }
  }
}
