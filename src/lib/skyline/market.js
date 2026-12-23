// The farmers market on the plaza by Salesforce Tower.
// Every piece draws at a spot on the pavement, (pen, x, z, options), so that it can be set down anywhere;
// market(areas) fills open ground with them and returns a list for the scene.
import { T, alpha, lerp, mix, prism, rng } from "./core.js";
import { Fig, Kit } from "./band.js";

const TOMATO = "#d4583f", GOLD = "#e9a93c", PLUM = "#7f4263", CREAM = "#f6ecd8", TEAL = "#2f8f88", LEAF = "#5fa37c";
const WOOD = ["#e6b27a", "#bd8a5c", "#6d6056"], PALE = ["#f3d9a0", "#c9a06a", "#77705f"];
const SKIN = ["#f0c3a0", "#c98f69", "#a9704f", "#8a5a44", "#6d463b"], COAT = [TOMATO, GOLD, PLUM, TEAL, CREAM, "#23727e", "#8fd0cb", "#c98f69", "#0f4752"], HAIR = [T.night, "#3b2630", "#8a5d3b", "#d9a04a", "#dfe6e0", "#a84a36"];
const pick = (R, l) => l[Math.floor(R() * l.length)];
const shadow = (K) => K.col("#a9c4b4");

// ---- what is sold: [colours, size, shape] ----
const GOODS = {
  pumpkin: [["#e88a35", "#d9742c", "#f0a548"], 0.21, "gourd"], squash: [["#f0c55e", "#e9a93c", "#7fae78"], 0.16, "gourd"],
  apple: [[TOMATO, "#e0705a", "#b8402f"], 0.12, "ball"], pear: [["#c8d27a", "#a9c06a"], 0.12, "ball"], plum: [[PLUM, "#93537a", "#5f3350"], 0.11, "ball"], orange: [["#f2a344", "#f6bb62"], 0.12, "ball"],
  greens: [["#5fa37c", "#3f8a68", "#a7d3a0"], 0.17, "leaf"], beet: [["#a83f5f", "#7f4263"], 0.12, "leafy"], carrot: [["#e88a35", "#f0a548"], 0.11, "leafy"],
  bread: [["#d99a56", "#c07f42", "#ecbc7c"], 0.17, "loaf"], flowers: [[TOMATO, GOLD, "#f6ecd8", "#d58ca0", PLUM, "#f2c14e"], 0.13, "bloom"], honey: [["#e9a93c", "#d98f2a"], 0.1, "jar"], egg: [["#fff6e0", "#ecd4b4"], 0.08, "ball"],
};
/** One piece of fruit, one loaf, one flower. */
function ware(K, name, u, v, w, R) {
  const [colors, r0, shape] = GOODS[name], r = r0 * 1.18, c = pick(R, colors), light = mix(c, "#fff3d6", 0.45);
  if (shape === "loaf") return K.ball(u, v, w, r, c, 0.5, 0.55), K.line([[u - 0.07, v + 0.03, w], [u + 0.07, v + 0.03, w]], 0.7, K.col(light));
  if (shape === "jar") return K.ball(u, v, w, r, c, 0.5, 1.1), K.ball(u, v + 0.1, w, r * 0.7, CREAM, 0, 0.5);
  if (shape === "leaf") { for (const d of [-0.08, 0.08, 0]) K.ball(u + d, v + (d ? 0 : 0.07), w, r * 0.7, pick(R, colors), 0); return; }
  if (shape === "leafy") return K.line([[u, v, w], [u - 0.03, v + 0.24, w]], 1.6, K.col(LEAF)), K.ball(u, v, w, r, c, 0);
  if (shape === "bloom") return K.ball(u, v, w, r, c, 0), K.ball(u, v, w, r * 0.35, c === GOLD ? "#7a5424" : GOLD, 0);
  K.ball(u, v, w, r, c, shape === "gourd" ? 0.7 : 0.35, shape === "gourd" ? 0.8 : 1), K.ball(u - r * 0.3, v + r * 0.3, w, r * 0.32, light, 0);
  if (shape === "gourd") K.line([[u, v + r * 0.6, w], [u + 0.03, v + r * 1.15, w]], 1.3, K.col("#3f6f52"));
}
/** A wooden crate, heaped. */
function crate(K, u, w, v, name, R, wide = 0.7, deep = 0.5, h = 0.28) {
  K.box(u - wide / 2, u + wide / 2, w - deep / 2, w + deep / 2, v, v + h, WOOD, { line: 0.7, top: "#6d5a48", side: (f) => K.line([f(0, 0.5), f(1, 0.5)], 0.6, alpha(K.ink, 0.6)) });
  const r = GOODS[name][1], nu = Math.max(2, Math.round(wide / (r * 1.75))), nw = Math.max(2, Math.round(deep / (r * 1.9)));
  for (let j = nw - 1; j >= 0; j--) for (let i = 0; i < nu; i++) ware(K, name, u - wide / 2 + ((i + 0.5 + (j % 2 ? 0.2 : -0.1)) / nu) * wide, v + h + r * 0.4 + 0.05 * Math.sin(i * 2 + j), w - deep / 2 + ((j + 0.5) / nw) * deep, R);
}

