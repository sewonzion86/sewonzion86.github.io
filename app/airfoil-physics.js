export function naca(m, p, t, points = 61) {
  const upper = [], lower = [];
  for (let i = 0; i < points; i++) {
    const x = (1 - Math.cos(Math.PI * i / (points - 1))) / 2;
    const half = 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
    const front = x < p, c = m === 0 ? 0 : front ? m / p ** 2 * (2 * p * x - x * x) : m / (1 - p) ** 2 * (1 - 2 * p + 2 * p * x - x * x);
    const a = Math.atan(m === 0 ? 0 : front ? 2 * m / p ** 2 * (p - x) : 2 * m / (1 - p) ** 2 * (p - x));
    upper.push([x - half * Math.sin(a), c + half * Math.cos(a)]);
    lower.push([x + half * Math.sin(a), c - half * Math.cos(a)]);
  }
  return [...lower.reverse(), ...upper.slice(1)];
}

function gauss(A, b) {
  const n = b.length;
  for (let k = 0; k < n; k++) {
    let q = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(A[i][k]) > Math.abs(A[q][k])) q = i;
    [A[k], A[q]] = [A[q], A[k]]; [b[k], b[q]] = [b[q], b[k]];
    for (let i = k + 1; i < n; i++) {
      const f = A[i][k] / A[k][k];
      if (f === 0) continue;
      for (let j = k; j < n; j++) A[i][j] -= f * A[k][j];
      b[i] -= f * b[k];
    }
  }
  for (let k = n - 1; k >= 0; k--) {
    for (let j = k + 1; j < n; j++) b[k] -= A[k][j] * b[j];
    b[k] /= A[k][k];
  }
  return b;
}

function panel(s, j, x, y) {
  const ax = x - s.ax[j], ay = y - s.ay[j], bx = x - s.bx[j], by = y - s.by[j];
  const re = 0.5 * Math.log((ax * ax + ay * ay) / (bx * bx + by * by)), im = Math.atan2(ay * bx - ax * by, ax * bx + ay * by);
  return [(s.tx[j] * re + s.ty[j] * im) / (2 * Math.PI), (s.tx[j] * im - s.ty[j] * re) / (2 * Math.PI)];
}

export function solve(contour, degrees) {
  const n = contour.length - 1, a = degrees * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
  const s = { n, ax: [], ay: [], bx: [], by: [], tx: [], ty: [], len: [], mx: [], my: [], ca, sa };
  for (let i = 0; i < n; i++) {
    const [x0, y0] = contour[i], [x1, y1] = contour[i + 1], l = Math.hypot(x1 - x0, y1 - y0);
    s.ax.push(x0); s.ay.push(y0); s.bx.push(x1); s.by.push(y1); s.len.push(l);
    s.tx.push((x1 - x0) / l); s.ty.push((y1 - y0) / l); s.mx.push((x0 + x1) / 2); s.my.push((y0 + y1) / 2);
  }
  const A = [], T = [], b = [], vortexT = [];
  for (let i = 0; i < n; i++) {
    const row = new Float64Array(n + 1), tan = new Float64Array(n);
    let gn = 0, gt = 0;
    for (let j = 0; j < n; j++) {
      let u, v, p, q;
      if (i === j) { u = -s.ty[i] / 2; v = -s.tx[i] / 2; p = -s.tx[i] / 2; q = s.ty[i] / 2; }
      else { [u, v] = panel(s, j, s.mx[i], s.my[i]); p = v; q = -u; }
      row[j] = -u * s.ty[i] - v * s.tx[i];
      tan[j] = u * s.tx[i] - v * s.ty[i];
      gn += -p * s.ty[i] - q * s.tx[i];
      gt += p * s.tx[i] - q * s.ty[i];
    }
    row[n] = gn;
    A.push(row); T.push(tan); vortexT.push(gt); b.push(ca * s.ty[i] - sa * s.tx[i]);
  }
  const kutta = new Float64Array(n + 1);
  for (let j = 0; j < n; j++) kutta[j] = T[0][j] + T[n - 1][j];
  kutta[n] = vortexT[0] + vortexT[n - 1];
  A.push(kutta);
  b.push(-(ca * s.tx[0] + sa * s.ty[0]) - (ca * s.tx[n - 1] + sa * s.ty[n - 1]));
  const x = gauss(A, b);
  s.q = x.slice(0, n); s.g = x[n]; s.cp = []; s.speed = [];
  let fx = 0, fy = 0, cm = 0;
  for (let i = 0; i < n; i++) {
    let w = ca * s.tx[i] + sa * s.ty[i] + s.g * vortexT[i];
    for (let j = 0; j < n; j++) w += T[i][j] * s.q[j];
    const cp = 1 - w * w;
    s.speed.push(w); s.cp.push(cp);
    fx += cp * s.len[i] * s.ty[i]; fy -= cp * s.len[i] * s.tx[i];
    cm += cp * s.len[i] * ((s.mx[i] - 0.25) * s.tx[i] + s.my[i] * s.ty[i]);
  }
  s.cl = fy * ca - fx * sa; s.cm = cm; s.cpMin = Math.min(...s.cp);
  return s;
}

export function velocity(s, x, y) {
  let u = s.ca, v = -s.sa;
  for (let j = 0; j < s.n; j++) {
    const [a, b] = panel(s, j, x, y);
    u += s.q[j] * a + s.g * b; v += s.q[j] * b - s.g * a;
  }
  return [u, -v];
}
