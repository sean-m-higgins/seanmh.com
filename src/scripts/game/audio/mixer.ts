// Buses and the master chain:
// music / board / wind / crowd → glue compressor → limiter → ceiling → out,
// with one shared reverb: the valley.

import { mulberry32 } from "../rng";
import { filter, gain } from "./synth";

export interface Mixer {
  music: GainNode;
  board: GainNode;
  wind: GainNode;
  crowd: GainNode;
  /** Into the valley. */
  reverb: GainNode;
  output: AudioNode;
}

const REVERB_SECONDS = 2;
const REVERB_TAU = 0.42;
/** Snow swallows the highs: how fast the tail darkens. */
const DAMPING = 2.2;
/** Slap-back off the two pipe walls and the trees, seconds and level. */
const REFLECTIONS = [[0.019, 0.7], [0.031, 0.55], [0.047, 0.4], [0.083, 0.3], [0.131, 0.18]] as const;

function valley(ctx: BaseAudioContext): AudioBuffer {
  const rand = mulberry32(0xec0);
  const { sampleRate } = ctx;
  const buffer = ctx.createBuffer(2, Math.round(REVERB_SECONDS * sampleRate), sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    let low = 0;
    for (let i = 0; i < data.length; i++) {
      const t = i / sampleRate;
      const open = 0.75 * Math.exp(-DAMPING * t) + 0.04;
      low += (rand() * 2 - 1 - low) * open;
      const build = 1 - Math.exp(-t / 0.03);
      data[i] = low * build * Math.exp(-t / REVERB_TAU) * (1 - t / REVERB_SECONDS);
    }
    for (const [at, level] of REFLECTIONS) {
      // Offset between the ears so each one comes from a side
      data[Math.round((at + channel * 0.0043) * sampleRate)]! += level * (rand() < 0.5 ? -1 : 1);
    }
  }
  return buffer;
}

function compressor(ctx: BaseAudioContext, options: { [K in "threshold" | "knee" | "ratio" | "attack" | "release"]: number }): DynamicsCompressorNode {
  const node = ctx.createDynamicsCompressor();
  for (const key of ["threshold", "knee", "ratio", "attack", "release"] as const) node[key].value = options[key];
  return node;
}

/** The last word: straight through below the knee, then bends so nothing can pass −1.2 dBFS. */
const CEILING = 0.87;
const KNEE = 0.6;
function ceiling(ctx: BaseAudioContext): WaveShaperNode {
  const curve = new Float32Array(4097);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / (curve.length - 1)) * 2 - 1;
    const over = Math.max(0, Math.abs(x) - KNEE);
    const range = CEILING - KNEE;
    curve[i] = Math.sign(x) * (Math.min(Math.abs(x), KNEE) + range * Math.tanh(over / range));
  }
  const shaper = ctx.createWaveShaper();
  shaper.curve = curve;
  shaper.oversample = "2x";
  return shaper;
}

export function createMixer(ctx: BaseAudioContext): Mixer {
  const sum = gain(ctx, 1);
  const bus = (): GainNode => {
    const g = gain(ctx, 1);
    g.connect(sum);
    return g;
  };

  const reverb = gain(ctx, 1);
  const convolver = ctx.createConvolver();
  convolver.buffer = valley(ctx);
  reverb.connect(filter(ctx, "highpass", 170)).connect(convolver).connect(sum);

  const glue = compressor(ctx, { threshold: -20, knee: 12, ratio: 2, attack: 0.02, release: 0.25 });
  const limiter = compressor(ctx, { threshold: -6, knee: 0, ratio: 20, attack: 0.001, release: 0.09 });
  // Both compressors add make-up gain of their own; these take it back off
  sum.connect(filter(ctx, "highpass", 28)).connect(glue).connect(gain(ctx, 0.7)).connect(limiter);
  const output = ceiling(ctx);
  limiter.connect(gain(ctx, 0.6)).connect(output);

  return { music: bus(), board: bus(), wind: bus(), crowd: bus(), reverb, output };
}
