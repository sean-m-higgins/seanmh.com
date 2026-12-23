// The Lake Street 'L': bridge and train over the South Branch, running away from us.
import { Camera, DIR, DROP, Face, MAT, T, WATER, alpha, clamp, lerp, mix, rng } from "./core.js";
import { chamfer, smallBox, spireRoof } from "./massing.js";
import { car } from "./river.js";
import { person } from "./street.js";

/** Tracks at x, from off the picture at our feet (z0) into the Loop (z1). y: top of the deck. bank: where the water ends. */
export const LINE = { x: 202, half: 5.5, z0: -90, z1: 640, y: 10.4, bank: 238 };
/** The train keeps to the near track, so it comes TOWARDS us: z falls as it runs. x is measured from LINE.x. */
export const TRAIN2 = { x: -2.65, y: LINE.y + 0.75, cars: 4, length: 16, gap: 0.9, width: 3.4, height: 4.25, gauge: 1.5, start: 96 };

const IRON = ["#d98a66", "#a85f49", "#5a4444"], ROAD = 0.6, WALK = 8.3; // WALK: outer edge of the pavement
const LEAVES = 104, SPAN = 96, PIER = 13; // the opening span, the longest fixed one, the bascule pier
const HX = 13.4; // bridge houses stand this far from the tracks
const inkW = (s) => clamp(s * 0.13, 0.6, 1.5);
const scale = (pen, x, z) => pen.cam.f / pen.cam.p(x, 0, z)[2];
/** A line running away from us, in short pieces so that it follows the falling ground. */
const run = (pen, x, y, z0, z1) => {
  const n = Math.max(1, Math.ceil((z1 - z0) / 4));
  return Array.from({ length: n + 1 }, (_, i) => pen.cam.p(x, y, lerp(z0, z1, i / n)));
};
const across = (pen, y, x0, x1, z) => [pen.cam.p(x0, y, z), pen.cam.p(x1, y, z)];
const level = (pen, y, x0, x1, z0, z1) => [...run(pen, x0, y, z0, z1), ...run(pen, x1, y, z0, z1).reverse()];
const dot = (pen, p, r, color) => (pen.ctx.beginPath(), pen.ctx.arc(p[0], p[1], r, 0, 7), (pen.ctx.fillStyle = color), pen.ctx.fill());
const upright = (pen, x, pts) => pts.map(([z, y]) => pen.cam.p(x, y, z));
/** The nearest z still worth drawing: anything closer is under or beside the picture, or behind us. */
function cut(pen, x, z0) {
  const { cam } = pen;
  for (let z = z0; ; z += 4) {
    const p = cam.p(x - WALK, -2, z), q = cam.p(x - WALK, LINE.y + 5, z);
    if (p[2] > 40 && Math.min(p[1], q[1]) < cam.H + 60 && p[0] < cam.W + 160) return z - 4 < z0 ? z0 : z - 4;
    if (z > LINE.z1) return z;
  }
}
/** Houses stand level, whatever the ground does. */
function standing(pen, z, draw) {
  const old = pen.cam.sink;
  pen.cam.sink = pen.cam.near ? pen.cam.fall(z) : null;
  draw();
  pen.cam.sink = old;
}

/** A steel member in a plane that runs away from us: its lit side, and the edge turned to us. a, b are [z, y]. */
function beam(pen, x, a, b, w, d, o = {}) {
  const { cam } = pen, L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L];
  const at = (p, k, u) => cam.p(x + u, p[1] + n[1] * k * w * 0.5, p[0] + n[0] * k * w * 0.5);
  // the visible edge is the one that the depth of the member carries outwards on the page
  const p = at(a, 1, 0), q = at(a, -1, 0), r = at(b, 1, 0), t = at(a, 1, d), side_ = (r[0] - p[0]) * (t[1] - p[1]) - (r[1] - p[1]) * (t[0] - p[0]), in_ = (r[0] - p[0]) * (q[1] - p[1]) - (r[1] - p[1]) * (q[0] - p[0]);
  const s = side_ * in_ < 0 ? 1 : -1, Z = p[2], f = cam.f / Z, ink = pen.at(T.night, Z), up = s * n[1] > 0.86;
  const side = [p, r, at(b, -1, 0), q], edge = [at(a, s, 0), at(b, s, 0), at(b, s, d), at(a, s, d)];
  if (!pen.simple) for (const l of [edge, side]) pen.line(l, inkW(f) * 1.7, ink, true);
  pen.poly(edge, pen.at(up ? "#eab491" : mix(IRON[1], IRON[2], 0.1), Z));
  pen.poly(side, pen.at(mix(IRON[0], IRON[1], o.k ?? 0.12), Z));
  if (pen.simple) return;
  pen.line([edge[0], edge[1]], inkW(f) * 0.55, pen.at("#f3c9a8", Z));
  if (o.lace && d * f > 6) // riveted lacing on the face of a post
    for (let v = 0.4, c = 0; v < L - 1; v += 0.75, c ^= 1) {
      const e = (k, t) => at([lerp(a[0], b[0], t / L), lerp(a[1], b[1], t / L)], s, d * k);
      pen.line([e(c ? 0.78 : 0.24, v), e(c ? 0.24 : 0.78, v + 0.75)], clamp(f * 0.05, 0.6, 1.1), alpha(ink, 0.5));
    }
}

