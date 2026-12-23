// Buildings as stacked prisms, their roofs, and what stands on the roofs.
import { DIR as DIR_, DROP as DROP_, Face, HAZE, MAT, T, alpha, clamp, lerp, mix, prism, tone } from "./core.js";
import { paint } from "./facades.js";

export const box = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
/** Rectangle with cut corners. */
export const chamfer = (x0, x1, z0, z1, k) => [
  [x0 + k, z0], [x1 - k, z0], [x1, z0 + k], [x1, z1 - k], [x1 - k, z1], [x0 + k, z1], [x0, z1 - k], [x0, z0 + k],
];
export const inset = (poly, k) => {
  const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length, cz = poly.reduce((s, p) => s + p[1], 0) / poly.length;
  return poly.map(([x, z]) => [cx + (x - cx) * k, cz + (z - cz) * k]);
};
export const ring = (cx, cz, r, n, turn = 0) =>
  Array.from({ length: n }, (_, i) => [cx + r * Math.cos(turn + (i / n) * 2 * Math.PI), cz + r * Math.sin(turn + (i / n) * 2 * Math.PI)]);

/** part: { poly, y0, y1, mat, spec, side?, roof? }  poly may shrink to polyTop. */
export function part(poly, y0, y1, mat, spec = {}, more = {}) {
  return { ...prism(poly, y0, y1), mat, spec, ...more };
}

function walls(pen, q) {
  const { cam } = pen, out = [];
  q.poly.forEach((a, i) => {
    const b = q.poly[(i + 1) % q.poly.length], A = (q.top ?? q.poly)[i], B = (q.top ?? q.poly)[(i + 1) % q.poly.length];
    const nx = (b[1] - a[1]) * q.sign, nz = -(b[0] - a[0]) * q.sign;
    if (nx * (cam.x - a[0]) + nz * (cam.z - a[1]) <= 0.01) return;
    const h = (p) => (q.yTop ? q.yTop(p[0], p[1]) : q.y1);
    out.push({ i, z: Math.min(a[1], b[1]), args: [[a[0], q.y0, a[1]], [b[0], q.y0, b[1]], [B[0], h(B), B[1]], [A[0], h(A), A[1]]], nx, nz });
  });
  return out.sort((p, r) => r.z - p.z);
}

/** Thick stroke under everything: a pale halo, then ink. Only the outside half survives. */
function contour(pen, parts) {
  if (pen.simple) return;
  for (const pass of [0, 1])
    for (const q of parts) {
      if (q.draw) continue;
      const Z = pen.cam.p(q.poly[0][0], 0, q.poly[0][1])[2], s = pen.cam.f / Z;
      const w = pass ? clamp(s * 0.62, 0.9, 4) : clamp(s * 1.6, 2, 9);
      const col = pass ? pen.at(T.night, Z) : alpha(mix(HAZE, T.cream, 0.3), Z > 1500 ? 0.35 : clamp((Z - 330) / 900, 0.1, 0.45));
      for (const f of walls(pen, q)) pen.line(f.args.map((p) => pen.cam.p(...p)), w, col, true);
      if (q.y1 < pen.cam.y) pen.line(q.poly.map((p) => pen.cam.p(p[0], q.y1, p[1])), w, col, true);
    }
}

/** Lit windows under a wall that is about to be painted are gone: forget them. */
export function cover(pen, o) {
  if (!pen.lights.length) return;
  pen.lights = pen.lights.filter(({ q }) => {
    const x = (q[0][0] + q[2][0]) / 2, y = (q[0][1] + q[2][1]) / 2;
    return !o.reduce((c, a, i) => { const b = o.at(i - 1); return (a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0] ? !c : c; }, false);
  });
}

export function drawParts(pen, parts) {
  const eye = pen.cam.y;
  contour(pen, parts);
  const order = [...parts.filter((q) => q.y0 >= eye).sort((a, b) => b.y0 - a.y0 || b.z - a.z), ...parts.filter((q) => q.y0 < eye)];
  for (const q of order) {
    if (q.draw) {
      q.draw(pen);
      continue;
    }
    for (const f of walls(pen, q)) {
      const F = new Face(pen, ...f.args, MAT[q.mat] ?? q.mat, { lit: q.spec.lit, seed: q.seed && `${q.seed}${f.i}` });
      const side = Math.abs(f.nx) > Math.abs(f.nz);
      cover(pen, F.outline());
      paint(F, side && q.side ? q.side : q.spec, q);
    }
    if (!q.noRoof && (q.y1 < eye || q.yTop)) roof(pen, q);
  }
}

