import type { CombatEvent, GameState } from "../combat.ts";
import type { Mode } from "../render/world.ts";
import { loadMuted, saveMuted } from "../storage.ts";
import { rehearse, type Recordings } from "./crowd.ts";
import { Director } from "./director.ts";
import { buildHall, Mix } from "./mix.ts";

/** Fade time constants, in seconds. A hard switch would click. */
const FADE_IN = 0.02;
const FADE_OUT = 0.015;
/** After the final bell the house empties at its own pace. */
const FADE_HOUSE = 0.9;
const HOUSE_LINGERS = 2;
/** Turning the sound on this far into a bout is too late for the opening bell. */
const BELL_BY = 2;

/** The crowd and the hall are made in slivers with gaps between, so the picture never stutters. */
const IDLE_MS = 2;
const IDLE_GAP_MS = 20;
/** Once somebody has pressed start they are waiting for it. */
const HURRY_MS = 3;
const HURRY_GAP_MS = 8;

/** A clip that has not finished by now never will. */
const WAKE_LIMIT_MS = 5000;

const rest = (ms = 0): Promise<void> => new Promise((resolve) => { window.setTimeout(resolve, ms); });

/** A tenth of a second of nothing, as a WAV file: 8 kHz, 8 bit, where 128 is silence. */
export function silence(): Blob {
  const samples = 800;
  const header = new DataView(new ArrayBuffer(44));
  [0x52494646, 36 + samples, 0x57415645, 0x666d7420, 16, 0x00010001, 8000, 8000, 0x00080001, 0x64617461, samples]
    // Four-letter tags read forwards, numbers are little-endian.
    .forEach((word, index) => header.setUint32(index * 4, word, ![0, 2, 3, 9].includes(index)));
  return new Blob([header, new Uint8Array(samples).fill(128)], { type: "audio/wav" });
}

/**
 * The first AudioContext in a cold Chrome blocks the page until the browser's
 * audio process is up, which can take a second. A media element starts that
 * process without blocking, so the context waits for a silent one to finish.
 */
async function wakeSpeakers(): Promise<void> {
  const url = URL.createObjectURL(silence());
  const clip = new Audio(url);
  try {
    const ended = new Promise((resolve) => { clip.onended = clip.onerror = resolve; });
    await Promise.race([clip.play().then(() => ended), rest(WAKE_LIMIT_MS)]);
  } catch { /* Refused: the context can still try for itself. */ }
  URL.revokeObjectURL(url);
}

const randomSeed = (): number => Math.floor(Math.random() * 2 ** 32);

/** The game's side of the sound: when it may be heard. What is heard is the Director's business. */
export class FightAudio {
  private context: AudioContext | null = null;
  private director: Director | null = null;
  private readonly recordings: Promise<Recordings>;
  /** True once start has been pressed: nothing may open before that. */
  private asked = false;
  private opening = false;
  private muted = loadMuted();
  private mode: Mode = "title";
  /** Bout time last seen. A smaller one means a new bout has started. */
  private lastTime = Infinity;
  /** A silent source whose end marks a finished fade. The audio clock keeps going in hidden tabs. */
  private curtain: AudioScheduledSourceNode | null = null;

  constructor() {
    document.addEventListener("visibilitychange", () => this.refresh());
    // The context opens a moment after the click, which a strict browser may refuse. The next input asks again.
    for (const type of ["pointerup", "keydown"]) {
      window.addEventListener(type, () => {
        if (this.mode === "bout" && this.context?.state === "suspended") this.refresh();
      });
    }
    this.recordings = this.spread(rehearse());
  }

  /** Call from a user gesture. Returns at once and never throws; the sound joins when it is ready. */
  async start(): Promise<void> {
    this.asked = true;
    this.refresh();
  }

  /** Runs a job in slivers between frames. Nothing here is heard; it only prepares. */
  private async spread<Result>(job: Generator<void, Result>): Promise<Result> {
    for (;;) {
      const until = performance.now() + (this.asked ? HURRY_MS : IDLE_MS);
      do {
        const { done, value } = job.next();
        if (done) return value;
      } while (performance.now() < until);
      await rest(this.asked ? HURRY_GAP_MS : IDLE_GAP_MS);
    }
  }

  /** Builds everything in short steps, so no frame of the bout waits for it. */
  private async open(): Promise<void> {
    if (this.opening) return;
    this.opening = true;
    try {
      const [recordings] = await Promise.all([this.recordings, wakeSpeakers()]);
      const context = new AudioContext({ latencyHint: "interactive" });
      const mix = new Mix(context, await this.spread(buildHall(context)));
      await rest();
      this.director = new Director(mix, recordings, randomSeed());
      this.context = context;
      this.refresh();
    } catch { /* No Web Audio: the game plays on without sound. */ }
  }

  isMuted(): boolean { return this.muted; }

  toggle(): boolean {
    this.muted = !this.muted;
    saveMuted(this.muted);
    this.refresh();
    return this.muted;
  }

  setMode(mode: Mode): void {
    if (mode === this.mode) return;
    // The fight takes a breath on resuming; a punch already on the tape would arrive ahead of the glove.
    if (this.mode === "paused") this.director?.dropPunch();
    this.mode = mode;
    if (mode === "title" || mode === "over") this.lastTime = Infinity;
    this.refresh();
  }

  event(event: CombatEvent, state: GameState): void {
    if (this.live()) this.director?.event(event, state);
  }

  update(state: GameState): void {
    if (!this.live()) return;
    if (state.time < this.lastTime) this.director?.begin(state, randomSeed(), state.time < BELL_BY);
    this.lastTime = state.time;
    this.director?.update(state);
  }

  /** While the context is not running its clock is stopped, and anything scheduled would pile up. */
  private live(): boolean {
    return this.mode === "bout" && !this.muted && this.context?.state === "running";
  }

  private refresh(): void {
    const { context, director } = this;
    const allowed = !this.muted && !document.hidden;
    if (!context || !director) {
      if (this.asked && allowed && this.mode === "bout") void this.open();
      return;
    }
    const now = context.currentTime;
    this.curtain = null;
    if (allowed && this.mode === "bout") {
      void context.resume().catch(() => { /* Refused: the game plays on without sound. */ });
      director.mix.fade(1, now, FADE_IN);
    } else if (allowed && this.mode === "over") {
      this.close(now + HOUSE_LINGERS, FADE_HOUSE);
    } else {
      this.close(now, FADE_OUT);
    }
  }

  /** Fades out, then stops the context so silence costs nothing. */
  private close(at: number, tau: number): void {
    const { context, director } = this;
    if (!context || !director) return;
    director.mix.fade(0, at, tau);
    const curtain = context.createConstantSource();
    curtain.offset.value = 0;
    // Unconnected sources may never be told they have finished.
    curtain.connect(context.destination);
    this.curtain = curtain;
    curtain.onended = () => { if (this.curtain === curtain) void context.suspend(); };
    curtain.start(at);
    curtain.stop(at + tau * 8);
  }
}
