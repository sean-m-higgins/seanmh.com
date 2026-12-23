#!/usr/bin/env node
// Draw the skyline in Chrome and write its images.
//   node scripts/render-skyline.mjs                desktop + phone -> src/assets/skyline
//   node scripts/render-skyline.mjs --only desktop [--draft] [--scale 1] [--layers sky,train]
//   node scripts/render-skyline.mjs --study marina,willis   single buildings -> artifacts
import { chromium } from "@playwright/test";
import { build } from "esbuild";
import sharp from "sharp";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const args = process.argv.slice(2);
const opt = (n, d) => (args.includes(`--${n}`) ? (args[args.indexOf(`--${n}`) + 1] ?? true) : d);
const has = (n) => args.includes(`--${n}`);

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

// device pixels per drawing unit; the pictures are 2880 and 1170 units wide
const K = +opt("scale", has("draft") ? 0.5 : 4 / 3);
const STILLS = { desktop: [3840, 2880, 2560, 1600], phone: [1560, 1170, 780] };
const LAYER_SIZES = { desktop: [3840, 2880, 1920], phone: [1560, 780] };
// the largest size is squeezed a little more
const quality = (size) => (size === 3840 ? 54 : size > 1560 ? 56 : 50);

const encode = []; // image compression waits until the browser slot is free
async function render(view, open) {
  const work = `${root}artifacts/skyline`;
  await mkdir(work, { recursive: true });
  const first = await open(), { names, movers, mirrored, margin } = await first.evaluate(() => ({ names: Skyline.LAYERS, movers: Skyline.MOVERS, mirrored: Skyline.MIRRORED, margin: Skyline.MARGIN }));
  const want = opt("layers") ? opt("layers").split(",") : [...names, ...mirrored.map((n) => `reflections:${n}`)], done = {}, lights = [], queue = [...want];
  console.log(view, "buildings:", await first.evaluate((v) => Skyline.count(v), view));
  // four pages of one browser share the layers
  await Promise.all([first, ...(await Promise.all([open(), open(), open()]))].map(async (page) => {
    for (let which; (which = queue.shift()); ) {
      const t = Date.now();
      const r = await page.evaluate(([v, w, k]) => {
        const o = Skyline.layer(v, w, k);
        return { url: o.canvas.toDataURL("image/png"), lights: o.lights };
      }, [view, which, K]);
      done[which] = Buffer.from(r.url.split(",")[1], "base64");
      if (!which.startsWith("reflections")) lights.push(...r.lights.map((l) => ({ ...l, layer: which })));
      await writeFile(`${work}/${view}-${which.replace(":", "-")}.png`, done[which]);
      console.log(`  ${which} ${((Date.now() - t) / 1000).toFixed(1)} s`);
    }
  }));
  // the second train and the traffic again, car by car, for the animation (see src/lib/skyline/strip.js)
  const strips = {};
  lights.sort((a, b) => names.indexOf(a.layer) - names.indexOf(b.layer)); // the pages finish in any order
  for (const n of ["train2", "traffic"]) {
    const o = await first.evaluate(([v, n, k]) => { const { canvas, data } = Skyline[n](v, k); return { url: canvas.toDataURL("image/png"), data }; }, [view, n, K]);
    strips[n] = { png: Buffer.from(o.url.split(",")[1], "base64"), data: o.data };
    await writeFile(`${work}/${view}-${n}.png`, strips[n].png), await writeFile(`${work}/${view}-${n}.json`, JSON.stringify(o.data));
  }
  const get = async (n) => done[n] ?? readFile(`${work}/${view}-${n.replace(":", "-")}.png`);
  const info = await first.evaluate((v) => Skyline.data(v), view), [W, H] = info.size.map((n) => Math.round(n * K)), M = Math.round(margin * K);
  const open_ = (b) => sharp(b, { limitInputPixels: false });
  // a boat takes its own reflection along, under the hull: the thinnest film of colour that turns the calm river into
  // the river with its reflection, so that it lies as well on any other stretch of water
  const px = (b) => open_(b).ensureAlpha().raw().toBuffer();
  const calm = await px(await get("river")), raster = {}, all = [], WM = Math.round((info.size[0] + margin * 2) * K), under = {};
  for (const n of mirrored) {
    const busy = await px(await get(`reflections:${n}`)), u = (under[n] = Buffer.alloc(WM * H * 4));
    for (let i = 0; i < calm.length; i += 4) {
      if (calm[i] === busy[i] && calm[i + 1] === busy[i + 1] && calm[i + 2] === busy[i + 2]) continue;
      const p = i / 4, o = (Math.floor(p / W) * WM + (p % W) + M) * 4;
      let a = 0;
      for (let c = i; c < i + 3; c++) a = Math.max(a, busy[c] > calm[c] ? (busy[c] - calm[c]) / (255 - calm[c]) : (calm[c] - busy[c]) / (calm[c] || 1));
      if (a < 0.012) continue;
      a = Math.min(1, a * 1.25);
      for (let c = 0; c < 3; c++) u[o + c] = Math.max(0, Math.min(255, Math.round(calm[i + c] + (busy[i + c] - calm[i + c]) / a)));
      u[o + 3] = Math.round(a * 255);
    }
  }
  for (const n of names) {
    let b = await get(n);
    if (under[n]) b = await sharp(under[n], { raw: { width: WM, height: H, channels: 4 } }).composite([{ input: b }]).png({ compressionLevel: 2 }).toBuffer();
    raster[n] = b;
    all.push(movers.includes(n) ? await open_(b).extract({ left: M, top: 0, width: W, height: H }).png({ compressionLevel: 2 }).toBuffer() : b);
  }
  const still = await open_(all[0]).composite(all.slice(1).map((input) => ({ input }))).png({ compressionLevel: 3 }).toBuffer();
  await writeFile(`${work}/${view}.png`, still);
  if (has("layers") || K !== 4 / 3) return; // a partial or small redraw is for looking at, not for shipping

  const out = `${root}src/assets/skyline`;
  const kb = (b) => `${Math.round(b.length / 1024)} KB`;
  // keep only lit windows that nothing nearer hides
  const raw = await Promise.all(all.map((b) => open_(b).ensureAlpha().raw().toBuffer()));
  const clip = (n) => Math.max(0, Math.min(W - 1, n)), houses = [], seen = lights.flatMap(({ q, color, layer, of, bulb }) => {
    const x = Math.round(((q[0][0] + q[2][0]) / 2) * K), y = Math.round(((q[0][1] + q[2][1]) / 2 + info.top) * K), at = names.indexOf(layer);
    const w = Math.abs(q[1][0] - q[0][0]), h = Math.abs(q[2][1] - q[1][1]);
    if (x < 0 || y < 0 || x >= W || y >= H || w < 2 || h < 2) return [];
    // look at five places on the pane: it must still have its own colour there, with nothing nearer in front
    const c = [1, 3, 5].map((k) => parseInt(color.slice(k, k + 2), 16)), spots = bulb ? [[0.5, 0.5]] : [[0.5, 0.5], [0.25, 0.3], [0.75, 0.7], [0.25, 0.7], [0.75, 0.3]];
    const at4 = spots.map(([a, b]) => (Math.min(H - 1, Math.floor((q[0][1] + (q[2][1] - q[0][1]) * b + info.top) * K)) * W + clip(Math.floor((q[0][0] + (q[2][0] - q[0][0]) * a) * K))) * 4);
    if (at4.filter((i) => Math.abs(raw[at][i] - c[0]) + Math.abs(raw[at][i + 1] - c[1]) + Math.abs(raw[at][i + 2] - c[2]) <= (bulb ? 60 : 30)).length <= spots.length / 2) return [];
    if (at4.some((i) => raw.slice(at + 1).some((r) => r[i + 3] > 128))) return [];
    houses.push({ of, layer, q: q.map(([a, b]) => [a, b + info.top]) }); // for checking
    if (bulb) return [{ bulb: [+(x / K).toFixed(1), +(y / K).toFixed(1), +(w / 2).toFixed(1)], at }];
    return [[at, ...q.flatMap(([a, b]) => [Math.round(a), Math.round(b + info.top)])]];
  });
  // back to front; every layer is cut to what it holds. x, y, w, h are in units of `size`
  info.layers = [];
  for (const n of names) {
    const pad = movers.includes(n) ? M : 0;
    const { data, info: t } = await open_(raster[n]).trim({ background: "#00000000", threshold: 0 }).png({ compressionLevel: 2 }).toBuffer({ resolveWithObject: true });
    raster[n] = data;
    const [x, y, w, h] = [-(t.trimOffsetLeft ?? 0) - pad, -(t.trimOffsetTop ?? 0), t.width, t.height].map((v) => +(v / K).toFixed(2));
    info.layers.push({ name: n, x, y, w, h, ...(pad ? { moves: true } : {}) });
  }
  for (const n in strips) info[n] = strips[n].data;
  info.bulbs = seen.filter((l) => l.bulb).map((l) => [l.at, ...l.bulb]); // the market's string lights: [layer index, x, y, radius]
  await writeFile(`${work}/${view}-lights.json`, JSON.stringify(houses));
  info.lights = seen.filter((l) => !l.bulb).sort((a, b) => a[0] - b[0]); // [layer index, then four corners x,y in the picture]
  await mkdir(out, { recursive: true });
  await writeFile(`${out}/${view}.json`, JSON.stringify(info));
  console.log(`  ${info.lights.length} lit windows, ${info.bulbs.length} bulbs recorded`);
  encode.push(async () => {
    for (const w of STILLS[view]) {
      const avif = await open_(still).resize(w, null, { kernel: "lanczos3" }).avif({ quality: 64, effort: 6, chromaSubsampling: "4:4:4" }).toBuffer();
      await writeFile(`${out}/${view}-${w}.avif`, avif);
      console.log(`  still ${w} ${kb(avif)}`);
    }
    for (const size of LAYER_SIZES[view]) {
      const dir = `${out}/layers/${size}`, sums = [];
      await mkdir(dir, { recursive: true });
      for (const n of names) {
        const { width } = await open_(raster[n]).metadata();
        const b = await open_(raster[n]).resize(Math.max(1, Math.round((width * size) / W))).avif({ quality: quality(size, n), effort: 6, chromaSubsampling: "4:4:4" }).toBuffer();
        sums.push(b.length);
        await writeFile(`${dir}/${view}-${n}.avif`, b);
      }
      for (const n in strips) {
        const b = await open_(strips[n].png).resize(Math.round((strips[n].data.sheet[0] * size) / info.size[0])).avif({ quality: size === 3840 ? quality(size, n) : 56, effort: 6, chromaSubsampling: "4:4:4" }).toBuffer();
        await writeFile(`${dir}/${view}-${n}.avif`, b), console.log(`  ${n} ${kb(b)}`);
      }
      console.log(`  layers ${size}: ${Math.round(sums.reduce((a, b) => a + b) / 1024)} KB  ${names.map((n, i) => `${n} ${Math.round(sums[i] / 1024)}`).join(", ")}`);
    }
  });
}

