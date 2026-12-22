// The whole soundtrack as one graph on any BaseAudioContext, so the same code
// that plays live can be rendered offline and measured.

import { heatFor, type Frame } from "../sim/frame";
import type { GameEvent } from "../sim/simulation";
import type { Mode } from "./audio";
import { Board } from "./board";
import { renderChoir, type Choir } from "./choir";
import { Crowd } from "./crowd";
import { renderKit, type Kit } from "./kit";
import { createMixer, type Mixer } from "./mixer";
import { Score, type ScoreMix } from "./score";
import { Glide } from "./synth";
import { LAYERS } from "./theory";

export interface Sounds {
  kit: Kit;
  choir: Choir;
}

export async function renderSounds(): Promise<Sounds> {
  return { kit: await renderKit(), choir: await renderChoir() };
}

const BUSES = ["music", "board", "wind", "crowd"] as const;
/** Bus levels on each screen, and how far the music may go there. */
const MIX: Record<Mode, ScoreMix & Record<(typeof BUSES)[number], number>> = {
  title: { music: 0.5, board: 0.25, wind: 1, crowd: 0.35, layers: 1, cutoff: 1400, ticking: false },
  play: { music: 1, board: 1, wind: 1, crowd: 1, layers: LAYERS.length, cutoff: 20000, ticking: true },
  paused: { music: 0.3, board: 0, wind: 0.5, crowd: 0.15, layers: LAYERS.length, cutoff: 420, ticking: true },
  replay: { music: 0.6, board: 0.6, wind: 0.8, crowd: 0.5, layers: 2, cutoff: 2600, ticking: false },
};

export class Engine {
  readonly output: AudioNode;
  private readonly buses: Record<(typeof BUSES)[number], Glide>;
  private readonly score: Score;
  private readonly board: Board;
  private readonly crowd: Crowd;
  private mix = MIX.title;
  private rate = 1;

  constructor(
    private readonly ctx: BaseAudioContext,
    { kit, choir }: Sounds
  ) {
    const mixer: Mixer = createMixer(ctx);
    this.output = mixer.output;
    const fader = (bus: GainNode) => new Glide(bus.gain, 0.12);
    this.buses = { music: fader(mixer.music), board: fader(mixer.board), wind: fader(mixer.wind), crowd: fader(mixer.crowd) };
    this.score = new Score(ctx, mixer, kit);
    this.board = new Board(ctx, mixer, kit);
    this.crowd = new Crowd(ctx, mixer, choir);
  }

  setMode(mode: Mode): void {
    this.mix = MIX[mode];
  }

  update(f: Readonly<Frame>, rate: number): void {
    const now = this.ctx.currentTime;
    this.rate = rate;
    for (const name of BUSES) this.buses[name].to(this.mix[name], now);
    this.score.update(f, now, rate, this.mix);
    this.board.update(f, now, rate);
    this.crowd.update(f, now, rate);
  }

  /** Keeps the music fed when frames stop coming. */
  pump(): void {
    this.score.pump(this.ctx.currentTime);
  }

  event(e: GameEvent, f: Readonly<Frame>): void {
    const now = this.ctx.currentTime;
    const { score, board, crowd, rate } = this;
    switch (e.type) {
      case "drop":
        score.restart(now);
        board.dropIn(now);
        break;
      case "launch":
        score.launch(e.speed);
        board.launch(e.speed, now, rate);
        break;
      case "land": {
        const { quality, airTime } = e.result;
        const size = Math.min(1, 0.35 * airTime * (0.25 + heatFor(e.chain)) + 0.5 * heatFor(e.chain));
        board.land(quality, f.vy, now, rate);
        if (quality === "clean") {
          score.landClean(e.chain, now);
          crowd.cheer(size, now, rate);
        } else if (quality === "sketchy") {
          score.landSketchy(now);
        } else {
          score.collapse(now);
          crowd.groan(size, now, rate);
        }
        break;
      }
      case "recover":
        board.recover(now);
        break;
      case "over":
        score.finale(now);
        crowd.cheer(0.3 + 0.7 * f.heat, now, rate);
        break;
    }
  }
}
