// Lights a Relief: low warm sun with soft shadows, aqua sky, one bounce, glossy
// glaze, and coloured light from the artwork on the reveals. CPU only, seeded.
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { MAT } from "./relief.mjs";

const lin = (hex) => [1, 3, 5].map((i) => {
  const c = parseInt(hex.slice(i, i + 2), 16) / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});

// thick: glaze pooled in a hollow; body: normal; thin: glaze broken over an edge.
const GLAZES = {
  [MAT.glaze]: ["#176f80", "#74c5d0", "#e6ecd8"],
  [MAT.ground]: ["#0c4d5b", "#2b8896", "#74c3c8"],
  [MAT.pearl]: ["#b98a4a", "#f1dfb6", "#fbf1da"],
  [MAT.enamel]: ["#0a2c36", "#0b3440", "#0f4752"],
  [MAT.mortar]: ["#1c5f6a", "#3f8f98", "#5aa7ad"],
  [MAT.clay]: ["#7c3a2a", "#bd6a4c", "#dc9a78"],
  [MAT.steel]: ["#0c3d48", "#1c6470", "#6fb4b8"],
  [MAT.paint]: ["#cdbb95", "#efe2c4", "#f6ecd8"],
  [MAT.shade]: ["#b99f6c", "#dcc99c", "#e6d6b0"],
  [MAT.glass]: ["#06222b", "#0a2f3a", "#0a2f3a"],
  [MAT.pane]: ["#0a2c36", "#0a2c36", "#0a2c36"],
  [MAT.frost]: ["#8fc4c6", "#c9e6e2", "#e6f5f3"],
  [MAT.brick]: ["#0a3a46", "#1b6472", "#4fa9b1"],
  [MAT.brass]: ["#6a3f12", "#c9964a", "#f0cd88"],
  [MAT.bronze]: ["#1d2a28", "#56492f", "#b08d50"],
};
// [specular strength, roughness, metal]
const GLOSS = { [MAT.glaze]: [1, 0.1, 0], [MAT.ground]: [0.8, 0.16, 0], [MAT.pearl]: [1, 0.08, 0], [MAT.enamel]: [1, 0.05, 0], [MAT.mortar]: [0, 1, 0], [MAT.clay]: [0.15, 0.5, 0], [MAT.steel]: [0.7, 0.3, 0], [MAT.paint]: [0.2, 0.5, 0], [MAT.shade]: [0.9, 0.02, 0], [MAT.glass]: [1.3, 0.01, 0], [MAT.pane]: [0, 1, 0], [MAT.brick]: [0.9, 0.12, 0], [MAT.frost]: [0.5, 0.3, 0], [MAT.brass]: [1, 0.2, 1], [MAT.bronze]: [1, 0.28, 1] };

function blur(src, W, H, r) {
  const tmp = new Float32Array(W * H), out = new Float32Array(W * H);
  let a = src;
  for (let pass = 0; pass < 2; pass++) {
    for (let j = 0; j < H; j++) {
      let sum = 0;
      for (let i = -r; i <= r; i++) sum += a[j * W + Math.min(W - 1, Math.max(0, i))];
      for (let i = 0; i < W; i++) {
        tmp[j * W + i] = sum / (2 * r + 1);
        sum += a[j * W + Math.min(W - 1, i + r + 1)] - a[j * W + Math.max(0, i - r)];
      }
    }
    for (let i = 0; i < W; i++) {
      let sum = 0;
      for (let j = -r; j <= r; j++) sum += tmp[Math.min(H - 1, Math.max(0, j)) * W + i];
      for (let j = 0; j < H; j++) {
        out[j * W + i] = sum / (2 * r + 1);
        sum += tmp[Math.min(H - 1, j + r + 1) * W + i] - tmp[Math.max(0, j - r) * W + i];
      }
    }
    a = out;
  }
  return out;
}

