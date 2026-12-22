// The game loop and mode switching. Fixed-step simulation at 120 Hz, drawn at
// whatever rate the display runs. Everything the player sees and hears hangs
// off two things: a Frame every draw, and GameEvents as they happen.

import { createAudio } from "./audio/audio";
import { mulberry32, hashSeed, todayString } from "./rng";
import { createStage, type Stage, type StageOptions } from "./render/stage";
import { Bot } from "./sim/bot";
import { FrameView, heatFor, type Frame } from "./sim/frame";
import { Recorder, ReplayPlayer, SLOW_MO, quantize } from "./sim/replay";
import { Simulation, type GameEvent } from "./sim/simulation";
import type { InputState } from "./sim/state";
import { T } from "./sim/tuning";
import { startClip } from "./ui/clip";
import { createInput } from "./ui/input";
import { load, loadGhost, saveGhost, saveRun } from "./ui/storage";
import { createUi } from "./ui/ui";

type Mode = "title" | "play" | "paused" | "replay";

/** Steps shown either side of the best trick in the results replay. */
const LEAD_IN = 150;
const LEAD_OUT = 90;

export interface Game {
  /** Drop in, from any screen. */
  start(): void;
}

let booting: Promise<Game> | null = null;

/** Builds the world once and leaves the autopilot riding behind the title. Rejects without a GPU. */
export function boot(): Promise<Game> {
  return (booting ??= create());
}

