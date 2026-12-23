// Trees and people: small, but no two quite alike.
import { T, alpha, clamp, mix, rng } from "./core.js";

const KIND = (k) => (k < 0.36 ? "round" : k < 0.6 ? "spread" : k < 0.76 ? "column" : k < 0.93 ? "young" : "gold");
/** Where the crown of a tree is in the picture: [left, right, top, bottom] */
export function crown(cam, x, z, y, r) {
  const kind = KIND(rng(`t${x.toFixed(2)}${z.toFixed(2)}`)()), p = cam.p(x, y, z), q = ((r * cam.f) / p[2]) * (kind === "young" ? 0.72 : 1), [w, h, c] = { round: [1, 1, 1.62], spread: [1.28, 0.9, 1.62], column: [0.75, 1.3, 1.9], young: [1, 1, 1.62], gold: [1, 1, 1.62] }[kind];
  return [p[0] - q * w, p[0] + q * w, p[1] - q * (c + h), p[1] - q * (c - h)];
}

/** kind: round | spread | column | young | gold */
export function tree(pen, x, z, y, r) {
  const { cam, ctx } = pen, R = rng(`t${x.toFixed(2)}${z.toFixed(2)}`), p = cam.p(x, y, z), s = cam.f / p[2], k = R();
  const kind = KIND(k);
  const q = r * s * (kind === "young" ? 0.72 : 1), [wx, wy] = { round: [1, 1], spread: [1.28, 0.78], column: [0.62, 1.4], young: [0.9, 0.95], gold: [1, 1] }[kind];
  if (q < 1.2) return;
  const at = (c) => pen.at(c, p[2]), ink = at(T.night), lean = (R() - 0.5) * q * 0.3, cx = p[0] + lean, cy = p[1] - q * (kind === "column" ? 1.9 : 1.62);
  const bark = Math.max(0.9, q * 0.15);
  pen.line([[p[0], p[1]], [p[0] + lean * 0.3, p[1] - q * 0.6], [cx, cy]], bark, ink);
  if (q > 6) for (const d of [-1, 1]) pen.line([[p[0] + lean * 0.3, p[1] - q * 0.55], [cx + d * q * wx * 0.45, cy + q * wy * 0.1]], bark * 0.6, ink);
  const [lo, mid, hi] = kind === "gold" ? ["#8a6a3c", "#cf9f55", "#f6dda2"] : [mix(T.lake, T.deep, 0.45), mix(T.lagoon, T.lake, 0.35 + R() * 0.25), "#c5e4c9"];
  const blob = (a, b, c, col) => (ctx.beginPath(), ctx.arc(a, b, c, 0, 7), (ctx.fillStyle = col), ctx.fill());
  // clumps, back ones first, so the crown has an outline of its own
  const n = q > 5 ? 11 + Math.floor(R() * 7) : 6, l = Array.from({ length: n }, () => {
    const a = R() * 7, m = Math.sqrt(R()) * 0.74;
    return [cx + Math.cos(a) * q * m * wx, cy + Math.sin(a) * q * m * wy, q * (0.22 + R() * 0.22) * (kind === "column" ? 0.85 : 1)];
  }).sort((a, b) => a[1] - b[1]);
  l.forEach(([a, b, c]) => blob(a, b, c + clamp(q * 0.07, 0.4, 1.1), ink));
  l.forEach(([a, b, c]) => {
    blob(a, b, c, at(lo));
    blob(a - c * 0.24, b - c * 0.26, c * 0.66, at(mid));
    if (q > 5) {
      ctx.beginPath(), ctx.arc(a, b, c * 0.82, 0.25, 1.5), (ctx.strokeStyle = alpha(ink, 0.6)), (ctx.lineWidth = 0.8), ctx.stroke();
    }
  });
  if (q > 4)
    for (let i = 0; i < q * 3.4; i++) {
      const [a, b, c] = l[Math.floor(R() * n)], t = Math.PI * (0.85 + R() * 0.75), m = c * (0.45 + R() * 0.5);
      blob(a + Math.cos(t) * m, b + Math.sin(t) * m, 0.45 + R() * 0.75, at(hi)); // sun side: up and to the left
    }
}

