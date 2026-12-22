// Every percussive sound and noise bed, drawn sample by sample once at load.
// Playing one back is then a single buffer source: far cheaper on a phone than
// building the same sound out of nodes each time.

import { mulberry32 } from "../rng";

const RATE = 44100;
const TAU = 2 * Math.PI;

export interface Kit {
  // Drums
  kick: AudioBuffer;
  clap: AudioBuffer;
  hat: AudioBuffer;
  openHat: AudioBuffer;
  shaker: AudioBuffer;
  crash: AudioBuffer;
  tick: AudioBuffer;
  // Board and body
  pop: AudioBuffer;
  thump: AudioBuffer;
  crisp: AudioBuffer;
  scrape: AudioBuffer;
  crunch: AudioBuffer;
  snap: AudioBuffer;
  whoosh: AudioBuffer;
  // Loops
  grit: AudioBuffer;
  air: AudioBuffer;
}

const rand = mulberry32(0x5e0);
const noise = (): number => rand() * 2 - 1;
const decay = (t: number, tau: number): number => (t < 0 ? 0 : Math.exp(-t / tau));

/** State-variable filter whose cutoff may move every sample (Simper's trapezoidal form). */
class Svf {
  private a = 0;
  private b = 0;
  low = 0;
  band = 0;
  high = 0;

  constructor(private readonly k: number) {}

  run(x: number, hz: number): this {
    const g = Math.tan((Math.PI * Math.min(hz, RATE * 0.45)) / RATE);
    const v3 = x - this.b;
    const v1 = (this.a + g * v3) / (1 + g * (g + this.k));
    const v2 = this.b + g * v1;
    this.a = 2 * v1 - this.a;
    this.b = 2 * v2 - this.b;
    this.low = v2;
    this.band = v1 * this.k;
    this.high = x - this.k * v1 - v2;
    return this;
  }
}

function toBuffer(channels: readonly Float32Array<ArrayBuffer>[]): AudioBuffer {
  const buffer = new AudioBuffer({ length: channels[0]!.length, numberOfChannels: channels.length, sampleRate: RATE });
  channels.forEach((c, i) => buffer.copyToChannel(c, i));
  return buffer;
}

/** Scales to a common peak, so levels in the mix mean the same thing for every sound. */
function normalize(data: Float32Array<ArrayBuffer>): Float32Array<ArrayBuffer> {
  let peak = 0;
  for (const x of data) peak = Math.max(peak, Math.abs(x));
  for (let i = 0; i < data.length; i++) data[i]! /= peak;
  return data;
}

const FADE_OUT = 0.02;

function shot(seconds: number, sample: (t: number) => number): AudioBuffer {
  const data = new Float32Array(Math.round(seconds * RATE));
  for (let i = 0; i < data.length; i++) {
    const t = i / RATE;
    data[i] = sample(t) * Math.min(1, (seconds - t) / FADE_OUT);
  }
  return toBuffer([normalize(data)]);
}

/** Equal-power blend of the overhang into the start, so noise loops without a seam. */
export function seamless(data: Float32Array<ArrayBuffer>, length: number): Float32Array<ArrayBuffer> {
  const out = data.slice(0, length);
  const overlap = data.length - length;
  for (let i = 0; i < overlap; i++) {
    const w = (i / overlap) * (Math.PI / 2);
    out[i] = data[i]! * Math.sin(w) + data[length + i]! * Math.cos(w);
  }
  return out;
}

function bed(seconds: number, channels: number, sample: () => (t: number) => number): AudioBuffer {
  const length = Math.round(seconds * RATE);
  return toBuffer(
    Array.from({ length: channels }, () => {
      const at = sample();
      const data = new Float32Array(length + RATE / 5);
      for (let i = 0; i < data.length; i++) data[i] = at(i / RATE);
      return normalize(seamless(data, length));
    })
  );
}

/** A sine whose pitch falls from `from` to `to`: the body of every hit. */
function drop(from: number, to: number, tau: number): (t: number) => number {
  let phase = 0;
  return (t) => {
    phase += (TAU * (to + (from - to) * decay(t, tau))) / RATE;
    return Math.sin(phase);
  };
}

/** Sparse random grains: what makes snow crunch rather than hiss. */
function grains(perSecond: number, tau: number): () => number {
  let level = 0;
  const fall = Math.exp(-1 / (tau * RATE));
  return () => {
    if (rand() < perSecond / RATE) level = Math.max(level, 0.25 + 0.75 * rand() ** 2);
    level *= fall;
    return level;
  };
}

/** Six detuned squares: the inharmonic shimmer of struck metal. */
const METAL = [2053, 3047, 3691, 4153, 5441, 6229];
const metal = (t: number): number => METAL.reduce((sum, hz) => sum + Math.sign(Math.sin(TAU * hz * t)), 0) / METAL.length;

