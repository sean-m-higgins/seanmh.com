// Wolf Point: Salesforce Tower, Wolf Point East and Wolf Point West. Real sizes, in metres,
// read off photographs. They stand at the fork, close to us, so every pane is drawn.
import { Face, HAZE, MAT, T, alpha, clamp, mix, noise, rng, tone } from "./core.js";
import { box, part } from "./massing.js";
import { person, tree } from "./street.js";

const LAMP = mix(T.brassLight, "#fff0c4", 0.3);
const EYE = 50; // where both cameras stand

/** Turned by the place they stand in, so the long sunny side and the end by the water both show. */
const aim = (x, z, more) => -(more + Math.atan2(EYE - x, z));

/** Upright boxes [x0, x1, z0, z1, y0, y1, kind], apart in plan or in height, turned together.
    dress(face, box, side, g) draws one wall; g(u) is the metre mark along the whole tower. */
function slabs(name, x, z, turn, list, dress, after) {
  const c = Math.cos(turn), n = Math.sin(turn), out = (a, b) => [x + a * c + b * n, z - a * n + b * c];
  const vols = list.map(([x0, x1, z0, z1, y0, y1, kind = {}]) => ({ x0, x1, z0, z1, y0, y1, kind }));
  const parts = vols.map((v) => part(box(v.x0, v.x1, v.z0, v.z1).map((p) => out(...p)), v.y0, v.y1, "glass", {}, { draw() {} }));
  parts[0].draw = (pen) => {
    const { cam } = pen, dx = cam.x - x, dz = cam.z - z, ex = dx * c - dz * n, ez = dx * n + dz * c, e = 0.01, seen = new Set(), order = [];
    const behind = (a, b) => {
      if (a.z0 >= b.z1 - e) return ez < a.z0;
      if (b.z0 >= a.z1 - e) return ez > a.z1;
      if (a.x0 >= b.x1 - e) return ex < a.x0;
      if (b.x0 >= a.x1 - e) return ex > a.x1;
      return a.y0 >= b.y1 - e ? cam.y < b.y1 : cam.y > b.y0;
    };
    const visit = (v) => {
      if (seen.has(v)) return;
      seen.add(v);
      for (const o of vols) if (o !== v && behind(o, v)) visit(o);
      order.push(v);
    };
    vols.forEach(visit);
    const faces = order.map((v) => {
      const l = [], wall = (side, a, b, g) => {
        const p = out(...a), q = out(...b);
        l.push({ side, g, f: new Face(pen, ins(p, v.y0), ins(q, v.y0), ins(q, v.y1), ins(p, v.y1), MAT.glass, { seed: `${name}${side}${v.x0}${v.z0}${v.y0}` }) });
      };
      if (ex < v.x0) wall("long", [v.x0, v.z1], [v.x0, v.z0], (u) => -v.z1 + u);
      if (ex > v.x1) wall("far", [v.x1, v.z0], [v.x1, v.z1], (u) => v.z0 + u);
      if (ez < v.z0) wall("end", [v.x0, v.z0], [v.x1, v.z0], (u) => v.x0 + u);
      return [v, l];
    });
    if (!pen.simple)
      for (const pass of [0, 1])
        for (const [, l] of faces) for (const { f } of l) pen.line(f.outline(), pass ? clamp(f.ppm * 0.62, 0.9, 4) : clamp(f.ppm * 1.6, 2, 9), pass ? pen.at(T.night, f.Z) : alpha(mix(HAZE, T.cream, 0.3), clamp((f.Z - 330) / 900, 0.1, 0.45)), true);
    for (const [v, l] of faces) {
      const late = []; // whatever stands out past the edges
      for (const { f, side, g } of l) {
        const more = dress(f, v, side, g, pen, parts[vols.indexOf(v)]);
        f.flush();
        if (more) late.push([f, more]);
      }
      // in the water we would look into the open foot of each box: close it
      if (cam.mirror) pen.poly(box(v.x0, v.x1, v.z0, v.z1).map((p) => cam.p(...ins(out(...p), v.y0))), pen.at(T.deep, l[0].f.Z));
      const w = clamp(l[0]?.f.ppm * 0.24, 0.5, 1.7);
      for (const { f } of l) {
        const o = f.outline(), ink = pen.at(T.night, f.Z);
        pen.ink(o[0], o[3], w, ink), pen.ink(o[1], o[2], w, ink), pen.ink(o[3], o[2], w, ink);
      }
      for (const [f, more] of late) more(), f.flush();
    }
    after?.(pen, out);
  };
  const P = parts.flatMap((v) => v.poly), X = P.map((p) => p[0]), Z = P.map((p) => p[1]);
  return { name, parts, box: [Math.min(...X), Math.max(...X), Math.min(...Z), Math.max(...Z)] };
}
const ins = ([x, z], y) => [x, y, z];

