import { FightAudio } from "./audio/index.ts";
import { createBot, type BotSkill } from "./bot.ts";
import { bellRung, canFollowUp, defenseIsOpen, newBout, stepCombat, type Action, type CombatEvent, type GameState } from "./combat.ts";
import { Hud } from "./hud.ts";
import { createInput } from "./input.ts";
import type { Drill } from "./gym.ts";
import { Replay } from "./replay.ts";
import { opponentAt } from "./roster.ts";
import { FightLoop, MAX_FRAME } from "./loop.ts";
import { createScene } from "./render/scene.ts";
import type { FightScene, Mode } from "./render/world.ts";
import { hashSeed, mulberry32, todayString } from "./rng.ts";
import { load, saveCombo, saveRun } from "./storage.ts";
import { T } from "./tuning.ts";

/** The house fighter on the title: good enough to be worth watching, not flawless. */
const HOUSE_FIGHTER: BotSkill = { reaction: 0.3, spread: 0.06, errorRate: 0.05, combos: 0.7 };

/**
 * Before the first bell of a visit there is time to look around and read the first
 * card. A rematch only waits for the picture to settle. No bout time passes.
 */
const FIRST_BELL_HOLD = 2;
const REMATCH_HOLD = 0.5;

/** A held breath after resuming, so nobody is hit the instant they come back. */
const RESUME_HOLD = 0.7;
/** The last blow is seen to land before the score comes up over it. */
const FINAL_BELL_SECONDS = 1.1;
/** How long a finished attract bout is left alone before the next one starts. */
const ATTRACT_REST_SECONDS = 2.5;
/** A player still tapping at the final bell must not tap past their score. */
const RESTART_GUARD_MS = 900;
/** Where focus lands when a screen opens. */
const FIRST_FOCUS: Partial<Record<Mode, string>> = { title: "start-btn", paused: "resume-btn", over: "over-restart" };

interface Game {
  start(training: boolean): void;
}

let game: Game | null = null;

/** Puts the attract bout behind the title and says whether there is a picture. Safe to call more than once. */
export function boot(): boolean {
  if (game) return true;
  const canvas = document.getElementById("game-canvas") as HTMLCanvasElement | null;
  if (!canvas) return false;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const scene = createScene(canvas, reducedMotion);
  if (scene) game = createGame(canvas, scene, reducedMotion);
  return game !== null;
}

/** Rings the opening bell. Must run inside a user gesture for the sound to start. */
export function start(training = false): void {
  if (boot()) game!.start(training);
  else new Hud().showFallback();
}

