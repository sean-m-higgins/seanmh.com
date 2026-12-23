// The ivy on the brick wall Sunny sits on. Drawn after him, and never over him or his flower pot.
import { T, alpha, clamp, lerp, mix, noise, rng } from "./core.js";
import { sunny } from "./sunny.js";

// one half of a leaf, stalk at 0,0, tip at 0,1: a broad lobe, a notch, then the long middle lobe
const HALF = [[0, 0.1], [0.2, -0.06], [0.44, 0], [0.6, 0.2], [0.58, 0.4], [0.7, 0.56], [0.42, 0.6], [0.33, 0.68], [0.28, 0.84], [0, 1.08]];
const GREENS = ["#1d5f63", "#2a7571", "#37877c", "#4f9a84", "#6fae8b"], AUTUMN = ["#c9713f", "#d9984a", "#a9533a"];

/** Same arguments as `sunny`: x, y are his paws, k his size; W, H the picture. */
export function ivyWall(ctx, { x, y, k }, W, H) {
  // the wall exactly as `ledge` in sunny.js builds it: u along the coping, v down from its near edge
  const left = x - 74 * k, end = W + 40 - left, h = 15 * k, wall = 7 * k, at = (u, v) => [left + u, y + 9 * k + v + u * 0.035], back = [-26 * k, -15 * k];
  const R = rng("ivy"), n = noise(41), deep = H - y + 20;
  const near = (px, py, r) => { // cat with his shadow's near end and whiskers, then the pot with its thyme
    const a = (px - x) / k, b = (py - y) / k, m = r / k;
    return (a > -52 - m && a < 52 + m && b < 9 + m && b > -125) || (a > 126 - m && a < 174 + m && b < 16 + m && b > -60);
  };
  const cover = (u, v) => n(u / (62 * k), v / (50 * k)) * 0.72 + n(u / (21 * k) + 9, v / (19 * k)) * 0.28 + clamp((v - h) / (90 * k)) * 0.05;

  const stalk = (l, w) => {
    for (const [c, d] of [["#2c2f2c", w + 1.4], ["#8a6a4c", w]]) {
      ctx.beginPath(), l.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
      (ctx.lineWidth = d), (ctx.strokeStyle = c), (ctx.lineCap = ctx.lineJoin = "round"), ctx.stroke();
    }
  };
  /** size in units, a: turn from hanging straight down, lit 0..1 */
  const leaf = ([px, py], size, a, col, lit) => {
    const C = Math.cos(a), N = Math.sin(a), q = ([u, v]) => [px + (u * C - v * N) * size, py + (u * N + v * C) * size];
    const path = (l) => (ctx.beginPath(), l.map(q).forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p))), ctx.closePath());
    const l = HALF.map(([u, v]) => [-u, v]), all = [...HALF, ...[...l].reverse()], tone = mix("#123f48", col, lit), sun = mix(tone, "#e8efb4", 0.42 * lit);
    path(all), (ctx.lineJoin = "round"), (ctx.lineWidth = 2.4), (ctx.strokeStyle = T.night), ctx.stroke(), (ctx.fillStyle = tone), ctx.fill();
    // the half turned to the evening sun, whichever that is after the leaf has swung round
    path(C >= 0 ? l : HALF), (ctx.fillStyle = mix(tone, sun, 0.6)), ctx.fill();
    ctx.beginPath();
    for (const [u, v, s, t] of [[0, 0.06, 0, 0.96], [0, 0.22, 0.5, 0.42], [0, 0.22, -0.5, 0.42], [0, 0.5, 0.2, 0.72], [0, 0.5, -0.2, 0.72]]) ctx.moveTo(...q([u, v])), ctx.lineTo(...q([s, t]));
    (ctx.lineWidth = 0.9), (ctx.strokeStyle = alpha(mix(sun, "#fff6d8", 0.5), 0.35 + 0.5 * lit)), ctx.stroke();
    if (lit > 0.75) { // light along the upper edge
      const e = (C >= 0 ? l : HALF).slice(1, 6);
      ctx.beginPath(), e.map(q).forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p))), (ctx.lineWidth = 1.2), (ctx.strokeStyle = "#dcebb8"), ctx.stroke();
    }
  };
  const put = (p, size, a, c, lit) => !near(p[0] - Math.sin(a) * size * 0.5, p[1] + Math.cos(a) * size * 0.5, size * 0.75) && leaf(p, size * k, a, c, lit);
  const hue = () => (R() < 0.075 ? AUTUMN[Math.floor(R() * 3)] : GREENS[Math.floor(R() ** 0.9 * 5)]);

  // the shade the mass throws on the brick, just under and right of it
  ctx.save(), ctx.beginPath(), ctx.moveTo(...at(wall, h)), ctx.lineTo(...at(end, h)), ctx.lineTo(W + 40, H + 20), ctx.lineTo(at(wall, h)[0], H + 20), ctx.closePath(), ctx.clip();
  for (let v = h; v < deep; v += 5 * k) for (let u = wall; u < end; u += 6 * k) if (cover(u, v) > 0.4) {
    const p = at(u + 4 * k, v + 6 * k);
    ctx.beginPath(), ctx.arc(p[0], p[1], 8 * k, 0, 7), (ctx.fillStyle = "#1a454c"), ctx.fill();
  }
  ctx.restore();
  // bare runners cross the gaps
  for (let i = 0; i < 9; i++) {
    let u = lerp(wall + 10 * k, end, (i + R() * 0.7) / 9), v = deep;
    const l = [];
    while (v > h + 6 * k) l.push(at(u, v)), (v -= 9 * k), (u += (R() - 0.42) * 9 * k);
    stalk(l, 1.8 * k);
  }
  // leaves from the wall outwards: three layers, each smaller in number, larger and lighter
  for (const [gap, need, size, dim] of [[8.5, 0.4, 13, 0.4], [10.5, 0.44, 15, 0.72], [14, 0.49, 17, 1]]) {
    for (let v = h + 3 * k; v < deep; v += gap * k) for (let u = wall - 4 * k; u < end; u += gap * k) {
      const a = u + (R() - 0.5) * gap * k, b = Math.max(h + 1.5 * k, v + (R() - 0.5) * gap * k), c = cover(a, b), t = R(), g = R(), s = R(), col = hue();
      if (c < need + (t - 0.5) * 0.06) continue;
      put(at(a, b), size * (0.75 + s * 0.45), (g - 0.5) * 1.7, col, clamp(dim * (0.72 + 0.4 * n(a / (30 * k), b / (26 * k) + 7))));
    }
  }
  // the sunlit end of the wall
  for (let v = h; v < deep; v += 9 * k) for (let i = 0; i < 3; i++) {
    const t = R(), p = at(wall, v + R() * 6 * k), q = [p[0] + back[0] * t, p[1] + back[1] * t], keep = n(v / (30 * k), 60 + i) > 0.36;
    if (q[1] > at(wall, h)[1] + back[1] * t + 2 * k && keep) put(q, 11 + R() * 4, (R() - 0.5) * 1.5 + 0.25, hue(), 0.8 + R() * 0.2);
  }
  // tendrils climb over the coping where nobody sits, leaves getting smaller to the tip
  for (const [u0, rise, drift] of [[2, 24, 0.5], [78, 21, 1.5], [196, 25, 1.3], [287, 22, -1.6], [330, 28, 0.9], [436, 24, -1.2]]) {
    const u = u0 * k;
    if (u > end) continue;
    const l = Array.from({ length: 9 }, (_, i) => { const t = i / 8, up = t * rise * k; return at(u + drift * up + Math.sin(t * 6 + u0) * 2.6 * k, h + 4 * k - up); });
    if (l.some((p) => near(p[0], p[1], 3 * k))) continue;
    stalk(l, 1.4 * k);
    l.forEach((p, i) => { const s = lerp(14, 7, i / 8) * (0.8 + R() * 0.4), a = (R() < 0.5 ? 1 : -1) * (0.5 + R() * 0.9) + (i === 8 ? Math.sign(-drift) * 1.7 : 0), c = i === 5 && u0 % 4 === 2 ? AUTUMN[1] : GREENS[2 + (i % 3)]; if (i % 3 !== 1) put(p, s, a, c, 1); });
  }
}

// Sunny on his wall as in the picture, k times as large, with the ivy over it
const view = (k, W, H) => [() => ({ box: [0, 1, 0, 1], parts: [{ poly: [[0, 0], [1, 0], [1, 1]], y0: 0, y1: 1, sign: 1, draw: ({ ctx }) => { const o = { x: 100 * k, y: 135 * k, k }; sunny(ctx, o, W, H), ivyWall(ctx, o, W, H); } }] }), 440, 95];
export const studies = { ivy: view(1.8, 900, 480), ivyX1: view(1, 900, 260) };
