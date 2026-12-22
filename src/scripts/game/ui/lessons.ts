// Onboarding by omission: each hint shows only while it is relevant and the
// player hasn't done the thing yet. Once done it is never shown again.

import type { Frame } from "../sim/frame";
import { LIP_Y } from "../sim/pipe";
import type { GameEvent } from "../sim/simulation";
import { T } from "../sim/tuning";
import type { Device } from "./device";

export const LESSONS = ["pump", "spin", "clean", "grab"] as const;
export type Lesson = (typeof LESSONS)[number];

const HINTS: Record<Lesson, Record<Device, string>> = {
  pump: {
    keyboard: "Hold [Space] through the curves. Let go at the lip",
    touch: "Hold Pump through the curves. Let go at the lip",
    gamepad: "Hold [A] through the curves. Let go at the lip",
  },
  spin: {
    keyboard: "Hold [←] or [→] to spin",
    touch: "Drag left or right to spin",
    gamepad: "Push the stick to spin",
  },
  clean: {
    keyboard: "Let go to stop the spin with the board on the marks",
    touch: "Lift your thumb to stop with the board on the marks",
    gamepad: "Center the stick to stop with the board on the marks",
  },
  grab: {
    keyboard: "Hold [Space] in the air to grab",
    touch: "Hold Grab in the air",
    gamepad: "Hold [A] in the air to grab",
  },
};

/** A pump held over the lip is a grab, which a new player never asked for. */
const LET_GO_HINT: Record<Device, string> = {
  keyboard: "Let go of [Space] to land",
  touch: "Let go to land",
  gamepad: "Let go of [A] to land",
};

const PUMP_LEARNED = 0.8; // seconds of pumping
const SPIN_LEARNED = 150; // degrees
const GRAB_LEARNED = 0.2; // seconds, landed
/** Letting go of a grab later than this before touchdown is cutting it fine. */
export const LET_GO = 0.45;

/** Seconds until a falling or rising rider is back at the lip. */
export function timeToLip(y: number, vy: number): number {
  const above = Math.max(y - LIP_Y, 0);
  return (vy + Math.sqrt(vy * vy + 2 * T.G_AIR * above)) / T.G_AIR;
}

export class Coach {
  private readonly learned: Set<Lesson>;
  private pumped = 0;
  private lastTime = 0;

  constructor(
    learned: Iterable<Lesson>,
    private readonly onLearn: (lesson: Lesson) => void
  ) {
    this.learned = new Set(learned);
  }

  /** The hint this moment calls for, or null. */
  frame(f: Readonly<Frame>): Lesson | null {
    const dt = Math.max(f.time - this.lastTime, 0);
    this.lastTime = f.time;
    if (f.pumping && !this.learned.has("pump")) {
      this.pumped += dt;
      if (this.pumped > PUMP_LEARNED) this.learn("pump");
    }
    if (f.phase === "riding") return this.learned.has("pump") ? null : "pump";
    if (f.phase !== "air") return null;
    if (Math.abs(f.netRot) > SPIN_LEARNED) this.learn("spin");
    if (!this.learned.has("spin")) return "spin";
    if (!this.learned.has("clean")) return Math.abs(f.netRot) > SPIN_LEARNED ? "clean" : null;
    return this.learned.has("grab") || f.grabbing ? null : "grab";
  }

  /** Said to a rider still holding a grab with the snow coming up. */
  letGo(device: Device): string {
    return this.learned.has("grab") ? "Let go" : LET_GO_HINT[device];
  }

  event(e: GameEvent): void {
    if (e.type !== "land" || e.result.quality === "bail") return;
    if (e.result.quality === "clean" && e.result.rotDeg > SPIN_LEARNED) this.learn("clean");
    if (e.result.grabTime > GRAB_LEARNED) this.learn("grab");
  }

  private learn(lesson: Lesson): void {
    if (this.learned.has(lesson)) return;
    this.learned.add(lesson);
    this.onLearn(lesson);
  }
}

export const hintFor = (lesson: Lesson, device: Device): string => HINTS[lesson][device];
