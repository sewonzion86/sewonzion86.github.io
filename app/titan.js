import { start, step, judge, encode, KEY, TITAN, TICK } from "./titan-physics.js";
import { $, stage, still } from "./stage.js";

const REPO = "https://github.com/sewonzion86/sewonzion86.github.io";
const root = $("#titan"), WIND = 2;
let sim = null, keys = 0, log = [], mode = "wait", left = 0, clock = 0, trail = [], puffs = [], frozen = 0;
const read = Object.fromEntries(["height", "down", "side", "pad"].map(k => [k, $(`[data-${k}]`, root)]));

const hills = [0, 1, 2].map(k => Array.from({ length: 60 }, (_, i) => Math.sin(i * (0.7 + k * 0.23) + k * 2) * 0.5 + Math.sin(i * 1.9 + k) * 0.25 + 0.5));

function begin(auto) {
  sim = start({ windScale: WIND, auto }); keys = 0; log = []; left = 0; trail = []; puffs = []; frozen = 0;
  mode = auto ? "watch" : "play";
  $(".intro", root).hidden = true; $(".result", root).hidden = true;
  $(".pads", root).hidden = false; $(".readout", root).hidden = false;
  root.querySelectorAll(".pads [data-key]").forEach(b => { b.hidden = auto; b.classList.remove("held"); });
  const f = $(".fail", root); f.disabled = false; f.textContent = "Stop one of the four engines";
  $(".pads", root).classList.toggle("auto", auto);
}

const press = (bit, on) => { if (mode === "play") keys = on ? keys | bit : keys & ~bit; };
root.querySelectorAll("[data-key]").forEach(b => {
  const bit = KEY[b.dataset.key];
  const on = e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch {} b.classList.add("held"); press(bit, true); };
  const off = () => { b.classList.remove("held"); press(bit, false); };
  b.addEventListener("pointerdown", on);
  ["pointerup", "pointercancel", "lostpointercapture"].forEach(n => b.addEventListener(n, off));
  b.addEventListener("contextmenu", e => e.preventDefault());
});
const map = { ArrowLeft: KEY.left, a: KEY.left, ArrowRight: KEY.right, d: KEY.right, ArrowUp: KEY.thrust, w: KEY.thrust, " ": KEY.thrust };
const key = on => e => {
  if (mode !== "play" || e.metaKey || e.ctrlKey) return;
  const bit = map[e.key];
  if (bit) { e.preventDefault(); press(bit, on); } else if (on && e.key === "e") fail();
};
addEventListener("keydown", key(true)); addEventListener("keyup", key(false));
addEventListener("blur", () => { keys &= KEY.fail; });

function fail() {
  if (!sim || sim.done || sim.out) return;
  keys |= KEY.fail;
  const f = $(".fail", root); f.disabled = true; f.textContent = "One engine is off";
}
$(".fail", root).addEventListener("click", fail);
root.querySelectorAll("[data-go]").forEach(b => b.addEventListener("click", () => begin(b.dataset.go === "auto")));

const best = { get() { try { return +localStorage.getItem("titan-best") || 0; } catch { return 0; } }, set(v) { try { localStorage.setItem("titan-best", v); } catch {} } };

function finish() {
  const r = judge(sim), auto = mode === "watch", box = $(".result", root);
  mode = "over"; frozen = 0;
  $(".pads", root).hidden = true;
  const line = (name, value, limit, good) => `<tr><th>${name}</th><td class="${good ? "good" : "bad"}">${value}</td><td>${limit}</td></tr>`;
  const title = r.lost ? "You flew away" : !r.whole ? "Crash" : auto ? "The autopilot landed" : r.safe ? "Perfect landing" : r.pad ? "Hard landing" : r.down <= 2 && r.side <= 1 ? "Soft, but off the pad" : "Down in one piece";
  const old = best.get();
  if (!auto && r.score > old) best.set(r.score);
  const words = r.lost ? "The lander left the area. Try shorter pushes." : !r.whole ? `It hit the ground at ${Math.hypot(r.down, r.side).toFixed(1)} m/s. Start to brake earlier: below 100 m, stay under 8 m/s.` : auto ? `${r.score} points. Can you beat it?` : `${r.score} points. ${r.score > old ? "Your best so far." : `Your best is ${old}.`}`;
  $("h2", box).textContent = title; $("p", box).textContent = words;
  $("tbody", box).innerHTML = r.lost ? "" : line("Speed down", r.down.toFixed(1) + " m/s", "limit 2", r.down <= 2) + line("Speed sideways", r.side.toFixed(1) + " m/s", "limit 1", r.side <= 1) + line("Tilt", r.tilt.toFixed(0) + "°", "limit 10°", r.tilt <= 10) + line("From the pad", r.away.toFixed(0) + " m", "limit 5", r.pad);
  const post = $("[data-post]", box);
  post.hidden = auto || !r.whole;
  if (!post.hidden) post.href = `${REPO}/issues/new?template=landing.yml&title=${encodeURIComponent(`Landing: ${r.score} points`)}&code=${encodeURIComponent(encode(log, WIND))}`;
  $("[data-go=play]", box).textContent = auto ? "Now I fly" : "Fly again";
  box.hidden = false;
}

