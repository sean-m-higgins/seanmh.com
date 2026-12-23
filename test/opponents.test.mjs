import assert from 'node:assert/strict';
import test from 'node:test';

import { ATTACKS, newBout, stepCombat } from '../src/scripts/game/combat.ts';
import { mulberry32 } from '../src/scripts/game/rng.ts';
import { ROSTER } from '../src/scripts/game/roster.ts';
import { T } from '../src/scripts/game/tuning.ts';

test('each opponent has a distinct, learnable habit and can break it', () => {
  const patterns = new Set();
  for (const [opponent, { name, after }] of ROSTER.entries()) {
    patterns.add(ATTACKS.map(({ defense }) => after[defense]).join(','));
    for (const attack of ATTACKS) {
      const rand = mulberry32(563);
      const state = newBout(rand);
      const preferred = after[attack.defense];
      const counts = new Map();
      for (let i = 0; i < 4000; i++) {
        Object.assign(state, { opponent, phase: 'recover', phaseTime: 0, attack, pressure: T.PRESSURE_MAX });
        const [event] = stepCombat(state, T.DT, [], rand);
        assert.equal(event.attack, state.attack);
        const next = state.attack.defense;
        assert.notEqual(next, attack.defense);
        counts.set(next, (counts.get(next) ?? 0) + 1);
      }
      assert.equal(counts.size, 2, name);
      const share = Math.max(...counts.values()) / 4000;
      assert.ok(Math.abs(share - (preferred ? T.SIGNATURE_CHANCE : 0.5)) < 0.03, name);
      if (preferred) assert.ok(counts.get(preferred) > 2000, name);
    }
  }
  assert.equal(patterns.size, ROSTER.length);
});

test('personality changes the punches but keeps seeded flurries and timing intact', () => {
  function series(opponent) {
    const rand = mulberry32(77);
    const state = newBout(rand);
    Object.assign(state, { opponent, heat: 0.9, time: T.WARMUP_SECONDS });
    const punches = [], pace = [];
    for (let i = 0; i < 100; i++) {
      state.phase = 'recover';
      state.phaseTime = 0;
      const [event] = stepCombat(state, T.DT, [], rand);
      punches.push(event.attack.kind);
      pace.push([event.flurry, state.flurryLeft, state.phaseDuration, state.pressure]);
    }
    return { punches, pace };
  }
  const opening = series(0);
  for (let i = 1; i < ROSTER.length; i++) {
    const opponent = series(i);
    assert.notDeepEqual(opponent.punches, opening.punches);
    assert.deepEqual(opponent.pace, opening.pace);
  }
  assert.deepEqual(series(ROSTER.length), opening);
});
