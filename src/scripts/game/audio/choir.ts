// The crowd's voices. Real crowds are many separate people, so that is what
// this renders: dozens of throats (a buzzing source through three vowel
// formants), each with its own pitch, timing and place, plus hands clapping.
// Runs in an OfflineAudioContext, off the main thread, once.

import { mulberry32 } from "../rng";
import { seamless } from "./kit";
import { filter, gain } from "./synth";

/** Nobody hears the top octave of a crowd across a valley, and half the rate is half the work. */
const RATE = 24000;
const OVERLAP = 0.5;
const FADE = 0.9;

export interface Choir {
  /** Loops. */
  murmur: AudioBuffer;
  roar: AudioBuffer;
  /** One-shots: a rising "wooo!" and a falling "ohhh". */
  cheer: AudioBuffer;
  groan: AudioBuffer;
}

/** First three formants, Hz. */
type Vowel = readonly [number, number, number];
const OO: Vowel = [360, 820, 2300];
const OH: Vowel = [480, 880, 2450];
const AH: Vowel = [760, 1250, 2650];
const EH: Vowel = [560, 1750, 2550];
const TALK: readonly Vowel[] = [OO, OH, AH, EH];
const FORMANT_LEVEL = [1, 0.6, 0.28] as const;

const rand = mulberry32(0xc0d);
const between = (a: number, b: number): number => a + (b - a) * rand();
const pick = <T>(list: readonly T[]): T => list[Math.floor(rand() * list.length)]!;

interface Throat {
  pitch: AudioParam;
  level: AudioParam;
  /** Glide to a vowel. */
  shape(vowel: Vowel, at: number, tau: number): void;
}

function throat(ctx: BaseAudioContext, out: AudioNode, vowel: Vowel, breath: AudioBuffer): Throat {
  const voice = ctx.createOscillator();
  voice.type = "sawtooth";
  const air = ctx.createBufferSource();
  air.buffer = breath;
  air.loop = true;
  // Shouting is hoarse
  const hoarse = gain(ctx, between(0.15, 0.6));
  const level = gain(ctx, 0);
  const place = ctx.createStereoPanner();
  place.pan.value = between(-1, 1);
  // Everyone's head is a different size
  const size = between(0.88, 1.2);
  air.connect(hoarse);
  const formants = vowel.map((hz, i) => {
    const f = filter(ctx, "bandpass", hz * size, between(5, 9));
    voice.connect(f);
    hoarse.connect(f);
    f.connect(gain(ctx, FORMANT_LEVEL[i]!)).connect(level);
    return f.frequency;
  });
  level.connect(place).connect(out);
  voice.start();
  air.start(0, rand() * breath.duration);
  return {
    pitch: voice.frequency,
    level: level.gain,
    shape: (v, at, tau) => formants.forEach((f, i) => f.setTargetAtTime(v[i]! * size, at, tau)),
  };
}

function breathNoise(): AudioBuffer {
  const buffer = new AudioBuffer({ length: RATE * 2, numberOfChannels: 1, sampleRate: RATE });
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = rand() * 2 - 1;
  return buffer;
}

const lowOrHigh = (): number => (rand() < 0.55 ? between(130, 230) : between(230, 400));

/** Conversation: short syllables with pauses between sentences. */
function murmur(t: Throat, seconds: number): void {
  const base = lowOrHigh() * 0.75;
  let at = -between(0, 1.5);
  while (at < seconds) {
    const syllables = Math.floor(between(3, 11));
    for (let i = 0; i < syllables && at < seconds; i++) {
      const length = between(0.1, 0.24);
      const on = Math.max(at, 0);
      t.shape(pick(TALK), on, 0.03);
      t.pitch.setTargetAtTime(base * between(0.88, 1.2) * (1 - 0.015 * i), on, 0.04);
      t.level.setTargetAtTime(between(0.3, 1), on, 0.025);
      t.level.setTargetAtTime(0.03, on + length * 0.7, 0.03);
      at += length;
    }
    t.level.setTargetAtTime(0, Math.max(at, 0), 0.04);
    at += between(0.2, 1.4);
  }
}

