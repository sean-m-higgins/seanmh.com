import assert from "node:assert/strict";
import test from "node:test";
import { newBout, stepCombat } from "../src/scripts/game/combat.ts";
import { Replay } from "../src/scripts/game/replay.ts";
import { T } from "../src/scripts/game/tuning.ts";

function bout() {
  const replay = new Replay();
  const rand = () => 0.8;
  const state = newBout(rand);
  function step(...actions) {
    const events = stepCombat(state, T.DT, actions, rand);
    replay.record(state, events);
  }
  function play(...punches) {
    for (let i = 0; i < 60; i++) step();
    step(state.attack.defense);
    step("counter", ...punches);
    for (let i = 0; state.phase !== "telegraph" && i < 500; i++) step();
    assert.equal(state.phase, "telegraph");
  }
  return { state, replay, step, play };
}

function watch(replay, hz = 60) {
  const shots = [];
  const scene = {
    update() {},
    handle(event, state) { shots.push({ event, state }); },
  };
  replay.start();
  let frames = 0;
  while (replay.advance(1 / hz, scene)) assert.ok(++frames < 11 * hz);
  return { shots, seconds: frames / hz };
}

test("half-speed replay retains the highest-scoring combination and its original punches", () => {
  const { replay, play, state } = bout();
  play("left", "right", "counter");
  play("left");
  const end = structuredClone(state);
  assert.equal(replay.label, "Hotfix");
  const { shots, seconds } = watch(replay, 20);
  assert.deepEqual(shots.map(({ event }) => event.type), ["dodge", "counter", "follow-up", "follow-up", "follow-up"]);
  assert.deepEqual(shots[2].state.combo, ["left"]);
  assert.deepEqual(shots[2].state.queue.map(({ punch }) => punch), ["right", "counter"]);
  assert.ok(seconds > 3 && seconds < 4.1);
  assert.deepEqual(watch(replay, 144).shots, shots);
  assert.deepEqual(state, end);
});

test("the most recent knockdown wins even over a bigger earlier combination", () => {
  const { replay, state, play } = bout();
  state.damage = T.KNOCKDOWN_COUNTERS - 3;
  play("left", "right", "counter");
  state.damage = T.KNOCKDOWN_COUNTERS - 1;
  play();
  play("right");
  assert.equal(replay.label, "Knockdown");
  const { shots } = watch(replay);
  assert.equal(shots.at(-1).event.type, "knockdown");
  assert.equal(shots.at(-1).state.opponent, 1);
  assert.equal(state.opponent, 2);
});

test("a scoreless bout can replay the last hit and stop without a second result", () => {
  const { replay, state, step } = bout();
  for (let i = 0; state.phase !== "over" && i < 2000; i++) step();
  assert.equal(state.phase, "over");
  assert.equal(replay.label, "Last hit");
  const { shots } = watch(replay);
  assert.equal(shots.find(({ event }) => event.type === "hit").state.hits, state.hits);
  assert.equal(watch(new Replay()).seconds, 0);
});
