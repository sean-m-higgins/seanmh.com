import { bellRung, formatMultiplier, type CombatEvent, type GameState } from "./combat.ts";
import type { Drill } from "./gym.ts";
import { LANDING } from "./render/fighter-moves.ts";
import type { Mode } from "./render/world.ts";
import { opponentAt } from "./roster.ts";
import { T } from "./tuning.ts";
import { setLine } from "./wood-type.ts";

/** Pressure under this is worth a warning: about four seconds left, early on. */
const LOW_PRESSURE = 22;
/** Chain at which the multiplier turns red. */
const HOT_CHAIN = 5;
/** Seconds left in the knockdown interlude when the next name goes up, well after the body lands, and comes down. */
const NEXT_IN = 1.4;
const NEXT_OUT = 0.22;

export const formatScore = (score: number): string => Math.round(score).toLocaleString("en-US");

type Tag = Extract<CombatEvent, { type: "hit" }>["reason"] | "";

/**
 * What a first-timer needs to hear right now. Anyone with a score already knows,
 * except about combinations, which they are told of until they have landed a named one.
 * `tag` is why they were last hit, until they land one. Waiting for a solid arrow is
 * only taught after going early: at first the arrow is solid almost from the start.
 */
export function hintFor(state: GameState, best: number, touch: boolean, tag: Tag = "", known = 0): string {
  if (state.phase === "knockdown" || state.phase === "over") return "";
  if (best > 0) return known > 0 ? "" : comboHint(state, touch, 1);
  if (state.counters === 0 && state.phase === "counter") return touch ? "The opening. Tap counter." : "The opening. Hit space.";
  if (tag === "early") return "Too soon. Go when the arrow turns solid.";
  if (state.counters === 0) return tag === "late" ? "Sooner. Move while the sign is red." : "Go the way the arrow points.";
  if (known === 0 && state.counters >= 3) return comboHint(state, touch, 3);
  if (state.perfects === 0 && state.counters < 5) return "Better still: hit as the line burns down to the thick blocks.";
  if (state.counters < 8) return "The red rule is your clock. Counters wind it back.";
  return "";
}

/** Teach one exact sequence until the player knows a combination. */
function comboHint(state: GameState, touch: boolean, from: number): string {
  if (state.counters < from || state.counters >= from + 12) return "";
  return touch ? "Hotfix after a counter: hook, overhand, jab." : "Hotfix after a counter: left, right, space.";
}

/** How the score sits against the best before it. */
export function deltaFor(score: number, best: number, prevBest: number): string {
  if (score <= 0) return "No counters yet. The arrow comes first.";
  if (prevBest <= 0) return "Your first score, and the one to beat.";
  if (score > prevBest) return `A new best, by ${formatScore(score - prevBest)}.`;
  if (score === best) return "Level with your best, to the point.";
  return `${formatScore(best - score)} short of your best, ${formatScore(best)}.`;
}

export type Beat = "" | "down" | "next";

/** Which card of the knockdown interlude is up. It follows the fight clock, so pausing holds it. */
export function beatFor(state: GameState): Beat {
  if (state.phase !== "knockdown" || state.phaseTime < NEXT_OUT) return "";
  // Nobody is down until his back is on the canvas.
  if (state.phaseTime > T.KNOCKDOWN_SECONDS - LANDING) return "";
  return state.phaseTime > NEXT_IN ? "down" : "next";
}

interface Call { root: HTMLElement; main: HTMLElement; sub: HTMLElement }

const REASONS = { early: "too soon", wrong: "wrong way", late: "too late" } as const;

const byId = (id: string) => document.getElementById(id)!;

export class Hud {
  private readonly root = byId("hud");
  private readonly score = byId("hud-score");
  private readonly chain = byId("hud-chain");
  private readonly meter = byId("hud-pressure");
  private readonly meterFill = byId("hud-pressure-fill");
  private readonly pb = byId("hud-pb");
  private readonly pbText = byId("hud-pb-text");
  private readonly pbFill = byId("hud-pb-fill");
  private readonly foe = byId("hud-foe");
  private readonly notches = Array.from(byId("hud-notches").children);
  private readonly hint = byId("hud-hint");
  private readonly beat = byId("hud-beat");
  private readonly say = byId("hud-say");
  private readonly pause = byId("screen-pause") as HTMLDialogElement;
  private readonly calls = {
    you: this.makeCall(".calls--you"),
    them: this.makeCall(".calls--them"),
  };
  private readonly touch = window.matchMedia("(hover: none) and (pointer: coarse)");
  private readonly still = window.matchMedia("(prefers-reduced-motion: reduce)");
  private introducing = false;
  private tag: Tag = "";
  /** Named combinations this player has ever landed. */
  private readonly known = new Set<string>();
  /** The last value written to each readout, so the DOM is only touched on a change. */
  private readonly shown = new Map<string, string | number | boolean>();