const RECIPES: { [K in keyof Kit]: () => AudioBuffer } = {
  kick() {
    const body = drop(210, 47, 0.028);
    const click = new Svf(1);
    return shot(0.42, (t) => Math.tanh(2.2 * body(t) * decay(t, 0.13)) + 0.35 * click.run(noise(), 3500).band * decay(t, 0.004));
  },
  // A clap, but struck in snow: the bursts are granular
  clap() {
    const f = new Svf(0.9);
    const body = drop(240, 175, 0.02);
    const grit = grains(1800, 0.002);
    return shot(0.32, (t) => {
      const bursts = decay(t, 0.006) + decay(t - 0.011, 0.006) + 1.3 * decay(t - 0.023, 0.075);
      return f.run(noise() * (0.55 + grit()), 1750).band * bursts + 0.3 * body(t) * decay(t, 0.045);
    });
  },
  hat() {
    const f = new Svf(1.2);
    return shot(0.09, (t) => f.run(0.6 * noise() + 0.5 * metal(t), 8200).high * decay(t, 0.016));
  },
  openHat() {
    const f = new Svf(1.2);
    return shot(0.36, (t) => f.run(0.6 * noise() + 0.6 * metal(t), 7400).high * decay(t, 0.085));
  },
  shaker() {
    const f = new Svf(0.8);
    return shot(0.11, (t) => f.run(noise(), 6200).band * Math.min(1, t / 0.018) * decay(t - 0.018 > 0 ? t - 0.018 : 0, 0.02));
  },
  crash() {
    const f = new Svf(1.3);
    return shot(2.4, (t) => f.run(noise() + 0.35 * metal(t * 0.83), 3600).high * (0.5 * decay(t, 0.09) + 0.5 * decay(t, 0.6)));
  },
  tick() {
    const f = new Svf(0.25);
    return shot(0.07, (t) => f.run(noise() * decay(t, 0.002), 2400).band + 0.2 * Math.sin(TAU * 1109 * t) * decay(t, 0.012));
  },
  // The tail leaving the coping: a woody knock and a flick of snow
  pop() {
    const knock = drop(520, 170, 0.012);
    const f = new Svf(0.8);
    return shot(0.2, (t) => knock(t) * decay(t, 0.028) + 0.4 * f.run(noise(), 4200).band * decay(t - 0.004, 0.035));
  },
  thump() {
    const body = drop(135, 43, 0.045);
    const pack = new Svf(1);
    return shot(0.6, (t) => Math.tanh(1.7 * body(t) * decay(t, 0.15)) + 0.7 * pack.run(noise(), 420).low * decay(t, 0.04));
  },
  crisp() {
    const f = new Svf(0.7);
    const grit = grains(900, 0.0025);
    return shot(0.55, (t) => f.run(noise() * (0.25 * decay(t, 0.03) + grit()), 5200 - 2600 * Math.min(t * 3, 1)).band * decay(t, 0.12));
  },
  // The edge skipping: a scrape that chatters slower as it catches
  scrape() {
    const f = new Svf(0.45);
    const grit = grains(1400, 0.002);
    let phase = 0;
    return shot(0.85, (t) => {
      phase += (TAU * (19 - 12 * t)) / RATE;
      const chatter = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(phase)) ** 2;
      return f.run(noise() * (0.4 + grit()), 1500 - 700 * t).band * chatter * Math.min(1, t / 0.008) * decay(t, 0.26);
    });
  },
  // Impact, then a body rolling through snow
  crunch() {
    const f = new Svf(0.8);
    const low = new Svf(1);
    const grit = grains(650, 0.004);
    const rolls = [0, 0.17, 0.36, 0.52, 0.74, 0.98];
    return shot(1.4, (t) => {
      let hit = 0;
      rolls.forEach((at, i) => (hit += t < at ? 0 : Math.min(1, (t - at) / 0.004) * decay(t - at, 0.06) * 0.78 ** i));
      return f.run(noise() * (0.2 + 1.3 * grit()), 900 + 900 * hit).band * hit * 1.6 + low.run(noise(), 130).low * hit * 2.4;
    });
  },
  // Cloth pulled tight: two flicks a few milliseconds apart
  snap() {
    const f = new Svf(0.6);
    return shot(0.16, (t) => f.run(noise(), 1900 + 1600 * decay(t, 0.02)).band * (0.5 * decay(t, 0.005) + Math.min(1, Math.max(0, t - 0.026) / 0.002) * decay(t - 0.026, 0.018)));
  },
  whoosh() {
    const f = new Svf(0.5);
    return shot(0.42, (t) => {
      const arc = Math.sin((Math.PI * t) / 0.42) ** 2;
      return f.run(noise(), 380 + 1500 * arc).band * arc;
    });
  },
  grit: () =>
    bed(2.6, 1, () => {
      const f = new Svf(1);
      const coarse = grains(420, 0.003);
      const fine = grains(2600, 0.001);
      return () => f.run(noise() * (0.12 + coarse() + 0.6 * fine()), 6500).low;
    }),
  // Pink-ish, and different in each ear, for wind and everything that moves air
  air: () =>
    bed(5.3, 2, () => {
      let slow = 0;
      let mid = 0;
      return () => {
        const white = noise();
        slow += (white - slow) * 0.012;
        mid += (white - mid) * 0.12;
        return slow * 3 + mid * 0.8 + white * 0.14;
      };
    }),
};

const breathe = (): Promise<void> => new Promise((r) => setTimeout(r));

/** Yields between sounds so loading never blocks a frame. */
export async function renderKit(): Promise<Kit> {
  const kit: Partial<Kit> = {};
  for (const name of Object.keys(RECIPES) as (keyof Kit)[]) {
    kit[name] = RECIPES[name]();
    await breathe();
  }
  return kit as Kit;
}
