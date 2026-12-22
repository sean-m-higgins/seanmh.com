// One run of the game: phase dispatch, scoring, and the clock. Pure and
// deterministic — the same inputs always give the same run, which is what
// makes replays, ghosts, the autopilot, and the golden tests possible.
//
// The physics, scoring, and clock rules here are FROZEN: the global
// leaderboard compares runs across releases (see test/golden.test.ts).

import { T } from "./tuning";
import { S_LIP } from "./pipe";
import { newRun, type InputState, type LandingResult, type RunState } from "./state";
import { stepDown, stepRiding } from "./rider";
import { stepAir } from "./air";
import { trickScore } from "./scoring";
import { GRAB_SETTLE, grabFor, type GrabName } from "./tricks";

export type GameEvent =
  | { type: "drop" }
  | { type: "launch"; side: 1 | -1; speed: number }
  | {
      type: "land";
      result: LandingResult;
      /** Signed net rotation and launch wall, for trick naming. */
      netRot: number;
      side: 1 | -1;
      grab: GrabName | null;
      /** Points banked, chain included. 0 on a bail. */
      points: number;
      /** Multiplier that was applied to this trick. */
      chain: number;
    }
  | { type: "recover" }
  | { type: "over" };

/** Metres a second down the hill, for a speed across the pipe of 0..1 (`Frame.speed`). */
export const downhillSpeed = (speed: number): number => T.ZDRIFT_BASE + speed * T.SPEED_CAP * T.ZDRIFT_PER_SPEED;

export class Simulation {
  st: RunState = newRun();
  steps = 0;
  topChain = 1;

  constructor(private readonly emit: (e: GameEvent) => void = () => {}) {
    this.reset();
  }

  reset(): void {
    this.st = newRun();
    this.st.s = S_LIP - 0.02; // start at the right lip; gravity does the rest
    this.steps = 0;
    this.topChain = 1;
    this.emit({ type: "drop" });
  }

  step(input: InputState): void {
    const { st } = this;
    if (st.phase === "over") return;
    this.steps++;
    st.time += T.DT;
    st.clock -= T.DT;

    if (st.phase === "riding") {
      if (stepRiding(st, input, T.DT)) {
        st.grab = null;
        this.emit({ type: "launch", side: st.side, speed: st.launchSpeed });
      }
    } else if (st.phase === "air") {
      const { netRot, side } = st;
      const result = stepAir(st, input, T.DT);
      if (st.grabTime >= GRAB_SETTLE) st.grab ??= grabFor(st.netRot, side);
      if (result) this.land(result, Math.sign(netRot) * result.rotDeg, side);
    } else {
      stepDown(st, T.DT);
      if (st.phase !== "down") this.emit({ type: "recover" });
    }

    st.dist += downhillSpeed(speedNorm(st)) * T.DT;

    // The clock ends a run, but an airborne trick always gets to land first
    if (st.clock <= 0 && st.phase !== "air") {
      st.phase = "over";
      this.emit({ type: "over" });
    }
  }

  private land(result: LandingResult, netRot: number, side: 1 | -1): void {
    const { st } = this;
    const { chain } = st;
    let points = 0;
    if (result.quality === "bail") {
      st.bails++;
      st.chain = 1;
    } else {
      const pts = trickScore(result);
      const clean = result.quality === "clean";
      points = clean ? pts * chain : Math.round(pts * T.SKETCHY_SCORE * chain);
      st.score += points;
      st.landings++;
      st.bestTrick = Math.max(st.bestTrick, points);
      if (clean) {
        st.chain++;
        this.topChain = Math.max(this.topChain, st.chain);
        st.clock = Math.min(st.clock + T.CLOCK_PER_CLEAN, T.CLOCK_MAX);
      }
    }
    this.emit({ type: "land", result, netRot, side, grab: st.grab, points, chain });
  }
}

/** 0..1 speed, holding the launch speed while airborne. */
export function speedNorm(st: RunState): number {
  const v = st.phase === "air" ? st.launchSpeed : st.phase === "over" ? 0 : Math.abs(st.v);
  return Math.min(v / T.SPEED_CAP, 1);
}
