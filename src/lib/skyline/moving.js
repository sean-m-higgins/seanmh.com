// Drawings that only the moving picture needs: the band limb by limb, the cars on the drawbridge and the bridge as numbers,
// the eight without its crew, the street lamps.
// scripts/pack-skyline.mjs turns them into assets. At rest the pieces make exactly the still.
import { band, players } from "./band.js";
import { Pen, T, WATER, alpha } from "./core.js";
import { bridge, eight, onBridge, traffic, truss } from "./river.js";
import { layer, scene } from "./scene.js";

const POSES = { jumper: { legs: 5 } };

// Everything is cut on a grid of 3 units: whole pixels at each size that is shipped, so that at rest nothing blurs.
const GRID = 3, down = (n) => Math.floor(n / GRID) * GRID, up = (n) => Math.ceil(n / GRID) * GRID;

/** Draws on a canvas of its own and cuts it to what is there: { canvas, x, y, w, h } in picture units. */
function tile(name, k, [x0, y0, w, h], draw) {
  const { v, cam } = scene(name), c = document.createElement("canvas");
  (x0 = down(x0)), (y0 = down(y0)), (c.width = Math.ceil(w * k)), (c.height = Math.ceil(h * k));
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.scale(k, k), ctx.translate(-x0, v.top - y0), draw(new Pen(ctx, cam, { seed: name + "moving" }));
  const d = ctx.getImageData(0, 0, c.width, c.height).data;
  let [l, t, r, b] = [c.width, c.height, 0, 0];
  for (let i = 3; i < d.length; i += 4) if (d[i]) { const p = i >> 2, X = p % c.width, Y = (p / c.width) | 0; (l = Math.min(l, X)), (r = Math.max(r, X + 1)), (t = Math.min(t, Y)), (b = Math.max(b, Y + 1)); }
  if (r <= l) return null;
  // a unit to spare all round, for the soft edge that turning and scaling need
  [l, t] = [l, t].map((n) => down(n / k - 1) * k), [r, b] = [r, b].map((n) => up(n / k + 1) * k);
  const o = document.createElement("canvas");
  (o.width = r - l), (o.height = b - t), o.getContext("2d").drawImage(c, -l, -t);
  return { canvas: o, x: x0 + l / k, y: y0 + t / k, w: (r - l) / k, h: (b - t) / k };
}

/**
 * The band and the cars on the drawbridge on one sheet. data.players[name]: { foot, metre, tint (of the shadow), limbs: { name: pivot }, pieces }, back to front;
 * a piece is [limb or "body", pose, x, y, w, h, x on the sheet, y on the sheet].
 * data.bridge: see `leaves`; its cars are [metres along, z, x, y, w, h, x on the sheet, y on the sheet].
 */
export function cutouts(name, k = 1) {
  const { v, cam } = scene(name), [ix, iz, io] = v.island, all = band(ix, iz, io), team = players(ix, iz, io), on = ([a, b]) => [+a.toFixed(2), +(b + v.top).toFixed(2)];
  const mid = cam.p(ix, WATER, iz), R = all.r * (cam.f / mid[2]) * 1.5, area = [mid[0] - R, mid[1] + v.top - R * 1.5, R * 2, R * 2.5];
  const tiles = [], add = (t, row) => (t && tiles.push({ ...t, row }), row), whole = (part) => { const row = []; add(tile(name, k, area, (pen) => all.parts[0].draw(pen, part)), row); return row; };
  const over = whole("over"), kit = whole("kit"), out = {};
  for (const p of team) {
    const pen = new Pen(null, cam, {}), foot = p.foot(pen), rows = [];
    let fig;
    tile(name, k, area, (pen) => (fig = p.draw(pen)));
    fig.steps.forEach((limb, i) => { for (let pose = 0; pose < (POSES[p.name]?.[limb] ?? 1); pose++) { const row = [limb, pose], n = tiles.length; add(tile(name, k, area, (pen) => p.draw(pen, { piece: i, pose })), row); if (tiles.length > n) rows.push(row); } });
    out[p.name] = { foot: on(foot), metre: +fig.s.toFixed(3), tint: pen.at(p.name === "drummer" ? "#76475a" : "#a3b9b0", foot[2]), limbs: Object.fromEntries(Object.entries(fig.pivots).map(([n, q]) => [n, on(q)])), pieces: rows };
  }
  const span = leaves(name), left = cam.p(-90, 0, 246), blank = new Pen(document.createElement("canvas").getContext("2d"), cam, {});
  const spots = [], strip = [0, left[1] + v.top - 250, v.W, 500], cars = (draw) => (pen) => onBridge(cam, (B) => { let i = 0; for (const [a, b] of [[-B.trunnion, 0], [0, B.trunnion]]) traffic(pen, a, b, (x, z) => draw(i++, x, z, pen)); });
  cars((i, x, z) => (spots.push([x, z]), blank))(blank);
  span.cars = spots.map(([x, z], n) => { const row = [+x.toFixed(2), z]; add(tile(name, k, strip, cars((i, a, b, pen) => (i === n ? pen : blank))), row); return row; });
  const pad = GRID * k, W = Math.round(402 * k), sheet = document.createElement("canvas");
  let X = pad, Y = pad, row = 0;
  for (const t of [...tiles].sort((a, b) => b.canvas.height - a.canvas.height)) {
    if (X + t.canvas.width + pad > W) (X = pad), (Y += row + pad), (row = 0);
    t.row.push(...[t.x, t.y, t.w, t.h, X / k, Y / k].map((n) => +n.toFixed(2))), (t.at = [X, Y]), (X += t.canvas.width + pad), (row = Math.max(row, t.canvas.height));
  }
  (sheet.width = W), (sheet.height = Y + row + pad);
  for (const t of tiles) sheet.getContext("2d").drawImage(t.canvas, ...t.at);
  return { canvas: sheet, data: { sheet: [W / k, sheet.height / k], band: { over, kit, players: out }, bridge: span } };
}
/**
 * What it takes to draw the leaves of the drawbridge at any angle (src/scripts/skyline/bridge.ts): the lens, as in `rowing`,
 * the measures, the bars of half a truss as [x, y, x, y, thickness] and the colours.
 */