/** Paper tooth: a small seamless tile, laid over the picture by the page. */
async function paper(open, png) {
  const buf = await png(await open(), () => Skyline.paper(256).toDataURL("image/png"));
  await mkdir(`${root}src/assets/skyline`, { recursive: true });
  await writeFile(`${root}src/assets/skyline/paper.webp`, await sharp(buf).webp({ quality: 70 }).toBuffer());
}

const bundle = await build({
  entryPoints: [`${root}src/lib/skyline/index.js`],
  bundle: true, write: false, format: "iife", globalName: "Skyline", target: "chrome120",
});
const code = bundle.outputFiles[0].text;
const started = Date.now();
const lock = await slot();
let browser;
try {
  browser = await chromium.launch({ channel: "chrome" });
  const open = async () => {
    const page = await browser.newPage();
    page.on("console", (m) => console.log("page:", m.text()));
    page.on("pageerror", (e) => console.log("page error:", e.stack ?? e.message));
    await page.setContent("<!doctype html><title>skyline</title>");
    await page.addScriptTag({ content: code });
    return page;
  };
  const png = (page, fn, arg) => page.evaluate(fn, arg).then((s) => Buffer.from(s.split(",")[1], "base64"));

  if (has("study")) {
    await mkdir(`${root}artifacts/skyline`, { recursive: true });
    const page = await open();
    for (const name of opt("study").split(",")) {
      const buf = await png(page, ([n, w, h, s]) => Skyline.study(n, w, h, s).toDataURL("image/png"), [name, +opt("w", 900), +opt("h", 1300), +opt("side", 1)]);
      await writeFile(`${root}artifacts/skyline/study-${name}.png`, buf);
      console.log("study", name);
    }
  } else {
    await paper(open, png);
    for (const view of opt("only") ? [opt("only")] : ["desktop", "phone"]) await render(view, open);
  }
} finally {
  await browser?.close();
  await rm(lock, { recursive: true, force: true });
}
console.log(`drawn in ${((Date.now() - started) / 1000).toFixed(1)} s, compressing`);
for (const job of encode) await job();
console.log(`${((Date.now() - started) / 1000).toFixed(1)} s`);
