// The renovated Thompson Center: a quarter disc whose whole curved front is mirrored glass, stepped back twice, with a sliced glass drum on top.
import { Camera, T, alpha, clamp, lerp, mix, noise, prism, rng } from "./core.js";
import { person } from "./street.js";

const PLOT = 76, R0 = 53, ROOF = 67, COLS = 60, SPREAD = Math.PI / 4;
// glass tiers: bottom and top height, bottom and top radius. Between them runs a dark planted terrace.
const TIERS = [[14, 29.8, 51.4, 48.2], [33, 47.4, 46.4, 43.6], [50.6, 64.6, 41.8, 39.6]];
const DRUM = { a: -4.5, b: 22.4, r: 15, low: ROOF + 1.2, high: 91 }; // over the atrium: place from the back corner, radius, slant

/** x, z: middle of the plot. turn: how far the front is swung from straight towards us, as in `frame` of towers-south.js. */
export function thompson(x, z, turn = 0.27) {
  const front = [-Math.sin(turn), -Math.cos(turn)], right = [Math.cos(turn), -Math.sin(turn)], m = PLOT / 2 - 0.4;
  // the back corner, from which every curve is struck, set so that the left end and the front just touch the edge of the plot
  const K = [x - m + R0 * Math.sin(turn + SPREAD), z - m + R0 * Math.cos(turn)];
  const world = ([a, b]) => [K[0] + a * right[0] + b * front[0], K[1] + a * right[1] + b * front[1]]; // a: to the right, b: towards us
  const curve = (r, n = COLS) => Array.from({ length: n + 1 }, (_, i) => { const q = lerp(-SPREAD, SPREAD - 0.07, i / n); return [r * Math.sin(q), r * Math.cos(q)]; });
  const poly = [...curve(R0, 16), [0, 0]].map(world), xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1]), z0 = Math.min(...zs);
  const wave = noise(21), cloud = noise(34);

  const draw = (pen) => {
    const { cam, ctx } = pen, R = rng("thompson"), Z = cam.p(K[0], 0, z0)[2], s = cam.f / Z, K_ = (c) => pen.at(c, Z), ink = K_(T.night), fine = !pen.simple && !cam.mirror, w1 = clamp(s * 0.17, 0.7, 2);
    const P = (p, y) => { const w = world(p); return cam.p(w[0], y, w[1]); };
    const climb = (p) => (cam.near && cam.sink !== null ? 0.4 * Math.max(0, cam.sink - cam.fall(world(p)[1])) : 0); // the street climbs away from us; the floors stay nearly level
    const dot = (p, r, c) => (ctx.beginPath(), ctx.arc(p[0], p[1], r, 0, 7), (ctx.fillStyle = c), ctx.fill());
    const strip = (lo, ya, hi, yb) => [...lo.map((p) => P(p, ya)), ...hi.map((p) => P(p, yb)).reverse()];
    const kit = { P, C: K_, dot, strip, curve, climb, world, R, s, ink, w1, fine };

    // outline of the whole, so that it stands clear of what is behind
    if (!pen.simple) for (const [w, c] of [[s * 0.9, alpha("#e9f1e2", 0.4)], [w1 * 3, ink]]) {
      pen.line([...curve(TIERS[2][3]), [0, 0]].map((p) => P(p, ROOF)), w, c, true);
      for (const [a, b, ra, rb] of TIERS) pen.line(strip(curve(ra), a, curve(rb), b), w, c, true);
    }
    TIERS.forEach((t, n) => {
      if (n) terrace(TIERS[n - 1][1], t[0], TIERS[n - 1][3], t[2] - 1.6);
      else pen.poly(strip(curve(t[2] - 1.6), 12.4, curve(t[2] - 1.6), t[0]), K_("#17495a"));
      glass(t, n);
    });
    roof(pen, kit);
    street(pen, kit);

    /** What the mirror shows: evening cloud, and the towers across the street broken up from pane to pane. */
    function mirror(t, y) {
      const j = (R() - 0.5) * 0.022, k = t + j + (wave(y * 0.35, t * 11) - 0.5) * 0.03, h = y + (R() - 0.5) * 2, up = clamp((y - 12) / 54);
      const town = [[0.015, 0.075, 26], [0.075, 0.125, 43], [0.2, 0.235, 25], [0.265, 0.34, 57], [0.34, 0.375, 40], [0.375, 0.41, 22], [0.585, 0.64, 28], [0.64, 0.665, 60], [0.665, 0.735, 46], [0.735, 0.77, 30], [0.87, 0.95, 40]].find(([l, r, top]) => k > l && k < r && h < top);
      const puff = clamp((cloud(t * 9 + y * 0.03, y * 0.11 - t * 3) * 0.65 + cloud(t * 24, y * 0.3) * 0.35 - 0.47) * 6), glow = Math.exp(-(((t - 0.165) / 0.028) ** 2)) + Math.exp(-(((t - 0.8) / 0.035) ** 2));
      const sky = mix(mix(mix("#5b9cb0", "#9fd0dc", up), "#e8f5f1", puff * (0.45 + 0.4 * up)), "#fff0d2", clamp(glow) * (0.5 + 0.3 * up));
      if (!town) return mix(sky, "#ffffff", R() * 0.07);
      const lit = Math.floor((k - town[0]) * 190) % 3 === 0 && Math.floor(h / 2) % 2 === 0;
      return mix(lit ? "#a9b7a6" : mix("#28586b", "#417b8c", R() * 0.8), sky, 0.1 + 0.22 * up);
    }

    function glass([ya, yb, ra, rb], n) {
      const rows = 8, rings = Array.from({ length: rows + 1 }, (_, k) => curve(lerp(ra, rb, k / rows)).map((p) => P(p, lerp(ya, yb, k / rows)))), pane = (i, k) => [rings[k][i], rings[k][i + 1], rings[k + 1][i + 1], rings[k + 1][i]];
      for (let i = 0; i < COLS; i++) for (let k = 0; k < rows; k++) {
        const t = (i + 0.5) / COLS, sky = mirror(t, lerp(ya, yb, (k + 0.5) / rows));
        // in the middle bay the atrium glimmers through: lit galleries, one to a storey
        const mid = clamp(1.35 - Math.abs(t - 0.47) / (0.15 - n * 0.02)), lamp = k % 2 === 0 && mid > 0 && wave(i * 0.33 + n * 7, k * 3 + 0.5) > 0.36, c = K_(lamp ? mix(sky, i % 5 ? "#ffd98f" : "#f0b978", (0.5 + 0.42 * mid) * (1 - n * 0.1)) : mix(sky, "#ffd9a0", mid * 0.16)), q = pane(i, k);
        pen.poly(q, c), pen.line(q, 0.6, c, true);
        if (lamp && fine && R() < 0.5) pen.lights.push({ q: q.map((p) => [+p[0].toFixed(1), +p[1].toFixed(1)]), color: c });
      }
      const wide = rings[0][COLS >> 1][0] - rings[0][(COLS >> 1) - 1][0], every = wide > 5 ? 1 : 2;
      for (let k = 1; k < rows; k++) pen.line(rings[k], k % 2 ? 0.6 : 1.1, alpha(ink, k % 2 ? 0.28 : 0.6));
      for (let i = every; i < COLS; i += every) pen.line([rings[0][i], rings[rows][i]], i % 4 ? 0.6 : 0.9, alpha(ink, i % 4 ? 0.34 : 0.55));
      for (const i of [17, 40]) pen.line([rings[0][i], rings[rows][i]], s * 0.28, K_("#123f4c")); // the joints between its three great bays
      pen.line(strip(curve(ra), ya, curve(rb), yb), w1, ink, true);
    }

    /** Between two tiers: a pale lip, planting, and bare trusses in front of a dark glazed wall. */
    function terrace(y0, y1, out, back) {
      const n = 44, edge = curve(out, n), wall = curve(back, n);
      pen.poly(strip(wall, y0, wall, y1), K_("#17495a"));
      if (fine) for (let i = 0; i < n; i++) if (R() < 0.42) pen.poly([P(wall[i], y0 + 0.8), P(wall[i + 1], y0 + 0.8), P(wall[i + 1], y1), P(wall[i], y1)], K_(R() < 0.66 ? "#f3cf8d" : "#4d95a0"));
      for (let i = 0; i < n; i += 2) pen.line([P(wall[i], y0), P(wall[i + 1], y1), P(wall[i + 2], y0)], s * 0.2, K_("#a9cfcd"));
      pen.poly(strip(edge, y0, wall, y0), K_("#d6e4d6"));
      if (fine) for (const [i, q] of curve(out - 1, 190).entries()) {
        const lush = wave(i * 0.11, y0);
        if (R() > (lush - 0.3) * 2.2) continue;
        const o = P(q, y0 + 0.3 + R() * 0.7), r = s * (0.2 + R() ** 2 * 0.62), c = R();
        dot(o, r + 0.6, ink), dot(o, r, K_(c < 0.08 ? "#cf9f55" : c < 0.5 ? "#2f7a78" : "#4f9a8a")), dot([o[0] - r * 0.3, o[1] - r * 0.35], r * 0.45, K_("#a5d3b0"));
      }
      const lip = strip(edge, y0 - 0.8, edge, y0 + 0.3);
      pen.poly(lip, K_("#fbf6e4")), pen.line(lip, w1 * 0.8, ink, true);
      if (fine) pen.line(edge.map((p) => P(p, y0 + 1.4)), 0.8, alpha(ink, 0.65));
    }
  };
  return { name: "thompson", parts: [{ ...prism(poly, 0, ROOF), draw }], box: [Math.min(...xs), Math.max(...xs), z0, Math.max(...zs)] };
}

