import { expect, test } from "vitest";
import { botOf, play } from "./runs";

const SEEDS = [1, 2, 3, 4];

test.each(SEEDS)("seed %i: a bold autopilot lands everything it tries", (seed) => {
  const { st } = play(botOf(seed)).sim;
  expect(st.phase).toBe("over");
  expect(st.bails).toBe(0);
  expect(st.landings).toBeGreaterThan(30);
});

test("the same seed rides the same run", () => {
  expect(play(botOf(4, 0.9)).rec).toEqual(play(botOf(4, 0.9)).rec);
});

test("boldness is worth points", () => {
  const total = (boldness: number) => SEEDS.reduce((sum, seed) => sum + play(botOf(seed, boldness)).sim.st.score, 0);
  const [timid, middling, bold] = [total(0.2), total(0.6), total(1)] as const;
  expect(middling).toBeGreaterThan(timid);
  expect(bold).toBeGreaterThan(middling);
});
