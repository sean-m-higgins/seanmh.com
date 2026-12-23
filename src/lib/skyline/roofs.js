// The near roofs by the bridge. Each one belongs to somebody.
import { MAT, T, alpha, clamp, lerp, mix, rng, tone } from "./core.js";
import { block, box, drum, part, smallBox, tank } from "./massing.js";
import { person } from "./street.js";

const LEAF = ["#1c5a5c", "#3f8f86", "#a7d3b4"];
const inkOf = (pen, z) => pen.at(T.night, z);

/** Things standing on a roof, painted far to near. */
export class Roof {
  constructor(pen, b) {
    Object.assign(this, { pen, b, items: [], R: rng(`roof${b.x0}${b.z0}`) });
    this.s = pen.cam.f / pen.cam.p(b.x0, b.y, b.z0)[2];
  }
  at(x, z) {
    return this.b.at ? this.b.at(x, z) : [this.b.x0 + x, this.b.z0 + z];
  }
  p(x, y, z) {
    const q = this.at(x, z);
    return this.pen.cam.p(q[0], this.b.y + y, q[1]);
  }
  put(x, z, draw) {
    this.items.push({ x, z, draw });
  }
  done() {
    this.items.map((i) => ({ ...i, z: this.at(i.x, i.z)[1] })).sort((a, b) => b.z - a.z || b.x - a.x).forEach((i) => i.draw());
  }
  flat(x0, x1, z0, z1, color, y = 0.05, ink = 0) {
    const q = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => this.p(x, y, z));
    this.pen.poly(q, color);
    if (ink) this.pen.line(q, ink, inkOf(this.pen, this.b.z0), true);
    return q;
  }
  box(x0, x1, z0, z1, y0, y1, mat, lines = 0, o) {
    const { b } = this;
    this.put((x0 + x1) / 2, z1 - 0.01, () => block(this.pen, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map((q) => this.at(...q)), b.y + y0, b.y + y1, mat, lines, o));
  }
  post(x, z, h, w = 0.14, color) {
    this.pen.line([this.p(x, 0, z), this.p(x, h, z)], Math.max(1, w * this.s), color ?? inkOf(this.pen, this.b.z0));
  }
  plant(x, z, y, r, bloom = 0, leaf = LEAF) {
    const { pen, R, s } = this, c = pen.ctx, m = this.p(x, y, z), q = r * s;
    const dot = (a, b, k, col) => (c.beginPath(), c.arc(a, b, k, 0, 7), (c.fillStyle = col), c.fill());
    const l = Array.from({ length: 5 }, () => [m[0] + (R() - 0.5) * q * 1.5, m[1] - q * (0.35 + R() * 0.8), q * (0.42 + R() * 0.25)]);
    l.forEach(([a, b, k]) => dot(a, b, k + 0.8, inkOf(pen, this.b.z0)));
    l.forEach(([a, b, k]) => dot(a, b, k, leaf[0]));
    l.forEach(([a, b, k]) => dot(a - k * 0.28, b - k * 0.3, k * 0.62, leaf[1]));
    for (let i = 0; i < 4 + q * 0.7; i++) dot(m[0] + (R() - 0.62) * q * 1.7, m[1] - q * (0.4 + R() * 1.1), 0.55 + R() * 0.6, i / (4 + q) < bloom ? (R() < 0.6 ? "#f0a583" : T.cream) : leaf[2]);
  }
  person(x, z, pose) {
    this.put(x, z, () => person(this.pen, ...this.at(x, z), this.b.y, pose));
  }
  railing(pts, h = 1.1) {
    const { pen, s } = this, ink = inkOf(pen, this.b.z0);
    pts.slice(1).forEach((b, i) => {
      const a = pts[i], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.55));
      for (const k of [h, h * 0.55]) pen.line([this.p(a[0], k, a[1]), this.p(b[0], k, b[1])], k === h ? 1.4 : 0.6, ink);
      for (let j = 0; j <= n; j++) pen.line([this.p(lerp(a[0], b[0], j / n), 0, lerp(a[1], b[1], j / n)), this.p(lerp(a[0], b[0], j / n), h, lerp(a[1], b[1], j / n))], j % 4 ? 0.5 : s * 0.1, ink);
    });
  }
}

