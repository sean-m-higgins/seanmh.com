// Plays the written music. Notes are scheduled a little ahead on the audio
// clock, so frame rate never touches the rhythm; the frame only steers how
// bright, how fast and how full it is.

import { heatFor, type Frame } from "../sim/frame";
import { T } from "../sim/tuning";
import type { Kit } from "./kit";
import type { Mixer } from "./mixer";
import { Glide, Voices, filter, gain, loop, type Patch } from "./synth";
import {
  BAR, SIXTEENTH, chimeNote, levelFor, midiToHz, missedSteps, musicRate, nextChord, notesAt, swing,
  type Drum, type Note, type Tonal,
} from "./theory";

/** Seconds of music kept scheduled. Stretches when timers are throttled, up to the 1 Hz browsers allow. */
const LOOKAHEAD = 0.12;
const LOOKAHEAD_MAX = 1.6;
const MAX_VOICES = 56;

/** Launches slower than this don't stop the beat: there would be no time to miss it. */
const LIFT_SPEED = 6.5;
/** The beat stops this long before the board should touch, seconds, so the drop has a silence to fill. */
const BREATH = 0.45;
/** How long the music stays on the floor after a bail, seconds. */
const COLLAPSE = 1.25;
/** Run clock at which the ticking starts, and at which it doubles. */
const LOW_CLOCK = 10;
const LAST_CALL = 5;

const PATCHES: Record<Tonal | "chime", Patch> = {
  pad: {
    partials: [{ type: "sawtooth", cents: -7, level: 0.5 }, { type: "sawtooth", cents: 6, level: 0.5 }, { type: "triangle", level: 0.6 }],
    gain: 0.05, attack: 0.28, release: 0.4, from: 420, to: 1500, sweep: 1.1, spread: 0.75,
  },
  pulse: {
    partials: [{ type: "triangle", level: 1 }, { type: "sine", ratio: 0.5, level: 0.8 }],
    gain: 0.16, attack: 0.006, release: 0.09, from: 1300, to: 260, sweep: 0.05,
  },
  bass: {
    partials: [{ type: "sine", level: 0.8 }, { type: "sawtooth", cents: -9, level: 0.3 }, { type: "sawtooth", ratio: 2, cents: 8, level: 0.16 }],
    gain: 0.19, attack: 0.004, release: 0.045, from: 1700, to: 330, sweep: 0.09, q: 2.5,
  },
  arp: {
    partials: [{ type: "sawtooth", cents: -4, level: 0.5 }, { type: "square", cents: 5, level: 0.28 }],
    gain: 0.09, attack: 0.002, release: 0.07, from: 5600, to: 900, sweep: 0.07, q: 3, spread: 0.5,
  },
  lead: {
    partials: [{ type: "triangle", level: 0.8 }, { type: "sawtooth", cents: -6, level: 0.22 }, { type: "sawtooth", cents: 7, level: 0.22 }],
    gain: 0.12, attack: 0.018, release: 0.16, from: 3800, to: 1900, sweep: 0.25, q: 1,
  },
  stab: {
    partials: [{ type: "sawtooth", cents: -10, level: 0.5 }, { type: "sawtooth", cents: 10, level: 0.5 }],
    gain: 0.032, attack: 0.002, release: 0.06, from: 4600, to: 900, sweep: 0.07, q: 1.5, spread: 0.8,
  },
  chime: {
    partials: [{ type: "sine", level: 1 }, { type: "sine", ratio: 2, level: 0.35 }, { type: "sine", ratio: 3, level: 0.16 }, { type: "sine", ratio: 5.4, level: 0.06 }],
    gain: 0.12, attack: 0.002, release: 0.32, from: 9000, to: 1400, sweep: 0.25,
  },
};

const DRUMS: Record<Drum, { gain: number; pan: number }> = {
  kick: { gain: 0.36, pan: 0 },
  clap: { gain: 0.32, pan: 0 },
  hat: { gain: 0.2, pan: 0.22 },
  openHat: { gain: 0.17, pan: -0.25 },
  shaker: { gain: 0.16, pan: -0.35 },
};

/** What a screen allows the music to do. */
export interface ScoreMix {
  /** Most layers it may reach. */
  layers: number;
  /** Brightest the filter opens, Hz. */
  cutoff: number;
  /** Whether running out of time is worth worrying about here. */
  ticking: boolean;
}

export class Score {
  private readonly voices: Voices;
  /** Into the music filter: harmony (which the kick pushes down) and drums. */
  private readonly tonal: GainNode;
  private readonly duck: AudioParam;
  private readonly drums: AudioNode;
  /** Harmony again, with a ping-pong echo. */
  private readonly echoed: GainNode;
  /** Past the filter: chimes, crashes and the ticking clock belong to the moment, not the song. */
  private readonly direct: GainNode;

