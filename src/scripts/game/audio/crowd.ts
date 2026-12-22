import type { Mix } from "./mix.ts";

// A few hundred people, each one a buzzing throat pushed through two or three
// mouth resonances. They are sung into short buffers once, while the title is
// up; after that the crowd costs a handful of nodes.

/** Voices have little above 7 kHz, and a small rate keeps the singing quick. */
const RATE = 16000;
/** Samples sung between pauses: a fraction of a millisecond's work. */
const BREATH = 4000;

/** Mouth resonances in Hz with their strengths. */
type Vowel = readonly (readonly [hz: number, level: number])[];
const MUTTER: readonly Vowel[] = [
  [[520, 1], [1500, 0.35], [2500, 0.12]],
  [[660, 1], [1150, 0.45], [2400, 0.12]],
  [[380, 1], [1950, 0.25], [2600, 0.12]],
  [[450, 1], [850, 0.4], [2400, 0.06]],
];
const AH: Vowel = [[790, 1], [1250, 0.7], [2750, 0.35]];
const OOH: Vowel = [[360, 1], [780, 0.5], [2300, 0.03]];

interface Voice {
  start: number;
  seconds: number;
  /** Throat pitch at the start, middle and end. */
  hz: readonly [number, number, number];
  vowel: Vowel;
  /** Breath against tone, 0 to 1. */
  breath: number;
  level: number;
  /** -1 to 1. */
  pan: number;
}

const between = (low: number, high: number): number => low + Math.random() * (high - low);

/** Adds one voice to the buffer, wrapping past the end so a loop has no seam. */
function* sing([left, right]: Float32Array[], voice: Voice): Generator<void> {
  const total = Math.floor(voice.seconds * RATE);
  const [from, middle, to] = voice.hz;
  // Nobody has quite the same mouth.
  const size = between(0.88, 1.14);
  const mouth = voice.vowel.map(([hz, level]) => {
    const radius = Math.exp((-Math.PI * (70 + hz * 0.07)) / RATE);
    const turn = 2 * radius * Math.cos((2 * Math.PI * hz * size) / RATE);
    return { turn, damp: radius * radius, drive: level * (1 - radius), y1: 0, y2: 0 };
  });
  const loud = [voice.level * Math.sqrt((1 - voice.pan) / 2), voice.level * Math.sqrt((1 + voice.pan) / 2)];
  let index = Math.floor(voice.start * RATE) % left.length;
  let phase = Math.random();
  let shake = 0;
  for (let i = 0; i < total; i++) {
    const t = i / total;
    const bend = t < 0.5 ? from + (middle - from) * t * 2 : middle + (to - middle) * (t * 2 - 1);
    shake += (Math.random() - 0.5 - shake) * 0.004;
    phase += (bend * (1 + shake)) / RATE;
    if (phase >= 1) phase -= 1;
    // A closing throat: a falling ramp, sharpened, with its average taken out.
    const buzz = (1 - phase) * (1 - phase) - 1 / 3;
    const source = buzz * (1 - voice.breath) + (Math.random() - 0.5) * voice.breath;
    let sample = 0;
    for (const formant of mouth) {
      const y = source * formant.drive + formant.turn * formant.y1 - formant.damp * formant.y2;
      formant.y2 = formant.y1;
      formant.y1 = y;
      sample += y;
    }
    const shape = Math.min(1, t * 6, (1 - t) * 3);
    left[index] += sample * shape * loud[0];
    right[index] += sample * shape * loud[1];
    if (++index === left.length) index = 0;
    if (i % BREATH === 0) yield;
  }
}

interface Choir {
  seconds: number;
  voices: number;
  next(): Voice;
}

/** People talking over each other: syllables, falling in pitch, never together. */
const MURMUR: Choir = {
  seconds: 6,
  voices: 300,
  next() {
    const hz = between(95, 210);
    return {
      start: Math.random() * this.seconds, seconds: between(0.1, 0.32),
      hz: [hz * 1.08, hz, hz * between(0.8, 0.95)], vowel: MUTTER[Math.floor(Math.random() * MUTTER.length)],
      breath: 0.35, level: between(0.2, 1), pan: between(-0.9, 0.9),
    };
  },
};

/** Everyone on their feet. */
const ROAR: Choir = {
  seconds: 4,
  voices: 90,
  next() {
    const hz = between(170, 430);
    return {
      start: Math.random() * this.seconds, seconds: between(0.6, 1.5),
      hz: [hz * 0.85, hz * 1.1, hz * 0.8], vowel: AH,
      breath: 0.6, level: between(0.4, 1), pan: between(-1, 1),
    };
  },
};

/** One shared intake: it starts nearly together and slides down as it leaves. */
const GASP: Choir = {
  seconds: 1.6,
  voices: 40,
  next() {
    const hz = between(130, 330);
    return {
      start: Math.random() ** 2 * 0.22, seconds: between(0.7, 1.2),
      hz: [hz * 0.92, hz * 1.12, hz * 0.7], vowel: OOH,
      breath: 0.25, level: between(0.4, 1), pan: between(-0.9, 0.9),
    };
  },
};