const W = (b) => b.x1 - b.x0, D = (b) => b.z1 - b.z0;

/** Wooden deck, vine-covered pergola, long table, string lights just switched on. */
function terrace(pen, b) {
  const r = new Roof(pen, b), w = W(b), d = D(b), x1 = Math.min(w * 0.68, 20), { R } = r, ctx = pen.ctx;
  r.flat(1.4, x1, 1.6, d - 2, mix(MAT.wood[0], MAT.wood[1], 0.35), 0.08, 1.2);
  for (let z = 2.2; z < d - 2; z += 0.62) pen.line([r.p(1.4, 0.08, z), r.p(x1, 0.08, z)], 0.7, alpha("#6d4c34", 0.55));
  for (let i = 0; i < 34; i++) {
    const x = 1.6 + R() * (x1 - 2), z = 2.2 + Math.floor((R() * (d - 4.4)) / 0.62) * 0.62;
    pen.line([r.p(x, 0.08, z), r.p(x, 0.08, z + 0.62)], 0.7, alpha("#6d4c34", 0.7));
  }
  // pergola over the back half
  const px0 = 2.2, px1 = 9.6, pz0 = d - 13, pz1 = d - 4.5, h = 3;
  r.put(px0, pz1, () => {
    const wood = MAT.wood[1], ink = inkOf(pen, b.z0), bar = (a, c, k) => (pen.line([a, c], k * r.s + 1.3, ink), pen.line([a, c], k * r.s, wood));
    r.flat(px0, px1, pz0, pz1, alpha(T.deep, 0.42), 0.1);
    for (const z of [pz1, pz0]) for (const x of [px1, (px0 + px1) / 2, px0]) bar(r.p(x, 0, z), r.p(x, h, z), 0.2);
    for (const z of [pz1, pz0]) bar(r.p(px0 - 0.6, h, z), r.p(px1 + 0.6, h, z), 0.24);
    for (let x = px1 + 0.3; x > px0 - 0.4; x -= 0.95) bar(r.p(x, h + 0.2, pz0 - 0.6), r.p(x, h + 0.2, pz1 + 0.6), 0.13);
    for (let i = 0; i < 15; i++) r.plant(px0 + R() * (px1 - px0), pz0 + R() ** 2 * (pz1 - pz0), h - 0.1, 0.55 + R() * 0.4, 0.15);
    for (let k = 0; k < 6; k++) r.plant(px0 + (k > 2 ? R() * 0.5 : R() * 7), pz0, 0.4 + k * 0.35, 0.42, 0.2);
  });
  // the long table and its chairs
  const tz = 6.5;
  for (let i = 0; i < 5; i++) r.box(4 + i * 1.9, 4.7 + i * 1.9, tz + 1.6, tz + 2.2, 0, 0.95, "steel");
  r.box(3.6, 13, tz, tz + 1.2, 0.62, 0.8, "terra");
  for (let i = 0; i < 5; i++) r.box(4 + i * 1.9, 4.7 + i * 1.9, tz - 1.1, tz - 0.5, 0, 0.95, i === 2 ? "brick" : "steel");
  r.person(7.4, tz + 1.9, "sit"), r.person(9.3, tz + 1.9, "sit"), r.person(12.6, tz - 1.4, "stand"), r.person(14.4, tz + 4.6, "wave");
  // planters round the edge
  for (let i = 0; i < 5; i++) {
    r.box(x1 - 1.4, x1 - 0.2, 3 + i * 5.6, 6.6 + i * 5.6, 0, 0.9, "wood");
    r.put(x1 - 0.8, 3 + i * 5.6, () => [0, 1, 2].forEach((k) => r.plant(x1 - 0.8, 6 + i * 5.6 - k * 1.2, 0.85, 0.62, 0.35)));
  }
  // stair house with a lamp by the door
  r.box(x1 + 1.6, x1 + 6.6, d - 15, d - 8, 0, 4.2, "brick", 0, { door: 1 });
  r.box(x1 + 2, x1 + 6, 3, 6, 0, 1.6, "stone", 4);
  r.done();
  // strings of bulbs
  const poles = [[1.8, 2], [x1 - 0.4, 2], [1.8, d / 2 - 2], [x1 - 0.4, d / 2 - 2]];
  for (const [x, z] of poles) r.post(x, z, 4.2);
  for (const [a, c] of [[0, 1], [2, 3], [0, 3], [2, 1]]) {
    const pts = Array.from({ length: 15 }, (_, i) => {
      const t = i / 14, sag = 1.25 * 4 * t * (1 - t);
      return r.p(lerp(poles[a][0], poles[c][0], t), 4.2 - sag, lerp(poles[a][1], poles[c][1], t));
    });
    pen.line(pts, 0.8, inkOf(pen, b.z0));
    pts.forEach((p, i) => {
      if (i % 14 === 0) return;
      (ctx.fillStyle = alpha("#ffd98c", 0.28)), ctx.beginPath(), ctx.arc(p[0], p[1] + 1.5, r.s * 0.45, 0, 7), ctx.fill();
      (ctx.fillStyle = "#fff0c0"), ctx.beginPath(), ctx.arc(p[0], p[1] + 1.5, r.s * 0.16, 0, 7), ctx.fill();
    });
  }
  r.railing([[0.4, d - 0.5], [0.4, 0.5], [w - 0.4, 0.5]]);
}

