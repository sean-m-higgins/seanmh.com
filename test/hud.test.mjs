import assert from "node:assert/strict";
import test from "node:test";
import { newBout } from "../src/scripts/game/combat.ts";
import { beatFor, deltaFor, hintFor } from "../src/scripts/game/hud.ts";
import { LANDING } from "../src/scripts/game/render/fighter-moves.ts";
import { ROSTER } from "../src/scripts/game/roster.ts";
import { T } from "../src/scripts/game/tuning.ts";
import { setLine, woodStyle } from "../src/scripts/game/wood-type.ts";

const bout = (changes = {}) => ({ ...newBout(() => 0.5), ...changes });

test("coaching walks a first-timer from the arrow to the clock, then stops", () => {
  assert.match(hintFor(bout(), 0, false), /way the arrow points/);
  assert.match(hintFor(bout({ phase: "counter" }), 0, false), /space/);
  assert.match(hintFor(bout({ phase: "counter" }), 0, true), /Tap counter/);
  assert.match(hintFor(bout({ counters: 2 }), 0, false), /thick blocks/);
  assert.match(hintFor(bout({ counters: 3 }), 0, false), /Keep punching/);
  assert.match(hintFor(bout({ counters: 6, perfects: 1 }), 0, false, "", 1), /clock/);
  assert.equal(hintFor(bout({ counters: 8, perfects: 1 }), 0, false, "", 1), "");
});

test("combinations are taught to anyone who has not landed one, old hands included, and then dropped", () => {
  const old = (changes, touch = false, known = 0) => hintFor(bout(changes), 9000, touch, "", known);
  assert.equal(old({}), "");
  assert.match(old({ counters: 1 }), /Space or any arrow/);
  assert.match(old({ counters: 1 }, true), /Any button/);
  assert.match(old({ counters: 2, followUps: 3 }), /left, right, space/);
  assert.match(old({ counters: 2, followUps: 3 }, true), /hook, over, punch/);
  assert.equal(old({ counters: 2 }, false, 1), "", "landed one: nothing left to teach");
  assert.equal(old({ counters: 20 }), "", "not interested: stop asking");
});

test("a tag is answered with what went wrong", () => {
  assert.match(hintFor(bout(), 0, false, "late"), /^Sooner/);
  assert.match(hintFor(bout(), 0, false, "wrong"), /way the arrow points/);
  assert.match(hintFor(bout(), 0, false, "early"), /turns solid/);
  // Going early gets easier once the warmup is over, so this one outlives the other lessons.
  assert.match(hintFor(bout({ counters: 12, perfects: 2 }), 0, false, "early"), /turns solid/);
  assert.equal(hintFor(bout(), 500, false, "early"), "");
});

test("nobody with a score on the board is coached, and nobody is coached mid-knockdown", () => {
  assert.equal(hintFor(bout(), 500, false), "");
  assert.equal(hintFor(bout({ phase: "knockdown" }), 0, false), "");
});

test("the result line tells first, better, level, worse and scoreless apart", () => {
  assert.match(deltaFor(300, 300, 0), /first score/);
  assert.equal(deltaFor(1500, 1500, 400), "A new best, by 1,100.");
  assert.match(deltaFor(400, 400, 400), /Level/);
  assert.equal(deltaFor(400, 1500, 1500), "1,100 short of your best, 1,500.");
  assert.match(deltaFor(0, 1500, 1500), /No counters/);
});

test("a knockdown shows the result, then the next name, then clears before the next punch", () => {
  const at = (phaseTime) => beatFor(bout({ phase: "knockdown", phaseTime }));
  assert.equal(at(T.KNOCKDOWN_SECONDS), "", "he is still falling");
  assert.equal(at(T.KNOCKDOWN_SECONDS - LANDING - 0.3), "down");
  assert.equal(at(1), "next");
  assert.equal(at(0.1), "");
  assert.equal(beatFor(bout()), "");
});

test("every name on the card fills one shared measure using the width axis alone", () => {
  for (const { name } of ROSTER) {
    const line = setLine(name.toUpperCase(), 3.08);
    assert.ok(Math.abs(line.em - 3.08) < 0.002, `${name} sets to ${line.em}`);
    assert.ok(line.width >= 75 && line.width <= 100);
  }
});

test("a line that cannot reach the measure stops at the end of the axis", () => {
  assert.equal(setLine("I", 5).width, 100);
  assert.equal(setLine("MERGE CONFLICT", 1).width, 75);
  assert.equal(woodStyle("I", 5), "--wdth:100%;--em:0.188");
});
