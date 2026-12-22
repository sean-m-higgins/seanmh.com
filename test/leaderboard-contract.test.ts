// Does the leaderboard believe honest players? The router Worker rejects runs
// it thinks are forged, so the game must know before asking for initials.
import { describe, expect, test } from "vitest";
import { botOf, play, type Policy } from "./runs";
import { S_LIP } from "../src/scripts/game/sim/pipe";
import type { Simulation } from "../src/scripts/game/sim/simulation";
import type { InputState } from "../src/scripts/game/sim/state";
import { serverAccepts } from "../src/scripts/game/ui/leaderboard";

// Copied from worker.js on `main` (SCORE_MAX, handleScore, plausibleScore).
// That file is the authority: change this only after changing it there.
const SCORE_MAX = 5_000_000;

function whyRejected(score: number, run: { dur: number; landings: number }): string[] {
  const { dur, landings } = run;
  const why: string[] = [];
  if (!Number.isInteger(score) || score < 1 || score > SCORE_MAX) why.push("score");
  if (dur < 5 || dur > 600) why.push("duration");
  if (!Number.isInteger(landings) || landings < 1 || landings > dur / 3) why.push("landing rate");
  if (score > 9000 * ((landings * (landings + 1)) / 2)) why.push("points per landing");
  return why;
}

/** The payload main.ts and the UI send for a finished run. */
const submit = ({ st }: Simulation) => whyRejected(st.score, { dur: Math.round(st.time), landings: st.landings });

/** Rides with the autopilot's airs but its own legs on the snow. `out` is +1 toward the wall ahead. */
function legs(seed: number, boldness: number, ride: (toWall: number, speed: number, input: InputState, out: 1 | -1) => void): Policy {
  const bot = botOf(seed, boldness);
  const input: InputState = { dir: 0, action: false };
  return (st) => {
    if (st.phase === "air") return bot(st);
    bot(st);
    const out = st.v > 0 ? 1 : -1;
    input.dir = 0;
    input.action = false;
    ride(S_LIP - st.s * out, Math.abs(st.v), input, out);
    return input;
  };
}

describe("accepted", () => {
  const SEEDS = Array.from({ length: 10 }, (_, i) => i + 1);
  const riders = [0, 0.2, 0.4, 0.6, 0.8, 1].flatMap((boldness) => SEEDS.map((seed) => ({ boldness, seed })));

  test.each(riders)("full pumping at boldness $boldness, seed $seed", ({ boldness, seed }) => {
    expect(submit(play(botOf(seed, boldness)).sim)).toEqual([]);
  });

  test("the biggest airs the pipe allows, and no trick in them passes the 9000 points the rule assumes", () => {
    const flatOut = legs(1, 1, (_, __, input, out) => {
      input.dir = out;
      input.action = true;
    });
    const { sim, events } = play(flatOut);
    expect(submit(sim)).toEqual([]);
    const best = Math.max(...events.map((e) => (e.type === "land" ? e.points / e.chain : 0)));
    expect(best).toBeGreaterThan(6000);
    expect(best).toBeLessThan(9000);
  });
});

test("the game's own check agrees with the Worker's at every edge", () => {
  for (const score of [0, 1, 9000, 9001, SCORE_MAX, SCORE_MAX + 1]) {
    for (const dur of [4, 5, 30, 300, 600, 601]) {
      for (const landings of [0, 1, 2, 10, 11, 100, 101, 200, 201]) {
        const run = { dur, landings };
        expect(serverAccepts(score, run), JSON.stringify({ score, ...run })).toBe(whyRejected(score, run).length === 0);
      }
    }
  }
});

// KNOWN GAPS, all in worker.js. Each is a run anyone could ride that the board
// turns away. When the Worker's limits are raised, copy the new rule above and
// move these to "accepted".
describe("honest runs the Worker wrongly rejects", () => {
  test("landing rate: pumping only while climbing lands every 2.9 s, and the rule allows 3", () => {
    const climber = legs(1, 0.3, (toWall, _, input) => {
      input.action = toWall < S_LIP;
    });
    const { sim } = play(climber);
    expect(sim.st.bails).toBe(0);
    expect(submit(sim)).toEqual(["landing rate"]);
  });

  test("top score: smaller, quicker airs bank more clock and pass 5,000,000", () => {
    const quick = legs(1, 1, (_, speed, input) => {
      input.action = speed < 16;
    });
    const { sim } = play(quick);
    expect(sim.st.score).toBeGreaterThan(SCORE_MAX);
    expect(submit(sim)).toEqual(["score", "landing rate"]);
  });

  test("duration: braking before the wall lands every 1.95 s for 2.2 s of clock, so a run need never end", () => {
    const endless = legs(1, 0, (toWall, _, input, out) => {
      input.action = toWall > S_LIP + 5;
      input.dir = toWall > S_LIP + 2.5 ? out : -out;
    });
    const { sim } = play(endless, 3600);
    expect(sim.st.phase).not.toBe("over");
    expect(submit(sim)).toContain("duration");
  });
});
