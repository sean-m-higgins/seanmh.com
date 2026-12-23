// Sky, lake, ground, water and everything that moves on or over the water.
import { Face, HAZE, MAT, T, WATER, alpha, clamp, lerp, mix, noise, rng, tone } from "./core.js";
import { pavement } from "./quay.js";
import { person, tree } from "./street.js";
import { block, shadowOnPlane, smallBox, spireRoof, chamfer } from "./massing.js";

/** Printed sky: flat aqua into warm air, with engraved cloud lines. */
export function sky(ctx, cam, o) {
  const { W, H, hy, top = 0 } = cam, R = rng("sky"), n = noise(3), m = noise(12);
  const g = ctx.createLinearGradient(0, -top, 0, hy);
  [[0, "#78c8cc"], [0.3, "#8ad0d2"], [0.55, "#a0d9d9"], [0.76, "#c6e8e2"], [0.91, "#f1ead2"], [1, "#f6dcab"]].forEach(([k, c]) => g.addColorStop(k, c));
  ctx.fillStyle = g;
  ctx.fillRect(0, -top, W, hy + top + 40);
  const gx = o.glow, r = ctx.createRadialGradient(gx, hy, 10, gx, hy, W * 0.42);
  r.addColorStop(0, alpha("#fff0cb", 0.8));
  r.addColorStop(0.35, alpha("#fbe6bd", 0.4));
  r.addColorStop(1, alpha("#fbe6bd", 0));
  ctx.save(), ctx.translate(0, hy), ctx.scale(1, 0.55), ctx.translate(0, -hy);
  ctx.fillStyle = r;
  ctx.fillRect(0, -hy, W, H * 2);
  ctx.restore();
  const l = ctx.createRadialGradient(-W * 0.05, hy, 10, -W * 0.05, hy, W * 0.4);
  l.addColorStop(0, alpha("#ffd894", 0.8)), l.addColorStop(0.5, alpha("#fbe0ac", 0.3)), l.addColorStop(1, alpha("#fbe0ac", 0));
  // squashed, so the warmth hugs the horizon and the sky stays aqua
  ctx.save(), ctx.translate(0, hy), ctx.scale(1, 0.5), ctx.translate(0, -hy);
  (ctx.fillStyle = l), ctx.fillRect(0, -hy, W, H * 2);
  ctx.restore();
  // cloud banks as ruled lines that swell and break
  ctx.lineCap = "round";
  for (let y = 10 - top; y < hy; y += lerp(7.5, 4.2, clamp(y / hy))) {
    const t = clamp(y / hy);
    let run = null;
    for (let x = -20; x <= W + 20; x += 11) {
      const k = n(x * lerp(0.0011, 0.0024, t) + y * 0.0016, y * lerp(0.0085, 0.026, t)) * 0.72 + m(x * 0.006, y * 0.03) * 0.28;
      const d = clamp((k - lerp(0.6, 0.5, t)) * 6);
      if (d > 0.04) {
        run ??= [];
        run.push([x, y + Math.sin(x * 0.012 + y) * 0.7, d]);
      }
      if ((d <= 0.04 || x > W) && run) {
        if (run.length > 2) {
          const top = run.map(([a, b, c]) => [a, b - c * 1.75]), bot = run.map(([a, b, c]) => [a, b + c * 1.75]).reverse();
          ctx.beginPath();
          top.concat(bot).forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
          ctx.fillStyle = alpha(mix("#f4faf3", "#fff0cd", clamp(t * 1.5 - 0.4)), lerp(0.42, 0.8, t));
          ctx.fill();
        }
        run = null;
      }
    }
  }
  // fine aqua rules in the open sky keep it from being a plain gradient
  ctx.lineWidth = 0.8;
  for (let y = 6 - top; y < hy * 0.72; y += 5.5) {
    ctx.strokeStyle = alpha("#4fa9b1", 0.2 * (1 - y / (hy * 0.72)));
    ctx.beginPath();
    for (let x = R() * 60; x < W; ) {
      const l = 60 + R() * 300;
      ctx.moveTo(x, y), ctx.lineTo(x + l, y + (R() - 0.5));
      x += l + 6 + R() * 50;
    }
    ctx.stroke();
  }
}

export const RIVER = 46;
/** Wacker Drive, right bank only: kerb to kerb, metres inland of the water, and the middle of each running lane. */
export const DRIVE = [15.5, 25.5], LANES = { up: 18, down: 21.6 };
/** Upstream the river narrows as it sweeps to the right: its centre line, half its width, and either edge. */
const sweep = (z) => { const t = clamp((z - 400) / 420); return t * t * (3 - 2 * t); };
export const bend = (z) => 27 * sweep(z), halfAt = (z) => RIVER - 23 * sweep(z);
export const edgeAt = (side, z) => bend(z) + side * halfAt(z);

export function lake(pen) {
  const { ctx, cam } = pen, { W, hy } = cam, R = pen.R, y1 = cam.p(0, WATER, 2100)[1];
  const g = ctx.createLinearGradient(0, hy, 0, y1);
  g.addColorStop(0, "#cfe9e2");
  g.addColorStop(1, "#9fd6d6");
  ctx.fillStyle = g;
  ctx.fillRect(0, hy, W, y1 - hy + 60);
  ctx.lineWidth = 1;
  for (let i = 0; i < 160; i++) {
    const y = hy + 2 + (y1 - hy) * R(), x = R() * W, l = 20 + R() * 120;
    ctx.strokeStyle = alpha(R() < 0.5 ? T.lagoon : "#fff0cd", 0.45);
    ctx.beginPath(), ctx.moveTo(x, y), ctx.lineTo(x + l, y), ctx.stroke();
  }
  ctx.strokeStyle = alpha(T.lagoon, 0.6);
  ctx.beginPath(), ctx.moveTo(0, hy), ctx.lineTo(W, hy), ctx.stroke();
}

const Q = (pen, y, pts) => pts.map(([x, z]) => pen.cam.p(x, y, z));
/** Smooth curve through points. */
const spline = (p, step = 8) => p.slice(1).flatMap((b, i) => {
  const a = p[i], q = p[Math.max(0, i - 1)], c = p[Math.min(p.length - 1, i + 2)];
  return Array.from({ length: step }, (_, k) => {
    const t = (k + 1) / step, f = (m) => 0.5 * (2 * a[m] + (b[m] - q[m]) * t + (2 * q[m] - 5 * a[m] + 4 * b[m] - c[m]) * t * t + (3 * a[m] - q[m] - 3 * b[m] + c[m]) * t ** 3);
    return [f(0), f(1)];
  });
});
/** Near stretch of a river edge, o metres inland, coming towards us. side -1 left, 1 right. */
export function shore(cam, side, o = 0) {
  const p = [[side * RIVER, NEARZ], ...spline(cam.near[side < 0 ? "left" : "right"])];
  return p.map((a, i) => {
    const b = p[Math.min(p.length - 1, i + 1)], c = p[Math.max(0, i - 1)], dx = b[0] - c[0], dz = b[1] - c[1], L = Math.hypot(dx, dz) || 1;
    return [a[0] - (side * dz * o) / L, a[1] + (side * dx * o) / L];
  });
}
export const NEARZ = 312;
/** Depth at which the right bank crosses the column x. */
export function bankAt(cam, x) {
  const l = shore(cam, 1), i = l.findIndex((p) => p[0] >= x);
  return l[i < 0 ? l.length - 1 : i][1];
}
const NEAR = -60; // nearer than the bottom of the picture
/** A whole river edge from the lake to the bottom of the picture. */
const edge = (cam, side, o) => {
  const l = [];
  for (let z = 2144; z > NEARZ; z -= 24) l.push([edgeAt(side, z) + side * o, z]);
  return l.concat(shore(cam, side, o));
};
const band = (cam, side, a, b) => [...edge(cam, side, a), ...edge(cam, side, b).reverse()];
/** Both edges of a strip, without the line across its far end. */
const edges = (pen, y, pts, w, col) => {
  const p = Q(pen, y, pts), h = p.length / 2;
  pen.line(p.slice(0, h), w, col), pen.line(p.slice(h), w, col);
};

