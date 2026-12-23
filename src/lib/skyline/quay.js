// The riverwalk in the near reach: paving, planting, steps, lamps, docks.
import { MAT, T, WATER, alpha, clamp, lerp, mix, rng } from "./core.js";
import { smallBox } from "./massing.js";
import { person, tree } from "./street.js";
import { shore } from "./river.js";

const WALK = -3.6;

/** Points of a quay by distance along the water (metres from the bridge) and inland. */
export function quay(cam, side) {
  const cache = new Map();
  const line = (o) => {
    if (!cache.has(o)) cache.set(o, shore(cam, side, o));
    return cache.get(o);
  };
  const base = line(0), run = [0];
  base.slice(1).forEach((p, i) => run.push(run[i] + Math.hypot(p[0] - base[i][0], p[1] - base[i][1])));
  const at = (s, o) => {
    const l = line(o);
    let i = run.findIndex((r) => r >= s);
    if (i < 0) i = run.length - 1;
    if (i === 0) return l[0];
    const t = clamp((s - run[i - 1]) / (run[i] - run[i - 1] || 1));
    return [lerp(l[i - 1][0], l[i][0], t), lerp(l[i - 1][1], l[i][1], t)];
  };
  return { at, length: run.at(-1) };
}
const patch = (pen, q, s0, s1, o0, o1, y, y1 = y) => {
  const n = Math.max(2, Math.ceil((s1 - s0) / 3)), a = [], b = [];
  for (let i = 0; i <= n; i++) {
    const s = lerp(s0, s1, i / n), p = q.at(s, o0), r = q.at(s, o1);
    a.push(pen.cam.p(p[0], y, p[1])), b.unshift(pen.cam.p(r[0], y1, r[1]));
  }
  return a.concat(b);
};
const run = (pen, q, s0, s1, o, y) => patch(pen, q, s0, s1, o, o, y).slice(0, Math.max(2, Math.ceil((s1 - s0) / 3)) + 1);

