// Towers from the north side. Sizes are the real ones, in metres, read off photographs.
// Each takes a centre (x,z) and returns { name, parts, box }.
import { HAZE, T, WATER, alpha, clamp, lerp, mix, prism, rng, tone } from "./core.js";
import { box, chamfer, part, ring } from "./massing.js";

const Q = (t) => Math.round(clamp(t) * 12) / 12; // few tones, so neighbouring panes share one path
const SUN = [-0.76, -0.65];

/** The visible wall of a convex plan, unrolled into bays read left to right. Curves stay curves. */
class Wall {
  constructor(pen, poly, y0, y1, bay) {
    const { cam } = pen, sign = prism(poly, 0, 1).sign;
    Object.assign(this, { pen, y0, y1 });
    this.Z = cam.p(poly[0][0], 0, poly[0][1])[2];
    this.s = cam.f / this.Z;
    let segs = poly.map((a, i) => {
      const b = poly[(i + 1) % poly.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6;
      return { a, b, L, n: [((b[1] - a[1]) * sign) / L, (-(b[0] - a[0]) * sign) / L] };
    }).filter((q) => q.L > 1e-3);
    const sees = (q) => q.n[0] * (cam.x - q.a[0]) + q.n[1] * (cam.z - q.a[1]) > 0;
    const k = segs.findIndex((q, i) => sees(q) && !sees(segs.at(i - 1)));
    segs = [...segs.slice(k), ...segs.slice(0, k)];
    // a hollow plan can turn several stretches our way; the widest is the front
    const turned = [[]];
    for (const q of segs) sees(q) ? turned.at(-1).push(q) : turned.at(-1).length && turned.push([]);
    const span = (l) => (l.length ? Math.abs(cam.p(l.at(-1).b[0], 0, l.at(-1).b[1])[0] - cam.p(l[0].a[0], 0, l[0].a[1])[0]) : 0);
    segs = turned.reduce((a, b) => (span(b) > span(a) ? b : a));
    if (cam.p(segs[0].a[0], 0, segs[0].a[1])[0] > cam.p(segs.at(-1).b[0], 0, segs.at(-1).b[1])[0]) segs = segs.reverse().map((q) => ({ ...q, a: q.b, b: q.a }));
    // smooth runs share their bays; a turn of more than 18 degrees is an edge
    const runs = [];
    for (const q of segs) {
      const l = runs.at(-1)?.at(-1);
      if (l && l.n[0] * q.n[0] + l.n[1] * q.n[1] > 0.95) runs.at(-1).push(q);
      else runs.push([q]);
    }
    this.cells = [];
    this.B = []; // bay boundaries: plan point and mitred normal
    this.edges = [0];
    let u = 0;
    for (const run of runs) {
      const len = run.reduce((s, q) => s + q.L, 0), n = Math.max(1, Math.round(len / bay));
      const at = (d) => {
        for (const q of run) {
          if (d <= q.L + 1e-6) return [lerp(q.a[0], q.b[0], d / q.L), lerp(q.a[1], q.b[1], d / q.L), q.n];
          d -= q.L;
        }
        return [...run.at(-1).b, run.at(-1).n];
      };
      for (let i = 0; i <= n; i++) {
        const p = at((len * i) / n);
        if (i || !this.B.length) this.B.push({ x: p[0], z: p[1], n: p[2] });
        if (i) {
          const m = at((len * (i - 0.5)) / n)[2];
          this.cells.push({ i: this.cells.length, n: m, t: clamp(m[0] * SUN[0] + m[1] * SUN[1]), u: u + (len * (i - 0.5)) / n, w: len / n, run: this.edges.length - 1, k: i - 1, of: n });
        }
      }
      u += len;
      this.edges.push(this.B.length - 1);
    }
    this.w = u;
    this.B.forEach((b, i) => {
      const l = this.cells[Math.max(0, i - 1)].n, r = this.cells[Math.min(this.cells.length - 1, i)].n, k = 1 + l[0] * r[0] + l[1] * r[1];
      b.m = [(l[0] + r[0]) / k, (l[1] + r[1]) / k];
      const p = cam.p(b.x, 0, b.z);
      (b.X = p[0]), (b.s = cam.f / p[2]);
    });
    this.fills = new Map();
    this.lines = new Map();
  }
  /** Screen point on boundary i at height y, pushed out from the wall. */
  p(i, y, out = 0) {
    const { cam } = this.pen, b = this.B[i], yy = cam.mirror ? 2 * WATER - y : y;
    if (out) return cam.p(b.x + b.m[0] * out, y, b.z + b.m[1] * out);
    return [b.X, cam.hy - b.s * (yy - cam.y)];
  }
  /** Point part-way across bay i. */
  q(i, f, y, out = 0) {
    const a = this.p(i, y, out), b = this.p(i + 1, y, out);
    return [lerp(a[0], b[0], f), lerp(a[1], b[1], f)];
  }
  C(color) {
    return this.pen.at(color, this.Z);
  }
  poly(color, pts) {
    let p = this.fills.get(color);
    if (!p) this.fills.set(color, (p = new Path2D()));
    pts.forEach((q, i) => (i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1])));
    p.closePath();
  }
  cell(color, i, y0, y1, f0 = 0, f1 = 1, out = 0) {
    const e = f0 === 0 && f1 === 1 ? 0.3 : 0, a = this.q(i, f0, y0, out), b = this.q(i, f1, y0, out), c = this.q(i, f1, y1, out), d = this.q(i, f0, y1, out);
    this.poly(color, [[a[0] - e, a[1]], [b[0] + e, b[1]], [c[0] + e, c[1]], [d[0] - e, d[1]]]);
  }
  /** Rectangle on a flat run, in metres from its left end. */
  tile(color, run, u0, u1, y0, y1, out = 0) {
    const a = this.edges[run], c = this.cells[a], at = (u, y) => {
      const k = clamp(Math.floor(u / c.w), 0, c.of - 1);
      return this.q(a + k, u / c.w - k, y, out);
    };
    this.poly(color, [at(u0, y0), at(u1, y0), at(u1, y1), at(u0, y1)]);
  }
  /** One level strip right across the wall; mat is [sun, turned, shade] or a function of the bay. */
  band(mat, y0, y1, out = 0, from = 0, to = this.cells.length) {
    const color = (c) => (typeof mat === "function" ? mat(c) : this.C(tone(mat, Q(c.t))));
    for (let i = from; i < to; ) {
      const col = color(this.cells[i]);
      let j = i + 1;
      while (j < to && color(this.cells[j]) === col) j++;
      const lo = [], hi = [];
      for (let k = i; k <= j; k++) lo.push(this.p(k, y0, out)), hi.push(this.p(k, y1, out));
      lo[0][0] -= 0.3, hi[0][0] -= 0.3, lo.at(-1)[0] += 0.3, hi.at(-1)[0] += 0.3;
      this.poly(col, lo.concat(hi.reverse()));
      i = j;
    }
  }
  stroke(pts, w, color) {
    const k = `${color}|${w.toFixed(1)}`;
    let p = this.lines.get(k);
    if (!p) this.lines.set(k, (p = new Path2D()));
    pts.forEach((q, i) => (i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1])));
  }
  level(y, w, color, out = 0, from = 0, to = this.B.length - 1) {
    const l = [];
    for (let i = from; i <= to; i++) l.push(this.p(i, y, out));
    this.stroke(l, w, color);
  }
  up(i, y0, y1, w, color, out = 0) {
    this.stroke([this.p(i, y0, out), this.p(i, y1, out)], w, color);
  }
  flush() {
    const c = this.pen.ctx;
    c.lineCap = "butt";
    c.lineJoin = "round";
    for (const [col, p] of this.fills) (c.fillStyle = col), c.fill(p);
    for (const [k, p] of this.lines) {
      const [col, w] = k.split("|");
      (c.strokeStyle = col), (c.lineWidth = +w), c.stroke(p);
    }
    this.fills.clear();
    this.lines.clear();
  }
  /** Outline of bays from..to, for clipping, washing and inking. */
  shape(from = 0, to = this.B.length - 1, y0 = this.y0, y1 = this.y1) {
    const lo = [], hi = [];
    for (let i = from; i <= to; i++) lo.push(this.p(i, y0)), hi.push(this.p(i, y1));
    return lo.concat(hi.reverse());
  }
  light(i, y0, y1, f0, f1, color) {
    const q = [this.q(i, f0, y0), this.q(i, f1, y0), this.q(i, f1, y1), this.q(i, f0, y1)];
    this.pen.lights.push({ q: q.map((p) => [+p[0].toFixed(1), +p[1].toFixed(1)]), color });
    this.poly(color, q);
  }
  /** Shadows thrown by the rest of the city, and by the tower on itself. */
  shadow(self, strength = 1) {
    const { pen, y0, y1 } = this, lo = [], hi = [];
    let any = false;
    if (pen.simple) return;
    this.B.forEach((b, i) => {
      const t = this.cells[Math.min(i, this.cells.length - 1)].t, v = t < 0.08 ? y0 : clamp(pen.shadowAt(b.x + b.m[0] * 0.3, b.z + b.m[1] * 0.3, self), y0, y1);
      any ||= v > y0;
      lo.push(this.p(i, y0)), hi.push(this.p(i, v));
    });
    if (!any) return;
    const c = pen.ctx, pts = lo.concat(hi.reverse());
    c.save();
    c.globalCompositeOperation = "multiply";
    c.globalAlpha = strength;
    pen.poly(pts, mix("#5fa3ac", "#ffffff", pen.haze(this.Z) * 0.85));
    c.restore();
    pen.hatch(pts, clamp(this.s * 1.1, 3.6, 7), clamp(this.s * 0.16, 0.5, 1.1), alpha(this.C(T.deep), 0.3 * strength));
  }
  /** Street air at the foot, pen hatching on faces turned from the sun, then the edges. */
  finish(o = {}) {
    const { pen, s, Z } = this, c = pen.ctx, k = pen.haze(Z), ink = this.C(T.night);
    const top = this.p(0, this.y1)[1], foot = this.p(0, 0)[1], full = this.shape();
    const g = c.createLinearGradient(0, foot - (o.rise ?? 230) * s, 0, foot), col = k > 0.3 ? mix("#d3ece6", T.cream, 0.15) : T.deep;
    g.addColorStop(0, alpha(col, 0)), g.addColorStop(1, alpha(col, k > 0.3 ? 0.6 * clamp((k - 0.3) * 3) : 0.3 * (1 - k * 3)));
    pen.path(full), (c.fillStyle = g), c.fill();
    if (!pen.simple && s > 1.5 && o.hatch !== false)
      for (let r = 0; r < this.edges.length - 1; r++) {
        let a = this.edges[r];
        const b = this.edges[r + 1];
        while (a < b && this.cells[a].t >= 0.2) a++;
        if (b - a > 1) pen.hatch(this.shape(a, b), clamp(s * 1.3, 4, 8.5), clamp(s * 0.14, 0.45, 1), alpha(ink, 0.2), 1.05);
      }
    const w = clamp(s * 0.3, 0.5, 1.9);
    for (const e of this.edges.slice(1, -1)) pen.ink(this.p(e, this.y0), this.p(e, this.y1), w * 0.8, alpha(ink, 0.8));
    pen.ink(this.p(0, this.y0), this.p(0, this.y1), w, ink);
    pen.ink(this.p(this.B.length - 1, this.y0), this.p(this.B.length - 1, this.y1), w * 1.15, ink);
    pen.line(this.B.map((_, i) => this.p(i, this.y1, o.lip ?? 0)), w * 0.9, ink);
  }
}