/** Factory roof: sawteeth of north glass, a few bays still working late. */
function sawtooth(pen, b) {
  const r = new Roof(pen, b), n = Math.round(W(b) / 4.8), w = (W(b) - 1.6) / n, h = 3.3, z0 = 1.6, z1 = D(b) - 1.2, { R } = r, ink = inkOf(pen, b.z0);
  for (let i = n - 1; i >= 0; i--) {
    const a = 0.8 + i * w, c = a + w - 0.25, slope = [r.p(a, h, z0), r.p(c, 0.2, z0), r.p(c, 0.2, z1), r.p(a, h, z1)];
    pen.poly(slope, pen.at("#5a9da4", b.z0));
    for (let z = z0 + 2.4; z < z1; z += 2.4) pen.line([r.p(a, h, z), r.p(c, 0.2, z)], 0.7, alpha(ink, 0.4));
    pen.line(slope, 1.3, ink, true);
    const glass = [r.p(a, 0.5, z0), r.p(a, 0.5, z1), r.p(a, h, z1), r.p(a, h, z0)];
    pen.poly(glass, "#a9d8d4");
    const bays = 13;
    for (let k = 0; k < bays; k++) {
      const u = lerp(z0, z1, k / bays), v = lerp(z0, z1, (k + 1) / bays), lit = R() < 0.24;
      for (const [y0, y1] of [[0.5, h * 0.52], [h * 0.52, h - 0.12]])
        pen.poly([r.p(a, y0, u), r.p(a, y0, v), r.p(a, y1, v), r.p(a, y1, u)], lit ? "#ffdf9a" : R() < 0.35 ? "#5fb0b6" : R() < 0.5 ? "#bfe0d8" : "#86c3c6");
      pen.line([r.p(a, 0.5, u), r.p(a, h, u)], k % 4 ? 0.7 : 1.3, ink);
    }
    pen.line([r.p(a, h * 0.52, z0), r.p(a, h * 0.52, z1)], 0.8, ink);
    pen.line(glass, 1.4, ink, true);
    const gable = [r.p(a, 0, z0), r.p(c, 0, z0), r.p(c, 0.3, z0), r.p(a, h + 0.15, z0)];
    pen.poly(gable, tone(MAT.brick, 0.6)), pen.line(gable, 1.5, ink, true);
    for (let k = 1; k < 6; k++) pen.line([r.p(a + 0.1, k * 0.5, z0), r.p(a + (w - 0.25) * (1 - k / 6.8), k * 0.5, z0)], 0.6, alpha(T.night, 0.4));
  }
  for (const z of [6, 17, 27]) {
    drum(pen, b.x0 + 0.8 + w * 2.6, b.z0 + z, 0.55, b.y + 1, b.y + 3.1, "steel");
    drum(pen, b.x0 + 0.8 + w * 2.6, b.z0 + z, 0.95, b.y + 3.1, b.y + 3.9, "steel", { r1: 0.1 });
  }
}

