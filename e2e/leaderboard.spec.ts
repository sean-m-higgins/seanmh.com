import { byKeyboard, expect, expectMode, fight, startBout, test } from "./game.ts";

const full = (lowest: number) => Array.from({ length: 10 }, (_, index) => ({ i: `P${index}`, s: lowest + (9 - index) * 100 }));

test("a score that makes the cut is submitted once, in the shape the Worker expects", async ({ page, board }) => {
  board.top = full(50);
  board.rank = 3;
  await startBout(page);
  await fight(page, 2, byKeyboard(page));
  await expectMode(page, "over", 40_000);
  await expect(page.locator("#lb-form")).toBeVisible();

  // R and S are letters here, not a restart and a duck.
  await page.locator("#lb-initials").fill("");
  await page.locator("#lb-initials").pressSequentially("rs");
  await expectMode(page, "over");
  await page.locator("#lb-initials").press("Enter");
  await expect(page.locator("#lb-status")).toContainText("3");
  await expect(page.locator("#lb-form")).toBeHidden();

  expect(board.posted).toHaveLength(1);
  expect(board.posted[0]).toEqual({
    initials: "RS",
    score: expect.any(Number),
    run: { dur: expect.any(Number), counters: 2, maxChain: expect.any(Number), hits: expect.any(Number) },
  });
});

test("a score under the cut sees the board but no form", async ({ page, board }) => {
  board.top = full(900_000);
  await startBout(page);
  await fight(page, 1, byKeyboard(page));
  await expectMode(page, "over", 40_000);
  await expect(page.locator("#lb-list > li")).toHaveCount(10);
  await expect(page.locator("#lb-form")).toBeHidden();
});

test.describe("when the Worker is down", () => {
  test.use({ allowedErrors: /Failed to load resource/ });

  test("the board stays away and the game does not notice", async ({ page, board }) => {
    board.top = null;
    await startBout(page);
    await fight(page, 1, byKeyboard(page));
    await expectMode(page, "over", 40_000);
    await page.waitForTimeout(500);
    await expect(page.locator("#over-lb")).toBeHidden();
    await expect(page.locator("#over-score")).toBeVisible();
  });

  test("a failed submit can be tried again", async ({ page, board }) => {
    await startBout(page);
    await fight(page, 3, byKeyboard(page));
    await expectMode(page, "over", 40_000);
    await page.locator("#lb-initials").fill("SMH");
    board.top = null;
    await page.locator("#lb-initials").press("Enter");
    await expect(page.locator("#lb-status")).not.toBeEmpty();
    await expect(page.locator("#lb-form")).toBeVisible();
    board.top = full(50);
    await page.locator("#lb-initials").press("Enter");
    await expect(page.locator("#lb-form")).toBeHidden();
    expect(board.posted).toHaveLength(1);
  });
});
