// The Daley Center and the Picasso on its plaza: two works in the same rusted steel.
import { Camera, DIR, Face, T, alpha, clamp, lerp, mix, noise, prism, rng } from "./core.js";
import { box, shadowOnPlane, smallBox } from "./massing.js";

// Rusted steel, [sunlit, turned, shade]: darker and warmer than the 'L' and the Thompson columns.
const RUST = ["#96502f", "#713a26", "#40251f"];

/** A smooth curve through points of any dimension. */
const curve = (P, n = 7) => [P[0], ...P.slice(1).flatMap((b, i) => {
  const a = P[i], p = P[i - 1] ?? a, q = P[i + 2] ?? b;
  return Array.from({ length: n }, (_, k) => {
    const t = (k + 1) / n;
    return a.map((v, d) => 0.5 * (2 * v + (b[d] - p[d]) * t + (2 * p[d] - 5 * v + 4 * b[d] - q[d]) * t * t + (3 * v - p[d] - 3 * b[d] + q[d]) * t ** 3));
  });
})];

// The sculpture in metres. Flat plates as [across, up]; a wing as [distance from the spine, up].
const both = (half) => [...half, ...half.map(([a, y]) => [-a, y]).reverse()];
const CHEST = both([[1.62, 0], ...curve([[1.66, 0.9], [1.6, 2.2], [1.3, 3.6], [0.82, 4.6], [0.3, 5.15]])]);
const SPINE = both([[0.3, 5.1], ...curve([[0.44, 5.4], [0.56, 6], [0.46, 6.7], [0.24, 7.2]]), [0.66, 7.45], ...curve([[0.36, 7.7], [0.2, 7.95]]), [0.7, 8.2], ...curve([[0.4, 8.8], [0.22, 9.7], [0.12, 11.8]])]);
const FACE = both([[0, 4.62], ...curve([[0.42, 4.86], [1.05, 4.72], [1.62, 4.36], [2.02, 3.84]]), ...curve([[2.02, 3.84], [1.3, 3.62], [0.82, 3], [0.6, 2.1], [0.56, 1.1], [0.68, 0]])]);
const RIM = curve([[2.75, 7.5], [3.3, 8.2], [3.5, 9.2], [3.2, 10.3], [2.4, 11.2], [1.3, 11.6], [0, 11.5]]); // the round opening
const WING = [...RIM, ...curve([[0, 14.1], [0.35, 14.9], [1.1, 15.2], [2.2, 14.8], [3.5, 13.4], [4.7, 11.3], [5.5, 8.8], [5.8, 6.4], [5.6, 4.7], [5.2, 4.2], [4.7, 4.5], [3.9, 5.7], [2.75, 7.5]])];

