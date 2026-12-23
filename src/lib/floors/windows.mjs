// The other two kinds of window, in the same clay, light and plate as the
// Chicago window in facade.mjs. Each piece shows whole in one pane.
import { FACE, pillar, spandrel } from "./facade.mjs";
import { fanTile, geometricGround, leafCourse } from "./ornament.mjs";
import { MAT, profile } from "./relief.mjs";

/** Where the pane sits. Also sets sc.panel (the band with the plate) and what is particular to the window. */
export function frameOf(window, kind, ratio, sc) {
  const { k } = sc, cx = sc.w / 2, i = ["desk", "tab", "phone"].indexOf(kind);
  if (window === "steel") {
    const aw = [1040, 696, 351][i], ah = aw / ratio, top = [84, 104, 88][i], y = top + ah + 26 * k;
    const lights = [0, 250, 214][i], p0 = kind === "desk" ? 711 : y + lights + 14 * k;
    sc.panel = [p0, kind === "desk" ? 0 : p0 + [0, 172, 154][i]];
    sc.lights = [y, lights];
    const art = [cx - aw / 2, top, aw, ah];
    return { art, open: art, sashes: [] };
  }
  // court: the floor in front of the piece is polished and mirrors it
  const aw = [912, 616, 331][i], ah = aw / ratio, top = [130, 156, 116][i], floor = [58, 232, 150][i];
  const p0 = top + ah + floor + (kind === "desk" ? 10 : 34 * k);
  sc.panel = [p0, kind === "desk" ? 0 : p0 + [0, 190, 208][i]];
  const art = [cx - aw / 2, top, aw, ah];
  sc.mirror = [cx - aw / 2, top + ah + 3 * k, aw, floor - 6 * k];
  sc.room = [cx - aw / 2 - TIERS * STEP * k, p0 - 14 * k];
  return { art, open: art, sashes: [] };
}

// The head of every floor: what the shaft above rests on.
function head(r, p) {
  const { k } = p, face = FACE * k;
  r.box(0, 0, p.w, p.top + 2, face + 2 * k, MAT.glaze);
  r.runX(0, p.w, p.top + 2 * k, profile([[3 * k, face + 2 * k, face + 2 * k], [6 * k, face + 2 * k, face + 8 * k, "torus"], [3 * k, face, face - 12 * k, "cavetto"]]), MAT.glaze);
}

// Steel and glass, after the walls Mies van der Rohe built in Chicago: one
// great clear pane, rolled sections standing out from the wall, and
// sandblasted lights along the bottom.
function steel(r, p) {
  const { k, cx } = p, [ax, ay, aw, ah] = p.art, [py0, py1] = p.panel, desk = p.kind === "desk";
  head(r, p);
  const y0 = p.top + 14 * k, bay = aw + 36 * k, rail = ay + ah, wall = 34 * k;
  r.box(0, y0, p.w, p.bottom - 21 * k, wall, MAT.steel);

  // a glazing stop: two planed steps, held with countersunk screws
  const stop = (x, y, w, h, mat, z = 0) => {
    r.box(x, y, x + w, y + h, z, mat);
    r.frame(x, y, x + w, y + h, profile([[1.5 * k, z + 5 * k, z + 6 * k], [5 * k, 17 * k, 17 * k], [1.2 * k, 12 * k, 12 * k], [5 * k, wall + 3 * k, wall + 3 * k]]), MAT.bronze);
    const n = Math.max(2, Math.round(w / (86 * k))), m = Math.max(2, Math.round(h / (86 * k)));
    const screw = (a, b) => r.ball(a, b, 2 * k, 17 * k, MAT.brass, 0.5);
    for (let i = 0; i < n; i++) for (const b of [y - 4 * k, y + h + 4 * k]) screw(x + ((i + 0.5) * w) / n, b);
    for (let i = 0; i < m; i++) for (const a of [x - 4 * k, x + w + 4 * k]) screw(a, y + ((i + 0.5) * h) / m);
  };
  // a rolled channel: web between two flanges
  const channel = (y, h) => {
    r.box(0, y, p.w, y + h, 48 * k, MAT.steel);
    for (const [a, b] of [[y, y + 5 * k], [y + h - 5 * k, y + h]]) r.box(0, a, p.w, b, 68 * k, MAT.steel, 1.2 * k);
  };

  const lights = desk ? [py0 + 4, py1 - py0 - 6] : p.lights, half = (aw - 14 * k) / 4;
  for (let b = -2; b <= 2; b++) {
    const x = ax + b * bay;
    if (x > p.w || x + aw < 0) continue;
    stop(x, ay, aw, ah, b ? MAT.glass : MAT.pane);
    if (b) r.each(x, ay, x + aw, ay + ah * 0.3, () => 0, MAT.shade);
    // the sandblasted lights, two each side of the plate; four across when they have a row to themselves
    const cells = desk ? [0, 3] : [0, 1, 2, 3], rows = desk ? 1 : 2, gap = 14 * k;
    for (const c of b || !desk ? [0, 1, 2, 3] : cells) for (let j = 0; j < rows; j++) {
      const h = (lights[1] - gap * rows) / rows;
      stop(x + 7 * k + c * half + gap / 2, lights[0] + gap / 2 + j * (h + gap), half - gap, h, MAT.frost, 6 * k);
    }
  }
  if (desk) r.box(cx - half - 1, py0 - 4, cx + half + 1, py1 + 2, 52 * k, MAT.steel, 1.5);
  else channel(py0 - 6 * k, 12 * k);
  channel(y0, ay - y0 - 14 * k);
  channel(rail + 13 * k, desk ? 20 : 13 * k);

  // wide-flange sections welded up the front, the whole height
  for (let b = -2; b <= 3; b++) {
    const x = ax - 18 * k + b * bay;
    if (x < -30 * k || x > p.w + 30 * k) continue;
    r.box(x - 11 * k, y0, x + 11 * k, p.bottom - 21 * k, 56 * k, MAT.steel, 1 * k);
    r.box(x - 8 * k, y0, x + 8 * k, p.bottom - 21 * k, 92 * k, MAT.steel, 1.4 * k);
    r.box(x - 2 * k, y0, x + 2 * k, p.bottom - 21 * k, 90 * k, MAT.steel);
  }
  if (!desk) {
    r.box(0, py0 + 8 * k, p.w, py1, 44 * k, MAT.steel);
    channel(py1 - 8 * k, 16 * k);
  }
}

