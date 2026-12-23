#!/usr/bin/env node
// Renders the doors and their surround to src/assets/doors.
//   node scripts/render-doors.mjs [name...] [--draft | --wall]
import sharp from "sharp";
import { mkdir } from "node:fs/promises";
import { DOORS, doors } from "../src/lib/doors/compose.mjs";
import { SURROUND, surround } from "../src/lib/doors/surround.mjs";
import { shade } from "../src/lib/doors/shade.mjs";

const args = process.argv.slice(2), draft = args.includes("--draft");
const only = args.filter((a) => !a.startsWith("--"));

// Works in overlapping tiles: a whole wall at once would need gigabytes.
const TILE = 370, PAD = 26;
async function render(scene, [bx, by, bw, bh], px, { hole, ...opt }) {
  const W = bw * px, out = Buffer.alloc(W * bh * px * 3);
  const layer = async (k, box) => {
    const im = sharp(Buffer.from(scene.svg(k, box, box[2] * px)), { limitInputPixels: false, unlimited: true }).removeAlpha();
    return (k === "color" ? im.toColourspace("srgb") : im.extractChannel(0)).raw().toBuffer();
  };
  for (let ty = 0; ty < bh; ty += TILE) for (let tx = 0; tx < bw; tx += TILE) {
    const tw = Math.min(TILE, bw - tx), th = Math.min(TILE, bh - ty);
    // the wall is hidden where the doors stand
    if (hole && Math.max(Math.abs(bx + tx), Math.abs(bx + tx + tw)) < hole.W && by + ty > 0 && by + ty + th < hole.H) continue;
    const box = [bx + tx - PAD, by + ty - PAD, tw + 2 * PAD, th + 2 * PAD], w = box[2] * px, h = box[3] * px;
    const [color, wire, plate, cut] = [await layer("color", box), await layer("wire", box), await layer("plate", box), await layer("cut", box)];
    const step = scene.step.length ? await layer("step", box) : null;
    const rgb = shade({ color, wire, plate, cut, step, w, h, box, ...opt });
    for (let y = 0; y < th * px; y++) {
      const from = ((y + PAD * px) * w + PAD * px) * 3;
      rgb.copy(out, ((ty * px + y) * W + tx * px) * 3, from, from + tw * px * 3);
    }
  }
  return sharp(out, { raw: { width: W, height: bh * px, channels: 3 }, limitInputPixels: false });
}

await mkdir("artifacts/doors", { recursive: true });
for (const [name, spec] of Object.entries(DOORS)) {
  if (only.length && !only.includes(name)) continue;
  console.time(name);
  const { W, H } = spec, { L, T, X, R } = SURROUND[name], px = draft ? 2 : 4;
  const door = !args.includes("--wall") && await render(doors(spec), [-W, 0, 2 * W, H], px, { seed: 11, lampX: Math.min(560, W * 0.7), foot: H });
  const wall = await render(surround(spec, SURROUND[name]), [-X, -L, 2 * X, L + H + T], px, { seed: 23, hole: spec, plateBevel: 2.4, lampX: Math.min(560, W * 0.7), foot: H });
  if (draft) await wall.composite([{ input: await door.png().toBuffer(), left: (X - W) * px, top: L * px }]).png().toFile(`artifacts/doors/${name}-all.png`);
  // cut into the pieces the page moves about, at one and two pixels a unit
  if (!draft) {
    const D = R + 30, cuts = {
      l: [door, 0, 0, W, H], r: [door, W, 0, W, H],
      "lintel-l": [wall, 0, 0, X - D, L], "lintel-r": [wall, X + D, 0, X - D, L],
      "jamb-l": [wall, 0, L, X - W, H], "jamb-r": [wall, X + W, L, X - W, H],
      dial: [wall, X - D, 0, 2 * D, L], sill: [wall, 0, L + H, 2 * X, T],
    };
    for (const [k, [im, x, y, w, h]] of Object.entries(cuts)) for (const z of [1, 2]) {
      if (!im) continue;
      const raw = await im.clone().extract({ left: x * px, top: y * px, width: w * px, height: h * px }).toBuffer({ resolveWithObject: true });
      const out = sharp(raw.data, { raw: raw.info }).resize(w * z, h * z, { kernel: "lanczos3" });
      const base = `src/assets/doors/${name}-${k}`, wallPiece = im === wall && k !== "dial";
      await out.clone().avif({ quality: (z === 1 ? 62 : 52) - (wallPiece ? 8 : 0), effort: 7, chromaSubsampling: "4:4:4" }).toFile(`${base}-${z}x.avif`);
      if (z === 1) await out.webp({ quality: 74, effort: 6 }).toFile(`${base}.webp`);
    }
  }
  console.timeEnd(name);
}
