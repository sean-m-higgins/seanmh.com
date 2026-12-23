// The buildings between the landmarks: every one gets its own massing, facade and roof.
import { MAT, T, clamp, lerp, mix, rng } from "./core.js";
import { box, chamfer, dome, drum, mast, part, ring, roofKit, spireRoof, tank } from "./massing.js";

const pick = (R, l) => l[Math.floor(R() * l.length)];
const weigh = (R, o) => {
  const e = Object.entries(o), sum = e.reduce((s, [, w]) => s + w, 0);
  let k = R() * sum;
  for (const [n, w] of e) if ((k -= w) <= 0) return n;
  return e[0][0];
};
const deco = (x, z, y, r, draw) => part(box(x - r, x + r, z - r, z + r), y, y + 1, "stone", {}, { draw });

/** Shift a material a little so no two neighbours are quite the same colour. */
function tint(R, name) {
  const to = pick(R, [T.ice, T.aqua, T.lagoon, T.cream, T.mist]), k = R() * 0.22;
  return MAT[name].map((c, i) => mix(c, to, k * (i === 2 ? 0.35 : 1)));
}

const OLD = { punched: 4, chicago: 3, piers: 3 };
const NEW = { mies: 2.4, curtain: 3, ribbon: 2.2, egg: 1.6, balcony: 2.6, piers: 1.4 };

function facade(R, type, h) {
  const s = { type, fh: 3.3 + R() * 0.9, lit: 0.025 + R() * 0.06 };
  if (type === "punched") Object.assign(s, { bay: 3 + R() * 2.4, per: R() < 0.35 ? 2 : 1, ww: 0.36 + R() * 0.24, belt: 1 + Math.floor(R() * 3) });
  if (type === "chicago") s.bay = 5.4 + R() * 2;
  if (type === "piers") Object.assign(s, { bay: 2.4 + R() * 2.2, pw: 0.34 + R() * 0.24 });
  if (type === "mies") s.bay = 1.4 + R() * 1.6;
  if (type === "curtain") s.bay = 1.8 + R() * 2.6;
  if (type === "ribbon") Object.assign(s, { bay: 2.2 + R() * 3, solid: 0.34 + R() * 0.24 });
  if (type === "egg") Object.assign(s, { bay: 2.8 + R() * 2.4 });
  if (type === "balcony") Object.assign(s, { fh: 2.9 + R() * 0.3, bay: 5 + R() * 4 });
  if (type === "loft") Object.assign(s, { fh: 4.2 + R(), bay: 4.8 + R() * 2.4, arch: R() < 0.5 });
  if (h > 20 && type !== "loft") s.base = 5 + R() * 5;
  return s;
}