async function create(): Promise<Game> {
  const canvas = document.getElementById("game-canvas") as HTMLCanvasElement;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const lab = location.hash.startsWith("#lab") ? new URLSearchParams(location.hash.slice(4)) : null;
  const rand = mulberry32(hashSeed(lab ? "lab" : todayString()));

  const stage: Stage = await createStage(canvas, {
    rand,
    reducedMotion,
    forceWebGL: lab?.has("webgl"),
    quality: (lab?.get("quality") as StageOptions["quality"]) ?? undefined,
  });
  const audio = createAudio();

  // --- What is being shown: the player's run, the autopilot, or a replay ---
  const view = new FrameView();
  const ghostView = new FrameView();
  let mode: Mode = "title";
  let frozenDrawn = false;
  let heat = 0;
  let acc = 0;
  /** World speed: slow motion through the air of a replay, real time everywhere else. */
  let rate = 1;

  const live = (e: GameEvent): void => {
    if (e.type === "launch") launchStep = sim.steps;
    if (e.type === "land" && e.points > bestPoints) {
      bestPoints = e.points;
      highlight = { from: launchStep, to: sim.steps };
    }
    if (mode !== "play") return;
    audio.event(e, view.frame);
    ui.event(e, view.frame);
    stage.event(e, view.frame);
    if (e.type === "over") finish();
  };
  /** Set while a simulation is being fast-forwarded: nobody saw those events happen. */
  let quiet = true;
  const shown = (e: GameEvent): void => {
    if (quiet || e.type === "over") return; // the finale has been heard; the replay is only the trick
    stage.event(e, view.frame);
    if (mode === "replay") audio.event(e, view.frame);
  };

  // --- The player's run ---
  let bestPoints = 0;
  let launchStep = 0;
  let highlight: { from: number; to: number } | null = null;
  const sim: Simulation = new Simulation((e) => live(e));
  const recorder = new Recorder();
  const input: InputState = { dir: 0, action: false };
  let best = load().best;
  let ghost: ReplayPlayer | null = null;

  // --- The title screen's rider ---
  const demo = new Simulation(shown);
  const bot = new Bot(rand, 0.9);

  // --- The results replay ---
  let replay: ReplayPlayer | null = null;
  /** Steps spent on the last frame, when the trick ends the run and leaves no footage after it. */
  let held = 0;
  /** Set while a clip is recording. Call with whether it reached the end of the trick. */
  let clipDone: ((complete: boolean) => void) | null = null;

  const ui = createUi({
    start,
    togglePause() {
      if (mode === "play") setMode("paused");
      else if (mode === "paused") setMode("play");
    },
    toggleMute() {
      audio.setMuted(!audio.muted);
      ui.setMuted(audio.muted);
    },
    async recordClip() {
      if (!replay || !highlight || clipDone) return null;
      const clip = startClip(canvas, audio.stream);
      if (!clip) return null;
      stage.setShot("clip");
      const complete = await new Promise<boolean>((done) => {
        clipDone = done;
        rewind();
      });
      if (mode === "replay") stage.setShot("replay");
      clipDone = null;
      if (!complete && still()) {
        rewind();
        frozenDrawn = false;
      }
      const file = await clip.stop();
      return complete ? file : null;
    },
  });
  ui.setMuted(audio.muted);

  const controls = createInput({
    steerZone: canvas,
    pumpBtn: document.getElementById("pump-btn"),
    onCommand: ui.command,
  });

  function setMode(next: Mode): void {
    frozenDrawn = false;
    mode = next;
    audio.setMode(next);
    ui.show(next === "replay" ? "over" : next);
    stage.setShot(next === "paused" ? "play" : next);
  }

  function start(): void {
    if (lost) return;
    audio.unlock();
    clipDone?.(false);
    replay = null;
    bestPoints = 0;
    highlight = null;
    acc = 0;
    heat = 0;
    rate = 1;
    recorder.reset();
    const saved = loadGhost();
    ghost = saved?.score === best ? new ReplayPlayer(saved) : null;
    setMode("play");
    sim.reset();
    view.snap(sim.st);
    if (ghost) ghostView.snap(ghost.sim.st);
    if (!lab) wake();
  }

  function finish(): void {
    const { st } = sim;
    const rec = recorder.finish(sim);
    const outcome = saveRun(st.score);
    if (outcome.isNewBest) saveGhost(rec);
    best = outcome.best;
    ghost = null;
    if (highlight) {
      replay = new ReplayPlayer(rec, shown);
    }
    setMode("replay");
    rewind();
    ui.results({
      ...outcome,
      score: st.score,
      landings: st.landings,
      bails: st.bails,
      bestTrick: st.bestTrick,
      topChain: sim.topChain,
      seconds: Math.round(st.time),
    });
  }

  /** With reduced motion the results show the middle of the trick, until a clip is asked for. */
  const still = (): boolean => mode === "replay" && reducedMotion && !clipDone;

  function rewind(): void {
    if (!replay || !highlight) return;
    quiet = true;
    held = 0;
    replay.seek(still() ? (highlight.from + highlight.to) >> 1 : Math.max(0, highlight.from - LEAD_IN));
    quiet = false;
    view.snap(replay.sim.st);
  }

  // --- One fixed step of whatever is on screen ---
  function step(): void {
    if (mode === "play") {
      quantize(controls, input);
      recorder.push(sim.steps, input);
      sim.step(input);
      if (sim.st.phase === "over") return; // finish() has already moved on to the replay
      view.advance(sim.st);
      if (ghost) {
        ghost.step();
        ghostView.advance(ghost.sim.st);
        if (ghost.done) ghost = null;
      }
    } else if (mode === "title") {
      demo.step(bot.think(demo.st));
      if (demo.st.phase === "over") {
        demo.reset();
        view.snap(demo.st);
      }
      view.advance(demo.st);
    } else if (mode === "replay" && replay && highlight) {
      if (still()) return;
      if (replay.done) held++;
      else replay.step();
      view.advance(replay.sim.st);
      if (replay.sim.steps + held >= highlight.to + LEAD_OUT) {
        clipDone?.(true);
        clipDone = null;
        rewind();
      }
    }
  }

  /** Whichever simulation is on screen, with the input driving it. */
  function source(): [Simulation, InputState] {
    if (mode === "title") return [demo, bot.input];
    if (mode === "replay" && replay) return [replay.sim, replay.input];
    return [sim, input];
  }

  function easeRate(dt: number): void {
    const want = mode === "replay" && replay?.sim.st.phase === "air" ? SLOW_MO : 1;
    rate += (want - rate) * (1 - Math.exp(-7 * dt));
  }

  function draw(realDt: number): void {
    const moving = mode !== "paused" && !still();
    easeRate(realDt);
    const dt = moving ? realDt * rate : 0;
    acc += dt;
    while (acc >= T.DT) {
      acc -= T.DT;
      step();
    }
    const [from, using] = source();
    heat += (heatFor(from.st.chain) - heat) * (1 - Math.exp(-2.5 * dt));
    const alpha = acc / T.DT;
    const f = view.sample(from.st, using, alpha, heat);
    const g: Frame | null = ghost && ghostView.sample(ghost.sim.st, ghost.input, alpha, heat);
    if (mode === "play") ui.frame(f, best);
    // Nobody is riding in a still, so nothing rushes past
    audio.update(still() ? { ...f, phase: "over", speed: 0, height: 0, spinVel: 0, netRot: 0, grabbing: false } : f, rate);
    // The soundtrack still needs updates while the 3D scene is stationary.
    if (!moving && frozenDrawn && !lab) return;
    stage.render(f, g, dt, moving ? realDt : 0);
    frozenDrawn = !moving;
  }

  // --- The loop: asleep behind a still title, awake from the first drop-in ---
  let last = 0;
  let frameId = 0;
  let lost = false;

  function loop(now: number): void {
    // A long gap (breakpoint, stall) should not fast-forward the run, and a frame's
    // timestamp can predate a `last` taken from the clock just before it
    const realDt = Math.min(Math.max(now - last, 0) / 1000, 0.1);
    last = now;
    // Asked for first, so an error in one frame costs that frame and not the game
    frameId = requestAnimationFrame(loop);
    if (!document.hidden) draw(realDt);
  }

  function wake(): void {
    if (frameId) return;
    last = performance.now();
    frameId = requestAnimationFrame(loop);
  }

  document.addEventListener("visibilitychange", () => {
    last = performance.now();
    if (document.hidden) {
      clipDone?.(false); // the recorder would keep rolling on a frozen canvas
      if (mode === "play") setMode("paused");
    }
    if (!lost) audio.setMode(document.hidden ? "paused" : mode);
  });
  // A still title has no next frame to fix the picture after a resize. Observed after
  // the stage, whose own observer has therefore already noted the new size
  new ResizeObserver(() => {
    frozenDrawn = false;
    if (!frameId && !lost && !lab) draw(0);
  }).observe(canvas);
  stage.onLost(() => {
    lost = true;
    cancelAnimationFrame(frameId);
    clipDone?.(false);
    mode = "title"; // where pause and restart mean nothing
    audio.setMode("paused");
    ui.show("fallback");
  });

  stage.setShot("title");
  audio.setMode("title");
  // Skip the drop-in so the title opens on a run already in flight
  for (let i = 0; i < 900; i++) demo.step(bot.think(demo.st));
  quiet = false;
  view.snap(demo.st);
  draw(0);

  if (lab) installLab();
  // Reduced motion gets a still title rather than an autopilot running unasked
  else if (!reducedMotion) wake();

  return { start };

  /**
   * `/#lab`: nothing moves until told to, so a script can put the game in an
   * exact state and photograph it. Options: `#lab&webgl&quality=low`.
   */
  function installLab(): void {
    const forced = { heat: null as number | null };
    const run = (frames: number, fps = 60) => {
      for (let i = 0; i < frames; i++) {
        if (forced.heat !== null) heat = forced.heat;
        draw(1 / fps);
      }
    };
    (window as unknown as Record<string, unknown>).__lab = {
      stage,
      audio,
      ui,
      controls,
      get frame() { return view.frame; },
      get mode() { return mode; },
      run,
      setHeat: (h: number | null) => (forced.heat = h),
      /** Advance until the shown run satisfies `test`, then stop there. */
      until(test: (f: Frame) => boolean, maxFrames = 6000) {
        for (let i = 0; i < maxFrames; i++) {
          run(1);
          if (test(view.frame)) return true;
        }
        return false;
      },
      start,
      /** Let the autopilot play the real run to the end: results, ghost, replay. */
      autoplay(boldness = 0.9, seed = 1, stopAtSeconds = Infinity) {
        const pilot = new Bot(mulberry32(seed), boldness);
        start();
        while (mode === "play" && sim.st.time < stopAtSeconds) {
          Object.assign(controls, pilot.think(sim.st));
          step();
        }
        if (mode === "play") view.snap(sim.st);
        else Object.assign(controls, { dir: 0, action: false });
      },
      shot: (s: "title" | "play" | "replay") => stage.setShot(s),
      /** Hand control back to real time. */
      go: wake,
    };
  }
}
