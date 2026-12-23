// The buildings a Chicagoan will look for. Sizes are the real ones, in metres.
// Each takes a centre (x,z) and returns { parts, box:[x0,x1,z0,z1] }.
import { DIR, Face, MAT, T, alpha, clamp, lerp, mix, noise, rng, tone } from "./core.js";
import { paint } from "./facades.js";
import { box, chamfer, drum, mast, part, ring, smallBox, spireRoof } from "./massing.js";
import { tree } from "./street.js";

export { marina } from "./marina.js";

const SUNX = -DIR[0], SUNZ = -DIR[1];
const lightAt = (a) => clamp(Math.cos(a) * SUNX + Math.sin(a) * SUNZ);
const deco = (x, z, y0, y1, r, draw, mat = "stone") => part(box(x - r, x + r, z - r, z + r), y0, y1, mat, {}, { draw });
const fit = (len, unit) => {
  const n = Math.max(1, Math.round(len / unit));
  return [n, len / n];
};

/* ---- drawing helpers shared by these towers ---- */

/** A sash window: dark glass, sometimes a blind, sometimes a lamp. */
function sash(F, u0, v0, u1, v1, o = {}) {
  const { pal, R } = F, w = (u1 - u0) * F.upx, h = (v1 - v0) * F.ppm, r = R(), q = R(), bar = 1 / F.ppm, side = Math.min(1 / F.upx, (u1 - u0) * 0.2);
  if (r < F.litP * (o.lit ?? 1) && w * h > 6) {
    if (w > 3) F.rect(pal.lo2, u0 - bar, v0 - bar, u1 + bar, v1 + bar); // a frame, so lamps show on pale walls
    F.rect(pal.lit, u0, v0, u1, v1);
    F.light(u0, v0, u1, v1);
    return;
  }
  F.rect(o.glass ? (q < 0.3 ? o.glass[1] : o.glass[0]) : q < 0.3 ? pal.glass2 : pal.glass, u0, v0, u1, v1);
  if (w < 4 || h < 6) return;
  if (q > 0.72) F.rect(pal.blind, u0, lerp(v0, v1, q > 0.9 ? 0.45 : 0.7), u1, v1);
  F.rect(pal.ink, u0, v1 - bar, u1, v1);
  F.rect(pal.ink, u0, v0, u0 + side * 0.8, v1);
  if (h > 8) F.hair(u0 + side, (v0 + v1) / 2, u1, (v0 + v1) / 2, clamp(F.ppm * 0.12, 0.6, 1.4), pal.lo);
  if (w > 9) F.hair((u0 + u1) / 2, v0, (u0 + u1) / 2, v1, clamp(F.ppm * 0.1, 0.6, 1.2), pal.lo);
  if (o.sill !== false) F.rect(pal.hi, u0 - side * 0.6, v0 - bar, u1 + side * 0.6, v0);
}
const archTop = (F, u0, u1, v, rise, point, out = 0) => {
  const mid = (u0 + u1) / 2, k = (u1 - u0) / 2, pts = [];
  for (let i = 0; i <= 12; i++) {
    const a = (i / 12) * Math.PI, up = point ? 1 - Math.abs(Math.cos(a)) ** 1.7 : Math.sin(a);
    pts.push(F.pt(mid + k * Math.cos(a), v + rise * up, out));
  }
  return pts;
};
/** An opening with a round or pointed head. */
const arched = (F, color, u0, v0, u1, v1, rise, point) => F.add(color, [F.pt(u0, v0), F.pt(u1, v0), ...archTop(F, u0, u1, v1, rise, point)]);

/** Windows sunk between continuous piers; low sun catches one side of each pier. */
function piers(F, v0, v1, o) {
  const { pal } = F, u0 = o.u0 ?? 0, [m, bay] = fit((o.u1 ?? F.w) - u0, o.bay), [n, fh] = fit(v1 - v0, o.fh ?? 3.8), gap = bay * (1 - (o.pw ?? 0.4)), sunk = o.sunk ?? pal.lo2;
  const rise = o.arch ? gap * (o.point ? 0.8 : 0.5) : 0, px = 1 / F.upx;
  for (let c = 0; c < m; c++) {
    const a = u0 + c * bay + (bay - gap) / 2, b = a + gap;
    if (rise) arched(F, sunk, a, v0, b, v1 - rise, rise, o.point);
    else F.rect(sunk, a, v0, b, v1);
  }
  F.flush();
  for (let c = 0; c < m; c++) {
    const a = u0 + c * bay + (bay - gap) / 2, b = a + gap;
    for (let r = 0; r < n; r++) {
      const lo = v0 + (r + 0.3) * fh, hi = v0 + (r + 0.9) * fh;
      if (rise && r === n - 1) arched(F, pal.glass, a, lo, b, v1 - rise - 0.25, rise * 0.9, o.point);
      else for (let k = 0; k < (o.per ?? 1); k++) {
        const w = gap / (o.per ?? 1);
        sash(F, a + k * w + (k ? 0.14 : 0), lo, a + (k + 1) * w, hi, { sill: false, lit: o.lit, glass: o.glass });
      }
    }
    if (bay * F.upx > 5) {
      F.rect(pal.ink, a, v0, a + Math.min(px, gap * 0.16), v1 - rise);
      F.rect(pal.hi, b, v0, b + Math.min(px * 1.3, (bay - gap) * 0.35), v1);
    }
  }
}
/** Separate windows in a flat wall, with fine courses between floors. */
function windows(F, v0, v1, o) {
  const u0 = o.u0 ?? 0, [m, bay] = fit((o.u1 ?? F.w) - u0, o.bay), [n, fh] = fit(v1 - v0, o.fh ?? 3.75), per = o.per ?? 1, w = (bay * (o.ww ?? 0.46)) / per;
  for (let c = 0; c < m; c++) for (let r = 0; r < n; r++) for (let k = 0; k < per; k++) {
    const a = u0 + (c + 0.5) * bay + (k - per / 2) * (w + 0.3) + 0.15;
    sash(F, a, v0 + (r + 0.2) * fh, a + w, v0 + (r + 0.82) * fh, o);
  }
  if (fh * F.ppm > 9) for (let r = 1; r < n; r++) F.hair(0, v0 + r * fh, F.w, v0 + r * fh, 0.7, F.pal.stain);
}
/** A projecting course: lit top, shaded soffit. */
function course(F, v, size = 0.8, out = 0.4) {
  F.rect(F.pal.lo2, 0, v - size * 0.7, F.w, v);
  F.rect(F.pal.wall, 0, v, F.w, v + size, out);
  F.rect(F.pal.hi, 0, v + size * 0.55, F.w, v + size, out);
}
/** Crowning cornice, mitred at the corners (mitre 1 for square plans, 0.41 for octagons). */
function cornice(F, size, mitre = 1) {
  const { pal } = F, h = F.h, out = size * 0.6, e = out * mitre, low = h - size, w = clamp(F.ppm * 0.15, 0.5, 1.6);
  F.flush();
  F.rect(pal.lo2, 0, h - size * 1.7, F.w, low), F.flush();
  F.rect(pal.wall, -e, low, F.w + e, h, out), F.flush();
  if (F.ppm > 3) {
    const [m, b] = fit(F.w, 1.3);
    for (let i = 0; i < m; i++) F.rect(pal.lo2, (i + 0.28) * b, low, (i + 0.7) * b, low + size * 0.38, out);
  }
  F.rect(pal.hi, -e, h - size * 0.35, F.w + e, h, out), F.flush();
  F.pen.line([F.pt(-e, h, out), F.pt(-e, low, out), F.pt(F.w + e, low, out), F.pt(F.w + e, h, out)], w, pal.ink);
}
/** Metal and glass: dark panes in floors and bays, louvred plant floors, lamps in runs. */
function curtain(F, H, o) {
  const { pal, R } = F, [n, fh] = fit(H, o.fh), [m, bay] = fit(F.w, o.bay), dense = bay * F.upx, tall = fh * F.ppm;
  F.rect(pal.glass, 0, 0, F.w, H);
  // broad pools of reflected sky, broken floor by floor
  const pool = noise(o.seed ?? 5), side = F.n[0] * 7;
  const plant = (y) => (o.plant ?? []).some(([a, b]) => y + fh * 0.5 > a && y + fh * 0.5 < b);
  for (let r = 0; r < n; r++) {
    const v = r * fh;
    if (plant(v)) continue;
    for (let c = 0; c < m; ) {
      const e = Math.min(m, c + 1 + Math.floor(R() * 5)), k = pool(c * bay * 0.045 + side, v * 0.017), q = R(), L = Math.min(e, c + 3);
      if (q < F.litP * 0.62) F.rect(pal.lit, c * bay, v + fh * 0.3, L * bay, v + fh * 0.88), F.light(c * bay, v + fh * 0.3, L * bay, v + fh * 0.88);
      else if (k > 0.6) F.rect(alpha(pal.wall, 0.75), c * bay, v, e * bay, v + fh);
      else if (k > 0.42 || q > 0.9) F.rect(pal.glass2, c * bay, v, e * bay, v + fh);
      c = e;
    }
  }
  F.flush();
  for (let r = 0; r < n; r++) {
    F.rect(tall > 5 ? pal.wall : pal.glass2, 0, r * fh, F.w, (r + 0.26) * fh);
    if (tall > 9.5) F.rect(pal.ink, 0, (r + 0.93) * fh, F.w, (r + 1) * fh);
  }
  F.flush();
  const step = dense > 3 ? 1 : Math.ceil(3 / dense);
  for (let c = 0; c <= m; c += step) F.hair(c * bay, 0, c * bay, H, clamp(F.ppm * 0.14, 0.5, 1.2), alpha(pal.hi, dense > 5 ? 0.42 : 0.26));
  for (const [a, b] of o.plant ?? []) {
    if (a >= H) continue;
    const top = Math.min(b, H);
    F.flush();
    F.rect(pal.ink, 0, a, F.w, top);
    for (let c = 0; c <= m; c += Math.max(step, dense > 5 ? 1 : 2)) F.hair(c * bay, a, c * bay, top, 0.7, pal.lo2);
    F.rect(pal.wall, 0, a - 0.5, F.w, a), F.rect(pal.wall, 0, top - 0.4, F.w, top);
  }
  F.flush();
}