function leaves(name) {
  const { v, cam } = scene(name);
  return onBridge(cam, (B) => {
    const at = (x, y, z) => { const p = cam.p(x, y, z); return [p[0] * p[2], (p[1] + v.top) * p[2], p[2]]; }, [o, a, b, c] = [at(0, 0, 0), at(1, 0, 0), at(0, 1, 0), at(0, 0, 1)];
    const ink = new Pen(null, cam, {}), color = (c, z) => ink.at(c, cam.p(0, 0, z)[2]), deckAt = (y) => cam.p(0, y, B.z0)[2];
    // the truss as truss() draws it: a camera that writes down metres
    const side = (z, back) => {
      const lines = [], s = cam.f / cam.p(0, 0, z)[2], p = cam.p;
      cam.p = (x, y, q) => (x || y ? [x, y] : p.call(cam, x, y, q));
      try { truss({ cam, at: (...l) => ink.at(...l), line: (l, w, c) => lines.push([l, w, c]) }, z, back, [1], B); } finally { delete cam.p; }
      const dark = lines[0][2], bars = lines.filter((l) => l[2] === dark);
      return { z, s: +s.toFixed(3), ink: dark, iron: lines[1][2], shine: lines.find((l) => l[2] !== dark && l[2] !== lines[1][2])?.[2], bars: bars.map(([[a, b], w]) => [...a, ...b, (w - 1.5) / s].map((n) => +n.toFixed(2))) };
    };
    const near = side(B.z0, false), { bars, ...far } = side(B.z1, true);
    return {
      lens: o.map((n, i) => [a[i] - n, b[i] - n, c[i] - n, n].map((q) => +q.toFixed(5))), hinge: +B.trunnion.toFixed(3), deck: B.deck, track: B.track, z: [B.z0, B.z1], near, far,
      slabs: [["#5e9aa0", B.deck], ["#8b7466", B.track]].map(([c, y]) => [ink.at(c, deckAt(y)), ink.at(T.night, deckAt(y)), y]), tie: alpha(ink.at(T.night, 340), 0.55), rail: ink.at(T.ice, 340), post: ink.at(T.night, 340),
    };
  });
}
/** The bare island, on a canvas like that of any layer. */
export const ground = (name, k = 1) => full(name, k, (pen, v) => band(...v.island).parts[0].draw(pen, "ground"));

function full(name, k, draw) {
  const { v, cam } = scene(name), c = document.createElement("canvas"), ctx = c.getContext("2d");
  (c.width = Math.round(v.W * k)), (c.height = Math.round((v.H + v.top) * k)), ctx.scale(k, k), ctx.translate(0, v.top), draw(new Pen(ctx, cam, { seed: name + "moving" }), v);
  return c;
}
/** The launch and the wakes alone, and the lens to draw the crew with: rows of [u, v, w, 1] to x·Z, y·Z and Z. */
export function rowing(name, k = 1) {
  const { v, cam } = scene(name), [x, z, way] = v.eight, was = cam.sink, sunk = (fn) => { cam.sink = cam.fall(z - 4); try { return fn(); } finally { cam.sink = was; } };
  const canvas = sunk(() => full(name, k, (pen) => eight(pen, x, z, way, false)));
  const at = (a, b, c) => { const p = cam.p(x + a * way, WATER + b, z + c); return [p[0] * p[2], (p[1] + v.top) * p[2], p[2]]; };
  const [o, a, b, c] = sunk(() => [at(0, 0, 0), at(1, 0, 0), at(0, 1, 0), at(0, 0, 1)]);
  return { canvas, data: { lens: o.map((n, i) => [a[i] - n, b[i] - n, c[i] - n, n].map((q) => +q.toFixed(5))), metre: +sunk(() => cam.f / cam.p(x, WATER, z)[2]).toFixed(3), ink: new Pen(null, cam, {}).at(T.night, z), shade: alpha(T.deep, 0.4) } };
}
/** The globes of the street lamps on the quays: [x, y, units to the metre]. */
export function globes(name) {
  const { v } = scene(name), found = (Pen.prototype.globes = []);
  for (const l of ["riverfront", "right-bank", "foreground"]) layer(name, l, 0.25);
  delete Pen.prototype.globes;
  return found.map(([x, y, s]) => [+x.toFixed(1), +(y + v.top).toFixed(1), +s.toFixed(1)]);
}
/** The gulls: where, their size (units to one step of their outline), how far they lean, and their ink. */
export function birds(name) {
  const { v, cam } = scene(name), pen = new Pen(null, cam, {});
  return v.gulls.map(([x, y, z, lean]) => { const p = cam.p(x, y, z); return { at: [+p[0].toFixed(2), +(p[1] + v.top).toFixed(2)], wing: +((cam.f / p[2]) * 1.5).toFixed(3), lean, ink: pen.at(T.night, z) }; });
}
/** The foreground without them. */
export function foreground(name, k = 1) {
  const { v } = scene(name), list = v.gulls;
  v.gulls = [];
  try { return layer(name, "foreground", k).canvas; } finally { v.gulls = list; }
}
