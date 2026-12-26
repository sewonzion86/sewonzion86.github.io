import test from "node:test";
import assert from "node:assert/strict";
import * as titan from "../app/titan-physics.js";
import { fly } from "../app/rocket-physics.js";
import { behind, ramps, corners } from "../app/shock-theory.js";
import { Tunnel, polygons } from "../app/tunnel-solver.js";
import { naca, solve, velocity } from "../app/airfoil-physics.js";
import { Quad } from "../app/quad-physics.js";
import { add } from "../tools/score.mjs";

const D = Math.PI / 180, near = (a, b, t, m) => assert.ok(Math.abs(a - b) <= t, `${m || ""} ${a} should be ${b} within ${t}`);

test("the autopilot lands in every wind, also with one engine off", () => {
  for (const windScale of [0, 1, 2, 3, 4]) for (const height of [0, 300, 100, 40]) {
    const sim = titan.start({ windScale, auto: true });
    while (!sim.done) titan.step(sim, height && sim.s[1] < height ? titan.KEY.fail : 0);
    const r = titan.judge(sim);
    assert.ok(r.safe, JSON.stringify({ windScale, height, ...r }));
  }
});

test("gravity and falling speed on Titan", () => {
  near(titan.gravity(0), 1.354, 0.001);
  const P = titan.TITAN, v = Math.sqrt(2 * 1200 * 1.354 / (P.rho * P.Cd * Math.PI * (P.D / 2) ** 2));
  near(v, 29.2, 0.4, "terminal speed");
});

function pilot(windScale) {
  const sim = titan.start({ windScale }), log = [];
  let keys = 0;
  while (!sim.done) {
    const [x, h, u, v] = sim.s, want = -Math.max(1, h * 0.065);
    keys = (v < want ? 1 : 0) | (-x * 0.06 - u > 0.4 ? 4 : -x * 0.06 - u < -0.4 ? 2 : 0);
    if (!log.length || log[log.length - 1][1] !== keys) log.push([sim.tick, keys]);
    titan.step(sim, keys);
  }
  return { log, code: titan.encode(log, windScale), landing: titan.judge(sim) };
}

test("a flight code gives the same landing again", () => {
  const { code, landing } = pilot(titan.WIND);
  assert.deepEqual(titan.replay(code), landing);
  assert.equal(titan.replay("T1-2-hello world"), null);
});

test("the score board keeps the best landing and refuses nonsense", () => {
  const bad = add([], "someone", "rm -rf"), crash = add([], "someone", "T1-2-0_0");
  assert.equal(bad.board.length, 0); assert.equal(crash.board.length, 0);
});

test("the score board refuses another wind and a copied flight", () => {
  const own = pilot(titan.WIND), calm = pilot(0), first = add([], "first", own.code);
  assert.ok(own.landing.whole && calm.landing.whole);
  assert.equal(first.board.length, 1);
  assert.equal(add([], "cheat", calm.code).board.length, 0);
  const [start, ...rest] = own.log, padded = titan.encode([start, [start[0] + 1, start[1]], ...rest], titan.WIND);
  assert.notEqual(padded, own.code);
  for (const code of [own.code, padded]) assert.equal(add(first.board, "cheat", code, first.flown).board.length, 1);
  assert.equal(add(first.board, "first", own.code, first.flown).board.length, 1);
});

test("rocket: height, sinking speed and what the steering does", () => {
  const good = fly({ wind: 1.5 });
  near(good.top, 243, 3, "reference flight 243 m");
  near(fly({ wind: 0, crooked: 0 }).landing, 5.56, 0.05, "weight equals drag");
  assert.ok(Math.abs(good.burnout.lean) < 3 && Math.abs(fly({ control: false, wind: 1.5 }).burnout.lean) > 15);
});

test("ramps of the Mach 5 inlet", () => {
  const r = ramps(5, [7.6 * D, 7 * D, 9.4 * D]), c = corners(5, [7.6 * D, 7 * D, 9.4 * D], 0.869);
  [[17.2, 4.24], [26.4, 3.69], [37.5, 3.09]].forEach(([a, m], i) => { near(r[i].shock / D, a, 0.06); near(r[i].mach, m, 0.006); });
  near(c.points[2][0], 0.673, 0.001); near(c.lip[1], 0.269, 0.001);
});

for (const [mach, turn] of [[2, 10], [3, 15], [5, 20]]) test(`wind tunnel: wedge of ${turn} degrees at Mach ${mach}`, () => {
  const nx = 160, ny = 90, t = new Tunnel(nx, ny, mach), x0 = nx * 0.12, exact = behind(mach, turn * D);
  const g = polygons([[[x0, 0], [nx * 3, (nx * 3 - x0) * Math.tan(turn * D)], [nx * 3, -nx], [x0, -nx]]]);
  t.shape(g.inside, g.normal);
  for (let i = 0; i < 1150; i++) t.step();
  const limit = (1 + exact.pressure) / 2.8, P = [];
  for (let i = 48; i < 152; i++) for (let j = ny - 1; j > 0; j--) { const k = j * nx + i; if (t.p[k] > limit) { if (j < ny - 6) P.push([i, j + (t.p[k] - limit) / (t.p[k] - t.p[k + nx])]); break; } }
  const mx = P.reduce((a, p) => a + p[0], 0) / P.length, my = P.reduce((a, p) => a + p[1], 0) / P.length;
  near(Math.atan(P.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0) / P.reduce((a, p) => a + (p[0] - mx) ** 2, 0)) / D, exact.angle / D, 0.3, "shock angle");
  const [i, h] = P[Math.floor(P.length * 0.7)], wall = (i - x0) * Math.tan(turn * D), k = Math.round(wall + (h - wall) * 0.6) * nx + i;
  near(t.machAt(k), exact.mach, 0.03, "Mach number"); near(t.p[k] * 1.4, exact.pressure, 0.05, "pressure");
});

test("wing: same lift as the Python panel method", () => {
  for (const [m, p, a, cl, cm] of [[0.02, 0.4, 4, 0.7355, -0.0593], [0, 0, 5, 0.6023, -0.0064], [0.04, 0.4, -2, 0.2656, -0.1048]]) { const s = solve(naca(m, p, 0.12), a); near(s.cl, cl, 1e-4); near(s.cm, cm, 1e-4); }
  const [u, v] = velocity(solve(naca(0.02, 0.4, 0.12), 4), 0.3, 0.3);
  near(u, 1.206, 1e-3); near(v, 0.0754, 1e-3);
});

test("quadcopter: same flight as the Python model, and it comes back after a push", () => {
  const q = new Quad(); q.attitude = [0, 0, 0, 0];
  for (let i = 0; i < 5000; i++) { if (i === 500) q.attitude = [1, 0.1, 0.1, 0.2]; q.step(0.002); }
  near(q.x[0], -43.7, 0.1); near(q.x[1], 30.04, 0.1); near(q.x[2], -1, 1e-3);
  const r = new Quad(); r.goal = [2, -3, 1.2];
  for (let i = 0; i < 2000; i++) r.step();
  r.push = [5, 0, 0]; r.spin = [0, -0.055, 0]; for (let i = 0; i < 40; i++) r.step();
  r.push = [0, 0, 0]; r.spin = [0, 0, 0]; for (let i = 0; i < 2500; i++) r.step();
  near(r.x[0], 2, 0.05); near(r.x[1], -3, 0.05); near(r.x[2], -1.2, 0.02);
});
