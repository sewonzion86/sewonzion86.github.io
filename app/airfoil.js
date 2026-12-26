import { naca, solve, velocity } from "./airfoil-physics.js";
import { $, stage, slider, phone, tone, clear } from "./stage.js";

const root = $("#airfoil"), shape = { m: 2, p: 4, t: 12, a: 4 }, gx = phone ? 60 : 92, gy = phone ? 54 : 54;
let s, contour, field, job, stale = true, ask = false, sheet = document.createElement("canvas"), ratio = 1.7;
sheet.width = gx; sheet.height = gy;
const VIEW = { x: -0.42, w: 1.84 };
const dots = Array.from({ length: phone ? 260 : 520 }, () => ({ x: Math.random() * VIEW.w + VIEW.x, y: Math.random() - 0.5, life: Math.random() * 2, u: 0, v: 0 }));
const redo = () => { stale = true; };
slider(root, "m", v => `${v}%`, v => { shape.m = v; redo(); });
slider(root, "p", v => `${v * 10}%`, v => { shape.p = v; redo(); });
slider(root, "t", v => `${v}%`, v => { shape.t = v; redo(); });
slider(root, "a", v => `${v}°`, v => { shape.a = v; redo(); });

function compute() {
  stale = false;
  contour = naca(shape.m / 100, shape.p / 10, shape.t / 100, phone ? 45 : 55);
  s = solve(contour, shape.a);
  $("[data-name]", root).textContent = `NACA ${shape.m}${shape.m ? shape.p : 0}${String(shape.t).padStart(2, "0")}`;
  $("[data-cl]", root).textContent = s.cl.toFixed(2);
  $("[data-cp]", root).textContent = `${(Math.sqrt(1 - s.cpMin)).toFixed(2)} times the wind`;
  $("[data-note]", root).hidden = Math.abs(shape.a) < 11;
  if (job) ask = true; else plan();
}

function plan() { ask = false; job = { s, H: VIEW.w / ratio, row: 0, img: new ImageData(gx, gy), field: new Float32Array(gx * gy * 2) }; }

function work(budget) {
  const end = performance.now() + budget, { img, H } = job;
  while (job.row < gy && performance.now() < end) {
    const j = job.row++;
    for (let i = 0; i < gx; i++) {
      const [u, v] = velocity(job.s, VIEW.x + (i + 0.5) / gx * VIEW.w, (0.5 - (j + 0.5) / gy) * H), k = j * gx + i, cp = 1 - u * u - v * v;
      job.field[2 * k] = u; job.field[2 * k + 1] = v;
      const c = Math.max(-1, Math.min(1, cp < 0 ? cp / 1.6 : cp)), q = Math.abs(c) ** 0.75, to = c < 0 ? [21, 78, 190] : [205, 62, 28];
      for (let n = 0; n < 3; n++) img.data[k * 4 + n] = [246, 248, 250][n] + (to[n] - [246, 248, 250][n]) * q;
      img.data[k * 4 + 3] = 255;
    }
  }
  if (job.row < gy) return;
  field = job.field; sheet.getContext("2d").putImageData(img, 0, 0); job = null;
  if (ask) plan();
}

stage($("canvas", root), (g, { w, h }, dt) => {
  if (Math.abs(w / h - ratio) > 0.01) { ratio = w / h; stale = true; }
  if (stale) compute();
  if (job) work(field ? 7 : 1000);
  const k = w / VIEW.w, X = x => (x - VIEW.x) * k, Y = y => h / 2 - y * k, H = h / k;
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high"; g.drawImage(sheet, 0, 0, w, h);
  g.strokeStyle = clear(tone.ink, 0.6); g.lineWidth = 1.4; g.beginPath();
  for (const d of dots) {
    const i = Math.max(0, Math.min(gx - 1, Math.floor((d.x - VIEW.x) / VIEW.w * gx))), j = Math.max(0, Math.min(gy - 1, Math.floor((0.5 - d.y / H) * gy))), q = 2 * (j * gx + i);
    d.u = field[q]; d.v = field[q + 1];
    g.moveTo(X(d.x), Y(d.y)); g.lineTo(X(d.x - d.u * 0.022), Y(d.y - d.v * 0.022));
    d.x += d.u * dt * 0.5; d.y += d.v * dt * 0.5; d.life -= dt;
    if (d.life < 0 || d.x > VIEW.x + VIEW.w) { d.x = Math.random() < 0.55 ? VIEW.x : VIEW.x + Math.random() * VIEW.w; d.y = (Math.random() - 0.5) * H; d.life = 1.5 + Math.random() * 2; }
  }
  g.stroke();
  g.fillStyle = tone.ink; g.beginPath(); contour.forEach(([x, y], i) => i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y))); g.closePath(); g.fill();
  const l = -s.cl * 0.16 * k, a = X(0.25), b = Y(shape.m / 100 + shape.t / 200) - 4;
  if (Math.abs(s.cl) > 0.05) { const y0 = s.cl > 0 ? b : Y(-shape.t / 200) + 4; g.strokeStyle = g.fillStyle = "#fff"; g.lineWidth = 9; g.beginPath(); g.moveTo(a, y0); g.lineTo(a, y0 + l); g.stroke(); g.strokeStyle = g.fillStyle = tone.ink; g.lineWidth = 5; g.beginPath(); g.moveTo(a, y0); g.lineTo(a, y0 + l); g.stroke(); const q = Math.sign(l); g.beginPath(); g.moveTo(a - 11, y0 + l); g.lineTo(a + 11, y0 + l); g.lineTo(a, y0 + l + q * 16); g.fill(); }
});