/** Everything flat, painted with the banks. */
export function pavement(pen, side, plan) {
  const { cam, ctx } = pen, q = quay(cam, side), L = q.length, R = rng("pavement" + side), ink = alpha(T.night, 0.5);
  if (plan.drive) {
    // Wacker Drive follows the river round
    pen.poly(patch(pen, q, 1.5, L, 13, 33, 0), "#cfe3d9"), pen.poly(patch(pen, q, 0, L, 15.5, 25.5, 0), "#5b9aa2");
    for (const o of [15.5, 25.5]) pen.line(run(pen, q, 0, L, o, 0), 1.3, ink);
    for (let s = 2; s < L; s += 7) pen.line(run(pen, q, s, s + 3.4, 20.5, 0), 1.3, alpha("#f3f1dc", 0.85));
  } else pen.poly(patch(pen, q, 0, L, 13, 40, 0), "#d9e4d2");
  // paving joints, and a pale kerb by the water
  pen.poly(patch(pen, q, 0, L, 0, 1.1, WALK), "#eef0dc");
  for (let s = 1.5; s < L; s += 3) {
    pen.line([[s, 1.1], [s, 13]].map(([a, o]) => { const p = q.at(a, o); return cam.p(p[0], WALK, p[1]); }), 0.6, alpha(T.lake, 0.24));
    if (!plan.drive) pen.line([[s, 13.4], [s, 22]].map(([a, o]) => { const p = q.at(a, o); return cam.p(p[0], 0, p[1]); }), 0.6, alpha(T.lake, 0.2));
  }
  for (const o of [1.1, 4.4, 8.7]) pen.line(run(pen, q, 0, L, o, WALK), o > 2 ? 0.6 : 1, alpha(T.lake, o > 2 ? 0.24 : 0.6));
  // beds: soft-edged, each planted differently, in the river's own greens
  plan.lawns.forEach(([s0, s1, o0, o1, y], b) => {
    const G = ["#6fb3a6", "#4f9f98", "#7cb8a8", "#5ba7a4"][(b + (side > 0 ? 2 : 0)) % 4], n = Math.ceil((s1 - s0) * 1.4), mid = (o0 + o1) / 2, half = (o1 - o0) / 2;
    const outline = (g, h) => {
      const P = (t, d) => { const wob = 1 + 0.2 * Math.sin(t * 9 + b * 2.1) + 0.12 * Math.sin(t * 21 + b), end = Math.sqrt(Math.max(0, 1 - Math.abs(2 * t - 1) ** (4 + (b % 3) * 3))), p = q.at(lerp(s0, s1, t), mid + d * (half * wob * end * 0.86 + g)); return cam.p(p[0], y + h, p[1]); };
      return [...Array.from({ length: n + 1 }, (_, i) => P(i / n, -1)), ...Array.from({ length: n + 1 }, (_, i) => P(1 - i / n, 1))];
    };
    pen.poly(outline(0.45, 0), "#efe8cf"), pen.line(outline(0.45, 0), 1.1, ink, true);
    const g = outline(0, 0.3);
    pen.poly(g, G), pen.line(g, 0.9, ink, true);
    ctx.save(), pen.path(g), ctx.clip();
    for (let i = 0; i < (s1 - s0) * (o1 - o0) * 9; i++) {
      const p = q.at(lerp(s0, s1, R()), lerp(o0, o1, R())), v = cam.p(p[0], y + 0.3, p[1]), k = R(), l = 2 + R() * (b % 2 ? 5 : 3);
      pen.line([v, [v[0] + (R() - 0.3) * 1.6, v[1] - l]], 0.9, k < 0.5 ? alpha("#1f6468", 0.5) : k < 0.94 ? alpha("#c3e0c4", 0.75) : "#f3d9a0");
    }
    // a mown or stepping-stone path across the longer ones
    if (s1 - s0 > 15) for (let k = 0; k < 7; k++) { const p = q.at(lerp(s0, s1, 0.42 + k * 0.03), lerp(o0, o1, k / 6)), v = cam.p(p[0], y + 0.32, p[1]); ctx.fillStyle = "#e9e6cd", ctx.beginPath(), ctx.ellipse(v[0], v[1], 6, 3.4, 0, 0, 7), ctx.fill(); }
    ctx.restore();
  });
  if (plan.drive) for (const s of plan.crossings) for (let o = 15.9; o < 25; o += 1.5) pen.poly(patch(pen, q, s, s + 3.6, o, o + 0.8, 0), alpha("#f3f1dc", 0.85)); // crossings
  // broad steps between the two levels, somewhere to sit
  for (const [s0, s1] of plan.steps) {
    const n = 9, o = (i) => lerp(13, 6.4, i / n), y = (i) => lerp(0, WALK, i / n);
    for (let i = 0; i < n; i++) {
      pen.poly(patch(pen, q, s0, s1, o(i + 1), o(i), y(i)), i % 2 ? "#f0e9d0" : "#e6e6cf");
      const riser = patch(pen, q, s0, s1, o(i + 1), o(i + 1), y(i + 1), y(i));
      pen.poly(riser, side < 0 ? "#b7cfc0" : "#cfd9c4"), pen.line(run(pen, q, s0, s1, o(i + 1), y(i)), 0.9, ink);
    }
    for (const s of [s0, s1]) pen.line([q.at(s, 13), q.at(s, 6.4)].map((p, i) => cam.p(p[0], i ? WALK : 0, p[1])), 2, ink);
  }
}