  private readonly level: Glide;
  private readonly cutoff: readonly [Glide, Glide];
  private readonly bend: Glide;
  private readonly riser: Glide;
  private readonly riserTone: Glide;
  private readonly dread: Glide;

  private step = 0;
  /** When `step` sounds, on the audio clock. */
  private next = 0;
  private layers = 0;
  private aloft = false;
  private breath = false;
  private lastPump = 0;
  /** After a bail, when the music gets back up. */
  private upAt = 0;
  private wobbledAt = -10;

  // The latest frame, as far as the scheduler cares
  private heat = 0;
  private rate = 1;
  private maxLayers = 0;
  private clock = Infinity;

  constructor(
    ctx: BaseAudioContext,
    mixer: Mixer,
    private readonly kit: Kit
  ) {
    // One steep lowpass over the whole song: the air, the bail and the title screen all live in it
    const low = [filter(ctx, "lowpass", 700, 0.54), filter(ctx, "lowpass", 700, 1.31)] as const;
    const level = gain(ctx, 0);
    low[0].connect(low[1]).connect(level).connect(mixer.music);
    level.connect(gain(ctx, 0.2)).connect(mixer.reverb);
    this.level = new Glide(level.gain, 0.12);
    this.cutoff = [new Glide(low[0].frequency, 0.08, 700), new Glide(low[1].frequency, 0.08, 700)];

    this.tonal = gain(ctx, 1);
    const duck = gain(ctx, 1);
    this.duck = duck.gain;
    this.tonal.connect(duck).connect(low[0]);
    this.drums = low[0];
    this.echoed = gain(ctx, 1);
    this.echoed.connect(this.tonal);
    this.echoed.connect(gain(ctx, 0.32)).connect(pingPong(ctx, this.tonal));
    this.direct = gain(ctx, 1);
    this.direct.connect(mixer.music);
    this.direct.connect(gain(ctx, 0.35)).connect(mixer.reverb);

    const bend = ctx.createConstantSource();
    bend.start();
    this.bend = new Glide(bend.offset, 0.02);
    this.voices = new Voices(ctx, MAX_VOICES, bend);

    const sweep = filter(ctx, "bandpass", 500, 1.2);
    const riser = gain(ctx, 0);
    loop(ctx, kit.air, 2).connect(sweep).connect(riser).connect(mixer.music);
    this.riser = new Glide(riser.gain, 0.03);
    this.riserTone = new Glide(sweep.frequency, 0.03, 500);
    this.dread = new Glide(dread(ctx, this.direct), 0.2);
  }

  /** From the top. */
  restart(now: number): void {
    this.voices.release(now, 0.03);
    this.rejoin(now, 0);
    this.layers = 0;
    this.upAt = 0;
  }

  launch(speed: number): void {
    this.aloft = speed > LIFT_SPEED;
  }

  /** The drop. However long the air was, the next chord's downbeat is the moment the board touches. */
  landClean(chain: number, now: number): void {
    const heat = heatFor(chain + 1);
    if (this.aloft) {
      this.aloft = false;
      this.voices.release(now, 0.06);
      this.rejoin(now, nextChord(this.step));
      this.layers = Math.min(levelFor(heat, this.layers), this.maxLayers);
      this.voices.hit(this.kit.crash, now, { gain: 0.03 + 0.17 * heat }, this.direct);
    }
    const hz = midiToHz(chimeNote(chain));
    const vel = 0.6 + 0.4 * heat;
    this.voices.note(PATCHES.chime, hz, now + 0.02, 0.05, vel, this.direct);
    this.voices.note(PATCHES.chime, 2 * hz, now + 0.02 + 2 * SIXTEENTH, 0.05, vel * 0.45, this.direct);
  }

  landSketchy(now: number): void {
    this.aloft = false;
    this.wobbledAt = now;
  }

  /** Tape stop: no new notes, and update() drags pitch and filter to the floor. */
  collapse(now: number): void {
    this.aloft = false;
    this.layers = 0;
    this.upAt = now + COLLAPSE;
  }

  /** Time's up: home chord, and the chime runs up the scale. */
  finale(now: number): void {
    this.restart(now);
    this.voices.hit(this.kit.crash, now, { gain: 0.14 }, this.direct);
    for (let i = 0; i < 5; i++) {
      this.voices.note(PATCHES.chime, midiToHz(chimeNote(1 + i)), now + 0.02 + 2 * i * SIXTEENTH, 0.05, 0.8 - 0.1 * i, this.direct);
    }
  }

