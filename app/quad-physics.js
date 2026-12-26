export const QUAD = { g: 9.81, m: 0.468, arm: 0.225, I: [4.856e-3, 4.856e-3, 8.801e-3], kt: 2.98e-6, kq: 1.14e-7, max: 3 };
const K = [[4.5, 2.6], [1.1, 0.115], [1.1, 0.115], [0.3, 0.09]], ratio = QUAD.kq / QUAD.kt;
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);

export function turn(phi, th, psi) {
  const cf = Math.cos(phi), sf = Math.sin(phi), ct = Math.cos(th), st = Math.sin(th), cp = Math.cos(psi), sp = Math.sin(psi);
  return [[ct * cp, sf * st * cp - cf * sp, cf * st * cp + sf * sp], [ct * sp, sf * st * sp + cf * cp, cf * st * sp - sf * cp], [-st, sf * ct, cf * ct]];
}
const apply = (R, v) => R.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
const back = (R, v) => [0, 1, 2].map(j => R[0][j] * v[0] + R[1][j] * v[1] + R[2][j] * v[2]);

export class Quad {
  constructor() { this.x = new Array(12).fill(0); this.ref = [0, 0, 0, 0]; this.f = [0, 0, 0, 0]; this.goal = [0, 0, 1]; this.yaw = 0; this.push = [0, 0, 0]; this.spin = [0, 0, 0]; this.attitude = null; }

  rates(x, T, M) {
    const [, , , p, t, , u, v, w, a, b, c] = x, R = turn(p, t, x[5]), { m, I, g } = QUAD, G = back(R, [this.push[0] / m, this.push[1] / m, g + this.push[2] / m]);
    const V = apply(R, [u, v, w]), tan = Math.tan(t);
    return [...V, a + (b * Math.sin(p) + c * Math.cos(p)) * tan, b * Math.cos(p) - c * Math.sin(p), (b * Math.sin(p) + c * Math.cos(p)) / Math.cos(t),
      G[0] - (b * w - c * v), G[1] - (c * u - a * w), G[2] - T / m - (a * v - b * u),
      (M[0] + this.spin[0] - (b * c * (I[2] - I[1]))) / I[0], (M[1] + this.spin[1] - (c * a * (I[0] - I[2]))) / I[1], (M[2] + this.spin[2] - (a * b * (I[1] - I[0]))) / I[2]];
  }

  step(dt = 0.004) {
    const x = this.x, { g, m, arm, max } = QUAD, R = turn(x[3], x[4], x[5]), ve = apply(R, x.slice(6, 9));
    let want;
    if (this.attitude) want = this.attitude;
    else {
      const ax = clamp(1 * (this.goal[0] - x[0]), -2.4, 2.4) - 1.8 * ve[0], ay = clamp(1 * (this.goal[1] - x[1]), -2.4, 2.4) - 1.8 * ve[1], c = Math.cos(x[5]), s = Math.sin(x[5]);
      want = [this.goal[2], clamp((-s * ax + c * ay) / g, -0.25, 0.25), clamp(-(c * ax + s * ay) / g, -0.25, 0.25), this.yaw];
    }
    for (let i = 0; i < 4; i++) this.ref[i] += (want[i] - this.ref[i]) * dt / 0.12;
    const y = [-x[2], x[3], x[4], x[5]], r = [-ve[2], x[9], x[10], x[11]];
    const u = K.map((k, i) => k[0] * (this.ref[i] - y[i]) - k[1] * r[i]);
    u[0] = (u[0] + m * g) / (Math.cos(x[3]) * Math.cos(x[4]));
    const f = [u[0] / 4 + u[2] / (2 * arm) - u[3] / (4 * ratio), u[0] / 4 - u[1] / (2 * arm) + u[3] / (4 * ratio), u[0] / 4 - u[2] / (2 * arm) - u[3] / (4 * ratio), u[0] / 4 + u[1] / (2 * arm) + u[3] / (4 * ratio)].map(v => clamp(v, 0, max));
    this.f = f;
    const T = f[0] + f[1] + f[2] + f[3], M = [arm * (f[3] - f[1]), arm * (f[0] - f[2]), ratio * (f[1] + f[3] - f[0] - f[2])];
    const mv = (d, h) => x.map((v, i) => v + h * d[i]);
    const a = this.rates(x, T, M), b = this.rates(mv(a, dt / 2), T, M), c = this.rates(mv(b, dt / 2), T, M), e = this.rates(mv(c, dt), T, M);
    this.x = x.map((v, i) => v + dt / 6 * (a[i] + 2 * b[i] + 2 * c[i] + e[i]));
    if (this.x[2] > 0) { this.x[2] = 0; for (let i = 6; i < 9; i++) this.x[i] *= 0.9; }
  }
}