/** One building on a lot. zone: "loft" | "loop" | "tower". look overrides { type, mat, spec, roof }. */
export function building(seed, x0, x1, z0, z1, h, zone, eye, look = {}) {
  const R = rng(seed), parts = [], w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const old = zone === "loft" ? true : R() < (h < 110 ? 0.62 : 0.24);
  const low = h < eye - 3;
  const crownY = (y, bx) => {
    if (look.roof) return parts.push(deco(cx, cz, y, 1, (pen) => !pen.cam.mirror && look.roof(pen, { x0: bx[0], x1: bx[1], z0: bx[2], z1: bx[3], y })));
    if (y < eye - 3) {
      const wet = zone === "loft" ? R() < 0.5 : undefined;
      return parts.push(deco((bx[0] + bx[1]) / 2, (bx[2] + bx[3]) / 2, y, 4, (pen) => roofKit(pen, bx[0], bx[1], bx[2], bx[3], y, rng(seed + "roof"), { tank: wet })));
    }
    // seen from below only what is tall shows over the parapet
    const mx = (bx[0] + bx[1]) / 2, mz = (bx[2] + bx[3]) / 2, W = bx[1] - bx[0], k = R();
    if (k < 0.55) parts.push(part(box(mx - W * (0.18 + R() * 0.16), mx + W * (0.12 + R() * 0.22), mz - 5, mz + 6), y, y + 3.5 + R() * 5, "stone", { type: pick(R, ["ribbon", "none"]), fh: 1.6 }));
    if (old && k > 0.4 && k < 0.8) parts.push(deco(mx + W * (R() - 0.5) * 0.5, mz, y, 3, (pen) => !pen.simple && tank(pen, mx + W * 0.22, mz - 3, y, 1)));
    if (!old && k > 0.9) parts.push(deco(mx, mz, y, 1, (pen) => mast(pen, mx + W * 0.1, mz, y, y + 10 + 22 * k, 0.35)));
  };

  if (zone === "loft") {
    const type = look.type ?? weigh(R, { loft: 5, punched: 3, chicago: 1.4, garage: 0.6 }), mat = tint(R, look.mat ?? weigh(R, { brick: 3.4, tan: 1.6, stone: 2, lime: 2, aqua: 1.4 }));
    const s = { ...facade(R, type, h), ...look.spec, brick: true, cornice: R() < 0.7 ? 0.6 + R() * 0.6 : 0, cap: 1.4 + R(), base: h > 14 ? 5 : 0, arcade: R() < 0.3 };
    parts.push(part(box(x0, x1, z0, z1), 0, h, mat, s, { side: R() < 0.36 ? { type: "blank", brick: true, extra: escape(R) } : s }));
    if (!look.roof && R() < 0.3 && h > 18) parts.push(part(box(lerp(x0, x1, 0.12), lerp(x0, x1, 0.6), lerp(z0, z1, 0.3), z1 - 1), h, h + 4.5, mat, { type: "loft", fh: 4, bay: 5 }, { noRoof: false }));
    else crownY(h, [x0, x1, z0, z1]);
    return { name: "loft", parts, box: [x0, x1, z0, z1] };
  }

  const type = look.type ?? weigh(R, old ? OLD : NEW);
  const mat = tint(R, look.mat ?? (old ? weigh(R, { lime: 3.2, stone: 3, terra: 1.6, brick: h < 90 ? 1.5 : 0.5, tan: 1.4 }) : weigh(R, { glass: 3.4, aqua: 2.6, stone: 2, steel: 2, black: 1.3, terra: 0.8 })));
  const s = facade(R, type, h);
  if (old) Object.assign(s, { cornice: h < 100 ? 0.8 + R() * 0.7 : 0.6, cap: 2 + R() * 3, arcade: R() < 0.5, belts: R() < 0.4 ? [0.82 + R() * 0.1] : undefined, quoins: R() < 0.25 });

  Object.assign(s, look.spec);

  const m = R();
  if (old && h > 62) {
    // Deco: each step back is a zoning-law setback
    const n = 2 + Math.floor(R() * 3);
    let bx = [x0, x1, z0, z1], y = 0;
    for (let i = 0; i < n; i++) {
      const y1 = i === n - 1 ? h : lerp(y, h, 0.42 + R() * 0.22), P = i && R() < 0.4 ? chamfer(...bx, 2.2) : box(...bx);
      parts.push(part(P, y, y1, mat, { ...s, base: i ? 0 : s.base, cornice: i === n - 1 ? s.cornice : 0.4, belts: undefined, seed: i }));
      y = y1;
      const k = 0.09 + R() * 0.07, W = bx[1] - bx[0], D = bx[3] - bx[2];
      if (i < n - 1) bx = [bx[0] + W * k, bx[1] - W * k, bx[2] + D * k, bx[3] - D * k];
    }
    const mx = (bx[0] + bx[1]) / 2, mz = (bx[2] + bx[3]) / 2, r = Math.min(bx[1] - bx[0], bx[3] - bx[2]) / 2, k = R(), roofMat = pick(R, ["aqua", "gold", "steel", "aqua", "brick"]);
    if (k < 0.3) parts.push(deco(mx, mz, h, r, (pen) => (spireRoof(pen, box(...bx), h, h + r * (0.7 + k * 2), roofMat, { k: k < 0.12 ? 0.4 : 0.04 }), k > 0.15 && mast(pen, mx, mz, h + r, h + r * 2, 0.3))));
    else if (k < 0.45) parts.push(deco(mx, mz, h, r, (pen) => (drum(pen, mx, mz, r * 0.6, h, h + 6, "terra"), dome(pen, mx, mz, h + 6, r * 0.6, roofMat), mast(pen, mx, mz, h + 6 + r * 0.6, h + 13 + r * 0.6, 0.25))));
    else if (k < 0.6) parts.push(part(ring(mx, mz, r * 0.6, 8, 0.39), h, h + 8, mat, { type: "piers", bay: 3, fh: 6, lit: 0.4 }), deco(mx, mz, h + 8, r, (pen) => spireRoof(pen, ring(mx, mz, r * 0.6, 8, 0.39), h + 8, h + 15, roofMat)));
    else crownY(h, bx);
  } else if (!old && h > 70 && m < 0.34) {
    // podium and tower
    const p = 14 + R() * 16, k = 0.08 + R() * 0.1, bx = [x0 + w * k, x1 - w * k, z0 + d * k, z1 - d * k];
    parts.push(part(box(x0, x1, z0, z1), 0, p, tint(R, "stone"), facade(R, pick(R, ["garage", "ribbon", "piers"]), p)));
    parts.push(part(box(...bx), p, h, mat, { ...s, base: 0 }));
    crownY(h, bx);
  } else if (!old && h > 70 && m < 0.6) {
    // two offset slabs
    const k = 0.4 + R() * 0.2, a = lerp(x0, x1, k), left = R() < 0.5, h2 = h * (0.78 + R() * 0.12), two = R() < 0.5 ? mat : tint(R, "aqua");
    const A = part(box(x0, a, z0 + (left ? 0 : 5), z1), 0, left ? h : h2, left ? mat : two, s), B = part(box(a, x1, z0 + (left ? 5 : 0), z1), 0, left ? h2 : h, left ? two : mat, s);
    A.wide = B.wide = true;
    parts.push(...(left ? [B, A] : [A, B]));
    crownY(h, left ? [x0, a, z0, z1] : [a, x1, z0, z1]);
  } else {
    const c = !old && R() < 0.22 ? chamfer(x0, x1, z0, z1, Math.min(w, d) * 0.16) : box(x0, x1, z0, z1);
    parts.push(part(c, 0, h, mat, s, { side: old && h < 70 && R() < 0.35 ? { type: "blank", brick: true, extra: escape(R) } : undefined }));
    crownY(h, [x0, x1, z0, z1]);
  }
  return { name: low ? "low" : zone, parts, box: [x0, x1, z0, z1] };
}