export function ground(pen, rows) {
  const { ctx, cam } = pen, { W, H } = cam, top = cam.p(0, 0, 2150)[1];
  const g = ctx.createLinearGradient(0, top, 0, 1.75 * cam.hy);
  [[0, "#c3e4df"], [0.12, "#9fd2d2"], [0.4, "#74b7bb"], [1, "#5fa4aa"]].forEach(([k, c]) => g.addColorStop(k, c));
  ctx.fillStyle = g;
  ctx.fillRect(0, top, W, H - top);
  // pavements between carriageways
  for (const [a, b] of rows)
    for (const s of [[-900, edgeAt(-1, a) - 14], [edgeAt(1, b) + 28, 900]]) {
      const p = Q(pen, 0, [[s[0], a - 3], [s[1], a - 3], [s[1], b + 3], [s[0], b + 3]]);
      pen.poly(p, alpha("#cfe6dd", 0.75));
      pen.line(p, 0.8, alpha(T.deep, 0.4), true);
    }
  farDrive(pen, 2150);
  shadowOnPlane(pen, [[0, top], [W, top], [W, H], [0, H]], null, 0, "#5fa3aa", false);
  const f = cam.p(0, 0, 800)[1], h = ctx.createLinearGradient(0, top, 0, f);
  h.addColorStop(0, alpha(HAZE, 0.85)), h.addColorStop(1, alpha(HAZE, 0));
  (ctx.fillStyle = h), ctx.fillRect(0, top, W, f - top);
}

/** Wacker Drive with its centre line, from the first bend up to z = to. */
function farDrive(pen, to) {
  const zs = [];
  for (let z = NEARZ - 4; z <= to; z += 12) zs.push(z);
  const drive = (o) => Q(pen, 0, zs.map((z) => [edgeAt(1, z) + o, z]));
  pen.poly([...drive(13), ...drive(DRIVE[0]).reverse()], "#cbdfd6"); // the pavement beside it
  pen.poly([...drive(DRIVE[0]), ...drive(DRIVE[1]).reverse()], "#5b9aa2"), pen.line(drive(DRIVE[0]), 1, alpha(T.night, 0.5)), pen.line(drive(DRIVE[1]), 1, alpha(T.night, 0.5));
  for (let z = NEARZ; z < Math.min(to, 900); z += 9) pen.line(Q(pen, 0, [[edgeAt(1, z) + 20.5, z], [edgeAt(1, z + 4) + 20.5, z + 4]]), 1, alpha("#f3f1dc", 0.8));
}

/** The two points: paved from the quay back to the street behind the tracks, with lawns let in. */
function points(pen) {
  const { cam, ctx } = pen;
  for (const side of [-1, 1]) {
    // the ground falls, so its sides are sampled, not ruled
    const back = [], end = side < 0 ? 456 : 356; // on the left as far as the Mart
    for (let z = shore(cam, side, 13).at(-1)[1]; z < end; z += 8) back.push([side * 460, z]);
    const land = Q(pen, 0, [...shore(cam, side, 13), ...back, [side * 460, end], [side * 60, end], [side * (RIVER + 13), Math.min(end, 420)]]);
    pen.poly(land, side < 0 ? "#d3e3d3" : "#cbdfd6");
    ctx.save(), pen.path(land), ctx.clip();
    const zs = Array.from({ length: 46 }, (_, i) => 100 + i * 8);
    for (let x = 48; x < 440; x += 5) pen.line(Q(pen, 0, zs.map((z) => [side * x, z])), 0.6, alpha(T.lake, 0.22));
    for (let z = 100; z < end; z += 5) pen.line(Q(pen, 0, [[side * 48, z], [side * 440, z]]), 0.6, alpha(T.lake, 0.22));
    ctx.restore();
  }
  farDrive(pen, 376); // the paving has covered its first stretch
}
/** Daley Plaza: granite in a large grid, and a square pool with a jet. */
function paving(pen, x0, x1, z0, z1, M, colors) {
  const { cam } = pen, line = (a, b, w, c) => pen.line(Q(pen, 0, Array.from({ length: 9 }, (_, i) => [lerp(a[0], b[0], i / 8), lerp(a[1], b[1], i / 8)])), w, c), R = rng("plaza");
  const rect = (a, b, c, d, y = 0) => Q(pen, y, [[a, c], [b, c], [b, (c + d) / 2], [b, d], [a, d], [a, (c + d) / 2]]);
  for (let x = x0; x < x1; x += M) for (let z = z0; z < z1 - 1; z += M) pen.poly(rect(x, Math.min(x1, x + M), z, Math.min(z1, z + M)), colors[Math.floor(R() * 4)]);
  for (let x = x0; x <= x1; x += M / 4) line([x, z0], [x, z1], 0.5, alpha(T.lake, 0.25));
  for (let z = z0; z <= z1; z += M / 4) line([x0, z], [x1, z], 0.5, alpha(T.lake, 0.25));
  for (let x = x0; x <= x1; x += M) line([x, z0], [x, z1], 1.3, alpha(T.deep, 0.5));
  for (let z = z0; z <= z1; z += M) line([x0, z], [x1, z], 1.3, alpha(T.deep, 0.5));
  return { cam, R, rect };
}
function daleyPlaza(pen, { x0, x1, z0, z1, pool: [px, pz, r] }) {
  const { cam, R, rect } = paving(pen, x0, x1, z0, z1, 6.6, ["#dcdcc9", "#d3dace", "#e2dfca", "#cdd8cf"]);
  pen.poly(rect(px - r - 0.8, px + r + 0.8, pz - r - 0.8, pz + r + 0.8, 0.5), "#efe8cf"), pen.line(rect(px - r - 0.8, px + r + 0.8, pz - r - 0.8, pz + r + 0.8, 0.5), 1.2, T.night, true);
  pen.poly(rect(px - r, px + r, pz - r, pz + r, 0.4), "#58b3ba"), pen.line(rect(px - r, px + r, pz - r, pz + r, 0.4), 1, T.night, true);
  const s = cam.f / cam.p(px, 0, pz)[2];
  for (let i = 0; i < 26; i++) { const a = R() * 6.3, k = R() * r * 0.8, q = cam.p(px + k * Math.cos(a), 0.4, pz + k * Math.sin(a)); pen.line([[q[0] - s * 0.4, q[1]], [q[0] + s * 0.4, q[1]]], 1, alpha("#f2f8ee", 0.7)); }
  for (let i = -4; i <= 4; i++) pen.line(Array.from({ length: 7 }, (_, k) => cam.p(px + (i * k) / 14, 0.4 + 4.2 * Math.sin((k / 6) * Math.PI * 0.8), pz)), 1, alpha("#f6faf2", 0.9));
}
/** Streets and lawns on the points, over the paving. */
function parks(pen, { greens, roads, paths, plaza, square }) {
  const { cam, ctx } = pen, R = rng("parks");
  if (plaza) daleyPlaza(pen, plaza);
  paving(pen, ...square, 4.4, ["#e6dcc2", "#dfe2d0", "#ecd9bd", "#d8e0d2"]);
  // brick footpaths join the blocks on the left; no street there
  for (const [x0, x1, z0, z1] of paths) {
    const p = Q(pen, 0, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]);
    pen.poly(p, "#ecdcbd"), pen.line(p, 1, alpha(T.night, 0.35), true);
    for (let x = Math.max(x0, -170); x < x1; x += 1.6) pen.line(Q(pen, 0, [[x, z0], [x, z1]]), 0.6, alpha("#a9785c", 0.35));
  }
  for (const [x0, x1, z0, z1] of roads) {
    const p = Q(pen, 0, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]);
    pen.poly(p, "#5b9aa2"), pen.line(p, 1.2, alpha(T.night, 0.5), true);
    for (let x = x0; x < x1; x += 6) pen.line(Q(pen, 0, [[x, (z0 + z1) / 2], [x + 3, (z0 + z1) / 2]]), 1.1, alpha("#f3f1dc", 0.8));
  }
  greens.forEach(([x, z, rx, rz], b) => {
    const ring = (g, y) => Array.from({ length: 48 }, (_, i) => { const a = (i / 24) * Math.PI, k = 1 + 0.07 * Math.sin(3 * a + b); return cam.p(x + (rx * k + g) * Math.cos(a), y, z + (rz * k + g) * Math.sin(a)); });
    pen.poly(ring(0.7, 0), "#efe8cf"), pen.line(ring(0.7, 0), 1, alpha(T.night, 0.55), true), pen.poly(ring(0, 0.3), ["#6fb3a6", "#5ba7a0", "#7cb8a8"][b % 3]);
    ctx.save(), pen.path(ring(0, 0.3)), ctx.clip();
    for (let i = 0; i < rx * rz * 9; i++) { const v = cam.p(x + (R() * 2 - 1) * rx, 0.3, z + (R() * 2 - 1) * rz), k = R(); pen.line([v, [v[0] + R() - 0.4, v[1] - 1.5 - R() * 2.5]], 0.9, k < 0.5 ? alpha("#1f6468", 0.45) : k < 0.95 ? alpha("#c3e0c4", 0.75) : "#f3d9a0"); }
    ctx.restore();
  });
}

