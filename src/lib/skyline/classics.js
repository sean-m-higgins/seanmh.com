// Three Chicago classics, near enough to count the windows: 860-880 Lake Shore Drive, the
// Monadnock Building and the Harold Washington Library Center. Sizes in metres, read off
// photographs, then cut down to their plots: fewer floors and shorter walls, never lower floors.
// Each is make(x, z, turn, { floors, k, ... }): k shrinks the plot and the height together, but the
// storeys stay life-size, so a smaller building simply has fewer of them.
import { Face, HAZE, MAT, T, alpha, clamp, lerp, mix, noise, rng, tone } from "./core.js";
import { part } from "./massing.js";
import { person, tree } from "./street.js";

const SUN = [-0.76, -0.65];
const LAMP = mix(T.brassLight, "#fff0c4", 0.3);

/** A building's own ground: a to the right, b away from us, y up, all in its own metres. */
class Site {
  constructor(pen, x, z, turn) {
    Object.assign(this, { pen, x, z, c: Math.cos(turn), n: Math.sin(turn) });
    const { cam } = pen, dx = cam.x - x, dz = cam.z - z;
    this.eye = [dx * this.c - dz * this.n, dx * this.n + dz * this.c, cam.y + (cam.near ? cam.sink ?? cam.fall(z) : 0)];
    this.Z = cam.p(x, 0, z)[2];
    this.s = cam.f / this.Z; // pixels to a metre
    this.ink = pen.at(T.night, this.Z);
    this.up = cam.mirror ? 1 : -1;
  }
  out(a, b) {
    return [this.x + a * this.c + b * this.n, this.z - a * this.n + b * this.c];
  }
  p(a, y, b) {
    const q = this.out(a, b);
    return this.pen.cam.p(q[0], y, q[1]);
  }
  /** How squarely a wall facing (na, nb) meets the sun. */
  sun(na, nb) {
    const sun = this.pen.sun ?? SUN; // the scene may light one building from elsewhere
    return clamp((na * this.c + nb * this.n) * sun[0] + (-na * this.n + nb * this.c) * sun[1]);
  }
  at(m, t = 0.5) {
    return this.pen.at(typeof m === "string" ? m : tone(m, t), this.Z);
  }
  poly(pts, color, line = 0, ink = this.ink) {
    const q = pts.map((v) => this.p(...v));
    this.pen.poly(q, color);
    if (line) this.pen.line(q, line, ink, true);
  }
  line(pts, w, color = this.ink) {
    this.pen.line(pts.map((v) => this.p(...v)), w, color);
  }
  /** The walls of a box that we can see, as drawing sheets. */
  walls(a0, a1, b0, b1, y0, y1, seed) {
    const l = [], add = (side, p, q) => {
      const P = this.out(...p), Q = this.out(...q);
      const f = new Face(this.pen, [P[0], y0, P[1]], [Q[0], y0, Q[1]], [Q[0], y1, Q[1]], [P[0], y1, P[1]], MAT.glass, { seed: seed + side });
      l.push(Object.assign(f, { side, end: side === "front" || side === "back" }));
    };
    if (this.eye[1] < b0) add("front", [a0, b0], [a1, b0]);
    if (this.eye[1] > b1) add("back", [a1, b1], [a0, b1]);
    if (this.eye[0] < a0) add("left", [a0, b1], [a0, b0]);
    if (this.eye[0] > a1) add("right", [a1, b0], [a1, b1]);
    return l;
  }
  sees(y) {
    return !this.pen.cam.mirror && y < this.eye[2] - 0.3;
  }
  flat(a0, a1, b0, b1, y, color, line = 0) {
    if (this.sees(y)) this.poly([[a0, y, b0], [a1, y, b0], [a1, y, b1], [a0, y, b1]], color, line);
  }
  /** A plain box: roof huts, planters, vents. */
  block(a0, a1, b0, b1, y0, y1, m, lines = 0) {
    for (const f of this.walls(a0, a1, b0, b1, y0, y1, `${a0}${b0}`)) {
      f.rect(this.at(m, f.t), 0, 0, f.w, f.h);
      for (let i = 1; i < lines; i++) f.hair(0, (i * f.h) / lines, f.w, (i * f.h) / lines, 0.7, alpha(this.ink, 0.45));
      f.flush(), this.pen.line(f.outline(), 1, this.ink, true);
    }
    this.flat(a0, a1, b0, b1, y1, this.at(mix(m[0], T.ice, 0.35)), 1);
  }
  /** Shadow of the rest of the city on a wall that runs from p to q. */
  shade(p, q, y1, self, strength, y0 = 0, color = "#4d3a50") {
    const { pen } = this, d = [q[0] - p[0], q[1] - p[1]], L = Math.hypot(...d), n = [d[1] / L, -d[0] / L];
    if (pen.simple || this.sun(...n) < 0.08) return;
    const lo = [], hi = [];
    let any = false;
    for (let i = 0; i <= 24; i++) {
      const a = p[0] + (d[0] * i) / 24, b = p[1] + (d[1] * i) / 24, w = this.out(a + n[0] * 0.3, b + n[1] * 0.3), v = clamp(pen.shadowAt(w[0], w[1], self), y0, y1);
      any ||= v > y0, lo.push(this.p(a, y0, b)), hi.unshift(this.p(a, v, b));
    }
    if (!any) return;
    const c = pen.ctx, l = lo.concat(hi);
    // a veil, not a multiply: warm brick would turn olive under a teal shadow, so it gets plum
    pen.poly(l, alpha(this.at(color), 0.62 * strength));
    pen.hatch(l, 5.5, 0.8, alpha(this.ink, 0.22));
  }
  halo(outlines) {
    const { pen, s, Z } = this;
    if (pen.simple) return;
    for (const pass of [0, 1]) for (const q of outlines) pen.line(q, pass ? clamp(s * 0.4, 1.2, 3.4) : clamp(s * 1.2, 3, 9), pass ? this.ink : alpha(mix(HAZE, T.cream, 0.3), clamp((Z - 330) / 900, 0.1, 0.45)), true);
  }
}
const corners = { front: (a0, a1, b0) => [[a0, b0], [a1, b0]], left: (a0, a1, b0, b1) => [[a0, b1], [a0, b0]], right: (a0, a1, b0, b1) => [[a1, b0], [a1, b1]], back: (a0, a1, b0, b1) => [[a1, b1], [a0, b1]] };

/** The boxes [a0, a1, b0, b1, y0, y1] throw the shadows; draw(site, parts) does all the drawing. */
function classic(name, x, z, turn, boxes, draw) {
  const c = Math.cos(turn), n = Math.sin(turn), out = (a, b) => [x + a * c + b * n, z - a * n + b * c];
  const parts = boxes.map(([a0, a1, b0, b1, y0, y1]) => part([[a0, b0], [a1, b0], [a1, b1], [a0, b1]].map((p) => out(...p)), y0, y1, "brick", {}, { draw() {} }));
  parts[0].draw = (pen) => draw(new Site(pen, x, z, turn), parts);
  const P = parts.flatMap((v) => v.poly), X = P.map((p) => p[0]), Z = P.map((p) => p[1]);
  return { name, parts, box: [Math.min(...X), Math.max(...X), Math.min(...Z), Math.max(...Z)] };
}
const lampAt = (f, pen, u0, v0, u1, v1) => {
  f.rect(f.pal.lit, u0, v0, u1, v1);
  if (!pen.simple) f.light(u0, v0, u1, v1);
};

/* 860-880 Lake Shore Drive (Mies van der Rohe, 1951, 82 m). Black steel, five bays by three,
   each bay four windows, each window one I-beam. Nothing else, and nothing out of line. */
