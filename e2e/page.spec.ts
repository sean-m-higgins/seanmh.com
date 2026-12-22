import AxeBuilder from "@axe-core/playwright";
import { gzipSync } from "node:zlib";
import type { Page } from "@playwright/test";
import { byKeyboard, expect, expectMode, fight, startBout, test } from "./game.ts";

/** Walks through every screen, calling `check` on each. */
async function everyScreen(page: Page, check: (screen: string) => Promise<void>): Promise<void> {
  await page.goto("/");
  await expect(page.locator("#game-canvas")).toHaveClass(/live/);
  await check("title");
  await page.locator("#start-btn").click();
  await expectMode(page, "bout");
  await check("bout");
  await page.keyboard.press("Escape");
  await expectMode(page, "paused");
  await check("paused");
  await page.locator("#pause-restart").click();
  // The board takes no bout under five seconds, and one counter does not always buy that.
  await fight(page, 3, byKeyboard(page));
  await expectMode(page, "over", 40_000);
  await expect(page.locator("#lb-form")).toBeVisible();
  await check("over");
}

test("axe finds nothing on any screen", async ({ page }) => {
  await everyScreen(page, async (screen) => {
    // Let entrances finish: axe would measure the contrast of half-faded text.
    await page.waitForTimeout(600);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect.soft(violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.target).join(", ")}`), screen).toEqual([]);
  });
});

for (const [width, height] of [[375, 667], [768, 1024], [1440, 900], [844, 390]]) {
  test(`nothing spills sideways at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await everyScreen(page, async (screen) => {
      const spill = await page.evaluate(() => {
        const scrollers = [document.documentElement, ...document.querySelectorAll<HTMLElement>("#screen-start, #screen-pause, #screen-over")];
        return scrollers.map((element) => element.scrollWidth - element.clientWidth).filter((extra) => extra > 0);
      });
      expect.soft(spill, screen).toEqual([]);
    });
  });
}

test("the title leaves both links clickable and the instructions clear of the bell", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of [[320, 568], [600, 800], [1280, 720], [1366, 768], [1920, 1080]]) {
    await page.setViewportSize({ width, height });
    const fits = await page.evaluate(() => {
      const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
      return box(".how ol").bottom <= box("#start-btn").top &&
        box(".card .aside").bottom <= box(".signature").top &&
        [...document.querySelectorAll(".strip a")].every((link) => {
          const { left, right, bottom } = link.getBoundingClientRect();
          return right <= innerWidth && document.elementFromPoint((left + right) / 2, bottom - 1) === link;
        });
    });
    expect.soft(fits, String(width)).toBe(true);
  }
});

test("the page never moves focus on its own", async ({ page }) => {
  // Hold the game back until someone is already tabbing through the title.
  let release = () => {};
  const focused = new Promise<void>((resolve) => { release = resolve; });
  await page.route(/_astro\/main\..*\.js/, async (route) => { await focused; await route.continue(); });
  await page.goto("/", { waitUntil: "commit" });
  const link = page.locator("#screen-start a").first();
  for (const target of ["d-3d-game", "nexus"]) {
    await page.locator(`.strip a[href="/?v=${target}"]`).click({ trial: true });
  }
  await link.focus();
  release();
  await expect(page.locator("#game-canvas")).toHaveClass(/live/);
  await expect(link).toBeFocused();
});

