// A fire boat with its water jets, and two sailboats. All movers: (pen, x, z, way), way 1 sails to the right.
import { Camera, T, WATER, alpha, clamp, lerp, mix, rng, tone } from "./core.js";

const RED = ["#d9593f", "#b8432f", "#6d3534"], WHITE = ["#fffaea", "#e9eedf", "#8fbcc0"], BLACK = ["#2c5a64", "#1a414b", "#0f2f38"], BRASS = ["#f7dfa6", "#cfa250", "#7a5b2c"], TEAK = ["#e6b27a", "#bd8a5c", "#7c6450"], NAVY = ["#2a6f7c", "#1c5563", "#0f3a46"];

/** Boat-builder's tools: u forward, v up from the water, w away from us, in metres. */
function yard(pen, x, z, way) {
  const { cam, ctx } = pen, s = cam.f / cam.p(x, WATER, z)[2], ink = pen.at(T.night, z), P = (u, v, w = 0) => cam.p(x + u * way, WATER + v, z + w), ew = clamp(s * 0.13, 0.6, 2);
  const line = (l, w, c) => pen.line(l.map((p) => P(...p)), w, c), dot = (p, r, c) => (ctx.beginPath(), ctx.arc(p[0], p[1], r, 0, 7), (ctx.fillStyle = c), ctx.fill());
  const flat = (l, c, w = ew) => { const q = l.map((p) => P(...p)); pen.poly(q, c), w && pen.line(q, w, ink, true); return q; };
  /** An upright body on a convex plan [[u, w]…]: the sides we see, then its top. lo, hi: heights, or functions of u. bands: [from, to, colour] up the side, 0..1. */
  const body = (plan, lo, hi, mat, top, bands = [], each, round) => {
    const a = typeof lo === "function" ? lo : () => lo, b = typeof hi === "function" ? hi : () => hi, cu = plan.reduce((n, p) => n + p[0], 0) / plan.length, cw = plan.reduce((n, p) => n + p[1], 0) / plan.length;
    const seen = plan.map((p, i) => {
      const q = plan[(i + 1) % plan.length];
      let nu = q[1] - p[1], nw = p[0] - q[0];
      const L = Math.hypot(nu, nw) || 1, m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      if (nu * (m[0] - cu) + nw * (m[1] - cw) < 0) (nu = -nu), (nw = -nw);
      return { p, q, m, t: clamp((-0.76 * nu * way - 0.65 * nw) / L), on: (cam.x - x - m[0] * way) * nu * way + (cam.z - z - m[1]) * nw > 0 };
    }).filter((f) => f.on).sort((f, g) => g.m[1] - f.m[1]);
    for (const { p, q, t } of seen) {
      const at = (g, k) => { const c = p.map((v, i) => lerp(v, q[i], g)); return P(c[0], lerp(a(c[0]), b(c[0]), k), c[1]); }, quad = (g0, k0, g1, k1) => [at(g0, k0), at(g1, k0), at(g1, k1), at(g0, k1)];
      pen.poly(quad(0, 0, 1, 1), tone(mat, t));
      for (const [k0, k1, m] of bands) pen.poly(quad(0, k0, 1, k1), tone(m, t));
      each?.(quad, Math.hypot(q[0] - p[0], q[1] - p[1]), t);
      if (round) pen.line([at(0, 0), at(1, 0)], ew * 1.2, ink), pen.line([at(0, 1), at(1, 1)], ew, ink);
      else pen.line(quad(0, 0, 1, 1), ew, ink, true);
    }
    if (round) for (const i of [0, plan.length - 1, plan.length >> 1]) seen.some((f) => f.p === plan[i] || f.q === plan[i]) && line([[plan[i][0], a(plan[i][0]), plan[i][1]], [plan[i][0], b(plan[i][0]), plan[i][1]]], ew, ink);
    if (top) flat(plan.map(([u, w]) => [u, b(u), w]), top);
  };
  const wake = (L, hw, run) => {
    const R = rng("wake" + L);
    for (let i = 0; i < 40; i++) for (const d of [-1, 1]) {
      const t = i / 40, p = P(-L - t * run - R(), 0, d * (hw * 0.7 + t * run * 0.17));
      pen.line([[p[0] - s * 1.2 * (1 - t), p[1]], [p[0] + s * 0.8, p[1]]], 2.3 * (1 - t) + 0.5, alpha("#f4faf0", 0.85 * (1 - t)));
    }
    for (let i = 0; i < 12; i++) line([[L * (1 - i * 0.05), 0, -0.2 - i * hw * 0.09], [L * (1 - i * 0.05) - 1, 0, -0.45 - i * hw * 0.09]], ew * 1.1, alpha("#f4faf0", 0.9 - i * 0.05)); // bow wave
  };
  /** Its picture on the water, torn into strips. l: [half width, middle, height, colour] */
  const mirror = (l) => {
    if (cam.mirror) return;
    const R = rng("glint");
    for (const [half, mid, tall, c] of l) for (let v = 0.3; v < tall; v += 0.34) {
      const t = v / tall, p = P(mid + (R() - 0.5) * half * 0.3 * t, -v * 0.8, 0), w = half * s * (1 - t * 0.55) * (0.6 + R() * 0.5);
      pen.line([[p[0] - w, p[1]], [p[0] + w, p[1]]], s * 0.19, alpha(c, 0.42 * (1 - t)));
    }
  };
  const man = (u, v, w, coat, pose = 0, sits = false) => {
    sits || line([[u, v, w], [u + pose, v + 0.8, w]], s * 0.34 + 1.2, ink), line([[u + pose, v + 0.7, w], [u + pose * 1.4, v + 1.35, w]], s * 0.46 + 1.2, ink), line([[u + pose, v + 0.7, w], [u + pose * 1.4, v + 1.35, w]], s * 0.46, coat);
    const h = P(u + pose * 1.5, v + 1.75, w);
    dot(h, s * 0.21 + 0.6, ink), dot(h, s * 0.21, "#c99a78");
  };
  return { P, s, ink, ew, line, dot, flat, body, wake, mirror, man };
}