/** One span of the double-deck truss, road to track. Panels alternate: post, \, post, /. */
function truss(pen, x, z0, z1, n, from) {
  const y = LINE.y, X = x - LINE.half, Z = (i) => lerp(z0, z1, i / n);
  for (let i = n; i >= 0; i--) {
    const z = Z(i), end = i === 0 || i === n;
    if (Z(i + 1) < from) break;
    if (i < n) beam(pen, X, [z, i % 2 ? ROAD : y - 0.9], [Z(i + 1), i % 2 ? y - 0.9 : ROAD], 0.85, 0.6, { k: 0.3 });
    if (z < from) break;
    beam(pen, X, [z, ROAD - 0.6], [z, y - 0.6], end ? 1.2 : 0.55, end ? 0.9 : 0.62, { lace: true });
    // gusset plates where the diagonals land
    const g = i % 2 ? [[-1.7, ROAD], [1.7, ROAD], [0.7, ROAD + 1.6], [-0.7, ROAD + 1.6]] : [[-1.7, y - 0.9], [1.7, y - 0.9], [0.7, y - 2.5], [-0.7, y - 2.5]];
    const G = upright(pen, X - 0.06, g.map(([u, v]) => [clamp(z + u, z0, z1), v])), Zz = pen.cam.p(X, 0, z)[2];
    pen.poly(G, pen.at(mix(IRON[0], IRON[1], 0.35), Zz));
    if (!pen.simple) pen.line(G, inkW(pen.cam.f / Zz) * 0.7, pen.at(T.night, Zz), true);
  }
  for (let i = n - 1; i >= 0 && Z(i + 1) >= from; i--) beam(pen, X - 0.1, [Z(i), y - 0.6], [Z(i + 1), y - 0.6], 1.2, 0.9);
}

/** Road deck between two piers, the plate that carries it, and what is on it. */
function roadway(pen, x, z0, z1, low, panels, from) {
  const { cam, ctx } = pen, X = x - LINE.half, W = x - WALK, c0 = Math.max(z0, from);
  if (c0 >= z1) return;
  const Zm = cam.p(x, 0, (c0 + z1) / 2)[2], N = panels * 2, z = (i) => lerp(z0, z1, i / N);
  // the arch under the pavement, in its shade
  for (let i = N - 1; i >= 0 && z(i + 1) >= from; i--) {
    const q = upright(pen, X + 0.4, [[z(i), low(i / N)], [z(i + 1), low((i + 1) / N)], [z(i + 1), 0], [z(i), 0]]), Z = q[0][2], s = cam.f / Z;
    pen.poly(q, pen.at(mix(IRON[1], IRON[2], 0.62), Z));
    pen.line([q[0], q[3]], inkW(s) * 0.7, alpha(pen.at(T.night, Z), 0.8));
  }
  const rim = Array.from({ length: N + 1 }, (_, i) => i).filter((i) => z(i) >= from), edge = (d) => rim.map((i) => cam.p(X + 0.3, low(i / N) + d, z(i))), flange = [...edge(-0.25), ...edge(0.35).reverse()];
  pen.line(flange, 2, pen.at(T.night, Zm), true), pen.poly(flange, pen.at(mix(IRON[0], IRON[1], 0.4), Zm));
  const road = level(pen, ROAD, W, x + LINE.half, c0, z1);
  pen.poly(road, pen.at(cam.mirror ? "#6d5550" : "#76abaf", Zm)); // reflected, we see its underside
  // evening light comes through the truss and lays it across the road
  if (!pen.simple) {
    ctx.save(), pen.path(road), ctx.clip();
    const n = panels, foot = (a) => cam.p(X + (DIR[0] * a[1]) / DROP, ROAD, a[0] + (DIR[1] * a[1]) / DROP);
    for (let i = -4; i < n; i++) {
      const a = lerp(z0, z1, i / n), b = lerp(z0, z1, (i + 1) / n);
      if (b + 14 < from) continue;
      const c = alpha(pen.at(T.deep, Zm), 0.42), w = 0.62 * scale(pen, x, Math.max(a, from));
      pen.line([foot([a, 0]), foot([a, 9])], w, c);
      pen.line(i % 2 ? [foot([a, 0]), foot([b, 9])] : [foot([a, 9]), foot([b, 0])], w * 1.2, c);
    }
    ctx.restore();
    for (let q = z1 - 5; q > c0; q -= 7) pen.line([cam.p(x - 0.4, ROAD, q), cam.p(x - 0.4, ROAD, q + 3)], 1.1, alpha(pen.at(T.cream, Zm), 0.8));
  }
  pen.poly(level(pen, ROAD + 0.15, W, X, c0, z1), pen.at(cam.mirror ? "#6d5550" : "#dfe9d8", Zm));
  if (pen.simple) return;
  const R = rng(`road${z0}`);
  for (let q = z1 - 7; q > c0 + 2; q -= 9 + R() * 13) car(pen, x + (R() < 0.55 ? -4 : 0.4), q, ROAD, R, false);
}