/** Everything that stands up: returned as [x, z, radius, draw]. */
export function furniture(cam, side, plan) {
  const q = quay(cam, side), out = [], R = rng("furniture" + side), put = (s, o, r, fn) => { const p = q.at(s, o); out.push([p[0], p[1], r, (pen) => fn(pen, p[0], p[1])]); };
  const free = (s) => !plan.steps.some(([a, b]) => s > a - 1.5 && s < b + 1.5);
  for (let s = 6; s < q.length - 4; s += 15) put(s, 2.3, 0.4, (pen, x, z) => lamp(pen, x, z, WALK));
  for (let s = 9; s < q.length - 4; s += 7.5) if (free(s) && R() < 0.75) { const t = R(); put(s, 11.4, 0.9, (pen, x, z) => bench(pen, x, z, WALK, t)); }
  for (const [s, o] of plan.tables) put(s, o, 1, (pen, x, z) => cafe(pen, x, z, WALK));
  for (const [s0, s1] of plan.steps) for (let i = 0; i < (s1 - s0) * 0.9; i++) {
    const s = lerp(s0 + 0.6, s1 - 0.6, R()), k = 1 + Math.floor(R() * 7), o = lerp(13, 6.4, (k + 0.4) / 9), pose = R() < 0.7 ? "sit" : "stand";
    put(s, o, 0.3, (pen, x, z) => person(pen, x, z, lerp(0, WALK, k / 9), pose));
  }
  // shrubs and grasses standing in the beds
  plan.lawns.forEach(([s0, s1, o0, o1, y], b) => {
    for (let i = 0; i < (s1 - s0) * 0.55; i++) {
      const t = 0.08 + R() * 0.84, k = 0.55 + R() * 0.75, kind = (b + Math.floor(R() * 2)) % 3, seed = R();
      put(lerp(s0, s1, t), lerp(o0 + 0.9, o1 - 0.9, R()), 0.3, (pen, x, z) => shrub(pen, x, z, y + 0.3, k, kind, seed));
    }
  });
  for (const [s, len] of plan.docks) dock(q, s, len, out);
  // rail along the upper edge
  for (let s = 0; s < q.length - 3; s += 3) if (free(s + 1.5)) {
    const a = q.at(s, 13.1), b = q.at(s + 3, 13.1);
    out.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.2, (pen) => {
      pen.cam.sink = null; // the rail runs down the slope with the ground
      const P = (p, y) => pen.cam.p(p[0], y, p[1]), ink = pen.at(T.deep, a[1]);
      for (const y of [1.1, 0.62]) pen.line([P(a, y), P(b, y)], y > 1 ? 1.5 : 0.8, ink);
      for (let i = 0; i < 4; i++) pen.line([0, 1.1].map((y) => P([lerp(a[0], b[0], i / 4), lerp(a[1], b[1], i / 4)], y)), i ? 0.7 : 1.3, ink);
    }]);
  }
  return out;
}