/** A hull seen from above, stern square, bow drawn in to a point; symmetrical, the stem in the middle of the list. */
const lines = (L, hw, stern) => {
  const side = Array.from({ length: 13 }, (_, i) => { const u = lerp(-L, L, i / 12), t = u / L; return [u, hw * (t < -0.1 ? lerp(1, stern, ((-0.1 - t) / 0.9) ** 2) : 1 - ((t + 0.1) / 1.1) ** 2.4)]; });
  return [...side.map(([u, w]) => [u, -w]), ...side.slice(0, -1).reverse()];
};
const box = (u0, u1, hw) => [[u0, -hw], [u1, -hw], [u1, hw], [u0, hw]];
const HULL = 13.5, BEAM = 3.5, DECK = (u) => 2 + 1.3 * Math.max(0, u / HULL) ** 2;
const GUNS = [[9.6, 4.1, 0], [-8.2, 6.6, 0]]; // the monitors that throw water: foredeck, and the aft end of the house roof

/** Both jets as world points [x, y, z], nozzle first, water last: for drawing, and for whoever animates them. */
export const jetPaths = (x, z, way = 1) => [[0, 21.7, 9.5, 4], [1, -15.4, 8.5, 7]].map(([g, reach, rise, off]) => Array.from({ length: 33 }, (_, i) => {
  const t = i / 32, [u, v, w] = GUNS[g];
  return [x + way * (u + (reach > 0 ? 2.3 : -2.3) + reach * t), WATER + v + 0.7 - (v + 0.7) * t + 4 * rise * t * (1 - t), z + w + off * t];
}));
/** The jets alone. o.only: 0 or 1 for a single one; o.to: how much of the arc is there, 0..1. */
export function fireJets(pen, x, z, way = 1, o = {}) {
  const { cam, ctx } = pen, s = cam.f / cam.p(x, WATER, z)[2], R = rng("jets"), { only, to = 1 } = o;
  jetPaths(x, z, way).forEach((l, n) => {
    if (only !== undefined && n !== only) return;
    const q = l.slice(0, Math.max(2, Math.round(to * 32) + 1)).map((p) => cam.p(...p));
    const ribbon = (a, b, c) => { const e = q.map((p, i) => { const m = q[i + 1] ?? p, k = q[i - 1] ?? p, L = Math.hypot(m[0] - k[0], m[1] - k[1]) || 1, w = lerp(a, b, i / 32) * s; return [[p[0] - ((m[1] - k[1]) / L) * w, p[1] + ((m[0] - k[0]) / L) * w], [p[0] + ((m[1] - k[1]) / L) * w, p[1] - ((m[0] - k[0]) / L) * w]]; }); pen.poly([...e.map((p) => p[0]), ...e.map((p) => p[1]).reverse()], c); };
    ribbon(0.22, 0.95, alpha(T.lake, 0.4)), ribbon(0.13, 0.7, alpha("#d9f0ee", 0.75)), ribbon(0.08, 0.24, "#ffffff");
    // it frays as it falls
    for (let i = 0; i < 110; i++) {
      const t = 0.3 + 0.7 * R() ** 0.7, p = q[Math.round(t * 32)];
      if (!p) continue;
      const a = p[0] + (R() - 0.5) * s * 2.2 * t, b = p[1] + (R() - 0.2) * s * 2 * t;
      pen.line([[a, b], [a, b + s * (0.15 + R() * 0.45)]], clamp(s * 0.09, 0.7, 1.4), alpha("#ffffff", 0.4 + R() * 0.5));
    }
    if (to < 1) return;
    const e = q.at(-1);
    for (const [r, a] of [[3.1, 0.35], [2.1, 0.6]]) ctx.beginPath(), ctx.ellipse(e[0], e[1], r * s, r * s * 0.36, 0, 0, 7), (ctx.strokeStyle = alpha("#f4faf0", a)), (ctx.lineWidth = 1.3), ctx.stroke();
    for (let i = 0; i < 46; i++) { const a = (R() - 0.5) * 3.4, h = R() * 1.9 * (1 - Math.abs(a) / 2); ctx.beginPath(), ctx.arc(e[0] + a * s, e[1] - h * s, s * (0.1 + R() * 0.24), 0, 7), (ctx.fillStyle = alpha("#ffffff", 0.5 + R() * 0.45)), ctx.fill(); }
  });
}

