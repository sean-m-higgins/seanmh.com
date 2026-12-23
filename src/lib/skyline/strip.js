// What drives through the picture, for the animation: the cars of the second 'L' and the cars on Wacker Drive.
// Each is drawn at a few places along its way. Between them the nearest picture is stretched to fit: an affine
// map stays within a pixel or so, which makes a handful of small pictures run smoothly.
import { Pen, T, alpha, clamp, lerp } from "./core.js";
import { LINE, TRAIN2, secondCar } from "./lake-street.js";
import { LANES, NEARZ, carAt, edgeAt, shore } from "./river.js";
import { scene } from "./scene.js";

const SLACK = { desktop: 1.3, phone: 1.6 }; // picture units that a stretched car may be out by

/** Least-squares affine map [a, b, c, d, e, f], as in CSS matrix(), that takes the points A to B. */
function fit(A, B) {
  const M = [0, 1, 2].map(() => [0, 0, 0, 0, 0]);
  A.forEach(([x, y], i) => [x, y, 1].forEach((h, j) => [x, y, 1, ...B[i]].forEach((v, k) => (M[j][k] += h * v))));
  for (let i = 0; i < 3; i++) {
    const m = [0, 1, 2].filter((j) => j >= i).reduce((a, b) => (Math.abs(M[b][i]) > Math.abs(M[a][i]) ? b : a));
    [M[i], M[m]] = [M[m], M[i]];
    M[i] = M[i].map((v) => v / M[i][i]);
    for (let j = 0; j < 3; j++) if (j !== i) M[j] = M[j].map((v, k) => v - M[j][i] * M[i][k]);
  }
  return M.flatMap((r) => [r[3], r[4]]);
}
const off = (A, B, m = fit(A, B)) => Math.max(...A.map(([x, y], i) => Math.hypot(x * m[0] + y * m[2] + m[4] - B[i][0], x * m[1] + y * m[3] + m[5] - B[i][1])));

/** ways: { name: { from, to, step, kinds, marks(s), draw(pen, s, kind) } }, s in metres. One sheet holds them all. */
function strip(name, k, ways, width) {
  const { cam, v } = scene(name), pics = [], data = {}, pad = 6, jobs = [];
  let X = 0, Y = 0, row = 0;
  for (const [key, way] of Object.entries(ways)) {
    const { from, to, step, kinds, marks, draw } = way, ok = (a, b) => off(marks(a), marks(b)) < SLACK[name], places = [], first = pics.length;
    for (let s = from; s < to; ) {
      let at = s, end;
      while (at < to && ok(at + 0.5, s)) at += 0.5;
      for (end = at; end < to && ok(at, end + 0.5); ) end += 0.5;
      places.push([at, (s = Math.max(end, s + 0.5))]);
    }
    for (const [at] of places) for (let kind = 0; kind < kinds; kind++) {
      const m = marks(at), xs = m.map((p) => p[0]), ys = m.map((p) => p[1]), x = Math.floor(Math.min(...xs)) - pad, y = Math.floor(Math.min(...ys)) - pad, w = Math.ceil(Math.max(...xs)) + pad - x, h = Math.ceil(Math.max(...ys)) + pad - y;
      if (X + w > width) (X = 0), (Y += row), (row = 0);
      pics.push([x, y + v.top, w, h, X, Y]), jobs.push([pics.at(-1), draw, at, kind]), (X += w), (row = Math.max(row, h));
    }
    const path = [], up = (l) => l.map(([a, b]) => [a, b + v.top]);
    for (let s = from; s <= to; s += step) {
      const i = Math.max(0, places.findIndex(([, end]) => s <= end));
      path.push([s, i, ...fit(up(marks(places[i][0])), up(marks(s))).map((n, j) => +n.toFixed(j < 4 ? 4 : 1))]);
    }
    data[key] = { first, kinds, path };
  }
  const canvas = document.createElement("canvas"), size = [Math.max(...pics.map((p) => p[4] + p[2])), Y + row];
  (canvas.width = Math.ceil(size[0] * k)), (canvas.height = Math.ceil(size[1] * k));
  const ctx = canvas.getContext("2d"), pen = new Pen(ctx, cam, { seed: "strip" });
  for (const [[x, y, w, h, sx, sy], draw, at, kind] of jobs) {
    ctx.save(), ctx.scale(k, k), ctx.beginPath(), ctx.rect(sx, sy, w, h), ctx.clip(), ctx.translate(sx - x, sy - y + v.top);
    draw(pen, at, kind), ctx.restore();
  }
  // pictures: where each belongs in the drawing (x, y, w, h), then its corner on the sheet.
  // path: metres along, which place (its picture is first + place * kinds + kind), and the matrix that moves it there
  return { canvas, data: { sheet: size, pictures: pics, ways: data } };
}

