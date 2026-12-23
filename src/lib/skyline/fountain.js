// A fountain on the left bank that throws one great arc of water across the river.
import { Camera, T, WATER, alpha, clamp, lerp, rng } from "./core.js";
import { edgeAt } from "./river.js";

export const FOUNTAIN_Z = 1420; // between the last bridge and the one before it
const TIERS = [[9.5, 1.5], [7, 3], [4.6, 4.6], [2.4, 6.4]]; // stepped stone: radius, height

/** Everything as world points [x, y, z], for whoever animates it: the nozzle, the arc from nozzle to water, where it lands. */
export function fountainPath(z = FOUNTAIN_Z) {
  const e = edgeAt(-1, z), wide = edgeAt(1, z) - e, a = [e - 5, 7, z], b = [e + wide * 0.87, WATER, z];
  return { nozzle: a, splash: b, arc: Array.from({ length: 41 }, (_, i) => { const t = i / 40; return [lerp(a[0], b[0], t), lerp(a[1], b[1], t) + 4 * 17 * t * (1 - t), z]; }) };
}
const scale = (pen, z) => pen.cam.f / pen.cam.p(0, 0, z)[2];

/** Four stone steps with water running down them and over the quay. */
export function fountainBase(pen, z = FOUNTAIN_Z) {
  const s = scale(pen, z), Z = pen.cam.p(0, 0, z)[2], C = (c) => pen.at(c, Z * 0.7), ink = C(T.night), e = edgeAt(-1, z), cx = e - 5, w = clamp(s * 0.3, 0.5, 0.9), R = rng("cascade");
  let low = 0;
  for (const [r, h] of TIERS) {
    const half = (y) => Array.from({ length: 17 }, (_, i) => { const t = Math.PI * (1 + i / 16); return pen.cam.p(cx + r * Math.cos(t), y, z + r * 0.8 * Math.sin(t)); });
    const side = [...half(low), ...half(h).reverse()], top = Array.from({ length: 32 }, (_, i) => pen.cam.p(cx + r * Math.cos(i / 5.093), h, z + r * 0.8 * Math.sin(i / 5.093)));
    pen.poly(side, C("#a9c4b4")), pen.line(side, w, ink, true), pen.poly(top, C("#f6ecd0")), pen.line(top, w, ink, true);
    for (let i = 0; i < r * (s < 1.6 ? 0.8 : 2.2); i++) { const p = half(0)[3 + Math.floor(R() * 13)], g = pen.cam.p(cx, h, z)[1] - pen.cam.p(cx, low, z)[1]; pen.line([[p[0], p[1] - pen.cam.f * low / Z], [p[0], p[1] - pen.cam.f * low / Z + g]], w, "#ffffff"); }
    low = h;
  }
  // one strong edge, dark at the foot and light on the rim above it, so that the steps hold together when they are tiny
  const [r, h] = TIERS[0], front = (y, k) => Array.from({ length: 17 }, (_, i) => { const t = Math.PI * (1 + i / 16); return pen.cam.p(cx + r * k * Math.cos(t), y, z + r * k * 0.8 * Math.sin(t)); });
  pen.line(front(0, 1), Math.max(1.3, s * 0.6), T.deep), pen.line(front(h + 0.3, 0.98), Math.max(1.1, s * 0.5), "#fffaea");
  for (let i = 0; i < 9; i++) { const q = z - 7 + i * 1.6; pen.line([pen.cam.p(e - 0.4, 0, q), pen.cam.p(e + 0.6, WATER, q)], Math.max(0.8, s * 0.45), alpha("#ffffff", i % 3 ? 0.9 : 0.55)); }
}
/** The arc alone. o.to: how much of it is there, 0..1. */
export function fountainArc(pen, z = FOUNTAIN_Z, o = {}) {
  const s = scale(pen, z), { to = 1 } = o, R = rng("arc"), q = fountainPath(z).arc.slice(0, Math.max(2, Math.round(to * 40) + 1)).map((p) => pen.cam.p(...p)), w = Math.max(2, s * 1.4);
  // a veil of falling spray under the far half, thicker towards the water
  const foot = pen.cam.p(0, WATER, z)[1];
  for (let i = 0; i < 190; i++) {
    const t = 0.3 + 0.7 * R() ** 0.75, p = q[Math.round(t * 40)];
    if (!p) continue;
    const drop = Math.min(foot - p[1], s * (1 + R() * 9) * t), x = p[0] + (R() - 0.6) * s * 1.6;
    pen.line([[x, p[1] + R() * drop * 0.4], [x - s * 0.15, p[1] + drop]], Math.max(0.5, s * 0.26), alpha("#ffffff", 0.2 + R() * 0.35));
  }
  // a dark breath behind it, so that it stands out from pale water, then the water itself, spreading as it goes
  pen.line(q, w + Math.max(1.6, s * 1.5), alpha(T.lake, 0.7));
  for (let i = 1; i < q.length; i++) pen.line([q[i - 1], q[i]], w * lerp(0.8, 1.45, i / 40), "#ffffff");
}
/** Where it lands: rings, a white crown, and its glimmer on the river. */
export function fountainSplash(pen, z = FOUNTAIN_Z) {
  const s = scale(pen, z), { ctx } = pen, e = pen.cam.p(...fountainPath(z).splash), R = rng("splash");
  for (const [r, a] of [[6.5, 0.5], [4.2, 0.8]]) ctx.beginPath(), ctx.ellipse(e[0], e[1], r * s, r * s * 0.24, 0, 0, 7), (ctx.strokeStyle = alpha("#ffffff", a)), (ctx.lineWidth = Math.max(0.6, s * 0.3)), ctx.stroke();
  for (let i = 0; i < 40; i++) { const a = (R() - 0.5) * 7, h = R() * 4.4 * (1 - Math.abs(a) / 4); ctx.beginPath(), ctx.arc(e[0] + a * s, e[1] - h * s, s * (0.3 + R() * 0.55), 0, 7), (ctx.fillStyle = alpha("#ffffff", 0.55 + R() * 0.45)), ctx.fill(); }
}
export function fountain(pen, z = FOUNTAIN_Z) {
  fountainBase(pen, z), pen.cam.mirror || (fountainSplash(pen, z), fountainArc(pen, z));
}

const view = (k, lens) => [() => ({ box: [0, 1, 0, 1], parts: [{ poly: [[0, 0], [1, 0], [1, 1]], y0: 0, y1: 1, sign: 1, draw: (pen) => {
  const { W, H } = pen.cam, c = new Camera({ x: 55, y: 92, z: -200, f: lens, yaw: -0.0996, W, H, pcx: 0, hy: 0 }), z = FOUNTAIN_Z;
  c.f *= k;
  const p = c.p(27, 6, z);
  (c.pcx = W / 2 - p[0]), (c.hy = H / 2 - p[1]), (pen.cam = c);
  const l = c.p(edgeAt(-1, z), WATER, z);
  (pen.ctx.fillStyle = "#a9d8d3"), pen.ctx.fillRect(0, 0, W, H), (pen.ctx.fillStyle = "#b9dcd2"), pen.ctx.fillRect(0, c.p(0, 0, z + 300)[1], l[0], H), fountain(pen);
} }] }), 440, 95];
export const studies = { fountain: view(4, 3200), fountainPhone: view(1.333, 1750) };
