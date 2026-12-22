import { describe, expect, test } from "vitest";
import { botOf } from "./runs";
import { FrameView, heatFor, type Frame } from "../src/scripts/game/sim/frame";
import { surfaceYAtX } from "../src/scripts/game/sim/pipe";
import { Simulation } from "../src/scripts/game/sim/simulation";
import type { InputState } from "../src/scripts/game/sim/state";
import { T } from "../src/scripts/game/sim/tuning";

/** Top speed across and above the pipe, m/s, with room to spare. */
const V_MAX = 32;

/** Draws a whole run at `fps` with the same accumulator main.ts uses. */
function film(fps: number, look: (f: Readonly<Frame>, prev: Readonly<Frame> | null) => void): void {
  const sim = new Simulation();
  const bot = botOf(5);
  const view = new FrameView();
  view.snap(sim.st);
  let prev: Frame | null = null;
  let acc = 0;
  let input: Readonly<InputState> = { dir: 0, action: false };
  while (sim.st.phase !== "over") {
    acc += 1 / fps;
    for (; acc >= T.DT; acc -= T.DT) {
      input = bot(sim.st);
      sim.step(input);
      view.advance(sim.st);
    }
    const f = { ...view.sample(sim.st, input, acc / T.DT, 0) };
    look(f, prev);
    prev = f;
  }
}

describe.each([30, 60, 144])("drawn at %i Hz", (fps) => {
  // Interpolation snaps forward across a phase change, so allow one step either side
  const window = 1 / fps + 2 * T.DT;

  test("the rider never moves further than physics allows", () => {
    film(fps, (f, prev) => {
      if (!prev) return;
      expect(Math.hypot(f.x - prev.x, f.y - prev.y)).toBeLessThanOrEqual(V_MAX * window);
      expect(f.dist).toBeGreaterThanOrEqual(prev.dist);
      expect(f.time - prev.time).toBeLessThanOrEqual(window);
    });
  });

  test("spin builds from zero at launch and holds after landing, never unwinding", () => {
    let spun = 0;
    film(fps, (f, prev) => {
      if (f.phase === "air") {
        expect(Math.abs(f.netRot)).toBeLessThanOrEqual(T.SPIN_MAX * f.airTime + 1e-9);
        spun = Math.max(spun, Math.abs(f.netRot));
      } else if (prev && prev.phase !== "air" && prev.landings === f.landings) {
        expect(f.netRot).toBe(prev.netRot);
      }
    });
    expect(spun).toBeGreaterThan(900);
  });

  test("the board stays on the snow and the normal stays unit length", () => {
    film(fps, (f) => {
      expect(Math.hypot(f.nx, f.ny)).toBeCloseTo(1, 2);
      if (f.phase === "air") expect(f.height).toBeCloseTo(Math.max(f.y - 6, 0), 9);
      else if (Math.abs(f.x) < 7.9) expect(Math.abs(f.y - surfaceYAtX(f.x))).toBeLessThan(0.02);
    });
  });
});

test("snap shows exactly the state it was given", () => {
  const sim = new Simulation();
  const view = new FrameView();
  const bot = botOf(2);
  for (let i = 0; i < 700; i++) sim.step(bot(sim.st));
  view.snap(sim.st);
  const early = { ...view.sample(sim.st, { dir: 0, action: false }, 0, 0) };
  expect({ ...view.sample(sim.st, { dir: 0, action: false }, 0.9, 0) }).toEqual(early);
  expect(early).toMatchObject({ dist: sim.st.dist, time: sim.st.time, clock: sim.st.clock });
});

test("heat is silent at ×1, ablaze by ×8, and never cools as the chain grows", () => {
  expect(heatFor(1)).toBe(0);
  expect(heatFor(8)).toBeGreaterThan(0.9);
  for (let chain = 1; chain < 300; chain++) {
    expect(heatFor(chain + 1)).toBeGreaterThanOrEqual(heatFor(chain));
    expect(heatFor(chain)).toBeLessThanOrEqual(1);
  }
});
