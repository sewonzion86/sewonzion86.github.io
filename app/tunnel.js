import { Tunnel, polygons } from "./tunnel-solver.js";
import { ramps, corners, behind } from "./shock-theory.js";
import { $, stage, slider, choose, phone, tone } from "./stage.js";

const root = $("#tunnel"), D = Math.PI / 180, nx = phone ? 168 : 248, ny = phone ? 126 : 146, flow = new Tunnel(nx, ny, 5);
const TURNS = [7.6 * D, 7 * D, 9.4 * D];
let name = "inlet", view = "mach", drawing = false, drawn = false, last = null, lines = [];
const image = new ImageData(nx, ny), sheet = document.createElement("canvas"); sheet.width = nx; sheet.height = ny;
const paint = sheet.getContext("2d");

const stops = [[0, 48, 18, 59], [0.14, 70, 98, 215], [0.28, 53, 171, 248], [0.42, 27, 229, 181], [0.56, 116, 254, 93], [0.7, 201, 239, 52], [0.82, 251, 185, 56], [0.92, 245, 105, 24], [1, 201, 41, 3]];
const table = new Uint8Array(256 * 3);
for (let i = 0; i < 256; i++) { const v = i / 255; let j = 1; while (stops[j][0] < v) j++; const a = stops[j - 1], b = stops[j], f = (v - a[0]) / (b[0] - a[0]); for (let c = 0; c < 3; c++) table[i * 3 + c] = a[c + 1] + (b[c + 1] - a[c + 1]) * f; }

const inlet = () => { const c = corners(5, TURNS, 0.869), P = ([x, y]) => [nx * 0.06 + x * nx * 0.8, y * nx * 0.8]; return { c, P, lip: P(c.lip) }; };
const wedge = { x: nx * 0.22, y: ny * 0.5, l: nx * 0.42, turn: 12 * D };

function build() {
  if (name === "inlet") {
    const { c, P, lip } = inlet(), x0 = nx * 0.06, end = P([0.869, c.points[2][1] + (0.869 - c.points[2][0]) * Math.tan(24 * D)]);
    const g = polygons([[P(c.points[0]), P(c.points[1]), P(c.points[2]), end, [nx + 60, end[1]], [nx + 60, -40], [x0, -40]], [lip, [nx + 60, lip[1]], [nx + 60, lip[1] + 60 * 0.3], [lip[0] + 40, lip[1] + 40 * 0.24]]]);
    flow.shape(g.inside, g.normal);
  } else if (name === "wedge") {
    const { x, y, l, turn } = wedge, g = polygons([[[x, y], [x + l, y - l * Math.tan(turn)], [x + l, y + l * Math.tan(turn)]]]);
    flow.shape(g.inside, g.normal);
  } else if (name === "disc") {
    const x0 = nx * 0.42, y0 = ny * 0.5, r = ny * 0.13;
    flow.shape((x, y) => Math.hypot(x - x0, y - y0) < r, (x, y) => { const n = Math.hypot(x - x0, y - y0) || 1; return [(x0 - x) / n, (y0 - y) / n]; });
  } else if (name === "diamond") {
    const x0 = nx * 0.24, y0 = ny * 0.5, l = nx * 0.5, g = polygons([[[x0, y0], [x0 + l / 2, y0 - l * 0.07], [x0 + l, y0], [x0 + l / 2, y0 + l * 0.07]]]);
    flow.shape(g.inside, g.normal);
  } else flow.shape(() => false);
  drawn = false; theory();
}
function theory() {
  lines = [];
  if (!drawn && name === "inlet" && Math.abs(flow.mach - 5) < 0.05) { const { c, P, lip } = inlet(); lines = ramps(5, TURNS).map((q, i) => [P(c.points[i]), lip]); }
  if (!drawn && name === "wedge") {
    const { x, y, l, turn } = wedge, b = behind(flow.mach, turn);
    if (b) lines = [1, -1].map(q => [[x, y], [x + l * 0.98, y + q * l * 0.98 * Math.tan(b.angle)]]);
  }
  hint();
}
const hint = () => { $(".hint", root).textContent = name === "own" ? "Draw with your finger or the mouse" : lines.length ? "Dashed: where theory puts the shock waves" : "You can add to the shape by drawing"; };

