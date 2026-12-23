import assert from 'node:assert/strict';
import test from 'node:test';

import { createBot } from '../src/scripts/game/bot.ts';
import { newBout, stepCombat } from '../src/scripts/game/combat.ts';
import { mulberry32 } from '../src/scripts/game/rng.ts';
import { T } from '../src/scripts/game/tuning.ts';

const FLAWLESS = { reaction: 0, spread: 0, errorRate: 0 };
const MASTER = { ...FLAWLESS, combos: 1 };
const SHOWMAN = { reaction: 0.3, spread: 0.06, errorRate: 0.05, combos: 0.6 };
const CLUB = { reaction: 0.3, spread: 0.06, errorRate: 0.05 };
const NOVICE = { reaction: 0.42, spread: 0.12, errorRate: 0.2 };

/** Fights one bout to the bell, handing every step to `inspect`. */
function fight(seed, skill, inspect = () => {}) {
  const rand = mulberry32(seed);
  const state = newBout(rand);
  const bot = createBot(skill, mulberry32(seed + 1e6));
  for (let step = 0; step < 400 / T.DT && state.phase !== 'over'; step++) {
    const action = bot(state);
    const before = { ...state };
    const events = stepCombat(state, T.DT, action ? [action] : [], rand);
    inspect(state, events, before);
  }
  return state;
}

const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;

test('the same seeds always fight the same bout', () => {
  assert.deepEqual(fight(11, CLUB), fight(11, CLUB));
  assert.notDeepEqual(fight(11, CLUB), fight(12, CLUB));
});

test('hundreds of bouts keep every promise the leaderboard relies on', () => {
  for (const [name, skill] of Object.entries({ FLAWLESS, MASTER, SHOWMAN, CLUB, NOVICE })) {
    for (let seed = 1; seed <= 120; seed++) {
      const label = `${name} seed ${seed}`;
      let points = 0;
      const state = fight(seed, skill, (now, events) => {
        assert.ok(now.pressure >= 0 && now.pressure <= T.PRESSURE_MAX, `${label}: pressure ${now.pressure}`);
        assert.ok(now.heat >= 0 && now.heat <= 1, `${label}: heat ${now.heat}`);
        assert.ok(now.damage >= 0 && now.damage <= T.KNOCKDOWN_COUNTERS, `${label}: damage ${now.damage}`);
        for (const event of events) if (event.type === 'counter' || event.type === 'follow-up') points += event.points;
      });
      assert.equal(state.phase, 'over', `${label} never ended`);
      assert.equal(state.score, points, `${label}: score is the sum of its punches`);
      // The checks in the Worker's plausibleBoxingScore().
      const dur = Math.round(state.time);
      assert.ok(dur <= 299, `${label}: ran ${dur}s`);
      const punches = state.counters + state.followUps;
      assert.ok(punches <= Math.ceil(dur * 4), `${label}: ${punches} punches in ${dur}s`);
      assert.ok(state.maxChain <= state.counters, `${label}: chain`);
      assert.ok(state.hits <= Math.ceil(dur * 2), `${label}: ${state.hits} hits in ${dur}s`);
      assert.ok(state.score <= 600 * punches, `${label}: score ${state.score}`);
      if (!skill.combos) assert.equal(state.opponent, Math.floor(state.counters / T.KNOCKDOWN_COUNTERS), `${label}: opponents`);
    }
  }
});

test('combinations pay in points and knockdowns, not in an endless bout', () => {
  const field = (skill) => Array.from({ length: 60 }, (_, seed) => fight(seed + 1, skill));
  const [plain, combos] = [field(CLUB), field(SHOWMAN)];
  const average = (bouts, key) => mean(bouts.map((state) => state[key]));
  assert.ok(average(combos, 'score') > average(plain, 'score') * 1.15, `${average(combos, 'score')} vs ${average(plain, 'score')}`);
  assert.ok(average(combos, 'opponent') > average(plain, 'opponent') * 1.3, `${average(combos, 'opponent')} vs ${average(plain, 'opponent')}`);
  assert.ok(average(combos, 'time') < average(plain, 'time') * 1.6, `${average(combos, 'time')} vs ${average(plain, 'time')}`);
});

test('the clock and the pressure stand still through every knockdown', () => {
  let interludes = 0;
  fight(5, FLAWLESS, (now, _events, before) => {
    if (before.phase !== 'knockdown') return;
    interludes++;
    assert.equal(now.time, before.time);
    assert.equal(now.pressure, before.pressure);
    assert.equal(now.score, before.score);
  });
  assert.ok(interludes > T.KNOCKDOWN_SECONDS / T.DT);
});

test('better players last longer and score more', () => {
  const field = (skill) => Array.from({ length: 60 }, (_, seed) => fight(seed + 1, skill));
  const [flawless, club, novice] = [FLAWLESS, CLUB, NOVICE].map(field);
  const score = (bouts) => mean(bouts.map((state) => state.score));
  const time = (bouts) => mean(bouts.map((state) => state.time));
  assert.ok(score(flawless) > score(club) * 1.5, `${score(flawless)} vs ${score(club)}`);
  assert.ok(score(club) > score(novice) * 1.5, `${score(club)} vs ${score(novice)}`);
  assert.ok(time(club) > time(novice));
});

test('the error rate is what makes a bot go the wrong way', () => {
  const reasons = [];
  const lost = fight(3, { ...FLAWLESS, errorRate: 1 }, (_now, events) => {
    for (const event of events) if (event.type === 'hit') reasons.push(event.reason);
  });
  assert.equal(lost.counters, 0);
  assert.ok(reasons.length > 0 && reasons.every((reason) => reason === 'wrong'), reasons.join());
});

// The global board only means something while everyone fights by the same numbers.
// If this fails, a rule or a tuning value has changed: decide that on purpose.
test('seeded balance stays stable with the shorter counter and perfect windows', () => {
  const total = { score: 0, counters: 0, perfects: 0, hits: 0, misses: 0, maxChain: 0, time: 0 };
  for (let seed = 1; seed <= 40; seed++) {
    const rand = mulberry32(seed);
    const state = newBout(rand);
    const bot = createBot(CLUB, mulberry32(seed + 1e6));
    let openings = 0;
    while (state.phase !== 'over') {
      let action = bot(state);
      // The bot never lets an opening go or swings at nothing, so make it.
      if (action === 'counter' && ++openings % 9 === 0) action = null;
      if (state.phase === 'recover' && state.phaseDuration === T.RECOVER_HIT && rand() < 0.004) action = 'counter';
      for (const event of stepCombat(state, T.DT, action ? [action] : [], rand)) if (event.type === 'miss') total.misses++;
    }
    for (const key of ['score', 'counters', 'perfects', 'hits', 'time']) total[key] += state[key];
    total.maxChain = Math.max(total.maxChain, state.maxChain);
  }
  total.time = Math.round(total.time);
  assert.deepEqual(total, {
    score: 327840, counters: 1486, perfects: 1112, hits: 98, misses: 194, maxChain: 8, time: 1636,
  });
});