/** Coping, a green roof round a paved ring, and the drum. */
function roof(pen, kit) {
  const { P, C, dot, strip, curve, world, R, s, ink, w1, fine } = kit, { ctx, cam } = pen, rim = TIERS[2][3], { a: da, b, r } = DRUM;
  const cope = strip(curve(rim), TIERS[2][1], curve(rim), ROOF), area = (k) => [...curve(k, 40), [0, rim - k + 0.01]].map((p) => P(p, ROOF));
  pen.poly(cope, C("#f1f3e4")), pen.line(cope, w1, ink, true);
  if (cam.mirror) return;
  pen.poly(area(rim), C("#fbf6e4")), pen.line(area(rim), w1 * 1.1, ink, true);
  pen.poly(area(rim - 1.1), C("#d3dfcd"));
  const bed = area(rim - 3.4), X = bed.map((p) => p[0]), Y = bed.map((p) => p[1]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y);
  pen.poly(bed, C("#62a48f"));
  if (fine) {
    ctx.save(), pen.path(bed), ctx.clip();
    for (let i = 0; i < ((x1 - x0) * (y1 - y0)) / 9; i++) dot([x0 + R() * (x1 - x0), y0 + R() * (y1 - y0)], 0.7 + R() * 1.5, C(["#4f9284", "#93c6a2", "#3f7f78", "#b9d6a6", "#d9b56e"][Math.floor(R() ** 1.4 * 5)]));
    ctx.restore();
  }
  pen.line(bed, w1 * 0.8, ink, true);
  const ring = Array.from({ length: 64 }, (_, i) => P([da + (r + 2) * Math.cos(i * 0.09817), b + (r + 2) * Math.sin(i * 0.09817)], ROOF));
  pen.poly(ring, C("#d3dfcd")), pen.line(ring, w1 * 0.7, ink, true);
  drum(pen, kit);
  if (!fine) return;
  for (const p of [[-24.6, 26.6], [-23, 28.4], [-14, 35.8], [13, 36], [20, 29]]) { const w = world(p); person(pen, w[0], w[1], ROOF, p[0] < 0 ? "walk" : "stand"); }
  for (const p of curve(rim - 0.6, 30)) pen.line([P(p, ROOF), P(p, ROOF + 1.2)], 0.8, ink);
  pen.line(curve(rim - 0.6).map((p) => P(p, ROOF + 1.2)), 1, ink);
}