/** Iron fire escape: landings, ladders, shadow. */
function escape(R) {
  const at = 0.2 + R() * 0.4, on = R() < 0.7;
  return (F) => {
    if (!on || F.ppm < 3 || F.w < 9 || F.h < 14) return;
    const u0 = F.w * at, u1 = u0 + 4.2, { pal } = F, w = clamp(F.ppm * 0.1, 0.6, 1.4);
    for (let v = 5, i = 0; v < F.h - 3; v += 3.9, i++) {
      F.rect(pal.glass, u0 + 0.3, v + 0.4, u0 + 1.5, v + 2.5);
      F.rect(pal.glass, u1 - 1.5, v + 0.4, u1 - 0.3, v + 2.5);
      F.rect(pal.ink, u0 - 0.2, v - 0.18, u1 + 0.2, v + 0.08, 1);
      for (let b = 0; b <= 6; b++) F.hair(u0 + b * 0.7, v, u0 + b * 0.7, v + 1.1, 0.7, pal.ink, 1);
      F.hair(u0, v + 1.1, u1, v + 1.1, w, pal.ink, 1);
      const [a, b] = i % 2 ? [u0, u1] : [u1, u0];
      if (v + 3.9 < F.h - 3) F.hair(a, v, b, v + 3.9, w * 1.3, pal.ink, 1), F.hair(a + 0.5, v, b + 0.5, v + 3.9, w, pal.ink, 1);
    }
  };
}
