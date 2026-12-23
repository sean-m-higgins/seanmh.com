// The Merchandise Mart, lying along the river: one long block, ribbed from end to end.
// As long as it really is, but lower (it would hide the city otherwise).
import { Face, MAT, T, alpha, lerp, mix, rng } from "./core.js";
import { win } from "./facades.js";
import { awning, later } from "./fronts.js";
import { box, chamfer, cover, part, smallBox, spireRoof } from "./massing.js";
import { Roof } from "./roofs.js";

const D = 92, H = 50, BASE = 9, FH = 3.25;
// the river front looks away from the sun, but it is limestone still, lit from the water
const STONE = [...MAT.mart.slice(0, 2), "#a4cac3"];

/** Limestone ribs over a two-storey base, a string course, an arcaded attic, a notched parapet. */
const stone = (o) => ({ type: "none", shadow: o.shadow ?? 0.22, extra: (F) => wall(F, o) });
function wall(F, { cap = 9.4, base = BASE, bay = 2.7, door, river }) {
  const front = river && river[0] * F.n[0] + river[1] * F.n[1] > 0.95;
  const { pal, R } = F, top = F.h - cap, n = Math.max(2, Math.round((F.w - 1.6) / bay)), b = (F.w - 1.6) / n, X = (i) => 0.8 + i * b;
  const floors = Math.max(1, Math.round((top - base) / FH)), fh = (top - 1.8 - base) / floors; // clear of the cornice
  for (let i = 0; i < n; i++) {
    const u0 = X(i) + b * 0.2, u1 = X(i) + b * 0.8;
    F.rect(pal.lo, u0, base, u1, top - 0.5);
    for (let r = 0; r < floors; r++) {
      const v = base + r * fh;
      F.rect(pal.lo2, u0, v + 0.05, u1, v + fh * 0.3);
      F.rect(pal.stain, u0 + b * 0.1, v + fh * 0.07, u1 - b * 0.1, v + fh * 0.25);
      const c = (u0 + u1) / 2, m = v + fh * 0.16; // a cast lozenge in every spandrel
      F.add(pal.lo2, [F.pt(c - b * 0.13, m), F.pt(c, m - fh * 0.07), F.pt(c + b * 0.13, m), F.pt(c, m + fh * 0.07)]);
      win(F, u0 + 0.08, v + fh * 0.32, u1 - 0.08, v + fh * 0.97, { mullion: true });
    }
    // every rib is lit on its left and drops a thin shade on its right
    F.rect(pal.hi, X(i) - b * 0.18, base, X(i) - b * 0.02, top - 0.6, 0.3);
    F.rect(pal.lo2, X(i) + b * 0.14, base, X(i) + b * 0.2, top - 0.6);
  }
  F.flush();
  // base: broad shop windows in bronze frames under a smooth stone band
  if (base > 4) {
    const m = Math.max(1, Math.round(F.w / 6)), w = F.w / m, shades = [];
    F.rect(pal.wall, 0, 0, F.w, base);
    for (let i = 0; i < m; i++) {
      const u0 = (i + 0.13) * w, u1 = (i + 0.87) * w, warm = R() < 0.62;
      F.rect(pal.ink, u0 - 0.2, 0.5, u1 + 0.2, 6.1);
      F.rect(warm ? pal.warm : pal.glass, u0, 0.9, u1, 4);
      F.rect(warm ? pal.lit : pal.glass2, u0, 4.35, u1, 5.8);
      if (warm) F.light(u0, 4.35, u1, 5.8);
      for (let k = 1; k < 4; k++) F.hair(lerp(u0, u1, k / 4), 0.7, lerp(u0, u1, k / 4), 5.8, 1, pal.ink);
      F.rect(pal.hi, u0 - 0.3, 6.1, u1 + 0.3, 6.45, 0.2);
      if (front && !door && i % 3 !== 1) shades.push([u0 - 0.2, u1 + 0.2]);
      for (let k = 0; k < 3; k++) win(F, lerp(u0, u1, (k + 0.18) / 3), 6.9, lerp(u0, u1, (k + 0.82) / 3), 8.1);
    }
    for (const v of [1.7, 3.4, 5.1]) for (let i = 0; i <= m; i++) F.hair(Math.max(0, i * w - w * 0.12), v, Math.min(F.w, i * w + w * 0.12), v, 0.6, pal.lo);
    F.rect(pal.hi, -0.15, base - 0.55, F.w + 0.15, base, 0.4), F.rect(pal.lo2, 0, base - 0.85, F.w, base - 0.55);
    F.flush();
    for (const [a, c] of shades) later(F, () => awning(F, a, c, 6, 1.6, "#2f8089", "#f3ecd2"));
  }
  // attic
  F.rect(pal.wall, 0, top - 0.5, F.w, F.h);
  F.rect(pal.lo, 0, top - 1.7, F.w, top - 0.75), F.rect(pal.lo2, 0, top - 0.75, F.w, top - 0.4), F.rect(pal.hi, -0.15, top - 0.4, F.w + 0.15, top + 0.25, 0.45);
  const m = Math.max(2, Math.round(F.w / 3.1)), w = F.w / m, tall = cap > 7;
  for (let i = 0; i < m; i++) {
    const u0 = (i + 0.24) * w, u1 = (i + 0.76) * w, c = (u0 + u1) / 2, k = (u1 - u0) / 2, a = top + 0.9, s = tall ? 3.5 : 1.6;
    const arch = (g) => [F.pt(u0 - g, a), F.pt(u1 + g, a), ...Array.from({ length: 9 }, (_, q) => F.pt(c + (k + g) * Math.cos((q / 8) * Math.PI), a + s + (k + g) * Math.sin((q / 8) * Math.PI)))];
    F.add(pal.hi, arch(0.28)), F.add(pal.lo2, arch(0.1));
    const lit = R() < F.litP * 1.4;
    F.add(lit ? pal.lit : pal.glass, arch(0));
    F.hair(c, a, c, a + s + k * 0.9, 0.9, lit ? pal.warm : pal.lo), F.hair(u0, a + s * 0.5, u1, a + s * 0.5, 0.9, lit ? pal.warm : pal.lo);
    if (tall) F.rect(pal.lo, c - k * 0.8, top + 6.4, c + k * 0.8, top + 7.5), F.rect(pal.glass, c - k * 0.62, top + 6.55, c + k * 0.62, top + 7.4);
    F.rect(pal.hi, i * w - 0.14, top + 0.4, i * w + 0.14, F.h - 1.2, 0.25);
  }
  F.flush();
  F.rect(pal.lo, 0, F.h - 2, F.w, F.h - 1.55), F.rect(pal.lo2, 0, F.h - 1.55, F.w, F.h - 1.15), F.rect(pal.hi, -0.25, F.h - 1.15, F.w + 0.25, F.h - 0.6, 0.5);
  for (let i = 0; i < m * 2; i++) F.rect(i % 2 ? pal.wall : pal.hi, (i + 0.12) * w * 0.5, F.h - 0.6, (i + 0.88) * w * 0.5, F.h + 0.35, 0.3);
  if (door && front) later(F, () => portal(F));
}

