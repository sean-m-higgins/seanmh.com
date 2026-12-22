import assert from "node:assert/strict";
import test from "node:test";
import { newBout } from "../src/scripts/game/combat.ts";
import { OPPONENTS, PLAYER } from "../src/scripts/game/render/cast.ts";
import { createMoves } from "../src/scripts/game/render/fighter-moves.ts";
import { createFighters } from "../src/scripts/game/render/fighters.ts";
import { flatInks } from "../src/scripts/game/render/inks.ts";
import {
  blendPose, createJoints, Limb, REST, samplePose, settleFactor, solve, solveLimb, stepSpring,
} from "../src/scripts/game/render/rig.ts";
import { WORLD } from "../src/scripts/game/render/world.ts";
import { ROSTER } from "../src/scripts/game/roster.ts";

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const near = (actual, expected, slack = 0.01) => assert.ok(Math.abs(actual - expected) <= slack, `${actual} is not ${expected}`);
const everyone = [PLAYER, ...OPPONENTS];
const tracksOf = (moves) => Object.values(moves).flatMap((entry) =>
  Array.isArray(entry) ? [entry] : Object.values(entry).filter(Array.isArray));

test("limb IK keeps both bones their length and bends the way it is told", () => {
  const joint = { x: 0, y: 0 };
  const end = { x: 60, y: 0 };
  solveLimb({ x: 0, y: 0 }, end, 50, 50, 1, joint);
  near(distance({ x: 0, y: 0 }, joint), 50);
  near(distance(joint, end), 50);
  assert.ok(joint.y > 0, "an elbow with swivel 1 hangs below the line");
  solveLimb({ x: 0, y: 0 }, end, 50, 50, -1, joint);
  assert.ok(joint.y < 0);
});

test("a hand out of reach is pulled in instead of stretching the arm", () => {
  const joint = { x: 0, y: 0 };
  const end = { x: 300, y: 400 };
  solveLimb({ x: 0, y: 0 }, end, 50, 40, 1, joint);
  near(Math.hypot(end.x, end.y), 90, 0.02);
  near(end.y / end.x, 400 / 300, 0.001);
});

test("poses blend, and a track holds its ends and hits its keys", () => {
  const from = { ...REST, lean: 0 };
  const to = { ...REST, lean: 1 };
  const out = { ...REST };
  near(blendPose(out, from, to, 0.25).lean, 0.25);
  const keys = [{ at: 0, pose: from, ease: (t) => t }, { at: 1, pose: to, ease: (t) => t }];
  near(samplePose(out, keys, -1).lean, 0);
  near(samplePose(out, keys, 0.5).lean, 0.5);
  near(samplePose(out, keys, 9).lean, 1);
  near(samplePose(out, keys, 0.9, true).lean, 0);
});

test("a move settles completely and cloth springs come to rest", () => {
  assert.equal(settleFactor(0, 0.1), 1);
  assert.ok(settleFactor(0.1, 0.1) < 0.02);
  const spring = { value: 0, velocity: 0 };
  for (let i = 0; i < 40; i++) stepSpring(spring, 1, 0.25);
  near(spring.value, 1);
});

test("a folded limb creases on the bisector instead of crossing itself", () => {
  const limb = new Limb([[0, 10, 10], [2, 10, 10]]);
  limb.set({ x: 0, y: 0 }, { x: 0, y: 60 }, { x: 60, y: 60 }, 1);
  const inside = { x: 0, y: 0 };
  // The inner edge of this right angle is the corner at (10, 50).
  for (let along = 0; along <= 2; along += 0.05) {
    for (const across of [1, -1]) {
      limb.at(along, across, inside);
      const onInnerSide = inside.x > 0.01 && inside.y < 59.99;
      if (onInnerSide) assert.ok(inside.x >= 9.99 && inside.y <= 50.01, JSON.stringify(inside));
    }
  }
});

test("there is one fighter for every name on the card", () => {
  assert.equal(OPPONENTS.length, ROSTER.length);
});

