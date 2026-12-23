#!/usr/bin/env node
// Make what the moving picture loads out of what scripts/render-skyline.mjs has drawn.
//   node scripts/pack-skyline.mjs [--only phone] [--draft]     artifacts/skyline -> src/assets/skyline/stage
import { chromium } from "@playwright/test";
import { build } from "esbuild";
import sharp from "sharp";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url)), work = `${root}artifacts/skyline`, out = `${root}src/assets/skyline/stage`;
const args = process.argv.slice(2), K = 4 / 3;
const SIZES = { desktop: [3840, 2880, 1920], phone: [1560, 1170, 780] };

// The same two-browser lock as scripts/shot.mjs: same folders, same rules.
async function slot() {
  for (;;) {
    for (const n of [1, 2]) {
      const path = `${tmpdir()}/j-ai-art-browser-${n}`;
      try {
        await mkdir(path);
        return path;
      } catch {
        const age = Date.now() - (await stat(path).catch(() => ({ mtimeMs: Date.now() }))).mtimeMs;
        if (age > 180_000) await rm(path, { recursive: true, force: true });
      }
    }
    await new Promise((r) => setTimeout(r, 500));
  }
}

const bundle = await build({ entryPoints: [`${root}src/lib/skyline/index.js`], bundle: true, write: false, format: "iife", globalName: "Skyline", target: "chrome120" });
const views = args.includes("--only") ? [args[args.indexOf("--only") + 1]] : ["desktop", "phone"], drawn = {};
const lock = await slot();
let browser;
try {
  browser = await chromium.launch({ channel: "chrome" });
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.log("page error:", e.stack ?? e.message));
  await page.setContent("<!doctype html><title>skyline</title>");
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  for (const view of views) {
    const r = await page.evaluate(([v, k]) => {
      const { canvas, data } = Skyline.cutouts(v, k);
      const row = Skyline.rowing(v, k);
      return { cutouts: canvas.toDataURL(), ground: Skyline.ground(v, k).toDataURL(), eight: row.canvas.toDataURL(), foreground: Skyline.foreground(v, k).toDataURL(), data: { ...data, rowing: row.data, lamps: Skyline.globes(v), gulls: Skyline.birds(v) } };
    }, [view, K]);
    for (const n of ["cutouts", "ground", "eight", "foreground"]) (r[n] = Buffer.from(r[n].split(",")[1], "base64")), await writeFile(`${work}/${view}-pack-${n}.png`, r[n]);
    drawn[view] = r;
  }
} finally {
  await browser?.close();
  await rm(lock, { recursive: true, force: true });
}

// Every picture is cut on a grid of 3 units: whole pixels at each size, so that at rest nothing blurs.
const GRID = 3 * K;
/** Cut to what is there. box: x, y, w, h in units of the picture. */
async function crop(png, pad = 0) {
  const { width, height } = await sharp(png).metadata(), { info } = await sharp(png).trim({ background: "#00000000", threshold: 0 }).toBuffer({ resolveWithObject: true });
  const from = [-info.trimOffsetLeft, -info.trimOffsetTop], a = from.map((n) => Math.floor(n / GRID) * GRID), b = [from[0] + info.width, from[1] + info.height].map((n, i) => Math.min([width, height][i], Math.ceil(n / GRID) * GRID));
  const [w, h] = [b[0] - a[0], b[1] - a[1]];
  return { data: await sharp(png).extract({ left: a[0], top: a[1], width: w, height: h }).png().toBuffer(), box: [a[0] / K - pad, a[1] / K, w / K, h / K].map((n) => +n.toFixed(2)) };
}