const STOCK = { pumpkins: ["pumpkin", "squash", "pumpkin", "squash"], fruit: ["apple", "pear", "plum", "orange"], greens: ["greens", "carrot", "greens", "beet"], flowers: ["flowers", "flowers", "flowers", "flowers"], bread: ["bread", "bread", "bread", "honey"], orchard: ["apple", "apple", "pear", "apple"], honey: ["honey", "egg", "honey", "bread"] };
export const KINDS = Object.keys(STOCK);

/** A stall. kind: one of KINDS; color of the awning; plain: no stripes. */
export function stall(pen, x, z, { kind = "fruit", color = TOMATO, plain = false, turn = 0, size = 1 } = {}) {
  const K = new Kit(pen, x, 0, z, { turn, size }), R = rng(`stall${x.toFixed(1)}${z.toFixed(1)}`), stock = STOCK[kind], H = 1.75;
  K.shade([[-H, -0.9], [H, -0.9], [H, 1.1], [-H, 1.1]], 2, shadow(K));
  for (const u of [-H + 0.08, H - 0.08]) K.line([[u, 0, 1.05], [u, 2.95, 1.05]], 1.6);
  // boxes waiting behind, then who sells
  crate(K, H - 0.6, 0.8, 0, stock[2], R, 0.7, 0.45);
  seller(pen, ...K.out(-0.3 + R() * 0.8, 0.25), { size, seed: R() });
  // the table, stepped towards us so that all of it shows
  const cloth = plain ? color : CREAM;
  K.box(-H + 0.1, H - 0.1, -1.0, -0.25, 0, 0.95, WOOD, { line: 0.9, side: (f, t, side) => { if (side === "front") { K.poly([f(0, 0.35), f(1, 0.35), f(1, 1), f(0, 1)], cloth, 0.7); for (let i = 1; i < 6; i++) K.line([f(i / 6, 0.35), f(i / 6, 0.95)], 0.6, alpha(K.ink, 0.25)); } } });
  if (kind === "flowers") for (let j = 1; j >= 0; j--) for (let i = 0; i < 6; i++) bucket(K, -1.35 + i * 0.54, 0.95 + j * 0.12, -0.8 + j * 0.35, R);
  else for (let i = 0; i < 4; i++) crate(K, -1.23 + i * 0.82, -0.62, 0.95, stock[i], R, 0.74, 0.62, 0.14);
  crate(K, -H + 0.35, -1.4, 0, stock[1], R, 0.75, 0.5), kind === "flowers" ? bucket(K, 0.7, 0, -1.4, R, 1.3) : crate(K, H - 0.75, -1.4, 0, stock[0], R, 0.75, 0.5);
  // awning: high behind, low in front, with a scalloped edge
  for (const u of [-H + 0.08, H - 0.08]) K.line([[u, 0, -0.85], [u, 2.3, -0.85]], 1.6);
  const n = 9, at = (i, j) => [lerp(-H - 0.12, H + 0.12, i / n), lerp(2.35, 3.05, j), lerp(-1.05, 1.15, j)];
  for (let i = 0; i < n; i++) {
    const c = plain || i % 2 === 0 ? color : CREAM;
    K.poly([at(i, 0), at(i + 1, 0), at(i + 1, 1), at(i, 1)], c, 0);
    const [a, v, w] = at(i, 0), b = at(i + 1, 0)[0];
    K.poly([[a, v, w], [a, v - 0.24, w], [a + (b - a) * 0.25, v - 0.34, w], [a + (b - a) * 0.75, v - 0.34, w], [b, v - 0.24, w], [b, v, w]], mix(c, T.deep, 0.16), 0.5);
  }
  if (plain) for (const t of [0.33, 0.66]) K.line([at(n * t, 0), at(n * t, 1)], 0.6, alpha(K.ink, 0.35));
  K.line([at(0, 0), at(n, 0), at(n, 1), at(0, 1), at(0, 0)], 1);
}
/** A zinc bucket of cut flowers. */
export function bucket(K, u, v, w, R, k = 1) {
  K.poly([[u - 0.13 * k, v, w], [u + 0.13 * k, v, w], [u + 0.18 * k, v + 0.34 * k, w], [u - 0.18 * k, v + 0.34 * k, w]], "#a9c9c9", 0.7);
  for (let i = 0; i < 4; i++) K.ball(u + (i - 1.5) * 0.1 * k, v + 0.42 * k, w, 0.1 * k, i % 2 ? LEAF : "#3f8a68", 0);
  const c = pick(R, GOODS.flowers[0]);
  for (let i = 0; i < 8; i++) { const a = i * 2.4, q = 0.065 * Math.sqrt(i) * k; K.ball(u + q * Math.cos(a) * 1.2, v + 0.56 * k + q * Math.sin(a), w, 0.085 * k, i % 4 === 3 ? CREAM : c, 0); }
}
/** A flower seller's cart, two big wheels under a round parasol. */
export function flowerCart(pen, x, z, { turn = 0, size = 1 } = {}) {
  const K = new Kit(pen, x, 0, z, { turn, size }), R = rng(`cart${x}`), { ctx } = pen;
  K.shade([[-1.3, -0.6], [1.3, -0.6], [1.3, 0.6], [-1.3, 0.6]], 1.4, shadow(K));
  K.line([[0, 0.8, 0.1], [0, 3, 0.1]], 2);
  K.line([[1.2, 0.75, -0.3], [2, 0.95, -0.3], [2, 0.95, 0.3], [1.2, 0.75, 0.3]], 1.8);
  K.box(-1.3, 1.3, -0.55, 0.55, 0.55, 0.85, [TEAL, "#23727e", "#174d5a"], { line: 0.9, top: "#6d5a48" });
  for (let j = 2; j >= 0; j--) for (let i = 0; i < 5; i++) bucket(K, -1.05 + i * 0.52, 0.85 + j * 0.17, -0.4 + j * 0.34, R);
  for (const u of [-0.75, 0.75]) {
    const c = K.p(u, 0.45, -0.62), r = K.s * 0.45;
    ctx.beginPath(), ctx.arc(c[0], c[1], r, 0, 7), (ctx.strokeStyle = K.ink), (ctx.lineWidth = K.s * 0.13), ctx.stroke(), (ctx.strokeStyle = K.col(TOMATO)), (ctx.lineWidth = K.s * 0.06), ctx.stroke();
    for (let i = 0; i < 4; i++) { const a = i * 0.785; pen.line([[c[0] - r * Math.cos(a), c[1] - r * Math.sin(a)], [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]], 0.7, K.ink); }
  }
  parasol(K, 0, 2.55, 0.1, 1.55, PLUM);
}
function parasol(K, u, v, w, r, color) {
  const n = 10, rim = (i) => { const a = (i / n) * 6.2832 + 0.2; return [u + r * Math.cos(a), v, w + r * Math.sin(a)]; }, top = [u, v + r * 0.42, w];
  for (const i of Array.from({ length: n }, (_, i) => i).sort((a, b) => rim(b + 0.5)[2] - rim(a + 0.5)[2])) K.poly([rim(i), rim(i + 1), top], mix(i % 2 ? CREAM : color, T.deep, rim(i + 0.5)[0] > u ? 0.14 : 0), 0.7);
  K.ball(...top, 0.07, GOLD, 0.6);
}
/** An old farm truck, side on, still half full of pumpkins. */
export function truck(pen, x, z, { turn = 0, size = 1, color = TOMATO } = {}) {
  const K = new Kit(pen, x, 0, z, { turn, size }), R = rng("truck"), { ctx } = pen, body = [color, mix(color, T.deep, 0.28), mix(color, T.deep, 0.5)], a = -0.9, b = 0.9;
  K.shade([[-2.7, a], [2.7, a], [2.7, b], [-2.7, b]], 1.4, shadow(K));
  // load bed with slatted sides
  K.box(-2.7, 0.35, a, b, 0.55, 0.95, body, { top: "#8a6a4c" });
  for (const v of [1.12, 1.36]) K.line([[-2.65, v, b], [0.3, v, b]], K.s * 0.13, K.col("#a97c50"));
  for (let j = 3; j >= 0; j--) for (let i = 0; i < 7; i++) if (i + j < 9) ware(K, "pumpkin", -2.4 + i * 0.4 + (j % 2) * 0.15, 1.15 + 0.12 * Math.sin(i + j), -0.6 + j * 0.4, R);
  for (const v of [1.12, 1.36]) K.line([[-2.68, v, a], [0.33, v, a]], K.s * 0.13 + 1), K.line([[-2.68, v, a], [0.33, v, a]], K.s * 0.13, K.col("#d9a566"));
  for (const u of [-2.65, -1.65, -0.65, 0.3]) K.line([[u, 0.9, a], [u, 1.5, a]], 1.5);
  // cab and bonnet: one outline, pushed back
  const side = [[0.4, 0.55], [2.65, 0.55], [2.7, 0.98], [2.55, 1.16], [1.62, 1.26], [1.4, 1.98], [1.22, 2.1], [0.55, 2.1], [0.4, 1.95]];
  for (const [i, c] of [[2, body[1]], [3, body[0]], [4, "#4f9aa6"], [5, body[0]], [6, mix(color, CREAM, 0.35)]]) { const [p, q] = [side[i], side[i + 1]]; K.poly([[...p, a], [...q, a], [...q, b], [...p, b]], c, 0.9); }
  K.poly(side.map((p) => [...p, a]), color, 1.2);
  K.poly([[0.62, 1.3, a], [1.42, 1.3, a], [1.24, 1.92, a], [0.62, 1.92, a]], "#bfe4e3", 0.8), K.line([[0.75, 1.4, a], [1.05, 1.85, a]], 1, K.col("#f4fbf6"));
  K.line([[1.5, 1.22, a], [1.5, 0.62, a]], 0.8), K.line([[0.7, 1.1, a], [0.9, 1.1, a]], 1.4, K.col(CREAM)), K.line([[0.4, 0.8, a], [2.68, 0.84, a]], 1.2, K.col(CREAM));
  K.ball(2.66, 0.92, a + 0.12, 0.13, "#ffe9b0", 0.8);
  for (const u of [-1.75, 1.95]) for (const [r, c] of [[0.46, T.night], [0.25, CREAM], [0.1, TOMATO]]) { const q = K.p(u, 0.44, a - 0.03); ctx.beginPath(), ctx.arc(q[0], q[1], r * K.s, 0, 7), (ctx.fillStyle = K.col(c)), ctx.fill(); }
}
/** Crates stacked beside a stall. */
export function crates(pen, x, z, { turn = 0, size = 1, goods = ["apple", "greens", "carrot"] } = {}) {
  const K = new Kit(pen, x, 0, z, { turn, size }), R = rng(`c${x}`);
  K.shade([[-0.75, -0.3], [0.75, -0.3], [0.75, 0.3], [-0.75, 0.3]], 0.6, shadow(K));
  crate(K, -0.38, 0.1, 0, goods[1], R), crate(K, 0.4, 0.05, 0, goods[2], R), crate(K, -0.3, 0.1, 0.3, goods[0], R), crate(K, 0.1, -0.55, 0, goods[0], R);
}
/** Pumpkins and straw bales in a heap. */
export function harvest(pen, x, z, { size = 1 } = {}) {
  const K = new Kit(pen, x, 0, z, { size }), R = rng(`h${x}`), straw = ["#f0cd82", "#d6a95c", "#8c8058"];
  K.shade([[-0.9, -0.2], [0.9, -0.2], [0.9, 0.5], [-0.9, 0.5]], 0.6, shadow(K));
  for (const [u, v] of [[-0.45, 0], [0.45, 0], [0, 0.42]]) K.box(u - 0.43, u + 0.43, 0, 0.5, v, v + 0.42, straw, { line: 0.8, side: (f) => { for (const t of [0.3, 0.7]) K.line([f(t, 0), f(t, 1)], 0.7, K.col("#8a5d3b")); } });
  for (const [u, v, w] of [[0, 0.98, 0.2], [-0.85, 0.16, -0.25], [-0.4, 0.16, -0.35], [0.15, 0.16, -0.3], [0.65, 0.16, -0.35], [0.95, 0.16, 0]]) ware(K, R() < 0.75 ? "pumpkin" : "squash", u, v, w, R);
}

