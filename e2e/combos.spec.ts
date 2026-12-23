import { byKeyboard, expect, expectMode, fight, numberIn, startBout, test } from "./game.ts";

test("a named combination by keyboard: called, scored, sent to the board and remembered", async ({ page, board }) => {
  await startBout(page);
  await fight(page, 4, byKeyboard(page), ["left", "right", "counter"]);
  await expect(page.locator(".calls--them b")).toHaveText("Hotfix");
  expect(await numberIn(page.locator("#hud-score"))).toBeGreaterThanOrEqual(400);
  // One counter, and two notches for the finisher.
  await expect(page.locator("#hud-notches .landed")).toHaveCount(3);

  await page.keyboard.press("p");
  await expect(page.locator("[data-combo=Hotfix]")).toHaveAttribute("data-landed", "");
  await expect(page.locator("[data-combo=Rollback]")).not.toHaveAttribute("data-landed");
  await page.keyboard.press("p");

  await expectMode(page, "over", 40_000);
  await expect(page.locator("#over-combo")).toHaveText("4");
  await page.locator("#lb-initials").fill("ABC");
  await page.locator("#lb-initials").press("Enter");
  await expect.poll(() => board.posted.length).toBe(1);
  expect(board.posted[0]).toMatchObject({ run: { counters: 4, maxChain: 1 } });

  await page.reload();
  await page.locator("#start-btn").click();
  await expectMode(page, "bout");
  await page.waitForTimeout(2_300);
  await page.keyboard.press("p");
  await expect(page.locator("[data-combo=Hotfix]")).toHaveAttribute("data-landed", "");
});

test("hammering space breaks the combo after the double jab", async ({ page }) => {
  await startBout(page);
  await fight(page, 3, byKeyboard(page), Array(8).fill("counter"));
  await expect(page.locator(".calls--you small")).toHaveText("wrong order");
  await expect(page.locator("#hud-notches .landed")).toHaveCount(1);
  await expect(page.locator("#hud-chain")).toHaveText("×1.0");
  await expect(page.locator(".calls--you b")).not.toHaveText("Whiff");
});

test.describe("by touch", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });

  test("the ringside buttons become punches while he is open", async ({ page }) => {
    await startBout(page);
    const labels = () => page.locator("[data-action]").evaluateAll((all) => all.map((each) => (each as HTMLElement).innerText.toLowerCase().trim()));
    expect(await labels()).toEqual(["slip left", "duck", "slip right", "counter"].map((label) => expect.stringContaining(label.split(" ")[0])));
    const spots: Record<string, [number, number]> = {};
    for (const move of ["left", "duck", "right", "counter"]) {
      const box = (await page.locator(`[data-action=${move}]`).boundingBox())!;
      spots[move] = [box.x + box.width / 2, box.y + box.height / 2];
    }
    // Read in the page the moment he opens up: asking from out here would cost the opening.
    await page.evaluate(() => {
      const stage = document.getElementById("stage")!;
      new MutationObserver(() => {
        if (stage.dataset.cue !== "combo") return;
        document.body.dataset.open = [...document.querySelectorAll<HTMLElement>("[data-action]")].map((each) => each.innerText.toLowerCase().trim()).join(" ");
      }).observe(stage, { attributeFilter: ["data-cue"] });
    });
    await fight(page, 4, (move) => page.touchscreen.tap(...spots[move]), ["right", "left", "duck"]);
    await expect(page.locator("body")).toHaveAttribute("data-open", "hook body overhand jab");
    await expect(page.locator(".calls--them b")).toHaveText("Rollback");
  });
});