/** x, z: middle of the plot. o.turn: how far it is swung from straight ahead towards the left; o.k: enlargement. */
export function picasso(x, z, o = {}) {
  const { turn = 0.2, k = 1 } = o, sin = Math.sin(turn), cos = Math.cos(turn);
  const W = ([a, y, b]) => [x + k * (a * cos - (b + 2) * sin), y * k, z - k * (a * sin + (b + 2) * cos)]; // b: towards us
  const STEP = 0.55, wing = (d) => ([w, y]) => [d * (0.12 + 0.52 * w + 0.4 * Math.sin((Math.PI * w) / 5.8)), y + STEP, -0.84 * w];
  const flat = (b) => ([a, y]) => [a, y + STEP, b], face = ([a, v]) => [a, 9.1 + v * 0.98 + STEP, 1.5 - v * 0.36];
  const slab = [[-6.4, 1.5], [6.4, 1.5], [6.4, -6.8], [-6.4, -6.8]], foot = slab.map(([a, b]) => W([a, 0, b])).map((p) => [p[0], p[2]]);
  const xs = foot.map((p) => p[0]), zs = foot.map((p) => p[1]), z0 = Math.min(...zs);

  const draw = (pen) => {
    const { cam, ctx } = pen, Z = cam.p(x, 0, z0)[2], s = (cam.f / Z) * k, C = (c) => pen.at(c, Z), ink = C(T.night), fine = !pen.simple && !cam.mirror, w1 = clamp(s * 0.13, 0.6, 2.4), R = rng("picasso");
    const P = (p) => cam.p(...W(p)), ground = (px, pz) => cam.p(px, cam.near && cam.sink !== null ? cam.sink - cam.fall(pz) : 0, pz);
    const shade = (p) => { const [px, y, pz] = W(p); return ground(px + DIR[0] * y * 0.62, pz + DIR[1] * y * 0.62); };
    const left = WING.map(wing(-1)), right = WING.map(wing(1)), chest = CHEST.map(flat(0)), spine = SPINE.map(flat(0.05)), mask = FACE.map(face);
    // the base: a ramp that climbs away from us, then curls up into a saddle with a hump at either end
    const ramp = [[-5.3, STEP, 0.2], [5.3, STEP, 0.2], [4.9, 1.9, -5.4], [-4.9, 1.9, -5.4]];
    const back = both(curve([[4.9, 1.9], [4.85, 3.2], [4.3, 4.2], [3.3, 4.45], [2.2, 3.7], [1, 3.05], [0, 2.95]])).map(([a, y]) => [a, y, -5.4 - (y - 1.9) * 0.16]);
    const rods = [-1, 1].flatMap((d) => Array.from({ length: 10 }, (_, i) => [wing(d)(RIM[Math.round(lerp(1, RIM.length - 7, i / 9))]), [d * 0.16, lerp(5.9, 11, (i / 9) ** 0.9) + STEP, 0]]));

    // granite step, then the shadow over step and paving, kept short, like those of the people, so that it stays on the plaza
    const top = slab.map(([a, b]) => P([a, STEP, b]));
    for (const e of [[3, 0], [0, 1]]) {
      const q = [...e.map((i) => P([slab[i][0], 0, slab[i][1]])), ...e.map((i) => top[i]).reverse()];
      pen.poly(q, C(e[0] ? "#9dbdb6" : "#bccdc0")), pen.line(q, w1 * 0.7, ink, true);
    }
    pen.poly(top, C("#e9ead7"));
    if (fine) for (const a of [-3.2, 0, 3.2]) pen.line([P([a, STEP, 1.5]), P([a, STEP, -6.8])], 0.7, alpha(ink, 0.25));
    pen.line(top, w1 * 0.8, ink, true);
    if (!cam.mirror) {
      ctx.save(), ctx.beginPath();
      for (const part of [back, left, right, chest, spine, mask]) {
        const q = part.map(shade), area = q.reduce((n, p, i) => { const r = q[(i + 1) % q.length]; return n + p[0] * r[1] - r[0] * p[1]; }, 0);
        (area < 0 ? q.reverse() : q).forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))), ctx.closePath();
      }
      (ctx.globalCompositeOperation = "multiply"), (ctx.fillStyle = "#9cc4c4"), ctx.fill("nonzero");
      if (fine) for (const r of rods.slice(0, 10)) pen.line(r.map(shade), Math.max(0.7, s * 0.09), "#a9cbca");
      ctx.restore();
    }

    const plate = (l, c) => { const q = l.map(P); pen.poly(q, C(c)), pen.line(q, w1, ink, true); return q; };
    // an outline of its own, so that it stands clear of the paving
    if (!pen.simple) for (const [w, c] of [[w1 * 3.4, alpha("#f3efd9", 0.5)], [w1 * 2.2, ink]]) for (const l of [back, ramp, left, right, chest, spine, mask]) pen.line(l.map(P), w, c, true);
    const grain = (q, c, n) => { // rust runs straight down the plates
      if (!fine || s < 5) return;
      const X = q.map((p) => p[0]), Y = q.map((p) => p[1]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y);
      ctx.save(), pen.path(q), ctx.clip();
      for (let i = 0; i < n; i++) { const u = lerp(x0, x1, R()), v = lerp(y0, y1, R()), h = s * (0.8 + R() * 3); pen.line([[u, v], [u + h * 0.03, v + h]], 0.7, alpha(c, 0.2 + R() * 0.35)); }
      ctx.restore();
    };
    grain(plate(back, "#66351f"), "#a8623d", 26);
    const floor = plate(ramp, "#8f4d2e");
    if (fine) { // the breast plate throws its shade across the ramp
      ctx.save(), pen.path(floor), ctx.clip();
      pen.poly(chest.map(([a, y, b]) => { const t = (y - 1.2) * 0.9; return P([a + t * 0.9, 1.2, b - t * 0.75]); }), alpha("#3a201b", 0.62)), ctx.restore();
    }
    grain(floor, "#c98659", 16);
    pen.line([P([-4.9, 1.9, -5.4]), P([4.9, 1.9, -5.4])], w1 * 0.7, C("#c98659"));

    // the two wings: the left one takes the sun, the right one is in its own shade
    for (const l of [right, left]) {
      const sunny = l === left, q = plate(l, sunny ? RUST[0] : RUST[2]);
      grain(q, sunny ? "#c67c50" : "#80452c", 60), sunny && grain(q, RUST[1], 40);
      pen.line(q.slice(RIM.length + 6, RIM.length + 46), w1 * 0.6, C(sunny ? "#e0a273" : "#87492f")), pen.line(q.slice(0, RIM.length), w1 * 0.6, C(sunny ? "#5a2f22" : "#9a5939"));
    }
    for (const r of rods) { const q = r.map(P); pen.line(q, Math.max(0.8, s * 0.13) + (fine && s > 7 ? 0.9 : 0), ink), pen.line(q, Math.max(0.6, s * 0.1), C("#d9a57c")); }

    for (const l of [chest, spine]) {
      grain(plate(l, RUST[1]), "#a8623d", l === chest ? 26 : 12);
      pen.line(l.slice(l.length >> 1).map(([a, y, b]) => P([a * 0.93, y, b])), w1 * 0.7, C("#c47c50"));
    }
    // the mask leans out over the breast and catches the light
    ctx.save(), pen.path(spine.map(P)), ctx.clip(), pen.poly(mask.map(([a, y, b]) => P([a + 0.25, y - 1.3, b - 1])), alpha("#2c1a18", 0.6)), ctx.restore();
    pen.line(mask.map(([a, y, b]) => P([a, y - 0.14, b - 0.05])), w1 * 1.6, C(RUST[2]), true);
    grain(plate(mask, "#d79a68"), "#b87547", 14);
    const lid = both(curve([[0.86, 3.72], [0.5, 3.98], [0, 4.08]])), almond = [...lid, ...lid.map(([a, v]) => [a, 7.44 - v]).reverse()].map(face).map(P);
    const dot = (a, v, r) => pen.poly(Array.from({ length: 14 }, (_, i) => P(face([a + r * Math.cos(i * 0.449), v + r * Math.sin(i * 0.449)]))), r < 0.1 ? C("#d79a68") : ink);
    if (s > 3) {
      pen.poly(almond, C("#f0c391")), pen.line(almond, Math.max(0.8, w1 * 0.9), ink, true);
      for (const a of [-0.27, 0.27]) dot(a, 3.72, 0.2), dot(a, 0.42, 0.18), s > 16 && (dot(a, 3.72, 0.08), dot(a, 0.42, 0.08));
    }
  };
  // a low plate for the scene's own shadows: the sculpture casts its true one itself
  return { name: "picasso", parts: [{ ...prism(foot, 0, 1.4), draw }], box: [Math.min(...xs), Math.max(...xs), z0, Math.max(...zs)] };
}

