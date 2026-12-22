import assert from 'node:assert/strict';
import test from 'node:test';

import { newBout } from '../src/scripts/game/combat.ts';
import { Band, chainStep, inDanger, LEAD_IN_BEATS, midiToHz, nextTempo, quantise, tierFor, voicing } from '../src/scripts/game/audio/score.ts';
import { CEILING, clipCurve } from '../src/scripts/game/audio/mix.ts';
import { silence } from '../src/scripts/game/audio/index.ts';
import { Director } from '../src/scripts/game/audio/director.ts';
import { excitement } from '../src/scripts/game/audio/crowd.ts';

const CALM = { heat: 0, chain: 0, pressure: 65 };
const HOT = { heat: 1, chain: 12, pressure: 90 };

const perform = (seed, mood, beats) => {
  const band = new Band(seed);
  return Array.from({ length: beats }, () => band.beat(mood));
};
const instruments = (beats) => new Set(beats.flat().map((note) => note.instrument));

test('the chain climbs the scale, then circles without going shrill or dead', () => {
  const steps = Array.from({ length: 40 }, (_, index) => chainStep(index + 1));
  for (let i = 1; i <= 10; i++) assert.ok(steps[i] > steps[i - 1], `chain ${i + 1} should rise`);
  assert.equal(steps[0], 0);
  assert.equal(Math.max(...steps), 24);
  for (let i = 11; i < steps.length; i++) assert.notEqual(steps[i], steps[i - 1]);
  assert.equal(chainStep(0), 0);
});

test('layers arrive with heat and chain', () => {
  assert.equal(tierFor(CALM), 0);
  assert.equal(tierFor({ ...CALM, chain: 3 }), 1);
  assert.equal(tierFor({ heat: 0.3, chain: 6, pressure: 65 }), 2);
  assert.equal(tierFor(HOT), 3);
  assert.deepEqual(instruments(perform(1, CALM, 16)), new Set(['bass', 'hat']));
  const full = instruments(perform(1, HOT, 64));
  for (const name of ['kick', 'snare', 'ride', 'crash', 'tom', 'brass', 'bass']) assert.ok(full.has(name), name);
});

test('low pressure strips the band to a heartbeat and bass, and does not flicker', () => {
  const beats = perform(2, { ...HOT, pressure: 10 }, 32);
  assert.deepEqual(instruments(beats), new Set(['heart', 'bass']));
  assert.equal(inDanger(21.9, false), true);
  assert.equal(inDanger(22, false), false);
  assert.equal(inDanger(25, true), true);
  assert.equal(inDanger(28, true), false);
});

test('the same seed plays the same bout and another seed does not', () => {
  assert.deepEqual(perform(7, HOT, 96), perform(7, HOT, 96));
  const openings = new Set(Array.from({ length: 10 }, (_, seed) => JSON.stringify(perform(seed, HOT, 32))));
  assert.equal(openings.size, 10);
});

test('every note is on the triplet grid, in range and playable', () => {
  for (let seed = 0; seed < 20; seed++) {
    const band = new Band(seed);
    const notes = [CALM, HOT, { heat: 0.4, chain: 4, pressure: 60 }].flatMap((mood) =>
      Array.from({ length: 64 }, () => band.beat(mood)).flat());
    notes.push(...band.leadIn());
    for (const note of notes) {
      const ticks = note.at * 3;
      assert.ok(Math.abs(ticks - Math.round(ticks)) < 1e-9, `${note.instrument} at ${note.at}`);
      assert.ok(note.velocity > 0 && note.velocity <= 1);
      if (note.instrument === 'bass') assert.ok(note.pitches[0] >= 33 && note.pitches[0] <= 50, `bass ${note.pitches[0]}`);
      if (note.instrument === 'brass') assert.ok(note.pitches.every((pitch) => pitch >= 57 && pitch <= 80));
    }
  }
});

test('the brass leaves two bars in four for the player', () => {
  const beats = perform(3, HOT, 64);
  beats.forEach((notes, beat) => {
    if (Math.floor(beat / 4) % 4 >= 2) assert.ok(!notes.some((note) => note.instrument === 'brass'));
  });
});