const LOBBY = 5.4, STOREY = 3.06;
function slab(S, a0, b0, along, BAY, H, self, name) {
  const { pen, s } = S, [w, d] = along ? [3 * BAY, 5 * BAY] : [5 * BAY, 3 * BAY], a1 = a0 + w, b1 = b0 + d, R = rng(name), floors = Math.round((H - LOBBY - 0.9) / STOREY) + 1, step = (H - LOBBY - 0.9) / (floors - 1), set = BAY * 0.72, g = BAY / 40;
  const STEEL = ["#33565f", "#17343e", "#0c232c"], BEAM = ["#5d838b", "#2a4c56", "#1a3742"], BLIND = ["#f6eed8", "#bcd3d1", "#6f9ea6"], SKY = ["#a9d3d6", "#6fa9b3", "#3a7482"], DARK = ["#3f7884", "#235361", "#143d4a"];
  // under the slab: open ground, a glass hall set back behind the columns, a lit core
  S.flat(a0, a1, b0, b1, 0.02, S.at("#e9e4cf"));
  for (const f of S.walls(a0 + set, a1 - set, b0 + set, b1 - set, 0, LOBBY, name + "hall")) {
    f.rect(S.at("#cfa35c"), 0, 0, f.w, f.h), f.rect(S.at(LAMP), 0, 0.5, f.w, 3.6), f.rect(S.at("#b98a4e"), f.w * 0.36, 0.3, f.w * 0.64, 4);
    f.flush();
    for (let u = 0; u <= f.w + 0.01; u += BAY / 4) f.hair(u, 0, u, f.h, 0.9, S.ink);
    f.flush();
  }
  const F = S.walls(a0, a1, b0, b1, 0, H, name);
  S.halo(F.map((f) => f.quad(0, LOBBY, f.w, H)));
  for (const f of F) {
    const C = (m, t = f.t) => S.at(m, t), n = Math.round(f.w / BAY) * 4, p = f.w / n, lit = [];
    f.rect(C(STEEL, 0), 0, LOBBY - 0.9, f.w, H);
    f.flush();
    for (let r = 0; r < floors - 1; r++) {
      const y = LOBBY + r * step + 0.62, top = y + step - 0.72, sill = y + 0.62;
      for (let i = 0; i < n; ) {
        // one flat has two to six windows, and its curtains are drawn together
        const run = 2 + Math.floor(R() * 5), q = R(), m = q < 0.5 ? BLIND : q < 0.78 ? SKY : DARK, on = !pen.simple && R() < 0.055, half = q < 0.5 && R() < 0.3 ? 0.35 + R() * 0.4 : 0;
        for (let j = 0; j < run && i < n; j++, i++) {
          const u0 = i * p + g, u1 = (i + 1) * p - g;
          f.rect(C(half ? DARK : m), u0, sill + 0.1, u1, top);
          if (half) f.rect(C(BLIND), u0, lerp(top, sill, half), u1, top);
          f.rect(C(m === BLIND ? SKY : DARK), u0, y, u1, sill);
          if (on && j < 3) lit.push([u0, sill + 0.1, u1, top]);
        }
      }
    }
    f.flush();
    S.shade(...corners[f.side](a0, a1, b0, b1), H, self, 0.75, LOBBY - 0.9, "#2f7c89");
    for (const q of lit) lampAt(f, pen, ...q);
    f.flush();
    // I-beams on every line; each column shows as a broader strip
    for (let i = 0; i <= n; i++) {
      const u = clamp(i * p, 0.12, f.w - 0.12), col = i % 4 === 0;
      if (col) f.rect(C(STEEL, 0.1), Math.max(0, u - 0.32), LOBBY - 0.9, Math.min(f.w, u + 0.32), H);
      f.rect(S.ink, u - 0.09, LOBBY - 0.6, u + 0.13, H, 0.2), f.rect(C(BEAM), u - 0.11, LOBBY - 0.6, u + 0.02, H, 0.28);
    }
    for (let r = 0; r < floors; r++) f.hair(0, LOBBY + r * step + 0.6, f.w, LOBBY + r * step + 0.6, 0.7, alpha(C(BEAM), 0.75));
    f.rect(C(STEEL, Math.max(0.2, f.t)), 0, H - 0.75, f.w, H), f.rect(C(STEEL, Math.max(0.2, f.t)), 0, LOBBY - 0.9, f.w, LOBBY - 0.1);
    f.flush();
    for (let i = 0; i <= n; i += 4) { const u = clamp(i * p, 0.4, f.w - 0.4); f.rect(C(STEEL, 0.25), u - 0.4, 0, u + 0.4, LOBBY - 0.9), f.rect(C(BEAM), u - 0.4, 0, u - 0.12, LOBBY - 0.9); }
    f.flush();
    const o = f.quad(0, LOBBY - 0.9, f.w, H);
    pen.ink(o[0], o[3], 1.5, S.ink), pen.ink(o[1], o[2], 1.5, S.ink), pen.ink(o[3], o[2], 1.4, S.ink), pen.ink(o[0], o[1], 1, S.ink);
  }
  // pale gravel inside a black rim, and one black box for the lifts
  S.flat(a0, a1, b0, b1, H, S.at(STEEL, 0.5), 1.4);
  S.flat(a0 + 0.8, a1 - 0.8, b0 + 0.8, b1 - 0.8, H, S.at("#c3dcd4"), 0.8);
  if (S.sees(H)) {
    const bed = [[a0 + 0.8, b0 + 0.8], [a1 - 0.8, b0 + 0.8], [a1 - 0.8, b1 - 0.8], [a0 + 0.8, b1 - 0.8]].map(([a, b]) => S.p(a, H, b));
    pen.hatch(bed, s * 1.8, 0.6, alpha(S.at(T.lake), 0.22), 0.05);
    const m = along ? [a0 + w * 0.27, a1 - w * 0.27, b0 + d * 0.25, b1 - d * 0.25] : [a0 + w * 0.25, a1 - w * 0.25, b0 + d * 0.27, b1 - d * 0.27];
    S.poly([[m[1], H, m[2]], [m[1] + 4, H, m[2] + 3.4], [m[1] + 4, H, m[3]], [m[1], H, m[3]]], alpha(S.at(T.lake), 0.4));
    S.block(...m, H, H + 3.4, STEEL, 6);
  }
}
const slabTop = (floors) => LOBBY + (floors - 1) * STOREY + 0.9;
/** One of the two slabs. along: its long side runs away from us. */
export function miesSlab(x, z, turn = 0, { floors = 26, k = 1, along = 0, name = "miesSlab" } = {}) {
  const bay = 6.4 * k, h = slabTop(floors) * k, [w, d] = along ? [3 * bay, 5 * bay] : [5 * bay, 3 * bay];
  return classic(name, x, z, turn, [[-w / 2, w / 2, -d / 2, d / 2, 0, h]], (S, parts) => slab(S, -w / 2, -d / 2, along, bay, h, parts[0], name));
}
/** Both slabs on one terrace, with the low roof that joins them: 880 behind, 860 end-on in front. */
export function mies860(x, z, turn = 0, { floors = 26, k = 1 } = {}) {
  const u = k, bay = 6.4 * k, h = slabTop(floors) * k, A = [-28.8 * u, 7.2 * u], B = [9.6 * u, -26.4 * u], W = 28.8 * u, D = 26.4 * u;
  return classic("mies860", x, z, turn, [[A[0], A[0] + 5 * bay, A[1], A[1] + 3 * bay, 0, h], [B[0], W, B[1], B[1] + 5 * bay, 0, h]], (S, parts) => {
    if (S.sees(0)) {
      S.flat(-W, W, -D, D, 0.01, S.at("#e9e4cf"), 0.9);
      for (let a = -W + bay / 2; a < W; a += bay / 2) S.line([[a, 0.01, -D], [a, 0.01, D]], 0.6, alpha(S.at(T.lake), 0.26));
      for (let b = -D + bay / 2; b < D; b += bay / 2) S.line([[-W, 0.01, b], [W, 0.01, b]], 0.6, alpha(S.at(T.lake), 0.26));
    }
    slab(S, ...A, 0, bay, h, parts[0], "880");
    const roof = (a0, a1, b0, b1) => {
      for (const a of [a0 + 0.4, a1 - 0.4]) S.line([[a, 0, b0 + 0.4], [a, 3.6, b0 + 0.4]], 1.6);
      for (const f of S.walls(a0, a1, b0, b1, 3.6, 4.4, "canopy")) f.rect(S.at(["#33565f", "#17343e", "#17343e"], f.t), 0, 0, f.w, f.h), f.flush();
      S.flat(a0, a1, b0, b1, 4.4, S.at("#dfe9dd"), 1.2);
    };
    roof(-10 * u, -2 * u, 2.6 * u, A[1] + 1), roof(-2 * u, B[0], -6 * u, 4.6 * u);
    if (!S.pen.simple) for (const [a, b, r] of [[-25, -4, 2.6], [-17, -1, 2.2], [-22, -14, 2.8], [-9, -17, 2.4], [-1, -12, 2.1]]) tree(S.pen, ...S.out(a * u, b * u), 0, r * u);
    slab(S, ...B, 1, bay, h, parts[1], "860");
    if (!S.pen.simple) for (const [a, b] of [[-6, -4], [2, -9], [-14, -9], [5, -20]]) person(S.pen, ...S.out(a * u, b * u), 0);
  });
}

