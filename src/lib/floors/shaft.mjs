// What slides past between floors: slab edge, riveted steel, rails and ropes.
import { MAT, Relief, profile, rng } from "./relief.mjs";
import { figureWidth, figures } from "./ornament.mjs";

const FACE = 100;

export const SHAFTS = {
  desk: { w: 2000, h: 660, D: 2000, k: 1, rail: 500, column: 640, shade: [230, 610], ropes: [262, 280, 298, 316], governor: -372 },
  phone: { w: 768, h: 560, D: 950, k: 0.62, rail: 150, column: 330, shade: [60, 160], ropes: [92, 102, 112], governor: -122 },
};

// The wall is the same everywhere; only the stencil on it differs, so the page
// lays a number (floor) over one wall without (no floor).
export const stencil = (kind) => {
  const { w, h, k } = SHAFTS[kind], size = 190 * k, half = figureWidth(12, size) / 2 + 30 * k;
  return [w / 2 - half, h * 0.535 - size / 2 + 8 * k, half * 2, size + 52 * k];
};

export function buildShaft(kind, floor, scale) {
  const sc = SHAFTS[kind], { w, h, D, k } = sc, cx = w / 2, cy = h / 2;
  const r = new Relief(w, h, scale), rand = rng(11 * 31 + 5);
  const face = FACE * k, near = (face + 8 * k) / D, top = cy * near, bottom = h - top;
  const rivet = (x, y, z, R = 4.2) => r.ball(x, y, R * k, z, MAT.steel, 0.75);

  // glazed brick at the back of the shaft
  const bw = 58 * k, bh = 20 * k;
  const tones = Array.from({ length: 997 }, () => rand());
  r.each(0, 0, w, h, (x, y, _, i) => {
    const row = Math.floor(y / bh), sx = x / bw + (row % 2) * 0.5, col = Math.floor(sx);
    const u = (sx - col) * bw, v = y - row * bh, d = Math.min(u, bw - u, v, bh - v);
    const t = tones[(row * 37 + col * 101 + 9970) % 997];
    r.tone[i] = 60 + t * 135;
    r.m[i] = d < 1.1 * k ? MAT.mortar : MAT.brick;
    return d < 1.1 * k ? 2 * k : 4 * k + Math.min(1.6, (d - 1.1 * k) * 0.7) + t * 1.4 * k + (u / bw) * (t - 0.5) * 1.6 * k;
  });

  // the floor number, stencilled on the brick and worn
  if (floor) {
  const size = 190 * k, fw = figureWidth(floor, size), fx = cx - fw / 2, fy = h * 0.535 - size / 2 + 34 * k;
  const before = r.z.slice(), mats = r.m.slice();
  figures(r, floor, fx, fy, size, 0, 60 * k, MAT.paint, 0.115);
  r.each(fx - size * 0.3, fy - size * 0.3, fx + fw + size * 0.3, fy + size * 1.3, (x, y, _, i) => {
    if (r.m[i] !== MAT.paint) return;
    const bridge = Math.abs(y - fy - size * 0.3) < 3.2 * k || Math.abs(y - fy - size * 0.74) < 3.2 * k;
    const n = Math.sin(x * 0.9 / k + Math.sin(y * 0.7 / k) * 2) * Math.sin(y * 1.1 / k + Math.sin(x * 0.31 / k) * 3);
    if (bridge || mats[i] === MAT.mortar || n > 0.93) r.m[i] = mats[i];
    return before[i];
  });
  }

  // a riveted plate girder
  const girder = (y, gh) => {
    const z = 44 * k, fl = 17 * k;
    r.box(0, y, w, y + gh, z, MAT.steel);
    for (const a of [y, y + gh - fl]) r.box(0, a, w, a + fl, z + 9 * k, MAT.steel, 1.6 * k);
    for (const a of [y - 5 * k, y + gh]) r.box(0, a, w, a + 5 * k, z + 34 * k, MAT.steel, 1.2 * k);
    const step = 20 * k;
    for (let x = cx % step; x < w; x += step) for (const a of [y + fl / 2, y + gh - fl / 2]) rivet(x, a, z + 8 * k);
    const bay = 180 * k;
    for (let x = (cx - bay / 2) % bay; x < w; x += bay) {
      r.box(x - 14 * k, y + fl, x + 14 * k, y + gh - fl, z + 7 * k, MAT.steel, 1.4 * k);
      r.box(x - 2.5 * k, y, x + 2.5 * k, y + gh, z + 26 * k, MAT.steel, 1 * k);
      for (let a = y + fl + 9 * k; a < y + gh - fl; a += 17 * k) for (const s of [-8.5, 8.5]) rivet(x + s * k, a, z + 6 * k, 3.4);
    }
  };

  // slab edge: a flat arch of hollow clay tile under a bed of cinder fill
  const c0 = top + 34 * k, slab = 76 * k;
  r.box(0, c0, w, c0 + slab, 30 * k, MAT.clay);
  r.box(0, c0, w, c0 + 20 * k, 40 * k, MAT.shade, 1.5 * k);
  r.each(0, c0, w, c0 + 20 * k, (x, y, z) => z - Math.max(0, Math.sin(x * 1.7 / k) * Math.sin(y * 2.3 / k + x * 0.4 / k)) * 1.6 * k);
  const span = 176 * k;
  for (let b = -Math.ceil(cx / span) - 1; b * span < cx + span; b++) {
    const mid = cx + b * span;
    for (let i = -2; i <= 2; i++) {
      const y0 = c0 + 21 * k, y1 = c0 + slab - 1, tw = span / 5, lean = i * 1.8 * k;
      const t = rand();
      r.each(mid + i * tw - tw, y0, mid + i * tw + tw, y1, (x, y, _, idx) => {
        const s = (y - y0) / (y1 - y0) - 0.5, u = x - (mid + i * tw + lean * s * 2), half = tw / 2 - 1 * k;
        if (Math.abs(u) > half) return;
        r.tone[idx] = 70 + t * 130;
        const e = Math.min(half - Math.abs(u), y - y0, y1 - y);
        const cell = Math.min(Math.abs(u) - 2 * k, half - 3.6 * k - Math.abs(u), Math.abs(s) * (y1 - y0) - 2 * k, (0.5 - Math.abs(s)) * (y1 - y0) - 4 * k);
        return cell > 0 ? 8 * k : 34 * k + Math.min(2, e);
      }, MAT.clay);
    }
  }
  girder(c0 + slab + 7 * k, 104 * k);
  girder(bottom - 34 * k - 66 * k, 58 * k);

  // laced columns, two channels tied with flat bars
  for (const s of [-1, 1]) {
    const x = cx + s * sc.column, half = 48 * k, z = 58 * k;
    for (const e of [-1, 1]) {
      r.box(x + e * half - 13 * k, 0, x + e * half + 13 * k, h, z + 10 * k, MAT.steel, 1.6 * k);
      r.box(x + e * half - 3 * k + e * 10 * k, 0, x + e * half + 3 * k + e * 10 * k, h, z + 22 * k, MAT.steel, 1.2 * k);
    }
    const p = 66 * k;
    for (let y = -p; y < h; y += p) for (const d of [1, -1]) {
      const [x0, y0, x1, y1] = [x - d * half, y, x + d * half, y + p], L = Math.hypot(x1 - x0, y1 - y0);
      r.add(x - half, y - 6 * k, x + half, y + p + 6 * k, (px, py) => {
        const off = Math.abs((px - x0) * (y1 - y0) - (py - y0) * (x1 - x0)) / L;
        return off < 6 * k ? z + (d > 0 ? 13 : 16) * k : undefined;
      }, MAT.steel);
      rivet(x - half, y, z + 16 * k); rivet(x + half, y, z + 16 * k);
    }
  }

  // guide rails: a planed brass-bright head on a dark web, clipped to brackets
  for (const s of [-1, 1]) {
    const x = cx + s * sc.rail;
    for (const y of [h * 0.44, h * 0.44 + 210 * k]) {
      r.box(x - 40 * k, y - 15 * k, x + 40 * k, y + 15 * k, 62 * k, MAT.steel, 2 * k);
      for (const a of [-29, 29]) { r.box(x + (a - 6) * k, y - 6 * k, x + (a + 6) * k, y + 6 * k, 69 * k, MAT.brass, 2 * k); }
    }
    r.box(x - 19 * k, 0, x + 19 * k, h, 66 * k, MAT.steel, 2 * k);
    r.box(x - 6.5 * k, 0, x + 6.5 * k, h, 96 * k, MAT.bronze, 1.6 * k);
  }

  // terracotta courses that close the floor above and open the one below
  const course = (y, flip) => {
    r.box(0, flip ? y : 0, w, flip ? h : y, face + 2 * k, MAT.glaze);
    const y0 = flip ? y : y - 26 * k;
    r.box(0, y0, w, y0 + 26 * k, face - 2 * k, MAT.ground);
    r.runX(0, w, y0, profile([[5 * k, face, face + 8 * k, "torus"], [16 * k, face - 3 * k, face - 3 * k], [5 * k, face, face + 8 * k, "torus"]]), MAT.glaze);
    for (let x = cx % (17 * k); x < w; x += 17 * k) r.ball(x, y0 + 13 * k, 5 * k, face - 4 * k, MAT.glaze);
    for (let x = (cx - 59 * k) % (118 * k); x < w; x += 118 * k) r.groove(x, flip ? y0 + 26 * k : 0, x + 1.3 * k, flip ? h : y0, 1.8 * k);
  };
  course(top + 34 * k, false);
  course(bottom - 34 * k, true);

  const cyl = [...sc.ropes, sc.governor].map((x, i, a) => ({ x: cx + x, z: 87 * k, r: (i === a.length - 1 ? 2.6 : 4.4) * k, mat: MAT.bronze, color: [0.42, 0.36, 0.25] }));
  return { relief: r, opts: { D, cx, cy, cyl, shade: sc.shade.map((v) => cx + v) } };
}