/** The pavement outside the truss: edge beam, people, railing. */
function pavement(pen, x, z0, z1, from) {
  const W = x - WALK, R = rng(`walk${z0}`), c0 = Math.max(z0, from);
  if (c0 >= z1) return;
  if (!pen.simple) for (let q = z1; q > c0; q -= 1.6) pen.line(across(pen, ROAD + 0.15, W, W + 2.8, q), 0.6, alpha(pen.at(T.deep, pen.cam.p(W, 0, q)[2]), 0.3));
  for (let q = z1 - 4; q > c0 && !pen.simple; q -= 9) if (R() < 0.72) person(pen, W + 0.6 + R() * 1.5, q - R() * 5, ROAD + 0.15);
  const top = run(pen, W, ROAD + 0.2, c0, z1), low = run(pen, W, -0.35, c0, z1).reverse(), Z = top[0][2];
  pen.poly([...top, ...low], pen.at(mix(IRON[0], IRON[1], 0.4), Z)), pen.line([...top, ...low], inkW(pen.cam.f / Z) * 0.9, pen.at(T.night, Z), true);
  if (!pen.simple) pen.line(top, 1, pen.at("#f3c9a8", Z)); // the sun catches the kerb
  railing(pen, W, c0, z1, ROAD + 0.2);
  for (let q = z1 - 9; q > c0 && !pen.simple; q -= 19) {
    const a = pen.cam.p(W + 0.3, ROAD, q), b = pen.cam.p(W + 0.3, ROAD + 4.6, q), s = pen.cam.f / a[2], ink = pen.at(T.night, a[2]);
    pen.line([a, b], clamp(s * 0.16, 0.9, 2.2), ink), dot(pen, b, s * 0.42 + 0.8, ink), dot(pen, b, s * 0.42, pen.at("#ffe9b8", a[2]));
    pen.lights.push({ q: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [+(b[0] + u * s * 0.35).toFixed(1), +(b[1] + v * s * 0.35).toFixed(1)]), color: pen.at("#ffe9b8", a[2]) });
  }
}

function railing(pen, x, z0, z1, y) {
  if (pen.simple || z1 <= z0) return;
  const p = (z, h) => pen.cam.p(x, y + h, z), Z = p((z0 + z1) / 2, 0)[2], c = pen.at(T.night, Z);
  for (let z = z1; z >= z0; z -= 2.6) pen.line([p(z, 0), p(z, 1.25)], clamp(scale(pen, x, z) * 0.11, 0.7, 1.4), c);
  pen.line(run(pen, x, y + 0.65, z0, z1), 0.7, alpha(c, 0.8));
  pen.line(run(pen, x, y + 1.25, z0, z1), 2.3, c), pen.line(run(pen, x, y + 1.3, z0, z1), 1, mix(pen.at(IRON[1], Z), T.cream, 0.35));
}

