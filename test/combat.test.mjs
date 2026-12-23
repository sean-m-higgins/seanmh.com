import assert from 'node:assert/strict';
import test from 'node:test';

import { defenseIsOpen, defenseWindow, easedHeat, newBout, stepCombat } from '../src/scripts/game/combat.ts';
import { mulberry32 } from '../src/scripts/game/rng.ts';
import { T } from '../src/scripts/game/tuning.ts';

const DT = 1 / 120;
const fixedRandom = () => 0;

function advanceUntil(state, predicate, limitSeconds = 5) {
  const events = [];
  for (let elapsed = 0; elapsed < limitSeconds && !predicate(); elapsed += DT) {
    events.push(...stepCombat(state, DT, [], fixedRandom));
  }
  return events;
}

test('correct defense opens a counter and awards a clean score', () => {
  const state = newBout(fixedRandom);
  assert.equal(state.attack.kind, 'left-straight');
  assert.equal(state.attack.defense, 'right');
  advanceUntil(state, () => defenseIsOpen(state));

  const dodge = stepCombat(state, DT, ['right'], fixedRandom);
  assert.equal(dodge[0].type, 'dodge');
  assert.equal(state.phase, 'counter');

  const counter = stepCombat(state, DT, ['counter'], fixedRandom);
  assert.equal(counter[0].type, 'counter');
  assert.equal(counter[0].quality, 'clean');
  assert.equal(state.score, 100);
  assert.equal(state.chain, 1);
  assert.equal(state.counters, 1);
});

test('waiting into the perfect band earns the perfect timing bonus', () => {
  const state = newBout(fixedRandom);
  advanceUntil(state, () => defenseIsOpen(state));
  stepCombat(state, DT, ['right'], fixedRandom);
  advanceUntil(state, () => state.phaseTime <= T.PERFECT_MAX);

  const events = stepCombat(state, DT, ['counter'], fixedRandom);
  assert.equal(events[0].type, 'counter');
  assert.equal(events[0].quality, 'perfect');
  assert.equal(events[0].points, 150);
  assert.equal(state.perfects, 1);
});

test('early and incorrect defense both result in a hit and reset the chain', () => {
  const early = newBout(fixedRandom);
  early.chain = 5;
  const earlyEvents = stepCombat(early, DT, ['right'], fixedRandom);
  assert.equal(earlyEvents[0].type, 'hit');
  assert.equal(earlyEvents[0].reason, 'early');
  assert.equal(early.chain, 0);

  const wrong = newBout(fixedRandom);
  advanceUntil(wrong, () => defenseIsOpen(wrong));
  const wrongEvents = stepCombat(wrong, DT, ['left'], fixedRandom);
  assert.equal(wrongEvents[0].type, 'hit');
  assert.equal(wrongEvents[0].reason, 'wrong');
  assert.equal(wrong.hits, 1);
});

test('a counter outside its opening is a pressure-costing whiff', () => {
  const state = newBout(fixedRandom);
  state.chain = 3;
  const before = state.pressure;
  const events = stepCombat(state, DT, ['counter'], fixedRandom);
  assert.equal(events[0].type, 'miss');
  assert.equal(events[0].reason, 'whiff');
  assert.equal(state.chain, 0);
  assert.ok(state.pressure < before - 6.9);
});

test('passive play drains pressure and ends the bout', () => {
  const state = newBout(fixedRandom);
  const events = advanceUntil(state, () => state.phase === 'over', 30);
  assert.equal(state.phase, 'over');
  assert.ok(events.some((event) => event.type === 'over'));
});

test('attack selection does not immediately repeat the same punch', () => {
  const state = newBout(fixedRandom);
  const first = state.attack.kind;
  advanceUntil(state, () => defenseIsOpen(state));
  stepCombat(state, DT, ['right'], fixedRandom);
  stepCombat(state, DT, ['counter'], fixedRandom);
  advanceUntil(state, () => state.phase === 'telegraph');
  assert.notEqual(state.attack.kind, first);
});

