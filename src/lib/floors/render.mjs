#!/usr/bin/env node
// Renders the building into src/assets/floors. Run after hanging a piece or changing the building:
//   node src/lib/floors/render.mjs [--only ink-flow] [--quick] [--scale 1] [--out dir]
// What there is: one facade per piece (<kind>-<slug>, lit by its own picture), the
// shaft (shaft-<kind>), the number plates and stencils (plate-, stencil-<kind>-<n>)
// that go over them, and the first stand-ins (wide, square, tall).
import { mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import sharp from "sharp";
import { FLOORS, NUMBERS } from "./floors.mjs";
import { PIECES } from "./pieces.mjs";
import { build, numeralRect } from "./facade.mjs";
import { buildShaft, stencil } from "./shaft.mjs";
import { buildCanopy, hangWeight } from "./extras.mjs";
import { MAT } from "./relief.mjs";
import { trace } from "./trace.mjs";

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i < 0 ? d : args[i + 1]; };
const root = new URL("../../../", import.meta.url).pathname;
const out = opt("out", `${root}src/assets/floors`);
const only = opt("only", "");
const quick = args.includes("--quick");
await mkdir(out, { recursive: true });

const SCALE = { desk: 1.5, tab: 1.7, phone: 2.2 };
const KINDS = ["desk", "tab", "phone"];
const rays = quick ? { sunN: 4, skyN: 10 } : { sunN: 12, skyN: 32 };
const wanted = (name) => !only || name.includes(only);

async function glow(path) {
  if (!existsSync(root + path)) return { w: 1, h: 1, data: [0.3, 0.3, 0.28] };
  const { data, info } = await sharp(root + path).resize(48, 48, { fit: "fill" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { w: info.width, h: info.height, data: [...data].map((v) => (v / 255) ** 2.2) };
}

const save = async (s, name) => {
  if (out.endsWith("assets/floors")) await s.avif({ quality: 66, effort: quick ? 2 : 6 }).toFile(`${out}/${name}.avif`);
  else await s.png().toFile(`${out}/${name}.png`);
  console.log(name);
};
const image = (img) => sharp(img.data, { raw: { width: img.width, height: img.height, channels: 3 } });

// Sandblasted glass lets the colours of the piece through, but not its shapes.
async function shineThrough(img, relief, p, path) {
  const { W, H, m, s } = relief, [ax, , aw] = p.art;
  if (!m.includes(MAT.frost) || !existsSync(root + path)) return;
  const w = Math.round(aw * s), h = Math.round((p.panel[1] - p.art[1] - p.art[3]) * s);
  const light = await sharp(await sharp(root + path).resize(40, 22, { fit: "fill" }).flip().blur(1.6).png().toBuffer()).resize(w, h, { fit: "fill", kernel: "cubic" }).removeAlpha().raw().toBuffer();
  const x0 = Math.round(ax * s), y0 = Math.round((p.art[1] + p.art[3]) * s);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = x0 + i, y = y0 + j;
    if (x < 0 || y >= H || x >= W || m[y * W + x] !== MAT.frost) continue;
    const a = (y * W + x) * 3, b = (j * w + i) * 3;
    for (let q = 0; q < 3; q++) img.data[a + q] = Math.round(img.data[a + q] * (0.3 + 0.82 * (light[b + q] / 255)) > 255 ? 255 : img.data[a + q] * (0.3 + 0.82 * (light[b + q] / 255)));
  }
}

async function facade(name, kind, window, ratio, floor, art) {
  if (!wanted(name)) return;
  const scale = +opt("scale", SCALE[kind]);
  const { relief, plan: p } = build(kind, ratio, floor, scale, window);
  const dark = window === "court" ? { glow: { desk: 4, tab: 6, phone: 9 }[kind] } : {};
  const img = await trace(relief, { ...p, ...dark, art: await glow(art), artRect: p.art, ...rays });
  await shineThrough(img, relief, p, art);
  await save(image(img), name);
}

for (const [id, f] of Object.entries(FLOORS)) if (!only || only === id) for (const kind of KINDS) if (args.includes("--stand-ins")) await facade(`${kind}-${id}`, kind, "chicago", f.ratio, f.floor, f.art);

for (const { slug, window } of PIECES) {
  const art = `src/assets/art/${slug}.avif`;
  const { width, height } = await sharp(root + art).metadata();
  // two figures on the plate: whatever number goes over them covers them
  for (const kind of KINDS) await facade(`${kind}-${slug}`, kind, window, width / height, 10, art);
}

// a little more than is cut out is drawn, so that no edge shows
const around = ([x, y, w, h]) => [x - 12, y - 12, w + 24, h + 24];
// cut a rectangle, in units, out of a picture
const cut = (img, [x, y, w, h], s) => image(img).extract({ left: Math.round(x * s), top: Math.round(y * s), width: Math.round(w * s), height: Math.round(h * s) });

// the top floor is the penthouse, whatever its number
for (const kind of KINDS) for (const n of [...Array.from({ length: NUMBERS }, (_, i) => i + 1), "PH"]) {
  const name = `plate-${kind}-${n}`, scale = SCALE[kind];
  if (!wanted(name)) continue;
  const { relief, plan: p } = build(kind, 16 / 9, n, scale), rect = numeralRect(p);
  await save(cut(await trace(relief, { ...p, art: await glow("none"), artRect: p.art, crop: around(rect), ...rays }), rect, scale), name);
}

for (const kind of ["desk", "phone"]) {
  const scale = SCALE[kind];
  if (wanted(`shaft-${kind}`)) {
    const { relief, opts } = buildShaft(kind, 0, scale);
    await save(image(await trace(relief, { ...opts, ...rays })), `shaft-${kind}`);
  }
  for (let n = 1; n <= NUMBERS; n++) {
    if (!wanted(`stencil-${kind}-${n}`)) continue;
    const { relief, opts } = buildShaft(kind, n, scale), rect = stencil(kind);
    await save(cut(await trace(relief, { ...opts, crop: around(rect), ...rays }), rect, scale), `stencil-${kind}-${n}`);
  }
  // the counterweight, once in the sun and once in the shadow of the tower across the street
  for (const [light, shade] of [["sun", null], ["shade", [-1e4, -1e4]]]) {
    if (!wanted(`weight-${kind}-${light}`)) continue;
    const { relief, opts } = buildShaft(kind, 0, scale * 2), rect = hangWeight(relief, kind);
    await save(cut(await trace(relief, { ...opts, cyl: [], shade, crop: around(rect), ...rays }), rect, scale * 2), `weight-${kind}-${light}`);
  }
  if (wanted(`canopy-${kind}`)) {
    // drawn at twice the size, so that the edge against the sky comes out smooth
    const { relief, opts } = buildCanopy(kind, scale * 2), img = await trace(relief, { ...opts, ...rays });
    const rgba = Buffer.alloc(img.width * img.height * 4);
    for (let i = 0; i < img.air.length; i++) { img.data.copy(rgba, i * 4, i * 3, i * 3 + 3); rgba[i * 4 + 3] = img.air[i] ? 0 : 255; }
    const big = await sharp(rgba, { raw: { width: img.width, height: img.height, channels: 4 } }).png().toBuffer();
    await save(sharp(big).resize(Math.round(img.width / 2), Math.round(img.height / 2)), `canopy-${kind}`);
  }
}
