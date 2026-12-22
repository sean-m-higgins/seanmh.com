import assert from "node:assert/strict";
import test from "node:test";
import { posterName, recordFor } from "../src/scripts/game/poster.ts";

test("the record is set in the singular when there was one", () => {
  assert.deepEqual(recordFor({ counters: 1, perfects: 0, opponent: 0 }), ["1 COUNTER", "0 PERFECT", "0 PUT DOWN"]);
  assert.deepEqual(recordFor({ counters: 34, perfects: 12, opponent: 3 }), ["34 COUNTERS", "12 PERFECT", "3 PUT DOWN"]);
});

test("the file is named for the bout, and the card wraps past the champion", () => {
  assert.equal(posterName({ score: 12450, opponent: 3 }), "counter-you-v-null-pointer-12450.png");
  assert.equal(posterName({ score: 90, opponent: 6 }), "counter-you-v-off-by-one-90.png");
});
