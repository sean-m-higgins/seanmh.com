import { expect, openLab, ride, test } from "./game";

for (const [backend, options] of [["webgpu", ""], ["webgl2", "webgl"]] as const) {
  test(`draws the title and a run on ${backend}`, async ({ page }) => {
    await openLab(page, options);
    expect(await page.evaluate(() => window.__lab.stage.backend)).toBe(backend);
    await page.evaluate(() => window.__lab.start());
    await ride(page, 3);
    // A blank canvas compresses to almost nothing
    expect((await page.locator("#game-canvas").screenshot()).length).toBeGreaterThan(20_000);
  });
}

test("plays in real time without the lab", async ({ page }) => {
  await page.goto("/");
  await page.locator("#start-btn").click();
  await expect(page.locator("#hud")).toBeVisible();
  await expect(page.locator("#hud-clock")).toHaveText(/^3[89]/);
});

test("a second press while the game is still loading does not start it twice", async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  await page.route(/_astro\/main\..*\.js/, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto("/#lab&webgl&quality=low");
  const start = page.locator("#start-btn");
  await start.click();
  await start.dispatchEvent("click");
  release();
  await expect(page.locator("#hud")).toBeVisible();
  expect(await page.evaluate(() => window.__lab.mode)).toBe("play");
  await ride(page, 1);
  expect(await page.evaluate(() => window.__lab.frame.time)).toBeCloseTo(1, 1);
});

test("a dropped connection while the rider loads gets a second try", async ({ page, problems }) => {
  let tries = 0;
  await page.route(/tailor\.worker/, (route) => (++tries === 1 ? route.abort() : route.continue()));
  await page.goto("/#lab&webgl&quality=low");
  await page.waitForFunction(() => window.__lab);
  expect(tries).toBe(2);
  problems.length = 0; // the browser reports the drop itself
});

test.describe("without a GPU", () => {
  test("says so and points at the rest of the site", async ({ page, problems }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "gpu", { value: undefined });
      HTMLCanvasElement.prototype.getContext = () => null;
    });
    await page.goto("/");
    await page.locator("#start-btn").click();
    const card = page.locator("#screen-fallback");
    await expect(card).toBeVisible();
    await expect(page.locator("#screen-start")).toBeHidden();
    await expect(card.getByRole("link").first()).toBeVisible();
    // Reporting the reason to the console is right here; an uncaught error would not be
    expect(problems.filter((p) => p.startsWith("uncaught"))).toEqual([]);
    problems.length = 0;
  });
});

test.describe("reduced motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("nothing moves until the player drops in, then the game plays", async ({ page }) => {
    await page.goto("/");
    const endless = () =>
      page.evaluate(() =>
        document.getAnimations().filter((a) => a.effect?.getComputedTiming().endTime === Infinity).length
      );
    expect(await endless()).toBe(0);
    await page.locator("#start-btn").click();
    await expect(page.locator("#hud-clock")).toHaveText(/^3[89]/);
    expect(await endless()).toBe(0);
  });
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the title, the reason, and the ways out are on screen", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: /half\s*pipe/i })).toBeVisible();
    await expect(page.getByText(/needs JavaScript to run/i)).toBeInViewport();
    await expect(page.locator("a[href*='?v=']").first()).toBeInViewport({ ratio: 1 });
    for (const id of ["#hud", "#screen-over", "#screen-fallback"]) await expect(page.locator(id)).toBeHidden();
  });
});
