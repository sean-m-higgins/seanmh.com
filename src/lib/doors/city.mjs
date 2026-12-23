import { C, poly, rect, circle, arc, rng } from "./scene.mjs";

// Towers for the door. Each takes the scene, a centre x (0 is the seam), its
// width, its top and its foot. Tones are [lit strip, strip, shade strip], and
// every strip pales toward the lake, where the haze is.
export const TONE = {
  far: ["#cbeae8", "#b4e0e0", "#97d4d6"],
  mid: [["#7cc6cb", "#a5dcdc"], ["#5fb3ba", "#93d3d5"], ["#449ca5", "#7cc6cb"]],
  near: [["#2f8b96", "#74c2c7"], ["#1f717d", "#58adb5"], ["#145563", "#3c929c"]],
  front: [["#1d6b78", "#4aa3ac"], ["#125060", "#328792"], ["#0b3a48", "#216b77"]],
};
const HAZE = 470;
const foil = rng(1929);
const shadeOf = (t, y) => (typeof t === "string" ? t : [t[0], t[1], y, HAZE]);

/** Lit windows: gold foil laid under the enamel. */
function windows(s, x, w, top, base, bays, row = 9, odds = 0.3) {
  odds *= 0.75;
  const bw = w / bays;
  let d = "";
  for (let y = top + 7; y < base - 30; y += row)
    for (let i = 0; i < bays; i++) if (foil() < odds) d += rect(x - w / 2 + (i + 0.5) * bw - bw * 0.15, y, bw * 0.3, row * 0.55);
  if (d) s.tint(d, "#f3d9a0");
}

/** A shaft filled with vertical strips; brass piers between them. */
export function shaft(s, x, w, top, base, tone, { bays = 3, pier = 1.2, edge = 2, sills = 0, lit = 0 } = {}) {
  s.cell(rect(x - w / 2, top, w, base - top), shadeOf(tone[1], top), { w: 0 });
  const bw = w / bays;
  for (let i = 0; i < bays; i++) {
    const bx = x - w / 2 + i * bw;
    s.tint(rect(bx, top, bw + 0.3, base - top), shadeOf(tone[i < bays * 0.3 ? 0 : i >= bays * 0.7 ? 2 : 1], top));
  }
  if (lit) windows(s, x, w, top, base, bays, 9, lit);
  if (sills) {
    let d = "";
    for (let y = top + sills; y < base; y += sills) d += `M${x - w / 2},${y}h${w}`;
    s.engrave({ d, w: Math.min(1.8, sills * 0.35) });
  }
  // every other pier is stouter
  for (let i = 1; i < bays; i++) s.line(`M${x - w / 2 + i * bw},${top}V${base}`, i % 2 ? pier : pier * 1.5, { cap: "butt" });
  s.line(rect(x - w / 2, top, w, base - top), edge);
}

/** A parapet: bevelled bar, fluted when it is tall enough. */
const cap = (s, x, w, y, h) => {
  s.metal(rect(x - w / 2, y, w, h));
  if (h < 7) return;
  let d = "";
  for (let i = 1; i < Math.round(w / 4); i++) d += `M${x - w / 2 + (i * w) / Math.round(w / 4)},${y + 2}V${y + h - 1.5}`;
  s.engrave({ d, w: 1.3 });
};

/** Tiers from the bottom up: [width, top]. */
export function setback(s, x, tiers, base, tone, o = {}) {
  tiers.forEach(([w, top], i) => {
    const foot = i ? tiers[i - 1][1] : base;
    shaft(s, x, w, top, foot, tone, { bays: Math.max(1, Math.round(w / (o.bay ?? 12))) | 1, sills: o.sills, pier: o.pier, edge: o.edge, lit: o.lit });
    cap(s, x, w + 3, top - 1.5, o.cap ?? 4);
  });
}

export function trade(s, x, w, top, base, tone) {
  const H = base - top;
  const y = (f) => base - H * f;
  // low wings, then the tall block, then the pyramid roof
  setback(s, x, [[w, y(0.34)], [w * 0.8, y(0.46)], [w * 0.62, y(0.7)], [w * 0.46, y(0.79)]], base, tone, { bay: w / 15, sills: 6, cap: 9, edge: 2.4, lit: 0.26 });
  // corner blocks beside the roof
  for (const k of [-1, 1]) shaft(s, x + k * w * 0.265, w * 0.09, y(0.745), y(0.7), tone, { bays: 1 });
  const r = w * 0.2, b = y(0.79), t = y(0.925);
  for (const k of [-1, 1]) {
    s.metal(poly([[x + k * 1.2, b - 3], [x + k * r, b - 3], [x + k * r * 0.24, t], [x + k * 1.2, t]]));
    for (let j = 1; j < 5; j++) s.engrave({ d: poly([[x + k * (r * j) / 5, b - 4], [x + k * (r * 0.24 * j) / 5, t + 2]], false), w: 1 });
  }
  s.metal(poly([[x - w * 0.045, t + 1], [x - w * 0.03, t - H * 0.022], [x + w * 0.03, t - H * 0.022], [x + w * 0.045, t + 1]]));
  s.solid(poly([[x - w * 0.016, t - H * 0.022], [x, top], [x + w * 0.016, t - H * 0.022]]));
}