function roof(pen, q) {
  if (pen.cam.mirror) return;
  const { cam, R } = pen, h = (p) => (q.yTop ? q.yTop(p[0], p[1]) : q.y1);
  const pts = q.poly.map((p) => cam.p(p[0], h(p), p[1])), Z = pts[0][2], s = cam.f / Z;
  const base = q.roofMat ?? (R() < 0.25 ? "#c9e6e0" : R() < 0.5 ? "#6fb9be" : "#94cfd0");
  const col = pen.at(mix(base, T.cream, 0.12), Z);
  pen.poly(pts, col);
  shadowOnPlane(pen, pts, q, q.y1);
  if (s > 6) {
    // gravel
    pen.ctx.save(), pen.path(pts), pen.ctx.clip();
    const X = pts.map((p) => p[0]), Y = pts.map((p) => p[1]), x0 = Math.min(...X), y0 = Math.min(...Y), W = Math.max(...X) - x0, H = Math.max(...Y) - y0, c = pen.ctx;
    for (let i = 0; i < (W * H) / 90; i++) (c.fillStyle = alpha(R() < 0.6 ? T.deep : T.ice, 0.3)), c.fillRect(x0 + R() * W, y0 + R() * H, 1 + R() * 1.4, 1);
    c.restore();
  }
  if (s > 2.2) {
    // tar seams and stains, then the parapet's inner edge
    pen.hatch(pts, s * 2.6, 0.7, alpha(pen.at(T.deep, Z), 0.2), 0.04);
    const inner = inset(q.poly, 1 - 1.5 / Math.max(12, Math.abs(q.poly[0][0] - q.poly[2 % q.poly.length][0])));
    const ip = inner.map((p) => cam.p(p[0], q.y1, p[1]));
    pen.line(ip, clamp(s * 0.16, 0.6, 1.4), alpha(pen.at(T.night, Z), 0.75), true);
  }
  pen.inkPoly(pts, clamp(s * 0.3, 0.6, 2), pen.at(T.night, Z));
}

const hull = (P) => {
  P = [...P].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (Q) => {
    const h = [];
    for (const p of Q) {
      while (h.length > 1 && (h.at(-1)[0] - h.at(-2)[0]) * (p[1] - h.at(-2)[1]) - (h.at(-1)[1] - h.at(-2)[1]) * (p[0] - h.at(-2)[0]) <= 0) h.pop();
      h.push(p);
    }
    h.pop();
    return h;
  };
  return [...half(P), ...half(P.reverse())];
};

/** Shadows of every taller neighbour falling on a level plane, inside clip. */
export function shadowOnPlane(pen, clip, skip, y, color = "#7dbcc1", hatchIt = true) {
  if (pen.simple) return;
  const c = pen.ctx, xs = clip.map((p) => p[0]), x0 = Math.min(...xs), x1 = Math.max(...xs);
  c.save();
  pen.path(clip);
  c.clip();
  c.beginPath();
  let any = false;
  for (const q of pen.prisms) {
    if (q === skip || q.y1 <= y + 0.5 || q.y0 > y + 60) continue;
    const L0 = Math.max(0, q.y0 - y) / DROP_, L1 = (q.y1 - y) / DROP_;
    const pts = hull([...q.poly.map((p) => [p[0] + DIR_[0] * L0, p[1] + DIR_[1] * L0]), ...q.poly.map((p) => [p[0] + DIR_[0] * L1, p[1] + DIR_[1] * L1])]);
    if (pts.every((p) => p[1] < pen.cam.z + 30)) continue;
    const s = pts.map((p) => pen.cam.p(p[0], y, Math.max(p[1], pen.cam.z + 30)));
    if (s.every((p) => p[0] < x0) || s.every((p) => p[0] > x1)) continue;
    // keep every ring the same way round so overlaps add up to one flat shadow
    let area = 0;
    s.forEach((p, i) => (area += p[0] * s[(i + 1) % s.length][1] - s[(i + 1) % s.length][0] * p[1]));
    (area < 0 ? s.reverse() : s).forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
    c.closePath();
    any = true;
  }
  if (any) {
    c.globalCompositeOperation = "multiply";
    c.fillStyle = color;
    c.fill("nonzero");
    if (hatchIt) {
      c.clip("nonzero");
      c.globalCompositeOperation = "source-over";
      pen.hatch(clip, 5.5, 0.8, alpha(T.deep, 0.28));
    }
  }
  c.restore();
}

