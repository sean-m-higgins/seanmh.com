import { expect, test as base, type Locator, type Page } from "@playwright/test";

export type Mode = "title" | "bout" | "paused" | "over";
type Move = "left" | "right" | "duck" | "counter";

interface Entry { i: string; s: number }
/** What the pretend Worker answers. Null means it is down. */
interface Board { top: Entry[] | null; rank: number | null; posted: unknown[] }

const KEYS: Record<Move, string> = { left: "ArrowLeft", right: "ArrowRight", duck: "ArrowDown", counter: "Space" };

export const test = base.extend<{ board: Board; allowedErrors: RegExp; errors: void }>({
  /** The leaderboard is always a stand-in: a test must never write to the real one. */
  board: [async ({ page }, use) => {
    const board: Board = { top: [], rank: 1, posted: [] };
    await page.route("**/api/score/boxing", async (route) => {
      if (!board.top) return route.abort();
      if (route.request().method() === "POST") {
        board.posted.push(route.request().postDataJSON());
        return route.fulfill({ json: { top: board.top, rank: board.rank } });
      }
      return route.fulfill({ json: { top: board.top } });
    });
    await use(board);
  }, { auto: true }],

  allowedErrors: [/(?!)/, { option: true }],

  /** Every test fails on any console error or uncaught exception it did not expect. */
  errors: [async ({ page, allowedErrors }, use) => {
    const seen: string[] = [];
    page.on("console", (message) => { if (message.type() === "error") seen.push(message.text()); });
    page.on("pageerror", (error) => seen.push(String(error)));
    await use();
    expect(seen.filter((text) => !allowedErrors.test(text))).toEqual([]);
  }, { auto: true }],
});

export { expect };

export async function expectMode(page: Page, mode: Mode, timeout = 5_000): Promise<void> {
  await expect(page.locator("body")).toHaveAttribute("data-mode", mode, { timeout });
}

export async function startBout(page: Page): Promise<void> {
  await page.goto("/");
  await page.locator("#start-btn").click();
  await expectMode(page, "bout");
}

export async function numberIn(locator: Locator): Promise<number> {
  return Number((await locator.textContent())?.replace(/[^\d]/g, ""));
}

let fights = 0;

/**
 * Plays with real input until the score has gone up `counters` times, throwing
 * `follow` after every counter. The page reports each cue
 * the moment #stage publishes it, because an opening is a third of a second
 * long and asking for it from out here would spend most of that.
 */
export async function fight(page: Page, counters: number, answer: (move: Move) => Promise<void>, follow: readonly Move[] = []): Promise<void> {
  const report = `cue${fights++}`;
  await page.exposeBinding(report, async (_source, cue: Move | "combo") => {
    if (cue !== "combo") return answer(cue);
    for (const move of follow) await answer(move);
  });
  await page.evaluate(({ report, counters }) => new Promise<void>((resolve, reject) => {
    const stage = document.getElementById("stage")!;
    const score = document.getElementById("hud-score")!;
    const tell = (window as unknown as Record<string, (cue: string) => void>)[report];
    let landed = 0;
    const cues = new MutationObserver(() => { if (stage.dataset.cue) tell(stage.dataset.cue); });
    const scores = new MutationObserver(() => {
      if (++landed < counters) return;
      cues.disconnect();
      scores.disconnect();
      resolve();
    });
    cues.observe(stage, { attributeFilter: ["data-cue"] });
    scores.observe(score, { childList: true, characterData: true, subtree: true });
    if (stage.dataset.cue) tell(stage.dataset.cue);
    new MutationObserver(() => {
      if (document.body.dataset.mode === "over") reject(new Error(`the bout ended after ${landed} counters`));
    }).observe(document.body, { attributeFilter: ["data-mode"] });
  }), { report, counters });
}

export const byKeyboard = (page: Page) => (move: Move) => page.keyboard.press(KEYS[move]);