export function hancock(s, x, w, top, base, tone) {
  const H = base - top, tw = w * 0.31, bw = w * 0.5, y0 = top + H * 0.17;
  const at = (y) => tw + ((bw - tw) * (y - y0)) / (base - y0);
  for (const k of [-0.45, 0.45]) s.solid(poly([[x + k * tw - 2, y0], [x + k * tw - 0.7, top], [x + k * tw + 0.7, top], [x + k * tw + 2, y0]]));
  const quad = (a, b) => poly([[x + a * tw, y0], [x + b * tw, y0], [x + b * bw, base], [x + a * bw, base]]);
  let d = "";
  for (let y = y0 + 5; y < base; y += 5.5) d += `M${x - bw},${y}h${bw * 2}`;
  s.cell(quad(-1, 1), shadeOf(tone[1], y0), { w: 0, cut: { d, w: 1.5 } });
  s.tint(quad(-1, -0.33), shadeOf(tone[0], y0));
  s.tint(quad(0.33, 1), shadeOf(tone[2], y0));
  for (const f of [-0.33, 0.33]) s.line(poly([[x + f * tw, y0], [x + f * bw, base]], false), 1);
  // the X braces get taller toward the ground, as on the real tower
  const n = 5, ys = [y0 + 9];
  let u = 0;
  const wt = Array.from({ length: n }, (_, i) => 1 + i * 0.14), sum = wt.reduce((a, b) => a + b);
  for (const v of wt) ys.push(y0 + 9 + ((base - y0 - 9) * (u += v)) / sum);
  for (let i = 0; i < n; i++) {
    const [a, b] = [ys[i], ys[i + 1]];
    s.line(poly([[x - at(a), a], [x + at(b), b]], false), 2.6);
    s.line(poly([[x + at(a), a], [x - at(b), b]], false), 2.6);
    s.line(poly([[x - at(a), a], [x + at(a), a]], false), 2.2);
  }
  s.line(quad(-1, 1), 2.8);
  s.metal(poly([[x - tw - 1, y0 - 2], [x + tw + 1, y0 - 2], [x + tw + 1.6, y0 + 7], [x - tw - 1.6, y0 + 7]]));
}

export function willis(s, x, w, top, base, tone) {
  const H = base - top, y0 = top + H * 0.17, y = (f) => base - (base - y0) * f, c = w / 3;
  for (const k of [-0.3, 0.3]) s.solid(poly([[x + k * c - 2, y0], [x + k * c - 0.7, top], [x + k * c + 0.7, top], [x + k * c + 2, y0]]));
  // bundled tubes stop at different heights
  const tube = (i, f, t) => {
    shaft(s, x + (i - 1) * c, c, y(f), base, t, { bays: 3, pier: 1, edge: 2.4, sills: 6, lit: 0.22 });
    for (const g of [0.995, 0.66, 0.34]) if (g <= f + 0.01) cap(s, x + (i - 1) * c, c, y(g), 7);
    cap(s, x + (i - 1) * c, c + 1, y(f) - 2, 5);
  };
  tube(0, 0.66, tone);
  tube(2, 0.83, [tone[1], tone[2], tone[2]]);
  tube(1, 1, tone);
}

export function marina(s, x, w, top, base, tone) {
  const r = w * 0.235;
  for (const [k, dy] of [[-1, 0], [1, 14]]) {
    const cx = x + k * w * 0.26, t = top + dy, step = 11;
    s.solid(rect(cx - 1, t - 26, 2, 14));
    shaft(s, cx, r * 0.8, t - 12, t, tone, { bays: 1 });
    const L = [], R = [];
    for (let y = t; y < base; y += step) {
      L.push(...arc(cx - r + 1, y + step / 2, step / 2, -Math.PI / 2, -Math.PI * 1.5, 5));
      R.push(...arc(cx + r - 1, y + step / 2, step / 2, -Math.PI / 2, Math.PI / 2, 5));
    }
    s.cell(poly([...L, ...R.reverse()]), shadeOf(tone[1], t), { w: 2 });
    s.tint(rect(cx - r + 1, t, r * 0.55, base - t), shadeOf(tone[0], t));
    s.tint(rect(cx + r * 0.45, t, r * 0.55, base - t), shadeOf(tone[2], t));
    windows(s, cx, r * 1.7, t - 5, base, 5, step, 0.3);
    for (let y = t + step; y < base; y += step) s.line(`M${cx - r},${y}Q${cx},${y + 5} ${cx + r},${y}`, 1.3);
  }
}

