import type { Request } from "@playwright/test";
import { board, expect, finishRun, openPlaying, reply, test } from "./game";

const API = "**/api/score";
const row = (page: import("@playwright/test").Page, text: string) =>
  page.locator("#screen-over").getByRole("listitem").filter({ hasText: text });

test("claiming a place sends exactly what the Worker checks", async ({ page }) => {
  const posts: Request[] = [];
  await page.route(API, (route) => {
    if (route.request().method() === "GET") return reply(route, board(9_000_000, 10));
    posts.push(route.request());
    const { initials, score } = route.request().postDataJSON() as { initials: string; score: number };
    const { top } = board(9_000_000, 10);
    top.splice(1, 0, { i: initials, s: score, t: 1 });
    return reply(route, { top, rank: 2 });
  });
  await openPlaying(page);
  const score = await finishRun(page);
  await page.locator("#lb-initials").fill("smh");
  await page.locator("#lb-initials").press("Enter");

  await expect(row(page, "SMH")).toContainText(score.toLocaleString("en-US"));
  await expect(page.locator("#lb-form")).toBeHidden();
  expect(posts).toHaveLength(1);
  expect(await posts[0]!.headerValue("content-type")).toContain("application/json");
  const body = posts[0]!.postDataJSON() as { run: { dur: number; landings: number } };
  expect(body).toEqual({ initials: "SMH", score, run: { dur: expect.any(Number), landings: expect.any(Number) } });
  expect(body.run.landings).toBeLessThanOrEqual(body.run.dur / 3);
});

test("a score below a full board is not asked for initials", async ({ page }) => {
  await page.route(API, (route) => reply(route, board(...Array.from({ length: 10 }, (_, n) => 4_999_999 - n))));
  await openPlaying(page);
  await finishRun(page);
  await expect(row(page, "P9")).toBeVisible();
  await expect(page.locator("#lb-form")).toBeHidden();
});

for (const [name, status] of [["the Worker failing", 503], ["being rate limited", 429]] as const) {
  test(`${name} keeps the claim so it can be tried again`, async ({ page }) => {
    let broken = true;
    await page.route(API, (route) => {
      if (route.request().method() === "GET") return reply(route, board(10));
      if (broken) return route.fulfill({ status, json: { error: "no" } });
      const { initials, score } = route.request().postDataJSON() as { initials: string; score: number };
      return reply(route, { top: [{ i: initials, s: score, t: 1 }], rank: 1 });
    });
    await openPlaying(page);
    await finishRun(page);
    await page.locator("#lb-initials").fill("SMH");
    await page.locator("#lb-initials").press("Enter");
    await expect(page.locator("#lb-status")).toContainText(/again/i);
    await expect(page.locator("#lb-initials")).toHaveValue("SMH");
    broken = false;
    await page.locator("#lb-initials").press("Enter");
    await expect(row(page, "SMH")).toBeVisible();
  });
}

test("the game plays on with the leaderboard unreachable", async ({ page }) => {
  await page.route(API, (route) => route.abort());
  await openPlaying(page);
  await finishRun(page);
  await expect(page.locator("#over-score")).not.toHaveText("0");
  await expect(page.locator("#lb-form")).toBeHidden();
  await page.locator("#over-restart").click();
  await expect(page.locator("#hud")).toBeVisible();
});

test("restarting while a claim is on its way leaves the next run able to claim", async ({ page }) => {
  let answer = () => {};
  const held = new Promise<void>((done) => (answer = done));
  const posted: number[] = [];
  await page.route(API, async (route) => {
    if (route.request().method() === "POST") {
      posted.push((route.request().postDataJSON() as { score: number }).score);
      if (posted.length === 1) await held;
    }
    return reply(route, { ...board(10), rank: null });
  });
  await openPlaying(page);
  const first = await finishRun(page, 1, 0.9);
  await page.locator("#lb-initials").fill("SMH");
  await page.locator("#lb-claim").click();
  await expect.poll(() => posted).toEqual([first]);
  await page.locator("#over-restart").click();
  const second = await finishRun(page, 2, 0.3);
  await expect(page.locator("#lb-form")).toBeVisible();
  await page.locator("#lb-claim").click();
  await expect.poll(() => posted).toEqual([first, second]);
  answer();
});

test("a slow answer about an old run never touches the new one", async ({ page }) => {
  const waiting: (() => Promise<void>)[] = [];
  const posted: number[] = [];
  await page.route(API, (route) => {
    if (route.request().method() === "POST") {
      posted.push((route.request().postDataJSON() as { score: number }).score);
      return reply(route, { ...board(10), rank: null });
    }
    waiting.push(() => reply(route, board(waiting.length * 100)));
    return undefined;
  });
  await openPlaying(page);
  const first = await finishRun(page, 1, 0.9);
  await expect.poll(() => waiting.length).toBe(1);
  await page.locator("#over-restart").click();
  const second = await finishRun(page, 2, 0.3);
  expect(second).not.toBe(first);
  await expect.poll(() => waiting.length).toBe(2);

  await waiting[1]!();
  await expect(page.locator("#lb-form")).toBeVisible();
  const late = page.waitForResponse(API);
  await waiting[0]!();
  await late;
  await page.locator("#lb-initials").fill("SMH");
  await page.locator("#lb-initials").press("Enter");
  await expect.poll(() => posted).toEqual([second]);
});
