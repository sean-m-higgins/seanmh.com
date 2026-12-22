import { COMBINATIONS } from "./combos.ts";
import { canFollowUp, defenseIsOpen, type Action, type Defense, type GameState } from "./combat.ts";
import { T } from "./tuning.ts";

export interface BotSkill {
  /** Average seconds from seeing a punch to moving. */
  reaction: number;
  /** How far, in seconds, reactions and counter timing stray from the plan. */
  spread: number;
  /** Chance of moving the wrong way, from 0 to 1. */
  errorRate: number;
  /** Chance of following a counter with one of the named combinations. None if left out. */
  combos?: number;
}

const DEFENSES: readonly Defense[] = ["left", "right", "duck"];
const BEAT_AIM = (T.BEAT_MIN + T.BEAT_MAX) / 2;
const PERFECT_AIM = (T.PERFECT_MIN + T.PERFECT_MAX) / 2;

/**
 * A pretend player. It sees only what a person sees, reads each punch once,
 * and answers at most once per phase. It has its own random source, so the
 * same bout can be fought by different bots.
 */
export function createBot(skill: BotSkill, rand: () => number): (state: GameState) => Action | null {
  let readAttack = 0;
  let move: Defense = "left";
  let moveAfter = 0;
  let counterAt = 0;
  let answered = false;
  let plan: readonly Action[] = [];
  let thrown = 0;
  let punchAfter = 0;
  let lastPhase: GameState["phase"] | null = null;
  const stray = () => (rand() + rand() - 1) * skill.spread;

  return (state) => {
    if (state.phase !== lastPhase || state.attacks !== readAttack) {
      lastPhase = state.phase;
      readAttack = state.attacks;
      answered = false;
      if (state.phase === "telegraph") {
        moveAfter = skill.reaction + stray();
        const wrong = DEFENSES.filter((defense) => defense !== state.attack.defense);
        move = rand() < skill.errorRate ? wrong[Math.floor(rand() * wrong.length)] : state.attack.defense;
      }
      counterAt = PERFECT_AIM + stray();
      thrown = 0;
      plan = skill.combos && canFollowUp(state) && rand() < skill.combos
        ? COMBINATIONS[Math.floor(rand() * COMBINATIONS.length)].punches : [];
      if (plan.length > 0) punchAfter = BEAT_AIM + stray();
    }
    // Lands one, watches it land, then throws the next.
    if (canFollowUp(state) && thrown < plan.length && state.combo.length === thrown) {
      if (state.phaseDuration - state.phaseTime < punchAfter) return null;
      punchAfter = BEAT_AIM + stray();
      return plan[thrown++];
    }
    if (answered) return null;

    let action: Action | null = null;
    if (defenseIsOpen(state) && state.phaseDuration - state.phaseTime >= moveAfter) action = move;
    if (state.phase === "counter" && state.phaseTime <= counterAt) action = "counter";
    answered = action !== null;
    return action;
  };
}