/** River walls, riverwalk and the upper quay, both sides. */
export function banks(pen, plan) {
  const { cam } = pen, walk = -3.6, WALK = 13;
  const wall = (side, o, y0, y1, mat) => {
    const l = edge(cam, side, o);
    for (let i = 0; i < l.length - 1; i++) {
      const [a, b] = [l[i], l[i + 1]], nx = side * (b[1] - a[1]), nz = -side * (b[0] - a[0]);
      if (nx * (cam.x - a[0]) + nz * (cam.z - a[1]) <= 0 || a[1] > 1500) continue;
      const F = new Face(pen, [a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], MAT[mat]);
      pen.poly(F.outline(), F.pal.wall), pen.line(F.outline(), 0.6, F.pal.wall, true);
      if (F.ppm > 2) {
        F.rect(F.pal.lo, 0, 0, F.w, (y1 - y0) * 0.22);
        if (F.ppm > 5) for (let v = 0.9; v < y1 - y0 - 0.5; v += 0.8) F.hair(0, v, F.w, v, 0.6, F.pal.lo2);
        F.rect(F.pal.lo2, 0, 0, Math.min(0.3, F.w), y1 - y0);
        F.rect(F.pal.hi, 0, y1 - y0 - 0.5, F.w, y1 - y0);
      }
      F.flush();
    }
  };
  const ink = alpha(T.night, 0.65);
  points(pen);
  for (const side of [-1, 1]) {
    pen.poly(Q(pen, walk, band(cam, side, 0, WALK)), side < 0 ? "#b4dad4" : "#d6e6d6");
    wall(side, 0, WATER, walk, "lime"), wall(side, WALK, walk, 0, "stone");
    pavement(pen, side, plan[side < 0 ? "left" : "right"]);
    if (side > 0) shadowOnPlane(pen, Q(pen, walk, band(cam, side, 0, WALK)), null, walk, "#a5d0da", false);
    edges(pen, walk, band(cam, side, 0, WALK), 1.1, ink);
    pen.line(Q(pen, 0, edge(cam, side, WALK)), 1, ink), pen.line(Q(pen, WATER, edge(cam, side, 0)), 1.2, ink);
  }
  parks(pen, plan);
}