// ---- people. Life size; no faces at this distance ----
function folk(f, R, { coat = pick(R, COAT), stride = 0.16, dress = R() < 0.3, hat = R() < 0.25 } = {}) {
  const skin = pick(R, SKIN), legs = pick(R, [T.night, "#23727e", "#5a4a4a"]);
  if (dress) f.limb([[-0.06, 0.5], [-stride * 0.7, 0.06]], 0.1, skin, 0), f.limb([[0.06, 0.5], [stride * 0.7, 0.06]], 0.1, skin, 0), f.poly([[-0.15, 1.42], [0.15, 1.42], [0.3, 0.48], [-0.3, 0.48]], coat);
  else f.limb([[0.05, 0.85], [stride, 0.06]], 0.15, legs, 0), f.limb([[-0.05, 0.85], [-stride, 0.06]], 0.15, legs, 0), f.poly([[-0.2, 1.43], [0.2, 1.43], [0.2, 0.76], [-0.2, 0.76]], coat);
  f.ball([0.02, 1.62], 0.145, skin, 0.9);
  const hair = pick(R, HAIR);
  if (hat) f.poly([[-0.26, 1.68], [0.3, 1.68], [0.15, 1.74], [0.12, 1.86], [-0.1, 1.86], [-0.12, 1.74]], "#f0cd82", 0.9);
  else f.poly([[-0.15, 1.6], [-0.15, 1.72], [-0.04, 1.8], [0.1, 1.78], [0.17, 1.68], [0.02, 1.7], [-0.06, 1.62]], hair, 0.8);
  return { skin, coat };
}
function seller(pen, x, z, { size = 1, seed = 0 } = {}) {
  const f = new Fig(pen, x, 0, z, { size }), R = rng(`s${seed}`), { skin, coat } = folk(f, R, { dress: false, hat: R() < 0.6 });
  f.poly([[-0.13, 1.3], [0.13, 1.3], [0.17, 0.7], [-0.17, 0.7]], CREAM, 0.7);
  f.limb([[0.2, 1.36], [0.42, 1.12], [0.5, 1.34]], 0.1, coat, 0), f.ball([0.52, 1.38], 0.06, skin, 0.7), f.limb([[-0.2, 1.36], [-0.34, 1.05]], 0.1, coat, 0);
}
/** kind: tote | basket | bouquet | shoulders | child | dog | point */
export function shopper(pen, x, z, { kind = "tote", flip = 1, size = 1 } = {}) {
  const R = rng(`${kind}${x.toFixed(2)}${z.toFixed(2)}`), K = new Kit(pen, x, 0, z, { size }), f = new Fig(pen, x, 0, z, { size, flip });
  K.shade([[-0.18, -0.08], [0.18, -0.08], [0.18, 0.08], [-0.18, 0.08]], 1.5, shadow(K));
  const { skin, coat } = folk(f, R, kind === "shoulders" ? { dress: false, hat: false, stride: 0.2 } : {}), arm = (...l) => (f.limb(l, 0.1, coat, 0), f.ball(l.at(-1), 0.055, skin, 0.6));
  if (kind === "tote") arm([0.19, 1.36], [0.28, 1.05], [0.3, 0.8]), f.poly([[0.16, 0.72], [0.46, 0.72], [0.43, 0.32], [0.19, 0.32]], pick(R, [CREAM, GOLD, "#8fd0cb"])), f.ball([0.24, 0.78], 0.09, LEAF, 0), f.ball([0.37, 0.77], 0.08, "#3f8a68", 0), f.line([[0.2, 0.72], [0.3, 0.86], [0.42, 0.72]], 0.03);
  if (kind === "basket") arm([0.19, 1.36], [0.36, 1.08], [0.18, 0.98]), f.poly([[0.12, 0.98], [0.56, 0.98], [0.5, 0.74], [0.18, 0.74]], "#c08a50"), [TOMATO, GOLD, TOMATO, PLUM].forEach((c, i) => f.ball([0.2 + i * 0.1, 1.02], 0.07, c, 0));
  if (kind === "bouquet") arm([0.19, 1.36], [0.36, 1.12], [0.24, 1.16]), f.poly([[0.2, 1.05], [0.3, 1.05], [0.44, 1.36], [0.1, 1.36]], CREAM, 0.7), [TOMATO, GOLD, "#d58ca0", CREAM, PLUM].forEach((c, i) => f.ball([0.12 + (i % 3) * 0.13, 1.42 + (i > 2 ? 0.1 : 0)], 0.075, c, 0));
  if (kind === "point") arm([0.19, 1.36], [0.42, 1.3], [0.66, 1.42]), arm([-0.19, 1.36], [-0.3, 1.08], [-0.2, 0.92]);
  if (kind === "shoulders") {
    const c = pick(R, [TOMATO, GOLD, "#8fd0cb"]), k = pick(R, SKIN);
    f.poly([[-0.13, 2.2], [0.15, 2.2], [0.16, 1.78], [-0.14, 1.78]], c), f.limb([[-0.1, 1.82], [-0.13, 1.42]], 0.09, "#23727e", 0), f.limb([[0.12, 1.82], [0.15, 1.42]], 0.09, "#23727e", 0);
    f.limb([[-0.12, 2.14], [-0.32, 2.38]], 0.075, c, 0), f.limb([[0.14, 2.14], [0.34, 2.38]], 0.075, c, 0), f.ball([0.01, 2.34], 0.125, k, 0.9), f.poly([[-0.12, 2.36], [-0.05, 2.49], [0.08, 2.49], [0.14, 2.36], [0, 2.41]], pick(R, HAIR), 0.7);
    arm([-0.19, 1.36], [-0.34, 1.3], [-0.15, 1.5]), arm([0.19, 1.36], [0.36, 1.3], [0.17, 1.5]);
  }
  if (kind === "child") {
    const c = pick(R, [TOMATO, GOLD, PLUM]);
    arm([0.19, 1.36], [0.32, 1.05], [0.36, 0.82]), f.limb([[0.5, 0.4], [0.44, 0.05]], 0.09, T.night, 0), f.limb([[0.56, 0.4], [0.64, 0.05]], 0.09, T.night, 0), f.poly([[0.4, 0.8], [0.66, 0.8], [0.68, 0.36], [0.38, 0.36]], c), f.ball([0.53, 0.95], 0.12, pick(R, SKIN), 0.9), f.poly([[0.4, 0.97], [0.46, 1.09], [0.6, 1.09], [0.66, 0.97], [0.53, 1.02]], pick(R, HAIR), 0.7), f.ball([0.76, 0.55], 0.1, "#e88a35", 0.7);
  }
  if (kind === "dog") {
    const c = pick(R, ["#c98f56", CREAM, "#5a4640"]);
    arm([0.19, 1.36], [0.32, 1.08], [0.4, 0.9]), f.line([[0.4, 0.9], [0.72, 0.62], [1.12, 0.52]], 0.03, TOMATO);
    for (const u of [0.72, 0.82, 1.06, 1.14]) f.limb([[u, 0.35], [u, 0.05]], 0.06, c, 0);
    f.limb([[0.74, 0.4], [1.1, 0.42]], 0.2, c, 0), f.limb([[1.14, 0.46], [1.22, 0.62], [1.34, 0.6]], 0.13, c, 0), f.limb([[0.68, 0.45], [0.56, 0.62]], 0.055, c, 0), f.poly([[1.14, 0.72], [1.2, 0.58], [1.1, 0.54]], mix(c, T.deep, 0.5), 0.6);
  }
}
/** Bulbs strung between posts: list of [x, z]. */
export function lights(pen, posts, { h = 4.4 } = {}) {
  const { cam, ctx } = pen, ink = pen.at(T.night, cam.p(posts[0][0], 0, posts[0][1])[2]);
  for (const [x, z] of posts) pen.line([cam.p(x, 0, z), cam.p(x, h, z)], 1.5, ink);
  posts.slice(1).forEach(([x1, z1], i) => {
    const [x0, z0] = posts[i], n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.95), at = (t) => cam.p(lerp(x0, x1, t), h - 1.1 * 4 * t * (1 - t) * Math.min(1, n / 12), lerp(z0, z1, t));
    pen.line(Array.from({ length: n * 2 + 1 }, (_, j) => at(j / n / 2)), 0.9, ink);
    for (let j = 1; j < n; j++) {
      const [a, b, Z] = at(j / n), s = cam.f / Z;
      for (const [r, c] of [[0.36, alpha("#ffe2a0", 0.35)], [0.17, "#c98a3c"], [0.13, "#fff0c4"]]) ctx.beginPath(), ctx.arc(a, b + s * 0.12, r * s, 0, 7), (ctx.fillStyle = c), ctx.fill();
      const m = Math.max(1.1, s * 0.13); // so that a phone keeps them too
      pen.lights.push({ q: [[-m, -m], [m, -m], [m, m], [-m, m]].map(([u, v]) => [+(a + u).toFixed(1), +(b + s * 0.12 + v).toFixed(1)]), color: "#fff0c4", bulb: true });
    }
  });
}

