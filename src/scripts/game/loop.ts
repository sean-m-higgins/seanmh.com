import type { CombatEvent } from "./combat.ts";
import { T } from "./tuning.ts";

/** Real seconds the picture is held on an impact. Presentation only: no bout time passes. */
export const HOLD = {
  jab: 0.025,
  crisp: 0.05,
  clean: 0.05,
  perfect: 0.11,
  finisher: 0.1,
  named: 0.15,
  hit: 0.09,
  knockdown: 0.2,
} as const;

/** The fall is played at SLOW_RATE, easing back to full speed over SLOW_SECONDS. */
export const SLOW_SECONDS = 1.1;
const SLOW_RATE = 0.3;

/** A stalled frame may cost the player this much of the bout and no more. */
export const MAX_FRAME = 0.1;

/**
 * Turns uneven display frames into fixed simulation steps, and owns the time
 * effects. Holding or slowing changes how fast steps are handed out, never how
 * long a step is, so the simulation cannot tell that any of it happened.
 */
export class FightLoop {
  private accumulator = 0;
  private held = 0;
  private slowed = 0;

  reset(): void {
    this.accumulator = 0;
    this.held = 0;
    this.slowed = 0;
  }

  /** Freezes the fight for at least this many real seconds. */
  hold(seconds: number): void {
    this.held = Math.max(this.held, seconds);
  }

  impact(event: CombatEvent): void {
    if (event.type === "counter") this.hold(HOLD[event.quality]);
    if (event.type === "follow-up") {
      this.hold(event.name ? HOLD.named : event.finish ? HOLD.finisher : event.quality === "perfect" ? HOLD.crisp : HOLD.jab);
    }
    if (event.type === "hit") this.hold(HOLD.hit);
    if (event.type === "knockdown") {
      this.hold(HOLD.knockdown);
      this.slowed = SLOW_SECONDS;
    }
  }

  /**
   * Runs every step due in this frame and returns the fight time that passed,
   * for animation. With `urgent` set a step runs even if none is due yet, on
   * borrowed time, so an input is always judged in the frame it arrives.
   */
  advance(delta: number, urgent: boolean, step: () => void): number {
    let left = Math.max(0, Math.min(delta, MAX_FRAME));
    const frozen = Math.min(this.held, left);
    this.held -= frozen;
    left -= frozen;

    let live = left * this.rate();
    this.slowed = Math.max(0, this.slowed - left);
    this.accumulator += live;

    let owed = urgent;
    while (this.held === 0 && (owed || this.accumulator >= T.DT)) {
      owed = false;
      this.accumulator -= T.DT;
      step();
    }

    // An impact stops the frame where it landed; the rest of it never happens.
    if (this.held > 0) {
      live -= this.accumulator;
      this.accumulator = 0;
    }
    return live;
  }

  private rate(): number {
    const progress = 1 - this.slowed / SLOW_SECONDS;
    return SLOW_RATE + (1 - SLOW_RATE) * progress * progress;
  }
}
