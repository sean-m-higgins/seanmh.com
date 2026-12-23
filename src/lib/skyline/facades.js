// Facade types. Each fills a Face region [v0,v1] in metres; detail follows size on screen.
import { T, alpha, clamp, lerp, mix } from "./core.js";

const fit = (len, unit) => {
  const n = Math.max(1, Math.round(len / unit));
  return [n, len / n];
};

/** One window: glass, then as much joinery as the scale can carry. */
export function win(F, u0, v0, u1, v1, o = {}) {
  const { pal, R } = F, r = R(), wpx = (u1 - u0) * F.upx, hpx = (v1 - v0) * F.ppm;
  const lit = r < F.litP * (o.lit ?? 1);
  const q = R();
  F.rect(lit ? (R() < 0.7 ? pal.lit : pal.warm) : q < 0.1 ? pal.sky : q < 0.36 ? pal.glass2 : pal.glass, u0, v0, u1, v1);
  if (lit && wpx * hpx > 5) F.light(u0, v0, u1, v1);
  if (wpx < 4.5 || hpx < 6) return;
  const th = 1.1 / F.ppm, tw = Math.min((u1 - u0) * 0.2, 1.1 / F.upx);
  if (!lit) {
    F.rect(pal.ink, u0, v1 - th * 1.2, u1, v1); // reveal shadow under the lintel
    F.rect(pal.ink, u0, v0, u0 + tw, v1);
    if (q > 0.7 && hpx > 8) F.rect(pal.blind, u0 + tw, q > 0.85 ? (v0 + v1) / 2 : lerp(v0, v1, 0.68), u1, v1 - th * 1.2); // blind
  }
  F.rect(pal.hi, u0 - tw, v0 - th * 1.3, u1 + tw, v0); // sill
  if (hpx > 9) F.hair(u0 + tw, (v0 + v1) / 2, u1, (v0 + v1) / 2, 0.8, lit ? pal.warm : pal.wall);
  if (wpx > 10 || o.mullion) F.hair((u0 + u1) / 2, v0, (u0 + u1) / 2, v1, 0.8, lit ? pal.warm : pal.wall);
}

const small = (F, fh) => fh * F.ppm < 3.1;

