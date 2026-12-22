import { mulberry32 } from "../rng.ts";

// The musical half of the sound: what the band plays, never how it is made.
// No Web Audio in here, so all of it can be tested in node.

export type Instrument = "kick" | "snare" | "brush" | "hat" | "ride" | "crash" | "tom" | "bass" | "brass" | "heart";

export interface Note {
  /** Beats after the start of the beat this note belongs to. */
  at: number;
  instrument: Instrument;
  velocity: number;
  /** MIDI pitches. Empty for unpitched drums, several for a brass chord. */
  pitches: number[];
  /** In beats. Only the bass and brass sustain. */
  length: number;
}

/** What the band can see of the fight. */
export interface Mood {
  heat: number;
  chain: number;
  pressure: number;
}

/** 0 bass and hat, 1 ride and brushes, 2 the full kit, 3 toms and brass. */
export type Tier = 0 | 1 | 2 | 3;

interface Chord {
  /** Semitones above the key. */
  root: number;
  minor: boolean;
}

const BEATS_PER_BAR = 4;
/** Swung eighths live on a triplet grid. */
const SKIP = 2 / 3;
const TEMPO_COOL = 126;
const TEMPO_HOT = 146;
/** Lowest and highest the upright walks: A1 to D3. */
const BASS_LOW = 33;
const BASS_HIGH = 50;
export const LEAD_IN_BEATS = 4;

const DANGER_ENTER = 22;
const DANGER_LEAVE = 28;

const m = (root: number): Chord => ({ root, minor: true });
const d = (root: number): Chord => ({ root, minor: false });

const FORMS: readonly (readonly Chord[])[] = [
  // Twelve-bar minor blues.
  [m(0), m(5), m(0), m(0), m(5), m(5), m(0), m(0), d(8), d(7), m(0), d(7)],
  // The descending noir cadence, twice.
  [m(0), d(10), d(8), d(7), m(0), d(10), d(8), d(7)],
  // A vamp that leans on the flat second.
  [m(0), m(0), d(1), m(0), m(0), d(1), d(8), d(7)],
];

// Two-bar cells, in beats. One of each is dealt per four bars.
const KICKS = [
  [0, 2 + SKIP, 4, 6],
  [0, 1 + SKIP, 4, 6 + SKIP],
  [0, 3 + SKIP, 5 + SKIP, 6],
  [0, 2, 4, 5 + SKIP, 7 + SKIP],
] as const;
const RIFFS = [
  [1 + SKIP, 3],
  [0, SKIP, 6 + SKIP],
  [3 + SKIP, 5, 5 + SKIP],
  [2, 2 + SKIP, 3 + SKIP],
  [SKIP, 4 + SKIP],
] as const;
/** Triplet accents per beat of the bar, floor tom unless marked high. */
const TOMS = [
  [[0, SKIP], [0, SKIP], [0, 1 / 3, SKIP], [0, SKIP]],
  [[0, 1 / 3, SKIP], [0], [0, SKIP], [0, 1 / 3, SKIP]],
  [[0, SKIP], [SKIP], [0, SKIP], [0, 1 / 3, SKIP]],
] as const;

const MINOR_PENTATONIC = [0, 3, 5, 7, 10];
/** Two octaves up is as shrill as a reward should get. */
const CHAIN_TOP = 10;
const CHAIN_PLATEAU = [0, 2, 1];

/** Semitones above the tonic for the nth counter in a chain. Climbs, then circles at the top. */
export function chainStep(chain: number): number {
  const index = Math.max(0, chain - 1);
  const step = index <= CHAIN_TOP ? index : CHAIN_TOP - CHAIN_PLATEAU[(index - CHAIN_TOP) % 3];
  return MINOR_PENTATONIC[step % 5] + 12 * Math.floor(step / 5);
}

export const midiToHz = (pitch: number): number => 440 * 2 ** ((pitch - 69) / 12);

export function tierFor({ heat, chain }: Mood): Tier {
  const drive = heat * 0.75 + Math.min(chain, 10) * 0.045;
  if (drive >= 0.68) return 3;
  if (drive >= 0.36) return 2;
  return drive >= 0.1 ? 1 : 0;
}

/** Sticky, so a pressure bar hovering at the line does not flip the arrangement every beat. */
export const inDanger = (pressure: number, already: boolean): boolean =>
  pressure < (already ? DANGER_LEAVE : DANGER_ENTER);

