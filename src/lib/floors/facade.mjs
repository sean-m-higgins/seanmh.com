// Builds one floor of the tower around one artwork. The window is cut to the
// art's own ratio; neighbouring bays carry on past the piers and fill the rest.
import { MAT, Relief, profile, rng } from "./relief.mjs";
import { figureWidth, figures, geometricGround, leafCourse, scrollBand, fanTile } from "./ornament.mjs";
import { WINDOWS, frameOf } from "./windows.mjs";

export const FACE = 100;

export const SCENES = {
  desk: { w: 2000, view: 1440, h: 900, D: 2000, k: 1 },
  tab: { w: 768, view: 768, h: 1024, D: 1700, k: 0.95 },
  phone: { w: 375, view: 375, h: 812, D: 950, k: 0.56 },
};

// Where everything sits, in units. The page and the renderer both read this.
export function plan(kind, ratio, floor, window = "chicago") {
  const sc = { ...SCENES[kind] };
  const { k } = sc, cx = sc.w / 2;
  const metal = 7 * k, mull = 22 * k, gap = 2 * metal + mull;
  let art, sashes, open;
  if (window !== "chicago") {
    ({ art, open, sashes } = frameOf(window, kind, ratio, sc));
  } else if (kind === "desk") {
    const ah = ratio > 1.4 ? Math.min(513, 940 / ratio) : ratio > 0.85 ? 540 : 566, aw = ah * ratio;
    const top = (ratio > 1.4 ? 146 : ratio > 0.85 ? 130 : 118) + (ratio > 1.4 ? (513 - ah) / 2 : 0);
    const sw = ratio > 1.4 ? 104 : ratio > 0.85 ? 172 : 186;
    art = [cx - aw / 2, top, aw, ah];
    sashes = [[cx - aw / 2 - gap - sw, top, sw, ah], [cx + aw / 2 + gap, top, sw, ah]];
    open = [sashes[0][0] - metal, top - metal, sw * 2 + aw + gap * 2 + metal * 2, ah + metal * 2];
    sc.panel = [ah + top + 52 * k, 0];
  } else {
    const phone = kind === "phone";
    const aw = phone ? (ratio < 0.85 ? 306 : 331) : ratio > 1.4 ? 650 : ratio > 0.85 ? 560 : 450;
    const ah = aw / ratio, top = phone ? 78 : ratio > 1.4 ? 136 : 100;
    const sw = (aw - gap) / 2, sh = phone ? (ratio > 1.4 ? 214 : 150) : ratio > 1.4 ? 232 : 170;
    art = [cx - aw / 2, top, aw, ah];
    const sy = top + ah + gap;
    sashes = [[art[0], sy, sw, sh], [art[0] + sw + gap, sy, sw, sh]];
    open = [art[0] - metal, top - metal, aw + 2 * metal, ah + gap + sh + 2 * metal];
    const p0 = sy + sh + 50 * k;
    sc.panel = [p0, p0 + (phone ? 208 : 190)];
  }
  const cy = art[1] + art[3] / 2;
  // Near surfaces spread outwards in perspective; these are the frame's real edges.
  const near = (FACE + 8) * k / sc.D;
  if (kind !== "desk") sc.h = Math.round((sc.panel[1] + 26 * k - cy * near) / (1 - near));
  sc.top = cy * near;
  sc.bottom = sc.h - (sc.h - cy) * near;
  if (kind === "desk") sc.panel[1] = sc.bottom - 24;
  const p = { kind, window, ...sc, cx, cy, art, sashes, open, metal, mull, gap };

  // the cast plate: numeral on the left, room for the words on the right
  const [py0, py1] = sc.panel, phone = kind === "phone", q = phone ? 0.75 : 1;
  const pw = kind === "desk" ? 480 : kind === "tab" ? 450 : 325, ph = phone ? 118 : Math.min(138, py1 - py0 - 10);
  const x = cx - pw / 2, y = phone ? py1 - ph - 9 : (py0 + py1) / 2 - ph / 2, z = (FACE + 6) * k;
  const size = (ph - 22 * q) * 0.62, fx = x + 34 * q, rule = fx + figureWidth(floor, size) + 24 * q;
  p.plate = { x, y, w: pw, h: ph, z, q, size, fx, fy: y + (ph - size) / 2, rule };
  p.text = project(p, [rule + 18 * q, y + 14 * q, x + pw - 22 * q - (rule + 18 * q), ph - 28 * q], z);
  // A tower across the street puts the right-hand side in shade: [x at top, x at bottom].
  const u = sc.view / 1440;
  p.shade = [cx + 610 * u, cx + 230 * u];
  return p;
}