/** Glass from night to sky in a few even steps, for one wall. */
function ramp(f, stops) {
  const l = stops.map((m) => tone(m, f.t)), n = 10;
  return Array.from({ length: n + 1 }, (_, i) => {
    const k = (i / n) * (l.length - 1), a = Math.min(l.length - 2, Math.floor(k));
    return f.pen.at(mix(l[a], l[a + 1], k - a), f.Z);
  });
}
const pick = (r, v) => r[Math.round(clamp(v) * (r.length - 1))];

/** Panes floor by floor. shade(i, y, q) says how light one is; odds(y, i) how often a room is lit. */
function panes(f, G, y0, n, h, b, sill, shade, odds) {
  const R = f.R, w = f.w / b, lit = [];
  for (let r = 0; r < n; r++) {
    const y = y0 + r * h;
    let run = 0;
    for (let i = 0; i < b; i++) {
      const l = shade(i, y, R());
      f.rect(pick(G, l), i * w - 0.02, y + sill, (i + 1) * w + 0.02, y + h);
      f.rect(pick(G, l + (l > 0.5 ? -0.12 : 0.1)), i * w - 0.02, y, (i + 1) * w + 0.02, y + sill);
      if (run > 0) run--, lit.push([i, y]);
      else if (R() < odds(y, i)) run = Math.floor(1 + R() * 4);
    }
  }
  f.flush();
  return lit;
}
function lamps(f, pen, lit, w, h) {
  if (pen.simple) return;
  for (const [i, y] of lit) {
    const q = [i * w + 0.18, y + 1.1, (i + 1) * w - 0.18, y + h - 0.35];
    f.rect(f.pal.lit, ...q), f.light(...q);
  }
  f.flush();
}

/** Shade on glass is never flat: long pen strokes, and a little street air at the foot. */
function settle(f, pen, y0, hatch = true) {
  const c = pen.ctx, a = f.pt(0, 0 - y0), b = f.pt(0, 75 - y0), g = c.createLinearGradient(0, a[1], 0, b[1]);
  g.addColorStop(0, alpha(pen.at(T.deep, f.Z), 0.26)), g.addColorStop(1, alpha(pen.at(T.deep, f.Z), 0));
  pen.path(f.outline()), (c.fillStyle = g), c.fill();
  if (hatch && !pen.simple && f.ppm > 1.5) pen.hatch(f.outline(), clamp(f.ppm * 1.2, 4, 9), clamp(f.ppm * 0.12, 0.45, 0.85), alpha(pen.at(T.night, f.Z), 0.13), 1.05);
}

/* Salesforce Tower (2023, 255 m, 60 floors). Thin sheets of glass of falling height, laid one
   against the other: from the water its end climbs in steps to a slotted crown, and the middle
   sheets reach out furthest. Tall steel columns lift it over a lit lobby. */