/* The Monadnock Building (1891-93, 66 m, 17 storeys, 20 m wide). Purple-brown brick and not one
   ornament: the wall itself does the work. It swells at the foot, leans back, and curls out
   again at the top, while the bay windows ripple down both sides. */
export function monadnock(x, z, turn = 0, { floors: full = 16, k = 1, length = 58 } = {}) {
  const W = 20.5 * k, L = length * k, H = (6.8 + (full - 1) * 3.7) * k;
  const G = 5.2, floors = Math.round((H - G - 1.6) / 3.7) + 1, h = (H - G - 1.6) / (floors - 1);
  const WALL = ["#93685f", "#6b4a4d", "#443643"], LIGHT = ["#b98a78", "#835c5a", "#574650"], PANE = ["#7fb0b4", "#3f7480", "#1f4b58"], BLIND = ["#f1dfb4", "#c5b994", "#7f8c86"];
  return classic("monadnock", x, z, turn, [[-W / 2, W / 2, -L / 2, L / 2, 0, H]], (S, parts) => {
    const { pen, s } = S, a0 = -W / 2, a1 = W / 2, b0 = -L / 2, b1 = L / 2, R = rng("monadnock"), ys = [0, 1.6, 3.4, G];
    for (let r = 1; r < floors; r++) ys.push(G + r * h);
    ys.push(H - 0.8, H);
    // how far the wall stands out at each height: a bell at the foot, a cove at the top
    const flare = (y) => 1.15 * clamp(1 - y / (G + h * 1.6)) ** 2 + 1.05 * clamp((y - (H - 5)) / 5) ** 2.2;
    const cut = (y) => 0.25 + 1.5 * clamp((y - G) / (H - G)) ** 1.5; // the corners soften as they rise
    const sides = { front: [[a0, b0], [1, 0], [0, -1], W], right: [[a1, b0], [0, 1], [1, 0], L], left: [[a0, b1], [0, -1], [-1, 0], L], back: [[a1, b1], [-1, 0], [0, 1], W] };
    const show = S.walls(a0, a1, b0, b1, 0, H, "m").map((f) => f.side);
    const pt = (sd, u, o, y) => { const [p, d, n] = sides[sd], e = o + flare(y); return [p[0] + d[0] * u + n[0] * e, y, p[1] + d[1] * u + n[1] * e]; };
    const quad = (sd, u0, u1, o0, o1, y0, y1) => [pt(sd, u0, o0, y0), pt(sd, u1, o1, y0), pt(sd, u1, o1, y1), pt(sd, u0, o0, y1)];
    // the rhythm: a window, then a bay of three faces, then a window
    const plan = (len) => {
      const n = Math.max(2, Math.round((len - 3) / 8.6)), m = (len - 3) / n, l = [];
      for (let i = 0; i < n; i++) { const u = 1.5 + i * m; l.push([u + m * 0.02, u + m * 0.27, 0, 0, "w"], [u + m * 0.32, u + m * 0.46, 0, 1.25, "c"], [u + m * 0.46, u + m * 0.82, 1.25, 1.25, "b"], [u + m * 0.82, u + m * 0.96, 1.25, 0, "c"]); }
      return l;
    };
    const first = 2, last = floors - 2; // the bays start above the second floor and stop below the cove
    const outline = [];
    for (const sd of show) { const len = sides[sd][3], c = (y) => cut(y); outline.push([...ys.map((y) => S.p(...pt(sd, c(y), 0, y))), ...ys.map((y) => S.p(...pt(sd, len - c(y), 0, y))).reverse()]); }
    S.halo(outline);
    const lampsOn = [];
    for (const sd of show) {
      const [, d, n, len] = sides[sd], t = S.sun(...n), C = (m, q = t) => S.at(m, q);
      for (let i = 1; i < ys.length; i++) {
        const y0 = ys[i - 1], y1 = ys[i], lean = clamp(t + (y0 < G ? 0.14 : i === ys.length - 2 ? -0.22 : 0));
        S.poly([pt(sd, cut(y0), 0, y0), pt(sd, len - cut(y0), 0, y0), pt(sd, len - cut(y1), 0, y1), pt(sd, cut(y1), 0, y1)], C(WALL, lean));
        S.line([pt(sd, cut(y0), 0, y0), pt(sd, len - cut(y0), 0, y0)], 0.6, C(WALL, lean));
      }
      // brick courses, only just
      if (!pen.simple) for (let y = G; y < H - 2; y += 0.62) S.line([pt(sd, cut(y), 0, y), pt(sd, len - cut(y), 0, y)], 0.5, alpha(C(LIGHT), 0.35));
      const pane = (u0, u1, o0, o1, y0, y1, tt) => {
        const q = R(), qd = quad(sd, u0, u1, o0, o1, y0, y1), mid = lerp(y0, y1, 0.52);
        S.poly(quad(sd, u0 - 0.12, u1 + 0.12, o0, o1, y0 - 0.22, y0), C(LIGHT, tt));
        S.poly(qd, C(PANE, q < 0.4 ? tt : tt * 0.4));
        if (q > 0.55) S.poly(quad(sd, u0, u1, o0, o1, q > 0.85 ? y0 : mid, y1), C(BLIND, tt));
        S.poly(quad(sd, u0, u1, o0, o1, y1 - 0.32, y1), C(WALL, 0)); // the deep head of the opening
        S.line([pt(sd, u0, o0, mid), pt(sd, u1, o1, mid)], 0.8);
        if (R() < 0.07) lampsOn.push([qd, mid]);
      };
      const l = plan(len);
      for (let r = 1; r < floors; r++) {
        const y = G + (r - 1) * h, bays = r >= first && r < last;
        if (!bays) for (let i = 0; i < l.length; i += 4) {
          const [u0, u1] = l[i], [v0] = l[i + 1], v1 = l[i + 3][1], top = r === floors - 1, y0 = y + (top ? 1.1 : 0.9), y1 = y + (top ? 2.5 : 3.1);
          pane(u0 + 0.3, u1 - 0.3, 0, 0, y0, y1, t);
          const m = 3; for (let j = 0; j < m; j++) pane(lerp(v0, v1, j / m) + 0.28, lerp(v0, v1, (j + 1) / m) - 0.28, 0, 0, y0, y1, t);
        } else for (let i = 0; i < l.length; i += 4) pane(l[i][0] + 0.3, l[i][1] - 0.3, 0, 0, y + 0.9, y + 3.1, t);
      }
      // the bays, each a smooth-shouldered column from its rounded foot to its flat lid
      const yb = G + (first - 1) * h, ye = G + (last - 1) * h;
      for (let i = 0; i < l.length; i += 4) {
        const [u0, , , ] = l[i + 1], u1 = l[i + 3][1], foot = 1.3;
        S.poly([pt(sd, u0, 0, yb), pt(sd, u1, 0, yb), pt(sd, lerp(u0, u1, 0.72), 0.2, yb - foot), pt(sd, lerp(u0, u1, 0.28), 0.2, yb - foot)], C(WALL, 0), 0.8);
        for (const [v0, v1, o0, o1, kind] of l.slice(i + 1, i + 4)) {
          const L2 = Math.hypot(v1 - v0, o1 - o0), nn = [n[0] * (v1 - v0) - d[0] * (o1 - o0), n[1] * (v1 - v0) - d[1] * (o1 - o0)].map((q) => q / L2), tt = S.sun(...nn), P = pt(sd, (v0 + v1) / 2, (o0 + o1) / 2, 30);
          if (nn[0] * (S.eye[0] - P[0]) + nn[1] * (S.eye[1] - P[2]) <= 0) continue; // turned from us
          for (let r = first; r < last; r++) S.poly(quad(sd, v0, v1, o0, o1, G + (r - 1) * h, G + r * h), C(kind === "b" ? WALL : tt > t ? LIGHT : WALL, tt));
          for (let r = first; r < last; r++) {
            const y = G + (r - 1) * h + 0.85, g = (v1 - v0) * 0.14;
            if (kind === "b") pane(v0 + g * 0.6, (v0 + v1) / 2 - 0.12, o0, o1, y, y + 2.25, tt), pane((v0 + v1) / 2 + 0.12, v1 - g * 0.6, o0, o1, y, y + 2.25, tt);
            else pane(v0 + g, v1 - g, lerp(o0, o1, 0.14), lerp(o0, o1, 0.86), y, y + 2.25, tt);
          }
          S.line([pt(sd, v0, o0, yb), pt(sd, v0, o0, ye)], 0.8, alpha(S.ink, 0.7)), S.line([pt(sd, v1, o1, yb), pt(sd, v1, o1, ye)], 0.8, alpha(S.ink, 0.7));
        }
        const lid = [pt(sd, l[i + 1][0], 0, ye), pt(sd, l[i + 1][1], 1.25, ye), pt(sd, l[i + 2][1], 1.25, ye), pt(sd, l[i + 3][1], 0, ye)];
        S.sees(ye) ? S.poly(lid, C(LIGHT, 0.8), 0.9) : S.line(lid, 1);
      }
      // the street: wide shop windows under a plain stone beam, and one door at the end
      for (let i = 0; i < l.length; i += 4) {
        const u0 = l[i + 1][0] - 0.3, u1 = l[i + 3][1] + 0.3;
        S.poly(quad(sd, u0, u1, 0, 0, 0.7, 4), S.at(mix(LAMP, "#d9a45c", 0.35)), 1), S.poly(quad(sd, u0, u1, 0, 0, 3.2, 4), C(PANE, 0));
        for (let j = 1; j < 4; j++) S.line([pt(sd, lerp(u0, u1, j / 4), 0, 0.7), pt(sd, lerp(u0, u1, j / 4), 0, 4)], 0.9);
        S.poly(quad(sd, l[i][0] + 0.4, l[i][1] - 0.2, 0, 0, 1.1, 3.8), C(PANE, 0), 0.7);
      }
      if (sd === "front") {
        const m = len / 2;
        S.poly(quad(sd, m - 2, m + 2, 0.15, 0.15, 0, 4.6), C(LIGHT, 0.5), 1), S.poly(quad(sd, m - 1.3, m + 1.3, 0.2, 0.2, 0, 3.7), S.at("#3a2f35")), S.poly(quad(sd, m - 1, m + 1, 0.2, 0.2, 0, 2.6), S.at(LAMP)), S.line([pt(sd, m, 0.2, 0), pt(sd, m, 0.2, 2.6)], 1);
      }
      S.shade(...corners[sd](a0, a1, b0, b1), H, parts[0], 0.7);
      if (t < 0.2) pen.hatch(outline[show.indexOf(sd)], clamp(s * 1.1, 5, 10), 0.6, alpha(S.ink, 0.16), 1.05);
      const edge = (u, y) => pt(sd, u, 0, y);
      S.line([edge(cut(H), H), edge(len - cut(H), H)], 1.5), S.line([edge(cut(0), 0), edge(len - cut(0), 0)], 1.2);
    }
    for (const [q, mid] of lampsOn) {
      const r = [q[0], q[1], [q[1][0], mid, q[1][2]], [q[0][0], mid, q[0][2]]].map((v) => S.p(...v));
      pen.poly(r, S.at(LAMP));
      if (!pen.simple) pen.lights.push({ q: r.map((v) => [+v[0].toFixed(1), +v[1].toFixed(1)]), color: S.at(LAMP) });
    }
    // the corners, cut a little wider at every floor
    for (const [p, q] of [["left", "front"], ["front", "right"], ["back", "left"], ["right", "back"]]) {
      if (!show.includes(p) && !show.includes(q)) continue;
      const lp = sides[p][3], both = show.includes(p) && show.includes(q), t = S.sun((sides[p][2][0] + sides[q][2][0]) * 0.7, (sides[p][2][1] + sides[q][2][1]) * 0.7);
      const l = (y) => pt(p, lp - cut(y), 0, y), r = (y) => pt(q, cut(y), 0, y);
      if (both) ys.slice(1).forEach((y, i) => S.poly([l(ys[i]), r(ys[i]), r(y), l(y)], S.at(WALL, t), 0.5, S.at(WALL, t)));
      if (both) S.line(ys.map(l), 0.9), S.line(ys.map(r), 0.9), S.line([l(H), r(H)], 1.5), S.line([l(0), r(0)], 1.2);
    }
    // the roof: a brick rim round dark felt, light wells, lift huts, a water tank's worth of clutter
    if (!S.sees(H)) return;
    const o = flare(H), e = cut(H), rim = (g) => [[a0 - o + g, a1 + o - g], [b0 - o + g, b1 + o - g]], ring = (g) => { const [[p, q], [m, n]] = rim(g); return [[p + e, H, m], [q - e, H, m], [q, H, m + e], [q, H, n - e], [q - e, H, n], [p + e, H, n], [p, H, n - e], [p, H, m + e]]; };
    S.poly(ring(0), S.at(LIGHT, 0.9), 1.5), S.poly(ring(1), S.at("#7fa9aa"), 1);
    const inner = ring(1).map((v) => S.p(...v));
    pen.hatch(inner, s * 2, 0.7, alpha(S.at(T.deep), 0.25), 0.04);
    S.poly([[a0 + 0.6, H, b0], [a0 + 2.4, H, b0], [a0 + 2.4, H, b1], [a0 + 0.6, H, b1]], alpha(S.at(T.lake), 0.45));
    const huts = Math.max(2, Math.round(L / 16));
    for (let i = huts - 1; i >= 0; i--) {
      const b = b0 + ((i + 0.5) * L) / huts;
      S.block(-3, 3, b + 1, b + 4.6, H, H + (i % 2 ? 3.6 : 2.6), i % 2 ? WALL : ["#e6efe2", "#b7d3ce", "#6fa1a6"], i % 2 ? 0 : 5);
      S.block(-7, -4.6, b - 3.4, b - 0.6, H, H + 1.3, ["#dff0ea", "#a5d0ce", "#5f98a0"], 2);
      S.block(4.4, 6.4, b - 2, b + 0.4, H, H + 1.8, WALL);
    }
  });
}