/** Someone who will not stop yelling: "woo", "yeah", breath, again. */
function roar(t: Throat, seconds: number): void {
  const base = lowOrHigh() * 1.35;
  let at = -between(0, 2);
  while (at < seconds) {
    const length = between(0.6, 2);
    shout(t, Math.max(at, 0), length, base * between(0.85, 1.2), between(0.4, 1));
    at += length + between(0.15, 0.6);
  }
}

function shout(t: Throat, at: number, length: number, hz: number, level: number): void {
  t.shape(rand() < 0.5 ? OO : EH, at, 0.01);
  t.shape(AH, at + 0.09, between(0.05, 0.25));
  t.pitch.setTargetAtTime(hz * 0.8, at, 0.01);
  t.pitch.setTargetAtTime(hz * between(1.05, 1.3), at + 0.03, 0.09);
  t.pitch.setTargetAtTime(hz * 0.8, at + length * 0.6, length * 0.3);
  t.level.setTargetAtTime(level, at, 0.05);
  t.level.setTargetAtTime(0, at + length * 0.7, length * 0.14);
}

const cheer = (t: Throat): void => shout(t, between(0, 0.28), between(1, 2.4), lowOrHigh() * between(1.4, 1.9), between(0.5, 1));

function groan(t: Throat): void {
  const at = between(0, 0.13);
  const hz = lowOrHigh() * 1.15;
  t.pitch.setTargetAtTime(hz * 1.12, at, 0.01);
  t.pitch.setTargetAtTime(hz * 0.72, at + 0.25, between(0.3, 0.5));
  t.shape(OO, at + 0.5, 0.3);
  t.level.setTargetAtTime(between(0.5, 1), at, 0.05);
  t.level.setTargetAtTime(0, at + between(0.45, 0.8), 0.22);
}

/** Hands: a dry burst each, tuned by how cupped they are. */
function clapping(ctx: BaseAudioContext, breath: AudioBuffer, out: AudioNode, people: number, seconds: number): void {
  for (let p = 0; p < people; p++) {
    const source = ctx.createBufferSource();
    source.buffer = breath;
    source.loop = true;
    const env = gain(ctx, 0);
    const place = ctx.createStereoPanner();
    place.pan.value = between(-1, 1);
    source.connect(filter(ctx, "bandpass", between(900, 2400), 1.4)).connect(env).connect(place).connect(out);
    source.start(0, rand() * breath.duration);
    const period = between(0.2, 0.31);
    const loudness = between(0.6, 1.8);
    for (let at = rand() * period; at < seconds; at += period * between(0.93, 1.07)) {
      env.gain.setTargetAtTime(loudness, at, 0.0008);
      env.gain.setTargetAtTime(0, at + 0.003, 0.007);
    }
  }
}

async function render(
  seconds: number,
  people: number,
  vowel: Vowel,
  perform: (t: Throat, seconds: number) => void,
  { claps = 0, loops = false } = {}
): Promise<AudioBuffer> {
  const total = seconds + (loops ? OVERLAP : 0);
  const ctx = new OfflineAudioContext(2, Math.round(total * RATE), RATE);
  const breath = breathNoise();
  const air = filter(ctx, "highpass", 180);
  air.connect(ctx.destination);
  for (let i = 0; i < people; i++) perform(throat(ctx, air, vowel, breath), total);
  clapping(ctx, breath, air, claps, total);
  const raw = await ctx.startRendering();

  const length = Math.round(seconds * RATE);
  const out = new AudioBuffer({ length, numberOfChannels: 2, sampleRate: RATE });
  const channels = [raw.getChannelData(0), raw.getChannelData(1)];
  let peak = 0;
  for (const c of channels) for (const x of c) peak = Math.max(peak, Math.abs(x));
  // The clapping would otherwise stop dead at the end of a one-shot
  const fade = (x: number, i: number): number => x * Math.min(1, (length - i) / (FADE * RATE));
  channels.forEach((c, i) => {
    const shaped = loops ? seamless(c, length) : c.map(fade);
    out.copyToChannel(shaped.map((x) => x / peak), i);
  });
  return out;
}

export async function renderChoir(): Promise<Choir> {
  return {
    murmur: await render(7, 22, OH, murmur, { loops: true }),
    roar: await render(6, 34, AH, roar, { claps: 14, loops: true }),
    cheer: await render(3, 26, OO, cheer, { claps: 10 }),
    groan: await render(2.2, 26, OH, groan),
  };
}
