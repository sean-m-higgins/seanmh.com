// Original ornament in three layers, after what makes Sullivan's work live:
// a fine geometric ground, sweeping ribbed stems, and leaf bursts on top.
import { MAT } from "./relief.mjs";

const TAU = Math.PI * 2;

// Overlapping circles and diagonals, very shallow. Tone more than form.
export function geometricGround(r, x0, y0, x1, y1, z, cell) {
  const rad = cell * 0.707;
  r.each(x0, y0, x1, y1, (x, y) => {
    const u = ((((x - x0) / cell) % 1) + 1) % 1 - 0.5, v = ((((y - y0) / cell) % 1) + 1) % 1 - 0.5;
    let line = 9;
    for (let q = 0; q < 4; q++) {
      const a = u - (q & 1 ? 0.5 : -0.5), b = v - (q & 2 ? 0.5 : -0.5);
      line = Math.min(line, Math.abs(Math.sqrt(a * a + b * b) * cell - rad));
    }
    const dot = Math.hypot(u, v) * cell;
    let h = Math.max(0, 1 - line / 1.1) * 1.5;
    if (dot < cell * 0.13) h = Math.max(h, 2.2 * Math.sqrt(1 - (dot / (cell * 0.13)) ** 2));
    return z + h;
  }, MAT.ground);
}

function flower(r, x, y, R, z, k) {
  for (let i = 0; i < 9; i++) r.blade(x, y, (i / 9) * TAU + 0.2, R * 1.12, R * 0.24, 0.35, z + 2 * k, z + 6 * k, 3 * k);
  for (let i = 0; i < 9; i++) r.blade(x, y, ((i + 0.5) / 9) * TAU + 0.2, R * 0.74, R * 0.2, 0.35, z + 6 * k, z + 12 * k, 3 * k);
  r.ball(x, y, R * 0.36, z + 8 * k, MAT.brass, 0.9);
  for (let i = 0; i < 10; i++) r.ball(x + Math.cos((i / 10) * TAU) * R * 0.42, y + Math.sin((i / 10) * TAU) * R * 0.42, R * 0.085, z + 9 * k, MAT.pearl);
}

// A running scroll. dir 1 grows rightwards from x0, -1 leftwards.
export function scrollBand(r, x0, yc, n, pitch, z, rand, { dir = 1, k = 1, flip = 1 } = {}) {
  const R = pitch / 2;
  for (let i = 0; i < n; i++) {
    const s = (i % 2 ? -1 : 1) * flip, cx = x0 + dir * (i + 0.5) * pitch;
    const at = (th, rr) => [cx + dir * Math.cos(th) * rr, yc + s * Math.sin(th) * rr];
    const turns = 1.8, N = 84, pts = [];
    const rad = (t) => { const a = t * turns; return a < 0.5 ? R : R * (0.36 + 0.64 * Math.exp(-(a - 0.5) * 1.9)); };
    for (let q = 0; q <= N; q++) { const t = q / N; pts.push(at(Math.PI - TAU * turns * t, rad(t))); }

    // Leaves peel off the outside and fill the inside of the coil.
    for (const [t, side, size] of [[0.07, -1, 0.46], [0.15, 1, 0.42], [0.2, -1, 0.42], [0.33, -1, 0.4], [0.42, 1, 0.42], [0.52, 1, 0.34], [0.63, 1, 0.34], [0.75, 1, 0.3], [0.88, 1, 0.26]]) {
      const q = Math.round(t * N), [ax, ay] = pts[q], [bx, by] = pts[Math.min(N, q + 1)];
      const a = Math.atan2(by - ay, bx - ax), out = Math.atan2(ay - yc, ax - cx);
      const want = side > 0 ? out : out + Math.PI;
      const diff = Math.atan2(Math.sin(want - a), Math.cos(want - a));
      r.leaf(ax, ay, a + diff * 0.5, R * size * 1.4, R * 0.105, diff * 0.7, z + 5 * k, z + 18 * k, rand);
    }
    r.stem(pts, 8.4 * k * (R / 70), 3 * k * (R / 70), z + 5 * k, 12 * k, { flutes: 3 });
    const e = pts[N];
    r.stem([e, [(e[0] + cx) / 2, (e[1] + yc) / 2], [cx, yc]], 2.6 * k, 2 * k, z + 3 * k, 6 * k);
    flower(r, cx, yc, R * 0.38, z + 4 * k, k);

    // The great bursts sit in the triangles between coils, on the open side.
    const nx = x0 + dir * (i + 1) * pitch;
    r.burst(nx - dir * R * 0.12, yc - s * R * 0.42, s > 0 ? -Math.PI / 2 : Math.PI / 2, R * 0.66, z + 9 * k, rand, { lift: 17 * k, n: 5, fan: 2.7 });
    r.burst(nx + dir * R * 0.1, yc + s * R * 0.5, s > 0 ? Math.PI / 2 : -Math.PI / 2, R * 0.5, z + 5 * k, rand, { lift: 13 * k, n: 5, fan: 2.7, pearls: 1 });
  }
}

