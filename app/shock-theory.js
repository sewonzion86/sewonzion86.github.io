const G = 1.4;

export const turnAngle = (M, b) => {
  const n = M * Math.sin(b);
  return Math.atan(2 / Math.tan(b) * (n * n - 1) / (M * M * (G + Math.cos(2 * b)) + 2));
};

export function shockAngle(M, turn) {
  let a = Math.asin(1 / M), b = Math.PI / 2;
  const low = a;
  for (let i = 0; i < 80; i++) {
    const c = a + (b - a) / 3, d = b - (b - a) / 3;
    if (turnAngle(M, c) < turnAngle(M, d)) a = c; else b = d;
  }
  const top = (a + b) / 2;
  if (turn > turnAngle(M, top)) return null;
  a = low; b = top;
  for (let i = 0; i < 80; i++) { const c = (a + b) / 2; if (turnAngle(M, c) < turn) a = c; else b = c; }
  return (a + b) / 2;
}

export function behind(M, turn) {
  const b = shockAngle(M, turn);
  if (b === null) return null;
  const n = M * Math.sin(b);
  return { angle: b, mach: Math.sqrt((1 + 0.2 * n * n) / (G * n * n - 0.2)) / Math.sin(b - turn), pressure: 1 + 2 * G / (G + 1) * (n * n - 1) };
}

export function ramps(M, turns) {
  const out = [];
  let angle = 0, pressure = 1;
  for (const turn of turns) {
    const s = behind(M, turn);
    if (!s) return null;
    pressure *= s.pressure;
    out.push({ shock: s.angle + angle, wall: angle + turn, mach: s.mach, pressure });
    M = s.mach; angle += turn;
  }
  return out;
}

export function corners(M, turns, lip) {
  const r = ramps(M, turns), y = lip * Math.tan(r[0].shock), points = [[0, 0]];
  for (let i = 0; i + 1 < r.length; i++) {
    const [x0, y0] = points[i], wall = Math.tan(r[i].wall), shock = Math.tan(r[i + 1].shock);
    const x = (y - y0 + wall * x0 - shock * lip) / (wall - shock);
    points.push([x, y0 + wall * (x - x0)]);
  }
  return { points, lip: [lip, y] };
}
