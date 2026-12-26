import { $, slider, choose, tone } from "./stage.js";

const root = $("#cad"), holder = $(".scene", root), words = $(".hint", root);
let begun = false;

async function load(name) {
  const r = await fetch(`models/${name}.bin`);
  if (!r.ok) throw new Error(r.status);
  const raw = await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer(), n = new DataView(raw).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n)));
  let at = 4 + n;
  const parts = head.parts.map(([v, f]) => {
    const p = new Int16Array(raw.slice(at, at + v * 6)); at += v * 6;
    const wide = v > 65535, size = f * 3 * (wide ? 4 : 2), i = wide ? new Uint32Array(raw.slice(at, at + size)) : new Uint16Array(raw.slice(at, at + size)); at += size + (!wide && f * 3 % 2 ? 2 : 0);
    return { p, i };
  });
  return { ...head, parts };
}

async function begin() {
  begun = true;
  try {
    const [T, { OrbitControls }] = await Promise.all([import("three"), import("../vendor/OrbitControls.js")]);
    const view = new T.WebGLRenderer({ antialias: true });
    view.setPixelRatio(Math.min(devicePixelRatio, 2)); view.localClippingEnabled = true;
    holder.prepend(view.domElement);
    const scene = new T.Scene(), eye = new T.PerspectiveCamera(32, 1, 0.1, 60), hold = new OrbitControls(eye, view.domElement);
    scene.background = new T.Color(tone.tint);
    eye.position.set(3.1, 2.1, 3.6); hold.enableDamping = true; hold.enableZoom = false; hold.enablePan = false; hold.autoRotate = true; hold.autoRotateSpeed = 1.3;
    view.domElement.style.touchAction = "pan-y";
    view.domElement.addEventListener("pointerdown", () => { hold.autoRotate = false; });
    scene.add(new T.HemisphereLight("#ffffff", "#8f9fb8", 1.9));
    for (const [x, y, z, a] of [[4, 6, 3, 2.4], [-5, 2, -2, 1.1]]) { const l = new T.DirectionalLight("#ffffff", a); l.position.set(x, y, z); scene.add(l); }
    const plane = new T.Plane(new T.Vector3(0, 0, -1), 2), tones = ["#8f9eb3", tone.blue, "#c5cdd8", "#d8a23c", "#5a697f", tone.red, "#aebacb", "#2f7f8c"];
    let group = new T.Group(), parts = [], open = 0, depth = 1, token = 0;
    group.rotation.x = -Math.PI / 2; scene.add(group);
    const place = () => { for (const q of parts) q.mesh.position.copy(q.way).multiplyScalar(open); group.scale.setScalar(1 / (1 + open * 0.8)); plane.constant = depth; };
    const apart = slider(root, "apart", v => v ? `${v}%` : "together", v => { open = v / 100; place(); });
    const cut = slider(root, "cut", v => v ? `${v}%` : "whole", v => { depth = 1.02 - v / 100 * 1.1; if (!v) depth = 9; place(); });
    const show = async name => {
      const mine = ++token;
      words.textContent = "Loading the parts";
      try {
        const m = await load(name);
        if (mine !== token) return;
        group.clear(); parts = [];
        const boxes = m.parts.map(({ p, i }) => {
          const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(Float32Array.from(p, v => v / 32000), 3)); g.setIndex(new T.BufferAttribute(i, 1)); g.computeVertexNormals(); g.computeBoundingBox();
          return g;
        });
        boxes.forEach((g, n) => {
          const c = g.boundingBox.getCenter(new T.Vector3()), s = g.boundingBox.getSize(new T.Vector3()), way = c.clone().multiplyScalar(1.25);
          if (c.length() < 0.06) way.set(0, 0, 0);
          const mesh = new T.Mesh(g, new T.MeshStandardMaterial({ color: tones[n % tones.length], metalness: 0.35, roughness: 0.48, side: T.DoubleSide, clippingPlanes: [plane] }));
          group.add(mesh); parts.push({ mesh, way, s });
        });
        apart.value = 0; cut.value = 0; open = 0; depth = 9; place();
        $("[data-parts]", root).textContent = m.parts.length; $("[data-size]", root).textContent = m.box.map(v => v.toFixed(0)).join(" × ") + " mm";
        words.textContent = "Drag to turn it";
      } catch { words.textContent = "The model did not load. Check your connection and pick it again."; }
    };
    choose(root.querySelectorAll("[name=model]"), show)("ball-valve");
    const fit = () => { const w = holder.clientWidth, h = holder.clientHeight; view.setSize(w, h); eye.aspect = w / h; eye.fov = w / h < 1.2 ? 40 : 30; eye.updateProjectionMatrix(); };
    new ResizeObserver(fit).observe(holder); fit();
    let on = false;
    const loop = () => { if (!on) return; const n = new T.Vector3(0, 0, -1); plane.normal.copy(n); hold.update(); view.render(scene, eye); requestAnimationFrame(loop); };
    new IntersectionObserver(([e]) => { const was = on; on = e.isIntersecting; if (on && !was) loop(); }).observe(holder);
  } catch { words.textContent = "This browser cannot show 3D. The models are in the repository."; }
}
new IntersectionObserver(([e], o) => { if (e.isIntersecting && !begun) { o.disconnect(); begin(); } }, { rootMargin: "500px" }).observe(root);