/** Small plain box: stair heads, fans, ducts. */
export function smallBox(pen, x0, x1, z0, z1, y0, y1, mat = "stone", lines = 0, o_ = {}) {
  block(pen, box(x0, x1, z0, z1), y0, y1, mat, lines, o_);
}
/** The same on any plan. */
export function block(pen, plan, y0, y1, mat = "stone", lines = 0, o_ = {}) {
  const q = prism(plan, y0, y1), Z = pen.cam.p(plan[0][0], y0, plan[0][1])[2], s = pen.cam.f / Z;
  for (const f of walls(pen, q)) {
    const F = new Face(pen, ...f.args, MAT[mat] ?? mat), o = F.outline();
    pen.poly(o, F.pal.wall);
    if (lines && s > 3) for (let i = 1; i < lines; i++) F.hair(0.2, (F.h * i) / lines, F.w - 0.2, (F.h * i) / lines, 0.7, F.pal.lo2);
    if (o_.door && s > 4 && F.w > 3) {
      const u = F.w * 0.18, L = F.w * 0.5;
      F.rect(F.pal.glass, u, 0, u + 1.1, 2.2);
      F.rect(F.pal.lo, L, F.h * 0.35, F.w * 0.86, F.h * 0.75);
      for (let v = 0.38; v < 0.75; v += 0.08) F.hair(L, F.h * v, F.w * 0.86, F.h * v, 0.7, F.pal.ink2);
      F.rect(F.pal.hi, 0, F.h - 0.45, F.w, F.h);
      F.rect(F.pal.lo2, 0, F.h - 0.75, F.w, F.h - 0.45);
    }
    F.flush();
    if (F.t < 0.2) pen.hatch(o, 4, 0.7, alpha(F.pal.ink, 0.35), 1.05);
    pen.inkPoly(o, clamp(s * 0.14, 0.5, 1.6), F.pal.ink);
  }
  if (y1 < pen.cam.y && !pen.cam.mirror) {
    const t = q.poly.map((p) => pen.cam.p(p[0], y1, p[1]));
    pen.poly(t, pen.at(mix(tone(MAT[mat] ?? mat, 0.8), T.ice, 0.35), Z));
    pen.inkPoly(t, clamp(s * 0.14, 0.5, 1.6), pen.at(T.night, Z));
  }
}

/** Upright round body from screen ellipses; stripes shade it left to right. */
export function drum(pen, x, z, r, y0, y1, mat, o = {}) {
  const n = 28, { cam } = pen, Z = cam.p(x, y0, z)[2], s = cam.f / Z, r1 = o.r1 ?? r;
  const a0 = Math.atan2(cam.z - z, cam.x - x) - Math.PI / 2;
  const at = (i, y, rad) => {
    const a = a0 + (i / n) * Math.PI;
    return cam.p(x + rad * Math.cos(a), y, z + rad * Math.sin(a));
  };
  const bot = [], top = [];
  for (let i = 0; i <= n; i++) bot.push(at(i, y0, r)), top.push(at(i, y1, r1));
  for (let i = 0; i < n; i++) {
    const a = a0 + ((i + 0.5) / n) * Math.PI, t = clamp(-DIR_[0] * Math.cos(a) - DIR_[1] * Math.sin(a));
    const col = pen.at(tone(MAT[mat] ?? mat, t * 0.95), Z);
    pen.poly([bot[i], bot[i + 1], top[i + 1], top[i]], col);
    pen.line([bot[i], top[i]], 0.6, col);
  }
  if (o.staves && s > 4)
    for (let i = 1; i < n; i += 2) pen.line([bot[i], top[i]], 0.6, alpha(pen.at(T.night, Z), 0.35));
  if (o.hoops && s > 4)
    for (let k = 1; k <= o.hoops; k++) {
      const y = lerp(y0, y1, k / (o.hoops + 1)), l = [];
      for (let i = 0; i <= n; i++) l.push(at(i, y, lerp(r, r1, k / (o.hoops + 1))));
      pen.line(l, 0.8, alpha(pen.at(T.night, Z), 0.7));
    }
  const ink = pen.at(T.night, Z), w = clamp(s * 0.18, 0.5, 1.8);
  pen.line(bot, w, ink);
  pen.line(top, w, ink);
  pen.ink(bot[0], top[0], w, ink);
  pen.ink(bot[n], top[n], w * 1.3, ink);
  if (y1 < cam.y && r1 > 0.2 && !o.open) {
    const t = Array.from({ length: 36 }, (_, i) => cam.p(x + r1 * Math.cos((i / 18) * Math.PI), y1, z + r1 * Math.sin((i / 18) * Math.PI)));
    pen.poly(t, pen.at(mix(tone(MAT[mat] ?? mat, 0.8), T.ice, 0.3), Z));
    pen.line(t, w, ink, true);
  }
}

