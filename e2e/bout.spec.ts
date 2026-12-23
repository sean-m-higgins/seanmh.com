import { byKeyboard, expect, expectMode, fight, numberIn, startBout, test } from "./game.ts";

test("a whole bout on the keyboard: score, final bell, and back in with R", async ({ page }) => {
  await startBout(page);
  await fight(page, 4, byKeyboard(page));
  await expect.poll(() => numberIn(page.locator("#hud-score"))).toBeGreaterThanOrEqual(400);
  const score = await numberIn(page.locator("#hud-score"));

  // Hands down: the pressure runs out and the bell goes.
  await expectMode(page, "over", 40_000);
  expect(await numberIn(page.locator("#over-score"))).toBe(score);

  await page.keyboard.press("r");
  await expectMode(page, "bout");
  await expect(page.locator("#hud-score")).toHaveText("0");
  await expect(page.locator("#screen-over")).toBeHidden();
});

test("a personal best survives a reload", async ({ page }) => {
  await startBout(page);
  await fight(page, 1, byKeyboard(page));
  await expectMode(page, "over", 40_000);
  const score = await numberIn(page.locator("#over-score"));
  expect(score).toBeGreaterThan(0);
  await page.reload();
  await expect(page.locator("#start-best")).toContainText(score.toLocaleString("en-US"));
});

test("the first bout waits for the player to arrive, and early keys cost nothing", async ({ page }) => {
  await startBout(page);
  const waited = page.evaluate(() => new Promise<number>((resolve) => {
    const start = performance.now();
    new MutationObserver(() => resolve(performance.now() - start))
      .observe(document.getElementById("stage")!, { attributeFilter: ["data-cue"] });
  }));
  for (const key of ["Space", "ArrowLeft", "ArrowDown"]) await page.keyboard.press(key);
  await expect(page.locator("#hud-beat")).toHaveAttribute("data-beat", "next");
  const pressure = page.locator("#hud-pressure");
  await expect(pressure).toHaveAttribute("aria-valuenow", "70");
  expect(await waited).toBeGreaterThan(1_200);
  await expect(page.locator("#hud-beat")).not.toHaveAttribute("data-beat");
});

test("a score is kept even when R comes before the card does", async ({ page }) => {
  await startBout(page);
  await fight(page, 1, byKeyboard(page));
  const score = await numberIn(page.locator("#hud-score"));
  // The last blow has landed, and the card is held back a moment so it can be seen.
  await expect(page.locator("#hud-say")).toContainText("Final bell", { timeout: 40_000 });
  await page.keyboard.press("r");
  await expect(page.locator("#hud-score")).toHaveText("0");
  await expectMode(page, "bout");
  await page.reload();
  await expect(page.locator("#start-best")).toContainText(score.toLocaleString("en-US"));
});

test("ten counters bring in the next opponent and save the knockdown for replay", async ({ page }) => {
  await startBout(page);
  const first = await page.locator("#hud-foe").textContent();
  await fight(page, 10, byKeyboard(page));
  await expect(page.locator("#hud-foe")).not.toHaveText(first ?? "", { timeout: 8_000 });
  await expectMode(page, "bout");
  await page.keyboard.press("p");
  await expect(page.locator("#corner-tip")).toContainText("Kid Latency");
  await page.keyboard.press("p");
  await expectMode(page, "over", 40_000);
  await page.setViewportSize({ width: 844, height: 390 });
  const replay = page.locator("#replay-btn");
  await expect(replay).toContainText("Knockdown");
  await replay.click();
  await expect(page.locator(".record")).toBeHidden();
  await expect(page.locator("#over-restart")).toBeInViewport();
  await expect(page.locator(".record")).toBeVisible({ timeout: 12_000 });
  await expect(page.locator("#over-dropped")).toHaveText("1");
});

test("a tap at the final bell does not skip the score", async ({ page }) => {
  await startBout(page);
  // Tap the way a player would, straight through the bell and the moment after it.
  await page.evaluate(() => {
    const card = document.getElementById("screen-over")!;
    let shown = 0;
    const tap = () => {
      // A skipped card would be followed by another bout and another card, so it is noted here.
      if (shown && document.body.dataset.mode !== "over") document.body.dataset.skipped = "true";
      if (document.body.dataset.mode === "over") {
        shown ||= performance.now();
        if (performance.now() - shown > 600) return;
        card.click();
        document.getElementById("over-restart")!.click();
      }
      requestAnimationFrame(tap);
    };
    tap();
  });
  await expectMode(page, "over", 40_000);
  await page.waitForTimeout(1_200);
  await expectMode(page, "over");
  await expect(page.locator("body")).not.toHaveAttribute("data-skipped");
  await page.locator("#over-restart").click();
  await expectMode(page, "bout");
});

