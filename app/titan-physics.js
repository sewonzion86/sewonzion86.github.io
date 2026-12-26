const D = Math.PI / 180;

export const TITAN = {
  GM: 8.978e12, R: 2574.73e3, g0: 9.80665, rho: 5.38,
  mWet: 1171, mDry: 1050, Isp: 310, Tmin: 750, Tmax: 10000, Tplay: 4000, tauT: 0.15,
  D: 1.07, Cd: 0.8, CNa: 1.5, cp: 0.12, Cmq: -0.8,
  Iwet: 1200, Idry: 1100, m0: 1200, armWet: 1.0, armDry: 1.04,
  tauServo: 0.08, servoRate: 20 * D, gMax: 12 * D, engine: 0.35,
  h0: 350, v0: -14, x0: -80, u0: 1,
  Kp: 1.44, Kd: 2.16, Ki: 0.1, wMax: 5 * D, alMax: 10 * D,
  playLean: 18 * D, playTurn: 22 * D
};
const AREA = Math.PI * (TITAN.D / 2) ** 2;
export const DT = 0.01, TICK = 0.02, WIND = 2;
export const KEY = { thrust: 1, left: 2, right: 4, fail: 8 };

export const gravity = h => TITAN.GM / (TITAN.R + Math.max(h, 0)) ** 2;
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const interp = (x, xs, ys) => {
  if (x <= xs[0]) return ys[0];
  for (let i = 1; i < xs.length; i++) if (x < xs[i]) return ys[i - 1] + (ys[i] - ys[i - 1]) * (x - xs[i - 1]) / (xs[i] - xs[i - 1]);
  return ys[ys.length - 1];
};

export const wind = (t, scale) => (0.3 + 0.3 * Math.sin(0.5 * t)) * scale;

export function start(options = {}) {
  const { windScale = 2, auto = false } = options;
  return {
    s: [TITAN.x0, TITAN.h0, TITAN.u0, TITAN.v0, 0, 0, TITAN.mWet, 0, weight(TITAN.mWet, TITAN.h0)],
    tick: 0, windScale, auto, integral: 0, lean: 0, out: false, trim: 0, done: false, cmd: [0, 0], slow: false
  };
}
const weight = (m, h) => m * gravity(h) * 0.6;

function rates(s, cmd, t, sim) {
  const P = TITAN, [, h, u, v, th, w, m, d, T] = s;
  const burn = clamp((P.m0 - m) / (P.m0 - P.mDry), 0, 1);
  const I = P.Iwet + burn * (P.Idry - P.Iwet), arm = P.armWet + burn * (P.armDry - P.armWet);
  const power = (m > P.mDry ? T : 0) * (sim.out ? 0.75 : 1);
  const sn = Math.sin(th), cs = Math.cos(th);
  const ru = u - wind(t, sim.windScale), V = Math.hypot(ru, v), q = 0.5 * P.rho * V * V * AREA;
  const along = V > 1e-3 ? (ru * sn + v * cs) / V : 0, across = V > 1e-3 ? (ru * cs - v * sn) / V : 0;
  const drag = -q * P.Cd, side = -q * P.CNa * across;
  const fa = power * Math.cos(d) + drag * along, fn = power * Math.sin(d) + drag * across + side;
  const damp = q * P.D * (P.D / (2 * Math.max(V, 1))) * P.Cmq * w;
  const offset = sim.out ? P.engine / 3 : 0;
  const torque = -arm * power * Math.sin(d) - offset * power * Math.cos(d) + P.cp * side + damp;
  return [u, v, (fa * sn + fn * cs) / m, (fa * cs - fn * sn) / m - gravity(h), w, torque / I,
    -power / (P.Isp * P.g0), clamp((cmd[1] - d) / P.tauServo, -P.servoRate, P.servoRate), (cmd[0] - T) / P.tauT];
}

function guide(sim) {
  const P = TITAN, [x, h, u, v, , , m] = sim.s, g = -gravity(h);
  let az;
  if (h > 15) {
    const go = Math.max(1.5, 2 * Math.max(h - 10, 0.5) / (Math.abs(v) + 1));
    az = 6 * (10 - (h + v * go + 0.5 * g * go * go)) / go ** 2 - 2 * (-1 - (v + g * go)) / go;
  } else az = 2 * (-(1 + 0.18 * Math.max(h - 10, 0)) - v) - g;
  const e = -x, far = Math.abs(e);
  const brake = h > 100 ? 0.3 : 0.5 * Math.max(az, -g) * Math.tan(8 * D);
  const want = Math.min(15, Math.sqrt(2 * brake * far), 0.1 * far) * Math.sign(e);
  const V = Math.hypot(u, v), k = 0.5 * P.rho * V * P.Cd * AREA;
  let fx = m * 0.4 * (want - u) + k * u;
  const fz = Math.max(m * az + k * v, 1);
  const gain = 1 - 0.5 * P.rho * V * V * AREA * P.CNa / fz;
  fx = gain > 0.35 ? fx / gain : 0;
  const most = fz * Math.tan(interp(h, [0, 15, 100], [3 * D, 8 * D, 25 * D]));
  fx = clamp(fx, -most, most);
  return [clamp(Math.hypot(fx, fz) / (sim.out ? 0.75 : 1), P.Tmin, P.Tmax), Math.atan2(fx, fz)];
}

