import { COMBINATIONS } from "./combos.ts";
import { todayString } from "./rng.ts";

const KEY = "seanmh:e-2d-game:counter:v1";
const MUTE_KEY = "seanmh:e-2d-game:muted";
const RUNS_KEPT = 5;

export interface Saved {
  best: number;
  dailyBest: number;
  dailyDate: string;
  runs: number[];
  initials: string;
  /** Named combinations this player has landed. */
  combos: string[];
}

function empty(): Saved {
  return { best: 0, dailyBest: 0, dailyDate: todayString(), runs: [], initials: "", combos: [] };
}

// Nothing a real bout can produce comes near this, so a bigger number is damage or tampering.
const SCORE_LIMIT = 1_000_000;

const isScore = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= SCORE_LIMIT;

/** Keeps whatever is sound in a saved record and drops the rest. */
function clean(data: unknown): Saved {
  const saved = empty();
  if (typeof data !== "object" || data === null) return saved;
  const from = data as Partial<Record<keyof Saved, unknown>>;
  if (isScore(from.best)) saved.best = from.best;
  if (from.dailyDate === saved.dailyDate && isScore(from.dailyBest)) saved.dailyBest = from.dailyBest;
  if (Array.isArray(from.runs)) saved.runs = from.runs.filter(isScore).slice(0, RUNS_KEPT);
  if (typeof from.initials === "string" && /^[A-Z0-9]{1,3}$/.test(from.initials)) saved.initials = from.initials;
  if (Array.isArray(from.combos)) saved.combos = COMBINATIONS.map(({ name }) => name).filter((name) => (from.combos as unknown[]).includes(name));
  return saved;
}

export function load(): Saved {
  try {
    return clean(JSON.parse(localStorage.getItem(KEY) ?? "null"));
  } catch {
    return empty();
  }
}

export function saveRun(score: number) {
  const data = load();
  const prevBest = data.best;
  data.best = Math.max(data.best, score);
  data.dailyBest = Math.max(data.dailyBest, score);
  data.runs = [score, ...data.runs].slice(0, RUNS_KEPT);
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* optional */ }
  return { best: data.best, prevBest, dailyBest: data.dailyBest, isNewBest: score > prevBest };
}

/** Remembers a combination the first time it is landed. */
export function saveCombo(name: string): void {
  const data = load();
  if (data.combos.includes(name)) return;
  data.combos.push(name);
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* optional */ }
}

export function getInitials(): string { return load().initials; }
export function setInitials(initials: string): void {
  const data = load();
  data.initials = initials;
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* optional */ }
}

export function loadMuted(): boolean {
  try { return localStorage.getItem(MUTE_KEY) === "1"; } catch { return false; }
}

export function saveMuted(muted: boolean): void {
  try { localStorage.setItem(MUTE_KEY, muted ? "1" : "0"); } catch { /* optional */ }
}
