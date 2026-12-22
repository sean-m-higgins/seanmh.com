import type { Mix } from "./mix.ts";
import { midiToHz, type Note } from "./score.ts";

// Every sound with an attack: the band's instruments, the gloves and the bell.

interface Shape {
  peak: number;
  attack?: number;
  /** Seconds from the peak to silence (-60 dB). */
  decay: number;
  /** Seconds held at the peak before the decay. */
  hold?: number;
}
interface Pitch {
  type?: OscillatorType;
  from: number;
  to?: number;
  /** Seconds to slide from `from` to `to`. */
  glide?: number;
}
interface Sweep {
  type?: BiquadFilterType;
  from: number;
  to?: number;
  glide?: number;
  q?: number;
}

/** No two hits are the same: up to `amount` either way. */
const vary = (value: number, amount = 0.07): number => value * (1 + (Math.random() * 2 - 1) * amount);

function slide(param: AudioParam, at: number, from: number, to = from, glide = 0): void {
  param.setValueAtTime(from, at);
  if (to !== from) param.exponentialRampToValueAtTime(to, at + glide);
}

/** Gives a source its envelope and its lifetime. The chain unhooks itself when the source ends. */
function strike(mix: Mix, source: AudioScheduledSourceNode, tail: AudioNode, out: AudioNode, at: number, shape: Shape): void {
  const { peak, attack = 0.001, decay, hold = 0 } = shape;
  const envelope = mix.context.createGain();
  const level = envelope.gain;
  level.setValueAtTime(0, at);
  level.linearRampToValueAtTime(peak, at + attack);
  level.setTargetAtTime(0, at + attack + hold, decay / 6.9);
  tail.connect(envelope).connect(out);
  source.onended = () => envelope.disconnect();
  source.stop(at + attack + hold + decay);
}

function tone(mix: Mix, out: AudioNode, at: number, pitch: Pitch, shape: Shape): void {
  const osc = mix.context.createOscillator();
  osc.type = pitch.type ?? "sine";
  slide(osc.frequency, at, pitch.from, pitch.to, pitch.glide);
  osc.start(at);
  strike(mix, osc, osc, out, at, shape);
}

function hiss(mix: Mix, out: AudioNode, at: number, band: Sweep, shape: Shape): void {
  const source = mix.context.createBufferSource();
  source.buffer = mix.noise;
  source.loop = true;
  const filter = mix.context.createBiquadFilter();
  filter.type = band.type ?? "bandpass";
  filter.Q.value = band.q ?? 0.8;
  slide(filter.frequency, at, band.from, band.to, band.glide);
  source.connect(filter);
  source.start(at, Math.random() * 2);
  strike(mix, source, filter, out, at, shape);
}

// ── the band ────────────────────────────────────────────────────────────

/** Six square waves that share no common pitch, which is what a cymbal is. */
const CYMBAL = [2.05, 3.04, 3.69, 5.22, 5.4, 8];

function cymbal(mix: Mix, out: AudioNode, at: number, peak: number, decay: number, base: number): void {
  const filter = mix.context.createBiquadFilter();
  filter.type = "highpass";
  filter.frequency.value = 6500;
  const partials = CYMBAL.map((ratio) => {
    const osc = mix.context.createOscillator();
    osc.type = "square";
    osc.frequency.value = base * ratio;
    osc.connect(filter);
    osc.start(at);
    osc.stop(at + decay + 0.01);
    return osc;
  });
  strike(mix, partials[0], filter, out, at, { peak, decay });
}

function brass(mix: Mix, out: AudioNode, at: number, pitches: number[], velocity: number, seconds: number, fall = false): void {
  const lips = mix.context.createBiquadFilter();
  lips.type = "lowpass";
  lips.Q.value = 1.8;
  // The blat: a section opens up as it leans in, then settles.
  const bright = 1200 + velocity * 3200;
  lips.frequency.setValueAtTime(350, at);
  lips.frequency.exponentialRampToValueAtTime(bright, at + 0.035);
  lips.frequency.setTargetAtTime(bright * 0.4, at + 0.05, 0.12);
  const release = fall ? 0.7 : 0.14;
  const end = at + 0.012 + seconds + release;
  // Trombone an octave under the lowest trumpet gives the chord a floor.
  const section = [pitches[0] - 12, ...pitches].map((pitch) => {
    const osc = mix.context.createOscillator();
    const hz = vary(midiToHz(pitch), 0.004);
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(hz * 0.965, at);
    osc.frequency.exponentialRampToValueAtTime(hz, at + 0.04);
    if (fall) {
      osc.frequency.setValueAtTime(hz, at + seconds);
      osc.frequency.exponentialRampToValueAtTime(hz * 0.6, end);
    }
    osc.connect(lips);
    osc.start(at);
    osc.stop(end);
    return osc;
  });
  strike(mix, section[0], lips, out, at, { peak: velocity * 0.19, attack: 0.012, hold: seconds, decay: release });
}