/** A cylinder of fins cut off at a slant: its glass lid leans towards us, with lamplight and galleries inside. */
function drum(pen, { P, C, dot, R, s, ink, w1, fine }) {
  const { ctx } = pen, { a: da, b, r, low, high } = DRUM, N = 80;
  const at = (i, k = 1) => [da + r * k * Math.cos((i / N) * 2 * Math.PI), b - r * k * Math.sin((i / N) * 2 * Math.PI)]; // 0 is right, a quarter round is the far side
  const slant = (p) => lerp(high, low, clamp((p[1] - b + r) / (2 * r))), lid = Array.from({ length: N }, (_, i) => P(at(i), slant(at(i))));
  if (fine) pen.poly(Array.from({ length: N }, (_, i) => { const p = at(i); return P([p[0] + 6, p[1] - 3], ROOF); }), alpha(T.deep, 0.25));
  pen.line(lid, s * 0.7 + w1 * 2.6, ink, true);
  // the wall outside, on our side of it: lit glass between pale fins
  for (let i = N / 2 - 1; i <= N; i++) {
    const p = at(i), q = at(i + 1), l = lid[i % N], m = lid[(i + 1) % N];
    pen.poly([P(p, ROOF), P(q, ROOF), m, l], C(i % 4 === 1 ? "#ffd98f" : i % 2 ? "#3c8190" : "#2d6c7a")), pen.line([P(p, ROOF), l], s * 0.24, C("#eaf3e6")), pen.line([P(q, ROOF), m], 0.6, alpha(ink, 0.7));
  }
  pen.line(Array.from({ length: N / 2 + 1 }, (_, i) => P(at(N / 2 + i), ROOF)), w1, ink);
  ctx.save(), pen.path(lid), ctx.clip();
  const X = lid.map((p) => p[0]), Y = lid.map((p) => p[1]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y), wash = (...stops) => { const g = ctx.createLinearGradient(x0, y0, lerp(x0, x1, 0.35), y1); stops.forEach(([k, c]) => g.addColorStop(k, c)); (ctx.fillStyle = g), ctx.fillRect(x0, y0, x1 - x0, y1 - y0); };
  wash([0, C("#f3cf8d")], [1, C("#fff0c8")]);
  // the far wall inside, storey by storey: bright rooms, a pale gallery edge, plants hanging over it
  const far = (y, k = 0.98) => Array.from({ length: N / 2 + 1 }, (_, i) => P(at(i, k), y)), H = 3.9;
  for (let y = 53; y < high; y += H) {
    const lo = far(y), hi = far(y + H - 0.8), top = far(y + H), gallery = y < 78, edge = far(y, 0.84), rail = far(y + 1, 0.84);
    for (let i = 0; i < N / 2; i++) {
      pen.poly([lo[i], lo[i + 1], top[i + 1], top[i]], C(!gallery ? (i % 2 ? "#bfe0da" : "#94c9ca") : i % 5 === 0 ? "#c98a58" : R() < 0.8 ? "#ffdf9c" : R() < 0.5 ? "#f2bd78" : "#8fbfae"));
      if (!gallery) pen.line([lo[i], top[i]], s * 0.14, C("#fbf6e4"));
      else if (i % 2) pen.line([lo[i], hi[i]], 0.8, alpha(ink, 0.5));
    }
    if (!gallery) { pen.line(lo, 0.8, alpha(ink, 0.5)); continue; }
    pen.poly([...lo, ...[...edge].reverse()], C("#c08d5c")), pen.poly([...edge, ...[...rail].reverse()], C("#fbf6e4")), pen.line(edge, 0.9, ink), pen.line(rail, 0.8, ink);
    if (fine) for (let i = 1; i < N / 2; i++) if (R() < 0.5) { const q = s * (0.24 + R() * 0.3), o = rail[i]; dot(o, q + 0.6, ink), dot(o, q, C("#4a978a")), dot([o[0] - q * 0.3, o[1] + q], q * 0.7, C("#86bd97")); }
  }
  // the lid: a sheen of sky, strongest at its high end, two bright streaks, and the steel grid
  wash([0, alpha("#e3f3f1", 0.6)], [0.4, alpha("#a9d6dc", 0.22)], [1, alpha("#8cc3cd", 0.04)]);
  const on = (a, q) => P([da + a, b + q], slant([a, b + q]));
  for (const [a, w, o] of [[-9.5, 3.4, 0.3], [-4.6, 1.2, 0.3], [5, 4, 0.2]]) pen.poly([on(a, r), on(a + w, r), on(a + w + 5, -r), on(a + 5, -r)], alpha("#ffffff", o));
  for (let q = -r, i = 0; q <= r + 0.01; q += r / 7, i++) {
    const c = Math.sqrt(Math.max(0, r * r - q * q)), bold = i % 7 === 0 || i === 3 || i === 11, w = bold ? s * 0.2 : 0.9, col = bold ? C("#fbf6e4") : alpha(C("#1f5f6b"), 0.75);
    pen.line([on(q, -c), on(q, c)], w, col), pen.line([on(-c, q), on(c, q)], w, col);
  }
  ctx.restore();
  pen.line(lid, s * 0.6 + 1.8, ink, true), pen.line(lid, s * 0.6, C("#fffaea"), true);
  if (fine) pen.lights.push({ q: Array.from({ length: 10 }, (_, i) => lid[i * 8].slice(0, 2).map((e) => +e.toFixed(1))), color: C("#ffdf9c") });
}