/** The way in: one great arch, three orders deep, in a tall frame with a carved frieze. */
function portal(wall) {
  // lit by its own lanterns, so the way in is easy to find
  const F = new Face(wall.pen, wall.a, wall.b, wall.c, wall.d, MAT.mart, { t: 0.85, seed: "portal", lit: 0 });
  const { pal } = F, c = F.w / 2, o = 0.6;
  cover(F.pen, F.quad(c - 7.6, 0, c + 7.6, 17.2, o));
  const arch = (k, top, col, out = o) => F.add(col, [F.pt(c - k, 0, out), F.pt(c + k, 0, out), ...Array.from({ length: 21 }, (_, i) => F.pt(c + k * Math.cos((i / 20) * Math.PI), top - k + k * Math.sin((i / 20) * Math.PI), out))]);
  F.rect(pal.lo2, c - 7.2, 0, c + 8, 16.2), F.rect(pal.wall, c - 7.2, 0, c + 7.2, 16.4, o), F.flush(), F.pen.line(F.quad(c - 7.2, 0, c + 7.2, 16.4, o), 1.5, pal.ink, true), F.rect(pal.hi, c - 7.6, 16.4, c + 7.6, 17.2, o + 0.4), F.rect(pal.lo2, c - 7.2, 16, c + 7.2, 16.4, o);
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) F.rect(k % 2 ? pal.lo : pal.hi, c + s * (6.1 + k * 0.32) - 0.12, 0.8, c + s * (6.1 + k * 0.32) + 0.12, 13.4, o);
  for (let k = -6; k <= 6; k++) F.rect(pal.lo, c + k * 1.05 - 0.36, 14.1, c + k * 1.05 + 0.36, 15.5, o), F.add(pal.hi, [F.pt(c + k * 1.05 - 0.2, 14.8, o), F.pt(c + k * 1.05, 14.35, o), F.pt(c + k * 1.05 + 0.2, 14.8, o), F.pt(c + k * 1.05, 15.25, o)]);
  for (const [k, top, col] of [[5.3, 13.4, pal.lo2], [5.1, 13.2, pal.hi], [4.7, 12.8, pal.lo2], [4.45, 12.55, pal.hi], [4.05, 12.15, pal.lo2], [3.85, 11.95, pal.wall], [3.55, 11.65, pal.ink], [3.3, 11.3, "#ffe3a3"]]) arch(k, top, col), F.flush();
  F.rect("#f6c377", c - 3.3, 0, c + 3.3, 4.2, o), F.rect(pal.ink, c - 3.3, 4.2, c + 3.3, 4.75, o);
  F.flush();
  for (let k = -3; k <= 3; k++) F.hair(c + k * 0.95, 0, c + k * 0.95, k ? 8 + Math.sqrt(Math.max(0, 10.9 - (k * 0.95) ** 2)) : 11.3, k % 3 ? 0.5 : 1.1, pal.ink, o);
  for (const v of [6.4, 8]) F.hair(c - 3.3, v, c + 3.3, v, 0.8, pal.ink, o);
  F.rect(pal.ink2, c - 1.5, 0, c - 1, 1.7, o), F.rect(pal.ink2, c + 1.6, 0, c + 2.1, 1.75, o);
  F.flush();
  for (const s of [-1, 1]) F.rect(pal.ink, c + s * 5.6 - 0.55, 4.6, c + s * 5.6 + 0.55, 7.2, 1.2), F.flush(), F.rect("#ffe9b0", c + s * 5.6 - 0.35, 4.9, c + s * 5.6 + 0.35, 6.9, 1.2), F.flush();
}