function lander(g, k, th, flame, out, gimbal) {
  g.save(); g.rotate(th);
  g.lineJoin = "round";
  if (flame > 0) for (const [x, dead] of [[-0.42, false], [-0.14, false], [0.14, false], [0.42, out]]) {
    if (dead) continue;
    g.save(); g.translate(x * k, 0.62 * k); g.rotate(-gimbal * 1.6);
    const l = (0.5 + flame * 2.6) * k * (still ? 1 : 0.85 + Math.random() * 0.3), f = g.createLinearGradient(0, 0, 0, l);
    f.addColorStop(0, "rgba(255,255,255,.95)"); f.addColorStop(0.35, "rgba(178,214,255,.85)"); f.addColorStop(1, "rgba(120,170,255,0)");
    g.fillStyle = f; g.beginPath(); g.moveTo(-0.09 * k, 0); g.lineTo(0.09 * k, 0); g.lineTo(0, l); g.closePath(); g.fill(); g.restore();
  }
  g.strokeStyle = "#f4f7fa"; g.lineWidth = Math.max(1.5, 0.07 * k);
  g.beginPath();
  for (const s of [-1, 1]) { g.moveTo(s * 0.62 * k, -0.05 * k); g.lineTo(s * 1.15 * k, 1.05 * k); g.moveTo(s * 0.55 * k, 0.42 * k); g.lineTo(s * 0.98 * k, 0.7 * k); g.moveTo(s * 0.92 * k, 1.05 * k); g.lineTo(s * 1.38 * k, 1.05 * k); }
  g.stroke();
  g.fillStyle = "#5c6b80"; for (const x of [-0.42, -0.14, 0.14, 0.42]) { g.beginPath(); g.moveTo((x - 0.05) * k, 0.4 * k); g.lineTo((x + 0.05) * k, 0.4 * k); g.lineTo((x + 0.1) * k, 0.63 * k); g.lineTo((x - 0.1) * k, 0.63 * k); g.fill(); }
  g.fillStyle = "#f4f7fa"; g.beginPath(); g.moveTo(-0.72 * k, 0.42 * k); g.lineTo(-0.8 * k, -0.1 * k); g.lineTo(-0.5 * k, -0.62 * k); g.lineTo(0.5 * k, -0.62 * k); g.lineTo(0.8 * k, -0.1 * k); g.lineTo(0.72 * k, 0.42 * k); g.closePath(); g.fill();
  g.fillStyle = "#1747c4"; g.fillRect(-0.8 * k, -0.12 * k, 1.6 * k, 0.16 * k);
  g.fillStyle = "#10233f"; g.beginPath(); g.arc(0, -0.36 * k, 0.13 * k, 0, 7); g.fill();
  g.restore();
}

