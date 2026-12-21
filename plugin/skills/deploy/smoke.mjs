#!/usr/bin/env node
// Smoke-test the public routing contract of seanmh.com after a deploy.
// Read-only GETs. Exits 1 if any expectation fails.
//
//   node smoke.mjs                          # production
//   node smoke.mjs http://localhost:8787    # the dev proxy
//   node smoke.mjs --path /films/purr/      # also check extra paths return 200
const args = process.argv.slice(2);
const base = (args.find((a) => /^https?:\/\//.test(a)) ?? "https://seanmh.com").replace(/\/$/, "");
const extra = args.flatMap((a, i) => (args[i - 1] === "--path" ? [a] : []));

// [path, status, version header or null, extra checks]
const CHECKS = [
  ["/", 200, "a-scroll", { noPv: true }],
  ["/?v=b-card", 200, "b-card"],
  ["/?v=c-terminal", 200, "c-terminal"],
  ["/?v=h-gaudi", 200, "h-gaudi"],
  ["/?v=nexus", 200, "nexus"],
  ["/?v=d-3d-game", 200, "d-3d-game"],
  ["/?v=e-2d-game", 200, "e-2d-game"],
  ["/card", 302, null, { location: /[?&]v=b-card\b/ }],
  ["/systems/", 200, "f-blueprint", { noPv: true, indexable: true }],
  ["/travel/", 200, "g-travel", { noPv: true, indexable: true }],
  ["/films/", 200, "i-films", { noPv: true, indexable: true }],
  ["/films", 308, null],
  ["/robots.txt", 200, null],
  ["/sitemap-index.xml", 200, null],
  ...extra.map((path) => [path, 200, null]),
];

let failed = 0;
for (const [path, status, version, opts = {}] of CHECKS) {
  const problems = [];
  try {
    const res = await fetch(base + path, { redirect: "manual", headers: { "cache-control": "no-cache" } });
    const got = res.headers.get("x-portfolio-version");
    if (res.status !== status) problems.push(`status ${res.status}, expected ${status}`);
    if (version && got !== version) problems.push(`X-Portfolio-Version ${got}, expected ${version}`);
    if (opts.noPv && /(^|,\s*)pv=/.test(res.headers.get("set-cookie") ?? "")) problems.push("sets the pv cookie");
    if (opts.indexable && /noindex/i.test(res.headers.get("x-robots-tag") ?? "")) problems.push("origin noindex leaked through");
    if (opts.location && !opts.location.test(res.headers.get("location") ?? "")) {
      problems.push(`Location ${res.headers.get("location")}`);
    }
    await res.body?.cancel();
  } catch (err) {
    problems.push(err.cause?.code ?? err.message);
  }
  if (problems.length) failed++;
  console.log(`${problems.length ? "FAIL" : "ok  "} ${path.padEnd(18)} ${problems.join("; ")}`);
}
console.log(`\n${CHECKS.length - failed}/${CHECKS.length} passed against ${base}`);
process.exitCode = failed ? 1 : 0;