/** Something turned on a lathe: urns, cupolas, masts, a statue. Profile is [radius, height] in metres. */
function lathe(pen, x, y, z, profile, mat = "white", o = {}) {
  const p = pen.cam.p(x, y, z), s = pen.cam.f / p[2], M = MAT[mat] ?? mat, c = pen.ctx, dim = o.dim ?? 1, up = pen.cam.mirror ? -s : s;
  const widest = Math.max(...profile.map((q) => q[0])) * s, L = profile.map(([r, h]) => [p[0] - r * s, p[1] - h * up]), Q = profile.map(([r, h]) => [p[0] + r * s, p[1] - h * up]).reverse();
  let fill = pen.at(tone(M, 0.6 * dim), p[2]);
  if (widest > 1.2) {
    fill = c.createLinearGradient(p[0] - widest, 0, p[0] + widest, 0);
    for (const [k, t] of [[0, 0.75], [0.3, 0.95], [0.62, 0.42], [1, 0.05]]) fill.addColorStop(k, pen.at(tone(M, t * dim), p[2]));
  }
  pen.poly([...L, ...Q], fill);
  if (pen.simple) return;
  const ink = pen.at(T.night, p[2]);
  pen.line([...L, ...Q], clamp(s * 0.14, 0.5, 1.8), ink, true);
  if (o.rings && s > 2.5) for (const h of o.rings) {
    let i = 1;
    while (i < profile.length - 1 && profile[i][1] < h) i++;
    const [a, b] = [profile[i - 1], profile[i]], r = lerp(a[0], b[0], clamp((h - a[1]) / (b[1] - a[1] || 1)));
    pen.line([[p[0] - r * s, p[1] - h * up], [p[0] + r * s, p[1] - h * up]], clamp(s * 0.1, 0.5, 1.2), alpha(ink, 0.6));
  }
}
const URN = [[0.5, 0], [0.5, 0.5], [0.28, 0.6], [0.28, 0.9], [0.55, 1.25], [0.5, 1.6], [0.22, 1.85], [0.3, 2.1], [0, 2.5]];
const scaled = (P, k, w = k) => P.map(([r, h]) => [r * w, h * k]);
const obelisk = (h, r) => [[r, 0], [r, h * 0.3], [r * 1.25, h * 0.32], [r * 1.25, h * 0.36], [r * 0.7, h * 0.4], [r * 0.3, h * 0.86], [r * 0.5, h * 0.9], [r * 0.4, h * 0.95], [0, h]];
const toUs = (pen) => (p, q) => pen.cam.p(q[0], 0, q[1])[2] - pen.cam.p(p[0], 0, p[1])[2];
/** Parapet balustrade along a line in plan, an urn on each post. */
function balustrade(pen, path, y, mat, o = {}) {
  const h = o.h ?? 1.3, every = o.every ?? 4.6;
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]], len = Math.hypot(b[0] - a[0], b[1] - a[1]), [n, d] = fit(len, every);
    const F = new Face(pen, [a[0], y, a[1]], [b[0], y, b[1]], [b[0], y + h, b[1]], [a[0], y + h, a[1]], MAT[mat]);
    F.rect(F.pal.lo2, 0, 0.2, F.w, h - 0.25);
    const [m, g] = fit(F.w, 0.62);
    if (g * F.upx > 2.4) for (let k = 0; k < m; k++) F.rect(F.pal.wall, (k + 0.22) * g, 0.2, (k + 0.78) * g, h - 0.25);
    F.rect(F.pal.wall, 0, 0, F.w, 0.25), F.rect(F.pal.hi, 0, h - 0.3, F.w, h);
    F.flush();
    pen.line([F.pt(0, h), F.pt(F.w, h)], clamp(F.ppm * 0.16, 0.5, 1.5), F.pal.ink);
    const posts = Array.from({ length: n + 1 }, (_, k) => [lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)]).sort(toUs(pen));
    for (const q of posts) lathe(pen, q[0], y, q[1], [[0.55, 0], [0.55, h + 0.2], ...scaled(URN, o.urn ?? 1).map(([r, v]) => [r, v + h + 0.2])], mat, { dim: 0.45 + F.t * 0.6 });
  }
}
/** Small solid drawn at once, for crowns built inside a draw(). */
function drawLocal(pen, parts) {
  for (const q of parts) {
    const { cam } = pen;
    q.poly.map((a, i) => [a, q.poly[(i + 1) % q.poly.length]]).sort((p, r) => cam.p(r[0][0], 0, r[0][1])[2] + cam.p(r[1][0], 0, r[1][1])[2] - cam.p(p[0][0], 0, p[0][1])[2] - cam.p(p[1][0], 0, p[1][1])[2]).forEach(([a, b]) => {
      const nx = (b[1] - a[1]) * q.sign, nz = -(b[0] - a[0]) * q.sign;
      if (nx * (cam.x - a[0]) + nz * (cam.z - a[1]) <= 0) return;
      paint(new Face(pen, [a[0], q.y0, a[1]], [b[0], q.y0, b[1]], [b[0], q.y1, b[1]], [a[0], q.y1, a[1]], MAT[q.mat] ?? q.mat), { shadow: 0, ...q.spec }, q);
    });
  }
}

/* Willis Tower: nine 23 m tubes that stop at floors 50, 66, 90 and 108. */
export function willis(x, z) {
  const s = 22.9, H = [[205, 368, 270], [442, 442, 368], [270, 368, 205]]; // [west..east] for each of north, middle, south
  const plant = [[118, 130], [255, 264], [356, 366], [426, 440]], parts = [];
  for (const j of [2, 1, 0])
    for (const i of [0, 2, 1]) {
      const h = H[i][j], x0 = x + (i - 1.5) * s, z0 = z + (j - 1.5) * s;
      parts.push(part(box(x0, x0 + s, z0, z0 + s), 0, h, "black", {
        type: "none", lit: 0.05,
        extra(F) {
          curtain(F, h, { fh: 3.92, bay: 1.53, plant, seed: 11 });
          // five column bays to a tube, and a firmer seam where two tubes meet
          for (let k = 1; k < 5; k++) F.hair((k * F.w) / 5, 0, (k * F.w) / 5, h, clamp(F.ppm * 0.28, 0.7, 1.8), F.pal.lo);
          for (const u of [0.35, F.w - 0.35]) F.hair(u, 0, u, h, clamp(F.ppm * 0.4, 0.8, 2.4), F.pal.hi);
          F.rect(F.pal.wall, 0, h - 1.6, F.w, h);
        },
      }));
    }
  const cx = x, cz = z - s / 2;
  parts.push(deco(cx, cz, 442, 443, 10, (pen) => {
    smallBox(pen, cx - 9.5, cx + 9.5, cz - 5, cz + 5, 442, 444.6, "steel");
    for (const [d, h] of [[-10.4, 453], [-3.4, 457], [2.6, 451], [10.6, 456]]) mast(pen, cx + d, cz, 442, h, 0.3);
    // stacked white cylinders, then a needle in three steps
    for (const [d, tip] of [[-7.4, 527], [7.4, 521]])
      lathe(pen, cx + d, 442, cz, [[2.1, 0], [2.1, 13], [1.75, 13.4], [1.75, 21], [1.05, 21.8], [1, 42], [0.62, 42.8], [0.55, 62], [0.26, 63], [0.12, tip - 442]], "terra", { rings: [4.4, 8.8, 13.2, 17.2, 28, 35, 42, 52, 62] });
  }));
  return { name: "willis", parts, box: [x - 35, x + 35, z - 35, z + 35] };
}

/* Former John Hancock Center: tapering shaft, five and a half X braces, two masts. */
export function hancock(x, z) {
  const W0 = 40, W1 = 24.5, D0 = 25, D1 = 15.5, H = 344;
  const poly = box(x - W0, x + W0, z - D0, z + D0), top = box(x - W1, x + W1, z - D1, z + D1);
  const tiers = [8, 73, 132, 194, 255, 313, 334];
  const spec = {
    type: "none", lit: 0.02,
    extra(F) {
      const { pen, pal, R } = F, fh = 3.5, n = 94, cols = F.w > 60 ? 6 : 4, c = pen.ctx, at = (s, y) => F.pt(s * F.w, y);
      // floors: glass between flat spandrels, the window heads in shade
      F.rect(pal.glass, 0, 0, F.w, 334);
      const pool = noise(23);
      for (let f = 0; f < n; f++) {
        const v = f * fh + 6;
        if (v > 332) break;
        for (let k = 0; k < cols * 3; k++) {
          const a = (k / (cols * 3)) * F.w, b = ((k + 1) / (cols * 3)) * F.w, q = R(), g = pool(k * 0.22 + F.n[0] * 5, f * 0.07);
          if (q < 0.022) F.rect(pal.lit, a + 0.4, v + 1.1, b - 0.4, v + 3), F.light(a + 0.4, v + 1.1, b - 0.4, v + 3);
          else if (g > 0.6 || q > 0.94) F.rect(pal.glass2, a, v + 1, b, v + fh);
        }
        F.rect(pal.wall, 0, v, F.w, v + 1.05);
      }
      F.rect(pal.glass2, 0, 0, F.w, 7);
      F.flush();
      // steel, clipped to the wall: columns lean in with the taper, then ties, then braces
      c.save();
      pen.path(F.outline());
      c.clip();
      const beam = (p, q, w) => {
        const s = w * 0.5;
        c.lineCap = "butt";
        for (const [d, k, col] of [[1, 0.9, pal.ink], [0, 1, pal.hi], [0.5, 0.36, pal.wall]]) {
          c.beginPath(), c.moveTo(p[0], p[1] + d * s), c.lineTo(q[0], q[1] + d * s);
          (c.lineWidth = w * k), (c.strokeStyle = col), c.stroke();
        }
      };
      const w = clamp(F.ppm * 2.1, 1.8, 9);
      for (let k = 1; k < cols; k++) pen.line([at(k / cols, 0), at(k / cols, 334)], w * 0.42, pal.lo), pen.line([at(k / cols, 0), at(k / cols, 334)], w * 0.16, pal.hi);
      for (let i = 0; i < tiers.length - 1; i++) {
        const a = tiers[i], b = tiers[i + 1], half = i === 5;
        for (const [p, q] of half ? [[[0, a], [0.5, b]], [[1, a], [0.5, b]]] : [[[0, a], [1, b]], [[1, a], [0, b]]]) beam(at(...p), at(...q), w);
      }
      for (const v of tiers) beam(at(0, v), at(1, v), w * 0.9);
      for (const u of [0.006, 0.994]) pen.line([at(u, 0), at(u, H)], w * 1.1, pal.lo), pen.line([at(u, 0), at(u, H)], w * 0.5, pal.hi);
      c.restore();
      // plant floors behind louvres, under a pale cap
      F.rect(pal.ink, 0, 334, F.w, 341);
      for (let k = 1; k < cols * 6; k++) F.hair((k / (cols * 6)) * F.w, 334, (k / (cols * 6)) * F.w, 341, 0.7, k % 6 ? pal.lo2 : pal.wall);
      F.rect(pal.hi, 0, 341, F.w, 344);
    },
  };
  return {
    name: "hancock",
    parts: [
      part(poly, 0, H, "black", spec, { top }),
      deco(x, z, H, H + 1, 14, (pen) => {
        smallBox(pen, x - 17, x + 17, z - 8, z + 8, H, H + 5.5, "steel", 4);
        smallBox(pen, x - 7, x + 7, z - 6, z + 6, H + 5.5, H + 9, "steel");
        for (const [d, h] of [[-19, 8], [-5, 14], [5.5, 13], [19, 8]]) mast(pen, x + d, z, H + 2, H + h + 2, 0.25);
        for (const [d, tip] of [[-13, 457], [13, 449]])
          lathe(pen, x + d, H + 1, z, [[2.6, 0], [2.6, 20], [2.1, 20.5], [1.3, 23], [1.2, 48], [0.75, 49], [0.68, 74], [0.3, 75], [0.12, tip - H - 1]], "terra", { rings: [5, 10, 15, 20, 31, 40, 48, 61, 74] });
      }),
    ],
    box: [x - W0, x + W0, z - D0, z + D0],
  };
}