const h2 = (i, j) => { let n = Math.imul(i, 374761393) + Math.imul(j, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
function noise2(x, y) {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
  const a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return (h2(i, j) * (1 - a) + h2(i + 1, j) * a) * (1 - b) + (h2(i, j + 1) * (1 - a) + h2(i + 1, j + 1) * a) * b;
}

function albedoMap(rel) {
  const { W, H, s, z, m, tone } = rel;
  const near = blur(z, W, H, Math.max(1, Math.round(1.6 * s)));
  const wide = blur(z, W, H, Math.round(5 * s));
  const out = new Float32Array(new SharedArrayBuffer(W * H * 12));
  const table = [];
  for (const [id, stops] of Object.entries(GLAZES)) table[id] = Float64Array.from(stops.flatMap(lin));
  for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k++) {
    const g = table[m[k]], x = i / s, y = j / s;
    const broad = Math.max(-6, Math.min(6, z[k] - wide[k]));
    const c = Math.max(-1, Math.min(1, (z[k] - near[k]) * 0.42 + broad * 0.07));
    const cloud = noise2(x / 34, y / 47) * 0.6 + noise2(x / 9, y / 12) * 0.25 + noise2(x / 4, y / 60) * 0.15 - 0.5;
    const gain = 1 + ((tone[k] - 128) / 127) * 0.16 + cloud * 0.24;
    const to = c < 0 ? 0 : 6, t = c < 0 ? Math.min(1, -c * 1.15) : c * 0.62;
    for (let q = 0; q < 3; q++) out[k * 3 + q] = (g[3 + q] + (g[to + q] - g[3 + q]) * t) * gain;
  }
  return out;
}

// Glaze rounds every edge a little; this also stops carved outlines stepping.
function soften(z, W) {
  const row = new Float32Array(z.length);
  for (let k = 1; k < z.length - 1; k++) row[k] = z[k] * 0.5 + (z[k - 1] + z[k + 1]) * 0.25;
  for (let k = W; k < z.length - W; k++) z[k] = row[k] * 0.5 + (row[k - W] + row[k + W]) * 0.25;
}

// Smooths stepped edges by averaging along them, never across them.
function antialias(px, W, H) {
  const out = Buffer.from(px);
  const L = (k) => px[k] * 0.3 + px[k + 1] * 0.59 + px[k + 2] * 0.11;
  for (let j = 2; j < H - 2; j++) for (let i = 2; i < W - 2; i++) {
    const k = (j * W + i) * 3, a = L(k - W * 3 - 3), b = L(k - W * 3), c = L(k - W * 3 + 3), d = L(k - 3), e = L(k + 3), f = L(k + W * 3 - 3), g = L(k + W * 3), h = L(k + W * 3 + 3);
    const gx = c + 2 * e + h - a - 2 * d - f, gy = f + 2 * g + h - a - 2 * b - c, m = Math.hypot(gx, gy);
    if (m < 70) continue;
    const tx = -gy / m, ty = gx / m;
    for (let q = 0; q < 3; q++) {
      let sum = px[k + q] * 0.28;
      for (const [t, w] of [[-1.7, 0.14], [-0.8, 0.22], [0.8, 0.22], [1.7, 0.14]]) {
        const x = i + tx * t, y = j + ty * t, x0 = Math.floor(x), y0 = Math.floor(y), u = x - x0, v = y - y0, o = (y0 * W + x0) * 3 + q;
        sum += w * ((px[o] * (1 - u) + px[o + 3] * u) * (1 - v) + (px[o + W * 3] * (1 - u) + px[o + W * 3 + 3] * u) * v);
      }
      out[k + q] = Math.round(sum);
    }
  }
  return out;
}

export async function trace(rel, { D = 2600, cx, cy, art, artRect, sunN = 10, skyN = 24, cyl = [], shade = null, room = null, glow = 5, crop = null } = {}) {
  const { W, H, s, z, m } = rel;
  soften(z, W);
  const B = 8, bw = Math.ceil(W / B), bh = Math.ceil(H / B);
  const raw = new Float32Array(bw * bh);
  let zmax = 0;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const v = z[j * W + i], b = ((j / B) | 0) * bw + ((i / B) | 0);
    if (v > raw[b]) raw[b] = v;
    if (v > zmax) zmax = v;
  }
  const bm = new Float32Array(new SharedArrayBuffer(bw * bh * 4));
  for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) {
    let v = 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const y = j + a, x = i + b;
      if (y >= 0 && x >= 0 && y < bh && x < bw) v = Math.max(v, raw[y * bw + x]);
    }
    bm[j * bw + i] = v;
  }
  const t0 = Date.now(), log = (n) => process.env.TIMES && console.log(n, Date.now() - t0);
  const alb = albedoMap(rel);
  log('albedo');
  const dif = new Float32Array(new SharedArrayBuffer(W * H * 12));
  const spc = new Float32Array(new SharedArrayBuffer(W * H * 12));
  const col = new Float32Array(new SharedArrayBuffer(W * H * 12));
  const geo = new Float32Array(new SharedArrayBuffer(W * H * 16));
  const data = { W, H, s, z, m, B, bw, bh, bm, zmax, alb, dif, spc, col, geo, D: D * s, cx: cx * s, cy: cy * s, sunN, skyN, art, shade: shade?.map((v) => v * s), room: room?.map((v) => v * s), glow, crop: crop?.map((v) => v * s), artRect: artRect?.map((v) => v * s), cyl: cyl.map((c) => ({ ...c, x: c.x * s, z: c.z * s, r: c.r * s })) };
  await pool(data);
  log('trace');
  const clean = await denoise(dif, geo, W, H, 3);
  const cleanSpec = await denoise(spc, geo, W, H, 1);
  log('denoise');
  const px = Buffer.alloc(W * H * 3);
  for (let k = 0; k < W * H * 3; k++) {
    let v = (clean[k] * col[k] + cleanSpec[k]) * 1.0;
    v = v < 0.6 ? v : 0.6 + 0.4 * (1 - Math.exp(-(v - 0.6) / 0.4)); // soft shoulder
    px[k] = Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
  }
  // where nothing stands in front of the pane; the canopy is cut out along it
  const air = Uint8Array.from({ length: W * H }, (_, k) => (geo[k * 4 + 3] === 0 ? 1 : 0));
  return { data: antialias(px, W, H), width: W, height: H, air };
}