/** The second train: kind 0 has the cab, kind 1 follows. s is the depth of a car's near end; it falls as the train comes. */
export function train2(name, k = 1) {
  const { cam } = scene(name), { x, y, width: w, height: h, length } = TRAIN2, X = cam.line + x - w / 2, spacing = length + TRAIN2.gap, edge = cam.line + LINE.half;
  const marks = (z) => {
    const l = [cam.p(edge, LINE.y, z + 2)]; // where its shadow ends on the deck
    for (const u of [0, w]) for (const v of [0, h]) for (const q of [0, length / 2, length]) if (!(u && !v && q)) l.push(cam.p(X + u, y + v, z + q));
    return l.map((p) => p.slice(0, 2));
  };
  const draw = (pen, z, kind) => {
    const a = cam.line + x, b = edge - w / 2 - 0.1, end = z + spacing;
    pen.poly([[a, z], [a, end], [b, end + 1.5], [b, z + 1.5]].map(([p, q]) => cam.p(p, LINE.y + 0.4, q)), alpha(T.night, 0.38));
    secondCar(pen, z, kind === 0, cam.line);
  };
  const o = strip(name, k, { train: { from: -12, to: 184, step: 2, kinds: 2, marks, draw } }, 1100);
  return { ...o, data: { cars: TRAIN2.cars, spacing, still: cam.train2, ...o.data } };
}

/** Cars on Wacker Drive. s runs from far upriver round the corner; "towards" drives with it, "away" against it. */
export function traffic(name, k = 1) {
  const { cam, v } = scene(name), ways = {}, PAINTS = [0, 5, 2];
  for (const [key, lane, turn] of [["towards", LANES.up, 0], ["away", LANES.down, Math.PI]]) {
    const l = [], sum = [0];
    for (let z = 880; z > NEARZ; z -= 8) l.push([edgeAt(1, z) + lane, z]);
    l.push(...shore(cam, 1, lane));
    for (let i = 1; i < l.length; i++) sum.push(sum[i - 1] + Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]));
    const on = (s) => { const i = clamp(sum.findIndex((d) => d >= s), 1, l.length - 1), t = (s - sum[i - 1]) / (sum[i] - sum[i - 1]); return [0, 1].map((j) => lerp(l[i - 1][j], l[i][j], t)); };
    const pose = (s) => { const p = on(s), a = on(s - 4), b = on(s + 4); return [...p, Math.atan2(b[1] - a[1], b[0] - a[0]) + turn]; };
    const marks = (s) => {
      const [x, z, d] = pose(s), C = Math.cos(d), S = Math.sin(d), sink = cam.sink, q = [];
      cam.sink = cam.fall(z);
      for (const u of [-2.6, 2.6]) for (const w of [-1.2, 1.2]) for (const y of [0, 1.9]) q.push(cam.p(x + u * C - w * S, y, z + u * S + w * C).slice(0, 2));
      cam.sink = sink;
      return q;
    };
    let to = 8;
    while (to < sum.at(-1) - 6 && Math.min(...marks(to).map((p) => p[0])) < v.W) to += 1;
    ways[key] = { from: 4, to, step: 3, kinds: PAINTS.length, marks, draw: (pen, s, kind) => { const [x, z, d] = pose(s); carAt(pen, x, z, d, PAINTS[kind]); } };
  }
  return strip(name, k, ways, 900);
}
