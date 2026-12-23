// The real game loop with a stopwatch for a clock and stand-ins for the GPU,
// the speakers, and the DOM, so mode changes can be tested to the frame.
import { vi } from "vitest";
import type { createCinema } from "../src/scripts/game/ui/cinema";
import type { Frame } from "../src/scripts/game/sim/frame";
import type { GameEvent } from "../src/scripts/game/sim/simulation";
import type { InputState } from "../src/scripts/game/sim/state";
import type { Screen, UiActions } from "../src/scripts/game/ui/ui";

export interface Drawn {
  frame: Frame;
  ghost: Frame | null;
  dt: number;
  realDt: number;
}

interface Options {
  reducedMotion?: boolean;
  /** Make the renderer fail to start. */
  noGpu?: boolean;
}

const RUN_KEY = "seanmh:d-3d-game:halfpipe:v1";
const GHOST_KEY = "seanmh:d-3d-game:halfpipe:ghost:v1";

export async function launchGame(opts: Options = {}) {
  let clock = 1000;
  let nextId = 1;
  const frames = new Map<number, (now: number) => void>();
  let visibilityChanged = () => {};
  const store = new Map<string, string>();
  const page = { hidden: false, getElementById: () => null, addEventListener: (_: "visibilitychange", cb: () => void) => (visibilityChanged = cb) };

  vi.stubGlobal("document", page);
  vi.stubGlobal("location", { hash: "" });
  vi.stubGlobal("matchMedia", () => ({ matches: opts.reducedMotion ?? false }));
  let resize = () => {};
  vi.stubGlobal("ResizeObserver", class {
    constructor(cb: () => void) { resize = cb; }
    observe() {}
  });
  vi.stubGlobal("performance", { now: () => clock });
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
  });
  vi.stubGlobal("requestAnimationFrame", (cb: (now: number) => void) => (frames.set(nextId, cb), nextId++));
  vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));

  const drawn: Drawn[] = [];
  const stageEvents: GameEvent[] = [];
  const screens: Screen[] = [];
  const audioModes: string[] = [];
  const results: { score: number }[] = [];
  const hands: InputState = { dir: 0, action: false };
  let lose = () => {};
  let actions!: UiActions;
  let cinema!: Parameters<typeof createCinema>[0];
  let active = false;
  const angles: string[] = [];
  const clip = { recording: false, file: { name: "clip.webm" } as File };

  const createStage = vi.fn(async () => {
    if (opts.noGpu) throw new Error("no GPU");
    return {
      backend: "webgpu", quality: "high", setShot() {}, setCinema(angle: string) { angles.push(angle); },
      event: (e: GameEvent) => stageEvents.push(e),
      render: (f: Frame, g: Frame | null, dt: number, realDt: number) =>
        drawn.push({ frame: { ...f }, ghost: g && { ...g }, dt, realDt }),
      onLost: (cb: () => void) => (lose = cb),
    };
  });
  vi.resetModules();
  vi.doMock("../src/scripts/game/render/stage", () => ({ createStage }));
  vi.doMock("../src/scripts/game/audio/audio", () => ({
    createAudio: () => ({
      muted: false, stream: null, unlock() {}, update() {}, event() {}, setMuted() {},
      setMode: (m: string) => audioModes.push(m),
    }),
  }));
  vi.doMock("../src/scripts/game/ui/ui", () => ({
    createUi: (a: UiActions) => {
      actions = a;
      return {
        show: (s: Screen) => screens.push(s),
        results: (r: { score: number }) => results.push(r),
        setPractice() {}, frame() {}, event() {}, setMuted() {}, command() {},
      };
    },
  }));
  vi.doMock("../src/scripts/game/ui/challenge", () => ({
    createChallenge: () => ({ start: () => null, results() {} }),
  }));
  vi.doMock("../src/scripts/game/ui/cinema", () => ({
    createCinema: (a: typeof cinema) => {
      cinema = a;
      return {
        get active() { return active; },
        frame() {},
        close() { active = false; a.close(); },
      };
    },
  }));
  vi.doMock("../src/scripts/game/ui/input", () => ({
    createInput: () => hands,
  }));
  vi.doMock("../src/scripts/game/ui/clip", () => ({
    startClip: () => {
      clip.recording = true;
      return { stop: async () => ((clip.recording = false), clip.file) };
    },
  }));

  const { boot } = await import("../src/scripts/game/main");

  /** Run every animation frame due over the next `seconds`. */
  function play(seconds: number, fps = 60): void {
    for (let i = 0; i < Math.round(seconds * fps); i++) {
      clock += 1000 / fps;
      frame(clock);
    }
  }
  function frame(now: number): void {
    const due = [...frames.values()];
    frames.clear();
    for (const cb of due) cb(now);
  }

  return {
    boot, createStage, drawn, stageEvents, screens, audioModes, results, hands, clip, store, actions: () => actions,
    cinema: () => cinema, angles,
    openCinema() { const steps = cinema.open(); active = steps > 0; return steps; },
    closeCinema() { active = false; cinema.close(); },
    play, frame, resize: () => resize(),
    now: () => clock,
    pendingFrames: () => frames.size,
    loseDevice: () => lose(),
    setHidden(hidden: boolean) {
      page.hidden = hidden;
      visibilityChanged();
    },
    last: () => drawn.at(-1)!,
    /** Play until the results are up, or fail. */
    finishRun() {
      const before = results.length;
      for (let s = 0; results.length === before; s++) {
        if (s > 200) throw new Error("the run never ended");
        play(1);
      }
    },
    RUN_KEY, GHOST_KEY,
  };
}
