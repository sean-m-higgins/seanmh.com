// What the renderer, HUD, and audio see: a read-only snapshot of a run,
// interpolated between the last two fixed steps so motion stays smooth at any
// refresh rate. Reused every frame; never hold on to one.

import { LIP_X, LIP_Y, S_LIP, normalAt, surfaceAt } from "./pipe";
import { mix } from "../math";
import { speedNorm } from "./simulation";
import type { InputState, Phase, RunState } from "./state";
import type { GrabName } from "./tricks";

export interface Frame {
  phase: Phase;
  /** Rider's contact point in the cross-section plane. */
  x: number;
  y: number;
  /** Surface normal under the rider (straight up while airborne). */
  nx: number;
  ny: number;
  /** Signed arc-length and speed on the snow; frozen while airborne. */
  s: number;
  v: number;
  vy: number;
  /** Wall of the current (or last) launch. */
  side: 1 | -1;
  /** Signed degrees since launch, and its rate in deg/s. */
  netRot: number;
  spinVel: number;
  dir: number;
  grabbing: boolean;
  pumping: boolean;
  grabTime: number;
  /** The grab this air settled on, fixed until the next launch. */
  grab: GrabName | null;
  airTime: number;
  /** Height above the lip while airborne, metres. */
  height: number;
  launchSpeed: number;
  downTimer: number;
  score: number;
  chain: number;
  clock: number;
  landings: number;
  bails: number;
  /** Metres travelled down the pipe. World z of anything fixed to the hill is `localZ + dist`. */
  dist: number;
  /** 0..1 */
  speed: number;
  /** 0..1, eased from the chain by the game loop: how lit-up the mountain is. */
  heat: number;
  time: number;
}

interface Pose {
  phase: Phase;
  x: number;
  y: number;
  nx: number;
  ny: number;
  s: number;
  v: number;
  vy: number;
  netRot: number;
  dist: number;
  clock: number;
  time: number;
}

const pose = (): Pose => ({
  phase: "riding", x: LIP_X, y: LIP_Y, nx: -1, ny: 0, s: S_LIP, v: 0, vy: 0, netRot: 0, dist: 0, clock: 0, time: 0,
});

function capture(st: RunState, out: Pose): void {
  out.phase = st.phase;
  if (st.phase === "air") {
    out.x = st.x;
    out.y = st.y;
    out.nx = 0;
    out.ny = 1;
  } else {
    const p = surfaceAt(st.s);
    const n = normalAt(st.s);
    out.x = p.x;
    out.y = p.y;
    out.nx = n.nx;
    out.ny = n.ny;
  }
  out.s = st.s;
  out.v = st.v;
  out.vy = st.vy;
  out.netRot = st.netRot;
  out.dist = st.dist;
  out.clock = st.clock;
  out.time = st.time;
}


/** Tracks one simulation and produces its interpolated frames. */
export class FrameView {
  private prev = pose();
  private cur = pose();
  readonly frame: Frame = {
    ...pose(), side: 1, spinVel: 0, dir: 0, grabbing: false, pumping: false, grabTime: 0, grab: null, airTime: 0,
    height: 0, launchSpeed: 0, downTimer: 0, score: 0, chain: 1, landings: 0, bails: 0, speed: 0, heat: 0,
  };

  /** Jump without interpolating (drop-in, replay seek). */
  snap(st: RunState): void {
    capture(st, this.cur);
    capture(st, this.prev);
  }

  /** Call after every sim step. */
  advance(st: RunState): void {
    [this.prev, this.cur] = [this.cur, this.prev];
    capture(st, this.cur);
  }

  /** `alpha` is how far real time has run past the last step, 0..1. */
  sample(st: RunState, input: Readonly<InputState>, alpha: number, heat: number): Frame {
    const { prev: a, cur: b, frame: f } = this;
    // Rotation resets at launch; blending across that edge would unwind the spin
    const t = a.phase === b.phase ? alpha : 1;
    f.phase = b.phase;
    f.x = mix(a.x, b.x, t);
    f.y = mix(a.y, b.y, t);
    f.nx = mix(a.nx, b.nx, t);
    f.ny = mix(a.ny, b.ny, t);
    f.s = mix(a.s, b.s, t);
    f.v = mix(a.v, b.v, t);
    f.vy = mix(a.vy, b.vy, t);
    f.netRot = mix(a.netRot, b.netRot, t);
    f.dist = mix(a.dist, b.dist, alpha);
    f.clock = mix(a.clock, b.clock, alpha);
    f.time = mix(a.time, b.time, alpha);
    f.side = st.side;
    f.spinVel = st.phase === "air" ? st.spinVel : 0;
    f.dir = input.dir;
    f.grabbing = st.phase === "air" && st.grabbing;
    f.pumping = st.phase === "riding" && input.action;
    f.grabTime = st.grabTime;
    f.grab = st.grab;
    f.airTime = st.airTime;
    f.height = st.phase === "air" ? Math.max(f.y - LIP_Y, 0) : 0;
    f.launchSpeed = st.launchSpeed;
    f.downTimer = st.downTimer;
    f.score = st.score;
    f.chain = st.chain;
    f.landings = st.landings;
    f.bails = st.bails;
    f.speed = speedNorm(st);
    f.heat = heat;
    return f;
  }
}

/** Heat the chain is asking for: ×1 is a quiet night, ×8 and up is ablaze. */
export function heatFor(chain: number): number {
  return 1 - Math.exp(-(chain - 1) / 3);
}

