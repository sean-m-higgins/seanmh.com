import type { CombatEvent, GameState } from "../combat.ts";
import type { Inks } from "./inks.ts";

/** Everything on the canvas shares one 1000 × 650 world, y down. */
export const WORLD = {
  width: 1000,
  height: 650,
  /** Where the fighters' feet sit. */
  floor: 520,
  playerX: 330,
  opponentX: 675,
  /** The box that must stay visible for an exchange to read. */
  action: { left: 210, right: 790, top: 90, bottom: 560 },
} as const;

export interface Point { x: number; y: number }

/** What the page is showing. Mirrored to `document.body.dataset.mode` for CSS. */
export type Mode = "title" | "bout" | "paused" | "over";

/** Anything that lives in the world and is drawn as ink. */
export interface Actor {
  /** Animation only. dt is 0 while hit-stop or pause is holding the picture. */
  update(dt: number, state: GameState): void;
  handle(event: CombatEvent, state: GameState): void;
  draw(context: CanvasRenderingContext2D, inks: Inks, state: GameState): void;
}

export interface FightScene {
  setMode(mode: Mode): void;
  /** Give a replay its own actors, preserving the result and souvenir. */
  setReplay(active: boolean): void;
  /** Has the photographers keep down while the page covers the apron they lean on. */
  clearApron(covered: boolean): void;
  handle(event: CombatEvent, state: GameState): void;
  /**
   * `dt` is real seconds, for shake, particles and the press. `actorDt` is the
   * fighters' time: 0 while hit-stop holds the picture, slowed on a knockdown.
   */
  update(dt: number, actorDt: number, state: GameState): void;
  render(state: GameState): void;
  /** Prints the current picture at a given pixel size, for the souvenir poster. */
  portrait(width: number, height: number, state: GameState): HTMLCanvasElement | null;
}
