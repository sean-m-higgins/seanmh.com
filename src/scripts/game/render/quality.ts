// Picks how much to draw, then keeps adjusting it to what the machine
// actually manages. Resolution goes first because nobody notices; a tier
// drops only when resolution has nothing left to give.

import type { QualityTier } from "./part";

export interface QualityLevel {
  tier: QualityTier;
  /** Fraction of the tier's full resolution, per axis. */
  scale: number;
}

/** Best to cheapest. Each step costs roughly 30% less than the one before it. */
export const LEVELS: readonly QualityLevel[] = [
  { tier: "high", scale: 1 },
  { tier: "high", scale: 0.84 },
  { tier: "high", scale: 0.7 },
  { tier: "medium", scale: 0.84 },
  { tier: "medium", scale: 0.7 },
  { tier: "low", scale: 0.84 },
  { tier: "low", scale: 0.66 },
  { tier: "low", scale: 0.5 },
];

/** Where a tier starts on the ladder. */
export const topLevelOf = (tier: QualityTier): number => LEVELS.findIndex((l) => l.tier === tier);

/** Most pixels a tier will shade at full scale, whatever the display. */
const PIXEL_BUDGET: Record<QualityTier, number> = { high: 4.7e6, medium: 2.6e6, low: 1.3e6 };
const MAX_PIXEL_RATIO = 2;

export function pixelRatioFor(level: QualityLevel, width: number, height: number, devicePixelRatio: number): number {
  const native = Math.min(devicePixelRatio, MAX_PIXEL_RATIO);
  return Math.min(native, Math.sqrt(PIXEL_BUDGET[level.tier] / (width * height))) * level.scale;
}

export interface Machine {
  backend: "webgpu" | "webgl2";
  /** Fingers rather than a mouse: a phone or tablet. */
  touch: boolean;
  cores: number;
}

export function initialTier({ backend, touch, cores }: Machine): QualityTier {
  if (backend === "webgl2") return touch || cores <= 4 ? "low" : "medium";
  return touch || cores <= 4 ? "medium" : "high";
}

/** Mean frame time that counts as falling short of 60 fps, and as holding it. */
const TOO_SLOW_MS = 18.8;
const STEADY_MS = 17.4;
/** Longer gaps are tab switches and compiles, not rendering. */
const HICCUP_MS = 120;
const WINDOW = 75; // frames per verdict
const SETTLE = 20; // frames ignored after a change, while targets reallocate
const STEADY_WINDOWS = 8; // good verdicts in a row before trying a step up
/** A step down that saves less than this share did not help. */
const WORTHWHILE = 0.06;

/**
 * Turns frame times into an index into LEVELS. Climbing back is a one-time
 * offer: a level that has failed is never tried again, so it cannot oscillate.
 */
export class Governor {
  private total = 0;
  private frames = -SETTLE;
  private steady = 0;
  private ceiling = 0;
  private futile = 0;
  private slowMean = 0;
  private settled = false;

  constructor(public index: number) {}

  /** `calm` allows a step down, `idle` (off-play) also allows a step up. Returns true when `index` moved. */
  observe(frameMs: number, calm: boolean, idle: boolean): boolean {
    if (this.settled || frameMs <= 0 || frameMs > HICCUP_MS) return false;
    if (this.frames++ < 0) return false;
    this.total += frameMs;
    if (this.frames < WINDOW) return false;
    const mean = this.total / this.frames;

    if (mean > TOO_SLOW_MS) {
      if (!calm) return false; // the verdict stands; act on it when the rider is down
      return this.down(mean);
    }
    this.futile = 0;
    this.slowMean = 0;
    this.steady = mean < STEADY_MS ? this.steady + 1 : 0;
    this.restart(0);
    if (idle && this.steady >= STEADY_WINDOWS && this.index > this.ceiling) return this.move(this.index - 1);
    return false;
  }

  private down(mean: number): boolean {
    if (this.index === LEVELS.length - 1) {
      this.restart(0);
      return false;
    }
    this.futile = this.slowMean > 0 && mean > this.slowMean * (1 - WORTHWHILE) ? this.futile + 1 : 0;
    this.slowMean = mean;
    // Fewer pixels changed nothing twice over: the display or the CPU is the
    // limit (a 30 fps low-power mode, say), so give the picture back
    if (this.futile === 2) {
      this.settled = true;
      return this.move(this.index - 2);
    }
    this.ceiling = this.index + 1;
    return this.move(this.index + 1);
  }

  private move(index: number): boolean {
    this.index = index;
    this.restart(SETTLE);
    return true;
  }

  private restart(settle: number): void {
    if (settle) this.steady = 0;
    this.total = 0;
    this.frames = -settle;
  }
}
