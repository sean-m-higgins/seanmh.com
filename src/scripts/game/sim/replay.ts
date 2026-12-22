// Input recording and playback. A run is fully described by its input
// changes, so a whole run is a few hundred bytes: small enough to keep the
// personal best in localStorage as a ghost.

import { Simulation, type GameEvent } from "./simulation";
import type { InputState } from "./state";

/** Input changes as [steps since the previous change, dir × 127, action]. */
export type InputLog = [number, number, 0 | 1][];

export interface Recording {
  score: number;
  steps: number;
  log: InputLog;
}

/** World speed while a replayed trick is in the air. */
export const SLOW_MO = 0.35;

const DIR_STEPS = 127;

/** Whether something read back from storage is safe to play: old, edited, or foreign data is not. */
export function isRecording(x: unknown): x is Recording {
  const rec = x as Partial<Recording> | null;
  const count = (n: unknown) => Number.isSafeInteger(n) && (n as number) >= 0;
  return (
    typeof rec === "object" && rec !== null &&
    count(rec.score) && count(rec.steps) && Array.isArray(rec.log) &&
    rec.log.every(
      (e: unknown) =>
        Array.isArray(e) && e.length === 3 && count(e[0]) &&
        Number.isInteger(e[1]) && Math.abs(e[1]) <= DIR_STEPS && (e[2] === 0 || e[2] === 1)
    )
  );
}

/** Analog input has to survive the round trip exactly, so quantize it before the sim sees it. */
export function quantize(input: Readonly<InputState>, out: InputState): InputState {
  out.dir = Math.round(Math.max(-1, Math.min(1, input.dir)) * DIR_STEPS) / DIR_STEPS;
  out.action = input.action;
  return out;
}

export class Recorder {
  private log: InputLog = [];
  private lastStep = 0;
  private dir = NaN;
  private action = false;

  reset(): void {
    this.log = [];
    this.lastStep = 0;
    this.dir = NaN;
  }

  /** Call before every sim step with the quantized input that step will use. */
  push(step: number, input: Readonly<InputState>): void {
    if (input.dir === this.dir && input.action === this.action) return;
    this.log.push([step - this.lastStep, Math.round(input.dir * DIR_STEPS), input.action ? 1 : 0]);
    this.lastStep = step;
    this.dir = input.dir;
    this.action = input.action;
  }

  finish(sim: Simulation): Recording {
    return { score: sim.st.score, steps: sim.steps, log: this.log };
  }
}

/** Plays a recording back through a fresh simulation. */
export class ReplayPlayer {
  readonly sim: Simulation;
  readonly input: InputState = { dir: 0, action: false };
  private next = 0;
  private nextStep = 0;

  constructor(
    readonly rec: Recording,
    emit?: (e: GameEvent) => void
  ) {
    this.sim = new Simulation(emit);
    this.nextStep = rec.log[0]?.[0] ?? 0;
  }

  get done(): boolean {
    return this.sim.steps >= this.rec.steps || this.sim.st.phase === "over";
  }

  step(): void {
    if (this.done) return;
    while (this.next < this.rec.log.length && this.nextStep <= this.sim.steps) {
      const [, dir, action] = this.rec.log[this.next]!;
      this.input.dir = dir / DIR_STEPS;
      this.input.action = action === 1;
      this.next++;
      if (this.next < this.rec.log.length) this.nextStep += this.rec.log[this.next]![0];
    }
    this.sim.step(this.input);
  }

  restart(): void {
    this.sim.reset();
    this.input.dir = 0;
    this.input.action = false;
    this.next = 0;
    this.nextStep = this.rec.log[0]?.[0] ?? 0;
  }

  /** Simulation is cheap (~5 ms for a whole run), so seeking just re-runs from the top. */
  seek(step: number): void {
    if (step < this.sim.steps) this.restart();
    while (this.sim.steps < step && !this.done) this.step();
  }
}
