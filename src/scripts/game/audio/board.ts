// The rider: edge on snow, air, grabs and landings. The continuous sounds are
// a few noise loops steered by the frame; the moments are one-shots.

import type { Frame } from "../sim/frame";
import { LIP_X } from "../sim/pipe";
import type { LandingResult } from "../sim/state";
import { T } from "../sim/tuning";
import type { Kit } from "./kit";
import type { Mixer } from "./mixer";
import { Glide, Voices, filter, gain, loop } from "./synth";

/** How far the rider's place across the pipe moves the sound. */
const WIDTH = 0.55;
/** Vertical speed that counts as a full-weight landing, m/s. */
const HEAVY = 20;
const HALF_TURN = 180;

export class Board {
  private readonly voices: Voices;
  private readonly out: GainNode;

  private readonly pan: Glide;
  private readonly loopRate: readonly Glide[];
  private readonly grit: Glide;
  private readonly gritTone: Glide;
  private readonly glass: Glide;
  private readonly weight: Glide;
  private readonly push: Glide;
  private readonly pushTone: Glide;
  private readonly wind: Glide;
  private readonly windTone: Glide;
  private readonly whistle: Glide;
  private readonly whistleTone: Glide;

  private grabbing = false;
  private halfTurns = 0;

  constructor(
    ctx: BaseAudioContext,
    mixer: Mixer,
    private readonly kit: Kit
  ) {
    this.voices = new Voices(ctx, 16);
    this.out = gain(ctx, 1);
    const place = ctx.createStereoPanner();
    this.out.connect(place).connect(mixer.board);
    place.connect(gain(ctx, 0.14)).connect(mixer.reverb);
    this.pan = new Glide(place.pan, 0.05);

    const snow = loop(ctx, kit.grit);
    const air = loop(ctx, kit.air);
    this.loopRate = [new Glide(snow.playbackRate, 0.05, 1), new Glide(air.playbackRate, 0.05, 1)];

    /** noise → filter → level → out, as [level, tone]. */
    const strand = (from: AudioNode, type: BiquadFilterType, hz: number, q: number, to: AudioNode, tau: number): [Glide, Glide] => {
      const tone = filter(ctx, type, hz, q);
      const level = gain(ctx, 0);
      from.connect(tone).connect(level).connect(to);
      return [new Glide(level.gain, tau), new Glide(tone.frequency, 0.05, hz)];
    };
    [this.grit, this.gritTone] = strand(snow, "bandpass", 1500, 0.6, this.out, 0.03);
    [this.glass] = strand(air, "bandpass", 5200, 0.8, this.out, 0.04);
    [this.weight] = strand(air, "lowpass", 150, 0.7, this.out, 0.05);
    [this.push, this.pushTone] = strand(air, "bandpass", 300, 1.4, this.out, 0.06);

    const night = loop(ctx, kit.air, 3);
    [this.wind, this.windTone] = strand(night, "bandpass", 320, 0.6, mixer.wind, 0.15);
    [this.whistle, this.whistleTone] = strand(night, "bandpass", 900, 9, mixer.wind, 0.12);
  }

