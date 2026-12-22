// Local-first score keeping: all-time best, today's best, recent runs, and
// which lessons have been learned. Anything unreadable falls back to its
// default field by field, so one bad value never costs a player their best.

import { todayString } from "../rng";
import { isRecording, type Recording } from "../sim/replay";
import { T } from "../sim/tuning";
import { LESSONS, type Lesson } from "./lessons";

export const SAVE_KEY = "seanmh:d-3d-game:halfpipe:v1";
const GHOST_KEY = "seanmh:d-3d-game:halfpipe:ghost:v1";
const RUNS_KEPT = 5;
/** Ten minutes, the leaderboard's own limit. A longer run still counts, but without a ghost. */
const MAX_STEPS = 600 / T.DT;

export interface Saved {
  best: number;
  dailyBest: number;
  dailyDate: string;
  runs: number[]; // most recent first, capped
  initials: string; // last leaderboard initials used
  learned: Lesson[]; // onboarding hints that are done with
}

const isScore = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;
const score = (v: unknown): number => (isScore(v) ? v : 0);

/** What the browser refused to keep, so it still lasts as long as the page does. */
const unsaved = new Map<string, unknown>();

function read(key: string): unknown {
  if (unsaved.has(key)) return unsaved.get(key);
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null; // blocked, or not JSON
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    unsaved.delete(key);
  } catch {
    unsaved.set(key, value); // private mode, or full
  }
}

export function load(): Saved {
  const raw = (read(SAVE_KEY) ?? {}) as Partial<Record<keyof Saved, unknown>>;
  const today = todayString();
  return {
    best: score(raw.best),
    dailyBest: raw.dailyDate === today ? score(raw.dailyBest) : 0,
    dailyDate: today,
    runs: Array.isArray(raw.runs) ? raw.runs.filter(isScore).slice(0, RUNS_KEPT) : [],
    initials: typeof raw.initials === "string" && /^[A-Z0-9]{0,3}$/.test(raw.initials) ? raw.initials : "",
    learned: LESSONS.filter((l) => Array.isArray(raw.learned) && raw.learned.includes(l)),
  };
}

export function setInitials(initials: string): void {
  write(SAVE_KEY, { ...load(), initials });
}

export function saveLearned(lesson: Lesson): void {
  const data = load();
  write(SAVE_KEY, { ...data, learned: [...new Set([...data.learned, lesson])] });
}

export interface RunOutcome {
  best: number;
  prevBest: number;
  isNewBest: boolean;
}

export function saveRun(score: number): RunOutcome {
  const data = load();
  const outcome = {
    best: Math.max(data.best, score),
    prevBest: data.best,
    isNewBest: score > data.best,
  };
  write(SAVE_KEY, {
    ...data,
    best: outcome.best,
    dailyBest: Math.max(data.dailyBest, score),
    runs: [score, ...data.runs].slice(0, RUNS_KEPT),
  });
  return outcome;
}

/** The personal-best run, replayed as a ghost. Null unless it is safe to play back. */
export function loadGhost(): Recording | null {
  const rec = read(GHOST_KEY);
  return isRecording(rec) && rec.steps > 0 && rec.steps <= MAX_STEPS ? rec : null;
}

export function saveGhost(rec: Recording): void {
  write(GHOST_KEY, rec);
}
