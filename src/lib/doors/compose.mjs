import { C, Scene, poly, rect, circle, arc, at as pt, wedge } from "./scene.mjs";
import { KINDS, TONE } from "./city.mjs";
import { word } from "./letters.mjs";

// One idea: the floor dial above the doors is the sun. Its rays run down
// through the enamel, Chicago climbs toward it, and the title lies in the lake.
// Coordinates: x = 0 is the seam, y = 0 the top of the doors.

export const DOORS = {
  // half width, height, and where things sit. `core` is what always shows.
  wide: {
    W: 800, H: 740, sun: -10, rays: 26, r: [204, 330],
    lake: 428, wave: 23, title: { y: 530, h: 150, w: 132, s: 35, gap: 24, cx: [186, 294], pad: 15, bars: 4 }, kick: 45,
    far: [[50, 40, 330], [110, 46, 250], [178, 40, 215], [330, 46, 262], [392, 40, 200], [470, 44, 176], [560, 60, 150], [640, 50, 118], [712, 60, 96], [775, 50, 84]],
    left: [["slab", 640, 58, 316, "near"], ["slab", 738, 70, 348, "mid"], ["wrigley", 566, 92, 262, "near"], ["marina", 452, 112, 232, "near"], ["hancock", 310, 128, 62, "near"], ["tribune", 176, 96, 176, "front"], ["slab", 387, 40, 336, "front"], ["slab", 512, 34, 356, "front"], ["slab", 690, 46, 384, "front"], ["slab", 236, 36, 352, "front"]],
    right: [["slab", 640, 58, 316, "near"], ["slab", 738, 70, 348, "mid"], ["palmolive", 566, 100, 250, "near"], ["crain", 456, 92, 226, "near"], ["willis", 310, 120, 62, "near"], ["carbide", 176, 88, 170, "front"], ["slab", 387, 40, 336, "front"], ["slab", 512, 34, 356, "front"], ["slab", 690, 46, 384, "front"], ["slab", 236, 36, 352, "front"]],
    centre: [186, 34],
  },
  tall: {
    W: 600, H: 740, sun: -10, rays: 26, r: [200, 320],
    lake: 440, wave: 23, title: { y: 546, h: 140, w: 78, s: 24, gap: 14, cx: [166, 172], pad: 14, bars: 4, barFrom: 372 }, kick: 40,
    far: [[62, 40, 330], [118, 40, 262], [262, 44, 246], [330, 40, 200], [410, 44, 170], [480, 50, 136], [560, 60, 110]],
    left: [["hancock", 198, 104, 78, "near"], ["wrigley", 294, 76, 268, "near"], ["marina", 382, 104, 262, "near"], ["slab", 470, 58, 322, "near"], ["slab", 548, 60, 350, "mid"], ["slab", 124, 40, 302, "front"], ["slab", 246, 30, 356, "front"], ["slab", 336, 32, 372, "front"], ["slab", 510, 40, 392, "front"]],
    right: [["willis", 198, 102, 78, "near"], ["carbide", 294, 72, 214, "near"], ["crain", 384, 84, 262, "near"], ["slab", 470, 58, 322, "near"], ["slab", 548, 60, 350, "mid"], ["slab", 124, 40, 302, "front"], ["slab", 246, 30, 356, "front"], ["slab", 336, 32, 372, "front"], ["slab", 510, 40, 392, "front"]],
    centre: [176, 30],
  },
  phone: {
    W: 290, H: 745, sun: -10, rays: 22, r: [176, 280],
    lake: 468, wave: 22, title: { y: 572, h: 122, w: 56, s: 18.5, gap: 9.5, cx: [112, 112], pad: 14, bars: 0 }, kick: 37,
    far: [[62, 34, 340], [98, 30, 280], [196, 36, 262], [240, 40, 200], [278, 30, 160]],
    left: [["hancock", 140, 86, 122, "near"], ["wrigley", 224, 62, 312, "near"], ["slab", 270, 36, 372, "mid"], ["slab", 90, 28, 356, "front"], ["slab", 186, 24, 396, "front"]],
    right: [["willis", 140, 84, 122, "near"], ["carbide", 222, 58, 292, "near"], ["slab", 270, 36, 372, "mid"], ["slab", 90, 28, 356, "front"], ["slab", 186, 24, 396, "front"]],
    centre: [138, 34],
  },
};

