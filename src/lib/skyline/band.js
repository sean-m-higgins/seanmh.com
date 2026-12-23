// The punk band on its round concrete island, moored in the river.
// Two small tools live here and serve the farmers market as well: Kit for solid things, Fig for people.
import { T, WATER, alpha, clamp, lerp, mix, rng, tone, prism } from "./core.js";
import { ring } from "./massing.js";

const SUN = [-0.76, -0.65];

/** Solid things on a spot of ground: u to their right, v up, w away from their front, in metres. */
export class Kit {
  constructor(pen, x, y, z, { turn = 0, size = 1 } = {}) {
    Object.assign(this, { pen, x, y, z, size, c: Math.cos(turn), n: Math.sin(turn) });
    const Z = pen.cam.p(x, y, z)[2];
    this.Z = Z, this.s = (pen.cam.f / Z) * size, this.ink = pen.at(T.night, Z), this.fine = !pen.simple && this.s > 5;
  }
  out(u, w) { return [this.x + (u * this.c + w * this.n) * this.size, this.z + (-u * this.n + w * this.c) * this.size]; }
  p(u, v, w) { const [a, b] = this.out(u, w); return this.pen.cam.p(a, this.y + v * this.size, b); }
  /** Does a side with this normal look at us? */
  faces(u, w, nu, nw) { const [a, b] = this.out(u, w), d = [nu * this.c + nw * this.n, -nu * this.n + nw * this.c]; return d[0] * (this.pen.cam.x - a) + d[1] * (this.pen.cam.z - b) > 0; }
  sun(nu, nw) { return clamp((nu * this.c + nw * this.n) * SUN[0] + (-nu * this.n + nw * this.c) * SUN[1]); }
  col(m, t = 1) { return this.pen.at(Array.isArray(m) ? tone(m, t) : m, this.Z); }
  poly(l, fill, w = 1, ink = this.ink) { const q = l.map((a) => this.p(...a)); this.pen.poly(q, this.col(fill)); if (w) this.pen.line(q, w, ink, true); return q; }
  line(l, w = 1, c = this.ink) { this.pen.line(l.map((a) => this.p(...a)), w, c); }
  ball(u, v, w, r, fill, ink = 0.8, squash = 1) {
    const { ctx } = this.pen, q = this.p(u, v, w), k = r * this.s;
    ctx.beginPath(), ctx.ellipse(q[0], q[1], k, k * squash, 0, 0, 7), (ctx.fillStyle = this.col(fill)), ctx.fill();
    if (ink) (ctx.strokeStyle = this.ink), (ctx.lineWidth = ink), ctx.stroke();
  }
  /** A box; mat is [sun, turned, shade]. deck(face) may draw on each side seen: face(a, b) runs 0..1 along and up. */
  box(u0, u1, w0, w1, v0, v1, mat, o = {}) {
    const W = o.line ?? 1, um = (u0 + u1) / 2, wm = (w0 + w1) / 2;
    const sides = [[[u0, w0], [u1, w0], 0, -1, um, w0], [[u1, w0], [u1, w1], 1, 0, u1, wm], [[u1, w1], [u0, w1], 0, 1, um, w1], [[u0, w1], [u0, w0], -1, 0, u0, wm]].filter((q) => this.faces(q[4], q[5], q[2], q[3]));
    for (const [a, b, nu, nw] of sides) {
      const t = this.sun(nu, nw), f = (i, j) => [lerp(a[0], b[0], i), lerp(v0, v1, j), lerp(a[1], b[1], i)];
      this.poly([f(0, 0), f(1, 0), f(1, 1), f(0, 1)], tone(mat, t), W);
      o.side?.(f, t, nw === -1 ? "front" : nw === 1 ? "back" : "end", Math.hypot(a[0] - b[0], a[1] - b[1]));
    }
    if (!this.pen.cam.mirror) this.poly([[u0, v1, w0], [u1, v1, w0], [u1, v1, w1], [u0, v1, w1]], o.top ?? mix(mat[0], "#fff8e4", 0.35), W);
  }
  /** The shadow of a thing of this height on the ground. */
  shade(l, h, color, v = 0.01) {
    if (this.pen.cam.mirror) return;
    const far = l.map(([a, b]) => { const [x, z] = this.out(a, b); return this.pen.cam.p(x + 0.62 * h * this.size, this.y + v, z + 0.5 * h * this.size); }), near = l.map(([a, b]) => this.p(a, v, b));
    this.pen.poly(hull([...near, ...far]), color);
  }
}
function hull(l) {
  const s = [...l].sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (q) => { const o = []; for (const p of q) { while (o.length > 1 && (o.at(-1)[0] - o.at(-2)[0]) * (p[1] - o.at(-2)[1]) - (o.at(-1)[1] - o.at(-2)[1]) * (p[0] - o.at(-2)[0]) <= 0) o.pop(); o.push(p); } o.pop(); return o; };
  return [...half(s), ...half(s.reverse())];
}

/**
 * A person as a paper puppet: u to the right, v up from the soles, in metres of the person.
 * group(name, pivot, draw) is a limb that can swing; turn = { name: radians } swings it,
 * only = name draws that limb alone, only = "body" draws all the rest.
 * Limbs and what lies between them are numbered in the order they are painted; piece = n draws number n alone.
 * pose: another position of the legs, where a player has more than one.
 */