/** Halo and heavy outer line under a whole tower, as contour() does for plain parts. */
function outer(pen, walls) {
  if (pen.simple) return;
  for (const pass of [0, 1])
    for (const w of walls) {
      const s = w.s, Z = w.Z;
      pen.line(w.shape(), pass ? clamp(s * 0.62, 0.9, 4) : clamp(s * 1.6, 2, 9), pass ? pen.at(T.night, Z) : alpha(mix(HAZE, T.cream, 0.3), Z > 1500 ? 0.35 : clamp((Z - 330) / 900, 0.1, 0.45)), true);
    }
}
/** Volumes above the eye first, from the top down; then those below it, from the ground up. */
const stacked = (pen, list) => [...list.filter((v) => v.y0 >= pen.cam.y).sort((a, b) => b.y0 - a.y0), ...list.filter((v) => v.y0 < pen.cam.y).sort((a, b) => a.y0 - b.y0)];
/** One hand-drawn tower. Its volumes are parts too, so that they throw shadows. */
function tower(name, vols, draw, box) {
  const parts = vols.map((v) => part(v.poly, v.y0, v.y1, "glass", {}, { draw() {} }));
  parts[0].draw = (pen) => draw(pen, parts);
  return { name, parts, box };
}
/** The top of a volume, where we are high enough to see it. */
function deck(pen, poly, y, color) {
  if (pen.cam.mirror || y > pen.cam.y - 0.5) return;
  const p = poly.map(([a, b]) => pen.cam.p(a, y, b));
  pen.poly(p, pen.at(color, p[0][2]));
  pen.line(p, clamp((pen.cam.f / p[0][2]) * 0.2, 0.5, 1.4), pen.at(T.night, p[0][2]), true);
}

/** Far off, single panes must not glitter: draw them towards the tone they add up to. */
const calm = (mat, base, s, most = 0.7) => mat.map((c, i) => mix(c, base[i], most * clamp((3.5 - s) / 1.7)));

/* Trump International Hotel & Tower (2009, 98 floors): roof 340 m, drum 357 m, spire 423 m.
   Four stacked slabs with rounded ends. They step in on the right, the left, and the right
   again, level with the Wrigley Building (64 m), Marina City (121) and 330 N Wabash (206).
   Pale steel fins, steel-blue glass, louvred bands under each setback. */