export const project = (p, [x, y, w, h], z) => {
  const f = p.D / (p.D - z);
  return [p.cx + (x - p.cx) * f, p.cy + (y - p.cy) * f, w * f, h * f];
};

export function build(kind, ratio, floor, scale, window = "chicago") {
  const p = plan(kind, ratio, floor, window), { k } = p;
  const r = new Relief(p.w, p.h, scale);
  const rand = rng(floor * 101 + 7);
  const face = FACE * k;

  r.each(0, 0, p.w, p.h, () => face, MAT.glaze);
  if (window !== "chicago") {
    WINDOWS[window](r, p, rand);
    bottomCourse(r, p);
    castPlate(r, p, floor);
    return { relief: r, plan: p };
  }

  // reveal: metal stop, splayed cavetto, then the leaf course and an outer bead
  const reveal = [[3 * k, 10 * k, 14 * k], [2 * k, 22 * k, 22 * k], [15 * k, 26 * k, face - 6 * k, "cavetto"], [14 * k, face - 4 * k, face - 4 * k], [2 * k, face - 8 * k, face - 8 * k], [7 * k, face, face + 7 * k, "torus"]];
  const prof = profile(reveal), T = prof.total;
  const pier = 44 * k, pitch = p.open[2] + 2 * T + pier;

  const [oy, oh] = [p.open[1], p.open[3]];
  const [py0, py1] = p.panel;
  const top0 = oy - T;

  for (const b of [-2, -1, 0, 1, 2]) {
    const ox = p.open[0] + b * pitch;
    if (ox > p.w + T + pier || ox + p.open[2] < -T - pier) continue;
    const main = b === 0;

    // spandrel above: star tiles, quiet
    const s0 = ox - T + 4 * k, s1 = ox + p.open[2] + T - 4 * k;
    const tileTop = p.top + 13 * k, tileBot = top0 - 9 * k, th = tileBot - tileTop;
    r.box(s0, tileTop, s1, tileBot, face - 13 * k, MAT.ground);
    const nt = Math.max(3, Math.round((s1 - s0) / th / 4) * 2 + 1), tw = (s1 - s0) / nt;
    geometricGround(r, s0, tileTop, s1, tileBot, face - 13 * k, tw / 8);
    for (let i = 0; i < nt; i++) fanTile(r, s0 + (i + 0.5) * tw, tileTop - 3 * k, th * 0.96, face - 12 * k, rand, k);
    for (let i = 1; i < nt; i++) {
      r.groove(s0 + i * tw - 0.6 * k, tileTop, s0 + i * tw + 0.6 * k, tileBot, 2);
      for (const y of [tileBot - 5 * k]) for (const [a, c] of [[0, -7], [-5, 0], [5, 0], [0, -2]]) r.ball(s0 + i * tw + a * k, y + c * k, 4.2 * k, face - 10 * k, MAT.pearl);
    }
    r.box(s0, 0, s1, p.top + 2, face + 2 * k, MAT.glaze);
    r.runX(s0, s1, p.top + 2 * k, profile([[3 * k, face + 2 * k, face + 2 * k], [6 * k, face + 2 * k, face + 8 * k, "torus"], [3 * k, face, face - 12 * k, "cavetto"]]), MAT.glaze);
    r.runX(s0, s1, tileBot, profile([[3 * k, face, face + 5 * k, "ovolo"], [4 * k, face + 5 * k, face + 5 * k], [2 * k, face, face]]), MAT.glaze);

    spandrel(r, p, s0, s1, ox + p.open[2] / 2, main, rand);

    // the window
    r.box(ox, oy, ox + p.open[2], oy + oh, 0, main ? MAT.pane : MAT.glass);
    r.frame(ox, oy, ox + p.open[2], oy + oh, prof, MAT.glaze);
    leafCourse(r, ox, oy, ox + p.open[2], oy + oh, 20 * k, 14 * k, face - 4 * k, 17 * k, k);
    window_(r, p, b * pitch, main);

    // sill: a projecting slab with a drip
    const sy = oy + oh;
    r.runX(ox - T + 3 * k, ox + p.open[2] + T - 3 * k, sy + 1 * k, profile([[9 * k, 30 * k, face + 14 * k, "cyma"], [2 * k, face + 14 * k, face + 20 * k, "ovolo"], [11 * k, face + 20 * k, face + 20 * k], [3 * k, face + 20 * k, face + 12 * k, "cavetto"], [5 * k, face + 6 * k, face, "cyma"]]), MAT.glaze);
  }

  // piers: a clustered shaft, plain, with one small foliate collar at the sill
  for (let b = -2; b <= 3; b++) {
    const x = p.open[0] - T - pier + b * pitch;
    if (x > p.w || x + pier < 0) continue;
    pillar(r, p, x, pier, top0, rand);
  }

  bottomCourse(r, p);
  castPlate(r, p, floor);

  return { relief: r, plan: p };
}