test('the lead-in fits its count, builds, and lifts the key without running away', () => {
  const band = new Band(4);
  const key = band.key;
  const notes = band.leadIn();
  assert.ok(notes.every((note) => note.at >= 0 && note.at <= LEAD_IN_BEATS));
  const toms = notes.filter((note) => note.instrument === 'tom');
  assert.ok(toms.at(-3).velocity > toms[0].velocity);
  assert.equal(band.key, key + 1);
  for (let i = 0; i < 30; i++) band.leadIn();
  assert.ok(band.key >= 36 && band.key <= 40);
});

test('chords voice into one register', () => {
  assert.deepEqual(voicing(36, { root: 0, minor: true }), [58, 63, 67, 74]);
  assert.equal(midiToHz(69), 440);
  assert.equal(midiToHz(57), 220);
});

test('quantise finds the next grid line in either direction from the origin', () => {
  const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} vs ${expected}`);
  close(quantise(1.01, 0, 0.25), 1.25);
  close(quantise(1.01, 2, 0.25), 1.25);
  close(quantise(1.25, 2, 0.25), 1.25);
  close(quantise(9.9, 2.1, 0.5), 10.1);
});

test('tempo eases towards the heat and stays in its range', () => {
  let tempo = 126;
  for (let i = 0; i < 400; i++) {
    const next = nextTempo(tempo, 1);
    assert.ok(next - tempo <= 1);
    tempo = next;
  }
  assert.ok(tempo > 145 && tempo <= 146);
});

test('the clipper is transparent when quiet and never passes its ceiling', () => {
  const curve = clipCurve();
  const middle = (curve.length - 1) / 2;
  assert.equal(curve[middle], 0);
  assert.ok(Math.max(...curve.map(Math.abs)) <= CEILING);
  assert.ok(CEILING <= 0.85, `${CEILING} leaves no room for the peaks between samples`);
  for (let i = 1; i < curve.length; i++) assert.ok(curve[i] >= curve[i - 1]);
  const quiet = Math.round(middle + (0.3 / 3) * middle);
  assert.ok(Math.abs(curve[quiet] - 0.3) < 0.002);
});

test('the house rises with heat and chain and tops out at one', () => {
  assert.equal(excitement(0, 0), 0);
  assert.ok(excitement(0.5, 0) < excitement(0.5, 6));
  assert.equal(excitement(1, 50), 1);
});

test('the silent clip is a well-formed WAV, since a bad one fails without a word', async () => {
  const bytes = Buffer.from(await silence().arrayBuffer());
  const tag = (at) => bytes.toString('latin1', at, at + 4);
  assert.deepEqual([tag(0), tag(8), tag(12), tag(36)], ['RIFF', 'WAVE', 'fmt ', 'data']);
  assert.equal(bytes.readUInt32LE(4), bytes.length - 8);
  assert.equal(bytes.readUInt32LE(40), bytes.length - 44);
  assert.ok(bytes.subarray(44).every((sample) => sample === 128));
});

/** Stands in for any audio node or method: call it, read it, connect it, nothing happens. */
const anything = new Proxy(function () {}, {
  get: (_target, key) => (key === Symbol.toPrimitive ? () => 1 : key === Symbol.iterator ? function* () {} : anything),
  apply: () => anything,
  construct: () => anything,
  set: () => true,
});

test('the band comes back if the sound was off while it was being counted in', () => {
  let sources = 0;
  const context = new Proxy({}, {
    get: (_target, key) => (/^create(Oscillator|BufferSource)$/.test(String(key)) ? () => { sources++; return anything; } : anything),
  });
  const mix = new Proxy({ now: 0, context }, { get: (target, key) => (key in target ? target[key] : anything) });
  const director = new Director(mix, anything, 1);
  const state = newBout(() => 0);
  director.begin(state, 1, false);
  state.phase = 'knockdown';
  director.event({ type: 'knockdown', opponent: 0 }, state);

  // Muted: no updates until the next opponent is already throwing.
  state.phase = 'telegraph';
  sources = 0;
  for (; mix.now < 4; mix.now += 1 / 60) director.update(state);
  assert.ok(sources > 4, `${sources} notes in four seconds`);
});