function lamp(pen, x, z, y) {
  const { cam, ctx } = pen, s = cam.f / cam.p(x, y, z)[2], ink = pen.at(T.night, z), h = 4.6, c = cam.p(x, y + h, z);
  pen.line([cam.p(x, y, z), c], s * 0.17, ink), pen.line([[c[0] - s * 0.65, c[1]], [c[0] + s * 0.65, c[1]]], s * 0.12, ink);
  for (const d of [-0.65, 0.65]) {
    const p = [c[0] + d * s, c[1] - s * 0.32];
    pen.globes?.push([...p, s]);
    ctx.fillStyle = alpha("#ffd98c", 0.3), ctx.beginPath(), ctx.arc(...p, s * 0.72, 0, 7), ctx.fill();
    ctx.fillStyle = "#fff0c0", ctx.beginPath(), ctx.arc(...p, s * 0.3, 0, 7), ctx.fill(), (ctx.strokeStyle = ink), (ctx.lineWidth = 0.9), ctx.stroke();
  }
}
const SHRUB = [["#1b5358", "#3a8482", "#a5d0bd"], ["#2a6466", "#5a9c94", "#d6e2b8"], ["#1f5f66", "#4a97a0", "#b9e0dc"]];
function shrub(pen, x, z, y, r, kind, seed) {
  const { cam, ctx } = pen, p = cam.p(x, y, z), q = (cam.f / p[2]) * r, R = rng("shrub" + seed), [lo, mid, hi] = SHRUB[kind], ink = pen.at(T.night, z);
  const dot = (a, b, c, f) => (ctx.beginPath(), ctx.arc(a, b, c, 0, 7), (ctx.fillStyle = f), ctx.fill());
  if (seed < 0.3) { for (let i = 0; i < 13; i++) { const a = -1.57 + (i / 12 - 0.5) * 2; pen.line([p, [p[0] + Math.cos(a) * q * 0.7, p[1] + Math.sin(a) * q * 0.75], [p[0] + Math.cos(a) * q * 1.3, p[1] + Math.sin(a) * q * 1.05]], 1.2, i % 3 ? mid : hi); } return; }
  const l = Array.from({ length: 5 }, () => [p[0] + (R() - 0.5) * q * 1.5, p[1] - q * (0.2 + R() * 0.6), q * (0.4 + R() * 0.25)]);
  l.forEach(([a, b, c]) => dot(a, b, c + 0.9, ink)), l.forEach(([a, b, c]) => (dot(a, b, c, lo), dot(a - c * 0.25, b - c * 0.28, c * 0.64, mid)));
  for (let i = 0; i < 8; i++) dot(p[0] + (R() - 0.65) * q * 1.5, p[1] - q * (0.35 + R() * 0.8), 0.6 + R() * 0.7, i < 2 && seed > 0.7 ? "#f0b48c" : hi);
}
/** A raised stone bed full of shrubs, x and z at its middle. */
export function bed(pen, x, z, w, d, y = 0, trees = 0) {
  const R = rng(`bed${x}${z}`), n = Math.round(w * d * 0.55), l = Array.from({ length: n }, () => [x + (R() - 0.5) * (w - 1), z + (R() - 0.5) * (d - 0.9), 0.55 + R() * 0.6, Math.floor(R() * 3), R()]).sort((p, q) => q[1] - p[1]);
  smallBox(pen, x - w / 2, x + w / 2, z - d / 2, z + d / 2, y, y + 0.7, "lime");
  for (const [u, v, r, kind, seed] of l) shrub(pen, u, v, y + 0.6, r, kind, seed);
  for (let i = 0; i < trees; i++) tree(pen, x + ((i + 0.5) / trees - 0.5) * w, z, y + 0.6, 1.7 + R() * 0.5);
}
/** A market stall: striped awning, crates of fruit, somebody serving. */
export function stall(pen, x, z) {
  const { cam } = pen, s = cam.f / cam.p(x, 0, z)[2], ink = pen.at(T.night, cam.p(x, 0, z)[2]), R = rng(`stall${x}${z}`), P = (u, v, w) => cam.p(x + u, v, z + w), stripe = ["#d98a66", "#4f9f98", "#e8b86c"][Math.floor(R() * 3)];
  person(pen, x + 0.3, z + 0.4, 0, "stand");
  smallBox(pen, x - 1.7, x + 1.7, z - 0.9, z - 0.2, 0, 1, "wood");
  for (let i = 0; i < 9; i++) { const c = P(-1.4 + i * 0.35, 1.15, -0.6); pen.ctx.beginPath(), pen.ctx.arc(c[0], c[1], s * 0.17, 0, 7), (pen.ctx.fillStyle = ["#e0b469", "#d98a66", "#8fc3a0"][i % 3]), pen.ctx.fill(); }
  for (const u of [-1.8, 1.8]) pen.line([P(u, 0, -1.1), P(u, 2.5, -1.1)], 1, ink);
  for (let i = 0; i < 8; i++) {
    const u = -2 + i / 2, c = i % 2 ? T.cream : stripe;
    pen.poly([P(u, 3.1, 1.1), P(u + 0.5, 3.1, 1.1), P(u + 0.5, 2.5, -1.2), P(u, 2.5, -1.2)], c), pen.poly([P(u, 2.5, -1.2), P(u + 0.5, 2.5, -1.2), P(u + 0.5, 2.05, -1.2), P(u, 2.05, -1.2)], mix(c, T.deep, 0.16));
  }
  pen.line([P(-2, 3.1, 1.1), P(2, 3.1, 1.1), P(2, 2.5, -1.2), P(2, 2.05, -1.2), P(-2, 2.05, -1.2), P(-2, 2.5, -1.2)], 1.1, ink, true);
}
function bench(pen, x, z, y, t) {
  smallBox(pen, x - 1, x + 1, z - 0.35, z + 0.35, y + 0.35, y + 0.55, "wood");
  smallBox(pen, x - 1, x + 1, z + 0.3, z + 0.42, y + 0.55, y + 1.05, "wood");
  if (t < 0.45) person(pen, x - 0.3, z - 0.1, y, "sit");
}
function cafe(pen, x, z, y) {
  const { cam } = pen, s = cam.f / cam.p(x, y, z)[2], ink = pen.at(T.night, z), a = cam.p(x, y + 2.5, z), w = 1.75 * s;
  person(pen, x - 1.1, z + 0.4, y, "sit");
  pen.line([cam.p(x, y, z), a], 1.4, ink);
  const rim = Array.from({ length: 9 }, (_, i) => [a[0] + w * Math.cos((i / 8) * 2 * Math.PI), a[1] + 0.62 * s + w * 0.5 * Math.sin((i / 8) * 2 * Math.PI)]), top = [a[0], a[1] - 0.15 * s];
  for (let i = 0; i < 8; i++) pen.poly([rim[i], rim[i + 1], top], i % 2 ? T.cream : "#e9b968"), pen.line([rim[i], top], 0.7, alpha(T.night, 0.5));
  pen.line(rim, 1.2, ink, true);
}
/** Floating dock with launches tied up on its river side. */
function dock(q, s0, len, out) {
  const a = q.at(s0, -2.6), b = q.at(s0 + len, -2.6), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  out.push([mid[0], mid[1], 0.6, (pen) => {
    const P = (p, y) => pen.cam.p(p[0], y, p[1]), ink = pen.at(T.night, mid[1]), c = q.at(s0 + len, -0.6), d = q.at(s0, -0.6);
    const top = [P(a, WATER + 0.7), P(b, WATER + 0.7), P(c, WATER + 0.7), P(d, WATER + 0.7)], side = [P(a, WATER), P(b, WATER), P(b, WATER + 0.7), P(a, WATER + 0.7)];
    pen.poly(side, tone3(0)), pen.line(side, 1, ink, true), pen.poly(top, MAT.wood[0]), pen.line(top, 1.1, ink, true);
    for (let i = 1; i < len / 0.9; i++) { const t = (i * 0.9) / len; pen.line([[lerp(top[0][0], top[1][0], t), lerp(top[0][1], top[1][1], t)], [lerp(top[3][0], top[2][0], t), lerp(top[3][1], top[2][1], t)]], 0.6, alpha(T.night, 0.35)); }
  }]);
  const n = Math.floor(len / 8.5);
  for (let i = 0; i < n; i++) {
    const p = q.at(s0 + 4.4 + i * 8.5, -4.4), e = q.at(s0 + 4.9 + i * 8.5, -4.4), dir = Math.atan2(e[1] - p[1], e[0] - p[0]);
    out.push([p[0], p[1] - 0.4, 0.5, (pen) => launch(pen, p[0], p[1], dir, i)]);
  }
}
const tone3 = (i) => MAT.wood[2 - i];
/** A small wooden launch: varnished foredeck, canvas cover or open cockpit. */
function launch(pen, x, z, dir, i) {
  const C = Math.cos(dir), S = Math.sin(dir), P = (u, v, y) => pen.cam.p(x + u * C - v * S, WATER + y, z + u * S + v * C), ink = pen.at(T.night, z);
  const hull = (k, y) => [[-3.3, -1], [1.4, -1.15], [3.7, 0], [1.4, 1.15], [-3.3, 1]].map(([u, v]) => P(u * k, v * k, y));
  pen.poly(hull(1.12, 0), alpha(T.deep, 0.35));
  const lo = hull(0.9, 0), hi = hull(1, 0.95), col = ["#f7efda", "#1d5e6a", "#c77f5c", "#8ccbcd"][i % 4];
  lo.forEach((p, k) => { const m = (k + 1) % 5; pen.poly([p, lo[m], hi[m], hi[k]], mix(col, T.lake, 0.25)); });
  pen.poly(hi, col), pen.line(hi, 1.3, ink, true);
  pen.poly(hull(0.8, 0.96), i % 2 ? "#e6b27a" : "#e9e2c8"), pen.line(hull(0.8, 0.96), 0.8, ink, true);
  pen.poly([P(-2.2, -0.7, 0.98), P(0.7, -0.75, 0.98), P(0.7, 0.75, 0.98), P(-2.2, 0.7, 0.98)], i % 3 ? "#2b5a60" : "#bfe3df");
  pen.line([P(0.8, -0.85, 1.5), P(1.1, 0, 1.7), P(0.8, 0.85, 1.5)], 1.6, "#e9f6f2");
}
