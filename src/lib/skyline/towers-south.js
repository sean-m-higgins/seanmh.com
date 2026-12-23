// Towers borrowed for the right bank. Sizes are the real ones, in metres.
// make(x, z, turn): `turn` rotates the plan so the broad face takes the sun and
// the face on its right falls into shade. The default is the best side.
// See docs/skyline.md.
import { DIR, Face, HAZE, MAT, T, alpha, clamp, lerp, mix, noise, prism, tone } from "./core.js";
import { paint, wash } from "./facades.js";
import { inset, mast, part, ring } from "./massing.js";

/** Plan frame: u runs right along the broad face, w runs away from the viewer. */
const frame = (x, z, turn) => {
  const c = Math.cos(turn), s = Math.sin(turn);
  return (u, w) => [x + u * c + w * s, z - u * s + w * c];
};
/** Further to the side a tower turns a little more, so its shaded face stays in view. */
const turned = (x, z, best) => best + 0.55 * Math.atan2(x, z);
/** Something that draws itself but still casts a shadow. */
const solid = (poly, y0, y1, draw, more = {}) => ({ ...prism(poly, y0, y1), mat: "stone", spec: {}, draw, ...more });
const bounds = (P) => [Math.min(...P.map((p) => p[0])), Math.max(...P.map((p) => p[0])), Math.min(...P.map((p) => p[1])), Math.max(...P.map((p) => p[1]))];
const ramp = (cols, t) => {
  const k = clamp(t) * (cols.length - 1), i = Math.min(cols.length - 2, Math.floor(k));
  return mix(cols[i], cols[i + 1], k - i);
};
/** The same pale halo and thick outline that every other tower gets. */
function contour(pen, Z, shapes) {
  if (pen.simple) return;
  const s = pen.cam.f / Z;
  for (const p of shapes) pen.line(p, clamp(s * 1.6, 2, 9), alpha(mix(HAZE, T.cream, 0.3), Z > 1500 ? 0.35 : clamp((Z - 330) / 900, 0.1, 0.45)), true);
  for (const p of shapes) pen.line(p, clamp(s * 0.62, 0.9, 4), pen.at(T.night, Z), true);
}
/** Shadows from the rest of the city, but not from the tower's own parts. */
function cityShadow(F, own, k = 1) {
  const { pen } = F, all = pen.prisms;
  pen.prisms = all.filter((q) => q.tower !== own);
  F.castShadow(null, k);
  pen.prisms = all;
}

/** Paint small prisms in the order given, for crowns that need their own order. */
function local(pen, parts) {
  const { cam } = pen, seen = parts.map((q) => q.poly.map((a, i) => [a, q.poly[(i + 1) % q.poly.length]]).filter(([a, b]) => (b[1] - a[1]) * q.sign * (cam.x - a[0]) - (b[0] - a[0]) * q.sign * (cam.z - a[1]) > 0.01).sort(([a, b], [c, d]) => Math.min(c[1], d[1]) - Math.min(a[1], b[1])));
  contour(pen, cam.p(parts[0].poly[0][0], 0, parts[0].poly[0][1])[2], parts.flatMap((q, i) => seen[i].map(([a, b]) => [cam.p(a[0], q.y0, a[1]), cam.p(b[0], q.y0, b[1]), cam.p(b[0], q.y1, b[1]), cam.p(a[0], q.y1, a[1])])));
  parts.forEach((q, i) => {
    if (q.before) q.before(pen);
    for (const [a, b] of seen[i]) paint(new Face(pen, [a[0], q.y0, a[1]], [b[0], q.y0, b[1]], [b[0], q.y1, b[1]], [a[0], q.y1, a[1]], MAT[q.mat] ?? q.mat), q.spec, q);
  });
}

/* Vista Tower / St. Regis: three stems of stacked frustums, wide where the next is narrow. */
export function vista(x, z, turn = turned(x, z, 0.5)) {
  const P = frame(x, z, turn), WIDE = 15.2, SLIM = 12.7, STEP = WIDE + SLIM - 0.2;
  const levels = [0, 47, 91, 132, 176, 216, 260, 307, 363], fh = 3.55;
  // k: 0 when the ground floor is slim, 1 when it is wide
  const stem = (i, top, k, fwd) => {
    const lv = levels.filter((y) => y <= top), uc = i * STEP;
    const half = (y) => {
      let j = 0;
      while (j < lv.length - 2 && y > lv[j + 1]) j++;
      const a = (j + k) % 2 ? WIDE : SLIM, b = (j + 1 + k) % 2 ? WIDE : SLIM;
      return lerp(a, b, clamp((y - lv[j]) / (lv[j + 1] - lv[j])));
    };
    return { uc, lv, k, fwd, half, H: top, seed: i };
  };
  const tall = stem(1, 363, 0, 0), mid = stem(0, 260, 1, 5), low = stem(-1, 176, 0, 0);
  const front = (S, y) => -S.half(y) - S.fwd;
  const cloud = noise(61), fleck = noise(62);

  /** One side of a stem. s runs 0..1 along it, and the edges follow the frustums. */
  const side = (pen, S, which, at) => {
    const c = (s, y) => at(s, y), b0 = c(0, 40), b1 = c(1, 40), w = Math.hypot(b1[0] - b0[0], b1[1] - b0[1]);
    if (w < 1) return;
    const F = new Face(pen, [b0[0], 0, b0[1]], [b1[0], 0, b1[1]], [b1[0], S.H, b1[1]], [b0[0], S.H, b0[1]], ["#a9dcd8", "#5fb1b8", "#17596a"], { w: 26, h: S.H, seed: `vista${S.seed}${which}` });
    F.pt = (u, y) => {
      const p = c(u / 26, y);
      return pen.cam.p(p[0], y, p[1]);
    };
    const out = [...S.lv.map((y) => F.pt(0, y)), ...[...S.lv].reverse().map((y) => F.pt(26, y))];
    return { F, out, S, which };
  };
  const paintSide = (pen, { F, out, S, which }) => {
    const { pal, R, Z } = F, lit = F.t > 0.45, A = (q) => pen.at(q, Z);
    // paler glass where the floors are wide, deeper where they are slim, as built;
    // glass leaning back also holds more sky than glass leaning out
    const GLASS = lit ? ["#1f6f7d", "#2f8a95", "#4da5ad", "#7cc4c8", "#b2dedb", "#e6efd9"] : ["#0d3f4c", "#125060", "#1a6070", "#26737f", "#378a94", "#54a3aa"];
    pen.poly(out, pal.wall);
    const n = Math.round(S.H / fh), h = S.H / n, m = 16, bay = 26 / m, detail = h * F.ppm > 5;
    const strip = which === "right" && S === tall ? [0.4, 0.55] : null;
    for (let r = 0; r < n; r++) {
      const y = r * h;
      let j = 0;
      while (j < S.lv.length - 2 && y >= S.lv[j + 1] - 0.5) j++;
      const t = (y - S.lv[j]) / (S.lv[j + 1] - S.lv[j]), flare = (j + S.k) % 2 === 0, wide = flare ? t : 1 - t;
      const base = (u) => {
        // broken cloud on the leaning-back glass, a broken roofline on the other
        const q = cloud(u * 0.09 + S.seed * 7 + (which === "right" ? 40 : 0), y * 0.028);
        return ramp(GLASS, 0.06 + wide * 0.56 + (flare ? 0 : 0.17) + (q - 0.5) * 0.62);
      };
      const runs = 8, rw = 26 / runs;
      for (let i = 0; i < runs; i++) F.rect(A(base(i * rw)), i * rw, y, (i + 1) * rw, y + h);
      if (detail)
        for (let i = 0; i < m; i++) {
          const q = R(), a = i * bay + 0.12, b = (i + 1) * bay - 0.12;
          if (strip && i / m > strip[0] - 0.06 && i / m < strip[1]) continue;
          if (q < F.litP * 0.5) (F.rect(pal.lit, a, y + h * 0.2, b, y + h * 0.86), F.light(a, y + h * 0.2, b, y + h * 0.86));
          else if (q > 0.93) F.rect(A(mix(base(a), T.ice, lit ? 0.4 : 0.22)), a, y + h * 0.18, b, y + h);
          else if (q > 0.84) F.rect(A(mix(base(a), T.night, 0.22)), a, y + h * 0.18, b, y + h);
        }
    }
    F.flush();
    for (let r = 1; r < n; r++) {
      const y = r * h;
      let j = 0;
      while (j < S.lv.length - 2 && y > S.lv[j + 1]) j++;
      const flare = (j + S.k) % 2 === 0;
      // each floor steps out over the last, or back from it
      F.rect(alpha(A(T.night), lit ? (flare ? 0.62 : 0.4) : 0.6), 0, y - (flare ? 0.62 : 0.42), 26, y);
      if (detail) F.rect(alpha(A(lit ? "#fff6e2" : T.aqua), flare ? 0.28 : 0.55), 0, y, 26, y + 0.32);
    }
    F.flush();
    if (bay * F.upx > 2.6)
      for (let j = 0; j < S.lv.length - 1; j++)
        for (let i = 1; i < m; i++) F.hair(i * bay, S.lv[j], i * bay, S.lv[j + 1], clamp(F.ppm * 0.13, 0.4, 0.9), alpha(A(T.night), i % 4 ? 0.26 : 0.42));
    F.flush();
    if (strip) {
      // the stack of recessed balconies that runs the whole height
      const [a, b] = [strip[0] * 26, strip[1] * 26];
      for (let r = 4; r * h < S.H - 19; r++) F.rect(A(T.night), a, r * h - 0.2, b, (r + 1) * h);
      F.flush();
      for (let r = 5; r * h < S.H - 21; r++) F.rect(A("#6fb6bb"), a, r * h, b, r * h + 0.75);
      F.flush();
    }
    if (S === tall) {
      // the open floors that let the wind through, and the tall screen at the top
      F.rect(A(T.night), 0, 303.4, 26, 311.4);
      F.flush();
      F.rect(A("#d9964f"), 0.3, 310.2, 25.7, 311);
      F.rect(A("#1b5a66"), 0, 306.9, 26, 307.5);
      for (let i = 0; i <= 6; i++) F.rect(A(lit ? "#cfe9de" : "#5da8b0"), (i * 26) / 6 - 0.3, 303.4, (i * 26) / 6 + 0.3, 310.2);
      F.rect(A(lit ? "#fff3d6" : "#7dc0c4"), 0, 302.6, 26, 303.4);
      F.flush();
    }
    const cap = S === tall ? 11 : 6;
    F.rect(alpha(A(lit ? "#2f8a95" : "#0f4550"), 0.6), 0, S.H - cap, 26, S.H);
    F.flush();
    for (let i = 1; i < 26; i++) F.hair(i, S.H - cap, i, S.H, 0.6, alpha(A(lit ? T.ice : T.aqua), 0.4));
    F.rect(A(lit ? "#fff6e2" : "#8ccacc"), 0, S.H - 0.9, 26, S.H);
    F.flush();
    // the seams where one frustum turns into the next
    for (const y of S.lv.slice(1, -1)) if (S !== tall || y !== 307) F.hair(0, y, 26, y, clamp(F.ppm * 0.2, 0.5, 1.1), alpha(A(T.night), 0.5));
    F.flush();
    if (!pen.simple) cityShadow(F, "vista", 0.8);
    if (!lit && !pen.simple && F.ppm > 1.5) pen.hatch(out, clamp(F.ppm * 1.3, 4, 8.5), clamp(F.ppm * 0.14, 0.45, 1), alpha(pal.ink, 0.28), 1.05);
    pen.line(out, clamp(F.ppm * 0.3, 0.6, 1.9), alpha(pal.ink, 0.9), true);
  };

  const draw = (pen) => {
    const sees = (at) => {
      // is this side turned towards the camera?
      const a = at(0, 40), b = at(1, 40), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return ((b[1] - a[1]) * (pen.cam.x - a[0]) - (b[0] - a[0]) * (pen.cam.z - a[1])) / L > 0.5;
    };
    const faces = [];
    for (const S of [tall, low, mid]) {
      const uc = S.uc, f = (y) => front(S, y), back = (y) => (S === mid ? Math.max(f(y) + 0.3, front(tall, y)) : S.half(y));
      const L = (s, y) => P(uc - S.half(y), lerp(back(y), f(y), s)), M = (s, y) => P(uc + lerp(-1, 1, s) * S.half(y), f(y)), Rr = (s, y) => P(uc + S.half(y), lerp(f(y), back(y), s));
      if (S !== mid && sees(L)) faces.push(side(pen, S, "left", L));
      if (S !== low && sees(Rr)) faces.push(side(pen, S, "right", Rr));
      faces.push(side(pen, S, "front", M));
    }
    const list = faces.filter(Boolean);
    contour(pen, list[0].F.Z, list.map((q) => q.out));
    for (const q of list) {
      paintSide(pen, q);
      if (q.S === tall && q.which === "front" && !pen.simple) {
        // shadow the middle stem drops across the tall one
        const pts = [], ed = [];
        for (let y = 0; y <= 260; y += 10) {
          const d = Math.max(0, front(tall, y) - front(mid, y));
          ed.push([mid.uc + mid.half(y) - 1, y]);
          pts.push([mid.uc + mid.half(y) + 0.42 * d + 0.4, y]);
        }
        const at = ([u, y]) => pen.cam.p(...((p) => [p[0], y, p[1]])(P(u, front(tall, y))));
        pen.poly([...pts.map(at), ...ed.reverse().map(at)], alpha(pen.at(T.deep, q.F.Z), 0.62));
      }
    }
    for (const q of list) if (q.which === "front") wash(q.F, q.out);
  };
  const foot = [P(-STEP - 14, -14), P(-STEP + 14, -14), P(-14, -19), P(14, -19), P(STEP - 14, -14), P(STEP + 14, -14), P(STEP + 14, 14), P(-STEP - 14, 14)];
  const sq = (S) => [P(S.uc - 13.5, -13.5 - S.fwd), P(S.uc + 13.5, -13.5 - S.fwd), P(S.uc + 13.5, 13.5), P(S.uc - 13.5, 13.5)];
  const ghost = () => {}; // stems that only cast shadows; the first part draws all three
  return {
    name: "vista",
    parts: [
      solid(sq(tall), 0, 363, draw, { tower: "vista" }),
      solid(sq(mid), 0, 260, ghost, { tower: "vista" }),
      solid(sq(low), 0, 176, ghost, { tower: "vista" }),
    ],
    box: bounds(foot),
  };
}