/** Track deck from above: walkways, sleepers over dark air, bright rails. */
function trackDeck(pen, x, z0, z1) {
  const { cam } = pen, y = LINE.y, h = LINE.half, step = 8;
  for (let b = z1; b > z0; b -= step) {
    const a = b - step, Z = cam.p(x, y, (a + b) / 2)[2], A = (c) => pen.at(c, Z), ink = A(T.night), s = cam.f / Z, q = (u0, u1, c, lift = 0) => pen.poly(level(pen, y + lift, x + u0, x + u1, a - 0.15, b), A(c));
    if (pen.simple) {
      q(-h, h, "#8b7466");
      continue;
    }
    q(-h, h, "#33545a");
    const p0 = cam.p(x, y, a), p1 = cam.p(x, y, a + 1), along = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    const pitch = along > 2.6 ? 1 : along > 1.6 ? 1.6 : 2.67, count = Math.round(step / pitch), boards = along > 5 ? 14 : along > 2.6 ? 8 : 4, R = rng(`ties${b.toFixed(0)}`);
    for (let i = 0; i < count; i++) for (const c of [-1, 1]) {
      const z = b - (i * step) / count, u = c * -TRAIN2.x, j = (R() - 0.5) * 0.24, k = R();
      pen.poly([...across(pen, y + 0.12, x + u - 1.5 + j, x + u + 1.5 + j, z - pitch * 0.56), ...across(pen, y + 0.12, x + u - 1.5 + j, x + u + 1.5 + j, z).reverse()], A(k < 0.22 ? "#9c8572" : k < 0.84 ? "#b59a80" : "#d3bc9c"));
    }
    // boarded walkways: outer pair and centre
    for (const [u0, u1] of [[-h, -h + 1.15], [-0.75, 0.75], [h - 1.15, h]]) {
      q(u0, u1, "#d9d3bb", 0.2);
      for (let i = 0; i < boards; i++) pen.line(across(pen, y + 0.2, x + u0, x + u1, b - (i * step) / boards), 0.6, alpha(ink, 0.38));
      for (const u of [u0, u1]) pen.line(run(pen, x + u, y + 0.2, a, b), 0.9, ink);
    }
    for (const c of [-1, 1]) {
      for (const g of [-1, 1]) {
        const l = run(pen, x + c * -TRAIN2.x + (g * TRAIN2.gauge) / 2, y + 0.35, a - 0.15, b);
        pen.line(l.map((p) => [p[0] + s * 0.1, p[1] + s * 0.08]), clamp(s * 0.2, 1, 2.6), ink);
        pen.line(l, clamp(s * 0.12, 0.8, 1.8), A("#f7f4e4"));
      }
      pen.line(run(pen, x + c * 4.05, y + 0.5, a, b), clamp(s * 0.18, 0.9, 2), A("#e0b469")); // covered third rail
    }
  }
}

/** Columns, cross-girders and plate girders over the street, from the bank into the Loop. */
function viaduct(pen, x, z0, z1, hop) {
  const { cam } = pen, y = LINE.y, L = x - LINE.half, bay = 14, Zm = cam.p(x, 0, z0 + 60)[2];
  pen.poly(level(pen, 0.05, x - 9, x + 9, z0, z1), pen.at("#6aa3a9", Zm));
  for (const u of [-9, 9]) pen.line(run(pen, x + u, 0.05, z0, z1), 1, alpha(pen.at(T.night, Zm), 0.6));
  if (!pen.simple) for (let z = z0; z < z1; z += 14) pen.poly(level(pen, 0.08, x - 9, x + 9, z + 3, z + 6.5), alpha(pen.at(T.deep, Zm), 0.35)); // the deck's barred shadow
  const R = rng("under"), bents = [];
  for (let z = z1; z > z0; z -= bay) if (z < hop[0] - 1 || z > hop[1] + 1) bents.push(z);
  for (const z of [...bents, ...hop].sort((a, b) => b - a)) {
    if (!pen.simple && R() < 0.5) car(pen, x - 8.4, z - 8, 0.05, R, false);
    const Z = cam.p(x, 0, z)[2], s = cam.f / Z, ink = pen.at(T.night, Z);
    for (const u of [x + LINE.half - 0.9, L]) beam(pen, u, [z, 0], [z, y - 1.6], 0.8, 0.9), smallBox(pen, u - 0.3, u + 1.2, z - 0.8, z + 0.8, 0, 0.7, "stone");
    // cross-girder with curved knees
    const knee = (c) => [0, 0.25, 0.5, 0.75, 1].map((t) => cam.p(x + c * lerp(4.4, 1.4, t), lerp(5.6, y - 2.4, Math.sin((t * Math.PI) / 2)), z - 0.4));
    for (const c of [1, -1]) pen.line(knee(c), s * 0.4 + 1.3, ink), pen.line(knee(c), s * 0.4, pen.at(IRON[1], Z));
    const F = new Face(pen, [L, y - 2.6, z - 0.45], [x + LINE.half, y - 2.6, z - 0.45], [x + LINE.half, y - 1.2, z - 0.45], [L, y - 1.2, z - 0.45], IRON);
    pen.poly(F.outline(), F.pal.wall), pen.line(F.outline(), inkW(s), ink, true);
  }
  // plate girders with their stiffeners
  for (let b = z1; b > z0; b -= bay / 2) {
    const a = Math.max(z0, b - bay / 2), F = new Face(pen, [L, y - 2, a], [L, y - 2, b], [L, y, b], [L, y, a], IRON);
    pen.poly(F.outline(), F.pal.wall);
    F.rect(F.pal.hi, 0, 1.75, F.w, 2), F.rect(F.pal.lo, 0, 0, F.w, 0.35);
    if (!pen.simple) for (let u = 0; u < F.w; u += 2.33) F.hair(u, 0, u, 1.75, 0.7, F.pal.ink2);
    F.flush();
    pen.line(F.outline(), inkW(F.ppm) * 0.8, F.pal.ink, true);
  }
}