/* Wrigley Building: white terracotta block, clock tower, and the annex behind. */
export function wrigley(x, z) {
  const W = 21, D = 24, H = 62;
  // tall ground floor, eleven plain floors, then two courses framing an ornate attic
  const block = (h) => ({
    type: "none", lit: 0.05, shadow: 0.45,
    extra(F) {
      const { pal } = F, [m, bay] = fit(F.w, 3.9), attic = h - 11.5;
      F.rect(pal.lo, 0, 0, F.w, 9);
      for (let c = 0; c < m; c++) {
        const a = (c + 0.16) * bay, b = (c + 0.84) * bay, warm = F.R() < 0.45;
        arched(F, pal.ink, a - 0.12, 0, b + 0.12, 5.3, (b - a) * 0.52), F.flush();
        arched(F, warm ? pal.warm : pal.glass, a + 0.15, 0, b, 5.2, (b - a) * 0.46);
        F.hair((a + b) / 2, 0, (a + b) / 2, 6.4, 0.8, warm ? pal.lo2 : pal.lo), F.hair(a, 3, b, 3, 0.8, warm ? pal.lo2 : pal.lo);
      }
      windows(F, 9.6, attic, { bay, ww: 0.42 });
      // a slim pilaster between each pair of windows, fluted by one shadow
      for (let c = 0; c <= m; c++) {
        const u = c * bay;
        F.rect(pal.hi, u - 0.34, 9.6, u + 0.1, attic, 0.2), F.rect(pal.lo, u + 0.1, 9.6, u + 0.34, attic, 0.1);
      }
      for (let c = 0; c < m; c++) {
        const mid = (c + 0.5) * bay, k = bay * 0.27;
        arched(F, pal.lo2, mid - k - 0.25, attic + 1.1, mid + k + 0.25, attic + 6, k * 0.9), F.flush();
        F.rect(pal.glass, mid - k, attic + 1.2, mid + k, attic + 3.3);
        arched(F, pal.glass, mid - k, attic + 4, mid + k, attic + 6, k * 0.8);
        F.rect(pal.hi, mid - k, attic + 3.35, mid + k, attic + 3.95);
        F.hair(mid, attic + 1.2, mid, attic + 6.5, 0.7, pal.lo);
        F.rect(pal.wall, c * bay - 0.45, attic + 1, c * bay + 0.45, attic + 7.6, 0.4), F.rect(pal.lo, c * bay + 0.2, attic + 1, c * bay + 0.45, attic + 7.6, 0.4);
        for (const d of [-0.9, 0, 0.9]) F.rect(pal.lo, mid + d - 0.26, attic + 8.7, mid + d + 0.26, attic + 9.4); // swags
      }
      course(F, 9, 0.7), course(F, attic, 0.9), course(F, attic + 7.6, 0.6), cornice(F, 1.5);
    },
  });
  const tw = 8.6, tz = z - D + 8.4; // tower stands flush with the front
  const T1 = box(x - tw, x + tw, tz - tw, tz + tw), T2 = box(x - 7.4, x + 7.4, tz - 7.4, tz + 7.4);
  // solid corners, three tall slots of windows between them
  const shaft = {
    type: "none", lit: 0.07, shadow: 0,
    extra(F) {
      const { pal } = F, k = 3.1;
      piers(F, 1, F.h - 3.4, { u0: k, u1: F.w - k, bay: (F.w - 2 * k) / 3, pw: 0.42, fh: 3.7, arch: true, sunk: pal.lo });
      for (const u of [0, F.w - k]) {
        F.rect(pal.hi, u + 0.35, 0, u + 0.8, F.h - 2.6, 0.2), F.rect(pal.lo, u + k - 0.8, 0, u + k - 0.45, F.h - 2.6, 0.1);
        for (let r = 0; r < 7; r++) sash(F, u + k / 2 - 0.45, 1.9 + r * 3.7, u + k / 2 + 0.45, 3.9 + r * 3.7);
      }
      course(F, F.h - 2.8, 0.6), cornice(F, 1);
    },
  };
  const clock = {
    type: "none", shadow: 0,
    extra(F) {
      const { pen, pal } = F, mid = F.w / 2, cy = F.h * 0.445, r = 3.2, thin = clamp(F.ppm * 0.14, 0.5, 1.6);
      const disc = (k, dx = 0, dy = 0) => Array.from({ length: 48 }, (_, i) => F.pt(mid + dx + k * r * Math.cos((i / 24) * Math.PI), cy + dy + k * r * Math.sin((i / 24) * Math.PI), 0.3));
      // coupled pilasters at the corners, a round-headed frame about the dial
      for (const u of [0.5, 1.9, F.w - 2.8, F.w - 1.4]) F.rect(pal.hi, u, 0.6, u + 0.55, F.h - 1.9, 0.2), F.rect(pal.lo, u + 0.55, 0.6, u + 0.9, F.h - 1.9, 0.1);
      F.rect(pal.lo, 3.4, 0.5, F.w - 3.4, 1.1);
      F.flush();
      pen.poly(disc(1.2, 0.18, -0.25), pal.lo2);
      pen.poly(disc(1.2), pal.wall);
      pen.line(disc(1.2), thin * 1.3, pal.ink, true);
      pen.poly(disc(1.05), pal.lo2);
      pen.poly(disc(1), pen.at(F.t > 0.3 ? "#fff3cf" : "#e8dcb4", F.Z));
      pen.line(disc(1), thin, pal.ink, true);
      if (F.ppm > 3) pen.line(disc(0.68), thin * 0.6, alpha(pal.ink, 0.45), true);
      const spoke = (a, k0, k1, w) => pen.line([k0, k1].map((k) => F.pt(mid + Math.sin(a) * r * k, cy + Math.cos(a) * r * k, 0.3)), w, pal.ink);
      for (let i = 0; i < 12; i++) spoke((i / 6) * Math.PI, 0.76, 0.93, clamp(F.ppm * (i % 3 ? 0.14 : 0.26), 0.6, 3));
      spoke(3.95, -0.1, 0.52, clamp(F.ppm * 0.32, 1, 3.4));
      spoke(1.0, -0.14, 0.84, clamp(F.ppm * 0.2, 0.8, 2.2));
      pen.poly(disc(0.07), pal.ink);
      for (const u of [3.5, F.w - 3.5]) for (const v of [F.h - 3, 1.9]) F.rect(pal.lo, u - 0.35, v - 0.35, u + 0.35, v + 0.35);
      cornice(F, 1.2);
    },
  };
  // open tempietto: slender columns, dark between them, a round head to each opening
  const lantern = (n, mitre = 0.41) => ({
    type: "none", shadow: 0,
    extra(F) {
      const { pal } = F, [m, b] = fit(F.w - 0.8, F.w / n);
      for (let c = 0; c < m; c++) {
        const a = 0.4 + (c + 0.16) * b, e = 0.4 + (c + 0.84) * b;
        arched(F, pal.lo2, a - 0.12, 0.9, e + 0.12, F.h - 2.5, (e - a) * 0.55), F.flush(), arched(F, F.R() < 0.4 ? pal.warm : pal.glass, a, 0.9, e, F.h - 2.6, (e - a) * 0.5);
      }
      for (const u of [0, F.w - 0.55]) F.rect(pal.hi, u, 0, u + 0.3, F.h - 1), F.rect(pal.lo, u + 0.3, 0, u + 0.55, F.h - 1);
      cornice(F, 0.7, mitre);
    },
  });
  const crownAt = (pts, y, h, r) => (pen) => [...pts].sort(toUs(pen)).forEach(([a, b]) => lathe(pen, a, y, b, obelisk(h, r)));
  const parts = [
    // annex to the north, with its own small ornate crown
    part(box(x - 19, x + 22, z + D + 7, z + D + 38), 0, 66, "white", block(66)),
    deco(x, z + D + 20, 66, 67, 20, (pen) => balustrade(pen, [[x - 19, z + D + 7], [x + 22, z + D + 7], [x + 22, z + D + 38]], 66, "white", { every: 5.2 })),
    part(box(x - 6, x + 6, z + D + 10, z + D + 22), 66, 76, "white", lantern(2, 1)),
    deco(x, z + D + 16, 76, 77, 5, (pen) => {
      crownAt([[x - 5.6, z + D + 21.6], [x + 5.6, z + D + 21.6], [x - 5.6, z + D + 10.4], [x + 5.6, z + D + 10.4]], 76, 4.6, 0.55)(pen);
      spireRoof(pen, ring(x, z + D + 16, 5, 8, 0.4), 76, 84, "white", { rib: 3 });
      lathe(pen, x, 82.6, z + D + 16, obelisk(5, 0.7));
    }),
    part([[x - W + 3, z - D], [x + W, z - D], [x + W, z + D], [x - W - 3, z + D]], 0, H, "white", block(H)),
    deco(x, z, H, H + 1, W, (pen) => balustrade(pen, [[x - W + 3, z - D], [x + W, z - D], [x + W, z + D]], H, "white")),
    part(T1, H, 93, "white", shaft),
    part(T1, 93, 103.5, "white", clock),
    deco(x, tz, 103.5, 104, tw, (pen) => {
      const c = [[x - tw, tz + tw], [x + tw, tz + tw], [x - tw, tz - tw], [x + tw, tz - tw]].map(([a, b]) => [lerp(x, a, 0.93), lerp(tz, b, 0.93)]);
      crownAt(c.slice(0, 2), 103.6, 7.4, 0.75)(pen);
      drawLocal(pen, [part(T2, 103.6, 106.4, "white", { type: "none", extra: (F) => cornice(F, 0.6) })]);
      balustrade(pen, [c[0], c[2], c[3], c[1]], 103.6, "white", { every: 3.9, urn: 0.7, h: 1.1 });
      crownAt(c.slice(2), 103.6, 7.4, 0.75)(pen);
    }),
    part(ring(x, tz, 6.1, 8, Math.PI / 8), 106.4, 115, "white", lantern(1)),
    deco(x, tz, 115, 115.1, 6, crownAt(ring(x, tz, 5.8, 8, Math.PI / 8), 115, 3.8, 0.42)),
    part(ring(x, tz, 3.9, 8, Math.PI / 8), 115.2, 122, "white", lantern(1)),
    // a bell-shaped cap drawn out into the spire
    deco(x, tz, 122, 123, 4, (pen) => {
      crownAt(ring(x, tz, 3.7, 8, Math.PI / 8), 122, 2.4, 0.3)(pen);
      lathe(pen, x, 122, tz, [[3.5, 0], [3.45, 0.7], [2.9, 1.6], [2.5, 2.8], [2.3, 3.4], [2.35, 3.8], [1.5, 4.4], [1.3, 6.4], [1.45, 6.8], [0.8, 7.4], [0.55, 9.4], [0.7, 9.8], [0.24, 10.6], [0.08, 15]], "white", { rings: [0.7, 3.4, 3.8, 6.4, 6.8, 9.4] });
    }),
  ];
  return { name: "wrigley", parts, box: [x - W - 3, x + W + 1, z - D, z + D + 38] };
}

