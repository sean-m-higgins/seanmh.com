import { clock, expect, finishRun, mode, openLab, openPlaying, ride, test } from "./game";

test("a whole run from the keyboard: drop in, ride, results, restart", async ({ page }) => {
  await openLab(page);
  await page.locator("#start-btn").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#screen-start")).toBeHidden();

  await page.keyboard.down("Space");
  await ride(page, 10);
  await expect(page.locator("#hud-score")).not.toHaveText("0");
  expect(await clock(page)).toBeCloseTo(30, 0);
  await page.keyboard.up("Space");
  await ride(page, 60);

  await expect(page.locator("#screen-over")).toBeVisible();
  await expect(page.locator("#over-score")).not.toHaveText("0");
  await page.keyboard.press("r");
  await expect(page.locator("#screen-over")).toBeHidden();
  await expect(page.locator("#hud")).toBeVisible();
  await ride(page, 1);
  await expect(page.locator("#hud-score")).toHaveText("0");
  expect(await clock(page)).toBeCloseTo(39, 0);
});

test("arrow keys steer, and let go when the key does", async ({ page }) => {
  await openPlaying(page);
  const dir = () => page.evaluate(() => window.__lab.controls.dir);
  await page.keyboard.down("ArrowLeft");
  expect(await dir()).toBe(-1);
  await page.keyboard.down("ArrowRight");
  expect(await dir()).toBe(0);
  await page.keyboard.up("ArrowLeft");
  expect(await dir()).toBe(1);
  await page.evaluate(() => window.dispatchEvent(new Event("blur"))); // cmd-tab: the key-up goes elsewhere
  expect(await dir()).toBe(0);
});

test("hiding the tab pauses, and the run waits for the player", async ({ page }) => {
  await openPlaying(page);
  await ride(page, 5);
  const paused = await clock(page);
  const setHidden = (hidden: boolean) =>
    page.evaluate((h) => {
      Object.defineProperty(document, "hidden", { configurable: true, value: h });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
  await setHidden(true);
  await setHidden(false);
  expect(await mode(page)).toBe("paused");
  await expect(page.getByRole("heading", { name: "Paused" })).toBeVisible();
  await ride(page, 5);
  expect(await clock(page)).toBe(paused);
  await page.keyboard.press("Escape");
  expect(await mode(page)).toBe("play");
  await ride(page, 1);
  expect(await clock(page)).toBeLessThan(paused);
});

test("mute sticks across a reload", async ({ page }) => {
  await openPlaying(page);
  const muted = () => page.evaluate(() => window.__lab.audio.muted);
  expect(await muted()).toBe(false);
  await page.keyboard.press("m");
  expect(await muted()).toBe(true);
  await page.keyboard.press("p");
  const sound = page.locator("#screen-pause").getByRole("button", { name: /sound/i });
  await expect(sound).toHaveAttribute("aria-pressed", "false");
  await page.reload();
  await page.waitForFunction(() => window.__lab);
  expect(await muted()).toBe(true);
});

test("muting with the mouse leaves Space with the rider", async ({ page }) => {
  await openPlaying(page);
  const lab = () => page.evaluate(() => ({ muted: window.__lab.audio.muted, pumping: window.__lab.controls.action }));
  await page.locator("#hud").getByRole("button", { name: /sound/i }).click();
  await page.keyboard.down("Space");
  expect(await lab()).toEqual({ muted: true, pumping: true });
  await page.keyboard.up("Space");
  expect(await lab()).toEqual({ muted: true, pumping: false });
});

test("a gamepad drops in, pumps, pauses, and lets go when it is unplugged", async ({ page }) => {
  await page.addInitScript(() => {
    const pad = { connected: true, axes: [0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false })) };
    navigator.getGamepads = () => (pad.connected ? [pad] : []) as unknown as Gamepad[];
    Object.assign(window, { pad });
  });
  const A = 0;
  const START = 9;
  const press = (button: number, pressed: boolean) =>
    page.evaluate(([b, p]) => void ((window as any).pad.buttons[b].pressed = p), [button, pressed] as const);
  const tap = async (button: number, then: string) => {
    await press(button, true);
    await expect.poll(() => mode(page)).toBe(then);
    await press(button, false);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  };
  const pumping = () => page.evaluate(() => window.__lab.controls.action);

  await openLab(page);
  await page.waitForTimeout(750); // a press sooner than this was meant for the ride
  await tap(A, "play");
  await tap(START, "paused");
  await tap(START, "play");
  await page.evaluate(() => void ((window as any).pad.axes[0] = -1));
  await press(A, true);
  await expect.poll(pumping).toBe(true);
  expect(await page.evaluate(() => window.__lab.controls.dir)).toBe(-1);
  await page.evaluate(() => void ((window as any).pad.connected = false));
  await expect.poll(pumping).toBe(false);
  expect(await page.evaluate(() => window.__lab.controls.dir)).toBe(0);
});

test("the best run comes back as a ghost on the next one", async ({ page }) => {
  await openPlaying(page);
  const ghost = () =>
    page.evaluate(() => {
      const { stage } = window.__lab;
      const { render } = stage;
      let seen: number | null = null;
      stage.render = (f, g, dt, realDt) => {
        seen = g && g.x;
        render(f, g, dt, realDt);
      };
      window.__lab.run(20);
      stage.render = render;
      return seen;
    });
  expect(await ghost()).toBeNull();
  await finishRun(page);
  await page.locator("#over-restart").click();
  expect(await ghost()).not.toBeNull();
});

test("a browser that refuses storage still plays", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", { get: () => { throw new DOMException("denied", "SecurityError"); } });
  });
  await openPlaying(page);
  await page.evaluate(() => window.__lab.autoplay(0.6, 1));
  await expect(page.locator("#over-score")).not.toHaveText("0");
});

test("keyboard play survives denied gamepad access and unavailable sound", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.getGamepads = () => { throw new DOMException("denied", "SecurityError"); };
    Object.defineProperty(window, "AudioContext", { value: undefined });
    Object.defineProperty(window, "OfflineAudioContext", { value: undefined });
  });
  await openPlaying(page);
  await page.keyboard.down("Space");
  await ride(page, 10);
  await expect(page.locator("#hud-score")).not.toHaveText("0");
  await page.keyboard.up("Space");
  await page.keyboard.press("r");
  expect(await mode(page)).toBe("play");
});
