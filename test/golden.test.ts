// The leaderboard contract. These runs were recorded from the simulation as
// it shipped before the 2026 rebuild; if one changes, old scores stop being
// comparable with new ones. Do not regenerate the fixture to make this pass.
import { expect, test } from "vitest";
import runs from "./fixtures/golden-runs.json";
import { Simulation } from "../src/scripts/game/sim/simulation";

test.each(runs)("run $seed plays out exactly as it did at launch", ({ segs, expect: want }) => {
  const lands: string[] = [];
  const sim = new Simulation((e) => {
    if (e.type === "land") lands.push(`${sim.steps}:${e.result.quality}`);
  });
  const input = { dir: 0, action: false };
  for (let i = 0; sim.st.phase !== "over"; ) {
    if (segs[i]?.[0] === sim.steps) {
      const [, dir, action] = segs[i++]!;
      input.dir = dir!;
      input.action = action === 1;
    }
    sim.step(input);
  }
  const { st } = sim;
  expect({
    steps: sim.steps, score: st.score, bestTrick: st.bestTrick, landings: st.landings, bails: st.bails,
    topChain: sim.topChain, finalS: st.s, finalV: st.v, lands: lands.join(" "),
  }).toEqual(want);
});