// A light court like the one inside the Rookery, looking in: four galleries
// step back towards the piece, each with its iron rail, all in its own light.
const TIERS = 4, STEP = 23;
function court(r, p, rand) {
  const { k } = p, [ax, ay, aw, ah] = p.art, face = FACE * k, [py0] = p.panel;
  head(r, p);
  const base = p.mirror[1] + p.mirror[3] + 3 * k; // where the polished floor ends
  const reach = TIERS * STEP * k, out = (x, y) => Math.max(ax - x, x - ax - aw, ay - y);
  const x0 = ax - reach, x1 = ax + aw + reach, y0 = ay - reach;

  // galleries
  const tier = profile([[1.5 * k, 0, 17 * k], [1 * k, 17 * k, 18 * k], [4 * k, 18 * k, 21.5 * k, "torus"], [1.5 * k, 15 * k, 15 * k], [15 * k, 13 * k, 13 * k]]);
  r.box(ax, ay, ax + aw, ay + ah, 0, MAT.pane);
  r.each(x0, y0, x1, base, (x, y, _, i) => {
    const d = out(x, y);
    if (d < 0 || d >= reach) return;
    const n = Math.floor(d / (STEP * k)), e = d - n * STEP * k;
    r.m[i] = e < 2.5 * k ? MAT.paint : e < 6.5 * k ? MAT.brass : e < 8 * k ? MAT.paint : MAT.enamel;
    return 3 * k + n * 23 * k + tier.at(e);
  });
  // ironwork: rings and balusters by turns, with a pearl at every joint
  for (let n = 0; n < TIERS; n++) {
    const d = (n * STEP + 15.2) * k, z = 3 * k + n * 23 * k + 13 * k, pitch = 15 * k;
    const L = ax - d, R = ax + aw + d, T = ay - d, along = (len) => Math.max(1, Math.round(len / pitch));
    const spots = [];
    const nx = along(R - L), ny = along(base - T);
    for (let i = 0; i <= nx; i++) spots.push([L + ((R - L) * i) / nx, T, (R - L) / nx, 0, i === 0 || i === nx]);
    for (let i = 1; i <= ny; i++) for (const x of [L, R]) spots.push([x, T + ((base - T) * i) / ny, 0, (base - T) / ny, false]);
    for (const [x, y, dx, dy, corner] of spots) {
      if (y > base) continue;
      if (corner) { r.ring(x, y, 5.2 * k, 1.6 * k, z, 4 * k, MAT.brass); r.ball(x, y, 3.2 * k, z + 1 * k, MAT.pearl); continue; }
      if (n % 2) { r.ring(x, y, 4.9 * k, 1.3 * k, z, 3.4 * k, MAT.brass); r.ball(x, y, 1.9 * k, z + 1 * k, MAT.pearl); }
      else for (const s of [-0.25, 0.25]) {
        const [bx, by] = [x + dx * s, y + dy * s], [w, h] = dx ? [1.3 * k, 6.2 * k] : [6.2 * k, 1.3 * k];
        r.box(bx - w, by - h, bx + w, Math.min(base, by + h), z + 4.5 * k, MAT.brass, 0.8 * k);
        r.ball(bx, by, 2.6 * k, z + 2.5 * k, MAT.brass);
      }
    }
  }

  // the polished floor
  r.box(ax, ay + ah, ax + aw, base, 0, MAT.enamel);

  // outside: the terracotta frame, the piers and the dark windows next door
  const rim = profile([[3 * k, face - 6 * k, face + 2 * k, "ovolo"], [3 * k, face - 2 * k, face - 2 * k], [7 * k, face, face + 7 * k, "torus"], [5 * k, face, face]]), t = rim.total;
  r.each(x0 - t, Math.max(y0 - t, p.top + 13 * k), x1 + t, base, (x, y) => {
    const d = Math.max(x0 - x, x - x1, y0 - y);
    return d >= 0 && d < t ? rim.at(d) : undefined;
  }, MAT.glaze);
  if (p.kind !== "desk") { // room for the frieze of the other floors
    const a = p.top + 13 * k, b = y0 - t - 2 * k, n = 2 * Math.round((p.w / (b - a)) / 4) + 1, w = p.w / n;
    r.box(0, a, p.w, b, face - 13 * k, MAT.ground);
    geometricGround(r, 0, a, p.w, b, face - 13 * k, w / 8);
    for (let i = 0; i < n; i++) fanTile(r, (i + 0.5) * w, a - 3 * k, Math.min(b - a, w / 2) * 0.96, face - 12 * k, rand, k);
  }
  const pier = 44 * k, side = 176 * k, T = 34 * k, pitch = side + 2 * T + pier;
  const sill = (a, b, y) => r.runX(a, b, y, profile([[3 * k, face, face + 14 * k, "cyma"], [2 * k, face + 14 * k, face + 20 * k, "ovolo"], [9 * k, face + 20 * k, face + 20 * k], [3 * k, face + 20 * k, face + 12 * k, "cavetto"]]), MAT.glaze);
  for (const g of [-1, 1]) for (let b = 0; b < 3; b++) {
    const px = g < 0 ? x0 - t - pier - b * pitch : x1 + t + b * pitch; // left edge of the pier
    const wx = g < 0 ? px - T - side : px + pier + T;
    if (wx < p.w && wx + side > 0) {
      const wy = ay - 34 * k, wh = base - wy - 30 * k;
      r.box(wx, wy, wx + side, wy + wh, 0, MAT.glass);
      r.each(wx, wy, wx + side, wy + wh * 0.3, () => 0, MAT.shade);
      r.frame(wx, wy, wx + side, wy + wh, profile([[2 * k, 8 * k, 11 * k], [5 * k, 14 * k, 14 * k], [10 * k, 24 * k, face - 6 * k, "cavetto"], [12 * k, face - 4 * k, face - 4 * k], [5 * k, face, face + 6 * k, "torus"]]), MAT.glaze);
      leafCourse(r, wx, wy, wx + side, wy + wh, 17 * k, 12 * k, face - 4 * k, 15 * k, k);
      const my = wy + wh * 0.52;
      r.box(wx, my - 4 * k, wx + side, my + 4 * k, 16 * k, MAT.bronze, 1.2 * k);
      spandrel(r, p, wx - T + 4 * k, wx + side + T - 4 * k, wx + side / 2, false, rand);
      sill(wx - T + 3 * k, wx + side + T - 3 * k, wy + wh + 4 * k);
    }
  }
  spandrel(r, p, x0 - t + 4 * k, x1 + t - 4 * k, p.cx, true, rand);
  r.runX(x0, x1, base, profile([[2 * k, 20 * k, 58 * k], [5 * k, 58 * k, 63 * k, "torus"], [Math.max(1, py0 - base - 7 * k), 52 * k, face]]), MAT.brass);
  sill(x0 - t, x1 + t, py0 - 17 * k);
  for (const g of [-1, 1]) for (let b = 0; b < 3; b++) {
    const px = g < 0 ? x0 - t - pier - b * pitch : x1 + t + b * pitch;
    if (px < p.w && px + pier > 0) pillar(r, p, px, pier, p.top + 14 * k + 2 * k, rand);
  }
}

export const WINDOWS = { steel, court };
