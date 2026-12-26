import { fly, ROCKET } from "./rocket-physics.js";
import { $, stage, slider, choose, tone, eased, fill, together } from "./stage.js";

const SKY = eased([[0, "#5e9fd8"], [0.9, "#d9e9f7"]]), FIRE = eased([[0, "#fff6d8"], [0.4, "#ffb13d"], [1, "#f05a1400"]]);
const root = $("#rocket"), set = { control: true, wind: 3, crooked: 0.3 };
let run = fly(set), t = 0, going = false, old = [];
const fact = n => $(`[data-${n}]`, root);
choose(root.querySelectorAll("[name=control]"), v => { set.control = v === "on"; });
slider(root, "wind", v => `${v} m/s`, v => { set.wind = v; });
slider(root, "crooked", v => `${v.toFixed(1)}°`, v => { set.crooked = v; });
$("[data-launch]", root).addEventListener("click", () => {
  if (going || t > 0) { old.push({ path: run.path, control: run.control }); old = old.slice(-4); }
  run = { ...fly(set), control: set.control }; t = 0; going = true;
  fact("top").textContent = fact("lean").textContent = fact("land").textContent = "in the air";
});
run.control = true;

const at = time => {
  const p = run.path, i = Math.min(Math.floor(time / 0.01), p.length - 1);
  return p[i];
};

function rocket(g, k, th, gim, thrust, big) {
  g.save(); g.rotate(th);
  if (thrust > 0) { g.save(); g.translate(0, 0.5 * k); g.rotate(-gim * (big ? 3 : 1)); const l = k * (0.35 + thrust / 34) * (0.85 + Math.random() * 0.3), f = fill(g.createLinearGradient(0, 0, 0, l), FIRE); g.fillStyle = f; g.beginPath(); g.moveTo(-0.05 * k, 0); g.lineTo(0.05 * k, 0); g.lineTo(0, l); g.fill(); g.restore(); }
  if (big) { g.save(); g.translate(0, 0.43 * k); g.rotate(-gim * 3); g.fillStyle = tone.soft; g.fillRect(-0.035 * k, 0, 0.07 * k, 0.1 * k); g.restore(); }
  g.fillStyle = tone.red; g.beginPath(); g.moveTo(-0.05 * k, 0.26 * k); g.lineTo(-0.16 * k, 0.47 * k); g.lineTo(0.16 * k, 0.47 * k); g.lineTo(0.05 * k, 0.26 * k); g.fill();
  g.fillStyle = "#fff"; g.strokeStyle = tone.ink; g.lineWidth = Math.max(1, k * 0.012); g.beginPath(); g.rect(-0.055 * k, -0.28 * k, 0.11 * k, 0.74 * k); g.fill(); g.stroke();
  g.fillStyle = tone.red; g.beginPath(); g.moveTo(-0.055 * k, -0.28 * k); g.quadraticCurveTo(-0.04 * k, -0.45 * k, 0, -0.52 * k); g.quadraticCurveTo(0.04 * k, -0.45 * k, 0.055 * k, -0.28 * k); g.fill();
  g.restore();
}

stage($("canvas", root), (g, { w, h }, dt) => {
  if (going) {
    const p = at(t), burn = t < ROCKET.pad + ROCKET.burn + 0.2;
    t += dt * (burn ? 0.6 : p[8] > 0 ? 7 : 2);
    const end = run.path[run.path.length - 1];
    if (t >= end[0]) {
      t = end[0]; going = false;
      fact("top").textContent = `${run.top.toFixed(0)} m`; fact("lean").textContent = `${Math.min(Math.abs(run.burnout.lean), 180).toFixed(1)}°`;
      fact("land").textContent = run.chute && end[8] >= 1 ? `${Math.hypot(end[3], end[4]).toFixed(1)} m/s, by parachute` : `${run.landing.toFixed(0)} m/s, no parachute`;
    }
  }
  const all = [run.path, ...old.map(o => o.path)];
  let lo = -60, hi = 60, top = 255;
  for (const p of all) for (let i = 0; i < p.length; i += 20) { lo = Math.min(lo, p[i][1]); hi = Math.max(hi, p[i][1]); top = Math.max(top, p[i][2]); }
  const ground = h * 0.9, k = Math.min((ground - 30) / (top + 8), (w * 0.94) / (hi - lo + 40)), X = x => w / 2 + (x - (lo + hi) / 2) * k, Y = z => ground - z * k;
  g.fillStyle = fill(g.createLinearGradient(0, 0, 0, h), SKY); g.fillRect(0, 0, w, h);
  g.fillStyle = "#7f9c5a"; g.fillRect(0, ground, w, h - ground);
  g.font = "500 15px Barlow, sans-serif"; g.fillStyle = tone.ink; g.strokeStyle = "rgba(255,255,255,.55)"; g.lineWidth = 1;
  for (let z = 50; z * k < ground - 16; z += z >= 200 && top > 400 ? 100 : 50) { g.beginPath(); g.moveTo(50, Y(z)); g.lineTo(w, Y(z)); g.stroke(); g.fillText(`${z} m`, 8, Y(z) + 5); }
  const line = (c, path, until, color, width) => { c.strokeStyle = color; c.lineWidth = width; c.beginPath(); for (let i = 0; i < path.length && path[i][0] <= until; i += 5) i ? c.lineTo(X(path[i][1]), Y(path[i][2])) : c.moveTo(X(path[i][1]), Y(path[i][2])); c.stroke(); };
  if (old.length) together(g, 0.4, c => { for (const o of old) line(c, o.path, 1e9, o.control ? tone.blue : tone.bad, 2); });
  line(g, run.path, t, run.control ? tone.blue : tone.bad, 3);
  const p = at(t), size = Math.max(34, h * 0.08);
  g.save(); g.translate(X(p[1]), Y(p[2]) - size * 0.47);
  if (p[8] > 0) { const c = size * 0.75 * p[8]; g.strokeStyle = tone.ink; g.lineWidth = 1; g.fillStyle = "#f08a24"; g.beginPath(); g.moveTo(-c, -size * 1.5); g.lineTo(0, -size * 0.5); g.lineTo(c, -size * 1.5); g.stroke(); g.beginPath(); g.arc(0, -size * 1.5, c, Math.PI, 0); g.closePath(); g.fill(); }
  rocket(g, size, p[8] > 0 ? 0 : p[5], p[6], p[7], false); g.restore();
  const r = Math.min(h * 0.2, w * 0.16, 105), ix = w - r - 16, iy = r + 16;
  g.save(); g.beginPath(); g.arc(ix, iy, r, 0, 7); g.fillStyle = "#eaf3fa"; g.fill(); g.lineWidth = 2; g.strokeStyle = "#fff"; g.stroke(); g.clip(); g.translate(ix, iy - r * 0.12); rocket(g, r * 1.35, p[8] > 0 ? 0 : p[5], p[6], p[7], true); g.restore();
});
