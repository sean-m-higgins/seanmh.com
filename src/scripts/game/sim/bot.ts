// The autopilot behind the title screen, and the stress-tester behind the
// tests. It plays through the same two inputs as everyone else: at each
// launch it simulates candidate spins on a copy of the state and picks one it
// can land.

import { stepAir } from "./air";
import type { InputState, RunState } from "./state";
import { trickScore } from "./scoring";
import { T } from "./tuning";

interface Plan {
  dir: -1 | 0 | 1;
  spinSteps: number;
  grabSteps: number;
}

const COAST: Plan = { dir: 0, spinSteps: 0, grabSteps: 0 };

export class Bot {
  readonly input: InputState = { dir: 0, action: false };
  private plan: Plan = COAST;
  private airStep = 0;
  private wasAir = false;

  /** `boldness` 0..1 scales how much of the available spin it goes for. */
  constructor(
    private readonly rand: () => number,
    private readonly boldness = 1
  ) {}

  /** Call before every sim step. */
  think(st: RunState): InputState {
    const air = st.phase === "air";
    if (air && !this.wasAir) {
      this.plan = this.choose(st);
      this.airStep = 0;
    }
    this.wasAir = air;
    if (air) {
      this.input.dir = this.airStep < this.plan.spinSteps ? this.plan.dir : 0;
      this.input.action = this.airStep > 12 && this.airStep < this.plan.grabSteps;
      this.airStep++;
    } else {
      this.input.dir = 0;
      this.input.action = true; // pumping never hurts
    }
    return this.input;
  }

  private choose(st: RunState): Plan {
    const dir = this.rand() < 0.5 ? -1 : 1;
    const input: InputState = { dir: 0, action: false };
    const flight = this.fly(st, COAST, input).steps;
    const grabSteps = Math.max(0, flight - 30 - Math.floor(this.rand() * 20));
    let best = COAST;
    let bestScore = -1;
    for (let spinSteps = 0; spinSteps <= flight * this.boldness; spinSteps += 4) {
      const plan: Plan = { dir, spinSteps, grabSteps };
      const { score, clean } = this.fly(st, plan, input);
      if (clean && score > bestScore) {
        best = plan;
        bestScore = score;
      }
    }
    return best;
  }

  private fly(from: RunState, plan: Plan, input: InputState) {
    const st = { ...from };
    for (let steps = 0; ; steps++) {
      input.dir = steps < plan.spinSteps ? plan.dir : 0;
      input.action = steps > 12 && steps < plan.grabSteps;
      const res = stepAir(st, input, T.DT);
      if (res) return { steps, score: trickScore(res), clean: res.quality === "clean" };
    }
  }
}