export class Fig {
  constructor(pen, x, y, z, { size = 1, flip = 1, shadow = null, only = null, turn = {}, lift = 0, piece = null, pose = 0 } = {}) {
    const { cam } = pen, p = cam.p(x, y, z), s = (cam.f / p[2]) * size, up = cam.mirror ? -1 : 1;
    Object.assign(this, { pen, s, only, turn, shadow, Z: p[2], ink: pen.at(T.night, p[2]), o: clamp(s * 0.036, 0.45, 1.7), now: "body", bend: null, pivots: {}, fine: s > 14, piece, pose, step: 0, steps: ["body"] });
    this.map = shadow ? (u, v) => cam.p(x + (u * flip + (v + lift) * 0.56) * size, y, z + (v + lift) * 0.46 * size) : (u, v) => [p[0] + u * flip * s, p[1] - (v + lift) * s * up];
  }
  get off() { return (this.only && this.only !== this.now) || (this.piece !== null && this.piece !== this.step); }
  at([u, v]) { if (this.bend) { const [[a, b], c, n] = this.bend; [u, v] = [a + (u - a) * c - (v - b) * n, b + (u - a) * n + (v - b) * c]; } return this.map(u, v); }
  col(c) { return this.shadow ?? this.pen.at(c, this.Z); }
  group(name, pivot, draw) {
    const a = this.turn[name] ?? 0;
    this.pivots[name] = this.map(...pivot).slice(0, 2);
    (this.now = name), (this.bend = [pivot, Math.cos(a), Math.sin(a)]), (this.step = this.steps.push(name) - 1);
    draw(), (this.now = "body"), (this.bend = null), (this.step = this.steps.push("body") - 1);
  }
  poly(l, fill, w = 1) { if (this.off) return; const q = l.map((a) => this.at(a)); this.pen.poly(q, this.col(fill)); if (w && !this.shadow) this.pen.line(q, this.o * w, this.ink, true); }
  line(l, w, c = T.night) { if (!this.off && !this.shadow) this.pen.line(l.map((a) => this.at(a)), Math.max(0.5, w * this.s), this.col(c)); }
  limb(l, w, c, hi = 0.3) {
    if (this.off) return;
    const q = l.map((a) => this.at(a)), k = w * this.s;
    if (!this.shadow) this.pen.line(q, k + this.o * 2, this.ink);
    this.pen.line(q, k, this.col(c));
    if (hi && this.fine && !this.shadow) this.pen.line(q.map(([a, b]) => [a - k * 0.2, b - k * 0.08]), k * 0.3, this.col(mix(c, "#fff0cf", hi)));
  }
  ball([u, v], r, c, w = 1, ry = r) {
    if (this.off) return;
    const { ctx } = this.pen;
    if (this.shadow) return this.pen.poly(Array.from({ length: 14 }, (_, i) => this.at([u + r * Math.cos(i * 0.449), v + ry * Math.sin(i * 0.449)])), this.shadow);
    const q = this.at([u, v]);
    ctx.beginPath(), ctx.ellipse(q[0], q[1], r * this.s, ry * this.s, this.bend ? -Math.asin(this.bend[2]) : 0, 0, 7), (ctx.fillStyle = this.col(c)), ctx.fill();
    if (w) (ctx.strokeStyle = this.ink), (ctx.lineWidth = this.o * w), ctx.stroke();
  }
}

const INK = T.night, LEATHER = "#1b3c49", DENIM = "#4a8ba3", TOMATO = "#d4583f", GOLD = "#e9a93c", PLUM = "#7f4263", CREAM = "#f6ecd8", STEEL = "#dbe7e2", TEAL = "#2f8f88";
const along = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

/** Trouser leg and boot. toe: where the foot points. rips: bare knee. */
function leg(f, [hip, knee, ankle], cloth, boot, toe = [0.2, -0.02], o = {}) {
  f.limb([hip, knee, ankle], o.w ?? 0.17, cloth);
  if (o.tartan) for (const t of [0.25, 0.6, 0.95]) for (const [a, b] of [[hip, knee], [knee, ankle]]) {
    const m = along(a, b, t), L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [((b[1] - a[1]) / L) * 0.085, (-(b[0] - a[0]) / L) * 0.085];
    f.line([[m[0] - n[0], m[1] - n[1]], [m[0] + n[0], m[1] + n[1]]], 0.035, o.tartan[0]);
  }
  if (o.tartan) f.line([hip, knee, ankle], 0.03, o.tartan[1]);
  if (o.rips) { const m = along(hip, knee, 0.92); f.ball(m, 0.062, o.rips, 0.5, 0.045), f.line([[m[0] - 0.06, m[1]], [m[0] + 0.06, m[1] + 0.01]], 0.018, "#e8f1ea"); }
  const top = along(knee, ankle, o.high ?? 0.5), tip = [ankle[0] + toe[0], ankle[1] + toe[1]];
  f.limb([top, ankle, tip], 0.17, boot, 0.35);
  const d = Math.hypot(...toe), n = [toe[1] / d, -toe[0] / d], g = toe[0] < 0 ? -1 : 1;
  f.line([[ankle[0] - toe[0] * 0.3 + n[0] * 0.09 * g, ankle[1] - toe[1] * 0.3 + n[1] * 0.09 * g], [tip[0] + n[0] * 0.09 * g, tip[1] + n[1] * 0.09 * g]], 0.045, CREAM);
  if (f.fine) for (const t of [0.25, 0.6]) { const m = along(top, ankle, t); f.line([[m[0] - 0.045, m[1]], [m[0] + 0.045, m[1] + 0.02]], 0.02, GOLD); }
}
/** Sleeve, forearm, fist. */
function arm(f, [sh, el, wr], sleeve, skin, o = {}) {
  f.limb([sh, el, wr], 0.105, skin, 0.25);
  const e = o.long ? along(el, wr, 0.75) : along(sh, el, o.short ?? 0.55);
  if (sleeve) f.limb(o.long ? [sh, el, e] : [sh, e], 0.14, sleeve);
  if (o.ink) for (const t of [0.2, 0.45, 0.7]) { const m = along(el, wr, t); f.line([[m[0] - 0.035, m[1] - 0.02], [m[0] + 0.035, m[1] + 0.03]], 0.028, "#2c6f7c"); }
  if (o.band) { const m = along(el, wr, 0.78); f.ball(m, 0.068, INK, 0), f.ball(m, 0.022, STEEL, 0); }
  f.ball(wr, 0.068, skin, 0.9);
}
/** Head on its neck; hair draws behind (0) and before (1) the face. look: -1..1, where the nose points. */
function head(f, neck, skin, look, hair, o = {}) {
  f.group("head", neck, () => {
    const c = [neck[0] + (o.lean ?? 0), neck[1] + 0.24], at = (a, b) => [c[0] + a, c[1] + b];
    f.limb([neck, along(neck, c, 0.5)], 0.12, mix(skin, T.deep, 0.18), 0);
    hair(0, at);
    f.ball(at(-look * 0.15, -0.01), 0.04, skin, 0.8);
    f.ball(c, 0.155, skin, 1, 0.18);
    if (f.fine) {
      const k = look * 0.055;
      for (const g of [-1, 1]) {
        const e = at(k + g * 0.062, 0.015);
        if (o.shut) f.line([[e[0] - 0.03, e[1]], [e[0], e[1] - 0.012], [e[0] + 0.03, e[1]]], 0.026);
        else f.ball(e, 0.021, INK, 0, 0.028);
        f.line([[e[0] - 0.036, e[1] + (g < 0 ? 0.062 : 0.036)], [e[0] + 0.036, e[1] + (g < 0 ? 0.036 : 0.062)]], 0.024);
      }
      if (o.mouth) f.ball(at(k * 1.2, -0.085), 0.045 * o.mouth, "#5c2030", 0.5, 0.05 * o.mouth), f.line([at(k * 1.2 - 0.03 * o.mouth, -0.06), at(k * 1.2 + 0.03 * o.mouth, -0.06)], 0.022, "#fffaea");
      else f.line([at(k - 0.04, -0.09), at(k + 0.045, -0.078)], 0.024);
    }
    hair(1, at);
  });
}
/** Guitar or bass: body at c, neck pointing along angle a. */
function axe(f, c, a, color, { bass = 0, plate = CREAM, kind = 0 } = {}) {
  const C = Math.cos(a), N = Math.sin(a), g = (p, q) => [c[0] + p * C - q * N, c[1] + p * N + q * C], L = bass ? 0.98 : 0.74;
  f.limb([g(0.1, 0.01), g(L, 0.01)], 0.05, "#c98f56", 0.2);
  f.poly([g(L - 0.02, -0.035), g(L + 0.2, -0.06), g(L + 0.19, 0.045), g(L, 0.06)], color);
  if (f.fine) for (const t of [0.05, 0.1, 0.15]) f.ball(g(L + t, 0.075), 0.016, STEEL, 0);
  const body = kind === 1 ? [[-0.3, -0.24], [-0.08, -0.1], [0.26, -0.2], [0.14, 0], [0.22, 0.2], [-0.05, 0.12], [-0.34, 0.27], [-0.24, 0.02]]
    : kind === 2 ? [[-0.3, -0.12], [-0.2, -0.21], [-0.04, -0.17], [0.08, -0.17], [0.16, -0.1], [0.13, 0], [0.13, 0.08], [0.24, 0.17], [0.08, 0.2], [-0.06, 0.15], [-0.22, 0.2], [-0.32, 0.08]]
    : [[-0.27, -0.1], [-0.19, -0.2], [-0.05, -0.18], [0.03, -0.14], [0.19, -0.2], [0.21, -0.14], [0.12, -0.05], [0.12, 0.05], [0.23, 0.16], [0.18, 0.21], [0.02, 0.14], [-0.07, 0.18], [-0.2, 0.2], [-0.28, 0.08]];
  f.poly(body.map((q) => g(q[0] * (bass ? 1.15 : 1), q[1])), color, 1.1);
  f.poly([g(-0.13, -0.11), g(0.09, -0.08), g(0.1, 0.05), g(-0.08, 0.02)], plate, 0.4);
  f.limb([g(0.06, 0.01), g(0.2, 0.01)], 0.05, "#c98f56", 0);
  f.line([g(-0.2, 0.02), g(L + 0.05, 0.01)], 0.014, "#fffaea");
  for (const q of [-0.1, 0]) f.line([g(q, -0.05), g(q, 0.06)], 0.035);
  return g;
}