test("nobody's bones stretch and nobody's feet go through the canvas, in any drawing of any move", () => {
  const joints = createJoints();
  const pose = { ...REST };
  const target = { x: 260, y: -270 };
  for (const { build, guard } of everyone) {
    for (const track of tracksOf(createMoves(guard))) {
      for (let time = 0; time <= track.at(-1).at + 0.01; time += 1 / 60) {
        solve(joints, samplePose(pose, track, time), build, target);
        const { scale } = build;
        for (const side of ["near", "far"]) {
          // Swivel foreshortens the drawn bones, but can never lengthen them.
          assert.ok(distance(joints[`${side}Shoulder`], joints[`${side}Elbow`]) <= build.upperArm * scale + 0.01);
          assert.ok(distance(joints[`${side}Elbow`], joints[`${side}Glove`]) <= build.forearm * scale + 0.01);
          near(distance(joints[`${side}Hip`], joints[`${side}Knee`]), build.thigh * scale, 0.5);
          near(distance(joints[`${side}Knee`], joints[`${side}Ankle`]), build.shin * scale, 0.5);
          assert.ok(joints[`${side}Ankle`].y <= -14 * scale);
        }
      }
    }
  }
});

test("the three wind-ups put the loaded glove in three different places", () => {
  const joints = createJoints();
  for (const { build, guard } of OPPONENTS) {
    const { punch } = createMoves(guard);
    const loaded = Object.fromEntries(Object.entries(punch).map(([kind, track]) => {
      solve(joints, track[1].pose, build, { x: 0, y: 0 });
      const glove = kind === "right-straight" ? joints.farGlove : joints.nearGlove;
      // Measured from the neck: how far the arm is from the body is what the eye reads.
      return [kind, { x: glove.x - joints.neck.x, y: glove.y, head: joints.head.y }];
    }));
    assert.ok(loaded["left-straight"].y < loaded["right-straight"].y - 60, "high against low");
    assert.ok(loaded.hook.x < loaded["left-straight"].x - 25, "wide against tucked");
    assert.ok(loaded["right-straight"].head > loaded["left-straight"].head + 20, "crouched against upright");
  }
});

test("wind-ups, dodges, knockbacks and falls stay in the box a phone can show", () => {
  const joints = createJoints();
  const pose = { ...REST };
  const face = { x: 260, y: -270 };
  const shown = WORLD.action.right - WORLD.opponentX;
  /** How far behind its station a figure reaches: gloves, skull and hair, boots. */
  const reach = ({ scale }, headSize) => Math.max(
    27 * scale - Math.min(joints.nearGlove.x, joints.farGlove.x),
    14 * scale - Math.min(joints.nearAnkle.x, joints.farAnkle.x),
    (Math.cos(joints.headTurn) * 0.45 - Math.min(0, Math.sin(joints.headTurn))) * headSize * scale - joints.head.x,
  );
  for (const fighter of everyone) {
    const { build, headSize, guard, head } = fighter;
    const { punch, dodge, recoil, taken, fall } = createMoves(guard);
    const used = fighter === PLAYER ? { dodge, taken } : { punch, recoil, fall: { fall } };
    for (const [name, tracks] of Object.entries(used)) {
      for (const [kind, track] of Object.entries(tracks)) {
        let furthest = 0;
        for (let time = 0; time <= track.at(-1).at; time += 1 / 60) {
          solve(joints, samplePose(pose, track, time), build, face);
          furthest = Math.max(furthest, reach(build, headSize));
        }
        // A few units of rim light may touch the edge of the frame.
        assert.ok(furthest <= shown + 8, `${head} ${name} ${kind} reaches ${Math.round(furthest)} of ${shown}`);
      }
    }
  }
});

