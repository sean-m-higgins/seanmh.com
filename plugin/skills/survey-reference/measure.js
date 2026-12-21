// Paste as the function body of a browser evaluate call (Playwright MCP
// browser_evaluate, or Runtime.evaluate over CDP). Returns measured design
// facts for the current page as plain JSON. Read-only.
() => {
  // Any CSS colour (rgb, oklch, color-mix...) to #rrggbb, by painting one pixel.
  const ctx = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
  const seen = new Map();
  const hex = (c) => {
    if (!c || seen.has(c)) return seen.get(c) ?? c;
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = "#000";
    ctx.fillStyle = c;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    const h = "#" + [r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("");
    const out = a === 0 ? "transparent" : a < 255 ? `${h} @${(a / 255).toFixed(2)}` : h;
    seen.set(c, out);
    return out;
  };
  const top = (values, n = 10) => {
    const counts = {};
    for (const v of values) if (v) counts[v] = (counts[v] || 0) + 1;
    return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, n);
  };
  const visible = [...document.querySelectorAll("body *")].filter((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  });
  // "p" means running text: the longest paragraph, not the first label.
  const styleOf = (sel) => {
    const el = sel === "p"
      ? [...document.querySelectorAll("p")].sort((a, b) => b.textContent.length - a.textContent.length)[0]
      : document.querySelector(sel);
    if (!el) return null;
    const s = getComputedStyle(el);
    return {
      family: s.fontFamily, size: s.fontSize, weight: s.fontWeight, lineHeight: s.lineHeight,
      tracking: s.letterSpacing, transform: s.textTransform, color: hex(s.color),
      sample: (el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 80),
    };
  };

  // Custom properties declared on :root/html, and every easing curve in CSS.
  const tokens = {};
  const curves = [];
  const unreadable = [];
  const walk = (rules) => {
    for (const rule of rules) {
      if (rule.cssRules) walk(rule.cssRules);
      if (!rule.style) continue;
      if (/^(:root|html)\b/.test(rule.selectorText || "")) {
        for (const prop of rule.style) if (prop.startsWith("--")) tokens[prop] = rule.style.getPropertyValue(prop).trim();
      }
      curves.push(...(rule.cssText.match(/cubic-bezier\([^)]*\)/g) || []));
    }
  };
  for (const sheet of document.styleSheets) {
    try { walk(sheet.cssRules); } catch { unreadable.push(sheet.href); }
  }

  const all = visible.map((el) => getComputedStyle(el));
  const timed = all.filter((s) => s.transitionDuration !== "0s" || s.animationName !== "none");
  const meta = (n) => document.querySelector(`meta[name="${n}"], meta[property="${n}"]`)?.content ?? null;

  return {
    url: location.href,
    measuredAt: new Date().toISOString().slice(0, 10),
    viewport: `${innerWidth}x${innerHeight}`,
    documentHeight: document.documentElement.scrollHeight,
    title: document.title,
    description: meta("description"),
    ogImage: meta("og:image"),
    type: Object.fromEntries(["body", "h1", "h2", "h3", "p", "nav a", "button", "small"].map((s) => [s, styleOf(s)])),
    fontsLoaded: [...new Set([...document.fonts].filter((f) => f.status === "loaded").map((f) => `${f.family} ${f.weight} ${f.style}`))],
    tokens,
    textColors: top(all.map((s) => hex(s.color))),
    backgrounds: top(all.map((s) => hex(s.backgroundColor)).filter((c) => c !== "transparent")),
    radii: top(all.map((s) => (parseFloat(s.borderRadius) >= 9999 ? "full" : s.borderRadius)).filter((r) => r !== "0px")),
    maxWidths: top(all.map((s) => s.maxWidth).filter((w) => w !== "none"), 6),
    motion: {
      transitionDurations: top(timed.map((s) => s.transitionDuration).filter((d) => d !== "0s")),
      transitionCurves: top(timed.map((s) => s.transitionTimingFunction)),
      animations: top(timed.map((s) => s.animationName).filter((a) => a !== "none")),
      curvesInCss: top(curves),
      reducedMotionRules: [...document.styleSheets].some((sh) => {
        try { return [...sh.cssRules].some((r) => /prefers-reduced-motion/.test(r.conditionText || r.media?.mediaText || "")); } catch { return false; }
      }),
    },
    structure: {
      headings: [...document.querySelectorAll("h1, h2, h3")].slice(0, 30).map((h) => `${h.tagName} ${h.textContent.trim().replace(/\s+/g, " ").slice(0, 70)}`),
      nav: [...document.querySelectorAll("nav a")].slice(0, 15).map((a) => a.textContent.trim()),
      sectionIds: [...document.querySelectorAll("section[id], main [id]")].slice(0, 20).map((s) => s.id),
      canvases: document.querySelectorAll("canvas").length,
      videos: [...document.querySelectorAll("video")].map((v) => v.currentSrc || v.querySelector("source")?.src).slice(0, 5),
    },
    libraries: Object.entries({ gsap: window.gsap, three: window.THREE, lenis: window.Lenis || window.lenis, framer: window.__framer_importFromPackage, next: window.__NEXT_DATA__, astro: document.querySelector("astro-island") })
      .filter(([, v]) => v).map(([k]) => k),
    scriptHosts: [...new Set([...document.scripts].map((s) => s.src && new URL(s.src).host).filter(Boolean))],
    unreadableStylesheets: unreadable,
  };
}
