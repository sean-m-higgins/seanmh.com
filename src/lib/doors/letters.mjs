import { poly } from "./scene.mjs";

// Letters drawn for this door. A is a parabolic arch, R a full round bowl on a
// low waist, all in one heavy stroke with a twin engraved line inside it.
// Each returns { d, inline } for a box (x, y, w, h) and stroke s.
const arch = (x, y, w, h, p = 2.1, n = 40) =>
  Array.from({ length: 2 * n + 1 }, (_, i) => {
    const u = (i - n) / n, e = Math.sign(u) * Math.pow(Math.abs(u), 0.62);
    return [x + w / 2 + (e * w) / 2, y + h * Math.pow(Math.abs(e), p)];
  });

export function A(x, y, w, h, s) {
  // straight legs, then an arch that closes to a blunt point
  const spring = h * 0.62, i = s / 2, bar = y + h * 0.7;
  const outer = [[x, y + h], ...arch(x, y, w, spring), [x + w, y + h], [x + w - s, y + h], [x + w - s, bar + s * 0.72], [x + s, bar + s * 0.72], [x + s, y + h]];
  const top = y + s * 1.12, inner = [[x + s, bar], ...arch(x + s, top, w - 2 * s, spring - s * 0.95), [x + w - s, bar]];
  return { d: poly(outer) + poly(inner), inline: poly([[x + i, y + h - i * 0.8], ...arch(x + i, y + s * 0.56, w - s, spring - s * 0.45), [x + w - i, y + h - i * 0.8]], false) };
}
export function I(x, y, _w, h, s) {
  const i = s / 2;
  return { d: poly([[x, y], [x + s, y], [x + s, y + h], [x, y + h]]), inline: `M${x + i},${y + i * 0.8}V${y + h - i * 0.8}` };
}
export function R(x, y, w, h, s) {
  // the bowl is round when there is room, elliptical when the letter is narrow
  const b = h * 0.62, ry = b / 2, q = s * 0.88, i = s / 2, rx = Math.min(ry, w - s * 1.25), X = x + w - rx;
  const ix = rx - s * 0.96, iy = ry - q, mx = rx - i, my = ry - q / 2, leg = Math.max(X - rx * 0.1, x + s + 2);
  return {
    d: `M${x},${y}H${X}A${rx},${ry} 0 0 1 ${X + rx * 0.5},${y + ry + ry * 0.866}L${x + w},${y + h}H${x + w - s * 1.12}L${leg},${y + b}H${x + s}V${y + h}H${x}Z`
      + `M${x + s},${y + q}V${y + b - q}H${X}A${ix},${iy} 0 0 0 ${X},${y + q}Z`,
    inline: `M${x + i},${y + h - i * 0.8}V${y + q / 2}H${X}A${mx},${my} 0 0 1 ${X},${y + b - q / 2}H${x + s}M${(leg + X + rx * 0.5) / 2 + i * 0.25},${y + b + i * 0.3}L${x + w - s * 0.62},${y + h - i * 0.8}`,
  };
}
export function T(x, y, w, h, s) {
  const c = x + w / 2, q = s * 0.92, i = s / 2;
  return {
    d: `M${x},${y}H${x + w}V${y + q}H${c + i}V${y + h}H${c - i}V${y + q}H${x}Z`,
    inline: `M${x + i * 0.8},${y + q / 2}H${x + w - i * 0.8}M${c},${y + q / 2}V${y + h - i * 0.8}`,
  };
}

/** Sets a word centred on cx. Returns the glyphs and the half width. */
export function word(text, cx, y, h, { w, s, gap }) {
  const G = { A: [A, w], I: [I, s], R: [R, w * 0.94], T: [T, w * 0.98] };
  const total = [...text].reduce((t, ch) => t + G[ch][1], 0) + gap * (text.length - 1);
  let x = cx - total / 2;
  const glyphs = [...text].map((ch) => {
    const g = G[ch][0](x, y, G[ch][1], h, s);
    x += G[ch][1] + gap;
    return g;
  });
  return { glyphs, half: total / 2 };
}
