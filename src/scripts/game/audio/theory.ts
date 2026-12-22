// The written music, as data and pure functions: what sounds on each
// sixteenth, given how many layers the chain has earned. Knows nothing about
// Web Audio, so all of it can be tested.
//
// F♯ minor, 124 BPM. Eight two-bar chords; a clean landing jumps to the next
// one, so the player is the one turning the progression.

import { SLOW_MO } from "../sim/replay";

export const BPM = 124;
export const SIXTEENTH = 60 / BPM / 4;
export const BAR = 16;
export const CHORD_STEPS = 2 * BAR;
/** Late off-beat sixteenths, as a fraction of a step. */
const SWING = 0.14;

/** Pitch classes of F♯ natural minor. */
export const SCALE = [6, 8, 9, 11, 1, 2, 4] as const;

export interface Chord {
  bass: number;
  /** Close-voiced so each voice moves by a step or two into the next chord. */
  voices: readonly [number, number, number, number];
}

export const CHORDS: readonly Chord[] = [
  { bass: 30, voices: [57, 61, 64, 68] }, // F♯m9
  { bass: 38, voices: [57, 61, 64, 66] }, // Dmaj9
  { bass: 35, voices: [57, 61, 62, 66] }, // Bm9
  { bass: 37, voices: [56, 59, 64, 68] }, // C♯m7
  { bass: 30, voices: [57, 61, 64, 68] }, // F♯m9
  { bass: 37, voices: [59, 61, 64, 68] }, // Amaj9/C♯
  { bass: 38, voices: [57, 61, 66, 68] }, // Dmaj7♯11
  { bass: 40, voices: [57, 59, 64, 66] }, // E9sus
];

/** One phrase per chord as [step, midi, length], written to survive being cut short by a landing. */
type Phrase = readonly (readonly [number, number, number])[];
export const LEAD: readonly Phrase[] = [
  [[0, 73, 6], [6, 76, 4], [10, 78, 10], [22, 76, 4], [26, 73, 6]],
  [[0, 81, 6], [6, 80, 4], [10, 78, 10], [22, 76, 4], [26, 78, 6]],
  [[0, 74, 6], [6, 76, 4], [10, 78, 10], [22, 81, 4], [26, 80, 6]],
  [[0, 80, 10], [10, 76, 6], [16, 71, 6], [22, 73, 10]],
  [[0, 73, 6], [6, 76, 4], [10, 78, 6], [16, 80, 6], [22, 81, 10]],
  [[0, 83, 6], [6, 81, 4], [10, 80, 10], [22, 76, 10]],
  [[0, 78, 10], [10, 80, 6], [16, 81, 6], [22, 85, 10]],
  [[0, 83, 16], [16, 81, 6], [22, 78, 4], [26, 76, 6]],
];

/** What the chain has earned, in order of arrival. Level n plays the first n. */
export const LAYERS = ["pulse", "bass", "drums", "arp", "lead", "full"] as const;
/** Heat at chains ×2, ×3, ×4, ×5, ×6 and ×8. */
const ENTER = [0.2, 0.42, 0.58, 0.7, 0.78, 0.88] as const;
/** Heat has to fall this far back before a layer leaves, so none of them flicker. */
const HOLD = 0.08;

export function levelFor(heat: number, current: number): number {
  let level = 0;
  while (level < ENTER.length && heat >= ENTER[level]! - (level < current ? HOLD : 0)) level++;
  return level;
}

export type Tonal = "pad" | "pulse" | "bass" | "arp" | "lead" | "stab";
export type Drum = "kick" | "clap" | "hat" | "openHat" | "shaker";
export type Note =
  | { voice: Tonal; midi: number; steps: number; vel: number }
  | { voice: Drum; vel: number };

/** One character per sixteenth: loudness in ninths, "." for a rest. */
const velocity = (pattern: string, step: number): number => {
  const c = pattern[step % pattern.length]!;
  return c === "." ? 0 : Number(c) / 9;
};

const KICK = "9.........7......9..5......7.....";
const CLAP = "....8.......8..3....8..2....8...";
const HAT = "4.7.4.7.4.7.4.76";
const OPEN_HAT = "..............6...6.............";
const SHAKER = "3574";
/** Bass as [step, length, semitones above the root]. */
const BASS = [[0, 3, 0], [3, 2, 0], [6, 3, 12], [10, 4, 0], [14, 2, 7], [16, 3, 0], [19, 2, 0], [22, 3, 12], [26, 3, 0], [29, 3, 0]] as const;
/** Chord tones the arpeggio walks. Seven against sixteen, so it never settles into a loop. */
const ARP = [0, 2, 1, 3, 2, 5, 4] as const;
const STAB = "..6.....5..6......6....5..6.....";