stage($("canvas", root), (g, { w, h }, dt) => {
  clock += dt;
  if ((mode === "play" || mode === "watch") && dt) {
    left += dt * (mode === "watch" ? 2 : 1);
    while (left >= TICK && !sim.done) {
      if (!log.length || log[log.length - 1][1] !== keys) log.push([sim.tick, keys]);
      step(sim, keys); left -= TICK;
      if (sim.tick % 12 === 0) trail.push([sim.s[0], sim.s[1]]);
    }
    if (sim.done) { frozen += dt; if (frozen > 0.9) finish(); }
  }
  const s = sim ? sim.s : [40 + Math.sin(clock * 0.4) * 3, 120 + Math.sin(clock * 0.7) * 4, 0, 0, Math.sin(clock * 0.5) * 0.05, 0, 0, 0, 1600];
  const [x, z, u, v, th, , , gim, T] = s, ground = h * (mode === "wait" ? 0.88 : 0.76);
  let k = Math.min((ground - h * 0.2) / (z + 6), 17);
  if (mode === "wait" && w < 700) k = (ground - h * 0.6) / z;
  k = Math.min(k, w * 0.42 / (Math.abs(x) + 6));
  const cx = w / 2 + (mode === "wait" ? w * 0.18 : 0), mid = x / 2, px = X => cx + (X - mid) * k, py = Z => ground - Z * k;

  const sky = g.createLinearGradient(0, 0, 0, ground);
  sky.addColorStop(0, "#7a4313"); sky.addColorStop(0.55, "#b8742a"); sky.addColorStop(1, "#e9b566");
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  ["#cf9445", "#b0722c", "#8a531c"].forEach((c, i) => {
    g.fillStyle = c; g.beginPath(); g.moveTo(0, ground + 2);
    const span = w / 14, shift = (mid * k * (0.1 + i * 0.12)) % (span * 60);
    for (let j = -1; j <= 60; j++) { const X = j * span - shift % (span * 30) - (i * 40); g.lineTo(X, ground - (46 - i * 13) * hills[i][(j + 60) % 60] - (2 - i) * 14); }
    g.lineTo(w, ground + 2); g.closePath(); g.fill();
  });
  g.fillStyle = "#5b310f"; g.fillRect(0, ground, w, h - ground);
  const shore = px(34);
  const lake = g.createLinearGradient(0, ground, 0, h); lake.addColorStop(0, "#2c6473"); lake.addColorStop(1, "#123641");
  g.fillStyle = lake; g.beginPath(); g.moveTo(Math.max(shore, -20), ground); g.lineTo(w + 20, ground); g.lineTo(w + 20, h); g.lineTo(Math.max(shore + 60, -20), h); g.closePath(); if (shore < w) g.fill();
  g.strokeStyle = "rgba(255,226,170,.35)"; g.lineWidth = 1.5;
  for (let i = 0; i < 9; i++) { const X = shore + 90 + i * 61 + Math.sin(clock * 0.6 + i) * 6, Y = ground + 12 + (i * 23) % Math.max(20, h - ground - 16); if (X > shore + 30) { g.beginPath(); g.moveTo(X, Y); g.lineTo(X + 34, Y); g.stroke(); } }
  g.strokeStyle = "rgba(255,236,200,.28)"; g.lineWidth = 1;
  for (let i = 0; i < 26; i++) { const X = ((i * 137.5 + clock * (26 + i % 5 * 6)) % (w + 120)) - 60, Y = (i * 71.3) % (ground - 20); g.beginPath(); g.moveTo(X, Y); g.lineTo(X + 26 + i % 4 * 8, Y); g.stroke(); }

  const pw = Math.max(5 * k, 16);
  g.fillStyle = "#f4f7fa"; g.fillRect(px(0) - pw, ground - 2, pw * 2, 5);
  g.fillStyle = "#1747c4"; g.fillRect(px(0) - pw, ground + 3, pw * 2, 4);
  for (const e of [-1, 1]) { g.fillStyle = Math.sin(clock * 5) > 0 || still ? "#ffe2a8" : "#a8762f"; g.beginPath(); g.arc(px(0) + e * pw, ground - 5, 3, 0, 7); g.fill(); }

  if (trail.length > 1) { g.strokeStyle = "rgba(255,255,255,.4)"; g.lineWidth = 1.5; g.beginPath(); trail.forEach(([a, b], i) => i ? g.lineTo(px(a), py(b) - 14) : g.moveTo(px(a), py(b) - 14)); g.stroke(); }
  const size = Math.max(k * 1.35, 21), dead = sim && sim.done, crash = dead && !judge(sim).whole;
  const flame = dead ? 0 : Math.max((T - 500) / 3000, 0.05);
  if (z < 26 && flame > 0.15 && !dead && dt) puffs.push({ x: x + (Math.random() - 0.5) * 2, v: (Math.random() - 0.5) * 16, a: 1 });
  puffs = puffs.filter(p => (p.a -= dt * 1.1) > 0);
  for (const p of puffs) { p.x += p.v * dt; g.fillStyle = `rgba(233,190,120,${p.a * 0.45})`; g.beginPath(); g.arc(px(p.x), ground - 4, (1.4 - p.a) * 26 + 5, 0, 7); g.fill(); }
  g.save(); g.translate(px(x), py(z) - size * 1.05);
  if (crash) { g.globalAlpha = 1; g.fillStyle = "#fff1cf"; const q = Math.min(frozen * 3, 1); g.beginPath(); g.arc(0, size, size * (0.8 + q * 2.2), Math.PI, 0); g.globalAlpha = 1 - q * 0.75; g.fill(); g.globalAlpha = 1; g.rotate(Math.sign(th || 1) * 0.5); }
  lander(g, size, th, flame, sim && sim.out, gim);
  g.restore();
  if (sim && !dead) {
    const show = (e, t, good) => { e.textContent = t; e.className = good ? "good" : "bad"; };
    read.height.textContent = z.toFixed(0) + " m"; show(read.down, (-v).toFixed(1) + " m/s", -v <= Math.max(2, z * 0.09)); show(read.side, Math.abs(u).toFixed(1) + " m/s " + (Math.abs(u) < 0.05 ? "" : u > 0 ? "right" : "left"), Math.abs(u) <= Math.max(1, z * 0.08)); show(read.pad, Math.abs(x).toFixed(0) + " m " + (Math.abs(x) < 1 ? "" : x < 0 ? "to the right" : "to the left"), Math.abs(x) <= Math.max(5, z * 0.5));
  }
});
if (new URLSearchParams(location.search).has("test")) window.titanTest = { begin, get sim() { return sim; }, set keys(v) { keys = v; }, get log() { return log; } };
