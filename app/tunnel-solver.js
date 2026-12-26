const G = 1.4, G1 = 0.4;

function slopes(a, X, Y, open, nx) {
  for (let k = 0; k < a.length; k++) {
    const o = open[k];
    let x = 0, y = 0;
    if (o & 1) { const m = a[k] - a[k - 1], n = a[k + 1] - a[k]; if (m * n > 0) x = 2 * m * n / (m + n) * 0.5; }
    if (o & 2) { const m = a[k] - a[k - nx], n = a[k + nx] - a[k]; if (m * n > 0) y = 2 * m * n / (m + n) * 0.5; }
    X[k] = x; Y[k] = y;
  }
}

function sweep(tunnel, up) {
  const { nx, ny, solid, mach, wx, wy, r, u, v, p } = tunnel, [r1, u1, v1, p1] = tunnel.half, [rs, us, vs, ps] = up ? tunnel.sy : tunnel.sx, [d0, du, dv, d3] = tunnel.d;
  const n = up ? v : u, n1 = up ? v1 : u1, ns = up ? vs : us, dn = up ? dv : du, wn = up ? wy : wx;
  const s = up ? u : v, s1 = up ? u1 : v1, ss = up ? us : vs, dt = up ? du : dv, wt = up ? wx : wy;
  const gap = up ? nx : 1, side = up ? 2 : 0, rows = up ? ny + 1 : ny, columns = up ? nx : nx + 1;
  for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) {
    const b = j * nx + i, a = b - gap, first = up ? j === 0 : i === 0, last = up ? j === ny : i === nx;
    const sa = !first && solid[a] === 1, sb = !last && solid[b] === 1;
    if ((sa || first) && (sb || last) || sa && sb) continue;
    let rl = 1, nl = mach, sl = 0, pl = 1 / G, rr = 0, nr = 0, sr = 0, pr = 0, f0, f1, f2, f3;
    if (!last && !sb) { rr = Math.max(r[b] + r1[b] - rs[b], 0.02); nr = n[b] + n1[b] - ns[b]; sr = s[b] + s1[b] - ss[b]; pr = Math.max(p[b] + p1[b] - ps[b], 0.01); }
    if (!first) { if (!sa) { rl = Math.max(r[a] + r1[a] + rs[a], 0.02); nl = n[a] + n1[a] + ns[a]; sl = s[a] + s1[a] + ss[a]; pl = Math.max(p[a] + p1[a] + ps[a], 0.01); } }
    else if (up) { rl = rr; nl = nr; sl = sr; pl = pr; }
    if (last) { rr = rl; nr = nl; sr = sl; pr = pl; }
    if (sa || sb) {
      const k = 4 * (sa ? a : b) + side + (sa ? 1 : 0), R = sa ? rr : rl, N = sa ? nr : nl, S = sa ? sr : sl, P = sa ? pr : pl;
      const q = N * wn[k] + S * wt[k], c = Math.sqrt(G * P / R);
      const pw = q > 0 ? P + R * q * (0.6 * q + Math.sqrt(0.36 * q * q + c * c)) : P * Math.max(1 + 0.2 * q / c, 0.05) ** 7;
      const g = N - q * wn[k], t = S - q * wt[k];
      f0 = R * g; f1 = f0 * g + pw; f2 = f0 * t; f3 = g * (pw / G1 + pw + 0.5 * R * (g * g + t * t));
    } else {
      const cl = Math.sqrt(G * pl / rl), cr = Math.sqrt(G * pr / rr), lo = Math.min(nl - cl, nr - cr), hi = Math.max(nl + cl, nr + cr);
      const el = pl / G1 + 0.5 * rl * (nl * nl + sl * sl), er = pr / G1 + 0.5 * rr * (nr * nr + sr * sr);
      if (lo >= 0) { f0 = rl * nl; f1 = rl * nl * nl + pl; f2 = rl * nl * sl; f3 = nl * (el + pl); }
      else if (hi <= 0) { f0 = rr * nr; f1 = rr * nr * nr + pr; f2 = rr * nr * sr; f3 = nr * (er + pr); }
      else {
        const w = 1 / (hi - lo), both = lo * hi;
        f0 = (hi * rl * nl - lo * rr * nr + both * (rr - rl)) * w;
        f1 = (hi * (rl * nl * nl + pl) - lo * (rr * nr * nr + pr) + both * (rr * nr - rl * nl)) * w;
        f2 = (hi * rl * nl * sl - lo * rr * nr * sr + both * (rr * sr - rl * sl)) * w;
        f3 = (hi * nl * (el + pl) - lo * nr * (er + pr) + both * (er - el)) * w;
      }
    }
    if (!first && !sa) { d0[a] -= f0; dn[a] -= f1; dt[a] -= f2; d3[a] -= f3; }
    if (!last && !sb) { d0[b] += f0; dn[b] += f1; dt[b] += f2; d3[b] += f3; }
  }
}

