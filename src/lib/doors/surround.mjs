import { SUN, fan } from "./compose.mjs";
import { C, Scene, poly, rect, arc, at } from "./scene.mjs";

// The stepped marble wall, the brass sill and the plate of the big dial.
// L lintel height, T threshold depth, X half width of the wall, R dial radius,
// steps: [marble width, level] from the opening outward.
export const SURROUND = {
  wide: { L: 222, T: 38, X: 1300, R: 194, steps: [[18, 40], [24, 95]] },
  tall: { L: 222, T: 38, X: 760, R: 190, steps: [[13, 40], [17, 95]] },
  phone: { L: 215, T: 40, X: 360, R: 166, steps: [[7, 40]] },
};

const half = (r, y = 0) => poly([...arc(0, y, r, Math.PI, 2 * Math.PI, 90)]);

export function surround({ W, H, sun, rays }, { L, T, X, R, steps }) {
  const s = new Scene();
  const frame = (o) => poly([[-W - o, H + T], [-W - o, -o], [W + o, -o], [W + o, H + T]]);
  s.stone(rect(-X, -L, 2 * X, L + H + T), 190);
  // slab joints, matched left and right
  for (const g of [-1, 1]) s.engrave({ d: `M${g * (W + 190)},${-L}V${H + T}`, w: 1.2 });
  let o = steps.reduce((t, [w]) => t + w + 4, 5);
  for (const [w, level] of steps.slice().reverse()) {
    s.metal(frame(o));
    s.stone(frame(o - 4), level);
    o -= w + 4;
  }
  s.metal(frame(o));
  s.level = 0;
  s.cell(rect(-W, 0, 2 * W, H + T), C.night, { w: 0 });
  // joints either side of the dial's own slab
  for (const g of [-1, 1]) s.engrave({ d: `M${g * (R + 28.5)},${-L}V-6`, w: 1.4 });
  dialPlate(s, { R, sun, rays });
  // sill: grooved, so shoes and trolleys find it
  s.metal(rect(-X, H, 2 * X, T));
  let d = "";
  for (let y = H + 8; y < H + T - 5; y += 4.6) d += `M${-X},${y}h${2 * X}`;
  s.engrave({ d, w: 2 });
  return s;
}

export function dialPlate(s, { R, sun, rays }) {
  const y = sun, step = Math.PI / rays;
  // stepped arch behind the dial
  s.level = 150;
  s.metal(half(R + 9, y) + rect(-R - 9, y - 1, 2 * R + 18, 8));
  s.stone(half(R + 6, y), 70);
  s.level = 110;
  s.metal(half(R, y));
  s.cell(half(R - 9, y), { c: [0, y], R, r: [[0, "#1f7a86"], [0.6, "#0f4752"], [1, "#0a2c36"]] }, { w: 0 });
  // engine turning under the numerals
  let d = "";
  for (let i = 1; i < rays * 6; i++) d += poly([at(0, y, R * 0.5, -(i * step) / 6), at(0, y, R - 9, -(i * step) / 6)], false);
  s.engrave({ d, w: 0.9 });
  s.line(poly(arc(0, y, R - 14, Math.PI, 2 * Math.PI), false), 1.3);
  // the upper half of the sun, on the same rays as the doors
  fan(s, y, R * SUN, rays, -1);
  s.metal(rect(-R - 9, y + 1.5, 2 * R + 18, 9.5));
}