/** After the boat on this river: all red under white roofs, a dark wheelhouse well forward, mast behind it. o.jets: false leaves the water to `fireJets`. */
export function fireBoat(pen, x, z, way = 1, o = {}) {
  const Y = yard(pen, x, z, way), { P, s, ink, ew, line, dot, flat, body, wake, mirror, man } = Y, { ctx } = pen, d = DECK, coat = "#e9c46a", white = "#fffaea";
  mirror([[12, 0, 3.4, "#b8432f"], [6, -2, 5, "#f4efdc"]]), wake(HULL, BEAM, 24);
  const plan = lines(HULL, BEAM, 0.86), side = plan.slice(0, 13);
  body(plan, 0, (u) => d(u) + 0.75, RED, null, [[0, 0.1, BLACK], [0.6, 0.73, BLACK]], undefined, true);
  flat(plan.map(([u, w]) => [u * 0.975, d(u), w * 0.93]), "#c3cfbd");
  line(side.map(([u, w]) => [u, d(u) + 0.75, w]), ew * 1.3, "#e98a6c");
  const pipe = (l, w, c) => (line(l, s * w + 1.3, ink), line(l, s * w, c));
  // a monitor lies low: a broad drum bolted to the deck, a swivel, and a barrel three times as long as it is high
  const gun = (u, v, w, up, turn) => {
    pipe([[u - 0.55, v - 0.85, w], [u + 0.55, v - 0.85, w]], 0.55, RED[1]), pipe([[u - 0.25 * turn, v - 0.35, w], [u + 0.35 * turn, v - 0.15, w]], 0.5, RED[0]);
    pipe([[u + 0.3 * turn, v - 0.15, w], [u + 2.3 * turn, v - 0.15 + up, w]], 0.24, BRASS[0]);
  };
  // the long house, with doors, and its white roof
  const doors = (quad, L) => { if (L > 6) for (const [a, b, c, k] of [[0.08, 0.17, RED[0], 0.82], [0.27, 0.37, "#1d5e6a", 0.8], [0.5, 0.57, white, 0.82], [0.68, 0.77, RED[0], 0.82], [0.86, 0.94, RED[0], 0.82]]) { const q = quad(a, 0.08, b, k); pen.poly(q, c), pen.line(q, ew * 0.6, ink, true); } };
  body(box(-9.4, 1.6, 2.3), 2, 5.4, RED, white, [[0.93, 1, WHITE]], doors);
  // on the roof: vents, the raft in its cradle, and the after monitor inside a ring rail
  for (const u of [-4.6, -3.7]) pipe([[u, 5.4, 0.5], [u, 6.1, 0.5], [u - 0.4, 6.4, 0.5]], 0.36, BLACK[0]);
  body(box(-2.4, -0.6, 0.6), 5.4, 6, WHITE, white);
  const ring = Array.from({ length: 20 }, (_, i) => [-8.1 + 1.15 * Math.cos(i * 0.3142), 6.1, 1.5 * Math.sin(i * 0.3142)]);
  line([...ring, ring[0]], 0.9, ink);
  // the front slopes down from the house to the foredeck; on it the wheelhouse, dark glass all round
  const slope = (u) => lerp(5.4, 3.5, clamp((u - 1.6) / 5.8));
  body([[1.6, -2.3], [5.8, -2.1], [7.4, -1.1], [7.4, 1.1], [5.8, 2.1], [1.6, 2.3]], (u) => d(u), slope, RED, "#b8432f");
  const glass = (quad, L) => { const m = Math.max(1, Math.round(L / 1.35)); for (let i = 0; i < m; i++) { const q = quad((i + 0.1) / m, 0.34, (i + 0.9) / m, 0.86); pen.poly(q, i % 4 === 2 ? "#ffe2a0" : "#8cc9cb"); } };
  body([[0.4, -2], [5.2, -1.9], [6.6, -1], [6.6, 1], [5.2, 1.9], [0.4, 2]], (u) => slope(u), 6.9, BLACK, null, [], glass);
  flat([[-0.1, 6.95, -2.2], [5.6, 6.95, -2.15], [7.4, 6.95, -1.15], [7.4, 6.95, 1.15], [5.6, 6.95, 2.15], [-0.1, 6.95, 2.2]], white);
  line([[1, 7, 0.7], [5.4, 7, 0.7]], 1, alpha(T.night, 0.35)), pipe([[4.6, 7.15, -0.7], [5.3, 7.15, -0.7]], 0.3, "#ffe2a0");
  // the white lattice mast close behind it, with two radar bars
  for (const w of [-0.45, 0.45]) line([[-0.5, 5.4, w], [-0.3, 11.6, 0]], s * 0.16 + 1.3, ink);
  for (const w of [-0.45, 0.45]) line([[-0.5, 5.4, w], [-0.3, 11.6, 0]], s * 0.16, white);
  for (const [v, h] of [[8.4, 0.9], [10.1, 0.7]]) pipe([[-0.4 - h, v, 0], [-0.4 + h, v, 0]], 0.24, white);
  gun(...GUNS[1], 0.85, -1), gun(8.6, d(8.6) + 1.35, 1.1, 0.7, 1), gun(...GUNS[0], 0.85, 1);
  // the crew stand well away from them: one on the side deck, one right aft
  man(-1.6, 2, -2.85, coat, 0.08), man(-11.6, 2, -0.6, coat, 0.1);
  // rails on the bulwark, stepping round the bow, and two life rings
  for (const [a, b] of [[-13, -9.6], [-6.4, 5.6], [6.8, 12.9]]) {
    const l = Array.from({ length: 7 }, (_, i) => { const u = lerp(a, b, i / 6), k = clamp((u / HULL + 1) * 6, 0, 12), n = Math.min(11, Math.floor(k)); return [u, lerp(side[n][1], side[n + 1][1], k - n)]; });
    line(l.map(([u, w]) => [u, d(u) + 1.5, w]), s * 0.1 + 0.8, RED[2]), l.forEach(([u, w]) => line([[u, d(u) + 0.75, w], [u, d(u) + 1.5, w]], 0.9, RED[2]));
  }
  for (const [u, w] of [[4.3, -2.3], [-9, -2.4]]) { const p = P(u, 3.6, w); ctx.beginPath(), ctx.arc(p[0], p[1], s * 0.36, 0, 7), (ctx.lineWidth = s * 0.24), (ctx.strokeStyle = "#f0a583"), ctx.stroke(); }
  if (o.jets !== false) fireJets(pen, x, z, way);
}

