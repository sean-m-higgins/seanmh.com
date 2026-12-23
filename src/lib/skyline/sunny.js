// Sunny on the parapet: a bob-tailed tabby with two front legs and one hind leg, the left.
// He sits with his left side to us, watching the city. Units: he is 100 tall, paws at 0,0.
import { MAT, T, alpha, mix, rng, tone } from "./core.js";

const INK = "#2b2a2b", FUR = "#b0946e", SUN = "#efcb93", SHADE = "#6c6d62", STRIPE = "#4b4038", CREAM = "#fff1d3";
const P = {
  // skull, cheek, short muzzle, then chest, belly and back
  body: "M-9,-76 C-25,-73 -27,-58 -25.5,-44 C-25,-34 -20,-27 -15,-22 L-6,0 L25,0 C34,-3 36,-14 33,-26 C29,-43 17,-54 8,-70 C4,-77 -4,-77 -9,-72 Z",
  head: "M-35,-83 C-36,-86 -34,-88 -32,-89 C-30,-95 -25,-99 -18,-99.5 C-8,-100 2,-94 3,-84 C4,-74 -4,-67 -14,-67 C-22,-67 -27,-70 -30,-74 C-34,-75 -36,-78 -35,-83 Z",
  earNear: "M-15,-97 C-13,-105 -10,-111 -7,-115 C-2,-109 2,-101 2,-90 C-3,-95 -9,-97 -15,-97 Z",
  earFar: "M-26,-95 C-26,-103 -25,-109 -23,-113 C-18,-109 -14,-104 -12,-98 C-17,-99 -22,-98 -26,-95 Z",
  legFar: "M-24,-40 C-26,-26 -27,-14 -27.5,-6 C-31,-5 -34,-3 -33,0 L-20,0 C-20,-10 -17,-24 -14,-34 Z",
  legNear: "M-17,-42 C-18,-28 -17,-15 -17.5,-6 C-21,-5 -24,-3 -23,0.6 L-9,0.6 C-9,-12 -5,-24 0,-38 Z",
  haunch: "M8,-35 C20,-37 32,-28 33,-14 C33,-5 29,0.4 22,0.6 L-3,0.8 C-6,0 -5,-5 -1,-6 L4,-7 C-3,-16 -1,-32 8,-35 Z",
  bob: "M31,-17 C36,-22 42,-22 44,-17 C45,-12 41,-8 34,-7 Z",
};


