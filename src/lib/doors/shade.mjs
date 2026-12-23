// Lights a relief. Input: raster layers of a scene. Output: 8-bit RGB.
// Heights are in drawing units; the light is low, warm and to the left.
const lin = Float32Array.from({ length: 256 }, (_, i) => {
  const c = i / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});
const srgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => ((v = clamp((v - a) / (b - a))), v * v * (3 - 2 * v));

/** Exact distance to the nearest zero pixel (Felzenszwalb), in pixels. */
export function edt(mask, w, h, invert = false) {
  const INF = 1e12, f = new Float32Array(w * h);
  for (let i = 0; i < f.length; i++) f[i] = mask[i] > 127 !== invert ? INF : 0;
  const m = Math.max(w, h), g = new Float64Array(m), v = new Int32Array(m), z = new Float64Array(m + 1);
  const pass = (len, off, stride) => {
    for (let q = 0; q < len; q++) g[q] = f[off + q * stride];
    let k = 0;
    v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < len; q++) {
      let s;
      do { const r = v[k]; s = (g[q] + q * q - g[r] - r * r) / (2 * q - 2 * r); } while (s <= z[k] && --k > -1);
      v[++k] = q; z[k] = s; z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; f[off + q * stride] = (q - v[k]) ** 2 + g[v[k]]; }
  };
  for (let x = 0; x < w; x++) pass(h, x, w);
  for (let y = 0; y < h; y++) pass(w, y * w, 1);
  for (let i = 0; i < f.length; i++) f[i] = Math.sqrt(f[i]);
  return f;
}

/** Three box passes: close to a gaussian. */
export function blur(src, w, h, r) {
  r = Math.max(1, Math.round(r));
  let a = src, b = new Float32Array(src.length);
  const run = (inp, out, len, lines, st, ls) => {
    const k = 1 / (2 * r + 1);
    for (let l = 0; l < lines; l++) {
      const o = l * ls;
      let sum = 0;
      for (let i = -r; i <= r; i++) sum += inp[o + clamp(i, 0, len - 1) * st];
      for (let i = 0; i < len; i++) {
        out[o + i * st] = sum * k;
        sum += inp[o + Math.min(i + r + 1, len - 1) * st] - inp[o + Math.max(i - r, 0) * st];
      }
    }
  };
  for (let p = 0; p < 2; p++) {
    const c = new Float32Array(src.length);
    run(a, b, w, h, 1, w);
    run(b, c, h, w, w, 1);
    a = c;
  }
  return a;
}

/** Seeded value noise. */
export function noise2(seed) {
  const h = (x, y) => {
    let t = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1274126177);
    t = Math.imul(t ^ (t >>> 13), 1274126177);
    return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
  };
  return (x, y) => {
    const X = Math.floor(x), Y = Math.floor(y);
    let u = x - X, v = y - Y;
    u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    return (h(X, Y) * (1 - u) + h(X + 1, Y) * u) * (1 - v) + (h(X, Y + 1) * (1 - u) + h(X + 1, Y + 1) * u) * v;
  };
}
export const fbm = (n, x, y, o = 4) => {
  let s = 0, a = 0.5, t = 0;
  for (let i = 0; i < o; i++) { s += a * n(x, y); t += a; x = x * 2.03 + 17.1; y = y * 2.01 + 9.7; a *= 0.5; }
  return s / t;
};

// The lobby, seen in the metal: a tall warm lamp low on the left, a cool
// window high on the right, a dark floor, the dim room behind the viewer.
function room(x, y, z, rough, out) {
  const lobe = (dx, dy, dz, w) => Math.exp((x * dx + y * dy + z * dz - 1) / (w + rough));
  const lamp = lobe(-0.8, 0.1, 0.59, 0.05), halo = lobe(-0.6, 0.12, 0.79, 0.16), win = lobe(0.5, 0.62, 0.6, 0.07), rim = lobe(0.93, -0.1, 0.35, 0.05);
  const up = smooth(-0.75, 0.75, y), front = smooth(0.8, 1, z);
  out[0] = 0.07 + up * 0.12 + lamp * 3.6 + halo * 0.62 + win * 0.5 + rim * 0.25 + front * 0.1;
  out[1] = 0.065 + up * 0.15 + lamp * 2.9 + halo * 0.47 + win * 0.68 + rim * 0.33 + front * 0.09;
  out[2] = 0.06 + up * 0.16 + lamp * 1.95 + halo * 0.31 + win * 0.72 + rim * 0.36 + front * 0.075;
}