  constructor() {
    // Escape belongs to main.ts, which resumes and then closes this properly.
    this.pause.addEventListener("cancel", (event) => event.preventDefault());
  }

  setMode(mode: Mode): void {
    if (mode === "paused") this.pause.showModal();
    else this.pause.close();
  }

  /** Ticks off the combinations this player has landed. */
  setKnown(names: readonly string[]): void {
    for (const name of names) {
      this.known.add(name);
      this.pause.querySelector<HTMLElement>(`[data-combo="${name}"]`)?.setAttribute("data-landed", "");
    }
  }

  setMuted(muted: boolean): void {
    byId("mute-btn").setAttribute("aria-pressed", String(!muted));
    this.pause.dataset.muted = String(muted);
  }

  prepare(drill?: Drill): void {
    this.introducing = false;
    this.tag = "";
    this.clearCall("you");
    this.clearCall("them");
    document.body.toggleAttribute("data-training", !!drill);
    byId("change-drill").hidden = !drill;
    if (drill) byId("gym-label").textContent = drill.label;
  }

  update(state: GameState, best: number, drill?: Drill): void {
    if (drill) {
      if (this.changed("reps", drill.reps)) byId("gym-reps").textContent = drill.reps === 1 ? "1 rep" : `${drill.reps} reps`;
      this.coach(drill.hint(state, this.touch.matches), "");
      return;
    }
    if (this.changed("score", state.score)) this.score.textContent = formatScore(state.score);
    if (this.changed("chain", state.chain)) {
      this.chain.textContent = `×${formatMultiplier(state.chain)}`;
      this.chain.dataset.hot = String(state.chain >= HOT_CHAIN);
    }
    this.updateClock(state.pressure);
    this.updateBest(state.score, best);
    if (this.changed("foe", state.opponent)) this.foe.textContent = opponentAt(state.opponent).name;
    if (this.changed("damage", state.damage)) {
      this.notches.forEach((notch, index) => notch.classList.toggle("landed", index < state.damage));
    }
    const hint = hintFor(state, best, this.touch.matches, this.tag, this.known.size);
    if (bellRung(state)) this.introducing = false;
    else this.tag = "";
    this.coach(hint, this.introducing ? "next" : beatFor(state));
  }

  private coach(hint: string, beat: Beat): void {
    if (this.changed("hint", hint)) {
      this.hint.textContent = hint;
      this.hint.hidden = !hint;
    }
    if (this.changed("beat", beat)) {
      if (beat) this.beat.dataset.beat = beat;
      else delete this.beat.dataset.beat;
    }
  }

  /** True while a strip is pasted along the bottom of the picture. */
  stripUp(): boolean {
    return !this.hint.hidden || "beat" in this.beat.dataset;
  }

  event(event: CombatEvent, state: GameState): void {
    if (event.type === "counter") {
      this.tag = "";
      const points = `+${formatScore(event.points)}`;
      if (event.quality === "perfect") this.call("them", "perfect", "Perfect", points);
      else this.call("them", "counter", points, "");
      if (!this.still.matches) this.chain.animate({ scale: [1.35, 1] }, { duration: 200, easing: "ease-out" });
    } else if (event.type === "follow-up") {
      const total = `+${formatScore(event.total)}`;
      if (event.name) {
        this.call("them", "named", event.name, total);
        this.setKnown([event.name]);
      } else this.call("them", event.quality === "perfect" ? "crisp" : "counter", total, "");
    } else if (event.type === "broken") {
      this.call("you", "miss", "Combo", "wrong order");
    } else if (event.type === "hit") {
      this.tag = event.reason;
      this.call("you", "hit", "Tagged", REASONS[event.reason]);
    } else if (event.type === "miss") {
      this.call("you", "miss", event.reason === "whiff" ? "Whiff" : "Too slow", event.reason === "whiff" ? "nothing open" : "opening gone");
    } else if (event.type === "knockdown") {
      this.announceNext(event.opponent);
    } else if (event.type === "entrance") {
      this.foe.animate({ opacity: [0, 1] }, { duration: 300 });
    } else if (event.type === "over") {
      this.say.textContent = `Final bell. ${formatScore(state.score)}.`;
    }
  }