const speed = slider(root, "mach", v => `Mach ${v.toFixed(1)}`, v => { flow.mach = v; theory(); scale(); });
const pick = choose(root.querySelectorAll("[name=shape]"), v => {
  name = v;
  if (v === "inlet") { speed.value = 5; flow.mach = 5; } else if (flow.mach > 3.5 || v === "own") { speed.value = 3; flow.mach = 3; }
  flow.solid.fill(0); flow.reset(flow.mach); build(); scale();
});
choose(root.querySelectorAll("[name=view]"), v => { view = v; $(".key", root).hidden = v !== "mach"; })("mach");
$("[data-restart]", root).addEventListener("click", () => { flow.reset(flow.mach); });
const scale = () => { $("[data-max]", root).textContent = flow.mach.toFixed(1); };

const canvas = $("canvas", root);
const spot = e => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * nx, (1 - (e.clientY - r.top) / r.height) * ny]; };
function dab(x, y) {
  const r = phone ? 2.6 : 3.2;
  for (let j = Math.max(1, Math.floor(y - r)); j < Math.min(ny - 1, y + r); j++) for (let i = Math.max(6, Math.floor(x - r)); i < Math.min(nx - 1, x + r); i++) if (Math.hypot(i + 0.5 - x, j + 0.5 - y) < r) flow.solid[j * nx + i] = 1;
}
canvas.addEventListener("pointerdown", e => { drawing = true; canvas.setPointerCapture(e.pointerId); last = spot(e); dab(...last); drawn = true; theory(); });
canvas.addEventListener("pointermove", e => {
  if (!drawing) return;
  const p = spot(e), n = Math.max(1, Math.ceil(Math.hypot(p[0] - last[0], p[1] - last[1])));
  for (let i = 1; i <= n; i++) dab(last[0] + (p[0] - last[0]) * i / n, last[1] + (p[1] - last[1]) * i / n);
  last = p;
});
["pointerup", "pointercancel"].forEach(n => canvas.addEventListener(n, () => { if (drawing) { drawing = false; flow.walls(); } }));

pick("inlet");
stage(canvas, (g, { w, h }, dt) => {
  if (dt && !drawing) {
    const t = performance.now();
    for (let i = 0; i < 6 && (!i || (performance.now() - t) * (i + 1) / i < 11); i++) flow.step();
  }
  const d = image.data, { r, solid } = flow;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, q = ((ny - 1 - j) * nx + i) * 4;
    d[q + 3] = 255;
    if (solid[k]) { d[q] = 16; d[q + 1] = 35; d[q + 2] = 63; continue; }
    if (view === "mach") { const c = Math.min(255, Math.max(0, Math.round(flow.machAt(k) / flow.mach * 235))) * 3; d[q] = table[c]; d[q + 1] = table[c + 1]; d[q + 2] = table[c + 2]; }
    else { const a = i && !solid[k - 1] ? r[k] - r[k - 1] : 0, b = j && !solid[k - nx] ? r[k] - r[k - nx] : 0, v = 245 * Math.exp(-5 * Math.hypot(a, b) / Math.max(r[k], 0.3)); d[q] = v; d[q + 1] = v; d[q + 2] = v + 6; }
  }
  paint.putImageData(image, 0, 0);
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high"; g.drawImage(sheet, 0, 0, w, h);
  g.setLineDash([9, 7]); g.lineWidth = 2; g.strokeStyle = view === "mach" ? "#fff" : tone.blue;
  for (const [a, b] of lines) { g.beginPath(); g.moveTo(a[0] / nx * w, h - a[1] / ny * h); g.lineTo(b[0] / nx * w, h - b[1] / ny * h); g.stroke(); }
  g.setLineDash([]);
});
