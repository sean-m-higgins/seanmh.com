// Browser checks of the plate. node film/src/check_plate.mjs <test.html> <out.png> [w] [h] [dpr]   Uses the lock of scripts/shot.mjs.
import { chromium } from "@playwright/test"; import { mkdir, rm, stat } from "node:fs/promises"; import { tmpdir } from "node:os"; import { writeFile } from "node:fs/promises";
const [page_, out, w = 1440, h = 810, dpr = 2] = process.argv.slice(2); let lock;
for (;;) { for (const n of [1, 2]) { const p = `${tmpdir()}/j-ai-art-browser-${n}`; try { await mkdir(p); lock = p; break; } catch { const s = await stat(p).catch(() => null); if (s && Date.now()-s.mtimeMs > 180000) await rm(p, { recursive: true, force: true }); } }
  if (lock) break; await new Promise(r => setTimeout(r, 500)); }
let b; try { b = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--enable-gpu"] }); const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dpr });
  p.on("console", m => console.log(m.text())); p.on("pageerror", e => console.log("error", e.message)); await p.goto("file://"+page_); await p.waitForFunction("window.done", null, { timeout: 40000 });
  const u = await p.evaluate("window.result"); if (u) await writeFile(out, Buffer.from(u.split(",")[1], "base64")); else await p.screenshot({ path: out }); } finally { await b?.close(); await rm(lock, { recursive: true, force: true }); }