// ---- the five. Each draws at the origin, about 1.75 tall, facing us ----
const singer = (f) => {
  const skin = "#a9704f", red = "#c94b3c";
  leg(f, [[0.1, 0.9], [0.42, 0.62], [0.52, 0.1]], red, LEATHER, [0.2, -0.02], { tartan: [INK, GOLD] });
  leg(f, [[-0.1, 0.9], [-0.3, 0.5], [-0.56, 0.1]], red, LEATHER, [-0.2, -0.02], { tartan: [INK, GOLD] });
  // stand thrown over, mic to the mouth
  f.limb([[-0.42, 0.02], [-0.08, 1.4]], 0.032, STEEL, 0), f.poly([[-0.62, 0], [-0.24, 0], [-0.4, 0.07]], INK, 0.6);
  f.poly([[-0.19, 1.42], [0.2, 1.42], [0.18, 0.88], [-0.16, 0.86]], CREAM);
  f.line([[0.02, 1.38], [0.0, 1.0]], 0.02, "#b9c9bf");
  f.poly([[-0.23, 1.44], [-0.05, 1.45], [-0.08, 0.92], [-0.2, 0.86]], LEATHER), f.poly([[0.23, 1.44], [0.07, 1.45], [0.09, 0.92], [0.21, 0.86]], LEATHER);
  if (f.fine) for (const v of [1.3, 1.16, 1.02]) f.ball([-0.15, v], 0.018, STEEL, 0), f.ball([0.16, v], 0.018, STEEL, 0);
  f.line([[-0.17, 0.88], [0.19, 0.89]], 0.06), f.line([[-0.15, 0.88], [0.17, 0.89]], 0.022, STEEL);
  arm(f, [[-0.2, 1.37], [-0.36, 1.12], [-0.1, 1.2]], LEATHER, skin, { short: 0.2, band: 1 });
  head(f, [0.03, 1.44], skin, -0.7, (front, at) => {
    if (front) {
      const a = (i) => lerp(2.75, 0.45, i / 14), b = (i, r) => at(0.02 + r * Math.cos(a(i)), r * Math.sin(a(i))), l = Array.from({ length: 15 }, (_, i) => b(i, i % 2 ? 0.46 : 0.33));
      f.poly([...l, ...Array.from({ length: 8 }, (_, i) => b(14 - i * 2, 0.14))], TOMATO, 1);
      for (let i = 1; i < 14; i += 2) f.line([b(i, 0.17), b(i, 0.4)], 0.032, "#f2a07c");
    }
  }, { mouth: 1.35, shut: 1 });
  f.limb([[-0.16, 1.46], [-0.1, 1.53]], 0.07, "#5b7f88", 0.4);
  f.group("arm", [0.22, 1.38], () => { arm(f, [[0.22, 1.38], [0.48, 1.56], [0.46, 1.98]], LEATHER, skin, { short: 0.15, ink: 1, band: 1 }); f.line([[0.42, 2.03], [0.4, 2.12]], 0.045, skin), f.line([[0.51, 2.03], [0.53, 2.11]], 0.045, skin); });
};
const windmill = (f) => {
  const skin = "#f0c3a0", hair = "#d9a04a";
  leg(f, [[0.12, 0.9], [0.44, 0.55], [0.64, 0.1]], DENIM, "#7b3a34", [0.2, -0.02], { rips: skin, w: 0.2 });
  leg(f, [[-0.12, 0.9], [-0.36, 0.52], [-0.62, 0.1]], DENIM, "#7b3a34", [-0.2, -0.02], { rips: skin, w: 0.2 });
  f.poly([[-0.27, 1.42], [0.27, 1.42], [0.27, 0.86], [-0.27, 0.84]], CREAM);
  for (const v of [0.98, 1.12, 1.26, 1.38]) f.line([[-0.25, v], [0.25, v + 0.01]], 0.045, TEAL);
  f.line([[0.24, 1.42], [-0.22, 0.95]], 0.05, INK);
  axe(f, [-0.12, 0.92], 0.42, GOLD);
  arm(f, [[0.26, 1.35], [0.52, 1.1], [0.48, 1.2]], CREAM, skin);
  head(f, [0, 1.44], skin, 0.5, (front, at) => {
    if (!front) {
      f.poly([at(0.16, 0.1), at(0.3, 0.3), at(0.12, 0.28), at(0.06, 0.46), at(-0.08, 0.3), at(-0.26, 0.46), at(-0.28, 0.27), at(-0.55, 0.34), at(-0.44, 0.15), at(-0.68, 0.08), at(-0.42, 0), at(-0.56, -0.16), at(-0.28, -0.12), at(-0.1, -0.1)], hair, 1);
      for (const [a, b] of [[-0.44, 0.27], [-0.54, 0.08], [-0.42, -0.1], [-0.2, 0.38], [0.04, 0.38]]) f.line([at(a * 0.35, b * 0.4), at(a, b)], 0.03, "#fbe0a4");
    }
    else f.poly([at(-0.17, 0), at(-0.18, 0.14), at(-0.06, 0.23), at(0.1, 0.22), at(0.18, 0.1), at(0.16, 0.0), at(0.08, 0.1), at(-0.06, 0.11)], hair, 0.9);
  }, { lean: -0.03, mouth: 0.8 });
  f.group("arm", [-0.26, 1.36], () => arm(f, [[-0.26, 1.36], [-0.44, 1.68], [-0.56, 2.0]], CREAM, skin, { short: 0.5, band: 1 }));
};
const jumper = (f) => {
  const skin = "#6d463b";
  // tucked up in the air as in the still, then coming down, reaching for the deck, landed with bent knees, and standing
  const [[r, R], [l, L]] = [
    [[[[0.1, 0.92], [0.46, 0.86], [0.7, 0.48]], [0.17, -0.11]], [[[-0.1, 0.92], [-0.42, 0.78], [-0.24, 0.42]], [-0.02, -0.2]]],
    [[[[0.1, 0.92], [0.45, 0.7], [0.56, 0.28]], [0.17, -0.09]], [[[-0.1, 0.92], [-0.4, 0.65], [-0.34, 0.22]], [-0.09, -0.17]]],
    [[[[0.1, 0.92], [0.3, 0.52], [0.36, 0.1]], [0.12, -0.15]], [[[-0.1, 0.92], [-0.28, 0.51], [-0.32, 0.08]], [-0.12, -0.15]]],
    [[[[0.1, 0.92], [0.42, 0.62], [0.4, 0.2]], [0.2, -0.02]], [[[-0.1, 0.92], [-0.42, 0.62], [-0.38, 0.2]], [-0.2, -0.02]]],
    [[[[0.1, 0.92], [0.33, 0.53], [0.36, 0.1]], [0.2, -0.02]], [[[-0.1, 0.92], [-0.32, 0.53], [-0.38, 0.1]], [-0.2, -0.02]]],
  ][f.pose];
  f.group("legs", [0, 0.92], () => { leg(f, r, INK, TOMATO, R, { high: 0.35 }), leg(f, l, INK, TOMATO, L, { high: 0.35 }); });
  // tartan kilt
  f.poly([[-0.17, 1.02], [0.17, 1.02], [0.4, 0.78], [0.18, 0.66], [-0.14, 0.62], [-0.36, 0.72]], PLUM);
  f.line([[-0.27, 0.82], [0.02, 0.77], [0.3, 0.86]], 0.035, GOLD); for (const u of [-0.16, 0.02, 0.2]) f.line([[u * 0.5, 1], [u * 1.25, 0.68]], 0.028, "#d9a9b4");
  f.poly([[-0.24, 1.46], [0.24, 1.46], [0.2, 0.96], [-0.2, 0.96]], LEATHER, 1.1), f.poly([[-0.05, 1.45], [0.08, 1.45], [0.03, 1.12]], GOLD, 0.5);
  if (f.fine) for (const [u, v] of [[-0.19, 1.4], [-0.13, 1.42], [0.19, 1.4], [0.13, 1.42]]) f.ball([u, v], 0.02, STEEL, 0);
  f.line([[-0.2, 1.42], [0.2, 1.0]], 0.045, TOMATO);
  axe(f, [0.12, 1.0], Math.PI - 0.5, "#8fd0cb", { kind: 1, plate: INK });
  arm(f, [[-0.22, 1.4], [-0.5, 1.22], [-0.38, 1.3]], LEATHER, skin, { long: 1 });
  f.group("arm", [0.22, 1.4], () => arm(f, [[0.22, 1.4], [0.5, 1.22], [0.16, 1.03]], LEATHER, skin, { long: 1 }));
  head(f, [0, 1.48], skin, -0.4, (front, at) => {
    const n = front ? 4 : 9, b = (a, r) => at(r * Math.cos(a), 0.02 + r * Math.sin(a)), A = (i) => (front ? lerp(2.7, 0.44, i / (2 * n)) : lerp(3.7, -0.56, i / (2 * n)));
    f.poly([...Array.from({ length: 2 * n + 1 }, (_, i) => b(A(i), i % 2 ? (front ? 0.29 : 0.4) : front ? 0.17 : 0.19)), ...(front ? [at(0.07, 0.09), at(-0.07, 0.09)] : [])], front ? "#fff3cf" : "#ecd08a", front ? 0.7 : 1);
  }, { mouth: 1.1 });
};
const kicker = (f) => {
  const skin = "#c98f69";
  leg(f, [[-0.1, 0.9], [-0.18, 0.5], [-0.1, 0.1]], "#33677c", "#8e3a35", [-0.21, -0.02], { w: 0.21, high: 0.3 });
  f.group("leg", [0.12, 0.92], () => leg(f, [[0.12, 0.92], [0.52, 1.02], [0.94, 1.2]], "#33677c", "#8e3a35", [0.08, 0.2], { w: 0.21, high: 0.3 }));
  f.poly([[-0.33, 1.42], [0.21, 1.46], [0.27, 0.9], [-0.27, 0.82]], "#fff8e8", 1.1);
  f.line([[-0.2, 1.42], [-0.16, 0.86]], 0.05, TOMATO), f.line([[0.1, 1.45], [0.16, 0.9]], 0.05, TOMATO);
  axe(f, [0.02, 0.96], Math.PI - 0.72, PLUM, { bass: 1, kind: 2 });
  arm(f, [[-0.32, 1.35], [-0.62, 1.22], [-0.5, 1.42]], null, skin, { ink: 1 });
  f.group("arm", [0.22, 1.38], () => arm(f, [[0.22, 1.38], [0.42, 1.12], [0.08, 0.99]], null, skin, { ink: 1, band: 1 }));
  head(f, [-0.08, 1.45], skin, 0.5, (front, at) => {
    if (front) f.poly([at(-0.15, 0.06), at(-0.13, 0.15), at(0, 0.19), at(0.13, 0.15), at(0.15, 0.06), at(0, 0.1)], mix(skin, T.deep, 0.42), 0.6), f.poly([at(-0.09, -0.11), at(0.02, -0.13), at(0.14, -0.1), at(0.05, -0.23)], "#5a3a33", 0.6);
  }, { lean: -0.04 });
};
const drummer = (f) => {
  const skin = "#8a5a44", hair = "#3b2630";
  f.limb([[0, 0.05], [0, 0.55]], 0.06, STEEL, 0);
  leg(f, [[-0.1, 0.62], [-0.42, 0.62], [-0.46, 0.12]], "#33677c", INK, [-0.16, -0.03]);
  leg(f, [[0.1, 0.62], [0.42, 0.62], [0.46, 0.12]], "#33677c", INK, [0.16, -0.03]);
  f.poly([[-0.2, 1.2], [0.2, 1.2], [0.19, 0.58], [-0.19, 0.58]], GOLD);
  f.line([[-0.18, 0.98], [0.18, 0.98]], 0.06, TOMATO), f.line([[-0.18, 0.82], [0.18, 0.82]], 0.06, TOMATO);
  head(f, [0, 1.21], skin, 0.2, (front, at) => {
    if (!front) for (const [a, b, r] of [[-0.24, 0.17, 0.15], [0.24, 0.17, 0.15], [0, 0.14, 0.14]]) f.ball(at(a, b), r, hair, 1);
    else f.poly([at(-0.16, 0.03), at(-0.15, 0.14), at(0, 0.2), at(0.15, 0.14), at(0.16, 0.03), at(0.07, 0.11), at(-0.07, 0.11)], hair, 0.7), f.line([at(-0.15, 0.1), at(0, 0.14), at(0.15, 0.1)], 0.045, TOMATO);
  }, { mouth: 1, shut: 1 });
  const stick = (a, b) => f.limb([a, b], 0.028, "#f3d9a0", 0);
  f.group("armL", [-0.2, 1.14], () => { stick([-0.56, 1.5], [-0.3, 1.98]), arm(f, [[-0.2, 1.14], [-0.48, 1.1], [-0.55, 1.52]], null, skin, { band: 1 }); });
  f.group("armR", [0.2, 1.14], () => { stick([0.54, 1.0], [0.36, 0.76]), arm(f, [[0.2, 1.14], [0.52, 1.24], [0.55, 1.0]], null, skin, { band: 1 }); });
};