const GRANITE = ["#fffaea", "#f1f4e6", "#8ccacd"];
/* 77 West Wacker: a granite temple front stretched over a tower of silver glass. */
export function wacker77(x, z, turn = turned(x, z, 0.55)) {
  const P = frame(x, z, turn), R = 21.8, K = 2.7, BASE = 14, N = 7, M = 15.655, ARC = BASE + N * M, EAVE = ARC + 7.8, PEAK = EAVE + 10.4; // the real one has 11 tiers; four are left out so that the towers behind it show
  // a square with a small square bitten out of every corner
  const poly = [[-R + K, -R], [R - K, -R], [R - K, -R + K], [R, -R + K], [R, R - K], [R - K, R - K], [R - K, R], [-R + K, R], [-R + K, R - K], [-R, R - K], [-R, -R + K], [-R + K, -R + K]].map(([u, w]) => P(u, w));
  const W = 2 * (R - K), pier = 1.25, cloud = noise(77), warp = noise(78);
  // wide, narrow, the sheer middle, narrow, wide
  const bays = [], widths = [7.1, 3.1, W - 20.4 - 6 * pier, 3.1, 7.1];
  widths.reduce((u, w) => (bays.push([u, u + w]), u + w + pier), pier);
  const through = [1, 4]; // where the granite crosses the sheer middle

  const extra = (F) => {
    const { pal, pen, R: rand } = F, lit = F.t > 0.45, notch = F.w < 5, A = (q) => pen.at(q, F.Z), c = pen.ctx;
    const list = notch ? [[0.5, F.w - 0.5]] : bays, sheer = notch ? -1 : 2, wall = pal.wall, big = F.ppm > 3.4;
    const SKYG = lit ? ["#57a9b2", "#76bfc5", "#93cfd1", "#b5dfda", "#d5eadb"] : ["#1b5f6d", "#2a7683", "#3c8d98", "#5aa7af"];
    const LOW = lit ? ["#11454f", "#1a5a66", "#2b7380"] : ["#0b333e", "#0f414d", "#16525f"];
    // the city across the river, standing in the glass
    const city = (u) => 34 + 46 * cloud(Math.floor(u / 4.6) * 1.7 + (lit ? 0 : 50), 3) + (u > 23 && u < 30 ? 10 : 0);
    const glass = (u, y) => {
      const k = cloud(u * 0.075 + (lit ? 0 : 30), y * 0.021 + 9), edge = city(u) + (warp(u * 1.1, y * 0.35) - 0.5) * 5;
      return y < edge ? ramp(LOW, warp(Math.floor(u / 2.3) * 3.1, Math.floor(y / 4) * 1.3)) : ramp(SKYG, 0.1 + 0.95 * k + 0.12 * (y / EAVE - 0.5));
    };
    list.forEach(([a, b]) => {
      const n = Math.max(2, Math.round((b - a) / 1.52)), d = (b - a) / n, rows = Math.round((ARC - BASE) / 3.92), h = (ARC - BASE) / rows;
      for (let i = 0; i < n; i++)
        for (let r = 0; r < rows; r++) {
          const y = BASE + r * h, q = rand();
          let col = glass(a + (i + 0.5) * d, y + h / 2);
          if (notch) col = mix(col, T.lake, 0.62);
          if (q > 0.94) col = mix(col, T.ice, 0.28);
          else if (q > 0.86) col = mix(col, T.deep, 0.16);
          F.rect(A(col), a + i * d, y, a + (i + 1) * d + 0.02, y + h + 0.02);
        }
    });
    F.flush();
    if (lit && !notch && !pen.simple) {
      // Marina City, wavering in the panes
      c.save();
      pen.path(F.quad(bays[2][0], BASE, bays[2][1], ARC));
      c.clip();
      for (const [m, r, top] of [[bays[2][0] + 5.2, 3.7, 104]]) {
        const at = (u, y) => F.pt(u + (warp(Math.floor(y / 3.9) * 2.7, 5) - 0.5) * 0.9 + 0.22 * Math.sin(y * 1.7 + u), y);
        // round, so it goes from light on one side to dark on the other
        const strips = 6;
        for (let j = 0; j < strips; j++) {
          const u0 = m - r + (2 * r * j) / strips, u1 = u0 + (2 * r) / strips + 0.05, dim = Math.abs(j / (strips - 1) - 0.3) * 1.25;
          for (let y = BASE; y < top; y += 1.95) {
            const fade = warp(y * 0.4, 2) * 0.35 + (1 - y / top) * 0.3;
            pen.poly([at(u0, y), at(u1, y), at(u1, Math.min(top, y + 1.95)), at(u0, Math.min(top, y + 1.95))], A(mix("#3a8b96", "#154f5b", dim)));
            pen.poly([at(u0, y), at(u1, y), at(u1, y + 0.85), at((u0 + u1) / 2, y + 1.05), at(u0, y + 0.85)], A(mix("#e2ecd9", "#4f9ea7", clamp(dim + fade - 0.1))));
          }
        }
        pen.poly([at(m - 1.5, top), at(m + 1.5, top), at(m + 1.5, top + 8), at(m - 1.5, top + 8)], A("#e6ecda"));
      }
      c.restore();
    }
    // joints of the curtain wall, in pairs, then the lamps
    for (const [i, [a, b]] of list.entries()) {
      const n = Math.max(2, Math.round((b - a) / 1.52)), d = (b - a) / n, rows = Math.round((ARC - BASE) / 3.92), h = (ARC - BASE) / rows;
      for (let r = 0; r < rows; r++) {
        const y = BASE + r * h;
        F.hair(a, y, b, y, clamp(F.ppm * 0.15, 0.5, 1.2), alpha(pal.ink, 0.5));
        if (big) F.hair(a, y + h * 0.34, b, y + h * 0.34, 0.6, alpha(pal.ink, 0.3));
      }
      if (d * F.upx > 3) for (let k = 1; k < n; k++) F.hair(a + k * d, BASE, a + k * d, ARC, clamp(F.ppm * 0.12, 0.4, 0.9), alpha(lit ? pal.ink : T.night, 0.4));
      if (notch) continue;
      for (let r = 0; r < rows; r++) if (rand() < F.litP * (i === 2 ? 1.6 : 1)) {
        const k = Math.floor(rand() * n), y = BASE + r * h;
        F.rect(pal.lit, a + k * d + 0.12, y + 0.4, a + (k + 1) * d - 0.12, y + h - 0.3);
        F.light(a + k * d + 0.12, y + 0.4, a + (k + 1) * d - 0.12, y + h - 0.3);
      }
    }
    F.flush();

    // granite: cross bands in pairs, piers with a base and a capital, each lit from the left
    const t1 = clamp(1.2 / F.ppm, 0.12, 0.34), bar = (a, b, y0, y1) => {
      F.rect(wall, a, y0, b, y1);
      F.rect(pal.hi, a, y1 - t1 * 1.3, b, y1);
      F.rect(pal.lo2, a, y0, b, y0 + t1);
      if (big) F.rect(pal.lo, a, y0 + (y1 - y0) * 0.44, b, y0 + (y1 - y0) * 0.44 + t1 * 0.7);
      F.rect(pal.ink, a, y0 - t1 * 1.5, b, y0); // its shadow on the glass
    };
    for (let k = 0; k <= N; k++) {
      const y = BASE + k * M, last = k === N;
      list.forEach(([a, b], i) => {
        if (i === sheer && !through.includes(k) && !last) return;
        const l = a - (i ? 0.01 : 0.5), rr = b + 0.01;
        bar(l, rr, y - (k ? 0 : 0), y + 1.3);
        if (!last) bar(l, rr, y + 4.1, y + 5.4);
      });
    }
    F.flush();
    const cols = notch ? [[0, 0.5], [F.w - 0.5, F.w]] : [[0, pier], ...bays.slice(0, -1).map(([, b]) => [b, b + pier]), [F.w - pier, F.w]];
    cols.forEach(([a, b]) => {
      F.rect(wall, a, BASE, b, EAVE - 1.5);
      if (F.upx * (b - a) < 3) return;
      F.rect(pal.hi, a, BASE, a + (b - a) * 0.2, EAVE - 1.5);
      F.rect(pal.lo, b - (b - a) * 0.24, BASE, b, EAVE - 1.5);
      F.rect(pal.ink, b, BASE, b + t1 * 0.9, ARC); // reveal
    });
    F.flush();
    if (big)
      for (let k = 0; k <= N; k++) {
        const y = BASE + k * M;
        for (const [a, b] of cols) {
          if (notch) continue;
          for (const [v, h] of [[y - 0.75, 0.5], [y + 5.4, 0.6]]) if (v > BASE && v < ARC) F.rect(pal.hi, a - 0.16, v, b + 0.16, v + h, 0.1), F.rect(pal.lo2, a - 0.16, v - t1, b + 0.16, v, 0.1);
          if (k < N) for (let j = 1; j < 4; j++) F.hair(a, y + 5.6 + j * 2.5, b, y + 5.6 + j * 2.5, 0.5, alpha(pal.lo2, 0.8));
          if (k < N) F.hair(a, y + 1.3, b, y + 1.3, 0.6, pal.lo2), F.hair(a, y + 4.1, b, y + 4.1, 0.6, pal.lo2);
        }
      }
    F.flush();

    // the arcade under the pediment
    F.rect(wall, 0, ARC + 1.3, F.w, EAVE);
    const arches = notch ? [[0.6, F.w - 0.6]] : bays.flatMap(([a, b], i) => {
      const n = [2, 1, 3, 1, 2][i], d = (b - a) / n;
      return Array.from({ length: n }, (_, k) => [a + k * d + 0.5, a + (k + 1) * d - 0.5]);
    });
    for (const [a, b] of arches) {
      const m = (a + b) / 2, r = (b - a) / 2, top = EAVE - 2.4 - Math.min(r, 1.7), curve = (o, d) => [F.pt(a - d, ARC + 1.5, o), F.pt(b + d, ARC + 1.5, o), ...Array.from({ length: 11 }, (_, i) => F.pt(m + (r + d) * Math.cos((i / 10) * Math.PI), top + (Math.min(r, 1.7) + d) * Math.sin((i / 10) * Math.PI), o))];
      if (F.ppm > 2) F.add(pal.lo, curve(0, 0.35));
      F.flush();
      F.add(A(lit ? "#256f7c" : "#0f4350"), curve(0, 0));
      F.flush();
      if (F.ppm > 2) F.hair(m, ARC + 1.5, m, top + Math.min(r, 1.7), 0.7, wall), F.hair(a, top, b, top, 0.7, wall);
      F.rect(pal.ink, a, ARC + 1.5, a + t1 * 1.4, top);
    }
    F.flush();
    F.rect(pal.lo2, 0, EAVE - 1.9, F.w, EAVE - 1.5);
    F.rect(pal.hi, -0.3, EAVE - 1.5, F.w + 0.3, EAVE, 0.4);
    F.flush();

    // the granite base: courses, pedimented openings, a tall middle portal
    F.rect(wall, 0, 0, F.w, BASE);
    if (F.ppm > 2) for (let y = 1.4; y < BASE - 1; y += 1.4) F.hair(0, y, F.w, y, 0.6, pal.lo2);
    if (!notch) {
      bays.forEach(([a, b], i) => {
        const m = (a + b) / 2, w = i === 2 ? 3.6 : i % 2 ? 1.1 : 2, h = i === 2 ? 9.2 : 6.4;
        F.rect(pal.hi, m - w - 0.8, 0, m + w + 0.8, h + 0.9, 0.2);
        F.rect(rand() < 0.5 || i === 2 ? pal.warm : pal.glass, m - w, 0, m + w, h);
        F.rect(pal.lo2, m - w - 1.1, h + 0.7, m + w + 1.1, h + 1.1, 0.3);
        if (i % 2 === 0) F.add(pal.hi, [F.pt(m - w - 1.3, h + 1.1, 0.4), F.pt(m + w + 1.3, h + 1.1, 0.4), F.pt(m, h + 1.1 + w * 0.42, 0.4)]);
        F.flush();
        if (F.ppm > 3) for (let k = 1; k < 4; k++) F.hair(m - w + (k * w) / 2, 0, m - w + (k * w) / 2, h, 0.9, pal.ink);
        F.hair(m - w, h * 0.66, m + w, h * 0.66, 0.9, pal.ink);
      });
      F.rect(pal.hi, -0.2, BASE - 1.2, F.w + 0.2, BASE, 0.4);
      F.rect(pal.lo2, 0, BASE - 1.6, F.w, BASE - 1.2);
    }
    F.flush();
  };

  const roof = (pen) => {
    const { cam } = pen, at = ([a, b], y) => cam.p(a, y, b), top = at(P(0, 0), PEAK);
    const ends = [[[-R + K, -R], [R - K, -R]], [[R, -R + K], [R, R - K]], [[R - K, R], [-R + K, R]], [[-R, R - K], [-R, -R + K]]].map((e) => e.map(([u, w]) => P(u, w)));
    const seen = ends.filter(([a, b]) => (b[1] - a[1]) * (cam.x - a[0]) - (b[0] - a[0]) * (cam.z - a[1]) > 0);
    const F0 = seen.map(([a, b]) => new Face(pen, [a[0], EAVE, a[1]], [b[0], EAVE, b[1]], [b[0], PEAK, b[1]], [a[0], PEAK, a[1]], GRANITE));
    const H = PEAK - EAVE;
    // copper-grey slopes running back to the crossing, seen past the gables
    const slopes = F0.flatMap((F) => [[F.pt(F.w / 2, H), top, F.pt(-0.6, 0)], [F.pt(F.w / 2, H), top, F.pt(F.w + 0.6, 0)]]);
    const gable = (F, d, o) => [F.pt(-0.9 + d * 3.4, 0, o), F.pt(F.w + 0.9 - d * 3.4, 0, o), F.pt(F.w / 2, H - d, o)];
    contour(pen, F0[0].Z, [...slopes, ...F0.map((F) => gable(F, 0, 0.6))]);
    for (const p of slopes) pen.poly(p, pen.at("#5aa7af", F0[0].Z)), pen.inkPoly(p, 1, pen.at(T.night, F0[0].Z));
    for (const F of F0.sort((p, q) => q.Z - p.Z)) {
      const { pal } = F, lit = F.t > 0.45, ink = clamp(F.ppm * 0.26, 0.6, 1.8), A = (q) => pen.at(q, F.Z);
      pen.poly(gable(F, 0, 0.6), pal.wall);
      // tympanum glass, set well back under the raking cornice
      const inner = [F.pt(4.6, 0.9), F.pt(F.w - 4.6, 0.9), F.pt(F.w / 2, H - 2.3)];
      pen.poly(inner, A(lit ? "#79c0c6" : "#1d6371"));
      pen.ctx.save();
      pen.path(inner);
      pen.ctx.clip();
      pen.poly([F.pt(F.w / 2, H), F.pt(F.w, 0), F.pt(F.w * 0.4, 0)], A(lit ? "#a9d9d6" : "#2f7e8a"));
      for (let i = 1; i < 25; i++) F.hair((F.w * i) / 25, 0, (F.w * i) / 25, H, i % 4 ? 0.6 : 1.1, alpha(pal.ink, 0.55));
      for (let v = 2.4; v < H; v += 1.6) F.hair(0, v, F.w, v, 0.6, alpha(pal.ink, 0.5));
      F.flush();
      // the shadow the cornice throws on it
      const sh = [F.pt(3.2, 0.9), F.pt(F.w / 2, H - 1.9), F.pt(F.w - 3.2, 0.9), F.pt(F.w - 6.6, 0.9), F.pt(F.w / 2, H - 3.3), F.pt(6.6, 0.9)];
      pen.poly(sh, alpha(pal.ink, 0.5));
      pen.ctx.restore();
      pen.line(inner, ink * 0.8, pal.ink, true);
      for (const s of [0, 1]) {
        const e = (d, o) => [F.pt(s ? F.w + 0.9 - d * 3.4 : -0.9 + d * 3.4, 0, o), F.pt(F.w / 2, H - d, o)];
        pen.poly([...e(0, 0.8), ...e(0.75, 0.8).reverse()], pal.hi);
        pen.line(e(0.8, 0.8), ink * 0.7, pal.ink);
        pen.line(e(1.4, 0.4), ink * 0.5, pal.lo2);
        if (F.ppm > 3) for (let i = 1; i < 22; i++) {
          const u = lerp(s ? F.w : 0, F.w / 2, i / 22), v = (H * i) / 22;
          F.rect(pal.lo2, u - 0.22, v - 1.35, u + 0.22, v - 0.9, 0.6);
        }
      }
      F.rect(pal.hi, -0.6, 0, F.w + 0.6, 0.55, 0.6);
      F.rect(pal.lo2, 2.4, 0.55, F.w - 2.4, 0.8, 0.3);
      F.flush();
      pen.inkPoly(gable(F, 0, 0.8), ink, pal.ink);
    }
  };
  return {
    name: "wacker77",
    parts: [
      part(poly, 0, EAVE, GRANITE, { type: "none", extra, shadow: 0.7 }, { tower: "wacker77" }),
      solid(inset(poly, 0.7), EAVE, PEAK - 2, roof, { tower: "wacker77" }),
    ],
    box: bounds(poly),
  };
}

