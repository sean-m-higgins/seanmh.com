// The whole film as ordinary 4K video: drawn by the page itself (frames/film.html), compressed by the Mac's video chip, nothing on disk but the result.
//   node film/src/render_film.mjs <master.mp4> [from] [to] [Mbit/s] [h264|hevc]
import { chromium } from "@playwright/test";
import { spawn } from "node:child_process";
import { createReadStream, utimesSync } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
const [master, from = 0, to = 2328, rate = 180, kind = "hevc"] = process.argv.slice(2), W = 3840, H = 2160;
const page_ = new URL("../frames/film.html", import.meta.url).pathname;
const ff = spawn("ffmpeg", ["-v", "error", "-y", "-r", "24", "-f", kind, "-i", "-", "-c", "copy", "-tag:v", kind === "hevc" ? "hvc1" : "avc1", "-movflags", "+faststart", master], { stdio: ["pipe", "inherit", "inherit"] });
const done = new Promise((r) => ff.on("close", r));
const server = createServer((q, r) => {
  if (q.method !== "POST") return createReadStream(page_).pipe(r.setHeader("content-type", "text/html"));
  q.on("data", (d) => ff.stdin.write(d));
  q.on("end", () => r.end());
}).listen(0, "127.0.0.1");
await new Promise((r) => server.on("listening", r));
let lock;
while (!lock) for (const n of [1, 2]) try { await mkdir(`${tmpdir()}/j-ai-art-browser-${n}`); lock = `${tmpdir()}/j-ai-art-browser-${n}`; break; } catch { await new Promise((r) => setTimeout(r, 500)); }
const hold = setInterval(() => utimesSync(lock, new Date(), new Date()), 60000); // the lock is ours while we live
let b;
try {
  b = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--enable-gpu"] });
  const p = await b.newPage({ viewport: { width: W / 2, height: H / 2 }, deviceScaleFactor: 2 });
  p.on("pageerror", (e) => console.log("error", e.message));
  await p.goto(`http://127.0.0.1:${server.address().port}/`);
  await p.waitForFunction("window.info.live", null, { timeout: 60000 });
  await p.evaluate(async ([W, H, rate, hevc]) => {
    play = false; cap = W; c.width = W; c.height = H;
    window.parts = []; window.bad = "";
    window.enc = new VideoEncoder({ output: (k, m) => { const d = new Uint8Array(k.byteLength); k.copyTo(d); parts.push(d); if (m.decoderConfig) window.conf = JSON.stringify(m.decoderConfig.colorSpace); }, error: (e) => { bad = e.message; } });
    const o = { codec: hevc ? "hvc1.1.6.H156.B0" : "avc1.640034", width: W, height: H, framerate: 24, bitrate: rate * 1e6, bitrateMode: "variable", latencyMode: "quality", hardwareAcceleration: "prefer-hardware", ...(hevc ? { hevc: { format: "annexb" } } : { avc: { format: "annexb" } }) };
    if (!(await VideoEncoder.isConfigSupported(o)).supported) throw Error("no hardware encoder");
    enc.configure(o);
  }, [W, H, +rate, kind === "hevc"]);
  const t0 = Date.now(), step = 12;
  for (let n = +from; n < +to; n += step) {
    await p.evaluate(async ([a, b, first]) => {
      for (let n = a; n < b; n++) {
        show(n); const f = new VideoFrame(c, { timestamp: Math.round((n * 1e6) / 24), duration: Math.round(1e6 / 24) }); enc.encode(f, { keyFrame: n === first || n % 48 === 0 }); f.close();
        while (enc.encodeQueueSize > 3) await new Promise((r) => setTimeout(r, 2));
      }
      if (bad) throw Error(bad);
      if (parts.length) await fetch("/", { method: "POST", body: new Blob(parts.splice(0)) });
    }, [n, Math.min(+to, n + step), +from]);
    if (((n - from) / step) % 20 === 0) console.log(n, ((n + step - from) / ((Date.now() - t0) / 1000)).toFixed(1), "fps");
  }
  await p.evaluate(async () => { await enc.flush(); if (bad) throw Error(bad); await fetch("/", { method: "POST", body: new Blob(parts.splice(0)) }); });
  console.log("colour", await p.evaluate("window.conf"));
} finally { clearInterval(hold); await b?.close(); await rm(lock, { recursive: true, force: true }); server.close(); ff.stdin.end(); }
console.log("ffmpeg", await done);