// One row-parallel pass of an edge-aware blur, so noise goes but carving stays.
function denoiseRows({ src: a, dst: b, geo, W, H, st, next }) {
  const kern = [0.375, 0.25, 0.0625];
  for (let j; (j = Atomics.add(next, 0, 1)) < H; ) for (let i = 0; i < W; i++) {
    const k = j * W + i, g = k * 4, k3 = k * 3;
    let R = 0, G = 0, Bl = 0, wt = 0;
    for (let dj = -2; dj <= 2; dj++) {
      const y = j + dj * st;
      if (y < 0 || y >= H) continue;
      for (let di = -2; di <= 2; di++) {
        const x = i + di * st;
        if (x < 0 || x >= W) continue;
        const q = y * W + x, h = q * 4, q3 = q * 3;
        const nd = geo[g] * geo[h] + geo[g + 1] * geo[h + 1] + geo[g + 2] * geo[h + 2];
        if (nd < 0.85) continue;
        const n2 = nd * nd, n4 = n2 * n2, n8 = n4 * n4;
        const w = kern[di < 0 ? -di : di] * kern[dj < 0 ? -dj : dj] * n8 * n8 * Math.exp(-Math.abs(geo[g + 3] - geo[h + 3]) * 0.25 - Math.abs(a[k3 + 1] - a[q3 + 1]) * 2.2);
        R += a[q3] * w; G += a[q3 + 1] * w; Bl += a[q3 + 2] * w; wt += w;
      }
    }
    wt = wt || 1;
    b[k3] = R / wt; b[k3 + 1] = G / wt; b[k3 + 2] = Bl / wt;
  }
}

function pool(data) {
  const next = new Int32Array(new SharedArrayBuffer(4));
  return Promise.all([...Array(Math.max(2, availableParallelism() - 2))].map(() => new Promise((res, rej) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { ...data, next } });
    w.on("message", res);
    w.on("error", rej);
  })));
}