export function water(pen, mirror) {
  const { ctx, cam } = pen, { W, H } = cam, R = pen.R, n = noise(5);
  const l = edge(cam, -1, 0), r = edge(cam, 1, 0), shape = Q(pen, WATER, [...l, [-700, l.at(-1)[1]], [-700, NEAR], [700, NEAR], [700, r.at(-1)[1]], ...r.reverse()]), top = Math.min(...shape.map((p) => p[1]));
  ctx.save();
  pen.path(shape);
  ctx.clip();
  const old = lerp(top, H, 0.85), g = ctx.createLinearGradient(0, top, 0, old);
  [[0, "#a6d9d7"], [0.05, "#d3e8d6"], [0.18, "#a6dad7"], [0.5, "#6dbfc4"], [1, "#3c98a2"]].forEach(([k, c]) => g.addColorStop(k, c));
  ctx.fillStyle = g;
  ctx.fillRect(0, top, W, H - top);
  // the real city, upside down, pulled apart row by row
  if (mirror) {
    const k = mirror.width / W, step = 2 / k, T0 = cam.top ?? 0; // whole pixels, whatever the scale
    const soft = [3, 9].map((r) => {
      const c = document.createElement("canvas"), x = ((c.width = mirror.width), (c.height = mirror.height), c.getContext("2d", { willReadFrequently: true }));
      return (x.filter = `blur(${r * k}px)`), x.drawImage(mirror, 0, 0), c;
    });
    for (let y = Math.floor(top); y < H; y += step) {
      // crisp by the quay; towards us it sways slower and wider, and loses its detail
      const d = clamp((y - top) / (old - top)), amp = 0.8 + 11 * d;
      const dx = (n(y * lerp(0.2, 0.022, d ** 0.5), 1) - 0.5) * 2 * amp + Math.sin(y * lerp(0.45, 0.06, d ** 0.5) + 4 * n(y * 0.02, 9)) * amp * 0.4;
      const row = Math.round((y + T0) * k), put = (img, a) => a > 0.01 && ((ctx.globalAlpha = a), ctx.drawImage(img, 0, row, W * k, 2, dx - 14, row / k - T0, W + 28, step));
      const fade = lerp(0.76, 0.42, d);
      put(mirror, fade * (1 - clamp(d * 2.6 - 0.25))), put(soft[0], fade * clamp(d * 2.6 - 0.1) * clamp(2.2 - d * 2.2)), put(soft[1], fade * clamp(d * 2 - 0.9));
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = alpha(T.lagoon, 0.2);
    ctx.fillRect(0, top, W, H - top);
  }
  // the last light lies on the water in one broken path, straight below the gap to the lake
  for (let i = 0; i < 620; i++) {
    const t = R() ** 0.9, y = lerp(cam.p(0, WATER, NEARZ - 40)[1], H, t), w = lerp(26, 210, t), x = cam.glow + (R() + R() + R() - 1.5) * w, l = lerp(10, 74, t) * (0.4 + R()), h = lerp(0.7, 2.6, t);
    ctx.fillStyle = alpha(R() < 0.6 ? "#fff0c8" : "#ffd998", lerp(0.6, 0.3, t));
    ctx.beginPath(), ctx.moveTo(x - l, y), ctx.quadraticCurveTo(x, y - h * 1.5, x + l, y), ctx.quadraticCurveTo(x, y + h, x - l, y), ctx.fill();
  }
  // ripples: short lens-shaped strokes, light over dark, larger towards us
  for (let i = 0; i < 8600; i++) {
    const z = NEARZ - 100 + 1530 * R() ** 2;
    if (z < NEARZ && R() > (z - NEARZ + 100) / 100) continue; // thins out into the near water
    const x = (R() * 2 - 1) * halfAt(z) + bend(z), p = cam.p(x, WATER, z), s = cam.f / p[2];
    const l = (1 + R() * 4.2) * s, h = clamp(s * 0.17 * (0.4 + R()), 0.35, 2.4), k = R();
    const calm = n(x * 0.05, z * 0.012);
    if (calm < 0.3) continue;
    ctx.fillStyle = k < 0.46 ? alpha("#e9f6ee", 0.62) : k < 0.55 ? alpha("#ffe2a0", 0.85) : alpha(T.deep, 0.42);
    ctx.beginPath();
    ctx.moveTo(p[0] - l / 2, p[1]);
    ctx.quadraticCurveTo(p[0], p[1] - h * 1.6, p[0] + l / 2, p[1] + (R() - 0.5));
    ctx.quadraticCurveTo(p[0], p[1] + h * 0.9, p[0] - l / 2, p[1]);
    ctx.fill();
  }
  // long low swells keep the open water from lying flat
  for (let i = 0; i < 420; i++) {
    const y = lerp(cam.p(0, WATER, 200)[1], H, R()), x = R() * W, l = 120 + R() * 420, h = 3 + R() * 9, k = R();
    ctx.fillStyle = k < 0.5 ? alpha("#8fd6d6", 0.13) : k < 0.62 ? alpha("#ffe2a8", 0.13) : alpha("#1c6d79", 0.13);
    ctx.beginPath(), ctx.moveTo(x - l / 2, y), ctx.quadraticCurveTo(x, y - h, x + l / 2, y + 2), ctx.quadraticCurveTo(x, y + h, x - l / 2, y), ctx.fill();
  }
  // the near reach, where we look down on it: broader strokes, still in perspective
  for (let i = 0; i < 13000; i++) {
    const sy = lerp(cam.p(0, WATER, NEARZ)[1], H + 10, R() ** 0.85), z = cam.zAt(sy, WATER), x = cam.xAt(R() * W, z), p = cam.p(x, WATER, z), s = cam.f / p[2];
    // gusts: ruffled patches with smooth water between
    const g = n(x * 0.035 + 3, z * 0.06) * 0.7 + n(x * 0.11, z * 0.2) * 0.3;
    if (R() > clamp((g - 0.4) * 5, 0.1)) continue;
    const l = (0.8 + R() * lerp(4.6, 2.2, clamp((g - 0.45) * 4))) * s, h = clamp(s * (0.1 + 0.12 * R()), 0.5, 3), k = R();
    ctx.fillStyle = k < 0.42 ? alpha("#e9f6ee", 0.55) : k < 0.5 ? alpha("#ffe2a0", 0.8) : alpha(T.deep, 0.4);
    ctx.beginPath(), ctx.moveTo(p[0] - l / 2, p[1]);
    ctx.quadraticCurveTo(p[0], p[1] - h * 1.6, p[0] + l / 2, p[1] + (R() - 0.5) * 2);
    ctx.quadraticCurveTo(p[0], p[1] + h * 0.9, p[0] - l / 2, p[1]), ctx.fill();
  }
  ctx.restore();
}

const IRON = ["#d98a66", "#a85f49", "#5a4444"];
/** Bridge dimensions, shared with whatever animates it later. */
export const BRIDGE = { z0: 246, z1: 263, deck: 0.6, track: 10.4, trainY: 11.2, scale: 1.3 };
/** The river's middle and half its width under the bridge, and the level it stands at: the ground slopes here, the bridge does not. */
export function bridge(cam) {
  const mid = (BRIDGE.z0 + BRIDGE.z1) / 2, [l, r] = [-1, 1].map((side) => shore(cam, side).reduce((a, b) => (Math.abs(b[1] - mid) < Math.abs(a[1] - mid) ? b : a))[0]);
  return { ...BRIDGE, x: (l + r) / 2, trunnion: (r - l) / 2 + 3, sink: cam.fall(mid) };
}
/** Everything about the bridge is drawn from its own middle, at its own level. */
export function onBridge(cam, fn) {
  const B = bridge(cam), { x, sink } = cam;
  cam.x -= B.x, (cam.sink = B.sink);
  try {
    return fn(B);
  } finally {
    (cam.x = x), (cam.sink = sink);
  }
}

export function truss(pen, z, back, sides, B) {
  const { cam } = pen, N = 9, Z = cam.p(0, 0, z)[2], s = cam.f / Z, ink = pen.at(T.night, Z);
  const c = pen.at(back ? mix(IRON[1], T.deep, 0.5) : IRON[1], Z), hi = pen.at(back ? IRON[1] : IRON[0], Z);
  const bar = (a, b, w) => {
    const p = cam.p(a[0], a[1], z), q = cam.p(b[0], b[1], z);
    pen.line([p, q], w * s + 1.5, ink);
    pen.line([p, q], w * s, c);
    if (!back && w * s > 2.2) pen.line([[p[0] - 0.3, p[1] - w * s * 0.24], [q[0] - 0.3, q[1] - w * s * 0.24]], w * s * 0.3, hi);
  };
  const low = (t) => lerp(-5.6, -1.4, Math.sin((t * Math.PI) / 2)); // haunch at the bank, shallow mid-river
  for (const side of sides) {
    const X = (i) => side * lerp(B.trunnion + 1, 0.35, i / N);
    for (let i = 0; i < N; i++) {
      const a = X(i), b = X(i + 1), t = i / N, t1 = (i + 1) / N;
      bar([a, B.deck], [b, B.track], 0.42);
      if (i % 2) bar([a, B.track], [b, B.deck], 0.24);
      bar([a, B.deck], [a, B.track], 0.5);
      bar([a, low(t)], [b, low(t1)], 0.75);
      bar([a, B.deck], [a, low(t)], 0.34);
      if (i % 2) bar([a, B.deck], [b, low(t1)], 0.3);
      else bar([a, low(t)], [b, B.deck], 0.3);
    }
    bar([X(N), low(1)], [X(N), B.track], 0.55);
    bar([X(0), B.track], [X(N), B.track], 1.05);
    bar([X(0), B.deck], [X(N), B.deck], 0.95);
  }
}

function slab(pen, x0, x1, y, col) {
  const B = BRIDGE, Z = pen.cam.p(0, y, B.z0)[2], p = Q(pen, y, [[x0, B.z0], [x1, B.z0], [x1, B.z1], [x0, B.z1]]);
  pen.poly(p, pen.at(col, Z));
  pen.line(p, 1, pen.at(T.night, Z), true);
}

const LEAF = { left: [-1], right: [1] };
/** The bridge in the order it is painted. Each piece can move without the others. The viaducts end out of sight, at cam.west and cam.join. */
export const PIECES = Object.fromEntries(Object.entries({
  "bridge-back"(pen, B) {
    const { cam } = pen, T0 = B.trunnion, W = cam.west - B.x, E = cam.join - B.x;
    for (const s of [1, -1]) house(pen, s * (T0 + 4.5), B.z1 + 4);
    // approach viaducts: the L runs straight on over the street, on legs that reach down the slope
    for (const s of [-1, 1]) {
      const Z = cam.p(0, 0, B.z1)[2], k = cam.f / Z, ink = pen.at(T.night, Z), iron = pen.at(IRON[1], Z);
      for (const z of [B.z1, B.z0])
        for (let x = T0 + 10.6; x < (s < 0 ? -W : E); x += 14) {
          const a = cam.p(s * x, B.sink - cam.fall(z), z), b = cam.p(s * x, B.track - 1, z);
          pen.line([a, b], 0.75 * k + 1.4, ink), pen.line([a, b], 0.75 * k, iron);
        }
      const [a, b] = s < 0 ? [W, -T0] : [T0, E];
      slab(pen, a, b, B.track, "#7d6a60"), girder(pen, a, b);
    }
    ties(pen, W, -T0), ties(pen, T0, E);
  },
  "leaf-left-back": (pen, B) => leafBack(pen, -B.trunnion, 0, B),
  "leaf-right-back": (pen, B) => leafBack(pen, 0, B.trunnion, B),
  train: (pen) => train(pen),
  "leaf-left": (pen, B) => leafFront(pen, -B.trunnion, 0, B),
  "leaf-right": (pen, B) => leafFront(pen, 0, B.trunnion, B),
  "bridge-front"(pen, B) {
    const { cam } = pen, T0 = B.trunnion;
    railing(pen, cam.west - B.x, -T0, B.z0, B.track), railing(pen, T0, cam.join - B.x, B.z0, B.track);
    for (const s of [-1, 1]) house(pen, s * (T0 + 4.5), B.z0 - 5);
  },
}).map(([name, draw]) => [name, (pen) => onBridge(pen.cam, (B) => draw(pen, B))]));
function leafBack(pen, a, b, B) {
  truss(pen, B.z1, true, [a ? -1 : 1], B);
  slab(pen, a, b, B.deck, "#5e9aa0");
  traffic(pen, a, b);
  slab(pen, a, b, B.track, "#8b7466");
  ties(pen, a, b);
}
function leafFront(pen, a, b, B) {
  truss(pen, B.z0, false, [a ? -1 : 1], B);
  railing(pen, a, b, B.z0, B.track);
}

function girder(pen, x0, x1) {
  const B = BRIDGE, F = new Face(pen, [x0, B.track - 1.8, B.z0], [x1, B.track - 1.8, B.z0], [x1, B.track, B.z0], [x0, B.track, B.z0], IRON);
  pen.poly(F.outline(), F.pal.wall);
  F.rect(F.pal.hi, 0, 1.5, F.w, 1.8);
  F.rect(F.pal.lo2, 0, 0, F.w, 0.35);
  for (let u = 0; u < F.w; u += 2.2) F.hair(u, 0, u, 1.8, 0.7, F.pal.ink);
  F.flush();
  pen.line(F.outline(), 1.2, F.pal.ink, true);
}
function ties(pen, x0, x1) {
  const B = BRIDGE, c = pen.at(T.night, 340), c2 = pen.at(T.ice, 340);
  for (let x = x0; x < x1; x += 1.5) pen.line(Q(pen, B.track + 0.1, [[x, B.z0 + 1.5], [x, B.z1 - 1.5]]), 0.9, alpha(c, 0.55));
  for (const z of [B.z0 + 3, B.z0 + 5.6, B.z1 - 5.6, B.z1 - 3]) pen.line(Q(pen, B.track + 0.3, [[x0, z], [x1, z]]), 1, c2);
}
function railing(pen, x0, x1, z, y) {
  const c = pen.at(T.night, 340);
  pen.line([pen.cam.p(x0, y + 1.7, z), pen.cam.p(x1, y + 1.7, z)], 1, c);
  for (let x = x0; x < x1; x += 2.6) pen.line([pen.cam.p(x, y, z), pen.cam.p(x, y + 1.7, z)], 0.7, c);
}
/** on(x, z): the pen for the car there. */
export function traffic(pen, x0, x1, on = () => pen) {
  const R = rng("cars" + x0);
  for (let x = x0 + 5; x < x1 - 6; x += 7 + R() * 9) { const z = BRIDGE.z0 + 5 + (R() < 0.5 ? 0 : 6); car(on(x, z), x, z, BRIDGE.deck, R, true); }
}

/** The L: stainless cars, fluted sides, windows lit. */
export const TRAIN = { x0: -73, cars: 5, length: 19, gap: 0.9, height: 4.7, z0: 248, z1: 252 };
export function train(pen, dx = 0) {
  const { cars, length, gap, height, z0, z1 } = TRAIN, y = BRIDGE.trainY;
  for (let i = 0; i < cars; i++) {
    const a = TRAIN.x0 + dx + i * (length + gap), b = a + length, h = height;
    const roofP = Q(pen, y + h, [[a + 0.4, z0], [b - 0.4, z0], [b - 0.4, z1], [a + 0.4, z1]]);
    const F = new Face(pen, [a, y, z0], [b, y, z0], [b, y + h, z0], [a, y + h, z0], ["#ffffff", "#dcefeb", "#7fb9bd"]);
    pen.line(F.outline(), 2.6, F.pal.ink, true);
    pen.poly(roofP, pen.at("#f3f1df", F.Z));
    pen.line(roofP, 1, F.pal.ink, true);
    for (const u of [0.3, 0.7]) smallBox(pen, lerp(a, b, u) - 1.5, lerp(a, b, u) + 1.5, z0 + 1, z1 - 1, y + h, y + h + 0.6, "stone");
    pen.poly(F.outline(), F.pal.wall);
    F.rect(F.pal.lo2, 0, 0, F.w, 0.55);
    for (const v of [0.9, 1.25, 1.6]) F.hair(0.2, v, F.w - 0.2, v, 0.6, F.pal.lo2);
    F.rect(F.pal.glass, 0.5, 2, F.w - 0.5, 3.85);
    for (let k = 0; k < 9; k++) {
      const u = 0.8 + (k * (F.w - 1.6)) / 9, w = (F.w - 1.6) / 9 - 0.35, door = k === 2 || k === 6;
      if (door) F.rect(F.pal.wall, u - 0.15, 0.6, u + w + 0.15, 4), F.rect(F.pal.warm, u + 0.15, 1.9, u + w - 0.15, 3.7), F.hair(u + w / 2, 0.6, u + w / 2, 4, 0.8, F.pal.ink);
      else F.rect(F.R() < 0.85 ? F.pal.lit : F.pal.warm, u, 2.15, u + w, 3.7), F.light(u, 2.15, u + w, 3.7);
    }
    F.rect(F.pal.hi, 0, 4.2, F.w, h);
    F.flush();
    pen.inkPoly(F.outline(), 1.3, F.pal.ink);
    for (const u of [2.6, 5, F.w - 5, F.w - 2.6]) {
      const c = F.pt(u, -0.15);
      pen.ctx.beginPath(), pen.ctx.arc(c[0], c[1], 0.62 * F.ppm, 0, 7), (pen.ctx.fillStyle = F.pal.ink), pen.ctx.fill();
    }
  }
}

/** Limestone bridge tender's house with a copper roof. */
function house(pen, x, z) {
  const base = (r) => chamfer(x - r, x + r, z - r, z + r, r * 0.55);
  smallBox(pen, x - 5.4, x + 5.4, z - 5.4, z + 5.4, WATER - Math.max(0, pen.cam.fall(z) - (pen.cam.sink ?? 0)), 1.6, "lime", 5);
  pier(pen, x, z);
  const wall = (r, y0, y1, windows) => {
    const P = base(r), sides = P.map((a, i) => [a, P[(i + 1) % P.length]]);
    for (const [a, b] of sides) {
      const nx = b[1] - a[1], nz = -(b[0] - a[0]);
      if (nx * (pen.cam.x - a[0]) + nz * (pen.cam.z - a[1]) <= 0) continue;
      const F = new Face(pen, [a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], MAT.lime);
      pen.poly(F.outline(), F.pal.wall);
      if (windows) F.rect(windows === 2 ? F.pal.lit : F.pal.glass, F.w * 0.2, F.h * 0.3, F.w * 0.8, F.h * 0.8), F.hair(F.w / 2, F.h * 0.3, F.w / 2, F.h * 0.8, 0.8);
      for (let v = 0.9; v < F.h && !windows; v += 0.9) F.hair(0, v, F.w, v, 0.6, F.pal.lo2);
      F.rect(F.pal.hi, -0.1, F.h - 0.5, F.w + 0.1, F.h, 0.3);
      F.flush();
      pen.inkPoly(F.outline(), 1.4, F.pal.ink);
    }
  };
  wall(3.9, 1.6, 6.5, 0);
  wall(3.6, 6.5, 11, 1);
  wall(3.9, 11, 15, 2);
  spireRoof(pen, base(4.8), 15, 19.4, "aqua", { k: 0.3, rib: 0.9 });
  spireRoof(pen, base(1.5), 19.4, 21.6, "aqua", { rib: 5 });
}

/** The masonry under a bridge house: laid stone, a base and a cornice, a row of small windows, a stair up from the walk. */
function pier(pen, x, z) {
  const { cam } = pen;
  if (cam.mirror) return;
  const r = 5.4, y0 = WATER - Math.max(0, cam.fall(z) - (cam.sink ?? 0)), top = 1.6, inner = x < 0 ? x + r : x - r;
  for (const [a, b, front] of [[[inner, z + r], [inner, z - r], false], [[x - r, z - r], [x + r, z - r], true]]) {
    const F = new Face(pen, [a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], top, b[1]], [a[0], top, a[1]], MAT.lime), { pal, R } = F, h = F.h, w = F.w;
    if (Math.abs(F.upx) < 0.8) continue;
    for (let v = 1.5, i = 0; v < h - 2.2; v += 1.25, i++) {
      F.hair(0, v, w, v, 0.7, pal.lo2);
      for (let u = i % 2 ? 1.1 : 2.2; u < w; u += 2.2) {
        F.hair(u, v, u, Math.min(h - 2.2, v + 1.25), 0.6, pal.lo2);
        if (R() < 0.22) F.rect(R() < 0.5 ? pal.lo : pal.hi, u + 0.1, v + 0.1, Math.min(w, u + 2.1), Math.min(h - 2.2, v + 1.15));
      }
    }
    F.flush();
    F.rect(pal.hi, -0.3, h - 1.1, w + 0.3, h, 0.5), F.rect(pal.lo2, 0, h - 1.5, w, h - 1.1), F.rect(pal.hi, 0, 0, w, 1.4, 0.3), F.rect(pal.lo2, 0, 1.4, w, 1.65);
    const wy = h - 5.6, n = front ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const u = (w * (i + 0.5)) / n;
      F.rect(pal.hi, u - 0.95, wy - 0.4, u + 0.95, wy + 2.7), F.rect(pal.ink, u - 0.7, wy, u + 0.7, wy + 2.4), F.rect(i === 1 ? pal.lit : pal.glass, u - 0.5, wy + 0.2, u + 0.5, wy + 2.2), F.hair(u, wy + 0.2, u, wy + 2.2, 0.8, pal.ink);
    }
    F.flush();
    if (front && h > 11) {
      // the stair climbs across the front to a door under the windows
      const u0 = 0.8, u1 = w - 2.6, v1 = Math.min(h - 7.6, 6.6), N = 14, o = 1.5, P = (u, v, out = o) => F.pt(u, v, out), steps = [];
      for (let i = 0; i < N; i++) steps.push(P(lerp(u0, u1, i / N), (v1 * (i + 1)) / N), P(lerp(u0, u1, (i + 1) / N), (v1 * (i + 1)) / N));
      F.rect(pal.ink, u1 + 0.5, v1, u1 + 1.9, v1 + 2.4), F.rect(pal.warm, u1 + 0.7, v1, u1 + 1.7, v1 + 2.2), F.flush();
      const side = [P(u0, 0), ...steps, P(w - 0.2, v1), P(w - 0.2, 0)];
      pen.poly(side, pal.lo), pen.line(side, 1.1, pal.ink, true);
      for (let i = 1; i < N; i++) pen.line([steps[i * 2], P(lerp(u0, u1, i / N), (v1 * i) / N, 0)], 0.6, pal.lo2);
      pen.line([P(u0, 1.4), P(u1, v1 + 1.1), P(w - 0.2, v1 + 1.1)], 1.2, pal.ink);
      for (let i = 0; i <= 7; i++) { const u = lerp(u0, u1, i / 7), v = (v1 * i) / 7; pen.line([P(u, v), P(u, v + 1.25)], 0.7, pal.ink); }
    }
    pen.inkPoly(F.outline(), 1.4, pal.ink);
  }
}