  showOver(result: { state: GameState; best: number; prevBest: number; isNewBest: boolean; dailyBest: number }): void {
    const { state, best, prevBest, dailyBest } = result;
    // A one-digit score set to the full measure would be taller than the bill.
    this.setWood("over-score", formatScore(state.score), 1.9, 1.5);
    this.setWood("over-foe", opponentAt(state.opponent).name, 3.08);
    byId("over-delta").textContent = deltaFor(state.score, best, prevBest);
    this.billBest(best);
    byId("over-today").textContent = dailyBest > state.score ? `Today's best is ${formatScore(dailyBest)}.` : "";
    const rows = {
      "over-counters": state.counters,
      "over-perfects": state.perfects,
      "over-chain": state.maxChain,
      "over-combo": state.bestCombo,
      "over-hits": state.hits,
      "over-dropped": state.opponent,
    };
    for (const [id, value] of Object.entries(rows)) byId(id).textContent = String(value);
    byId("screen-over").scrollTop = 0;
  }

  showFallback(): void {
    byId("screen-fallback").hidden = false;
  }

  private changed(key: string, value: string | number | boolean): boolean {
    if (this.shown.get(key) === value) return false;
    this.shown.set(key, value);
    return true;
  }

  private updateClock(pressure: number): void {
    // Finer than a pixel on any screen, and it skips most frames.
    const width = Math.round(pressure * 20) / 2000;
    if (this.changed("clock", width)) this.meterFill.style.transform = `scaleX(${width})`;
    // Coarse steps for assistive tech; it is a glance, not a stopwatch.
    const step = Math.ceil(pressure / 10) * 10;
    if (this.changed("meter", step)) this.meter.setAttribute("aria-valuenow", String(step));
    const low = pressure < LOW_PRESSURE;
    if (this.changed("low", low)) this.root.dataset.low = String(low);
  }

  private updateBest(score: number, best: number): void {
    if (this.changed("best", best)) {
      this.pb.hidden = best <= 0;
      this.billBest(best);
    }
    if (best <= 0) return;
    const passed = score > best;
    if (this.changed("best-text", passed ? -1 : best)) {
      this.pbText.textContent = passed ? "a new best" : `best ${formatScore(best)}`;
    }
    const share = Math.round(Math.min(1, score / best) * 1000) / 1000;
    if (this.changed("best-share", share)) this.pbFill.style.transform = `scaleX(${share})`;
  }

  /** Keeps the line on the title true for whoever goes back to it. */
  private billBest(best: number): void {
    const line = byId("start-best");
    line.textContent = `Your best is ${formatScore(best)}.`;
    line.hidden = best <= 0;
  }

  /** Puts up the first opponent's card while the house waits for the bell, with a first-timer's first lesson on it. */
  introduce(state: GameState, best: number): void {
    const { name, line } = opponentAt(state.opponent);
    const hint = hintFor(state, best, this.touch.matches, "", this.known.size);
    this.setWood("beat-name", name, 4.2);
    byId("beat-line").textContent = hint || line;
    this.say.textContent = `First up, ${name}. ${hint}`;
    this.introducing = true;
  }

  private announceNext(downed: number): void {
    // The fall is the picture now; nothing is left hanging over it.
    this.clearCall("you");
    this.clearCall("them");
    const { name } = opponentAt(downed);
    const next = opponentAt(downed + 1);
    this.setWood("beat-down", `${name} is down`, 6);
    this.setWood("beat-name", next.name, 4.2);
    byId("beat-line").textContent = next.line;
    this.say.textContent = `${name} is down. Next, ${next.name}.`;
  }

  private setWood(id: string, text: string, em: number, shortest = 0): void {
    const element = byId(id);
    const line = setLine(text.toUpperCase(), em);
    element.textContent = text;
    element.style.setProperty("--em", String(Math.max(line.em, shortest)));
    element.style.setProperty("--wdth", `${line.width}%`);
  }

  private makeCall(selector: string): Call {
    const root = document.createElement("p");
    const main = document.createElement("b");
    const sub = document.createElement("small");
    root.className = "call";
    root.append(main, sub);
    document.querySelector(selector)!.append(root);
    return { root, main, sub };
  }

  private clearCall(side: "you" | "them"): void {
    this.calls[side].root.getAnimations().forEach((animation) => animation.cancel());
  }

  /** Stamps a word on one side of the ring, over whatever was there. */
  private call(side: "you" | "them", kind: string, main: string, sub: string): void {
    const call = this.calls[side];
    this.clearCall(side);
    call.root.dataset.kind = kind;
    call.main.textContent = main;
    call.sub.textContent = sub;
    call.root.animate(
      this.still.matches
        ? { opacity: [1, 1, 0], offset: [0, 0.8, 1] }
        : {
          opacity: [0, 1, 1, 0],
          transform: ["scale(1.4)", "scale(1)", "scale(1)", "translateY(-0.35em)"],
          offset: [0, 0.12, 0.72, 1],
        },
      { duration: 750, easing: "ease-out" },
    );
  }
}