const TYPES = {
  // brick or stone wall with separate windows, singly or in pairs
  punched(F, v0, v1, o) {
    const [n, fh] = fit(v1 - v0, o.fh ?? 3.7), [m, bay] = fit(F.w - 1.6, o.bay ?? 4.2), per = o.per ?? 1;
    const ww = (bay * (o.ww ?? 0.5)) / per, gap = per > 1 ? 0.35 : 0;
    for (let c = 0; c < m; c++) {
      const cx = 0.8 + bay * (c + 0.5), left = cx - (ww * per + gap * (per - 1)) / 2;
      for (let r = 0; r < n; r++) {
        const v = v0 + r * fh;
        for (let k = 0; k < per; k++) {
          const u = left + k * (ww + gap);
          win(F, u, v + fh * 0.26, u + ww, v + fh * 0.8, o);
        }
      }
    }
    if (F.ppm > 2 && o.courses !== false)
      for (let r = 0; r <= n; r += o.belt ?? 1) F.hair(0, v0 + r * fh, F.w, v0 + r * fh, 0.6, F.pal.lo);
  },
  // the Chicago window: fixed pane between two narrow sashes, steel frame showing
  chicago(F, v0, v1, o) {
    const [n, fh] = fit(v1 - v0, o.fh ?? 4), [m, bay] = fit(F.w, o.bay ?? 6.4);
    for (let r = 0; r < n; r++) {
      const v = v0 + r * fh, a = v + fh * 0.3, b = v + fh * 0.86;
      for (let c = 0; c < m; c++) {
        const u = c * bay + bay * 0.1, w = bay * 0.8;
        win(F, u, a, u + w * 0.2, b, o);
        win(F, u + w * 0.23, a, u + w * 0.77, b, { ...o, mullion: false });
        win(F, u + w * 0.8, a, u + w, b, o);
      }
      if (F.ppm > 2.4) F.rect(F.pal.lo, 0, v + fh * 0.05, F.w, v + fh * 0.13);
    }
    if (F.ppm > 2) for (let c = 0; c <= m; c++) F.hair(c * bay, v0, c * bay, v1, 0.7, F.pal.ink2);
  },
  // strong vertical piers, windows and spandrels sunk between them
  piers(F, v0, v1, o) {
    const [m, bay] = fit(F.w - 1.2, o.bay ?? 3.2), [n, fh] = fit(v1 - v0, o.fh ?? 3.8), pw = o.pw ?? 0.42;
    const { pal } = F, tiny = small(F, fh);
    for (let c = 0; c < m; c++) {
      const u0 = 0.6 + c * bay + (bay * pw) / 2, u1 = u0 + bay * (1 - pw);
      F.rect(tiny ? pal.glass2 : pal.lo2, u0, v0, u1, v1 - fh * 0.15);
      if (tiny) continue;
      for (let r = 0; r < n; r++) win(F, u0, v0 + (r + 0.3) * fh, u1, v0 + (r + 0.86) * fh, o);
      if (bay * F.upx > 5) F.rect(pal.hi, u0 - bay * pw * 0.75, v0, u0 - bay * pw * 0.45, v1);
    }
    if (tiny) for (let r = 1; r < n; r += 2) F.hair(0, v0 + r * fh, F.w, v0 + r * fh, 0.5, pal.wall);
  },
  // Miesian grid: dark glass, fine I-beam mullions
  mies(F, v0, v1, o) {
    const [n, fh] = fit(v1 - v0, o.fh ?? 3.8), [m, bay] = fit(F.w, o.bay ?? 1.6), { pal } = F;
    const step = Math.max(1, Math.ceil(2.6 / (bay * F.upx)));
    F.rect(pal.glass, 0, v0, F.w, v1);
    for (let r = 0; r < n; r++) {
      const v = v0 + r * fh;
      // offices lit, or blinds drawn, in runs along a floor
      for (let u = F.R() * 6; u < F.w - 2; ) {
        const w = Math.min(F.w - u, bay * (1 + Math.floor(F.R() * 7))), k = F.R();
        if (k < F.litP * 1.6) {
          F.rect(pal.lit, u, v + fh * 0.32, u + w, v + fh * 0.88);
          F.light(u, v + fh * 0.32, u + w, v + fh * 0.88);
        } else if (k < 0.3) F.rect(pal.glass2, u, v + fh * 0.3, u + w, v + fh * 0.9);
        else if (k > 0.965) F.rect(pal.sky, u, v + fh * 0.3, u + w, v + fh * 0.9);
        u += w + F.R() * bay * 9;
      }
      F.rect(pal.wall, 0, v, F.w, v + fh * 0.24);
    }
    for (let c = 0; c <= m; c += step) F.hair(c * bay, v0, c * bay, v1, clamp(F.ppm * 0.16, 0.45, 1.1), c % (step * 4) ? pal.wall : pal.hi);
  },
  // horizontal bands of glass
  ribbon(F, v0, v1, o) {
    const [n, fh] = fit(v1 - v0, o.fh ?? 3.9), [m, bay] = fit(F.w, o.bay ?? 3), { pal } = F, k = o.solid ?? 0.44;
    for (let r = 0; r < n; r++) {
      const a = v0 + (r + k) * fh, b = v0 + (r + 1) * fh;
      F.rect(pal.glass, 0.5, a, F.w - 0.5, b);
      for (let c = 0; c < m; c++) {
        const q = F.R();
        if (q < F.litP) (F.rect(pal.lit, c * bay + 0.2, a, (c + 1) * bay - 0.2, b), F.light(c * bay + 0.2, a, (c + 1) * bay - 0.2, b));
        else if (q < 0.22) F.rect(pal.glass2, c * bay + 0.2, a, (c + 1) * bay - 0.2, b);
        else if (q > 0.93) F.rect(pal.sky, c * bay + 0.2, a, (c + 1) * bay - 0.2, b);
      }
      if (fh * F.ppm > 5) F.rect(pal.hi, 0, a - 0.35, F.w, a), F.rect(pal.ink, 0.5, b - 0.3, F.w - 0.5, b);
    }
    if (bay * F.upx > 4) for (let c = 1; c < m; c++) F.hair(c * bay, v0, c * bay, v1, 0.6, pal.wall);
  },
  // flats: slab edges, deep balconies in stacks, glass between
  balcony(F, v0, v1, o) {
    const [n, fh] = fit(v1 - v0, o.fh ?? 3), [m, bay] = fit(F.w, o.bay ?? 7), { pal } = F;
    const off = o.phase ?? (F.R() < 0.5 ? 0 : 1);
    for (let c = 0; c < m; c++) {
      const u = c * bay, bal = (c + off) % 2 === 0;
      if (bal) F.rect(pal.lo2, u, v0, u + bay, v1);
      for (let r = 0; r < n; r++) {
        const v = v0 + r * fh;
        if (bal) {
          win(F, u + bay * 0.12, v + fh * 0.12, u + bay * 0.88, v + fh * 0.86, { lit: 1.2 });
          F.rect(pal.hi, u, v, u + bay, v + fh * 0.13);
          if (fh * F.ppm > 7) for (let b = 0.5; b < bay; b += 0.7) F.hair(u + b, v, u + b, v + fh * 0.4, 0.5, pal.hi);
          if (fh * F.ppm > 4) F.hair(u, v + fh * 0.42, u + bay, v + fh * 0.42, 0.7, pal.hi);
        } else {
          win(F, u + bay * 0.12, v + fh * 0.22, u + bay * 0.44, v + fh * 0.84);
          win(F, u + bay * 0.56, v + fh * 0.22, u + bay * 0.88, v + fh * 0.84);
        }
      }
    }
  },
  // pale curtain wall holding pieces of sky and neighbouring towers
  curtain(F, v0, v1, o) {
    const [n, fh] = fit(v1 - v0, o.fh ?? 4), [m, bay] = fit(F.w, o.bay ?? 3), { pal, R } = F;
    F.rect(pal.glass2, 0, v0, F.w, v1);
    const H = v1 - v0, edge = [];
    for (let c = 0; c <= m; c++) edge.push(0);
    // reflected skyline: blocks of dark below, sky above, broken at each pane
    let h = H * (0.2 + R() * 0.4), left = 0;
    for (let c = 0; c < m; c++) {
      if (left-- <= 0) (h = H * (0.12 + R() * 0.55)), (left = 1 + Math.floor(R() * 4));
      edge[c] = h;
    }
    for (let c = 0; c < m; c++)
      for (let r = 0; r < n; r++) {
        const v = v0 + r * fh, inSky = r * fh > edge[c] + (R() - 0.5) * fh * 1.6, q = R();
        const lit = q < F.litP * 0.8;
        const col = lit ? pal.lit : inSky ? (q < 0.55 ? pal.sky : q < 0.8 ? pal.wall : pal.hi) : q < 0.3 ? pal.glass : null;
        if (col) F.rect(col, c * bay, v + fh * 0.08, (c + 1) * bay, v + fh * 0.97);
        if (lit) F.light(c * bay, v + fh * 0.08, (c + 1) * bay, v + fh * 0.97);
      }
    if (!small(F, fh)) {
      for (let r = 0; r <= n; r++) F.hair(0, v0 + r * fh, F.w, v0 + r * fh, fh * F.ppm > 8 ? 1 : 0.6, pal.lo2);
      if (bay * F.upx > 3) for (let c = 0; c <= m; c++) F.hair(c * bay, v0, c * bay, v1, 0.6, pal.lo2);
    }
  },
  // concrete egg-crate: deep square cells with a slanting shadow in each
  egg(F, v0, v1, o) {
    const [n, fh] = fit(v1 - v0, o.fh ?? 3.7), [m, bay] = fit(F.w, o.bay ?? 3.7), { pal } = F;
    for (let c = 0; c < m; c++)
      for (let r = 0; r < n; r++) {
        const u0 = (c + 0.17) * bay, u1 = (c + 0.83) * bay, a = v0 + (r + 0.2) * fh, b = v0 + (r + 0.84) * fh;
        win(F, u0, a, u1, b, o);
        if (fh * F.ppm > 5) F.add(pal.ink, [F.pt(u0, a), F.pt(u0 + (u1 - u0) * 0.42, b), F.pt(u0, b)]);
      }
  },
  // brick loft: broad many-paned windows, arched at the top floor
  loft(F, v0, v1, o) {
    const [n, fh] = fit(v1 - v0, o.fh ?? 4.6), [m, bay] = fit(F.w - 1, o.bay ?? 6), { pal } = F;
    for (let c = 0; c < m; c++) {
      const u0 = 0.5 + (c + 0.16) * bay, u1 = 0.5 + (c + 0.84) * bay;
      for (let r = 0; r < n; r++) {
        const a = v0 + (r + 0.2) * fh, b = v0 + (r + 0.84) * fh, lit = F.R() < F.litP * 1.4;
        const arch = r === n - 1 && o.arch, col = lit ? pal.lit : pal.glass;
        if (arch) {
          const mid = (u0 + u1) / 2, k = (u1 - u0) / 2, pts = [F.pt(u0, a), F.pt(u1, a)];
          for (let i = 0; i <= 8; i++) pts.push(F.pt(mid + k * Math.cos((i / 8) * Math.PI), b - fh * 0.2 + fh * 0.28 * Math.sin((i / 8) * Math.PI)));
          F.add(col, pts);
        } else F.rect(col, u0, a, u1, b);
        if (lit) F.light(u0, a, u1, b);
        if (!lit && F.R() < 0.3) F.rect(pal.glass2, u0, a, u1, a + (b - a) * F.R());
        if (fh * F.ppm > 9) {
          const pn = Math.max(2, Math.round((u1 - u0) / 1.1));
          for (let i = 1; i < pn; i++) {
            const u = u0 + ((u1 - u0) * i) / pn;
            F.hair(u, a, u, b, i % 2 ? 0.6 : 1, lit ? pal.warm : pal.wall);
          }
          for (let i = 1; i < 4; i++) F.hair(u0, a + ((b - a) * i) / 4, u1, a + ((b - a) * i) / 4, 0.6, lit ? pal.warm : pal.wall);
          F.rect(pal.hi, u0 - 0.2, a - 0.32, u1 + 0.2, a);
          if (!arch) F.rect(pal.lo, u0 - 0.2, b, u1 + 0.2, b + 0.4);
        }
      }
    }
  },
  // open parking decks
  garage(F, v0, v1) {
    const [n, fh] = fit(v1 - v0, 3), { pal, R } = F;
    for (let r = 0; r < n; r++) {
      const v = v0 + r * fh;
      F.rect(pal.ink, 0.6, v + fh * 0.42, F.w - 0.6, v + fh * 0.97);
      if (F.ppm > 3) for (let u = 1 + R() * 2; u < F.w - 5; u += 2.6 + R() * 5) F.rect(R() < 0.5 ? pal.lo : pal.sky, u, v + fh * 0.42, u + 1.9, v + fh * 0.62);
    }
    for (let u = 0; u < F.w; u += 7) F.rect(pal.wall, u, v0, u + 0.8, v1);
  },
  // party wall: hardly a window, all weather and patching
  blank(F, v0, v1) {
    const { pal, R } = F, H = v1 - v0;
    for (let i = 0; i < 5; i++) {
      const u = R() * F.w * 0.8, v = v0 + R() * H * 0.8;
      F.rect(i % 2 ? pal.stain : pal.patch, u, v, u + F.w * (0.1 + R() * 0.2), v + H * (0.05 + R() * 0.2));
    }
    for (let r = 1; r * 4.4 < H; r++) if (R() < 0.6) win(F, F.w * 0.7, v0 + r * 4.4, F.w * 0.7 + 1.6, v0 + r * 4.4 + 2.2);
  },
};
export const TYPE_NAMES = Object.keys(TYPES);

