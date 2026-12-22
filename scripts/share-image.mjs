// Prints public/og-counter.jpg from the real game: node scripts/share-image.mjs [dev server url]
// Needs `npm run dev`, because staging the moment uses the dev-only window.__counter.
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const url = process.argv[2] ?? "http://localhost:4321";
const path = fileURLToPath(new URL("../public/og-counter.jpg", import.meta.url));

/** The short bill, minus everything that would be too small to read in a feed. */
const FOR_THE_FEED = `
  :root { --strip: 2.25rem !important; --foot: 2.25rem !important; --title-w: 660px !important; }
  .bill { grid-template: ". ." var(--strip) "title art" var(--title-cap) "card art" 1fr "sign art" var(--foot) / var(--title-w) 1fr !important; }
  .bill .card { justify-content: space-between; padding: 24px 0 0 !important; }
  .bill .card ol { grid-template-columns: repeat(3, 1fr) !important; gap: 18px 20px !important; }
  .bill :is(.strip, .how, .bell, .signature, .card .aside), astro-dev-toolbar { display: none !important; }
`;

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.goto(url);
await page.waitForFunction(() => window.__counter);
await page.addStyleTag({ content: FOR_THE_FEED });
await page.waitForTimeout(1500);
await page.evaluate(() => {
  const game = window.__counter;
  game.freeze(true);
  game.set({ phase: "counter", phaseTime: 0.1, phaseDuration: 0.36, opponent: 5, chain: 6, heat: 0.5, damage: 4 });
  game.step(0.2);
  game.event({ type: "counter", quality: "perfect", points: 300 });
  game.step(0.16);
});
await page.waitForTimeout(300);
await page.screenshot({ path, type: "jpeg", quality: 82 });
await browser.close();