test('success raises heat, speeds telegraphs, and can schedule multi-punch flurries', () => {
  const values = [0, 0, 0, 0, 0, 0];
  const random = () => values.shift() ?? 0;
  const state = newBout(random);
  state.heat = 0.8;
  // Past the opening warmup, so heat drives the windows on its own.
  state.time = T.WARMUP_SECONDS;
  advanceUntil(state, () => defenseIsOpen(state));
  stepCombat(state, DT, ['right'], random);
  stepCombat(state, DT, ['counter'], random);
  const events = [];
  for (let elapsed = 0; elapsed < 1 && state.phase !== 'telegraph'; elapsed += DT) {
    events.push(...stepCombat(state, DT, [], random));
  }
  assert.equal(state.phase, 'telegraph');
  assert.ok(state.phaseDuration < 0.5);
  assert.equal(state.flurryLeft, 1);
  assert.ok(events.some((event) => event.type === 'attack' && event.flurry));
});

test('a hit lowers heat and creates a longer recovery beat', () => {
  const state = newBout(fixedRandom);
  state.heat = 0.8;
  advanceUntil(state, () => defenseIsOpen(state));
  stepCombat(state, DT, ['left'], fixedRandom);
  assert.ok(state.heat < 0.6);
  assert.equal(state.phase, 'recover');
  assert.ok(state.phaseTime > 0.6);
});

test('the chain multiplier caps at four times base score', () => {
  const state = newBout(fixedRandom);
  state.chain = 20;
  advanceUntil(state, () => defenseIsOpen(state));
  stepCombat(state, DT, ['right'], fixedRandom);
  const events = stepCombat(state, DT, ['counter'], fixedRandom);
  assert.equal(events[0].type, 'counter');
  assert.equal(events[0].points, 400);
});

test('the opening warmup keeps early exchanges readable at identical heat', () => {
  // Eat the opening punch first, then pin heat and the clock so the next
  // telegraph is generated at exactly the heat and bout time we want.
  const telegraphAt = (time) => {
    const state = newBout(fixedRandom);
    advanceUntil(state, () => state.phase === 'recover', 3);
    state.heat = 1;
    state.time = time;
    advanceUntil(state, () => state.phase === 'telegraph', 3);
    return { telegraph: state.phaseDuration, eased: easedHeat(state) };
  };

  const opening = telegraphAt(0);
  const settled = telegraphAt(T.WARMUP_SECONDS);

  // Same nominal heat, but the opening bell sees only a fraction of it.
  assert.ok(opening.eased < settled.eased);
  assert.ok(Math.abs(settled.eased - 1) < 0.01, 'warmup must fully burn off');
  // A slower telegraph is the whole point: more time to read the punch.
  assert.ok(
    opening.telegraph > settled.telegraph,
    `opening telegraph ${opening.telegraph} should outlast settled ${settled.telegraph}`,
  );
  // The defense window must stay above human reaction time at the bell.
  assert.ok(opening.telegraph > 0.6);
});

test('the pressure clock ends the bout even for a flawless counter-puncher', () => {
  const rand = mulberry32(9);
  const state = newBout(rand);
  let counterAt = null;

  // Never miss a read, and always counter inside the perfect band — the best
  // pressure income the scoring contract allows.
  for (let step = 0; step < 120 * 300 && state.phase !== 'over'; step++) {
    const actions = [];
    if (state.phase === 'telegraph') {
      counterAt = null;
      if (defenseIsOpen(state)) actions.push(state.attack.defense);
    } else if (state.phase === 'counter') {
      if (counterAt === null) counterAt = (T.PERFECT_MIN + T.PERFECT_MAX) / 2;
      if (state.phaseTime <= counterAt) {
        actions.push('counter');
        counterAt = null;
      }
    }
    stepCombat(state, DT, actions, rand);
  }

  assert.equal(state.phase, 'over', 'a perfect run must still run out of pressure');
  assert.equal(state.hits, 0);
  // The Worker rejects submitted runs longer than 300s as implausible, so the
  // clock has to expire comfortably inside that ceiling.
  assert.ok(state.time < 300, `bout ran ${state.time.toFixed(1)}s, past the 300s leaderboard ceiling`);
});

