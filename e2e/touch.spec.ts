import { expect, expectMode, fight, numberIn, startBout, test } from "./game.ts";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });

test("the four ringside controls", async ({ page }) => {
  await startBout(page);
  const centres: Record<string, { x: number; y: number }> = {};
  for (const action of ["left", "duck", "right", "counter"]) {
    const box = (await page.locator(`[data-action=${action}]`).boundingBox())!;
    expect(Math.min(box.width, box.height), `${action} is big enough to hit`).toBeGreaterThanOrEqual(44);
    centres[action] = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }
  await fight(page, 3, (move) => page.touchscreen.tap(centres[move].x, centres[move].y));
  await expect.poll(() => numberIn(page.locator("#hud-score"))).toBeGreaterThanOrEqual(300);
});

test("swipes and taps on the picture", async ({ page }) => {
  await startBout(page);
  const session = await page.context().newCDPSession(page);
  const swipe = async (dx: number, dy: number) => {
    const at = (x: number, y: number) => ({ touchPoints: [{ x: 195 + x, y: 380 + y }] });
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", ...at(0, 0) });
    if (dx || dy) await session.send("Input.dispatchTouchEvent", { type: "touchMove", ...at(dx, dy) });
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  const moves = { left: [-70, 0], right: [70, 0], duck: [0, 70], counter: [0, 0] } as const;
  await fight(page, 3, (move) => swipe(moves[move][0], moves[move][1]));
  await expect.poll(() => numberIn(page.locator("#hud-score"))).toBeGreaterThanOrEqual(300);
});

test("a tap on the empty part of the card goes again", async ({ page }) => {
  await startBout(page);
  await expectMode(page, "over", 40_000);
  await page.waitForTimeout(1_000);
  await page.locator("#screen-over").tap({ position: { x: 4, y: 300 } });
  await expectMode(page, "bout");
});