/** The through truss that carries the tracks over the drive; side -1 is ours. */
function hopTruss(pen, x, [z0, z1], side) {
  const n = 6, y = LINE.y, X = x + side * (LINE.half + 0.35) - (side < 0 ? 0.5 : 0), Z = (i) => lerp(z0, z1, i / n), top = (i) => y + (i === 0 || i === n ? 0.4 : 3.7), o = side > 0 ? { k: 0.5 } : {};
  for (let i = n - 1; i >= 0; i--) {
    if (i > 0 && i < n - 1) beam(pen, X, i < n / 2 ? [Z(i), top(i)] : [Z(i), y], i < n / 2 ? [Z(i + 1), y] : [Z(i + 1), top(i + 1)], 0.45, 0.4, o);
    if (i > 0) beam(pen, X, [Z(i), y], [Z(i), top(i)], 0.42, 0.45, o);
    beam(pen, X, [Z(i), top(i)], [Z(i + 1), top(i + 1)], 0.7, 0.6, o);
    beam(pen, X, [Z(i), y - 0.6], [Z(i + 1), y - 0.6], 1.5, 0.5, o);
  }
}

/** Bridge tender's house: limestone, a ring of windows, a low ribbed copper dome. */
function house(pen, x, z) {
  const tier = (r, y0, y1, kind) => {
    const P = chamfer(x - r, x + r, z - r, z + r, r * 0.5);
    P.map((a, i) => [a, P[(i + 1) % P.length]]).forEach(([a, b]) => {
      const nx = b[1] - a[1], nz = -(b[0] - a[0]);
      if (nx * (pen.cam.x - a[0]) + nz * (pen.cam.z - a[1]) <= 0) return;
      const F = new Face(pen, [a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], MAT.lime);
      pen.poly(F.outline(), F.pal.wall);
      if (kind === "stone") for (let v = 0.8; v < F.h - 0.5; v += 0.8) F.hair(0, v, F.w, v, 0.6, F.pal.lo2);
      if (kind !== "band") {
        const lamp = kind === "lamp", n = lamp ? Math.max(1, Math.round(F.w / 1.25)) : F.w > 2.6 ? 3 : 0, m = lamp ? 0.15 : F.w * 0.2, w = (F.w - 2 * m) / (n || 1), v0 = lamp ? 0.7 : F.h * 0.4, v1 = lamp ? F.h - 0.55 : F.h * 0.74;
        for (let i = 0; i < n; i++) {
          const u = m + i * w;
          F.rect(F.pal.ink, u + 0.06, v0 - 0.1, u + w - 0.06, v1 + 0.1);
          F.rect(lamp ? F.pal.lit : i === 1 ? F.pal.warm : F.pal.glass2, u + 0.17, v0, u + w - 0.17, v1);
          if (lamp) F.light(u + 0.17, v0, u + w - 0.17, v1);
        }
      }
      F.rect(F.pal.hi, 0, F.h - 0.4, F.w, F.h), F.rect(F.pal.lo, 0, F.h - 0.6, F.w, F.h - 0.4);
      F.flush();
      if (!pen.simple) pen.inkPoly(F.outline(), inkW(F.ppm) * 1.1, F.pal.ink);
    });
  };
  const drop = pen.cam.near ? pen.cam.fall(z - 4.4) - pen.cam.fall(z) : 0; // its foot reaches down to the pier
  standing(pen, z, () => {
    smallBox(pen, x - 4.4, x + 4.4, z - 4.4, z + 4.4, 0.3 - drop, 0.7, "lime", drop > 1 ? 4 : 0);
    tier(3.7, 0.4, 5, "stone"), tier(4, 5, 5.7, "band"), tier(3.3, 5.7, 8.4, "stone"), tier(3.5, 8.4, 11.3, "lamp");
    spireRoof(pen, chamfer(x - 4.2, x + 4.2, z - 4.2, z + 4.2, 2.1), 11.3, 13, "aqua", { k: 0.62, rib: 0.8 });
    spireRoof(pen, chamfer(x - 2.6, x + 2.6, z - 2.6, z + 2.6, 1.3), 13, 14, "aqua", { k: 0.12, rib: 0.8 });
    const a = pen.cam.p(x, 13.9, z), b = pen.cam.p(x, 15.1, z), s = pen.cam.f / a[2];
    pen.line([a, b], s * 0.2 + 1, pen.at(T.night, a[2])), pen.line([a, b], s * 0.16, pen.at(T.brass, a[2]));
    for (const [r, col] of [[s * 0.3 + 0.8, T.night], [s * 0.3, T.brassLight]]) dot(pen, b, r, pen.at(col, a[2]));
  });
}