/** Patches of brick coursing, dense near corners and thinning out, as a pen would. */
function bricks(F) {
  const { R, pal } = F, step = 0.62;
  for (let v = step; v < F.h; v += step) {
    let u = R() * 1.2;
    while (u < F.w) {
      const near = Math.min(u, F.w - u) / F.w, keep = 0.14 + (0.5 - near) * 0.75;
      const len = 0.9 + R() * 1.5;
      if (R() < keep * keep * 2.6) F.hair(u, v, Math.min(F.w, u + len), v, 0.7, pal.lo2);
      u += len + 0.4;
    }
  }
}

/** Street level: glazed shopfronts, or a stone arcade. */
function base(F, h, arcade) {
  const { pal } = F, [m, bay] = fit(F.w, arcade ? 5.4 : 5);
  F.rect(pal.lo, 0, 0, F.w, h);
  for (let c = 0; c < m; c++) {
    const u0 = (c + 0.14) * bay, u1 = (c + 0.86) * bay, warm = F.R() < 0.4;
    if (arcade) {
      const mid = (u0 + u1) / 2, k = (u1 - u0) / 2, pts = [F.pt(u0, 0), F.pt(u1, 0)];
      for (let i = 0; i <= 8; i++) pts.push(F.pt(mid + k * Math.cos((i / 8) * Math.PI), h * 0.55 + h * 0.32 * Math.sin((i / 8) * Math.PI)));
      F.add(warm ? pal.warm : pal.glass, pts);
    } else F.rect(warm ? pal.warm : pal.glass, u0, 0.5, u1, h * 0.76);
  }
  F.rect(pal.hi, -0.3, h * 0.9, F.w + 0.3, h, 0.4);
}

