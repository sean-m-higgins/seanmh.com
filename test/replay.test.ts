import * as fc from "fast-check";
import { expect, test } from "vitest";
import { botOf, handsOf, holds, play } from "./runs";
import { Recorder, ReplayPlayer, isRecording, quantize, type Recording } from "../src/scripts/game/sim/replay";
import type { InputState } from "../src/scripts/game/sim/state";

const throughStorage = (rec: Recording): Recording => JSON.parse(JSON.stringify(rec)) as Recording;

test("any analog run replays to the identical state, through storage and back", () => {
  fc.assert(
    fc.property(holds, (list) => {
      const { sim, rec, events } = play(handsOf(list));
      const saved = throughStorage(rec);
      expect(isRecording(saved)).toBe(true);
      const seen: unknown[] = [];
      const replay = new ReplayPlayer(saved, (e) => seen.push(e));
      replay.seek(Infinity);
      expect(replay.done).toBe(true);
      expect(replay.sim.st).toEqual(sim.st);
      expect(replay.sim.steps).toBe(sim.steps);
      expect(seen).toEqual(events);
    })
  );
});

test("seeking lands on the same state as playing there, from either direction", () => {
  const { rec } = play(botOf(7, 0.8));
  fc.assert(
    fc.property(fc.nat(rec.steps), fc.nat(rec.steps), (first, target) => {
      const played = new ReplayPlayer(rec);
      while (played.sim.steps < target) played.step();
      const sought = new ReplayPlayer(rec);
      sought.seek(first);
      sought.seek(target);
      expect(sought.sim.steps).toBe(target);
      expect(sought.sim.st).toEqual(played.sim.st);
      expect(sought.input).toEqual(played.input);
    }),
    { numRuns: 25 }
  );
});

test("the recorder starts clean for every run", () => {
  const recorder = new Recorder();
  const held: InputState = { dir: 1, action: true };
  recorder.push(0, held);
  recorder.push(500, { dir: 0, action: false });
  recorder.reset();
  recorder.push(0, held); // still held from the last run, still has to be written down
  expect(recorder.finish(new ReplayPlayer({ score: 0, steps: 0, log: [] }).sim).log).toEqual([[0, 127, 1]]);
});

test("a run fits comfortably in localStorage", () => {
  const { rec } = play(botOf(1));
  expect(JSON.stringify(rec).length).toBeLessThan(10_000);
});

test("quantizing twice changes nothing", () => {
  fc.assert(
    fc.property(fc.double({ min: -5, max: 5, noNaN: true }), (dir) => {
      const once = quantize({ dir, action: true }, { dir: 0, action: false });
      expect(Math.abs(once.dir)).toBeLessThanOrEqual(1);
      expect(quantize(once, { dir: 0, action: false })).toEqual(once);
    })
  );
});

const foreign: unknown[] = [
  null, undefined, 0, "ghost", [], {},
  { score: 1, steps: 10 },
  { score: 1, steps: 10, log: "x" },
  { score: 1, steps: 10, log: [null] },
  { score: 1, steps: 10, log: [[0, 0]] },
  { score: 1, steps: 10, log: [[0, 1e9, 0]] }, // would launch the ghost into orbit
  { score: 1, steps: 10, log: [[0, null, 1]] },
  { score: 1, steps: 10, log: [[-1, 0, 0]] },
  { score: 1, steps: null, log: [] },
  { score: NaN, steps: 10, log: [] },
];

test.each(foreign)("rejects foreign data: %j", (x) => {
  expect(isRecording(x)).toBe(false);
});

test("whatever passes the check is safe to play to the end", () => {
  const almost = fc.record({
    score: fc.nat(),
    steps: fc.oneof(fc.nat(50_000), fc.constant(Number.MAX_SAFE_INTEGER)),
    log: fc.array(fc.tuple(fc.nat(2000), fc.integer({ min: -127, max: 127 }), fc.constantFrom(0, 1)), { maxLength: 60 }),
  });
  fc.assert(
    fc.property(almost, (x) => {
      if (!isRecording(x)) throw new Error("a well-formed recording was rejected");
      const replay = new ReplayPlayer(x);
      replay.seek(Infinity);
      expect(replay.done).toBe(true);
      expect(Number.isFinite(replay.sim.st.score)).toBe(true);
    })
  );
  fc.assert(fc.property(fc.jsonValue(), (x) => typeof isRecording(x) === "boolean"));
});