// Sea-green marble, book-matched about the seam, with pale veins that branch.
function marble(U, V, n1, n2, n3, out) {
  const x = Math.abs(U) + V * 0.35, y = V - Math.abs(U) * 0.18;
  const wx = (fbm(n1, x * 0.009, y * 0.009, 5) - 0.5) * 150, wy = (fbm(n2, x * 0.009, y * 0.009, 5) - 0.5) * 150;
  const vein = (f, o, w) => Math.exp(-Math.abs(fbm(n3, (x + wx) * f + o, (y + wy) * f * 0.55 + o, 4) - 0.5) / w);
  const cloud = fbm(n1, (x + wx) * 0.012 + 9, (y + wy) * 0.012, 5);
  const v = clamp(vein(0.011, 3, 0.0035) * 0.62 * smooth(0.36, 0.6, cloud) + vein(0.03, 20, 0.004) * 0.24 + vein(0.055, 80, 0.006) * 0.1 + vein(0.006, 50, 0.0018) * 0.6);
  const b = smooth(0.25, 0.75, cloud);
  out[0] = 0.0035 + b * 0.012 + v * 0.3;
  out[1] = 0.022 + b * 0.05 + v * 0.46;
  out[2] = 0.03 + b * 0.062 + v * 0.47;
}

/**
 * layers: { color (rgb), wire, plate, cut } raster buffers w*h; box in units.
 * Height model: domed cloisons, chiselled plates, enamel that climbs slightly
 * where it meets the metal, engraving under the enamel and in the metal.
 */