/** Greenhouse with tomatoes to the glass, seedlings hardening off outside. */
function greenhouse(pen, b) {
  const r = new Roof(pen, b), { R } = r, x0 = 2.4, x1 = 12.4, xm = (x0 + x1) / 2, z0 = 8, z1 = D(b) - 2, e = 2.7, h = 5.4, ink = inkOf(pen, b.z0);
  r.flat(1, W(b) - 1, 1, D(b) - 1, "#a9b9a4");
  for (let i = 0; i < 4; i++) {
    r.box(2 + i * 4.4, 5.4 + i * 4.4, 2.4, 4.6, 0, 0.7, "wood");
    r.put(3 + i * 4.4, 2.4, () => [0, 1, 2, 3].forEach((k) => r.plant(2.5 + i * 4.4 + k * 0.8, 3.5, 0.7, 0.5, 0.3)));
  }
  r.put(x0, z0, () => {
    r.flat(x0, x1, z0, z1, "#2c6a66", 0.06);
    for (let z = z1 - 0.8; z > z0; z -= 1.9) for (const x of [x1 - 1.6, xm, x0 + 1.4]) r.plant(x, z, 0.3, 1.1 + R() * 0.5, 0.3);
    const L = [[x0, e, z0], [x0, e, z1], [xm, h, z1], [xm, h, z0]], Rr = [[x1, e, z0], [x1, e, z1], [xm, h, z1], [xm, h, z0]], wl = [[x0, 0, z0], [x0, 0, z1], [x0, e, z1], [x0, e, z0]], g = [[x0, 0, z0], [x1, 0, z0], [x1, e, z0], [xm, h, z0], [x0, e, z0]];
    const q = (l) => l.map((v) => r.p(...v));
    pen.poly(q(Rr), alpha("#8fd0d0", 0.5)), pen.poly(q(L), alpha("#fbf1cf", 0.5)), pen.poly(q(wl), alpha("#e9f4e6", 0.34)), pen.poly(q(g), alpha("#c4e6de", 0.3));
    const white = "#f7f5e2";
    for (let i = 0; i <= 10; i++) {
      const z = lerp(z0, z1, i / 10);
      pen.line([r.p(x0, 0, z), r.p(x0, e, z), r.p(xm, h, z), r.p(x1, e, z)], 2.2, ink), pen.line([r.p(x0, 0, z), r.p(x0, e, z), r.p(xm, h, z), r.p(x1, e, z)], 1.1, white);
    }
    for (const [x, y] of [[x0, e], [xm, h], [x1, e], [x0, 1.3], [(x0 + xm) / 2, (e + h) / 2]]) pen.line([r.p(x, y, z0), r.p(x, y, z1)], 2.2, ink), pen.line([r.p(x, y, z0), r.p(x, y, z1)], 1.1, white);
    pen.line(q(g), 2.6, ink, true), pen.line(q(g), 1.3, white, true);
    for (const x of [xm - 1, xm + 1]) pen.line([r.p(x, 0, z0), r.p(x, e, z0)], 1.2, white);
  });
  r.box(16, 20, 14, 20, 0, 2.8, "wood", 5, { door: 1 });
  r.person(14.4, 9, "stoop"), r.person(8.4, 6, "stand");
  r.done();
}

