// A sculpted height map. Units are CSS pixels at the design size; z is how far
// a surface stands out from the glass. Everything here only adds clay: a stamp
// keeps whichever surface is higher, so leaves overlap like modelled terracotta.

export const MAT = { glaze: 0, ground: 1, pearl: 2, brass: 3, enamel: 4, glass: 5, pane: 6, mortar: 7, bronze: 8, clay: 9, steel: 10, paint: 11, shade: 12, brick: 13, frost: 14 };

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (t) => t * t * (3 - 2 * t);

// A moulding profile from [width, zStart, zEnd, kind] pieces.
export function profile(pieces) {
  const total = pieces.reduce((n, p) => n + p[0], 0);
  const at = (d) => {
    for (const p of pieces) {
      const w = p[0], a = p[1], b = p[2], kind = p[3];
      if (d <= w) {
        const t = Math.max(0, d / w);
        if (kind === "torus") return a + (b - a) * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2));
        if (kind === "ovolo") return a + (b - a) * Math.sqrt(1 - (1 - t) ** 2);
        if (kind === "cavetto") return a + (b - a) * (1 - Math.sqrt(1 - t * t));
        if (kind === "cyma") return a + (b - a) * smooth(t);
        return a + (b - a) * t;
      }
      d -= w;
    }
    return pieces.at(-1)[2];
  };
  return { total, at };
}

export class Relief {
  constructor(w, h, s) {
    this.w = w;
    this.h = h;
    this.s = s;
    this.W = Math.round(w * s);
    this.H = Math.round(h * s);
    const n = this.W * this.H;
    this.z = new Float32Array(new SharedArrayBuffer(n * 4));
    this.m = new Uint8Array(new SharedArrayBuffer(n));
    this.tone = new Uint8Array(n).fill(128);
  }

  // Visit cells in a rectangle; fn(x, y, currentZ, index) returns a new z or undefined.
  each(x0, y0, x1, y1, fn, mat) {
    const { s, W, H, z, m } = this;
    const i0 = Math.max(0, Math.round(x0 * s)), i1 = Math.min(W, Math.round(x1 * s));
    const j0 = Math.max(0, Math.round(y0 * s)), j1 = Math.min(H, Math.round(y1 * s));
    for (let j = j0; j < j1; j++) {
      const y = (j + 0.5) / s;
      for (let i = i0; i < i1; i++) {
        const k = j * W + i;
        const v = fn((i + 0.5) / s, y, z[k], k);
        if (v !== undefined) {
          z[k] = v;
          if (mat !== undefined) m[k] = mat;
        }
      }
    }
  }

  add(x0, y0, x1, y1, fn, mat) {
    this.each(x0, y0, x1, y1, (x, y, cur) => {
      const v = fn(x, y);
      return v !== undefined && v > cur ? v : undefined;
    }, mat);
  }

  box(x0, y0, x1, y1, z, mat, bevel = 0) {
    this.each(x0, y0, x1, y1, (x, y) => {
      if (!bevel) return z;
      const d = Math.min(x - x0, x1 - x, y - y0, y1 - y);
      return d < bevel ? z - (bevel - d) * 0.8 : z;
    }, mat);
  }

  // A moulding that runs round a rectangle, mitred at the corners.
  frame(x0, y0, x1, y1, prof, mat, z0 = 0) {
    const t = prof.total;
    this.each(x0 - t, y0 - t, x1 + t, y1 + t, (x, y) => {
      const d = Math.max(x0 - x, x - x1, y0 - y, y - y1);
      return d >= 0 ? z0 + prof.at(d) : undefined;
    }, mat);
  }

  runX(x0, x1, y0, prof, mat, flip) {
    this.each(x0, y0, x1, y0 + prof.total, (x, y) => prof.at(flip ? prof.total - (y - y0) : y - y0), mat);
  }

  runY(y0, y1, x0, prof, mat) {
    this.each(x0, y0, x0 + prof.total, y1, (x) => prof.at(x - x0), mat);
  }

  ball(x, y, r, z, mat = MAT.glaze, flat = 1) {
    this.add(x - r, y - r, x + r, y + r, (px, py) => {
      const q = 1 - ((px - x) ** 2 + (py - y) ** 2) / (r * r);
      return q > 0 ? z + Math.sqrt(q) * r * flat : undefined;
    }, mat);
  }

  ring(x, y, r, w, z, h, mat = MAT.glaze) {
    const o = r + w;
    this.add(x - o, y - o, x + o, y + o, (px, py) => {
      const v = (Math.hypot(px - x, py - y) - r) / w;
      return v > -1 && v < 1 ? z + h * Math.sqrt(1 - v * v) : undefined;
    }, mat);
  }