/** a, b: the two ends of the river front, near end first. The ground falls away at the near end; the building stays level. */
export function mart([ax, az], [bx, bz]) {
  const L = Math.hypot(bx - ax, bz - az), U = [(bx - ax) / L, (bz - az) / L], river = [U[1], -U[0]];
  const at = (u, w) => [ax + u * U[0] - w * river[0], az + u * U[1] - w * river[1]], plan = (l) => l.map((q) => at(...q)); // u: along the front, w: into the block
  const wallOf = (o) => stone({ ...o, river });
  const deco = (u, w, y0, y1, k, draw) => part(plan(box(u - k, u + k, w - k, w + k)), y0, y1, "stone", {}, { draw });
  const pavilion = (cu, w0) => {
    const Q = (g) => plan(chamfer(cu - 9 + g, cu + 9 - g, w0 + g, w0 + 18 - g, 3.8 - g * 0.35));
    return [
      part(Q(0), 0, H + 3.4, STONE, wallOf({ cap: 10.8, bay: 3 })),
      part(Q(1.6), H + 3.4, H + 7.4, STONE, wallOf({ cap: 3.9, base: 0, bay: 3 }), { roofMat: "#b9cdbb" }),
      deco(cu, w0 + 9, H + 7.4, H + 9, 6, (pen) => spireRoof(pen, Q(2.2), H + 7.4, H + 10.2, "aqua", { k: 0.3, rib: 1 })),
    ];
  };
  const half = (a, b) => part(plan(box(a, b, 0, D)), 0, H, STONE, wallOf({}), { roofMat: "#a9c9c0" });
  const mid = L / 2, C = (g, c) => plan(chamfer(mid - 15 + g, mid + 15 - g, -2.6 + g, 21 - g, c)), T2 = C(3.6, 2.8), foot = plan(box(0, L, -2.6, D));
  const xs = foot.map((p) => p[0]), zs = foot.map((p) => p[1]);
  return {
    name: "mart", level: true, foot,
    parts: [
      // from the far end to the near one: each piece covers the hidden sides of the last
      ...pavilion(L - 7.7, -1.3),
      half(mid, L),
      deco(L - 20, D / 2, H, H + 1, 9, (pen) => clutter(pen, at, mid + 16, L - 17)),
      part(C(0, 3.8), 0, H + 11, STONE, wallOf({ cap: 8.6, door: true, bay: 2.9 })),
      part(C(2, 3.2), H + 11, H + 17, STONE, wallOf({ cap: 5, base: 0, bay: 2.9 })),
      deco(mid, 9, H + 17, H + 18, 10, (pen) => spireRoof(pen, T2, H + 17, H + 22.5, "aqua", { k: 0.2, rib: 1.1 })),
      deco(mid, -6, 0, 1, 4, (pen) => {
        // the light falls out over the steps
        if (!pen.cam.mirror) for (const [r, d, k] of [[9, 6.6, 0.3], [7.6, 4.8, 0.4], [6.2, 3, 0.5]]) pen.poly([[mid - 5.5, -2.7], [mid + 5.5, -2.7], [mid + r, -2.7 - d], [mid - r, -2.7 - d]].map(([u, w]) => { const q = at(u, w); return pen.cam.p(q[0], 0.05, q[1]); }), alpha("#ffdf9c", k));
      }),
      half(0, mid),
      deco(4, 4, -12, 0, 4, (pen) => plinth(pen, at, L)),
      deco(20, D / 2, H, H + 1, 9, (pen) => clutter(pen, at, 3, mid - 16)),
      ...pavilion(7.7, D - 16.7),
      ...pavilion(7.7, -1.3),
    ],
    box: [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)],
  };
}