/** Old roof: tar seams, patch on patch, a puddle, the tank and its ladder. */
function patched(pen, b) {
  const r = new Roof(pen, b), { R } = r, w = W(b), d = D(b), ink = inkOf(pen, b.z0);
  for (let i = 0; i < 9; i++) {
    const x = 1 + R() * (w - 7), z = 1 + R() * (d - 8);
    r.flat(x, x + 2 + R() * 4, z, z + 2 + R() * 5, alpha([T.deep, T.lake, "#cfe2d6", "#8d8f86"][i % 4], 0.4));
  }
  for (let x = 3; x < w; x += 3.4) pen.line([r.p(x, 0.05, 0.8), r.p(x + (R() - 0.5) * 0.4, 0.05, d - 0.8)], 1.6, alpha(T.night, 0.5));
  const c = r.p(5.4, 0.06, 7.5);
  (pen.ctx.fillStyle = "#cdebe4"), pen.ctx.beginPath(), pen.ctx.ellipse(c[0], c[1], r.s * 2.3, r.s * 0.62, 0.06, 0, 7), pen.ctx.fill();
  pen.line([[c[0] - r.s * 1.4, c[1]], [c[0] + r.s * 0.6, c[1]]], 1, "#f7f2dc");
  r.put(11.5, d - 9, () => tank(pen, b.x0 + 11.5, b.z0 + d - 9, b.y, 1.15));
  r.put(8.2, d - 9.5, () => {
    for (const x of [8, 8.7]) pen.line([r.p(x, 0, d - 9.5), r.p(x + 0.3, 11, d - 9.5)], 1.1, ink);
    for (let y = 0.6; y < 11; y += 0.75) pen.line([r.p(8 + y * 0.027, y, d - 9.5), r.p(8.7 + y * 0.027, y, d - 9.5)], 0.8, ink);
  });
  for (let i = 0; i < 4; i++) r.put(2.4 + i * 0.1, 14 + i * 4, () => (drum(pen, b.x0 + 2.4, b.z0 + 14 + i * 4, 0.35, b.y, b.y + 1.3 + (i % 2), "steel"), drum(pen, b.x0 + 2.4, b.z0 + 14 + i * 4, 0.6, b.y + 1.3 + (i % 2), b.y + 1.9 + (i % 2), "steel", { r1: 0.1 })));
  r.box(12.5, 15.5, 3, 5.5, 0, 0.9, "steel"), r.box(1.2, 11, 11, 11.4, 0.4, 0.8, "gold");
  r.done();
}

/** Kitchen garden: raised beds, beehives, somebody with a watering can. */
function garden(pen, b) {
  const r = new Roof(pen, b), { R } = r, w = W(b), d = D(b);
  r.flat(1, w - 1, 1, d - 1, "#d6d2b2");
  for (let row = 0; row < 5; row++)
    for (let col = 0; col < 3; col++) {
      const x = 2 + col * ((w - 3) / 3), z = 2.4 + row * 6, l = (w - 3) / 3 - 1.3, kind = (row * 2 + col) % 4;
      if (row === 2 && col === 2) continue;
      r.box(x, x + l, z, z + 2.8, 0, 0.75, "wood");
      r.put(x + l / 2, z, () => {
        for (let k = 0; k < 7; k++) r.plant(x + 0.6 + (k * (l - 1.1)) / 6, z + 1.9 - (k % 2) * 0.9, 0.7, kind === 1 ? 0.85 : 0.5 + R() * 0.2, [0.1, 0, 0.6, 0.25][kind]);
        if (kind === 1) for (let k = 0; k < 4; k++) r.post(x + 0.6 + (k * (l - 1.1)) / 3, z + 1.4, 2.3, 0.06, "#e9d3a4");
      });
    }
  for (let i = 0; i < 3; i++) r.box(w - 6.4 + i * 1.8, w - 5.3 + i * 1.8, 15, 16.2, 0, 1.2 + (i % 2) * 0.5, ["terra", "aqua", "gold"][i], 3);
  r.person(w * 0.36, 13.4, "stoop"), r.person(w * 0.66, 7.4, "stand");
  r.done();
}