/* Tribune Tower: limestone piers rising into a crown held by flying buttresses. */
export function tribune(x, z) {
  const r = 15.5, H = 108, k = 5.2, OUT = 14.4, CORE = 8.2, turn = Math.PI / 8;
  const shaft = {
    type: "none", lit: 0.06, shadow: 0.12,
    extra(F) {
      const { pal } = F, [m, bay] = fit(F.w, 5.2), top = H - 11;
      // tall entrance storeys
      for (let c = 0; c < m; c++) arched(F, F.R() < 0.4 ? pal.warm : pal.glass, (c + 0.2) * bay, 0, (c + 0.8) * bay, 6.5, bay * 0.42, true);
      course(F, 11.4, 0.7);
      // pairs of windows between the great piers, gathered under pointed arches
      for (let c = 0; c < m; c++) piers(F, 13, top, { u0: c * bay + 0.75, u1: (c + 1) * bay - 0.75, bay: (bay - 1.5) / 2, pw: 0.24, fh: 3.8, arch: true, point: true, sunk: F.pen.at(mix(F.raw, T.deep, 0.66), F.Z) });
      // two rows of blind tracery
      course(F, top + 0.4, 0.6, 0.3);
      const [n, b] = fit(F.w, 1.75);
      if (b * F.upx > 3) for (let c = 0; c < n; c++) for (const [v, h] of [[top + 1.7, 3], [top + 6.4, 2.6]]) arched(F, pal.lo2, (c + 0.24) * b, v, (c + 0.76) * b, v + h * 0.6, h * 0.4, true);
      course(F, top + 5.4, 0.5, 0.3), course(F, H - 1, 1, 0.3);
      // the great piers, lit on the left
      for (let c = 0; c <= m; c++) {
        const u = clamp(c * bay, 0.5, F.w - 0.5);
        F.rect(pal.lo2, u + 0.5, 6, u + 0.78, H - 1), F.rect(pal.wall, u - 0.5, 6, u + 0.5, H, 0.3), F.rect(pal.hi, u - 0.5, 6, u - 0.05, H, 0.35);
      }
    },
  };
  const lancets = (tall) => ({
    type: "none",
    extra(F) {
      const { pal } = F, a = F.w * 0.2, b = F.w * 0.8, spring = F.h - 3.4;
      arched(F, pal.lo2, a - 0.3, 0.8, b + 0.3, spring, 2.6, true), F.flush();
      arched(F, F.t > 0.5 ? pal.glass : pal.glass2, a, 1, b, spring, 2.2, true);
      F.hair(F.w / 2, 1, F.w / 2, spring + 1.9, clamp(F.ppm * 0.2, 0.7, 2.2), pal.wall);
      if (tall) for (let v = 4.5; v < spring; v += 3.6) F.hair(a, v, b, v, clamp(F.ppm * 0.28, 0.7, 2.6), pal.wall);
      for (const u of [0, F.w - 0.5]) F.rect(pal.hi, u, 0, u + 0.25, F.h), F.rect(pal.lo, u + 0.25, 0, u + 0.5, F.h);
      cornice(F, 0.5, 0.41);
    },
  });
  const pinnacle = (h, w) => [[w, 0], [w, h * 0.55], [w * 1.3, h * 0.57], [w * 1.3, h * 0.62], [w * 0.75, h * 0.65], [w * 0.28, h * 0.92], [w * 0.5, h * 0.94], [0, h]];
  const crown = (pen) => {
    const { cam } = pen, depth = ([a, b]) => cam.p(a, 0, b)[2], ink = pen.at(T.night, depth([x, z])), s = cam.f / depth([x, z]), line = clamp(s * 0.16, 0.5, 1.8);
    const buttress = ([a, b]) => {
      const t = clamp(0.62 - (a - x) / (OUT * 1.9)), P = (u, y) => cam.p(lerp(a, x + (a - x) * 0.55, u), y, lerp(b, z + (b - z) * 0.55, u));
      // solid web over a round arch: a pier leaning on the core
      const over = [P(0, H + 14.6), P(1, H + 18)], arch = Array.from({ length: 13 }, (_, i) => {
        const q = (i / 12) * Math.PI;
        return P(0.5 + 0.5 * Math.cos(q), H + 9 + 3.6 * Math.sin(q));
      });
      pen.poly([...over, ...arch], pen.at(tone(MAT.lime, t), depth([a, b])));
      pen.line([...over, ...arch], line, ink, true);
      pen.line([P(0, H + 13.5), P(1, H + 16.9)], line * 0.7, alpha(ink, 0.5));
      const w = 1.55;
      drawLocal(pen, [part(ring(a, b, w * 1.3, 4, Math.atan2(b - z, a - x) + Math.PI / 4), H - 1, H + 15, "lime", { type: "none", extra(F) {
        const { pal } = F;
        for (const [v, h] of [[2, 5], [9, 4.4]]) arched(F, pal.lo2, F.w * 0.28, v, F.w * 0.72, v + h * 0.75, h * 0.25, true);
        F.rect(pal.hi, -0.1, 15, F.w + 0.1, 16, 0.2);
      } })]);
      lathe(pen, a, H + 15, b, pinnacle(6, 0.95), "lime", { dim: 0.5 + t * 0.6 });
    };
    const far = ring(x, z, OUT, 8, turn).sort((p, q) => depth(q) - depth(p)), rim = ring(x, z, CORE, 8, turn).sort((p, q) => depth(q) - depth(p));
    far.slice(0, 4).forEach(buttress);
    rim.slice(0, 3).forEach(([a, b]) => lathe(pen, a, H + 20, b, pinnacle(12, 0.7), "lime"));
    drawLocal(pen, [part(ring(x, z, CORE, 8, turn), H, H + 24.5, "lime", lancets(true))]);
    const inner = ring(x, z, 5.6, 8, turn).sort((p, q) => depth(q) - depth(p));
    inner.slice(0, 4).forEach(([a, b]) => lathe(pen, a, H + 29, b, pinnacle(6.5, 0.45), "lime"));
    drawLocal(pen, [part(ring(x, z, 5.6, 8, turn), H + 24.5, H + 31, "lime", lancets(false))]);
    mast(pen, x, z, H + 31, H + 43, 0.25);
    inner.slice(4).forEach(([a, b]) => lathe(pen, a, H + 25, b, pinnacle(10.5, 0.45), "lime"));
    rim.slice(3).forEach(([a, b]) => lathe(pen, a, H + 0.5, b, [[0.75, 0], [0.75, 19], ...pinnacle(12, 0.75).map(([w, h]) => [w, h + 19.5])], "lime", { rings: [8, 16, 19.5], dim: clamp(0.95 - (a - x) / 22, 0.4, 1) }));
    far.slice(4).forEach(buttress);
  };
  const corners = chamfer(x - r, x + r, z - r, z + r, k);
  const spires = (pen) => {
    // pier heads standing clear of the parapet
    const pts = [];
    corners.forEach((a, i) => {
      const b = corners[(i + 1) % 8], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 5.2));
      for (let j = 0; j < n; j++) pts.push([lerp(a[0], b[0], j / n), lerp(a[1], b[1], j / n)]);
    });
    pts.sort(toUs(pen));
    const cut = pen.cam.p(x, 0, z)[2], one = ([a, b]) => lathe(pen, a, H - 0.5, b, pinnacle(5, 0.55), "lime", { dim: a > x + r - 1 ? 0.4 : 0.95 });
    pts.filter((p) => pen.cam.p(p[0], 0, p[1])[2] > cut).forEach(one);
    crown(pen);
    pts.filter((p) => pen.cam.p(p[0], 0, p[1])[2] <= cut).forEach(one);
  };
  return {
    name: "tribune",
    parts: [
      part(box(x - r + 2, x + r - 2, z + r, z + r + 30), 0, 88, "lime", { type: "none", extra: (F) => (piers(F, 9, 86, { bay: 3.2, pw: 0.42, fh: 3.8, arch: true, point: true }), cornice(F, 0.8)) }),
      part(corners, 0, H, "lime", shaft),
      deco(x, z, H, H + 1, r, spires),
    ],
    box: [x - r, x + r, z - r, z + r + 30],
  };
}