/** Where the street drops towards the bridge, the lower level comes into view: coursed stone with lit archways. */
function plinth(pen, at, L) {
  if (pen.cam.mirror || pen.simple) return;
  const ground = ([, z]) => -pen.cam.fall(z);
  const run = (l) => {
    for (let i = 1; i < l.length; i++) {
      const [a, b] = [l[i - 1], l[i]], F = new Face(pen, [a[0], ground(a), a[1]], [b[0], ground(b), b[1]], [b[0], 0.4, b[1]], [a[0], 0.4, a[1]], [MAT.mart[0], MAT.mart[1], "#8db9b7"]);
      const h = -Math.max(ground(a), ground(b));
      pen.poly(F.outline(), F.pal.wall);
      for (let v = 1; v < F.h; v += 1.1) F.hair(0, Math.min(v, F.h), F.w, Math.min(v, F.h), 0.6, F.pal.lo2);
      if (h > 4.5) {
        const c = F.w / 2, k = F.w * 0.33, y = Math.min(6.2, h - 2.4), arch = (g) => [F.pt(c - k - g, 0), F.pt(c + k + g, 0), ...Array.from({ length: 11 }, (_, q) => F.pt(c + (k + g) * Math.cos((q / 10) * Math.PI), y - k * 0.6 + (k * 0.6 + g) * Math.sin((q / 10) * Math.PI)))];
        F.add(F.pal.hi, arch(0.35)), F.flush(), F.add(F.R() < 0.7 ? F.pal.warm : F.pal.glass, arch(0)), F.flush();
        for (const u of [-0.5, 0, 0.5]) F.hair(c + u * k, 0, c + u * k, y - 0.6, 0.9, F.pal.ink);
        F.hair(c - k, y * 0.6, c + k, y * 0.6, 0.9, F.pal.ink);
      }
      F.rect(F.pal.hi, 0, F.h - 0.6, F.w, F.h), F.flush();
      pen.line([F.pt(0, 0), F.pt(F.w, 0)], 1.2, F.pal.ink);
    }
  };
  run(Array.from({ length: 15 }, (_, i) => at(0.02, D - (i * D) / 14)));
  run(Array.from({ length: 10 }, (_, i) => at((i * 45) / 9, 0)));
}

