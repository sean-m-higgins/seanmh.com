// The weight limit on what a visitor downloads. Run after a build.
import { readdirSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const DIST = new URL("../dist/", import.meta.url);
const KB = 1024;
const gz = (file) => gzipSync(readFileSync(new URL(file, DIST)), { level: 9 }).length;

const html = readFileSync(new URL("index.html", DIST), "utf8");
const chunks = readdirSync(new URL("_astro/", DIST)).filter((f) => f.endsWith(".js")).map((f) => `_astro/${f}`);

/** Everything the page loads before the game: its script tags, inline and linked, and what those import statically. */
const shell = new Set();
const visit = (file) => {
  if (shell.has(file)) return;
  shell.add(file);
  const code = readFileSync(new URL(file, DIST), "utf8");
  for (const [, dep] of code.matchAll(/(?:from|import)\s*["']\.\/([^"']+\.js)["']/g)) visit(`_astro/${dep}`);
};
for (const [, src] of html.matchAll(/<script[^>]*\ssrc="\/([^"]+)"/g)) visit(src);
const inline = [...html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join("\n");

const shellSize = [...shell].reduce((sum, f) => sum + gz(f), inline ? gzipSync(inline, { level: 9 }).length : 0);
const gameSize = chunks.filter((f) => !shell.has(f)).reduce((sum, f) => sum + gz(f), 0);
const external = [...html.matchAll(/<(?:script|link|img|iframe)[^>]*\s(?:src|href)="(https?:\/\/[^"]+)"/g)]
  .map((m) => m[0])
  .filter((tag) => !/rel="canonical"/.test(tag));

let failed = false;
const check = (label, ok, detail) => {
  failed ||= !ok;
  console.log(`${ok ? "ok  " : "FAIL"} ${label}: ${detail}`);
};
check("first load JS", shellSize <= 3 * KB, `${(shellSize / KB).toFixed(1)} of 3 KB gzipped`);
check("game", gameSize > 0 && gameSize <= 420 * KB, `${(gameSize / KB).toFixed(0)} of 420 KB gzipped`);
check("external requests", external.length === 0, external.join(" ") || "none");
process.exit(failed ? 1 : 0);