/* The Harold Washington Library Center (1991). Red brick on a rough granite foot, arched
   windows five storeys tall, and a green metal roof: glass gables, a scrolled ridge, crossed
   barrel vaults, and great bursts of leaves at every corner and centre, each with its owl. */
const GREEN = ["#cdeedd", "#8dc6b6", "#4c9189"], VERD = ["#9ad0bf", "#4f958b", "#28635f"];

/** One curling metal leaf with a torn edge. ang is measured from upright, in degrees, clockwise. */
function leaf(pen, x, y, ang, len, wid, curl, up, cols, ink) {
  const c = pen.ctx, a = (ang * Math.PI) / 180, N = 15, spine = [], l = [], r = [];
  // the spine bends more and more towards its tip
  for (let i = 0, px = x, py = y; i <= N; i++) {
    const t = i / N, h = a + curl * t * t * 2.6, d = [Math.sin(h), up * Math.cos(h)], w = wid * Math.sin(Math.PI * Math.min(1, 0.12 + 0.88 * t) ** 0.8) * (i % 3 === 2 ? 1.2 : i % 3 ? 0.92 : 0.8);
    spine.push([px, py]), l.push([px + d[1] * w * -up, py + d[0] * w * up]), r.push([px - d[1] * w * -up, py - d[0] * w * up]);
    px += (d[0] * len) / N, py += (d[1] * len) / N;
  }
  const w = clamp(len * 0.02, 0.6, 1.3), half = (e, col) => (pen.poly([...e, ...[...spine].reverse()], col), pen.line([spine[0], ...e, spine[N]], w, ink));
  half(r, cols[ang > 60 ? 1 : 2]), half(l, cols[ang < -60 ? 1 : 0]);
  pen.line(spine.slice(1, -1), w * 0.8, ink);
}
/** An owl, wings folded or half open, facing us. h is its height on the page. */
function owl(pen, x, y, h, up, S, open) {
  const c = pen.ctx, ink = S.ink, B = S.at("#3f6f6c"), L = S.at("#7fb3a6"), D = S.at("#234b4d"), o = (a, b, r, q, col, line = 1) => (c.beginPath(), c.ellipse(x + a * h, y + up * b * h, r * h, q * h, 0, 0, 7), (c.fillStyle = col), c.fill(), line && ((c.strokeStyle = ink), (c.lineWidth = clamp(h * 0.035, 0.6, 1.3)), c.stroke()));
  for (const m of [-1, 1]) {
    if (open) for (const [g, l] of [[84, 0.8], [66, 0.85], [48, 0.8]]) leaf(pen, x + m * h * 0.12, y + up * h * 0.55, m * g, h * l, h * 0.1, 0, up, [L, B, D], ink);
    else o(m * 0.27, 0.42, 0.13, 0.36, m < 0 ? L : D);
  }
  o(0, 0.4, 0.27, 0.4, B), o(-0.05, 0.42, 0.16, 0.29, L, 0);
  if (h > 16) for (let r = 0; r < 4; r++) for (let i = -1; i <= 1; i++) { c.beginPath(), c.arc(x + (i * 0.11 + (r % 2 ? 0.05 : 0)) * h, y + up * (0.24 + r * 0.11) * h, h * 0.045, 0, Math.PI, up > 0), (c.strokeStyle = D), (c.lineWidth = 0.7), c.stroke(); }
  c.beginPath(), c.moveTo(x - 0.26 * h, y + up * 1.06 * h), c.lineTo(x - 0.05 * h, y + up * 0.93 * h), c.lineTo(x + 0.05 * h, y + up * 0.93 * h), c.lineTo(x + 0.26 * h, y + up * 1.06 * h), c.lineTo(x + 0.22 * h, y + up * 0.76 * h), c.lineTo(x - 0.22 * h, y + up * 0.76 * h), c.closePath(), (c.fillStyle = B), c.fill(), (c.strokeStyle = ink), (c.lineWidth = clamp(h * 0.035, 0.6, 1.3)), c.stroke();
  o(0, 0.8, 0.24, 0.16, L);
  for (const m of [-1, 1]) o(m * 0.1, 0.83, 0.085, 0.085, S.at("#f3d9a0")), o(m * 0.1, 0.83, 0.035, 0.035, ink, 0);
  pen.poly([[x - 0.035 * h, y + up * 0.79 * h], [x + 0.035 * h, y + up * 0.79 * h], [x, y + up * 0.7 * h]], ink);
}
/** A burst of leaves on the roof. Seen from behind it has no owl. */
function crest(S, at, tall, front, size) {
  const { pen, up } = S, s = S.s * size, [x, y] = S.p(...at), G = [0, 0.45, 1].map((v) => S.at(front ? GREEN : VERD, 0.8 - v * 0.8)), R = rng(`crest${at}`);
  const L = (dx, dy, ang, len, wid, curl) => leaf(pen, x + dx * s, y + up * dy * s, ang + (R() - 0.5) * 6, len * s, wid * s, curl, up, G, S.ink), both = (dx, dy, ang, len, wid, curl) => [-1, 1].forEach((m) => L(m * dx, dy, m * ang, len, wid, m * curl));
  pen.poly([[-2.4, -1.4], [2.4, -1.4], [3, 1.2], [1.4, 4], [-1.4, 4], [-3, 1.2]].map(([a, b]) => [x + a * s, y + up * b * s]), S.at(VERD, 0.1));
  if (tall) {
    // a flame: tall leaves at the back, each pair lower and wider, acanthus round the foot
    L(0, 3, 0, 13, 1.75, 0.1);
    both(1, 3, 9, 10.6, 1.6, 0.12), both(1.5, 1.8, 20, 9.8, 1.6, 0.1), both(1.9, 0.8, 34, 8, 1.6, -0.06);
    both(1, 2.4, 6, 7.6, 1.5, 0.22), both(2, 0.2, 50, 6.4, 1.5, -0.3), both(1.7, 1.2, 24, 6.2, 1.4, 0.34), both(2, -0.6, 74, 5.2, 1.3, -0.36), both(1.6, -0.8, 100, 3.8, 1.1, -0.4);
    if (front) owl(pen, x, y - up * 1.2 * s, 6.6 * s, up, S, 0);
    else L(0, 0, 0, 8, 1.8, 0);
  } else {
    // a fan: two horns curling apart, leaves rolling down both slopes of the ridge
    both(1.2, 2, 12, 10, 1.8, 0.16), both(2.4, 1.2, 28, 9.2, 1.8, 0.14), both(3.2, 0.4, 46, 8.2, 1.7, -0.1), both(3.8, -0.2, 66, 7.2, 1.6, -0.26);
    L(0, 1.6, 0, 7.6, 1.9, 0), both(1.8, 0.8, 22, 6.4, 1.5, 0.3), both(3, 0, 48, 5.8, 1.4, 0.3), both(3.6, -0.8, 88, 5.4, 1.2, -0.3);
    if (front) owl(pen, x, y - up * 1 * s, 5.8 * s, up, S, 1);
  }
}

