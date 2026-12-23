// A challenge travels in the URL fragment. Only the inputs, duration and score
// leave the device. No initials, server storage or network request are needed.
import { isRecording, ReplayPlayer, type Recording } from "../sim/replay";
import { formatScore } from "../sim/scoring";
import { T } from "../sim/tuning";
import { $ } from "./dom";

const PREFIX = "#ghost=1.";
const MAX_STEPS = 600 / T.DT; // same limit as a local ghost
// Each change costs at most four bytes, with up to eight more for the header.
const MAX_LENGTH = PREFIX.length + Math.ceil(((4 * MAX_STEPS + 8) * 4) / 3);

/** A variable-length integer takes one byte for most waits between inputs. */
export function encodeChallenge(rec: Recording): string | null {
  if (!isRecording(rec) || rec.steps > MAX_STEPS || rec.log.length > rec.steps) return null;
  let bytes = "";
  function write(n: number): void {
    while (n >= 128) {
      bytes += String.fromCharCode((n & 127) | 128);
      n = Math.floor(n / 128);
    }
    bytes += String.fromCharCode(n);
  }
  write(rec.steps);
  write(rec.score);
  for (const [wait, dir, action] of rec.log) {
    write(wait * 2 + action);
    bytes += String.fromCharCode(dir + 127);
  }
  return PREFIX + btoa(bytes).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

/** Only a complete, reproducible run can set a target or drive a ghost. */
export function decodeChallenge(hash: string): Recording | null {
  if (!hash.startsWith(PREFIX) || hash.length > MAX_LENGTH) return null;
  const data = hash.slice(PREFIX.length);
  if (!/^[A-Za-z0-9_-]+$/.test(data)) return null;
  try {
    const bytes = atob(data.replaceAll("-", "+").replaceAll("_", "/"));
    let at = 0;
    function read(): number {
      let n = 0;
      for (let place = 1; place <= 128 ** 4 && at < bytes.length; place *= 128) {
        const byte = bytes.charCodeAt(at++);
        n += (byte & 127) * place;
        if (byte < 128) return n;
      }
      throw new Error("Incomplete or oversized ghost input");
    }
    const steps = read();
    if (!steps || steps > MAX_STEPS) return null;
    const rec: Recording = { steps, score: read(), log: [] };
    let step = 0;
    while (at < bytes.length) {
      const input = read();
      const wait = Math.floor(input / 2);
      if (rec.log.length ? wait === 0 : wait !== 0) return null;
      step += wait;
      if (step >= steps || at === bytes.length) return null;
      const dir = bytes.charCodeAt(at++) - 127;
      if (dir > 127) return null;
      rec.log.push([wait, dir, input % 2 ? 1 : 0]);
    }
    if (!rec.log.length || encodeChallenge(rec) !== hash) return null;
    const player = new ReplayPlayer(rec);
    player.seek(steps);
    const { sim } = player;
    return sim.st.phase === "over" && sim.steps === steps && sim.st.score === rec.score ? rec : null;
  } catch {
    return null;
  }
}

export function createChallenge() {
  const title = $("challenge-title");
  const target = $("challenge-target");
  const result = $("challenge-result");
  const share = $<HTMLButtonElement>("challenge-share");
  const status = $("challenge-status");
  const url = $<HTMLInputElement>("challenge-url");
  let opponent: Recording | null = null;
  let run: Recording | null = null;

  // A link opened in a tab already showing the title changes only the hash.
  const readLink = () => {
    opponent = decodeChallenge(location.hash);
    title.hidden = !location.hash.startsWith("#ghost=");
    if (title.hidden) return;
    $("challenge-intro").textContent = opponent
      ? `Ghost challenge · Beat ${formatScore(opponent.score)} points.`
      : "This ghost link is incomplete or from another version. You can still drop in.";
    $("challenge-dismiss").hidden = !opponent;
  };
  readLink();
  addEventListener("hashchange", () => {
    if (document.documentElement.dataset.screen === "title") readLink();
  });

  const leave = () => {
    opponent = null;
    history.replaceState(history.state, "", location.pathname + location.search);
    title.hidden = result.hidden = target.hidden = true;
    $(document.documentElement.dataset.screen === "title" ? "start-btn" : "over-restart").focus();
  };
  $("challenge-dismiss").addEventListener("click", leave);
  $("challenge-exit").addEventListener("click", leave);

  url.addEventListener("click", () => url.select());
  share.addEventListener("click", async () => {
    if (!run) return;
    const source = run;
    const hash = encodeChallenge(source);
    if (!hash) {
      status.textContent = "Runs longer than ten minutes are too long for a ghost link.";
      return;
    }
    const link = new URL("/?v=d-3d-game", location.origin);
    link.hash = hash;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Halfpipe", text: `Beat my ghost at ${formatScore(source.score)} points.`, url: link.href });
        return;
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
    if (run !== source) return;
    try {
      await navigator.clipboard.writeText(link.href);
      if (run === source) status.textContent = "Ghost link copied. Send it to a friend to race your run.";
    } catch {
      if (run !== source) return;
      status.textContent = "Copy this link to challenge a friend.";
      url.value = link.href;
      url.hidden = false;
      url.select();
    }
  });

  return {
    start(practice: boolean): Recording | null {
      run = null;
      target.hidden = practice || !opponent;
      if (opponent) target.textContent = `Ghost ${formatScore(opponent.score)}`;
      return practice ? null : opponent;
    },
    results(rec: Recording): void {
      run = rec;
      status.textContent = url.value = "";
      url.hidden = true;
      result.hidden = !opponent;
      if (!opponent) return;
      const delta = rec.score - opponent.score;
      $("challenge-margin").textContent = delta === 0
        ? "You tied the ghost."
        : delta > 0 ? `You beat the ghost by ${formatScore(delta)}.` : `${formatScore(-delta)} behind the ghost.`;
    },
  };
}
