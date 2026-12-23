// One recording drives both the looping highlight and the full-run viewer.
// The playhead and export boundaries are simulation steps, never display frames.
import type { ReplayShot } from "./render/framing";
import type { Stage } from "./render/stage";
import type { FrameView } from "./sim/frame";
import { ReplayPlayer, type Recording } from "./sim/replay";
import type { GameEvent } from "./sim/simulation";
import { createCinema } from "./ui/cinema";
import type { Clip } from "./ui/clip";

const LEAD_IN = 150;
const LEAD_OUT = 90;
type Range = { from: number; to: number };

export function createPlayback(
  stage: Stage,
  view: FrameView,
  reducedMotion: boolean,
  shown: (e: GameEvent) => void,
  capture: () => Clip | null,
  invalidate: () => void,
) {
  let player: ReplayPlayer | null = null;
  let highlight: Range | null = null;
  let held = 0;
  let seeking = false;
  let angle: ReplayShot = "chase";
  let playing = false;
  let end = 0;
  let finishClip: ((complete: boolean) => void) | null = null;

  function seek(step: number): void {
    if (!player) return;
    seeking = true;
    player.seek(step);
    seeking = false;
    view.snap(player.sim.st);
    held = 0;
    invalidate();
  }

  function rewind(): void {
    if (!player) return;
    if (!highlight) seek(player.rec.steps);
    else if (reducedMotion && !finishClip) seek((highlight.from + highlight.to) >> 1);
    else seek(Math.max(0, highlight.from - LEAD_IN));
  }

  function scrub(step: number): void {
    seek(step);
    stage.setCinema(angle);
  }

  const cinema = createCinema({
    open() {
      if (!player || finishClip) return 0;
      angle = "chase";
      playing = !reducedMotion;
      scrub(0);
      return player.rec.steps;
    },
    close() {
      playing = false;
      finishClip?.(false);
      stage.setShot("replay");
      rewind();
    },
    play(on) {
      if (on && player?.done) scrub(0);
      if (!on && player) view.snap(player.sim.st);
      playing = on;
    },
    seek: scrub,
    angle(next) {
      angle = next;
      stage.setCinema(angle, false);
      invalidate();
    },
    exportClip: (from, to) => record({ from, to }),
  });

  async function record(range?: Range): Promise<File | null> {
    if (!player || finishClip || (!range && (!highlight || cinema.active))) return null;
    if (range && (!cinema.active || range.from < 0 || range.from >= range.to || range.to > player.rec.steps)) return null;
    const source = player;
    const clip = capture();
    if (!clip) return null;
    const complete = await new Promise<boolean>((resolve) => {
      finishClip = (ok) => {
        finishClip = null;
        resolve(ok);
      };
      if (range) {
        end = range.to;
        scrub(range.from);
        playing = true;
      } else {
        stage.setShot("clip");
        rewind();
      }
    });
    const file = clip.stop();
    if (!range && player === source && !cinema.active) {
      stage.setShot("replay");
      rewind();
    }
    return complete ? file : null;
  }

  function still(): boolean {
    if (cinema.active) return !playing;
    return !highlight || (reducedMotion && !finishClip);
  }

  function step(): void {
    if (!player || still()) return;
    if (player.done) held++;
    else player.step();
    view.advance(player.sim.st);
    if (cinema.active) {
      if (player.done || (finishClip && player.sim.steps >= end)) {
        playing = false;
        view.snap(player.sim.st);
        finishClip?.(true);
      }
    } else if (highlight && player.sim.steps + held >= highlight.to + LEAD_OUT) {
      if (finishClip) finishClip(true);
      else rewind();
    }
  }

  return {
    get player() { return player; },
    get active() { return cinema.active; },
    command: cinema.command,
    still,
    step,
    frame() {
      if (cinema.active && player) cinema.frame(player.sim.steps, playing);
    },
    load(rec: Recording, best: Range | null) {
      player = new ReplayPlayer(rec, (e) => {
        if (!seeking && e.type !== "drop") shown(e);
      });
      highlight = best;
      rewind();
    },
    recordHighlight: () => record(),
    suspend() {
      playing = false;
      finishClip?.(false);
    },
    reset() {
      if (cinema.active) cinema.close();
      finishClip?.(false);
      player = null;
      highlight = null;
    },
  };
}