// Spandrel below a window: the running scroll, from s0 to s1 about its middle.
export function spandrel(r, p, s0, s1, cxb, main, rand) {
  const { k } = p, face = FACE * k, [py0, py1] = p.panel;
  r.box(s0, py0, s1, py1, face - 20 * k, MAT.ground);
  geometricGround(r, s0, py0, s1, py1, face - 20 * k, 12 * k);
  r.frame(s0 + 7 * k, py0 + 7 * k, s1 - 7 * k, py1 - 7 * k, profile([[2 * k, face - 12 * k, face - 6 * k], [5 * k, face - 2 * k, face + 4 * k, "torus"]]), MAT.glaze);
  const ph = py1 - py0 - 14 * k, mid = (py0 + py1) / 2, plateW = p.plate.w;
  if (p.kind !== "phone") {
    const run = (s1 - s0) / 2 - 10 * k - (main ? plateW / 2 : 0);
    const n = Math.max(1, Math.round(run / (ph * 0.98))), pit = Math.min((run + (main ? 4 : 0)) / n, ph * 1.12);
    const start = main ? plateW / 2 - 8 : 0;
    for (const dir of [-1, 1]) scrollBand(r, cxb + dir * start, mid, n, pit, face - 20 * k, rand, { dir, k });
  } else {
    const n = 6, pit = (s1 - s0 - 16 * k) / n;
    for (const dir of [-1, 1]) scrollBand(r, p.cx, py0 + 7 * k + pit / 2, n / 2, pit, face - 20 * k, rand, { dir, k: k * 0.9 });
  }
}

// A clustered pier, plain, with small foliate collars.
export function pillar(r, p, x, pier, top0, rand) {
  const { k } = p, face = FACE * k, py0 = p.panel[0];
  r.each(x, 0, x + pier, p.h, (px) => {
    const u = (px - x) / pier, c = Math.abs(u - 0.5) * 2;
    if (c < 0.52) return face + 6 * k + 22 * k * Math.sqrt(1 - (c / 0.52) ** 2) * 0.9;
    if (c < 0.6) return face;
    return face + 3 * k + 9 * k * Math.sqrt(Math.max(0, 1 - ((c - 0.79) / 0.19) ** 2));
  }, MAT.glaze);
  const xc = x + pier / 2;
  for (const [y, up] of [[py0 - 6 * k, 1], [top0 - 2 * k, 1]]) {
    r.box(x, y, x + pier, y + 15 * k, face + 27 * k, MAT.glaze, 3 * k);
    for (let i = -2; i <= 2; i++) r.ball(xc + i * 8.4 * k, y + 7.5 * k, 3.4 * k, face + 25.5 * k, MAT.pearl);
    r.burst(xc, y + 1 * k, -Math.PI / 2 * up, 34 * k, face + 14 * k, rand, { n: 5, fan: 2.0, lift: 20 * k, pearls: 0 });
  }
  for (let y = top0 + 130 * k; y < py0 - 60 * k; y += 118 * k) r.groove(x, y, x + pier, y + 1.3 * k, 1.8 * k);
  for (let y = -20; y < p.h; y += 118 * k) r.tint(x, y, x + pier, y + 118 * k, rand() * 1.6 - 0.8);
}