test.describe("pause", () => {
  test("Escape and P hold the bout exactly where it was", async ({ page }) => {
    await startBout(page);
    // The bar as drawn, from 0 to 1. The meter's own value moves in tens, too coarse for this.
    const drawn = () => page.locator("#hud-pressure-fill").evaluate((bar) => new DOMMatrix(bar.style.transform).a);
    for (const key of ["Escape", "p"]) {
      await page.keyboard.press(key);
      await expectMode(page, "paused");
      await expect(page.locator("#resume-btn")).toBeFocused();
      const held = await drawn();
      // Nothing is drawn during a pause, so the proof is the first value drawn after it.
      const next = page.locator("#hud-pressure-fill").evaluate((bar) => new Promise<number>((resolve) => {
        new MutationObserver(() => resolve(new DOMMatrix(bar.style.transform).a)).observe(bar, { attributeFilter: ["style"] });
      }));
      await page.waitForTimeout(1_000);
      await page.keyboard.press(key);
      await expectMode(page, "bout");
      // A second of leaked time would be worth 0.05.
      expect(Math.abs(await next - held)).toBeLessThan(0.02);
    }
  });

  test("losing the window or hiding the tab pauses, and coming back does not resume by itself", async ({ page }) => {
    await startBout(page);
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await expectMode(page, "paused");
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expectMode(page, "paused");
    await page.locator("#resume-btn").click();
    await expectMode(page, "bout");
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { value: true, configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expectMode(page, "paused");
  });

  test("the pause button, restart and quit", async ({ page }) => {
    await startBout(page);
    await fight(page, 1, byKeyboard(page));
    await page.locator("#pause-btn").click();
    await expectMode(page, "paused");
    await page.locator("#pause-restart").click();
    await expectMode(page, "bout");
    await expect(page.locator("#hud-score")).toHaveText("0");

    await page.keyboard.press("p");
    await page.keyboard.press("r");
    await expectMode(page, "bout");
    await expect(page.locator("#screen-pause")).toBeHidden();

    await page.locator("#pause-btn").click();
    await page.locator("#quit-btn").click();
    await expectMode(page, "title");
    await expect(page.locator("#start-btn")).toBeFocused();
    await page.keyboard.press("Enter");
    await expectMode(page, "bout");
  });
});

test("sound: M and the button agree, and the choice survives a reload", async ({ page }) => {
  const button = page.locator("#mute-btn");
  const look = () => button.evaluate((element) => `${element.getAttribute("aria-pressed")} ${element.getAttribute("aria-label")} ${element.textContent}`);
  await startBout(page);
  const on = await look();
  await page.keyboard.press("m");
  const off = await look();
  expect(off).not.toBe(on);

  await startBout(page);
  expect(await look()).toBe(off);
  await button.click();
  expect(await look()).toBe(on);
  // The click must not leave Space pressing the sound button instead of punching.
  await page.keyboard.press("Space");
  expect(await look()).toBe(on);
});

test("keys with modifiers and keys on the menus are left to the browser", async ({ page }) => {
  await startBout(page);
  await fight(page, 1, byKeyboard(page));
  await page.evaluate(() => window.addEventListener("keydown", (event) => {
    document.documentElement.dataset.prevented = String(event.defaultPrevented);
  }));
  const html = page.locator("html");
  await page.keyboard.press("ArrowDown");
  await expect(html).toHaveAttribute("data-prevented", "true");
  await page.keyboard.press("Meta+ArrowLeft");
  await expect(html).toHaveAttribute("data-prevented", "false");
  await page.keyboard.press("Escape");
  await expectMode(page, "paused");
  await page.keyboard.press("ArrowDown");
  await expect(html).toHaveAttribute("data-prevented", "false");
});

test("a gamepad can start, fight and pause", async ({ page }) => {
  await page.addInitScript(() => {
    const pad = { index: 0, axes: [0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false })) };
    navigator.getGamepads = () => [pad] as unknown as Gamepad[];
    Object.assign(window, { pad });
  });
  await page.goto("/");
  await expect(page.locator("#game-canvas")).toHaveClass(/live/);
  await page.evaluate(() => {
    const { pad } = window as unknown as { pad: unknown };
    window.dispatchEvent(Object.assign(new Event("gamepadconnected"), { gamepad: pad }));
  });
  const press = (index: number) => page.evaluate(async (button) => {
    const { pad } = window as unknown as { pad: { buttons: { pressed: boolean }[] } };
    const frame = () => new Promise(requestAnimationFrame);
    pad.buttons[button].pressed = true;
    await frame(); await frame();
    pad.buttons[button].pressed = false;
    await frame(); await frame();
  }, index);
  await press(0);
  await expectMode(page, "bout");
  await fight(page, 2, (move) => press({ counter: 0, duck: 13, left: 14, right: 15 }[move]));
  await expect.poll(() => numberIn(page.locator("#hud-score"))).toBeGreaterThanOrEqual(200);
  await press(9);
  await expectMode(page, "paused");
  await press(15);
  await press(15);
  await expect(page.locator("#quit-btn")).toBeFocused();
  await press(0);
  await expectMode(page, "title");
  await press(15);
  await press(0);
  await expect(page.locator("#screen-gym")).toBeVisible();
  await press(15);
  await press(0);
  await expect(page.locator("#gym-label")).toHaveText("Slip left");
  await expect(page.locator("#stage")).toHaveAttribute("data-cue", "left");
  await press(14);
  await press(0);
  await expect(page.locator("#gym-reps")).toHaveText("1 rep");
});
