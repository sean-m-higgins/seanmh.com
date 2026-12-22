// The few Web Audio primitives everything else is built from. All of them move
// parameters with setTargetAtTime: it always starts from wherever the value is,
// so nothing can jump, and nothing that jumps can click.

/** A parameter followed smoothly. Skips changes too small to hear, so it is cheap to call every frame. */
export class Glide {
  private target: number;

  constructor(
    private readonly param: AudioParam,
    private readonly tau: number,
    initial = 0
  ) {
    param.value = initial;
    this.target = initial;
  }

  to(value: number, now: number, tau = this.tau): void {
    if (Math.abs(value - this.target) <= 0.004 * Math.abs(this.target)) return;
    this.target = value;
    this.param.setTargetAtTime(value, now, tau);
  }
}

export interface Patch {
  partials: readonly { type: OscillatorType; ratio?: number; cents?: number; level: number }[];
  gain: number;
  /** Time constants, seconds. */
  attack: number;
  release: number;
  /** Lowpass sweep: opens at `from` Hz and settles to `to`. */
  from: number;
  to: number;
  sweep: number;
  q?: number;
  /** Successive notes land this far left and right in turn. */
  spread?: number;
}

export interface HitOptions {
  gain: number;
  rate?: number;
  pan?: number;
}

/** Time constants until a release is inaudible (−61 dB, under a mix) and its source can stop. */
const TAIL = 7;
/** Partials above this are not worth an oscillator, and above Nyquist not even possible. */
const HEARING = 16000;

interface Voice {
  sources: AudioScheduledSourceNode[];
  /** Pitches the bend is driving. It outlives every note, so each has to be let go by hand. */
  bent: AudioParam[];
  out: AudioNode;
  /** Null for one-shot buffers, which carry their own envelope. */
  amp: AudioParam | null;
  start: number;
  end: number;
}

/** Plays notes and one-shots, and never more than `limit` at a time. */
export class Voices {
  private live: Voice[] = [];
  private side = 1;

  constructor(
    private readonly ctx: BaseAudioContext,
    private readonly limit: number,
    /** Cents added to every note, for tape effects. */
    private readonly bend?: AudioNode
  ) {}

  note(patch: Patch, hz: number, at: number, length: number, vel: number, out: AudioNode): void {
    if (this.full()) return;
    const { ctx } = this;
    const amp = ctx.createGain();
    const tone = filter(ctx, "lowpass", patch.from, patch.q);
    tone.frequency.setTargetAtTime(patch.to, at, patch.sweep);
    amp.gain.value = 0;
    amp.gain.setTargetAtTime(patch.gain * vel, at, patch.attack);
    amp.gain.setTargetAtTime(0, at + length, patch.release);
    tone.connect(amp);
    this.side = -this.side;
    const last = this.place(amp, (patch.spread ?? 0) * this.side);
    last.connect(out);

    const end = at + length + TAIL * patch.release;
    const bent: AudioParam[] = [];
    const audible = patch.partials.filter((p) => hz * (p.ratio ?? 1) < HEARING);
    const sources = audible.map((p) => {
      const osc = ctx.createOscillator();
      osc.type = p.type;
      osc.frequency.value = hz * (p.ratio ?? 1);
      osc.detune.value = p.cents ?? 0;
      osc.detune.automationRate = "k-rate";
      if (this.bend) {
        this.bend.connect(osc.detune);
        bent.push(osc.detune);
      }
      const level = ctx.createGain();
      level.gain.value = p.level;
      osc.connect(level).connect(tone);
      osc.start(at);
      osc.stop(end);
      return osc;
    });
    this.live.push({ sources, bent, out: last, amp: amp.gain, start: at, end });
  }

  hit(buffer: AudioBuffer, at: number, { gain, rate = 1, pan = 0 }: HitOptions, out: AudioNode): void {
    if (this.full()) return;
    const { ctx } = this;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const level = ctx.createGain();
    level.gain.value = gain;
    source.connect(level);
    const last = this.place(level, pan);
    last.connect(out);
    source.start(at);
    this.live.push({ sources: [source], bent: [], out: last, amp: null, start: at, end: at + buffer.duration / rate });
  }

  /** Let go of everything held, and call off whatever has not started yet. */
  release(now: number, tau: number): void {
    for (const v of this.live) {
      if (v.start > now) v.end = now;
      else if (v.amp) {
        v.amp.cancelScheduledValues(now);
        v.amp.setTargetAtTime(0, now, tau);
        v.end = Math.min(v.end, now + TAIL * tau);
      } else continue;
      for (const s of v.sources) s.stop(v.end);
    }
  }

  private place(node: AudioNode, pan: number): AudioNode {
    if (!pan) return node;
    const panner = this.ctx.createStereoPanner();
    panner.pan.value = pan;
    return node.connect(panner);
  }

  /** Clears away finished voices, then says whether there is room for another. */
  private full(): boolean {
    const now = this.ctx.currentTime;
    this.live = this.live.filter((v) => {
      if (v.end >= now) return true;
      v.out.disconnect();
      for (const param of v.bent) this.bend?.disconnect(param);
      return false;
    });
    return this.live.length >= this.limit;
  }
}

/** A looping buffer that runs for the life of the graph; starts part-way in so copies don't line up. */
export function loop(ctx: BaseAudioContext, buffer: AudioBuffer, offset = 0): AudioBufferSourceNode {
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.start(0, offset);
  return source;
}

export function filter(ctx: BaseAudioContext, type: BiquadFilterType, hz: number, q = 0.7): BiquadFilterNode {
  const f = ctx.createBiquadFilter();
  f.type = type;
  // Recomputing coefficients every block instead of every sample is most of a filter's cost
  f.frequency.automationRate = "k-rate";
  f.frequency.value = hz;
  f.Q.value = q;
  return f;
}

export function gain(ctx: BaseAudioContext, value: number): GainNode {
  const g = ctx.createGain();
  g.gain.value = value;
  return g;
}