export function wrigley(s, x, w, top, base, tone) {
  const H = base - top, y = (f) => base - H * f;
  setback(s, x, [[w, y(0.42)], [w * 0.52, y(0.72)], [w * 0.36, y(0.84)], [w * 0.2, y(0.92)]], base, tone, { bay: 9, sills: 6, lit: 0.25 });
  const cy = y(0.64);
  s.metal(circle(x, cy, w * 0.17));
  s.cell(circle(x, cy, w * 0.125), C.cream, { w: 1.2 });
  s.line(poly([[x, cy - w * 0.09], [x, cy], [x + w * 0.06, cy + w * 0.03]], false), 1.6);
  s.solid(poly([[x - w * 0.06, y(0.92)], [x, top], [x + w * 0.06, y(0.92)]]));
}

export function tribune(s, x, w, top, base, tone) {
  const H = base - top, y = (f) => base - H * f;
  setback(s, x, [[w, y(0.36)], [w * 0.68, y(0.76)]], base, tone, { bay: 8, sills: 6, lit: 0.25, cap: 5 });
  // flying buttresses around the crown
  shaft(s, x, w * 0.34, y(0.94), y(0.77), tone, { bays: 3, pier: 1.2 });
  for (const k of [-1, 1]) {
    s.solid(poly([[x + k * w * 0.34 - 2, y(0.76)], [x + k * w * 0.34 - 1.4, y(0.86)], [x + k * w * 0.34, y(0.89)], [x + k * w * 0.34 + 1.4, y(0.86)], [x + k * w * 0.34 + 2, y(0.76)]]));
    s.line(`M${x + k * w * 0.34},${y(0.84)}Q${x + k * w * 0.22},${y(0.86)} ${x + k * w * 0.17},${y(0.915)}`, 2);
    s.line(`M${x + k * w * 0.34},${y(0.79)}Q${x + k * w * 0.22},${y(0.8)} ${x + k * w * 0.17},${y(0.85)}`, 1.6);
  }
  for (const k of [-1, -0.33, 0.33, 1]) s.solid(poly([[x + k * w * 0.16 - 2, y(0.93)], [x + k * w * 0.16, k * k < 0.5 ? top : y(0.975)], [x + k * w * 0.16 + 2, y(0.93)]]));
}

export function carbide(s, x, w, top, base, tone) {
  const H = base - top, y = (f) => base - H * f;
  setback(s, x, [[w, y(0.45)], [w * 0.74, y(0.72)], [w * 0.4, y(0.82)]], base, tone, { bay: 8, sills: 6, lit: 0.25, cap: 5 });
  // the gilded top
  const a = w * 0.15;
  s.metal(poly([[x - a, y(0.82)], [x - a, y(0.93)], [x - a * 0.65, y(0.95)], [x - a * 0.65, y(0.972)], [x + a * 0.65, y(0.972)], [x + a * 0.65, y(0.95)], [x + a, y(0.93)], [x + a, y(0.82)]]));
  for (const k of [-0.45, 0, 0.45]) s.engrave({ d: `M${x + k * a},${y(0.835)}V${y(0.925)}`, w: 1.4 });
  s.solid(poly([[x - 1.8, y(0.97)], [x, top], [x + 1.8, y(0.97)]]));
}

export function crain(s, x, w, top, base, tone) {
  // the sliced diamond roof
  const cut = top + (base - top) * 0.3, L = x - w / 2, R = x + w / 2;
  let d = "";
  for (let y = top; y < base; y += 6) d += `M${L},${y}h${w}`;
  s.cell(poly([[L, base], [L, cut], [x, top], [x, base]]), shadeOf(tone[0], cut), { w: 2.2, cut: { d, w: 1.5 } });
  s.cell(poly([[x, base], [x, top], [R, cut], [R, base]]), shadeOf(tone[2], cut), { w: 2.2, cut: { d, w: 1.5 } });
  s.cell(poly([[x, top], [R, cut], [x, cut + (cut - top) * 0.9], [L, cut]]), C.mist, { w: 2.4 });
  for (let f = 1 / 6; f < 0.99; f += 1 / 6)
    s.line(poly([[x - (w / 2) * f, top + (cut - top) * f], [x + (w / 2) * (1 - f), cut + (cut - top) * 0.9 * f]], false), 0.9);
}

export function palmolive(s, x, w, top, base, tone) {
  const H = base - top, y = (f) => base - H * f;
  setback(s, x, [[w, y(0.4)], [w * 0.8, y(0.56)], [w * 0.6, y(0.7)], [w * 0.4, y(0.82)]], base, tone, { bay: 8, sills: 6, lit: 0.2 });
  s.solid(poly([[x - 2.4, y(0.82)], [x - 1.2, y(0.94)], [x + 1.2, y(0.94)], [x + 2.4, y(0.82)]]));
  s.metal(circle(x, y(0.955), 4.4));
}

export function slab(s, x, w, top, base, tone) {
  shaft(s, x, w, top, base, tone, { bays: Math.max(2, Math.round(w / 9)), sills: 6, lit: 0.2 });
  cap(s, x, w + 2, top - 1, 4);
}

export const KINDS = { trade, hancock, willis, marina, wrigley, tribune, carbide, crain, palmolive, slab };