/** Eases a little per beat, so heat never makes the band lurch. */
export const nextTempo = (tempo: number, heat: number): number =>
  tempo + (TEMPO_COOL + (TEMPO_HOT - TEMPO_COOL) * heat - tempo) * 0.05;

/** The first grid line at or after `time`, on a grid of `step` through `origin`. */
export const quantise = (time: number, origin: number, step: number): number =>
  origin + Math.ceil((time - origin) / step - 1e-6) * step;

/** Rootless four-note voicing, folded into the trumpets' middle register, lowest first. */
export function voicing(key: number, chord: Chord): number[] {
  const tones = chord.minor ? [3, 7, 10, 14] : [4, 10, 15, 20];
  return tones
    .map((tone) => 57 + ((key + chord.root + tone + 3) % 12) + (tone > 12 ? 12 : 0))
    .sort((a, b) => a - b);
}

const hit = (instrument: Instrument, at: number, velocity: number, pitches: number[] = [], length = 0): Note =>
  ({ instrument, at, velocity, pitches, length });

export class Band {
  /** MIDI tonic, low C to E. Goes up a semitone for each new opponent. */
  key: number;
  tempo = TEMPO_COOL;
  private readonly rand: () => number;
  private form = FORMS[0];
  private kick: readonly number[] = KICKS[0];
  private riff: readonly number[] = RIFFS[0];
  private toms: (typeof TOMS)[number] = TOMS[0];
  private bar = 0;
  private beatOfBar = 0;
  private tier: Tier = 0;
  private danger = false;
  private bass: number;

  constructor(seed: number) {
    this.rand = mulberry32(seed);
    this.key = 36 + Math.floor(this.rand() * 3);
    this.bass = this.key;
    this.deal();
  }

  /** What the brass would play right now. */
  stab(): number[] { return voicing(this.key, this.chord()); }

  /** The next beat of music. Layers only come and go on a bar line; danger cuts in on any beat. */
  beat(mood: Mood): Note[] {
    this.tempo = nextTempo(this.tempo, mood.heat);
    this.danger = inDanger(mood.pressure, this.danger);
    if (this.beatOfBar === 0) this.tier = tierFor(mood);
    const notes = this.danger ? this.heartbeat() : [...this.walk(), ...this.drums(), ...this.horns()];
    this.advance();
    return notes;
  }

  /** A tom roll that climbs into the next opponent's first downbeat, then the key lifts. */
  leadIn(): Note[] {
    const notes: Note[] = [];
    const ticks = LEAD_IN_BEATS * 3;
    for (let tick = 0; tick < ticks; tick++) {
      const swell = tick / ticks;
      // Opens with space: the first beat is a lone thud, the roll fills in behind it.
      if (tick > 0 && tick < 3) continue;
      const accent = tick % 3 === 0 ? 1 : 0.65;
      notes.push(hit("tom", tick / 3, (0.5 + swell * 0.5) * accent, [38 + Math.floor(swell * 4) * 3]));
      if (tick >= 9) notes.push(hit("snare", tick / 3, 0.4 + swell * 0.4));
    }
    this.key = this.key >= 40 ? 36 : this.key + 1;
    this.bar = this.beatOfBar = 0;
    this.deal();
    const dominant = voicing(this.key, d(7));
    notes.push(hit("brass", 3, 0.55, dominant, 0.3), hit("brass", 3 + SKIP, 0.8, dominant, 0.25), hit("crash", LEAD_IN_BEATS, 0.6));
    return notes;
  }

  private chord(): Chord { return this.form[this.bar]; }

  private pick<Item>(items: readonly Item[]): Item { return items[Math.floor(this.rand() * items.length)]; }

  private deal(): void {
    if (this.bar === 0) this.form = this.pick(FORMS);
    this.kick = this.pick(KICKS);
    this.riff = this.pick(RIFFS);
    this.toms = this.pick(TOMS);
  }

  private advance(): void {
    this.beatOfBar = (this.beatOfBar + 1) % BEATS_PER_BAR;
    if (this.beatOfBar > 0) return;
    this.bar = (this.bar + 1) % this.form.length;
    if (this.bar % 4 === 0) this.deal();
  }

