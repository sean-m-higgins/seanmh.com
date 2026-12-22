import assert from 'node:assert/strict';
import test from 'node:test';

import { load, loadMuted, saveCombo, saveMuted, saveRun, setInitials } from '../src/scripts/game/storage.ts';

function installStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  globalThis.localStorage = {
    getItem(key) { return values.get(key) ?? null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); },
    clear() { values.clear(); },
    key(index) { return [...values.keys()][index] ?? null; },
    get length() { return values.size; },
  };
  return values;
}

test('run storage tracks personal best, daily best, recent runs, and initials', () => {
  const values = installStorage();
  assert.equal(load().best, 0);
  saveRun(1200);
  saveRun(800);
  setInitials('SMH');
  const saved = load();
  assert.equal(saved.best, 1200);
  assert.equal(saved.dailyBest, 1200);
  assert.deepEqual(saved.runs, [800, 1200]);
  assert.equal(saved.initials, 'SMH');
  assert.ok(values.has('seanmh:e-2d-game:counter:v1'));
});

test('an old daily score resets without losing the all-time best', () => {
  installStorage({
    'seanmh:e-2d-game:counter:v1': JSON.stringify({
      best: 9000,
      dailyBest: 8000,
      dailyDate: '2000-01-01',
      runs: [9000],
      initials: 'OLD',
    }),
  });
  const saved = load();
  assert.equal(saved.best, 9000);
  assert.equal(saved.dailyBest, 0);
  assert.notEqual(saved.dailyDate, '2000-01-01');
});

test('mute preference persists and storage errors degrade safely', () => {
  installStorage();
  saveMuted(true);
  assert.equal(loadMuted(), true);
  globalThis.localStorage = {
    getItem() { throw new Error('blocked'); },
    setItem() { throw new Error('blocked'); },
  };
  assert.equal(load().best, 0);
  assert.equal(loadMuted(), false);
  assert.doesNotThrow(() => saveMuted(true));
  assert.doesNotThrow(() => saveRun(100));
});

const KEY = 'seanmh:e-2d-game:counter:v1';
const EMPTY = { best: 0, dailyBest: 0, runs: [], initials: '', combos: [] };
const withoutDate = ({ dailyDate, ...rest }) => rest;

test('a record that is not a record is treated as empty', () => {
  for (const raw of ['', 'null', '7', '"text"', '[]', '{', '{"best":', 'true']) {
    installStorage({ [KEY]: raw });
    assert.deepEqual(withoutDate(load()), EMPTY, raw);
  }
});

test('damaged fields are dropped one at a time and the sound ones kept', () => {
  const today = new Date().toISOString().slice(0, 10);
  const save = (fields) => installStorage({
    [KEY]: JSON.stringify({ best: 900, dailyBest: 400, dailyDate: today, runs: [400, 900], initials: 'SMH', ...fields }),
  });
  for (const best of [-1, 1e12, 12.5, '900', null, {}, [900]]) {
    save({ best });
    const saved = load();
    assert.equal(saved.best, 0, `best ${JSON.stringify(best)}`);
    assert.equal(saved.dailyBest, 400);
    assert.equal(saved.initials, 'SMH');
  }
  save({ runs: [1, 'x', -4, null, 2, 3, 4, 5, 6] });
  assert.deepEqual(load().runs, [1, 2, 3, 4, 5]);
  save({ runs: 'nope' });
  assert.deepEqual(load().runs, []);
  for (const initials of ['<b>', 'TOOLONG', 'smh', 5, null]) {
    save({ initials });
    assert.equal(load().initials, '', `initials ${JSON.stringify(initials)}`);
  }
  save({ dailyBest: 'NaN', dailyDate: 20261222 });
  assert.equal(load().dailyBest, 0);
});

test('landed combinations are remembered once, in card order, and unknown ones are dropped', () => {
  installStorage({ [KEY]: JSON.stringify({ best: 900, combos: ['Rollback', 'Nonsense', 7] }) });
  assert.deepEqual(load().combos, ['Rollback']);
  saveCombo('Hotfix');
  saveCombo('Hotfix');
  assert.deepEqual(load().combos, ['Hotfix', 'Rollback']);
  assert.equal(load().best, 900, 'a record from before combinations keeps its best');
});

test('a new best can be set on top of a damaged one', () => {
  installStorage({ [KEY]: '{"best":"oops","runs":{}}' });
  assert.deepEqual(saveRun(300), { best: 300, prevBest: 0, dailyBest: 300, isNewBest: true });
  assert.equal(load().best, 300);
});