/* Carbide & Carbon: near-black base, dark green shaft, gold cap. */
export function carbide(x, z) {
  const gold = (F, k = 0) => F.pen.at(mix(tone(MAT.gold, 0.2 + F.t), T.cream, k), F.Z);
  const stage = (o = {}) => ({
    type: "none", lit: 0.09,
    extra(F) {
      const { pal } = F, b = o.base ?? 0, cap = o.cap ?? 3.4, top = F.h - cap, [m, bay] = fit(F.w, 6);
      if (b) {
        F.rect(pal.ink, 0, 0, F.w, b);
        for (let c = 0; c < m; c++) arched(F, F.R() < 0.45 ? pal.warm : pal.glass2, (c + 0.2) * bay, 0, (c + 0.8) * bay, b * 0.55, b * 0.22);
        F.rect(gold(F), 0, b - 0.9, F.w, b - 0.3, 0.2);
      }
      const pane = (k) => F.pen.at(mix(T.lake, T.aqua, k * (0.4 + F.t)), F.Z);
      piers(F, b + 0.6, top, { bay: 3, pw: 0.44, fh: 3.7, sunk: pal.lo2, glass: [pane(0.12), pane(0.42)] });
      // gold runs up the main piers and breaks into leaf at every setback
      for (let c = 0; c <= m; c++) {
        const u = clamp(c * bay, 0.32, F.w - 0.32);
        F.rect(pal.hi, u - 0.32, b, u + 0.05, F.h, 0.2), F.rect(pal.lo2, u + 0.05, b, u + 0.32, F.h, 0.1);
        F.rect(gold(F), u - 0.3, top - 4.5, u + 0.3, F.h + 0.5, 0.3);
      }
      const [n, w] = fit(F.w, 1.5);
      F.rect(pal.lo2, 0, top, F.w, F.h - 1.2);
      for (let c = 0; c < n; c++) F.add(gold(F), [F.pt((c + 0.18) * w, top + 0.3), F.pt((c + 0.82) * w, top + 0.3), F.pt((c + 0.5) * w, F.h - 1.3)]);
      F.rect(gold(F), 0, F.h - 1.2, F.w, F.h, 0.3), F.rect(gold(F, 0.45), 0, F.h - 0.5, F.w, F.h, 0.35);
    },
  });
  const flutes = {
    type: "none",
    extra(F) {
      const { pal } = F, [n, w] = fit(F.w, 1.7);
      for (let c = 0; c < n; c++) {
        arched(F, pal.lo2, (c + 0.2) * w, 0.5, (c + 0.8) * w, F.h - 2.2, 0.6), F.flush();
        arched(F, pal.ink, (c + 0.34) * w, 0.9, (c + 0.8) * w, F.h - 2.4, 0.5);
        F.rect(pal.hi, (c - 0.1) * w, 0, (c + 0.08) * w, F.h, 0.2);
      }
      F.rect(pal.hi, 0, F.h - 0.9, F.w, F.h, 0.3), F.rect(pal.lo2, 0, F.h - 1.3, F.w, F.h - 0.9);
    },
  };
  const tips = (poly, y, h, w = 0.4) => (pen) => [...poly].sort(toUs(pen)).forEach(([a, b]) => lathe(pen, a, y, b, obelisk(h, w), "gold"));
  const A = chamfer(x - 11.5, x + 11.5, z - 13, z + 10, 2.4), B = chamfer(x - 9, x + 9, z - 10.5, z + 7.5, 2.4), C = chamfer(x - 7, x + 7, z - 8.5, z + 5.5, 2), E = chamfer(x - 5, x + 5, z - 6.5, z + 3.5, 1.6);
  return {
    name: "carbide",
    parts: [
      part(box(x - 20, x + 20, z - 8, z + 26), 0, 88, "green", stage({ base: 9 })),
      part(A, 0, 124, "green", stage({ base: 9 })),
      deco(x, z, 124, 124.1, 11, tips(A, 124, 2.6)),
      part(B, 124, 137, "green", stage()),
      deco(x, z, 137, 137.1, 9, tips(B, 137, 2.4)),
      part(C, 137, 143, "gold", flutes),
      deco(x, z, 143, 143.1, 7, tips(C, 143, 2)),
      part(E, 143, 149, "gold", flutes),
      deco(x, z - 1.5, 149, 150, 3, (pen) => {
        tips(E, 149, 1.8, 0.3)(pen);
        lathe(pen, x, 149, z - 1.5, [[2.9, 0], [2.9, 0.6], [2.5, 0.8], [2.5, 2.8], [2.8, 3], [2.8, 3.5], [1.9, 4.1], [1.3, 5], [0.7, 5.4], [0.45, 7], [0.55, 7.3], [0.16, 8], [0.06, 13]], "gold", { rings: [0.6, 2.8, 3.5, 5.4] });
      }),
    ],
    box: [x - 20, x + 20, z - 13, z + 26],
  };
}

/* Aqua: a plain glass slab whose every floor swells out by a different amount. */
export function aquaTower(x, z) {
  const H = 262, W = 23, D = 14, FLOORS = 80, fh = H / FLOORS, EDGE = 0.85, A = noise(41), B = noise(42);
  // walk once round the plan: a point on the glass, which way is out, distance so far
  const plan = [], corners = box(x - W, x + W, z - D, z + D);
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % 4], n = i % 2 ? 26 : 42, len = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / len, nz = -(b[0] - a[0]) / len;
    for (let j = 0; j < n; j++) {
      const t = j / n, turn = Math.min(t, 1 - t) * len, k = clamp(1 - turn / 5) * 0.5 * (t < 0.5 ? -1 : 1);
      const v = [nx + ((b[0] - a[0]) / len) * k * 2, nz + ((b[1] - a[1]) / len) * k * 2], l = Math.hypot(...v);
      plan.push({ x: lerp(a[0], b[0], t), z: lerp(a[1], b[1], t), n: [v[0] / l, v[1] / l] });
    }
  });
  // hills and pools: slow along the wall, slower still from floor to floor
  const swell = (q, f) => {
    const u = q.x * 0.075 + 40, w = q.z * 0.04 + 40;
    const k = clamp((A(u + f * 0.03, w + f * 0.06) * 0.8 + B(u * 1.9, w * 1.9 + f * 0.1) * 0.2 - 0.3) / 0.42);
    return 0.4 + lerp(5.6, 3.2, q.n[0] ** 2) * k * k * (3 - 2 * k);
  };
  const draw = (pen) => {
    const { cam, ctx } = pen, Z = cam.p(x, 0, z)[2], s = cam.f / Z, at = (c) => pen.at(c, Z), ink = at(T.night), R = pen.R;
    const N = plan.length, seen = (q) => q.n[0] * (cam.x - q.x) + q.n[1] * (cam.z - q.z) > 0;
    let from = plan.findIndex((q, i) => seen(q) && !seen(plan[(i + N - 1) % N]));
    let run = [];
    for (let i = 0; i < N && seen(plan[(from + i) % N]); i++) run.push(plan[(from + i) % N]);
    if (cam.p(run[0].x, 0, run[0].z)[0] > cam.p(run.at(-1).x, 0, run.at(-1).z)[0]) run = run.reverse();
    // the swell is drawn a little steeper than the lens would give, so it reads at this distance
    const P = (q, y, d = 0) => cam.p(q.x + q.n[0] * d, y + d * clamp((y - cam.y) / 300, -0.15, 0.055), q.z + q.n[1] * d);
    const strip = (a, b, fill) => pen.poly([...a, ...[...b].reverse()], fill);
    const shades = run.map((q) => clamp(q.n[0] * SUNX + q.n[1] * SUNZ));
    const drop = pen.simple ? -1 : pen.shadowAt(run[Math.floor(run.length * 0.6)].x, z - D - 3, self);
    const pool = noise(77);
    // balustrades and planting between the slab ends close the outline into one slow curve
    const ends = [0, run.length - 1].map((i) => Array.from({ length: FLOORS + 1 }, (_, f) => P(run[i], f * fh, swell(run[i], f))));
    pen.poly([...ends[0], ...ends[1].reverse()], at(mix(T.lake, T.aqua, 0.3)));
    for (let f = 0; f <= FLOORS; f++) {
      const y = f * fh, dim = y < drop ? 0.45 : 1, d = run.map((q) => swell(q, f)), below = y < cam.y !== !!cam.mirror;
      const lo = run.map((q, i) => P(q, y, d[i])), hi = run.map((q, i) => P(q, y + EDGE, d[i])), foot = run.map((q) => P(q, below ? y + EDGE : y));
      if (f < FLOORS) {
        // the glass of this storey; quiet pools of sky where the balcony draws back
        const base = run.map((q) => P(q, y + 0.62)), head = run.map((q) => P(q, y + fh)), lamps = [];
        for (let i = 0; i < run.length - 1; ) {
          const e = Math.min(run.length - 1, i + 2), t = shades[i] * dim, out = (d[i] + d[e]) / 2, near = clamp(1 - out / 2.4), q = R(), lit = f < FLOORS && q < 0.022 * pen.litBoost;
          const sky = near * (0.35 + 0.65 * pool(run[i].x * 0.09 + run[i].z * 0.09, f * 0.09)), quad = [base[i], base[e], head[e], head[i]];
          const col = lit ? at(mix(T.brassLight, "#fff0c4", 0.3)) : at(mix(mix(T.night, T.lake, 0.3 + t * 0.6), T.aqua, clamp(sky * (0.5 + t * 0.75) + (q > 0.93 ? 0.16 : 0))));
          if (lit) lamps.push([quad, col]);
          else pen.poly([[quad[0][0] - 0.2, quad[0][1]], [quad[1][0] + 0.2, quad[1][1]], [quad[2][0] + 0.2, quad[2][1]], [quad[3][0] - 0.2, quad[3][1]]], col);
          if (lit && quad[1][0] - quad[0][0] > 4) pen.lights.push({ q: quad.map((p) => p.slice(0, 2).map((v) => +v.toFixed(1))), color: col });
          i = e;
        }
        if (!pen.simple) {
          // shade the next slab throws on it: deepest under the hills
          const next = run.map((q) => swell(q, f + 1)), hem = run.map((q, i) => P(q, y + fh - 0.25 - Math.min(2.3, next[i] * 0.5)));
          strip(hem, head, alpha(at(T.night), 0.5));
          if (s > 2.4) {
            const step = Math.max(2, Math.ceil(5 / (s * 1.1)));
            ctx.beginPath();
            for (let i = 0; i < run.length; i += step) ctx.moveTo(base[i][0], base[i][1]), ctx.lineTo(head[i][0], head[i][1]);
            (ctx.lineWidth = clamp(s * 0.1, 0.5, 1)), (ctx.strokeStyle = alpha(at(T.aqua), 0.35)), ctx.stroke();
          }
        }
        for (const l of lamps) pen.poly(...l);
      }
      // what we see of the slab itself: its floor from above, its soffit from below
      strip(below ? hi : lo, foot, at(below ? mix(T.lagoon, T.mist, 0.6 * dim) : mix(T.lake, T.aqua, 0.12 + 0.3 * dim)));
      // edge, rolling light and dark as it swings in and out
      const x0 = Math.min(...lo.map((p) => p[0])), x1 = Math.max(...lo.map((p) => p[0])), g = ctx.createLinearGradient(x0, 0, x1, 0);
      let far = x0 - 1;
      lo.forEach((p, i) => {
        if (p[0] <= far) return;
        far = p[0];
        const lean = i && i < lo.length - 1 ? d[i + 1] - d[i - 1] : 0;
        g.addColorStop(clamp((p[0] - x0) / (x1 - x0)), at(tone(["#fffaf0", "#e4f3ee", "#7dbfc3"], clamp(shades[i] * 0.95 + lean * 0.28) * dim)));
      });
      strip(lo, hi, g);
      if (!pen.simple) pen.line(lo, clamp(s * 0.13, 0.45, 1.3), alpha(ink, 0.6));
      if (f === FLOORS) pen.line(hi, clamp(s * 0.2, 0.6, 1.8), ink);
      else if (s > 4 && !pen.simple) {
        // glass balustrade, only just there
        const rail = run.map((q, i) => P(q, y + 1.7, d[i]));
        strip(hi, rail, alpha(at(T.mist), 0.2)), pen.line(rail, 0.7, alpha(at(T.ice), 0.6));
      }
    }
  };
  const self = part(box(x - W, x + W, z - D, z + D), 0, H, "glass", {}, { draw });
  return {
    name: "aqua",
    parts: [
      self,
      part(box(x - W + 6, x + W - 6, z - D + 5, z + D - 4), H, H + 6, "stone", { type: "none", extra(F) {
        const { pal } = F, [n, b] = fit(F.w, 1.6);
        F.rect(pal.glass2, 0.6, 1, F.w - 0.6, 4.6);
        for (let c = 0; c < n; c++) F.rect(pal.wall, (c + 0.3) * b, 1, (c + 0.6) * b, 4.6);
        F.rect(pal.hi, 0, 5.2, F.w, 6);
      } }),
    ],
    box: [x - W - 4, x + W + 4, z - D - 4, z + D],
  };
}