  // A tapering ribbed stem along points [x, y]. flutes cuts grooves along it.
  stem(pts, w0, w1, z, h, { flutes = 0, mat = MAT.glaze } = {}) {
    const n = pts.length - 1;
    for (let c = 0; c < n; c += 6) {
      const part = pts.slice(Math.max(0, c - 1), Math.min(n, c + 7) + 1);
      const first = Math.max(0, c - 1);
      const pad = Math.max(w0, w1);
      const xs = Float64Array.from(part, (p) => p[0]), ys = Float64Array.from(part, (p) => p[1]);
      this.add(Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad, (x, y) => {
        let best = 1e9, bt = 0;
        for (let i = 0; i < part.length - 1; i++) {
          const ax = xs[i], ay = ys[i], dx = xs[i + 1] - ax, dy = ys[i + 1] - ay;
          let u = ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1);
          u = u < 0 ? 0 : u > 1 ? 1 : u;
          const d = (x - ax - u * dx) ** 2 + (y - ay - u * dy) ** 2;
          if (d < best) { best = d; bt = first + i + u; }
        }
        // a chunk only draws round its ends where the stem itself ends
        if ((first > 0 && bt <= first + 0.001) || (first + part.length - 1 < n && bt >= first + part.length - 1.001)) return;
        const v = Math.sqrt(best) / (w0 + (w1 - w0) * (bt / n));
        if (v >= 1) return;
        const body = Math.sqrt(1 - v * v);
        const cut = flutes ? 0.3 * (0.5 - 0.5 * Math.cos(v * Math.PI * flutes)) : 0;
        return z + h * body * (1 - cut);
      }, mat);
    }
  }

  // One pointed leaf blade: cupped, with a sharp central vein, lifting to its tip.
  blade(x, y, ang, len, w, curl, z0, z1, crown = 3, mat = MAT.glaze) {
    const N = 9, pts = [[x, y]];
    let px = x, py = y;
    for (let i = 1; i <= N; i++) {
      const a = ang + curl * ((i - 0.5) / N);
      px += (Math.cos(a) * len) / N;
      py += (Math.sin(a) * len) / N;
      pts.push([px, py]);
    }
    const xs = Float64Array.from(pts, (p) => p[0]), ys = Float64Array.from(pts, (p) => p[1]);
    const reach = (w + 0.15) ** 2;
    this.add(Math.min(...xs) - w, Math.min(...ys) - w, Math.max(...xs) + w, Math.max(...ys) + w, (qx, qy) => {
      let best = 1e9, t = 0;
      for (let i = 0; i < N; i++) {
        const ax = xs[i], ay = ys[i], dx = xs[i + 1] - ax, dy = ys[i + 1] - ay;
        let u = ((qx - ax) * dx + (qy - ay) * dy) / (dx * dx + dy * dy);
        u = u < 0 ? 0 : u > 1 ? 1 : u;
        const d = (qx - ax - u * dx) ** 2 + (qy - ay - u * dy) ** 2;
        if (d < best) { best = d; t = (i + u) / N; }
      }
      if (best > reach) return;
      const half = w * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.62)), 0.85) + 0.15;
      const v = Math.sqrt(best) / half;
      if (v >= 1) return;
      const vein = Math.exp(-((v * 4.2) ** 2)) * crown * 0.5 * (1 - t);
      return z0 + (z1 - z0) * t * t + crown * Math.pow(1 - v * v, 0.55) - vein;
    }, mat);
  }

  // A lobed leaf: fleshy side lobes that hook outwards, then the main blade over
  // them. Lobes nearer the tip sit higher, so each one shades the next.
  leaf(x, y, ang, len, w, curl, z0, z1, rand, pairs = 2) {
    for (let i = 0; i < pairs; i++) {
      const t = 0.1 + (0.5 * i) / pairs, a = ang + curl * t * 0.5, rise = z0 + (z1 - z0) * t;
      const sx = x + Math.cos(a) * len * t, sy = y + Math.sin(a) * len * t;
      const l = len * (0.6 - 0.28 * t) * (0.92 + rand() * 0.16);
      for (const side of [-1, 1])
        this.blade(sx, sy, ang + curl * t + side * (0.92 - 0.35 * t), l, w * (0.86 - 0.3 * t), -side * 0.9, rise, rise + (z1 - z0) * 0.7, w * 0.62);
    }
    this.blade(x, y, ang, len, w * 0.92, curl, z0 + w * 0.3, z1 + w * 0.3, w * 0.72);
  }

  // A Sullivan "efflorescence": a fan of leaves with a cluster of seed pearls.
  burst(x, y, ang, size, z, rand, { n = 5, fan = 2.3, pearls = 3, lift = 14, mat = MAT.pearl } = {}) {
    const order = [...Array(n).keys()].sort((a, b) => Math.abs(b - (n - 1) / 2) - Math.abs(a - (n - 1) / 2));
    for (const i of order) {
      const f = n === 1 ? 0 : i / (n - 1) - 0.5;
      const l = size * (1 - Math.abs(f) * 0.4) * (0.94 + rand() * 0.12);
      const up = (1 - 2 * Math.abs(f)) * lift * 0.45;
      this.leaf(x, y, ang + f * fan, l, size * 0.17, f * 1.5 + (rand() - 0.5) * 0.25, z + up, z + lift + up, rand);
    }
    for (let i = 0; i < pearls; i++) {
      const a = ang + Math.PI + (i - (pearls - 1) / 2) * 1.15, r = size * 0.125;
      this.ball(x + Math.cos(a) * r * 1.15, y + Math.sin(a) * r * 1.15, r, z + lift * 0.6, mat);
    }
  }

  groove(x0, y0, x1, y1, depth = 1.6) {
    this.each(x0, y0, x1, y1, (x, y, cur, k) => {
      if (this.m[k] !== MAT.glaze && this.m[k] !== MAT.ground) return;
      this.m[k] = MAT.mortar;
      return cur - depth;
    });
  }

  tint(x0, y0, x1, y1, t) {
    const { s, W, H } = this;
    for (let j = Math.max(0, Math.round(y0 * s)); j < Math.min(H, Math.round(y1 * s)); j++)
      this.tone.fill(128 + t * 127, j * W + Math.max(0, Math.round(x0 * s)), j * W + Math.min(W, Math.round(x1 * s)));
  }
}