// Bottom course and the joint the shaft picks up from.
function bottomCourse(r, p) {
  const { k } = p, face = FACE * k;
  r.runX(0, p.w, p.bottom - 21 * k, profile([[4 * k, face + 4 * k, face + 12 * k, "ovolo"], [12 * k, face + 12 * k, face + 12 * k], [3.6 * k, face + 12 * k, face + 4 * k, "cavetto"], [40 * k, face + 2 * k, face + 2 * k]]), MAT.glaze);
}

/** The left part of the plate, numeral and rule: what a number plate covers. The same for every number. */
export function numeralRect(p) {
  const { x, y, h, q, fx, size, z } = p.plate, right = fx + figureWidth(12, size) + 34 * q;
  return project(p, [x + 21 * q, y + 17 * q, right - x - 21 * q, h - 34 * q], z);
}

// The cast plate with the floor number.
function castPlate(r, p, floor) {
  const { x: px, y: py, w: pw, h: phh, z: pz, q, size, fx, fy, rule } = p.plate;
  r.frame(px + 11 * q, py + 11 * q, px + pw - 11 * q, py + phh - 11 * q, profile([[2 * q, pz + 2, pz + 3], [6 * q, pz + 4, pz + 10, "torus"], [3 * q, pz + 3, pz - 6, "cavetto"]]), MAT.brass);
  r.each(px + 11 * q, py + 11 * q, px + pw - 11 * q, py + phh - 11 * q, () => pz, MAT.enamel);
  figures(r, floor, fx, fy, size, pz, 5, MAT.brass);
  r.each(rule, py + 26 * q, rule + 2 * q, py + phh - 26 * q, () => pz + 2, MAT.brass);
}

// Metal sashes and slim mullions inside one opening.
function window_(r, p, dx, main) {
  const { k, metal, mull } = p;
  const rim = (rect, z) => r.frame(rect[0] + dx, rect[1], rect[0] + dx + rect[2], rect[1] + rect[3], profile([[2 * k, z, z + 3 * k], [metal - 2 * k, z + 6 * k, z + 6 * k]]), MAT.bronze);
  const desk = p.kind === "desk";
  const colonnette = (x0, y0, x1, y1) => {
    const vertical = x1 - x0 < y1 - y0;
    r.each(x0 + dx, y0, x1 + dx, y1, (x, y) => {
      const u = vertical ? (x - dx - x0) / (x1 - x0) : (y - y0) / (y1 - y0), c = Math.abs(u - 0.5) * 2;
      if (c < 0.55) return (30 + 14 * Math.sqrt(1 - (c / 0.55) ** 2)) * k;
      return c < 0.66 ? 25 * k : 30 * k;
    }, MAT.glaze);
  };
  const [ax, ay, aw, ah] = p.art;
  if (!main) {
    r.each(p.art[0] + dx, ay, ax + dx + aw, ay + ah * 0.34, () => 0, MAT.shade);
    for (const s of p.sashes) r.each(s[0] + dx, s[1], s[0] + dx + s[2], s[1] + s[3] * 0.34, () => 0, MAT.shade);
  }
  rim(p.art, 8 * k);
  for (const [sx, sy, sw, sh] of p.sashes) {
    rim([sx, sy, sw, sh], 6 * k);
    // meeting rail: upper sash stands in front of the lower one
    const my = sy + sh / 2;
    r.box(sx + dx - 1, my - 4 * k, sx + dx + sw + 1, my + 3.5 * k, 16 * k, MAT.bronze, 1.2 * k);
    r.box(sx + dx + sw / 2 - 7 * k, my - 2 * k, sx + dx + sw / 2 + 7 * k, my + 2 * k, 21 * k, MAT.brass, 1.2 * k);
  }
  if (desk) {
    for (const x of [ax - metal - mull, ax + aw + metal]) colonnette(x, p.open[1], x + mull, p.open[1] + p.open[3]);
  } else {
    const y = ay + ah + metal, x = p.sashes[0][0] + p.sashes[0][2] + metal;
    colonnette(x, y, x + mull, p.open[1] + p.open[3]);
    colonnette(p.open[0], y, p.open[0] + p.open[2], y + mull);
  }
}