function bass(mix: Mix, out: AudioNode, at: number, pitch: number, velocity: number, seconds: number): void {
  const osc = mix.context.createOscillator();
  const hz = midiToHz(pitch);
  osc.type = "sawtooth";
  slide(osc.frequency, at, hz * 0.97, hz, 0.03);
  // Small speakers drop the fundamental, so the pluck has to carry the note.
  const wood = mix.context.createBiquadFilter();
  wood.type = "lowpass";
  wood.Q.value = 2.5;
  wood.frequency.setValueAtTime(500 + velocity * 700, at);
  wood.frequency.setTargetAtTime(260, at, 0.07);
  osc.connect(wood);
  osc.start(at);
  strike(mix, osc, wood, out, at, { peak: velocity * 0.32, attack: 0.005, hold: seconds * 0.35, decay: seconds * 0.9 });
}

/** Plays one note of the score. */
export function play(mix: Mix, out: AudioNode, note: Note, at: number, beat: number): void {
  const { velocity, pitches } = note;
  const loud = vary(velocity, 0.08);
  const seconds = note.length * beat;
  switch (note.instrument) {
    case "kick":
      tone(mix, out, at, { from: 135, to: 52, glide: 0.06 }, { peak: loud * 0.5, decay: 0.24 });
      hiss(mix, out, at, { type: "lowpass", from: 1800 }, { peak: loud * 0.4, decay: 0.035 });
      break;
    case "snare":
      hiss(mix, out, at, { type: "highpass", from: 1500 }, { peak: loud * 0.3, decay: 0.19 });
      tone(mix, out, at, { type: "triangle", from: 240, to: 180, glide: 0.04 }, { peak: loud * 0.3, decay: 0.11 });
      break;
    case "brush":
      hiss(mix, out, at, { from: 2400, to: 4200, glide: 0.12, q: 0.6 }, { peak: loud * 0.3, attack: 0.03, decay: 0.2 });
      break;
    case "hat":
      cymbal(mix, out, at, loud * 0.17, 0.07, 205);
      break;
    case "ride":
      cymbal(mix, out, at, loud * 0.09, 0.42, 172);
      tone(mix, out, at, { from: 3150 }, { peak: loud * 0.035, decay: 0.25 });
      break;
    case "crash":
      hiss(mix, out, at, { type: "highpass", from: 4200 }, { peak: loud * 0.16, attack: 0.004, decay: 1.7 });
      cymbal(mix, out, at, loud * 0.05, 1.3, 231);
      break;
    case "tom": {
      const hz = midiToHz(pitches[0]) * 1.25;
      tone(mix, out, at, { from: hz * 1.7, to: hz, glide: 0.05 }, { peak: loud * 0.34, decay: 0.32 });
      tone(mix, out, at, { type: "triangle", from: hz * 3, to: hz * 2, glide: 0.04 }, { peak: loud * 0.2, decay: 0.1 });
      break;
    }
    case "heart":
      tone(mix, out, at, { from: 74, to: 46, glide: 0.09 }, { peak: loud * 0.55, attack: 0.006, decay: 0.24 });
      // An octave and a bit up, for speakers that cannot say 50 Hz.
      tone(mix, out, at, { type: "triangle", from: 230, to: 140, glide: 0.07 }, { peak: loud * 0.5, attack: 0.006, decay: 0.13 });
      break;
    case "bass":
      bass(mix, out, at, pitches[0], loud, seconds);
      break;
    case "brass":
      brass(mix, out, at, pitches, loud, seconds);
      break;
  }
}

/** The section answering a perfect counter. */
export const stab = (mix: Mix, out: AudioNode, at: number, pitches: number[]): void =>
  brass(mix, out, at, pitches, 1, 0.13);