const COATS = [T.night, T.deep, T.lake, "#f3e6c8", T.terracotta, "#e0b469", "#8ccbcd"];
/** pose: stand | walk | sit | wave | stoop | dog | pair | bike */
export function person(pen, x, z, y, pose) {
  const p = pen.cam.p(x, y, z), s = pen.cam.f / p[2], R = rng(`p${x.toFixed(2)}${z.toFixed(2)}`), c = pen.ctx;
  if (s < 2.4) return;
  const kind = pose ?? ["walk", "walk", "stand", "pair", "walk", "dog", "bike", "stand"][Math.floor(R() * 8)], face = R() < 0.5 ? -1 : 1;
  const at = (v) => pen.at(v, p[2]), ink = at(T.night), P = (u, v) => [p[0] + u * s * face, p[1] - v * s];
  const L = (l, w, col) => pen.line(l.map((v) => P(...v)), Math.max(0.8, w * s), col), head = (u, v, col = "#c99a78") => (c.beginPath(), c.arc(...P(u, v), Math.max(0.75, 0.17 * s), 0, 7), (c.fillStyle = at(R() < 0.5 ? T.night : col)), c.fill());
  const one = (o, k = kind) => {
    const coat = at(COATS[Math.floor(R() * COATS.length)]);
    if (k === "sit") return L([[o + 0.42, 0.05], [o + 0.38, 0.5], [o, 0.52]], 0.2, ink), L([[o, 0.5], [o + 0.03, 1.02]], 0.4, coat), head(o + 0.05, 1.32);
    if (k === "stoop") return L([[o - 0.1, 0], [o - 0.05, 0.75]], 0.24, ink), L([[o - 0.05, 0.75], [o + 0.4, 1.15]], 0.4, coat), L([[o + 0.4, 1.05], [o + 0.6, 0.55]], 0.13, coat), head(o + 0.62, 1.34);
    const st = k === "walk" ? 0.28 : 0.09;
    L([[o - st, 0], [o, 0.82]], 0.16, ink), L([[o + st, 0], [o, 0.82]], 0.16, ink), L([[o, 0.8], [o + 0.02, 1.38]], 0.4, coat), head(o + 0.04, 1.68);
    if (k === "wave") L([[o + 0.1, 1.35], [o + 0.42, 1.62], [o + 0.5, 2.05]], 0.13, coat);
    if (k === "walk") L([[o + 0.05, 1.3], [o + 0.3, 0.95]], 0.13, coat);
  };
  if (s > 6) L([[0, 0], [1.1, 0.02]], 0.14, alpha(ink, 0.35)); // long evening shadow
  if (kind === "pair") return one(-0.3, "walk"), one(0.35, "stand");
  if (kind === "dog") return one(0, "walk"), L([[0.75, 0.35], [1.3, 0.35]], 0.26, at("#a9764a")), L([[0.8, 0], [0.8, 0.35]], 0.09, ink), L([[1.25, 0], [1.25, 0.35]], 0.09, ink), L([[1.34, 0.42], [1.42, 0.55]], 0.2, at("#a9764a")), L([[0.28, 0.95], [1.2, 0.5]], 0.05, ink);
  if (kind === "bike") {
    for (const u of [-0.6, 0.6]) c.beginPath(), c.arc(...P(u, 0.36), 0.36 * s, 0, 7), (c.strokeStyle = ink), (c.lineWidth = Math.max(0.7, 0.07 * s)), c.stroke();
    L([[-0.6, 0.36], [-0.1, 0.85], [0.5, 0.85], [0.6, 0.36]], 0.07, at(T.terracotta)), L([[0, 0.3], [-0.12, 0.95]], 0.16, ink);
    return L([[-0.14, 0.95], [0.18, 1.42]], 0.36, at(COATS[Math.floor(R() * COATS.length)])), L([[0.18, 1.35], [0.52, 1]], 0.12, ink), head(0.28, 1.68);
  }
  one(0);
}
