import assert from "node:assert/strict";
import test from "node:test";
import { ATTACKS, defenseIsOpen, newBout } from "../src/scripts/game/combat.ts";
import { COMBINATIONS } from "../src/scripts/game/combos.ts";
import { Drill } from "../src/scripts/game/gym.ts";
import { mulberry32 } from "../src/scripts/game/rng.ts";
import { T } from "../src/scripts/game/tuning.ts";

function gym(id) {
  const random = mulberry32(17);
  const state = newBout(random);
  const drill = new Drill(id);
  drill.reset(state);
  const step = (...actions) => drill.step(state, actions, random);
  function waitFor(predicate) {
    for (let i = 0; i < 3 / T.DT; i++) {
      if (predicate(state)) return;
      step();
    }
    assert.fail("Drill stalled during " + state.phase);
  }
  return { state, drill, step, waitFor };
}

test("defense drills repeat the chosen punch without scoring or knocking the partner down", () => {
  for (const attack of ATTACKS) {
    const { state, drill, step, waitFor } = gym(attack.kind);
    for (let rep = 1; rep <= 40; rep++) {
      waitFor(defenseIsOpen);
      assert.equal(state.attack.kind, attack.kind);
      step(attack.defense);
      assert.equal(drill.reps, rep - 1);
      assert.match(drill.hint(state, true), /counter now/);
      waitFor((s) => s.phaseTime <= T.PERFECT_MAX);
      step("counter");
      assert.match(drill.hint(state, false), /Perfect/);
      assert.equal(drill.reps, rep);
      assert.equal(state.score, 0);
      assert.equal(state.damage, 0);
      assert.equal(state.opponent, 0);
    }
    drill.reset(newBout(() => 0));
    assert.equal(drill.reps, 0);
  }
});

test("every named combination counts once after queued punches land", () => {
  for (const { name, punches } of COMBINATIONS) {
    const { state, drill, step, waitFor } = gym(name);
    for (let rep = 1; rep <= 4; rep++) {
      waitFor(defenseIsOpen);
      step("duck", "counter", ...punches);
      assert.equal(drill.reps, rep - 1);
      waitFor((s) => s.queue.length === 0);
      assert.equal(drill.reps, rep);
      assert.equal(state.score, 0);
      assert.match(drill.hint(state, false), /landed/);
    }
  }
});

test("gym coaching distinguishes a wrong order from a missed timing window", () => {
  const { state, drill, step, waitFor } = gym("Hotfix");
  waitFor(defenseIsOpen);
  step("duck", "counter");
  assert.equal(drill.hint(state, true), "hook · overhand · jab");
  assert.equal(drill.hint(state, false), "left · right · space");
  step("left");
  waitFor((s) => s.combo.length === 1);
  assert.equal(drill.hint(state, false), "right · space");
  step("left");
  waitFor((s) => !s.open);
  assert.match(drill.hint(state, false), /Wrong order/);
  waitFor(defenseIsOpen);
  step("duck");
  waitFor((s) => s.phase === "recover");
  assert.match(drill.hint(state, false), /Counter sooner/);
  assert.equal(drill.reps, 0);
});

test("unanswered punches and whiff bursts never send a drill to the scorecard", () => {
  const { state, drill, step } = gym("hook");
  const burst = Array(30).fill("counter");
  for (let i = 0; i < 60 / T.DT; i++) {
    for (const event of i % 100 ? step() : step(...burst)) {
      assert.notEqual(event.type, "over");
      if (event.type === "attack") assert.equal(event.attack.kind, "hook");
    }
  }
  assert.ok(state.hits > 10);
  assert.equal(state.pressure, T.PRESSURE_MAX);
  assert.equal(drill.reps, 0);
});

test("the gym prompts ahead of queued punches and warns when the remaining strikes cannot fit", () => {
  const { drill, state, waitFor, step } = gym("Ship It");
  waitFor(defenseIsOpen);
  step("duck", "counter");
  waitFor(s => s.time - s.lastPress >= 0.3);
  step("counter");
  assert.match(drill.hint(state, true), /Too late/);
  step("right", "left", "right");
  waitFor(s => s.phase === "telegraph");
  assert.equal(drill.reps, 0);
  assert.match(drill.hint(state, false), /timed out/);

  waitFor(defenseIsOpen);
  step("duck", "counter", "counter", "right");
  assert.equal(drill.hint(state, true), "hook · overhand");
  step("left", "right");
  assert.match(drill.hint(state, true), /flight/);
  waitFor(s => !s.open);
  assert.equal(drill.reps, 1);
});