test.describe("reduced motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("the title is one still print and the game still plays", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("#game-canvas")).toHaveClass(/live/);
    await page.waitForTimeout(1_000);
    const still = await page.screenshot();
    await page.waitForTimeout(700);
    expect((await page.screenshot()).equals(still), "nothing on the title moves").toBe(true);

    await page.locator("#start-btn").click();
    await expectMode(page, "bout");
    await fight(page, 2, byKeyboard(page));
    await expectMode(page, "over", 40_000);
  });

  test("leaving the ring goes back to a still", async ({ page }) => {
    await startBout(page);
    await page.keyboard.press("Escape");
    await page.locator("#quit-btn").click();
    await expectMode(page, "title");
    await page.waitForTimeout(1_000);
    const still = await page.screenshot();
    // Long enough for a bout left running behind the title to give itself away.
    await page.waitForTimeout(3_500);
    expect((await page.screenshot()).equals(still)).toBe(true);
  });
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the title still says what this is and leads somewhere", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "Counter" })).toBeVisible();
    await expect(page.getByRole("region", { name: "How to play" })).toBeVisible();
    await expect(page.getByRole("link", { name: "the nexus" })).toBeVisible();
    await expect(page.locator("#start-btn")).toBeHidden();
    await expect(page.locator("#screen-over")).toBeHidden();
    await expect(page.locator("#screen-pause")).toBeHidden();
    await expect(page.locator("#hud")).toBeHidden();
  });
});

test.describe("when it cannot run", () => {
  test.use({ allowedErrors: /Failed to load resource/ });

  test("no canvas: the title reads normally until the bell, then says so", async ({ page }) => {
    await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
    await page.goto("/");
    await page.waitForTimeout(500);
    await expect(page.locator("#screen-fallback")).toBeHidden();
    await page.locator("#start-btn").click();
    await expect(page.locator("#screen-fallback")).toBeVisible();
  });

  test("the game chunk fails to load", async ({ page }) => {
    await page.route(/_astro\/main\..*\.js/, (route) => route.abort());
    await page.goto("/");
    await page.locator("#start-btn").click();
    await expect(page.locator("#screen-fallback")).toBeVisible();
  });
});

test("the scripts fit the budget and nothing comes from another origin", async ({ page, baseURL }) => {
  const scripts: Promise<Buffer>[] = [];
  const foreign: string[] = [];
  page.on("response", (response) => {
    if (new URL(response.url()).pathname.endsWith(".js")) scripts.push(response.body());
  });
  page.on("request", (request) => {
    if (!request.url().startsWith(baseURL!) && !/^(data|blob):/.test(request.url())) foreign.push(request.url());
  });
  await startBout(page);
  const bytes = (await Promise.all(scripts)).reduce((sum, body) => sum + gzipSync(body).length, 0);
  console.log(`game scripts: ${(bytes / 1024).toFixed(1)} KB gzipped`);
  expect(bytes).toBeGreaterThan(5 * 1024);
  expect(bytes).toBeLessThanOrEqual(48 * 1024);
  expect(foreign).toEqual([]);
});

test("the production build prints through WebGL2, not the flat fallback", async ({ page }) => {
  await page.goto("/");
  const canvas = page.locator("#game-canvas");
  await expect(canvas).toHaveClass(/live/);
  // A canvas only ever hands back the kind of context it was first asked for.
  expect(await canvas.evaluate((element: HTMLCanvasElement) => element.getContext("webgl2")?.isContextLost())).toBe(false);
});

test("a frame of the bout costs the main thread very little", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await startBout(page);
  // Script time, not frame rate: a test machine without a GPU paints slowly
  // however good the code is. The median ignores whatever else it is doing.
  const costs = await page.evaluate(async () => {
    const real = window.requestAnimationFrame.bind(window);
    const measured: number[] = [];
    window.requestAnimationFrame = (callback) => real((now) => {
      const began = performance.now();
      callback(now);
      measured.push(performance.now() - began);
    });
    await new Promise((resolve) => setTimeout(resolve, 3_000));
    return measured.sort((a, b) => a - b);
  });
  const median = costs[Math.floor(costs.length / 2)];
  console.log(`${costs.length} frames, median ${median.toFixed(2)}ms, p95 ${costs[Math.floor(costs.length * 0.95)].toFixed(2)}ms`);
  expect(costs.length).toBeGreaterThan(30);
  expect(median).toBeLessThan(8);
});
