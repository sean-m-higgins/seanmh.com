import assert from 'node:assert/strict';
import test from 'node:test';

import { FightLoop, HOLD, MAX_FRAME, SLOW_SECONDS } from '../src/scripts/game/loop.ts';
import { mulberry32 } from '../src/scripts/game/rng.ts';
import { T } from '../src/scripts/game/tuning.ts';

const FRAME = 1 / 60;
const near = (actual, expected, slack = 1e-9) =>
  assert.ok(Math.abs(actual - expected) <= slack, `${actual} should be within ${slack} of ${expected}`);

/** Runs frames and reports the steps taken and the fight time handed to the animation. */
function run(loop, deltas, onStep = () => {}) {
  let steps = 0;
  let fightTime = 0;
  for (const delta of deltas) fightTime += loop.advance(delta, false, () => { steps++; onStep(steps); });
  return { steps, fightTime };
}
const frames = (count, delta = FRAME) => Array(count).fill(delta);

test('one second is 120 steps at any refresh rate', () => {
  for (const hz of [30, 60, 90, 144, 240]) {
    const { steps, fightTime } = run(new FightLoop(), frames(hz, 1 / hz));
    assert.ok(Math.abs(steps - 120) <= 1, `${steps} steps at ${hz}Hz`);
    near(fightTime, 1);
  }
});

test('uneven frames lose no time', () => {
  const rand = mulberry32(3);
  const deltas = Array.from({ length: 500 }, () => rand() * 0.04);
  const total = deltas.reduce((sum, delta) => sum + delta, 0);
  const { steps } = run(new FightLoop(), deltas);
  assert.ok(Math.abs(steps * T.DT - total) <= T.DT + 1e-9);
});

test('a stalled frame costs at most MAX_FRAME, and a backwards clock costs nothing', () => {
  assert.equal(run(new FightLoop(), [30]).steps, Math.floor(MAX_FRAME / T.DT + 1e-9));
  assert.equal(run(new FightLoop(), [-5]).steps, 0);
});

test('an impact stops the frame at once and holds for its full length', () => {
  const loop = new FightLoop();
  const { steps } = run(loop, [0.05], () => loop.impact({ type: 'counter', quality: 'perfect', points: 150 }));
  assert.equal(steps, 1, 'nothing may run after the impact');

  let held = 0;
  while (loop.advance(0.001, false, () => {}) === 0) held += 0.001;
  near(held, HOLD.perfect, 0.0015);
});

test('fight time given to animation is exactly the time simulated, through a hold', () => {
  const loop = new FightLoop();
  const { steps, fightTime } = run(loop, frames(120), (step) => {
    if (step === 31) loop.impact({ type: 'hit', reason: 'late' });
  });
  assert.ok(Math.abs(fightTime - steps * T.DT) <= T.DT);
  near(steps * T.DT, 2 - HOLD.hit, FRAME + T.DT);
});

test('harder blows hold longer, and overlapping holds do not add up', () => {
  assert.ok(HOLD.jab < HOLD.crisp && HOLD.crisp < HOLD.finisher && HOLD.finisher < HOLD.named && HOLD.named < HOLD.knockdown);
  assert.ok(HOLD.clean < HOLD.hit && HOLD.hit < HOLD.perfect && HOLD.perfect < HOLD.knockdown);
  const loop = new FightLoop();
  loop.hold(0.05);
  loop.hold(0.02);
  assert.equal(loop.advance(0.045, true, () => assert.fail('still held')), 0);
  assert.ok(loop.advance(0.01, false, () => {}) > 0);
});

test('an input is judged in the frame it arrives, on borrowed time', () => {
  const loop = new FightLoop();
  let steps = 0;
  const step = () => { steps++; };
  loop.advance(0.001, true, step);
  assert.equal(steps, 1);
  // The borrowed step is paid back: a second still holds 120 of them.
  for (let i = 0; i < 999; i++) loop.advance(0.001, false, step);
  assert.ok(Math.abs(steps - 120) <= 1, `${steps} steps`);
});

test('an input during a hold waits for the first live step', () => {
  const loop = new FightLoop();
  loop.hold(0.05);
  let steps = 0;
  const step = () => { steps++; };
  loop.advance(0.03, true, step);
  assert.equal(steps, 0);
  loop.advance(0.021, true, step);
  assert.equal(steps, 1);
});

test('a knockdown freezes, plays slowly, then recovers before the next opponent', () => {
  const loop = new FightLoop();
  loop.impact({ type: 'knockdown', opponent: 0 });
  assert.equal(run(loop, [0.1, 0.1]).steps, 0);
  const slow = run(loop, frames(15)).fightTime;
  assert.ok(slow < 0.12, `a quarter second of fall took ${slow}s of fight time`);
  const rest = run(loop, frames(Math.ceil(SLOW_SECONDS * 60)));
  assert.ok(slow + rest.fightTime < T.KNOCKDOWN_SECONDS, 'slow motion must end inside the interlude');
  near(run(loop, frames(60)).fightTime, 1);
});

test('reset clears a hold and slow motion', () => {
  const loop = new FightLoop();
  loop.impact({ type: 'knockdown', opponent: 0 });
  loop.reset();
  near(run(loop, frames(60)).fightTime, 1);
});