/** Drums from the front; the drummer is drawn between the two halves. */
function kit(K, half) {
  const { pen, s } = K, { ctx } = pen, up = pen.cam.mirror ? -1 : 1, shell = ["#e06a4c", "#c14b38", "#7c3036"];
  const tom = (u, v, w, r, h) => {
    const p = K.p(u, v, w), q = K.p(u, v + h, w), a = r * s, b = a * 0.5;
    ctx.beginPath(), ctx.ellipse(p[0], p[1], a, b, 0, 0, Math.PI, up < 0), ctx.lineTo(q[0] - a, q[1]), ctx.lineTo(q[0] + a, q[1]), ctx.closePath();
    const g = ctx.createLinearGradient(p[0] - a, 0, p[0] + a, 0); shell.forEach((c, i) => g.addColorStop([0.1, 0.55, 1][i], K.col(c)));
    (ctx.fillStyle = g), ctx.fill(), (ctx.strokeStyle = K.ink), (ctx.lineWidth = 1), ctx.stroke();
    for (const t of [-0.6, 0, 0.6]) { const y = Math.sqrt(1 - t * t) * b * up; pen.line([[p[0] + t * a, p[1] + y - 1], [q[0] + t * a, q[1] + y + 1]], s * 0.03, K.col(STEEL)); }
    ctx.beginPath(), ctx.ellipse(q[0], q[1], a, b, 0, 0, 7), (ctx.fillStyle = K.col(CREAM)), ctx.fill(), ctx.stroke();
    ctx.beginPath(), ctx.ellipse(q[0], q[1], a * 0.86, b * 0.84, 0, 0, 7), (ctx.lineWidth = 0.6), (ctx.strokeStyle = K.col("#9fb8b0")), ctx.stroke();
  };
  const cymbal = (u, v, w, r, tilt) => {
    for (const d of [-0.16, 0.16, 0]) K.line([[u, 0.3, w], [u + d, 0, w + (d ? 0 : -0.14)]], 1);
    K.line([[u, 0.2, w], [u, v, w]], s * 0.035 + 0.6), K.line([[u, 0.2, w], [u, v, w]], s * 0.03, K.col(STEEL));
    const q = K.p(u, v, w);
    ctx.beginPath(), ctx.ellipse(q[0], q[1], r * s, r * s * 0.42, tilt * up, 0, 7), (ctx.fillStyle = K.col("#efc25c")), ctx.fill(), (ctx.strokeStyle = K.ink), (ctx.lineWidth = 1), ctx.stroke();
    ctx.beginPath(), ctx.ellipse(q[0], q[1], r * s * 0.6, r * s * 0.24, tilt * up, 0, 7), (ctx.strokeStyle = K.col("#fff0bd")), (ctx.lineWidth = 0.8), ctx.stroke();
    ctx.beginPath(), ctx.arc(q[0], q[1], s * 0.045, 0, 7), (ctx.fillStyle = K.ink), ctx.fill();
  };
  if (!half) return cymbal(-0.98, 1.42, 0.1, 0.32, 0.22), cymbal(1.0, 1.36, 0.15, 0.36, -0.25);
  tom(0.74, 0.16, -0.12, 0.25, 0.42), tom(-0.62, 0.5, -0.1, 0.2, 0.15);
  cymbal(-0.98, 0.86, -0.25, 0.19, 0), tom(-0.24, 0.72, -0.42, 0.18, 0.18), tom(0.2, 0.74, -0.42, 0.19, 0.19);
  // bass drum, face to us
  const c = K.p(0, 0.38, -0.62), r = 0.38 * s, back = K.p(0, 0.38, -0.2);
  ctx.beginPath(), ctx.arc(back[0], back[1], r, 0, 7), (ctx.fillStyle = K.col(shell[1])), ctx.fill(), (ctx.strokeStyle = K.ink), (ctx.lineWidth = 1.1), ctx.stroke();
  for (const [q, f, w] of [[1, shell[0], 1.2], [0.86, CREAM, 0.8], [0.4, "#e9dcc0", 0.6]]) ctx.beginPath(), ctx.arc(c[0], c[1], r * q, 0, 7), (ctx.fillStyle = K.col(f)), ctx.fill(), (ctx.lineWidth = w), ctx.stroke();
  for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.39; ctx.beginPath(), ctx.arc(c[0] + Math.cos(a) * r * 0.93, c[1] + Math.sin(a) * r * 0.93, s * 0.024, 0, 7), (ctx.fillStyle = K.col(STEEL)), ctx.fill(); }
}

