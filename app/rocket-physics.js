const D = Math.PI / 180;
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);

export const ROCKET = {
  g: 9.80665, rho0: 1.225, H: 8500, m0: 0.41, L: 0.7, D: 0.06, Cd: 0.6, CNa: 3, Cmq: 10,
  cgWet: 0.4, cgDry: 0.395, cp: 0.47, Iwet: 0.0175, Idry: 0.017,
  impulse: 40, burn: 1.75, peak: 34, Isp: 180, gMax: 6 * D, tauServo: 0.03, servoRate: 120 * D,
  chute: 1.5 * Math.PI * 0.205 ** 2, open: 0.4, delay: 0.25, Kp: 100, Kd: 16, Ki: 15, intMax: 0.1, pad: 0.6
};
const AREA = Math.PI * (ROCKET.D / 2) ** 2;
const MASS_DRY = ROCKET.m0 - ROCKET.impulse / (ROCKET.Isp * ROCKET.g);

const times = [0, 0.04, 0.12, 0.3, 0.9, 1.4, 1.62, ROCKET.burn];
const thrusts = (() => {
  const base = [0, 1, 0.88, 0.74, 0.66, 0.62, 0.3, 0];
  const curve = k => base.map((b, i) => (i > 1 && i < 7 ? b * k : b) * ROCKET.peak);
  const area = T => T.reduce((a, v, i) => i ? a + (v + T[i - 1]) / 2 * (times[i] - times[i - 1]) : 0, 0);
  const a0 = area(curve(0)), a1 = area(curve(1));
  return curve((ROCKET.impulse - a0) / (a1 - a0));
})();

export function thrust(t) {
  if (t <= 0 || t >= ROCKET.burn) return 0;
  let i = 1;
  while (times[i] < t) i++;
  return thrusts[i - 1] + (thrusts[i] - thrusts[i - 1]) * (t - times[i - 1]) / (times[i] - times[i - 1]);
}

export function fly(options = {}) {
  const { control = true, wind = 3, crooked = 0.3, gain = 1 } = options;
  const P = ROCKET, dt = 0.005, mis = crooked * D;
  let s = [0, 0, 0, 0, 0.3 * D, 0, P.m0, 0], cmd = 0, integral = 0, deploy = -1, sinking = 0, air = false;
  const path = [];
  const rates = (s, t) => {
    const [, h, u, v, th, w, m, d] = s, b = clamp((P.m0 - m) / (P.m0 - MASS_DRY), 0, 1);
    const cg = P.cgWet + b * (P.cgDry - P.cgWet), I = P.Iwet + b * (P.Idry - P.Iwet), T = m > MASS_DRY + 1e-9 ? thrust(t - P.pad) : 0;
    const sn = Math.sin(th), cs = Math.cos(th), ru = u - wind * (1 + 0.4 * Math.sin(0.9 * t)), V = Math.hypot(ru, v);
    const rho = P.rho0 * Math.exp(-Math.max(h, 0) / P.H), q = 0.5 * rho * V * V * AREA;
    const along = V > 1e-3 ? (ru * sn + v * cs) / V : 0, across = V > 1e-3 ? (ru * cs - v * sn) / V : 0;
    const side = -q * P.CNa * across, a = d + mis;
    const fa = T * Math.cos(a) - q * P.Cd * along, fn = T * Math.sin(a) - q * P.Cd * across + side;
    const damp = -q * P.D * (P.D / (2 * Math.max(V, 1))) * P.Cmq * w;
    const f = deploy >= 0 && t > deploy ? Math.min((t - deploy) / P.open, 1) ** 2 : 0, c = -0.5 * rho * P.chute * f * V;
    return [u, v, (fa * sn + fn * cs + c * ru) / m, (fa * cs - fn * sn + c * v) / m - P.g, w,
      (-(P.L - cg) * T * Math.sin(a) + (cg - P.cp) * side + damp) / I - 8 * f * w,
      T > 0 ? -T / (P.Isp * P.g) : 0, clamp((cmd - d) / P.tauServo, -P.servoRate, P.servoRate)];
  };
  let top = 0, burnout = null;
  for (let k = 0; k < 24000; k++) {
    const t = k * dt, T = thrust(t - P.pad);
    if (k % 2 === 0) {
      const burning = t > P.pad && t < P.pad + P.burn;
      if (burning && control) {
        const [, , , , th, w, m] = s, b = clamp((P.m0 - m) / (P.m0 - MASS_DRY), 0, 1);
        const cg = P.cgWet + b * (P.cgDry - P.cgWet), I = P.Iwet + b * (P.Idry - P.Iwet), e = -th;
        const next = clamp(integral + e * 0.01, -P.intMax, P.intMax);
        const raw = -I * gain * (P.Kp * e + P.Ki * next - P.Kd * w) / ((P.L - cg) * Math.max(T, 5));
        if (Math.abs(raw) < P.gMax) integral = next;
        cmd = clamp(raw, -P.gMax, P.gMax);
      } else cmd = 0;
      if (t > P.pad + P.burn + 1 && deploy < 0) {
        sinking = s[3] < -0.3 ? sinking + 1 : 0;
        if (sinking >= 5) deploy = t + P.delay;
      }
      path.push([t, s[0], s[1], s[2], s[3], s[4], s[7], T, deploy >= 0 && t > deploy ? Math.min((t - deploy) / P.open, 1) : 0]);
      if (!burning && t > P.pad && !burnout) burnout = { speed: Math.hypot(s[2], s[3]), lean: s[4] / D };
    }
    const mv = (r, h) => s.map((v, i) => v + h * r[i]);
    const a = rates(s, t), b = rates(mv(a, dt / 2), t + dt / 2), c = rates(mv(b, dt / 2), t + dt / 2), e = rates(mv(c, dt), t + dt);
    s = s.map((v, i) => v + dt / 6 * (a[i] + 2 * b[i] + 2 * c[i] + e[i]));
    s[6] = Math.max(s[6], MASS_DRY);
    s[7] = clamp(s[7], -P.gMax, P.gMax);
    top = Math.max(top, s[1]);
    if (s[1] > 0.3) air = true;
    if (s[1] <= 0) {
      if (air) break;
      s[1] = 0; s[2] = 0; s[3] = Math.max(s[3], 0); s[5] = 0;
    }
  }
  const end = path[path.length - 1];
  if (!burnout) burnout = { speed: Math.hypot(end[3], end[4]), lean: end[5] / D, early: true };
  return { path, top, burnout, drift: end[1], landing: Math.hypot(end[3], end[4]), chute: deploy >= 0 && end[8] > 0, time: end[0] - P.pad };
}
