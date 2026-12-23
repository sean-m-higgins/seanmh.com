import { bellRung, canFollowUp, defenseIsOpen, defenseWindow, type CombatEvent, type Defense, type GameState } from "../combat.ts";
import { T } from "../tuning.ts";
import type { Inks } from "./inks.ts";
import { displayFace } from "./lettering.ts";
import { star } from "./shapes.ts";
import { WORLD } from "./world.ts";

/**
 * Which way, and when. Everything here follows one rule a player can learn
 * without reading: a fuse burns in from both ends; while it is thin, wait;
 * when it reaches the thick part, go. For the counter the thick part is the
 * perfect band, so chasing it is chasing points.
 */
export interface Cue {
  handle(event: CombatEvent): void;
  update(dt: number, state: GameState): void;
  draw(context: CanvasRenderingContext2D, state: GameState): void;
}

const CENTRE_X = (WORLD.action.left + WORLD.action.right) / 2;
const SIGN_Y = 146;
const FUSE_Y = 215;
/** Fuse length per second, each side. Constant, so the burn always looks the same speed. */
const DEFENSE_BURN = 92;
const COUNTER_BURN = 270;
const FUSE_THIN = 5;
const FUSE_THICK = 18;
const FUSE_GAP = 3;
const POP_SECONDS = 0.1;
/** Kept small enough that the sign never climbs under the clock. */
const POP = 0.14;

const DIRECTION: Record<Defense, readonly [number, number]> = { left: [-1, 0], right: [1, 0], duck: [0, 1] };
// Wood type arrows, cut a little out of true.
const ARROW_LEFT = [-92, 1, -31, -53, -33, -26, 84, -28, 86, 27, -32, 26, -30, 55];
const ARROW_RIGHT = [92, 1, 31, -53, 33, -26, -84, -28, -86, 27, 32, 26, 30, 55];
const ARROW_DOWN = [1, 53, -78, -4, -40, -5, -41, -52, 42, -53, 40, -5, 79, -3];
const ARROWS: Record<Defense, readonly number[]> = { left: ARROW_LEFT, right: ARROW_RIGHT, duck: ARROW_DOWN };
/** Where the punches of a combination are set on its card, and how big. */
const SLOT = 50;
const GLYPH = 0.25;
const SLAB = [-122, -48, 119, -52, 124, 46, -117, 50];

const easeOut = (t: number) => 1 - (1 - Math.min(1, t)) ** 3;

