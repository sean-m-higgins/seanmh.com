// Drawing core for the skyline: seeded randomness, colour, one camera, ink.
// The world is in metres: x to the right, y up (street = 0), z away from us.

export const T = {
  ice: "#e6f5f3", mist: "#b9e3e3", aqua: "#85ced1", lagoon: "#4fa9b1",
  lake: "#23727e", deep: "#0f4752", night: "#0a2c36",
  brassLight: "#f3d9a0", brass: "#c99a4b", brassDark: "#7a5424",
  terracotta: "#c8694a", cream: "#f6ecd8", star: "#d8343f",
};
export const HAZE = "#d3ece6";
export const WATER = -7;

export function rng(seed) {
  let a = 0;
  for (const c of String(seed)) a = (Math.imul(a, 31) + c.charCodeAt(0)) | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

const parsed = new Map();
const rgb = (c) => {
  let v = parsed.get(c);
  if (!v) {
    v = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
    parsed.set(c, v);
  }
  return v;
};
export function mix(a, b, t) {
  const A = rgb(a), B = rgb(b);
  return "#" + A.map((v, i) => Math.round(lerp(v, B[i], clamp(t))).toString(16).padStart(2, "0")).join("");
}
export const alpha = (c, a) => `rgba(${rgb(c).join(",")},${a})`;

/** Smooth 1D/2D value noise, 0..1. */
export function noise(seed) {
  const h = (x, y) => {
    let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 974711);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const s = (t) => t * t * (3 - 2 * t);
  return (x, y = 0) => {
    const i = Math.floor(x), j = Math.floor(y), u = s(x - i), v = s(y - j);
    return lerp(lerp(h(i, j), h(i + 1, j), u), lerp(h(i, j + 1), h(i + 1, j + 1), u), v);
  };
}

/** A view camera with a shifted lens: verticals stay vertical, like a drawing. */
export class Camera {
  constructor(o) {
    Object.assign(this, o);
    this.c = Math.cos(o.yaw);
    this.s = Math.sin(o.yaw);
    this.mirror = false;
    this.sink = null; // a building stands level: it takes one fall for its whole plan
  }
  /** Below the bridge the ground sinks away from us, as in a painted panorama, then runs level: the nearer, the more from above. */
  fall(z) {
    const n = this.near;
    if (!n || z >= n.from) return 0;
    const t = clamp((n.from - z) / (n.from - n.to));
    return n.drop * t * t * (3 - 2 * t);
  }
  /** Depth of the ground at height y that is seen in screen row sy. */
  zAt(sy, y) {
    let a = this.z + 60, b = 2200;
    for (let i = 0; i < 22; i++) {
      const m = (a + b) / 2, row = this.hy + (this.f * (this.y - y + this.fall(m))) / (m - this.z);
      if (row > sy) a = m;
      else b = m;
    }
    return (a + b) / 2;
  }
  p(x, y, z) {
    const dx = x - this.x, dz = z - this.z;
    const Z = Math.max(4, dx * this.s + dz * this.c);
    const X = dx * this.c - dz * this.s;
    const yy = (this.mirror ? 2 * WATER - y : y) - (this.near ? this.sink ?? this.fall(z) : 0);
    return [this.pcx + (this.f * X) / Z, this.hy - (this.f * (yy - this.y)) / Z, Z];
  }
  /** World x that lands on screen column sx at world depth z. */
  xAt(sx, z) {
    const k = (sx - this.pcx) / this.f;
    return this.x + ((z - this.z) * (k * this.c + this.s)) / (this.c - k * this.s);
  }
  /** Height in metres that reaches screen row sy at depth z. */
  yAt(sy, z) {
    return this.y + ((this.hy - sy) * (z - this.z)) / this.f;
  }
}

// Low sun, left and slightly behind us. DIR is where light travels in plan.
export const DIR = [0.76, 0.65];
export const DROP = 0.5; // metres of shadow fall per metre of travel
const SUN = [-0.76, -0.65];

/** Colour of a material by how squarely it meets the sun. */
export function tone(m, t) {
  return t <= 0.4 ? mix(m[2], m[1], clamp(t / 0.4)) : mix(m[1], m[0], clamp((t - 0.4) / 0.4));
}

// [sunlit, turned three-quarters, shade]
export const MAT = {
  white: ["#fffaea", "#f1f4e6", "#79b9c0"],
  terra: ["#fff1d2", "#d5ebe5", "#5fa9b1"],
  lime: ["#fbe4bb", "#b4dcda", "#39848f"],
  stone: ["#f1ecd3", "#93d1d2", "#2b7883"],
  aqua: ["#cdeadd", "#79c6ca", "#216c78"],
  glass: ["#a5dad9", "#4fa9b1", "#17596a"],
  steel: ["#468f98", "#1d5e6a", "#0d3f4a"],
  black: ["#2f7480", "#12454f", "#0b323c"],
  brick: ["#dc9068", "#a9705c", "#345a62"],
  tan: ["#f6d199", "#c2cdb4", "#3d7f88"],
  green: ["#2f7f78", "#14514f", "#0b3a3f"],
  wood: ["#e6b27a", "#bd8a5c", "#5d5a55"],
  mart: ["#ffedc4", "#f3e6c6", "#5a9fa8"],
  gold: ["#f7dfa6", "#cfa250", "#7a5b2c"],
};

export class Pen {
  constructor(ctx, cam, o) {
    this.ctx = ctx;
    this.cam = cam;
    this.R = rng(o.seed ?? "pen");
    this.lights = [];
    this.prisms = (o.prisms ?? []).filter((q) => q.y1 - q.y0 > 1.5); // ornaments cast none
    this.simple = !!o.simple;
    this.litBoost = o.litBoost ?? 1;
    this.hazeMax = o.hazeMax ?? 0.86;
  }
  haze(Z) {
    return this.hazeMax * (1 - Math.exp(-Math.pow(Math.max(0, Z - 380) / 1250, 1.05)));
  }
  at(c, Z, extra = 0) {
    return mix(c, HAZE, clamp(this.haze(Z) + extra));
  }
  path(pts, close = true) {
    const c = this.ctx;
    c.beginPath();
    pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
    if (close) c.closePath();
  }
  poly(pts, fill) {
    this.path(pts);
    this.ctx.fillStyle = fill;
    this.ctx.fill();
  }
  line(pts, w, color, close = false) {
    this.path(pts, close);
    this.ctx.lineWidth = w;
    this.ctx.strokeStyle = color;
    this.ctx.lineJoin = "round";
    this.ctx.lineCap = "round";
    this.ctx.stroke();
  }
  /** One confident pen stroke: swells and thins, never perfectly straight. */
  ink(a, b, w, color) {
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
    if (L < 1) return;
    const n = Math.max(2, Math.min(14, Math.round(L / 38)));
    const nx = -dy / L, ny = dx / L, R = this.R;
    const over = Math.min(2.4, L * 0.03) * R() * Math.min(1, w);
    const l = [], r = [];
    let drift = 0;
    for (let i = 0; i <= n; i++) {
      const t = i / n, e = i === 0 ? -over / L : i === n ? over / L : 0;
      drift = drift * 0.6 + (R() - 0.5) * 0.55 * Math.min(1, w);
      const j = i === 0 || i === n ? 0 : drift;
      const hw = w * 0.5 * (i === 0 || i === n ? 0.45 : 0.72 + R() * 0.55);
      const x = a[0] + dx * (t + e) + nx * j, y = a[1] + dy * (t + e) + ny * j;
      l.push([x + nx * hw, y + ny * hw]);
      r.unshift([x - nx * hw, y - ny * hw]);
    }
    this.poly(l.concat(r), color);
  }
  inkPoly(pts, w, color) {
    pts.forEach((p, i) => this.ink(p, pts[(i + 1) % pts.length], w, color));
  }
  /** Diagonal hatching inside a polygon, as a pen would shade it. */
  hatch(pts, gap, w, color, angle = -0.9) {
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    if (x1 - x0 < 2 || y1 - y0 < 2) return;
    const c = this.ctx, k = Math.tan(angle), H = y1 - y0, R = this.R;
    c.save();
    this.path(pts);
    c.clip();
    c.beginPath();
    const run = Math.abs(H / k);
    for (let x = x0 - run; x < x1 + run; x += gap * (0.82 + R() * 0.36)) {
      const a = R() * 0.14, b = 1 - R() * 0.14;
      const sx = k < 0 ? x + run : x, d = k < 0 ? -run : run;
      c.moveTo(sx + d * a, y0 + H * a);
      c.lineTo(sx + d * b + (R() - 0.5) * 1.4, y0 + H * b);
    }
    c.lineWidth = w;
    c.strokeStyle = color;
    c.stroke();
    c.restore();
  }
  /** Height of the cast shadow at a plan point (−Infinity when in sun). */
  shadowAt(x, z, skip) {
    let top = -Infinity;
    for (const q of this.prisms) {
      if (q === skip || q.y1 <= top) continue;
      let t0 = 0.6, t1 = 900, ok = true;
      const P = q.poly;
      for (let i = 0; i < P.length && ok; i++) {
        const a = P[i], b = P[(i + 1) % P.length];
        // inward normal for a clockwise-in-plan polygon is resolved by q.sign
        const nx = -(b[1] - a[1]) * q.sign, nz = (b[0] - a[0]) * q.sign;
        const d0 = (x - a[0]) * nx + (z - a[1]) * nz;
        const dd = -(DIR[0] * nx + DIR[1] * nz);
        if (Math.abs(dd) < 1e-9) ok = d0 >= 0;
        else if (dd > 0) t0 = Math.max(t0, -d0 / dd);
        else t1 = Math.min(t1, -d0 / dd);
        if (t0 >= t1) ok = false;
      }
      if (ok) top = Math.max(top, q.y1 - t0 * DROP);
    }
    return top;
  }
}

export function prism(poly, y0, y1) {
  let area = 0;
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length];
    area += a[0] * b[1] - b[0] * a[1];
  });
  return { poly, y0, y1, sign: Math.sign(area) || 1 };
}