/** The chord that puts somebody on the canvas, sliding off the end. */
export const fallOff = (mix: Mix, out: AudioNode, at: number, pitches: number[]): void =>
  brass(mix, out, at, pitches, 1, 0.5, true);

// ── the gloves ──────────────────────────────────────────────────────────

/** Leather, then body, then air. */
export function cleanHit(mix: Mix): void {
  const { now: at, hits: out } = mix;
  hiss(mix, out, at, { from: vary(1900, 0.15), q: 0.6 }, { peak: vary(1.5), decay: 0.07 });
  tone(mix, out, at, { type: "triangle", from: vary(260), to: 120, glide: 0.05 }, { peak: 0.32, decay: 0.1 });
  tone(mix, out, at, { from: vary(150), to: 58, glide: 0.08 }, { peak: 0.5, decay: 0.2 });
  hiss(mix, out, at + 0.008, { type: "lowpass", from: 620 }, { peak: 0.28, attack: 0.006, decay: 0.16 });
}

/** One punch of a combination: shorter and drier than a counter, with a bar that climbs a step each time. */
export function comboHit(mix: Mix, pitch: number, crisp: boolean, low: boolean): void {
  const { now: at, hits: out } = mix;
  const hz = midiToHz(pitch);
  hiss(mix, out, at, { from: vary(low ? 900 : 2300, 0.12), q: 0.7 }, { peak: vary(1.2), decay: 0.05 });
  tone(mix, out, at, { from: vary(low ? 120 : 175), to: 56, glide: 0.06 }, { peak: low ? 0.6 : 0.42, decay: 0.14 });
  tone(mix, out, at, { type: "triangle", from: vary(290), to: 130, glide: 0.04 }, { peak: 0.26, decay: 0.07 });
  tone(mix, out, at, { from: hz }, { peak: crisp ? 0.26 : 0.1, attack: 0.002, decay: crisp ? 0.5 : 0.2 });
  if (crisp) tone(mix, out, at, { from: hz * 4 }, { peak: 0.06, decay: 0.1 });
}

/** The same punch landing flush: a harder crack, more floor, and a struck bar that rings the chain. */
export function perfectHit(mix: Mix, pitch: number): void {
  const { now: at, hits: out } = mix;
  const hz = midiToHz(pitch);
  hiss(mix, out, at, { type: "highpass", from: vary(2600, 0.12) }, { peak: vary(0.8), decay: 0.05 });
  hiss(mix, out, at, { from: vary(1250, 0.12), q: 0.9 }, { peak: 1.3, decay: 0.09 });
  tone(mix, out, at, { from: vary(190), to: 46, glide: 0.12 }, { peak: 0.8, decay: 0.38 });
  tone(mix, out, at, { type: "triangle", from: vary(330), to: 140, glide: 0.05 }, { peak: 0.34, decay: 0.1 });
  // A vibraphone bar: the fundamental and its fourth, tuned two octaves up.
  tone(mix, out, at, { from: hz }, { peak: 0.3, attack: 0.002, decay: 0.85 });
  tone(mix, out, at, { from: hz * 1.004 }, { peak: 0.12, attack: 0.002, decay: 1.1 });
  tone(mix, out, at, { from: hz * 4 }, { peak: 0.08, decay: 0.16 });
}

/** Being hit: all body and no snap, because it is inside your head. */
export function takenHit(mix: Mix): void {
  const { now: at, hits: out } = mix;
  tone(mix, out, at, { from: vary(115), to: 36, glide: 0.2 }, { peak: 0.95, attack: 0.002, decay: 0.45 });
  tone(mix, out, at, { type: "triangle", from: vary(210), to: 70, glide: 0.12 }, { peak: 0.4, decay: 0.2 });
  hiss(mix, out, at, { type: "lowpass", from: vary(520, 0.12), to: 160, glide: 0.2, q: 1.5 }, { peak: 0.9, attack: 0.002, decay: 0.26 });
}

/** A man meeting the canvas: the body, then the bounce. */
export function floorFall(mix: Mix): void {
  const { now, hits: out } = mix;
  for (const [delay, level] of [[0, 1], [0.24, 0.4]]) {
    const at = now + delay;
    tone(mix, out, at, { from: 82, to: 38, glide: 0.12 }, { peak: 0.75 * level, attack: 0.003, decay: 0.4 });
    hiss(mix, out, at, { type: "lowpass", from: 380 }, { peak: 0.6 * level, attack: 0.003, decay: 0.2 });
  }
}