export function createCue(inks: Inks, reducedMotion: boolean): Cue {
  const face = displayFace();
  let sinceAttack = 1;
  let sinceOpen = 1;
  let sincePerfect = 1;
  let sincePunch = 1;
  let wasOpen = false;
  let wasPerfect = false;

  function trace(context: CanvasRenderingContext2D, points: readonly number[]): void {
    context.beginPath();
    for (let i = 0; i < points.length; i += 2) context.lineTo(points[i], points[i + 1]);
    context.closePath();
  }

  /**
   * What is left of the clock, burning in from both ends around (0, 0). The
   * stretch between `from` and `to` seconds is thick; everything else is thin.
   */
  function fuse(
    context: CanvasRenderingContext2D, left: number, burn: number, from: number, to: number, ink: string, spent: string,
  ): void {
    const bar = (start: number, end: number, height: number) => {
      const inner = start * burn;
      const length = end * burn - inner;
      if (length <= 0) return;
      context.fillRect(inner, -height / 2, length, height);
      context.fillRect(-inner - length, -height / 2, length, height);
    };
    // The burnt part of the thick stretch stays as a ghost, so the target never vanishes.
    context.fillStyle = spent;
    if (left < to) bar(from, to, FUSE_THICK);
    context.fillStyle = ink;
    bar(to + FUSE_GAP / burn, left, FUSE_THIN);
    bar(from, Math.min(left, to), FUSE_THICK);
    bar(0, Math.min(left, from - FUSE_GAP / burn), FUSE_THIN);
  }

  function drawDefense(context: CanvasRenderingContext2D, state: GameState): void {
    const { defense } = state.attack;
    const [dx, dy] = DIRECTION[defense];
    const open = defenseIsOpen(state);
    // It arrives already travelling the way the player should.
    const travel = reducedMotion ? 0 : (1 - easeOut(sinceAttack / POP_SECONDS)) * -46;
    const pop = reducedMotion || !open ? 1 : 1 + POP * (1 - easeOut(sinceOpen / POP_SECONDS));
    context.save();
    context.translate(CENTRE_X + dx * (24 + travel), SIGN_Y + dy * travel);
    context.rotate(-0.03);
    context.scale(pop, pop);
    if (open) {
      context.fillStyle = inks("key");
      context.save();
      context.scale(1.07, 1.12);
      trace(context, SLAB);
      context.fill();
      context.restore();
      context.fillStyle = inks("red");
      trace(context, SLAB);
      context.fill();
    }
    context.scale(0.88, 0.88);
    trace(context, ARROWS[defense]);
    context.lineJoin = "miter";
    context.strokeStyle = inks("key");
    context.lineWidth = open ? 0 : 22;
    if (!open) context.stroke();
    context.fillStyle = inks(open ? "cream" : "key");
    context.fill();
    if (!open) {
      context.strokeStyle = inks("cream");
      context.lineWidth = 6;
      context.stroke();
    }
    context.fillStyle = inks(open ? "red" : "cream");
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.font = `${defense === "duck" ? 44 : 50}px ${face}`;
    context.fillText(defense === "duck" ? "DUCK" : "SLIP", -dx * 26, defense === "duck" ? -20 : 3);
    context.restore();
    context.save();
    context.translate(CENTRE_X, FUSE_Y);
    const reach = Math.max(state.phaseTime, defenseWindow(state)) * DEFENSE_BURN + 7;
    context.fillStyle = inks("key");
    context.fillRect(-reach, -13, reach * 2, 26);
    fuse(context, state.phaseTime, DEFENSE_BURN, 0, defenseWindow(state), inks(open ? "red" : "cream"), inks("red", 0.35));
    context.restore();
  }

  function drawOpening(context: CanvasRenderingContext2D, state: GameState): void {
    const pop = reducedMotion ? 1 : 1 + POP * (1 - easeOut(sinceOpen / POP_SECONDS))
      + (wasPerfect ? 0.06 * easeOut(sincePerfect / 0.04) : 0);
    context.save();
    context.translate(CENTRE_X, SIGN_Y);
    context.rotate(-0.03);
    context.scale(pop, pop);
    if (wasPerfect) {
      context.save();
      context.scale(1.45, 0.62);
      star(context, 0, 0, 106, 90, 15, 0, inks("key"));
      star(context, 0, 0, 100, 85, 15, 0, inks("gold"));
      context.restore();
    } else {
      context.fillStyle = inks("key");
      context.save();
      context.scale(1.07, 1.12);
      trace(context, SLAB);
      context.fill();
      context.restore();
      context.fillStyle = inks("gold");
      trace(context, SLAB);
      context.fill();
    }
    context.fillStyle = inks("key");
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.font = `63px ${face}`;
    context.fillText("COUNTER", 0, -12);
    // On the card itself, because the opponent's head has just swung in below it.
    context.translate(0, 31);
    fuse(context, state.phaseTime, COUNTER_BURN, T.PERFECT_MIN, T.PERFECT_MAX, inks("key"), inks("gold", 0.45));
    context.restore();
  }

  /** The combination so far, one mark a punch, and the time left to add to it. The thick part is the beat. */
  function drawCombo(context: CanvasRenderingContext2D, state: GameState): void {
    const pop = reducedMotion ? 1 : 1 + POP * (1 - easeOut(sincePunch / POP_SECONDS));
    context.save();
    context.translate(CENTRE_X, SIGN_Y);
    context.rotate(-0.03);
    context.scale(pop, pop);
    context.fillStyle = inks("key");
    context.save();
    context.scale(1.07, 1.12);
    trace(context, SLAB);
    context.fill();
    context.restore();
    context.fillStyle = inks("gold");
    trace(context, SLAB);
    context.fill();
    for (let slot = 0; slot < T.COMBO_LENGTH; slot++) {
      const landed = state.combo[slot];
      const punch = landed ?? state.queue[slot - state.combo.length]?.punch;
      context.save();
      context.translate((slot - (T.COMBO_LENGTH - 1) / 2) * SLOT, -14);
      context.fillStyle = inks("key", landed ? 1 : punch ? 0.6 : 0.25);
      if (punch && punch !== "counter") {
        context.scale(GLYPH, GLYPH);
        trace(context, ARROWS[punch]);
      } else {
        // A straight is a glove coming at you.
        context.beginPath();
        context.arc(0, 0, punch ? 17 : 7, 0, Math.PI * 2);
      }
      context.fill();
      context.restore();
    }
    context.translate(0, 31);
    const beat = (since: number) => Math.max(0, state.phaseTime + state.time - state.lastPress - since);
    fuse(context, state.phaseTime, 105 / state.phaseDuration, beat(T.BEAT_MAX), beat(T.BEAT_MIN), inks("key"), inks("gold", 0.45));
    context.restore();
  }

  return {
    handle(event) {
      if (event.type === "counter" || event.type === "follow-up") sincePunch = 0;
      if (event.type === "attack") sinceAttack = 0;
    },
    update(dt, state) {
      sinceAttack += dt;
      sinceOpen += dt;
      sincePerfect += dt;
      sincePunch += dt;
      if (!bellRung(state)) sinceAttack = 0;
      const open = state.phase === "counter" || (bellRung(state) && defenseIsOpen(state));
      const perfect = state.phase === "counter" && state.phaseTime >= T.PERFECT_MIN && state.phaseTime <= T.PERFECT_MAX;
      if (open && !wasOpen) sinceOpen = 0;
      if (perfect && !wasPerfect) sincePerfect = 0;
      wasOpen = open;
      wasPerfect = perfect;
    },
    draw(context, state) {
      if (!bellRung(state)) return;
      if (state.phase === "telegraph") drawDefense(context, state);
      else if (state.phase === "counter") drawOpening(context, state);
      else if (canFollowUp(state)) drawCombo(context, state);
    },
  };
}