/** The chord tone `i` places up the voicing, carrying on into the octave above. */
const chordTone = (chord: Chord, i: number): number => chord.voices[i % 4]! + 12 * Math.floor(i / 4);

export const chordIndex = (step: number): number => Math.floor(step / CHORD_STEPS) % CHORDS.length;

/**
 * Everything that starts on `step`. `breath` is the held breath just
 * before a landing: the beat drops out and leaves the harmony hanging.
 */
export function notesAt(step: number, level: number, breath: boolean): Note[] {
  const notes: Note[] = [];
  const index = chordIndex(step);
  const chord = CHORDS[index]!;
  const at = step % CHORD_STEPS;

  if (at === 0) {
    for (const midi of chord.voices) notes.push({ voice: "pad", midi, steps: CHORD_STEPS, vel: 0.8 });
    notes.push({ voice: "pad", midi: chord.bass + 12, steps: CHORD_STEPS, vel: 0.7 });
  }
  if (level >= 1 && at % 4 === 0) {
    notes.push({ voice: "pulse", midi: chord.voices[0] - (at % 8 === 0 ? 12 : 0), steps: 1, vel: at % 8 === 0 ? 0.9 : 0.55 });
  }
  if (level >= 2 && !breath) {
    for (const [on, steps, up] of BASS) {
      if (on === at) notes.push({ voice: "bass", midi: chord.bass + up, steps, vel: up ? 0.75 : 1 });
    }
  }
  if (level >= 3 && !breath) {
    drum("kick", KICK);
    drum("clap", CLAP);
    drum("hat", HAT);
  }
  if (level >= 4) {
    const accent = at % 4 === 0 ? 1 : at % 2 === 0 ? 0.7 : 0.5;
    notes.push({ voice: "arp", midi: chordTone(chord, ARP[at % ARP.length]!) + 12, steps: 1, vel: accent });
  }
  if (level >= 5) {
    for (const [on, midi, steps] of LEAD[index]!) {
      if (on === at) notes.push({ voice: "lead", midi, steps, vel: 0.9 });
    }
  }
  if (level >= 6 && !breath) {
    drum("shaker", SHAKER);
    drum("openHat", OPEN_HAT);
    const vel = velocity(STAB, at);
    if (vel) for (const midi of chord.voices) notes.push({ voice: "stab", midi: midi + 12, steps: 1, vel });
  }
  return notes;

  function drum(voice: Drum, pattern: string): void {
    const vel = velocity(pattern, at);
    if (vel) notes.push({ voice, vel });
  }
}

/** Seconds a step sounds after its place on the straight grid. */
export const swing = (step: number): number => (step % 2 ? SWING * SIXTEENTH : 0);

/** First step of the chord after the one playing: where a clean landing drops. */
export const nextChord = (step: number): number => (Math.floor(step / CHORD_STEPS) + 1) * CHORD_STEPS;

/** Whole steps to skip so a stalled scheduler rejoins the grid instead of rushing to catch up. */
export const missedSteps = (next: number, now: number, stepLength: number): number =>
  next >= now ? 0 : Math.ceil((now - next) / stepLength);

/** E major pentatonic: inside F♯ minor, and consonant over all eight chords. */
const CHIME = [0, 2, 4, 7, 9] as const;
const CHIME_ROOT = 76;
const CHIME_TOP = 12;

/** The landing chime climbs one step per link of the chain, then rings the top two notes in turn. */
export function chimeNote(chain: number): number {
  const climb = chain - 1;
  const i = climb <= CHIME_TOP ? climb : CHIME_TOP - ((climb - CHIME_TOP) % 2);
  return CHIME_ROOT + CHIME[i % 5]! + 12 * Math.floor(i / 5);
}

export const midiToHz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

/** Slow motion as musical speed: exactly half time, so an octave down, at the replay's slowest. */
export const musicRate = (rate: number): number => 2 ** ((Math.min(1, Math.max(rate, SLOW_MO)) - 1) / (1 - SLOW_MO));