/** Air going past an ear. Slips are bright and to the side, a duck drops underneath. */
export function slip(mix: Mix, side: "left" | "right" | "duck"): void {
  const at = mix.now;
  if (side === "duck") {
    hiss(mix, mix.hits, at, { from: 1100, to: 260, glide: 0.2, q: 1.4 }, { peak: 1, attack: 0.05, decay: 0.2 });
    return;
  }
  hiss(mix, mix[side], at, { from: 700, to: vary(2400), glide: 0.13, q: 1.4 }, { peak: 0.75, attack: 0.05, decay: 0.17 });
}

/** A punch at nothing. */
export function whiff(mix: Mix): void {
  hiss(mix, mix.hits, mix.now, { from: vary(900), to: 3000, glide: 0.09, q: 1.1 }, { peak: 0.45, attack: 0.035, decay: 0.12 });
}

/** The struck bar again, choked and falling. */
export function chainBreak(mix: Mix, pitch: number): void {
  const hz = midiToHz(pitch);
  tone(mix, mix.hits, mix.now, { from: hz }, { peak: 0.16, decay: 0.13 });
  tone(mix, mix.hits, mix.now + 0.11, { from: hz * 0.75, to: hz * 0.5, glide: 0.3 }, { peak: 0.16, decay: 0.4 });
}

/** How each punch announces itself. Side, pitch and count all differ, so it still reads on one small speaker. */
const INCOMING = {
  "left-straight": { side: "left", hz: 1650, level: 1, scuffs: 1 },
  "right-straight": { side: "right", hz: 820, level: 1.2, scuffs: 1 },
  hook: { side: "hits", hz: 400, level: 1.5, scuffs: 2 },
} as const;
const SCUFF_GAP = 0.085;

/** One punch on its way. The returned gain is its throat: close it when the punch is answered. */
export function incoming(mix: Mix, kind: keyof typeof INCOMING, seconds: number): GainNode {
  const { side, hz, level, scuffs } = INCOMING[kind];
  const throat = mix.context.createGain();
  throat.gain.value = level;
  throat.connect(mix[side]);
  // The tell: a short pitched scuff, there at once.
  for (let scuff = 0; scuff < scuffs; scuff++) {
    const at = mix.now + scuff * SCUFF_GAP;
    hiss(mix, throat, at, { from: hz, to: hz * 0.8, glide: 0.09, q: 6 }, { peak: 1.1, attack: 0.005, decay: 0.13 });
    tone(mix, throat, at, { type: "triangle", from: hz, to: hz * 0.84, glide: 0.09 }, { peak: 0.24, attack: 0.004, decay: 0.12 });
  }
  // The travel: the same colour, rising until the glove arrives.
  hiss(mix, throat, mix.now + 0.05, { from: hz * 0.55, to: hz * 1.3, glide: seconds, q: 3 }, { peak: 0.6, attack: Math.max(0.05, seconds - 0.08), decay: 0.12 });
  return throat;
}

// ── the bell ────────────────────────────────────────────────────────────

/** Ratio to the strike tone, level, seconds to ring out. None of them line up, which is why it clangs. */
const BELL = [
  [0.5, 0.2, 2.6],
  [1, 0.42, 2.4],
  [1.004, 0.3, 2.4],
  [1.51, 0.26, 1.5],
  [2.03, 0.22, 1.1],
  [2.74, 0.24, 0.8],
  [3.76, 0.14, 0.45],
  [5.41, 0.1, 0.22],
] as const;
const BELL_HZ = 690;

export function ringBell(mix: Mix, strikes: number): void {
  for (let strikeIndex = 0; strikeIndex < strikes; strikeIndex++) {
    const at = mix.now + strikeIndex * 0.27;
    hiss(mix, mix.hits, at, { from: 3800, q: 1 }, { peak: 0.22, decay: 0.02 });
    for (const [ratio, level, seconds] of BELL) {
      tone(mix, mix.hits, at, { from: BELL_HZ * ratio }, { peak: level * 0.32, attack: 0.0015, decay: seconds });
    }
  }
}