/* 311 South Wacker: a pink granite octagon with a lantern of lit glass for a crown. */
export function wacker311(x, z, turn = turned(x, z, 0.3)) {
  const PINK = ["#f7d3a8", "#dcc6ad", "#4c8790"], H = 257, r = 25.2;
  const T0 = turn + Math.PI / 8, oct = (k) => ring(x, z, k, 8, T0);
  const face = (y0) => (F) => {
    const { pal, R } = F, fh = 3.9, n = Math.round(F.h / fh), h = F.h / n, big = h * F.ppm > 6;
    const which = Math.round((Math.atan2(F.n[1], F.n[0]) - turn) / (Math.PI / 4)), broad = which % 2 === 0, w = F.w;
    const pane = (u0, v0, u1, v1) => {
      const q = R(), lit = q < F.litP;
      F.rect(lit ? pal.lit : q < 0.3 || (q > 0.9 && F.t > 0.6) ? pal.glass2 : q > 0.9 ? pal.sky : pal.glass, u0, v0, u1, v1);
      if (lit) F.light(u0, v0, u1, v1);
      if (big && !lit) F.rect(pal.ink, u0, v1 - 0.3, u1, v1);
    };
    for (let i = 0; i < n; i++) {
      const v = i * h, y = y0 + v, plant = (y > 60 && y < 67) || (y > 186 && y < 193.5), pale = y > 226 && y < 230.5;
      if (plant) {
        F.rect(pal.glass, w * 0.08, v + 0.2, w * 0.92, v + h * 0.9);
        for (let k = 1; k < 9; k++) F.rect(pal.wall, w * (0.08 + 0.093 * k) - 0.16, v, w * (0.08 + 0.093 * k) + 0.16, v + h);
        continue;
      }
      if (broad)
        for (const [a, b] of [[0.07, 0.48], [0.52, 0.93]]) {
          if (pale) F.rect(pal.hi, w * a, v + h * 0.2, w * b, v + h * 0.85);
          else for (let k = 0; k < 4; k++) pane(w * lerp(a, b, k / 4) + 0.06, v + h * 0.3, w * lerp(a, b, (k + 1) / 4) - 0.06, v + h * 0.76);
          if (big) F.rect(pal.hi, w * a, v + h * 0.3 - 0.28, w * b, v + h * 0.3);
        }
      else for (let k = 0; k < 3; k++) pane(w * 0.4 + (k * w * 0.2) / 3 + 0.05, v + h * 0.3, w * 0.4 + ((k + 1) * w * 0.2) / 3 - 0.05, v + h * 0.76);
    }
    if (!broad)
      // three thin lanes of glass on either side, unbroken from floor to floor
      for (const c of [0.2, 0.8]) for (const d of [-1, 0, 1]) {
        const u = w * c + d * 1.75;
        for (let i = 0; i < n; i++) {
          const y = y0 + i * h;
          if ((y > 60 && y < 67) || (y > 186 && y < 193.5) || (y > 226 && y < 230.5)) continue;
          pane(u - 0.52, i * h + 0.12, u + 0.52, (i + 1) * h - (i % 3 === 2 ? 0.7 : 0.1));
        }
        if (F.upx > 2) F.rect(pal.hi, u - 0.98, 0, u - 0.66, F.h - 2);
      }
    F.flush();
    if (big) for (let i = 0; i <= n; i += 1) F.hair(0, i * h, w, i * h, 0.5, pal.lo);
    F.rect(pal.hi, 0, 0, clamp(1.4 / F.upx, 0.3, 0.7), F.h);
    F.rect(pal.hi, -0.2, F.h - 1.3, w + 0.2, F.h, 0.3);
    F.rect(pal.lo2, 0, F.h - 1.8, w, F.h - 1.3);
  };
  const crown = (pen) => {
    const { cam } = pen, Z = cam.p(x, 0, z)[2], s = cam.f / Z, ink = pen.at(T.night, Z), a0 = Math.atan2(cam.z - z, cam.x - x);
    const lantern = (cx, cz, rad, y0, y1, ribs, rows) => {
      const at = (a, y, k = 1) => cam.p(cx + rad * k * Math.cos(a), y, cz + rad * k * Math.sin(a));
      const arc = (y, k = 1) => Array.from({ length: 33 }, (_, i) => at(a0 - Math.PI / 2 + (i / 32) * Math.PI, y, k));
      const shape = [...arc(y0), ...arc(y1).reverse()];
      contour(pen, Z, [shape]);
      const e = arc(y0), lo = Math.min(e[0][0], e[32][0]), hi = Math.max(e[0][0], e[32][0]);
      const g = pen.ctx.createLinearGradient(lo, 0, hi, 0);
      [[0, "#e9d6a0"], [0.22, "#fff6d8"], [0.5, "#fbe6b2"], [0.78, "#dccb99"], [1, "#8fb3a6"]].forEach(([k, c]) => g.addColorStop(k, pen.at(c, Z)));
      pen.poly(shape, g);
      // glazing bars crowd together towards the edges, which is what makes it round
      for (let i = 1; i < ribs; i++) {
        const a = a0 - Math.PI / 2 + (i / ribs) * Math.PI;
        pen.line([at(a, y0), at(a, y1)], clamp(s * 0.13, 0.5, 1.2), alpha(pen.at(T.lake, Z), 0.62));
      }
      for (let i = 1; i < rows; i++) pen.line(arc(lerp(y0, y1, i / rows)), clamp(s * 0.13, 0.5, 1.2), alpha(pen.at(T.lake, Z), i % 2 ? 0.5 : 0.8));
      // steel rim and the comb of posts above it
      const rim = [...arc(y1 - 1.1, 1.03), ...arc(y1, 1.03).reverse()];
      pen.poly(rim, pen.at("#dff0ea", Z));
      pen.line(rim, clamp(s * 0.2, 0.6, 1.3), ink, true);
      for (let i = 0; i <= ribs; i += 2) {
        const a = a0 - Math.PI / 2 + (i / ribs) * Math.PI;
        pen.line([at(a, y1, 1.03), at(a, y1 + rad * 0.17, 1.03)], clamp(s * 0.22, 0.6, 1.4), ink);
      }
      pen.line(arc(y1 + rad * 0.1, 1.03), clamp(s * 0.12, 0.5, 0.9), ink);
      for (const k of [0, 32]) pen.line([arc(y0)[k], arc(y1)[k]], clamp(s * 0.26, 0.7, 1.7), ink);
    };
    const stone = { type: "none", shadow: 0, cornice: 0, extra(F) {
      if (F.w < 3) return F.rect(F.pal.hi, 0, F.h - 0.8, F.w, F.h);
      const { pal, w, h } = F;
      F.rect(pal.ink, w * 0.3, 1.5, w * 0.7, h - 3.4);
      F.rect(pal.glass2, w * 0.3 + 0.35, 1.5, w * 0.7, h - 3.9);
      for (let k = 1; k < 4; k++) F.hair(w * (0.3 + 0.1 * k), 1.5, w * (0.3 + 0.1 * k), h - 3.4, 0.8, pal.wall);
      for (let v = 3; v < h - 1; v += 2.6) F.hair(0, v, w * 0.28, v, 0.5, pal.lo2), F.hair(w * 0.72, v, w, v, 0.5, pal.lo2);
      F.rect(pal.hi, 0, h - 0.8, w, h);
      F.rect(pal.lo2, 0, h - 1.2, w, h - 0.8);
    } };
    // four stone bastions around the lantern, each with a small lantern of its own
    const forts = [1, 3, 5, 7].map((k) => {
      const a = turn + (k * Math.PI) / 4, c = Math.cos(a), sn = Math.sin(a), at = (d, t) => [x + c * d - sn * t, z + sn * d + c * t];
      const slab = (d0, d1, t0, t1) => [at(d0, t0), at(d1, t0), at(d1, t1), at(d0, t1)];
      return { c: at(15.6, 0), depth: cam.p(...[at(16, 0)].flatMap(([p, q]) => [p, 0, q]))[2], parts: [part(slab(10.5, 20.4, -5, 5), H - 0.5, 274, PINK, stone), ...[-1, 1].map((e) => part(slab(11, 21.4, e * 5, e * 7), H - 0.5, 267, PINK, stone))] };
    }).sort((p, q) => q.depth - p.depth);
    const fort = (f) => {
      lantern(...f.c, 4.7, 272, 284, 10, 4);
      local(pen, f.parts.sort((p, q) => cam.p(q.poly[1][0], 0, q.poly[1][1])[2] - cam.p(p.poly[1][0], 0, p.poly[1][1])[2]));
    };
    forts.slice(0, 2).forEach(fort);
    lantern(x, z, 11.8, H - 1, 293, 22, 9);
    forts.slice(2).forEach(fort);
  };
  const tag = { tower: "wacker311" };
  return {
    name: "wacker311",
    parts: [
      part(oct(r), 0, 236, PINK, { type: "none", extra: face(0), lit: 0.022 }, tag),
      part(oct(r - 1.1), 236, H, PINK, { type: "none", extra: face(236), lit: 0.022, shadow: 0 }, tag),
      solid(oct(14), H, 290, crown, tag),
    ],
    box: bounds(oct(r)),
  };
}