/** The Chicago rooftop water tank: steel legs, cedar staves, tin hat. */
export function tank(pen, x, z, y, k = 1) {
  const { cam } = pen, Z = cam.p(x, y, z)[2], s = cam.f / Z, ink = pen.at(T.night, Z), r = 2.5 * k, leg = 4.4 * k;
  const L = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([a, b]) => [x + a * r * 0.72, z + b * r * 0.72]);
  const P = (i, h) => cam.p(L[i][0], y + h, L[i][1]);
  const w = clamp(s * 0.26, 0.6, 3);
  for (const [a, b] of [[0, 1], [0, 2], [1, 3], [2, 3]]) {
    pen.ink(P(a, 0), P(b, leg), w * 0.45, ink);
    pen.ink(P(b, 0), P(a, leg), w * 0.45, ink);
    pen.ink(P(a, leg * 0.5), P(b, leg * 0.5), w * 0.5, ink);
  }
  for (let i = 0; i < 4; i++) pen.ink(P(i, 0), P(i, leg), w, ink);
  pen.ink(cam.p(x, y, z), cam.p(x, y + leg, z), w * 0.8, ink);
  drum(pen, x, z, r * 1.08, y + leg - 0.4, y + leg, "black");
  drum(pen, x, z, r, y + leg, y + leg + 5.4 * k, "tan", { staves: 1, hoops: 5 });
  drum(pen, x, z, r * 1.12, y + leg + 5.4 * k, y + leg + 7.6 * k, "steel", { r1: 0.15, staves: 1 });
}

export function mast(pen, x, z, y0, y1, r, mat = "terra") {
  const a = pen.cam.p(x, y0, z), b = pen.cam.p(x, y1, z), s = pen.cam.f / a[2], w0 = Math.max(1.6, r * 2 * s), w1 = Math.max(0.8, w0 * 0.3);
  const ink = pen.at(T.night, a[2]), lit = pen.at(tone(MAT[mat], 0.8), a[2]), dark = pen.at(tone(MAT[mat], 0.1), a[2]);
  pen.poly([[a[0] - w0 / 2 - 0.7, a[1]], [b[0] - w1 / 2 - 0.5, b[1]], [b[0] + w1 / 2 + 0.7, b[1]], [a[0] + w0 / 2 + 0.9, a[1]]], ink);
  pen.poly([[a[0] - w0 / 2, a[1]], [b[0] - w1 / 2, b[1]], [b[0] + w1 / 2, b[1]], [a[0] + w0 / 2, a[1]]], lit);
  pen.poly([[a[0] + w0 * 0.1, a[1]], [b[0], b[1]], [b[0] + w1 / 2, b[1]], [a[0] + w0 / 2, a[1]]], dark);
}

