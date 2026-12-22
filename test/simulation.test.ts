import * as fc from "fast-check";
import { expect, test } from "vitest";
import { botOf, handsOf, holds, play, type Policy } from "./runs";
import { S_LIP } from "../src/scripts/game/sim/pipe";
import { Simulation, type GameEvent } from "../src/scripts/game/sim/simulation";
import type { InputState, RunState } from "../src/scripts/game/sim/state";
import { grabFor } from "../src/scripts/game/sim/tricks";
import { T } from "../src/scripts/game/sim/tuning";

/** Faster than any run can go: pumping stops at the cap and only gravity and steering add to it. */
const V_MAX = 40;

/** A capable rider whose hands slip now and then: reaches the big airs random input rarely finds. */
const slippingBot = fc
  .tuple(fc.integer({ min: 1, max: 1e6 }), fc.double({ min: 0, max: 1, noNaN: true }), holds)
  .map(([seed, boldness, slips]): Policy => {
    const bot = botOf(seed, boldness);
    const slip = handsOf(slips);
    let n = 0;
    return (st) => {
      const wanted = bot(st);
      return n++ % 1200 < 120 ? slip(st) : wanted;
    };
  });

const anyone = fc.oneof(holds.map(handsOf), slippingBot);

// Checked on every one of ~10,000 steps a run, so plain comparisons rather than a matcher each
test("nothing a player does breaks the physics", () => {
  fc.assert(
    fc.property(anyone, (policy) => {
      const sim = new Simulation();
      const { st } = sim;
      const numbers = (Object.keys(st) as (keyof RunState)[]).filter((k) => typeof st[k] === "number");
      let dist = -1;
      while (st.phase !== "over" && st.time < 200) {
        sim.step(policy(st));
        const broken = numbers.find((k) => !Number.isFinite(st[k]));
        if (broken) throw new Error(`${broken} is ${st[broken]} at step ${sim.steps}`);
        if (Math.abs(st.s) > S_LIP + V_MAX * T.DT) throw new Error(`s ${st.s} at step ${sim.steps}`);
        if (Math.abs(st.v) > V_MAX) throw new Error(`speed ${st.v} at step ${sim.steps}`);
        if (st.clock > T.CLOCK_MAX) throw new Error(`clock ${st.clock} at step ${sim.steps}`);
        if (st.dist <= dist) throw new Error(`uphill at step ${sim.steps}`);
        dist = st.dist;
      }
    }),
    { numRuns: 40 }
  );
});

test("score, chain, and clock change only on a landing, and only by the rules", () => {
  fc.assert(
    fc.property(anyone, (policy) => {
      let land: Landing | null = null;
      const sim = new Simulation((e) => {
        if (e.type === "land") land = e;
      });
      let before = books(sim.st);
      while (sim.st.phase !== "over" && sim.st.time < 200) {
        land = null;
        sim.step(policy(sim.st));
        const after = books(sim.st);
        const want = settle(before, land);
        const wrong = (Object.keys(want) as (keyof Books)[]).find((k) => Math.abs(want[k] - after[k]) > 1e-9);
        if (wrong) throw new Error(`${wrong} went from ${before[wrong]} to ${after[wrong]}, not ${want[wrong]}`);
        before = after;
      }
    }),
    { numRuns: 40 }
  );
});

type Landing = Extract<GameEvent, { type: "land" }>;
type Books = Pick<RunState, "score" | "chain" | "landings" | "bails" | "clock">;

const books = ({ score, chain, landings, bails, clock }: RunState): Books => ({ score, chain, landings, bails, clock });

/** The rules, written out a second time. */
function settle(b: Books, land: Landing | null): Books {
  const clock = b.clock - T.DT;
  if (!land) return { ...b, clock };
  if (land.chain !== b.chain) throw new Error("a trick was multiplied by the wrong chain");
  if (land.result.quality === "bail") return { ...b, chain: 1, bails: b.bails + 1, clock };
  if (land.points < 0 || !Number.isInteger(land.points)) throw new Error(`${land.points} points`);
  const landed = { ...b, score: b.score + land.points, landings: b.landings + 1 };
  return land.result.quality === "sketchy"
    ? { ...landed, clock }
    : { ...landed, chain: b.chain + 1, clock: Math.min(clock + T.CLOCK_PER_CLEAN, T.CLOCK_MAX) };
}

// Skilled riding can hold the clock up indefinitely (see leaderboard-contract.test.ts),
// but a player who stops playing must always get a results screen.
test("a run always ends once the player lets go", () => {
  fc.assert(
    fc.property(holds, (list) => {
      const played = list.reduce((sum, h) => sum + h.steps, 0) * T.DT;
      const { sim } = play(handsOf(list), played + 180);
      expect(sim.st.phase).toBe("over");
    })
  );
});

test.each([-1, 0, 1].flatMap((dir) => [false, true].map((action): InputState => ({ dir, action }))))(
  "a run ends with %o held down",
  (input) => {
    expect(play(() => input, 600).sim.st.phase).toBe("over");
  }
);

test("the clock running out mid-air waits for the landing, and only then", () => {
  let airborneAtZero = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const bot = botOf(seed, 0.7);
    const sim = new Simulation();
    while (sim.st.phase !== "over") {
      sim.step(bot(sim.st));
      if (sim.st.clock > 0) continue;
      expect(["air", "over"]).toContain(sim.st.phase);
      if (sim.st.phase === "air") airborneAtZero++;
    }
    const { time, clock } = sim.st;
    sim.step({ dir: 1, action: true });
    expect([sim.st.time, sim.st.clock]).toEqual([time, clock]);
  }
  expect(airborneAtZero).toBeGreaterThan(0);
});

test("events tell the whole story of a run, in order", () => {
  fc.assert(
    fc.property(slippingBot, (policy) => {
      const { sim, events } = play(policy);
      const story = events.map((e) => (e.type === "land" ? e.result.quality : e.type)).join(" ");
      expect(story).toMatch(/^drop( launch (clean|sketchy|bail recover|bail(?= over)))* over$/);
      const lands = events.filter((e) => e.type === "land");
      expect(lands.reduce((sum, e) => sum + e.points, 0)).toBe(sim.st.score);
      expect(Math.max(0, ...lands.map((e) => e.points))).toBe(sim.st.bestTrick);
    }),
    { numRuns: 20 }
  );
});

test("reset leaves nothing behind", () => {
  const sim = new Simulation();
  const bot = botOf(3);
  while (sim.st.phase !== "over") sim.step(bot(sim.st));
  sim.reset();
  const fresh = new Simulation();
  expect([sim.st, sim.steps, sim.topChain]).toEqual([fresh.st, fresh.steps, fresh.topChain]);
});

test("an air keeps the first grab it settles on, even if the spin then reverses", () => {
  const lands: Extract<GameEvent, { type: "land" }>[] = [];
  const sim = new Simulation((e) => {
    if (e.type === "land") lands.push(e);
  });
  let air = 0;
  while (sim.st.phase !== "over" && !lands.length) {
    air = sim.st.phase === "air" ? air + 1 : 0;
    // Grab with a little spin one way, then haul it round the other
    sim.step(air ? { dir: air < 30 ? 1 : -1, action: air < 40 } : { dir: 0, action: true });
    if (air === 29) expect(sim.st.grab).not.toBeNull();
  }
  const [land] = lands;
  expect(Math.sign(land!.netRot)).toBe(-1);
  expect(land!.grab).toBe(grabFor(1e3, land!.side));
});
