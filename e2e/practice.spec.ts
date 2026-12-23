import { clock, expect, finishRun, mode, openLab, openPlaying, ride, test } from "./game";

test("practice keeps going without writing scores, lessons, or ghosts", async ({ page }) => {
  // Seed a real personal best, then keep the same storage for the practice session.
  await openLab(page);
  await finishRun(page);
  await page.reload();
  await page.waitForFunction(() => window.__lab);
  const saved = () => page.evaluate(() => ({ ...localStorage }));
  const before = await saved();
  const scoreRequests: string[] = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/api/score")) scoreRequests.push(r.method());
  });

  await page.locator("#practice-btn").click();
  await expect(page.locator("#practice-intro")).toBeVisible();
  await expect(page.locator("#hud-clock")).toBeHidden();
  await expect(page.locator("#hud-score")).toBeHidden();
  await page.keyboard.down("Space");
  await ride(page, 10);
  await expect(page.locator("#practice-detail")).toHaveText("0° off flat · Grab held too long");
  await expect(page.locator("#practice-tip")).toHaveText("Let go before you touch down.");
  await page.keyboard.up("Space");
  await ride(page, 55);
  expect(await mode(page)).toBe("play");
  expect(await page.evaluate(() => window.__lab.frame.time)).toBeGreaterThan(64);
  await page.keyboard.press("r");
  await expect(page.locator("#practice-intro")).toBeVisible();
  await expect(page.locator("#practice-landing")).toBeEmpty();
  await page.keyboard.press("Escape");
  await page.locator("#pause-timed").click();
  await ride(page, 1);
  expect(await clock(page)).toBeCloseTo(39, 0);
  await expect(page.locator("#hud-score")).toHaveText("0");
  await expect(page.locator("#practice")).toBeHidden();
  expect(await saved()).toEqual(before);
  expect(scoreRequests).toEqual([]);
});

test("switching from a paused run opens practice on a small screen", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openPlaying(page);
  await page.locator("#hud-pause").click();
  await page.locator("#pause-practice").click();
  await expect(page.locator("#practice-intro")).toBeInViewport();
  await page.keyboard.down("Space");
  await ride(page, 8);
  await page.keyboard.up("Space");
  await expect(page.locator("#practice-feedback")).toBeInViewport({ ratio: 1 });
  await page.locator("#hud-pause").click();
  await expect(page.locator("#pause-timed")).toBeVisible();
  await page.locator("#pause-resume").click();
  await expect(page.locator("#practice-landing")).toHaveText(/Attempt \d+/);
});