/** Where everything stands between the near end and the bank. */
function plan({ z0, z1, leaves = LEAVES }) {
  const far = z1 - 3, near = Math.max(z0, far - leaves), spans = [];
  for (let b = near - PIER; b > z0 + 4; b -= SPAN) spans.push([Math.max(z0, b - SPAN), b]);
  return { far, near, spans, houses: [z1 + 4, near - PIER / 2], hop: [z1 + 24, z1 + 66] };
}
const spread = (o) => ({ x: LINE.x, z0: LINE.z0, z1: LINE.bank, zEnd: LINE.z1, ...o });

/** Shadow of both decks on the river, broken into strokes at its edges by the ripples. */
function shade(pen, x, z0, z1) {
  const { ctx } = pen, R = rng("shade"), c = alpha(T.deep, 0.3);
  ctx.beginPath();
  for (const [y, h] of [[LINE.y, LINE.half], [ROAD, 7]]) {
    const t = (y - WATER) / DROP, dx = t * DIR[0], dz = t * DIR[1];
    for (let z = z1 - dz; z > z0 - 40; z -= 0.8) {
      const j = () => (R() - 0.5) * 2.6 * (R() < 0.15 ? 2.2 : 1), a = pen.cam.p(x - h + dx + j(), WATER, z + dz), b = pen.cam.p(x + h + dx + j(), WATER, z + dz);
      if (a[2] < 60 || a[1] > pen.cam.H + 80) break;
      const d = Math.max(1.2, Math.abs(pen.cam.p(x, WATER, z + dz - 0.8)[1] - pen.cam.p(x, WATER, z + dz)[1])) * (0.62 + R() * 0.2), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      ctx.moveTo(a[0], a[1]), ctx.quadraticCurveTo(m[0], m[1] - d, b[0], b[1]), ctx.quadraticCurveTo(m[0], m[1] + d, a[0], a[1]);
    }
  }
  (ctx.fillStyle = c), ctx.fill();
}

/** Everything that the train runs in front of. z0: near end, z1: the bank, zEnd: far end of the tracks. */
export function lakeStreet(pen, o) {
  const { x, z0, z1, zEnd } = spread(o), P = plan(spread(o)), from = cut(pen, x, z0), { near, far } = P;
  if (!pen.simple) shade(pen, x, from, z1);
  const deck = () => trackDeck(pen, x, from, zEnd);
  if (pen.cam.mirror) deck(); // a reflection shows it from below: the high parts are furthest away
  viaduct(pen, x, z1, zEnd, P.hop);
  hopTruss(pen, x, P.hop, 1);
  smallBox(pen, x - HX - 5, x + 9, far, z1 + 10, WATER, 0.3, "lime", 7);
  if (P.houses[1] > from) house(pen, x + HX, P.houses[1]), smallBox(pen, x - HX - 5, x + HX + 5, near - PIER, near, WATER, 0.3, "lime", 7);
  for (const [a] of P.spans) if (a > Math.max(z0, from)) smallBox(pen, x - 9.5, x + 9, a - 3, a + 3, WATER, -1.4, "lime", 5);
  const panels = (a, b) => 2 * Math.max(1, Math.round((b - a) / 19)), haunch = (t) => lerp(-6.2, -1.5, Math.sin(Math.PI * t) ** 1.6);
  const spans = [[near, far, haunch], [near - PIER, near, () => -0.9], ...P.spans.map(([c, d]) => [c, d, () => -2.1])].filter(([c, d]) => d > from && d > z0);
  const roads = () => spans.forEach(([c, d, low]) => roadway(pen, x, c, d, low, panels(c, d), from));
  if (!pen.cam.mirror) roads();
  for (const [c, d] of spans) truss(pen, x, c, d, panels(c, d), from), pavement(pen, x, c, d, from);
  // the two leaves meet here
  const mid = (near + far) / 2;
  if (mid > from) for (const k of [0.45, -0.45]) beam(pen, x - LINE.half - 0.12, [mid + k, -1.6], [mid + k, LINE.y], 0.6, 0.9);
  pen.cam.mirror ? roads() : deck();
  railing(pen, x + LINE.half, from, zEnd, LINE.y);
}