/** A car standing or driving at any angle. x, z: its middle; dir: heading in plan, in radians; paint: 0 to 5. */
export function carAt(pen, x, z, dir, paint = 0, y = 0) {
  const C = Math.cos(dir), S = Math.sin(dir), sink = pen.cam.sink, quad = (u0, u1, v) => [[u0, -v], [u1, -v], [u1, v], [u0, v]].map(([a, b]) => [x + a * C - b * S, z + a * S + b * C]);
  pen.cam.sink = pen.cam.fall(z);
  const m = ["terra", "steel", "aqua", "black", "stone", "gold"][paint % 6];
  pen.poly(Q(pen, y, quad(-2.6, 2.6, 1.2)), alpha(T.night, 0.3));
  block(pen, quad(-2.4, 2.4, 1), y + 0.3, y + 1.15, m), block(pen, quad(-1.5, 1.05, 0.85), y + 1.15, y + 1.85, "black");
  const lid = Q(pen, y + 1.86, quad(-1.2, 0.7, 0.75));
  pen.poly(lid, tone(MAT[m], 0.85));
  pen.cam.sink = sink;
}
export function car(pen, x, z, y, R, along) {
  const m = ["terra", "steel", "aqua", "black", "stone", "gold"][Math.floor(R() * 6)], L = 4.6, W = 2;
  const [a, b] = along ? [L, W] : [W, L], Z = pen.cam.p(x, y, z)[2];
  if (pen.cam.f / Z < 2.2) return;
  smallBox(pen, x, x + a, z, z + b, y + 0.3, y + 1.1, m);
  smallBox(pen, x + a * 0.2, x + a * 0.8, z + b * 0.2, z + b * 0.8, y + 1.1, y + 1.8, "black");
}