export function sunny(ctx, { x, y, k }, W, H) {
  ledge(ctx, x, y, k, W, H);
  const p = Object.fromEntries(Object.entries(P).map(([n, d]) => [n, new Path2D(d)]));
  const fill = (q, c) => ((ctx.fillStyle = c), ctx.fill(q));
  const stroke = (d, w, c) => ((ctx.lineWidth = w), (ctx.strokeStyle = c), ctx.stroke(typeof d === "string" ? new Path2D(d) : d));
  const within = (q, draw) => (ctx.save(), ctx.clip(q), draw(), ctx.restore());
  const furry = (q, x0, x1) => {
    const g = ctx.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0, SUN), g.addColorStop(0.42, FUR), g.addColorStop(1, SHADE);
    fill(q, g);
  };
  ctx.save();
  ctx.translate(x, y), ctx.scale(k, k);
  ctx.lineCap = ctx.lineJoin = "round";
  for (const [n, q] of Object.entries(p)) if (n !== "legNear") stroke(q, 4.6, INK);
  stroke("M-17.5,-6 C-21,-5 -24,-3 -23,0.6 L-9,0.6", 4.6, INK);
  // far ear and far front leg first
  fill(p.earFar, "#8a765c"), fill(p.legFar, "#8f8a72");
  within(p.legFar, () => (stroke("M-30,-20 L-14,-17 M-30,-29 L-14,-26", 2.4, STRIPE), fill(new Path2D("M-36,-6 h20 v8 h-20 Z"), CREAM)));
  furry(p.bob, 30, 46), within(p.bob, () => stroke("M39,-24 L41,-4", 2.6, STRIPE));
  furry(p.body, -26, 34);
  within(p.body, () => {
    stroke("M4,-66 C-3,-58 -4,-50 -3,-44 M10,-60 C3,-52 2,-46 3,-39 M16,-52 C10,-47 8,-42 8,-37 M22,-45 C18,-42 15,-39 14,-36", 3, STRIPE);
    fill(new Path2D("M-12,-78 C-32,-74 -30,-44 -21,-30 C-16,-36 -14,-46 -14,-56 C-14,-62 -12,-66 -8,-70 Z"), CREAM);
    stroke("M-22,-52 l3,5 M-20,-44 l3,5 M-17,-60 l2,5", 1, "#d9b987");
    stroke("M9,-71 C18,-55 31,-44 34,-26", 3, alpha("#ffe2ac", 0.4));
  });
  furry(p.haunch, -4, 34);
  within(p.haunch, () => {
    stroke("M12,-37 C8,-30 8,-24 11,-18 M20,-36 C15,-29 15,-22 18,-15 M28,-31 C22,-25 22,-17 25,-9 M35,-22 C29,-18 29,-10 31,-4", 2.9, STRIPE);
    fill(new Path2D("M-7,-7 C-2,-7 4,-6 6,2 L-8,3 Z"), CREAM);
  });
  stroke("M8,-35 C-1,-32 -3,-16 4,-7 L-1,-6", 1.7, INK), stroke("M-3,-2.6 v2.6 M0,-2.8 v2.6", 0.9, INK);
  furry(p.legNear, -26, 34); // the body's own light, so the shoulder has no seam
  within(p.legNear, () => (stroke("M-20,-16 L-6,-14 M-20,-24 L-3,-21 M-20,-32 L0,-28", 2.4, STRIPE), fill(new Path2D("M-26,-6.5 C-20,-9 -12,-8 -8,-6 V2 H-26 Z"), CREAM)));
  stroke("M-17.4,-34 C-17.8,-24 -17,-15 -17.5,-6 M-3,-28 C-6,-19 -9,-10 -9,0", 1.6, INK), stroke("M-20.5,-3 v3 M-17,-3.4 v3.2", 0.9, INK);
  furry(p.head, -34, 6);
  within(p.head, () => {
    // forehead bars, cheek stripes, cream muzzle and chin
    stroke("M-22,-100 L-20,-92 M-16,-101 L-15,-92 M-10,-100 L-10,-92", 2.2, STRIPE);
    stroke("M-20,-83 C-13,-84 -6,-83 4,-79 M-18,-77 C-11,-77 -5,-74 0,-69", 2.4, STRIPE);
    fill(new Path2D("M-38,-83 C-32,-84 -26,-82 -23,-77 C-20,-72 -16,-69 -12,-64 L-34,-64 Z"), CREAM);
  });
  furry(p.earNear, -16, 6), within(p.earNear, () => fill(new Path2D("M-11,-97 C-10,-103 -8,-108 -6,-111 C-3,-106 -1,-101 -1,-94 Z"), "#d79a78"));
  // eye, nose, smile, whiskers
  fill(new Path2D("M-29,-86 C-28,-91 -22,-91 -20,-86 C-22,-83.5 -27,-83.5 -29,-86 Z"), "#f3e08a");
  stroke("M-29,-86 C-28,-91 -22,-91 -20,-86 C-22,-83.5 -27,-83.5 -29,-86 Z", 1.3, INK);
  ctx.beginPath(), ctx.ellipse(-25.6, -87, 1.7, 2.8, 0, 0, 7), fillNow(ctx, INK), ctx.beginPath(), ctx.arc(-26.4, -88.4, 0.8, 0, 7), fillNow(ctx, "#fff");
  fill(new Path2D("M-36,-84 C-34,-85.6 -31,-85 -31,-83.4 C-32,-81.5 -34,-81 -35.4,-81.8 Z"), "#c9785f");
  stroke("M-33.4,-81 C-33,-78 -29,-77 -26,-79", 1.2, INK);
  stroke("M-29,-79 L-46,-82 M-29,-78 L-46,-76 M-28,-77 L-42,-70", 0.7, alpha("#fffaf0", 0.95));
  // evening sun along everything that faces it
  stroke("M-31,-90 C-29,-95 -24,-98.4 -18,-98.6", 1.7, "#fff0c8"), stroke("M-24.6,-58 C-26,-46 -24,-36 -23,-32", 1.5, "#fffaf0");
  ctx.restore();
}
const fillNow = (ctx, c) => ((ctx.fillStyle = c), ctx.fill());