const pick = (side, list) => list.map(([k, x, w, top, tone]) => [k, side * x, w, top, tone]);

/** The sun's disc, as a fraction of the dial, drawn as a fan of n petals. */
export const SUN = 0.47;
export function fan(s, y, r, n, dir) {
  const step = Math.PI / n, q = r * Math.sin(step / 2);
  for (let i = 0; i < n; i++) {
    const a = dir > 0 ? i * step : -(i + 1) * step, k = Math.min(i, n - 1 - i) % 2;
    s.cell(wedge(0, y, 0, r, a, a + step), k ? "#eef8f0" : "#62bac0", { w: 1.7 });
    s.cell(`M${pt(0, y, r, a)}A${q},${q} 0 0 1 ${pt(0, y, r, a + step)}Z`, k ? "#62bac0" : "#eef8f0", { w: 1.7 });
  }
  s.metal(poly(arc(0, y, r * 0.28, dir > 0 ? 0 : Math.PI, dir > 0 ? Math.PI : 2 * Math.PI)));
}

export function sky(s, { W, sun, rays, r }) {
  const n = rays, step = Math.PI / n, R = Math.hypot(W, 900);
  const [r1, r2] = r, r0 = r1 * SUN, r3 = r2 * 1.75;
  // two ray colours, each deepening away from the sun
  const pale = { c: [0, sun], R: 900, r: [[0, "#f4fbf3"], [0.36, "#d5f0ec"], [0.62, "#b2e0e0"], [1, "#7fcbcf"]] };
  const full = { c: [0, sun], R: 900, r: [[0, "#8fd4d5"], [0.25, "#6cc1c6"], [0.6, "#7ac8cc"], [1, "#4aa5ae"]] };
  s.cell(rect(-W, sun - 5, 2 * W, 1000), C.mist, { w: 0 });
  for (let i = 0; i < n; i++) {
    const a = i * step, k = Math.min(i, n - 1 - i) % 2;
    // engraved ground: fine lines fanning from the sun, stepped in density
    const lines = (r0, r3, m) => {
      let d = "";
      for (let j = 1; j < m; j++) d += poly([pt(0, sun, r0, a + (step * j) / m), pt(0, sun, r3, a + (step * j) / m)], false);
      return d;
    };
    s.cell(wedge(0, sun, 0, R, a, a + step), k ? pale : full, { w: 0 });
    s.engrave({ d: lines(r0 + 6, r1, 4) + lines(r1 + 8, r2, 7) + lines(r2 + 8, r3, 12) + lines(r3 + 8, R, 22), w: 1.1 });
  }
  // paired rings close the engraving where its spacing changes
  for (const q of [r2, r3]) for (const g of [2, 6]) s.engrave({ d: poly(arc(0, sun, q + g, 0, Math.PI, 120), false), w: 1.3 });
  // rays taper outward, like the stem of a fan
  for (let i = 0; i <= n; i++) {
    const a = i * step, u = [Math.cos(a), Math.sin(a)], v = [-u[1], u[0]];
    const at = (d, w) => [u[0] * d + v[0] * w, sun + u[1] * d + v[1] * w];
    s.solid(poly([at(0, 1.6), at(r1, 1.6), at(R, 0.8), at(R, -0.8), at(r1, -1.6), at(0, -1.6)]));
  }
  s.line(poly(arc(0, sun, r1, 0, Math.PI), false), 3);
  s.line(poly(arc(0, sun, r1 + 7, 0, Math.PI), false), 1.4);
  // the sun's corona: a fan tip between every pair of rays
  const rc = r1 + 7, half = rc * Math.sin(step / 2);
  for (let i = 0; i < n; i++) {
    const [p, q] = [pt(0, sun, rc, i * step), pt(0, sun, rc, (i + 1) * step)], m = pt(0, sun, rc + half * 0.4, (i + 0.5) * step);
    s.line(`M${p}A${half},${half} 0 0 1 ${q}`, 2);
    s.solid(circle(m[0], m[1], half * 0.17));
  }
  // and its disc: the lower half of the fan on the dial
  fan(s, sun, r0, n, 1);
}