const raw = async (name) => sharp(await readFile(`${work}/${name}.png`)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
/** The film that lays a boat's reflection on the calm river, as in scripts/render-skyline.mjs. */
async function film(view, boat) {
  const { data: calm, info } = await raw(`${view}-river`), { data: busy } = await raw(`${view}-reflections-${boat}`), out = Buffer.alloc(calm.length);
  for (let i = 0; i < calm.length; i += 4) {
    let a = 0;
    for (let c = i; c < i + 3; c++) a = Math.max(a, busy[c] > calm[c] ? (busy[c] - calm[c]) / (255 - calm[c]) : (calm[c] - busy[c]) / (calm[c] || 1));
    if (a < 0.012) continue;
    a = Math.min(1, a * 1.25);
    for (let c = i; c < i + 3; c++) out[c] = Math.max(0, Math.min(255, Math.round(calm[c] + (busy[c] - calm[c]) / a)));
    out[i + 3] = Math.round(a * 255);
  }
  return sharp(out, { raw: { width: info.width, height: info.height, channels: 4 } });
}

const MIRRORED = ["kayak", "boat", "taxi-1", "taxi-2", "eight", "canoe", "barge"]; // their reflection comes along
// What is loaded, back to front, and the layers it is made of: those that never part are one picture.
// "city" is all that the boats never pass; they do pass under the railway at the right.
const LAYERS = {
  back: ["sky", "lake", "river"], far: ["far"], "fountain-arc": 1, "fountain-splash": 1, city: ["middle", "loop", "right-bank"],
  boat: 1, "taxi-2": 1, "fire-boat": 1, "sail-1": 1, "sail-2": 1, "taxi-1": 1, eight: 1, canoe: 1, barge: 1, "fire-boat-jets": 1,
  "lake-street": ["lake-street"], "lake-street-front": ["lake-street-front"], kayak: 1, riverfront: ["riverfront"], island: ["pack-ground"],
  "bridge-back": ["bridge-back"], train: 1, "bridge-front": ["bridge-front"], foreground: ["pack-foreground"],
};
const EDGE = 8; // pixels of a hidden part that stay, next to what hides it

/** Colour for all that is transparent, taken from what is nearest: it is never seen, and flat colour costs least. */
async function fill(rgba, W, H) {
  const image = sharp(rgba, { raw: { width: W, height: H, channels: 4 } }), out = Buffer.from(rgba);
  const near = [];
  for (const by of [16, 128, 1024]) {
    const small = await image.clone().resize(Math.ceil(W / by), Math.ceil(H / by), { fit: "fill" }).raw().toBuffer({ resolveWithObject: true });
    near.push({ d: small.data, w: small.info.width, by });
  }
  for (let i = 0, y = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) {
    if (out[i + 3]) continue;
    for (const { d, w, by } of near) {
      const j = (((y / by) | 0) * w + ((x / by) | 0)) * 4;
      if (d[j + 3] < 8) continue;
      out[i] = d[j], out[i + 1] = d[j + 1], out[i + 2] = d[j + 2];
      break;
    }
  }
  return out;
}

for (const view of views) {
  const { data } = drawn[view], all = JSON.parse(await readFile(`${root}src/assets/skyline/${view}.json`)), [W, H] = all.size.map((n) => Math.round(n * K));
  const { data: still } = await raw(view);
  // the street lamps that nothing hides
  data.lamps = data.lamps.filter(([x, y]) => {
    const i = (Math.round(y * K) * W + Math.round(x * K)) * 4;
    return x > 0 && y > 0 && x * K < W - 1 && y * K < H - 1 && still[i] > 235 && still[i + 1] > 215 && still[i + 2] > 150 && still[i + 2] < 225;
  });
  // every layer as wide as the picture; the drawings of what moves have a margin at both sides
  const page = async (name) => {
    const png = sharp(await readFile(`${work}/${view}-${name}.png`)), { width } = await png.metadata();
    return (width > W ? png.extract({ left: Math.round((width - W) / 2), top: 0, width: W, height: H }) : png).png({ compressionLevel: 1 }).toBuffer();
  };
  const layers = {};
  for (const [name, parts] of Object.entries(LAYERS)) {
    const own = parts === 1 ? [name === "eight" ? "pack-eight" : name] : parts, inputs = await Promise.all(own.map(page));
    if (MIRRORED.includes(name)) inputs.unshift(await (await film(view, name)).png({ compressionLevel: 1 }).toBuffer());
    layers[name] = await sharp(inputs[0]).composite(inputs.slice(1).map((input) => ({ input }))).ensureAlpha().raw().toBuffer();
  }
  // front to back: what lies behind something that never moves is never seen
  let hidden = Buffer.alloc(W * H);
  for (const [name, parts] of Object.entries(LAYERS).reverse()) {
    if (parts === 1) continue;
    const d = layers[name];
    const deep = await sharp(hidden, { raw: { width: W, height: H, channels: 1 } }).blur(EDGE / 2).toColourspace("b-w").raw().toBuffer();
    for (let i = 0; i < hidden.length; i++) {
      if (d[i * 4 + 3] === 255) hidden[i] = 255;
      if (deep[i] >= 254) d[i * 4 + 3] = 0;
    }
  }
  const pictures = {}, boxes = [];
  for (const name in LAYERS) {
    const { data: png, box } = name === "back" ? { box: [0, 0, W / K, H / K] } : await crop(await sharp(layers[name], { raw: { width: W, height: H, channels: 4 } }).png({ compressionLevel: 1 }).toBuffer());
    if (name === "back") pictures.back = await sharp(await fill(layers.back, W, H), { raw: { width: W, height: H, channels: 4 } }).removeAlpha().png({ compressionLevel: 1 }).toBuffer();
    else {
      const { data: d, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
      pictures[name] = await sharp(await fill(d, info.width, info.height), { raw: { width: info.width, height: info.height, channels: 4 } }).png({ compressionLevel: 1 }).toBuffer();
    }
    boxes.push({ name, x: box[0], y: box[1], w: box[2], h: box[3] });
  }
  pictures.cutouts = drawn[view].cutouts;
  for (const n of ["train2", "traffic"]) pictures[n] = await readFile(`${work}/${view}-${n}.png`);

  // only the numbers that the page uses. lights: a corner, then the way from it to the other three
  const names = all.layers.map((l) => l.name), at = {};
  for (const n of ["kayak", "boat", "taxi-1", "taxi-2", "fire-boat", "sail-1", "sail-2", "eight", "canoe", "barge"]) at[n] = all[n];
  const lights = all.lights.filter(([l]) => !names[l].startsWith("train")).map(([, x, y, ...q]) => [x, y, ...q.map((n, i) => n - (i % 2 ? y : x))]);
  const { size, horizon, river, track, fountain, jets, train2, traffic } = all, { band, ...rest } = data;
  await mkdir(out, { recursive: true });
  await writeFile(`${out}/${view}.json`, JSON.stringify({ size, horizon, river, track, fountain, jets, at, layers: boxes, train2, traffic, lights, bulbs: all.bulbs.map(([, ...b]) => b), ...rest, band: { ...band, deck: all.band.deck } }));
  for (const size of SIZES[view]) {
    await mkdir(`${out}/${size}`, { recursive: true });
    const sent = [];
    for (const [n, png] of Object.entries(pictures)) {
      const { width } = await sharp(png).metadata();
      const b = await sharp(png).resize(Math.max(1, Math.round((width * size) / W))).avif({ quality: size === 3840 ? 54 : size > 1560 || /^(cut|train2|traf)/.test(n) ? 56 : 50, effort: 6, chromaSubsampling: "4:4:4" }).toBuffer();
      await writeFile(`${out}/${size}/${view}-${n}.avif`, b), sent.push([n, b.length]);
    }
    console.log(view, size, sent.reduce((a, [, n]) => a + n, 0), sent.sort((a, b) => b[1] - a[1]).map(([n, l]) => `${n} ${Math.round(l / 1024)}`).join(", "));
  }
}
