// Two pieces that only the ride needs, in the same clay and light: the
// counterweight that passes the car in the shaft, and the canopy at the foot of
// the tower, whose lower edge lifts off the skyline.
import { fanTile, geometricGround } from "./ornament.mjs";
import { MAT, Relief, profile, rng } from "./relief.mjs";
import { SHAFTS } from "./shaft.mjs";

const FACE = 100;
/** Width and height of the counterweight in units, before k, and the middle of the ropes it hangs on. */
export const WEIGHT = { desk: { w: 104, h: 366, x: 289 }, phone: { w: 94, h: 366, x: 102 } };

/** Where it shows when it hangs in the middle of a shaft: x, y, w, h in units. */
export function weightRect(kind) {
  const { w: W, h: H, D, k } = SHAFTS[kind], { w, h, x } = WEIGHT[kind], f = D / (D - 96 * k);
  return [W / 2 + (x - (w * k) / 2) * f, H / 2 - (h * k * f) / 2, w * k * f, h * k * f];
}

/** Hangs it in a shaft; returns where it shows. */
export function hangWeight(r, kind) {
  const { w: W, h: H, k } = SHAFTS[kind], c = WEIGHT[kind], w = c.w * k, h = c.h * k;
  const x = W / 2 + c.x - w / 2, y = H / 2 - h / 2, z = 96 * k, rand = rng(7), end = 40 * k, side = 11 * k;
  r.box(x, y, x + w, y + h, z - 16 * k, MAT.steel);
  // cast-iron weights, stacked loose between the channels
  const n = 11, step = (h - 2 * end) / n;
  for (let i = 0; i < n; i++) {
    const a = y + end + i * step, off = (rand() - 0.5) * 1.6 * k;
    r.box(x + side, a + 0.8 * k, x + w - side, a + step - 0.8 * k, z - 5 * k + off, MAT.clay, 2.2 * k);
    r.tint(x + side, a, x + w - side, a + step, rand() * 0.9 - 0.45);
    r.box(x + w / 2 - 13 * k, a + step / 2 - 2.4 * k, x + w / 2 + 13 * k, a + step / 2 + 2.4 * k, z - 11 * k, MAT.clay);
  }
  for (const a of [x, x + w - side]) {
    r.box(a, y, a + side, y + h, z, MAT.steel, 1.6 * k);
    for (let b = y + 12 * k; b < y + h; b += 24 * k) r.ball(a + side / 2, b, 2.6 * k, z, MAT.steel, 0.8);
  }
  for (const a of [y, y + h - end]) {
    r.box(x, a, x + w, a + end, z + 3 * k, MAT.steel, 2 * k);
    for (const u of [0.12, 0.3, 0.7, 0.88]) for (const v of [0.24, 0.76]) r.ball(x + w * u, a + end * v, 3 * k, z + 2 * k, MAT.brass, 0.7);
  }
  // sockets for the four ropes
  for (const u of kind === "desk" ? [262, 280, 298, 316] : [92, 102, 112]) {
    const a = W / 2 + u;
    r.box(a - 5.5 * k, y, a + 5.5 * k, y + 17 * k, z + 11 * k, MAT.brass, 2 * k);
  }
  return weightRect(kind);
}

export const CANOPY = {
  desk: { w: 2000, h: 176, D: 2000, k: 1, fan: 125, shade: [610, 575] },
  phone: { w: 768, h: 122, D: 950, k: 0.62, fan: 768 / 9, shade: [160, 150] },
};

export function buildCanopy(kind, scale) {
  const { w, h, D, k, fan, shade } = CANOPY[kind], r = new Relief(w, h, scale), rand = rng(77), face = FACE * k, cx = w / 2;
  r.box(0, 0, w, h, face - 40 * k, MAT.pane);
  const y1 = 24 * k, y2 = 84 * k, z0 = face - 12 * k;
  r.box(0, 0, w, y2 + 8 * k, face, MAT.glaze);
  // a band of lamps between two mouldings
  r.box(0, y1, w, y2 - 14 * k, face - 14 * k, MAT.ground);
  geometricGround(r, 0, y1, w, y2 - 14 * k, face - 14 * k, 11 * k);
  r.runX(0, w, y1 - 9 * k, profile([[3 * k, face + 2 * k, face + 6 * k], [6 * k, face + 4 * k, face + 14 * k, "torus"], [3 * k, face, face - 12 * k, "cavetto"]]), MAT.glaze);
  const n = Math.ceil(w / fan / 2) + 1;
  for (let i = -n * 3; i <= n * 3; i++) {
    const x = cx + (i * fan) / 3, y = (y1 + y2 - 14 * k) / 2;
    r.ring(x, y, 12.5 * k, 2.4 * k, face - 14 * k, 6 * k, MAT.brass);
    r.ball(x, y, 9.5 * k, face - 13 * k, MAT.pearl);
  }
  // the fringe: one half rosette beside another, and nothing behind them
  for (let i = -n; i <= n; i++) {
    const x = cx + i * fan, R = fan / 2 - 1.5 * k;
    r.each(x - R, y2, x + R, y2 + R, (px, py) => (Math.hypot(px - x, py - y2) < R ? z0 - 8 * k : undefined), MAT.ground);
    fanTile(r, x, y2 - 1 * k, R / 0.985, z0 - 8 * k, rand, k);
    r.ball(x + fan / 2, y2 + 9 * k, 6.5 * k, z0 - 4 * k, MAT.pearl);
    r.ball(x + fan / 2, y2 + 20 * k, 4.4 * k, z0 - 4 * k, MAT.pearl);
  }
  r.runX(0, w, y2 - 14 * k, profile([[3 * k, face, face + 8 * k, "ovolo"], [8 * k, face + 14 * k, face + 14 * k], [2 * k, face + 14 * k, face + 18 * k], [5 * k, face + 16 * k, face + 24 * k, "torus"], [4 * k, face + 12 * k, face + 2 * k, "cavetto"]]), MAT.glaze);
  r.each(0, y2 - 1 * k, w, y2 + 4 * k, (x, y, z) => z, MAT.brass);
  return { relief: r, opts: { D, cx, cy: h * 0.3, shade: shade.map((v) => cx + v) } };
}