/** Railing, near truss and bridge houses: these stand between us and the train. */
export function lakeStreetFront(pen, o) {
  const { x, z0, z1, zEnd } = spread(o), P = plan(spread(o)), from = cut(pen, x, z0);
  railing(pen, x - LINE.half, P.hop[1], zEnd, LINE.y);
  hopTruss(pen, x, P.hop, -1);
  railing(pen, x - LINE.half, from, P.hop[0], LINE.y);
  for (const z of P.houses) if (z > from) house(pen, x - HX, z);
}

/** One car with its near end at z. The first one has the cab. */
export function secondCar(pen, z, first = true, x = LINE.x) {
  const { cam } = pen, { width: w, height: h, length, y } = TRAIN2, X = x + TRAIN2.x - w / 2, X2 = X + w, z1 = z + length, k = 0.55, wall = h - 0.65;
  const S = ["#ffffff", "#dcefeb", "#7fb9bd"], P = (u, v, q = z) => cam.p(X + u, y + v, q), Z = P(0, 0)[2], s = cam.f / Z, A = (c) => pen.at(c, Z), ink = A(T.night), lw = inkW(s) * 1.15;
  if (Z < 20) return; // beside or behind us
  // running gear
  pen.poly([P(0.2, -0.4), P(0.2, -0.4, z1), P(0.2, 0.2, z1), P(0.2, 0.2)], ink), pen.poly([P(0.2, -0.4), P(w - 0.2, -0.4), P(w - 0.2, 0.2), P(0.2, 0.2)], ink);
  const F = new Face(pen, [X, y, z], [X, y, z1], [X, y + wall, z1], [X, y + wall, z], S), end = [P(0, 0), P(w, 0), P(w, wall), P(w - k, h), P(k, h), P(0, wall)];
  const slope = [P(0, wall), P(0, wall, z1), P(k, h, z1), P(k, h)], roof = [P(k, h), P(k, h, z1), P(w - k, h, z1), P(w - k, h)];
  for (const q of [F.outline(), end, slope, roof]) pen.line(q, lw * 2, ink, true);
  pen.poly(F.outline(), F.pal.wall);
  F.rect(F.pal.lo2, 0, 0, F.w, 0.4);
  for (const v of [0.75, 1.05, 1.35]) F.hair(0.2, v, F.w - 0.2, v, 0.6, F.pal.lo2);
  F.rect(F.pal.glass, 0.4, 1.7, F.w - 0.4, 3.2);
  for (let i = 0; i < 8; i++) {
    const u = 0.6 + (i * (F.w - 1.2)) / 8, d = (F.w - 1.2) / 8;
    if (i === 2 || i === 5) F.rect(F.pal.wall, u - 0.1, 0.4, u + d + 0.1, 3.35), F.rect(F.pal.warm, u + 0.25, 1.5, u + d - 0.25, 3.05), F.hair(u + d / 2, 0.4, u + d / 2, 3.3, 0.8, F.pal.ink);
    else F.rect(F.pal.lit, u + 0.2, 1.85, u + d - 0.2, 3.05), F.light(u + 0.2, 1.85, u + d - 0.2, 3.05);
  }
  F.flush();
  pen.poly(slope, A("#fffdf0")), pen.poly(roof, A("#dfeae0"));
  if (!pen.simple) {
    for (let q = z + 1; q < z1; q += 1.25) pen.line([P(k, h, q), P(w - k, h, q)], 0.6, alpha(ink, 0.28));
    pen.line([P(k, h), P(k, h, z1)], 0.8, alpha(ink, 0.7)), pen.line([P(0, wall), P(0, wall, z1)], 0.8, alpha(ink, 0.7));
  }
  for (const t of [0.7, 0.24]) smallBox(pen, X + 0.9, X2 - 0.9, z + length * t - 1.5, z + length * t + 1.5, y + h, y + h + 0.45, "stone");
  // the end that faces us
  const quad = (u0, v0, u1, v1, c) => pen.poly([P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)], A(c));
  pen.poly(end, A(first ? "#eaf3e8" : "#5f9aa1"));
  if (first) {
    quad(0, 0, w, 0.45, "#5f9aa1");
    pen.poly([P(0.25, 1.55), P(w - 0.25, 1.55), P(w - 0.25, 3.35), P(w - 0.65, 3.85), P(0.65, 3.85), P(0.25, 3.35)], A(T.night));
    quad(0.42, 1.75, 1.12, 3.1, "#3f8e99"), quad(w - 1.12, 1.75, w - 0.42, 3.1, "#ffe3a3"), quad(0.42, 2.5, 1.12, 3.1, "#a5dad9");
    quad(1.28, 0.45, w - 1.28, 3.2, "#cfe0da"), quad(1.42, 1.85, w - 1.42, 3.05, "#f7dc9c");
    quad(0.95, 3.36, w - 0.95, 3.68, "#f0b75c");
    for (const u of [0.65, w - 0.65]) {
      for (const [r, col] of [[0.72, alpha("#fff0c4", 0.4)], [0.34, ink], [0.25, A("#fff6d8")]]) dot(pen, P(u, 1.02), r * s, col);
      pen.lights.push({ q: [P(u - 0.25, 0.8), P(u + 0.25, 0.8), P(u + 0.25, 1.25), P(u - 0.25, 1.25)].map((p) => [+p[0].toFixed(1), +p[1].toFixed(1)]), color: A("#fff6d8") });
    }
    pen.line([P(1.28, 0.45), P(1.28, 3.2), P(w - 1.28, 3.2), P(w - 1.28, 0.45)], 0.8, ink);
  }
  pen.line(end, lw, ink, true);
}