/** Loudspeaker on wheels, with its head on top. */
function amp(K, u, w, wide, tall, cloth) {
  const black = ["#2b5462", "#173a47", "#0c2833"];
  K.box(u - wide / 2, u + wide / 2, w - 0.22, w + 0.22, 0.05, tall, black, { side: (f, t, side) => {
    if (side !== "front") return;
    K.poly([f(0.08, 0.06), f(0.92, 0.06), f(0.92, 0.94), f(0.08, 0.94)], cloth, 0.7);
    const n = tall > 0.9 ? 2 : 1;
    for (let j = 0; j < n; j++) for (const a of wide > 0.6 ? [0.3, 0.7] : [0.5]) K.ball(...f(a, (j + 0.5) / n), 0.155 * (n === 1 ? 1.1 : 1), mix(cloth, T.night, 0.35), 0.7), K.ball(...f(a, (j + 0.5) / n), 0.06, mix(cloth, T.night, 0.65), 0);
  } });
  K.box(u - wide / 2 + 0.03, u + wide / 2 - 0.03, w - 0.17, w + 0.17, tall + 0.02, tall + 0.25, black, { side: (f, t, side) => {
    if (side !== "front") return;
    K.poly([f(0.05, 0.18), f(0.95, 0.18), f(0.95, 0.75), f(0.05, 0.75)], "#e6c27a", 0.6);
    for (let i = 0; i < 6; i++) K.ball(...f(0.14 + i * 0.13, 0.46), 0.026, T.night, 0);
    K.ball(...f(0.9, 0.46), 0.026, TOMATO, 0);
  } });
}