  update(f: Readonly<Frame>, now: number, rate: number, mix: ScoreMix): void {
    this.heat = f.heat;
    this.rate = musicRate(rate);
    this.maxLayers = mix.layers;
    this.clock = mix.ticking ? f.clock : Infinity;
    if (f.phase !== "air") this.aloft = false;

    const down = now < this.upAt;
    const hang = (2 * f.launchSpeed) / T.G_AIR;
    const progress = this.aloft ? Math.min(f.airTime / hang, 1) : 0;
    this.breath = this.aloft && f.airTime > hang - BREATH - LOOKAHEAD;
    const wobble = Math.exp(-(now - this.wobbledAt) / 0.35);

    let open = Math.min(700 * 24 ** f.heat, mix.cutoff) * this.rate * (1 - 0.85 * wobble);
    if (this.aloft) open = Math.min(open, 480 * 14 ** progress);
    if (down) open = 70;
    for (const c of this.cutoff) c.to(open, now, down ? 0.22 : 0.05);
    this.level.to(down ? 0 : 0.2 + 0.8 * f.heat, now, down ? 0.3 : 0.06);

    const cents = down ? -2400 : 1200 * Math.log2(this.rate) + 70 * wobble * Math.sin(40 * (now - this.wobbledAt));
    this.bend.to(cents, now, down ? 0.45 : 0.02);

    this.riser.to(0.5 * progress ** 3 * (0.15 + f.heat), now);
    this.riserTone.to(500 * 9 ** progress, now);
    const nerves = f.phase === "over" ? 0 : Math.max(0, 1 - this.clock / LOW_CLOCK);
    this.dread.to(0.018 * nerves ** 2, now);
    this.pump(now);
  }

  /** Keep the next moments of music scheduled. Cheap and safe to call from anywhere, any number of times. */
  pump(now: number): void {
    const horizon = Math.min(Math.max(1.6 * (now - this.lastPump), LOOKAHEAD), LOOKAHEAD_MAX);
    this.lastPump = now;
    if (now < this.upAt) return;
    if (this.upAt) this.restart(now);

    const length = SIXTEENTH / this.rate;
    const missed = missedSteps(this.next, now, length);
    this.step += missed;
    this.next += missed * length;
    while (this.next < now + horizon) {
      if (this.step % BAR === 0) this.layers = Math.min(levelFor(this.heat, this.layers), this.maxLayers);
      const at = this.next + swing(this.step) / this.rate;
      for (const n of notesAt(this.step, this.layers, this.breath)) this.play(n, at, length);
      if (this.clock > 0 && this.clock < LOW_CLOCK && this.step % (this.clock < LAST_CALL ? 2 : 4) === 0) {
        this.voices.hit(this.kit.tick, at, { gain: 0.16 + 0.016 * (LOW_CLOCK - this.clock) }, this.direct);
      }
      this.step++;
      this.next += length;
    }
  }

  private rejoin(now: number, step: number): void {
    this.step = step;
    this.next = now;
    this.duck.cancelScheduledValues(now);
    this.duck.setTargetAtTime(1, now, 0.03);
  }

  private play(n: Note, at: number, stepLength: number): void {
    if (!("midi" in n)) {
      const { gain, pan } = DRUMS[n.voice];
      this.voices.hit(this.kit[n.voice], at, { gain: gain * n.vel, pan, rate: this.rate }, this.drums);
      if (n.voice === "kick") {
        this.duck.setTargetAtTime(0.35, at, 0.006);
        this.duck.setTargetAtTime(1, at + 0.06, 0.09);
      }
      return;
    }
    const out = n.voice === "arp" || n.voice === "lead" || n.voice === "stab" ? this.echoed : this.tonal;
    this.voices.note(PATCHES[n.voice], midiToHz(n.midi), at, n.steps * stepLength * 0.92, n.vel, out);
  }
}

/** Dotted-eighth echoes that swap ears. Returns the input. */
function pingPong(ctx: BaseAudioContext, out: AudioNode): AudioNode {
  const time = 3 * SIXTEENTH;
  const left = ctx.createDelay();
  const right = ctx.createDelay();
  left.delayTime.value = time;
  right.delayTime.value = time;
  const merge = ctx.createChannelMerger(2);
  const dull = filter(ctx, "lowpass", 2600);
  dull.connect(left).connect(right).connect(gain(ctx, 0.42)).connect(dull);
  left.connect(merge, 0, 0);
  right.connect(merge, 0, 1);
  merge.connect(out);
  return dull;
}

/** Two thin high notes, the fifth of the key shivering against itself. Returns their level. */
function dread(ctx: BaseAudioContext, out: AudioNode): AudioParam {
  const level = gain(ctx, 0);
  const thin = filter(ctx, "bandpass", midiToHz(85), 1.5);
  thin.connect(level).connect(out);
  for (const cents of [-9, 9]) {
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.value = midiToHz(85);
    osc.detune.value = cents;
    osc.connect(thin);
    osc.start();
  }
  return level.gain;
}
