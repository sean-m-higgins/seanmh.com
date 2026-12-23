// What the specs share: a page that fails the test if anything goes wrong in
// the console or on the network, and the game frozen under `/#lab` so a whole
// run takes a second instead of a minute.
import { test as base, expect, type Page, type Route } from "@playwright/test";
import type { Frame } from "../src/scripts/game/sim/frame";
import type { InputState } from "../src/scripts/game/sim/state";

export { expect };

interface Lab {
  readonly mode: "title" | "play" | "paused" | "replay";
  readonly frame: Frame;
  controls: InputState;
  audio: { muted: boolean };
  stage: {
    backend: "webgpu" | "webgl2";
    memory: { geometries: number; textures: number };
    setQuality(tier: "low" | "medium" | "high"): Promise<void>;
    render(f: Frame, ghost: Frame | null, dt: number, realDt: number): void;
  };
  run(frames: number, fps?: number): void;
  go(): void;
  start(): void;
  autoplay(boldness?: number, seed?: number, stopAtSeconds?: number): void;
}

declare global {
  interface Window {
    __lab: Lab;
  }
}

/** The leaderboard Worker's reply, as `handleScore` in worker.js on `main` writes it. */
export interface Board {
  top: { i: string; s: number; t: number }[];
  rank?: number | null;
}

export const board = (...scores: number[]): Board => ({
  top: scores.map((s, n) => ({ i: `P${n}`, s, t: 1_760_000_000_000 + n })),
});

export const reply = (route: Route, body: Board, status = 200) =>
  route.fulfill({ status, contentType: "application/json; charset=utf-8", body: JSON.stringify(body) });

export const test = base.extend<{ problems: string[] }>({
  problems: [
    async ({ page, baseURL }, use) => {
      const problems: string[] = [];
      page.on("pageerror", (e) => problems.push(`uncaught: ${e.message}`));
      page.on("console", (m) => {
        // The leaderboard specs break this endpoint on purpose, and the browser says so
        if (m.type() === "error" && !m.location().url.endsWith("/api/score")) problems.push(`console: ${m.text()}`);
      });
      page.on("request", (r) => {
        if (/^https?:/.test(r.url()) && !r.url().startsWith(baseURL!)) problems.push(`external request: ${r.url()}`);
      });
      await page.route("**/api/score", (route) => reply(route, board()));
      await use(problems);
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});

/** Open the game frozen on its title. WebGL2 at low quality unless told otherwise: the cheapest to draw. */
export async function openLab(page: Page, options = "webgl&quality=low"): Promise<void> {
  await page.goto(`/#lab&${options}`);
  await page.waitForFunction(() => window.__lab);
}

export async function openPlaying(page: Page): Promise<void> {
  await openLab(page);
  await page.locator("#start-btn").click();
  await expect(page.locator("#hud")).toBeVisible();
}

/** Ten frames a second is the fewest the loop will not slow down for. */
export const ride = (page: Page, seconds: number) => page.evaluate((s) => window.__lab.run(s * 10, 10), seconds);

/** The autopilot plays a whole run. Same seed, same score, which is returned. */
export async function finishRun(page: Page, seed = 1, boldness = 0.6): Promise<number> {
  await page.evaluate(([b, s]) => window.__lab.autoplay(b, s), [boldness, seed] as const);
  await expect(page.locator("#screen-over")).toBeVisible();
  // One paint, so whatever the results screen starts has started
  await ride(page, 0.1);
  return page.evaluate(() => (JSON.parse(localStorage.getItem("seanmh:d-3d-game:halfpipe:v1")!) as { runs: number[] }).runs[0]!);
}

export const mode = (page: Page) => page.evaluate(() => window.__lab.mode);

/** Seconds left, as the player reads them. */
export const clock = async (page: Page) => Number(await page.locator("#hud-clock").textContent());