/** One counter away from putting the first opponent down, with the opening live. */
function onTheBrink() {
  const state = newBout(fixedRandom);
  state.damage = T.KNOCKDOWN_COUNTERS - 1;
  advanceUntil(state, () => defenseIsOpen(state));
  stepCombat(state, DT, ['right'], fixedRandom);
  return state;
}

test('the tenth counter is a knockdown, and input queued behind it is dropped', () => {
  const state = onTheBrink();
  const events = stepCombat(state, DT, ['counter', 'counter', 'left'], fixedRandom);
  assert.deepEqual(events.map((event) => event.type), ['counter', 'knockdown']);
  assert.equal(events[1].opponent, 0);
  assert.equal(state.phase, 'knockdown');
  assert.equal(state.chain, 1, 'a dropped input must not break the chain');
});

test('nothing can be gained or lost while an opponent is down', () => {
  const state = onTheBrink();
  stepCombat(state, DT, ['counter'], fixedRandom);
  const { time, pressure, score, chain, hits } = state;
  for (let i = 0; i < 60; i++) stepCombat(state, DT, ['counter', 'left', 'duck'], fixedRandom);
  assert.equal(state.phase, 'knockdown');
  assert.deepEqual({ time: state.time, pressure: state.pressure, score: state.score, chain: state.chain, hits: state.hits },
    { time, pressure, score, chain, hits });
});

test('the next opponent enters after the interlude, fresh and swinging', () => {
  const state = onTheBrink();
  stepCombat(state, DT, ['counter'], fixedRandom);
  let elapsed = 0;
  let events = [];
  while (state.phase === 'knockdown') {
    events = stepCombat(state, DT, [], fixedRandom);
    elapsed += DT;
  }
  assert.ok(Math.abs(elapsed - T.KNOCKDOWN_SECONDS) <= 2 * DT, `interlude ran ${elapsed}s`);
  assert.deepEqual(events.map((event) => event.type), ['entrance', 'attack']);
  assert.equal(events[0].opponent, 1);
  assert.equal(state.opponent, 1);
  assert.equal(state.damage, 0);
  assert.equal(state.phase, 'telegraph');
});

test('an input is judged against the picture that was on screen, not the next one', () => {
  const state = newBout(fixedRandom);
  stepCombat(state, DT, [], fixedRandom);
  // One step from the punch landing: a correct slip on this frame still counts.
  state.phaseTime = DT / 2;
  assert.equal(stepCombat(state, DT, ['right'], fixedRandom)[0].type, 'dodge');
});

test('at the bell almost any correct read is in time, however quick', () => {
  const state = newBout(fixedRandom);
  assert.ok(defenseWindow(state) >= state.phaseDuration * 0.9);
  state.time = T.WARMUP_SECONDS;
  assert.ok(Math.abs(defenseWindow(state) - T.DEFENSE_WINDOW_SLOW) < 1e-9, 'and the help is gone after the warmup');
});

test('the dodge opens a short response window that tightens with heat', () => {
  for (const [time, heat, seconds] of [[0, 0, 0.39], [31, 0, 0.30], [31, 1, 0.19]]) {
    const state = Object.assign(newBout(fixedRandom), { time, heat });
    advanceUntil(state, () => defenseIsOpen(state));
    stepCombat(state, DT, [state.attack.defense], fixedRandom);
    assert.ok(Math.abs(state.phaseDuration - seconds) < DT);
    advanceUntil(state, () => state.phase === 'recover');
    assert.equal(state.counters, 0);
    assert.equal(stepCombat(state, DT, ['counter'], fixedRandom)[0].reason, 'whiff');
  }
});