export function trump(x, z) {
  const sl = 0.27, sr = 0.46, back = 17;
  // front wall in two planes meeting at a corner (cx, zc); both ends swept round
  const plan = (xL, xR, cx, zc, rl, rr) => {
    const bend = (A, C, E) => Array.from({ length: 13 }, (_, i) => {
      const t = i / 12, u = 1 - t;
      return [0, 1].map((k) => u * u * A[k] + 2 * u * t * C[k] + t * t * E[k]);
    });
    const zl = zc + (cx - xL) * sl, zr = zc + (xR - cx) * sr;
    const L = bend([xL + rl, zl - rl * sl], [xL, zl], [xL, Math.min(back - 1, zl + rl * 1.15)]).reverse();
    const R = bend([xR - rr, zr - rr * sr], [xR, zr], [xR, Math.min(back - 1, zr + rr * 1.15)]);
    return [...L, [cx, zc], ...R, [xR, back], [xL, back]].map(([a, b]) => [x + a, z + b]);
  };
  const vols = [
    { poly: plan(-51, 50, 19, -28, 13, 26), y0: 0, y1: 64 },
    { poly: plan(-49.5, 35, 6, -23, 12, 13), y0: 64, y1: 121 },
    { poly: plan(-36, 35, 6, -22, 11, 13), y0: 121, y1: 206 },
    { poly: plan(-36, 19, -8, -17, 11, 12), y0: 206, y1: 340 },
    { poly: ring(x + 6, z + 1, 11, 40), y0: 340, y1: 357 },
  ];
  const NOTCH = [0.36, 0.4, 0.42, 0.38]; // where the slot sits across each right-hand plane
  const SKY0 = ["#c6e3e5", "#7db4c1", "#3f8091"], MID = ["#8fc4cf", "#5495a7", "#27687a"], DEEP0 = ["#4f94a6", "#2e7386", "#184f60"];
  const FIN = ["#fffaf0", "#d9ecec", "#7fb3bf"], TAN = ["#ecdcb8", "#a7bab4", "#4b7a85"], INK0 = ["#357789", "#215f70", "#123f4d"];
  // the far bank mirrored in the glass, as roofs and one Deco tower
  const skyline = (u) => [34, 52, 52, 30, 44, 60, 76, 86, 76, 60, 38, 47, 47, 28, 40, 40, 33][Math.floor(u / 6.6) % 17];
  const draw = (pen, parts) => {
    const { cam } = pen, R = rng("trump");
    const W = vols.map((v) => new Wall(pen, v.poly, v.y0, v.y1, 1.65)), s = W[0].s, Z = W[0].Z;
    const SKY = calm(SKY0, MID, s), DEEP = calm(DEEP0, MID, s), INK = calm(INK0, DEEP0, s);
    outer(pen, W);
    // spire: a fat steel tube, a collar, a thinner tube
    const sx = x + 6, sz = z + 1, col = (m, t) => pen.at(tone(m, t), Z), ink = pen.at(T.night, Z);
    const tube = (r, y0, y1) => {
      const a = cam.p(sx, y0, sz), b = cam.p(sx, y1, sz), h = Math.max(0.9, r * s), P = (k0, k1, c) => pen.poly([[a[0] + h * k0, a[1]], [b[0] + h * k0, b[1]], [b[0] + h * k1, b[1]], [a[0] + h * k1, a[1]]], c);
      const e = clamp(s * 0.22, 0.6, 1.1) / h;
      P(-1 - e, 1 + e, ink), P(-1, 1, col(FIN, 0.4)), P(-1, -0.1, col(FIN, 1)), P(0.45, 1, col(FIN, 0));
    };
    tube(0.62, 392, 423), tube(1.0, 364, 393), tube(1.25, 391.5, 393.4), tube(1.7, 356, 365);
    for (const v of stacked(pen, vols.map((v, i) => ({ ...v, i })))) {
      const w = W[v.i], drum = v.i === 4, fh = drum ? 4.2 : v.i === 0 ? 4 : 3.45, H = v.y1 - v.y0;
      const base = v.i === 0 ? 15 : 0, cap = drum ? 2 : 7, n = Math.round((H - base - cap) / fh), f = (H - base - cap) / n;
      const lit = [], px = w.cells[0].w * s;
      w.band(MID, v.y0, v.y1);
      w.flush();
      for (let r = 0; r < n; r++) {
        const y = v.y0 + base + r * f, a = y + f * 0.23, b = y + f;
        for (let i = 0; i < w.cells.length; ) {
          // blinds and rooms run along a floor; low down the glass holds the dark roofs across the river
          const c = w.cells[i], q = R(), len = 1 + Math.floor(R() * 5), city = y < skyline(c.u) + (v.i ? 6 : 0) && c.t > 0.2;
          const sky = q < 0.4 ? SKY : q < 0.62 ? null : q < 0.94 ? DEEP : INK;
          const m = city ? (q < 0.25 ? DEEP : INK) : sky;
          for (let k = 0; k < len && i < w.cells.length && w.cells[i].run === c.run; k++, i++) {
            if (m) w.cell(w.C(tone(m, Q(w.cells[i].t))), i, a, b);
            if (R() < 0.012 && w.cells[i].t < 0.7) lit.push([i, a, b]);
          }
        }
        w.band(FIN, y, a);
        if (f * s > 5) w.level(y, 0.7, alpha(w.C(T.deep), 0.55));
      }
      w.flush();
      // louvred band at the top; the long fins run up through everything
      w.band(TAN, v.y1 - cap, v.y1 - 0.9);
      w.band(FIN, v.y1 - 0.9, v.y1);
      w.level(v.y1 - cap, clamp(s * 0.2, 0.6, 1), alpha(w.C(T.night), 0.75));
      if (v.i === 2) for (const y of [206 - 3.45]) w.level(y, 0.6, alpha(w.C(T.deep), 0.6));
      let last = -99;
      const step = px < 3.2 ? 2 : 1;
      w.B.forEach((b, i) => {
        const c = w.cells[Math.min(i, w.cells.length - 1)];
        if ((i % step && !w.edges.includes(i)) || b.X - last < 2.8) return;
        last = b.X;
        w.up(i, v.y0 + base, v.y1, clamp(s * 0.3, 0.6, 1.3), w.C(tone(FIN, Q(c.t))), 0.2);
      });
      w.flush();
      if (v.i === 0) {
        // river arcade: slim steel columns stand clear of a warm lobby set back in the shade
        w.band((c) => w.C(mix(T.deep, T.night, 0.55 - c.t * 0.5)), 0, base);
        w.cells.forEach((c, i) => R() < 0.6 && w.cell(w.C(mix(R() < 0.5 ? T.brassLight : "#d9a95f", T.lake, 0.35 - c.t * 0.2)), i, 3, 8.5, 0.08, 0.92));
        w.band(() => w.C(T.night), 9, base - 1.6);
        w.level(5.8, 0.6, alpha(w.C(T.deep), 0.8));
        w.band(FIN, base - 1.6, base, 0.5), w.band(["#efe2c2", "#a9bcb5", "#4b7a85"], 0, 1.4, 1);
        w.flush();
        w.cells.forEach((c, i) => {
          if (i % 5 !== 2) return;
          w.cell(w.C(tone(FIN, Q(c.t))), i, 0, base - 1.6, 0.1, 0.75, 0.9), w.cell(w.C(tone(INK0, Q(c.t * 0.6))), i, 0, base - 1.6, 0.55, 0.75, 0.9);
        });
        w.flush();
      }
      // the slot between the flat front and the rounded end
      if (!drum) {
        const e = w.edges[1], i = e + Math.round((w.B.length - 1 - e) * NOTCH[v.i]);
        w.stroke([w.p(i, v.y0 + base), w.p(i, v.y1)], clamp(s * 0.62, 1, 2.6), w.C(tone(INK, 0.3)));
        w.up(i, v.y0 + base, v.y1, clamp(s * 0.26, 0.6, 1.1), w.C(FIN[0]), 0.9);
        if (v.i === 2 || v.i === 0) {
          const j = Math.round(e * (v.i ? 0.32 : 0.52));
          w.up(j, v.y0 + base, v.y1, clamp(s * 0.4, 0.8, 1.7), w.C(tone(INK, 0.5)));
        }
        w.flush();
      }
      w.shadow(parts[v.i], 0.85);
      if (!pen.simple) for (const [i, a, b] of lit) w.light(i, a, b, 0.12, 0.9, w.C(mix(T.brassLight, "#fff0c4", 0.3)));
      w.flush();
      w.finish();
      deck(pen, v.poly, v.y1, "#a9d6d4");
    }
  };
  return tower("trump", vols, draw, [x - 51, x + 51, z - 29, z + 18]);
}

