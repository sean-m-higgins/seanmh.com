import { expect, test } from "vitest";
import { decodeChallenge, encodeChallenge } from "../src/scripts/game/ui/challenge";
import { botOf, handsOf, play } from "./runs";

const { rec } = play(botOf(1, 0.6));

test("a challenge carries a whole run through a URL fragment", () => {
  const link = new URL("https://seanmh.com/?v=d-3d-game");
  link.hash = encodeChallenge(rec)!;
  expect(link.href.length).toBeLessThan(2000);
  expect(decodeChallenge(new URL(link.href).hash)).toEqual(rec);
});

test("analog steering, large gaps, and a zero score all round trip", () => {
  const { rec } = play(handsOf([
    { steps: 1, dir: -1, action: false },
    { steps: 130, dir: 0.7, action: false },
    { steps: 1, dir: 1, action: false },
  ]));
  expect(rec.score).toBe(0);
  expect(decodeChallenge(encodeChallenge(rec)!)).toEqual(rec);
});

test("untrusted durations, scores, and input positions must match a completed simulation", () => {
  for (const changed of [
    { ...rec, steps: rec.steps + 1 },
    { ...rec, steps: rec.steps - 1 },
    { ...rec, score: rec.score + 1 },
    { ...rec, log: [[1, 0, 1]] as typeof rec.log },
    { ...rec, log: [[0, 0, 1], [0, 0, 0]] as typeof rec.log },
    { ...rec, log: [[0, 0, 1], [rec.steps, 0, 0]] as typeof rec.log },
  ]) {
    expect(decodeChallenge(encodeChallenge(changed)!)).toBeNull();
  }
});

test("a malformed, oversized, or incompatible link has no opponent", () => {
  const hash = encodeChallenge(rec)!;
  for (const data of [
    "", "#ghost=1.", "#ghost=1.A", "#ghost=1._w", "#ghost=1.______8", "#ghost=1." + "A".repeat(500_000),
    hash.replace("1.", "2."), hash + "!", hash + "AA",
  ]) expect(decodeChallenge(data)).toBeNull();
  expect(encodeChallenge({ ...rec, steps: 72001 })).toBeNull();
});