async function denoise(src, geo, W, H, rounds) {
  for (let r = 0; r < rounds; r++) {
    const dst = new Float32Array(new SharedArrayBuffer(src.byteLength));
    await pool({ job: "denoise", src, dst, geo, W, H, st: 1 << r });
    src = dst;
  }
  return src;
}

if (!isMainThread && workerData.job === "denoise") {
  denoiseRows(workerData);
  parentPort.postMessage("done");
} else if (!isMainThread) {
  const { W, H, s, z, m, B, bw, bm, zmax, alb, dif, spc, col, geo, next, D, cx, cy, sunN, skyN, art, artRect, cyl, shade, room, glow, crop } = workerData;
  // z values are in units; scale to cells so geometry is isotropic.
  const Z = zmax * s;
  const len = (v) => { const l = Math.hypot(...v); return v.map((c) => c / l); };
  const SUN = len([-0.78, -0.5, 0.56]);
  const EXPOSE = 0.46;
  const SUNC = [4.5, 3.08, 2.2], SKY = [0.36, 0.66, 0.9], ZEN = [0.24, 0.52, 0.78], GND = [0.17, 0.27, 0.27];
  let seed = 1;
  const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const height = (x, y) => {
    x -= 0.5; y -= 0.5;
    if (x < 0) x = 0; if (y < 0) y = 0; if (x > W - 1.001) x = W - 1.001; if (y > H - 1.001) y = H - 1.001;
    const i = x | 0, j = y | 0, u = x - i, v = y - j, k = j * W + i;
    return ((z[k] * (1 - u) + z[k + 1] * u) * (1 - v) + (z[k + W] * (1 - u) + z[k + W + 1] * u) * v) * s;
  };
  // Vertical cables: nearest hit distance along the ray, or Infinity.
  const cable = (px, pz, dx, dz) => {
    let t = Infinity;
    for (const c of cyl) {
      const ox = px - c.x, oz = pz - c.z, a = dx * dx + dz * dz, b = ox * dx + oz * dz, q = b * b - a * (ox * ox + oz * oz - c.r * c.r);
      if (q > 0) { const h = (-b - Math.sqrt(q)) / a; if (h > 0.01 && h < t) { t = h; hitCable = c; } }
    }
    return t;
  };
  // The edge of a tower's shadow, slanting across the whole front.
  // Indoors the sun does not reach, and only half of the sky: room is [left edge, bottom edge], about the middle.
  const inside = (x, y) => {
    if (!room) return 0;
    const d = Math.min(x - room[0], 2 * cx - room[0] - x, room[1] - y) / (10 * s), t = Math.min(1, Math.max(0, d + 0.5));
    return t * t * (3 - 2 * t);
  };
  const open = (x, y) => (1 - inside(x, y)) * street(x, y);
  const street = (x, y) => {
    if (!shade) return 1;
    const t = Math.min(1, Math.max(0, 0.5 - (x - shade[0] - ((shade[1] - shade[0]) * y) / H) / (18 * s)));
    return t * t * (3 - 2 * t);
  };
  let hitCable = null, hx = 0, hy = 0;
  // March from a point; true when blocked. Leaves the hit cell in hx, hy.
  const march = (x, y, zz, dx, dy, dz, grow, first) => {
    let t = first, step = first;
    for (let i = 0; i < 400; i++) {
      const pz = zz + dz * t;
      if (pz > Z || pz < 0) return false;
      const px = x + dx * t, py = y + dy * t;
      if (px < 0 || py < 0 || px >= W || py >= H) return false;
      const top = bm[((py / B) | 0) * bw + ((px / B) | 0)] * s;
      if (pz > top) { t += B; continue; }
      if (height(px, py) > pz) { hx = px; hy = py; return true; }
      t += step;
      step *= grow;
    }
    return false;
  };
  const sky = (dx, dy, dz, out) => {
    const up = -dy, warm = Math.max(0, dx * SUN[0] + dy * SUN[1] + dz * SUN[2]);
    const w = warm ** 6 * 0.9;
    for (let q = 0; q < 3; q++) {
      const a = up > 0 ? SKY[q] + (ZEN[q] - SKY[q]) * up : SKY[q] + (GND[q] - SKY[q]) * Math.min(1, -up * 2.2);
      out[q] = a * 1.15 + w * [0.95, 0.7, 0.42][q];
    }
  };
  // What a mirror sees: the sky over a dim row of towers across the street.
  const env = (dx, dy, dz, out) => {
    sky(dx, dy, dz, out);
    const az = Math.atan2(dx, dz) * 5, i = Math.floor(az), r = Math.abs(Math.sin(i * 127.1) * 43758.5) % 1;
    const roof = 0.05 + r * 0.3;
    if (-dy < roof && dz > 0) { const f = -dy > -0.5 ? 0.42 : 0.3; for (let q = 0; q < 3; q++) out[q] = out[q] * f; }
    const g = dx * SUN[0] + dy * SUN[1] + dz * SUN[2];
    if (g > 0.97) { const h = ((g - 0.97) / 0.03) ** 2 * 7; out[0] += h; out[1] += h * 0.86; out[2] += h * 0.62; }
  };
  const normal = (x, y) => {
    const e = 0.75, gx = (height(x + e, y) - height(x - e, y)) / (2 * e), gy = (height(x, y + e) - height(x, y - e)) / (2 * e);
    const l = 1 / Math.hypot(gx, gy, 1);
    return [-gx * l, -gy * l, l];
  };
  const tmp = [0, 0, 0];
  // Light leaving whatever a bounce ray struck.
  const bounce = (x, y, out) => {
    const i = Math.min(W - 1, x | 0), j = Math.min(H - 1, y | 0), k = j * W + i;
    if (m[k] === 6 && artRect && art) {
      const u = Math.min(art.w - 1, Math.max(0, (((x - artRect[0]) / artRect[2]) * art.w) | 0)), v = Math.min(art.h - 1, Math.max(0, (((y - artRect[1]) / artRect[3]) * art.h) | 0)), a = (v * art.w + u) * 3;
      for (let q = 0; q < 3; q++) out[q] = art.data[a + q] * glow;
      return;
    }
    const n = normal(x, y), zz = height(x, y) + 0.6, l = Math.max(0, n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2]);
    const lit = l > 0 && !march(x, y, zz, SUN[0], SUN[1], SUN[2], 1.03, 1.2) ? l : 0;
    for (let q = 0; q < 3; q++) out[q] = alb[k * 3 + q] * (SUNC[q] * lit * open(x, y) + SKY[q] * 0.42);
  };
  const basis = (n) => { const a = Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]; const t = len([a[1] * n[2] - a[2] * n[1], a[2] * n[0] - a[0] * n[2], a[0] * n[1] - a[1] * n[0]]); return [t, [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]]]; };
  const GL = GLOSS;

  for (;;) {
    const j = Atomics.add(next, 0, 1);
    if (j >= H) break;
    seed = j * 7919 + 13;
    if (crop && (j < crop[1] || j > crop[1] + crop[3])) continue;
    for (let i = 0; i < W; i++) {
      if (crop && (i < crop[0] || i > crop[0] + crop[2])) continue;
      const k = j * W + i, px = i + 0.5, py = j + 0.5;
      if (m[k] === 6) { geo[k * 4 + 2] = 1; dif[k * 3] = dif[k * 3 + 1] = dif[k * 3 + 2] = 1; for (let q = 0; q < 3; q++) col[k * 3 + q] = alb[k * 3 + q]; }
      // Camera ray through the glass plane, walked from the front inwards.
      const vx = (cx - px) / D, vy = (cy - py) / D;
      let zz = Z + 1, found = false;
      const slope = Math.hypot(vx, vy), dzs = Math.min(3, 0.45 / Math.max(slope, 0.02));
      while (zz > 0) {
        const x = px + vx * zz, y = py + vy * zz;
        if (x >= 0 && y >= 0 && x < W && y < H) {
          const top = bm[((y / B) | 0) * bw + ((x / B) | 0)] * s;
          if (zz > top + dzs) { zz = Math.max(top + dzs * 0.5, zz - B / Math.max(slope, 0.001)); continue; }
          if (height(x, y) >= zz) { found = true; break; }
        }
        zz -= dzs;
      }
      if (found) { let a = zz, b = zz + dzs; for (let q = 0; q < 8; q++) { const c = (a + b) / 2; if (height(px + vx * c, py + vy * c) >= c) a = c; else b = c; } zz = a; } else zz = 0;
      let x = Math.min(W - 1, Math.max(0, px + vx * zz)), y = Math.min(H - 1, Math.max(0, py + vy * zz));
      const vl = 1 / Math.hypot(vx, vy, 1), V = [vx * vl, vy * vl, vl];
      let n, mat, base, zp;
      const start = Z + 30 * s;
      const tc = cyl.length ? cable(px + vx * start, start, -V[0], -V[2]) : Infinity;
      if (tc < (start - zz) / vl) {
        x = px + vx * start - V[0] * tc; y = py + vy * start - V[1] * tc; zp = start - V[2] * tc;
        const c = hitCable, a = Math.atan2(x - c.x, zp - c.z);
        const w = Math.sin(a * 5 + (y / c.r) * 1.35) * 0.55, wl = 1 / Math.hypot(1, w * 0.8);
        n = [Math.sin(a + w) * wl, w * 0.6 * wl, Math.cos(a + w) * wl];
        mat = c.mat; base = c.color;
      } else {
        n = normal(x, y);
        const kk = Math.min(H - 1, y | 0) * W + Math.min(W - 1, x | 0);
        mat = m[kk]; base = [alb[kk * 3], alb[kk * 3 + 1], alb[kk * 3 + 2]]; zp = zz + 0.4;
        if (mat === 6) continue;
      }
      const gl = GL[mat];
      let R = 0, G = 0, Bb = 0;
      const [T, U] = basis(SUN);
      const facing = n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2];
      if (facing > 0) {
        let lit = 0;
        const r0 = rnd();
        for (let q = 0; q < sunN; q++) {
          const a = 2.39996 * q + r0 * 6.283, r = Math.sqrt((q + rnd()) / sunN) * 0.026;
          const dx = SUN[0] + (T[0] * Math.cos(a) + U[0] * Math.sin(a)) * r, dy = SUN[1] + (T[1] * Math.cos(a) + U[1] * Math.sin(a)) * r, dz = SUN[2] + (T[2] * Math.cos(a) + U[2] * Math.sin(a)) * r;
          if (cyl.length && cable(x + n[0] * 0.5, zp + n[2] * 0.5, dx, dz) < Infinity) continue;
          if (!march(x + n[0] * 0.5, y + n[1] * 0.5, zp + n[2] * 0.5, dx, dy, dz, 1.015, 0.8)) lit++;
        }
        const l = (lit / sunN) * facing * open(x, y);
        R += SUNC[0] * l; G += SUNC[1] * l; Bb += SUNC[2] * l;
      }
      const [t1, t2] = basis(n), r1 = rnd(), r2 = rnd();
      const air = 1 - 0.62 * inside(x, y);
      let ar = 0, ag = 0, ab = 0;
      for (let q = 0; q < skyN; q++) {
        const u = (q + r1) / skyN, a = 2.39996 * q + r2 * 6.283, r = Math.sqrt(u), h = Math.sqrt(1 - u), c = Math.cos(a) * r, d = Math.sin(a) * r;
        const dx = t1[0] * c + t2[0] * d + n[0] * h, dy = t1[1] * c + t2[1] * d + n[1] * h, dz = t1[2] * c + t2[2] * d + n[2] * h;
        if (march(x + n[0] * 0.6, y + n[1] * 0.6, zp + n[2] * 0.6, dx, dy, dz, 1.12, 1)) bounce(hx, hy, tmp);
        else if (dz < 0) { tmp[0] = 0.05; tmp[1] = 0.12; tmp[2] = 0.14; }
        else { sky(dx, dy, dz, tmp); tmp[0] *= air; tmp[1] *= air; tmp[2] *= air; }
        ar += tmp[0]; ag += tmp[1]; ab += tmp[2];
      }
      R += ar / skyN; G += ag / skyN; Bb += ab / skyN;
      // the piece lights its own room, from a little in front of the wall
      const near = room && art ? inside(x, y) : 0;
      if (near) {
        const N = 16, zl = 150 * s, w = (glow * near * artRect[2] * artRect[3]) / (Math.PI * N);
        for (let q = 0; q < N; q++) {
          const u = (q + rnd()) / N, v = (q * 0.618 + rnd() / N) % 1;
          const dx = artRect[0] + u * artRect[2] - x, dy = artRect[1] + v * artRect[3] - y, dz = zl - zp, d2 = dx * dx + dy * dy + dz * dz, l = 1 / Math.sqrt(d2);
          const c = (n[0] * dx + n[1] * dy + n[2] * dz) * l;
          if (c <= 0 || march(x + n[0] * 0.6, y + n[1] * 0.6, zp + n[2] * 0.6, dx * l, dy * l, dz * l, 1.06, 1)) continue;
          const g = (c * w) / d2, a = (((v * art.h) | 0) * art.w + ((u * art.w) | 0)) * 3;
          R += art.data[a] * g; G += art.data[a + 1] * g; Bb += art.data[a + 2] * g;
        }
      }
      const o = k * 3, metal = gl[2];
      const wob = mat === 5 || mat === 12 ? 0.02 : 0.03;
      const wx = (Math.sin(x / s / 23 + y / s / 31) + Math.sin(x / s / 11 - y / s / 17)) * wob, wy = (Math.sin(y / s / 19 + 1.7 * Math.sin(x / s / 41)) + Math.sin(y / s / 9 + x / s / 27)) * wob;
      const nn = len([n[0] + wx, n[1] + wy, n[2]]);
      if (gl[0] > 0) {
        const nv = Math.max(0.02, nn[0] * V[0] + nn[1] * V[1] + nn[2] * V[2]);
        const fr = 0.045 + 0.955 * (1 - nv) ** 5;
        let sr = 0, sg = 0, sb = 0;
        const S = 6;
        for (let q = 0; q < S; q++) {
          const rx = 2 * nv * nn[0] - V[0] + (rnd() - 0.5) * gl[1] * 2, ry = 2 * nv * nn[1] - V[1] + (rnd() - 0.5) * gl[1] * 2, rz = 2 * nv * nn[2] - V[2] + (rnd() - 0.5) * gl[1] * 2;
          const l = 1 / Math.hypot(rx, ry, rz);
          if (march(x + n[0] * 0.8, y + n[1] * 0.8, zp + n[2] * 0.8, rx * l, ry * l, rz * l, 1.08, 1)) bounce(hx, hy, tmp);
          else { env(rx * l, ry * l, rz * l, tmp); tmp[0] *= air; tmp[1] *= air; tmp[2] *= air; }
          sr += tmp[0]; sg += tmp[1]; sb += tmp[2];
        }
        const f = (gl[0] * (metal ? 0.95 : fr)) / S;
        spc[o] = sr * f * (metal ? base[0] * 1.15 : 1); spc[o + 1] = sg * f * (metal ? base[1] * 1.15 : 1); spc[o + 2] = sb * f * (metal ? base[2] * 1.15 : 1);
      }
      const kd = metal ? 0.3 : 1;
      dif[o] = R; dif[o + 1] = G; dif[o + 2] = Bb;
      col[o] = base[0] * kd * EXPOSE; col[o + 1] = base[1] * kd * EXPOSE; col[o + 2] = base[2] * kd * EXPOSE;
      geo[k * 4] = n[0]; geo[k * 4 + 1] = n[1]; geo[k * 4 + 2] = n[2]; geo[k * 4 + 3] = zp / s;
    }
  }
  parentPort.postMessage("done");
}