/** o.rig "sloop": 11 m, white, main and jib. "dinghy": 5 m, wooden, one coloured sail. o.sail: another colour. */
export function sailboat(pen, x, z, way = 1, o = {}) {
  const small = o.rig === "dinghy", L = small ? 2.7 : 5.6, B = small ? 0.85 : 1.6, top = small ? 7.4 : 15, free = small ? 0.65 : 1.15, Y = yard(pen, x, z, way), { P, s, ink, ew, line, flat, body, wake, mirror, man } = Y;
  const cloth = o.sail ?? (small ? "#e9a94f" : "#fffaea"), shade = mix(cloth, T.lagoon, small ? 0.22 : 0.3), hi = (u) => free + 0.35 * Math.max(0, u / L) ** 2;
  mirror([[L * 0.8, 0, 1.4, small ? "#8a5f3f" : "#f4efdc"], [L * 0.42, -0.4, small ? 6 : 11, cloth]]), wake(L, B, small ? 6 : 13);
  const plan = lines(L, B, small ? 0.75 : 0.6);
  body(plan, 0, hi, small ? TEAK : WHITE, small ? "#7c5638" : "#e3b57f", small ? [[0.8, 1, WHITE]] : [[0, 0.16, NAVY], [0.62, 0.8, NAVY]], undefined, true);
  if (!small) {
    for (const w of [-0.7, 0, 0.7]) line([[-L * 0.85, free, w], [L * 0.8, free, w * 0.4]], 0.6, alpha(T.night, 0.35));
    flat([[-4.4, free, -0.85], [-1.7, free, -0.95], [-1.7, free, 0.95], [-4.4, free, 0.85]], "#8a5f3f"); // cockpit
    body([[-1.4, -0.8], [1.9, -0.55], [1.9, 0.55], [-1.4, 0.8]], free, free + 0.75, WHITE, "#fffaea", [[0.3, 0.75, NAVY]]);
  }
  // sails: each a bellied triangle, boom swung out towards us
  const m = small ? 0.75 : 0.7, foot = free + (small ? 0.75 : 1.5);
  const bend3 = (a, b, k, w) => Array.from({ length: 11 }, (_, i) => { const t = i / 10, h = 4 * t * (1 - t); return [lerp(a[0], b[0], t) + k * h, lerp(a[1], b[1], t), lerp(a[2], b[2], t) - w * h]; });
  const sail = (tack, head, clew, belly, seams) => {
    const luff = bend3(tack, head, 0, 0), leech = bend3(head, clew, belly, 0.4), edge = bend3(clew, tack, 0, 0.5), q = flat([...luff, ...leech, ...edge], cloth, 0);
    pen.ctx.save(), pen.path(q), pen.ctx.clip();
    // the hollow behind the mast lies in shade; seams run across the cloth
    pen.poly([...luff, ...[...luff].reverse().map(([u, v, w], i) => [u + (clew[0] - tack[0]) * 0.3 * Math.sin((i / 10) * Math.PI * 0.8 + 0.5), v, w])].map((p) => P(...p)), alpha(shade, 0.75));
    for (let i = 1; i < seams; i++) { const t = i / seams, a = luff[Math.round(t * 10)], b = leech[Math.round((1 - t) * 10)]; line([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.25, a[2]], b], 0.8, alpha(T.night, 0.35)); }
    if (small) pen.poly([luff[4], luff[6], leech[4], leech[6]].map((p) => P(...p)), "#fff1cf");
    pen.ctx.restore(), pen.line(q, ew * 0.95, ink, true);
  };
  const boom = [-L * 0.86, foot + 0.15, small ? -0.8 : -1.8];
  if (!small) for (const u of [-L * 0.96, L * 0.96]) line([[u, hi(u), 0], [m, top, 0]], 0.8, ink); // stays
  line([[m, free, 0], [m - 0.1, top, 0]], s * 0.2 + 1.2, ink), line([[m, free, 0], [m - 0.1, top, 0]], s * 0.2, small ? "#e6b27a" : "#f1ecd3");
  sail([m - 0.12, foot, 0], [m - 0.14, top * 0.965, 0], boom, small ? -0.7 : -1, small ? 5 : 7);
  line([[m, foot - 0.1, 0], [boom[0] - 0.1, boom[1] - 0.12, boom[2]]], s * 0.2 + 1, ink);
  if (!small) sail([L * 0.95, hi(L) + 0.35, 0], [m + 0.15, top * 0.86, 0], [-0.5, foot - 0.2, -1.6], 0.1, 6);
  // the crew sit on this side, clear of the boom
  for (const [u, coat] of small ? [[-2, "#2f7f8c"], [-1, "#f3e6c8"]] : [[-4.7, "#2f8f88"], [-3.3, "#e0b469"]]) man(u, free - 0.55, -B * 0.8, coat, small ? -0.1 : 0.1, true);
  line([[m - 0.1, top, 0], [m - 0.1, top + 0.7, 0]], 1, ink), flat([[m - 0.1, top + 0.7, 0], [m - 1.3, top + 0.5, 0], [m - 0.1, top + 0.25, 0]], small ? "#2f8f88" : "#e98a5c", 0.7); // a plain pennant
}