export function shade({ color, wire, plate, cut, step, w, h, box, seed = 7, plateBevel = 3.4, plateH = 4.2, lampX = 560, foot = 1e4 }) {
  const px = w / box[2], N = w * h;
  const dp = blur(edt(plate, w, h), w, h, 1);
  // cloisons are domed by softening their coverage, which keeps slants smooth
  const dome = blur(Float32Array.from(wire, (v) => v / 255), w, h, 0.36 * px);
  const brass = new Uint8Array(N);
  for (let i = 0; i < N; i++) brass[i] = wire[i] > 127 || plate[i] > 127 ? 255 : 0;
  const de = edt(brass, w, h, true);
  const n1 = noise2(seed), n2 = noise2(seed + 1), n3 = noise2(seed + 2);
  let H = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    if (plate[i] > 127) {
      const t = Math.min(dp[i] / px / plateBevel, 1);
      H[i] = 0.8 + plateH * (t < 1 ? t * 0.93 + 0.07 * smooth(0, 1, t) : 1);
    } else if (wire[i] > 127) {
      H[i] = 0.3 + 1.9 * smooth(0.15, 1.05, dome[i]);
    } else H[i] = 0.55 * Math.exp(-de[i] / px / 1.5);
  }
  const cutF = new Float32Array(N);
  for (let i = 0; i < N; i++) cutF[i] = (cut[i] - 128) / 128;
  if (step) {
    // stone: eased arrises, metal rides on whatever level it stands on
    const lv = blur(Float32Array.from(step, (v) => (v / 255) * 14), w, h, 0.7 * px);
    for (let i = 0; i < N; i++) H[i] += lv[i];
  }
  const HS = blur(H, w, h, 0.42 * px);
  const wide = blur(H, w, h, 7 * px), tight = blur(H, w, h, 2 * px);
  const cutS = blur(cutF, w, h, Math.max(1, 0.16 * px));

  const out = Buffer.alloc(N * 3), L = [0, 0, 0], G = [0, 0, 0], M = [0, 0, 0];
  const [bx, by] = box, reach = 9, steps = 14;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, U = bx + x / px, V = by + y / px;
    const xl = x ? i - 1 : i, xr = x < w - 1 ? i + 1 : i, yu = y ? i - w : i, yd = y < h - 1 ? i + w : i;
    const isB = brass[i] > 0, isP = plate[i] > 127, isS = !isB && color[i * 3] > 240 && color[i * 3 + 1] < 20;
    // falls away from the lamp, which stands left of the doors
    const fall = 0.6 + 0.66 * Math.exp(-(((U + lampX) / 760) ** 2) - ((V - 250) / 470) ** 2);
    // shadow: walk toward the lamp
    let sh = 0;
    // nothing tall nearby, nothing to cast it
    if (wide[i] - HS[i] > 0.015 || HS[i] > 0.6) for (let k = 1; k <= steps; k++) {
      const d = (k / steps) * reach, sx = Math.round(x - d * px * 0.93), sy = Math.round(y - d * px * 0.36);
      if (sx < 0 || sy < 0) break;
      const over = HS[sy * w + sx] - HS[i] - d * 0.5;
      if (over > sh) sh = over;
    }
    const lit = 1 - 0.62 * smooth(0, 1.2, sh);
    const ao = clamp(1 - 0.115 * Math.max(0, wide[i] - HS[i]) - 0.16 * Math.max(0, tight[i] - HS[i]), 0.3, 1);
    // eye in front of the seam, so flat metal still turns through the room
    let vx = -U / 1500, vy = -(V - 380) / 1500;

    if (isB) {
      const g = isP ? 0.5 : 0.25;
      let gx = (HS[xr] - HS[xl]) * 0.5 * px + (cutS[xr] - cutS[xl]) * 0.5 * px * g;
      let gy = (HS[yd] - HS[yu]) * 0.5 * px + (cutS[yd] - cutS[yu]) * 0.5 * px * g;
      const flat = isP ? smooth(0.6, 0, Math.hypot(gx, gy)) : 0;
      // satin brushing and the slight wander of hand-finished plate
      const brush = (n1(U * 0.035 + V * 0.004, V * 2.6) - 0.5) * 1.1 + (n2(U * 0.09, V * 5.5) - 0.5) * 0.9;
      // stray scratches, two slants, only on the broad flats
      const s1 = Math.abs(n1(U * 0.11 + V * 0.23, V * 0.05 - U * 0.018 + 70) - 0.5), s2 = Math.abs(n3(U * 0.2 - V * 0.11, V * 0.04 + 30) - 0.5);
      const scr = flat * ((s1 < 0.006 ? 1 : 0) * (n2(U * 0.04, V * 0.09) > 0.62 ? 1 : 0) + (s2 < 0.005 ? 1 : 0) * (n1(U * 0.05, V * 0.05 + 9) > 0.66 ? 1 : 0));
      const wan = fbm(n3, U * 0.006, V * 0.03, 3) - 0.5;
      gx = clamp(gx, -1.5, 1.5) + flat * (wan * 0.2); gy = clamp(gy, -1.5, 1.5) + flat * (wan * 0.16 + brush * 0.13) + scr * 0.16;
      const m = 1 / Math.hypot(gx, gy, 1), nx = -gx * m, ny = gy * m, nz = m;
      const vl = 1 / Math.hypot(vx, vy, 1), dx = vx * vl, dy = -vy * vl, dz = vl;
      const nv = nx * dx + ny * dy + nz * dz;
      room(2 * nv * nx - dx, 2 * nv * ny - dy, 2 * nv * nz - dz, isP ? 0.13 : 0.08, L);
      // tarnish gathers low and in the cuts; edges are rubbed bright
      const low = clamp(wide[i] - HS[i] + 0.4, 0, 2) * 0.16;
      const tar = clamp(low + (fbm(n2, U * 0.03, V * 0.05, 5) - 0.4) * 0.95 + flat * brush * 0.1 + Math.max(0, -cutS[i]) * 0.75, 0, 0.85);
      const k = fall * (1 - 0.42 * smooth(foot - 70, foot + 40, V)) * (0.4 + 0.6 * lit) * ao * 1.4;
      out[i * 3] = 255 * tone(L[0] * 0.93 * k * (1 - tar * 0.5));
      out[i * 3 + 1] = 255 * tone(L[1] * 0.665 * k * (1 - tar * 0.56));
      out[i * 3 + 2] = 255 * tone(L[2] * 0.33 * k * (1 - tar * 0.52));
    } else {
      const e = de[i] / px;
      const gx = (HS[xr] - HS[xl]) * 0.5 * px + (n1(U * 0.16, V * 0.16) - 0.5) * 0.02 + (fbm(n2, U * 0.02, V * 0.02, 2) - 0.5) * 0.09;
      const gy = (HS[yd] - HS[yu]) * 0.5 * px + (n3(U * 0.16, V * 0.16) - 0.5) * 0.02;
      // engraved ground seen through the glass
      const cx = (cutS[xr] - cutS[xl]) * 0.5 * px, cy = (cutS[yd] - cutS[yu]) * 0.5 * px;
      const ground = clamp(1 - cx * 0.42 - cy * 0.26 + cutS[i] * 0.2, 0.5, 1.9);
      // glass is thicker, so deeper, at the foot of the metal and in slow pools
      const pool = fbm(n3, U * 0.017 + 40, V * 0.017, 4) - 0.5, fine = n2(U * 0.5, V * 0.5) - 0.5;
      const t = isS ? 1 : 1 + pool * 0.3 + fine * 0.05 + 0.34 * Math.exp(-e / 2.6);
      const m = 1 / Math.hypot(gx, gy, 1), nx = -gx * m, ny = gy * m, nz = m;
      const vl = 1 / Math.hypot(vx, vy, 1), dx = vx * vl, dy = -vy * vl, dz = vl, nv = nx * dx + ny * dy + nz * dz;
      room(2 * nv * nx - dx, 2 * nv * ny - dy, 2 * nv * nz - dz, 0.02, G);
      const body = ground * (0.36 + 0.64 * fall * 1.04) * (0.5 + 0.5 * lit) * (0.45 + 0.55 * ao);
      const warm = 0.06 * (fall - 0.8);
      const spec = isS ? 0.028 : 0.034;
      if (isS) marble(U, V, n1, n2, n3, M);
      for (let c = 0; c < 3; c++) {
        const base = isS ? M[c] : lin[color[i * 3 + c]];
        out[i * 3 + c] = 255 * srgb(clamp(Math.pow(base, t) * body * (1 + warm * (1 - c)) + G[c] * spec * fall));
      }
    }
  }
  return out;
}
const tone = (v) => srgb(clamp(v < 0.7 ? v : 0.7 + 0.3 * (1 - Math.exp(-(v - 0.7) / 0.3))));
