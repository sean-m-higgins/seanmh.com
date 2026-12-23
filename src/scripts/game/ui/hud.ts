// The in-run display. Frame work is arithmetic and comparisons; the DOM is
// written only when what it says changes, and everything that moves is a
// transform or an opacity.

import type { Frame } from "../sim/frame";
import { formatScore } from "../sim/scoring";
import type { GameEvent } from "../sim/simulation";
import type { LandingQuality } from "../sim/state";
import { describeTrick, landingError, type Trick } from "../sim/tricks";
import { T } from "../sim/tuning";
import { currentDevice } from "./device";
import { $, KeyText, Text } from "./dom";
import { Coach, LET_GO, hintFor, timeToLip } from "./lessons";
import { EASE_AIR, REDUCED, STANDARD, pulse } from "./motion";
import { practiceFeedback } from "./practice";
import { load, saveLearned } from "./storage";

type LandEvent = Extract<GameEvent, { type: "land" }>;

const CLOCK_LOW = 10;
const COUNT_HOLD = 0.12; // the score takes the hit, then climbs
const COUNT_TIME = 0.7;
const CALLOUT_MS = 1500; // gone before the next air needs the sky it stands in
const DIAL_HOLD = 0.15; // seconds; then the rider crosses the flat beneath it
/** The chain stops growing on screen here; the mountain keeps going. */
const CHAIN_FULL = 9;

const landingAt = (rotDeg: number): LandingQuality => {
  const off = Math.abs(landingError(rotDeg));
  return off <= T.LAND_CLEAN ? "clean" : off <= T.LAND_SKETCHY ? "sketchy" : "bail";
};