/** Small arched spans further up the river. */
export function farBridge(pen, z, tall = false) {
  const c = bend(z), W = halfAt(z), Z = pen.cam.p(c, 0, z)[2] * (tall ? 0.6 : 1), s = pen.cam.f / Z, ink = pen.at(T.night, Z), iron = pen.at(IRON[1], Z), P = (x, y, q = z) => pen.cam.p(c + x, y, q);
  const top = [], low = [];
  for (let i = 0; i <= 16; i++) {
    const x = lerp(-W - 4, W + 4, i / 16), k = Math.abs(i / 8 - 1);
    top.push(P(x, 1.2)), low.unshift(P(x, lerp(-1.4, -5.6, k * k)));
  }
  pen.poly([P(-W - 10, 1.2), P(W + 10, 1.2), P(W + 10, 1.2, z + 18), P(-W - 10, 1.2, z + 18)], pen.at("#a9cfcc", Z));
  pen.poly(top.concat(low), iron);
  for (let i = 0; i < 16; i++) pen.line([top[i], low[16 - i - 1]], s * 0.35, alpha(ink, 0.8)), pen.line([top[i], low[16 - i]], s * 0.3, alpha(ink, 0.8));
  pen.line(top.concat(low), clamp(s * 0.3, 0.7, 1.6), ink, true);
  pen.line([P(-W - 10, 2.4), P(W + 10, 2.4)], 0.8, ink);
  const R = rng("fb" + z);
  for (let x = 6 - W; x < W - 6; x += 8 + R() * 14) car(pen, c + x, z + 4 + R() * 8, 1.2, R, true);
  if (tall) {
    // the last crossing before the lake: two decks between four stout towers
    pen.poly([P(-W - 12, 8), P(W + 12, 8), P(W + 12, 5.6), P(-W - 12, 5.6)], pen.at("#e9e6cd", Z)), pen.line([P(-W - 12, 8), P(W + 12, 8), P(W + 12, 5.6), P(-W - 12, 5.6)], 0.9, ink, true);
    for (let x = -W; x <= W; x += 6) pen.line([P(x, 1.2), P(x, 5.6)], 0.8, ink);
  }
  const [r, h, peak] = tall ? [4, 14, 20] : [3, 8, 11.5];
  for (const q of tall ? [z + 22, z] : [z]) for (const x of [-W - 2 - r, W + 2 + r]) {
    smallBox(pen, c + x - r, c + x + r, q - r - 2, q - 2 + r, WATER, h, "lime");
    spireRoof(pen, [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [c + x + a * (r + 0.6), q - 2 + b * (r + 0.6)]), h, peak, "aqua", { k: 0.2 });
    if (z < 900) tender(pen, c + x, q - 2, r, h);
  }
}
/** Courses, windows and a lit look-out for the bridge houses near enough to show them. */
function tender(pen, x, z, r, h) {
  const { cam } = pen, inner = x < cam.x ? x + r : x - r;
  for (const [a, b] of [[[inner, z + r], [inner, z - r]], [[x - r, z - r], [x + r, z - r]]]) {
    const F = new Face(pen, [a[0], WATER, a[1]], [b[0], WATER, b[1]], [b[0], h, b[1]], [a[0], h, a[1]], MAT.lime), { pal, w } = F, H = F.h, n = a[0] === b[0] ? 2 : 3;
    pen.poly(F.outline(), a[0] === b[0] ? pen.at(mix(T.lagoon, "#dfe6d2", 0.45), F.Z) : F.pal.wall);
    for (let v = 1.4; v < H - 6; v += 1.4) F.hair(0, v, w, v, 0.6, pal.lo2);
    F.rect(pal.hi, -0.3, 6.6, w + 0.3, 7.4, 0.3), F.rect(pal.lo2, 0, 6.2, w, 6.6);
    F.rect(pal.ink, 0.35, H - 4.4, w - 0.35, H - 1.2), F.rect(pal.hi, -0.3, H - 0.9, w + 0.3, H, 0.3);
    for (let i = 0; i < n; i++) {
      const u0 = 0.35 + ((w - 0.7) * (i + 0.14)) / n, u1 = 0.35 + ((w - 0.7) * (i + 0.86)) / n;
      F.rect(i === 1 ? pal.lit : pal.glass, u0, H - 4.1, u1, H - 1.5);
      if (i !== 1 || n === 2) F.rect(pal.glass, u0 + 0.15, 8.2, u1 - 0.15, 9.9);
    }
    if (n === 3) F.rect(pal.ink, w / 2 - 0.7, 7.4, w / 2 + 0.7, 10);
    F.flush(), pen.inkPoly(F.outline(), 1.1, pal.ink);
  }
}

/** Architecture-tour boat: two decks, awning, passengers. */
export function boat(pen, bx, bz) {
  const y = WATER, hw = 5.2, L = 33, { cam, R, ctx } = pen;
  // wake
  const s = cam.f / cam.p(bx, y, bz)[2];
  for (let i = 0; i < 34; i++) {
    const t = i / 34, z = bz + L + t * 80, w = hw + t * 9;
    for (const d of [-1, 1]) {
      const p = cam.p(bx + d * w * (0.8 + R() * 0.3), y, z);
      pen.line([[p[0] - s * 1.6 * (1 - t), p[1]], [p[0] + s * 1.6 * (1 - t), p[1]]], 1.4 * (1 - t) + 0.4, alpha("#f4faf0", 0.85 * (1 - t)));
    }
  }
  const hull = [[bx, bz - 2], [bx + hw, bz + 6], [bx + hw, bz + L], [bx - hw, bz + L], [bx - hw, bz + 6]];
  const ink = pen.at(T.night, bz), side = (y0, y1, mat, k = 1, windows) => {
    hull.forEach((a, i) => {
      const b = hull[(i + 1) % 5], q = (p) => [bx + (p[0] - bx) * k, p[1]];
      const A = q(a), B = q(b), nx = B[1] - A[1], nz = -(B[0] - A[0]);
      if (nx * (cam.x - A[0]) + nz * (cam.z - A[1]) <= 0) return;
      const F = new Face(pen, [A[0], y0, A[1]], [B[0], y0, B[1]], [B[0], y1, B[1]], [A[0], y1, A[1]], MAT[mat]);
      pen.poly(F.outline(), F.pal.wall);
      if (windows) for (let u = 0.6; u < F.w - 1.4; u += 2) F.rect(R() < 0.3 ? F.pal.lit : F.pal.glass, u, 0.9, u + 1.5, 2.1);
      F.flush();
      pen.inkPoly(F.outline(), 1.1, ink);
    });
    const t = Q(pen, y1, hull.map((p) => [bx + (p[0] - bx) * k, p[1]]));
    pen.poly(t, pen.at("#f3ead2", bz));
    pen.line(t, 1, ink, true);
  };
  side(y, y + 1.8, "steel");
  side(y + 1.8, y + 4.6, "terra", 0.9, true);
  for (let i = 0; i < 70; i++) {
    const p = cam.p(bx + (R() - 0.5) * hw * 1.45, y + 5.6, bz + 8 + R() * (L - 10));
    ctx.beginPath(), ctx.arc(p[0], p[1], s * 0.34, 0, 7);
    ctx.fillStyle = pen.at([T.lake, T.brass, T.deep, T.terracotta, T.night][i % 5], bz), ctx.fill();
  }
  pen.line(Q(pen, y + 5.9, hull.map((p) => [bx + (p[0] - bx) * 0.9, p[1]])), 0.8, ink, true);
}