/** A tower of upright boxes [x0, x1, z0, z1, y0, y1, kind], kept apart in plan or in height, turned
    a little so that we see two sides. Far ones are drawn first; paint(wall, box) dresses each. */
function boxes(name, x, z, turn, list, bay, paint, after) {
  const c = Math.cos(turn), n = Math.sin(turn), out = (a, b) => [x + a * c + b * n, z - a * n + b * c];
  const vols = list.map(([x0, x1, z0, z1, y0, y1, kind]) => ({ x0, x1, z0, z1, y0, y1, kind, poly: (kind?.plan ?? (kind?.cut ? chamfer(x0, x1, z0, z1, kind.cut) : box(x0, x1, z0, z1))).map(([a, b]) => out(a, b)) }));
  const draw = (pen, parts) => {
    const { cam } = pen, dx = cam.x - x, dz = cam.z - z, ex = dx * c - dz * n, ez = dx * n + dz * c, e = 0.01, seen = new Set(), order = [];
    const behind = (a, b) => {
      if (a.z0 >= b.z1 - e) return ez < a.z0;
      if (b.z0 >= a.z1 - e) return ez > a.z1;
      if (a.x0 >= b.x1 - e) return ex < a.x0;
      if (b.x0 >= a.x1 - e) return ex > a.x1;
      return a.y0 >= b.y1 - e ? cam.y < b.y1 : cam.y > b.y0;
    };
    const visit = (v) => {
      if (seen.has(v)) return;
      seen.add(v);
      for (const o of vols) if (o !== v && behind(o, v)) visit(o);
      order.push(v);
    };
    const walls = new Map(vols.map((v) => [v, new Wall(pen, v.poly, v.y0, v.y1, v.kind?.bay ?? bay)]));
    outer(pen, [...walls.values()]);
    vols.forEach(visit);
    for (const v of order) {
      const w = walls.get(v);
      paint(w, v, pen, parts[vols.indexOf(v)]);
      deck(pen, v.poly, v.y1, "#a9d6d4");
    }
    after?.(pen, out, walls.get(vols[0]));
  };
  const P = vols.flatMap((v) => v.poly), X = P.map((p) => p[0]), Z = P.map((p) => p[1]);
  return tower(name, vols, draw, [Math.min(...X), Math.max(...X), Math.min(...Z), Math.max(...Z)]);
}
const LAMP = mix(T.brassLight, "#fff0c4", 0.3);

/* One Chicago (2022): towers of 296 m and 175 m on one podium. Glass between sharp cream
   piers that run unbroken from the street and stand up past the roofs like the teeth of a comb.
   Thin slabs overlap, each lower than the one behind; the partner stands to the south-west. */
export function oneChicago(x, z) {
  const PIER = ["#fff5df", "#dbe6df", "#6fa4ae"], STREET = ["#cfd3c0", "#9dbcbb", "#4f8893"], SKY0 = ["#bfe2e4", "#84bdc8", "#397888"], MID = ["#74b4c0", "#478c9b", "#1c5868"], DEEP0 = ["#3f8594", "#2c6f7e", "#144655"], INK0 = ["#2a6675", "#205a69", "#0f3a47"];
  const main = {}, low = { low: 1, bay: 4 }, foot = { foot: 1, bay: 4.4 };
  const list = [
    [-14, 18.7, -8, 16, 0, 296, main], // the spine
    [-18.7, -14, -8, 14, 0, 279, main], [-18.7, 3.5, -12, -8, 0, 279, main],
    [-18.7, -2.5, -15, -12, 0, 270, main],
    [18.7, 22, -8, 14, 0, 235, main], [9, 22, -11, -8, 0, 235, main],
    [22, 25, -11, 12, 0, 227, main], [13.5, 25, -14, -11, 0, 227, main],
    [-23.5, -18.7, -15, 12, 0, 195, main], [-23.5, -5.5, -19, -15, 0, 195, main],
    [-23.5, -10, -22, -19, 0, 186, main],
    [32, 60, -16, 16, 40, 175, low],
    [27, 63, -20, 17, 0, 40, foot],
  ];
  const paint = (w, v, pen, self) => {
    const { s } = w, SKY = calm(SKY0, MID, s, 0.6), DEEP = calm(DEEP0, MID, s, 0.35), INK = calm(INK0, DEEP0, s);
    const k = v.kind, R = rng(`one${v.x0}|${v.z0}`), lit = [], ink = alpha(w.C(T.night), 0.7);
    const fh = k.foot ? 6.4 : 3.6, H = v.y1 - v.y0, n = Math.round(H / fh), f = H / n, D = (m) => (c) => w.C(tone(m, Q(c.t)));
    w.band(k.low ? DEEP : MID, v.y0, v.y1);
    w.flush();
    for (let r = 0; r < n; r++) {
      const y = v.y0 + r * f, a = y + f * 0.14, b = y + f;
      for (let i = 0; i < w.cells.length; i++) {
        // high panes hold the sky; below the level of the roofs around they turn dark, unevenly
        const c = w.cells[i], up = clamp((y - 105 - 26 * Math.sin(c.u * 0.7) - 20 * Math.sin(c.u * 0.23 + 1)) / 60 + 0.5);
        for (const h of [0, 1]) {
          const q = R(), m = k.low || k.foot ? (q < 0.22 ? MID : q < 0.7 ? null : INK) : q < up * 0.62 ? SKY : q < 0.35 + up * 0.5 ? null : q < 0.94 ? DEEP : INK;
          if (m) w.cell(D(m)(c), i, a, b, h ? 0.62 : 0.24, h ? 1 : 0.62);
          if (R() < 0.018 && c.t < 0.95) lit.push([i, a, b, h]);
        }
      }
      if (k.low) w.band(PIER, y, y + f * 0.17);
      else if (f * s > 5) w.level(y, 0.7, alpha(w.C(T.deep), 0.38));
    }
    w.flush();
    w.shadow(self, 0.8);
    if (!pen.simple) for (const [i, a, b, h] of lit) w.light(i, a, b, h ? 0.68 : 0.3, h ? 0.94 : 0.58, w.C(LAMP));
    w.flush();
    w.finish({ hatch: true });
    // piers, each with its own thin shadow, last so that nothing breaks their line
    const over = k.foot ? 0 : 1.7;
    w.cells.forEach((c, i) => {
      const major = k.low ? i % 2 === 0 : true;
      if (!major) return w.stroke([w.q(i, 0.1, v.y0), w.q(i, 0.1, v.y1)], 0.8, D(PIER)(c));
      const pw = k.foot ? 0.24 : 0.27;
      if (over && !pen.simple) w.stroke([w.q(i, pw / 2, v.y1 - 1), w.q(i, pw / 2, v.y1 + over)], w.cells[i].w * pw * s * Math.max(0.3, (w.p(i + 1, 0)[0] - w.p(i, 0)[0]) / (c.w * s)) + 1.3, w.C(mix(T.night, T.lake, 0.35)));
      w.flush();
      w.cell(D(k.foot ? STREET : PIER)(c), i, v.y0, v.y1 + over, 0, pw);
      w.cell(D(INK)(c), i, v.y0, v.y1, pw, pw + 0.07);
    });
    if (k.foot) for (let r = 0; r <= n; r++) w.band(STREET, v.y0 + r * f - (r ? 1.5 : 0), v.y0 + r * f + (r === n ? 0 : 0.5));
    w.flush();
    for (const e of w.edges) w.stroke([w.p(e, v.y0), w.p(e, v.y1)], clamp(s * 0.28, 0.6, 1.5), ink);
    w.level(v.y1, clamp(s * 0.22, 0.5, 1.1), ink);
    if (!k.low && !k.foot) for (const [a, b] of [[0, 1.5], [12, 14], [19, 22]]) w.band(STREET, a, b, 0.2); // stone storeys at the street
    w.flush();
  };
  return boxes("oneChicago", x, z, 0.42, list, 2.9, paint);
}