/** A half court painted on the roof, three players. */
function court(pen, b) {
  const r = new Roof(pen, b), d = D(b), x0 = 2.5, x1 = Math.min(W(b) - 2, 24), z0 = 3, z1 = d - 5, line = "#f8efd6", y = 0.06, xm = (x0 + x1) / 2, ink = inkOf(pen, b.z0), k3 = Math.min(8, xm - x0 - 0.6);
  r.flat(x0 - 1, x1 + 1, z0 - 1, z1 + 1, "#8fc7c4"), r.flat(x0, x1, z0, z1, "#3f98a2");
  r.flat(xm - 2.6, xm + 2.6, z1 - 7, z1, "#d98f6c");
  const L = (l) => pen.line(l.map(([x, z]) => r.p(x, y, z)), 1.3, line), arc = (cx, cz, k, a0, a1) => Array.from({ length: 25 }, (_, i) => [cx + k * Math.cos(lerp(a0, a1, i / 24)), cz + k * Math.sin(lerp(a0, a1, i / 24))]);
  L([[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]]), L([[xm - 2.6, z1], [xm - 2.6, z1 - 7], [xm + 2.6, z1 - 7], [xm + 2.6, z1]]);
  L(arc(xm, z1 - 7, 2.2, Math.PI, 2 * Math.PI)), L([[xm - k3, z1], ...arc(xm, z1 - 2, k3, Math.PI, 2 * Math.PI), [xm + k3, z1]]), L(arc(xm, z0, 2.4, 0, Math.PI));
  // chain-link behind the hoop
  for (let x = x0 - 1; x <= x1 + 1; x += 3) r.post(x, z1 + 1, 3.6, 0.12);
  for (let k = 0; k < 44; k++) for (const s of [1, -1]) {
    const x = lerp(x0 - 1, x1 + 1, k / 44), t = clamp(x + s * 1.8, x0 - 1, x1 + 1);
    pen.line([r.p(x, 0, z1 + 1), r.p(t, 3.6, z1 + 1)], 0.45, alpha(T.night, 0.42));
  }
  pen.line([r.p(x0 - 1, 3.6, z1 + 1), r.p(x1 + 1, 3.6, z1 + 1)], 1.1, ink);
  r.put(xm, z1 - 0.4, () => {
    r.post(xm, z1 - 0.4, 3.4, 0.2);
    const q = [[xm - 1, 2.9], [xm + 1, 2.9], [xm + 1, 4.2], [xm - 1, 4.2]].map(([x, h]) => r.p(x, h, z1 - 0.8));
    pen.poly(q, T.cream), pen.line(q, 1.2, ink, true), pen.line([r.p(xm - 0.4, 3, z1 - 1.2), r.p(xm + 0.4, 3, z1 - 1.2)], 1.6, T.terracotta);
  });
  r.person(xm - 1.6, z1 - 5, "wave"), r.person(xm + 2, z1 - 6.6, "walk"), r.person(xm + 0.8, z1 - 10, "stoop");
  r.done();
}

/** Washing day: sheets on the line, pigeon loft, brick chimneys. */
function laundry(pen, b) {
  const r = new Roof(pen, b), { R } = r, w = W(b), d = D(b);
  for (const [i, z] of [[0, d - 9], [1, d - 15], [2, d - 21]])
    r.put(4, z, () => {
      r.post(2.5, z, 3), r.post(w - 4, z, 3);
      pen.line([r.p(2.5, 2.9, z), r.p(w / 2 - 1, 2.6, z), r.p(w - 4, 2.9, z)], 0.8, inkOf(pen, b.z0));
      for (let x = 3.1; x < w - 5.5; ) {
        const l = 1.1 + R() * 1.8, h = 1.1 + R() * 0.7, q = [r.p(x, 2.65, z), r.p(x + l, 2.65, z), r.p(x + l + 0.25, 2.65 - h, z - 0.3), r.p(x + 0.25, 2.65 - h, z - 0.3)];
        pen.poly(q, ["#fff6df", "#f6ecd8", "#e39a78", "#a4dad8", "#fff6df", "#f0cf8e"][Math.floor(R() * 6)]), pen.line(q, 1, inkOf(pen, b.z0), true);
        pen.line([r.p(x + l * 0.4, 2.5, z), r.p(x + l * 0.5, 2.8 - h, z - 0.2)], 0.6, alpha(T.lake, 0.5));
        x += l + 0.3 + R() * 0.6 + (i === 1 && R() < 0.3 ? 2 : 0);
      }
    });
  r.box(w - 3.2, w - 1.4, d - 7, d - 4, 0, 3.6, "brick", 6);
  for (const k of [0, 1]) r.put(w - 2.3, d - 7.02, () => drum(pen, b.x0 + w - 2.8 + k, b.z0 + d - 5.5, 0.35, b.y + 3.6, b.y + 4.7, "brick"));
  r.box(1.6, 5.4, 3, 6, 0.6, 2.8, "wood", 6);
  r.person(w * 0.45, d - 17, "wave");
  r.done();
}