/**
 * So far off the middle of the picture the lens draws a circle as a leaning egg. The island gets a lens of its own:
 * same place, same scale, same height above us, but level.
 */
function level(pen, x, z) {
  const { cam } = pen, [X, Y, Z] = cam.p(x, WATER, z), s = cam.f / Z, m = cam.mirror, foot = [cam.p(x, WATER, z - 5), cam.p(x, WATER, z + 5)], deep = Math.abs(foot[0][1] - foot[1][1]) / 10, lean = 0.05 * s;
  const own = Object.assign(Object.create(cam), { x: x + 40, z: z - 200, p: (a, b, c) => [X + (a - x) * s + (c - z) * lean, Y - (c - z) * deep - (m ? -1 : 1) * (b - WATER) * s, Z] });
  return Object.create(pen, { cam: { value: own } });
}

/** Where everybody stands, in metres of the people, from the middle of the island. */
const STAGE = { drummer: [0.35, 1.75], kicker: [-2.2, 1.1], windmill: [-1.85, -1.3], jumper: [1.85, -1.5], singer: [-0.15, -2.2] }; // back to front
const DRAW = { singer, windmill, jumper, kicker, drummer }, LIFT = { jumper: 0.42 };
export const TOP = 2.1; // the deck above the water

/**
 * The five players one by one, for animation. draw(pen, { only, turn }) draws one, or one limb of it;
 * limbs lists what can swing and how far (radians); pivots(pen) gives the picture point each limb turns about.
 */
const LIMBS = {
  singer: { head: [-0.3, 0.18], arm: [-0.35, 0.2] }, windmill: { head: [-0.35, 0.3], arm: [0, 6.283] }, jumper: { head: [-0.25, 0.25], arm: [-0.12, 0.2] },
  kicker: { head: [-0.2, 0.3], arm: [-0.12, 0.16], leg: [-1.55, 0.1] }, drummer: { head: [-0.22, 0.22], armL: [0, 0.9], armR: [-0.12, 0.75] },
};
export function players(x, z, { size = 2 } = {}) {
  return Object.entries(STAGE).map(([name, [u, w]]) => {
    const at = [x + u * size, WATER + TOP, z + w * size], fig = (pen, o) => { const f = new Fig(level(pen, x, z), ...at, { size: size * (name === "singer" ? 1.12 : 1), lift: LIFT[name] ?? 0, ...o }); DRAW[name](f); return f; };
    return { name, at, limbs: LIMBS[name], draw: fig, pivots: (pen) => fig(pen, { only: "nothing" }).pivots, foot: (pen) => level(pen, x, z).cam.p(...at) };
  });
}

/**
 * x, z: the middle of the island. size: how much larger than life the band is; the island follows.
 * turn: { singer: { head: 0.1 } } swings limbs.
 * parts[0].draw(pen) draws everything together. For animation `layers` holds the same picture in pieces, back to front:
 * stage (platform, amps, back of the kit), shadow-<player> on the deck for each of the five, drummer, kit (front of the drums), kicker, windmill, jumper, singer.
 * For moving shadows the stage comes apart in "ground" and "over" (amps, back of the kit, pedals, cables).
 * parts[0].draw(pen, only) also takes "island" (the stage) or a player's name; the drummer then brings the front of the kit.
 * Each layer has draw(pen, { turn, only }); the players also have at, limbs and pivots(pen), see `players`.
 */