export function salesforce(x, z, turn = aim(x, z, 0.5)) {
  const NIGHT = ["#4f98a5", "#22606f", "#154a5a"], DEEP = ["#8cc4ca", "#3d8799", "#256a7c"], MID = ["#c3e2e0", "#74b6c3", "#4490a1"], SKY = ["#f3f5e6", "#b4dbe0", "#86c0cb"];
  const STEEL = ["#fffaf0", "#dcebe8", "#a5ccd2"], FOOT = 27;
  const cloud = noise(41), wisp = noise(7);
  // roofs of the south bank, mirrored in the lower glass, with the evening light behind them
  const city = (g) => [70, 70, 104, 116, 122, 116, 104, 70, 52, 52, 88, 88, 88, 60, 60, 96, 96, 78, 46, 46][((Math.floor(g / 3 + 6.5) % 20) + 20) % 20];
  const list = [
    [-18.5, -14.5, -22, 23, 0, 199, { edge: 1, open: 189 }], [-14.5, -10.5, -25.2, 25.5, 0, 219, {}], [-10.5, -6, -28.2, 27.5, 0, 237, { slot: 1 }],
    [-6, 6, -31, 29, 0, 255, { crown: 1 }],
    [6, 10.5, -28.2, 27.5, 0, 232, { slot: 1 }], [10.5, 14.5, -25.2, 25.5, 0, 213, {}], [14.5, 18.5, -22, 23, 0, 193, { edge: 1, open: 183 }],
  ];
  const dress = (f, v, side, g, pen, self) => {
    const { kind: k } = v, C = (m, t = f.t) => pen.at(tone(m, t), f.Z), G = ramp(f, [NIGHT, DEEP, MID, SKY]), R = f.R, end = side === "end";
    const top = v.y1 - (k.crown ? 15 : 0), n = Math.round((top - FOOT) / 4.1), h = (top - FOOT) / n, b = Math.max(1, Math.round(f.w / 1.5)), w = f.w / b, fine = f.upx * w > 3.2;
    const lit = panes(f, G, FOOT, n, h, b, 0.85, (i, y, q) => {
      // clouds drift across in long slanting banks; below the roofline the glass goes dark
      const m = g((i + 0.5) * w);
      if ((k.slot && end && i === (v.x0 < 0 ? b - 1 : 0)) || (!end && y > 128 && y < 135.5)) return 0;
      const l = 0.36 + 0.3 * clamp((y - 60) / 170) + 0.62 * (cloud(m / 19 + y / 46, y / 21 - m / 60) - 0.5) + 0.2 * (wisp(m / 5 + y / 9, y / 4.5) - 0.5) + (q - 0.5) * 0.09 + 0.24 * Math.exp(-Math.abs(y - city(m)) / 34);
      return y < city(m) ? 0.1 + 0.14 * (l - 0.2) + (q > 0.82 ? 0.11 : 0) : l;
    }, (y) => ((!end && y > 122 && y < 136) || y > k.open - 6 ? 0 : y < 120 ? 0.02 : 0.006));
    if (fine) for (let i = 1; i < b; i++) f.hair(i * w, FOOT, i * w, top, i % 2 ? 0.55 : 0.8, alpha(C(i % 2 ? NIGHT : STEEL), i % 2 ? 0.4 : 0.5));
    for (let r = 1; r < n; r++) {
      const y = FOOT + r * h;
      f.hair(0, y, f.w, y, clamp(f.ppm * 0.13, 0.5, 0.95), alpha(C(STEEL), 0.62)), f.hair(0, y - 0.22, f.w, y - 0.22, 0.7, alpha(C(NIGHT), 0.42));
    }
    f.flush();
    if (side !== "end")
      // two rows of louvres where the machines are
      for (const y of [128, 132]) for (let u = 2.2; u < f.w - 3; u += 1.5) f.rect(C(NIGHT, f.t * 0.4), u, y + 0.5, u + 1.15, y + 3.6), f.rect(C(DEEP), u, y + 1.9, u + 1.15, y + 2.15);
    if (k.open && side === "long") f.rect(C(NIGHT, 0), f.w - 7, k.open, f.w, k.open + 5.4), f.rect(pen.at("#d9a45c", f.Z), f.w - 7, k.open + 4.4, f.w, k.open + 5.4), f.rect(pen.at(LAMP, f.Z), f.w - 6, k.open + 1.1, f.w - 1, k.open + 3.2), f.rect(C(STEEL), f.w - 7, k.open, f.w, k.open + 0.5);
    if (k.open && end) {
      // the corner terrace, scooped out under the top of the lowest sheet
      const a = v.x0 < 0 ? 0 : 0.8, e = v.x0 < 0 ? f.w - 0.8 : f.w;
      f.rect(C(NIGHT, 0), a, k.open, e, k.open + 5.4), f.rect(pen.at("#d9a45c", f.Z), a, k.open + 4.4, e, k.open + 5.4), f.rect(pen.at(LAMP, f.Z), a + 0.5, k.open + 1.1, e - 0.6, k.open + 3.2), f.rect(C(STEEL), a, k.open, e, k.open + 0.5);
    }
    f.flush();
    f.castShadow(self, 0.8);
    settle(f, pen, v.y0, f.t < 0.2);
    lamps(f, pen, lit, w, h);
    if (k.crown) {
      // a tall glass screen with bright fins; one slot runs down the middle of the end
      const m = Math.round(f.w / 3);
      f.rect(pick(G, 0.62), 0, top, f.w, v.y1), f.rect(pick(G, 0.3), 0, top, f.w, top + 1.2);
      if (!end) for (let i = 1; i < m; i++) f.rect(C(STEEL), (i * f.w) / m, top + 1.6, (i * f.w) / m + 1.3, v.y1), f.rect(pick(G, 0.1), (i * f.w) / m + 1.3, top + 1.6, (i * f.w) / m + 1.75, v.y1);
      f.flush();
      if (end) {
        for (const y of [top + 5, top + 10]) f.hair(0, y, f.w, y, 0.8, alpha(C(STEEL), 0.6));
        for (let u = 1.5; u < f.w; u += 1.5) f.hair(u, top, u, v.y1, 0.6, alpha(C(NIGHT), 0.35));
        f.rect(C(NIGHT, 0), 5.55, 222, 6.45, v.y1), f.rect(C(STEEL), 5.1, 222, 5.55, v.y1), f.rect(C(DEEP, 0), 5.8, FOOT, 6.2, 222);
      }
    }
    // steel trims every sheet: its edges and its lid
    f.rect(C(STEEL), 0, v.y1 - 0.9, f.w, v.y1);
    if (end) f.rect(C(STEEL, 0.75), 0, FOOT, 0.55, v.y1), f.rect(C(STEEL, 0.1), f.w - 0.4, FOOT, f.w, v.y1);
    else f.rect(C(STEEL), f.w - 0.5, FOOT, f.w, v.y1);
    f.flush();
    foot(f, k, end, C, pen);
  };
  const foot = (f, k, end, C, pen) => {
    const R = f.R, warm = (c, d = 0) => pen.at(mix(c, T.deep, d), f.Z), w = f.w / Math.round(f.w / 1.5);
    // two dark floors above, then the deep porch, then the lobby: timber ceiling, pale stone, two murals
    f.rect(C(NIGHT, 0), 0, 0, f.w, FOOT);
    for (const y of [16.5, 21.5]) for (let u = 0; u < f.w - 0.1; u += w) {
      const q = R();
      f.rect(q < 0.3 ? warm("#d9a45c", 0.25) : q < 0.45 ? warm(LAMP, 0.1) : q < 0.7 ? C(DEEP, 0.1) : C(NIGHT, 0.4), u + 0.12, y + 0.4, u + w - 0.12, y + 4.3);
    }
    f.rect(warm("#efd9a6"), 0, 1, f.w, 9.6), f.rect(warm("#c98d4d"), 0, 9.6, f.w, 11.6), f.rect(warm("#7a5424"), 0, 11.6, f.w, 12.2);
    f.rect(C(STEEL, 0.3), 0, 14.6, f.w, 16);
    f.flush();
    for (let u = 0.6; u < f.w; u += 1.2) f.hair(u, 9.7, u, 11.6, 0.7, alpha(warm("#7a5424"), 0.6));
    if (!end)
      for (let u = 5.5; u < f.w - 8; u += 15) {
        f.rect(warm("#2f7f78"), u, 2.6, u + 6.4, 8.8), f.flush();
        for (let i = 0; i < 90; i++) { const a = u + 0.2 + R() * 5.7, y = 2.8 + R() * 5.5; f.rect(warm(["#7cb8a8", "#c5e4c9", T.terracotta, "#e9b968", "#4f9f98"][Math.floor(R() * 5)]), a, y, a + 0.35 + R() * 0.4, y + 0.3 + R() * 0.4); }
      }
    f.flush();
    // people and lamps inside, and dark doors
    for (let u = 1.2; u < f.w - 1; u += 1.4 + R() * 3) {
      const q = R();
      if (q < 0.5) f.rect(warm(q < 0.25 ? T.deep : T.terracotta, 0.2), u, 1, u + 0.5, 2.3), f.rect(warm("#8a5a3a", 0.2), u + 0.1, 2.35, u + 0.4, 2.7);
      else if (q < 0.75) f.rect(warm("#fff8e2"), u, 2, u + 0.8, 2.8), f.rect(warm(T.deep), u + 0.33, 1, u + 0.47, 2);
      else if (q > 0.9) f.rect(warm("#d2b98a"), u, 1, u + 1.3, 6.5);
    }
    if (end && k.crown) f.rect(C(NIGHT, 0.4), 3.8, 0.9, 8.2, 4.2), f.rect(warm(LAMP), 4.1, 0.9, 5.9, 3.9), f.rect(warm(LAMP), 6.1, 0.9, 7.9, 3.9), f.rect(C(STEEL, 0.9), 3, 4.2, 9, 4.8, 1.6);
    f.flush();
    for (let u = 0; u < f.w + 0.1; u += w) f.hair(u, 0.6, u, 12, 0.8, alpha(C(NIGHT, 0), 0.6));
    f.hair(0, 5.4, f.w, 5.4, 0.9, alpha(C(NIGHT, 0), 0.7));
    f.rect(C(STEEL, 0.5), 0, 0, f.w, 0.9), f.rect(C(STEEL, Math.max(0.35, f.t)), 0, FOOT - 1.1, f.w, FOOT + 0.3);
    f.flush();
    const post = (u) => (f.rect(C(STEEL, Math.max(0.45, f.t)), u - 0.75, 0, u + 0.75, FOOT - 0.6, 0.8), f.rect(C(NIGHT, 0.5), u + 0.35, 0, u + 0.75, FOOT - 0.6, 0.8), f.flush(), f.hair(u - 0.75, 0, u - 0.75, FOOT - 0.6, 0.9, C(NIGHT, 0), 0.8), f.hair(u + 0.75, 0, u + 0.75, FOOT - 0.6, 0.9, C(NIGHT, 0), 0.8));
    if (!end && k.edge) for (let i = 0; i <= 5; i++) post(0.8 + (i * (f.w - 1.6)) / 5);
    if (end && (k.edge || k.crown)) for (const u of k.crown ? [0.8, f.w - 0.8] : [f.w / 2]) post(u);
    f.flush();
  };
  return slabs("salesforce", x, z, turn, list, dress, (pen, out) => {
    const put = (fn, a, b, ...o) => fn(pen, ...out(a, b), 0, ...o), R = rng("wolf point");
    for (const b of [21, 15.5, 6, 0.5, -4, -15, -20.5]) put(tree, -22.6 - R() * 2.6, b, 1.9 + R() * 1.2);
    for (const [a, b] of [[-21, 8], [-21.4, -4], [-20.6, -17], [-13, -30], [-3, -34.5], [4, -35], [12, -31]]) put(person, a, b);
  });
}

