// Ways to drive the simulation that more than one test needs.
import * as fc from "fast-check";
import { mulberry32 } from "../src/scripts/game/rng";
import { Bot } from "../src/scripts/game/sim/bot";
import { Recorder, quantize, type Recording } from "../src/scripts/game/sim/replay";
import { Simulation, type GameEvent } from "../src/scripts/game/sim/simulation";
import type { InputState, RunState } from "../src/scripts/game/sim/state";

// Fixed seed: a failure is a regression, never the luck of the draw
fc.configureGlobal({ seed: 20261222, numRuns: 60 });

export type Policy = (st: RunState) => Readonly<InputState>;

/** Fingers on the controls: hold a direction and the action for a while, then change your mind. */
export interface Hold {
  steps: number;
  dir: number;
  action: boolean;
}

export const holds = fc.array(
  fc.record({
    steps: fc.integer({ min: 1, max: 240 }),
    dir: fc.oneof(fc.constantFrom(-1, 0, 1), fc.double({ min: -1, max: 1, noNaN: true })),
    // Mostly pumping, or random hands would rarely leave the ground
    action: fc.oneof({ weight: 3, arbitrary: fc.constant(true) }, { weight: 1, arbitrary: fc.constant(false) }),
  }),
  { minLength: 1, maxLength: 80 }
);

/** Plays the holds in order, then lets go. */
export function handsOf(list: Hold[]): Policy {
  let i = 0;
  let left = list[0]!.steps;
  const input: InputState = { dir: 0, action: false };
  return () => {
    while (i < list.length && left === 0) left = list[++i]?.steps ?? 0;
    const hold = list[i];
    left--;
    input.dir = hold?.dir ?? 0;
    input.action = hold?.action ?? false;
    return input;
  };
}

export function botOf(seed: number, boldness = 1): Policy {
  const bot = new Bot(mulberry32(seed), boldness);
  return (st) => bot.think(st);
}

export interface Played {
  sim: Simulation;
  rec: Recording;
  events: GameEvent[];
}

/** Plays a whole run the way main.ts does: quantize, record, step. Gives up after `maxSeconds`. */
export function play(policy: Policy, maxSeconds = 1200): Played {
  const events: GameEvent[] = [];
  const sim = new Simulation((e) => events.push(e));
  const recorder = new Recorder();
  const input: InputState = { dir: 0, action: false };
  while (sim.st.phase !== "over" && sim.st.time < maxSeconds) {
    quantize(policy(sim.st), input);
    recorder.push(sim.steps, input);
    sim.step(input);
  }
  return { sim, rec: recorder.finish(sim), events };
}