/** Street level: tall bronze columns under a beam, two storeys of lit hall behind them. */
function street(pen, { P, C, dot, strip, curve, climb, world, R, s, ink, w1, fine }) {
  const H = 10.8, n = 54, up = (h) => (p) => P(p, climb(p) + h), wall = curve(R0 - 5.5, n), edge = curve(R0, n);
  const floor = [...edge.map(up(0)), ...wall.map(up(0)).reverse()];
  pen.poly(floor, C("#f0d6a2")), pen.line(edge.map(up(0)), w1, ink);
  for (let i = 0; i < n; i++) {
    const q = (a, b, c) => pen.poly([up(a)(wall[i]), up(a)(wall[i + 1]), up(b)(wall[i + 1]), up(b)(wall[i])], C(c));
    q(0, H, "#5b4032"), q(0.2, 4.7, R() < 0.8 ? "#ffdc97" : "#c98d55"), q(5.7, H, R() < 0.75 ? "#ffe8b8" : "#d9a468");
    if (fine && R() < 0.4) dot(up(6.2)(wall[i]), s * 0.45, C("#4a978a"));
    if (fine && R() < 0.35) pen.line([up(0.1)(wall[i]), up(1.2)(wall[i])], s * 0.36, C(R() < 0.5 ? "#7c4f3a" : "#2f7a78"));
    if (i % 2 === 0) pen.line([up(0)(wall[i]), up(H)(wall[i])], 0.9, alpha(ink, 0.75));
  }
  pen.line(wall.map(up(5.2)), s * 0.5, C("#6a4a38")), pen.line(wall.map(up(0)), 0.9, ink);
  if (fine) for (let i = 0; i < 15; i++) { const p = curve(R0 - 1 - R() * 3, 100)[Math.floor(R() * 101)], w = world(p); person(pen, w[0], w[1], climb(p)); }
  for (const p of curve(R0 - 1.2, 9)) {
    const a = up(0)(p), b = up(H)(p), w = s * 1.1, hi = s * 0.28;
    pen.line([a, b], w + 1.8, ink), pen.line([a, b], w, C("#8f6248")), pen.line([[a[0] - hi, a[1]], [b[0] - hi, b[1]]], hi, C("#e6bb8b"));
  }
  const beam = [...edge.map(up(H - 0.4)), ...edge.map(up(12.5)).reverse()];
  // the canopy over it, planted like the terraces above
  const lid = [...edge.map(up(12.5)), ...curve(R0 - 6.5, n).map(up(12.5)).reverse()];
  pen.poly(lid, C("#d6e4d6"));
  if (fine) for (const [i, q] of curve(R0, 110).entries()) pen.line([up(12.5)(q), up(12.5)(curve(R0 - 6.5, 110)[i])], 0.6, alpha(ink, i % 2 ? 0.14 : 0.3));
  if (fine) for (const q of curve(R0 - 1, 150)) if (R() < 0.5) { const o = up(12.9 + R() * 0.5)(q), r = s * (0.2 + R() ** 2 * 0.5); dot(o, r + 0.6, ink), dot(o, r, C(R() < 0.5 ? "#2f7a78" : "#4f9a8a")), dot([o[0] - r * 0.3, o[1] - r * 0.3], r * 0.45, C("#a5d3b0")); }
  pen.poly(beam, C("#9c6c4e")), pen.line(beam, w1, ink, true), pen.line(edge.map(up(12)), s * 0.24, C("#f0c795"));
}