export class Tunnel {
  constructor(nx, ny, mach) {
    this.nx = nx; this.ny = ny;
    const n = nx * ny;
    this.r = new Float32Array(n); this.u = new Float32Array(n); this.v = new Float32Array(n); this.p = new Float32Array(n);
    this.d = [0, 1, 2, 3].map(() => new Float32Array(n));
    this.solid = new Uint8Array(n); this.wx = new Float32Array(4 * n); this.wy = new Float32Array(4 * n);
    this.sx = [0, 1, 2, 3].map(() => new Float32Array(n)); this.sy = [0, 1, 2, 3].map(() => new Float32Array(n));
    this.half = [0, 1, 2, 3].map(() => new Float32Array(n)); this.open = new Uint8Array(n);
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

  step(cfl = 0.42) {
    const { nx, ny, r, u, v, p, d, solid, sx, sy, open } = this, count = r.length;
    let fast = 0;
    for (let k = 0; k < count; k++) if (!solid[k]) { const s = Math.abs(u[k]) + Math.abs(v[k]) + 1.42 * Math.sqrt(G * p[k] / r[k]); if (s > fast) fast = s; }
    const h = cfl * 1.4 / fast, half = h / 2;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      open[k] = solid[k] ? 0 : (i > 0 && i < nx - 1 && !solid[k - 1] && !solid[k + 1] ? 1 : 0) + (j > 0 && j < ny - 1 && !solid[k - nx] && !solid[k + nx] ? 2 : 0);
    }
    [r, u, v, p].forEach((a, c) => { d[c].fill(0); slopes(a, sx[c], sy[c], open, nx); });
    const [r1, u1, v1, p1] = this.half, [rx, uX, vX, pX] = sx, [ry, uY, vY, pY] = sy, [d0, d1, d2, d3] = d;
    for (let k = 0; k < count; k++) {
      if (solid[k]) continue;
      const ux = 2 * uX[k], vx = 2 * vX[k], uy = 2 * uY[k], vy = 2 * vY[k], px = 2 * pX[k], py = 2 * pY[k], div = ux + vy;
      r1[k] = -half * (u[k] * 2 * rx[k] + v[k] * 2 * ry[k] + r[k] * div);
      u1[k] = -half * (u[k] * ux + v[k] * uy + px / r[k]);
      v1[k] = -half * (u[k] * vx + v[k] * vy + py / r[k]);
      p1[k] = -half * (u[k] * px + v[k] * py + G * p[k] * div);
    }
    sweep(this, false); sweep(this, true);
    for (let k = 0; k < count; k++) {
      if (solid[k]) continue;
      const r0 = r[k], e = p[k] / G1 + 0.5 * r0 * (u[k] * u[k] + v[k] * v[k]) + h * d3[k];
      const n = Math.max(r0 + h * d0[k], 0.02), a = (r0 * u[k] + h * d1[k]) / n, b = (r0 * v[k] + h * d2[k]) / n;
      r[k] = n; u[k] = a; v[k] = b; p[k] = Math.max((e - 0.5 * n * (a * a + b * b)) * G1, 0.01);
      if (!(p[k] < 1e4)) { r[k] = 1; u[k] = this.mach; v[k] = 0; p[k] = 1 / G; }
    }
    this.steps++;
  }

  machAt(k) { const u = this.u[k], v = this.v[k]; return Math.sqrt((u * u + v * v) * this.r[k] / (G * this.p[k])); }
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
