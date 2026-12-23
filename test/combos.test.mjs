import assert from 'node:assert/strict';
import test from 'node:test';

import { defenseIsOpen, canFollowUp, newBout, stepCombat } from '../src/scripts/game/combat.ts';
import { COMBINATIONS, matchingCombo, PUNCH } from '../src/scripts/game/combos.ts';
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

/** Press at fixed intervals, then let all committed blows resolve. */
function throwAll(state, punches, since = 0.15) {
  const events = [];
  for (const punch of punches) {
    while (canFollowUp(state) && state.time - state.lastPress < since - 1e-9) events.push(...step(state));
    if (!canFollowUp(state)) break;
    events.push(...step(state, punch));
  }
  while (state.queue.length) events.push(...step(state));
  return events;
}
const landed = (events) => events.filter((event) => event.type === 'follow-up');

test('each control always throws its own punch and travels for the specified time', () => {
  assert.deepEqual(PUNCH, { left: 'hook', right: 'overhand', duck: 'body', counter: 'jab' });
  assert.ok(T.PUNCH_SECONDS.left > T.PUNCH_SECONDS.counter);
  for (const punch of Object.keys(PUNCH)) {
    const state = opened();
    const start = state.time;
    assert.deepEqual(step(state, punch), []);
    while (state.queue.length) step(state);
    assert.deepEqual(state.combo, [punch]);
    assert.ok(Math.abs(state.time - DT - start - T.PUNCH_SECONDS[punch]) < 1e-9);
  }
});

test('no single button earns a finisher and a wrong order closes the opening', () => {
  for (const punch of Object.keys(PUNCH)) {
    const state = opened();
    const events = throwAll(state, Array(6).fill(punch), 0);
    assert.equal(events.at(-1).type, 'broken');
    assert.ok(landed(events).every(event => !event.finish));
    assert.ok(state.followUps <= 2);
    assert.equal(state.damage, 1);
    assert.equal(state.chain, 1);
    assert.equal(canFollowUp(state), false);
  }
});

test('a shared deadline charges every punch and rewards quicker input on longer strings', () => {
  const long = ['counter', 'right', 'left', 'right'];
  const fast = opened();
  const start = fast.time;
  const finisher = landed(throwAll(fast, long, 0)).at(-1);
  assert.equal(finisher.name, 'Ship It');
  const cost = long.reduce((sum, punch) => sum + T.PUNCH_SECONDS[punch], 0);
  assert.ok(Math.abs(fast.time - DT - start - cost) < 1e-9);
  const slow = opened();
  throwAll(slow, long, 0.25);
  assert.equal(slow.followUps, 3);
  assert.equal(slow.damage, 1);
  assert.equal(slow.phase, 'telegraph');
  assert.equal(slow.queue.length, 0);
  assert.equal(landed(throwAll(opened(), ['left', 'right', 'counter'], 0.25)).at(-1).name, 'Hotfix');
});

test('a punch exactly on the deadline lands, one tick later misses', () => {
  const punches = ['counter', 'right', 'left', 'right'];
  const travel = punches.reduce((sum, key) => sum + T.PUNCH_SECONDS[key], 0);
  for (const extra of [0, DT]) {
    const state = opened();
    while (state.time - state.lastPress < T.COMBO_SECONDS - travel + extra - 1e-9) step(state);
    const last = landed(throwAll(state, punches, 0)).at(-1);
    assert.equal(last.finish, extra === 0);
  }
});

test('on the beat a follow-up lands crisp and is worth half as much again', () => {
  const [plain] = landed(throwAll(opened(), ['left'], 0.09));
  const [crisp] = landed(throwAll(opened(), ['left'], 0.18));
  const [late] = landed(throwAll(opened(), ['left'], 0.35));
  assert.deepEqual([plain.quality, crisp.quality, late.quality], ['clean', 'perfect', 'clean']);
  assert.equal(crisp.points, plain.points * 1.5);
});

test('every named combination can be thrown, ends itself, pays its bonus and hurts twice as much', () => {
  for (const { name, punches } of COMBINATIONS) {
    const state = opened();
    const last = landed(throwAll(state, punches, 0.10)).at(-1);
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
    for (let cut = 1; cut < punches.length; cut++) assert.ok(matchingCombo(punches.slice(0, cut)).punches.length > cut, `${name} at ${cut}`);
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
  throwAll(state, ['left'], 0.1);
  assert.equal(state.flurryLeft, 0);
  assert.ok(state.phaseTime > 0.3);
});

test('a finisher can put him down, and a jab cannot', () => {
  const brink = { damage: T.KNOCKDOWN_COUNTERS - 2 };
  const jab = opened(brink);
  throwAll(jab, ['counter']);
  assert.equal(jab.phase, 'recover');
  const events = throwAll(jab, ['right', 'left', 'right']);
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