function cornice(F, size) {
  const { pal, h, w } = F, s = size;
  F.flush();
  F.rect(pal.lo2, 0, h - s * 1.7, w, h - s); // its shadow on the wall
  F.rect(pal.wall, -s * 0.4, h - s, w + s * 0.4, h, s * 0.5);
  F.rect(pal.hi, -s * 0.5, h - s * 0.35, w + s * 0.5, h + s * 0.08, s * 0.6);
  F.flush();
  if (F.ppm > 2.6) {
    const [m, b] = fit(w, 1.5);
    for (let i = 0; i < m; i++) F.rect(pal.lo2, (i + 0.25) * b, h - s, (i + 0.7) * b, h - s * 0.55, s * 0.5);
    F.hair(-s * 0.4, h - s, w + s * 0.4, h - s, 0.8, pal.ink, s * 0.5);
  }
}

/** Paint one wall completely. */
export function paint(F, spec, skip) {
  const { pen, pal } = F, out = F.outline(), xs = out.map((p) => p[0]), ys = out.map((p) => p[1]);
  if (Math.max(...xs) < -30 || Math.min(...xs) > pen.cam.W + 30 || Math.min(...ys) > pen.cam.H + 60) return;
  if (Math.max(...xs) - Math.min(...xs) < 0.7) return;
  const o = { ...spec }, from = pen.lights.length;
  pen.poly(out, pal.wall);
  // aerial wash: near walls sink into street shadow, far ones into lake air
  const b = o.base ?? 0, cap = o.cap ?? 0;
  if (b) base(F, b, o.arcade), F.flush();
  if (F.upx * 3 > 0.9 && o.type !== "none") (TYPES[o.type] ?? TYPES.punched)(F, b, F.h - cap, o);
  F.flush();
  if (o.type === "loft" || o.brick) if (F.ppm > 6 && !pen.simple) bricks(F);
  if (o.quoins && F.ppm > 2)
    for (let v = b; v < F.h - cap; v += 2.4) for (const u of [0, F.w - 1.3]) F.rect(pal.hi, u, v, u + (Math.round(v / 2.4) % 2 ? 1.3 : 0.8), v + 1.3), F.hair(u, v, u + 1.3, v, 0.5, pal.lo2);
  F.flush();
  if (o.belts) for (const k of o.belts) F.rect(pal.hi, 0, F.h * k, F.w, F.h * k + 1, 0.3), F.rect(pal.lo2, 0, F.h * k - 0.6, F.w, F.h * k, 0);
  F.flush();
  o.extra?.(F);
  F.flush();
  if (!pen.simple) F.castShadow(skip, o.shadow ?? 1, o.cool);
  wash(F, out, ys);
  if (F.t < 0.25 && !pen.simple && F.ppm > 1.5) {
    const g = clamp(F.ppm * 1.3, 4, 8.5);
    pen.hatch(out, g, clamp(F.ppm * 0.14, 0.45, 1), alpha(pal.ink, 0.3), 1.05);
  }
  // lamps are not dimmed by the shadow of the building next door
  const bars = [];
  for (const { q } of pen.lights.slice(from)) {
    F.add(pal.lit, q);
    const w = Math.abs(q[1][0] - q[0][0]), h = Math.abs(q[3][1] - q[0][1]), nx = Math.round(w / 6.5), ny = Math.round(h / 8);
    const at = (s, t) => [0, 1].map((k) => lerp(lerp(q[0][k], q[1][k], s), lerp(q[3][k], q[2][k], s), t));
    if (F.ppm > 3) for (let i = 1; i < nx; i++) bars.push([at(i / nx, 0), at(i / nx, 1)]);
    if (F.ppm > 3) for (let i = 1; i < ny; i++) bars.push([at(0, i / ny), at(1, i / ny)]);
  }
  F.flush();
  for (const b of bars) pen.line(b, 0.9, pen.at(T.brassDark, F.Z));
  F.after?.forEach((draw) => draw()), F.flush(); // what hangs in front of the windows
  if (o.cornice) cornice(F, o.cornice);
  const w = clamp(F.ppm * 0.3, 0.5, 1.9);
  pen.inkPoly(out, w, alpha(pal.ink, F.ppm > 1.7 ? 0.9 : 0.6));
}

export function wash(F, out, ys = out.map((p) => p[1])) {
  const { pen } = F, y0 = Math.min(...ys), y1 = Math.max(...ys), c = pen.ctx, k = pen.haze(F.Z);
  const g = c.createLinearGradient(0, y0, 0, y1);
  const far = k > 0.3, col = far ? mix("#d3ece6", T.cream, 0.15) : T.deep;
  g.addColorStop(0, alpha(col, 0));
  g.addColorStop(0.45, alpha(col, far ? 0.05 : 0.03));
  g.addColorStop(1, alpha(col, far ? 0.6 * clamp((k - 0.3) * 3) : 0.34 * (1 - k * 3)));
  pen.path(out);
  c.fillStyle = g;
  c.fill();
}