/* Aon Center: a square white shaft of close, unbroken vertical piers. */
export function aon(x, z) {
  const r = 29.5, k = 3.6, H = 346;
  const spec = {
    type: "none", lit: 0.05,
    extra(F) {
      const [n, b] = fit(F.w, 3.05), { pal, R } = F, top = H - 6, fine = F.ppm > 1.6, louvres = [];
      if (F.w < 6) return;
      for (let i = 0; i < n; i++) {
        const a = (i + 0.3) * b, e = (i + 0.76) * b;
        F.rect(pal.glass, a, 13, e, top);
        if (F.upx > 1) F.rect(pal.hi, (i + 0.02) * b, 0, (i + 0.18) * b, H - 2.5, 0.4), F.rect(pal.lo, (i + 0.18) * b, 13, (i + 0.3) * b, top);
        if (fine) for (let v = 13; v < top; v += 4) F.rect(pal.glass2, a, v, e, v + 1.2);
        // whole floors burn late: lamps gather in runs, one floor high
        for (let f = 4; f < 83; f++) if (R() < 0.018) F.rect(pal.lit, a, f * 4 + 2.3, e, f * 4 + 4.9), F.light(a, f * 4 + 2.3, e, f * 4 + 4.9);
        // plant floors: the same slots, filled with louvres
        for (const y of [97, 173, 249]) louvres.push([a, y, e, y + 8]);
      }
      F.flush();
      for (const q of louvres) F.rect(pal.ink, ...q);
      F.rect(pal.wall, 0, 12.4, F.w, 13.4);
      F.rect(pal.hi, 0, H - 2.5, F.w, H, 0.3);
    },
  };
  // two boxes make the notched corners
  return {
    name: "aon",
    parts: [
      part(box(x - r, x + r, z - r + k, z + r), 0, H, "terra", spec),
      part(box(x - r + k, x + r - k, z - r, z - r + k), 0, H, "terra", spec),
      part(box(x - 18, x + 18, z - 14, z + 14), H, H + 4.4, "stone", { type: "none", extra(F) {
        F.rect(F.pal.lo2, 0.6, 0.8, F.w - 0.6, 3.2);
        for (let u = 1.6; u < F.w; u += 2.2) F.rect(F.pal.wall, u, 0.8, u + 0.8, 3.2);
      } }),
      deco(x, z, H + 5, H + 6, 4, (pen) => {
        for (const [d, h] of [[-13, 4], [-9.5, 6], [-4, 3.5], [9, 5], [13.4, 3.6]]) mast(pen, x + d, z, H + 4.4, H + 4.4 + h, 0.2);
        lathe(pen, x + 3, H + 4.4, z, [[1.2, 0], [1.2, 2], [0.5, 2.4], [0.45, 9], [0.95, 9.2], [0.95, 14], [0.3, 14.4], [0.1, 17]], "terra");
      }),
    ],
    box: [x - r, x + r, z - r, z + r],
  };
}

/* 333 West Wacker: a bow of green glass following the bend of the river. */
export function wacker333(arc, back) {
  // the green front runs parallel to the bank and the drive, so it takes their curve: arc is that line, far end first
  const H = 140, n = arc.length - 1, poly = [...arc, ...back], xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1]);
  const x = arc[n][0], z = Math.min(...zs);
  const A = noise(7), B = noise(8);
  const notch = (t) => (t > 0.4 && t < 0.62 ? H - 9 : t > 0.35 && t < 0.67 ? H - 4.5 : H);
  const draw = (pen) => {
    const { cam } = pen, Z = cam.p(x, 0, z)[2], s = cam.f / Z, ink = pen.at(T.night, Z);
    const seg = arc.slice(0, -1).map((a, i) => ({ a, b: arc[i + 1], i, t: (i + 0.5) / n })).filter(({ a, b }) => {
      const nx = b[1] - a[1], nz = -(b[0] - a[0]);
      return nx * (cam.x - a[0]) + nz * (cam.z - a[1]) > 0;
    });
    const rim = [], lift = ([, q]) => cam.fall(z) - cam.fall(q); // the street climbs away from us; floors stay level
    const flat = (pts, y, c, w = 0) => { const q = pts.map((e) => cam.p(e[0], y, e[1])); pen.poly(q, pen.at(c, Z)), w && pen.line(q, w, ink, true); };
    // the roof first, a crescent we just look down on: gravel, a plant room that repeats the curve, the floor of the notch
    const mid = [0, 1].map((i) => poly.reduce((t, e) => t + e[i], 0) / poly.length), inward = (k, l = arc) => l.map((e) => [lerp(e[0], mid[0], k), lerp(e[1], (mid[1] + back[0][1]) / 2, k)]);
    if (!cam.mirror && !pen.simple) {
      const { ctx } = pen, R = rng("crescent roof"), up = (l, y) => l.map((e) => cam.p(e[0], y, e[1])), ring = (k) => [...inward(k), ...inward(k, back)];
      const gravel = (k, y, c) => {
        const q = up(ring(k), y), X = q.map((e) => e[0]), Y = q.map((e) => e[1]), x0 = Math.min(...X), y0 = Math.min(...Y), w = Math.max(...X) - x0, h = Math.max(...Y) - y0;
        pen.poly(q, pen.at(c, Z));
        for (let i = 0; i < (w * h) / 60; i++) (ctx.fillStyle = alpha(R() < 0.6 ? T.deep : T.ice, 0.34)), ctx.fillRect(x0 + R() * w, y0 + R() * h, 1 + R() * 1.4, 1);
      };
      // parapet: a broad pale coping, the shaded inside of its far wall, then the gravel a step down
      flat(poly, H, "#e3efdd", 1.4);
      ctx.save(), pen.path(up(ring(0.035), H)), ctx.clip();
      flat(ring(0.035), H, "#5d9fa3"), gravel(0.035, H - 1.4, "#a9c9c0");
      const sill = H - 1.4, top = H + 4.4, room = inward(0.36), cast = up(ring(0.36).map((e) => [e[0] + 5, e[1] + 4]), sill);
      pen.poly(cast, alpha(T.deep, 0.3)), pen.hatch(cast, 5.5, 0.8, alpha(T.deep, 0.35));
      ctx.restore(), pen.line(up(ring(0.035), H), 1, ink, true);
      // plant room: louvres and glazing by turns, following the same curve
      const lo = up(room, sill), hi = up(room, top), at = (i, k) => [0, 1].map((j) => lerp(lo[i][j], hi[i][j], k));
      for (let i = 0; i < n; i++) {
        const t = i / n, bay = (k0, k1, c) => pen.poly([at(i, k0), at(i + 1, k0), at(i + 1, k1), at(i, k1)].map((e, j) => [e[0] + (j === 1 || j === 2 ? 0.4 : 0), e[1]]), pen.at(c, Z)), vent = Math.floor(i / 6) % 3 === 1;
        bay(0, 1, mix("#86c5c1", "#2f7f88", t));
        if (vent) for (let k = 0.16; k < 0.8; k += 0.11) pen.line([at(i, k), at(i + 1, k)], 1.1, pen.at("#1f5f6b", Z));
        else bay(0.16, 0.8, R() < 0.12 ? "#fbe3ab" : mix("#cfeadd", "#17596a", clamp(t * 0.8 + R() * 0.25)));
        bay(0.87, 1, mix("#eef5e2", "#8fd0cb", t));
        if (i % (vent ? 6 : 2) === 0) pen.line([at(i, 0), at(i, 0.87)], 0.9, alpha(ink, 0.6));
      }
      pen.line([...lo, ...[...hi].reverse()], 1.2, ink, true);
      flat(ring(0.36), top, "#e3efdd", 1.2), gravel(0.4, top, "#b7d2c4"), pen.line(up(ring(0.4), top), 0.8, alpha(ink, 0.6), true);
      // cooling units with their fans, a stair head, and the pipe that joins them
      const spot = (i, k) => inward(k)[Math.round(i * n)], pipe = [0.3, 0.45, 0.6, 0.74].map((i) => spot(i, 0.62));
      pen.line(up(pipe, top + 0.7), s * 0.3, ink), pen.line(up(pipe, top + 0.7), s * 0.16, pen.at("#e9c9a0", Z));
      for (const [i, k, w, d, h, mat] of [[0.72, 0.74, 6, 4, 2.4, "aqua"], [0.52, 0.76, 6, 4, 2.4, "aqua"], [0.34, 0.74, 5, 4, 3.4, "lime"], [0.62, 0.56, 3, 2.4, 1.4, "steel"], [0.44, 0.56, 3, 2.4, 1.4, "steel"]]) {
        const [u, v] = spot(i, k);
        smallBox(pen, u - w / 2, u + w / 2, v - d / 2, v + d / 2, top, top + h, mat, mat === "lime" ? 0 : 5, { door: mat === "lime" });
        if (mat === "aqua") for (const q of [-1.5, 1.5]) {
          const c = cam.p(u + q, top + h + 0.05, v);
          ctx.beginPath(), ctx.ellipse(c[0], c[1], s * 1.1, s * 0.3, 0, 0, 7), (ctx.fillStyle = pen.at(T.deep, Z)), ctx.fill(), (ctx.strokeStyle = ink), (ctx.lineWidth = 1), ctx.stroke();
        }
      }
      // the notch is cut into the building, not through it: a terrace in front of a glazed wall
      const cut = arc.map((e, i) => i).filter((i) => i / n > 0.34 && i / n < 0.68), deep = inward(0.16), y0 = H - 9, wall = (i, y) => cam.p(deep[i][0], y, deep[i][1]);
      pen.poly([...cut.map((i) => cam.p(arc[i][0], y0, arc[i][1])), ...cut.map((i) => cam.p(arc[i][0], H, arc[i][1])).reverse()], pen.at("#226f7a", Z));
      flat([...cut.map((i) => arc[i]), ...cut.map((i) => deep[i]).reverse()], y0, "#d9e2c8", 1);
      for (const i of cut) pen.line([cam.p(arc[i][0], y0, arc[i][1]), wall(i, y0)], 0.7, alpha(ink, 0.35));
      for (const i of cut.slice(0, -1)) for (const [a, b] of [[y0, H - 5.2], [H - 4.7, H - 1.9]]) {
        pen.poly([wall(i, a), wall(i + 1, a), wall(i + 1, b), wall(i, b)], pen.at(R() < 0.3 ? "#fbe3ab" : mix("#5fb0b2", "#17596a", R() * 0.8), Z));
        pen.line([wall(i, a), wall(i, b)], 0.9, ink);
      }
      for (const y of [H - 5, H - 1.7]) pen.line(cut.map((i) => wall(i, y)), s * 0.26, pen.at("#cfe9e0", Z));
      pen.line([...cut.map((i) => wall(i, y0)), ...cut.map((i) => wall(i, H - 1.4)).reverse()], 1, ink, true);
      for (const i of cut.filter((i, j) => j % 4 === 2)) { const e = inward(0.07)[i]; tree(pen, e[0], e[1], y0, 1.25); }
    }
    for (const { a, b, i, t } of seg) {
      const la = lift(a), lb = lift(b), h = notch(t), F = new Face(pen, [a[0], 13, a[1]], [b[0], 13, b[1]], [b[0], h, b[1]], [a[0], h, a[1]], ["#8ed0c8", "#3f9d9d", "#125360"]);
      const o = F.outline();
      pen.poly(o, F.pal.wall);
      pen.line([o[0], o[3]], 0.7, F.pal.wall);
      // what the glass sees: warm sky high up, then a dark broken skyline
      const floors = 36, fh = (H - 13) / floors;
      const horizon = 26 + 62 * A(t * 7.5) ** 1.3 + (t > 0.52 && t < 0.6 ? 34 : 0);
      for (let f = 0; f * fh < h - 13; f++) {
        if ((f + 1) * fh < Math.min(la, lb)) continue; // behind the street
        const v = f * fh, wob = (B(t * 26 + f * 0.7, f * 0.8) - 0.5) * 9, y = v + 13;
        const g = clamp((y - horizon) / (H - horizon));
        let col;
        if (y + wob < horizon) col = mix(T.deep, T.night, 0.25 + 0.5 * B(t * 30, f * 0.33));
        else col = mix(mix("#fbe3ab", "#86cdc8", clamp(g * 1.45 - 0.12)), "#2f8c93", clamp(g * 1.2 - 0.42));
        col = mix(col, "#124f5b", clamp(0.62 - F.t) * 0.85);
        if (F.R() < 0.045) col = mix(col, T.aqua, 0.24); // a pane out of true, a blind half down
        const lit = F.R() < 0.009;
        F.rect(lit ? F.pal.lit : pen.at(col, Z), 0, v + fh * 0.3, F.w, Math.min(h - 13, v + fh));
        if (lit) F.light(0, v + fh * 0.3, F.w, v + fh);
        F.rect(pen.at(mix(tone(["#b9e4da", "#5fb6b2", "#1a6470"], F.t), T.lake, 0.12), Z), 0, v, F.w, v + fh * 0.3);
        F.rect(F.pal.lo2, 0, v - 0.1, F.w, v + 0.25);
        F.rect(F.pal.hi, 0, v + fh * 0.3 - 0.22, F.w, v + fh * 0.3);
      }
      F.flush();
      F.castShadow(self, 0.75);
      if (F.w * F.upx > 4 || i % 2 === 0) pen.line([o[0], o[3]], clamp(s * 0.09, 0.5, 1), alpha(ink, i % 2 ? 0.22 : 0.4));
      rim.push(o[3], o[2]);
      // granite and marble base in bands, over a recessed ground floor
      const G = new Face(pen, [a[0], la, a[1]], [b[0], lb, b[1]], [b[0], 13 + lb, b[1]], [a[0], 13 + la, a[1]], MAT.lime);
      const go = G.outline();
      pen.poly(go, G.pal.wall);
      pen.line([go[0], go[3]], 0.7, G.pal.wall);
      G.rect(i % 3 === 1 ? G.pal.warm : G.pal.glass, 0, 0.6, G.w, 5.2);
      G.rect(G.pal.ink, 0, 4.6, G.w, 6.2);
      for (let k = 0; k < 3; k++) G.rect(G.pal.lo2, 0, 7.6 + k * 1.8, G.w, 8.1 + k * 1.8);
      G.rect(G.pal.hi, 0, 12.1, G.w, 13);
      G.hair(0, 0.6, 0, 5.2, 0.8, G.pal.lo2);
      G.flush();
      G.castShadow(self);
    }
    // columns carrying the bow, and the round ventilators between them
    for (const { a, i, t } of seg) if (i % 6 === 3 && !pen.simple) {
      const la = lift(a);
      lathe(pen, a[0], 0, a[1] - 0.6, [[0.8, 0], [0.8, 0.5], [0.62, 0.7], [0.62, 5.4], [0.95, 6], [0.95, 6.6]].map(([q, y]) => [q, y + la]), "lime", { dim: 1.1 - t * 0.7 });
      const c = cam.p(a[0], 9.9 + la, a[1]), R = 1.9 * (cam.f / c[2]), squash = clamp(1 - Math.abs(t - 0.35) * 0.7, 0.5, 1);
      const disc = (k) => Array.from({ length: 28 }, (_, q) => [c[0] + R * k * squash * Math.cos((q / 14) * Math.PI), c[1] + R * k * Math.sin((q / 14) * Math.PI)]);
      pen.poly(disc(1), pen.at(tone(MAT.stone, 0.9 - t * 0.7), Z)), pen.line(disc(1), clamp(s * 0.16, 0.6, 1.8), ink, true);
      pen.poly(disc(0.72), pen.at(T.deep, Z));
      for (const v of [-0.4, -0.13, 0.13, 0.4]) pen.line([[c[0] - R * 0.58 * squash, c[1] + v * R], [c[0] + R * 0.58 * squash, c[1] + v * R]], clamp(s * 0.12, 0.6, 1.4), pen.at(T.lagoon, Z));
    }
    // a pale steel coping along the roofline
    for (const { a, b, t } of seg) {
      const h = notch(t), q = (e, y) => cam.p(e[0], y, e[1]);
      pen.poly([q(a, h - 1.1), q(b, h - 1.1), q(b, h), q(a, h)].map((p, n) => [p[0] + (n === 1 || n === 2 ? 0.3 : 0), p[1]]), pen.at(tone(["#d8f1e8", "#8fd0cb", "#2b7680"], 0.85 - t * 0.7), Z));
    }
    pen.line(rim, s * 0.35, ink);
    const L = seg[0], E = seg.at(-1), p = (q, y) => cam.p(q[0], y, q[1]);
    pen.ink(p(L.a, lift(L.a)), p(L.a, notch(0)), s * 0.35, ink);
    pen.ink(p(E.b, 0), p(E.b, notch(1)), s * 0.6, ink);
    for (const i of [Math.round(0.35 * n), Math.round(0.4 * n), Math.round(0.62 * n), Math.round(0.67 * n)]) {
      const y0 = Math.min(notch((i - 0.5) / n), notch((i + 0.5) / n));
      if (arc[i]) pen.ink(p(arc[i], y0), p(arc[i], Math.max(notch((i - 0.5) / n), notch((i + 0.5) / n))), s * 0.3, ink);
    }
    pen.line(seg.map(({ a }) => p(a, 13 + lift(a))).concat([p(E.b, 13)]), s * 0.25, ink);
  };
  const self = part(poly, 0, H, "glass", {}, { draw });
  return { name: "wacker333", parts: [self], plan: poly, box: [Math.min(...xs), Math.max(...xs), z, Math.max(...zs)] };
}