/** Bowstring-truss roof: a long low barrel behind a stepped parapet. */
function barrel(pen, b) {
  const w = W(b), n = 18, r = new Roof(pen, b), h = 4.6, d = D(b), at = (i) => [0.6 + ((w - 1.2) * i) / n, h * Math.sin((i / n) * Math.PI) ** 0.8], ink = inkOf(pen, b.z0);
  for (let i = n - 1; i >= 0; i--) {
    const [a, ya] = at(i), [c, yc] = at(i + 1), t = clamp(0.62 + (yc - ya) * 0.5), q = [r.p(a, ya, 1), r.p(c, yc, 1), r.p(c, yc, d - 1), r.p(a, ya, d - 1)];
    pen.poly(q, pen.at(tone(["#ecebd2", "#8ccacb", "#2f7a85"], t), b.z0)), pen.line([q[0], q[3]], 0.7, alpha(ink, 0.35));
  }
  for (let k = 1; k < 5; k++) pen.line(Array.from({ length: n + 1 }, (_, i) => r.p(at(i)[0], at(i)[1], (d * k) / 5)), 1.1, alpha(ink, 0.55));
  const top = Array.from({ length: n + 1 }, (_, i) => r.p(at(i)[0], at(i)[1], d - 1));
  pen.line(top, 1.3, ink);
  const steps = [[0, 1.4], [0.2, 1.4], [0.2, 3.4], [0.36, 3.4], [0.36, 5.4], [0.64, 5.4], [0.64, 3.4], [0.8, 3.4], [0.8, 1.4], [1, 1.4]].map(([u, y]) => r.p(u * w, y, 0.4));
  const face = [r.p(0, -0.4, 0.4), ...steps, r.p(w, -0.4, 0.4)];
  pen.poly(face, tone(MAT.brick, 0.55)), pen.line(face, 1.6, ink), pen.line(steps, 2.6, "#efe2c2"), pen.line(steps, 0.8, ink);
}

/** Solar panels in tilted ranks. */
function solar(pen, b) {
  const r = new Roof(pen, b), w = W(b), d = D(b), ink = inkOf(pen, b.z0);
  for (let z = d - 4; z > 2; z -= 5)
    for (let x = w - 4.4; x > 1; x -= 3.5)
      r.put(x, z, () => {
        const q = [r.p(x, 0.4, z), r.p(x + 3.1, 0.4, z), r.p(x + 3.1, 1.9, z + 2.6), r.p(x, 1.9, z + 2.6)];
        pen.poly(q, "#175062"), pen.poly([q[0], [lerp(q[0][0], q[1][0], 0.45), lerp(q[0][1], q[1][1], 0.45)], q[3]], alpha("#9fdadb", 0.55));
        for (let k = 1; k < 4; k++) pen.line([[lerp(q[0][0], q[1][0], k / 4), q[0][1]], [lerp(q[3][0], q[2][0], k / 4), q[2][1]]], 0.6, "#cfeae4");
        pen.line(q, 1.2, ink, true);
      });
  r.box(w - 3.4, w - 1, 3, 6, 0, 2.6, "terra", 0, { door: 1 });
  r.done();
}