// As in the picture, on plain ground. k enlarges around a point [x, height, z] put in the middle of the sheet.
const LENS = { desktop: [{ x: 55, y: 92, z: -200, f: 3200, yaw: -0.0996, near: { from: 312, to: 150, drop: 70 } }, 185, 253, 0.27], phone: [{ x: 62, y: 92, z: -200, f: 1750, yaw: -0.094, near: { from: 312, to: 150, drop: 105 } }, 170.5, 285.5, 0.22] };
const view = (name, k, [x, y, z]) => [() => {
  const [lens, px, pz, turn] = LENS[name], b = thompson(px, pz, turn), draw = (pen) => {
    const { W, H } = pen.cam, c = new Camera({ ...lens, W, H, f: lens.f * k, pcx: 0, hy: 0 });
    c.sink = c.fall(b.box[2]);
    const p = c.p(x, y, z);
    (c.pcx = W / 2 - p[0]), (c.hy = H / 2 - p[1]), (pen.cam = c);
    b.parts[0].draw(pen);
  };
  return { ...b, parts: [{ ...b.parts[0], draw }] };
}, 440, 95];
export const studies = {
  thompson: view("desktop", 1.5, [180, 44, 225]), thompsonX2: view("desktop", 3, [180, 74, 235]), thompsonStreet: view("desktop", 3, [172, 16, 220]), thompsonPhone: view("phone", 2.4, [166, 44, 258]),
};