export function city(s, { lake, far, left, right, centre }) {
  const foot = lake + 20;
  // each rank of towers is beaten further out of the sheet than the last
  s.level = 16;
  for (const side of [-1, 1]) for (const [x, w, top] of far) shaftFar(s, side * x, w, lake - top, foot);
  const order = { mid: 0, near: 1, front: 2 };
  for (const [k, x, w, top, tone] of [...pick(-1, left), ...pick(1, right)].sort((a, b) => order[a[4]] - order[b[4]])) {
    s.level = 34 + order[tone] * 16;
    KINDS[k](s, x, w, top, foot, TONE[tone]);
  }
  s.level = 82;
  KINDS.trade(s, 0, centre[0], centre[1], foot, TONE.front);
}
/** Towers lost in the haze: pale stepped blocks, ribbed, with a thin spire. */
function shaftFar(s, x, w, top, foot) {
  const [a, b, c] = TONE.far, h = foot - top;
  for (const [k, t, base] of [[1, top + h * 0.3, foot], [0.72, top + h * 0.1, top + h * 0.3], [0.42, top, top + h * 0.1]]) {
    const W = w * k, n = Math.max(3, Math.round(W / 5));
    let d = "";
    for (let i = 1; i < n; i++) d += `M${x - W / 2 + (i * W) / n},${t}V${base}`;
    s.cell(rect(x - W / 2, t, W, base - t), b, { w: 0 });
    s.tint(rect(x - W / 2, t, W * 0.3, base - t), a);
    s.tint(rect(x + W * 0.2, t, W * 0.3, base - t), c);
    s.engrave({ d, w: 1.5 });
    s.line(rect(x - W / 2, t, W, base - t), 1.4);
  }
  s.solid(poly([[x - 1.3, top], [x, top - 20], [x + 1.3, top]]));
}

/** A row of breaking waves, rolling away from the seam. */
export function crests(s, W, y, z, colors) {
  const pitch = z * 2.3;
  for (const side of [-1, 1]) {
    s.cell(rect(side < 0 ? -W : 0, y - z * 0.15, W, z * 2), colors[1], { w: 0 });
    for (let i = Math.ceil(W / pitch); i >= 0; i--) {
      const x0 = i * pitch, X = (v) => side * (x0 + v * z);
      const cx = 1.55, cy = -0.35, pts = [];
      for (let t = 0; t <= 40; t++) {
        const a = -Math.PI * 0.62 + (t / 40) * Math.PI * 3.1, q = 0.86 * Math.pow(0.16, t / 40);
        pts.push([X(cx + q * Math.cos(a)), y + (cy + q * Math.sin(a)) * z]);
      }
      const body = `M${X(-0.9)},${y + z * 0.9}C${X(0.1)},${y + z * 0.75} ${X(0.45)},${y - z * 0.6} ${pts[0]}` + pts.slice(1, 22).map((p) => `L${p}`).join("");
      s.cell(`${body}L${X(1.6)},${y + z}Z`, [C.mist, colors[1], y - z * 0.9, y + z * 0.8], { w: 0 });
      // stroke swells through the crest and thins into the curl
      const taper = (o) => pts.map(([px, py], t) => {
        const c = [X(cx), y + cy * z], l = Math.hypot(px - c[0], py - c[1]) || 1, w = o * (2.3 - t * 0.045);
        return [px + ((px - c[0]) / l) * w, py + ((py - c[1]) / l) * w];
      });
      s.solid(poly([...taper(1), ...taper(-0.6).reverse()]));
      s.line(`M${X(-0.9)},${y + z * 0.9}C${X(0.1)},${y + z * 0.75} ${X(0.45)},${y - z * 0.6} ${pts[0]}`, 2.4);
      s.line(`M${X(-0.45)},${y + z * 0.98}C${X(0.35)},${y + z * 0.8} ${X(0.62)},${y - z * 0.1} ${X(0.95)},${y + z * 0.12}`, 1.2);
    }
  }
}