export function band(x, z, { size = 2, turn = {} } = {}) {
  const r = 3.25 * size, team = players(x, z, { size });
  const draw = (flat, only, move = { turn: turn[only] }) => {
    const pen = level(flat, x, z), { cam, ctx } = pen, K = new Kit(pen, x, WATER, z), G = new Kit(pen, x, WATER + TOP, z, { size }), { s, ink } = K, R = rng("band"), far = cam.mirror;
    const at = (a, q, v) => K.p(q * Math.cos(a), v, q * Math.sin(a)), loop = (q, v, n = 72) => Array.from({ length: n }, (_, i) => at((i / n) * 6.2832, q, v));
    const near = (q, v, a0 = Math.PI, a1 = 2 * Math.PI, n = 40) => Array.from({ length: n + 1 }, (_, i) => at(lerp(a0, a1, i / n), q, v));
    const sideTone = (a) => clamp(Math.cos(a) * SUN[0] + Math.sin(a) * SUN[1]), CON = ["#f0e6cd", "#c3d0c4", "#5f949b"];
    if (/^shadow-/.test(only)) return far || shadow(only.slice(7));
    if (only === "over") return far || over();
    if (only && only !== "stage" && only !== "ground") return play();
    if (!far) {
      pen.poly(loop(r + 1.1, 0).map(([a, b]) => [a + s * 1.2, b + s * 0.5]), alpha(T.deep, 0.34));
      for (const [q, a, w] of [[0.5, 0.85, 1.6], [1.3, 0.5, 1.2], [2.4, 0.3, 1]]) for (let i = 0; i < 11; i++) { const t = R() * 6.28; pen.line(near(r + q + R() * 0.3, 0, t, t + 0.2 + R() * 0.35, 8), w, alpha("#f4faf0", a)); }
    }
    // the drum: cast concrete, board by board
    for (let i = 0; i < 48; i++) { const a = lerp(Math.PI * 0.93, Math.PI * 2.07, i / 48), b = lerp(Math.PI * 0.93, Math.PI * 2.07, (i + 1.08) / 48); pen.poly([at(a, r, -0.3), at(b, r, -0.3), at(b, r, TOP), at(a, r, TOP)], K.col(CON, sideTone((a + b) / 2))); }
    const edge = (v) => near(r, v, Math.PI * 0.95, Math.PI * 2.05);
    pen.poly([...edge(0.75).map(([a, b], i) => [a, b + s * 0.13 * Math.sin(i * 1.7)]), ...edge(-0.3).reverse()], alpha("#2f6f66", 0.5)), pen.poly([...edge(0.32), ...edge(-0.3).reverse()], alpha("#174d50", 0.6));
    pen.line(edge(1.42), 0.8, alpha(ink, 0.45));
    for (let i = 0; i < 26; i++) {
      const a = lerp(Math.PI, 2 * Math.PI, (i + 0.5) / 26);
      pen.line([at(a, r, 0.2), at(a, r, TOP - 0.28)], 0.7, alpha(ink, 0.4));
      if (!pen.simple && i % 2) { const q = at(a + 0.06, r, 1.7); ctx.beginPath(), ctx.arc(q[0], q[1], s * 0.06, 0, 7), (ctx.fillStyle = alpha(ink, 0.6)), ctx.fill(); }
      if (!pen.simple && R() < 0.4) pen.line([at(a + 0.04, r, TOP - 0.3), at(a + 0.04, r, 1.5 - R())], s * (0.06 + R() * 0.12), alpha(R() < 0.5 ? "#a8694c" : T.lake, 0.22));
    }
    // a chamfered lip round the deck
    const lip = [...edge(TOP), ...edge(TOP - 0.28).reverse()];
    pen.poly(lip, K.col("#f7eed8")), pen.line(edge(TOP - 0.28), 0.9, alpha(ink, 0.7));
    pen.line([at(Math.PI, r, 0), at(Math.PI, r, TOP)], 1.3, ink), pen.line([at(2 * Math.PI, r, 0), at(2 * Math.PI, r, TOP)], 1.3, ink), pen.line(near(r, 0), 1.4, alpha(ink, 0.8));
    // rings, tyres to fend off boats, a ladder
    for (const a of [3.62, 4.32]) { const q = at(a, r + 0.12, 0.95); for (const [m, c] of [[0.42, T.night], [0.2, "#5f8f92"]]) ctx.beginPath(), ctx.ellipse(q[0], q[1], s * m * 0.85, s * m, 0, 0, 7), (ctx.fillStyle = K.col(c)), ctx.fill(); pen.line([at(a, r + 0.1, 1.3), at(a, r, TOP)], 1.2, ink); }
    for (const a of [3.95, 5.72]) { const q = at(a, r + 0.05, 1.5); ctx.beginPath(), ctx.arc(q[0], q[1] + s * 0.12 * (far ? -1 : 1), s * 0.17, 0, 7), (ctx.strokeStyle = ink), (ctx.lineWidth = s * 0.1), ctx.stroke(), (ctx.strokeStyle = K.col("#c07a52")), (ctx.lineWidth = s * 0.05), ctx.stroke(); }
    const la = 5.08, lad = (d, v, o = 0.16) => at(la + d, r + o, v);
    for (const w of [2.4, 1.1]) { const c = w > 2 ? ink : K.col("#e2a24e"); for (const d of [-0.05, 0.05]) pen.line([lad(d, -0.2), lad(d, TOP + 0.75), lad(d, TOP + 0.75, -0.55), lad(d, TOP, -0.55)], w, c); for (let v = 0.1; v < TOP; v += 0.4) pen.line([lad(-0.05, v), lad(0.05, v)], w, c); }
    if (!far) deck();
    // the way they came: a dinghy on a rope
    const D = new Kit(pen, x + r + 1.25, WATER, z - r * 0.98 - 0.4, { turn: 0.22, size: 1.7 });
    const rim = [[-2.1, 0.62, -0.8], [0.9, 0.62, -0.85], [1.9, 0.72, -0.4], [2.3, 0.8, 0], [1.9, 0.72, 0.4], [0.9, 0.62, 0.85], [-2.1, 0.62, 0.8]], inn = rim.map(([a, b, c]) => [a * 0.9, b, c * 0.8]);
    if (!far) pen.poly(rim.map(([a, , c]) => D.p(a + 0.5, 0, c * 1.25 - 0.2)), alpha(T.deep, 0.4));
    D.poly([[-2.05, 0, -0.62], [1.2, 0, -0.6], [2.3, 0.8, 0], [1.9, 0.72, -0.4], [0.9, 0.62, -0.85], [-2.1, 0.62, -0.8]], "#b8462f", 1.1), D.poly(rim, CREAM, 1.2), D.poly(inn, "#8a5d47", 0.8);
    for (const u of [-1.2, 0.2]) D.poly([[u, 0.55, -0.68], [u + 0.45, 0.55, -0.68], [u + 0.45, 0.55, 0.68], [u, 0.55, 0.68]], "#e6b27a", 0.8);
    D.line([[-1.6, 0.7, 0.35], [1.7, 0.85, 0.05]], s * 0.09, K.col("#f3d9a0")), D.line([[-1.6, 0.7, -0.2], [1.6, 0.85, -0.2]], s * 0.09, K.col("#f3d9a0"));
    const knot = at(5.72, r + 0.05, 1.4), bow = D.p(-2.1, 0.66, 0.2), low = [(knot[0] + bow[0]) / 2, Math.max(knot[1], bow[1]) + s * 0.1 * (far ? -1 : 1)];
    ctx.beginPath(), ctx.moveTo(knot[0], knot[1]), ctx.quadraticCurveTo(low[0], low[1], bow[0], bow[1]), (ctx.strokeStyle = ink), (ctx.lineWidth = 1.2), ctx.stroke();
    if (far) play();

    function deck() {
      pen.poly(loop(r, TOP), K.col("#e6e1cd"));
      ctx.save(), pen.path(loop(r, TOP)), ctx.clip();
      // weathering: pours of slightly different grey, puddle stains, cracks
      for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832 + 0.13; if (R() < 0.6) pen.poly([at(a, r * 0.62, TOP), at(a + 0.26, r * 0.62, TOP), at(a + 0.52, r * 0.62, TOP), at(a + 0.52, r, TOP), at(a + 0.26, r, TOP), at(a, r, TOP)], alpha(R() < 0.5 ? "#cdd6c8" : "#f4ecd6", 0.7)); pen.line([at(a, r * 0.62, TOP), at(a, r, TOP)], 0.9, alpha(ink, 0.32)); }
      pen.line(loop(r * 0.62, TOP), 0.9, alpha(ink, 0.32), true);
      for (let i = 0; i < 8; i++) { const a = R() * 6.28, q = r * (0.3 + R() * 0.6), m = 0.3 + R() * 0.7, c = at(a, q, TOP); ctx.beginPath(), ctx.ellipse(c[0], c[1], s * m, s * m * 0.6, R(), 0, 7), (ctx.fillStyle = alpha("#8fb1aa", 0.22)), ctx.fill(); }
      for (let i = 0; i < 5; i++) { let a = R() * 6.28, q = r; const l = [at(a, q, TOP)]; for (let j = 0; j < 5; j++) (a += (R() - 0.5) * 0.12), (q -= 0.3 + R() * 0.4), l.push(at(a, q, TOP)); pen.line(l, 0.8, alpha(ink, 0.5)); }
      for (let i = 0; i < 170; i++) { const c = at(R() * 6.28, r * Math.sqrt(R()), TOP); (ctx.fillStyle = alpha(R() < 0.6 ? T.lake : "#fffdf0", 0.35)), ctx.fillRect(c[0], c[1], 1.2, 1); }
      // a worn rug keeps the drums from walking
      const [du, dw] = STAGE.drummer, rug = [[-1.25, -0.95], [1.25, -0.95], [1.25, 0.55], [-1.25, 0.55]].map(([a, b]) => [du + a, 0.01, dw + b]);
      G.poly(rug, PLUM, 1), G.poly(rug.map(([a, , b]) => [du + (a - du) * 0.88, 0.01, dw - 0.2 + (b - dw + 0.2) * 0.82]), "#b0604f", 0.6, K.col(GOLD));
      for (let i = 0; i <= 20; i++) for (const e of [-1.25, 1.25]) G.line([[du + e, 0.01, dw - 0.95 + i * 0.075], [du + e * 1.06, 0.01, dw - 0.95 + i * 0.075]], 0.7, K.col(CREAM));
      const dark = K.col("#a3b9b0");
      for (const [u, w, a, h] of [[-1.3, 2.3, 0.45, 1.5], [1.95, 1.75, 0.45, 1.5], [2.55, 0.8, 0.32, 0.9]]) G.shade([[u - a, w - 0.22], [u + a, w - 0.22], [u + a, w + 0.22], [u - a, w + 0.22]], h, dark);
      G.shade([[du - 0.7, dw - 0.55], [du + 0.9, dw - 0.55], [du + 0.9, dw + 0.1], [du - 0.7, dw + 0.1]], 0.6, alpha(T.deep, 0.35));
      if (!only) for (const p of team) p.draw(flat, { shadow: p.name === "drummer" ? K.col("#76475a") : dark, turn: turn[p.name] });
      if (only !== "ground") cables();
      ctx.restore(), pen.line(loop(r, TOP), 1.5, ink, true);
      if (only !== "ground") play();
    }
    // a player's shadow alone, less whatever stands or lies on it
    function shadow(n) {
      ctx.save(), pen.path(loop(r, TOP)), ctx.clip();
      team.find((p) => p.name === n).draw(flat, { ...move, shadow: K.col(n === "drummer" ? "#76475a" : "#a3b9b0") });
      ctx.globalCompositeOperation = "destination-out", cables(), props(), ctx.restore();
    }
    // what a shadow falls behind: "ground" is the island without it
    function over() { ctx.save(), pen.path(loop(r, TOP)), ctx.clip(), cables(), ctx.restore(), props(); }
    function cables() {
      // cables, wandering from the amps
      const cable = (l, c) => { const q = l.map(([a, b]) => G.p(a, 0.02, b)); for (const [w, k] of [[1.7, ink], [0.8, K.col(c)]]) { ctx.beginPath(), ctx.moveTo(...q[0].slice(0, 2)); for (let i = 1; i < q.length - 1; i++) ctx.quadraticCurveTo(q[i][0], q[i][1], (q[i][0] + q[i + 1][0]) / 2, (q[i][1] + q[i + 1][1]) / 2); ctx.lineTo(q.at(-1)[0], q.at(-1)[1]), (ctx.lineWidth = w), (ctx.strokeStyle = k), ctx.lineCap = "round", ctx.stroke(); } };
      cable([[-1.5, 2.1], [-1.0, 1.2], [-1.6, 0.7], [-1.1, 0.1], [-1.7, -0.3], [-1.3, -0.9], [-1.9, -1.2]], INK);
      cable([[-1.6, 2.1], [-2.5, 1.7], [-2.7, 1.1], [-2.1, 0.8]], TOMATO);
      cable([[2.1, 1.5], [1.5, 0.7], [2.3, 0.2], [1.4, -0.4], [2.0, -0.9], [2.1, -1.4]], GOLD);
      cable([[2.7, 0.5], [2.9, -0.2], [1.0, -0.2], [0.7, -1.1], [1.0, -1.9], [0.2, -2.0], [-0.35, -2.4]], INK);
    }
    function props() {
      amp(G, -1.3, 2.3, 0.9, 1.15, "#c9a06a"), amp(G, 1.95, 1.75, 0.9, 1.15, "#4f8f8d"), kit(new Kit(pen, x + STAGE.drummer[0] * size, WATER + TOP, z + STAGE.drummer[1] * size, { size }), 0), amp(G, 2.55, 0.8, 0.62, 0.6, "#c9a06a"), pedals();
    }
    function pedals() {
      const pedal = (u, w, c) => G.box(u - 0.09, u + 0.09, w - 0.13, w + 0.13, 0, 0.07, [c, c, mix(c, T.deep, 0.5)], { line: 0.7, top: mix(c, "#fff3d6", 0.25) });
      for (const [n, f, l] of [["windmill", 0.42, [[-0.12, "#8fd0cb"], [0.14, GOLD]]], ["jumper", 0.5, [[-0.3, GOLD], [-0.05, TEAL], [0.2, TOMATO]]]]) for (const [i, c] of l) pedal(STAGE[n][0] + i, STAGE[n][1] - f, c);
    }
    function play() {
      const stage = !only || only === "stage";
      if (stage) amp(G, -1.3, 2.3, 0.9, 1.15, "#c9a06a"), amp(G, 1.95, 1.75, 0.9, 1.15, "#4f8f8d");
      const [du, dw] = STAGE.drummer, B = new Kit(pen, x + du * size, WATER + TOP, z + dw * size, { size }), who = Object.fromEntries(team.map((p) => [p.name, p])), go = (n) => (!only || only === n) && who[n].draw(flat, only ? move : { turn: turn[n] });
      if (stage) kit(B, 0);
      go("drummer");
      if (!only || only === "kit") kit(B, 1);
      if (stage) amp(G, 2.55, 0.8, 0.62, 0.6, "#c9a06a");
      go("kicker");
      if (stage) pedals();
      go("windmill"), go("jumper");
      go("singer");
    }
  };
  const plain = (name) => ({ name, draw: (pen) => draw(pen, name) }), [drums, ...rest] = team.map((p) => ({ ...p, draw: (pen, o) => draw(pen, p.name, o) }));
  const layers = [plain("stage"), ...team.map((p) => plain(`shadow-${p.name}`)), drums, plain("kit"), ...rest];
  const ringOf = ring(x, z, r, 16);
  return { name: "band", box: [x - r, x + r, z - r, z + r], foot: ringOf, layers, r, rim: (pen) => Array.from({ length: 180 }, (_, i) => level(pen, x, z).cam.p(x + r * Math.cos(i / 28.65), WATER + TOP, z + r * Math.sin(i / 28.65))), parts: [{ ...prism(ringOf, WATER, WATER + TOP), draw: (pen, only) => draw(pen, only) }] };
}
export const studies = { band: [band, 120, 14] };
