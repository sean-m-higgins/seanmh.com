import { expect, test } from "vitest";
import { hashSeed, mulberry32, todayString } from "../src/scripts/game/rng";

// Pinned: today's mountain has to be the same mountain on every device
test("the seeded stream never changes", () => {
  expect(hashSeed("2026-08-07")).toBe(583803301);
  const rand = mulberry32(1);
  expect([rand(), rand(), rand()]).toEqual([0.6270739405881613,0.002735721180215478,0.5274470399599522]);
});

test("values are uniform over [0, 1)", () => {
  const rand = mulberry32(hashSeed("uniform"));
  const bins = new Array<number>(10).fill(0);
  for (let i = 0; i < 10_000; i++) bins[Math.floor(rand() * 10)]!++;
  expect(bins).toHaveLength(10); // nothing landed outside
  for (const n of bins) expect(Math.abs(n - 1000)).toBeLessThan(150);
});

test("the day is the player's local day", () => {
  expect(todayString(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
});