const FH = 5.5, LOBBY = 6.5, CROWN = 4; // storey, glass hall at the ground, louvres under the roof

/** x, z: middle of the plot, square to the axes. o.floors or o.h: the storeys keep their true height, only their number changes. */
export function daleyCenter(x, z, o = {}) {
  const w = o.w ?? 40, d = o.d ?? 20, n = o.floors ?? Math.max(1, Math.round(((o.h ?? 38) - LOBBY - CROWN) / FH)), H = LOBBY + n * FH + CROWN;
  const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, plan = box(x0, x1, z0, z1), glow = noise(65);

  const draw = (pen) => {
    const { cam } = pen, Z = cam.p(x0, 0, z0)[2], s = cam.f / Z, C = (c) => pen.at(c, Z), ink = C(T.night), fine = !pen.simple && !cam.mirror, w1 = clamp(s * 0.16, 0.7, 2.2), R = rng("daley"), low = H < cam.y + (cam.sink ?? 0);
    const lines = [[[x0, z1], [x0, z0]], [[x0, z0], [x1, z0]]]; // the left end and the front
    const wall = (a, b, y0, y1) => new Face(pen, [a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], RUST);
    const F = lines.map(([a, b]) => wall(a, b, 0, H));
    if (!pen.simple) for (const [t, c] of [[s * 0.9, alpha("#e9f1e2", 0.4)], [w1 * 3, ink]]) { for (const f of F) pen.line(f.outline(), t, c, true); low && pen.line(plan.map((p) => cam.p(p[0], H, p[1])), t, c, true); }

    // the hall: set back behind the columns, lit, with stone lift cores inside
    const k = 3.2;
    pen.poly(plan.map((p) => cam.p(p[0], 0.05, p[1])), C("#d8c9a4"));
    for (const [a, b] of [[[x0 + k, z1], [x0 + k, z0 + k]], [[x0 + k, z0 + k], [x1, z0 + k]]]) {
      const f = wall(a, b, 0, LOBBY), m = Math.round(f.w / 1.8);
      pen.poly(f.outline(), C("#ffdf9f"));
      for (let i = 0; i < m; i++) if (i % 5 === 2 || i % 5 === 3) f.rect(C("#cf9a62"), (i * f.w) / m, 0, ((i + 1) * f.w) / m, LOBBY);
      for (let i = 0; i <= m; i++) f.hair((i * f.w) / m, 0, (i * f.w) / m, LOBBY, 0.9, ink);
      f.hair(0, 2.6, f.w, 2.6, 0.8, ink), f.hair(0, 0, f.w, 0, 1.2, ink), f.flush();
    }

    F.forEach((f, side) => {
      const lit = side === 0, A = (c) => C(lit ? c : mix(c, "#2b1c1d", 0.24)), bays = Math.round(f.w / 20), ribs = Math.round(f.w / 1.45), step = f.w / ribs, rib = step * f.upx > 3;
      const [web, hi, lo] = [A(RUST[1]), A("#a35c39"), A(RUST[2])];
      pen.poly(f.quad(0, LOBBY, f.w, H), web);
      for (let i = 0; i < n; i++) {
        const v = LOBBY + i * FH, sill = v + 1.9, head = v + FH - 0.15;
        // bronze glass: curtains and lamps low down, the evening sky further up
        for (let j = 0; j < ribs; j += 2) {
          const u = j * step, u1 = Math.min(f.w, u + step * 2), t = glow(j * 0.13 + side * 9 + i * 0.21, i * 0.9), up = clamp(i / Math.max(4, n - 1)), sky = mix("#5f4a36", "#c3a472", clamp((t - 0.35) * 2.2)), on = glow(j * 0.24 + 40, i * 2.7 + side * 5) > 0.66;
          f.rect(A(on ? "#ffd58a" : mix(sky, "#8fb9b2", 0.12 + up * 0.22)), u, sill, u1 + 0.05, head);
          if (!on && fine && R() < 0.4) f.rect(A("#d9bd8b"), u + 0.15, sill + 1.1 + R() * 1.4, u1 - 0.1, head);
          else if (on && fine && R() < 0.4) f.light(u, sill, u1, head);
        }
        f.rect(lo, 0, head - 0.4, f.w, head + 0.15), f.rect(hi, 0, sill - 0.24, f.w, sill), f.rect(lo, 0, v, f.w, v + 0.28);
        f.flush();
        if (rib) for (let j = 1; j < ribs; j++) f.hair(j * step, v + 0.28, j * step, sill - 0.24, 0.7, lo);
        for (let j = 2; j < ribs; j += 2) f.hair(j * step, sill, j * step, head, rib ? 1 : 0.6, ink);
        if (fine && s > 5) f.hair(0, sill + 0.95, f.w, sill + 0.95, 0.7, ink); // the rail behind the glass
        f.hair(0, sill, f.w, sill, 0.9, ink), f.hair(0, v, f.w, v, 1, ink), f.flush();
      }
      // the crown: a band of upright louvres
      const c0 = H - CROWN;
      f.rect(lo, 0, c0, f.w, H - 0.7), f.rect(hi, 0, H - 0.7, f.w, H), f.flush();
      for (let j = 0; j <= ribs * 2; j++) f.hair((j * step) / 2, c0 + 0.2, (j * step) / 2, H - 0.7, j % 4 ? 0.7 : 1.1, j % 4 ? web : hi);
      f.hair(0, H - 0.7, f.w, H - 0.7, 0.9, ink), f.hair(0, c0, f.w, c0, 1, ink), f.flush();
      // columns stand outside the wall; seen in plan they are crosses, slimmer from stage to stage
      for (let b = 0; b <= bays; b++) for (let q = 0; q < 3; q++) {
        const y0 = (H * q) / 3, y1 = (H * (q + 1)) / 3, half = 1.05 - q * 0.17, m = clamp((b * f.w) / bays, half, f.w - half), out = 0.95 - q * 0.12;
        const front = f.quad(m - half, y0, m + half, y1, out), web2 = f.quad(m - half * 0.42, y0, m + half * 0.42, y1, out + 0.3);
        for (const u of [m - half, m + half]) { const l = [f.pt(u, y0), f.pt(u, y0, out), f.pt(u, y1, out), f.pt(u, y1)]; pen.poly(l, lo), pen.line(l, w1 * 0.6, ink, true); }
        pen.poly(front, A("#8a482c")), pen.line(front, w1 * 0.8, ink, true);
        pen.poly(web2, A(lit ? "#b56a43" : "#94502f")), pen.line([web2[0], web2[3]], w1 * 0.5, ink), pen.line([web2[1], web2[2]], w1 * 0.5, ink);
      }
      pen.line([f.pt(0, LOBBY), f.pt(f.w, LOBBY)], w1, ink), pen.line(f.quad(0, LOBBY, f.w, H), w1, ink, true);
    });
    if (low && !cam.mirror) roof(pen, C, ink, w1, fine);
  };

  /** Seen from above: a steel rim, pale gravel, a track for the window cradle, and louvred plant rooms. */
  function roof(pen, C, ink, w1, fine) {
    const { cam, ctx } = pen, R = rng("daley roof"), at = (k) => box(x0 + k, x1 - k, z0 + k, z1 - k).map((p) => cam.p(p[0], H, p[1])), rim = at(0), bed = at(1);
    pen.poly(rim, C("#8f4f31")), pen.line(rim, w1 * 1.2, ink, true), pen.poly(bed, C("#c9d3bf"));
    if (fine) {
      const X = bed.map((p) => p[0]), Y = bed.map((p) => p[1]), a = Math.min(...X), b = Math.min(...Y), W = Math.max(...X) - a, h = Math.max(...Y) - b;
      ctx.save(), pen.path(bed), ctx.clip();
      for (let i = 0; i < (W * h) / 70; i++) (ctx.fillStyle = alpha(R() < 0.6 ? T.deep : "#fff6e2", 0.3)), ctx.fillRect(a + R() * W, b + R() * h, 1.3, 1);
      ctx.restore();
      for (const k of [2.2, 2.9]) pen.line(at(k), 0.8, alpha(T.night, 0.6), true);
    }
    pen.line(bed, w1 * 0.8, ink, true);
    shadowOnPlane(pen, bed, null, H + 0.6);
    const plant = [x0 + 9, x1 - 5, z0 + 6, z1 - 4];
    smallBox(pen, ...plant, H, H + 3.5, ["#a07a5a", "#7d5d48", "#4b3a34"], 6);
    if (fine) for (const b of [13, 9, 5]) smallBox(pen, x0 + 4.6, x0 + 7, z0 + b, z0 + b + 2.4, H, H + 1.5, "stone", 3);
  }
  return { name: "daleyCenter", parts: [{ ...prism(plan, 0, H), draw }], box: [x0, x1, z0, z1] };
}