/* Crain Communications: a banded shaft turned on its corner, its head cut off at a slant. */
export function crain(x, z) {
  const r = 27, lo = 118, hi = 177;
  const c = [[x, z - r], [x + r, z], [x, z + r], [x - r, z]]; // front, right, back, left
  const y = (px, pz) => lerp(lo, hi, clamp((pz - (z - r)) / (2 * r)));
  const draw = (pen) => {
    const { cam, ctx } = pen, Z = cam.p(x, 0, z)[2], s = cam.f / Z, ink = pen.at(T.night, Z), line = clamp(s * 0.28, 0.7, 2.6);
    const P = ([a, b], h) => cam.p(a, h, b);
    for (const [a, b] of [[c[3], c[0]], [c[0], c[1]]]) {
      const clip = [P(a, 0), P(b, 0), P(b, y(...b)), P(a, y(...a))];
      const F = new Face(pen, [a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], hi, b[1]], [a[0], hi, a[1]], MAT.terra, { lit: 0.06 });
      ctx.save();
      pen.path(clip);
      ctx.clip();
      paint(F, { type: "none", extra(F) {
        const { pal, R } = F, [n, fh] = fit(hi, 4.1), [m, bay] = fit(F.w, 2.55);
        for (let f = 2; f < n; f++) {
          const v = f * fh, a0 = v + fh * 0.44, b0 = v + fh * 0.97;
          F.rect(pal.glass, 0, a0, F.w, b0);
          for (let k = 0; k < m; k++) {
            const q = R(), u = k * bay;
            if (q < F.litP) F.rect(pal.lit, u, a0, u + bay, b0), F.light(u, a0, u + bay, b0);
            else if (q > 0.78) F.rect(pal.glass2, u, a0, u + bay, b0);
            else if (q > 0.72) F.rect(pal.blind, u, lerp(a0, b0, 0.5), u + bay, b0);
          }
          if (fh * F.ppm > 7) F.rect(pal.ink, 0, b0 - 0.35, F.w, b0), F.rect(pal.hi, 0, a0 - 0.4, F.w, a0);
          if (fh * F.ppm > 12) F.hair(0, v + fh * 0.18, F.w, v + fh * 0.18, 0.7, pal.lo);
        }
        if (bay * F.upx > 4) for (let k = 1; k < m; k++) F.hair(k * bay, fh * 2.46, k * bay, hi, clamp(F.ppm * 0.13, 0.5, 1.1), pal.lo2);
        // two-storey lobby behind square piers
        F.rect(pal.glass2, 0, 0.4, F.w, fh * 2 - 1.2);
        for (let k = 0; k <= m; k += 3) F.rect(pal.wall, k * bay - 0.6, 0, k * bay + 0.6, fh * 2), F.rect(pal.lo2, k * bay + 0.6, 0, k * bay + 0.9, fh * 2 - 1.2);
      } }, self);
      ctx.restore();
      pen.inkPoly(clip, line, ink);
    }
    // the slanted face: a diamond of glass in two leaves, split by a deep notch
    const F = P(c[0], lo), E = P(c[1], y(...c[1])), B = P(c[2], hi), L = P(c[3], y(...c[3]));
    const at = (p, q, t) => [lerp(p[0], q[0], t), lerp(p[1], q[1], t)];
    const leaf = (side, cols, bars) => {
      const g = ctx.createLinearGradient(0, B[1], 0, F[1]);
      cols.forEach((v, i) => g.addColorStop(i / (cols.length - 1), pen.at(v, Z)));
      ctx.save();
      pen.path([F, B, side]);
      ctx.clip();
      pen.poly([F, B, side], g);
      if (pen.simple) return ctx.restore();
      // glazing bars run with the edges of the roof, so the slope reads
      const n = 13;
      for (let i = 1; i < n * 2; i++) {
        const t = i / n, across = t <= 1 ? [at(F, side, t), at(F, B, t / 2)] : [at(side, B, t - 1), at(F, B, t / 2)];
        pen.line(across, clamp(s * (i % 4 ? 0.1 : 0.2), 0.5, 1.8), alpha(ink, bars * (i % 4 ? 0.7 : 1)));
      }
      for (let i = 1; i < 7; i++) {
        const q = at(side, at(F, B, 0.5), i / 7), d = [(B[0] - F[0]) * 0.5, (B[1] - F[1]) * 0.5];
        pen.line([[q[0] - d[0], q[1] - d[1]], [q[0] + d[0], q[1] + d[1]]], clamp(s * 0.1, 0.5, 1.2), alpha(ink, bars * 0.7));
      }
      ctx.restore();
    };
    leaf(L, ["#cfeae3", "#eef6ea", "#fbf1d8"], 0.3);
    leaf(E, ["#7cc5c8", "#8fd2d2", "#a9dcd8"], 0.38);
    const cut = clamp(s * 0.75, 1.2, 7);
    pen.poly([[F[0] - cut * 0.3, F[1]], [B[0] - cut * 0.35, B[1]], [B[0] + cut * 0.35, B[1]], [F[0] + cut * 0.3, F[1]]], pen.at(T.deep, Z));
    pen.line([[F[0] - cut * 0.3, F[1]], [B[0] - cut * 0.35, B[1]]], line * 0.6, ink);
    pen.line([F, E, B, L], s * 1.3, ink, true);
    pen.line([F, E, B, L], s * 0.95, pen.at("#fff6df", Z), true);
  };
  const self = part(c, 0, 150, "terra", {}, { draw });
  return { name: "crain", parts: [self], box: [x - r, x + r, z - r, z + r] };
}