/** Overlapping scallops with an echo line inside each. */
export function scallops(s, W, y, r, rows, colors) {
  for (let j = 0; j < rows; j++) {
    const yy = y + j * r * 0.62;
    s.level += 7;
    for (let i = -Math.ceil(W / r / 2) - 1; i <= Math.ceil(W / r / 2) + 1; i++) {
      const x = (i * 2 + (j % 2)) * r;
      if (Math.abs(x) > W + r) continue;
      s.cell(poly([...arc(x, yy + r, r, Math.PI, 2 * Math.PI, 20), [x + r, yy + 2.4 * r], [x - r, yy + 2.4 * r]]), colors[j % colors.length], { w: 0 });
      s.line(poly(arc(x, yy + r, r, Math.PI, 2 * Math.PI, 20), false), 2);
      s.line(poly(arc(x, yy + r, r * 0.66, Math.PI, 2 * Math.PI, 16), false), 1.1);
      s.line(poly(arc(x, yy + r, r * 0.34, Math.PI, 2 * Math.PI, 12), false), 0.9);
    }
  }
}

export function title(s, spec) {
  const { W, title: t } = spec;
  const pad = t.pad ?? 17, y0 = t.y - pad, y1 = t.y + t.h + pad;
  s.cell(rect(-W, y0, 2 * W, y1 - y0), C.deep, { w: 0 });
  let d = "";
  for (let y = y0 + 3; y < y1; y += 3) d += `M${-W},${y}h${2 * W}`;
  s.engrave({ d, w: 1 }, {});
  for (const y of [y0, y1 - 5]) s.metal(rect(-W, y, 2 * W, 5));
  for (const y of [y0 + 9, y1 - 10]) s.line(`M${-W},${y}h${2 * W}`, 1.3, { cap: "butt" });
  for (const [side, text] of [[-1, "AI"], [1, "ART"]]) {
    const cx = t.cx[side < 0 ? 0 : 1];
    const { glyphs, half } = word(text, side * cx, t.y, t.h, t);
    // speed lines run from the word to the jamb
    const gap = t.gap * 1.1;
    const bars = t.bars;
    for (let i = 0; i < bars; i++) {
      const f = (i + 0.5) / bars, y = t.y + t.h * f, step = Math.abs(i - (bars - 1) / 2) * t.s * 0.75;
      const h = t.h / bars * 0.3;
      const outA = Math.max(cx + half + gap, t.barFrom ?? 0) + step;
      if (W - outA > 12) s.metal(side > 0 ? rect(outA, y - h / 2, W - outA, h) : rect(-W, y - h / 2, W - outA, h));
    }
    for (const g of glyphs) {
      s.metal(g.d, { rule: "evenodd" });
      s.engrave({ d: g.inline, w: t.s * 0.3 });
      s.cut.push(`<path d="${g.inline}" fill="none" stroke="#808080" stroke-width="${t.s * 0.13}"/>`);
    }
  }
}

export function kick(s, { W, H, kick: k }) {
  s.metal(rect(-W, H - k, 2 * W, k));
  s.engrave({ d: `M${-W},${H - k + 6}h${2 * W}M${-W},${H - 6}h${2 * W}`, w: 1.4 });
  for (let x = 24; x < W; x += 56) for (const g of [-1, 1]) for (const y of [H - k + 12, H - 12]) s.engrave({ d: circle(g * x, y, 2), w: 1.1 });
}

export function stiles(s, { H }) {
  for (const g of [-1, 1]) {
    s.metal(rect(g > 0 ? 0.7 : -9.7, -2, 9, H + 4));
    s.engrave({ d: `M${g * 5.2},0V${H}`, w: 1.1 });
  }
}

export function doors(spec) {
  const s = new Scene();
  const { W, lake, wave } = spec;
  sky(s, spec);
  city(s, spec);
  s.level = 88;
  crests(s, W, lake + wave * 0.5, wave, [C.aqua, C.lagoon]);
  scallops(s, W, lake + wave * 1.35, wave * 1.3, 3, [C.lagoon, "#338a95", C.lake]);
  s.level = 52;
  title(s, spec);
  s.level = 60;
  kick(s, spec);
  stiles(s, spec);
  return s;
}