// Half-rosette hung from a moulding: a fan of leaves inside two thin rings.
export function fanTile(r, cx, cy, R, z, rand, k = 1) {
  r.ring(cx, cy, R * 0.97, 1.8 * k, z, 3.4 * k);
  r.ring(cx, cy, R * 0.86, 0.9 * k, z, 1.8 * k);
  for (const f of [-0.92, 0.92, -0.46, 0.46, 0]) r.leaf(cx, cy, Math.PI / 2 + f * 1.45, R * (0.98 - 0.06 * Math.abs(f)), R * 0.17, -f * 0.25, z + (1 - Math.abs(f)) * 3 * k, z + (9 - 3 * Math.abs(f)) * k, rand, 3);
  for (let i = 0; i < 7; i++) r.ball(cx + Math.cos((i / 6) * Math.PI) * R * 0.25, cy + Math.sin((i / 6) * Math.PI) * R * 0.25, R * 0.06, z + 8 * k, MAT.pearl);
  r.ball(cx, cy, R * 0.2, z + 7 * k, MAT.brass);
}

// Tongue-and-dart course running round a rectangle. d0..d0+w measured outwards.
export function leafCourse(r, x0, y0, x1, y1, d0, w, z, period, k = 1) {
  const o = d0 + w;
  const nx = Math.round((x1 - x0 + 2 * d0) / period), ny = Math.round((y1 - y0 + 2 * d0) / period);
  r.each(x0 - o, y0 - o, x1 + o, y1 + o, (x, y) => {
    const dx = Math.max(x0 - x, x - x1), dy = Math.max(y0 - y, y - y1), d = Math.max(dx, dy);
    if (d < d0 || d > o) return;
    if (dx > d0 && dy > d0) {
      // corner block: a small four-petal star
      const u = (dx - d0) / w - 0.5, v = (dy - d0) / w - 0.5, a = Math.atan2(v, u), q = Math.hypot(u, v);
      const edge = 0.2 + 0.26 * Math.abs(Math.cos(2 * a));
      return z + (q < 0.13 ? 4.5 * k * Math.sqrt(1 - (q / 0.13) ** 2) + k : q < edge ? 3 * k * Math.sqrt(1 - (q / edge) ** 2) : 0);
    }
    const horizontal = dy >= dx;
    const s = horizontal ? ((x - x0 + d0) / (x1 - x0 + 2 * d0)) * nx : ((y - y0 + d0) / (y1 - y0 + 2 * d0)) * ny;
    const f = Math.abs((s % 1) - 0.5) * 2, v = (d - d0) / w;
    const half = 0.8 * Math.sqrt(Math.max(0, 1 - ((v - 0.04) / 0.94) ** 2)) * (0.62 + 0.38 * Math.sin(v * 2.6));
    if (f < half) {
      const q = f / half;
      return z + 4.2 * k * Math.sqrt(1 - q * q) - (f < 0.11 ? 1.6 * k * (1 - f / 0.11) : 0);
    }
    const dart = 1 - f;
    return z + (dart < 0.1 && v > 0.35 ? 2.6 * k * (1 - dart / 0.1) : 0);
  }, MAT.glaze);
}

