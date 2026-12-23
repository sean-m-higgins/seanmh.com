#!/usr/bin/env node
// Screenshot a page or element. At most two browsers run at once on this Mac.
//   node scripts/shot.mjs <url> <out.png> [--w 1440] [--h 900] [--dpr 1]
//     [--full] [--sel <css>] [--scroll <px>] [--wait <ms>] [--reduced] [--clip x,y,w,h]
import { chromium } from "@playwright/test";
import { mkdir, rm, stat } from "node:fs/promises";
import { dirname } from "node:path";
import { tmpdir } from "node:os";

const [url, out, ...rest] = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = rest.indexOf(`--${name}`);
  return i < 0 ? fallback : (rest[i + 1] ?? true);
};
const has = (name) => rest.includes(`--${name}`);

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

const lock = await slot();
let browser;
try {
  browser = await chromium.launch({ channel: "chrome" });
  const page = await browser.newPage({
    viewport: { width: +opt("w", 1440), height: +opt("h", 900) },
    deviceScaleFactor: +opt("dpr", 1),
    reducedMotion: has("reduced") ? "reduce" : "no-preference",
  });
  page.on("console", (m) => m.type() === "error" && console.log("console error:", m.text()));
  page.on("pageerror", (e) => console.log("page error:", e.message));
  await page.goto(url, { waitUntil: "load", timeout: 90_000 });
  await page.evaluate(() => document.fonts.ready);
  if (has("scroll")) await page.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), +opt("scroll", 0));
  await page.waitForTimeout(+opt("wait", 800));
  await mkdir(dirname(out), { recursive: true });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (overflow > 0) console.log(`horizontal overflow: ${overflow}px`);
  if (has("sel")) await page.locator(opt("sel")).first().screenshot({ path: out });
  else {
    const c = has("clip") ? opt("clip").split(",").map(Number) : null;
    await page.screenshot({
      path: out,
      fullPage: has("full"),
      ...(c && { clip: { x: c[0], y: c[1], width: c[2], height: c[3] } }),
    });
  }
  console.log("saved", out);
} finally {
  await browser?.close();
  await rm(lock, { recursive: true, force: true });
}