/** Glass pyramids over a stairwell, cooling tower with its fans. */
function plant(pen, b) {
  const r = new Roof(pen, b), w = W(b), d = D(b), ink = inkOf(pen, b.z0);
  r.box(w - 9, w - 2, d - 12, d - 4, 0.6, 4.4, "aqua", 7);
  r.put(w - 6, d - 12.1, () => {
    for (const x of [w - 7.2, w - 3.8]) {
      const c = r.p(x, 4.45, d - 8);
      pen.ctx.beginPath(), pen.ctx.ellipse(c[0], c[1], r.s * 1.45, r.s * 0.42, 0, 0, 7), (pen.ctx.fillStyle = T.deep), pen.ctx.fill(), (pen.ctx.strokeStyle = ink), (pen.ctx.lineWidth = 1.2), pen.ctx.stroke();
      for (let k = 0; k < 3; k++) pen.line([[c[0] - r.s * 1.35 * Math.cos(k), c[1] - r.s * 0.38 * Math.sin(k)], [c[0] + r.s * 1.35 * Math.cos(k), c[1] + r.s * 0.38 * Math.sin(k)]], 1, "#8ccbcd");
    }
  });
  for (const [x, z] of [[2, 18], [2, 9], [7, 9]])
    r.put(x, z, () => {
      const k = 3.4, top = r.p(x + k / 2, 2.4, z + k / 2), c = [[x, z], [x + k, z], [x + k, z + k], [x, z + k]].map(([u, v]) => r.p(u, 0.4, v));
      pen.poly([c[3], c[2], top], "#8ccbcd"), pen.poly([c[1], c[2], top], "#3f929b"), pen.poly([c[0], c[3], top], "#ffe7ae"), pen.poly([c[0], c[1], top], "#cfe9e0");
      for (const q of c) pen.line([q, top], 1.2, ink);
      pen.line(c, 1.3, ink, true);
    });
  r.done();
}

/** A roof nobody uses: a hatch, a few vents, a pipe. */
function quiet(pen, b) {
  const r = new Roof(pen, b), w = W(b), d = D(b);
  if (b.y < 8) return void ([0.2, 0.5, 0.8].forEach((u) => [0.3, 0.7].forEach((v) => r.put(w * u, d * v, () => r.plant(w * u, d * v, 0, 0.9, 0.2)))), r.done());
  r.box(w * 0.62, w * 0.62 + 4, d - 9, d - 5, 0, 2.8, "stone", 0, { door: 1 });
  r.box(2.4, 5.6, d - 8, d - 5.4, 0, 1.5, "steel", 3), r.box(w * 0.4, w * 0.4 + 2, 4, 6, 0, 1.2, "steel", 3);
  r.done();
}

export const STORIES = { quiet, terrace, sawtooth, greenhouse, patched, garden, court, laundry, barrel, solar, plant };

/** Low blocks set down by hand: [x0, x1, z0, z1, height, wall material, wall type or painted front, roof surface, story]. */
export function nearRoofs(lots) {
  return lots.map(([x0, x1, z0, z1, h, mat, type, roofMat, story], i) => ({
    name: "roof", h, box: [x0, x1, z0, z1],
    parts: [
      part(box(x0, x1, z0, z1), -4, h, mat, typeof type === "function" ? { type: "none", extra: type, brick: mat === "brick" || mat === "tan", lit: 0.1, cool: true } : { type, brick: mat === "brick" || mat === "tan", cornice: [0.9, 0.5, 0.7][i % 3], cap: 1.8, base: h > 20 ? 7 : 0, bay: 5, fh: 4.3, arch: i % 2 === 0, lit: 0.09, cool: true }, { roofMat }),
      part(box((x0 + x1) / 2 - 1, (x0 + x1) / 2 + 1, (z0 + z1) / 2 - 1, (z0 + z1) / 2 + 1), h, h + 1, mat, {}, { draw: (pen) => !pen.cam.mirror && story(pen, { x0, x1, z0, z1, y: h }) }),
    ],
  }));
}