export function library(x, z, turn = 0, { floors = 10, k = 1, bays = [3, 5], crests = Math.max(k, 0.5) } = {}) {
  const W = (bays[0] * 16.5 + 8) * k, D = (bays[1] * 16.5 + 8) * k, h = (25.2 + (floors - 3) * 4.15) * k;
  const v = clamp(h / 38, 0.6, 1), PAD = 3, STEP = 4.15, RIDGE = h, E = h - 8.4 * v, EAVE = E + 3 * v, TOP = E - 2.8 * v, BASE = h * 0.225; // v: ornament for a lower building
  const BRICK = ["#de8260", "#b75f49", "#80484a"], BAND = ["#f0b794", "#cf8b72", "#a0686a"], GRAN = ["#c98a72", "#96625a", "#674850"], DEEP = ["#a85a46", "#7f4440", "#57363d"], PANE = ["#a9d8d2", "#4f98a0", "#235c68"];
  const a0 = -W / 2, a1 = W / 2, b0 = -D / 2, b1 = D / 2, N = 1.2; // the glass gables stand back this far
  const sides = { front: [[a0, b0], [1, 0], [0, -1], W], right: [[a1, b0], [0, 1], [1, 0], D], back: [[a1, b1], [-1, 0], [0, 1], W], left: [[a0, b1], [0, -1], [-1, 0], D] };
  return classic("library", x, z, turn, [[a0, a1, b0, b1, 0, EAVE + 2], [a0 + W * 0.3, a1 - W * 0.3, b0 + 3, b1 - 3, EAVE + 2, RIDGE + 1]], (S, parts) => {
    const { pen, s } = S, ctx = pen.ctx, F = S.walls(a0, a1, b0, b1, 0, TOP, "library"), show = F.map((f) => f.side), C2 = (m, t) => S.at(m, t);
    // a point on a side: u along it, i metres in from the wall
    const pt = (sd, u, i, y) => { const [p, d, n] = sides[sd]; return [p[0] + d[0] * u - n[0] * i, y, p[1] + d[1] * u - n[1] * i]; };
    const gable = (sd, u) => { const l = sides[sd][3]; return lerp(EAVE, RIDGE, 1 - Math.abs(2 * u - l) / l); };
    S.halo([...F.map((f) => f.outline()), ...show.map((sd) => { const l = sides[sd][3]; return [pt(sd, N, N, E), pt(sd, l - N, N, E), pt(sd, l - N, N, EAVE), pt(sd, l / 2, N, RIDGE), pt(sd, N, N, EAVE)].map((v) => S.p(...v)); })]);
    const far = Object.keys(sides).filter((q) => !show.includes(q)), seen = S.sees(RIDGE + 1);
    const centre = (sd) => pt(sd, sides[sd][3] / 2, N, RIDGE), corner = (a, b) => [a < 0 ? a0 + N + 0.6 : a1 - N - 0.6, EAVE - 0.6, b < 0 ? b0 + N + 0.6 : b1 - N - 0.6];
    const dist = ([a, , b]) => Math.hypot(a - S.eye[0], b - S.eye[1]), CS = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map((q) => corner(...q)).sort((p, q) => dist(q) - dist(p));
    if (seen) {
      // the hollow roof, seamed metal falling from the gables to the middle
      const mid = [0, EAVE + 1.8 * v, 0], tri = [];
      for (const sd of Object.keys(sides)) {
        const l = sides[sd][3], [, , n] = sides[sd];
        for (const [u0, u1] of [[N, l / 2], [l / 2, l - N]]) tri.push({ sd, u0, u1, d: dist(pt(sd, (u0 + u1) / 2, 6, EAVE)), t: clamp(0.62 + 0.3 * (S.sun(-n[0], -n[1]) > 0 ? 1 : -1) * 0.6 + (u0 < l / 2 ? 0.08 : -0.08)) });
      }
      for (const q of tri.sort((p, r) => r.d - p.d)) {
        const A = pt(q.sd, q.u0, N, gable(q.sd, q.u0)), B = pt(q.sd, q.u1, N, gable(q.sd, q.u1));
        S.poly([A, B, mid], C2(["#d5f0e2", "#a9d9ca", "#7dbcb0"], q.t), 0.8, alpha(S.ink, 0.5));
        for (let i = 1; i < 14; i++) { const u = lerp(q.u0, q.u1, i / 14), e = i / 14, m = q.u0 > N + 1 ? 1 - e : e; S.line([pt(q.sd, u, N, gable(q.sd, u)), [A, B][q.u0 > N + 1 ? 1 : 0].map((v, j) => lerp(v, mid[j], m))], 0.6, alpha(C2(VERD, 0.2), 0.55)); }
      }
      for (const sd of far) { const l = sides[sd][3]; S.line([pt(sd, N, N, EAVE), pt(sd, l / 2, N, RIDGE), pt(sd, l - N, N, EAVE)], 1.6); }
      // two crossing barrel vaults with a dark skylight where they meet
      const r = Math.min(W, D) * 0.15, spring = EAVE + 3 * v, foot = EAVE + 1.2 * v, prof = [[-r, foot], [-r, spring], ...Array.from({ length: 13 }, (_, i) => [-r * Math.cos((i / 12) * Math.PI), spring + r * 0.8 * Math.sin((i / 12) * Math.PI)]), [r, spring], [r, foot]];
      const arms = Object.entries(sides).map(([sd, [, , n]]) => ({ sd, n, reach: (sd === "front" || sd === "back" ? D : W) / 2 - N - 2 })).map((q) => ({ ...q, d: dist([(q.n[0] * q.reach) / 2, 0, (q.n[1] * q.reach) / 2]) })).sort((p, q) => q.d - p.d);
      for (const { n, reach } of arms) {
        const P = (o, e, y) => [n[0] * e - n[1] * o, y, n[1] * e + n[0] * o];
        const strips = prof.slice(1).map((q, i) => { const p = prof[i], dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1, nn = [-dy / L, dx / L]; return { p, q, nn }; });
        for (const { p, q, nn } of strips) {
          const N3 = [-n[1] * nn[0], nn[1], n[0] * nn[0]], M = P((p[0] + q[0]) / 2, reach / 2, (p[1] + q[1]) / 2);
          if (N3[0] * (S.eye[0] - M[0]) + N3[1] * (S.eye[2] - M[1]) + N3[2] * (S.eye[1] - M[2]) <= 0) continue;
          const t = clamp(0.35 * N3[1] + 0.75 * (S.sun(N3[0], N3[2]) || -0.2) + 0.2), glass = 0.5;
          S.poly([P(p[0], 0, p[1]), P(p[0], reach, p[1]), P(q[0], reach, q[1]), P(q[0], 0, q[1])], C2(["#e3f6ea", "#a3d5c6", "#5a9f97"], t));
          if (p[1] >= spring) S.poly([P(p[0], 0, p[1]), P(p[0], r * (1 + glass), p[1]), P(q[0], r * (1 + glass), q[1]), P(q[0], 0, q[1])], C2(PANE, t * 0.7), 0.6, alpha(C2(GREEN, 0.7), 0.8));
        }
        for (let e = r * 1.5 + 1.6; e < reach; e += 1.6) S.line(prof.slice(1, -1).filter((q, i) => { const a = ((i - 0.5) / 12) * Math.PI, o = -Math.cos(a), N3 = [-n[1] * o, Math.sin(a), n[0] * o], M = P(q[0], e, q[1]); return N3[0] * (S.eye[0] - M[0]) + N3[1] * (S.eye[2] - M[1]) + N3[2] * (S.eye[1] - M[2]) > 0; }).map((q) => P(q[0], e, q[1])), 0.6, alpha(C2(VERD, 0.2), 0.55));
        const faceUs = n[0] * (S.eye[0] - n[0] * reach) + n[1] * (S.eye[1] - n[1] * reach) > 0, end = prof.map((q) => P(q[0], reach, q[1]));
        if (faceUs) S.poly(end, C2(GREEN, S.sun(...n) * 0.8 + 0.2), 1.2), S.poly(prof.slice(1, -1).map((q) => P(q[0] * 0.72, reach + 0.05, spring + (q[1] - spring) * 0.72)), C2(PANE, S.sun(...n) * 0.5), 0.9);
        else S.line(end, 1);
      }
      for (const sd of far) crest(S, centre(sd), 0, 0, crests);
      crest(S, CS[0], 1, 0, crests);
    }
    for (const f of F) dressLibrary(f);
    // the gables of glass, behind their ledge
    for (const f of F) {
      const sd = f.side, l = f.w, t = f.t, m = (u, y, i = N) => pt(sd, u, i, y);
      if (S.sees(E)) S.poly([pt(sd, -1.4, -1.4, E), pt(sd, l + 1.4, -1.4, E), pt(sd, l - N, N, E), pt(sd, N, N, E)], C2(GREEN, 0.7), 1);
      S.poly([m(N, E), m(l - N, E), m(l - N, EAVE), m(l / 2, RIDGE), m(N, EAVE)], C2(["#2f6b75", "#1f5563", "#163f4c"], t), 1.2);
      const q = Math.round((l - 12 * v) / 1.7), R = f.R;
      for (let i = 0; i < q; i++) for (let y = E + 0.4; y < RIDGE; y += 1.7) {
        const u0 = 6 * v + (i * (l - 12 * v)) / q, u1 = u0 + (l - 12 * v) / q, top = Math.min(y + 1.5, Math.min(gable(sd, u0), gable(sd, u1)) - 0.8);
        if (top < y + 0.5) continue;
        const c = R(), quad = [m(u0 + 0.12, y), m(u1 - 0.12, y), m(u1 - 0.12, top), m(u0 + 0.12, top)];
        if (c < 0.42) S.poly(quad, C2(PANE, c < 0.2 ? Math.max(t, 0.35) : Math.max(t * 0.5, 0.15)));
        else if (c > 0.955 && !pen.simple && top > y + 1.3) { const z4 = quad.map((w) => S.p(...w)); pen.poly(z4, S.at(LAMP)), pen.lights.push({ q: z4.map((w) => [+w[0].toFixed(1), +w[1].toFixed(1)]), color: S.at(LAMP) }); }
      }
      for (let i = 0; i <= q; i++) { const u = 6 * v + (i * (l - 12 * v)) / q; S.line([m(u, E), m(u, gable(sd, u))], i % 4 ? 0.7 : 1.2, C2(VERD, t)); }
      for (let y = E + 1.9; y < RIDGE - 1; y += 1.7) { const g = clamp((y - EAVE) / (RIDGE - EAVE)) * (l / 2), u = Math.max(6 * v, g); S.line([m(u, y), m(l - u, y)], 0.7, C2(VERD, t)); }
      // green blocks under the corner bursts
      for (const [u0, u1] of [[N, 6 * v], [l - 6 * v, l - N]]) { S.poly([m(u0, E), m(u1, E), m(u1, gable(sd, u1)), m(u0, gable(sd, u0))], C2(GREEN, clamp(t * 0.9 + 0.1)), 1.1); for (let i = 1; i < 5; i++) { const u = lerp(u0, u1, i / 5); S.line([m(u, E), m(u, gable(sd, u))], 0.6, alpha(S.ink, 0.4)); } }
      // the scrolled ridge and its spikes
      S.line([m(N, EAVE), m(l / 2, RIDGE), m(l - N, EAVE)], s * 0.8 + 1.4), S.line([m(N, EAVE), m(l / 2, RIDGE), m(l - N, EAVE)], s * 0.8, C2(GREEN, clamp(t + 0.3)));
      for (let u = 3, i = 0; u < l - 3; u += 1.25, i++) {
        const c = S.p(...m(u, gable(sd, u) - 0.35, N - 0.3));
        ctx.beginPath(), ctx.arc(c[0], c[1], s * 0.42, 0, 7), (ctx.fillStyle = C2(GREEN, clamp(t + 0.4))), ctx.fill(), (ctx.strokeStyle = S.ink), (ctx.lineWidth = 0.8), ctx.stroke();
        if (i % 2 === 0) S.line([m(u, gable(sd, u) + 0.3), m(u, gable(sd, u) + 1.5)], 1.2, C2(VERD, 0.5));
      }
      // lace railing on the ledge
      const rail = (u, y) => pt(sd, u, -1.3, y), top = E + 1.15;
      S.poly([rail(-1.3, E), rail(l + 1.3, E), rail(l + 1.3, top), rail(-1.3, top)], alpha(C2(VERD, t), 0.42));
      for (let u = -1.3, i = 0; u <= l + 1.31; u += (l + 2.6) / Math.round(l / 1.3), i++) S.line([rail(u, E), rail(u, top + (i % 3 ? 0 : 0.35))], i % 3 ? 0.6 : 1.2, C2(GREEN, clamp(t + 0.2))), i % 3 && S.line([rail(u - 0.6, E), rail(u + 0.2, top)], 0.5, C2(GREEN, clamp(t + 0.2)));
      S.line([rail(-1.3, top), rail(l + 1.3, top)], 1.1, C2(GREEN, clamp(t + 0.3)));
    }
    for (const c of CS.slice(1)) crest(S, c, 1, 1, crests);
    for (const sd of show) crest(S, centre(sd), 0, 1, crests);

    function dressLibrary(f) {
      const C = (m, t = f.t) => S.at(m, t), n = f.end ? bays[0] : bays[1], R = f.R, lit = [], BAYW = (f.w - PAD * 2) / n, A0 = Math.min(4.7, BAYW * 0.31, (TOP - BASE) * 0.3), cx = (i) => PAD + (i + 0.5) * BAYW;
      const arch = (color, c, r, y0, y1, line = 0, out = 0) => { const p = [f.pt(c - r, y0, out), ...Array.from({ length: 17 }, (_, i) => f.pt(c - r * Math.cos((i / 16) * Math.PI), y1 + r * Math.sin((i / 16) * Math.PI), out)), f.pt(c + r, y0, out)]; pen.poly(p, color); if (line) pen.line(p, line, S.ink, true); };
      f.rect(C(BRICK), 0, 0, f.w, f.h);
      // brick, a shade up or down from course to course, and pale bands
      for (let y = BASE; y < TOP; y += 0.55) for (let u = 0; u < f.w; ) { const w = 1.2 + R() * 6, q = R(); if (q < 0.3) f.rect(C(q < 0.12 ? BAND : DEEP).replace(/^#(.*)$/, (m) => mix(m, C(BRICK), 0.72)), u, y, Math.min(f.w, u + w), y + 0.42); u += w; }
      for (let y = BASE + STEP; y < TOP - 3; y += STEP) f.rect(C(BAND), 0, y, f.w, y + 0.38), f.rect(C(BAND), 0, y + 0.72, f.w, y + 0.98);
      f.flush();
      const crown = TOP - 2.9 * v - A0, sill = BASE + 1.4 * v;
      for (let i = 0; i < n; i++) {
        const c = cx(i);
        // five steps of brick into the wall; the far side of the reveal catches the light
        for (let q = 0; q < 5; q++) { const r = A0 * (1 - q * 0.085); arch(q % 2 ? C(DEEP) : C(BRICK, f.t * 0.55), c, r, sill - 0.9 + q * 0.18, crown, q ? 0.5 : 1); }
        const r = A0 * 0.58;
        arch(C(VERD, f.t * 0.6), c, r, sill, crown, 1);
        const rows = Math.max(2, Math.round((crown - sill) / 1.55)), h = (crown - sill) / rows;
        for (let y = 0; y < rows; y++) for (let j = 0; j < 4; j++) {
          const u0 = c - r + 0.18 + j * ((2 * r - 0.2) / 4), u1 = u0 + (2 * r - 0.2) / 4 - 0.18, v0 = sill + y * h + 0.14, v1 = sill + (y + 1) * h, q = R();
          f.rect(C(PANE, q < 0.3 ? Math.max(f.t, 0.4) : q < 0.7 ? Math.max(f.t * 0.5, 0.18) : 0), u0, v0, u1, v1);
          if (R() < 0.1) lit.push([u0, v0, u1, v1]);
        }
        f.flush();
        for (let j = 0; j < 4; j++) { const A = Math.PI * (j / 4), B = Math.PI * ((j + 1) / 4), P = (a, q) => f.pt(c - q * Math.cos(a), crown + 0.15 + q * Math.sin(a)); pen.poly([P(A + 0.08, 0.4), P(A + 0.05, r - 0.3), P((A + B) / 2, r - 0.25), P(B - 0.05, r - 0.3), P(B - 0.08, 0.4)], C(PANE, j < 2 ? f.t : f.t * 0.4)); }
        f.rect(C(BAND), c - A0, sill - 1.5, c + A0, sill - 0.9, 0.2);
      }
      // slit windows between the arches, and garlands slung over them
      for (let i = 0; i <= n; i++) {
        const c = PAD + i * BAYW, us = i === 0 ? [c + 0.6] : i === n ? [c - 0.6] : [c - 1.3, c + 1.3];
        for (const u of us) { f.rect(C(BAND), u - 0.42, sill, u + 0.42, TOP - 4.6 * v); for (let y = BASE + 1.6; y < TOP - 6 * v; y += STEP / 2) f.rect(C(PANE, 0), u - 0.24, y, u + 0.24, y + 1.15); }
        f.flush();
        const u0 = Math.min(...us) - (us.length > 1 ? 0 : 0.9), u1 = Math.max(...us) + (us.length > 1 ? 0 : 0.9), y = TOP - 3.7 * v, l = Array.from({ length: 9 }, (_, j) => f.pt(lerp(u0, u1, j / 8), y - 0.9 * v * Math.sin((j / 8) * Math.PI), 0.4));
        pen.line(l, s * 0.62 * v + 1, S.ink), pen.line(l, s * 0.62 * v, C(BAND, clamp(f.t - 0.1)));
        for (const u of [u0, u1]) { const q = f.pt(u, y + 0.1, 0.4); ctx.beginPath(), ctx.arc(q[0], q[1], s * 0.62 * v, 0, 7), (ctx.fillStyle = C(BAND)), ctx.fill(), (ctx.strokeStyle = S.ink), (ctx.lineWidth = 0.9), ctx.stroke(), ctx.beginPath(), ctx.arc(q[0], q[1], s * 0.24 * v, 0, 7), (ctx.fillStyle = C(DEEP)), ctx.fill(); }
      }
      // the granite foot: rough blocks, small arched lights in pairs, round doors
      for (let r = 0; r < 9; r++) for (let u = r % 2 ? -1.1 : 0; u < f.w; u += 2.2) { const q = R(); f.rect(C(q < 0.3 ? mix3(GRAN, DEEP) : q < 0.5 ? mix3(GRAN, BAND) : GRAN), Math.max(0, u), (r * BASE) / 9, Math.min(f.w, u + 2.2), ((r + 1) * BASE) / 9); }
      for (let r = 0; r < 9; r++) { const y = (r * BASE) / 9; f.hair(0, y, f.w, y, 0.8, alpha(S.ink, 0.45)); for (let u = r % 2 ? 1.1 : 2.2; u < f.w; u += 2.2) f.hair(u, y, u, y + BASE / 9, 0.6, alpha(S.ink, 0.35)); }
      f.rect(C(BAND), 0, BASE - 0.5, f.w, BASE + 0.25, 0.3), f.rect(C(DEEP), 0, BASE - 0.8, f.w, BASE - 0.5);
      f.flush();
      for (let i = 0; i < n; i++) {
        const c = cx(i);
        for (let q = 0; q < 11; q++) { const A = (q / 11) * Math.PI, B = ((q + 1) / 11) * Math.PI, P = (a, r) => f.pt(c - r * v * Math.cos(a), 3.2 * v + r * v * Math.sin(a), 0.2); pen.poly([P(A, 2.2), P(A, 3.7), P(B, 3.7), P(B, 2.2)], C(q % 2 ? BAND : mix3(GRAN, BAND))), pen.line([P(A, 2.2), P(A, 3.7), P(B, 3.7), P(B, 2.2)], 0.7, S.ink); }
        arch(S.at("#7a5424"), c, 2.2 * v, 0, 3.2 * v, 1.1), arch(S.at("#d9a45c"), c, 1.8 * v, 0, 3.2 * v);
        f.rect(S.at(LAMP), c - 1.5 * v, 0.3, c - 0.15, 3 * v), f.rect(S.at(LAMP), c + 0.15, 0.3, c + 1.5 * v, 3 * v), f.flush();
        for (const o of [-0.42, -0.32, 0.32, 0.42]) arch(C(PANE, 0), c + o * BAYW, 0.45, BASE * 0.56, BASE * 0.7, 1);
        for (const o of [-1, 1]) { const q = f.pt(c + o * 3.4 * v, 4.4 * v, 0.7); ctx.beginPath(), ctx.arc(q[0], q[1], s * 0.3, 0, 7), (ctx.fillStyle = S.at(LAMP)), ctx.fill(), (ctx.strokeStyle = S.ink), (ctx.lineWidth = 0.8), ctx.stroke(); }
      }
      S.shade(...corners[f.side](a0, a1, b0, b1), TOP, parts[0], 0.7);
      for (const q of lit) lampAt(f, pen, ...q);
      f.flush();
      if (f.t < 0.2) pen.hatch(f.outline(), clamp(s * 1.1, 5, 10), 0.6, alpha(S.ink, 0.15), 1.05);
      // green cornice on curved brackets, with small square lights between them
      f.rect(C(DEEP, f.t * 0.4), 0, TOP - 2 * v, f.w, TOP), f.flush();
      const m = Math.round(f.w / 1.9);
      for (let i = 0; i <= m; i++) { const u = clamp((i * f.w) / m, 0.2, f.w - 0.2); if (i < m) f.rect(C(PANE, 0), u + 0.6, TOP - 1.7 * v, u + 1.35, TOP - 0.7 * v), f.flush(); const l = [f.pt(u, TOP - 2.2 * v), f.pt(u, TOP - v, 0.25), f.pt(u, TOP - 0.1, 1.3)]; pen.line(l, s * 0.3 + 1.1, S.ink), pen.line(l, s * 0.3, C(VERD)); }
      const e = 1.4, B = (y0, y1, o, col, w = 1) => { const q = [f.pt(-o / 1, y0, o), f.pt(f.w + o, y0, o), f.pt(f.w + o, y1, o), f.pt(-o, y1, o)]; pen.poly(q, col), pen.line(q, w, S.ink, true); };
      B(TOP, TOP + 1.5 * v, e - 0.2, C(VERD, clamp(f.t - 0.1))), B(TOP + 1.5 * v, E, e, C(GREEN));
      const o = f.outline();
      pen.ink(o[0], o[3], 1.7, S.ink), pen.ink(o[1], o[2], 1.7, S.ink), pen.ink(o[0], o[1], 1.2, S.ink);
    }
  });
}
const mix3 = (a, b, k = 0.5) => a.map((c, i) => mix(c, b[i], k));

export const studies = { mies860: [mies860, 330, 95], miesSlab: [miesSlab, 330, 95], monadnock: [monadnock, 330, 78], library: [library, 330, 78] };