/** Water taxi: one low cabin, yellow roof, broadside to us as it leaves for the lake. */
export function taxi(pen, x, z, way = 1) {
  const { cam, ctx } = pen, y = WATER, s = cam.f / cam.p(x, y, z)[2], ink = pen.at(T.night, z), L = 9;
  const P = (u, v, w) => cam.p(x + u * way, y + v, z + w), R = rng("taxi wake");
  for (let i = 0; i < 26; i++) for (const d of [-1, 1]) {
    const t = i / 26, a = P(-L - t * 20 - R(), 0, d * (1.4 + t * 5));
    pen.line([[a[0] - way * s * 1.3 * (1 - t), a[1]], [a[0] + way * s * 0.9, a[1]]], 2.4 * (1 - t) + 0.5, alpha("#f4faf0", 0.85 * (1 - t)));
  }
  const hull = [[-L, -2.2], [L * 0.62, -2.2], [L, 0], [L * 0.62, 2.2], [-L, 2.2]];
  const wall = (k, v0, v1, col, trim) => {
    const f = [P(-L * k, v0, -2.2 * k), P(L * 0.62 * k, v0, -2.2 * k), P(L * 0.62 * k, v1, -2.2 * k), P(-L * k, v1, -2.2 * k)], b = [P(L * 0.62 * k, v0, -2.2 * k), P(L * k, v0 + trim, 0), P(L * k, v1 + trim, 0), P(L * 0.62 * k, v1, -2.2 * k)];
    pen.poly(b, mix(col, T.lake, 0.35)), pen.line(b, 1.3, ink, true), pen.poly(f, col), pen.line(f, 1.4, ink, true);
  };
  const deck = (k, v, col) => (pen.poly(hull.map(([a, b]) => P(a * k, v, b * k)), col), pen.line(hull.map(([a, b]) => P(a * k, v, b * k)), 1.4, ink, true));
  wall(1, 0, 1.3, "#f7efda", 0.3), deck(1, 1.3, "#d9e6d9");
  pen.line([P(-L, 0.75, -2.25), P(L * 0.62, 0.75, -2.25)], s * 0.22, T.lake);
  wall(0.78, 1.3, 3.3, "#1d5e6a", 0);
  for (let i = 0; i < 9; i++) {
    const a = -L * 0.75 + i * 1.33, q = [P(a, 1.75, -1.8), P(a + 1, 1.75, -1.8), P(a + 1, 2.95, -1.8), P(a, 2.95, -1.8)];
    pen.poly(q, i % 4 === 1 ? "#ffe2a0" : "#bfe3df");
    if (i % 3 !== 2) ctx.beginPath(), ctx.arc((q[0][0] + q[1][0]) / 2, q[0][1] - s * 0.35, s * 0.26, 0, 7), (ctx.fillStyle = ink), ctx.fill();
  }
  deck(0.82, 3.4, "#f2c45f"), pen.line([P(-L * 0.7, 3.45, 0.4), P(L * 0.4, 3.45, 0.4)], 1.2, "#fff0c4");
  pen.line([P(-L * 0.6, 3.4, 0), P(-L * 0.6, 5.2, 0)], 1.4, ink);
}

/** The one red thing in the picture. */
export function kayak(pen, x, z) {
  const p = pen.cam.p(x, WATER, z), s = (pen.cam.f / p[2]) * 1.5, [a, b] = p, ink = pen.at(T.night, z);
  const hull = [[-3.2, -0.5], [-1.5, -0.95], [1.5, -0.95], [3.2, -0.5], [1.6, 0], [-1.6, 0]].map(([u, v]) => [a + u * s, b + v * s]);
  for (let i = 1; i < 5; i++) pen.line([[a - (3 + i) * s, b + i * 1.6], [a - (0.6 + i * 0.4) * s, b + i * 1.6]], 1, alpha(T.ice, 0.8 - i * 0.14));
  pen.poly(hull, T.star);
  pen.line(hull, 1.1, ink, true);
  pen.poly([[a - 0.5 * s, b - 0.8 * s], [a - 0.42 * s, b - 1.9 * s], [a + 0.42 * s, b - 1.9 * s], [a + 0.5 * s, b - 0.8 * s]], ink);
  pen.ctx.beginPath(), pen.ctx.arc(a, b - 2.25 * s, 0.38 * s, 0, 7), (pen.ctx.fillStyle = T.brassLight), pen.ctx.fill();
  pen.line([[a - 2 * s, b - 0.7 * s], [a + 1.9 * s, b - 2.3 * s]], 1.3, ink);
}
/** Cafe umbrella on the riverwalk. */
export function umbrella(pen, x, z, y) {
  const a = pen.cam.p(x, y, z), b = pen.cam.p(x, y + 2.9, z), s = pen.cam.f / a[2], ink = pen.at(T.night, a[2]), w = 1.9 * s;
  pen.line([a, b], 0.9, ink);
  const q = [[b[0] - w, b[1] + 0.85 * s], [b[0], b[1]], [b[0] + w, b[1] + 0.85 * s], [b[0], b[1] + 1.15 * s]];
  pen.poly(q, pen.at(pen.R() < 0.5 ? T.cream : T.brassLight, a[2])), pen.line(q, 0.9, ink, true);
}

/** A rowing eight on its evening outing, with the coach's launch behind. way: 1 heads right. crew: false leaves out what moves when
 * they row (hull, oars, rowers, coach), which the page then draws itself: src/scripts/skyline/rowing.ts. */
export function eight(pen, x, z, way = 1, crew = true) {
  const { cam, ctx } = pen, s = cam.f / cam.p(x, WATER, z)[2], ink = pen.at(T.night, z), P = (u, v, w = 0) => cam.p(x + u * way, WATER + v, z + w);
  const dot = (p, r, c) => (ctx.beginPath(), ctx.arc(p[0], p[1], r * s, 0, 7), (ctx.fillStyle = c), ctx.fill());
  for (let i = 0; i < 9; i++) pen.line([P(-9 - i * 1.6, 0, -0.3), P(-9.8 - i * 1.6, 0, -0.3)], 1.6, alpha("#f4faf0", 0.8 - i * 0.08));
  const oar = (u, w) => {
    const tip = P(u - 1.5, 0.15, w * 3.7);
    pen.line([P(u, 0.75, 0), tip], 1.7, "#e6b27a"), pen.line([P(u - 1.2, 0.2, w * 3.1), tip], 4, T.cream);
    ctx.strokeStyle = alpha("#eaf6ee", 0.8), (ctx.lineWidth = 1), ctx.beginPath(), ctx.ellipse(tip[0], tip[1] + 2, s * 0.8, s * 0.3, 0, 0, 7), ctx.stroke();
  };
  if (crew) {
  for (let i = 0; i < 8; i += 2) oar(-4.9 + i * 1.35, 1);
  const hull = [P(-9, 0.45), P(-6, 0.1, -0.4), P(6, 0.1, -0.4), P(9.4, 0.5), P(6, 0.62, 0.3), P(-6, 0.62, 0.3)];
  pen.line([P(-8, -0.25, -0.6), P(8, -0.25, -0.6)], s * 0.4, alpha(T.deep, 0.4));
  pen.poly(hull, "#f7efda"), pen.line(hull, 1.4, ink, true);
  for (let i = 0; i < 9; i++) {
    const u = i === 8 ? 6.6 : -4.9 + i * 1.35, lean = i === 8 ? 0 : 0.35;
    pen.line([P(u, 0.5), P(u + lean, 1.45)], s * 0.56, ink), pen.line([P(u, 0.55), P(u + lean, 1.4)], s * 0.4, i === 8 ? T.brass : ["#2f8089", "#8ccbcd"][i % 2]);
    dot(P(u + lean * 1.2, 1.88), 0.33, ink), dot(P(u + lean * 1.2, 1.88), 0.25, ["#e9c39a", "#8a5f45", "#c98f68"][i % 3]);
  }
  for (let i = 1; i < 8; i += 2) oar(-4.9 + i * 1.35, -1);
  }
  // the coach, standing up
  const c = (u, v, w = 0) => P(u - 21, v, w - 3.5), dinghy = [c(-2.6, 0.9), c(-2.4, 0, -0.7), c(1.9, 0, -0.7), c(3, 1.05), c(1.8, 1, 0.8), c(-2.6, 0.95, 0.8)];
  for (let i = 0; i < 7; i++) for (const d of [-1, 1]) pen.line([c(-3 - i * 1.3, 0, d * (0.7 + i * 0.25)), c(-4 - i * 1.3, 0, d * (0.8 + i * 0.25))], 1.5, alpha("#f4faf0", 0.85 - i * 0.1));
  pen.poly(dinghy, "#c77f5c"), pen.line(dinghy, 1.4, ink, true);
  if (crew) pen.line([c(-0.6, 0.9), c(-0.5, 2.3)], s * 0.55, ink), dot(c(-0.45, 2.75), 0.34, ink), dot(c(-0.45, 2.75), 0.26, "#e9c39a"), pen.line([c(-0.4, 2.1), c(0.6, 2.5)], s * 0.18, ink);
}