/** A flat (or gently warped) panel in space, addressed in metres. */
export class Face {
  // a,b: bottom ends; c,d: top ends (c above b). Each is [x,y,z].
  constructor(pen, a, b, c, d, mat, o = {}) {
    if (pen.cam.p(...a)[0] > pen.cam.p(...b)[0]) [a, b, c, d] = [b, a, d, c];
    Object.assign(this, { pen, a, b, c, d });
    this.w = o.w ?? Math.hypot(b[0] - a[0], b[2] - a[2]);
    this.h = o.h ?? Math.max(d[1] - a[1], c[1] - b[1]);
    const L = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
    // outward normal in plan, turned towards the camera
    let nx = (b[2] - a[2]) / L, nz = -(b[0] - a[0]) / L;
    if (nx * (pen.cam.x - a[0]) + nz * (pen.cam.z - a[2]) < 0) (nx = -nx), (nz = -nz);
    this.n = [nx, nz];
    this.t = o.t ?? clamp(nx * SUN[0] + nz * SUN[1]);
    const m = pen.cam.p((a[0] + b[0]) / 2, (a[1] + d[1]) / 2, (a[2] + b[2]) / 2);
    this.Z = m[2];
    this.ppm = pen.cam.f / this.Z;
    const p0 = this.pt(0, 0), p1 = this.pt(this.w, 0);
    this.upx = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) / this.w; // px per metre along u
    this.R = rng(o.seed ?? `${a[0].toFixed(1)}|${a[2].toFixed(1)}|${this.w.toFixed(1)}|${this.t.toFixed(2)}`);
    this.batches = new Map();
    this.hairs = new Map();
    this.setMat(mat);
    this.litP = (o.lit ?? 0.045) * pen.litBoost * (this.t < 0.3 ? 2.2 : 1.2);
  }
  setMat(mat) {
    const { t, Z, pen } = this, A = (c) => pen.at(c, Z);
    const wall = tone(mat, t), shade = 1 - clamp(t / 0.8);
    this.raw = wall;
    this.pal = {
      wall: A(wall),
      hi: A(mix(wall, t > 0.6 ? "#fff6e2" : T.ice, 0.42)),
      lo: A(mix(wall, T.deep, 0.3)),
      lo2: A(mix(wall, T.deep, 0.55)),
      glass: A(mix(T.lake, T.night, 0.42 + shade * 0.4)),
      glass2: A(mix(T.lake, T.deep, 0.2 + shade * 0.5)),
      sky: A(mix(t > 0.6 ? T.cream : T.aqua, T.lake, shade * 0.55)),
      blind: A(mix(mix(T.lake, T.deep, 0.3), wall, 0.62)),
      stain: A(mix(wall, T.deep, 0.1)),
      patch: A(mix(wall, T.ice, 0.1)),
      lit: A(mix(T.brassLight, "#fff0c4", 0.3)),
      warm: A("#e9b968"),
      ink: A(T.night),
      ink2: A(mix(T.night, wall, 0.35)),
    };
  }
  pt(u, v, out = 0) {
    const s = u / this.w, t = v / this.h, { a, b, c, d } = this;
    const m = (i) => lerp(lerp(a[i], b[i], s), lerp(d[i], c[i], s), t);
    return this.pen.cam.p(m(0) + this.n[0] * out, m(1), m(2) + this.n[1] * out);
  }
  quad(u0, v0, u1, v1, out = 0) {
    return [this.pt(u0, v0, out), this.pt(u1, v0, out), this.pt(u1, v1, out), this.pt(u0, v1, out)];
  }
  outline() {
    return this.quad(0, 0, this.w, this.h);
  }
  add(color, pts) {
    let p = this.batches.get(color);
    if (!p) this.batches.set(color, (p = new Path2D()));
    pts.forEach((q, i) => (i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1])));
    p.closePath();
  }
  rect(color, u0, v0, u1, v1, out = 0) {
    this.add(color, this.quad(u0, v0, u1, v1, out));
  }
  hair(u0, v0, u1, v1, w = 0.8, color = this.pal.ink2, out = 0) {
    const k = `${color}|${w.toFixed(1)}`;
    let p = this.hairs.get(k);
    if (!p) this.hairs.set(k, (p = new Path2D()));
    const a = this.pt(u0, v0, out), b = this.pt(u1, v1, out), R = this.R;
    p.moveTo(a[0], a[1]);
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 60)
      p.lineTo((a[0] + b[0]) / 2 + (R() - 0.5) * 0.7, (a[1] + b[1]) / 2 + (R() - 0.5) * 0.7);
    p.lineTo(b[0], b[1]);
  }
  flush() {
    const c = this.pen.ctx;
    for (const [col, p] of this.batches) (c.fillStyle = col), c.fill(p);
    for (const [k, p] of this.hairs) {
      const [col, w] = k.split("|");
      c.strokeStyle = col;
      c.lineWidth = +w;
      c.stroke(p);
    }
    this.batches.clear();
    this.hairs.clear();
  }
  light(u0, v0, u1, v1) {
    const q = this.quad(u0, v0, u1, v1);
    this.pen.lights.push({ q: q.map((p) => [+p[0].toFixed(1), +p[1].toFixed(1)]), color: this.pal.lit });
  }
  /** Real shadows from the buildings between this wall and the sun. */
  castShadow(skip, strength = 1, cool = false) {
    if (this.t < 0.08 || !strength) return;
    const n = clamp(Math.ceil((this.w * this.upx) / 5), 4, 64), y0 = this.a[1];
    const top = [];
    let any = false;
    for (let i = 0; i <= n; i++) {
      const u = (this.w * i) / n, s = i / n;
      const x = lerp(this.a[0], this.b[0], s) + this.n[0] * 0.3;
      const z = lerp(this.a[2], this.b[2], s) + this.n[1] * 0.3;
      const v = clamp(this.pen.shadowAt(x, z, skip) - y0, 0, this.h);
      if (v > 0) any = true;
      top.push([u, v]);
    }
    if (!any) return;
    const pts = [this.pt(0, 0), ...top.map(([u, v]) => this.pt(u, v)), this.pt(this.w, 0)];
    const { pen } = this, c = pen.ctx, k = pen.haze(this.Z);
    c.save();
    if (cool) {
      // red and yellow walls take the blue of the shade; multiplied they would turn olive and brown
      const soft = top.map(([u, v], i) => [u, Math.max(0, Math.min(v, top[Math.max(0, i - 1)][1], top[Math.min(n, i + 1)][1]) - 0.7)]);
      pen.poly(pts, alpha(pen.at("#4f97a0", this.Z), 0.36 * strength));
      pen.poly([this.pt(0, 0), ...soft.map(([u, v]) => this.pt(u, v)), this.pt(this.w, 0)], alpha(pen.at("#256a78", this.Z), 0.46 * strength));
    } else {
    c.globalCompositeOperation = "multiply";
    c.globalAlpha = strength;
    pen.poly(pts, mix(this.t > 0.6 ? "#5fa3ac" : "#74b0b8", "#ffffff", k * 0.85));
    }
    c.restore();
    if (this.ppm > 1.6 && !pen.simple) {
      const gap = clamp(this.ppm * 1.1, 3.6, 7);
      pen.hatch(pts, gap, clamp(this.ppm * 0.16, 0.5, 1.1), alpha(pen.at(T.deep, this.Z), 0.42 * strength));
    }
  }
}