function createGame(canvas: HTMLCanvasElement, scene: FightScene, reducedMotion: boolean): Game {
  const hud = new Hud();
  const audio = new FightAudio();
  const loop = new FightLoop();
  const stage = document.getElementById("stage");
  const pending: Action[] = [];

  let mode: Mode = "title";
  let boutNumber = 0;
  let attractNumber = 0;
  let rand = mulberry32(0);
  let state: GameState = newBout(rand);
  let bot = createBot(HOUSE_FIGHTER, rand);
  let best = 0;
  let outcome: ReturnType<typeof saveRun> | null = null;
  /** Real seconds since the last blow of a finished bout. */
  let sinceBell = 0;
  let overShownAt = 0;
  let frozen = false;
  let drill: Drill | undefined;
  let replay = new Replay();
  let playing = false;
  const replayButton = document.getElementById("replay-btn")!;
  const gym = document.querySelector<HTMLDialogElement>("#screen-gym")!;

  function playReplay(active: boolean): void {
    if (active) replay.start();
    playing = active;
    document.body.toggleAttribute("data-replay", active);
    scene.setReplay(active);
    replayButton.setAttribute("aria-pressed", String(active));
    replayButton.textContent = active ? "Stop replay" : `Replay · ${replay.label}`;
  }

  async function openGym(): Promise<void> {
    const previous = mode;
    try {
      const { pickDrill } = await import("./gym.ts");
      if (mode !== previous || gym.open) return;
      pickDrill((next) => {
        drill = next;
        void audio.start();
        startBout();
      });
    } catch {
      const button = document.getElementById(previous === "title" ? "gym-btn" : "change-drill")!;
      button.textContent = "Retry gym";
    }
  }

  function setMode(next: Mode): void {
    const changed = next !== mode;
    mode = next;
    document.body.dataset.mode = next;
    scene.setMode(next);
    hud.setMode(next);
    audio.setMode(next);
    // The game loads behind a title someone may already be tabbing through.
    if (!changed) return;
    const focus = FIRST_FOCUS[next];
    // Focus left on a hidden button would swallow the next Space.
    if (focus) document.getElementById(focus)?.focus({ preventScroll: true });
    else if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }

  function newFight(seed: string): void {
    rand = mulberry32(hashSeed(seed));
    state = newBout(rand);
    pending.length = 0;
    sinceBell = 0;
    loop.reset();
  }

  function startAttract(): void {
    attractNumber++;
    newFight(`attract:${attractNumber}`);
    bot = createBot(HOUSE_FIGHTER, mulberry32(hashSeed(`house:${attractNumber}`)));
    if (reducedMotion) stageStill();
  }

  /** Reduced motion gets one still from the bout: the first opening once it has warmed up. */
  function stageStill(): void {
    while (state.phase !== "over" && !(state.phase === "counter" && state.chain >= 2)) {
      step();
      scene.update(T.DT, T.DT, state);
    }
  }

  function startBout(): void {
    if (playing) playReplay(false);
    replay = new Replay();
    outcome = null;
    hud.prepare(drill);
    if (drill) {
      newFight("gym");
      drill.reset(state);
      setMode("bout");
      loop.hold(RESUME_HOLD);
      hud.update(state, best, drill);
      return;
    }
    boutNumber++;
    newFight(`${todayString()}:${boutNumber}`);
    const saved = load();
    best = saved.best;
    hud.setKnown(saved.combos);
    setMode("bout");
    loop.hold(boutNumber === 1 ? FIRST_BELL_HOLD : REMATCH_HOLD);
    if (boutNumber === 1) hud.introduce(state, best);
    hud.update(state, best);
  }

  function pause(): void {
    // Once the last blow has landed there is nothing left to hold.
    if (mode !== "bout" || state.phase === "over") return;
    const foe = opponentAt(state.opponent);
    document.getElementById("corner-tip")!.textContent = drill
      ? `Training gym · ${drill.label} · Unranked`
      : `${foe.name} · ${foe.line}`;
    setMode("paused");
  }

  function resume(): void {
    if (mode !== "paused") return;
    setMode("bout");
    loop.hold(RESUME_HOLD);
  }

  function quit(): void {
    // Mode first: the attract bout is only fought by the bot, and kept off the HUD, on the title.
    drill = undefined;
    hud.prepare();
    setMode("title");
    startAttract();
  }

  function restartFromCard(): void {
    if (mode === "over" && performance.now() - overShownAt > RESTART_GUARD_MS) startBout();
  }

  function showCard(result: ReturnType<typeof saveRun>): void {
    overShownAt = performance.now();
    setMode("over");
    hud.showOver({ state, ...result });
    playReplay(false);
    const bout = state;
    void import("./leaderboard.ts").then(({ showLeaderboard }) => {
      if (state !== bout) return;
      return showLeaderboard(state.score, {
        dur: Math.round(state.time),
        counters: state.counters + state.followUps,
        maxChain: state.maxChain,
        hits: state.hits,
      });
    }).catch(() => { /* Local results work offline. */ });
  }

  function handle(event: CombatEvent): void {
    loop.impact(event);
    scene.handle(event, state);
    if (mode === "title") return;
    audio.event(event, state);
    if (event.type === "hit") input.buzz(45);
    else if (event.type === "knockdown") input.buzz([30, 40, 90]);
    else if (event.type === "counter") input.buzz(event.quality === "perfect" ? 22 : 12);
    else if (event.type === "follow-up") input.buzz(event.finish ? 30 : 10);
    if (drill) return;
    hud.event(event, state);
    // Saved at the bell, not with the card: R or a closed tab may come first.
    if (event.type === "over") outcome = saveRun(state.score);
    if (event.type === "follow-up" && event.name) saveCombo(event.name);
  }

  function step(): void {
    if (mode === "title") {
      const action = bot(state);
      if (action) pending.push(action);
    }
    const events = drill ? drill.step(state, pending, rand) : stepCombat(state, T.DT, pending, rand);
    if (!drill && mode === "bout") replay.record(state, events);
    pending.length = 0;
    events.forEach(handle);
  }

  function tick(delta: number): void {
    let fightTime = 0;
    if (mode !== "paused" && !(mode === "title" && reducedMotion)) {
      fightTime = loop.advance(delta, pending.length > 0, step);
    }
    // Before the bell nothing is being fought, but nobody stands still either.
    const waiting = mode === "bout" && !bellRung(state);
    scene.update(delta, waiting ? delta : fightTime, state);

    if (mode === "bout") {
      showCue();
      hud.update(state, best, drill);
      scene.clearApron(hud.stripUp());
      // The bell is the end of the wait, not the start of it.
      if (bellRung(state)) audio.update(state);
    }
    if (state.phase === "over") {
      sinceBell += delta;
      if (mode === "bout" && outcome && sinceBell >= FINAL_BELL_SECONDS) showCard(outcome);
      if (mode === "title" && sinceBell >= ATTRACT_REST_SECONDS) startAttract();
    }
  }

  /** Puts the right answer on the page while there is one, so CSS can light the matching control. */
  function showCue(): void {
    if (!stage) return;
    const cue = !bellRung(state) ? "" : defenseIsOpen(state) ? state.attack.defense : state.phase === "counter" ? "counter"
      : canFollowUp(state) ? "combo" : "";
    if (stage.dataset.cue !== cue) stage.dataset.cue = cue;
  }

  const input = createInput(canvas, {
    isLive: () => mode === "bout",
    onAction: (action) => { if (mode === "bout" && bellRung(state)) pending.push(action); },
    onRestart: () => { if (mode !== "title") startBout(); },
    onMute: () => hud.setMuted(audio.toggle()),
    onPause: () => {
      if (gym.open) gym.close();
      else if (playing) playReplay(false);
      else if (mode === "paused") resume();
      else pause();
    },
    onMenu: (action) => {
      const screen = mode === "paused" ? "pause" : mode === "title" ? "start" : "over";
      const menu = gym.open ? gym : document.getElementById("screen-" + screen)!;
      const buttons = [...menu.querySelectorAll("button")].filter(button => button.getClientRects().length);
      const selected = buttons.indexOf(document.activeElement as HTMLButtonElement);
      if (action === "counter" && selected < 0 && mode === "over") restartFromCard();
      else if (action === "counter") (buttons[selected] ?? buttons[0]).click();
      else buttons[(Math.max(0, selected) + (action === "left" ? -1 : 1) + buttons.length) % buttons.length].focus();
    },
  });

  function onClick(id: string, action: () => void): void {
    const button = document.getElementById(id);
    button?.addEventListener("click", (event) => {
      action();
      // A mouse click should not leave the button holding Space; a keyboard one should keep its place.
      if (event.detail > 0) button.blur();
    });
  }
  onClick("mute-btn", () => hud.setMuted(audio.toggle()));
  onClick("pause-btn", pause);
  onClick("resume-btn", resume);
  onClick("pause-restart", startBout);
  onClick("quit-btn", quit);
  onClick("change-drill", openGym);
  onClick("replay-btn", () => playReplay(!playing));
  onClick("over-restart", restartFromCard);
  document.getElementById("screen-over")?.addEventListener("click", (event) => {
    if (!(event.target as Element).closest("a, button, form, input, #over-lb")) restartFromCard();
  });
  onClick("poster-btn", () => void printSouvenir());

  /** The poster press is only sent for when somebody wants a print. */
  async function printSouvenir(): Promise<void> {
    // Held here: a rematch may start before the print is done.
    const bout = state;
    const status = document.getElementById("poster-status")!;
    try {
      const { pullPoster } = await import("./poster.ts");
      await pullPoster(scene, bout, document.getElementById("poster-btn")!, status);
    } catch {
      status.textContent = "The press didn't answer. Try again.";
    }
  }

  document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });
  window.addEventListener("blur", pause);

  let last = performance.now();
  function frame(now: number): void {
    requestAnimationFrame(frame);
    // The first timestamp can be older than the clock read above.
    const delta = Math.max(0, Math.min((now - last) / 1000, MAX_FRAME));
    last = now;
    input.poll();
    if (playing) {
      const picture = replay.advance(delta, scene);
      if (picture) return scene.render(picture);
      playReplay(false);
    }
    if (!frozen) tick(delta);
    scene.render(state);
  }

  hud.setMuted(audio.isMuted());
  startAttract();
  setMode("title");
  requestAnimationFrame(frame);

  if (import.meta.env.DEV) {
    Object.assign(window, {
      __counter: {
        scene,
        state: () => state,
        set: (partial: Partial<GameState>) => Object.assign(state, partial),
        mode: setMode,
        freeze: (on: boolean) => { frozen = on; },
        step: (seconds: number) => {
          for (let left = seconds; left > 0; left -= 1 / 60) tick(Math.min(left, 1 / 60));
        },
        event: handle,
      },
    });
  }

  return {
    start(training) {
      if (mode !== "title" || gym.open) return;
      if (training) return void openGym();
      void audio.start().catch(() => { /* Sound is optional. */ });
      startBout();
    },
  };
}
