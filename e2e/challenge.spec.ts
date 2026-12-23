import { expect, finishRun, openLab, ride, test } from "./game";

test("a friend can open the shared link without replacing the personal ghost", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { value: undefined });
    Object.defineProperty(navigator, "clipboard", { value: undefined });
  });
  await openLab(page);
  const score = await finishRun(page);
  await page.locator("#challenge-share").click();
  const link = await page.locator("#challenge-url").inputValue();
  expect(link).toContain("/?v=d-3d-game#ghost=1.");
  await finishRun(page, 2, 1);
  const saved = () => page.evaluate(() => [
    localStorage.getItem("seanmh:d-3d-game:halfpipe:ghost:v1"),
    localStorage.getItem("seanmh:d-3d-game:halfpipe:v1"),
  ]);
  const before = await saved();
  await page.goto(link);
  const points = score.toLocaleString("en-US");
  await expect(page.locator("#challenge-intro")).toContainText(points);
  await expect(page.locator("#screen-start .pitch")).toBeHidden();
  await page.locator("#start-btn").click();
  await expect(page.locator("#challenge-target")).toContainText(points);
  expect(await saved()).toEqual(before);
});

test("the invited ghost rides alongside, and the player can leave after the run", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { value: ({ url }: ShareData) => sessionStorage.setItem("link", url!) });
  });
  await openLab(page);
  await finishRun(page);
  await page.locator("#challenge-share").click();
  await page.reload();
  await page.waitForFunction(() => window.__lab);
  await page.evaluate(() => {
    localStorage.clear();
    location.hash = new URL(sessionStorage.getItem("link")!).hash;
  });
  await expect(page.locator("#challenge-title")).toBeVisible();
  await page.locator("#start-btn").click();
  await expect(page.locator("#hud")).toBeVisible();
  expect(await page.evaluate(() => {
    const { stage } = window.__lab;
    const { render } = stage;
    let seen = false;
    stage.render = (f, ghost, dt, realDt) => {
      seen = ghost !== null;
      render(f, ghost, dt, realDt);
    };
    window.__lab.run(1);
    stage.render = render;
    return seen;
  })).toBe(true);
  await finishRun(page);
  await expect(page.locator("#challenge-margin")).toHaveText("You tied the ghost.");
  await page.locator("#challenge-exit").click();
  expect(new URL(page.url()).hash).toBe("");
  await page.locator("#over-restart").click();
  await ride(page, 0.1);
  await expect(page.locator("#challenge-target")).toBeHidden();
});

test("an incompatible link still allows an ordinary run", async ({ page }) => {
  await page.goto("/?v=d-3d-game#ghost=99.bad");
  await expect(page.locator("#challenge-intro")).toContainText("still drop in");
  await page.locator("#start-btn").click();
  await expect(page.locator("#hud")).toBeVisible();
  await expect(page.locator("#challenge-target")).toBeHidden();
});
