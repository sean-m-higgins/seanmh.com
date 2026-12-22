// Global top ten: client for /api/score (served by the router Worker on
// seanmh.com, backed by Cloudflare KV). The game never waits on it. Where the
// endpoint doesn't exist (local dev, pages.dev) the board says it is out of
// reach and everything else carries on.

import { formatScore } from "../sim/scoring";
import { $ } from "./dom";
import { load, setInitials } from "./storage";

export interface Entry {
  i: string;
  s: number;
}

export interface RunStats {
  dur: number; // seconds
  landings: number;
}

export type Reply =
  | { ok: true; top: Entry[]; rank: number | null }
  | { ok: false; reason: "unreachable" | "busy" | "rejected" };

const PLACES = 10;
const TIMEOUT_MS = 6000;

// --- Decisions ---

const SCORE_MAX = 5_000_000;

/**
 * Mirrors plausibleScore() in worker.js on `main`, so nobody is asked for
 * initials the server will refuse. Change the two together. It is stricter
 * than the game: a run of quick, low airs can land more than once every 3 s.
 */
export function serverAccepts(score: number, { dur, landings }: RunStats): boolean {
  return (
    score >= 1 && score <= SCORE_MAX && dur >= 5 && dur <= 600 && landings >= 1 && landings <= dur / 3 &&
    score <= (9000 * landings * (landings + 1)) / 2
  );
}

export function qualifies(top: readonly Entry[], score: number, run: RunStats): boolean {
  if (!serverAccepts(score, run)) return false;
  return top.length < PLACES || score > top[top.length - 1]!.s;
}

/** Three letters or digits as the server wants them, or null. */
export function cleanInitials(typed: string): string | null {
  const initials = typed.trim().toUpperCase();
  return /^[A-Z0-9]{1,3}$/.test(initials) ? initials : null;
}

/** 1-based place of a score already on the board: a lost reply doesn't mean a lost claim. */
export function placeOf(top: readonly Entry[], initials: string, score: number): number | null {
  const at = top.findIndex((e) => e.i === initials && e.s === score);
  return at === -1 ? null : at + 1;
}

export function parseBoard(data: unknown): Reply {
  const { top, rank } = (data ?? {}) as { top?: unknown; rank?: unknown };
  if (!Array.isArray(top)) return { ok: false, reason: "unreachable" };
  const entries = top.filter((e): e is Entry => typeof e?.i === "string" && Number.isFinite(e?.s));
  return { ok: true, top: entries.slice(0, PLACES), rank: typeof rank === "number" ? rank : null };
}

// --- Network ---

async function request(init?: RequestInit): Promise<Reply> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const res = await fetch("/api/score", { ...init, signal: abort.signal });
    if (res.status === 429) return { ok: false, reason: "busy" };
    if (res.status === 400 || res.status === 422) return { ok: false, reason: "rejected" };
    return res.ok ? parseBoard(await res.json()) : { ok: false, reason: "unreachable" };
  } catch {
    return { ok: false, reason: "unreachable" };
  } finally {
    clearTimeout(timer);
  }
}

const post = (initials: string, score: number, run: RunStats) =>
  request({
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ initials, score, run }),
  });

// --- The panel ---

const SORRY = {
  unreachable: "Couldn’t reach the board. Your score is still here, so try again.",
  busy: "The board has had a lot of scores from here. Try again in a while.",
  rejected: "The board didn’t accept that run.",
};

export class Leaderboard {
  private readonly list = $("lb-list");
  private readonly form = $<HTMLFormElement>("lb-form");
  private readonly input = $<HTMLInputElement>("lb-initials");
  private readonly claim = $<HTMLButtonElement>("lb-claim");
  private readonly status = $("lb-status");
  /** Bumped whenever the results on screen change. A reply for an older visit paints nothing. */
  private visit = 0;
  private sending = false;
  private submit: () => void = () => {};

  constructor() {
    this.form.addEventListener("submit", (e) => {
      e.preventDefault();
      this.submit();
    });
  }

  /** Leaving the results. A claim already on its way still arrives. */
  close(): void {
    this.visit++;
  }

  async open(score: number, run: RunStats): Promise<void> {
    const visit = ++this.visit;
    this.setSending(false); // the last visit may have left mid-claim
    this.form.hidden = true;
    this.list.replaceChildren();
    this.say("Fetching the top ten");

    const board = await request();
    if (visit !== this.visit) return;
    if (!board.ok) return this.say("The global top ten is out of reach right now. Your best is kept on this device.");

    this.draw(board.top, null);
    this.say(board.top.length ? "" : "Nobody is on the board yet.");
    if (!qualifies(board.top, score, run)) return;
    this.input.value = load().initials;
    this.form.hidden = false;
    this.submit = () => void this.send(visit, score, run);
  }

  private async send(visit: number, score: number, run: RunStats): Promise<void> {
    if (this.sending || visit !== this.visit) return;
    const initials = cleanInitials(this.input.value);
    if (!initials) {
      this.say("Use one to three letters or numbers.");
      return this.input.focus();
    }
    setInitials(initials);
    this.setSending(true);
    this.say("Sending your score");

    let reply = await post(initials, score, run);
    if (!reply.ok && reply.reason === "unreachable") {
      // It may have landed with only the answer lost; claiming twice would list it twice
      const board = await request();
      const rank = board.ok ? placeOf(board.top, initials, score) : null;
      if (board.ok && rank) reply = { ...board, rank };
    }
    if (visit !== this.visit) return;

    const { activeElement } = document;
    const waiting = activeElement === document.body || this.form.contains(activeElement);
    this.setSending(false);
    if (!reply.ok) {
      this.form.hidden = reply.reason === "rejected";
      return this.say(SORRY[reply.reason]);
    }
    this.form.hidden = true;
    this.draw(reply.top, reply.rank);
    this.say(reply.rank ? `You’re number ${reply.rank} in the world.` : "Someone got there first. You’re just off the board.");
    if (waiting) $("over-restart").focus({ preventScroll: true }); // the form it was in is gone
  }

  private setSending(on: boolean): void {
    this.sending = on;
    this.claim.disabled = on;
  }

  private say(text: string): void {
    this.status.textContent = text;
  }

  private draw(top: readonly Entry[], rank: number | null): void {
    this.list.replaceChildren(
      ...top.map((entry, i) => {
        const row = document.createElement("li");
        if (rank === i + 1) row.setAttribute("aria-current", "true");
        for (const text of [String(i + 1), entry.i, formatScore(entry.s)]) {
          const cell = document.createElement("span");
          cell.textContent = text;
          row.append(cell);
        }
        return row;
      })
    );
  }
}
