// The desk: buses, a small hall, ducking, and a ceiling nothing gets past.
//
//   music ─ duck ─┐
//   crowd ────────┼─ muffle ─┐
//   room ◄ sends ─┘          ├─ glue ─ clip ─ fader ─ out
//   hits ────────────────────┘

/** Nodes scheduled exactly "now" can lose their first samples to the render thread. */
const SOON = 0.004;

const ROOM_SECONDS = 1.1;
/** Loudest sample the desk will ever send out: about -1.5 dBFS, so peaks between samples stay under full scale too. */
export const CEILING = 0.84;
/** Below this the clipper does nothing at all. */
const CLIP_KNEE = 0.6;
/** How far past full scale the clipper's curve reaches. */
const CLIP_RANGE = 3;

const OPEN_HZ = 19000;
const STUNNED_HZ = 340;

const LEVEL = { music: 0.3, hits: 0.68, crowd: 0.28 };
const SEND = { music: 0.12, hits: 0.2, crowd: 0.3 };

function gain(context: BaseAudioContext, value: number, ...outs: AudioNode[]): GainNode {
  const node = context.createGain();
  node.gain.value = value;
  for (const out of outs) node.connect(out);
  return node;
}

/** The slow-to-make parts of the desk, built at the context's own rate because a convolver insists on it. */
export interface Hall { noise: AudioBuffer; room: ConvolverNode }

/** Samples made between pauses. */
const STRETCH = 8000;

/** Builds the noise and the room, pausing often so the work can be spread out. */
export function* buildHall(context: BaseAudioContext): Generator<void, Hall> {
  const rate = context.sampleRate;
  const noise = context.createBuffer(1, rate * 2, rate);
  const hiss = noise.getChannelData(0);
  for (let i = 0; i < hiss.length; i++) {
    hiss[i] = Math.random() * 2 - 1;
    if (i % STRETCH === 0) yield;
  }

  // Low and packed: a few slaps off near walls, then a tail that darkens as it dies.
  const echo = context.createBuffer(2, rate * ROOM_SECONDS, rate);
  for (let channel = 0; channel < 2; channel++) {
    const data = echo.getChannelData(channel);
    let dull = 0;
    for (let i = 0; i < data.length; i++) {
      const age = i / data.length;
      dull += (Math.random() * 2 - 1 - dull) * (0.55 - age * 0.45);
      data[i] = dull * Math.exp(-6.5 * age) * Math.min(1, i / (rate * 0.012));
      if (i % STRETCH === 0) yield;
    }
    for (const [delay, level] of [[0.011, 0.7], [0.019, 0.5], [0.031, 0.4]]) {
      data[Math.floor(rate * (delay + channel * 0.0023))] += level;
    }
  }
  yield;
  // Analysing the echo is the browser's work, and the longest single step here.
  const room = context.createConvolver();
  room.buffer = echo;
  yield;
  return { noise, room };
}

/** Straight through to the knee, then bends to the ceiling and stays there. */
export function clipCurve(size = 2049): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(size);
  const room = CEILING - CLIP_KNEE;
  for (let i = 0; i < size; i++) {
    const x = ((i / (size - 1)) * 2 - 1) * CLIP_RANGE;
    const over = Math.abs(x) - CLIP_KNEE;
    curve[i] = over <= 0 ? x : Math.sign(x) * (CLIP_KNEE + room * Math.tanh(over / room));
  }
  return curve;
}

export class Mix {
  readonly context: BaseAudioContext;
  readonly music: GainNode;
  readonly hits: GainNode;
  readonly crowd: GainNode;
  /** Hits, placed. Fixed positions, so a punch never has to build a panner. */
  readonly left: StereoPannerNode;
  readonly right: StereoPannerNode;
  readonly noise: AudioBuffer;
  private readonly duck: GainNode;
  private readonly muffle: BiquadFilterNode;
  private readonly fader: GainNode;

  constructor(context: BaseAudioContext, hall: Hall) {
    this.context = context;
    this.noise = hall.noise;

    this.fader = gain(context, 0, context.destination);
    const clip = context.createWaveShaper();
    clip.curve = clipCurve();
    // Bending at the plain sample rate folds treble back down as grit.
    clip.oversample = "2x";
    clip.connect(this.fader);
    const glue = context.createDynamicsCompressor();
    glue.threshold.value = -16;
    glue.knee.value = 10;
    glue.ratio.value = 4;
    glue.attack.value = 0.004;
    glue.release.value = 0.16;
    glue.connect(gain(context, 1 / CLIP_RANGE, clip));

    this.muffle = context.createBiquadFilter();
    this.muffle.frequency.value = OPEN_HZ;
    this.muffle.Q.value = 0.5;
    this.muffle.connect(glue);

    const { room } = hall;
    room.connect(this.muffle);

    this.duck = gain(context, 1, this.muffle, gain(context, SEND.music, room));
    this.music = gain(context, LEVEL.music, this.duck);
    this.crowd = gain(context, LEVEL.crowd, this.muffle, gain(context, SEND.crowd, room));
    this.hits = gain(context, LEVEL.hits, glue, gain(context, SEND.hits, room));
    this.left = this.place(-0.7);
    this.right = this.place(0.7);
  }

  get now(): number { return this.context.currentTime + SOON; }

  /** Moves the band out of the way of an impact, then lets it back. */
  dip(level: number): void {
    const { gain: param } = this.duck;
    const now = this.now;
    param.cancelScheduledValues(now);
    param.setTargetAtTime(level, now, 0.006);
    param.setTargetAtTime(1, now + 0.09, 0.13);
  }

  /** Ears ringing: the whole hall goes underwater and comes back over about a second. */
  stun(): void {
    const { frequency } = this.muffle;
    const now = this.now;
    frequency.cancelScheduledValues(now);
    frequency.setTargetAtTime(STUNNED_HZ, now, 0.01);
    frequency.setTargetAtTime(OPEN_HZ, now + 0.4, 0.5);
  }

  /** `tau` is the fade's time constant: it is as good as done after seven of them. */
  fade(level: 0 | 1, at: number, tau: number): void {
    this.fader.gain.cancelScheduledValues(at);
    this.fader.gain.setTargetAtTime(level, at, tau);
  }

  private place(pan: number): StereoPannerNode {
    const node = this.context.createStereoPanner();
    node.pan.value = pan;
    node.connect(this.hits);
    return node;
  }
}
