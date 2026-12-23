// Street fronts for the nearest blocks: every one with a face of its own.
import { T, alpha, lerp, mix } from "./core.js";
import { win } from "./facades.js";

/** Queue something that stands in front of the lit windows. */
export const later = (F, draw) => (F.after ??= []).push(draw);
const grid = (w, unit) => { const n = Math.max(1, Math.round(w / unit)); return [n, w / n]; };

/** A many-paned window; when lit, somebody may be home. */
function room(F, u0, v0, u1, v1, o = {}) {
  const { pal, R, pen } = F, lit = R() < (o.lit ?? 0.2), k = R();
  F.rect(pal.ink, u0 - 0.12, v0 - 0.05, u1 + 0.12, v1 + 0.12);
  F.rect(lit ? (k < 0.6 ? pal.lit : pal.warm) : k < 0.3 ? pal.glass2 : pal.glass, u0, v0, u1, v1);
  if (lit) F.light(u0, v0, u1, v1);
  else if (k > 0.72) F.rect(pal.blind, u0, lerp(v0, v1, k > 0.86 ? 0.4 : 0.68), u1, v1);
  else if (k > 0.5) F.add(mix(pal.glass, pal.sky, 0.3 + R() * 0.2), [F.pt(lerp(u0, u1, 0.1), v0), F.pt(lerp(u0, u1, 0.3 + k * 0.2), v0), F.pt(lerp(u0, u1, 0.85), v1), F.pt(lerp(u0, u1, 0.5), v1)]);
  const bars = () => {
    const n = Math.max(2, Math.round((u1 - u0) / (o.pane ?? 0.8)));
    for (let i = 1; i < n; i++) F.hair(lerp(u0, u1, i / n), v0, lerp(u0, u1, i / n), v1, i === n / 2 ? 1.4 : 0.8, lit ? T.brassDark : pal.lo);
    for (const t of o.rows ?? [0.5]) F.hair(u0, lerp(v0, v1, t), u1, lerp(v0, v1, t), 0.9, lit ? T.brassDark : pal.lo);
  };
  if (lit && k < 0.62 && pen.simple !== true) {
    // someone at the window, a plant on the sill, or a pendant lamp
    const c = lerp(u0, u1, 0.25 + R() * 0.5), h = v1 - v0, who = R();
    if (who < 0.6) {
      F.rect(pal.ink2, c - 0.3, v0, c + 0.3, v0 + h * 0.42);
      F.add(pal.ink2, Array.from({ length: 9 }, (_, i) => F.pt(c + 0.2 * Math.cos(i * 0.78), v0 + h * 0.42 + 0.24 + 0.22 * Math.sin(i * 0.78))));
    } else if (who < 0.8) for (let i = 0; i < 4; i++) F.add("#2f7f78", [F.pt(c, v0), F.pt(c - 0.5 + i * 0.3, v0 + 0.9), F.pt(c - 0.3 + i * 0.3, v0 + 1)]);
    else F.hair(c, v1, c, v1 - h * 0.25, 1, pal.ink), F.add(T.brassDark, [F.pt(c - 0.32, v1 - h * 0.36), F.pt(c + 0.32, v1 - h * 0.36), F.pt(c, v1 - h * 0.22)]);
  }
  bars();
  F.rect(pal.hi, u0 - 0.28, v0 - 0.3, u1 + 0.28, v0 - 0.05, 0.12);
}
function arch(F, u0, v0, u1, v1, col, out = 0) {
  const c = (u0 + u1) / 2, k = (u1 - u0) / 2;
  F.add(col, [F.pt(u0, v0, out), F.pt(u1, v0, out), ...Array.from({ length: 11 }, (_, i) => F.pt(c + k * Math.cos((i / 10) * Math.PI), v1 - k * 0.8 + k * 0.8 * Math.sin((i / 10) * Math.PI), out))]);
}
/** Canvas awning, striped, with its shadow on the glass. */
export function awning(F, u0, u1, v, out, a, b) {
  F.rect(F.pal.ink, u0, v - 1.35, u1, v - 0.5);
  const n = Math.max(3, Math.round((u1 - u0) / 0.6));
  for (let i = 0; i < n; i++) {
    const p = lerp(u0, u1, i / n), q = lerp(u0, u1, (i + 1) / n);
    F.flush(), F.pen.poly([F.pt(p, v), F.pt(q, v), F.pt(q, v - 1, out), F.pt(p, v - 1, out)], F.pen.at(i % 2 ? a : b, F.Z)), F.pen.poly([F.pt(p, v - 1, out), F.pt(q, v - 1, out), F.pt(q, v - 1.3, out), F.pt(p, v - 1.3, out)], F.pen.at(mix(i % 2 ? a : b, T.deep, 0.18), F.Z));
  }
  F.pen.line([F.pt(u0, v), F.pt(u1, v), F.pt(u1, v - 1, out), F.pt(u1, v - 1.3, out), F.pt(u0, v - 1.3, out), F.pt(u0, v - 1, out)], 1.1, F.pal.ink, true);
}
function escape(F, u0, w, v0, v1, fh) {
  F.flush();
  const { pen, pal } = F, L = (a, b, k) => pen.line([F.pt(...a), F.pt(...b)], k, pal.ink), u1 = u0 + w, o = 1.1;
  for (let v = v0, i = 0; v < v1; v += fh, i++) {
    pen.poly([F.pt(u0, v), F.pt(u1, v), F.pt(u1, v, o), F.pt(u0, v, o)], alpha(T.night, 0.55)), pen.line([F.pt(u0, v, o), F.pt(u1, v, o)], 2, pal.ink);
    for (let k = 0; k <= 10; k++) L([lerp(u0, u1, k / 10), v, o], [lerp(u0, u1, k / 10), v + 1, o], k % 5 ? 0.6 : 1.1);
    L([u0, v + 1, o], [u1, v + 1, o], 1.3), L([u0, v + 1, 0], [u0, v + 1, o], 1), L([u1, v + 1, 0], [u1, v + 1, o], 1);
    if (v + fh < v1) {
      const [a, b] = i % 2 ? [u0 + 0.5, u1 - 0.6] : [u1 - 0.5, u0 + 0.6];
      for (const d of [0, 0.45]) L([a + d, v, o * 0.6], [b + d, v + fh, o * 0.6], 1.3);
      for (let k = 1; k < 9; k++) L([lerp(a, b, k / 9), v + (fh * k) / 9, o * 0.6], [lerp(a, b, k / 9) + 0.45, v + (fh * k) / 9, o * 0.6], 0.7);
    }
  }
}
/** A stack of projecting bays in painted metal. */
function oriel(F, u0, u1, v0, v1, fh, mat) {
  F.flush();
  const { pen, pal } = F, o = 1.3, k = 0.7, A = (c) => pen.at(c, F.Z);
  const face = (a, b, oa, ob, col) => { const q = [F.pt(a, v0, oa), F.pt(b, v0, ob), F.pt(b, v1, ob), F.pt(a, v1, oa)]; pen.poly(q, A(col)), pen.line(q, 1.2, pal.ink, true); };
  pen.poly([F.pt(u0, v0), F.pt(u1, v0), F.pt(u1 - k, v0, o), F.pt(u0 + k, v0, o)], pal.ink);
  face(u0, u0 + k, 0, o, mat[0]), face(u1 - k, u1, o, 0, mat[2]), face(u0 + k, u1 - k, o, o, mat[1]);
  const n = Math.round((v1 - v0) / fh);
  for (let r = 0; r < n; r++) {
    const a = v0 + r * fh + fh * 0.34, b = v0 + r * fh + fh * 0.88, lit = F.R() < 0.26, g = lit ? pal.lit : F.R() < 0.4 ? pal.glass2 : pal.glass;
    F.rect(g, u0 + k + 0.25, a, u1 - k - 0.25, b, o), F.hair((u0 + u1) / 2, a, (u0 + u1) / 2, b, 1.1, A(mat[1]), o), F.hair(u0 + k, (a + b) / 2, u1 - k, (a + b) / 2, 0.8, A(mat[1]), o);
    F.flush();
    pen.poly([F.pt(u0 + 0.12, a, o * 0.2), F.pt(u0 + k - 0.12, a, o * 0.85), F.pt(u0 + k - 0.12, b, o * 0.85), F.pt(u0 + 0.12, b, o * 0.2)], g);
    pen.line([F.pt(u0, v0 + r * fh, 0), F.pt(u0 + k, v0 + r * fh, o), F.pt(u1 - k, v0 + r * fh, o), F.pt(u1, v0 + r * fh, 0)], 1.4, pal.ink);
    F.rect(A(mat[0]), u0 + k + 0.3, v0 + r * fh + 0.3, u1 - k - 0.3, v0 + r * fh + 0.55, o);
  }
  F.flush();
  const cap = [F.pt(u0 - 0.2, v1, 0), F.pt(u0 + k - 0.2, v1, o + 0.2), F.pt(u1 - k + 0.2, v1, o + 0.2), F.pt(u1 + 0.2, v1, 0), F.pt((u0 + u1) / 2, v1 + 1.5, 0)];
  pen.poly(cap, A(mat[0])), pen.line(cap, 1.3, pal.ink, true);
}
function bracketed(F, s) {
  const { pal } = F, [n, w] = grid(F.w, 1.7);
  F.rect(pal.lo2, 0, F.h - 3.4, F.w, F.h - 2.9), F.rect(pal.wall, 0, F.h - 2.9, F.w, F.h - 1);
  for (let i = 0; i < n; i++) F.rect(pal.lo, (i + 0.2) * w, F.h - 2.6, (i + 0.8) * w, F.h - 1.5), F.rect(pal.hi, (i - 0.09) * w, F.h - 2.9, (i + 0.09) * w, F.h - 1, 0.45), F.rect(pal.ink, (i + 0.09) * w, F.h - 2.9, (i + 0.16) * w, F.h - 1, 0.2);
  F.rect(pal.hi, -s, F.h - 1, F.w + s, F.h - 0.25, s), F.rect(pal.ink, 0, F.h - 1.18, F.w, F.h - 1, s * 0.8);
}
/** Shops at the pavement, all open late. */
function shops(F, h, cols) {
  const { pal, R } = F, [n, w] = grid(F.w, 6.2);
  F.rect(pal.lo, 0, 0, F.w, h);
  for (let i = 0; i < n; i++) {
    const a = (i + 0.09) * w, b = (i + 0.91) * w, warm = R() < 0.78;
    F.rect(pal.ink, a - 0.15, 0, b + 0.15, h - 1.4), F.rect(warm ? pal.warm : pal.glass, a, 0.6, b, h - 2.7), F.rect(warm ? pal.lit : pal.glass2, a, h - 2.5, b, h - 1.6);
    if (warm) F.light(a, h - 2.5, b, h - 1.6);
    for (const t of [0.36, 0.62]) F.rect(pal.ink, lerp(a, b, t) - 0.07, 0, lerp(a, b, t) + 0.07, h - 1.5);
    if (warm) for (let k = 0; k < 3; k++) { const c = lerp(a + 0.4, b - 0.4, R()); F.rect(pal.ink2, c - 0.26, 0.6, c + 0.26, 1.9), F.rect(pal.ink2, c - 0.14, 1.9, c + 0.14, 2.3); }
    if (i % 2 === 0 || R() < 0.4) later(F, () => awning(F, a - 0.2, b + 0.2, h - 1.5, 1.7, cols[i % cols.length], T.cream));
  }
  F.rect(pal.hi, -0.2, h - 0.75, F.w + 0.2, h, 0.35), F.rect(pal.lo2, 0, h - 1, F.w, h - 0.75);
}
/** What is left of a painted wall advertisement: shapes and no words. */
function ghost(F, u0, v0, u1, v1) {
  F.flush();
  const { pen } = F, c = pen.ctx, q = F.quad(u0, v0, u1, v1), w = u1 - u0, h = v1 - v0;
  c.save(), pen.path(q), c.clip();
  pen.poly(q, alpha("#f3ead2", 0.34));
  for (let i = -3; i < 9; i++) pen.poly([F.pt(u0 + (i * w) / 6, v0), F.pt(u0 + ((i + 0.5) * w) / 6, v0), F.pt(u0 + ((i + 3.5) * w) / 6, v1), F.pt(u0 + ((i + 3) * w) / 6, v1)], alpha("#2f8f98", 0.17));
  const disc = (k) => Array.from({ length: 40 }, (_, i) => F.pt((u0 + u1) / 2 + k * Math.cos(i * 0.157), (v0 + v1) / 2 + k * Math.sin(i * 0.157))), r = Math.min(w, h) * 0.36;
  pen.poly(disc(r), alpha("#f6ecd8", 0.5)), pen.poly(disc(r * 0.8), alpha("#23727e", 0.34)), pen.poly(disc(r * 0.42), alpha("#f3d9a0", 0.42));
  for (let i = 0; i < 260; i++) { const p = F.pt(lerp(u0, u1, F.R()), lerp(v0, v1, F.R())); c.fillStyle = alpha(F.raw, 0.5), c.fillRect(p[0], p[1], 3 + F.R() * 7, 1.2); }
  c.restore(), pen.line(q, 1, alpha(F.pal.ink, 0.35), true);
}