const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export class Hud {
  private readonly score = new Text($("hud-score"));
  private readonly best = new Text($("hud-best-text"));
  private readonly bestBox = $("hud-best");
  private readonly bestFill = $("hud-best-fill");
  private readonly clock = new Text($("hud-clock"));
  private readonly bonus = $("hud-bonus");
  private readonly chain = new Text($("hud-chain"));
  private readonly lostChain = $("hud-chain-lost");
  private readonly callout = $("hud-callout");
  private readonly calloutName = $("hud-callout-name");
  private readonly calloutDetail = $("hud-callout-detail");
  private readonly dial = $("hud-dial");
  private readonly board = $("hud-board");
  private readonly degrees = new Text($("hud-degrees"));
  private readonly cue = new KeyText($("hud-cue"));
  private readonly pumpLabel = new Text($("pump-label"));
  private readonly intro = $("practice-intro");
  private readonly landing = $("practice-landing");
  private readonly detail = $("practice-detail");
  private readonly tip = $("practice-tip");

  private practice = false;
  private attempts = 0;
  private shown = 0; // the score on screen, chasing the real one
  private from = 0;
  private target = 0;
  private countStart = 0;
  private second = 0;
  private dialUntil = 0;
  private coach = this.newCoach();

  private newCoach(): Coach {
    return new Coach(load().learned, this.practice ? () => {} : saveLearned);
  }

  /** A new run. */
  reset(practice: boolean): void {
    this.practice = practice;
    this.attempts = 0;
    this.intro.hidden = false;
    this.landing.textContent = this.detail.textContent = this.tip.textContent = "";
    delete this.landing.dataset.quality;
    this.shown = this.from = this.target = 0;
    this.second = 0;
    this.dialUntil = 0;
    this.coach = this.newCoach();
    this.setChain(1);
    for (const el of [this.callout, this.bonus]) el.getAnimations().forEach((a) => a.cancel());
    delete this.dial.dataset.on;
  }

  frame(f: Readonly<Frame>, best: number): void {
    if (!this.practice) {
      this.countScore(f);
      this.showBest(best);
      this.showClock(f.clock);
    }
    this.showDial(f);
    this.showCue(f);
    this.pumpLabel.set(f.phase === "air" ? "Grab" : "Pump");
  }

  /** Returns the trick as it was called, for whoever else wants to say it. */
  land(e: LandEvent, f: Readonly<Frame>): Trick {
    const trick = describeTrick(e.result, e.netRot, e.side, e.grab);
    const { quality } = e.result;
    this.coach.event(e);

    // Leave the board where it touched down: the marks explain the landing
    this.turnBoard(e.netRot);
    this.dial.dataset.landing = quality;
    this.dialUntil = f.time + DIAL_HOLD;

    if (this.practice) {
      const { verdict, detail, tip } = practiceFeedback(e.result);
      this.intro.hidden = true;
      this.landing.dataset.quality = quality;
      this.landing.textContent = `Attempt ${++this.attempts} · ${verdict}`;
      this.detail.textContent = detail;
      this.tip.textContent = tip;
      return trick;
    }

    if (quality === "clean") {
      this.setChain(e.chain + 1);
      pulse(this.chain.el, 1.35);
      this.chain.el.animate([{ color: "var(--color-aurora)" }, {}], { duration: STANDARD, easing: "ease-in" });
      this.showBonus(Math.min(T.CLOCK_PER_CLEAN, T.CLOCK_MAX - f.clock));
    } else if (quality === "bail" && e.chain > 1) {
      this.dropChain();
      this.setChain(1);
    }

    const points = `+${formatScore(e.points)}`;
    this.calloutName.textContent = quality === "bail" ? "Bail" : trick.name;
    this.calloutDetail.textContent =
      quality === "bail" ? sentence(trick.fault) : trick.fault ? `Sketchy, ${trick.fault}, ${points}` : points;
    this.callout.dataset.quality = quality;
    this.playCallout();

    return trick;
  }

  private countScore(f: Readonly<Frame>): void {
    if (f.score !== this.target) {
      this.from = this.shown;
      this.target = f.score;
      this.countStart = f.time + COUNT_HOLD;
      pulse(this.score.el, 1.08);
    }
    if (this.shown !== this.target) {
      const t = REDUCED ? 1 : Math.min(Math.max((f.time - this.countStart) / COUNT_TIME, 0), 1);
      this.shown = Math.round(this.from + (this.target - this.from) * (1 - (1 - t) ** 3));
    } else if (this.shown !== 0) return;
    this.score.set(formatScore(this.shown));
  }

  private lastBest = -1;
  private lastShown = -1;
  private showBest(best: number): void {
    if (best === this.lastBest && this.shown === this.lastShown) return;
    this.lastBest = best;
    this.lastShown = this.shown;
    this.bestBox.hidden = best <= 0;
    if (best <= 0) return;
    const ahead = this.shown > best;
    this.best.set(ahead ? `${formatScore(this.shown - best)} ahead of your best` : `${formatScore(best - this.shown)} to your best`);
    this.bestFill.style.transform = `scaleX(${Math.min(this.shown / best, 1)})`;
    this.bestBox.toggleAttribute("data-ahead", ahead);
  }

  private lastTenths = -1;
  private showClock(clock: number): void {
    const tenths = Math.ceil(Math.max(clock, 0) * 10);
    if (tenths === this.lastTenths) return;
    this.lastTenths = tenths;
    this.clock.set((tenths / 10).toFixed(1));
    const low = tenths < CLOCK_LOW * 10;
    this.clock.el.toggleAttribute("data-low", low);
    const second = Math.ceil(tenths / 10);
    if (low && second < this.second) pulse(this.clock.el, 1.16);
    this.second = second;
  }

  private showBonus(seconds: number): void {
    if (seconds < 0.1) return; // already at the ceiling
    this.bonus.textContent = `+${seconds.toFixed(1)}`;
    this.bonus.animate(
      [
        { opacity: 0, transform: REDUCED ? "none" : "translateY(0.75rem)", easing: EASE_AIR },
        { opacity: 1, transform: "none", offset: 0.15 },
        { opacity: 1, transform: "none", offset: 0.75 },
        { opacity: 0, transform: "none" },
      ],
      { duration: CALLOUT_MS }
    );
  }

  private setChain(chain: number): void {
    this.chain.set(`×${chain}`);
    const { el } = this.chain;
    const growth = Math.min((chain - 1) / (CHAIN_FULL - 1), 1);
    el.parentElement!.style.transform = `scale(${0.5 + 0.5 * Math.sqrt(growth)})`;
    el.dataset.heat = chain >= 8 ? "ablaze" : chain >= 4 ? "hot" : chain >= 2 ? "warm" : "cold";
  }

  /** The chain falls out from under you. */
  private dropChain(): void {
    if (REDUCED) return;
    this.lostChain.textContent = this.chain.el.textContent;
    this.lostChain.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(5rem) rotate(9deg)" }], {
      duration: 600,
      easing: "cubic-bezier(0.5, 0, 0.9, 0.5)", // falling
    });
    this.chain.el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: STANDARD, delay: 250, fill: "backwards", easing: EASE_AIR });
  }

  private playCallout(): void {
    this.callout.getAnimations().forEach((a) => a.cancel());
    this.callout.animate(
      [
        { opacity: 0, transform: REDUCED ? "none" : "translateY(1rem) scale(0.94)", easing: EASE_AIR },
        { opacity: 1, transform: "none", offset: 0.12 },
        { opacity: 1, transform: "none", offset: 0.72 },
        { opacity: 0, transform: "none" },
      ],
      { duration: CALLOUT_MS }
    );
  }

  private showDial(f: Readonly<Frame>): void {
    const air = f.phase === "air";
    this.dial.toggleAttribute("data-on", air || f.time < this.dialUntil);
    if (!air) return;
    this.turnBoard(f.netRot);
    const landing = landingAt(Math.abs(f.netRot));
    if (this.dial.dataset.landing !== landing) this.dial.dataset.landing = landing;
  }

  private turnBoard(netRot: number): void {
    this.board.style.transform = `rotate(${netRot.toFixed(1)}deg)`;
    this.degrees.set(`${Math.round(Math.abs(netRot) / 10) * 10}°`);
  }

  private showCue(f: Readonly<Frame>): void {
    const lesson = this.coach.frame(f);
    const letGo = f.grabbing && f.vy < 0 && timeToLip(f.y, f.vy) < LET_GO;
    const text = letGo ? this.coach.letGo(currentDevice()) : lesson ? hintFor(lesson, currentDevice()) : "";
    if (text) this.cue.set(text); // otherwise leave the words there while they fade
    this.cue.el.toggleAttribute("data-on", text !== "");
    this.cue.el.toggleAttribute("data-urgent", letGo);
  }
}