/* Wolf Point East (2020, 203.5 m, 60 floors). Pale, clear glass ruled in white: a bright line
   at every third floor, white fins down the ends, a deep terrace cut across the broad side
   two thirds of the way up, a comb of fins for a crown, and cream legs at the street. */
export function wolfPointEast(x, z, turn = aim(x, z, 0.64)) {
  const DEEP = ["#8dbfca", "#4b8ea4", "#2f7389"], MID = ["#bfdfe4", "#86bccb", "#5a9db0"], SKY = ["#ffffff", "#d5ebee", "#a9d3dc"];
  const WHITE = ["#fffdf6", "#f2f6f1", "#d3e8ea"], CREAM = ["#fff0d2", "#efe5cd", "#c9d2c2"], DARK = ["#3d8294", "#1f5a6b", "#164a5a"];
  const cloud = noise(17), FOOT = 13.5, CUT = [133, 141.5];
  const city = (g) => [38, 38, 58, 66, 66, 48, 48, 30, 30, 74, 74, 80, 74, 74, 44, 44][((Math.floor(g / 3.1 + 8) % 16) + 16) % 16];
  const list = [
    [-22.5, 18, -3, 4, 0, 203.5, { crown: 1 }], [-20.5, 18, -10.5, -3, 0, 195, { main: 1 }], [-20.5, 18, 4, 10, 0, 171, {}], [18, 23, -9, 9, 0, 163, { wing: 1 }],
  ];
  const dress = (f, v, side, g, pen, self) => {
    const { kind: k } = v, end = side === "end", C = (m, t = f.t) => pen.at(tone(m, t), f.Z), G = ramp(f, [DEEP, MID, SKY]);
    const top = v.y1 - (k.crown ? 8.5 : 0), n = Math.round((top - FOOT) / 3.3), h = (top - FOOT) / n, b = Math.max(1, Math.round(f.w / 1.6)), w = f.w / b, clear = k.crown && !end;
    const lit = panes(f, G, FOOT, n, h, b, 0.55, (i, y, q) => {
      const m = g((i + 0.5) * w), l = 0.42 + 0.2 * clamp((y - 50) / 150) + 0.7 * (cloud(m / 15 - y / 50, y / 18 + m / 70) - 0.5) + (q - 0.5) * 0.12 - (clear ? 0.25 : 0);
      return y < city(m) ? 0.02 + 0.14 * q : l;
    }, (y) => (k.main && y > CUT[0] - 5 && y < CUT[1] + 1 ? 0 : y < 100 ? 0.022 : 0.012));
    for (let r = 1; r < n; r++) f.hair(0, FOOT + r * h, f.w, FOOT + r * h, 0.6, alpha(C(DARK), 0.3));
    for (let i = 1; i < b; i++) i % 2 ? f.hair(i * w, FOOT, i * w, top, 0.55, alpha(C(DARK), 0.3)) : end && f.hair(i * w, FOOT, i * w, top, 0.8, alpha(C(WHITE), 0.7));
    f.flush();
    f.castShadow(self, 0.8);
    settle(f, pen, v.y0, f.t < 0.2);
    lamps(f, pen, lit, w, h);
    // white fins on the ends, white lines at every third floor
    if (side === "long" && !k.crown) for (let i = 0; i < b; i++) f.rect(C(WHITE), i * w, FOOT, i * w + 0.62, v.y1), f.rect(C(DARK), i * w + 0.62, FOOT, i * w + 0.82, v.y1);
    for (let r = 0; r < n; r += 3) f.rect(C(WHITE), 0, FOOT + r * h - 0.28, f.w, FOOT + r * h + 0.28, 0.1), f.rect(alpha(C(DARK), 0.5), 0, FOOT + r * h - 0.5, f.w, FOOT + r * h - 0.28);
    f.flush();
    if (k.main) {
      // the terrace: a cream frame, posts, planting and a lit club room behind
      const u0 = 0, u1 = end ? f.w * 0.68 : f.w;
      f.rect(C(CREAM), u0, CUT[0] - 0.9, u1 + 0.8, CUT[1] + 0.9, 0.2), f.rect(C(DARK, 0), u0, CUT[0], u1, CUT[1], 0.2), f.rect(pen.at("#d9a45c", f.Z), u0, CUT[1] - 1.5, u1, CUT[1] - 0.6, 0.2);
      f.flush();
      for (let u = u0 + 0.9; u < u1 - 2; u += 2.6) f.rect(pen.at(f.R() < 0.55 ? LAMP : "#c08d52", f.Z), u, CUT[0] + 1.9, u + 2.1, CUT[1] - 2, 0.2);
      for (let u = u0 + 0.6; u < u1 - 0.6; u += 0.9 + f.R()) f.rect(pen.at(f.R() < 0.6 ? "#4f9f98" : "#9ccbb0", f.Z), u, CUT[0] + 0.3, u + 0.8, CUT[0] + 1 + f.R() * 0.9, 0.2);
      f.flush();
      const m = end ? 5 : 2;
      for (let i = 0; i <= m; i++) f.rect(C(CREAM), u0 + (i * (u1 - 0.7)) / m, CUT[0], u0 + (i * (u1 - 0.7)) / m + 0.9, CUT[1], 0.2);
      f.hair(u0, CUT[0] + 1.2, u1, CUT[0] + 1.2, 0.8, C(WHITE), 0.2), f.hair(u0, CUT[0] - 0.9, u1 + 0.8, CUT[0] - 0.9, 1, C(DARK, 0), 0.2), f.hair(u0, CUT[1] + 0.9, u1 + 0.8, CUT[1] + 0.9, 0.8, C(DARK, 0), 0.2);
      f.flush();
    }
    if (k.crown) {
      const m = Math.max(2, Math.round(f.w / 2.5)), p = f.w / m;
      f.rect(pick(G, 0.15), 0, top, f.w, v.y1);
      for (let i = 0; i < m; i++) end ? f.rect(C(WHITE, 0.6), i * p + 0.4, top + 0.6, i * p + 1.7, v.y1) : f.rect(pick(G, 0.6), i * p + 0.2, top + 0.6, (i + 1) * p - 0.2, v.y1);
    }
    f.rect(C(WHITE), 0, v.y1 - 0.8, f.w, v.y1), f.rect(C(WHITE), 0, FOOT, 0.45, v.y1), f.rect(C(WHITE), f.w - 0.45, FOOT, f.w, v.y1);
    f.flush();
    // street: tall shopfronts between cream legs, a cream beam, a glass canopy
    const R = f.R;
    f.rect(C(DARK, 0.1), 0, 0, f.w, FOOT), f.rect(pen.at("#ecd6a4", f.Z), 0, 0.8, f.w, 5.2), f.rect(pen.at("#c99a5c", f.Z), 0, 6.4, f.w, 11);
    f.flush();
    for (let u = 0.8; u < f.w - 1; u += 1.6 + R() * 2) f.rect(pen.at(R() < 0.5 ? T.deep : "#9a7a4c", f.Z), u, 0.8, u + 0.5, 2.4 + R() * 0.5), R() < 0.5 && f.rect(f.pal.lit, u, 7, u + 1.4, 10);
    f.flush();
    for (let u = 0; u < f.w + 0.1; u += w) f.hair(u, 0.6, u, 11, 0.7, alpha(C(DARK, 0), 0.6));
    f.rect(C(CREAM), 0, 5.2, f.w, 6.4), f.rect(C(CREAM), 0, 11, f.w, FOOT), f.rect(C(CREAM), 0, 0, f.w, 0.8);
    f.flush();
    const legs = Math.max(1, Math.round(f.w / 6.4));
    for (let i = 0; i <= legs; i++) { const u = (i * (f.w - 1.3)) / legs; f.rect(C(CREAM), u, 0, u + 1.3, FOOT, 0.1), f.rect(C(CREAM, 0), u + 0.95, 0, u + 1.3, FOOT, 0.1); }
    f.hair(0, FOOT, f.w, FOOT, 1.1, C(DARK, 0)), f.hair(0, 11, f.w, 11, 0.8, alpha(C(DARK, 0), 0.6));
    f.flush();
    if (k.main && end) return () => (f.rect(C(DARK, 0), 9.7, 4, 23.3, 4.4, 3), f.rect(C(WHITE, 0.8), 9.8, 4.2, 23.2, 4.9, 3), pen.poly([f.pt(9.8, 4.9), f.pt(23.2, 4.9), f.pt(23.2, 4.9, 3), f.pt(9.8, 4.9, 3)], C(["#e8f5f2", "#cfe8e6", "#a9d6d4"])));
  };
  return slabs("wolfPointEast", x, z, turn, list, dress, (pen, out) => {
    for (const [a, b, r] of [[-23.6, 7, 2.3], [-23.8, -7, 2.1], [-15, -14.5, 2.2], [15, -14, 2.4], [21, -13, 2]]) tree(pen, ...out(a, b), 0, r);
    for (const [a, b] of [[-9, -14], [-1, -15], [6, -14.5]]) person(pen, ...out(a, b), 0);
  });
}