/** Pyramid or hipped roof from a footprint to a point (or ridge scale k). */
export function spireRoof(pen, poly, y0, y1, mat, o = {}) {
  const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length, cz = poly.reduce((s, p) => s + p[1], 0) / poly.length, k = o.k ?? 0;
  const q = prism(poly, y0, y1), n = poly.length;
  const list = poly.map((a, i) => ({ a, b: poly[(i + 1) % n], i })).filter(({ a, b }) => {
    const nx = (b[1] - a[1]) * q.sign, nz = -(b[0] - a[0]) * q.sign;
    return nx * (pen.cam.x - a[0]) + nz * (pen.cam.z - a[1]) > 0;
  });
  for (const { a, b } of list) {
    const t = (p) => [lerp(cx, p[0], k), y1, lerp(cz, p[1], k)];
    const F = new Face(pen, [a[0], y0, a[1]], [b[0], y0, b[1]], t(b), t(a), MAT[mat] ?? mat, { h: y1 - y0 });
    const out = F.outline();
    pen.poly(out, F.pal.wall);
    if (F.ppm > 1.4) for (let u = 0; u < F.w; u += o.rib ?? 1.6) F.hair(u, 0, u, F.h, 0.6, F.pal.lo2);
    F.flush();
    if (F.t < 0.25) pen.hatch(out, 4.5, 0.7, alpha(F.pal.ink, 0.3), 1.05);
    pen.inkPoly(out, clamp(F.ppm * 0.28, 0.5, 1.8), F.pal.ink);
  }
}

export function dome(pen, x, z, y, r, mat, rise = 1) {
  const n = 7;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * (Math.PI / 2), b = ((i + 1) / n) * (Math.PI / 2);
    drum(pen, x, z, r * Math.cos(a), y + r * rise * Math.sin(a), y + r * rise * Math.sin(b), mat, { r1: Math.max(0.1, r * Math.cos(b)), open: 1 });
  }
}

/** Dress a visible roof with the clutter that makes a roof. */
export function roofKit(pen, x0, x1, z0, z1, y, R, o = {}) {
  if (pen.simple || pen.cam.mirror || y > pen.cam.y - 2) return;
  const w = x1 - x0, d = z1 - z0, s = pen.cam.f / pen.cam.p(x0, y, z0)[2];
  if (s < 1.5) return;
  const items = [];
  const put = (iw, id, fn) => {
    for (let t = 0; t < 12; t++) {
      const x = x0 + 1.6 + R() * Math.max(0, w - iw - 3.2), z = z0 + 1.6 + R() * Math.max(0, d - id - 3.2);
      if (iw > w - 3 || id > d - 3) return;
      if (items.some((i) => x < i.x + i.iw + 0.8 && x + iw + 0.8 > i.x && z < i.z + i.id + 0.8 && z + id + 0.8 > i.z)) continue;
      items.push({ x, z, iw, id, fn });
      return;
    }
  };
  if (o.tank ?? R() < 0.45) put(6, 6, (x, z) => tank(pen, x + 3, z + 3, y, 0.68 + R() * 0.45));
  const ph = 4 + R() * 5;
  put(Math.min(w * 0.4, 6 + R() * 6), Math.min(d * 0.4, 5 + R() * 6), (x, z, iw, id) => smallBox(pen, x, x + iw, z, z + id, y, y + ph * 0.62, ["brick", "stone", "aqua", "lime"][Math.floor(R() * 4)], 0, { door: 1 }));
  const n = Math.min(16, 2 + Math.round((w * d) / 42));
  for (let i = 0; i < n; i++) {
    const k = R();
    if (k < 0.4) put(3 + R() * 2, 2.4, (x, z, iw, id) => {
      smallBox(pen, x, x + iw, z, z + id, y + 0.4, y + 2.4, "terra", 5);
    });
    else if (k < 0.6) put(1.6, 1.6, (x, z) => drum(pen, x + 0.8, z + 0.8, 0.8, y, y + 2, "steel"));
    else if (k < 0.8) put(5 + R() * 5, 1.4, (x, z, iw, id) => smallBox(pen, x, x + iw, z, z + id, y + 0.3, y + 1.4, "aqua", 2));
    else put(4, 2.6, (x, z, iw, id) => {
      const q = [[x, z], [x + iw, z], [x + iw, z + id], [x, z + id]].map((p) => pen.cam.p(p[0], y + 0.3, p[1]));
      pen.poly(q, pen.at(T.ice, q[0][2]));
      pen.inkPoly(q, 1, pen.at(T.night, q[0][2]));
      for (let i = 1; i < 4; i++) pen.line([pen.cam.p(x + (iw * i) / 4, y + 0.3, z), pen.cam.p(x + (iw * i) / 4, y + 0.3, z + id)], 0.7, pen.at(T.deep, q[0][2]));
    });
  }
  items.sort((a, b) => b.z - a.z || Math.abs(b.x - pen.cam.x) - Math.abs(a.x - pen.cam.x));
  for (const i of items) i.fn(i.x, i.z, i.iw, i.id);
}