// Deco figures: tall, low-waisted strokes with a groove down the middle.
const arc = (cx, cy, rx, ry, a0, a1) => Array.from({ length: 19 }, (_, i) => { const a = ((a0 + ((a1 - a0) * i) / 18) * Math.PI) / 180; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; });
const W = 0.42, h = W / 2;
const FIGURES = {
  0: [[...arc(h, h, h, h, 180, 360), ...arc(h, 1 - h, h, h, 0, 180), [0, h]]],
  1: [[[0.06, 0.16], [0.24, 0], [0.24, 1]]],
  2: [[...arc(h, h, h, h, 180, 360), [W, 0.36], [0, 1], [W, 1]]],
  3: [[[0, 0], [W, 0], [0.17, 0.38], ...arc(h, 0.69, h, 0.31, 270, 520)]],
  4: [[[0.31, 1], [0.31, 0], [0, 0.72], [W + 0.04, 0.72]]],
  5: [[[W, 0], [0.03, 0], [0.03, 0.44], ...arc(h, 0.7, h, 0.3, 245, 500)]],
  6: [[...arc(h, h, h, h, 330, 180), [0, 1 - h], ...arc(h, 1 - h, h, h, 180, 0), ...arc(h, 1 - h, h, h, 0, -180)]],
  7: [[[0, 0], [W, 0], [0.13, 1]]],
  8: [[...arc(h, 0.2, 0.175, 0.2, 90, 450)], [...arc(h, 0.7, h, 0.3, -90, 270)]],
  9: [[...arc(h, 1 - h, h, h, 150, 0), [W, h], ...arc(h, h, h, h, 0, -180), ...arc(h, h, h, h, 180, 0)]],
  P: [[[0, 1], [0, 0], [W - 0.31, 0], ...arc(W - 0.31, 0.31, 0.31, 0.31, 270, 450), [0, 0.62]]],
  H: [[[0, 0], [0, 1]], [[W, 0], [W, 1]], [[0, 0.58], [W, 0.58]]],
};

export function figureWidth(n, size) {
  return (String(n).length * (W + 0.2) - 0.2) * size;
}

export function figures(r, n, x, y, size, z, rise, mat, weight = 0.078) {
  const w = weight * size;
  [...String(n)].forEach((c, i) => {
    const ox = x + i * (W + 0.2) * size;
    for (const line of FIGURES[c]) {
      const pts = line.map(([a, b]) => [ox + a * size, y + b * size]);
      r.add(ox - w * 2, y - w * 2, ox + (W + 0.1) * size + w * 2, y + size + w * 2, (px, py) => {
        let best = 1e9;
        for (let q = 0; q < pts.length - 1; q++) {
          const ax = pts[q][0], ay = pts[q][1], dx = pts[q + 1][0] - ax, dy = pts[q + 1][1] - ay, L = dx * dx + dy * dy;
          if (!L) continue;
          let u = ((px - ax) * dx + (py - ay) * dy) / L;
          u = u < 0 ? 0 : u > 1 ? 1 : u;
          best = Math.min(best, (px - ax - u * dx) ** 2 + (py - ay - u * dy) ** 2);
        }
        const v = Math.sqrt(best) / w;
        if (v >= 1 || (mat === MAT.paint && v < 0.17)) return;
        return z + rise * (v > 0.72 ? (1 - v) / 0.28 : v < 0.2 ? 0.62 + v * 1.9 : 1);
      }, mat);
    }
  });
}