// As in the picture, on plain water. k enlarges around a point u, v from the boat.
const LENS = { desktop: { x: 55, y: 92, z: -200, f: 3200, yaw: -0.0996, near: { from: 312, to: 150, drop: 70 } }, phone: { x: 62, y: 92, z: -200, f: 1750, yaw: -0.094, near: { from: 312, to: 150, drop: 105 } } };
const view = (lens, k, x, z, up, draw) => [() => ({ box: [x, x + 1, z, z + 1], parts: [{ poly: [[x, z], [x + 1, z], [x + 1, z + 1]], y0: 0, y1: 1, sign: 1, draw: (pen) => {
  const { W, H } = pen.cam, c = new Camera({ ...LENS[lens], W, H, f: LENS[lens].f * k, pcx: 0, hy: 0 }), p = c.p(x, WATER + up, z);
  (c.pcx = W / 2 - p[0]), (c.hy = H / 2 - p[1]), (pen.cam = c), (pen.ctx.fillStyle = "#4fa7ae"), pen.ctx.fillRect(0, 0, W, H), draw(pen);
} }] }), 440, 95];
export const studies = {
  fireBoat: view("desktop", 1.7, 20, 104, 5, (p) => fireBoat(p, 20, 104, 1)), fireBoatLeft: view("desktop", 1.7, 20, 104, 5, (p) => fireBoat(p, 20, 104, -1)), fireBoatPhone: view("phone", 1.333, 20, 104, 5, (p) => fireBoat(p, 20, 104, -1)),
  sloop: view("desktop", 3, 0, 110, 7, (p) => sailboat(p, 0, 110, 1)), dinghy: view("desktop", 5, 0, 110, 3.4, (p) => sailboat(p, 0, 110, -1, { rig: "dinghy" })),
};