const body = (o) => (F) => {
  const front = Math.abs(F.n[1]) > 0.7, base = 7;
  if (!front) return side(F, o, base);
  o.paint(F, base);
};
function side(F, o, base) {
  const { pal } = F, [m, w] = grid(F.w - 1, 5.4), n = Math.round((F.h - base - 3.5) / 4.3), fh = (F.h - base - 3.5) / n;
  for (let c = 0; c < m; c++) for (let r = 0; r < n; r++) win(F, 0.5 + (c + 0.24) * w, base + (r + 0.26) * fh, 0.5 + (c + 0.76) * w, base + (r + 0.82) * fh, { mullion: true });
  for (let r = 0; r <= n; r++) F.hair(0, base + r * fh, F.w, base + r * fh, 0.7, pal.lo);
  F.rect(pal.lo, 0, 0, F.w, base * 0.9);
  for (let c = 0; c < m; c++) F.rect(c % 2 ? pal.warm : pal.glass, 0.5 + (c + 0.14) * w, 0.6, 0.5 + (c + 0.86) * w, base * 0.68);
  F.rect(pal.hi, -0.1, base * 0.9, F.w + 0.1, base, 0.2), bracketed(F, 0.7);
}

export const FRONTS = {
  // red brick, two stacks of green metal bays, an iron escape between them
  bays: body({ paint(F, b) {
    const n = Math.round((F.h - b - 5.5) / 4.1), fh = (F.h - b - 5.5) / n, w = F.w;
    for (let r = 0; r < n; r++) {
      const v = b + r * fh;
      for (const c of [0.055, 0.415, 0.5, 0.585, 0.945]) room(F, w * c - 0.95, v + 1.1, w * c + 0.95, v + 3.3);
      F.rect(F.pal.hi, 0, v, F.w, v + 0.22, 0.08);
      for (let u = 0.6; u < w; u += 1.2) F.rect(F.pal.lo, u, v + 0.35, u + 0.6, v + 0.6);
    }
    shops(F, b, ["#c77f5c", "#3f98a2"]), F.flush();
    later(F, () => escape(F, w * 0.4, w * 0.2, b + fh, b + n * fh, fh));
    for (const [p, q] of [[0.11, 0.35], [0.65, 0.89]]) later(F, () => oriel(F, w * p, w * q, b + 0.8, b + n * fh, fh, ["#a9dccb", "#5aa9a2", "#1f6c70"]));
    bracketed(F, 1.1);
  } }),
  // pale stone: giant arches over five floors, small windows above
  arches: body({ paint(F, b) {
    const { pal } = F, [m, w] = grid(F.w - 1.4, 5.8), top = F.h - 14, fh = 4;
    for (let c = 0; c < m; c++) {
      const u0 = 0.7 + (c + 0.15) * w, u1 = 0.7 + (c + 0.85) * w;
      arch(F, u0 - 0.5, b, u1 + 0.5, top + 0.6, pal.hi), arch(F, u0 - 0.15, b, u1 + 0.15, top + 0.2, pal.lo2), arch(F, u0, b, u1, top, pal.lo);
      for (let v = b; v < top - 5; v += fh) room(F, u0 + 0.35, v + 1.2, u1 - 0.35, v + 3.8, { lit: 0.24, rows: [0.33, 0.66] }), F.rect(pal.stain, u0 + 0.5, v + 0.2, u1 - 0.5, v + 0.8);
      arch(F, u0 + 0.35, top - 4.2, u1 - 0.35, top - 0.5, pal.glass);
      for (const t of [0.25, 0.5, 0.75]) F.hair(lerp(u0, u1, t), top - 4.2, lerp(u0, u1, t), top - 1.2, 1, pal.lo);
      for (let r = 0; r < 2; r++) for (let k = 0; k < 3; k++) room(F, lerp(u0, u1, (k + 0.14) / 3), F.h - 11.5 + r * 3.9, lerp(u0, u1, (k + 0.86) / 3), F.h - 9.3 + r * 3.9, { pane: 0.6 });
    }
    F.rect(pal.hi, -0.2, F.h - 12.9, F.w + 0.2, F.h - 12.3, 0.4), F.rect(pal.lo2, 0, F.h - 13.2, F.w, F.h - 12.9);
    shops(F, b, ["#e9b968"]), bracketed(F, 0.9);
  } }),
  // deep balconies with planting that has got away
  garden: body({ paint(F, b) {
    const { pal, R } = F, n = Math.round((F.h - b - 2) / 4), fh = (F.h - b - 2) / n, [m, w] = grid(F.w, 7.4);
    for (let r = 0; r < n; r++) {
      const v = b + r * fh;
      F.rect(pal.lo2, 0, v, F.w, v + fh);
      for (let c = 0; c < m; c++) room(F, (c + 0.08) * w, v + 0.4, (c + 0.92) * w, v + fh - 0.7, { lit: 0.27, pane: 1.5, rows: [] });
      F.flush();
      F.rect(pal.ink, 0, v + fh - 0.5, F.w, v + fh - 0.25), F.rect(pal.hi, -0.3, v - 0.25, F.w + 0.3, v + 0.35, 1.3);
      for (let u = 0; u < F.w; u += 0.5) F.hair(u, v + 0.35, u, v + 1.4, 0.6, pal.hi, 1.3);
      F.hair(-0.3, v + 1.4, F.w + 0.3, v + 1.4, 1.3, pal.hi, 1.3), F.flush();
      for (let i = 0; i < F.w * 1.1; i++) {
        const u = R() * F.w, k = R();
        if (Math.sin(u * 0.55 + r * 1.9) < 0.15) continue;
        for (let d = 0; d < 1 + k * 5; d++) { const p = F.pt(u + (R() - 0.5) * 0.7, v + 0.7 - d * 0.42, 1.4); F.pen.ctx.fillStyle = ["#1c5a5c", "#3f8f86", "#a7d3b4"][Math.floor(R() * 3)], F.pen.ctx.beginPath(), F.pen.ctx.arc(p[0], p[1], 1.2 + R() * 2, 0, 7), F.pen.ctx.fill(); }
      }
    }
    for (let c = 0; c <= m; c++) F.rect(pal.wall, c * w - 0.25, b, c * w + 0.25, F.h, 1.25);
    shops(F, b, ["#8ccbcd"]);
  } }),
  // tan brick with an old painted wall, tall arched studios at the top
  painted: body({ paint(F, b) {
    const { pal } = F, w = F.w, n = Math.round((F.h - b - 11) / 4.2), fh = (F.h - b - 11) / n;
    for (let r = 0; r < n; r++) for (let c = 0; c < 3; c++) room(F, w * (0.05 + c * 0.13), b + r * fh + 1.1, w * (0.14 + c * 0.13), b + r * fh + 3.5, { rows: [0.33, 0.66], lit: 0.24 });
    for (let r = 0; r <= n; r++) F.rect(pal.lo, 0, b + r * fh - 0.1, w * 0.44, b + r * fh + 0.15);
    ghost(F, w * 0.5, b + 2.4, w * 0.94, b + n * fh - 1.6);
    for (const u of [0.46, 0.965]) F.rect(pal.lo2, w * u, b, w * u + 0.22, F.h - 3), F.rect(pal.hi, w * u - 0.12, b, w * u, F.h - 3);
    const [m, q] = grid(w - 1, 5);
    for (let c = 0; c < m; c++) {
      const u0 = 0.5 + (c + 0.16) * q, u1 = 0.5 + (c + 0.84) * q, a = F.h - 10, lit = F.R() < 0.4;
      arch(F, u0 - 0.35, a - 0.3, u1 + 0.35, F.h - 3.5, pal.hi), arch(F, u0, a, u1, F.h - 3.9, lit ? pal.lit : pal.glass);
      for (let i = 1; i < 5; i++) F.hair(lerp(u0, u1, i / 5), a, lerp(u0, u1, i / 5), F.h - 5, 0.9, lit ? T.brassDark : pal.lo);
      for (const t of [0.3, 0.6]) F.hair(u0, a + 6 * t, u1, a + 6 * t, 0.9, lit ? T.brassDark : pal.lo);
    }
    shops(F, b, ["#3f98a2", "#e9b968"]), bracketed(F, 0.8);
  } }),
  // dark red loft: two escapes, window boxes, corbelled piers
  piers: body({ paint(F, b) {
    const { pal, R } = F, [m, w] = grid(F.w - 1, 5.2), n = Math.round((F.h - b - 5) / 4.1), fh = (F.h - b - 5) / n;
    for (let c = 0; c < m; c++) {
      F.rect(pal.lo, 0.5 + (c + 0.15) * w, b, 0.5 + (c + 0.85) * w, F.h - 4.2);
      for (let r = 0; r < n; r++) {
        const u0 = 0.5 + (c + 0.21) * w, u1 = 0.5 + (c + 0.79) * w, v = b + r * fh;
        room(F, u0, v + 1.15, u1, v + 3.55, { lit: 0.26, rows: [0.33, 0.66] });
        if (R() < 0.42) { F.rect("#7a5a3c", u0, v + 0.75, u1, v + 1.1, 0.4), F.flush(); for (let k = 0; k < 9; k++) { const p = F.pt(lerp(u0, u1, R()), v + 1.15 + R() * 0.3, 0.4); F.pen.ctx.fillStyle = R() < 0.3 ? "#f3d9a0" : "#4d9a86", F.pen.ctx.beginPath(), F.pen.ctx.arc(p[0], p[1], 1.6 + R() * 1.6, 0, 7), F.pen.ctx.fill(); } }
      }
      for (let k = 0; k < 4; k++) F.rect(k % 2 ? pal.hi : pal.lo2, 0.5 + (c + 0.15 + k * 0.03) * w, F.h - 4.6 + k * 0.4, 0.5 + (c + 0.85 - k * 0.03) * w, F.h - 4.2 + k * 0.4);
    }
    shops(F, b, ["#e9b968", "#c77f5c"]), F.flush();
    later(F, () => escape(F, 0.5 + w * 1.1, w * 0.85, b + fh, b + n * fh - 1, fh)), bracketed(F, 1);
  } }),
  // glazed white terracotta with broad three-part windows
  glazed: body({ paint(F, b) {
    const { pal } = F, [m, w] = grid(F.w, 7.2), n = Math.round((F.h - b - 4) / 4.4), fh = (F.h - b - 4) / n;
    for (let r = 0; r < n; r++) {
      const v = b + r * fh;
      F.rect(pal.hi, 0, v + 0.1, F.w, v + 0.45, 0.15), F.rect(pal.lo, 0, v - 0.1, F.w, v + 0.1);
      for (let c = 0; c < m; c++) {
        const a = c * w;
        room(F, a + w * 0.09, v + 1.2, a + w * 0.24, v + fh - 0.5, { pane: 2 }), room(F, a + w * 0.28, v + 1.2, a + w * 0.72, v + fh - 0.5, { pane: 1.6, rows: [0.75], lit: 0.24 }), room(F, a + w * 0.76, v + 1.2, a + w * 0.91, v + fh - 0.5, { pane: 2 });
        F.add(pal.lo, [F.pt(a + w * 0.5, v + 0.55), F.pt(a + w * 0.56, v + 0.8), F.pt(a + w * 0.5, v + 1.05), F.pt(a + w * 0.44, v + 0.8)]);
      }
    }
    for (let c = 0; c <= m; c++) F.rect(pal.hi, c * w - 0.3, b, c * w + 0.1, F.h - 3, 0.25), F.rect(pal.lo2, c * w + 0.1, b, c * w + 0.3, F.h - 3, 0.1);
    shops(F, b, ["#5aa9a2"]), bracketed(F, 1.2);
  } }),
};