const INKS = flatInks();
/** Reads joints back off the canvas: every glove, boot and head is drawn from a translate and a rotate. */
function readJoints(fighters, state) {
  const calls = [];
  const context = {
    translate: (x, y) => calls.push({ x, y, turn: 0 }),
    rotate: (turn) => { if (calls.length) calls.at(-1).turn = turn; },
  };
  for (const name of [
    "save", "restore", "scale", "transform", "beginPath", "moveTo", "lineTo", "quadraticCurveTo", "closePath", "fill", "stroke", "ellipse", "clip", "fillRect",
  ]) context[name] = () => {};
  fighters.draw(context, INKS, state);
  const figure = (station, facing) => {
    let drawn = calls.slice(calls.findIndex(({ x, y }) => x === station && y === WORLD.floor) + 1);
    // Echoes and the misprinted plate come first; the figure itself follows its rim light, where it has one.
    if (facing < 0) drawn = drawn.slice(drawn.findIndex(({ x, y }) => x === -3.4 && y === -2.2) + 1);
    const [farGlove, , nearGlove, , head] = drawn.map(({ x, y, turn }) => ({ x: station + x * facing, y: WORLD.floor + y, turn }));
    return { gloves: [nearGlove, farGlove], head };
  };
  return { player: figure(WORLD.playerX, 1), opponent: figure(WORLD.opponentX, -1) };
}

test("a missed punch never touches the player's head, while they wait or as they answer", (t) => {
  const path = globalThis.Path2D;
  globalThis.Path2D = class {};
  t.after(() => { globalThis.Path2D = path; });
  const AIR = 8;
  const dt = 1 / 120;
  const dodges = { "left-straight": "right", "right-straight": "left", hook: "duck" };
  const size = (PLAYER.headSize / 100) * PLAYER.build.scale;
  /** Background between the nearer glove and the skull, which is as wide as it is, and taller. */
  const air = (fighters, state) => {
    const { player: { head }, opponent } = readJoints(fighters, state);
    const skull = [-56, -43, -30].map((up) => ({ x: head.x - Math.sin(head.turn) * up * size, y: head.y + Math.cos(head.turn) * up * size }));
    const apart = Math.min(...opponent.gloves.flatMap((glove) => skull.map((middle) => distance(glove, middle))));
    return apart - 45 * size - 27 * OPPONENTS[state.opponent].build.scale;
  };
  OPPONENTS.forEach(({ head }, opponent) => {
    for (const [kind, defense] of Object.entries(dodges)) {
      for (const [telegraph, left] of [[0.88, 0.4], [0.88, 0.2], [0.88, 0.01], [0.36, 0.15], [0.36, 0.03]]) {
        for (const quality of ["clean", "perfect"]) {
          for (const counters of [1, 3]) {
            const fighters = createFighters(false);
            const attack = { kind, defense, cue: "" };
            const state = { ...newBout(() => 0.5), time: 9, opponent, attack, phase: "telegraph", phaseTime: telegraph, phaseDuration: telegraph };
            const where = `${head} ${kind}, dodged ${left}s before it lands`;
            fighters.update(0, state);
            for (; state.phaseTime > left; state.phaseTime -= dt) fighters.update(dt, state);
            Object.assign(state, { phase: "counter", phaseTime: 0.5, phaseDuration: 0.5, counters });
            fighters.handle({ type: "dodge", defense }, state);
            const waiting = quality === "clean" && counters === 1;
            for (let step = 1; step < 60; step++) {
              fighters.update(dt, state);
              const since = step * dt;
              if (!waiting || step % 3) continue;
              // Leaving at the last instant, the head starts out on the glove and needs a moment to get clear.
              // Slipping right, the glove goes by behind the head, so it is only judged once it is through.
              if (defense === "right" ? since > 0.12 : left >= 0.2 || since > 0.08) assert.ok(air(fighters, state) >= AIR, `${where}: ${air(fighters, state)} after ${since}`);
            }
            fighters.handle({ type: "counter", quality, points: 1 }, state);
            state.phase = "recover";
            fighters.update(1 / 60, state);
            assert.ok(air(fighters, state) >= AIR, `${where}: ${air(fighters, state)} at a ${quality} contact`);
          }
        }
      }
    }
  });
});