/* Two Prudential Plaza: chevrons stacked up each face to a louvred diamond and a needle. */
export function twoPrudential(x, z, turn = turned(x, z, 0.62)) {
  const P = frame(x, z, turn), R = 19.4, MIDW = 4.6, SIDE = 4, bay = (R - MIDW) / SIDE, PEAK = 257, FOOT = 225, APEX = 277;
  const GREY = ["#f3e7c8", "#b9d4d0", "#3f8791"], cloud = noise(202), fh = 3.95;
  // each layer stands proud of the one behind and stops lower, in steps down from its point
  const layers = [{ out: 0, peak: PEAK, drop: 7.4, from: 178 }, { out: 1.7, peak: 211, drop: 6.2, from: 134 }, { out: 3.4, peak: 166, drop: 6.2, from: 0 }];
  const top = (L, j) => L.peak - 5.5 - j * L.drop;

  const wall3 = (pen, F) => {
    const { pal, R: rand } = F, lit = F.t > 0.45, A = (q) => pen.at(q, F.Z), w = clamp(F.ppm * 0.26, 0.6, 1.7), big = F.ppm > 3.4;
    const SKY = lit ? ["#2b7f8b", "#5aaeb6", "#9ad5d5", "#dcefdf"] : ["#114a57", "#1f6673", "#33828d", "#4c9aa3"];
    const span = A(mix(F.raw, T.lake, lit ? 0.26 : 0.4));
    for (const L of layers) {
      const o = L.out, c = R, rim = [];
      // outline: up the steps on the left, over the point, down the steps on the right
      for (let j = SIDE - 1; j >= 0; j--) rim.push([c - MIDW - (j + 1) * bay, top(L, j)], [c - MIDW - j * bay, top(L, j)]);
      rim.push([c - MIDW, L.peak - 4.4], [c, L.peak], [c + MIDW, L.peak - 4.4]);
      for (let j = 0; j < SIDE; j++) rim.push([c + MIDW + j * bay, top(L, j)], [c + MIDW + (j + 1) * bay, top(L, j)]);
      const shape = [F.pt(0, 0, o), ...rim.map(([u, y]) => F.pt(u, y, o)), F.pt(2 * R, 0, o)];
      if (o) {
        // the thickness of the layer, seen along its steps
        for (let i = 0; i < rim.length - 1; i++) {
          const [a, b] = [rim[i], rim[i + 1]];
          if (a[0] === b[0] && a[1] > b[1]) pen.poly([F.pt(...a, o), F.pt(...b, o), F.pt(...b, o - 1.7), F.pt(...a, o - 1.7)], pal.lo2);
        }
        // its two ends, at the corners of the tower
        for (const [u, col] of [[0, F.t > 0.45 ? pal.lo : pal.wall], [2 * R, A(mix(T.lake, T.deep, 0.35))]]) {
          const q = [F.pt(u, 0, o), F.pt(u, 0, o - 1.7), F.pt(u, top(L, SIDE - 1), o - 1.7), F.pt(u, top(L, SIDE - 1), o)];
          pen.poly(q, col);
          pen.line(q, w * 0.6, alpha(pal.ink, 0.7), true);
        }
        // and its shade on the wall above
        pen.line(rim.map(([u, y]) => F.pt(u + 0.5, y + 0.5, o - 1.7)), clamp(F.ppm * 0.9, 1.4, 5), alpha(pal.ink, 0.55));
      }
      pen.poly(shape, pal.wall);
      for (const e of [-1, 1])
        for (let j = 0; j < SIDE; j++) {
          const u = e < 0 ? c - MIDW - (j + 1) * bay : c + MIDW + j * bay, t = top(L, j);
          F.rect(span, u + bay * 0.17, L.from, u + bay * 0.83, t - 1.3, o);
          for (let y = Math.floor(L.from / fh) * fh; y + fh < t - 0.6; y += fh) {
            const q = rand(), on = q < F.litP * 0.45;
            F.rect(on ? pal.lit : q < 0.25 ? pal.glass2 : pal.glass, u + bay * 0.17, y + fh * 0.36, u + bay * 0.83, y + fh * 0.9, o);
            if (on) F.light(u + bay * 0.17, y + fh * 0.36, u + bay * 0.83, y + fh * 0.9);
            if (big && !on) F.rect(pal.ink, u + bay * 0.17, y + fh * 0.83, u + bay * 0.83, y + fh * 0.9, o);
          }
          F.rect(pal.hi, u, t - 0.8, u + bay, t, o + 0.1);
          if (bay * F.upx > 5) F.rect(pal.hi, u + bay * 0.86, L.from, u + bay, t, o + 0.1), F.rect(pal.lo, u, L.from, u + bay * 0.1, t, o + 0.1);
        }
      F.flush();
      // the sheer glass spine with its pointed head
      const g0 = c - MIDW + 0.6, g1 = c + MIDW - 0.6, n = 6, d = (g1 - g0) / n;
      const clipTo = [F.pt(g0, 0, o), F.pt(g1, 0, o), F.pt(g1, L.peak - 5.4, o), F.pt(c, L.peak - 1.5, o), F.pt(g0, L.peak - 5.4, o)];
      pen.ctx.save();
      pen.path(clipTo);
      pen.ctx.clip();
      for (let y = Math.floor(L.from / fh) * fh; y < L.peak; y += fh)
        for (let i = 0; i < n; i++) {
          const k = 0.5 + (y / PEAK - 0.45) * 0.9 + (cloud(i * 0.35 + (lit ? 0 : 9), y * 0.035) - 0.5) * 0.9, q = rand();
          F.rect(A(q > 0.95 ? mix(ramp(SKY, k), T.ice, 0.3) : ramp(SKY, k)), g0 + i * d, y, g0 + (i + 1) * d, y + fh + 0.05, o);
        }
      F.flush();
      for (let y = Math.floor(L.from / fh) * fh; y < L.peak; y += fh) F.hair(g0, y, g1, y, clamp(F.ppm * 0.14, 0.5, 1), alpha(pal.ink, 0.5), o);
      if (d * F.upx > 2.8) for (let i = 1; i < n; i++) F.hair(g0 + i * d, L.from, g0 + i * d, L.peak, i === 3 ? 1 : 0.6, alpha(pal.ink, i === 3 ? 0.6 : 0.4), o);
      F.flush();
      pen.ctx.restore();
      pen.line(clipTo.slice(1).concat([clipTo[0]]), w * 0.8, alpha(pal.ink, 0.85));
      pen.line(shape, w, alpha(pal.ink, 0.9), true);
    }
    // the street arcade
    F.rect(pal.lo2, 0, 0, 2 * R, 11, 3.4);
    for (let i = 0; i < 7; i++) F.rect(i === 3 ? pal.warm : pal.glass, ((i + 0.18) * 2 * R) / 7, 0, ((i + 0.82) * 2 * R) / 7, 9, 3.4);
    F.rect(pal.hi, 0, 10.2, 2 * R, 11.2, 3.6);
    F.flush();
    if (!pen.simple) cityShadow(F, "twoPrudential", 0.7);
    const out = [F.pt(0, 0, 3.4), F.pt(2 * R, 0, 3.4), F.pt(2 * R, FOOT, 0), F.pt(R, PEAK, 0), F.pt(0, FOOT, 0)];
    wash(F, out);
    if (!lit && !pen.simple && F.ppm > 1.5) pen.hatch(out, clamp(F.ppm * 1.3, 4, 8.5), clamp(F.ppm * 0.14, 0.45, 1), alpha(pal.ink, 0.28), 1.05);
  };

  const draw = (pen) => {
    const { cam } = pen, C = [[-R, -R], [R, -R], [R, R], [-R, R]].map(([u, w]) => P(u, w)), at = ([a, b], y) => cam.p(a, y, b);
    const Z = cam.p(x, 0, z)[2], s = cam.f / Z, ink = pen.at(T.night, Z), mid = C.map((a, i) => [(a[0] + C[(i + 1) % 4][0]) / 2, (a[1] + C[(i + 1) % 4][1]) / 2]);
    const tip = [x, z];
    // a kite of louvres over each corner, from the needle down to the shoulder
    const kites = C.map((c, i) => ({ c, a: mid[(i + 3) % 4], b: mid[i] })).filter(({ c }) => (c[0] - x) * (cam.x - c[0]) + (c[1] - z) * (cam.z - c[1]) > -260).map((k) => ({ ...k, Z: at(k.c, 0)[2], lit: clamp(((k.c[0] - x) * -DIR[0] + (k.c[1] - z) * -DIR[1]) / (R * Math.SQRT2)) })).sort((p, q) => q.Z - p.Z);
    const faces = C.map((a, i) => [a, C[(i + 1) % 4]]).filter(([a, b]) => (b[1] - a[1]) * (cam.x - a[0]) - (b[0] - a[0]) * (cam.z - a[1]) > 1)
      .map(([a, b]) => new Face(pen, [a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], PEAK, b[1]], [a[0], PEAK, a[1]], GREY)).sort((p, q) => q.Z - p.Z);
    contour(pen, Z, [...kites.map((k) => [at(tip, APEX), at(k.a, PEAK), at(k.c, FOOT), at(k.b, PEAK)]), ...faces.map((F) => [0, 2 * R].flatMap((u) => { const e = [[0, 3.4], [141.9, 3.4], [141.9, 1.7], [186.9, 1.7], [186.9, 0], [229.3, 0]].map(([y, o]) => F.pt(u, y, o)); return u ? e.reverse() : e; }))]);
    mast(pen, x, z, APEX - 3, 303, 0.95, "terra");
    for (const k of kites) {
      const edge = (e, y) => (y < PEAK ? at([lerp(k.c[0], e[0], (y - FOOT) / (PEAK - FOOT)), lerp(k.c[1], e[1], (y - FOOT) / (PEAK - FOOT))], y) : at([lerp(e[0], x, (y - PEAK) / (APEX - PEAK)), lerp(e[1], z, (y - PEAK) / (APEX - PEAK))], y));
      const kite = [at(tip, APEX), at(k.a, PEAK), at(k.c, FOOT), at(k.b, PEAK)], fin = pen.at(tone(["#fff8e4", "#d3ebe6", "#6fb3b9"], k.lit), k.Z), glass = pen.at(mix("#1d6674", "#0e3f4b", 1 - k.lit), k.Z);
      pen.poly(kite, glass);
      const n = Math.max(8, Math.min(18, Math.round((s * (APEX - FOOT)) / 7))), h = (APEX - FOOT) / n;
      for (let i = 0; i < n; i++) {
        const y = FOOT + (i + 0.45) * h, y1 = Math.min(APEX, y + h * 0.52);
        pen.poly([edge(k.a, y), edge(k.b, y), edge(k.b, y1), edge(k.a, y1)], fin);
        if (s > 3) pen.line([edge(k.a, y), edge(k.b, y)], 0.8, alpha(ink, 0.6));
      }
      // broad pale frames up to the needle
      for (const e of [k.a, k.b]) {
        const f = (y, q) => { const a = edge(e, y), b = edge(e === k.a ? k.b : k.a, y); return [lerp(a[0], b[0], q), lerp(a[1], b[1], q)]; };
        const strip = [f(PEAK - 3, 0), f(APEX, 0), f(PEAK - 3, 0.12)];
        pen.poly(strip, pen.at(tone(["#fffaea", "#e3f2ec", "#8fcace"], k.lit), k.Z));
        pen.line(strip, clamp(s * 0.14, 0.5, 1), ink, true);
      }
      pen.inkPoly(kite, clamp(s * 0.28, 0.6, 1.8), ink);
    }
    for (const F of faces) wall3(pen, F);
  };
  const sq = [[-R, -R], [R, -R], [R, R], [-R, R]].map(([u, w]) => P(u, w));
  return { name: "twoPrudential", parts: [solid(sq, 0, 240, draw, { tower: "twoPrudential" })], box: bounds(inset(sq, 1.18)) };
}

