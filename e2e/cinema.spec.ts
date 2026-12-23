import type { Page } from "@playwright/test";
import { expect, finishRun, openLab, ride, test } from "./game";

async function seek(page: Page, step: number) {
  await page.locator("#cinema-time").fill(String(step));
  await ride(page, 0.1);
  return page.evaluate(() => {
    const { x, y, netRot, time, score, grabbing } = window.__lab.frame;
    return { x, y, netRot, time, score, grabbing };
  });
}

test("the full replay can be scrubbed both ways and closed without losing results", async ({ page }) => {
  await openLab(page);
  await finishRun(page);
  const score = await page.locator("#over-score").textContent();
  await page.locator("#over-cinema").click();
  await expect(page.locator("#screen-over")).toBeHidden();
  await expect(page.locator("#cinema-play")).toHaveText("Pause");
  await ride(page, 1);
  await page.locator("#cinema-play").click();
  const a = await seek(page, 840);
  expect(a.time).toBeCloseTo(7);
  await seek(page, 841);
  await page.locator("#cinema-angle").selectOption("side");
  expect(await seek(page, 840)).toEqual(a);
  await page.keyboard.press("Escape");
  await expect(page.locator("#over-score")).toHaveText(score!);
  await expect(page.locator("#over-cinema")).toBeFocused();
  await expect(page.locator("#over-clip")).toBeVisible();
  await page.locator("#over-restart").click();
  await expect(page.locator("#hud")).toBeVisible();
});

test("reduced motion waits for Play and keeps the controls on a phone screen", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openLab(page);
  await finishRun(page);
  await page.locator("#over-cinema").click();
  await ride(page, 1);
  await expect(page.locator("#cinema-time")).toHaveValue("0");
  for (const control of ["close", "angle", "play", "time", "start", "end", "export"]) {
    await expect(page.locator("#cinema-" + control)).toBeInViewport({ ratio: 1 });
  }
  await page.locator("#cinema-play").click();
  await ride(page, 1);
  await expect(page.locator("#cinema-time")).not.toHaveValue("0");
  await page.locator("#cinema-close").click();
  await expect(page.locator("#screen-over")).toBeVisible();
});

test("recording runs from the marked start to the marked end at the selected angle", async ({ page }) => {
  await openLab(page);
  await finishRun(page);
  await page.locator("#over-cinema").click();
  await page.locator("#cinema-angle").selectOption("coping");
  await seek(page, 120);
  await page.locator("#cinema-start").click();
  await page.locator("#cinema-end").click();
  await expect(page.locator("#cinema-status")).toContainText("after the start");
  await seek(page, 240);
  await page.locator("#cinema-end").click();
  const file = page.waitForEvent("download");
  await page.locator("#cinema-export").click();
  await expect(page.locator("#cinema-angle")).toBeDisabled();
  await ride(page, 0.1);
  expect(await page.evaluate(() => window.__lab.frame.time)).toBeCloseTo(1.1, 1);
  // MediaRecorder needs actual browser paints. Running the entire selection
  // synchronously in the lab can stop the recorder before its first video frame.
  await page.evaluate(() => window.__lab.go());
  await expect(page.locator("#cinema-time")).toHaveValue("240");
  await expect(page.locator("#cinema-status")).toContainText("Saved as");
  expect((await file).suggestedFilename()).toMatch(/^halfpipe-run-coping\.(mp4|webm)$/);
  await expect(page.locator("#cinema-play")).toHaveText("Play");
});