/** Two friends in a canoe, in no hurry. */
export function canoe(pen, x, z, way = 1) {
  const { cam, ctx } = pen, s = cam.f / cam.p(x, WATER, z)[2], ink = pen.at(T.night, z), P = (u, v, w = 0) => cam.p(x + u * way, WATER + v, z + w);
  for (let i = 0; i < 5; i++) pen.line([P(-3 - i, 0), P(-3.6 - i, 0)], 1.3, alpha("#f4faf0", 0.75 - i * 0.12));
  const hull = [P(-2.9, 1), P(-2.3, 0, -0.4), P(2.3, 0, -0.4), P(2.9, 1), P(1.6, 0.6, 0.4), P(-1.6, 0.6, 0.4)];
  for (const [u, col] of [[-1.3, T.brassLight], [1.1, "#8ccbcd"]]) {
    pen.line([P(u, 0.5), P(u + 0.1, 1.5)], s * 0.6, ink), pen.line([P(u, 0.5), P(u + 0.1, 1.45)], s * 0.44, col);
    const h = P(u + 0.12, 1.95);
    ctx.beginPath(), ctx.arc(h[0], h[1], s * 0.3, 0, 7), (ctx.fillStyle = ink), ctx.fill();
    pen.line([P(u + 0.9, 0, -0.8), P(u + 0.3, 1.8, -0.3)], 1.6, "#e6b27a");
  }
  pen.poly(hull, "#2f8f88"), pen.line(hull, 1.4, ink, true);
}

/** Gulls below us, over the open water. */
export function gulls(pen, list) {
  const { cam } = pen;
  for (const [x, y, z, a] of list) {
    const p = cam.p(x, y, z), s = (cam.f / p[2]) * 1.5, C = Math.cos(a), N = Math.sin(a), q = (u, v) => [p[0] + (u * C - v * N) * s, p[1] + (u * N + v * C) * s];
    const wing = [q(-1.5, -0.35), q(-0.8, -0.75), q(0, -0.18), q(0.8, -0.8), q(1.5, -0.45), q(0.75, -0.45), q(0.12, 0.2), q(-0.12, 0.2), q(-0.75, -0.42)];
    pen.poly(wing, "#fbf7e8"), pen.line(wing, 1.2, pen.at(T.night, z), true), pen.line([q(0, -0.3), q(0, 0.42)], s * 0.24, "#f1ecd3");
  }
}

/** A tug pushing its gravel barge home. */
export function barge(pen, x, z) {
  const { cam, ctx } = pen, R = rng("barge"), ink = pen.at(T.night, z), s = cam.f / cam.p(x, WATER, z)[2], P = (u, v, w = 0) => cam.p(x + u, WATER + v, z + w);
  for (let i = 0; i < 44; i++) for (const d of [-1, 1]) {
    const t = i / 44, a = P(-37 - t * 26 - R(), 0, d * (2.4 + t * 5));
    pen.line([[a[0] - s * 1.5 * (1 - t), a[1]], [a[0] + s, a[1]]], 2.6 * (1 - t) + 0.5, alpha("#f4faf0", 0.85 * (1 - t)));
  }
  const block = (u0, u1, w0, w1, v0, v1, mat, lines = 0) => smallBox(pen, x + u0, x + u1, z + w0, z + w1, WATER + v0, WATER + v1, mat, lines);
  // tug
  block(-37, -26, -3, 3, 0, 1.9, "black"), block(-37, -26, -3, 3, 1.9, 2.4, "terra");
  block(-35.5, -28, -2.1, 2.1, 2.4, 5, "terra"), block(-33, -28.6, -1.7, 1.7, 5, 8.2, "tan"), block(-35.2, -33.8, -0.8, 0.8, 5, 9, "brick");
  for (let i = 0; i < 4; i++) pen.poly([P(-32.7 + i, 6.3, -1.75), P(-31.95 + i, 6.3, -1.75), P(-31.95 + i, 7.6, -1.75), P(-32.7 + i, 7.6, -1.75)], i === 2 ? "#ffe2a0" : "#1d5e6a");
  for (let i = 0; i < 4; i++) { const p = P(-34.6 + i * 1.8, 3.8, -2.15); ctx.beginPath(), ctx.arc(p[0], p[1], s * 0.38, 0, 7), (ctx.fillStyle = "#1d5e6a"), ctx.fill(), (ctx.strokeStyle = ink), (ctx.lineWidth = 1), ctx.stroke(); }
  // barge: raked bow, a rim, three heaps
  const rim = [P(-25, 2.8, -5.2), P(13, 2.8, -5.2), P(16, 3, -4), P(16, 3, 4), P(13, 2.8, 5.2), P(-25, 2.8, 5.2)];
  const side = [P(-25, 0, -5.2), P(10.5, 0, -5.2), P(13, 2.8, -5.2), P(-25, 2.8, -5.2)];
  pen.poly([P(10.5, 0, -5.2), P(13, 0.6, -4), P(16, 3, -4), P(13, 2.8, -5.2)], "#5a4444");
  pen.poly(side, "#a85f49"), pen.line(side, 1.5, ink, true), pen.line([P(-25, 1.9, -5.22), P(12.2, 1.9, -5.22)], s * 0.16, "#d98a66");
  for (let u = -23; u < 11; u += 3.4) pen.line([P(u, 0.1, -5.22), P(u, 2.7, -5.22)], 0.8, alpha(ink, 0.6));
  pen.poly(rim, "#8b7466"), pen.line(rim, 1.5, ink, true);
  pen.poly([P(-24, 2.8, -4.3), P(12.4, 2.8, -4.3), P(12.4, 2.8, 4.3), P(-24, 2.8, 4.3)], "#3d5a60");
  for (const [u, h] of [[-17.5, 4], [-5.8, 4.7], [6, 3.7]]) {
    const l = Array.from({ length: 25 }, (_, i) => { const t = i / 24; return P(u + lerp(-6, 6, t), 2.8 + h * Math.sin(t * Math.PI) ** 0.8 * (0.94 + R() * 0.12), 0); }), foot = Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI; return P(u + 6 * Math.cos(a), 2.8, -4 * Math.sin(a)); });
    const heap = [...l, ...foot];
    pen.poly(heap, "#efd9a8"), ctx.save(), pen.path(heap), ctx.clip();
    pen.poly([P(u + 0.5, 2.8 + h * 1.2), P(u + 8, 2.8 + h), P(u + 8, 0, -5), P(u + 2, 0, -5)], alpha("#7fa9a4", 0.75));
    for (let i = 0; i < 240; i++) { const a = P(u + (R() * 2 - 1) * 6, 2.5 + R() * h, -4 * R()); ctx.fillStyle = R() < 0.5 ? alpha(T.deep, 0.5) : alpha("#fff6da", 0.8), ctx.fillRect(a[0], a[1], 1.6, 1.2); }
    ctx.restore(), pen.line(heap, 1.3, ink, true);
  }
  person(pen, x + 14.2, z - 1, WATER + 2.9, "stand"), person(pen, x - 27.2, z - 1.8, WATER + 2.4, "stand");
}
