// The game's sound, from the outside. Owns the AudioContext: when it may
// exist, when it must be silent, and getting it back after the browser takes
// it away. What it sounds like is in engine.ts.

import type { Frame } from "../sim/frame";
import type { GameEvent } from "../sim/simulation";
import { Engine, renderSounds } from "./engine";

export type Mode = "title" | "play" | "paused" | "replay";

export interface GameAudio {
  /** Must be called from a user gesture. Safe to call repeatedly. */
  unlock(): void;
  setMode(mode: Mode): void;
  /** `rate` is world speed: 1 normally, below 1 in slow-motion replays. */
  update(frame: Readonly<Frame>, rate: number): void;
  event(e: GameEvent, frame: Readonly<Frame>): void;
  readonly muted: boolean;
  /** Persists the choice. */
  setMuted(on: boolean): void;
  /** For recording a clip with sound; null until unlocked. */
  readonly stream: MediaStream | null;
}

const MUTED_KEY = "seanmh:d-3d-game:halfpipe:muted";
/** Time constant of the fade around every suspend and resume, and how long to give it. */
const FADE = 0.015;
const FADE_MS = 90;
/** Keeps the music going when the window is covered and frames stop. */
const PUMP_MS = 100;

function loadMuted(): boolean {
  try {
    return localStorage.getItem(MUTED_KEY) === "1";
  } catch {
    return false;
  }
}

function saveMuted(on: boolean): void {
  try {
    localStorage.setItem(MUTED_KEY, on ? "1" : "0");
  } catch {
    // Private mode: the choice lasts until reload.
  }
}

interface Live {
  ctx: AudioContext;
  fader: GainNode;
  recording: MediaStreamAudioDestinationNode;
}

export function createAudio(): GameAudio {
  let muted = loadMuted();
  let mode: Mode = "title";
  let live: Live | null = null;
  let engine: Engine | null = null;
  // Rendered ahead of the first gesture, so the music is there on the drop
  let sounds = muted ? null : renderSounds();

  const audible = (): boolean => !muted && !document.hidden;

  function open(): Live {
    const ctx = new AudioContext({ latencyHint: "interactive" });
    const fader = ctx.createGain();
    fader.gain.value = 0;
    const recording = ctx.createMediaStreamDestination();
    fader.connect(ctx.destination);
    fader.connect(recording);
    void (sounds ??= renderSounds()).then((ready) => {
      engine = new Engine(ctx, ready);
      engine.setMode(mode);
      engine.output.connect(fader);
      setInterval(() => running() && engine?.pump(), PUMP_MS);
    });
    return { ctx, fader, recording };
  }

  const running = (): boolean => live?.ctx.state === "running";

  /** Fade in or out and run the context only while someone can hear it. */
  function settle(): void {
    if (!live) return;
    const { ctx, fader } = live;
    const on = audible();
    fader.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, FADE);
    // Also covers "interrupted", iOS's state after a call or a lock screen. A
    // refused resume is fine: the next gesture asks again
    if (on) void ctx.resume().catch(() => {});
    else setTimeout(() => audible() || void ctx.suspend(), FADE_MS);
  }

  function unlock(): void {
    if (muted) return;
    live ??= open();
    settle();
  }

  document.addEventListener("visibilitychange", settle);
  for (const gesture of ["pointerup", "keydown"]) {
    document.addEventListener(gesture, () => live && !running() && settle(), { passive: true });
  }

  return {
    unlock,
    setMode(next) {
      mode = next;
      engine?.setMode(next);
    },
    update(frame, rate) {
      if (running()) engine?.update(frame, rate);
    },
    event(e, frame) {
      if (running()) engine?.event(e, frame);
    },
    get muted() {
      return muted;
    },
    setMuted(on) {
      muted = on;
      saveMuted(on);
      if (on) settle();
      else unlock();
    },
    get stream() {
      return live?.recording.stream ?? null;
    },
  };
}