/** The corner of the nearest roof: a brick parapet under a limestone coping. */
function ledge(ctx, x, y, k, W, H) {
  const R = rng("ledge"), left = x - 74 * k, slope = 0.035, at = (u, v) => [left + u, y + 9 * k + v + u * slope], back = [-26 * k, -15 * k], h = 15 * k, end = W + 40 - left;
  const poly = (pts, c, w = 0) => {
    ctx.beginPath(), pts.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p))), ctx.closePath();
    if (c) (ctx.fillStyle = c), ctx.fill();
    if (w) (ctx.lineWidth = w), (ctx.strokeStyle = T.night), (ctx.lineJoin = "round"), ctx.stroke();
  };
  const add = ([a, b], [c, d]) => [a + c, b + d], wall = 7 * k;
  // brick below: the sunny end, then the long face
  const f0 = at(wall, h), side = [f0, add(f0, back), [f0[0] + back[0], H + 20], [f0[0], H + 20]], face = [f0, at(end, h), [W + 40, H + 20], [f0[0], H + 20]];
  poly(side, tone(MAT.brick, 0.95), 2.4), poly(face, tone(MAT.brick, 0.42), 2.4);
  const course = 8.6 * k;
  for (let r = 0; r * course < H - f0[1] + 30; r++) {
    const v = h + r * course;
    ctx.lineWidth = 0.9, (ctx.strokeStyle = alpha(T.night, 0.42));
    ctx.beginPath(), ctx.moveTo(...at(wall, v)), ctx.lineTo(...at(end, v)), ctx.stroke();
    for (let u = wall + (r % 2) * 11 * k; u < end; u += 22 * k) {
      if (R() < 0.3) poly([at(u, v), at(u + 22 * k, v), at(u + 22 * k, v + course), at(u, v + course)], alpha(R() < 0.5 ? "#e0a27a" : T.deep, 0.24));
      ctx.beginPath(), ctx.moveTo(...at(u, v)), ctx.lineTo(...at(u, v + course)), ctx.stroke();
    }
  }
  poly([at(wall, h), at(end, h), at(end, h + 7 * k), at(wall, h + 7 * k)], alpha(T.night, 0.35));
  // coping: lit top, joints, a soft shadow running away from him
  const a = at(0, 0), b = at(end, 0), top = [a, b, add(b, back), add(a, back)];
  poly([a, add(a, back), add(add(a, back), [0, h]), add(a, [0, h])], "#fff0c9", 2.2), poly([a, b, at(end, h), at(0, h)], "#c9d9c8", 2.2), poly(top, "#fbe9c2", 2.2);
  for (let u = 118 * k; u < end; u += 118 * k) poly([at(u, h), at(u, 0), add(at(u, 0), back)], null, 1.1);
  for (let i = 0; i < 90; i++) (ctx.fillStyle = alpha(R() < 0.5 ? T.lake : "#ffffff", 0.35)), ctx.fillRect(...at(R() * end, h * R()), 1.6, 1);
  ctx.save();
  ctx.beginPath(), top.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p))), ctx.clip();
  const s = [[-20, 3], [36, 5], [98, 2], [84, -4], [10, -6]].map(([u, v]) => [x + u * k, y + v * k]);
  poly(s, alpha("#3f8f9a", 0.55));
  ctx.restore();
  // a pot of thyme, because somebody lives here
  const px = x + 150 * k, py = y + 5 * k + 150 * k * slope, q = (l) => l.map(([u, v]) => [px + u * k, py + v * k]);
  poly(q([[-13, -20], [13, -20], [10, 0], [-10, 0]]), "#c77f5c", 2), poly(q([[-13, -20], [-3, -20], [-3, 0], [-10, 0]]), "#eda677"), poly(q([[-15, -26], [15, -26], [15, -19], [-15, -19]]), "#d99069", 2);
  for (const pass of [0, 1, 2]) for (let i = 0; i < 26; i++) {
    const G = rng("thyme" + i), g = [px + (G() - 0.5) * 38 * k, py - (27 + G() * 20) * k], r = (4.4 + G() * 2.5) * k;
    ctx.beginPath(), ctx.arc(g[0] - (pass > 1 ? r * 0.25 : 0), g[1] - (pass > 1 ? r * 0.3 : 0), pass ? r * (pass > 1 ? 0.5 : 1) : r + 1.6, 0, 7);
    ctx.fillStyle = [T.night, mix(T.deep, "#3f8f86", 0.5), "#a9d2a8"][pass], ctx.fill();
  }
}