const AWNINGS = [[TOMATO], [TEAL], [GOLD], [PLUM, true], ["#4f9aa6"], [CREAM, true], ["#c9704f"]], CROWD = ["tote", "child", "basket", "dog", "bouquet", "point", "shoulders", "tote", "basket"];
/** Fill open ground, [x0, x1, z0, z1] each, with rows of stalls and people between them. Returns items for the scene's list. */
export function market(areas, { step = 4.5, row = 6.6 } = {}) {
  const R = rng("market"), out = [];
  const add = (x, z, r, draw, d = r) => out.push({ name: "market", box: [x - r, x + r, z - d, z + d], parts: [{ ...prism([[x - r, z - d], [x + r, z - d], [x + r, z + d], [x - r, z + d]], 0, 1.4), draw }] });
  let n = 0, who = 0;
  areas.forEach(([x0, x1, z0, z1], a) => {
    const w = x1 - x0, cols = Math.max(1, Math.floor((w + 0.8) / step)), rows = Math.max(1, Math.floor((z1 - z0 + 2) / row)), wide = cols >= 4;
    for (let j = 0; j < rows; j++) {
      const z = z1 - 1.6 - j * row, aisle = wide && j > 0 && j < rows - 1 ? cols >> 1 : -1;
      for (let i = 0; i < cols; i++) {
        const x = lerp(x0, x1, (i + 0.5) / cols), last = i === cols - 1;
        // one place stays open: straw, crates, and room to stand about
        if (i === aisle) { add(x - 0.6, z + 0.8, 0.9, (pen) => harvest(pen, x - 0.6, z + 0.8)), add(x + 1.2, z - 0.7, 0.7, (pen) => crates(pen, x + 1.2, z - 0.7, { turn: 0.3 })), n++; continue; }
        // in the front row the farm truck takes two places and the flower cart one, so that nothing hides them
        if (j === rows - 1 && wide && i >= cols - 3) {
          if (i === cols - 3) add(x, z, 1.4, (pen) => flowerCart(pen, x, z));
          if (last) { const m = x - w / cols / 2 + 0.4, h = m - 1.2; add(m, z + 0.4, 1.6, (pen) => truck(pen, m, z + 0.4)), add(h, z - 1.7, 0.9, (pen) => harvest(pen, h, z - 1.7)); }
          continue;
        }
        if (j === rows - 1 && last && areas.length === 1) { add(x, z, 1.4, (pen) => flowerCart(pen, x, z)); continue; }
        const [color, plain] = AWNINGS[(n * 3) % AWNINGS.length], kind = KINDS[(n * 2 + a) % KINDS.length];
        // nobody lines up a market with a ruler
        const p = x + (R() - 0.5) * 0.7, q = z + (R() - 0.5) * 1.3, turn = (n % 2 ? 1 : -1) * (0.08 + R() * 0.17);
        n++, add(p, q, 1.6, (pen) => stall(pen, p, q, { kind, color, plain, turn }), 1.2);
      }
      // shoppers in the aisle in front of each row
      for (let i = 0; i < Math.round(w / 1.6); i++) {
        const x = x0 + 0.6 + (i + R() * 0.7) * 1.6, q = z - 2.3 - R() * 2.4, kind = CROWD[who++ % CROWD.length], flip = R() < 0.5 ? -1 : 1;
        if (x < x1 && q > z0 - 0.5) add(x, q, 0.3, (pen) => shopper(pen, x, q, { kind, flip }));
      }
    }
    if (wide || areas.length === 1) {
      const f = z0 + 0.6, b = z1 - 0.2, posts = [[x0, b], [(x0 + x1) / 2, f + 3.5], [x1, b]];
      add((x0 + x1) / 2, f + 1, 0.3, (pen) => lights(pen, posts));
    }
  });
  return out;
}
const sheet = (x, z) => { const parts = market([[x - 11, x + 11, z - 9, z + 10]]).sort((a, b) => b.box[2] - a.box[2]).flatMap((i) => i.parts); return { name: "market", box: [x - 11, x + 11, z - 9, z + 10], parts }; };
export const studies = { market: [sheet, 170, 22] };