/* One Bennett Park (2018, 255 m, 69 floors), by Robert Stern: pale stone with square windows.
   Pavilions lean on one another and step back in turn; near the top their windows are drawn
   up into ribbons with bronze spandrels. The crown is a blunt lantern with one great window
   over a balcony. The south face is the broad one. */
export function oneBennett(x, z) {
  const STONE = ["#fff0d3", "#c9dfdb", "#639fa9"], SHADE = ["#d9cbab", "#93b7b9", "#417c88"], LIGHT = ["#fffaec", "#e2efe9", "#86b9c0"];
  const GLASS0 = ["#3f7d8b", "#2b6675", "#14434f"], PALE = ["#9ccdd2", "#74afba", "#33707f"], BRONZE = ["#94705a", "#66706e", "#2c4c55"];
  const Y = 14, plain = {};
  const list = [
    [-22, 27, -18, 14, 0, Y, { foot: 1, bay: 5 }],
    [-18.8, -0.3, -10, 12, Y, 226, { rib: [207, 222] }], [-0.3, 13.8, -9, 12, Y, 206, plain],
    [-0.3, 13.8, -9, 9, 206, 248, { rib: [206, 243] }], [-15.2, -0.3, 4, 11, 226, 245, { rib: [226, 240] }],
    [-15.2, -0.3, -10, 4, 226, 250.5, { lantern: 1, cut: 1.7, bay: 1.7 }],
    [-14.2, -1.3, -9, 3, 250.5, 252.8, { cap: 1, cut: 1.9 }], [-12.8, -2.7, -7.6, 1.6, 252.8, 255, { cap: 1, cut: 1.9 }],
    [0, 14.7, -12.5, -9, Y, 234, { rib: [204, 226.5] }], [13.8, 16.6, -9, 9, Y, 226, plain],
    [16.6, 18.8, -8, 9, Y, 206, plain], [18.8, 20.8, -8, 9, Y, 188, plain], [20.8, 25, -7, 9, Y, 149, plain],
    [-10.6, -0.3, -13.5, -10, Y, 221, plain],
    [-2.5, 6, -15.5, -13.5, Y, 192, { rib: [171, 189.5], deep: 1, bay: 2.8 }], [-7, 10, -17, -15.5, Y, 170, { strip: [100, 166] }],
  ];
  const paint = (w, v, pen, self) => {
    const { s } = w, k = v.kind, R = rng(`bennett${v.x0}|${v.z0}|${v.y0}`), lit = [], D = (m) => (c) => w.C(tone(m, Q(c.t)));
    const GLASS = calm(GLASS0, PALE, s, 0.25), fh = 3.55, near = s > 2.6;
    w.band(STONE, v.y0, v.y1);
    w.flush();
    const pane = (i, f0, f1, a, b) => {
      const c = w.cells[i], q = R(), up = 1.1 / s;
      if (q < 0.02) lit.push([i, a, b, f0, f1]);
      w.cell(D(q > 0.76 ? PALE : GLASS)(c), i, a, b, f0, f1);
      if (!near) return;
      w.cell(w.C(tone(["#25596a", "#1d5160", "#0d3541"], c.t)), i, b - up * 0.9, b, f0, f1); // shadow under the lintel
      w.stroke([w.q(i, (f0 + f1) / 2, a), w.q(i, (f0 + f1) / 2, b)], 0.6, D(SHADE)(c));
    };
    if (k.foot) {
      w.cells.forEach((c, i) => (w.cell(D(GLASS)(c), i, 1, 6, 0.2, 0.8), w.cell(w.C(R() < 0.5 ? T.brassLight : T.lagoon), i, 1, 4.6, 0.26, 0.74), w.cell(D(GLASS)(c), i, 8, 11.6, 0.24, 0.76)));
      w.band(LIGHT, 6.6, 7.2, 0.3), w.band(LIGHT, Y - 0.9, Y, 0.4);
    } else if (k.cap) w.band(LIGHT, v.y1 - 0.5, v.y1);
    else if (k.lantern) {
      w.edges.slice(0, -1).forEach((a, r) => {
        const c = w.cells[a], W = c.w * c.of, m = W / 2;
        if (W < 5) return void w.tile(D(SHADE)(c), r, W * 0.35, W * 0.65, 229, 248);
        const g = D(GLASS)(c), L = D(LIGHT)(c), S = D(SHADE)(c), t = (col, u0, u1, y0, y1, o) => w.tile(col, r, u0, u1, y0, y1, o);
        t(S, m - 2.9, m + 2.9, 231.4, 244.3), t(g, m - 2.4, m + 2.4, 231.8, 243.8);
        t(D(PALE)(c), m - 2.4, m + 2.4, 240.4, 243.8), t(w.C(LAMP), m - 2.4, m + 2.4, 234.8, 237.2);
        for (const d of [-0.85, 0.75]) t(L, m + d, m + d + 0.14, 231.8, 243.8);
        for (const y of [234.6, 237.4, 240.4]) t(L, m - 2.4, m + 2.4, y, y + 0.22);
        t(L, m - 3.3, m + 3.3, 230.4, 231.4, 1.1), t(S, m - 3.1, m + 3.1, 229.6, 230.4, 0.6); // balcony
        for (const d of [-2.1, 0, 2.1]) t(S, m + d - 0.75, m + d + 0.75, 245.7, 247.6), t(L, m + d - 0.45, m + d + 0.6, 245.8, 247.3);
        for (const d of [-4.4, 0, 4.4]) if (Math.abs(d) + 1 < m) t(g, m + d - 0.95, m + d + 0.95, 226.4, 228.9);
      });
      w.band(LIGHT, 249.4, 250.5, 0.3);
    } else {
      const n = Math.round((v.y1 - v.y0) / fh), f = (v.y1 - v.y0) / n, top = v.y1 - 1.7;
      w.cells.forEach((c, i) => {
        const wide = c.w > 2.2 ? 0.56 : 0.44, f0 = (1 - wide) / 2, f1 = f0 + wide;
        if (k.rib && c.of > 1) {
          const [a, b] = k.rib;
          w.cell(D(k.deep ? GLASS : BRONZE)(c), i, a, b, f0 - 0.04, f1 + 0.04);
          w.cell(D(LIGHT)(c), i, a - 0.4, b + 0.3, 0, 0.1), w.cell(D(SHADE)(c), i, a, b, f1 + 0.04, f1 + 0.13);
        }
        for (let r = 0; r < n; r++) {
          const y = v.y0 + r * f, a = y + f * 0.2, b = y + f * 0.8, mid = k.strip && i === 2 && a > k.strip[0] && b < k.strip[1], rib = k.rib && a > k.rib[0] - 0.5 && b < k.rib[1] + 0.5 && c.of > 1;
          if (b > top) continue;
          if (mid) w.cell(D(LIGHT)(c), i, y, y + f, 0.02, 0.98), w.cell(D(GLASS)(c), i, y, y + f, 0.1, 0.9), w.cell(D(PALE)(c), i, y + f * 0.1, y + f * 0.85, 0.16, 0.84), near && w.cell(D(LIGHT)(c), i, y, y + f, 0.47, 0.53);
          else if (rib) pane(i, f0, f1, k.deep ? y : a, k.deep ? y + f * 0.93 : b + f * 0.08);
          else pane(i, f0, f1, a, b), near && w.cell(D(LIGHT)(c), i, a - 1 / s, a, f0 - 0.04, f1 + 0.04);
        }
      });
      if (near) for (let r = 1; r < n; r += 1) w.level(v.y0 + r * f, 0.6, alpha(w.C(T.lake), 0.16));
      w.band(LIGHT, v.y1 - 0.8, v.y1, 0.25), w.band(SHADE, v.y1 - 1.2, v.y1 - 0.8);
      // little stone fins stand on the parapets
      if (!pen.simple && k.rib) w.B.forEach((b, i) => i % 2 === 0 && i < w.cells.length && w.cell(D(LIGHT)(w.cells[i]), i, v.y1 - 3, v.y1 + 1, 0, 0.16, 0.25));
    }
    w.flush();
    w.shadow(self, 0.8);
    if (!pen.simple) for (const [i, a, b, f0, f1] of lit) w.light(i, a, b, f0, f1, w.C(LAMP));
    w.flush();
    w.finish();
  };
  return boxes("oneBennett", x, z, 0.3, list, 3.3, paint);
}