/* Wolf Point West (2016, 148 m, 48 floors). The dark, slim one: smooth deep-blue glass with twin
   aluminium rails round every floor, balconies stacked up the narrow end and in two deep
   cuts down the broad side, a clear glass lantern on top, and round steel legs below. */
export function wolfPointWest(x, z, turn = aim(x, z, 0.55)) {
  const NIGHT = ["#3f7f92", "#1b4d60", "#123e50"], DEEP = ["#629fb0", "#2b677b", "#1c5063"], SKY = ["#c9e2e2", "#6ba7b8", "#3b7c90"];
  const RAIL = ["#fffaf0", "#dcebea", "#9cc6ce"], SLAB = ["#fff0d2", "#f0dfbd", "#d9c7a0"];
  const cloud = noise(29), FOOT = 10, TOP = 139, n = 43, h = (TOP - FOOT) / n, CUTS = [[7.2, 10.6], [21.6, 25]];
  const dress = (f, v, side, g, pen, self) => {
    const end = side === "end", long = side === "long", C = (m, t = f.t) => pen.at(tone(m, t), f.Z), G = ramp(f, [NIGHT, DEEP, SKY]), b = Math.round(f.w / 1.7), w = f.w / b, R = f.R;
    const lit = panes(f, G, FOOT, n, h, b, 0.7, (i, y, q) => {
      const m = g((i + 0.5) * w);
      return 0.2 + 0.32 * clamp((y - 45) / 90) + 0.75 * (cloud(m / 13 + y / 30, y / 26 - m / 40) - 0.5) + (q - 0.5) * 0.16;
    }, (y, i) => (end && CUTS.some(([a, e]) => (i + 5) * w > a && i * w < e) ? 0 : y < 90 ? 0.036 : 0.024));
    for (let i = 1; i < b; i++) f.hair(i * w, FOOT, i * w, v.y1, 0.6, alpha(C(NIGHT, 0), 0.5));
    f.flush();
    f.castShadow(self, 0.8);
    settle(f, pen, v.y0, f.t < 0.2);
    lamps(f, pen, lit, w, h);
    for (let r = 0; r <= n; r++) {
      const y = FOOT + r * h;
      for (const d of [0.1, 0.85]) f.hair(0, y + d, f.w, y + d, clamp(f.ppm * 0.14, 0.5, 1), alpha(C(RAIL), d < 0.5 ? 0.9 : 0.6), 0.15);
    }
    f.flush();
    if (end)
      for (const [a, e] of CUTS) {
        f.rect(C(NIGHT, 0), a, FOOT, e, TOP);
        f.flush();
        for (let r = 0; r < n; r++) {
          const y = FOOT + r * h;
          if (R() < 0.14) f.rect(f.pal.lit, a + 0.8, y + 1.3, e - 0.5, y + h - 0.4), f.light(a + 0.8, y + 1.3, e - 0.5, y + h - 0.4);
          f.rect(C(SLAB, 0.45), a, y - 0.15, e, y + 0.4), f.rect(C(DEEP, 0.35), a, y + 0.4, e, y + 1.25), f.hair(a, y + 1.3, e, y + 1.3, 0.8, C(RAIL, 0.5));
        }
        f.flush();
        f.hair(a, FOOT, a, TOP, 0.9, C(NIGHT, 0)), f.hair(e, FOOT, e, TOP, 0.9, C(RAIL, 0.4));
        f.flush();
      }
    // the lantern: three clear floors with nothing on them but the sky
    for (let i = 0; i < b; i++) f.rect(pick(G, 0.62 + 0.5 * (cloud(g(i * w) / 9, 9) - 0.5)), i * w, TOP + 0.4, (i + 1) * w + 0.02, v.y1);
    f.flush();
    for (let i = 1; i < b; i++) f.hair(i * w, TOP, i * w, v.y1, 0.7, alpha(C(RAIL), 0.6));
    f.hair(0, TOP + 4.6, f.w, TOP + 4.6, 0.7, alpha(C(RAIL), 0.6)), f.rect(C(NIGHT, 0), 0, TOP - 0.3, f.w, TOP + 0.4), f.rect(C(RAIL), 0, v.y1 - 0.7, f.w, v.y1);
    f.flush();
    // open porch: round legs, a glazed hall well back in the shade, cream under the floor
    f.rect(C(NIGHT, 0), 0, 0, f.w, FOOT), f.rect(pen.at("#c9ab74", f.Z), 0, FOOT - 1.6, f.w, FOOT - 0.5), f.rect(C(RAIL), 0, FOOT - 0.5, f.w, FOOT + 0.3);
    for (let u = 2.4; u < f.w - 3; u += 1.7) f.rect(pen.at(R() < 0.65 ? "#ecd6a4" : "#c08d52", f.Z), u, 1.2, u + 1.5, 6.6);
    f.rect(C(RAIL, 0.4), 0, 0, f.w, 0.7);
    f.flush();
    const legs = long ? 3 : 4;
    for (let i = 0; i <= legs; i++) { const u = 0.7 + (i * (f.w - 1.4)) / legs; f.rect(C(RAIL, 0.8), u - 0.65, 0, u + 0.65, FOOT - 0.5), f.rect(C(RAIL, 0), u, 0, u + 0.65, FOOT - 0.5), f.rect(C(NIGHT, 0), u + 0.65, 0, u + 0.85, FOOT - 0.5); }
    f.flush();
    if (!long) return;
    // balconies on the narrow end, reaching out past the corner
    return () => {
      const a = f.w * 0.42, e = f.w - 0.2, o = 2.1, ink = C(NIGHT, 0), below = pen.cam.mirror ? (y) => y < -94 : (y) => y > pen.cam.y;
      for (let r = 0; r < n; r++) {
        const y = FOOT + r * h, P = (u, d, q) => f.pt(u, y + d - v.y0, q);
        pen.poly([P(a, 0, 0), P(e, 0, 0), P(e, 0, o), P(a, 0, o)], below(y) ? C(["#c9ab74", "#c9ab74", "#c9ab74"]) : C(DEEP));
        pen.poly([P(e, 0, 0), P(e, 0, o), P(e, 1.15, o), P(e, 1.15, 0)], C(DEEP, 0.3)), pen.poly([P(e, 0, 0), P(e, 0, o), P(e, 0.42, o), P(e, 0.42, 0)], C(SLAB, 0.2));
        pen.poly([P(a, 0.42, o), P(e, 0.42, o), P(e, 1.15, o), P(a, 1.15, o)], C(SKY, 0.7)), pen.poly([P(a, 0, o), P(e, 0, o), P(e, 0.42, o), P(a, 0.42, o)], C(SLAB));
        pen.line([P(a, 1.15, o), P(e, 1.15, o), P(e, 1.15, 0)], 0.9, C(RAIL)), pen.line([P(a, 0, o), P(e, 0, o), P(e, 0, 0)], 0.9, ink);
      }
    };
  };
  return slabs("wolfPointWest", x, z, turn, [[-16, 16, -9, 9, 0, 148.5]], dress, (pen, out) => {
    for (const [a, b, r] of [[-20.5, 5, 2.2], [-20, -5, 2], [-10, -12, 1.8], [-3, -12.4, 2.1], [5, -12, 1.9], [12, -12.4, 2.2]]) tree(pen, ...out(a, b), 0, r);
    for (const [a, b] of [[-18, 0], [0, -14], [9, -14]]) person(pen, ...out(a, b), 0);
  });
}

export const studies = { salesforce: [salesforce, 370, 256], wolfPointEast: [wolfPointEast, 370, 205], wolfPointWest: [wolfPointWest, 370, 150] };
