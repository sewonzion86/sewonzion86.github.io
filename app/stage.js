export const $ = (s, root = document) => root.querySelector(s);
export const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
export const phone = Math.min(innerWidth, innerHeight) < 600;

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
    seen = e.isIntersecting;
    if (seen && !frame) { last = performance.now(); frame = requestAnimationFrame(loop); }
  }, { rootMargin: "80px" }).observe(canvas);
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