/** The working roof, between u0 and u1: gravel and paved walks, planted beds, sawtooth glass, solar panels, plant rooms, tanks. */
const LEAVES = [["#1b5358", "#3a7f80", "#8dbdb0"], ["#24585a", "#4d8a80", "#b7ceaa"], ["#1f5f66", "#4a97a0", "#a9d8d2"]];
function clutter(pen, at, u0, u1) {
  if (pen.cam.mirror || pen.simple) return;
  const r = new Roof(pen, { x0: at(u0, 0)[0], z0: at(u0, 0)[1], y: H, at: (u, w) => at(u0 + u, w) }), w = u1 - u0, { R } = r;
  r.flat(0.8, w, 1.2, D - 1.2, "#93b3ae");
  for (let k = 0; k < 16; k++) { const u = R() * (w - 9), v = 2 + R() * (D - 14); r.flat(u, u + 3 + R() * 9, v, v + 2 + R() * 8, alpha([T.deep, "#d8e4d4", T.lake][k % 3], 0.16)); }
  // a long bed and a walk behind the parapet, then cross walks between the bays
  for (const [a, b, c, d] of [[1.5, w - 1.5, 7.6, 10.6], ...[0.33, 0.67].map((k) => [w * k - 1.4, w * k + 1.4, 10.6, D - 3]), [1.5, w - 1.5, 46, 48.6]]) r.flat(a, b, c, d, "#dde0c8", 0.06, 0.8);
  for (let u = 2; u < w - 8; u += 9) {
    const kind = LEAVES[Math.floor(R() * 3)];
    r.box(u, u + 7.6, 2.4, 6.4, 0, 0.7, "stone");
    r.put(u + 4, 2.4, () => { for (let q = 0; q < 16; q++) r.plant(u + 0.6 + (q % 8) * 0.9, 5.6 - Math.floor(q / 8) * 2.2, 0.6, 0.6 + R() * 0.6, R() < 0.3 ? 0.3 : 0, kind); });
  }
  const bay = w / 3 - 5, bays = [];
  for (const v of [13, 50]) for (let i = 0; i < 3; i++) bays.push([i * (w / 3) + 3, v]);
  bays.forEach(([u, v], n) => {
    const kind = (n * 2 + (u0 > 60 ? 1 : 0)) % 5;
    if (kind === 0) for (let k = 0; k < 6; k++) // sawtooth glass
      r.put(u, v + k * 5 + 4.4, () => {
        const q = (a, y, c) => r.p(u + a, y, v + k * 5 + c), glass = [q(0, 0, 0), q(bay, 0, 0), q(bay, 2.8, 0.4), q(0, 2.8, 0.4)], back = [q(0, 2.8, 0.4), q(bay, 2.8, 0.4), q(bay, 0, 4.4), q(0, 0, 4.4)];
        pen.poly(back, "#c9d8c6"), pen.line(back, 1, T.night, true), pen.poly(glass, k % 3 === 1 ? "#ffe0a0" : "#5fb0b6"), pen.line(glass, 1, T.night, true);
        for (let j = 1; j < 9; j++) pen.line([q((bay * j) / 9, 0, 0), q((bay * j) / 9, 2.8, 0.4)], 0.7, T.night);
      });
    else if (kind === 1) for (let k = 0; k < 7; k++) // solar panels
      r.put(u, v + k * 4.2 + 2.6, () => {
        const q = [r.p(u, 0.5, v + k * 4.2), r.p(u + bay, 0.5, v + k * 4.2), r.p(u + bay, 1.9, v + k * 4.2 + 2.6), r.p(u, 1.9, v + k * 4.2 + 2.6)];
        pen.poly(q, "#1f5a6c"), pen.line(q, 1, "#cfe6e2", true);
        for (let j = 1; j < 10; j++) pen.line([0, 3].map((e) => [0, 1].map((d) => lerp(q[e][d], q[e === 0 ? 1 : 2][d], j / 10))), 0.6, alpha("#cfe6e2", 0.7));
      });
    else if (kind === 2) { // plant room and cooling towers
      r.box(u, u + bay * 0.55, v + 14, v + 29, 0, 5, "lime", 0, { door: 1 }), r.box(u + bay * 0.1, u + bay * 0.3, v + 18, v + 24, 5, 7.2, "terra", 4);
      for (let k = 0; k < 4; k++) r.box(u + bay * 0.64, u + bay * 0.95, v + k * 7.4, v + k * 7.4 + 5.4, 0, 2.6, "aqua", 6);
      for (let k = 0; k < 2; k++) r.box(u + k * 5, u + k * 5 + 3.6, v + 2, v + 8, 0, 1.7, "steel", 4);
    } else if (kind === 3) { // kitchen garden
      for (let k = 0; k < 5; k++) for (let j = 0; j < 3; j++) {
        const a = u + j * (bay / 3), c = v + k * 5.8, leaf = LEAVES[(k + j) % 3];
        r.box(a, a + bay / 3 - 1.2, c, c + 3.4, 0, 0.7, "tan");
        r.put(a + 1, c, () => { for (let q = 0; q < 9; q++) r.plant(a + 0.5 + (q % 5) * (bay / 17), c + 2.6 - Math.floor(q / 5) * 1.6, 0.6, 0.55 + R() * 0.5, R() < 0.35 ? 0.35 : 0, leaf); });
      }
      r.person(u + bay * 0.3, v + 5, "stoop"), r.person(u + bay * 0.8, v + 11, "stand");
    } else { // roof lights, a lift house, two water tanks of steel
      for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) r.box(u + j * (bay / 3), u + j * (bay / 3) + bay / 4, v + k * 7, v + k * 7 + 4, 0, 1.1, "aqua", 0);
      r.box(u + bay * 0.2, u + bay * 0.5, v + 22, v + 30, 0, 6, "terra", 0, { door: 1 });
      r.box(u + bay * 0.6, u + bay * 0.85, v + 22, v + 28, 0, 3.4, "steel", 6);
    }
  });
  for (let k = 0; k < 5; k++) r.person(w * (0.1 + k * 0.19), 8.6 + R(), k % 2 ? "walk" : "stand");
  r.done();
}

/** Study: seen as it is in the picture, from a little above. */
export const studies = { mart: [(x, z) => mart([x - 74, z - 17], [x + 74, z - 17]), 230, 84] };