/** The train alone, front car's nose at z. */
export function secondTrain(pen, z, x = LINE.x) {
  const { cars, length, gap, width } = TRAIN2, X = x + TRAIN2.x, end = z + cars * (length + gap) - gap, d = LINE.half - TRAIN2.x - width / 2 - 0.1, y = LINE.y + 0.4;
  if (pen.cam.p(X, y, z)[2] > 20) pen.poly([...run(pen, X, y, z, end), ...run(pen, X + d, y, z + d * 0.85, end + 2).reverse()], alpha(T.night, 0.38));
  for (let i = cars - 1; i >= 0; i--) secondCar(pen, z + i * (length + gap), i === 0, x);
}
export const PIECES = {
  "lake-street": (pen) => lakeStreet(pen),
  "train-2": (pen) => secondTrain(pen, TRAIN2.start),
  "lake-street-front": (pen) => lakeStreetFront(pen),
};

// The whole line over plain water. k enlarges around the point z on the track, placed at (across, down) of the sheet.
const FLAT = { x: 100, y: 108, z: -250, f: 2700, yaw: -0.1326 }, FALL = { x: 50, y: 80, z: 0, f: 2300, yaw: -0.134, near: { from: 312, knee: 60, a: 0.0075 } };
const view = (lens, k, z, across, down, train, x = LINE.x) => [
  () => ({ name: "lakeStreet", box: [0, 1, 0, 1], parts: [{ poly: [[0, 0], [1, 0], [0, 1]], y0: 0, y1: 1, sign: 1, draw(pen) {
    const { W, H } = pen.cam, c = new Camera({ ...lens, W, H, f: lens.f * k, pcx: 0, hy: 0 }), p = c.p(x, LINE.y, z), b = LINE.bank;
    (c.pcx = W * across - p[0]), (c.hy = H * down - p[1]), (pen.cam = c);
    const l = c.p(-600, 0, b), r = c.p(900, 0, b);
    (pen.ctx.fillStyle = "#4fa9b1"), pen.ctx.fillRect(0, 0, W, H);
    pen.poly([[l[0], -1e4], [r[0], -1e4], r, l], "#a9d6d2"), pen.poly([l, r, c.p(900, WATER, b), c.p(-600, WATER, b)], "#e6dfc0");
    lakeStreet(pen, { x }), secondTrain(pen, train, x), lakeStreetFront(pen, { x });
  } }] }), 440, 150,
];
export const studies = {
  lakeStreet: view(FLAT, 1.25, 150, 0.5, 0.52, 100),
  lakeStreetX2: view(FLAT, 3, 100, 0.5, 0.5, 92),
  lakeStreetBank: view(FLAT, 3, 250, 0.45, 0.5, 236),
  lakeStreetFall: view(FALL, 0.8, 250, 0.5, 0.4, 235, 130),
  lakeStreetFallX2: view(FALL, 1.6, 235, 0.5, 0.45, 225, 130),
};