/* Jewelers Building: a terracotta block with a little temple on each corner and a domed belvedere on top. */
export function jewelers(x, z, turn = turned(x, z, 0.42)) {
  const P = frame(x, z, turn), W = 24, D = 22, S = 11.6, SZ = -1, BLOCK = 93, SHAFT = 137;
  const CLAY = ["#fde6bd", "#dfddc3", "#62a0a5"], sq = (w, d, c = 0) => [[-w, c - d], [w, c - d], [w, c + d], [-w, c + d]].map(([u, v]) => P(u, v));
  const arch = (F, col, a, b, v0, v1, o = 0) => {
    const m = (a + b) / 2, k = (b - a) / 2;
    F.add(col, [F.pt(a, v0, o), F.pt(b, v0, o), ...Array.from({ length: 9 }, (_, i) => F.pt(m + k * Math.cos((i / 8) * Math.PI), v1 - k + k * Math.sin((i / 8) * Math.PI), o))]);
  };
  const pane = (F, a, b, v0, v1, round) => {
    const { pal, R } = F, q = R(), on = q < F.litP * 1.1, col = on ? pal.lit : q < 0.3 ? pal.glass2 : pal.glass, big = (v1 - v0) * F.ppm > 7;
    if (round) arch(F, col, a, b, v0, v1);
    else F.rect(col, a, v0, b, v1);
    if (on) F.light(a, v0, b, v1 - (round ? (b - a) * 0.4 : 0)), [[a, v0, a, v1], [b, v0, b, v1], [a, v1, b, v1], [a, v0, b, v0]].forEach((q) => F.hair(...q, 0.9, alpha(pal.ink, 0.8)));
    else if (big && !round) F.rect(pal.ink, a, v1 - 0.28, b, v1);
    if (big) F.rect(pal.hi, a - 0.12, v0 - 0.3, b + 0.12, v0), F.hair(a, (v0 + v1) / 2, b, (v0 + v1) / 2, 0.7, on ? pal.warm : pal.lo);
  };
  // a moulding with its own shadow
  const course = (F, y, h, o = 0.4) => {
    F.flush();
    F.rect(F.pal.lo2, 0, y - Math.min(0.9, h * 0.9), F.w, y);
    F.rect(F.pal.wall, -o * 0.7, y, F.w + o * 0.7, y + h, o);
    F.rect(F.pal.hi, -o * 0.8, y + h * 0.55, F.w + o * 0.8, y + h, o * 1.2);
    F.flush();
    if (F.ppm > 2.4) F.hair(-o * 0.7, y, F.w + o * 0.7, y, 0.7, alpha(F.pal.ink, 0.7), o);
    // a big cornice breaks the silhouette, so it gets the outline too
    if (o >= 1) for (const u of [-o * 0.8, F.w + o * 0.8]) F.hair(u, y, u, y + h, clamp(F.ppm * 0.24, 0.6, 1.4), F.pal.ink, o * 1.1);
    if (o >= 1) F.hair(-o * 0.8, y + h, F.w + o * 0.8, y + h, 0.8, alpha(F.pal.ink, 0.8), o * 1.2);
  };
  const rustic = (F, a, b, y0, y1) => {
    const n = Math.round((y1 - y0) / 1.45), h = (y1 - y0) / n;
    if (h * F.ppm < 3) return;
    for (let i = 0; i < n; i++) F.rect(F.pal.lo, a, y0 + i * h, b, y0 + i * h + h * 0.26);
  };
  const block = (F) => {
    const { pal, w } = F, c = 5.4, m = 6, bay = (w - 2 * c) / m;
    // street floors: broad shop windows, then arches in the middle bays
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.16) * w) / 8, b = ((i + 0.84) * w) / 8;
      F.rect(F.R() < 0.5 ? pal.warm : pal.glass, a, 0.4, b, 4.6);
      if (i > 1 && i < 6) arch(F, pal.glass, a + 0.4, b - 0.4, 6.4, 13);
      else pane(F, a, b, 6.4, 8.8), pane(F, a, b, 10.2, 12.6);
    }
    course(F, 5, 0.7);
    course(F, 14, 0.9);
    for (const e of [0, w - c]) rustic(F, e, e + 1.5, 15, 88), rustic(F, e + c - 1.5, e + c, 15, 88);
    const fh = 3.68;
    for (let r = 0; r < 13; r++) {
      const v = 15.4 + r * fh, last = r === 12;
      for (const e of [0, w - c]) pane(F, e + 1.9, e + c - 1.9, v + 0.9, v + 3);
      for (let i = 0; i < m; i++) for (const k of [0, 1]) {
        const a = c + i * bay + bay * (k ? 0.53 : 0.13);
        if (!last) F.rect(pal.lo, a, v, a + bay * 0.34, v + 0.62);
        pane(F, a, a + bay * 0.34, v + 0.9, v + 3.2, last);
      }
    }
    F.flush();
    for (let i = 0; i <= m; i++) F.rect(pal.hi, c + i * bay - 0.3, 15, c + i * bay + 0.12, 62, 0.2), F.rect(pal.lo, c + i * bay + 0.12, 15, c + i * bay + 0.4, 62, 0.2);
    course(F, 63.6, 0.9);
    for (let i = 0; i < m; i++) for (const k of [0, 1]) pane(F, c + i * bay + bay * (k ? 0.55 : 0.15), c + i * bay + bay * (k ? 0.85 : 0.45), 65.4, 67.5);
    course(F, 68.6, 0.8);
    // the giant order: dark glass three floors high between slim columns
    for (let i = 0; i < m; i++) {
      const a = c + i * bay;
      F.rect(pal.glass, a + bay * 0.1, 70, a + bay * 0.9, 81.6);
      for (const y of [73.6, 77.6]) F.rect(pal.lo2, a + bay * 0.1, y, a + bay * 0.9, y + 0.6);
      for (let k = 0; k < 6; k++) if (F.R() < F.litP * 1.6) {
        const u = a + bay * (0.13 + (k % 3) * 0.26), v = 70.4 + Math.floor(k / 3) * 4;
        F.rect(pal.lit, u, v, u + bay * 0.2, v + 2.8), F.light(u, v, u + bay * 0.2, v + 2.8);
      }
      F.flush();
      F.rect(pal.wall, a + bay * 0.45, 70, a + bay * 0.55, 81.6, 0.2);
      F.rect(pal.hi, a - 0.32, 69.6, a + 0.1, 81.8, 0.4);
      F.rect(pal.hi, a - 0.6, 81, a + 0.6, 81.8, 0.4);
    }
    F.flush();
    // cartouches hung on the columns
    if (F.ppm > 2.6) for (const [k0, q] of [[1.35, pal.lo2], [1, pal.hi]]) {
      for (let i = 1; i < m; i++) F.add(q, Array.from({ length: 10 }, (_, k) => F.pt(c + i * bay - 0.1 + 0.7 * k0 * Math.cos((k / 5) * Math.PI), 76 + 1.15 * k0 * Math.sin((k / 5) * Math.PI), 0.6)));
      F.flush();
    }
    for (const e of [0, w - c]) for (const v of [65.4, 70.6, 74.6, 78.6]) pane(F, e + 1.9, e + c - 1.9, v, v + 2.2);
    course(F, 82.4, 0.8);
    for (let i = 0; i < m * 2; i++) pane(F, c + (i + 0.2) * (bay / 2), c + (i + 0.8) * (bay / 2), 84, 86.4);
    if (F.ppm > 2) for (let i = 0; i <= m * 2; i++) F.rect(pal.hi, c + (i * bay) / 2 - 0.28, 83.6, c + (i * bay) / 2 + 0.28, 87.6, 0.7), F.rect(pal.lo2, c + (i * bay) / 2 + 0.28, 83.6, c + (i * bay) / 2 + 0.55, 87.2, 0.2);
    course(F, 87.6, 1.6, 1.3);
    // balustrade
    F.rect(pal.lo2, 0, 89.4, w, 91.9);
    if (F.upx > 2) for (let u = 0.3; u < w; u += 1.15) F.rect(pal.wall, u, 89.4, u + 0.62, 91.9);
    for (let i = 0; i <= m; i++) F.rect(pal.hi, c + i * bay - 0.6, 89.2, c + i * bay + 0.6, BLOCK + 0.6, 0.3);
    F.rect(pal.hi, -0.3, 91.8, w + 0.3, BLOCK - 0.3, 0.5);
    F.flush();
  };
  const shaft = (F) => {
    const { pal, w } = F, c = 3.7, g = (w - 2 * c) / 3;
    rustic(F, 0, c - 0.5, 0, 36), rustic(F, w - c + 0.5, w, 0, 36);
    for (let r = 0; r < 9; r++) for (let i = 0; i < 3; i++) for (const k of [0, 1]) {
      const a = c + i * g + g * (k ? 0.54 : 0.12), v = 2.4 + r * 3.7;
      if (r < 8) F.rect(pal.lo, a, v + 2.7, a + g * 0.34, v + 3.3);
      pane(F, a, a + g * 0.34, v, v + (r === 8 ? 3 : 2.4), r === 8);
    }
    F.flush();
    for (let i = 0; i <= 3; i++) F.rect(pal.hi, c + i * g - 0.28, 1, c + i * g + 0.12, 35.6, 0.2);
    F.rect(pal.wall, 0, 36.2, w, 39);
    if (F.ppm > 2) for (let i = 0; i < 13; i++) F.add(pal.glass, Array.from({ length: 10 }, (_, k) => F.pt(((i + 0.5) * w) / 13 + 0.6 * Math.cos((k / 5) * Math.PI), 37 + 0.6 * Math.sin((k / 5) * Math.PI))));
    course(F, 39, 1.5, 1);
    F.rect(pal.lo, 0, 40.7, w, 42.8);
    if (F.upx > 2) for (let i = 0; i < 9; i++) F.rect(pal.wall, ((i + 0.14) * w) / 9, 40.7, ((i + 0.86) * w) / 9, 42.6);
    F.rect(pal.hi, -0.3, 42.7, w + 0.3, 44, 0.5);
    F.flush();
  };

  /** A round pavilion: columns, dark openings between them, a ribbed dome and a knob. */
  const temple = (pen, cx, cz, r, y0, y1, o) => {
    const { cam } = pen, Z = cam.p(cx, 0, cz)[2], s = cam.f / Z, ink = pen.at(T.night, Z), a0 = Math.atan2(cam.z - cz, cam.x - cx), line = clamp(s * 0.2, 0.6, 1.5);
    const at = (a, y, k = 1) => cam.p(cx + r * k * Math.cos(a), y, cz + r * k * Math.sin(a)), H = Math.PI / 2;
    const arc = (y, k = 1) => Array.from({ length: 25 }, (_, i) => at(a0 - H + (i / 24) * Math.PI, y, k)), lightOf = (a) => clamp(-DIR[0] * Math.cos(a) - DIR[1] * Math.sin(a));
    const col = (a, d = 0) => pen.at(mix(tone(CLAY, lightOf(a) * 0.95), T.deep, d), Z);
    const band = (ya, yb, k) => {
      const A = arc(ya, k), B = arc(yb, k);
      for (let i = 0; i < 24; i++) pen.poly([A[i], A[i + 1], B[i + 1], B[i]], col(a0 - H + ((i + 0.5) / 24) * Math.PI)), pen.line([A[i], B[i]], 0.6, col(a0 - H + ((i + 0.5) / 24) * Math.PI));
      pen.line([...A, ...B.reverse()], line * 0.8, ink, true);
    };
    const rise = o.rise ?? 1, top = y1 + r * 0.92 * rise, prof = (t) => [0.92 * Math.cos(t * H) ** 0.85, y1 + (top - y1) * Math.sin(t * H)];
    const domeAt = (a, t) => { const [k, y] = prof(t); return at(a, y, Math.max(0.02, k)); }, side = (e) => Array.from({ length: 13 }, (_, i) => domeAt(a0 + e * H, i / 12));
    const hull = [...arc(y0), ...side(1), ...side(-1).reverse()];
    contour(pen, Z, [hull]);
    pen.poly([...arc(y0), ...arc(y1).reverse()], pen.at(o.solid ? tone(CLAY, 0.5) : "#174f5c", Z));
    if (o.solid) band(y0, y1, 0.97);
    const n = o.cols;
    for (let i = 0; i < n * 2; i++) {
      const a = (i / n) * Math.PI + 0.12, off = Math.atan2(Math.sin(a - a0), Math.cos(a - a0));
      if (Math.abs(off) > H * 0.96) continue;
      const half = (o.wide ?? 0.42) / r, L = at(a - half, y0), Rr = at(a + half, y0), L1 = at(a - half, y1), R1 = at(a + half, y1);
      if (o.solid) {
        // a tall arched window in each bay
        const b = a + Math.PI / n / 2, bo = Math.atan2(Math.sin(b - a0), Math.cos(b - a0)), hw = 0.92 / r, v0 = y0 + 1.6, v1 = y1 - 3;
        if (Math.abs(bo) < H * 0.9) {
          const w = [at(b - hw, v0, 0.98), at(b + hw, v0, 0.98), ...Array.from({ length: 7 }, (_, k) => at(b + hw * Math.cos((k / 6) * Math.PI), v1 + 1.1 * Math.sin((k / 6) * Math.PI), 0.98))];
          pen.poly(w, pen.at(i % 5 === 1 ? T.brassLight : "#174f5c", Z));
          pen.line(w, line * 0.7, ink, true);
          pen.line([at(b, v0, 0.98), at(b, v1 + 1, 0.98)], 0.8, col(b));
          pen.line([at(b - hw, (v0 + v1) / 2, 0.98), at(b + hw, (v0 + v1) / 2, 0.98)], 0.8, col(b));
        }
      }
      pen.poly([L, Rr, R1, L1], col(a));
      pen.line([L, L1], line * 0.6, ink), pen.line([Rr, R1], line * 0.8, ink);
    }
    band(y0 - (y1 - y0) * 0.06, y0 + (y1 - y0) * 0.05, 1.05);
    band(y1 - (y1 - y0) * 0.08, y1 + (y1 - y0) * 0.07, 1.1);
    // dome
    const shell = [...side(-1), ...side(1).reverse()], xs = shell.map((p) => p[0]), g = pen.ctx.createLinearGradient(Math.min(...xs), 0, Math.max(...xs), 0);
    [[0, 0.7], [0.25, 0.95], [0.6, 0.5], [1, 0.08]].forEach(([k, t]) => g.addColorStop(k, pen.at(tone(o.dome ?? CLAY, t), Z)));
    pen.poly([...shell, ...arc(y1, 0.92)], g);
    if (o.glow) {
      const b = domeAt(a0, 0)[1], t = domeAt(a0, 1)[1], q = pen.ctx.createLinearGradient(0, b, 0, t);
      q.addColorStop(0, alpha(pen.at("#f0a552", Z), 0.95)), q.addColorStop(0.35, alpha(pen.at("#f3bd74", Z), 0.6)), q.addColorStop(0.8, alpha(pen.at("#f3d9a0", Z), 0));
      pen.poly(shell, q);
    }
    for (let i = 0; i <= o.ribs; i++) {
      const a = a0 - H + (i / o.ribs) * Math.PI;
      pen.line(Array.from({ length: 10 }, (_, k) => domeAt(a, k / 9)), clamp(s * 0.17, 0.5, 1.4), alpha(ink, 0.65));
    }
    if (s > 3.5 && r > 4) for (const t of [0.25, 0.5, 0.74]) pen.line(Array.from({ length: 17 }, (_, i) => domeAt(a0 - H + (i / 16) * Math.PI, t)), 0.8, alpha(ink, 0.45));
    pen.line(shell, line, ink);
    const p = cam.p(cx, top, cz), q = o.knob * s, knob = [[-0.42, 0], [-0.5, 0.3], [-0.24, 0.45], [-0.3, 0.7], [0, 1.15], [0.3, 0.7], [0.24, 0.45], [0.5, 0.3], [0.42, 0]].map(([u, v]) => [p[0] + u * q, p[1] + 0.8 - v * q]);
    pen.poly(knob, col(a0 - 0.6)), pen.line(knob, line * 0.8, ink, true);
  };
  const pinnacle = (pen, [a, b], y, h) => {
    const p = pen.cam.p(a, y, b), s = pen.cam.f / p[2], q = [[-0.2, 0], [-0.2, 0.42], [-0.26, 0.46], [-0.17, 0.52], [-0.17, 0.72], [-0.08, 0.84], [0, 1], [0.08, 0.84], [0.17, 0.72], [0.17, 0.52], [0.26, 0.46], [0.2, 0.42], [0.2, 0]].map(([u, v]) => [p[0] + u * s * h, p[1] - v * s * h]);
    pen.line(q, 2.2, pen.at(T.night, p[2]), true);
    pen.poly(q, pen.at(tone(CLAY, 0.7), p[2]));
    pen.poly([...q.slice(6), [p[0], p[1]]], pen.at(tone(CLAY, 0.12), p[2]));
    pen.line([[p[0] - 0.2 * s * h, p[1] - 0.44 * s * h], [p[0] + 0.2 * s * h, p[1] - 0.44 * s * h]], 0.9, pen.at(T.night, p[2]));
  };
  const crown = (pen) => {
    const far = (l) => l.sort((p, q) => pen.cam.p(q[0], 0, q[1])[2] - pen.cam.p(p[0], 0, p[1])[2]);
    const corners = far(sq(W - 4.1, D - 4.1)), plain = { type: "none", shadow: 0, extra: (F) => (F.rect(F.pal.glass, F.w * 0.3, 0.8, F.w * 0.7, 3), F.rect(F.pal.hi, -0.2, F.h - 0.8, F.w + 0.2, F.h, 0.3)) };
    const turret = ([a, b]) => {
      const c = Math.cos(turn), sn = Math.sin(turn), k = 3.8;
      temple(pen, a, b, 3.1, 97.2, 104.6, { cols: 5, ribs: 8, rise: 1.15, knob: 1.7 });
      local(pen, [part([[-k, -k], [k, -k], [k, k], [-k, k]].map(([u, w]) => [a + u * c + w * sn, b - u * sn + w * c]), BLOCK - 1, 97.2, CLAY, plain)]);
    };
    corners.slice(0, 2).forEach(turret);
    // the belvedere: arched drum, four corner piers, glowing dome
    const [cx, cz] = P(0, SZ), piers = far(sq(7.7, 7.7, SZ));
    const pier = ([a, b]) => {
      const c = Math.cos(turn), sn = Math.sin(turn), k = 1.45;
      pinnacle(pen, [a, b], 149.5, 5.2);
      local(pen, [part([[-k, -k], [k, -k], [k, k], [-k, k]].map(([u, w]) => [a + u * c + w * sn, b - u * sn + w * c]), SHAFT - 1, 149.8, CLAY, { type: "none", shadow: 0, extra: (F) => (F.rect(F.pal.lo2, F.w * 0.3, 2, F.w * 0.7, F.h - 2.4), F.rect(F.pal.hi, -0.3, F.h - 1.2, F.w + 0.3, F.h, 0.3)) })]);
    };
    pinnacle(pen, far(sq(S - 1, S - 1, SZ))[0], SHAFT, 6.4);
    piers.slice(0, 2).forEach(pier);
    temple(pen, cx, cz, 7.9, SHAFT + 0.5, 150, { cols: 8, solid: 1, wide: 0.5, ribs: 12, rise: 1.08, knob: 2.2, glow: 1 });
    piers.slice(2).forEach(pier);
    far(sq(S - 1, S - 1, SZ)).slice(1).forEach((p) => pinnacle(pen, p, SHAFT - 0.4, 6.4));
    local(pen, [part(sq(S, S, SZ), BLOCK - 1, SHAFT, CLAY, { type: "none", extra: shaft, shadow: 0.4, lit: 0.06 }, { tower: "jewelers" })]);
    corners.slice(2).forEach(turret);
  };
  return {
    name: "jewelers",
    parts: [
      part(sq(W, D), 0, BLOCK, CLAY, { type: "none", extra: block, lit: 0.05, shadow: 0.6 }, { tower: "jewelers" }),
      solid(sq(S, S, SZ), BLOCK, 150, crown, { tower: "jewelers" }),
    ],
    box: bounds(sq(W, D)),
  };
}

