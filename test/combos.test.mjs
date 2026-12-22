import assert from 'node:assert/strict';
import test from 'node:test';

import { defenseIsOpen, canFollowUp, newBout, stepCombat } from '../src/scripts/game/combat.ts';
import { COMBINATIONS, combinationFor } from '../src/scripts/game/combos.ts';
import { T } from '../src/scripts/game/tuning.ts';

const DT = T.DT;
const still = () => 0;
const step = (state, ...actions) => stepCombat(state, DT, actions, still);

/** A bout with a clean counter just landed. */
function opened(changes = {}) {
  const state = Object.assign(newBout(still), { time: 5 }, changes);
  while (state.phase === 'telegraph' && state.phaseDuration - state.phaseTime < 0.3) step(state);
  assert.equal(step(state, state.attack.defense)[0].type, 'dodge');
  assert.equal(step(state, 'counter')[0].type, 'counter');
  return state;
}

/** Throws `punches`, each `since` seconds after the last, and returns every event. */
function throwAll(state, punches, since = 0.23) {
  const events = [];
  for (const punch of punches) {
    while (canFollowUp(state) && state.phaseDuration - state.phaseTime < since) events.push(...step(state));
    events.push(...step(state, punch));
  }
  return events;
}
const landed = (events) => events.filter((event) => event.type === 'follow-up');

test('any follow-up lands after a counter: space, or any direction, even the same one again', () => {
  for (const punches of [['counter', 'counter', 'counter'], ['left', 'left', 'left'], ['duck', 'right', 'duck']]) {
    const state = opened();
    const events = landed(throwAll(state, punches));
    assert.deepEqual(events.map((event) => event.punch), punches);
    assert.equal(state.followUps, 3);
    assert.equal(state.bestCombo, 4);
    assert.equal(state.hits, 0);
    assert.equal(state.chain, 1, 'only counters build the chain');
  }
});

test('mashing is never lost or punished: early presses queue, extra ones are dropped', () => {
  const state = opened();
  const { pressure } = state;
  const events = step(state, 'counter', 'counter', 'counter', 'counter', 'counter', 'counter');
  while (state.phase === 'recover') events.push(...step(state, 'counter'));
  // And the last mashed press spills into the next punch.
  events.push(...step(state, 'counter'), ...step(state, 'left'));
  const punches = landed(events);
  assert.equal(punches.length, T.COMBO_LENGTH);
  assert.ok(punches.every((event) => event.quality === 'clean'), 'but it is never on the beat');
  assert.equal(punches.at(-1).finish, true);
  assert.equal(events.filter((event) => event.type === 'miss' || event.type === 'hit').length, 0);
  assert.equal(state.chain, 1);
  assert.ok(state.pressure > pressure - 12);
});

test('punches leave at least COMBO_GAP apart', () => {
  const state = opened();
  step(state, 'left', 'right');
  let last = state.time;
  const gaps = [];
  while (canFollowUp(state) && gaps.length < 2) {
    if (landed(step(state)).length) { gaps.push(state.time - last); last = state.time; }
  }
  for (const gap of gaps) assert.ok(gap >= T.COMBO_GAP - DT * 1.5 && gap <= T.COMBO_GAP + DT * 2, `${gap}`);
});

test('on the beat a follow-up lands crisp and is worth half as much again', () => {
  const [plain] = landed(throwAll(opened(), ['left'], 0.15));
  const [crisp] = landed(throwAll(opened(), ['left'], 0.23));
  const [late] = landed(throwAll(opened(), ['left'], 0.35));
  assert.deepEqual([plain.quality, crisp.quality, late.quality], ['clean', 'perfect', 'clean']);
  assert.equal(crisp.points, plain.points * 1.5);
});

