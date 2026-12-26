import { Quad, turn } from "./quad-physics.js";
import { $, stage, slider, tone, clear } from "./stage.js";

const root = $("#quad"), q = new Quad();
let left = 0, trail = [], spin = 0, poke = 0, shown = false, height = 1.2;
q.goal = [0, 0, height];
slider(root, "height", v => `${v.toFixed(1)} m`, v => { height = v; q.goal[2] = v; });
$("[data-poke]", root).addEventListener("click", () => { const a = Math.random() * 6.28; q.push = [Math.cos(a) * 5, Math.sin(a) * 5, 0]; q.spin = [Math.sin(a) * 0.055, -Math.cos(a) * 0.055, 0]; poke = 0.16; });
$("[data-yaw]", root).addEventListener("click", () => { q.yaw += Math.PI / 2; });

const canvas = $("canvas", root), CAM = { y: -7.6, z: 4.3, tilt: 0.42 };
let W = 1, H = 1, F = 1;
const project = (x, y, z) => { const d = y - CAM.y, e = z - CAM.z, c = Math.cos(CAM.tilt), s = Math.sin(CAM.tilt), far = d * c - e * s, up = d * s + e * c; return [W / 2 + x / far * F, H * 0.5 - up / far * F, F / far]; };
canvas.addEventListener("click", e => {
  const r = canvas.getBoundingClientRect(), a = (e.clientX - r.left - W / 2) / F, b = (H * 0.5 - (e.clientY - r.top)) / F, c = Math.cos(CAM.tilt), s = Math.sin(CAM.tilt);
  const dy = c + b * s, dz = b * c - s;
  if (dz > -0.05) return;
  const t = -CAM.z / dz, lim = (v, m) => Math.max(-m, Math.min(m, v)), x = lim(a * t, 4), y = lim(CAM.y + dy * t, 5);
  q.goal = [y, x, height]; shown = true; $(".hint", root).hidden = true;
});

stage(canvas, (g, { w, h }, dt) => {
  W = w; H = h; F = Math.min(w * 0.95, h * 1.45);
  left += dt;
  while (left >= 0.004) { q.step(0.004); left -= 0.004; if (poke > 0 && (poke -= 0.004) <= 0) { q.push = [0, 0, 0]; q.spin = [0, 0, 0]; } }
  spin += dt * 38;
  const [n, e, d, ph, th, ps] = q.x, R = turn(ph, th, ps), P = (a, b, c) => { const v = R.map(r => r[0] * a + r[1] * b + r[2] * c); return [e + v[1], n + v[0], -d - v[2]]; };
  if (dt) { trail.push([e, n, -d]); if (trail.length > 150) trail.shift(); }
  g.fillStyle = tone.hover; g.fillRect(0, 0, w, h);
  g.strokeStyle = tone.mid; g.lineWidth = 1;
  for (let i = -5; i <= 5; i++) { for (const [a, b] of [[[i, -5, 0], [i, 6, 0]], [[-5, i + 0.5, 0], [5, i + 0.5, 0]]]) { const A = project(...a), B = project(...b); g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.stroke(); } }
  const G = project(q.goal[1], q.goal[0], 0);
  g.strokeStyle = tone.blue; g.lineWidth = 2.5; for (const r of [0.34, 0.14]) { g.beginPath(); g.ellipse(G[0], G[1], r * G[2], r * G[2] * 0.55, 0, 0, 7); g.stroke(); }
  g.strokeStyle = clear(tone.blue, 0.45); g.lineWidth = 2; g.beginPath(); trail.forEach((t, i) => { const a = project(...t); i ? g.lineTo(a[0], a[1]) : g.moveTo(a[0], a[1]); }); g.stroke();
  const S = project(e, n, 0); g.fillStyle = clear(tone.ink, Math.max(0.1, 0.32 + d * 0.07)); g.beginPath(); g.ellipse(S[0], S[1], 0.42 * S[2], 0.22 * S[2], 0, 0, 7); g.fill();
  const k = 1.9, arms = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([a, b], i) => ({ a: a * 0.225 * k, b: b * 0.225 * k, i })), C = project(...P(0, 0, 0));
  const tips = arms.map(o => ({ ...o, p: project(...P(o.a, o.b, 0)), t: project(...P(o.a, o.b, -0.07)) }));
  g.lineCap = "round";
  for (const o of tips) { g.strokeStyle = o.i === 0 ? tone.red : tone.ink; g.lineWidth = Math.max(3, 0.05 * C[2]); g.beginPath(); g.moveTo(C[0], C[1]); g.lineTo(o.p[0], o.p[1]); g.stroke(); }
  for (const s of [-1, 1]) { const a = project(...P(-0.16, s * 0.14, 0.13)), b = project(...P(0.16, s * 0.14, 0.13)), c = project(...P(0, s * 0.06, 0)); g.strokeStyle = tone.soft; g.lineWidth = 2; g.beginPath(); g.moveTo(c[0], c[1]); g.lineTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
  g.fillStyle = tone.ink; g.beginPath(); g.arc(C[0], C[1], 0.1 * C[2], 0, 7); g.fill();
  for (const o of tips) {
    const ring = Array.from({ length: 20 }, (_, i) => project(...P(o.a + 0.21 * Math.cos(i * 0.3307), o.b + 0.21 * Math.sin(i * 0.3307), -0.07)));
    g.fillStyle = clear(tone.blue, 0.16); g.strokeStyle = clear(tone.blue, 0.6); g.lineWidth = 1.2; g.beginPath(); ring.forEach((r, i) => i ? g.lineTo(r[0], r[1]) : g.moveTo(r[0], r[1])); g.closePath(); g.fill(); g.stroke();
    const a = spin * (o.i % 2 ? 1 : -1), A = project(...P(o.a + 0.2 * Math.cos(a), o.b + 0.2 * Math.sin(a), -0.07)), B = project(...P(o.a - 0.2 * Math.cos(a), o.b - 0.2 * Math.sin(a), -0.07)); g.strokeStyle = clear(tone.ink, 0.65); g.lineWidth = 2; g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.stroke();
    const f = project(...P(o.a, o.b, -0.07 - q.f[o.i] * 0.3)); g.strokeStyle = tone.flame; g.lineWidth = 3; g.beginPath(); g.moveTo(o.t[0], o.t[1]); g.lineTo(f[0], f[1]); g.stroke();
  }
});