/* 110 North Wacker: a wall of glass folded into seven bays, each a step behind the last, on steel tridents. */
export function wacker110(x, z, turn = turned(x, z, 0.6)) {
  const P = frame(x, z, turn), N = 7, BAY = 7.6, STEP = 2.3, U0 = -27, W0 = -17, BACK = 17, FEET = 17, H = 249, U1 = U0 + N * BAY, LOW = 101;
  const fh = 4.2, cloud = noise(110), warp = noise(111);
  const bayW = (i) => W0 + i * STEP, bayH = (i) => H - (N - 1 - i) * 1.2;
  const draw = (pen) => {
    const { cam } = pen, Z = cam.p(x, 0, z)[2], s = cam.f / Z, ink = pen.at(T.night, Z), w = clamp(s * 0.26, 0.6, 1.7);
    // a: left end, b: right end, as seen from outside
    const panel = (a, b, y0, y1, kind, k = 0) => {
      const A = P(...a), B = P(...b);
      if ((B[1] - A[1]) * (cam.x - A[0]) - (B[0] - A[0]) * (cam.z - A[1]) <= 0.1) return null;
      return { F: new Face(pen, [A[0], y0, A[1]], [B[0], y0, B[1]], [B[0], y1, B[1]], [A[0], y1, A[1]], MAT.glass), kind, k, y0 };
    };
    const list = [
      panel([U1, bayW(N - 1)], [U1, BACK], FEET, H, "side"),
      ...Array.from({ length: N }, (_, i) => panel([U0 + i * BAY, bayW(i)], [U0 + (i + 1) * BAY, bayW(i)], FEET, bayH(i), "bay", i)),
      ...Array.from({ length: N - 1 }, (_, i) => panel([U0 + (i + 1) * BAY, bayW(i)], [U0 + (i + 1) * BAY, bayW(i + 1)], FEET, bayH(i), "fold", i)),
      panel([U1, 0], [U1 + 5.5, 0], FEET, LOW, "bay", N),
      panel([U1 + 5.5, 0], [U1 + 5.5, BACK - 2], FEET, LOW, "low"),
    ].filter(Boolean);
    contour(pen, Z, list.map(({ F }) => F.outline()));

    // under the building: a set-back lobby, the soffit, and steel columns branching from the quay
    const lobby = panel([U0 + 2, W0 + 9], [U1, W0 + 9 + STEP * 5], 0, FEET, "lobby");
    if (lobby) {
      const { F } = lobby;
      pen.poly(F.outline(), F.pal.glass);
      for (let i = 0; i < 18; i++) F.rect(F.R() < 0.4 ? F.pal.warm : F.pal.glass2, ((i + 0.1) * F.w) / 18, 0.6, ((i + 0.9) * F.w) / 18, 6.4), F.rect(i % 3 ? F.pal.glass2 : F.pal.warm, ((i + 0.1) * F.w) / 18, 7.4, ((i + 0.9) * F.w) / 18, 13);
      F.rect(F.pal.ink, 0, 13.6, F.w, FEET);
      F.flush();
      pen.line(F.outline(), w, ink, true);
    }
    for (const u of [U0 + BAY * 1.5, U0 + BAY * 3.5, U0 + BAY * 5.5]) {
      const v = W0 + ((u - U0) / BAY) * STEP + 0.6, foot = cam.p(...((p) => [p[0], 1.6, p[1]])(P(u, v)));
      for (const d of [0, -BAY * 0.95, BAY * 0.95]) {
        const t = cam.p(...((p) => [p[0], FEET, p[1]])(P(u + d, v + (d / BAY) * STEP))), k = s * 0.62, q = [[foot[0] - k * 0.75, foot[1]], [t[0] - k, t[1]], [t[0] + k, t[1]], [foot[0] + k * 0.75, foot[1]]];
        pen.poly(q, pen.at("#dff0ea", Z));
        pen.poly([[foot[0] + k * 0.1, foot[1]], [t[0] + k * 0.15, t[1]], q[2], q[3]], pen.at("#5a9fa8", Z));
        pen.line(q, w * 0.9, ink, true);
      }
      const base = [[foot[0] - s * 1.5, foot[1] + s * 1.8], [foot[0] - s * 0.6, foot[1] - s * 1.2], [foot[0] + s * 0.6, foot[1] - s * 1.2], [foot[0] + s * 1.5, foot[1] + s * 1.8]];
      pen.poly(base, pen.at("#a9d3d2", Z));
      pen.line(base, w, ink, true);
    }

    for (const { F, kind, k, y0 } of list) {
      const { pal, R, w: L, h } = F, lit = F.t > 0.45, A = (q) => pen.at(q, Z), rows = Math.round(h / fh), dv = h / rows, big = dv * F.ppm > 6;
      const n = kind === "fold" ? 2 : Math.max(4, Math.round(L / 1.52)), du = L / n;
      const SKY = lit ? ["#19606e", "#25737f", "#33868f", "#4b9fa8", "#7dc3c7", "#c3e4db", "#ebefd8"] : ["#0d3e4a", "#114a57", "#185a67", "#226b78", "#338490"];
      const cols = kind === "fold" ? n : Math.min(n, 5);
      for (let r = 0; r < rows; r++)
        for (let i = 0; i < cols; i++) {
          const y = y0 + r * dv, g = kind === "bay" ? k * BAY + (i / cols) * L : 70 + (i / cols) * L;
          // one tall sky runs across all the folds; the roofs opposite break it low down
          const q = cloud(g * 0.035 + 2, y * 0.013 + 4) * 0.7 + cloud(g * 0.09, y * 0.04) * 0.3, edge = 40 + 34 * warp(Math.floor(g / 6) * 1.9, 3);
          let t = clamp((q - 0.5) * 2 + 0.36) + 0.22 * (i / Math.max(1, cols - 1) - 0.5);
          if (y < edge) t = 0.02 + warp(g * 0.3, r * 0.6) * 0.14;
          let col = ramp(SKY, t);
          if (kind === "fold") col = mix(col, T.night, 0.5);
          if (y > H - 13 && kind !== "low") col = mix(ramp(SKY, 0.36 + 0.2 * (i / cols)), col, 0.22);
          F.rect(A(col), (i * L) / cols, r * dv, ((i + 1) * L) / cols + 0.02, (r + 1) * dv + 0.03);
        }
      F.flush();
      // odd panes and lamps
      if (big && kind !== "fold")
        for (let r = 1; r < rows - 3; r++) for (let i = 0; i < n; i++) {
          const q = R(), a = i * du, v = r * dv;
          if (q < F.litP * 0.35) F.rect(pal.lit, a + 0.1, v + 0.5, a + du - 0.1, v + dv - 0.5), F.light(a + 0.1, v + 0.5, a + du - 0.1, v + dv - 0.5);
          else if (q > 0.965) F.rect(A(lit ? "#d5ebdf" : "#3f8d98"), a, v + 0.4, a + du, v + dv);
        }
      F.flush();
      for (let r = 1; r < rows; r++) F.hair(0, r * dv, L, r * dv, clamp(F.ppm * 0.13, 0.45, 1), alpha(pal.ink, lit ? 0.38 : 0.45));
      F.flush();
      // the bright blades that run unbroken from soffit to sky
      const step = Math.max(1, Math.ceil(3 / (du * F.upx)));
      if (kind !== "fold") for (let i = step; i < n; i += step) {
        F.hair(i * du + 0.16, 0, i * du + 0.16, h, clamp(F.ppm * 0.14, 0.4, 0.9), alpha(pal.ink, 0.5));
        F.hair(i * du, 0, i * du, h, clamp(F.ppm * 0.2, 0.5, 1.2), alpha(A(lit ? "#fffaea" : "#7dc0c4"), lit ? 0.85 : 0.55));
      }
      F.flush();
      if (kind === "low" || (kind === "bay" && k === N)) F.rect(pal.ink, kind === "low" ? 1.2 : 0, h - 11.5, L - 1.2, h - 5.5), F.rect(pal.lo2, 1.2, h - 8.7, L - 1.2, h - 8.3);
      if (kind === "side") F.rect(alpha(pal.ink, 0.6), 0, h - 14, L, h - 13.4);
      F.rect(A(lit ? "#fffaea" : "#8ccacc"), 0, h - 0.8, L, h);
      F.rect(A(lit ? "#cfe6dd" : "#5fa9b1"), 0, 0, L, 2);
      F.flush();
      if (!pen.simple) cityShadow(F, "wacker110", 0.8);
      const out = F.outline();
      if (!lit && !pen.simple && F.ppm > 1.5 && kind !== "fold") pen.hatch(out, clamp(F.ppm * 1.3, 4, 8.5), clamp(F.ppm * 0.14, 0.45, 1), alpha(pal.ink, 0.28), 1.05);
      wash(F, out);
      pen.line(out, kind === "fold" ? w * 0.7 : w, alpha(pal.ink, 0.9), true);
    }
  };
  const poly = [[U0, W0], [U1, bayW(N - 1)], [U1, BACK], [U0, BACK]].map(([u, v]) => P(u, v)), low = [[U1, 0], [U1 + 5.5, 0], [U1 + 5.5, BACK - 2], [U1, BACK - 2]].map(([u, v]) => P(u, v));
  return {
    name: "wacker110",
    parts: [solid(poly, 0, H, draw, { tower: "wacker110" }), solid(low, 0, LOW, () => {}, { tower: "wacker110" })],
    box: bounds([...poly, ...low]),
  };
}

export const studies = {
  vista: [vista, 850, 420], vistaX2: [vista, 430, 420],
  wacker77: [wacker77, 510, 230], wacker77X2: [wacker77, 270, 215],
  wacker311: [wacker311, 850, 340], wacker311X2: [wacker311, 430, 320],
  twoPrudential: [twoPrudential, 850, 340], twoPrudentialX2: [twoPrudential, 430, 330],
  jewelers: [jewelers, 590, 200], jewelersX2: [jewelers, 300, 170],
  wacker110: [wacker110, 850, 290], wacker110X2: [wacker110, 430, 270],
  // all six in a row, to compare their heights
  southRow: [(x, z) => {
    const list = [[wacker110, -290], [wacker311, -185], [vista, -65], [twoPrudential, 45], [wacker77, 140], [jewelers, 235]].map(([make, dx]) => make(x + dx, z - dx * 0.13));
    return { name: "southRow", parts: list.flatMap((b) => b.parts), box: [x - 330, x + 280, z - 60, z + 60] };
  }, 850, 385],
};