// As in the picture, on plain ground. k enlarges around a point [x, height, z] put in the middle of the sheet.
const LENS = { desktop: { x: 55, y: 92, z: -200, f: 3200, yaw: -0.0996, near: { from: 312, to: 150, drop: 70 } }, phone: { x: 62, y: 92, z: -200, f: 1750, yaw: -0.094, near: { from: 312, to: 150, drop: 105 } } };
const view = (lens, b, k, [x, y, z]) => [() => ({ ...b, parts: [{ ...b.parts[0], draw: (pen) => {
  const { W, H } = pen.cam, c = new Camera({ ...LENS[lens], W, H, f: LENS[lens].f * k, pcx: 0, hy: 0 });
  c.sink = c.fall(b.box[2]);
  const p = c.p(x, y, z);
  (c.pcx = W / 2 - p[0]), (c.hy = H / 2 - p[1]), (pen.cam = c), b.parts[0].draw(pen);
} }] }), 440, 95];
export const studies = {
  picasso: view("desktop", picasso(162, 188), 5, [165, 7, 188]), picassoX2: view("desktop", picasso(162, 188), 2.67, [168, 7, 188]), picassoPhone: view("phone", picasso(142, 211), 2, [146, 7, 211]),
  daley: view("desktop", daleyCenter(196, 181), 2, [187, 19, 181]), daleyPhone: view("phone", daleyCenter(175, 216), 2, [165, 19, 216]), daleyTall: view("desktop", daleyCenter(209.5, 195, { h: 198 }), 0.6, [205, 99, 195]),
};