export function control(sim, keys) {
  const P = TITAN, [, , , , th, w, m, , T] = sim.s;
  if (keys & KEY.fail && !sim.out) { sim.out = true; sim.outAt = sim.s[1]; }
  let throttle, lean;
  if (sim.auto) [throttle, lean] = guide(sim);
  else {
    throttle = keys & KEY.thrust ? P.Tplay : P.Tmin;
    const want = ((keys & KEY.right ? 1 : 0) - (keys & KEY.left ? 1 : 0)) * P.playLean;
    sim.lean += clamp(want - sim.lean, -P.playTurn * TICK, P.playTurn * TICK);
    lean = sim.lean;
  }
  const burn = clamp((P.m0 - m) / (P.m0 - P.mDry), 0, 1);
  const I = P.Iwet + burn * (P.Idry - P.Iwet), arm = P.armWet + burn * (P.armDry - P.armWet);
  const share = sim.out ? 0.75 : 1;
  if (sim.out) sim.trim += (-P.engine / 3 / arm - sim.trim) * TICK / 0.6;
  const error = lean - th - (sim.auto ? sim.trim : 0);
  const limit = sim.auto ? 1 : 4;
  const rate = clamp(P.Kp / P.Kd * error * (sim.auto ? 1 : 1.6), -P.wMax * limit, P.wMax * limit);
  const integral = clamp(sim.integral + error * TICK, -1, 1);
  const turn = clamp(P.Kd * (rate - w) * (sim.auto ? 1 : 1.6), -P.alMax * limit, P.alMax * limit) + P.Ki * integral;
  const gimbal = -I * turn / (arm * share * Math.max(T, P.Tmin)) + sim.trim;
  if (Math.abs(gimbal) < P.gMax) sim.integral = integral;
  sim.cmd = [throttle, clamp(gimbal, -P.gMax, P.gMax)];
}

export function step(sim, keys) {
  if (sim.done) return;
  control(sim, keys);
  for (let k = 0; k < 2 && !sim.done; k++) {
    const t = sim.tick * TICK + k * DT, s = sim.s, move = (r, h) => s.map((v, i) => v + h * r[i]);
    const a = rates(s, sim.cmd, t, sim), b = rates(move(a, DT / 2), sim.cmd, t + DT / 2, sim);
    const c = rates(move(b, DT / 2), sim.cmd, t + DT / 2, sim), e = rates(move(c, DT), sim.cmd, t + DT, sim);
    const n = s.map((v, i) => v + DT / 6 * (a[i] + 2 * b[i] + 2 * c[i] + e[i]));
    n[6] = Math.max(n[6], TITAN.mDry);
    n[7] = clamp(n[7], -TITAN.gMax, TITAN.gMax);
    n[8] = Math.max(n[8], 0);
    if (n[1] <= 0) {
      const f = s[1] / (s[1] - n[1]);
      sim.s = s.map((v, i) => v + f * (n[i] - v));
      sim.s[1] = 0;
      sim.done = true;
      sim.time = t + f * DT;
    } else sim.s = n;
  }
  sim.tick++;
  if (sim.tick > 9000 || Math.abs(sim.s[0]) > 900 || sim.s[1] > 700) { sim.done = true; sim.lost = true; sim.time = sim.tick * TICK; }
}

export function judge(sim) {
  const [x, , u, v, th, , m] = sim.s;
  const down = -v, side = Math.abs(u), tilt = Math.abs(th) / D, away = Math.abs(x), fuel = TITAN.mWet - m;
  const safe = !sim.lost && down <= 2 && side <= 1 && tilt <= 10;
  const whole = !sim.lost && down <= 4 && side <= 2.5 && tilt <= 14;
  const pad = away <= 5;
  let score = 0;
  if (whole) score = Math.max(1, Math.round(1000 - 150 * Math.max(down - 1, 0) - 120 * side - 8 * tilt - 4 * Math.min(away, 120) - 5 * fuel + (sim.outAt > 100 ? 100 : 0)));
  return { x, down, side, tilt, away, fuel, time: sim.time, safe: safe && pad, whole, pad, lost: !!sim.lost, out: sim.out, score };
}

export function encode(log, windScale) {
  let last = 0;
  return `T1-${windScale}-` + log.map(([tick, keys]) => { const s = (tick - last).toString(36) + "_" + keys.toString(16); last = tick; return s; }).join(".");
}

export function decode(code) {
  const parts = /^T1-([0-4])-([0-9a-z]{1,4}_[0-9a-f](?:\.[0-9a-z]{1,4}_[0-9a-f]){0,900})$/.exec(code.trim());
  if (!parts) return null;
  let tick = 0;
  return { windScale: +parts[1], log: parts[2].split(".").map(e => { const [d, k] = e.split("_"); tick += parseInt(d, 36); return [tick, parseInt(k, 16)]; }) };
}

export function replay(code) {
  const run = decode(code);
  if (!run) return null;
  const sim = start({ windScale: run.windScale });
  let i = 0, keys = 0;
  while (!sim.done) {
    while (i < run.log.length && run.log[i][0] <= sim.tick) keys = run.log[i++][1];
    step(sim, keys);
  }
  return judge(sim);
}
