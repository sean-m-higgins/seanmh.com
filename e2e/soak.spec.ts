import type { Page } from "@playwright/test";
import { expect, finishRun, openPlaying, ride, test } from "./game";

async function measure(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("HeapProfiler.collectGarbage");
  const { usedSize } = await cdp.send("Runtime.getHeapUsage");
  await cdp.detach();
  const gpu = await page.evaluate(() => {
    const { geometries, textures } = window.__lab.stage.memory;
    return { geometries, textures };
  });
  return { gpu, heapMB: usedSize / 1e6 };
}

/** A run, its replay, and the start of the next one with the ghost alongside. */
async function playAgain(page: Page, seed: number) {
  await finishRun(page, seed, 0.5);
  await ride(page, 3);
  await page.locator("#over-restart").click();
  await ride(page, 1);
}

test("ten restarts leave nothing behind", async ({ page }) => {
  await openPlaying(page);
  await playAgain(page, 1); // fills caches and brings out the ghost
  const before = await measure(page);
  for (let seed = 2; seed <= 11; seed++) await playAgain(page, seed);
  const after = await measure(page);
  expect(after.gpu).toEqual(before.gpu);
  expect(after.heapMB - before.heapMB).toBeLessThan(2);
});

test("changing quality gives back what the old tier used", async ({ page }) => {
  const CHANGES = 10; // more than the governor can make in a session
  await openPlaying(page);
  const change = async (tier: "low" | "medium" | "high") => {
    await page.evaluate((t) => window.__lab.stage.setQuality(t), tier);
    await ride(page, 0.3);
  };
  for (const tier of ["medium", "high", "low"] as const) await change(tier);
  const before = await measure(page);
  for (let i = 0; i < CHANGES; i++) await change(i % 2 ? "low" : "medium");
  const after = await measure(page);
  expect(after.gpu).toEqual(before.gpu);
  // three.js keeps its bookkeeping for a discarded pass while the scene's materials live: about 0.3 MB a change
  expect(after.heapMB - before.heapMB).toBeLessThan(0.5 * CHANGES);
});
