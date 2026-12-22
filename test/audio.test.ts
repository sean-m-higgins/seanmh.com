import { describe, expect, test } from "vitest";
import {
  BAR, CHORDS, CHORD_STEPS, LAYERS, LEAD, SCALE, SIXTEENTH, chimeNote, chordIndex, levelFor, midiToHz,
  missedSteps, musicRate, nextChord, notesAt, swing, type Note,
} from "../src/scripts/game/audio/theory";
import { heatFor } from "../src/scripts/game/sim/frame";

const SONG = CHORDS.length * CHORD_STEPS;
const FULL = LAYERS.length;
const song = (level: number, breath = false): Note[] =>
  Array.from({ length: SONG }, (_, step) => notesAt(step, level, breath)).flat();
const inKey = (midi: number): boolean => (SCALE as readonly number[]).includes(midi % 12);
const voicesIn = (notes: Note[]): string[] => [...new Set(notes.map((n) => n.voice))].sort();

describe("harmony", () => {
  test("every note of the full arrangement is in F♯ minor", () => {
    for (const n of song(FULL)) if ("midi" in n) expect(inKey(n.midi), `${n.voice} ${n.midi}`).toBe(true);
  });

  test("chords move smoothly, including the loop back to the top", () => {
    CHORDS.forEach((chord, i) => {
      const next = CHORDS[(i + 1) % CHORDS.length]!;
      chord.voices.forEach((v, j) => expect(Math.abs(next.voices[j]! - v)).toBeLessThanOrEqual(4));
      expect([...chord.voices].sort((a, b) => a - b)).toEqual(chord.voices);
    });
  });

  test("lead phrases fit their chord without overlapping", () => {
    expect(LEAD).toHaveLength(CHORDS.length);
    for (const phrase of LEAD) {
      phrase.forEach(([step, , length], i) => expect(step + length).toBeLessThanOrEqual(phrase[i + 1]?.[0] ?? CHORD_STEPS));
    }
  });

  test("A4 is 440 Hz and an octave doubles", () => {
    expect(midiToHz(69)).toBe(440);
    expect(midiToHz(81)).toBeCloseTo(880);
  });
});

describe("arrangement", () => {
  test("each chain milestone brings in exactly one more layer", () => {
    expect([1, 2, 3, 4, 5, 6, 8].map((chain) => levelFor(heatFor(chain), 0))).toEqual([0, 1, 2, 3, 4, 5, 6]);
    for (let level = 1; level <= FULL; level++) expect(song(level).length).toBeGreaterThan(song(level - 1).length);
  });

  test("a chain of one is only the pad", () => {
    expect(voicesIn(song(0))).toEqual(["pad"]);
  });

  test("a layer survives a small dip in heat but not a bail", () => {
    const level = levelFor(0.6, 0);
    expect(levelFor(0.55, level)).toBe(level);
    expect(levelFor(0.55, 0)).toBe(level - 1);
    expect(levelFor(0, FULL)).toBe(0);
  });

  test("the held breath drops the beat and keeps the harmony", () => {
    expect(voicesIn(song(FULL, true))).toEqual(["arp", "lead", "pad", "pulse"]);
  });

  test("every chord starts on a kick and a root", () => {
    for (let step = 0; step < SONG; step += CHORD_STEPS) {
      const notes = notesAt(step, FULL, false);
      expect(notes.some((n) => n.voice === "kick")).toBe(true);
      expect(notes.some((n) => n.voice === "bass" && n.midi === CHORDS[chordIndex(step)]!.bass)).toBe(true);
    }
  });
});

describe("clock", () => {
  test("a clean landing always moves to the start of a new chord", () => {
    for (let step = 0; step < SONG; step++) {
      const to = nextChord(step);
      expect(to).toBeGreaterThan(step);
      expect(to % CHORD_STEPS).toBe(0);
      expect(to - step).toBeLessThanOrEqual(CHORD_STEPS);
    }
  });

  test("a stall skips whole steps and never schedules in the past", () => {
    expect(missedSteps(5, 4.9, SIXTEENTH)).toBe(0);
    for (const late of [0.001, 0.12, 1, 37.3]) {
      const skipped = missedSteps(10, 10 + late, SIXTEENTH);
      const resumed = 10 + skipped * SIXTEENTH;
      expect(resumed).toBeGreaterThanOrEqual(10 + late);
      expect(resumed - (10 + late)).toBeLessThan(SIXTEENTH);
    }
  });

  test("swing only delays off-beats, by less than half a step", () => {
    expect(swing(0)).toBe(0);
    expect(swing(BAR + 1)).toBeGreaterThan(0);
    expect(swing(1)).toBeLessThan(SIXTEENTH / 2);
  });

  test("slow motion lands on half time, so an octave down is still in key", () => {
    expect(musicRate(1)).toBe(1);
    expect(musicRate(0.35)).toBeCloseTo(0.5);
    expect(musicRate(0.1)).toBeCloseTo(0.5);
  });
});

test("the landing chime climbs with the chain, in key, then keeps ringing at the top", () => {
  const notes = Array.from({ length: 40 }, (_, i) => chimeNote(i + 1));
  expect(notes.every(inKey)).toBe(true);
  for (let i = 1; i < 13; i++) expect(notes[i]!).toBeGreaterThan(notes[i - 1]!);
  expect(new Set(notes.slice(13)).size).toBe(2);
  expect(midiToHz(Math.max(...notes))).toBeLessThan(5000);
});