/* 400 Lake Shore Drive, north tower (SOM, clad in 2026): 261 m, 72 floors. Eleven bay windows run
   up the broad side between pale piers, each stopping higher than the last, so that the narrow end
   climbs like a staircase in two strands, the back one a flight behind the front one. */
export function lakeShore400(x, z) {
  const TURN = -0.5, W = 4, X0 = -23, Y = 13;
  const PIER = ["#fff6e4", "#e3eee9", "#8fbac2"], SKY0 = ["#c3e3e6", "#7fb9c7", "#376f80"], MID = ["#93c8d3", "#4b8fa1", "#1f5768"], DEEP0 = ["#5fa3b3", "#2f7083", "#164655"];
  const front = [149, 172, 190, 208, 222, 233, 242, 249, 253.5, 257, 261], back = [167, 185, 201, 215, 225, 233, 240, 245, 249, 252.5, 255.5];
  const list = [[-26, 27.5, -17, 15, 0, Y, { foot: 1, bay: 5 }]];
  const bow = (x0, x1, z0, z1) => [[x0, z0], [x0 + 0.85, z0 - 1.1], [x1 - 0.75, z0 - 1.1], [x1, z0], [x1, z1], [x0, z1]];
  front.forEach((h, k) => {
    const x0 = X0 + k * W, x1 = x0 + W;
    list.push([x0, x1, -12, 0, Y, h, { plan: bow(x0, x1, -12, 0), step: k ? front[k - 1] : Y, bay: 1.7 }], [x0, x1, 0, 12, Y, back[k], { step: k ? back[k - 1] : Y, bay: 1.7, rear: 1 }]);
  });
  // the far end steps down again, quickly
  [[21, 22.6, 249], [22.6, 24, 227], [24, 25.4, 182]].forEach(([a, b, h]) => list.push([a, b, -11, 11, Y, h, { step: h, bay: 1.7 }]));
  const cn = Math.cos(TURN), sn = Math.sin(TURN);
  const paint = (w, v, pen) => {
    const { s } = w, k = v.kind, R = rng(`lsd${v.x0}|${v.z0}`), lit = [], D = (m) => (c) => w.C(tone(m, Q(c.t))), ink = w.C(T.night);
    const SKY = calm(SKY0, MID, s, 0.6), DEEP = calm(DEEP0, MID, s, 0.6), near = s > 2.6;
    if (k.foot) {
      w.band(["#f3e3c4", "#b3c9c5", "#5b98a3"], 0, Y);
      w.cells.forEach((c, i) => (w.cell(D(DEEP)(c), i, 7, 11.4, 0.18, 0.84), R() < 0.5 && w.cell(w.C(LAMP), i, 7, 11.4, 0.22, 0.5), w.cell(D(DEEP)(c), i, 1, 4.6, 0.3, 0.72)));
      w.band(PIER, 5.2, 5.9, 0.3), w.band(PIER, Y - 1, Y, 0.4);
      w.flush();
      return w.finish();
    }
    const n = Math.round((v.y1 - v.y0) / 3.5), f = (v.y1 - v.y0) / n;
    w.band(MID, v.y0, v.y1);
    w.cells.forEach((c, i) => {
      const nx = c.n[0] * cn - c.n[1] * sn, nz = c.n[0] * sn + c.n[1] * cn, end = nx < -0.9;
      if (!k.rear && nx < -0.3 && !end) return w.cell(D(PIER)(c), i, v.y0, v.y1); // the pier is the bay's bright cheek
      if (nx > 0.3 && nz < -0.3) w.cell(D(DEEP0)(c), i, v.y0, v.y1);
      for (let r = 0; r < n; r++) {
        // sky above; from about the fortieth floor down, the city, with a ragged edge
        const y = v.y0 + r * f, q = R(), up = clamp((y - 118 - 16 * Math.sin(v.x0 * 0.9 + v.z0) - 9 * Math.sin(c.u + v.x0)) / 46 + 0.5);
        const m = end ? (q < 0.25 + 0.5 * up ? SKY : q > 0.9 ? DEEP : null) : q < up * 0.55 ? SKY : q > 0.35 + up * 0.55 ? DEEP : null;
        if (m) w.cell(D(m)(c), i, y + f * 0.12, y + f);
        if (q > 0.984 && nz < -0.9) lit.push([i, y + f * 0.2, y + f * 0.9]);
      }
    });
    w.flush();
    for (let r = 0; r <= n; r++) w.level(v.y0 + r * f, near ? 0.9 : 0.6, alpha(w.C(T.deep), near ? 0.4 : 0.26));
    w.B.forEach((b, i) => {
      const c = w.cells[Math.min(i, w.cells.length - 1)], end = c.n[0] * cn - c.n[1] * sn < -0.9;
      if (end) w.up(i, v.y0, v.y1, clamp(s * 0.2, 0.5, 0.9), alpha(w.C(tone(PIER, 0.95)), 0.75));
      else if (near && !k.rear) w.up(i, v.y0, v.y1, 0.6, alpha(ink, 0.35));
    });
    w.flush();
    if (!pen.simple) for (const [i, a, b] of lit) w.light(i, a, b, i % 2 ? 0.1 : 0.45, i % 2 ? 0.55 : 0.9, w.C(LAMP));
    // pale metal frames every terrace and the climbing corners
    w.band(PIER, v.y1 - 1, v.y1, 0.15);
    const e = w.edges[1], end = w.cells[0].n[0] * cn - w.cells[0].n[1] * sn < -0.9;
    if (end) w.cell(D(PIER)(w.cells[0]), 0, v.y0, v.y1, 0, 0.32), w.cell(D(PIER)(w.cells[e - 1]), e - 1, v.y0, v.y1, 0.72, 1);
    w.flush();
    const t = clamp(s * 0.26, 0.5, 1.5), last = w.B.length - 1;
    w.level(v.y1, t, ink);
    if (v.y1 > k.step) w.up(0, k.step, v.y1, t, ink);
    if (end) w.up(e, Math.max(Y, k.step - 24), v.y1, t * 0.8, alpha(ink, 0.7));
    if (k.step === v.y1 || k.step === Y) w.up(last, v.y0, v.y1, t, ink), w.up(0, v.y0, v.y1, t, ink);
    w.flush();
    if (!pen.simple && s > 1.5 && w.cells[last - 1].t < 0.1 && k.step === v.y1) pen.hatch(w.shape(), 4.5, 0.6, alpha(ink, 0.2), 1.05);
  };
  return boxes("lakeShore400", x, z, TURN, list, 3, paint);
}