type Recording = Float32Array<ArrayBuffer>[];
export interface Recordings { murmur: Recording; roar: Recording; gasp: Recording }

function* record(choir: Choir): Generator<void, Recording> {
  const sides = [new Float32Array(choir.seconds * RATE), new Float32Array(choir.seconds * RATE)];
  for (let i = 0; i < choir.voices; i++) {
    yield* sing(sides, choir.next());
  }
  // However the voices fell, every choir comes out at the same loudness.
  let power = 0;
  for (const side of sides) {
    for (let i = 0; i < side.length; i++) power += side[i] * side[i];
    yield;
  }
  const scale = 0.12 / Math.sqrt(power / (2 * sides[0].length));
  for (const side of sides) {
    for (let i = 0; i < side.length; i++) side[i] *= scale;
    yield;
  }
  return sides;
}

/** Sings every choir, pausing often so the work can be spread over idle moments. */
export function* rehearse(): Generator<void, Recordings> {
  return { murmur: yield* record(MURMUR), roar: yield* record(ROAR), gasp: yield* record(GASP) };
}

/** 0 to 1: how far out of their seats the house is. */
export const excitement = (heat: number, chain: number): number =>
  Math.min(1, heat * 0.6 + Math.min(chain, 12) / 30);

/** Seconds before the house will ooh again. More often than this and it is a sound effect. */
const OOH_REST = 2.4;

export class Crowd {
  private readonly mix: Mix;
  private readonly roar: AudioBuffer;
  private readonly ooh: AudioBuffer;
  private readonly talk: GainNode;
  private readonly shout: GainNode;
  private level = -1;
  private oohed = -Infinity;

  constructor(mix: Mix, { murmur, roar, gasp }: Recordings) {
    this.mix = mix;
    this.roar = this.press(roar);
    this.ooh = this.press(gasp);
    this.talk = this.bed(this.press(murmur));
    this.shout = this.bed(this.roar);
  }

  /** Follows the fight. Cheap to call every frame: it only acts when the mood has moved. */
  follow(mood: number): void {
    if (Math.abs(mood - this.level) < 0.03) return;
    // Quick to rise, slow to sit back down.
    const tau = mood > this.level ? 0.5 : 1.4;
    this.level = mood;
    this.talk.gain.setTargetAtTime(0.22 + mood * 0.25, this.mix.now, tau);
    this.shout.gain.setTargetAtTime(mood * mood * 0.45, this.mix.now, tau);
  }

  /** A burst of cheering over the bed. */
  cheer(level: number, rise: number, fall: number): void {
    this.burst(this.roar, level, rise, fall, Math.random() * ROAR.seconds, true);
  }

  /** The house reacting to something close. */
  gasp(level: number): void {
    const { now } = this.mix;
    if (now - this.oohed < OOH_REST) return;
    this.oohed = now;
    this.burst(this.ooh, level, 0.02, 0.5, 0, false);
  }

  /** Two fingers in the mouth, somewhere up in the balcony. */
  whistle(delay: number): void {
    const { context, crowd } = this.mix;
    const at = this.mix.now + delay;
    const osc = context.createOscillator();
    const gain = context.createGain();
    const hz = between(1700, 2500);
    const end = at + between(0.32, 0.6);
    const top = at + (end - at) * between(0.25, 0.5);
    osc.frequency.setValueAtTime(hz, at);
    osc.frequency.exponentialRampToValueAtTime(hz * between(1.2, 1.45), top);
    osc.frequency.exponentialRampToValueAtTime(hz * between(0.75, 1), end);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(0.05, at + 0.05);
    gain.gain.setValueAtTime(0.05, end - 0.12);
    gain.gain.linearRampToValueAtTime(0, end);
    osc.connect(gain).connect(crowd);
    osc.onended = () => gain.disconnect();
    osc.start(at);
    osc.stop(end);
  }

  private press(recording: Recording): AudioBuffer {
    const buffer = this.mix.context.createBuffer(2, recording[0].length, RATE);
    recording.forEach((side, channel) => buffer.copyToChannel(side, channel));
    return buffer;
  }

  private bed(buffer: AudioBuffer): GainNode {
    const source = this.mix.context.createBufferSource();
    const gain = this.mix.context.createGain();
    source.buffer = buffer;
    source.loop = true;
    gain.gain.value = 0;
    source.connect(gain).connect(this.mix.crowd);
    source.start();
    return gain;
  }

  private burst(buffer: AudioBuffer, level: number, rise: number, fall: number, offset: number, loop: boolean): void {
    const source = this.mix.context.createBufferSource();
    const gain = this.mix.context.createGain();
    const { now } = this.mix;
    source.buffer = buffer;
    source.loop = loop;
    source.playbackRate.value = between(0.93, 1.07);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(level, now + rise);
    gain.gain.setTargetAtTime(0, now + rise + 0.05, fall);
    source.connect(gain).connect(this.mix.crowd);
    source.onended = () => gain.disconnect();
    source.start(now, offset);
    source.stop(now + rise + fall * 7);
  }
}
