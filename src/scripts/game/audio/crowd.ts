// The people along the decks: talking when it's quiet, on their feet when the
// chain is up, and quick to react to whatever just happened.

import type { Frame } from "../sim/frame";
import { mulberry32 } from "../rng";
import type { Choir } from "./choir";
import type { Mixer } from "./mixer";
import { Glide, Voices, filter, gain, loop } from "./synth";

/** Seconds for a reaction to settle back into the general noise. */
const CALM = 1.4;
/** Playback speeds of the murmur and the two roars. */
const SPEEDS = [1, 1.03, 0.89] as const;

export class Crowd {
  private readonly voices: Voices;
  private readonly out: GainNode;
  private readonly speeds: readonly Glide[];
  private readonly murmur: Glide;
  private readonly roar: Glide;
  private readonly roarTone: Glide;
  private readonly rand = mulberry32(0xfa2);

  /** −1 stunned silence .. 1 on their feet, as of `moodAt`. */
  private mood = 0;
  private moodAt = 0;

  constructor(
    ctx: BaseAudioContext,
    mixer: Mixer,
    private readonly choir: Choir
  ) {
    this.voices = new Voices(ctx, 6);
    this.out = gain(ctx, 1);
    this.out.connect(mixer.crowd);
    this.out.connect(gain(ctx, 0.45)).connect(mixer.reverb);

    const talk = loop(ctx, choir.murmur);
    // Two copies at different speeds never line up, so the loop can't be picked out
    const yell = [loop(ctx, choir.roar), loop(ctx, choir.roar, 3)] as const;
    const murmur = gain(ctx, 0);
    const roar = gain(ctx, 0);
    const tone = filter(ctx, "lowpass", 900);
    talk.connect(filter(ctx, "lowpass", 1800)).connect(murmur).connect(this.out);
    for (const y of yell) y.connect(tone);
    tone.connect(roar).connect(this.out);
    this.murmur = new Glide(murmur.gain, 0.3);
    this.roar = new Glide(roar.gain, 0.15);
    this.roarTone = new Glide(tone.frequency, 0.2, 900);
    this.speeds = [talk, ...yell].map((s) => new Glide(s.playbackRate, 0.1, 1));
  }

  update(f: Readonly<Frame>, now: number, rate: number): void {
    const mood = this.mood * Math.exp(-(now - this.moodAt) / CALM);
    // Everyone holds a rising note while the rider is still going up
    const awe = Math.min(f.height / 8, 1);
    const up = f.heat ** 1.5;
    const stunned = Math.min(mood, 0);
    this.murmur.to((0.035 + 0.2 * f.heat * (1 - f.heat)) * (1 + 0.8 * stunned), now);
    this.roar.to((0.15 * up * (1 + 0.5 * awe) + 0.05 * Math.max(mood, 0)) * (1 + 0.95 * stunned), now);
    this.roarTone.to(900 + 5200 * f.heat + 1500 * awe, now);
    // Slowed all the way they would sound like monsters
    this.speeds.forEach((s, i) => s.to(voicePitch(rate) * SPEEDS[i]!, now));
  }

  cheer(size: number, now: number, rate: number): void {
    this.feel(size, now);
    this.voices.hit(this.choir.cheer, now + 0.06, { gain: 0.04 + 0.3 * size, rate: this.vary() * voicePitch(rate) }, this.out);
  }

  groan(size: number, now: number, rate: number): void {
    this.feel(-1, now);
    this.voices.hit(this.choir.groan, now + 0.1, { gain: 0.15 + 0.25 * size, rate: this.vary() * voicePitch(rate) }, this.out);
  }

  private feel(mood: number, now: number): void {
    this.mood = mood;
    this.moodAt = now;
  }

  private vary(): number {
    return 0.88 + 0.24 * this.rand();
  }
}

const voicePitch = (rate: number): number => 0.6 + 0.4 * rate;