test('every named combination can be thrown, ends itself, pays its bonus and hurts twice as much', () => {
  for (const { name, punches } of COMBINATIONS) {
    const state = opened();
    const last = landed(throwAll(state, punches, 0.15)).at(-1);
    assert.equal(last.name, name);
    assert.equal(last.finish, true);
    assert.equal(last.points, T.NAMED_BASE);
    assert.equal(last.total, T.NAMED_BASE + T.FOLLOW_UP_BASE * (punches.length - 1));
    assert.equal(state.damage, 1 + T.NAMED_DAMAGE);
    assert.equal(canFollowUp(state), false);
  }
});

test('no combination hides inside another, and each fits the room there is', () => {
  for (const { name, punches } of COMBINATIONS) {
    assert.ok(punches.length >= 3 && punches.length <= T.COMBO_LENGTH, name);
    for (let cut = 1; cut < punches.length; cut++) assert.equal(combinationFor(punches.slice(0, cut)), null, `${name} at ${cut}`);
  }
  assert.equal(new Set(COMBINATIONS.map(({ name }) => name)).size, COMBINATIONS.length);
});

test('stopping early simply ends it, and he comes again', () => {
  const state = opened();
  throwAll(state, ['left']);
  const events = [];
  while (state.phase === 'recover') events.push(...step(state));
  assert.deepEqual(events.map((event) => event.type), ['attack']);
  assert.equal(state.chain, 1);
});

test('a press a breath too late is let go, but a real wrong move still costs', () => {
  const late = opened();
  while (late.phase !== 'telegraph') step(late);
  const wrongs = ['counter', 'left', 'right', 'duck'].filter((move) => move !== late.attack.defense);
  assert.deepEqual(step(late, ...wrongs), []);
  while (!defenseIsOpen(late)) step(late);
  assert.ok(late.phaseDuration - late.phaseTime < T.COMBO_LATE, 'the ease-in opens the slip inside the grace');
  assert.equal(step(late, late.attack.defense)[0].type, 'dodge', 'a right answer is never swallowed');

  const wrong = opened();
  while (wrong.phase !== 'telegraph' || wrong.phaseDuration - wrong.phaseTime < T.COMBO_LATE + DT) step(wrong);
  const [event] = step(wrong, ['left', 'right', 'duck'].find((move) => move !== wrong.attack.defense));
  assert.equal(event.type, 'hit');
});

test('nothing follows a missed opening or a punch taken', () => {
  const missed = Object.assign(newBout(still), { time: 5 });
  while (missed.phaseDuration - missed.phaseTime < 0.3) step(missed);
  step(missed, missed.attack.defense);
  while (missed.phase === 'counter') step(missed);
  assert.equal(canFollowUp(missed), false);
  assert.equal(step(missed, 'counter')[0].reason, 'whiff');

  const tagged = newBout(still);
  while (tagged.phase === 'telegraph') step(tagged);
  assert.equal(canFollowUp(tagged), false);
});

test('a follow-up breaks up a flurry', () => {
  const state = opened({ flurryLeft: 2 });
  assert.equal(state.phaseDuration, T.RECOVER_FLURRY);
  throwAll(state, ['left'], T.COMBO_GAP);
  assert.equal(state.flurryLeft, 0);
  assert.ok(state.phaseTime > 0.3);
});

test('a finisher can put him down, and a jab cannot', () => {
  const brink = { damage: T.KNOCKDOWN_COUNTERS - 2 };
  const jab = opened(brink);
  throwAll(jab, ['left']);
  assert.equal(jab.phase, 'recover');
  const events = throwAll(jab, ['right', 'counter', 'left']);
  assert.deepEqual(events.slice(-2).map((event) => event.type), ['follow-up', 'knockdown']);
  assert.equal(jab.damage, T.KNOCKDOWN_COUNTERS);
  assert.equal(jab.phase, 'knockdown');
  while (jab.phase === 'knockdown') step(jab, 'counter');
  assert.equal(jab.damage, 0);
  assert.equal(jab.open, false);
});

test('the dearest combination stays inside what the Worker allows a punch', () => {
  for (const { punches } of COMBINATIONS) {
    const state = opened({ chain: 20 });
    const before = state.score;
    throwAll(state, punches);
    assert.ok(state.score - before <= 600 * punches.length, `${state.score - before}`);
  }
});