/* Lake Point Tower (1968, 197 m, 70 floors): three wings 120 degrees apart, every wall one
   unbroken curve of bronze glass, and a dark drum on the roof. Seen between two wings, so that
   the wall swells, falls back and swells again. Drawn blinds make pale dashes along the floors. */
export function lakePoint(x, z) {
  const H = 189, away = Math.PI / 2 + 0.2, d = 28, rt = 10, D = 42.2, Rc = 27.2;
  const plan = [];
  for (let k = 0; k < 3; k++) {
    // a round wing tip, then the hollow curve that joins it to the next
    const a = away + (k * 2 * Math.PI) / 3, C = [d * Math.cos(a), d * Math.sin(a)], M = [D * Math.cos(a + Math.PI / 3), D * Math.sin(a + Math.PI / 3)];
    const open = Math.atan2(M[1] - C[1], M[0] - C[0]) - a, half = Math.atan2(Math.sin(open), Math.cos(open));
    for (let i = 0; i < 26; i++) {
      const b = a - half + (2 * half * i) / 26;
      plan.push([x + C[0] + rt * Math.cos(b), z + C[1] + rt * Math.sin(b)]);
    }
    const mid = a + Math.PI / 3 + Math.PI, h2 = mid - (a + half + Math.PI);
    for (let i = 0; i < 26; i++) {
      const b = mid - h2 + (2 * h2 * i) / 26;
      plan.push([x + M[0] + Rc * Math.cos(b), z + M[1] + Rc * Math.sin(b)]);
    }
  }
  const vols = [{ poly: plan, y0: 0, y1: H }, { poly: ring(x, z, 11.5, 40), y0: H, y1: 197 }];
  const TONES = { DARK0: ["#3a6f7b", "#22535f", "#103643"], BLIND0: ["#b4d0ca", "#76a5aa", "#3a6975"], BROWN0: ["#74695a", "#465d61", "#1f434e"], DEEP0: ["#2a5b67", "#194652", "#0c2f3b"], RAIL: ["#a08a6a", "#5d7474", "#2a515c"] };
  const draw = (pen, parts) => {
    const R = rng("lakepoint"), W = vols.map((v) => new Wall(pen, v.poly, v.y0, v.y1, 1.5)), { s } = W[0];
    // it is black glass: lake air may soften it but must not turn it into a pale tower
    const { DARK0, BLIND0, BROWN0, DEEP0, RAIL } = Object.fromEntries(Object.entries(TONES).map(([k, m]) => [k, m.map((c) => mix(c, T.night, pen.haze(W[0].Z) * 0.75))]));
    const BLIND = calm(BLIND0, DARK0, s, 0.5), BROWN = calm(BROWN0, DARK0, s, 0.5), DEEP = calm(DEEP0, DARK0, s, 0.4);
    outer(pen, W);
    for (const v of stacked(pen, vols.map((q, i) => ({ ...q, i })))) {
      const w = W[v.i], D = (m) => (c) => w.C(tone(m, Q(c.t))), lit = [], ink = w.C(T.night);
      w.band(DARK0, v.y0, v.y1);
      if (v.i) {
        w.band(DEEP0, H, H + 2.6), w.band(RAIL, H + 2.6, H + 3.2), w.band(RAIL, v.y1 - 0.8, v.y1);
        w.B.forEach((b, i) => i % 2 || w.up(i, H + 3.2, v.y1, 0.7, w.C(tone(RAIL, 0.35))));
        w.flush();
      } else {
        const base = 8, n = 65, f = (H - 2.5 - base) / n, mirror = (u) => [0, 0, 16, 30, 30, 52, 52, 40, 40, 58, 20, 20, 0, 0][clamp(Math.floor((u / w.w) * 22) - 8, 0, 13)];
        for (let r = 0; r < n; r++) {
          const y = base + r * f, a = y + f * 0.24, b = y + f;
          for (let i = 0; i < w.cells.length; ) {
            const q = R(), len = 1 + Math.floor(R() * R() * 15), m = q < 0.15 ? BLIND : q < 0.24 ? BROWN : q < 0.44 ? DEEP : null;
            for (let k = 0; k < len && i < w.cells.length; k++, i++) {
              const c = w.cells[i], dim = y < mirror(c.u);
              if (dim || m) w.cell(D(dim ? DEEP0 : m)(c), i, a, b);
              if (R() < 0.007) lit.push([i, a, b]);
            }
          }
          if (f * s > 4.4) w.band(RAIL, y, y + f * 0.17), w.level(y + f * 0.24, 0.6, alpha(ink, 0.5));
          else if (r % 2) w.band(RAIL, y, y + f * 0.3);
        }
        w.flush();
        let last = -99;
        w.B.forEach((b, i) => {
          if (b.X - last < 3.6) return;
          last = b.X;
          w.up(i, base, H, 0.7, alpha(w.C(tone(DEEP0, Q(w.cells[Math.min(i, w.cells.length - 1)].t))), 0.75));
        });
        w.band(DEEP0, H - 2.5, H - 0.8), w.band(RAIL, H - 0.8, H);
        w.band(() => w.C(T.night), 0, base), w.band(["#d9d0b4", "#9dbdbd", "#4b8791"], 0, 2.4, 1);
        w.flush();
        w.cells.forEach((c, i) => i % 5 === 1 && w.cell(D(RAIL)(c), i, 2.4, base, 0.1, 0.85, 0.3));
        w.flush();
        w.shadow(parts[0], 0.8);
        if (!pen.simple) for (const [i, a, b] of lit) w.light(i, a, b, 0.1, 0.95, w.C(LAMP));
        w.flush();
      }
      w.finish();
      deck(pen, v.poly, v.y1, "#5f9aa3");
    }
  };
  return tower("lakePoint", vols, draw, [x - 38, x + 38, z - 38, z + 38]);
}

