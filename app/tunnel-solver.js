const G = 1.4, G1 = 0.4;

export class Tunnel {
  constructor(nx, ny, mach) {
    this.nx = nx; this.ny = ny;
    const n = nx * ny;
    this.r = new Float32Array(n); this.u = new Float32Array(n); this.v = new Float32Array(n); this.p = new Float32Array(n);
    this.d = [0, 1, 2, 3].map(() => new Float32Array(n));
    this.solid = new Uint8Array(n); this.wx = new Float32Array(4 * n); this.wy = new Float32Array(4 * n);
    this.sx = [0, 1, 2, 3].map(() => new Float32Array(n)); this.sy = [0, 1, 2, 3].map(() => new Float32Array(n));
    this.f = new Float64Array(4); this.L = new Float64Array(4); this.R = new Float64Array(4);
    this.reset(mach);
  }

  reset(mach) {
    this.mach = mach;
    this.r.fill(1); this.u.fill(mach); this.v.fill(0); this.p.fill(1 / G);
    for (let i = 0; i < this.solid.length; i++) if (this.solid[i]) this.u[i] = 0;
    this.steps = 0;
  }

  shape(inside, normal) {
    const { nx, ny, solid } = this;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i, now = inside(i + 0.5, j + 0.5) ? 1 : 0;
      if (solid[k] && !now) { this.r[k] = 1; this.u[k] = this.mach; this.v[k] = 0; this.p[k] = 1 / G; }
      solid[k] = now;
    }
    this.walls();
    if (normal) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      if (!solid[k]) continue;
      [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([a, b], c) => { [this.wx[4 * k + c], this.wy[4 * k + c]] = normal(i + 0.5, j + 0.5, a, b); });
    }
  }

  walls() {
    const { nx, ny, solid } = this;
    let a = Float32Array.from(solid), b = new Float32Array(a.length);
    for (let pass = 0; pass < 4; pass++) {
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        let sum = 0;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          const x = Math.min(Math.max(i + di, 0), nx - 1), y = Math.min(Math.max(j + dj, 0), ny - 1);
          sum += a[y * nx + x] * (di ? 1 : 2) * (dj ? 1 : 2);
        }
        b[j * nx + i] = sum / 16;
      }
      [a, b] = [b, a];
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i, gx = a[j * nx + Math.min(i + 1, nx - 1)] - a[j * nx + Math.max(i - 1, 0)], gy = a[Math.min(j + 1, ny - 1) * nx + i] - a[Math.max(j - 1, 0) * nx + i];
      const g = Math.hypot(gx, gy);
      for (let c = 0; c < 4; c++) { this.wx[4 * k + c] = g > 1e-5 ? gx / g : 1; this.wy[4 * k + c] = g > 1e-5 ? gy / g : 0; }
    }
  }

  flux(L, R, f) {
    const rl = L[0], ul = L[1], vl = L[2], pl = L[3], rr = R[0], ur = R[1], vr = R[2], pr = R[3];
    const cl = Math.sqrt(G * pl / rl), cr = Math.sqrt(G * pr / rr);
    const a = Math.min(ul - cl, ur - cr), b = Math.max(ul + cl, ur + cr);
    const el = pl / G1 + 0.5 * rl * (ul * ul + vl * vl), er = pr / G1 + 0.5 * rr * (ur * ur + vr * vr);
    if (a >= 0) { f[0] = rl * ul; f[1] = rl * ul * ul + pl; f[2] = rl * ul * vl; f[3] = ul * (el + pl); return; }
    if (b <= 0) { f[0] = rr * ur; f[1] = rr * ur * ur + pr; f[2] = rr * ur * vr; f[3] = ur * (er + pr); return; }
    const w = 1 / (b - a), ab = a * b;
    f[0] = (b * rl * ul - a * rr * ur + ab * (rr - rl)) * w;
    f[1] = (b * (rl * ul * ul + pl) - a * (rr * ur * ur + pr) + ab * (rr * ur - rl * ul)) * w;
    f[2] = (b * rl * ul * vl - a * rr * ur * vr + ab * (rr * vr - rl * vl)) * w;
    f[3] = (b * ul * (el + pl) - a * ur * (er + pr) + ab * (er - el)) * w;
  }

  step(cfl = 0.42) {
    const { nx, ny, r, u, v, p, d, solid, sx, sy, wx, wy, f, L, R } = this, q = [r, u, v, p];
    let fast = 0;
    for (let k = 0; k < r.length; k++) if (!solid[k]) { const s = Math.abs(u[k]) + Math.abs(v[k]) + 1.42 * Math.sqrt(G * p[k] / r[k]); if (s > fast) fast = s; }
    const h = cfl * 1.4 / fast;
    for (let c = 0; c < 4; c++) {
      const a = q[c], X = sx[c], Y = sy[c];
      d[c].fill(0);
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const k = j * nx + i;
        X[k] = 0; Y[k] = 0;
        if (solid[k]) continue;
        if (i > 0 && i < nx - 1 && !solid[k - 1] && !solid[k + 1]) { const m = a[k] - a[k - 1], n = a[k + 1] - a[k]; if (m * n > 0) X[k] = 2 * m * n / (m + n) * 0.5; }
        if (j > 0 && j < ny - 1 && !solid[k - nx] && !solid[k + nx]) { const m = a[k] - a[k - nx], n = a[k + nx] - a[k]; if (m * n > 0) Y[k] = 2 * m * n / (m + n) * 0.5; }
      }
    }
    const half = h / 2;
    const pred = this.pred || (this.pred = [0, 1, 2, 3].map(() => new Float32Array(nx * ny)));
    for (let k = 0; k < r.length; k++) {
      if (solid[k]) continue;
      const ux = 2 * sx[1][k], vx = 2 * sx[2][k], uy = 2 * sy[1][k], vy = 2 * sy[2][k], px = 2 * sx[3][k], py = 2 * sy[3][k], div = ux + vy;
      pred[0][k] = -half * (u[k] * 2 * sx[0][k] + v[k] * 2 * sy[0][k] + r[k] * div);
      pred[1][k] = -half * (u[k] * ux + v[k] * uy + px / r[k]);
      pred[2][k] = -half * (u[k] * vx + v[k] * vy + py / r[k]);
      pred[3][k] = -half * (u[k] * px + v[k] * py + G * p[k] * div);
    }
    const load = (T, k, s, slope) => {
      T[0] = Math.max(r[k] + pred[0][k] + s * slope[0][k], 0.02); T[1] = u[k] + pred[1][k] + s * slope[1][k];
      T[2] = v[k] + pred[2][k] + s * slope[2][k]; T[3] = Math.max(p[k] + pred[3][k] + s * slope[3][k], 0.01);
    };
    const wall = (F, cell, vertical, up) => {
      const k = 4 * cell + (vertical ? 2 : 0) + (up ? 1 : 0);
      const n = F[1] * wx[k] + F[2] * wy[k], c = Math.sqrt(G * F[3] / F[0]);
      const pw = n > 0 ? F[3] + F[0] * n * (0.6 * n + Math.sqrt(0.36 * n * n + c * c)) : F[3] * Math.max(1 + 0.2 * n / c, 0.05) ** 7;
      const a = F[1] - n * wx[k], b = F[2] - n * wy[k], m = F[0] * (vertical ? b : a);
      f[0] = m; f[1] = m * (vertical ? b : a) + pw; f[2] = m * (vertical ? a : b); f[3] = (vertical ? b : a) * (pw / G1 + pw + 0.5 * F[0] * (a * a + b * b));
    };
    const swap = T => { const t = T[1]; T[1] = T[2]; T[2] = t; };
    for (let j = 0; j < ny; j++) for (let i = 0; i <= nx; i++) {
      const b = j * nx + i, a = b - 1, sa = i > 0 && solid[a], sb = i < nx && solid[b];
      if ((sa || i === 0) && (sb || i === nx) || (sa && sb)) continue;
      if (i === 0) { L[0] = 1; L[1] = this.mach; L[2] = 0; L[3] = 1 / G; } else if (!sa) load(L, a, 1, sx);
      if (i === nx) R.set(L); else if (!sb) load(R, b, -1, sx);
      if (sa) wall(R, a, false, true); else if (sb) wall(L, b, false, false); else this.flux(L, R, f);
      if (i > 0 && !sa) { d[0][a] -= f[0]; d[1][a] -= f[1]; d[2][a] -= f[2]; d[3][a] -= f[3]; }
      if (i < nx && !sb) { d[0][b] += f[0]; d[1][b] += f[1]; d[2][b] += f[2]; d[3][b] += f[3]; }
    }
    for (let j = 0; j <= ny; j++) for (let i = 0; i < nx; i++) {
      const b = j * nx + i, a = b - nx, sa = j > 0 && solid[a], sb = j < ny && solid[b];
      if ((sa || j === 0) && (sb || j === ny) || (sa && sb)) continue;
      if (j > 0 && !sa) load(L, a, 1, sy);
      if (j < ny && !sb) load(R, b, -1, sy);
      if (j === 0) L.set(R); if (j === ny) R.set(L);
      if (sa) wall(R, a, true, true); else if (sb) wall(L, b, true, false); else { swap(L); swap(R); this.flux(L, R, f); }
      if (j > 0 && !sa) { d[0][a] -= f[0]; d[2][a] -= f[1]; d[1][a] -= f[2]; d[3][a] -= f[3]; }
      if (j < ny && !sb) { d[0][b] += f[0]; d[2][b] += f[1]; d[1][b] += f[2]; d[3][b] += f[3]; }
    }
    for (let k = 0; k < r.length; k++) {
      if (solid[k]) continue;
      const r0 = r[k], e = p[k] / G1 + 0.5 * r0 * (u[k] * u[k] + v[k] * v[k]) + h * d[3][k];
      const n = Math.max(r0 + h * d[0][k], 0.02), a = (r0 * u[k] + h * d[1][k]) / n, b = (r0 * v[k] + h * d[2][k]) / n;
      r[k] = n; u[k] = a; v[k] = b; p[k] = Math.max((e - 0.5 * n * (a * a + b * b)) * G1, 0.01);
      if (!(p[k] < 1e4)) { r[k] = 1; u[k] = this.mach; v[k] = 0; p[k] = 1 / G; }
    }
    this.steps++;
  }

  machAt(k) { return Math.hypot(this.u[k], this.v[k]) / Math.sqrt(G * this.p[k] / this.r[k]); }
}

export function polygons(list) {
  const edges = [];
  for (const p of list) {
    let area = 0;
    p.forEach(([x, y], i) => { const [a, b] = p[(i + 1) % p.length]; area += x * b - a * y; });
    p.forEach(([x, y], i) => {
      const [a, b] = p[(i + 1) % p.length], n = Math.hypot(a - x, b - y), s = area > 0 ? 1 : -1;
      if (n > 1e-9) edges.push([x, y, a - x, b - y, n, -s * (b - y) / n, s * (a - x) / n]);
    });
  }
  const inside = (x, y) => list.some(p => {
    let hit = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) hit = !hit;
    return hit;
  });
  const normal = (x, y, a, b) => {
    let best = 1e9, out = [-a, -b];
    for (const [px, py, dx, dy, n, nx, ny] of edges) {
      if (nx * a + ny * b > -1e-3) continue;
      const t = Math.min(Math.max(((x - px) * dx + (y - py) * dy) / (n * n), 0), 1), d = Math.hypot(x - px - t * dx, y - py - t * dy);
      if (d < best - 1e-6) { best = d; out = [nx, ny]; }
    }
    return out;
  };
  return { inside, normal };
}
