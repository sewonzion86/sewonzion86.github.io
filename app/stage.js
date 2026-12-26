export const $ = (s, root = document) => root.querySelector(s);
export const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
export const phone = Math.min(innerWidth, innerHeight) < 600;

const css = getComputedStyle(document.documentElement);
export const tone = Object.fromEntries(["ink", "soft", "mid", "line", "tint", "hover", "paper", "blue", "red", "bad", "flame"].map(n => [n, css.getPropertyValue(`--${n}`).trim()]));
export const clear = (color, share) => color + Math.round(share * 255).toString(16).padStart(2, "0");

const parts = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)).concat(c.length > 7 ? parseInt(c.slice(7), 16) / 255 : 1);
const keep = (v, top) => Math.min(Math.max(v, 0), top);
export function eased(stops, count = 16) {
  const x = stops.map(s => s[0]), y = stops.map(s => parts(s[1])), last = x.length - 1;
  const slope = y.map((c, i) => c.map((_, n) => i && i < last ? (y[i + 1][n] - y[i - 1][n]) / (x[i + 1] - x[i - 1]) : 0));
  return Array.from({ length: count + 1 }, (_, k) => {
    const t = x[0] + (x[last] - x[0]) * k / count, i = Math.min(x.filter(v => v <= t).length - 1, last - 1), d = x[i + 1] - x[i], q = (t - x[i]) / d, r = 1 - q;
    const c = y[i].map((a, n) => (1 + 2 * q) * r * r * a + q * r * r * d * slope[i][n] + q * q * (3 - 2 * q) * y[i + 1][n] - q * q * r * d * slope[i + 1][n]);
    return [t, `rgba(${c.slice(0, 3).map(v => Math.round(keep(v, 255))).join()},${keep(c[3], 1).toFixed(3)})`];
  });
}
export const fill = (gradient, stops) => { for (const [t, c] of stops) gradient.addColorStop(t, c); return gradient; };

const spare = document.createElement("canvas");
export function together(g, share, draw) {
  const c = spare.getContext("2d"), { width, height } = g.canvas;
  if (spare.width !== width || spare.height !== height) { spare.width = width; spare.height = height; }
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, width, height); c.setTransform(g.getTransform());
  draw(c);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = share; g.drawImage(spare, 0, 0); g.restore();
}

export function stage(canvas, draw) {
  const g = canvas.getContext("2d"), box = { w: 0, h: 0 };
  const size = () => {
    const r = canvas.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
    box.w = r.width; box.h = r.height;
    canvas.width = Math.round(r.width * d); canvas.height = Math.round(r.height * d);
    g.setTransform(d, 0, 0, d, 0, 0);
  };
  new ResizeObserver(() => { size(); draw(g, box, 0); }).observe(canvas);
  let seen = false, last = 0, frame = 0;
  const loop = now => {
    if (!seen) { frame = 0; return; }
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    draw(g, box, dt);
    frame = requestAnimationFrame(loop);
  };
  new IntersectionObserver(([e]) => {
    seen = e.intersectionRatio > 0.1;
    if (seen && !frame) { last = performance.now(); frame = requestAnimationFrame(loop); }
  }, { threshold: [0, 0.1, 0.2] }).observe(canvas);
  size();
  return box;
}

export function slider(root, name, show, change) {
  const input = $(`[name="${name}"]`, root), out = input.parentElement.querySelector("output");
  const update = () => { out.textContent = show(+input.value); };
  input.addEventListener("input", () => { update(); change(+input.value); });
  update();
  return { get value() { return +input.value; }, set value(v) { input.value = v; update(); } };
}

export function choose(buttons, pick) {
  const set = b => { buttons.forEach(x => x.setAttribute("aria-pressed", x === b)); pick(b.value); };
  buttons.forEach(b => b.addEventListener("click", () => set(b)));
  return v => set([...buttons].find(b => b.value === v));
}