/* Palmolive Building (Holabird & Root, 1929): roof 147 m, beacon 172 m. A mountain of warm
   limestone that steps in as it climbs, fluted from street to sky by deep channels of windows,
   with the Lindbergh light on its mast. */
export function palmolive(x, z) {
  const STONE = ["#f8e0b6", "#bccdc3", "#5b96a0"], LIGHT = ["#fff3d8", "#dfeae2", "#83b5bd"], SHADE = ["#d2b98f", "#8fb0ae", "#3a7682"];
  const CHANNEL = ["#8f8a74", "#5c8286", "#245460"], GLASS0 = ["#2f6c7a", "#215866", "#103c49"], PALE = ["#9fc9cb", "#6faab3", "#2f6c7a"];
  const list = [
    // each stage, then the pair of bays that stand out from its south front, with a dark cleft between
    [-29, 29, -20, 25, 0, 46, {}], [-18, -4.6, -23, -20, 0, 55, {}], [4.6, 18, -23, -20, 0, 55, {}],
    [-26, 26, -17.5, 23, 46, 70, {}], [-16, -4.2, -20, -17.5, 46, 77, {}], [4.2, 16, -20, -17.5, 46, 77, {}],
    [-22, 22, -15, 21, 70, 89, {}], [-14, -4, -17.5, -15, 70, 98, {}], [4, 14, -17.5, -15, 70, 98, {}],
    [-18, 18, -12.5, 18, 89, 140, {}], [-12.4, -3.8, -14.8, -12.5, 89, 137, {}], [3.8, 12.4, -14.8, -12.5, 89, 137, {}],
    [-16.4, 16.4, -11, 16.4, 140, 143.6, { crown: 1 }], [-14, 14, -9, 14, 143.6, 147, { crown: 1 }], [-5, 5, -4, 7, 147, 149.4, { crown: 1 }],
  ];
  const paint = (w, v, pen, self) => {
    const { s } = w, R = rng(`palm${v.x0}|${v.z0}|${v.y0}`), lit = [], D = (m) => (c) => w.C(tone(m, Q(c.t))), near = s > 2.6, GLASS = calm(GLASS0, CHANNEL, s, 0.4);
    const top = v.y1 - (v.kind.crown ? 1 : 2.8), base = v.y0 ? 0 : 11, H = top - v.y0 - base, n = Math.max(1, Math.round(H / 3.7)), f = H / n;
    w.band(STONE, v.y0, v.y1);
    w.flush();
    w.cells.forEach((c, i) => {
      const broad = c.of > 3 && (c.k === 0 || c.k === c.of - 1), f0 = broad ? 0.36 : 0.22, f1 = broad ? 0.74 : 0.8, a0 = v.y0 + base;
      w.cell(D(CHANNEL)(c), i, a0, top, f0, f1);
      w.cell(w.C(T.deep), i, a0, top, f0, f0 + 0.07); // the pier's shadow in the channel
      w.cell(D(LIGHT)(c), i, a0, v.y1 + (v.kind.crown ? 0 : 0.9), 0, 0.1); // fluting
      if (near) w.cell(D(SHADE)(c), i, a0, top, 0.92, 1);
      for (let r = 0; r < n; r++) {
        const y = a0 + r * f, q = R();
        if (q < 0.022 && !broad) lit.push([i, y + f * 0.24, y + f * 0.86, f0 + 0.09, f1]);
        w.cell(D(q > 0.8 ? PALE : GLASS)(c), i, y + f * 0.24, y + f * 0.86, f0 + 0.07, f1);
        if (near) w.cell(D(LIGHT)(c), i, y + f * 0.2, y + f * 0.24, f0 + 0.07, f1);
      }
      // stylised points where each channel meets the parapet
      w.poly(D(LIGHT)(c), [w.q(i, f0 - 0.04, top), w.q(i, f1 + 0.04, top), w.q(i, (f0 + f1) / 2, top + 1.3)]);
    });
    if (base) {
      w.cells.forEach((c, i) => (w.cell(D(GLASS0)(c), i, 1, 8, 0.16, 0.86), R() < 0.5 && w.cell(w.C(T.brassLight), i, 1, 5, 0.22, 0.8)));
      w.band(LIGHT, 9, 10, 0.4), w.band(SHADE, 8.4, 9);
    }
    w.band(LIGHT, v.y1 - 0.6, v.y1, 0.2);
    w.flush();
    w.shadow(self, 0.8);
    if (!pen.simple) for (const [i, a, b, f0, f1] of lit) w.light(i, a, b, f0, f1, w.C(LAMP));
    w.flush();
    w.finish({ rise: 90 });
  };
  const beacon = (pen) => {
    const { cam } = pen, at = [x, z + 1.5], Z = cam.p(at[0], 0, at[1])[2], s = cam.f / Z, C = (m, t) => pen.at(tone(m, t), Z), ink = pen.at(T.night, Z);
    const drum = (r0, r1, y0, y1, m) => {
      const a = cam.p(at[0], y0, at[1]), b = cam.p(at[0], y1, at[1]), e = clamp(s * 0.2, 0.5, 1), P = (k0, k1, c, o = 0) => pen.poly([[a[0] + r0 * s * k0 - o, a[1] + o], [b[0] + r1 * s * k0 - o, b[1] - o], [b[0] + r1 * s * k1 + o, b[1] - o], [a[0] + r0 * s * k1 + o, a[1] + o]], c);
      P(-1, 1, ink, e), P(-1, 1, C(m, 0.45)), P(-1, -0.15, C(m, 1)), P(0.45, 1, C(m, 0));
    };
    drum(2.2, 1.7, 149, 152, STONE), drum(1.1, 0.8, 152, 166.4, LIGHT);
    for (const y of [156.4, 159.8, 163.2]) drum(1.3, 1.3, y, y + 0.5, SHADE);
    drum(2, 2, 166.4, 167.1, SHADE), drum(1.6, 1.6, 167.1, 170.3, ["#fff2c6", "#ffe6a4", "#eec277"]), drum(1.9, 0.5, 170.3, 172, SHADE);
  };
  const b = boxes("palmolive", x, z, 0.38, list, 3.4, paint);
  // the mast stands behind the top parapet, so it goes under everything else
  const body = b.parts[0].draw;
  b.parts[0].draw = (pen) => (beacon(pen), body(pen));
  return b;
}

export const studies = {
  trump: [trump, 760, 423],
  trumpFar: [trump, 1200, 423],
  oneChicago: [oneChicago, 760, 300], oneChicagoFar: [oneChicago, 1200, 300],
  oneBennett: [oneBennett, 760, 256], oneBennettFar: [oneBennett, 1200, 256],
  lakeShore400: [lakeShore400, 760, 262], lakeShore400Far: [lakeShore400, 1200, 262],
  lakePoint: [lakePoint, 760, 198], lakePointFar: [lakePoint, 1200, 198],
  palmolive: [palmolive, 760, 173], palmoliveFar: [palmolive, 1200, 173],
};