/* Chicago Board of Trade: Deco wings, a recessed centre, pyramid roof, a figure on top. */
export function boardOfTrade(x, z) {
  // pavilions with windows in pairs, finished by carved panels and blunt fins
  const wing = () => ({
    type: "none", lit: 0.06,
    extra(F) {
      const { pal } = F, [m, bay] = fit(F.w - 1.6, 4.6), top = F.h - 4;
      windows(F, 0.6, top, { u0: 0.8, u1: F.w - 0.8, bay, per: 2, ww: 0.56, fh: 3.8 });
      for (let c = 1; c < m; c++) F.rect(pal.hi, 0.8 + c * bay - 0.3, 0, 0.8 + c * bay + 0.02, top, 0.1), F.rect(pal.lo, 0.8 + c * bay + 0.02, 0, 0.8 + c * bay + 0.26, top);
      F.rect(pal.lo, 0, top, F.w, top + 0.5);
      for (let c = 0; c < m; c++) for (const d of [0.3, 0.5, 0.7]) F.rect(pal.lo2, 0.8 + (c + d) * bay - 0.22, top + 1, 0.8 + (c + d) * bay + 0.22, F.h - 1.3);
      F.rect(pal.hi, 0, F.h - 0.9, F.w, F.h, 0.2);
    },
  });
  // the central shaft is all vertical: dark strips from the clock to the roof
  const shaft = {
    type: "none", lit: 0.07,
    extra(F) {
      const { pal } = F, top = F.h - 7, edge = Math.min(4.2, F.w * 0.14);
      piers(F, 0, top, { u0: edge, u1: F.w - edge, bay: 3.3, pw: 0.46, fh: 3.8 });
      for (const u of [0, F.w - edge]) windows(F, 0, top, { u0: u, u1: u + edge, bay: edge, ww: 0.4, fh: 3.8 });
      const [n, b] = fit(F.w, 3.3);
      for (let c = 0; c < n; c++) for (const d of [0.26, 0.42, 0.58, 0.74]) F.rect(pal.lo, (c + d) * b - 0.14, top + 1.2, (c + d) * b + 0.14, F.h - 1.6);
      F.rect(pal.hi, 0, F.h - 0.9, F.w, F.h, 0.2);
    },
  };
  const podium = {
    type: "none", lit: 0.07, shadow: 0.8,
    extra(F) {
      const { pal, pen } = F, [m, bay] = fit(F.w, 5.4);
      for (let c = 0; c < m; c++) {
        const a = (c + 0.22) * bay, b = (c + 0.78) * bay;
        F.rect(F.R() < 0.4 ? pal.warm : pal.glass, a, 0.6, b, 7), F.hair((a + b) / 2, 0.6, (a + b) / 2, 7, 0.8, pal.lo);
        for (let v = 10.5; v < 31; v += 3.9) sash(F, a, v, b, v + 2.9, { sill: false });
        F.rect(pal.ink, a - 0.1, 10.5, a + 0.08, 31), F.rect(pal.hi, b, 10.5, b + 0.25, 33);
      }
      course(F, 8.4, 0.8), course(F, 33, 0.7), F.rect(pal.hi, 0, F.h - 1, F.w, F.h, 0.3);
      for (let c = 0; c < m; c++) for (const d of [0.3, 0.43, 0.57, 0.7]) F.rect(pal.lo, (c + d) * bay - 0.16, 35.2, (c + d) * bay + 0.16, 39.6);
      F.flush();
      if (Math.abs(F.n[1]) < 0.7 || F.ppm < 1.5) return;
      // the clock over the entrance, on its carved block
      const mid = F.w / 2, cy = 38, dial = (k) => Array.from({ length: 32 }, (_, i) => F.pt(mid + k * Math.cos((i / 16) * Math.PI), cy + k * Math.sin((i / 16) * Math.PI), 0.3));
      F.rect(pal.wall, mid - 6, 33.6, mid + 6, F.h + 2.4, 0.3), F.rect(pal.hi, mid - 6, F.h + 1.6, mid + 6, F.h + 2.4, 0.3);
      for (const u of [mid - 6, mid + 6]) F.hair(u, 33.7, u, F.h, clamp(F.ppm * 0.16, 0.6, 1.4), pal.lo2);
      F.flush();
      pen.poly(dial(3), pal.lo2), pen.poly(dial(2.5), pen.at("#fff3cf", F.Z)), pen.line(dial(3), clamp(F.ppm * 0.16, 0.5, 1.4), pal.ink, true);
      for (const [a, k] of [[3.95, 1.4], [1, 2.1]]) pen.line([F.pt(mid, cy, 0.3), F.pt(mid + Math.sin(a) * k, cy + Math.cos(a) * k, 0.3)], clamp(F.ppm * 0.22, 0.7, 2), pal.ink);
    },
  };
  const fins = (x0, x1, z0, z1, y0, h = 2.4) => deco((x0 + x1) / 2, (z0 + z1) / 2, y0, y0 + 0.1, 1, (pen) => {
    for (const [a, b] of [[x0, z1], [x1, z1], [x0, z0], [(x0 + x1) / 2, z0], [x1, z0]].sort(toUs(pen))) smallBox(pen, a - 0.8, a + 0.8, b - 0.8, b + 0.8, y0 - 0.6, y0 + h, "lime");
  });
  const parts = [
    part(box(x - 27, x + 27, z - 26, z + 26), 0, 42, "lime", podium),
    part(box(x - 18, x + 18, z - 6, z + 24), 42, 150, "lime", shaft),
    part(box(x - 27, x - 13, z - 22, z + 18), 42, 108, "lime", wing()),
    fins(x - 26, x - 14, z - 21, z + 17, 108),
    part(box(x + 13, x + 27, z - 22, z + 18), 42, 108, "lime", wing()),
    fins(x + 14, x + 26, z - 21, z + 17, 108),
    part(box(x - 23, x - 13, z - 17, z + 18), 108, 132, "lime", wing()),
    fins(x - 22, x - 14, z - 16, z + 17, 132, 2),
    part(box(x + 13, x + 23, z - 17, z + 18), 108, 132, "lime", wing()),
    fins(x + 14, x + 22, z - 16, z + 17, 132, 2),
    part(box(x - 15, x + 15, z - 10, z + 18), 150, 160, "lime", { type: "none", lit: 0.07, extra(F) {
      const { pal } = F, [n, b] = fit(F.w, 5);
      for (let c = 0; c < n; c++) sash(F, (c + 0.24) * b, 3.4, (c + 0.76) * b, 6.4), F.rect(pal.hi, c * b - 0.25, 0, c * b + 0.25, 8.6);
      F.rect(pal.lo2, 0, 8.6, F.w, 9), F.rect(pal.hi, 0, 9, F.w, 10, 0.3);
    } }),
    deco(x, z + 4, 160, 161, 15, (pen) => {
      spireRoof(pen, box(x - 15.6, x + 15.6, z - 10.6, z + 18.6), 160, 173, "aqua", { rib: 1.5, k: 0.12 });
      smallBox(pen, x - 2, x + 2, z + 2, z + 6, 172.4, 175.4, "steel", 3);
      // the goddess of grain: robe, folded arms, small head
      const cz = z + 4, a = pen.cam.p(x, 175.4, cz), k = pen.cam.f / a[2];
      lathe(pen, x, 175.4, cz, [[1.3, 0], [1.3, 0.5], [0.85, 0.7], [0.95, 3], [1.15, 5.2], [1.35, 6.8], [1.2, 7.6], [0.45, 8], [0.42, 8.3], [0.6, 8.8], [0.55, 9.3], [0, 9.7]], "terra", { rings: [0.6] });
      if (k > 2.5) for (const u of [-0.5, 0, 0.5]) pen.line([[a[0] + u * k * 0.9, a[1] - 0.9 * k], [a[0] + u * k * 1.1, a[1] - 5.4 * k]], clamp(k * 0.1, 0.5, 1.2), alpha(pen.at(T.night, a[2]), 0.4));
    }),
  ];
  return { name: "cbot", parts, box: [x - 27, x + 27, z - 26, z + 26] };
}

/* A dark Miesian slab, the foil that makes Marina City and Wrigley read. */
export function blackSlab(x, z) {
  const W = 20, D = 38, H = 212;
  const s = { type: "none", lit: 0.06, extra(F) {
    const { pal } = F, [n, b] = fit(F.w, 9);
    curtain(F, H, { fh: 3.9, bay: 1.5, plant: [[0, 9], [92, 98], [H - 9, H - 1]], seed: 31 });
    // every sixth mullion stands on a column
    for (let c = 1; c < n; c++) F.hair(c * b, 9, c * b, H, clamp(F.ppm * 0.2, 0.7, 1.8), pal.hi);
    // tall open ground floor: bright lobby glass set back behind the columns
    F.rect(pal.ink, 0, 0, F.w, 9), F.rect(pal.warm, 1.5, 0.4, F.w - 1.5, 6.4);
    for (let u = 1.5; u < F.w - 1; u += 1.5) F.hair(u, 0.4, u, 6.4, 0.8, pal.lo2);
    for (let c = 0; c <= n; c++) F.rect(pal.wall, clamp(c * b - 0.6, 0, F.w - 1.2), 0, clamp(c * b + 0.6, 1.2, F.w), 9);
    F.rect(pal.wall, 0, 8.4, F.w, 9.4);
  } };
  return { name: "slab", parts: [part(box(x - W, x + W, z - D, z + D), 0, H, "black", s)], box: [x - W, x + W, z - D, z + D] };
}