  update(f: Readonly<Frame>, now: number, rate: number): void {
    const riding = f.phase === "riding" ? 1 : 0;
    const air = f.phase === "air" ? 1 : 0;
    const wall = Math.abs(f.nx);
    const { speed } = f;
    // Standing on an edge through the curve is what digs it in
    const onCurve = wall > 0.02 && wall < 0.999 ? 1 : 0;
    const edge = Math.min(1, onCurve * speed * speed * 1.6 + 0.25 * Math.abs(f.dir));
    const push = riding * onCurve * (f.pumping ? 1 : 0) * wall * Math.min(1, Math.abs(f.v) / 12);

    this.pan.to((WIDTH * f.x) / LIP_X, now);
    this.loopRate[0]!.to((0.75 + 0.5 * speed) * rate, now);
    this.loopRate[1]!.to(rate, now);
    this.grit.to(riding * speed ** 1.2 * (0.1 + 0.55 * wall + 0.35 * edge) * 0.28, now);
    this.gritTone.to((700 + 1900 * speed + 700 * edge) * rate, now);
    this.glass.to(riding * speed * (1 - 0.8 * wall) * 0.25, now);
    this.weight.to(riding * (0.15 * speed + 0.85 * edge) * 0.3, now);
    this.push.to(push * 0.34, now);
    this.pushTone.to((260 + 900 * wall * speed) * rate, now);

    const height = Math.min(f.height / 10, 1);
    const spin = Math.min(Math.abs(f.spinVel) / T.SPIN_MAX, 1);
    // Two slow waves that never line up: gusts
    const gust = 0.5 + 0.3 * Math.sin(now * 0.53) + 0.2 * Math.sin(now * 1.31 + 1);
    this.wind.to((0.015 + 0.03 * gust + air * (0.02 + 0.17 * height + 0.05 * spin) + 0.015 * speed) * (0.6 + 0.4 * rate), now);
    this.windTone.to((230 + 160 * gust + air * (900 * height + 350 * spin)) * rate, now);
    this.whistle.to(0.018 * gust * gust + air * height * 0.09, now);
    this.whistleTone.to((560 + 260 * gust + air * (700 * height + 300 * spin)) * rate, now);

    this.tricks(f, now, rate, air === 1);
  }

  private tricks(f: Readonly<Frame>, now: number, rate: number, air: boolean): void {
    const grabbing = air && f.grabbing;
    if (grabbing !== this.grabbing) {
      this.grabbing = grabbing;
      if (air) this.voices.hit(this.kit.snap, now, { gain: grabbing ? 0.4 : 0.16, rate: (grabbing ? 1 : 1.3) * rate }, this.out);
    }
    const halfTurns = air ? Math.floor(Math.abs(f.netRot) / HALF_TURN) : 0;
    if (halfTurns > this.halfTurns) {
      const rush = Math.abs(f.spinVel) / T.SPIN_MAX;
      this.voices.hit(this.kit.whoosh, now, { gain: 0.07 + 0.17 * rush, rate: (0.75 + 0.4 * rush + 0.05 * halfTurns) * rate, pan: 0.4 * Math.sign(f.netRot) }, this.out);
    }
    this.halfTurns = halfTurns;
  }

  dropIn(now: number): void {
    this.voices.hit(this.kit.pop, now, { gain: 0.35, rate: 0.8 }, this.out);
  }

  launch(speed: number, now: number, rate: number): void {
    const hard = Math.min(speed / HEAVY, 1);
    this.voices.hit(this.kit.pop, now, { gain: 0.25 + 0.4 * hard, rate: (0.9 + 0.2 * hard) * rate }, this.out);
    this.voices.hit(this.kit.crisp, now, { gain: 0.1 + 0.25 * hard, rate: 1.35 * rate }, this.out);
  }

  land(quality: LandingResult["quality"], vy: number, now: number, rate: number): void {
    const weight = 0.25 + 0.5 * Math.min(Math.abs(vy) / HEAVY, 1);
    const hit = (buffer: AudioBuffer, level: number, pitch = 1): void =>
      this.voices.hit(buffer, now, { gain: level * weight, rate: pitch * rate }, this.out);
    if (quality === "clean") {
      hit(this.kit.thump, 0.85, 1.15 - 0.2 * weight);
      hit(this.kit.crisp, 0.55);
    } else if (quality === "sketchy") {
      hit(this.kit.thump, 0.4, 1.25);
      hit(this.kit.scrape, 0.7);
    } else {
      hit(this.kit.thump, 0.8, 0.8);
      hit(this.kit.crunch, 0.95);
    }
  }

  recover(now: number): void {
    this.voices.hit(this.kit.crisp, now, { gain: 0.25, rate: 0.7 }, this.out);
  }
}