  /** The nearest octave of a pitch to where the bassist's hand already is. */
  private reach(pitch: number): number {
    let best = pitch;
    for (let octave = pitch % 12; octave <= BASS_HIGH; octave += 12) {
      if (octave < BASS_LOW) continue;
      if (best < BASS_LOW || best > BASS_HIGH || Math.abs(octave - this.bass) < Math.abs(best - this.bass)) best = octave;
    }
    return best;
  }

  private pluck(at: number, pitch: number, velocity: number, length: number): Note {
    this.bass = this.reach(pitch);
    return hit("bass", at, velocity, [this.bass], length);
  }

  private walk(): Note[] {
    const { root, minor } = this.chord();
    const home = this.key + root;
    const beat = this.beatOfBar;
    if (this.tier === 0) {
      // Two to the bar, with room around it.
      return beat % 2 ? [] : [this.pluck(0, beat ? home + 7 : home, 0.85, 1.6)];
    }
    const notes: Note[] = [];
    if (beat === 0) notes.push(this.pluck(0, home, 1, 0.95));
    else if (beat === 3) {
      // A semitone either side of where the next bar begins.
      const next = this.key + this.form[(this.bar + 1) % this.form.length].root;
      notes.push(this.pluck(0, next + (this.rand() < 0.5 ? 1 : -1), 0.85, 0.9));
    } else {
      const tone = this.pick(beat === 1 ? [minor ? 3 : 4, 7, minor ? 2 : 10] : [7, 10, 12]);
      notes.push(this.pluck(0, home + tone, 0.85, 0.95));
    }
    if (this.rand() < 0.14) notes.push(this.pluck(SKIP, this.bass, 0.5, 0.3));
    return notes;
  }

  private drums(): Note[] {
    const beat = this.beatOfBar;
    const backbeat = beat % 2 === 1;
    const notes: Note[] = [];
    if (backbeat) notes.push(hit("hat", 0, 0.7));
    if (this.tier === 0) return notes;

    const last = this.bar % 4 === 3 && beat === 3;
    const fill = last && (this.bar === this.form.length - 1 || this.rand() < 0.5);
    const loud = this.tier >= 2;
    notes.push(hit("ride", 0, backbeat ? 0.8 : 0.6));
    if (backbeat) notes.push(hit("ride", SKIP, 0.45));

    if (!loud) {
      notes.push(hit("brush", 0, backbeat ? 0.9 : 0.45));
      if (fill) notes.push(hit("brush", 1 / 3, 0.5), hit("brush", SKIP, 0.75));
      return notes;
    }

    const phrase = (this.bar % 2) * BEATS_PER_BAR + beat;
    if (beat === 0 && this.bar === 0) notes.push(hit("crash", 0, 0.7));
    for (const at of this.kick) if (Math.floor(at) === phrase) notes.push(hit("kick", at - phrase, 0.85));
    if (fill) {
      notes.push(hit("snare", 0, 0.6), hit("snare", 1 / 3, 0.7), hit("tom", SKIP, 0.85, [43]));
      return notes;
    }
    if (backbeat) notes.push(hit("snare", 0, 0.9));
    else if (this.rand() < 0.3) notes.push(hit("snare", SKIP, 0.25));
    if (this.tier === 3) {
      for (const at of this.toms[beat]) {
        notes.push(hit("tom", at, at === 0 ? 0.8 : 0.5, [backbeat && at > 0 ? 45 : 38]));
      }
    }
    return notes;
  }

  private horns(): Note[] {
    // Two bars of riff, two bars of air, so the player's own stabs have room.
    if (this.tier < 3 || this.bar % 4 >= 2) return [];
    const phrase = (this.bar % 2) * BEATS_PER_BAR + this.beatOfBar;
    const chord = this.stab();
    return this.riff
      .filter((at) => Math.floor(at) === phrase)
      .map((at) => hit("brass", at - phrase, 0.5, chord, 0.28));
  }

  private heartbeat(): Note[] {
    const notes = [hit("heart", 0, 1), hit("heart", 1 / 3, 0.65)];
    if (this.beatOfBar === 0) notes.push(this.pluck(0, this.key, 0.8, 1.8));
    // The flat second, leaning back towards home.
    if (this.beatOfBar === 3 && this.bar % 2) notes.push(this.pluck(0, this.key + 1, 0.65, 0.9));
    return notes;
  }
}
