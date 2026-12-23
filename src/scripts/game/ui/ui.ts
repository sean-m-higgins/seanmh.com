// The seam between the game loop and the DOM. The canvas draws the world;
// HTML draws everything you read.

import type { Frame } from "../sim/frame";
import { formatScore } from "../sim/scoring";
import type { GameEvent } from "../sim/simulation";
import { thump } from "./device";
import { $ } from "./dom";
import { Hud } from "./hud";
import type { Command } from "./input";
import { ResultsScreen, type Results } from "./results";
import { layerOf, showScreen, type Screen } from "./screens";

export type { Screen } from "./screens";
export type { Results } from "./results";

/** What the player can ask for. main.ts decides whether it makes sense right now. */
export interface UiActions {
  start(practice?: boolean): void;
  togglePause(): void;
  toggleMute(): void;
  /** Resolves with the best trick as a video, or null if it was interrupted or the browser can't record. */
  recordClip(): Promise<File | null>;
}

export interface Ui {
  setPractice(on: boolean): void;
  show(screen: Screen): void;
  /** Every rendered frame while playing. */
  frame(f: Readonly<Frame>, best: number): void;
  event(e: GameEvent, f: Readonly<Frame>): void;
  results(r: Results): void;
  setMuted(muted: boolean): void;
  /** A key or gamepad button that works the screens rather than the rider. */
  command(c: Command): void;
}

const ANNOUNCE_GAP_MS = 2500;
/** Ignore a confirm this soon after a screen appears: it was meant for the ride. */
const SETTLE_MS = 700;

/** Speaks to screen readers, dropping all but the newest line when they come too fast. */
function createAnnouncer(el: HTMLElement): (text: string) => void {
  let next = "";
  let timer = 0;
  let last = -Infinity;
  const speak = () => {
    timer = 0;
    last = performance.now();
    el.textContent = next;
  };
  return (text) => {
    next = text;
    timer ||= window.setTimeout(speak, Math.max(last + ANNOUNCE_GAP_MS - performance.now(), 0));
  };
}

export function createUi(actions: UiActions): Ui {
  const hud = new Hud();
  const over = new ResultsScreen(actions.recordClip);
  const announce = createAnnouncer($("announcer"));
  let screen: Screen = "title";
  let practice = false;
  let shownAt = 0;
  let bestTrick = { points: 0, name: "" };

  $("over-restart").addEventListener("click", () => actions.start(false));
  $("pause-restart").addEventListener("click", () => actions.start());
  $("pause-practice").addEventListener("click", () => actions.start(true));
  $("pause-timed").addEventListener("click", () => actions.start(false));
  $("pause-resume").addEventListener("click", actions.togglePause);
  $("hud-pause").addEventListener("click", actions.togglePause);
  const muteButtons = document.querySelectorAll<HTMLButtonElement>("[data-mute]");
  for (const button of muteButtons) {
    button.addEventListener("click", (e) => {
      actions.toggleMute();
      // Mid-run the canvas needs the focus back, or Space would press this button
      // instead of pumping. `detail` is 0 for a keyboard press, which keeps its place
      if (screen === "play" && e.detail > 0) $("game-canvas").focus({ preventScroll: true });
    });
  }

  function moveFocus(by: 1 | -1): void {
    const stops = [...layerOf(screen).querySelectorAll<HTMLElement>("a, button, input")].filter((el) => el.checkVisibility() && !el.matches(":disabled"));
    const at = stops.indexOf(document.activeElement as HTMLElement);
    stops.at(at === -1 ? (by === 1 ? 0 : -1) : (at + by) % stops.length)?.focus();
  }

  function confirm(): void {
    if (performance.now() - shownAt < SETTLE_MS) return;
    const layer = layerOf(screen);
    const focused = document.activeElement;
    const on = layer.contains(focused) && focused instanceof HTMLElement && focused.matches("a, button");
    (on ? focused : layer.querySelector<HTMLElement>("[data-primary]"))?.click();
  }

  return {
    setPractice(on) {
      practice = on;
      document.documentElement.toggleAttribute("data-practice", on);
    },
    show(next) {
      if (screen === "over" && next !== "over") over.close();
      screen = next;
      shownAt = performance.now();
      showScreen(next);
    },
    frame: (f, best) => hud.frame(f, best),
    event(e, f) {
      if (e.type === "drop") {
        hud.reset(practice);
        bestTrick = { points: 0, name: "" };
      }
      if (e.type !== "land") return;
      const trick = hud.land(e, f);
      thump(e.result.quality);
      if (practice) return;
      if (e.points > bestTrick.points) bestTrick = { points: e.points, name: trick.name };
      announce(e.points > 0 ? `${trick.name}, ${formatScore(e.points)} points` : `Bail, ${trick.fault}`);
    },
    results(r) {
      over.open(r, bestTrick.name);
      announce(`Run over. ${formatScore(r.score)} points.`);
    },
    setMuted(muted) {
      for (const button of muteButtons) {
        button.setAttribute("aria-pressed", String(!muted));
      }
    },
    command(c) {
      if (c === "mute") actions.toggleMute();
      else if (c === "pause") actions.togglePause();
      else if (c === "restart") {
        if (screen !== "title" && screen !== "fallback") actions.start();
      } else if (screen !== "play") {
        if (c === "confirm") confirm();
        else moveFocus(c === "next" ? 1 : -1);
      }
    },
  };
}
