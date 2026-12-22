import { expect, finishRun, openLab, test } from "./game";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test("two thumbs: hold to pump, drag to steer", async ({ page }) => {
  await openLab(page);
  await page.locator("#start-btn").tap();
  const pump = page.locator("#pump-btn");
  await expect(pump).toBeVisible();

  const box = (await pump.boundingBox())!;
  const right = { x: box.x + box.width / 2, y: box.y + box.height / 2, id: 1 };
  const left = { x: 90, y: 600, id: 2 };
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", touchPoints: { x: number; y: number; id: number }[]) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
  const state = () => page.evaluate(() => ({ ...window.__lab.controls }));

  await touch("touchStart", [right]);
  await touch("touchStart", [right, left]);
  await touch("touchMove", [right, { ...left, x: left.x + 60 }]);
  await expect.poll(state).toEqual({ dir: 1, action: true });
  await touch("touchEnd", [left]);
  await expect.poll(state).toEqual({ dir: 0, action: true });
  await touch("touchEnd", []);
  await expect.poll(state).toEqual({ dir: 0, action: false });
});

test("results fit the phone and the way back in is on screen", async ({ page }) => {
  await openLab(page);
  await page.locator("#start-btn").tap();
  // The button starts the run a moment later; finishing one before that would be replaced by it
  await expect(page.locator("#hud")).toBeVisible();
  await finishRun(page);
  await expect(page.locator("#over-restart")).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.locator("#over-restart").tap();
  await expect(page.locator("#hud")).toBeVisible();
});

test("a new result opens at the score after scrolling to restart", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 380 });
  await openLab(page);
  await finishRun(page);
  await page.locator("#over-restart").tap();
  await expect(page.locator("#hud")).toBeVisible();
  await finishRun(page);
  await expect(page.locator("#over-title")).toBeInViewport({ ratio: 1 });
});
