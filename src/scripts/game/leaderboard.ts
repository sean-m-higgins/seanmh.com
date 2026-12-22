import { getInitials, setInitials } from "./storage.ts";

interface LeaderboardEntry { i: string; s: number }
interface RunSummary { dur: number; counters: number; maxChain: number; hits: number }

const TIMEOUT_MS = 4000;

async function api(init?: RequestInit): Promise<{ top: LeaderboardEntry[]; rank?: number | null } | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch("/api/score/boxing", { ...init, signal: controller.signal });
    if (!response.ok) return null;
    const data = await response.json() as { top?: unknown; rank?: number | null };
    if (!Array.isArray(data.top)) return null;
    return { top: data.top as LeaderboardEntry[], rank: data.rank ?? null };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

function render(list: HTMLElement, top: LeaderboardEntry[], ownRank: number | null): void {
  list.replaceChildren(...top.map((entry, index) => {
    const row = document.createElement("li");
    if (ownRank === index + 1) row.setAttribute("aria-current", "true");
    row.append(...[String(index + 1), entry.i, entry.s.toLocaleString("en-US")].map((text) => {
      const cell = document.createElement("span");
      cell.textContent = text;
      return cell;
    }));
    return row;
  }));
}

/** Counts showings, so an answer meant for an earlier card never lands on this one. */
let showing = 0;

export async function showLeaderboard(score: number, run: RunSummary): Promise<void> {
  const panel = document.getElementById("over-lb");
  const list = document.getElementById("lb-list");
  const form = document.getElementById("lb-form") as HTMLFormElement | null;
  const input = document.getElementById("lb-initials") as HTMLInputElement | null;
  const status = document.getElementById("lb-status");
  if (!panel || !list || !form || !input || !status) return;

  const current = ++showing;
  panel.hidden = true;
  // The result is laid out differently when there is no board to leave room for.
  panel.dataset.board = "waiting";
  form.hidden = true;
  status.textContent = "";
  const response = await api();
  if (current !== showing) return;
  panel.dataset.board = response ? "open" : "offline";
  if (!response) return;
  render(list, response.top, null);
  panel.hidden = false;

  const makesCut = response.top.length < 10 || score > (response.top.at(-1)?.s ?? 0);
  if (!makesCut || score < 1 || run.counters < 1 || run.dur < 5) return;
  input.value = getInitials();
  form.hidden = false;

  let sending = false;
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (sending) return;
    const initials = input.value.trim().toUpperCase();
    if (!/^[A-Z0-9]{1,3}$/.test(initials)) {
      status.textContent = "Up to three letters or numbers.";
      input.focus();
      return;
    }
    sending = true;
    form.setAttribute("aria-busy", "true");
    setInitials(initials);
    const result = await api({
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ initials, score, run }),
    });
    form.removeAttribute("aria-busy");
    if (current !== showing) return;
    if (!result) {
      sending = false;
      status.textContent = "Couldn't reach the judges. Try again.";
      return;
    }
    form.hidden = true;
    render(list, result.top, result.rank ?? null);
    status.textContent = result.rank ? `Signed. You are number ${result.rank}.` : "Somebody beat you to it. Go again.";
  };
}
